import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Folder, FolderOpen, Layers, RefreshCw, Search, X } from 'lucide-react';
import { routes } from '@augmentd-labs/canvas-protocol';
import { workspaceAddress } from '@web/lib/workspace-address';
import type { WorkspaceTreeSummary } from '@web/services/workspace';
import type { TreeRefreshDetail } from '@web/services/workspace-tree-events';
import type { DesktopServices } from './integration';
import { expandParents, indexRows, indexTree, revealRow, treeRows, visibleRange, type Row } from './tree-index';
import { native, stage } from './native';
import { invoke } from '@tauri-apps/api/core';
import { scopeKey, type Scope } from './model';
import { WindowList } from '../components/main-menu/WindowList';

type Workspace = { name: string; id: string; label?: string; status: string };
type Tree = { index: ReturnType<typeof indexTree>; expanded: Set<string>; time: number };
const empty = indexRows([]);
const freshness = 30_000;

const Option = memo(function Option({ row, position, count, selected, height, tree, filtered, expanded, current }: {
  row: Row; position: number; count: number; selected: boolean; height: number;
  tree: boolean; filtered: boolean; expanded: boolean; current: boolean;
}) {
  const branch = tree && !filtered && !!row.end;
  const Icon = !tree ? Layers : expanded && branch ? FolderOpen : Folder;
  return <button role={tree ? 'treeitem' : 'option'} tabIndex={-1} data-index={position}
    aria-level={tree ? filtered ? 1 : row.depth + 1 : undefined}
    aria-posinset={filtered ? position + 1 : row.position ?? position + 1}
    aria-setsize={filtered ? count : row.siblings ?? count}
    aria-expanded={branch ? expanded : undefined} aria-current={current ? 'location' : undefined}
    id={`ds-opt-${position}`} aria-selected={selected} title={row.path}
    style={{ height, paddingLeft: 6 + (filtered ? 0 : Math.min(row.depth, 9) * 15) }}>
    {tree && !filtered && <span className="ds-disclosure" data-toggle={branch || undefined}>
      {branch && (expanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>)}
    </span>}
    <Icon size={16}/><span className="ds-label">{row.label}{(filtered || !tree) && row.path !== row.label && <small>{row.path}</small>}</span>
    {current && <i aria-label="Current path"/>}
    {!tree && <ChevronRight size={14}/>}
  </button>;
});

