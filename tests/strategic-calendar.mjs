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
const open=async({w=1400,h=950,rights={see_erwin:true,can_edit:true},mobile=false,erwinHangs=false}={})=>{
  const p=await b.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.exposeFunction('logCall',x=>calls.push(JSON.parse(x)));
  await p.addInitScript(([fix,rights,hang])=>{
    window.STUB_RIGHTS=rights;
    window.STUB_CAL=(body)=>{
      window.logCall(JSON.stringify(body));
      if(hang&&body.only==='erwin')return {data:{ok:false,error:'Calendar read failed (504)'},error:null};
      if(body.action==='approve')return {data:{ok:true,subject:fix.find(e=>e.graphId===body.id).title.replace(/\s*\?+\s*/g,' ').trim(),categories:['Approved']},error:null};
      if(body.action==='create')return {data:{ok:true,event:{id:'cal:new',graphId:'new',cal:'mosaic',title:body.title+(body.pending?'?':''),
        date:body.date,end:body.end,allDay:true,pending:!!body.pending,categories:[body.pending?'Pending':'Approved'],kind:'cal'}},error:null};
      const evs=fix.filter(e=>e.cal!=='erwin'||(body.include||[]).includes('erwin'));
      return {data:{ok:true,configured:true,complete:true,events:evs,can_write:true},error:null};
    };
  },[FIX,rights,erwinHangs]);
  await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
  await p.goto('http://127.0.0.1:8100/calendar',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>typeof EVENTS!=='undefined'&&EVENTS.some(e=>e.id==='cal:p1'),{timeout:12000});
  await p.evaluate(()=>render());
  return p;
};

console.log('--- desktop, strategic group ---');
let p=await open();
await step('the shared calendar comes on its own, Erwin\'s in a second request',async()=>{
  const first=calls.find(x=>!x.action&&!x.only), er=calls.find(x=>x.only==='erwin');
  if((first.include||[]).length)throw new Error('the shared read waits on Erwin: '+JSON.stringify(first.include));
  if(!er||!er.include.includes('erwin'))throw new Error('no separate request for Erwin');
  if(!first.end.startsWith(String(Y)+'-12-31'))throw new Error('end='+first.end);
  await p.waitForFunction(()=>EVENTS.some(e=>e.type==='erwin'));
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

console.log('--- Erwin\'s calendar fails to arrive ---');
calls.length=0;
p=await open({erwinHangs:true}).catch(async e=>{throw e;});
await step('the shared calendar still shows, and the page says Erwin\'s did not load',async()=>{
  await p.waitForSelector('[data-erwinretry]',{timeout:8000});
  const n=await p.evaluate(()=>EVENTS.filter(e=>/^cal:/.test(e.id)).length);
  if(!n)throw new Error('the shared calendar is gone too');
  const t=await p.textContent('#main .banner');
  if(!/Erwin/.test(t))throw new Error(t);
});
await p.close();

console.log('--- desktop, everybody else ---');
calls.length=0;
p=await open({rights:{see_erwin:false,can_edit:false}});
await step('does not ask for Erwin\'s calendar, and shows no Erwin row',async()=>{
  if(calls.some(x=>(x.include||[]).includes('erwin')||x.only))throw new Error(JSON.stringify(calls));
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
for(const w of [390,375,320]){
  p=await open({w,h:w===320?640:844,mobile:true});
  await p.evaluate(()=>{S.month=new Date(new Date().getFullYear()+1,0,1);render();});
  await step(w+'px: month is a dot per entry, not cut-off names',async()=>{
    if(!(await p.$('.mdots')))throw new Error('no phone month');
    if(await p.$('#main .cell .ev'))throw new Error('the desktop grid is drawn');
    const dots=await p.$$eval('[data-pickday="'+(new Date().getFullYear()+1)+'-01-24"] .md-dots i',n=>n.map(x=>x.className));
    if(!dots.includes('pend'))throw new Error('NYC? on the 24th is not an open ring: '+JSON.stringify(dots));
  });
  await step(w+'px: tapping a day lists it underneath',async()=>{
    await p.tap('[data-pickday="'+(new Date().getFullYear()+1)+'-01-24"]');
    const txt=await p.textContent('.md-day');
    if(!txt.includes('NYC?'))throw new Error(txt.slice(0,120));
  });
  await step(w+'px: every control is on screen, no sideways scroll',async()=>{
    const r=await p.evaluate(()=>{
      const out=[...document.querySelectorAll('.calhead button')].map(b=>b.getBoundingClientRect())
        .filter(x=>x.right>innerWidth+0.5||x.left<-0.5).length;
      return {out,w:document.documentElement.scrollWidth,iw:innerWidth};
    });
    if(r.out)throw new Error(r.out+' header buttons off screen');
    if(r.w>r.iw)throw new Error('page is '+r.w+'px wide');
  });
  await step(w+'px: tap targets are at least 34px',async()=>{
    const small=await p.$$eval('.calhead button,.calfilters button',n=>n.map(b=>[b.textContent.trim(),b.getBoundingClientRect().height]).filter(x=>x[1]<34));
    if(small.length)throw new Error(JSON.stringify(small));
  });
  await p.close();
}
p=await open({w:390,h:844,mobile:true});
await step('swiping left moves a month, right comes back',async()=>{
  const m0=await p.evaluate(()=>S.month.getMonth());
  const swipe=async dx=>p.evaluate(dx=>{
    const el=document.querySelector('.mdots')||document.querySelector('#main');
    const t=(x)=>new Touch({identifier:1,target:el,clientX:x,clientY:400});
    el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t(200)],changedTouches:[t(200)]}));
    el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[t(200+dx)]}));
  },dx);
  await swipe(-120);
  const m1=await p.evaluate(()=>S.month.getMonth());
  if(m1!==(m0+1)%12)throw new Error('after swipe left month '+m1+', was '+m0);
  await swipe(120);
  if(await p.evaluate(()=>S.month.getMonth())!==m0)throw new Error('swipe right did not come back');
});
await step('the header stays on screen while the list scrolls',async()=>{
  await p.click('[data-view="list"]');
  await p.evaluate(()=>{S.month=new Date(new Date().getFullYear()+1,0,1);render();window.scrollTo(0,600);});
  const top=await p.$eval('.calhead',n=>n.getBoundingClientRect().top);
  if(top<50||top>60)throw new Error('header at '+top+'px');
});
await step('the list shows the time',async()=>{
  await p.evaluate(()=>{S.month=new Date(new Date().getFullYear()+1,1,1);render();});
  const t=await p.textContent('[data-ev="cal:h1"]');
  if(!t.includes('2pm'))throw new Error(t);
});
await p.close();
await b.close();
if(errs.length){console.log(errs.join('\n'));bad++;}
console.log(bad?bad+' failed':'all passed');
process.exit(bad?1:0);
