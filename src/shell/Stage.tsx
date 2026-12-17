import { Activity, useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Layers3, Menu, Plus, Settings2, Minimize2 } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { CanvasWindow } from '../components/canvas-window/CanvasWindow';
import { Toolbox } from '../components/toolbox/Toolbox';
import { MainMenu } from '../components/main-menu/MainMenu';
import { scopeKey, type Scope } from './model';
import type { DesktopServices } from './integration';
import { Switcher } from './Switcher';
import './stage.css';

function Panels(services: DesktopServices) {
  const { scope, layout, store } = services;
  const key = scope ? scopeKey(scope) : '';
  const container = useRef<HTMLDivElement>(null);
  const frames = layout?.frames.filter(f => layout.arrangement !== 'focus' || f.pinned || f.id === layout.focused) || [];
  const split = layout?.arrangement === 'columns' && frames.length === 2;
  const percent = layout?.split ?? 50;
  const resize = (percent: number) => store.dispatch({ type: 'split', key, percent });
  const drag = (event: React.PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const rect = container.current!.getBoundingClientRect();
    resize(Math.round(100 * (event.clientX - rect.left) / rect.width));
  };
  return <div ref={container} className={`ds-canvas-stage ds-arrangement-${layout?.arrangement || 'columns'}`}
    style={split ? { gridTemplateColumns: `minmax(0,${percent}fr) minmax(0,${100-percent}fr)` } : undefined}>
    {frames.map(frame => <CanvasWindow key={frame.id} frame={frame} services={services} />)}
    {split && <div role="separator" aria-label="Resize canvases" aria-orientation="vertical" tabIndex={0} aria-valuemin={20} aria-valuemax={80} aria-valuenow={percent}
      style={{ left: `calc((100% - var(--ds-gap)) * ${percent / 100})` }}
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag} onDoubleClick={() => resize(50)}
      onKeyDown={e => { if (['ArrowLeft','ArrowRight'].includes(e.key) && !e.altKey) { e.preventDefault(); resize(percent + (e.key === 'ArrowLeft' ? -5 : 5)); } }} />}
    {!frames.length && <div className="ds-empty"><Layers3 size={36} strokeWidth={1.3}/><h1>{scope ? 'An empty canvas' : 'Choose a workspace'}</h1>
      <button className="ds-primary" onClick={() => store.dispatch(scope ? { type: 'open-canvas', key, kind: 'content' } : { type: 'menu', mode: 'show' })}><Plus size={15}/>{scope ? 'Open a canvas' : 'Workspaces'}</button></div>}
  </div>;
}

export function Stage(services: DesktopServices) {
  const { state, scope, layout, store, native, report } = services;
  const [apps, setApps] = useState(false);
  const switcher = !apps && state.menu !== 'm0';
  useEffect(() => { if (state.menu === 'hidden') setApps(false); }, [state.menu]);
  const open = () => store.dispatch({ type: 'menu', mode: 'show' });
  // Keep the last mounted context warm, without loading it on a cold start.
  const [initialPrevious] = useState(() => state.previous);
  const warm = state.previous !== initialPrevious ? state.previous : undefined;
  const locations = [scope, warm].filter((s): s is Scope => !!s);
  return <>
    <main className="ds-stage">
      <header className="ds-bar">
        <button className="ds-icon-button" aria-label="Applications" onClick={() => { setApps(true); store.dispatch({ type: 'preferences', patch: { menu: 'm0' } }); }}><Menu size={17}/></button>
        <button className="ds-path" onClick={open} aria-label="Navigate contexts" title="Navigate contexts · Alt+Left">
          <strong>{scope?.workspace || 'Workspaces'}</strong>{scope?.workspace && <span>{scope.tree} {scope.path}</span>}
        </button>
        {state.previous && <button className="ds-icon-button" title={`Return to ${state.previous.workspace}:${state.previous.path} · Alt+Right`} aria-label="Previous context" onClick={() => store.dispatch({ type: 'navigate', scope: state.previous! })}><ArrowRightLeft size={15}/></button>}
        {layout && layout.frames.length > 1 && <select aria-label="Focused canvas" value={layout.focused} onChange={e => store.dispatch({ type: 'focus-frame', frame: e.target.value })}>
          {layout.frames.map((f,i) => <option key={f.id} value={f.id}>{i+1} · {f.tabs.find(t => t.id === f.active)?.title || 'Canvas'}</option>)}
        </select>}
        <button className="ds-icon-button" aria-label="Desktop settings" onClick={services.settings}><Settings2 size={16}/></button>
        {native && <button className="ds-icon-button" aria-label="Minimize desktop" onClick={() => void getCurrentWindow().minimize().catch(report)}><Minimize2 size={15}/></button>}
      </header>
      {!scope && <Panels {...services}/>}
      {locations.map(s => {
        const active = s === scope;
        const saved = state.layouts[scopeKey(s)];
        if (!active && (!saved || saved.frames.length > 4 || saved.frames.some(f => f.tabs.some(t => t.kind === 'terminal' || t.kind === 'browser')))) return null;
        return <Activity key={scopeKey(s)} mode={active ? 'visible' : 'hidden'}><Panels {...services} layout={saved} scope={s}/></Activity>;
      })}
    </main>
    <Toolbox {...services}/>
    {switcher && <Switcher key={scope?.workspace || ''} {...services}/>}
    {(apps || state.menu === 'm0') && state.menu !== 'hidden' && <div className="ds-shade" onPointerDown={e => { if (e.target === e.currentTarget) store.dispatch({ type: 'dismiss' }); }}><MainMenu {...services}/></div>}
  </>;
}
