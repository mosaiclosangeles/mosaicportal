// The strategic calendar (Hannita, 30 Nov 2026): pending dates, the
// strategic colours, the Quarter view, Approve, New, Erwin's calendar only for
// the people allowed, and the phone layout. Every name and date here is made
// up. Run after building portal.html and starting spa.py (see README.md).
import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b=await chromium.launch();
let bad=0; const errs=[];
const step=async(n,f)=>{try{await f();console.log('  ok  '+n);}catch(e){console.log('  FAIL '+n+' — '+e.message);bad++;}};
const Y=new Date().getFullYear()+1;          // next year's Q1, what the view opens on
const ev=(id,title,date,o={})=>Object.assign({id:'cal:'+id,graphId:id,cal:'mosaic',title,date,end:date,
  allDay:true,where:null,notes:null,categories:[],pending:/\?/.test(title),recurring:false,private:false,kind:'cal',link:'https://outlook.example/'+id},o);
const FIX=[
  ev('p1','NYC?',Y+'-01-24'),
  ev('p2','Test Team Night? ',Y+'-01-31',{notes:'Proposed by the test ministry.'}),
  ev('a1','Test Vision Sunday',Y+'-02-07'),
  ev('l1','London Test Gathering',Y+'-02-14'),
  ev('h1','Test Team Huddle',Y+'-02-18',{allDay:false,startTime:'14:00',endTime:'14:30'}),
  Object.assign(ev('e1','Test Arena Retreat',Y+'-03-03'),{id:'erwin:e1',graphId:undefined,cal:'erwin'})
];
const calls=[];
const open=async({w=1400,h=950,rights={see_erwin:true,can_edit:true},mobile=false}={})=>{
  const p=await b.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.exposeFunction('logCall',x=>calls.push(JSON.parse(x)));
  await p.addInitScript(([fix,rights])=>{
    window.STUB_RIGHTS=rights;
    window.STUB_CAL=(body)=>{
      window.logCall(JSON.stringify(body));
      if(body.action==='approve')return {data:{ok:true,subject:fix.find(e=>e.graphId===body.id).title.replace(/\s*\?+\s*/g,' ').trim(),categories:['Approved']},error:null};
      if(body.action==='create')return {data:{ok:true,event:{id:'cal:new',graphId:'new',cal:'mosaic',title:body.title+(body.pending?'?':''),
        date:body.date,end:body.end,allDay:true,pending:!!body.pending,categories:[body.pending?'Pending':'Approved'],kind:'cal'}},error:null};
      const evs=fix.filter(e=>e.cal!=='erwin'||(body.include||[]).includes('erwin'));
      return {data:{ok:true,configured:true,complete:true,events:evs,can_write:true},error:null};
    };
  },[FIX,rights]);
  await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
  await p.goto('http://127.0.0.1:8100/calendar',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>typeof EVENTS!=='undefined'&&EVENTS.some(e=>e.id==='cal:p1'),{timeout:12000});
  await p.evaluate(()=>render());
  return p;
};

