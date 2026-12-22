import http from 'node:http';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
// Run after build:frontend. All remotes and native calls below are test fixtures.
const root=fileURLToPath(new URL('../dist', import.meta.url));
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'canvas-desktop-ui-'));
const output=process.env.SCREENSHOT_OUT || os.tmpdir();
await fs.mkdir(output,{recursive:true});
let loginCalls=0;const apiPorts=[];const documentQueries=[];
const server=http.createServer(async(req,res)=>{
 try {
 const url=new URL(req.url,'http://localhost');const p=url.pathname;
 res.setHeader('Access-Control-Allow-Origin',req.headers.origin || 'http://127.0.0.1:1430');res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Access-Control-Allow-Headers',req.headers['access-control-request-headers'] || '*');res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(p==='/__open-window' && process.argv.includes('--working-sets')){await fs.writeFile(path.join(profile,'open-window'),'');res.end('ok');return;}
 if(p==='/__page'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Website fixture</title><input id=state placeholder="Page state">');return;}
 if(p==='/__fixture'){let body='';for await(const chunk of req)body+=chunk;console.error('FIXTURE REPORT',body);res.end('ok');return;}
 if(p.startsWith('/rest/v2')){apiPorts.push(req.socket.localPort);
 let body='';for await(const chunk of req)body+=chunk;
 const payload=body?JSON.parse(body):{};let value=[];
 if(p.endsWith('/auth/config'))value={allowUserRegistrations:true,strategies:{local:{enabled:true},imap:{enabled:false,domains:[]}}};
 else if(p.endsWith('/auth/login')){loginCalls++;if(payload.password!=='correct-password'){res.writeHead(401,{'Content-Type':'application/json'});res.end(JSON.stringify({status:'error',message:'Invalid credentials',statusCode:401}));return;}value={token:'canvas-test-token',user:{id:'test',email:'admin@canvas.local',userType:'admin'}};}
 else if(p.endsWith('/auth/me'))value={id:'test',email:'admin@canvas.local',userType:'admin',status:'active'};
 else if(p==='/rest/v2/workspaces')value=[{id:'ws-id',name:'universe',label:'Universe',status:'available',owner:'test',type:'workspace'},{id:'personal',name:'personal',label:'Personal',status:'available'}];
 else if(/^\/rest\/v2\/workspaces\/[^/]+$/.test(p))value={id:'ws-id',name:'universe',label:'Universe',status:'active',owner:'test',type:'workspace',metadata:{}};
 else if(p.endsWith('/manifest'))value={jobs:[]};
 else if(p.endsWith('/status'))value={status:'active'};
 else if(/\/tree$/.test(p))value={id:'/',name:'/',label:'/',type:'universe',children:[]};
 else if(p.endsWith('/trees/projects'))value={name:'/',children:Array.from({length:100000},(_,i)=>({name:'project-'+i}))};
 else if(p.endsWith('/trees/context'))value={name:'/',children:[{name:'work',children:[{name:'customer-foo',children:[{name:'ops',children:[{name:'snow-12345'},{name:'snow-12346'}]}]}]},{name:'personal'}]};
 else if(p.endsWith('/trees'))value=[{name:'context',type:'context',label:'Contexts'},{name:'projects',type:'directory',label:'Projects'}];
 else if(p.endsWith('/paths'))value=['/work','/work/customer-foo','/work/customer-foo/ops','/work/customer-foo/ops/snow-12345','/work/customer-foo/ops/snow-12346','/work/customer-bar','/personal','/research'];
 else if(p.endsWith('/documents')){documentQueries.push(Object.fromEntries(url.searchParams));value=[
 {id:1,schema:'data/schema/note',data:{title:'Incident field notes',text:'Latency started climbing just after the morning deploy. Keep the timeline, observations, and next steps together here.'}},
 {id:2,schema:'data/schema/message/email',data:{subject:'RE: Elevated API latency',from:'Elena · Customer Foo',bodyText:'Thanks for the quick response. The operations team has shared the traces from the affected region.'}},
 {id:3,schema:'data/schema/file',data:{filename:'api-response-times.csv',description:'Response times across the last 24 hours. Exported from the production monitoring workspace.'}},
 {id:4,schema:'data/schema/message',data:{title:'#ops · Incident coordination',text:'Marek: The rollback is complete. Error rates are back to normal; watching the tail latency now.'}},
 {id:5,schema:'data/schema/note',data:{title:'A working theory',text:'Connection pooling looks like the likely culprit. Compare the deployment diff against the last healthy release.'}},
 {id:6,schema:'data/schema/tab',data:{title:'Production observability',description:'The live dashboard, logs, and traces for this incident.',url:'https://example.com/observability'}}
 ];
 if(process.argv.includes('--scroll')) value=Array.from({length:200},(_,i)=>({...value[i%value.length],id:i+1}));
 const schema=url.searchParams.get('allOf');if(schema)value=value.filter(doc=>doc.schema.startsWith(schema));if(url.searchParams.get('q'))value=value.filter(doc=>JSON.stringify(doc).toLowerCase().includes(url.searchParams.get('q').toLowerCase()));}
 else if(p==='/rest/v2/agents')value=[{id:'research',name:'Research assistant'}];
 else if(p==='/rest/v2/contexts')value=[];
 else if(p.endsWith('/config'))value={};
 else if(p.endsWith('/ping'))value={version:'test',status:'ok'};
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify({status:'success',payload:value}));return;
 }
 const file=p==='/'||!p.includes('.')?'/index.html':p;
 const content=await fs.readFile(root+file);res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(content);
 }catch(e){res.writeHead(500);res.end(String(e));}
});
await new Promise(r=>server.listen(1430,'127.0.0.1',r));
const apiServer=http.createServer((req,res)=>server.emit('request',req,res));await new Promise(r=>apiServer.listen(1431,'127.0.0.1',r));
if(process.argv.includes('--native')) {
 // Never inherit the host's Wayland display or HiDPI overrides into Xvfb.
 const env={...process.env,GDK_BACKEND:'x11',GDK_SCALE:'1',GDK_DPI_SCALE:'1',CANVAS_USER_HOME:path.join(profile,'native-home'),CANVAS_DESKTOP_SMOKE_PROFILE:path.join(profile,'webview'),CANVAS_DESKTOP_SMOKE_URL:'http://127.0.0.1:1430',CANVAS_DESKTOP_SMOKE_WM:process.argv.includes('--window-manager')?'1':'0'};
 if(process.argv.includes('--composited')){env.WEBKIT_DISABLE_COMPOSITING_MODE='0';env.WEBKIT_DISABLE_DMABUF_RENDERER='0';}
 const groups=process.argv.includes('--working-sets');
 const scroll=process.argv.includes('--scroll');
 const stage=scroll || process.argv.includes('--stage');
 const wayland=groups ? !process.argv.includes('--x11') : process.argv.includes('--wayland');
 if(scroll) env.CANVAS_DESKTOP_SMOKE_SCROLL='1';
 if(stage) env.CANVAS_DESKTOP_SMOKE_STAGE='1';
 if(wayland || groups) Object.assign(env,{GDK_BACKEND:wayland?'wayland':'x11',XDG_RUNTIME_DIR:profile,XDG_CONFIG_HOME:profile,LIBGL_ALWAYS_SOFTWARE:'1'});
 if(scroll && wayland) delete env.LIBGL_ALWAYS_SOFTWARE;
 const binary=fileURLToPath(new URL('../src-tauri/target/debug/examples/desktop-smoke',import.meta.url));
 let executable=binary;
 if(groups){
  env.CANVAS_DESKTOP_SMOKE_KWIN='1';
  env.CANVAS_TEST_BINARY=binary;
  env.CANVAS_TEST_WINDOWS=fileURLToPath(new URL('../tests/kwin-windows.py',import.meta.url));
  executable=path.join(profile,'launch');
  await fs.writeFile(executable,'#!/bin/sh\npython3 "$CANVAS_TEST_WINDOWS" &\nexec "$CANVAS_TEST_BINARY"\n',{mode:0o700});
 }
 const launch = async (phase, expected) => {
  const phaseResult = path.join(profile, `native-${phase}.json`);
  const wm = groups ? 'kwin_x11 --replace & wm=$!; timeout 10 gdbus wait --session org.kde.KWin || exit 1' : 'xfwm4 --compositor=off & wm=$!';
  const command = groups || env.CANVAS_DESKTOP_SMOKE_WM === '1'
   ? ['sh','-c',wm+'; "$1"; result=$?; kill "$wm" 2>/dev/null; exit "$result"','native-fixture',executable] : [binary];
  const session=wayland ? ['dbus-run-session','--','kwin_wayland','--virtual','--no-lockscreen','--width','1600','--height','900','--exit-with-session',executable] : ['xvfb-run','-a','-s','-screen 0 1920x1080x24','dbus-run-session','--',...command];
  const native=spawn(session[0],session.slice(1),{env:{...env,CANVAS_DESKTOP_SMOKE_RESULT:phaseResult,CANVAS_DESKTOP_SMOKE_EXPECTED:JSON.stringify(expected || null)},detached:true,stdio:['ignore','pipe','pipe']});
  let logs='';native.stdout.on('data',data=>logs+=data);native.stderr.on('data',data=>logs+=data);
  // Portal services can inherit stdout and keep pipes open after the app exits.
  // Process exit, rather than stream closure, is the lifecycle assertion.
  const exited = new Promise(resolve => native.once('exit', resolve));
  try {
   let report;
   for(let i=0;i<600;i++){try{report=JSON.parse(await fs.readFile(phaseResult,'utf8'));break;}catch{}if(native.exitCode!==null)throw new Error(`Native process exited ${native.exitCode}: ${logs}`);await new Promise(r=>setTimeout(r,100));}
   if(!report?.ok) console.error(logs.slice(-3000));
   assert.ok(report,`Native result timed out: ${logs}`);assert.equal(report.ok,true,JSON.stringify(report));
   let timeout;
   try { assert.equal(await Promise.race([exited,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Native exit timed out: '+logs)),10000);})]),0,logs); }
   finally { clearTimeout(timeout); }
   return report;
  } finally {try{process.kill(-native.pid,'SIGTERM');}catch{}}
 };
 try {
  const first = await launch('save');
  if(groups){console.log('PASS: KWin external window groups, focus, pin, move and release.', first);process.exit(0);}
  if(scroll){console.log('PASS: document scrolling',JSON.stringify(first));process.exit(0);}
  if(stage){console.log('PASS: single desktop, lazy browser tabs, split boundaries, navigation and restore.',JSON.stringify(first));process.exit(0);}
  const geometry=JSON.parse(await fs.readFile(path.join(env.CANVAS_USER_HOME,'config/desktop-windows.json'),'utf8'));
  assert.equal(geometry.version,1);assert.ok(Object.keys(geometry.windows).length>=2);
  const {key,...rectWithId}=first.expected[0];
  const {id,...rect}=rectWithId;
  assert.deepEqual(geometry.windows[key].rect,rect,'The final move must be flushed on exit');
  if(first.maximized) {
   const {key, id, ...normal}=first.expected.find(w=>w.id===first.maximized);
   assert.deepEqual(geometry.windows[key].rect,normal,'Maximized window must retain its normal bounds');
  }
  const restored = await launch('restore',{windows:first.expected,maximized:first.maximized});
  assert.equal(restored.restarted,true);
  console.log('PASS: native windows, tabs, exact canvas/menu/toolbox bounds, context and panel restoration, quit flush and process restart.');
  console.log(JSON.stringify({first,restored}));
 } catch(error){console.error(error);process.exitCode=1;} finally {server.close();apiServer.close();}
 process.exit(process.exitCode||0);
}
const pageErrors=[];
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--window-size=1440,1000','about:blank']);
try{
const wsUrl=await new Promise((resolve,reject)=>{let buf='';chrome.stderr.on('data',c=>{buf+=c;const m=buf.match(/ws:\/\/[^\s]+/);if(m)resolve(m[0]);});chrome.on('exit',code=>reject(new Error('Chrome '+code)));});
const ws=new WebSocket(wsUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let next=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
const cmd=(m,p)=>send(m,p,sessionId);
await cmd('Page.enable');await cmd('Runtime.enable');
// Page exceptions and console errors explain a failed step better than a missing selector.
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')pageErrors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')pageErrors.push(m.params.args.map(a=>a.value||a.description||'').join(' '));});
await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('canvas.desktop.connection',JSON.stringify({url:'http://127.0.0.1:1431'}));window.nativeCalls=[];window.__TAURI_INTERNALS__={invoke:async(cmd)=>{window.nativeCalls.push(cmd);if(cmd==='load_remotes')return {};if(cmd==='activate_tls')return null;throw new Error('Unexpected native operation '+cmd);}};`});
await cmd('Page.navigate',{url:'http://127.0.0.1:1430/'});
const evaluate=async expression=>{const {result,exceptionDetails}=await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(exceptionDetails)throw new Error(JSON.stringify(exceptionDetails));return result.value;};
const waitFor=async expression=>{for(let i=0;i<80;i++){if(await evaluate(`Boolean(${expression})`))return;await new Promise(r=>setTimeout(r,100));}throw new Error('Timed out: '+expression+'\n'+await evaluate('document.body.innerText'));};
await waitFor(`document.querySelector('input[type="email"]') && document.querySelector('input[type="password"]')`);
const fill=async(selector,value)=>evaluate(`(()=>{const input=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
await fill('input[type="email"]','admin@canvas.local');await fill('input[type="password"]','wrong-password');
await evaluate(`document.querySelector('input[type="password"]').closest('form').requestSubmit()`);
await waitFor(`document.body.innerText.includes('Invalid credentials') || document.body.innerText.includes('Invalid email')`);
await fill('input[type="password"]','correct-password');
await evaluate(`document.querySelector('input[type="password"]').closest('form').requestSubmit()`);
await waitFor(`location.pathname!=='/login' && !document.querySelector('input[type="password"]') && localStorage.getItem('authToken')==='canvas-test-token'`);
assert.equal(loginCalls,2);assert.ok(apiPorts.length>0 && apiPorts.every(port=>port===1431), JSON.stringify(apiPorts));
assert.equal(await evaluate(`localStorage.getItem('authToken')`),'canvas-test-token');
assert.deepEqual(await evaluate('window.nativeCalls'),['load_remotes','activate_tls']);
await waitFor(`document.querySelector('.ds-switch [role=option]') && window.__CANVAS_DESKTOP_UI__`);
const click=async selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const navigateTo = async path => evaluate(`window.__CANVAS_DESKTOP_UI__.dispatch({type:'navigate',scope:{mode:'explorer',workspace:'universe',tree:'context',treeType:'context',path:${JSON.stringify(path)}}})`);
for (const digit of [0, 1]) {
 await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,altKey:true,code:'Digit${digit}'}))`);
 await waitFor(`window.__CANVAS_DESKTOP_UI__.snapshot().menu==='m${digit}'`);
}
const press = async (code, altKey=false) => evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{code:'${code}',key:'${code}',altKey:${altKey},bubbles:true,cancelable:true}))`);
await waitFor(`document.querySelector('.ds-switch [role=option]')`);
await press('Enter');
await waitFor(`document.querySelector('[role=treeitem][title="/work"]')`);
await press('ArrowDown');
await press('ArrowRight');
await waitFor(`document.querySelector('[role=treeitem][title="/work/customer-foo"]')`);
await press('ArrowRight');
await press('ArrowRight');
await press('ArrowRight');
await press('ArrowRight');
await waitFor(`document.body.innerText.includes('snow-12345')`);
await press('ArrowLeft');
await waitFor(`!document.body.innerText.includes('snow-12345')`);
await click('[title="/work/customer-foo/ops"] [data-toggle]');
await waitFor(`document.body.innerText.includes('snow-12345')`);
assert.equal(documentQueries.length,0);
assert.equal(await evaluate(`document.querySelectorAll('.cw-web,.cw-window,.tb-container').length`),0);
assert.equal(await evaluate(`performance.getEntriesByType('resource').some(r=>r.name.includes('WebCanvas-'))`),false);
const treeShot=await cmd('Page.captureScreenshot',{format:'png'});
await fs.writeFile(path.join(output,'canvas-tree.png'),Buffer.from(treeShot.data,'base64'));

await press('KeyE',true);
await waitFor(`document.querySelector('.ds-switch [aria-pressed=true]')?.textContent==='Projects'`);
await waitFor(`document.querySelector('[aria-setsize="100000"]')`);
const portsBeforeKeys=apiPorts.length;
const navigation=await evaluate(`(async () => {
 const input=document.activeElement, times=[];
 for(let i=0;i<80;i++){
   const event=new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true});
   const before=performance.now();
   input.dispatchEvent(event);
   await Promise.resolve();
   times.push(performance.now()-before);
 }
 times.sort((a,b)=>a-b);
 return {p50:times[40],p95:times[76],rendered:document.querySelectorAll('#ds-options [role=treeitem]').length,selected:input.getAttribute('aria-activedescendant')};
})()`);
console.log('100k tree, synthetic key through JS microtask (ms)',navigation);
assert.ok(navigation.rendered<65);
assert.ok(navigation.rendered > 0);
assert.equal(navigation.selected,'ds-opt-80');
assert.equal(apiPorts.length,portsBeforeKeys);
await press('PageDown');
await waitFor(`document.querySelector('#ds-options [aria-selected=true]')?.getAttribute('aria-posinset') > 81`);
await press('End');
await waitFor(`document.querySelector('[role=treeitem][aria-selected=true]')?.title==='/project-99999'`);
await press('Home');
await waitFor(`document.querySelector('[role=treeitem][aria-selected=true]')?.title==='/'`);
await evaluate(`document.querySelector('#ds-options').scrollTop=1700000`);
await waitFor(`document.querySelector('[role=treeitem][title="/project-49999"]')`);
await fill('[aria-label="Filter navigation"]','project-99999');
await waitFor(`document.querySelector('#ds-options [aria-selected=true]')?.title==='/project-99999'`);
await press('KeyW',true);
await waitFor(`document.querySelector('.ds-switch [aria-pressed=true]')?.textContent==='Contexts' && document.body.innerText.includes('snow-12345')`);
await fill('[aria-label="Filter navigation"]','12345');
const selectedPath = '[role=treeitem][title="/work/customer-foo/ops/snow-12345"]';
await click(selectedPath);
await waitFor(`document.querySelector('.mm-window-list')?.innerText.includes('No windows')`);
assert.equal(documentQueries.length,0);
assert.equal(await evaluate(`document.querySelectorAll('.cw-web,.cw-window').length`),0);
await evaluate(`document.querySelector('${selectedPath}').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2}))`);
await waitFor(`window.__CANVAS_DESKTOP_UI__.snapshot().menu==='hidden' && window.__CANVAS_DESKTOP_UI__.snapshot().scope.path.endsWith('12345')`);
await press('ArrowLeft',true);
await waitFor(`document.querySelector('.ds-switch [aria-selected=true]')?.textContent.includes('snow-12345')`);
await waitFor(`document.querySelector('.mm-window-list')?.innerText.includes('Documents')`);
await press('Enter');
await waitFor(`window.__CANVAS_DESKTOP_UI__.snapshot().menu==='hidden'`);
assert.equal(await evaluate('document.querySelectorAll(".cw-window").length'),1);
await press('ArrowLeft',true);
await press('ArrowLeft',true);
await waitFor(`window.__CANVAS_DESKTOP_UI__.snapshot().menu==='m1'`);
await press('Escape');

await waitFor(`document.querySelector('[aria-label="Canvas address"]')?.textContent.includes('snow-12345') && document.querySelector('[aria-label="Document layout"]')`);
assert.equal(await evaluate(`document.querySelectorAll('.cw-location, .cw-window .canvas-navigation-tabs, .cw-window .canvas-surface-body.is-framed').length`),0);
// The tab strip follows browser controls: plus, double-click, keyboard and reopen.
await click('[aria-label="New tab"]');
await waitFor(`document.querySelector('.cw-tab [role="tab"][aria-selected="true"]')?.textContent.includes('New tab')`);
assert.equal(await evaluate(`document.querySelectorAll('.cw-window input').length`),1);
assert.equal(await evaluate(`document.activeElement?.getAttribute('aria-label')`),'Page address');
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,code:'KeyW'}))`);
await waitFor(`document.querySelectorAll('.cw-tab').length===1`);
await evaluate(`document.querySelector('.cw-tabs').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
await waitFor(`document.querySelectorAll('.cw-tab').length===2`);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,code:'KeyW'}))`);
await waitFor(`document.querySelectorAll('.cw-tab').length===1`);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,shiftKey:true,code:'KeyT'}))`);
await waitFor(`document.querySelectorAll('.cw-tab').length===2`);
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,code:'KeyW'}))`);
await waitFor(`document.querySelectorAll('.cw-tab').length===1`);
// All content kinds use the shared web list and its actions.
await evaluate(`window.__CANVAS_DESKTOP_UI__.dispatch({type:'open-canvas',kind:'emails'})`);
await waitFor(`document.querySelectorAll('.cw-window').length===2 && document.querySelector('[aria-label="Email canvas"] [aria-label="Document layout"]')`);
await new Promise(resolve=>setTimeout(resolve,300));
await evaluate(`document.querySelector('.ds-canvas-stage > [role=separator]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`);
await waitFor(`document.querySelector('.ds-canvas-stage > [role=separator]').getAttribute('aria-valuenow')==='55'`);
const queriesBeforeFocus = documentQueries.length;
for (let i=0;i<8;i++) await evaluate(`(()=>{const frames=document.querySelectorAll('.cw-window');frames[${i%2}].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));})()`);
await new Promise(resolve=>setTimeout(resolve,300));
assert.equal(documentQueries.length,queriesBeforeFocus,'Focusing existing windows must not refetch their documents');
await click('[aria-label="Email canvas"] button[title="Table view"]');
await click('[aria-label="Email canvas"] [aria-label="Reuse window across navigation"]');
const pinned = await evaluate(`window.__CANVAS_DESKTOP_UI__.snapshot().layouts[JSON.stringify(['universe','context','context','/work/customer-foo/ops/snow-12345'])].frames.find(f=>f.pinned)`);
await evaluate(`void (window.pinnedSurface = document.querySelector('[aria-label="Email canvas"] [aria-label="Canvas address"]'))`);
await evaluate(`void (window.documentSurface = document.querySelector('.cw-web'))`);
await navigateTo('/work/customer-foo/ops/snow-12346');
await waitFor(`window.documentSurface.isConnected && window.documentSurface.querySelector('[aria-label="Canvas address"]')?.textContent.includes('snow-12346')`);
assert.equal(await evaluate(`document.querySelectorAll('.cw-web').length`),2);
await waitFor(`[...document.querySelectorAll('.cw-window')].filter(e=>e.offsetWidth).length===2 && window.pinnedSurface.isConnected && window.pinnedSurface.textContent.includes('snow-12345')`);
assert.equal(await evaluate(`window.__CANVAS_DESKTOP_UI__.snapshot().layouts[JSON.stringify(['universe','context','context','/work/customer-foo/ops/snow-12346'])].frames[0].id`),pinned.id);
assert.equal(pinned.tabs[0].documentLayout,'table');
await waitFor(`document.querySelector('[aria-label="Email canvas"] button[title="Table view"][aria-pressed="true"]')`);
// A delayed native focus event can leave a selection pointing at a closed window.
// Reopening must preserve every frame and keep the menu interactive.
const savedLayouts = await evaluate(`window.__CANVAS_DESKTOP_UI__.snapshot().layouts`);
await waitFor(`JSON.stringify(JSON.parse(localStorage.getItem('desktop.shell.v2:test'))?.layouts)===JSON.stringify(window.__CANVAS_DESKTOP_UI__.snapshot().layouts)`);
await evaluate(`(()=>{const key='desktop.shell.v2:test';const saved=JSON.parse(localStorage.getItem(key));for(const layout of Object.values(saved.layouts))layout.focused='closed-window';localStorage.setItem(key,JSON.stringify(saved));})()`);
await cmd('Page.reload');
await waitFor(`document.querySelector('[aria-label="Reuse window across navigation"][aria-pressed="true"]')`);
await waitFor(`window.__CANVAS_DESKTOP_UI__`);
const repairedLayouts = await evaluate(`JSON.parse(localStorage.getItem('desktop.shell.v2:test')).layouts`);
for (const [key, layout] of Object.entries(savedLayouts)) {
 assert.deepEqual(repairedLayouts[key].frames, layout.frames);
 assert.equal(repairedLayouts[key].focused, layout.frames[0]?.id || '');
}
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,altKey:true,code:'Digit1'}))`);
await waitFor(`window.__CANVAS_DESKTOP_UI__.snapshot().menu==='m1' && document.querySelector('.ds-switch')`);
assert.ok(!pageErrors.some(error=>error.includes('Invalid focused canvas window')),pageErrors.join('\n'));

await press('Escape');
await press('ArrowRight',true);
await waitFor(`document.querySelector('.ds-canvas-stage > [role=separator]')?.getAttribute('aria-valuenow')==='55'`);
await waitFor(`[...document.querySelectorAll('.cw-window')].filter(e=>e.offsetWidth).length===2`);
assert.ok(documentQueries.some(q=>q.allOf==='data/schema/message/email'),JSON.stringify(documentQueries));
await evaluate(`window.__CANVAS_DESKTOP_UI__.dispatch({type:'show-toolbox',mode:'context'})`);
await waitFor(`document.querySelector('.tb-launcher')`);
assert.equal(await evaluate(`getComputedStyle(document.querySelector('.tb-launcher')).borderRadius`),'50%');
// Immediate controls do not need network or native IPC. Observe a paint after
// the click; this is browser scheduling, not a native end-to-end latency claim.
const timings=[];
for(let i=0;i<8;i++)timings.push(await evaluate(`new Promise(resolve=>{const start=performance.now();document.querySelector('.tb-launcher').click();requestAnimationFrame(()=>resolve(performance.now()-start));})`));
const jsResources=await evaluate(`performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.js')).map(r=>r.name.split('/').pop())`);
assert.ok(!jsResources.some(name=>name.startsWith('WebApp-')),JSON.stringify(jsResources));
await evaluate(`window.__CANVAS_DESKTOP_UI__.dispatch({type:'show-toolbox',mode:'context'})`);
await new Promise(r=>setTimeout(r,180));
let shot=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(output,'canvas-desktop-foundation.png'),Buffer.from(shot.data,'base64'));
await click('[aria-label="Desktop settings"]');
await waitFor(`document.querySelector('[aria-label="Desktop preferences"]')`);
await evaluate(`(()=>{const select=document.querySelector('[aria-label="Desktop preferences"] select');select.value='8';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
assert.equal(await evaluate('window.__CANVAS_DESKTOP_UI__.snapshot().gap'),8);
await click('[aria-label="Close preferences"]');
// A narrow viewport keeps the menu and toolbox operable.
await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
await evaluate(`window.__CANVAS_DESKTOP_UI__.dispatch({type:'show-toolbox',mode:'global'})`);
await waitFor(`document.querySelector('.tb-clock')`);
shot=await cmd('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(output,'canvas-desktop-toolbox-mobile.png'),Buffer.from(shot.data,'base64'));
await cmd('Emulation.clearDeviceMetricsOverride');
// The full shared web UI remains available and has the same scoped session.
await cmd('Page.navigate',{url:'http://127.0.0.1:1430/workspaces'});
await waitFor(`document.body.innerText.includes('Universe') && document.querySelector('.desktop-return')`);
assert.equal(await evaluate('localStorage.getItem("authToken")'),'canvas-test-token');
console.log('PASS: standalone navigator, folded branches, deep scrolling and document views, schema filtering, pinned frame reuse, stale-focus repair on reload, keyboard navigation, split restoration, narrow toolbox and web handoff.');
console.log('Toolbox click → next animation frame (browser only), ms:', timings.map(t=>t.toFixed(1)).join(', '));
console.log('Initial desktop JS:', jsResources.join(', '));
ws.close();
}catch(error){console.error(error);if(pageErrors.length)console.error('PAGE ERRORS:\n'+pageErrors.slice(-12).join('\n---\n'));process.exitCode=1;}finally{chrome.kill();server.close();apiServer.close();}
