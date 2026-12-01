// The portal's Admin → Users inside Goals (Paola, 1 Dec): framed with
// ?embed=goals it shows Admin only, without its own rail, and never refreshes
// the shared session. Outside a frame, ?embed=goals changes nothing.
// Serve portal.html on :8100 first (see README.md), and on :8101 a goals.html
// holding <iframe id="f" src="http://127.0.0.1:8100/home?embed=goals">
// (python3 -m http.server 8101): two real origins, as in production.
import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs';
import {readFileSync} from 'fs';
const stub=readFileSync(new URL('./portal-stub.js',import.meta.url),'utf8')
  .replace('window.supabase={createClient:()=>client};','window.supabase={createClient:(u,k,o)=>{window.CLIENT_OPTS=o;return client;}};');
if(!stub.includes('CLIENT_OPTS'))throw new Error('stub patch did not apply');
const b=await chromium.launch();
let bad=0;const step=async(n,f)=>{try{await f();console.log('  ok  '+n);}catch(e){console.log('  FAIL '+n+' — '+e.message);bad++;}};
const page=async()=>{const p=await b.newPage({viewport:{width:1300,height:900}});
  await p.route('**/*',r=>{const u=r.request().url();
    if(u.startsWith('http://127.0.0.1:8101'))return r.continue();
    return u.startsWith('http://127.0.0.1:8100')?r.continue():r.abort();});
  await p.route('**/portal-stub.js',r=>r.fulfill({contentType:'application/javascript',body:stub}));
  return p;};
const ready=f=>f.waitForFunction(()=>typeof S!=='undefined'&&document.querySelectorAll('#nav button').length>0,{timeout:12000});

await step('framed with ?embed=goals: Admin only, no rail, no refreshing',async()=>{
  const p=await page(); await p.goto('http://127.0.0.1:8101/goals.html',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#f');const f=await (await p.$('#f')).contentFrame(); await ready(f);
  await f.evaluate(()=>{ME.role='admin';ME.preview=false;S.section='home';render();});
  await f.waitForTimeout(300);
  const r=await f.evaluate(()=>({sec:S.section,inApp:document.documentElement.classList.contains('in-app'),
    rail:getComputedStyle(document.querySelector('.rail')).display,mtop:getComputedStyle(document.querySelector('.mtop')).display,
    refresh:window.CLIENT_OPTS&&window.CLIENT_OPTS.auth&&window.CLIENT_OPTS.auth.autoRefreshToken,h1:document.querySelector('#main h1')?.textContent}));
  if(r.sec!=='admin'||r.h1!=='Admin')throw new Error('not on Admin: '+JSON.stringify(r));
  if(!r.inApp||r.rail!=='none'||r.mtop!=='none')throw new Error('portal chrome shows: '+JSON.stringify(r));
  if(r.refresh!==false)throw new Error('a framed portal refreshes the session: '+r.refresh);
  await p.close();
});
await step('the router rewriting the address does not lose Admin-only',async()=>{
  const p=await page(); await p.goto('http://127.0.0.1:8101/goals.html',{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#f');const f=await (await p.$('#f')).contentFrame(); await ready(f);
  await f.evaluate(()=>{ME.role='admin';S.section='calendar';render();});
  const sec=await f.evaluate(()=>S.section);
  if(sec!=='admin')throw new Error('moved to '+sec);
  await p.close();
});
await step('not framed: ?embed=goals changes nothing, and the portal still refreshes',async()=>{
  const p=await page(); await p.goto('http://127.0.0.1:8100/calendar?embed=goals',{waitUntil:'domcontentloaded'}); await ready(p);
  const r=await p.evaluate(()=>({sec:S.section,inApp:document.documentElement.classList.contains('in-app'),
    refresh:window.CLIENT_OPTS.auth.autoRefreshToken}));
  if(r.inApp||r.sec!=='calendar'||r.refresh!==true)throw new Error(JSON.stringify(r));
  await p.close();
});
await b.close();
console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