console.log('--- desktop, strategic group ---');
let p=await open();
await step('asks for Erwin\'s calendar, and the year after this one',async()=>{
  const c=calls.find(x=>!x.action);
  if(!c.include.includes('erwin'))throw new Error('include='+JSON.stringify(c.include));
  if(!c.end.startsWith(String(Y)+'-12-31'))throw new Error('end='+c.end);
});
await step('Pending is a "?" in the title',async()=>{
  const r=await p.evaluate(()=>EVENTS.filter(e=>e.pending).map(e=>e.title).sort());
  if(JSON.stringify(r)!==JSON.stringify(['NYC?','Test Team Night? ']))throw new Error(JSON.stringify(r));
});
await step('strategic colours: proposed, NYC, other campus, approved, Erwin, staff',async()=>{
  const r=await p.evaluate(()=>Object.fromEntries(EVENTS.filter(e=>/^(cal|erwin):/.test(e.id)).map(e=>[e.title,strategicKey(e)||laneOf(e)])));
  const want={'NYC?':'pending','Test Team Night? ':'pending','Test Vision Sunday':'approved',
    'London Test Gathering':'global','Test Team Huddle':'staff','Test Arena Retreat':'erwin'};
  for(const k in want)if(r[k]!==want[k])throw new Error(k+' is '+r[k]+', want '+want[k]);
});
await step('NYC once approved turns blue',async()=>{
  const k=await p.evaluate(()=>strategicKey({type:'other',title:'NYC',pending:false,campus:'New York City'}));
  if(k!=='nyc')throw new Error(k);
});
await step('the Pending filter shows only proposed dates',async()=>{
  await p.click('[data-state="pending"]');
  const r=await p.evaluate(()=>EVENTS.filter(shown).map(e=>e.title));
  if(r.some(t=>!/\?/.test(t)))throw new Error(JSON.stringify(r));
  await p.click('[data-state="all"]');
});
await step('Quarter opens on next Q1, split into needs approval / approved',async()=>{
  await p.click('[data-view="quarter"]');
  const sub=await p.textContent('.calhead .sub');
  if(!sub.includes('Q1 '+Y))throw new Error(sub);
  const t=await p.$$eval('.q-tile b',n=>n.map(x=>x.textContent));
  if(t[0]!=='2')throw new Error('needs approval = '+t[0]);
  const names=await p.$$eval('.q-sec',s=>s.map(x=>x.textContent));
  if(!names[0].includes('NYC?')||names[0].includes('Vision'))throw new Error('first section: '+names[0].slice(0,120));
  if(!names[1].includes('Test Vision Sunday'))throw new Error('approved section missing Vision Sunday');
});
await step('Approve from the card: asks Outlook, then the card says Approved',async()=>{
  await p.click('.q-ev[data-ev="cal:p2"]');
  await p.waitForSelector('#cardWrap.open .pendbox [data-approve]');
  const desc=await p.textContent('#cardBody');
  if(!desc.includes('Proposed by the test ministry'))throw new Error('the Outlook notes are not on the card');
  await p.click('#cardWrap [data-approve]');
  await p.waitForFunction(()=>!EVENTS.find(e=>e.id==='cal:p2').pending);
  const c=calls.find(x=>x.action==='approve');
  if(!c||c.id!=='p2')throw new Error(JSON.stringify(c));
  const title=await p.evaluate(()=>EVENTS.find(e=>e.id==='cal:p2').title);
  if(title!=='Test Team Night')throw new Error(title);
  if(await p.$('#cardWrap .pendbox'))throw new Error('the pending box is still on the card');
  await p.keyboard.press('Escape');
});
await step('New adds to Outlook as proposed by default',async()=>{
  await p.click('[data-new]');
  await p.fill('#nfTitle','Test Leaders Dinner');
  await p.fill('#nfDate',Y+'-02-20');
  await p.click('[data-calsave]');
  await p.waitForFunction(()=>EVENTS.some(e=>e.id==='cal:new'));
  const c=calls.find(x=>x.action==='create');
  if(!c.pending)throw new Error('not sent as pending');
  const e=await p.evaluate(()=>EVENTS.find(x=>x.id==='cal:new'));
  if(!e.pending||e.title!=='Test Leaders Dinner?')throw new Error(JSON.stringify(e));
});
await p.close();

console.log('--- desktop, everybody else ---');
calls.length=0;
p=await open({rights:{see_erwin:false,can_edit:false}});
await step('does not ask for Erwin\'s calendar, and shows no Erwin row',async()=>{
  const c=calls.find(x=>!x.action);
  if((c.include||[]).length)throw new Error(JSON.stringify(c.include));
  if(await p.$('[data-filter="erwin"]'))throw new Error('Erwin chip is showing');
});
await step('a pending card has no Approve button',async()=>{
  await p.evaluate(()=>openCard('cal:p1'));
  if(await p.$('#cardWrap [data-approve]'))throw new Error('Approve is offered');
  if(!(await p.$('#cardWrap .pendbox')))throw new Error('no proposed note');
});
await step('New has no Outlook form',async()=>{
  await p.keyboard.press('Escape');
  await p.click('[data-new]');
  if(await p.$('#nfTitle'))throw new Error('form shown');
});
await p.close();

console.log('--- phone ---');
p=await open({w:390,h:844,mobile:true});
await step('opens on List, and the first day is in the top half of the screen',async()=>{
  const v=await p.evaluate(()=>S.view);
  if(v!=='list')throw new Error('view '+v);
  await p.evaluate(()=>{S.month=new Date(new Date().getFullYear()+1,0,1);render();});
  const y=await p.$eval('.cl-day',n=>n.getBoundingClientRect().top);
  if(y>330)throw new Error('first day at '+Math.round(y)+'px');
  console.log('       first day at '+Math.round(y)+'px of 844');
});
await step('no sideways scroll on the page',async()=>{
  const w=await p.evaluate(()=>document.documentElement.scrollWidth);
  if(w>390)throw new Error('page is '+w+'px wide');
});
await p.close();
await b.close();
if(errs.length){console.log(errs.join('\n'));bad++;}
console.log(bad?bad+' failed':'all passed');
process.exit(bad?1:0);
