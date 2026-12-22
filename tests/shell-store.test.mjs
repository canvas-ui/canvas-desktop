import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesktopStore } from '../src/shell/store.ts';
import { initialState, navigate, scopeKey } from '../src/shell/model.ts';

const scope = { mode: 'explorer', workspace: 'universe', tree: 'context', treeType: 'context', path: '/mail' };
const key = 'desktop.shell.v2:test';
function storage() {
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  return values;
}

test('a saved stale focus is repaired without losing the layout or blocking menu updates', () => {
  const values = storage();
  const saved = navigate(initialState(), scope);
  const layout = saved.layouts[scopeKey(scope)];
  layout.frames[0].pinned = true;
  layout.focused = 'closed-window';
  values.set(key, JSON.stringify(saved));
  const store = createDesktopStore('test');
  assert.equal(store.error(), '');
  assert.deepEqual(store.get().layouts[scopeKey(scope)].frames, layout.frames);
  assert.equal(store.get().layouts[scopeKey(scope)].focused, layout.frames[0].id);
  assert.equal(JSON.parse(values.get(key)).layouts[scopeKey(scope)].focused, layout.frames[0].id);
  store.dispatch({ type: 'preferences', patch: { menu: 'm1' } });
  assert.equal(store.get().menu, 'm1');
});

test('invalid updates never replace the saved layout', () => {
  const values = storage();
  const store = createDesktopStore('test');
  store.dispatch({ type: 'navigate', scope });
  const before = values.get(key);
  assert.throws(() => store.dispatch({ type: 'preferences', patch: { gap: -1 } }));
  assert.equal(values.get(key), before);
  assert.equal(store.get().gap, 16);
});

test('local preferences and repeated metadata preserve frame identity', () => {
  storage();
  const store = createDesktopStore('test');
  store.dispatch({ type: 'navigate', scope });
  const frame = store.get().layouts[scopeKey(scope)].frames[0];
  store.dispatch({ type: 'preferences', patch: { menu: 'm0' } });
  assert.equal(store.get().layouts[scopeKey(scope)].frames[0], frame);
  const before = store.get();
  store.dispatch({ type: 'preferences', patch: { menu: 'm0' } });
  assert.equal(store.get(), before);
});

test('another webview can update preferences without replacing unchanged frames', () => {
  const values = storage();
  const store = createDesktopStore('test');
  store.dispatch({ type: 'navigate', scope });
  const frame = store.get().layouts[scopeKey(scope)].frames[0];
  const remote = JSON.parse(values.get(key));
  remote.toolbox.open = true;
  values.set(key, JSON.stringify(remote));
  store.dispatch({ type: 'preferences', patch: { menu: 'm0' } });
  assert.equal(store.get().toolbox.open, true);
  assert.equal(store.get().layouts[scopeKey(scope)].frames[0], frame);
  assert.equal(JSON.parse(values.get(key)).toolbox.open, true);
});

function peers() {
  const queue = [], handlers = new Map(), errors = [];
  globalThis.window = new EventTarget();
  function peer(id, seed) {
    const values = storage();
    if (seed) values.set(key, JSON.stringify(seed));
    let writes = 0;
    const set = localStorage.setItem;
    localStorage.setItem = (key, value) => { writes++; set(key, value); };
    const channel = {
      owner: id === 'main',
      receive: callback => { handlers.set(id, callback); return () => handlers.delete(id); },
      send: async message => { queue.push([id, structuredClone(message)]); },
      report: error => errors.push(String(error)),
    };
    const store = createDesktopStore('test', channel);
    const unsubscribe = store.subscribe(() => {});
    return { store, values, writes: () => writes, close: () => { unsubscribe(); store.dispose(); } };
  }
  function flush() {
    for (let guard = 0; queue.length && guard < 100; guard++) {
      const [id, message] = queue.shift();
      if (id === 'main') { for (const [name, handle] of handlers) if (name !== 'main') handle(message); }
      else handlers.get('main')?.(message);
    }
    assert.equal(queue.length, 0);
    assert.deepEqual(errors, []);
  }
  return { peer, flush };
}

test('stale window metadata cannot overwrite a tab created by the authoritative host', () => {
  const { peer, flush } = peers();
  const main = peer('main');
  main.store.dispatch({ type: 'navigate', scope });
  const child = peer('canvas', main.store.get());
  flush();
  const layoutKey = scopeKey(scope);
  const frame = child.store.get().layouts[layoutKey].frames[0];
  main.store.dispatch({ type: 'shortcut', action: 'new-tab' });
  child.store.dispatch({ type: 'patch-tab', key: layoutKey, frame: frame.id, tab: frame.active, patch: { view: { id: 'all', name: 'All', kind: 'documents' } } });
  flush();
  assert.equal(main.store.get().layouts[layoutKey].frames[0].tabs.length, 2);
  assert.deepEqual(child.store.get(), main.store.get());
  assert.equal(child.writes(), 0);
  main.close(); child.close();
});

