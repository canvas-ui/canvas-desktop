import { getCurrentWindow } from '@tauri-apps/api/window';
import { tabShortcut } from '../../shell/tab-shortcuts';
import { AppletTargetProvider } from '@web/components/toolbox/applets/applet-target';
import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { ArrowLeft, ArrowRight, ListTodo, File, FileText, Globe, Layers3, Mail, MessageSquare, PanelsTopLeft, Plus, RefreshCw, X, Columns2, ExternalLink, Square, Pin, TerminalSquare } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { pathRoute, type Canvas, type CanvasKind } from '../../desktop-state';
import { browserCanvas, routeScope, scopeKey, webCanvas, webTitle, type Frame } from '../../shell/model';
import type { DesktopAction } from '../../shell/actions';
import type { DesktopServices } from '../../shell/integration';
import { observedPages as observed, stage, native, windowLabel, pageAction, pageHide, pageOpen, pageShow } from '../../shell/native';
import { ResizeEdges, WindowControls, useWindowChrome } from '../../shell/chrome';
import './canvas-window.css';

const TerminalApplet = lazy(() => import('@web/components/toolbox/applets/TerminalApplet').then(module => ({ default: module.TerminalApplet })));
const WebCanvas = lazy(() => import('./WebCanvas'));
export const canvasIcons = { content: Layers3, notes: FileText, emails: Mail, tasks: ListTodo, messages: MessageSquare, files: File, tabs: Globe, browser: Globe, web: PanelsTopLeft, terminal: TerminalSquare };
export const canvasNames: Record<CanvasKind, string> = { content: 'Canvas', notes: 'Notes', emails: 'Email', tasks: 'Tasks', messages: 'Messages', files: 'Files', tabs: 'Saved tabs', browser: 'Web page', web: 'Web UI', terminal: 'Terminal' };
type PageEvent = { tab: string; url?: string; title?: string; loading?: boolean };
/** Addresses typed without a scheme are websites. */
function normalizeAddress(input: string): string {
  const value = input.trim();
  if (!value) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

export const CanvasWindow = memo(function CanvasWindow({ frame, services }: { frame: Frame; services: DesktopServices }) {
  const { store, layout, report } = services;
  const scope = frame.source || services.scope;
  const canvas = frame.tabs.find(tab => tab.id === frame.active)!;
  const [error, setError] = useState('');
  const [pageLoading, setPageLoading] = useState<Record<string, boolean>>({});
  const [chromeHeight, setChromeHeight] = useState(0);
  const chromeRef = useRef<HTMLDivElement>(null);
  const stripDrag = useRef<{ x: number; y: number } | undefined>(undefined);
  const chrome = useWindowChrome(report);
  useEffect(() => {
    chromeRef.current?.querySelector('.cw-tab.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [canvas.id]);
  const key = services.scope ? scopeKey(services.scope) : '';
  const change = useCallback((action: DesktopAction) => {
    try { store.dispatch(action); } catch (e) { report(e); }
  }, [store, report]);
  // Per-tab back stack for the web UI's own back buttons (not persisted).
  const history = useRef(new Map<string, string[]>());
  const webLocation = canvas.kind === 'web' ? canvas.location || '/home' : scope ? pathRoute(scope.workspace, scope.tree, scope.path) + (canvas.location?.match(/[?#].*$/)?.[0] || '') : '/';
  /** The web UI navigated inside this tab: tree paths switch the desktop context, anything else stays a web tab. */
  const webNavigate = useCallback((next: string, record = true) => {
    if (next === webLocation) return;
    if (record) history.current.set(canvas.id, [...(history.current.get(canvas.id) || []), webLocation].slice(-50));
    const target = scope && routeScope(next, tree => tree === scope.tree ? scope.treeType : tree === 'context' ? 'context' : 'directory');
    if (target && !frame.pinned && canvas.kind !== 'web') { try { store.dispatch({ type: 'navigate', scope: target, location: next, frame: frame.id, tab: canvas.id }); } catch (e) { report(e); } return; }
    change({ type: 'patch-tab', key, frame: frame.id, tab: canvas.id, patch: { kind: 'web', location: next, title: webTitle(next) } });
  }, [webLocation, scope, canvas.kind, canvas.id, frame.id, frame.pinned, key, store, change, report]);
  const webBack = useCallback((delta: number) => {
    const stack = history.current.get(canvas.id) || [];
    const previous = stack[stack.length + Math.min(-1, delta)];
    if (previous === undefined) return;
    history.current.set(canvas.id, stack.slice(0, stack.length + Math.min(-1, delta)));
    webNavigate(previous, false);
  }, [canvas.id, webNavigate]);
  const close = (tabId: string) => { try { store.dispatch({ type: 'close-tab', key, frame: frame.id, tab: tabId }); } catch (error) { report(error); } };
  const windowView = useMemo(() => ({
    pinned: !!frame.pinned, view: canvas.view, documentLayout: canvas.documentLayout,
    selectView: (view: NonNullable<Canvas['view']>) => { if (JSON.stringify(canvas.view) !== JSON.stringify(view)) change({ type: 'patch-tab', key, frame: frame.id, tab: canvas.id, patch: { view } }); },
    selectDocumentLayout: (documentLayout: Canvas['documentLayout']) => change({ type: 'patch-tab', key, frame: frame.id, tab: canvas.id, patch: { documentLayout } }),
  }), [frame.pinned, canvas.view, canvas.documentLayout, canvas.id, key]);
  /** Open a canvas from this frame: tab by default, to the side on shift. */
  const open = useCallback((next: Canvas, side: boolean) => {
    change({ type: 'open-tab', key, canvas: next, frame: frame.id, side });
    if (side) services.tile();
  }, [change, key, frame.id, services.tile]);
  const openWeb = useCallback((entry: { location: string; title: string }, side: boolean) => open(webCanvas(entry.location, entry.title), side), [open]);
  useEffect(() => {
    if (!native) return;
    // Page webviews report back to the host webview of their own window.
    const listeners = [listen<string>('desktop:url-focus', ({ payload }) => {
      if (frame.tabs.some(tab => tab.id === payload)) change({ type: 'focus-frame', frame: frame.id });
    }, { target: windowLabel }), listen<PageEvent>('desktop:url', ({ payload }) => {
      if (!frame.tabs.some(tab => tab.id === payload.tab)) return;
      if (payload.loading !== undefined) setPageLoading(old => ({ ...old, [payload.tab]: payload.loading! }));
      const patch: Partial<Canvas> = {};
      if (payload.url) { observed.set(payload.tab, payload.url); patch.url = payload.url; }
      if (payload.title?.trim()) patch.title = payload.title.trim();
      if (Object.keys(patch).length) change({ type: 'patch-tab', key, frame: frame.id, tab: payload.tab, patch });
    }, { target: windowLabel }), listen<{ tab: string; url: string }>('desktop:url-open', ({ payload }) => {
      if (frame.tabs.some(tab => tab.id === payload.tab)) open(browserCanvas(payload.url), false);
    }, { target: windowLabel })];
    return () => listeners.forEach(promise => { void promise.then(unlisten => unlisten()).catch(() => {}); });
  }, [frame.id, frame.tabs.map(tab => tab.id).join(), key]);
  useEffect(() => {
    const element = chromeRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setChromeHeight(element.offsetHeight));
    observer.observe(element);
    setChromeHeight(element.offsetHeight);
    return () => observer.disconnect();
  }, []);
  async function browseExternally(url: string) {
    try {
      const parsed = new URL(normalizeAddress(url));
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Use an HTTP or HTTPS address without credentials.');
      if (native) await invoke('open_browser', { url: parsed.href });
      else window.open(parsed.href, '_blank', 'noopener,noreferrer');
    } catch (e) { setError(String(e)); }
  }
  const focused = layout?.focused === frame.id;
  const browser = canvas.kind === 'browser';
  const terminal = canvas.kind === 'terminal';
  const web = !browser && !terminal;
  return <section className={`cw-window ${focused ? 'is-focused' : ''} ${browser ? 'is-browser' : ''} ${web || terminal ? 'is-web' : ''}`} aria-label={`${canvasNames[canvas.kind]} canvas`} onPointerDown={() => { if (!focused) { try { store.dispatch({ type: 'focus-frame', frame: frame.id }); } catch (error) { report(error); } } }} onClickCapture={event => {
    // Web links open inside the canvas: a tab here, or beside it with shift.
    const link = (event.target as Element).closest('a[href]');
    const href = link?.getAttribute('href') || '';
    if (link && /^https?:\/\//i.test(href)) { event.preventDefault(); event.stopPropagation(); open(browserCanvas(href, link.textContent?.trim() || undefined), event.shiftKey); }
  }}>
    <ResizeEdges chrome={chrome} />
    <div className="cw-chrome" ref={chromeRef}>
      <header className="cw-titlebar" onPointerDown={chrome.drag}>
        <div className="cw-tabs" role="tablist" aria-label="Canvas tabs" onPointerDown={event => { if (event.target === event.currentTarget) { event.stopPropagation(); stripDrag.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); } }} onPointerUp={() => { stripDrag.current = undefined; }} onPointerMove={event => {
          const start = stripDrag.current;
          if (chrome.native && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) { stripDrag.current = undefined; event.currentTarget.releasePointerCapture(event.pointerId); void getCurrentWindow().startDragging().catch(report); }
        }} onDoubleClick={event => { if (event.target === event.currentTarget) { event.stopPropagation(); open(browserCanvas(), false); } }} onDragOver={event => { if (event.dataTransfer.types.includes('application/x-canvas-tab')) event.preventDefault(); }} onDrop={event => {
          const raw = event.dataTransfer.getData('application/x-canvas-tab');
          if (!raw) return;
          event.preventDefault(); event.stopPropagation();
          try { const from = JSON.parse(raw); if (from.scope === key) change({ type: 'move-tab', key, source: from.frame, tab: from.tab, target: frame.id, before: (event.target as Element).closest<HTMLElement>('[data-tab]')?.dataset.tab }); } catch (error) { report(error); }
        }}>{frame.tabs.map(tab => {
          const Icon = canvasIcons[tab.kind];
          return <div className={`cw-tab ${tab.id === canvas.id ? 'is-active' : ''}`} key={tab.id} data-tab={tab.id} draggable onDragStart={event => { if (chrome.native && frame.tabs.length === 1) { event.preventDefault(); void getCurrentWindow().startDragging().catch(report); return; } event.dataTransfer.setData('application/x-canvas-tab', JSON.stringify({ scope: key, frame: frame.id, tab: tab.id })); event.dataTransfer.effectAllowed = 'move'; }} onDragEnd={event => {
              if (event.dataTransfer.dropEffect === 'none' && (event.clientX < 0 || event.clientY < 0 || event.clientX > window.innerWidth || event.clientY > window.innerHeight)) change({ type: 'detach-tab', key, frame: frame.id, tab: tab.id });
            }} onAuxClick={event => { if (event.button === 1) { event.preventDefault(); close(tab.id); } }}>
            <button role="tab" aria-selected={tab.id === canvas.id} title={tab.kind === 'browser' ? tab.url || tab.title : tab.kind === 'web' ? tab.location : undefined} onClick={() => change({ type: 'activate-tab', key, frame: frame.id, tab: tab.id })}><Icon size={14} className={pageLoading[tab.id] ? 'ds-spin' : ''} /><span>{tab.kind === 'content' ? scope?.path.split('/').filter(Boolean).slice(-1)[0] || scope?.workspace || 'Canvas' : tab.title}</span></button>
            <button className="cw-close-tab" title={`Close ${tab.title} tab`} aria-label={`Close ${tab.title} tab`} onClick={() => close(tab.id)}><X size={12} /></button>
          </div>;
        })}</div>
        <button className="ds-icon-button" aria-label="New tab" title="New tab · Ctrl+T · Shift to open beside" onClick={event => open(browserCanvas(), event.shiftKey)}><Plus size={16} /></button>
        {frame.tabs.length > 1 && <button className="ds-icon-button" aria-label="Move tab to its own canvas" title="Move tab to its own canvas" onClick={() => change({ type: 'detach-tab', key, frame: frame.id, tab: canvas.id })}><ExternalLink size={15} /></button>}
        <button className="ds-icon-button" aria-label="Reuse window across navigation" aria-pressed={!!frame.pinned} title={frame.pinned ? 'Unpin canvas' : 'Keep this canvas and view while navigating'} onClick={() => change({ type: 'pin-frame', key, frame: frame.id })}><Pin size={15} fill={frame.pinned ? 'currentColor' : 'none'} /></button>
        {!stage && <button className="ds-icon-button" aria-label="Tile canvas windows" title="Tile canvas windows" onClick={services.tile}><Columns2 size={15} /></button>}
        <WindowControls chrome={chrome} />
      </header>
      {browser && <PageTab key={canvas.id} layoutKey={key} frame={frame} canvas={canvas} active={!stage || focused} loading={!!pageLoading[canvas.id]} change={change} report={report} externally={browseExternally} drag={chrome.drag} />}
    </div>
    <div className="cw-content" role="tabpanel">
      {terminal && scope ? <AppletTargetProvider target={{ mode: 'workspace', workspaceName: scope.workspace, treeName: scope.tree, treeType: scope.treeType as 'context' | 'directory', path: scope.path }}><Suspense fallback={<div className="cw-empty" role="status">Opening terminal…</div>}><TerminalApplet /></Suspense></AppletTargetProvider> : web ? <Suspense fallback={<div className="cw-empty" role="status"><Layers3 size={38} strokeWidth={1} /><p>Opening the canvas…</p></div>}><WebCanvas key={canvas.id} location={webLocation} onNavigate={webNavigate} onBack={webBack} kind={canvas.kind} windowView={windowView} open={openWeb} /></Suspense> : browser ? canvas.url ? native ? <PageHost key={canvas.id} canvas={canvas} height={chromeHeight} covered={services.covered} report={report}/> : <iframe className="cw-page" src={canvas.url} title={canvas.title} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" /> : <div className="cw-empty"><Globe size={36} strokeWidth={1} /><h2>A window to the web</h2><p>Enter an address above to open a website in this tab.</p></div> : null}
    </div>
    {error && browser && <div className="ds-error" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
  </section>;
}, (previous, next) => previous.frame === next.frame
  && previous.services.covered === next.services.covered
  && previous.services.scope === next.services.scope
  && (previous.services.layout?.focused === previous.frame.id) === (next.services.layout?.focused === next.frame.id)
  && previous.services.store === next.services.store
  && previous.services.report === next.services.report
  && previous.services.tile === next.services.tile);

/** Only mounted, visible tabs allocate a child webview. */
function PageHost({ canvas, height, covered, report }: { canvas: Canvas; height: number; covered: boolean; report: DesktopServices['report'] }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    const url = canvas.url;
    if (!element || !url || covered) return;
    let last = '';
    let queued = 0;
    const place = () => {
      const rect = element.getBoundingClientRect();
      const bounds = stage ? { x: Math.round(rect.left), y: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) } : undefined;
      const signature = JSON.stringify(bounds || height);
      if (last === signature) return;
      last = signature;
      if (bounds && (!bounds.width || !bounds.height || rect.left < 0 || rect.top < 0 || rect.bottom > innerHeight + 1 || rect.right > innerWidth + 1)) {
        void pageHide(windowLabel, canvas.id).catch(report);
        return;
      }
      const open = observed.get(canvas.id) !== url;
      if (open) observed.set(canvas.id, url);
      void (open ? pageOpen(windowLabel, canvas.id, url, height, bounds) : pageShow(windowLabel, canvas.id, height, bounds)).catch(error => {
        observed.delete(canvas.id); report(error);
      });
    };
    function schedule() {
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(place);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(queued);
    };
  }, [canvas.url, canvas.id, covered, height, report]);
  useEffect(() => {
    if (!covered) return () => { void pageHide(windowLabel, canvas.id).catch(report); };
  }, [canvas.id, covered, report]);
  return <div ref={host} className="cw-page-host" aria-label={`Page ${canvas.url}`}/>;
}

/** One native page webview per URL tab; the address bar lives in the chrome. */
function PageTab({ layoutKey, frame, canvas, active, loading, change, report, externally, drag }: { layoutKey: string; frame: Frame; canvas: Canvas; active: boolean; loading: boolean; change: (action: DesktopAction) => void; report: (error: unknown) => void; externally: (url: string) => void; drag: (event: React.PointerEvent) => void }) {
  const [draft, setDraft] = useState(canvas.url || '');
  const address = useRef<HTMLInputElement>(null);
  useEffect(() => { if (active && !canvas.url) address.current?.focus(); }, [active, canvas.url]);
  useEffect(() => {
    if (!active) return;
    const run = (name: string) => {
      if (name === 'address') { address.current?.focus(); address.current?.select(); }
      else if (native && canvas.url && ['reload', 'back', 'forward'].includes(name)) void pageAction(windowLabel, canvas.id, name as 'reload' | 'back' | 'forward').catch(report);
    };
    const keyboard = (event: KeyboardEvent) => { const name = tabShortcut(event); if (name && ['address', 'reload', 'back', 'forward'].includes(name)) { event.preventDefault(); run(name); } };
    window.addEventListener('keydown', keyboard);
    const listener = native ? listen<string>('desktop:tab-action', ({ payload }) => run(payload), { target: windowLabel }) : undefined;
    return () => { window.removeEventListener('keydown', keyboard); void listener?.then(unlisten => unlisten()); };
  }, [active, canvas.id, canvas.url]);
  useEffect(() => setDraft(canvas.url || ''), [canvas.url]);
  const action = (name: 'back' | 'forward' | 'reload' | 'stop') => { if (native && canvas.url) void pageAction(windowLabel, canvas.id, name).catch(report); };
  return <form className="cw-address" onPointerDown={drag} onSubmit={event => {
    event.preventDefault();
    const url = normalizeAddress(draft);
    if (url) change({ type: 'patch-tab', key: layoutKey, frame: frame.id, tab: canvas.id, patch: { url, title: url === canvas.url ? canvas.title : browserCanvas(url).title } });
  }}>
    <button type="button" className="ds-icon-button" aria-label="Back" title="Back" disabled={!canvas.url} onClick={() => action('back')}><ArrowLeft size={15} /></button>
    <button type="button" className="ds-icon-button" aria-label="Forward" title="Forward" disabled={!canvas.url} onClick={() => action('forward')}><ArrowRight size={15} /></button>
    <button type="button" className="ds-icon-button" aria-label={loading ? 'Stop loading' : 'Reload page'} title={loading ? 'Stop' : 'Reload'} disabled={!canvas.url} onClick={() => action(loading ? 'stop' : 'reload')}>{loading ? <Square size={12} /> : <RefreshCw size={14} />}</button>
    <input ref={address} aria-label="Page address" value={draft} onChange={event => setDraft(event.target.value)} onFocus={event => event.currentTarget.select()} placeholder="Enter a website address" spellCheck={false} inputMode="url" />
    <button type="button" className="ds-icon-button" aria-label="Open in a separate browser window" title="Open in a separate browser window" disabled={!canvas.url} onClick={() => externally(canvas.url!)}><ExternalLink size={14} /></button>
  </form>;
}
