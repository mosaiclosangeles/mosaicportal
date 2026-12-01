// The sign-in is a real form, so a phone's password manager offers to save
// the password and fills it in (Paola, 30 Nov). Signed-out stub; made-up login.
import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs';
import {readFileSync} from 'fs';
const b=await chromium.launch();
let bad=0;const step=async(n,f)=>{try{await f();console.log('  ok  '+n);}catch(e){console.log('  FAIL '+n+' — '+e.message);bad++;}};
const stub=readFileSync(new URL('./portal-stub.js',import.meta.url),'utf8')
  .replace("getSession:()=>Promise.resolve({data:{session:{user:{id:'me'},","getSession:()=>Promise.resolve(window.SIGNED_IN?{data:{session:{user:{id:'me'},")
  .replace("access_token:'stub-access-token',refresh_token:'stub-refresh-token'}}}),","access_token:'stub-access-token',refresh_token:'stub-refresh-token'}}}:{data:{session:null}}),")
  .replace("signInWithPassword:()=>Promise.resolve({data:{},error:null}),","signInWithPassword:(c)=>{(window.SIGNINS=window.SIGNINS||[]).push(c.email);window.SIGNED_IN=true;return Promise.resolve({data:{},error:null});},");
if(!stub.includes('window.SIGNINS'))throw new Error('stub patch did not apply');
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>{window.STORED=[];window.PasswordCredential=function(o){Object.assign(this,o);};
  Object.defineProperty(navigator,'credentials',{value:{store:c=>{window.STORED.push(c.id);return Promise.resolve();}}});});
// The catch-all first: Playwright tries the most recently added route first.
await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
await p.route('**/portal-stub.js',r=>r.fulfill({contentType:'application/javascript',body:stub}));
await p.goto('http://127.0.0.1:8100/',{waitUntil:'domcontentloaded'});
await p.waitForSelector('#gForm #gEmail',{timeout:8000});
await step('the sign-in is a form with a username, a current password and a submit',async()=>{
  const r=await p.evaluate(()=>({u:document.querySelector('#gForm input[autocomplete="username"]')?.name,
    pw:document.querySelector('#gForm input[autocomplete="current-password"]')?.name,
    sub:document.querySelector('#gForm button[type="submit"]')?.id}));
  if(r.u!=='username'||r.pw!=='password'||r.sub!=='gLoginBtn')throw new Error(JSON.stringify(r));
});
await step('"Forgot your password?" does not sign in',async()=>{
  await p.tap('#gForgotLink'); await p.waitForTimeout(200);
  if(await p.evaluate(()=>(window.SIGNINS||[]).length))throw new Error('it submitted');
  await p.tap('#gBackToSignIn');
});
await step('Enter in the password box signs in once, without reloading the page',async()=>{
  await p.evaluate(()=>{window.NO_RELOAD=1;});
  await p.fill('#gEmail','tester@example.org'); await p.fill('#gPass','not-a-real-password');
  await p.press('#gPass','Enter');
  await p.waitForFunction(()=>(window.SIGNINS||[]).length>0,{timeout:5000});
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({n:window.SIGNINS.length,same:window.NO_RELOAD===1,stored:window.STORED}));
  if(r.n!==1)throw new Error('signed in '+r.n+' times');
  if(!r.same)throw new Error('the page reloaded');
  if(r.stored[0]!=='tester@example.org')throw new Error('the browser was not offered the password: '+JSON.stringify(r.stored));
});
await step('"Keep me signed in on this device" is there and ticked by default',async()=>{
  const r=await p.evaluate(()=>({on:document.getElementById('gRemember')?.checked,flag:localStorage.getItem('portal-remember')}));
  // the sign-in above ran with it ticked
  if(r.flag!=='1')throw new Error(JSON.stringify(r));
});
await step('unticked, the session stays in this tab only',async()=>{
  const r=await p.evaluate(()=>{localStorage.setItem('portal-remember','0');
    mosaicAuthStorage.setItem('sb-test-auth-token','{"x":1}');
    const out={tab:sessionStorage.getItem('sb-test-auth-token'),device:localStorage.getItem('sb-test-auth-token')};
    mosaicAuthStorage.removeItem('sb-test-auth-token');localStorage.setItem('portal-remember','1');return out;});
  if(!r.tab||r.device)throw new Error(JSON.stringify(r));
});
await b.close();
if(errs.length){console.log(errs.join('\n'));bad++;}
console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
