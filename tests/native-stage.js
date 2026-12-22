window.addEventListener('DOMContentLoaded', async () => {
  const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  const finish = result => invoke('desktop_test_result', { result });
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async fn => {
    for (let i=0; i<100; i++) { if (await fn()) return; await sleep(80); }
    throw new Error('Timed out: '+fn);
  };
  const windows = () => invoke('desktop_test_snapshot');
  const pages = async () => (await windows())[0].webviews.filter(id => id.startsWith('url-'));
  const widgets = async () => Promise.all((await pages()).map(async id => (await invoke('desktop_test_widget',{id}))[0]));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  try {
    await wait(() => window.__CANVAS_DESKTOP_UI__);
    const ui = window.__CANVAS_DESKTOP_UI__;
    const scope = {mode:'explorer',workspace:'universe',tree:'context',treeType:'context',path:'/work'};
    ui.dispatch({type:'navigate',scope});
    if (window.__MEASURE_SCROLL__) {
      const findList = () => [...document.querySelectorAll('.cw-web *')].find(el =>
        el.clientHeight > 160 && el.scrollHeight > el.clientHeight + 300 && /auto|scroll/.test(getComputedStyle(el).overflowY));
      await wait(findList);
      await sleep(350);
      const list = findList();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      async function sample() {
        const times = [];
        list.scrollTop = 0;
        let last = await frame();
        for (let i=1;i<=80;i++) {
          list.scrollTop = i * (list.scrollHeight-list.clientHeight) / 80;
          const now = await frame();
          times.push(now-last);
          last = now;
        }
        check(list.scrollTop > 250, 'List did not scroll');
        times.sort((a,b)=>a-b);
        return {median:times[40],p95:times[76],max:times[79]};
      }
      const baseline = await sample();
      const style = document.createElement('style');
      style.textContent = '.cw-web * {backdrop-filter:none!important; -webkit-backdrop-filter:none!important}';
      document.head.append(style);
      const noBlur = await sample();
      style.remove();
      const repeat = await sample();
      const {acceleration} = (await invoke('desktop_test_widget',{id:'main'}))[0];
      await finish({ok:true, acceleration, list:list.className, height:list.scrollHeight, rows:list.querySelectorAll('tr').length,baseline,noBlur,repeat});
      return;
    }
    const url = 'http://127.0.0.1:1430/__page';
    for (let i=0;i<30;i++) ui.dispatch({type:'open-url',url:url+'?tab='+i});
    ui.dispatch({type:'open-url',url,side:true});
    await wait(async () => (await pages()).length >= 2);
    await sleep(600);
    const snapshot = await windows();
    check(snapshot.length===1 && (await pages()).length===2,'Only the two visible browser tabs should load');
    const verify = async () => {
      const expected = [...document.querySelectorAll('.cw-page-host')].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.x-b.x);
      const actual = (await widgets()).sort((a,b)=>a.x-b.x);
      check(expected.length===2 && actual.every((page,i)=>page.visible && ['width','height','x','y'].every(k=>Math.abs(page[k]-expected[i][k])<3)),JSON.stringify({expected,actual,innerHeight,host:await invoke("desktop_test_widget",{id:"main"})}));
      return actual;
    };
    const before = await verify();
    document.querySelector('[role=separator]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    await sleep(350);
    const after = await verify();
    check(after[0].width>before[0].width,'Split did not resize');
    ui.dispatch({type:'show-menu'});
    await wait(async () => (await widgets()).every(page=>!page.visible));
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    await wait(async () => (await widgets()).every(page=>page.visible));
    ui.dispatch({type:'navigate',scope:{...scope,path:'/personal'}});
    await wait(async () => (await widgets()).every(page=>!page.visible));
    window.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,code:'ArrowRight'}));
    await wait(async () => (await widgets()).every(page=>page.visible));
    await sleep(300);
    await verify();
    const layout = ui.snapshot().layouts[JSON.stringify(['universe','context','context','/work'])];
    const frame = layout.frames[0];
    const tabs = frame.tabs.filter(t => t.kind === 'browser');
    check(tabs.length===30, 'Restore must preserve the whole tab strip');
    const activate = async tab => {
      ui.dispatch({type:'activate-tab',frame:frame.id,tab:tab.id});
      await wait(() => ui.snapshot().layouts[JSON.stringify(['universe','context','context','/work'])].frames[0].tabs.find(t=>t.id===tab.id)?.title==='Website fixture');
      await wait(async () => {
        const ids = await pages();
        for (const id of ids) {
          try {
            const widget = (await invoke('desktop_test_widget',{id}))[0];
            if (widget.visible && JSON.parse(await invoke('desktop_test_page_eval',{id,script:'location.href'}))===tab.url) return true;
          } catch (error) {
            // Eviction and navigation may invalidate a snapshot before evaluation.
            if (!['Fixture page did not evaluate','Fixture view is missing','Fixture page is missing'].includes(String(error))) throw error;
          }
        }
        return false;
      });
    };
    for (const tab of tabs.slice(0,6)) await activate(tab);
    await wait(async () => (await pages()).length===6);
    await activate(tabs[0]);
    check((await pages()).length<=6, 'The browser cache must respect the inactive page budget');
    await finish({ok:true,before,after,windows:snapshot});
  } catch(e) { await finish({ok:false,error:String(e),windows:await windows(),body:document.body.innerText.slice(0,700)}); }
});