test('concurrent windows keep every new tab and acknowledge optimistic actions once', () => {
  const { peer, flush } = peers();
  const main = peer('main');
  main.store.dispatch({ type: 'navigate', scope });
  const first = peer('first', main.store.get()), second = peer('second', main.store.get());
  flush();
  first.store.dispatch({ type: 'shortcut', action: 'new-tab' });
  second.store.dispatch({ type: 'shortcut', action: 'new-tab' });
  first.store.dispatch({ type: 'toolbox', patch: { open: true } });
  flush();
  assert.equal(main.store.get().layouts[scopeKey(scope)].frames[0].tabs.length, 3);
  assert.deepEqual(first.store.get(), main.store.get());
  assert.deepEqual(second.store.get(), main.store.get());
  assert.equal(first.writes() + second.writes(), 0);
  main.close(); first.close(); second.close();
});

test('a native focus action reaches the owner even when the window snapshot still shows it focused', () => {
  const { peer, flush } = peers();
  const main = peer('main');
  main.store.dispatch({ type: 'navigate', scope });
  main.store.dispatch({ type: 'open-canvas', kind: 'notes' });
  const frames = main.store.get().layouts[scopeKey(scope)].frames;
  main.store.dispatch({ type: 'focus-frame', frame: frames[0].id });
  const child = peer('first', main.store.get());
  flush();
  main.store.dispatch({ type: 'focus-frame', frame: frames[1].id });
  child.store.dispatch({ type: 'focus-frame', frame: frames[0].id });
  flush();
  assert.equal(main.store.get().layouts[scopeKey(scope)].focused, frames[0].id);
  assert.deepEqual(child.store.get(), main.store.get());
  main.close(); child.close();
});

test('fullscreen navigation keeps split, focus and tab selection for each path across restart', () => {
  storage();
  const store = createDesktopStore('test', undefined, true);
  const key = scopeKey(scope);
  store.dispatch({ type: 'navigate', scope });
  store.dispatch({ type: 'open-canvas', kind: 'emails', asTab: true });
  store.dispatch({ type: 'open-canvas', kind: 'tasks' });
  store.dispatch({ type: 'split', key, percent: 63 });
  const first = store.get().layouts[key];
  store.dispatch({ type: 'navigate', scope: { ...scope, path: '/projects' } });
  assert.equal(store.get().menu, 'hidden');
  store.dispose();
  const restarted = createDesktopStore('test', undefined, true);
  restarted.dispatch({ type: 'navigate', scope: restarted.get().previous });
  assert.deepEqual(restarted.get().layouts[key], first);
  assert.equal(first.split, 63);
  assert.equal(first.frames[0].active, first.frames[0].tabs[1].id);
  assert.equal(first.focused, first.frames[1].id);
  assert.equal(restarted.get().previous.path, '/projects');
  restarted.dispatch({ type: 'split', key, percent: 103 });
  assert.equal(restarted.get().layouts[key].split, 80);
});

test('fullscreen input uses memory until a coalesced save or pagehide', () => {
  const values = storage();
  globalThis.window = new EventTarget();
  const store = createDesktopStore('test', undefined, true);
  store.subscribe(() => {});
  store.dispatch({ type: 'navigate', scope });
  const first = store.get().layouts[scopeKey(scope)].frames[0];
  store.dispatch({ type: 'pin-frame', frame: first.id, key: scopeKey(scope) });
  const next = { ...scope, path: '/projects' };
  store.dispatch({ type: 'navigate', scope: next });
  assert.equal(values.size, 0);
  window.dispatchEvent(new Event('pagehide'));
  const saved = JSON.parse(values.get(key));
  const layout = saved.layouts[scopeKey(next)];
  assert.deepEqual(layout.frames[0].source, scope);
  assert.equal(layout.frames[0].id, first.id);
  assert.equal(layout.focused, layout.frames[1].id);
  store.dispose();
});

test('opening a tree path restores a closed canvas once, even alongside a pin', () => {
  storage();
  const store = createDesktopStore('test');
  const open = target => store.dispatch({ type: 'open-path', scope: target });
  const frames = () => store.get().layouts[scopeKey(scope)].frames;
  open(scope);
  const id = frames()[0].id;
  store.dispatch({ type: 'close-frame', key: scopeKey(scope), frame: id });
  assert.equal(frames().length, 0);
  open(scope);
  assert.notEqual(frames()[0].id, id);
  store.dispatch({ type: 'close-frame', key: scopeKey(scope), frame: frames()[0].id });
  const music = { ...scope, path: '/music' };
  open(music);
  const pin = store.get().layouts[scopeKey(music)].frames[0].id;
  store.dispatch({ type: 'pin-frame', key: scopeKey(music), frame: pin, pinned: true });
  open(scope);
  open(scope);
  assert.equal(frames().length, 2);
  assert.equal(frames()[0].id, pin);
  assert.equal(frames()[1].tabs[0].kind, 'content');
});

test('native startup reveals the saved tree when navigation was dismissed', () => {
  const values = storage();
  values.set(key, JSON.stringify({ ...navigate(initialState(), scope), menu: 'hidden' }));
  const store = createDesktopStore('test', { owner: true });
  assert.equal(store.get().menu, 'm2');
  assert.equal(JSON.parse(values.get(key)).menu, 'm2');
});

