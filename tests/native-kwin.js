window.addEventListener('DOMContentLoaded', async () => {
  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  const finish = result => invoke('desktop_test_result', { result });
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  let snapshot;
  try {
    for (let i=0; i<100 && !window.__CANVAS_DESKTOP_UI__; i++) await sleep(80);
    const ui = window.__CANVAS_DESKTOP_UI__;
    const go = path => ui.dispatch({type:'navigate',scope:{mode:'explorer',workspace:'universe',tree:'context',treeType:'context',path}});
    const manage = async (action = 'list', id = '') => {
      const scope = JSON.stringify(['universe','context','context',ui.snapshot().scope.path]);
      snapshot = await invoke('desktop_windows',{action,id,scope});
      return snapshot.windows;
    };
    const sync = async path => {
      go(path);
      for (let i=0; i<100; i++) {
        await sleep(40);
        try { return await manage(); }
        catch (error) { if (!String(error).includes('Choose a context first')) throw error; }
      }
      throw new Error('Context switch timed out');
    };
    const wait = async selector => {
      for (let i=0; i<200; i++) {
        const node = document.querySelector(selector);
        if (node) return node;
        await sleep(40);
      }
      throw new Error('Missing ' + selector);
    };
    const documents = async () => (await invoke('desktop_test_snapshot')).filter(w => w.id.startsWith('canvas-') && !w.prepared);
    const windows = await sync('/mbag');
    let original;
    for (let i=0; i<60; i++) {
      [original] = await documents();
      if (original?.visible && original.title.includes('/mbag')) break;
      await sleep(40);
    }
    check(original?.visible && original.title.includes('/mbag'), 'Initial document window missing ' + JSON.stringify(await invoke('desktop_test_snapshot')));
    const ids = Array.from({length:13}, (_,n) => windows.find(w => w.title === 'Canvas fixture '+n)?.id);
    check(ids.every(Boolean), 'Missing fixture windows');
    const at = n => snapshot.windows.find(w => w.id === ids[n]);
    document.querySelector('[aria-label="Desktop settings"]').click();
    const select = await wait('[aria-label="Context for Canvas fixture 0"]');
    select.value = 'attach';
    select.dispatchEvent(new Event('change', {bubbles:true}));
    await wait('[aria-label="Context for Canvas fixture 0"]:enabled');
    document.querySelector('[aria-label="Close preferences"]').click();
    await manage();
    check(at(0).scope === snapshot.scope, 'Settings did not attach the window');
    for (const id of ids.slice(1,10)) await manage('attach',id);
    await manage('pin',ids[10]);
    const minimized = at(0).minimized;
    await sync('/nvidia');
    check(ids.slice(0,10).every((_,n) => !at(n).current), 'MBAG leaked into NVIDIA');
    check(at(10).current && at(10).pinned && at(12).current, 'Pinned or unmanaged window hidden');
    await manage('attach',ids[11]);
    await sync('/mbag');
    check(ids.slice(0,10).every((_,n) => at(n).current), 'MBAG windows did not return');
    check(at(0).minimized === minimized && !at(11).current && at(10).current, 'Window state lost');
    check(at(9).focused, 'Last MBAG window did not regain focus');
    await manage('attach',ids[11]);
    check(at(11).current && at(11).scope === snapshot.scope, 'Move into current context failed');
    await manage('release',ids[11]);
    await sync('/nvidia');
    check(at(11).current && !at(11).scope, 'Released window moved');
    await manage('capture');
    await fetch('/__open-window');
    let captured;
    for (let i=0; i<80 && !captured; i++) {
      await sleep(50);
      captured = (await manage()).find(w => w.title === 'Canvas fixture 13');
    }
    check(captured && captured.scope === snapshot.scope, 'New window did not join the active context');
    await manage('manual');
    document.querySelector('[aria-label="Refresh context windows"]').click();
    const attached = await wait('.mm-window-list button[title="Canvas fixture 13"]');
    check(!document.querySelector('.mm-window-list button[title="Canvas fixture 0"]'), 'Overview shows inactive MBAG window');
    check(document.querySelector('.mm-window-list button[title="Canvas fixture 10"]'), 'Overview lost a pin');
    attached.click();
    await sleep(120);
    check((await manage()).find(w => w.id === captured.id).focused, 'Overview could not activate a window');
    ui.dispatch({type:'show-menu'});
    await wait('.ds-switch nav button:nth-child(2)');
    document.querySelector('.ds-switch nav button:nth-child(2)').click();
    await wait('[aria-setsize="100000"]');
    const input = document.querySelector('.ds-switch input');
    const start = performance.now();
    for (let i=0; i<100; i++) {
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
      await Promise.resolve();
    }
    const keyMs = (performance.now() - start) / 100;
    check(input.getAttribute('aria-activedescendant') === 'ds-opt-100', 'Cursor lost during key repeat');
    check(document.querySelectorAll('#ds-options [role=treeitem]').length < 65, 'Tree was not virtualized');
    const list = document.querySelector('#ds-options');
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const intervals = [];
    let last = await frame();
    for (let i=0; i<30; i++) {
      list.scrollTop = 1700000 + i * 136;
      const now = await frame();
      intervals.push(now-last);
      last = now;
    }
    await wait('[role=treeitem][title="/project-50115"]');
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));
    await wait('[role=treeitem][aria-selected=true][title="/project-98"]');
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
    await wait('[role=treeitem][aria-selected=true][title="/project-99"]');
    document.querySelector('#ds-options [aria-selected=true]').click();
    await sleep(100);
    check(ui.snapshot().scope.path === '/project-99', 'Tree click did not commit');
    const next = await invoke('desktop_windows',{action:'list', id:'',scope:JSON.stringify(['universe','projects','directory','/project-99'])});
    check(next.windows.find(w => w.id === captured.id)?.current === false, 'Captured window stayed behind');
    const final = await documents();
    check(final.length === 1 && final[0].visible && final[0].id === original.id && final[0].title.includes('/project-99'),
      'Switching projects or trees replaced the document window ' + JSON.stringify(final));
    await finish({ok:true, clients:ids.length + 1, minimized, keyMs, scrollMedianMs:intervals.sort((a,b)=>a-b)[15]});
  } catch(e) { await finish({ok:false,error:String(e),snapshot,body:document.body.innerText.slice(0,400)}); }
});
