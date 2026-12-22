import { Activity, useRef, useState } from 'react';
import { ArrowRightLeft, Layers3, Plus, Settings2, Minimize2 } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { CanvasWindow } from '../components/canvas-window/CanvasWindow';
import { Toolbox } from '../components/toolbox/Toolbox';
import { MainMenu } from '../components/main-menu/MainMenu';
import { documentFrame, scopeKey, type Scope } from './model';
import type { DesktopServices } from './integration';
import './stage.css';

function Panels({ warm, ...services }: DesktopServices & { warm?: Scope }) {
  const { scope, layout, store } = services;
  const key = scope ? scopeKey(scope) : '';
  const container = useRef<HTMLDivElement>(null);
  const frames = layout?.frames.filter(f => layout.arrangement !== 'focus' || f.pinned || f.id === layout.focused) || [];
  // Key the live surface by frame, even when its placement changes context.
  const previous = warm && services.state.layouts[scopeKey(warm)];
  const savedDocument = documentFrame(layout) && documentFrame(previous);
  const retained = previous && previous.frames.length <= 4
    ? previous.frames.filter(f => f !== savedDocument && !f.tabs.some(t => t.kind === 'terminal' || t.kind === 'browser')) : [];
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
    {[...frames, ...retained].map((frame, i) => <Activity key={frame.id} mode={i < frames.length ? 'visible' : 'hidden'}>
      <CanvasWindow frame={frame} services={i < frames.length ? services : { ...services, scope: warm, layout: previous }}/>
    </Activity>)}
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
  const open = () => store.dispatch({ type: 'menu', mode: 'show' });
  // Keep the last mounted context warm, without loading it on a cold start.
  const [initialPrevious] = useState(() => state.previous);
  const warm = state.previous !== initialPrevious ? state.previous : undefined;
  return <>
    {scope && <main className="ds-stage">
      <header className="ds-bar">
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
      <Panels {...services} warm={warm}/>
    </main>}
    {scope && <Toolbox {...services}/>}
    <div hidden={!!scope && state.menu === 'hidden'} className={scope && layout?.frames.length ? 'ds-shade' : 'ds-home'} onPointerDown={e => { if (e.target === e.currentTarget) store.dispatch({ type: 'dismiss' }); }}><MainMenu {...services}/></div>
  </>;
}