test('a selection restores windows without adding a list, opening finds the existing content tab', () => {
  storage();
  const store = createDesktopStore('test', undefined, true);
  const layout = () => store.get().layouts[scopeKey(scope)];
  const select = scope => store.dispatch({ type: 'select-path', scope });
  select(scope);
  assert.equal(store.get().menu, 'm2');
  assert.equal(layout().frames.length, 0);
  store.dispatch({ type: 'open-canvas', kind: 'notes' });
  select({ ...scope, path: '/elsewhere' });
  select(scope);
  assert.equal(layout().frames.length, 1);
  store.dispatch({ type: 'open-path', scope });
  assert.equal(store.get().menu, 'hidden');
  const content = layout().frames[1];
  store.dispatch({ type: 'open-canvas', kind: 'emails', asTab: true });
  assert.notEqual(layout().frames[1].active, content.active);
  store.dispatch({ type: 'open-path', scope });
  assert.equal(layout().frames.length, 2);
  assert.equal(layout().frames[1].active, content.active);
  store.dispose();
});

test('the tree reuses a live document list and restores per-path settings and closed tabs', () => {
  storage();
  const store = createDesktopStore('test');
  const other = { ...scope, path: '/projects' };
  const path = scopeKey(scope);
  const documents = () => store.get().layouts[scopeKey(store.get().scope)].frames.find(frame => frame.tabs[0].kind === 'content');
  store.dispatch({ type: 'open-path', scope });
  const first = documents();
  const location = '/workspaces/universe/trees/context/path/mail?q=customer#search';
  store.dispatch({ type: 'patch-tab', key: path, frame: first.id, tab: first.active, patch: { location, documentLayout: 'tile' } });
  store.dispatch({ type: 'open-canvas', kind: 'notes', asTab: true });
  const note = documents().active;
  store.dispatch({ type: 'close-tab', key: path, frame: first.id, tab: note });
  store.dispatch({ type: 'select-path', scope: other });
  assert.equal(documents().id, first.id);
  assert.equal(documents().active, first.active);
  assert.equal(documents().tabs[0].location, undefined);
  assert.equal(documents().tabs[0].documentLayout, undefined);
  store.dispatch({ type: 'patch-tab', key: scopeKey(other), frame: first.id, tab: first.active, patch: { documentLayout: 'table' } });
  store.dispatch({ type: 'open-path', scope });
  assert.equal(documents().tabs[0].location, location);
  assert.equal(documents().tabs[0].documentLayout, 'tile');
  store.dispatch({ type: 'navigate', scope: other });
  assert.equal(documents().tabs[0].documentLayout, 'table');
  store.dispatch({ type: 'shortcut', action: 'reopen-tab' });
  assert.equal(store.get().scope.path, scope.path);
  assert.equal(documents().id, first.id);
  assert.equal(documents().active, note);
  assert.equal(store.get().layouts[path].frames.length, 1);
});

test('pinned documents and windows with other tabs stay with their own content', () => {
  for (const pin of [true, false]) {
    storage();
    const store = createDesktopStore('test');
    const key = scopeKey(scope);
    store.dispatch({ type: 'open-path', scope });
    const first = store.get().layouts[key].frames[0];
    if (pin) store.dispatch({ type: 'pin-frame', key, frame: first.id, pinned: true });
    else store.dispatch({ type: 'open-canvas', kind: 'terminal', asTab: true });
    const next = { ...scope, path: '/another' };
    store.dispatch({ type: 'open-path', scope: next });
    const frames = store.get().layouts[scopeKey(next)].frames;
    assert.notEqual(frames.find(f => !f.pinned).id, first.id);
    if (pin) assert.equal(frames[0].source.path, scope.path);
    else assert.equal(store.get().layouts[key].frames[0].tabs[1].kind, 'terminal');
  }
});

test('in-page navigation and the menu agree on the live window across rapid path changes', () => {
  const { peer, flush } = peers();
  const main = peer('main');
  main.store.dispatch({ type: 'open-path', scope });
  const canvas = peer('canvas', main.store.get());
  flush();
  const first = canvas.store.get().layouts[scopeKey(scope)].frames[0];
  const paths = ['/projects', '/music', '/projects'];
  for (const path of paths) {
    const next = { ...scope, path };
    const location = '/workspaces/universe/trees/context/path' + path + '?q=search';
    canvas.store.dispatch({ type: 'navigate', scope: next, frame: first.id, tab: first.active, location });
    const frame = canvas.store.get().layouts[scopeKey(next)].frames[0];
    assert.equal(frame.id, first.id);
    assert.equal(frame.active, first.active);
    assert.equal(frame.tabs[0].location, location);
  }
  flush();
  assert.deepEqual(canvas.store.get(), main.store.get());
  assert.equal(canvas.writes(), 0);
  assert.equal(Object.values(main.store.get().layouts).flatMap(l => l.frames).filter(f => f.id === first.id).length, 1);
  main.close(); canvas.close();
});
