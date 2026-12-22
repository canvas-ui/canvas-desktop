import { createCommandQueue } from './command-queue';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { scopeKey, type DesktopState } from './model';

export const native = isTauri();
export const surface = new URLSearchParams(location.search).get('surface') || 'desktop';
export const stage = surface === 'desktop' && (!native || localStorage.getItem('desktop.presentation') === 'stage');
// The host webview shares its label with its window; page webviews hang below it.
export const windowLabel = native ? getCurrentWindow().label : '';
// Only visited tabs have a native renderer. Keep four hidden pages warm.
export const observedPages = new Map<string, string>();
function stagePages(saved: string[], visible: string[]) {
  const active = new Set(visible);
  const known = new Set(saved);
  for (const id of active) {
    const url = observedPages.get(id);
    if (!url) continue;
    observedPages.delete(id);
    observedPages.set(id, url);
  }
  let remaining = 4;
  for (const id of [...observedPages.keys()].reverse()) {
    if (!known.has(id) || (!active.has(id) && --remaining < 0)) observedPages.delete(id);
  }
  return [...new Set([...observedPages.keys(), ...active])];
}
let pending = Promise.resolve();
let revision = 0;
export function syncWindows(state: DesktopState, namespace: string, browserTabs: string[]) {
  if (!native || surface !== 'desktop') return Promise.resolve();
  const current = ++revision;
  const key = state.scope ? scopeKey(state.scope) : '';
  const layout = state.layouts[key];
  const frames = layout?.frames.map(frame => {
    const tab = frame.tabs.find(tab => tab.id === frame.active)!;
    const source = frame.source || state.scope;
    const title = tab.kind === 'content' && source ? `${source.workspace}:${source.path}` : tab.title;
    return { id: frame.id, kind: tab.kind, pinned: !!frame.pinned, title: title || 'Canvas' };
  }) || [];
  const request = { stage, browserTabs, namespace, scope: key, frames, focused: layout?.focused || '', arrangement: layout?.arrangement || 'columns', gap: state.gap, autoTile: state.autoTile, placement: state.placement, menu: state.menu, toolboxOpen: state.toolbox.open };
  if (stage) {
    const visible = layout?.frames.filter(f => layout.arrangement !== 'focus' || f.pinned || f.id === layout.focused)
      .flatMap(f => f.tabs.filter(t => t.id === f.active && t.kind === 'browser').map(t => t.id)) || [];
    request.browserTabs = stagePages(request.browserTabs, visible);
    return enqueuePage(windowLabel, () => invoke('desktop_sync', { request }));
  }
  const result = pending.catch(() => {}).then(async () => { if (current === revision && await invoke<boolean>('desktop_sync', { request })) await invoke('desktop_prepare', { namespace }); });
  pending = result;
  return result;
}
export const tileWindows = () => native && !stage ? invoke('desktop_tile') : Promise.resolve();
export async function stopWindows() {
  observedPages.clear();
  if (native) await enqueuePage(windowLabel, () => invoke('desktop_hide_surfaces'));
}

// Web pages inside a canvas: one native page webview per URL tab.
const enqueuePage = createCommandQueue();
const page = (command: string, args: Record<string, unknown>) => native ? enqueuePage(String(args.window), () => invoke(command, args)) : Promise.resolve();
type PageRect = { x: number; y: number; width: number; height: number };
export const pageOpen = (window: string, tab: string, url: string, chrome: number, bounds?: PageRect) => page('desktop_url_open', { window, tab, url, chrome, bounds });
export const pageShow = (window: string, tab: string, chrome: number, bounds?: PageRect) => page('desktop_url_show', { window, tab, chrome, bounds });
export const pageHide = (window: string, tab: string) => page('desktop_url_hide', { window, tab });
export const pageAction = (window: string, tab: string, action: 'back' | 'forward' | 'reload' | 'stop') => page('desktop_url_action', { window, tab, action });
