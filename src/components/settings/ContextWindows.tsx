import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { RefreshCw } from 'lucide-react';
import { scopeKey, type Scope } from '../../shell/model';

type ManagedWindow = {
  id: string; title: string; app: string; scope: string;
  pinned: boolean; minimized: boolean; current: boolean;
};
export type Session = { windows: ManagedWindow[]; capture: boolean };
type Action = 'list' | 'capture' | 'manual' | 'attach' | 'release' | 'pin';

export function ContextWindows({ scope }: { scope: Scope }) {
  const [session, setSession] = useState<Session | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = scopeKey(scope);
  async function change(action: Action, id = '') {
    setBusy(true);
    setError('');
    try { setSession(await invoke<Session | null>('desktop_windows', { action, id, scope: key })); }
    catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void change('list'); }, [key]);
  if (session === null) return null;
  return <section className="ds-context-windows" aria-label="KWin windows">
    <header><strong>Context windows</strong>
      <button className="ds-icon-button" aria-label="Refresh windows" disabled={busy} onClick={() => void change('list')}><RefreshCw size={14}/></button>
    </header>
    <p>{scope.workspace}:{scope.path}</p>
    <label><input type="checkbox" checked={!!session?.capture} disabled={busy || !session}
      onChange={event => void change(event.target.checked ? 'capture' : 'manual')}/> Attach new windows on this desktop automatically</label>
    <p>Ctrl Alt B attaches or releases the focused window. Pins stay visible across contexts. Assignments last until sign-out or quit.</p>
    {error && <p role="alert">{error}</p>}
    <div>{session?.windows.map(w => {
      const here = key === w.scope;
      const owner = w.scope && JSON.parse(w.scope);
      return <label key={w.id}>
        <span title={w.title}>{w.title || w.app}
          <small>{w.minimized ? 'Minimized · ' : ''}{owner ? owner[0] + ':' + owner[3] : w.app}</small>
        </span>
        <select aria-label={'Context for ' + w.title} disabled={busy}
          value={w.pinned ? 'pin' : here ? 'attach' : w.scope ? 'other' : 'release'}
          onChange={event => void change(event.target.value as Action, w.id)}>
          {!here && w.scope && <option disabled value="other">Elsewhere</option>}
          <option value="release">Unmanaged</option>
          <option value="attach">This context</option>
          <option value="pin">Pinned</option>
        </select>
      </label>;
    })}</div>
    {session && !session.windows.length && <p>No other application windows open.</p>}
  </section>;
}
