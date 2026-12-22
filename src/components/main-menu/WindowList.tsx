import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { AppWindow, Files, Layers, Pin, RefreshCw } from 'lucide-react';
import type { DesktopServices } from '../../shell/integration';
import { scopeKey } from '../../shell/model';
import { native, stage } from '../../shell/native';
import type { Session } from '../settings/ContextWindows';

export function WindowList({ services, open }: { services: DesktopServices; open: () => void }) {
  const { scope, layout, store, report } = services;
  const key = scope && scopeKey(scope);
  const [session, setSession] = useState<Session | null>();
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);
  useEffect(() => {
    if (!native || !key) return;
    let live = true;
    const load = () => {
      void invoke<Session | null>('desktop_windows', { action: 'list', id: '', scope: key })
        .then(value => { if (live) setSession(value); })
        .catch(error => { if (live && !String(error).includes('Choose a context first')) report(error); });
    };
    window.addEventListener('desktop:context-ready', load);
    window.addEventListener('focus', load);
    const timer = setTimeout(load, 0);
    return () => {
      live = false;
      clearTimeout(timer);
      window.removeEventListener('desktop:context-ready', load);
      window.removeEventListener('focus', load);
    };
  }, [key, revision, report]);
  const external = session?.windows.filter(w => w.pinned || w.scope === key) || [];
  const frames = layout?.frames || [];
  function focus(id: string, canvas: boolean) {
    if (canvas) store.dispatch({ type: 'focus-frame', frame: id });
    if (stage) store.dispatch({ type: 'dismiss' });
    if (native && (!canvas || !stage)) {
      void invoke('desktop_windows', { action: canvas ? 'focus-canvas' : 'focus', id, scope: key })
        .catch(report).finally(refresh);
    }
  }
  return <section className="mm-windows" aria-label="Context overview">
    <header>
      <strong>Windows {scope && <small>{frames.length + external.length}</small>}</strong>
      {session && <button className="ds-icon-button" aria-label="Refresh context windows" onClick={refresh}><RefreshCw size={13}/></button>}
      {scope && <button className="mm-docs" onClick={open}><Files size={14}/>Open documents</button>}
    </header>
    {!scope ? <p>Select a path to see its windows.</p> : <>
      <div className="mm-window-path" title={scope.workspace + ':' + scope.path}>{scope.workspace}:{scope.path}</div>
      <div className="mm-window-list">
        {frames.map(frame => {
          const tab = frame.tabs.find(t => t.id === frame.active)!;
          const name = tab.kind === 'content' ? 'Documents' : tab.title;
          return <button key={frame.id} title={frame.source?.path || name} onClick={() => focus(frame.id, true)}>
            <Layers size={14}/><span>{name}</span>{frame.tabs.length > 1 && <small>{frame.tabs.length} tabs</small>}{frame.pinned && <Pin aria-label="Pinned" size={12}/>}
          </button>;
        })}
        {external.map(w => <button key={w.id} title={w.title} onClick={() => focus(w.id, false)}>
          <AppWindow size={14}/><span>{w.title || w.app}</span>{w.minimized && <small>Minimized</small>}{w.pinned && <Pin aria-label="Pinned" size={12}/>}
        </button>)}
        {!frames.length && !external.length && <p>No windows open here.</p>}
      </div>
    </>}
  </section>;
}
