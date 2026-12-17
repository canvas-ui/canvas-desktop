import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Folder, Layers, Search, X } from 'lucide-react';
import { workspaceAddress } from '@web/lib/workspace-address';
import type { TreeNode } from '@web/types/workspace';
import type { WorkspaceTreeSummary } from '@web/services/workspace';
import type { DesktopServices } from './integration';

type Row = { path: string; label: string; depth: number };
type Workspace = { name: string; id: string; label?: string; status: string };
function rowsFor(root: TreeNode, workspace: string) {
  const rows: Row[] = [{ path: '/', label: workspace, depth: 0 }];
  function visit(parent: TreeNode, prefix: string, depth: number) {
    for (const node of parent.children || []) {
      const path = prefix + '/' + node.name;
      rows.push({ path, label: node.label || node.name, depth });
      visit(node, path, depth + 1);
    }
  }
  visit(root, '', 1);
  return rows;
}

// Previewing a workspace or tree doesn't commit navigation until a path is chosen.
export function Switcher({ state, scope, store, client, report }: DesktopServices) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState(scope?.workspace || '');
  const [trees, setTrees] = useState<WorkspaceTreeSummary[]>([]);
  const [name, setName] = useState(scope?.tree || 'context');
  const [paths, setPaths] = useState<Row[]>([]);
  const cached = useRef(new Map<string, Row[]>());
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const level = state.menu;
  const tree = trees.find(t => t.name === name) || trees[0];
  const showTree = level === 'm2' && !!workspace;
  const dismiss = () => store.dispatch({ type: 'dismiss' });
  useEffect(() => {
    if (level === 'hidden') {
      if (workspace !== (scope?.workspace || '')) { setWorkspace(scope?.workspace || ''); setTrees([]); setPaths([]); }
      if (name !== (scope?.tree || 'context')) { setName(scope?.tree || 'context'); setPaths([]); }
      return;
    }
    if (level !== 'm1' && level !== 'm2') return;
    input.current?.focus();
    setQuery(''); setCursor('');
    setError('');
    let live = true;
    setBusy(true);
    async function load() {
      if (!showTree) {
        const result = await client.workspaces.list();
        if (live) setWorkspaces(result);
        return;
      }
      const result = await client.workspaces.trees(workspace);
      if (live) { setTrees(result); if (!result.length) setError('No trees available in this workspace.'); }
    }
    void load().catch(e => { if (live) setError(String(e)); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [level, workspace, client, showTree, scope]);
  useEffect(() => {
    if (!showTree || !tree) return;
    let live = true;
    setError(''); setCursor(''); setQuery('');
    input.current?.focus();
    const key = JSON.stringify([workspace, tree.name]);
    setPaths(cached.current.get(key) || []);
    void import('@web/services/workspace').then(api => api.getCachedWorkspaceTreeByName(workspace, tree.name, { force: true }))
      .then(root => {
        if (!live) return;
        const next = rowsFor(root, workspace);
        cached.current.set(key, next);
        setPaths(next);
      })
      .catch(e => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [workspace, tree?.name, showTree]);
  const rows = useMemo(() => {
    const all = showTree ? paths : workspaces.map(ws => ({ path: workspaceAddress(ws), label: ws.label || ws.name, depth: 0 }));
    const filter = query.trim().toLowerCase();
    return filter ? all.filter(row => (row.path + ' ' + row.label).toLowerCase().includes(filter)) : all;
  }, [showTree, paths, workspaces, query]);
  const selected = cursor || (showTree ? (scope?.workspace === workspace && scope.tree === tree?.name ? scope.path : '/') : workspace);
  const index = Math.max(0, rows.findIndex(row => row.path === selected));
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [index, rows, level]);
  if (level !== 'm1' && level !== 'm2') return null;
  function changeTree(next: string) {
    if (tree?.name !== next) { setPaths([]); setName(next); }
  }
  async function choose(path: string) {
    try {
      if (!showTree) {
        const ws = workspaces.find(w => workspaceAddress(w) === path);
        if (starting) return;
        if (ws?.status === 'inactive') {
          setStarting(path);
          await client.workspaces.start(path);
          if (store.get().menu !== level) return;
        }
        if (path !== workspace) { setTrees([]); setPaths([]); setName('context'); setWorkspace(path); }
        store.dispatch({ type: 'preferences', patch: { menu: 'm2' } });
      } else if (tree) {
        store.dispatch({ type: 'navigate', scope: { mode: 'explorer', workspace, tree: tree.name, treeType: tree.type, path } });
        dismiss();
      }
    } catch (e) { report(e); } finally { setStarting(''); }
  }
  function keyboard(event: React.KeyboardEvent) {
    if (event.altKey && ['KeyW', 'KeyE'].includes(event.code) && tree && showTree) {
      event.preventDefault(); event.stopPropagation();
      changeTree(trees[(trees.indexOf(tree) + (event.code === 'KeyW' ? -1 : 1) + trees.length) % trees.length].name);
    } else if (rows.length && ['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Enter') void choose(rows[index].path);
      else setCursor(rows[(index + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length].path);
    }
  }
  return <div className="ds-shade" onPointerDown={e => { if (e.target === e.currentTarget) dismiss(); }}>
    <aside className="ds-switch" aria-label="Switch context" onKeyDown={e => { if (e.altKey || e.target === input.current) keyboard(e); }}>
      <header>{showTree && <button className="ds-icon-button" aria-label="Workspaces" onClick={() => store.dispatch({ type: 'preferences', patch: { menu: 'm1' } })}><ArrowLeft size={16}/></button>}
        <strong>{showTree ? workspace : 'Workspaces'}</strong><button className="ds-icon-button" aria-label="Close navigation" onClick={dismiss}><X size={16}/></button></header>
      {showTree && <nav>{trees.map(t => <button key={t.name} aria-pressed={t === tree} onClick={() => changeTree(t.name)}>{t.label || t.name}</button>)}</nav>}
      <label><Search size={16}/><input ref={input} role="combobox" aria-expanded="true" aria-controls="ds-options" aria-activedescendant={rows.length ? `ds-opt-${index}` : undefined} aria-label="Filter navigation" placeholder={showTree ? 'Find a path' : 'Find a workspace'} value={query} onChange={e => { setCursor(''); setQuery(e.target.value); }}/></label>
      <div id="ds-options" role="listbox" aria-label={showTree ? 'Paths' : 'Workspaces'} ref={list}>
        {starting && <p role="status">Starting {starting}…</p>}
        {error && <p role="alert">{error}</p>}
        {!rows.length && !error && <p role="status">{busy || (showTree && !paths.length) ? 'Loading…' : 'No matches'}</p>}
        {rows.map(({ path, depth, label }, i) => <button key={path} id={`ds-opt-${i}`} role="option" aria-selected={i === index} title={path} style={{ paddingLeft: 12 + (query ? 0 : Math.min(depth, 9) * 14) }} onClick={() => void choose(path)}>
          {showTree ? <Folder size={15}/> : <Layers size={15}/>}<span>{label}{query && showTree && <small>{path}</small>}</span><ChevronRight size={14}/></button>)}
      </div>
      <footer>↑ ↓ Select · Enter Open {showTree && '· Alt W / E Trees'}</footer>
    </aside>
  </div>;
}