export function Switcher(services: DesktopServices) {
  const { state, scope, store, client, report } = services;
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState(scope?.workspace || '');
  const [trees, setTrees] = useState<WorkspaceTreeSummary[]>([]);
  const [name, setName] = useState(scope?.tree || 'context');
  const cache = useRef(new Map<string, Tree>());
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [viewport, setViewport] = useState(720);
  const loaded = useRef({ workspaces: 0, trees: 0 });
  const level = state.menu;
  const visible = level === 'm1' || level === 'm2' || (stage && (!scope || level === 'm0'));
  const showTree = level === 'm2' && !!workspace;
  const tree = showTree ? trees.find(t => t.name === name) || trees[0] : undefined;
  const key = JSON.stringify([workspace, tree?.name]);
  const [branch, setBranch] = useState<Tree>();
  const active = scope?.workspace === workspace && scope.tree === tree?.name ? scope.path : '';
  const selected = showTree ? active || '/' : workspace;
  const filter = query.trim().toLowerCase();
  const spaces = useMemo(() => indexRows(workspaces.map(ws => ({ path: workspaceAddress(ws), label: ws.label || ws.name, depth: 0 }))), [workspaces]);
  const source = showTree ? branch?.index ?? empty : spaces;
  const rows = useMemo(() => treeRows(source, branch?.expanded ?? new Set(), filter), [source, branch, filter]);
  const positions = useMemo(() => rows.length === source.rows.length ? source.positions : new Map(rows.map((row, i) => [row.path, i])), [source, rows]);
  const index = positions.get(cursor ?? (filter ? '' : selected)) ?? 0;
  const height = filter || !showTree ? 48 : 34;
  const { start, end } = visibleRange(rows.length, height, top, viewport);
  const dismiss = () => store.dispatch({ type: 'dismiss' });

  function reload() {
    loaded.current = { workspaces: 0, trees: 0 };
    const entry = cache.current.get(key);
    if (entry) entry.time = 0;
    setError('');
    setRefresh(n => n + 1);
  }
  useEffect(() => {
    const invalidate = (e: Event) => {
      const { workspaceName, treeName } = (e as CustomEvent<TreeRefreshDetail>).detail || {};
      for (const [key, entry] of cache.current) {
        const [ws, tree] = JSON.parse(key);
        if ((!workspaceName || ws === workspaceName) && (!treeName || tree === treeName)) entry.time = 0;
      }
      loaded.current.trees = 0;
      setRefresh(n => n + 1);
    };
    window.addEventListener('workspace:tree:refresh', invalidate);
    return () => window.removeEventListener('workspace:tree:refresh', invalidate);
  }, []);
  function previewWorkspace(next: string, tree: string) {
    if (workspace !== next) { setTrees([]); loaded.current.trees = 0; setWorkspace(next); }
    setName(tree);
  }
  useLayoutEffect(() => {
    if (scope || !visible) previewWorkspace(scope?.workspace || '', scope?.tree || 'context');
  }, [scope, visible]);
  useLayoutEffect(() => {
    setTop(0); setQuery(''); setCursor(undefined); setError('');
    if (visible) input.current?.focus();
  }, [level, workspace, name, visible]);

  useEffect(() => {
    if (!visible) return;
    const field = showTree ? 'trees' : 'workspaces';
    if (Date.now() - loaded.current[field] < freshness) { setBusy(false); return; }
    let live = true;
    setBusy(true);
    const task = showTree ? client.workspaces.trees(workspace) : client.workspaces.list();
    void task.then(result => {
      if (!live) return;
      loaded.current[field] = Date.now();
      if (showTree) {
        setTrees(result);
        if (!result.length) setError('No trees available in this workspace.');
      } else setWorkspaces(result);
    }).catch(e => { if (live) setError(String(e)); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [visible, workspace, client, showTree, refresh]);
  useLayoutEffect(() => {
    if (!tree) { setBranch(undefined); return; }
    const cached = cache.current.get(key);
    if (cached && active) {
      cached.expanded = new Set(cached.expanded);
      expandParents(cached.expanded, active);
    }
    setBranch(cached ? { ...cached } : undefined);
    if (cached && Date.now() - cached.time < freshness) return;
    let live = true;
    const path = routes.workspaces.treeByName(encodeURIComponent(workspace), encodeURIComponent(tree.name));
    void client.get(path).then(root => {
      if (!live) return;
      const expanded = cached?.expanded || new Set(['/']);
      if (active) expandParents(expanded, active);
      const entry = { index: indexTree(root, workspace), expanded, time: Date.now() };
      cache.current.delete(key);
      cache.current.set(key, entry);
      if (cache.current.size > 8) cache.current.delete(cache.current.keys().next().value!);
      setBranch(entry);
    }).catch(e => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [key, client, active, refresh]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setViewport(el.clientHeight));
    observer.observe(el);
    setViewport(el.clientHeight);
    return () => observer.disconnect();
  }, [visible]);
  function reveal(position: number) {
    const current = list.current?.scrollTop ?? top;
    const next = revealRow(position, height, current, viewport);
    if (list.current && next !== current) {
      list.current.scrollTop = next;
      setTop(next);
    }
  }
  useLayoutEffect(() => {
    if (visible) reveal(index);
  }, [rows, visible, height, viewport, selected]);
  if (!visible) return null;

  function changeTree(next: string) { setName(next); input.current?.focus(); }
  function toggle(row: Row) {
    if (!branch || !row.end) return;
    const expanded = new Set(branch.expanded);
    if (expanded.has(row.path)) expanded.delete(row.path);
    else expanded.add(row.path);
    const entry = { ...branch, expanded };
    cache.current.set(key, entry);
    setCursor(row.path);
    setBranch(entry);
    input.current?.focus();
  }
  function openDocuments(target: Scope) {
    const key = scopeKey(target);
    const previous = store.get().layouts[key];
    store.dispatch({ type: 'open-path', scope: target });
    const id = store.get().layouts[key].focused;
    if (native && !stage && scope && scopeKey(scope) === key && previous?.frames.some(frame => frame.id === id)) {
      void invoke('desktop_windows', { action: 'focus-canvas', scope: key, id }).catch(report);
    }
  }
  async function choose(path: string, open = false) {
    try {
      if (!showTree) {
        const ws = workspaces.find(w => workspaceAddress(w) === path);
        if (starting) return;
        if (ws?.status === 'inactive') {
          setStarting(path);
          await client.workspaces.start(path);
          if (store.get().menu !== level) return;
        }
        previewWorkspace(path, path === scope?.workspace ? scope.tree : 'context');
        store.dispatch({ type: 'preferences', patch: { menu: 'm2' } });
      } else if (tree) {
        const target: Scope = { mode: 'explorer', workspace, tree: tree.name, treeType: tree.type, path };
        setCursor(path);
        if (open) openDocuments(target);
        else store.dispatch({ type: 'select-path', scope: target });
      }
    } catch (e) { report(e); } finally { setStarting(''); }
  }
  function keyboard(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.altKey && ['KeyW', 'KeyE'].includes(event.code) && tree) {
      event.preventDefault(); event.stopPropagation();
      changeTree(trees[(trees.indexOf(tree) + (event.code === 'KeyW' ? -1 : 1) + trees.length) % trees.length].name);
      return;
    }
    if (event.target !== input.current || event.altKey || event.ctrlKey || event.metaKey || !rows.length) return;
    const row = rows[index];
    let next = index;
    switch (event.key) {
      case 'Enter': event.preventDefault(); void choose(row.path, true); return;
      case ' ': if (query || !showTree) return; event.preventDefault(); void choose(row.path); return;
      case 'Home': if (query) return; next = 0; break;
      case 'End': if (query) return; next = rows.length - 1; break;
      case 'ArrowDown': next = Math.min(rows.length - 1, index + 1); break;
      case 'ArrowUp': next = Math.max(0, index - 1); break;
      case 'PageDown': next = Math.min(rows.length - 1, index + Math.max(1, Math.floor(viewport / height))); break;
      case 'PageUp': next = Math.max(0, index - Math.max(1, Math.floor(viewport / height))); break;
      case 'ArrowRight':
        if (query || !tree || !row.end) return;
        if (branch?.expanded.has(row.path)) next++;
        else toggle(row);
        break;
      case 'ArrowLeft':
        if (query || !tree) return;
        if (row.end && branch?.expanded.has(row.path)) toggle(row);
        else if (row.parent) next = positions.get(row.parent) ?? 0;
        break;
      default: return;
    }
    event.preventDefault();
    reveal(next);
    setCursor(rows[next].path);
  }
  return <aside className="ds-switch" aria-label="Switch context" onKeyDown={keyboard}>
    <header>{showTree && <button className="ds-icon-button" aria-label="Back to workspaces" onClick={() => store.dispatch({ type: 'preferences', patch: { menu: 'm1' } })}><ArrowLeft size={16}/></button>}
      <strong>{showTree ? workspace : 'Workspaces'}</strong>
      <button className="ds-icon-button" aria-label="Refresh navigation" title="Refresh" onClick={reload}><RefreshCw size={14}/></button>
      {(!stage || scope) && <button className="ds-icon-button" aria-label="Close navigation" onClick={dismiss}><X size={16}/></button>}
    </header>
    {showTree && <nav>{trees.map(t => <button key={t.name} aria-pressed={t === tree} onClick={() => changeTree(t.name)}>{t.label || t.name}</button>)}</nav>}
    <label><Search size={16}/><input ref={input} role="combobox" aria-expanded="true" aria-controls="ds-options" aria-haspopup={showTree ? 'tree' : 'listbox'} aria-activedescendant={rows.length ? `ds-opt-${index}` : undefined} aria-label="Filter navigation" placeholder={showTree ? 'Find a path' : 'Find a workspace'} value={query} onChange={e => { setCursor(undefined); setQuery(e.target.value); }}/></label>
    {starting && <p role="status">Starting {starting}…</p>}
    {error && <p role="alert">{error}</p>}
    <div id="ds-options" role={showTree ? 'tree' : 'listbox'} aria-label={showTree ? 'Paths' : 'Workspaces'} ref={list} onScroll={e => setTop(e.currentTarget.scrollTop)}>
      {!rows.length && !error && <p role="status">{busy || (showTree && !branch) ? 'Loading…' : 'No matches'}</p>}
      <div style={{ height: rows.length * height, paddingTop: start * height }} onMouseDown={e => e.preventDefault()} onClick={event => {
        const target = event.target as Element;
        const option = target.closest<HTMLButtonElement>('[data-index]');
        if (!option) return;
        const row = rows[Number(option.dataset.index)];
        if (target.closest('[data-toggle]')) toggle(row);
        else void choose(row.path, event.detail === 2);
      }}>
        {rows.slice(start, end).map((row, offset) => <Option key={row.path} row={row} position={start + offset}
          count={rows.length} selected={start + offset === index} current={!!tree && row.path === active}
          expanded={!!branch?.expanded.has(row.path)} height={height} tree={showTree} filtered={!!filter}/>)}
      </div>
    </div>
    {tree && <output title={rows[index]?.path}>{rows[index]?.path}</output>}
    {tree && <WindowList key={scope && scopeKey(scope)} services={services} open={() => scope && openDocuments(scope)}/>}
    <footer>{tree ? 'Space selects · Enter opens documents' : '↑ ↓ Select · Enter to browse'}</footer>
  </aside>;
}
