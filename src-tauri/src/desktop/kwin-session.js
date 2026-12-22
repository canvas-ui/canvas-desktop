// Runs in KWin. Keep live object references here, scoped to this login.
(function () {
  const pid = __PID__;
  const bindings = new Map(), parked = new Map(), focus = new Map();
  let account = '', scope = '', capture = false;
  function eligible(w) {
    return w && w.pid !== pid && w.normalWindow && !w.specialWindow && !w.transient && !w.deleted;
  }
  const id = w => String(w.internalId);
  const desktops = w => w.desktops.map(d => d.id);
  const current = w => w.onAllDesktops || desktops(w).includes(workspace.currentDesktop.id);
  const lookup = key => workspace.desktops.find(d => d.id === key);

  function assign(w, ids) {
    const targets = workspace.desktops.filter(d => ids.includes(d.id));
    if (!ids.length) w.onAllDesktops = true;
    else w.desktops = targets.length ? targets : [workspace.currentDesktop];
  }
  function parking(key) {
    const existing = lookup(parked.get(key));
    if (existing && existing.id !== workspace.currentDesktop.id) return existing;
    const before = workspace.desktops.map(d => d.id);
    workspace.createDesktop(before.length, 'Canvas · ' + JSON.parse(key)[3].split('/').pop());
    const created = workspace.desktops.find(d => !before.includes(d.id));
    if (!created) throw new Error('KWin cannot create another desktop. Release a window group and retry.');
    parked.set(key, created.id);
    return created;
  }
  function clean() {
    for (const [key, desktopId] of parked) {
      const d = lookup(desktopId);
      if (d && Array.from(bindings.values()).some(b => b.scope === key && !b.pinned)) continue;
      // Leave desktops the user has occupied alone.
      if (d && d.id !== workspace.currentDesktop.id &&
          !workspace.windowList().some(w => !w.specialWindow && desktops(w).includes(desktopId))) workspace.removeDesktop(d);
      parked.delete(key);
    }
  }
  function forget(windowId) {
    bindings.delete(windowId);
    for (const [key, last] of focus) if (last === windowId) focus.delete(key);
  }
  function bind(w, action) {
    if (!eligible(w)) throw new Error('Choose a normal application window.');
    if (!scope) throw new Error('Choose a Canvas context first.');
    const key = id(w), old = bindings.get(key);
    if (action === 'release') {
      if (old) assign(w, old.original);
      forget(key);
    } else {
      const original = old ? old.original : desktops(w);
      if (!current(w) || w.onAllDesktops) assign(w, [workspace.currentDesktop.id]);
      forget(key);
      bindings.set(key, { w, original, scope, pinned: action === 'pin' });
      if (action === 'attach') focus.set(scope, key);
    }
    clean();
  }
  function reset() {
    capture = false;
    for (const b of bindings.values()) assign(b.w, b.original);
    bindings.clear();
    focus.clear();
    clean();
    account = scope = '';
  }
  function activate(command) {
    if (account !== command.account || !command.scope) reset();
    account = command.account;
    if (scope === command.scope) return;
    const target = command.scope;
    for (const b of bindings.values()) {
      if (b.pinned || b.scope === target) continue;
      const d = parking(b.scope);
      if (!desktops(b.w).includes(d.id)) assign(b.w, [d.id]);
    }
    scope = target;
    let preferred;
    for (const [key, b] of bindings) {
      if (b.pinned || b.scope === scope) {
        if (!current(b.w)) assign(b.w, [workspace.currentDesktop.id]);
        if (!b.pinned && !b.w.minimized && (!preferred || focus.get(scope) === key)) preferred = b.w;
      }
    }
    if (preferred) workspace.activeWindow = preferred;
  }
  function snapshot() {
    const windows = workspace.windowList().filter(eligible).map(w => {
      const b = bindings.get(id(w));
      return { id: id(w), title: w.caption, app: String(w.resourceClass),
        scope: b ? b.scope : '', pinned: !!b && b.pinned, minimized: w.minimized,
        current: current(w), focused: workspace.activeWindow === w };
    });
    return { scope, capture, windows };
  }
  function apply(command) {
    if (command.action === 'reset') { reset(); return {}; }
    if (command.action === 'activate') { activate(command); return {}; }
    if (command.scope !== scope || command.account !== account) throw new Error('Context changed. Refresh the window list.');
    if (command.action === 'focus') {
      const binding = bindings.get(command.id);
      if (!binding || (!binding.pinned && binding.scope !== scope)) throw new Error('Window is no longer in this context.');
      binding.w.minimized = false;
      workspace.activeWindow = binding.w;
    } else if (command.action === 'capture') capture = true;
    else if (command.action === 'manual') capture = false;
    else if (command.action !== 'list') bind(workspace.windowList().find(w => id(w) === command.id), command.action);
    return snapshot();
  }
  function next() {
    callDBus(__SERVICE__, __PATH__, __IFACE__, 'Next', function (value) {
      if (value) {
        const command = JSON.parse(value);
        let result;
        try { result = apply(command); }
        catch (e) { result = {error: String(e)}; }
        callDBus(__SERVICE__, __PATH__, __IFACE__, 'Report', command.token, JSON.stringify(result));
      }
      next();
    });
  }
  try {
    workspace.windowRemoved.connect(function (w) {
      if (bindings.has(id(w))) { forget(id(w)); clean(); }
    });
    workspace.windowActivated.connect(function (w) {
      if (!w) return;
      const b = bindings.get(id(w));
      if (b && !b.pinned && b.scope === scope) focus.set(scope, id(w));
    });
    workspace.windowAdded.connect(function (w) {
      if (capture && scope && eligible(w) && current(w) && !w.onAllDesktops) bind(w, 'attach');
    });
    for (const [name, key] of [['m0','0'], ['m1','1'], ['m2','2'], ['cycle-menu','Left'], ['previous-context','Right']]) {
      registerShortcut('Canvas-' + name, 'Canvas ' + name, 'Ctrl+Alt+' + key, function () {
        callDBus(__SERVICE__, __PATH__, __IFACE__, 'Action', name);
      });
    }
    registerShortcut('Canvas-bind', 'Canvas attach or release active window', 'Ctrl+Alt+B', function () {
      const w = workspace.activeWindow;
      if (scope && eligible(w)) bind(w, bindings.has(id(w)) ? 'release' : 'attach');
    });
    next();
    __REPORT__(JSON.stringify({ok:true}));
  } catch (e) { __REPORT__(JSON.stringify({error:String(e)})); }
})();
