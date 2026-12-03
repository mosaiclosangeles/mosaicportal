// The strategic calendar (Hannita, 30 Nov 2026): pending dates, the
// strategic colours, the time range, Approve, New, Erwin's calendar only for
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
  ev('p2','Test Team Night? ',Y+'-01-31',{notes:'Proposed by the test ministry.',uid:'UID-P2'}),
  ev('a1','Test Vision Sunday',Y+'-02-07'),
  ev('l1','London Test Gathering',Y+'-02-14'),
  ev('h1','Test Team Huddle',Y+'-02-18',{allDay:false,startTime:'14:00',endTime:'14:30'}),
  Object.assign(ev('e1','Test Arena Retreat',Y+'-03-03'),{id:'erwin:e1',graphId:'e1',cal:'erwin'}),
  // The same Team Night, invited onto Erwin's calendar: same Outlook id, title typed differently.
  Object.assign(ev('e2','Team Night (test)?',Y+'-01-31'),{id:'erwin:e2',graphId:'e2',cal:'erwin',uid:'UID-P2'})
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
      if(body.action==='approve'){const sh=fix.find(e=>e.graphId===body.id&&e.cal==='mosaic');
        return {data:{ok:true,subject:sh?sh.title.replace(/\s*\?+\s*/g,' ').trim():'',categories:['Approved'],
          erwin:body.erwinId?{ok:true,subject:'Team Night (test)'}:null},error:null};}
      if(body.action==='copy'||body.action==='copy_to_erwin'){const sh=fix.find(e=>e.graphId===body.id);
        return {data:{ok:true,event:Object.assign({},sh,{id:'erwin:copy',graphId:'copy',cal:'erwin',uid:'UID-COPY'})},error:null};}
      if(body.action==='update'){const sh=fix.find(e=>e.graphId===body.id)||fix[0];
        return {data:{ok:true,event:Object.assign({},sh,
          {title:(body.title!==undefined?body.title+' (Renamed by Outlook)':sh.title),
           notes:(body.notes!==undefined?body.notes:sh.notes)})},error:null};}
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
  if(JSON.stringify(r)!==JSON.stringify(['NYC?','Team Night (test)?','Test Team Night? ']))throw new Error(JSON.stringify(r));
});
await step('colour is where it is or whose calendar; proposed keeps its colour',async()=>{
  const r=await p.evaluate(()=>Object.fromEntries(EVENTS.filter(e=>/^(cal|erwin):/.test(e.id)).map(e=>[e.title,strategicKey(e)||laneOf(e)])));
  const want={'NYC?':'nyc','Test Team Night? ':'la','Test Vision Sunday':'la',
    'London Test Gathering':'london','Test Team Huddle':'staff','Test Arena Retreat':'erwin'};
  for(const k in want)if(r[k]!==want[k])throw new Error(k+' is '+r[k]+', want '+want[k]);
});
await step('status is the colour (mustard / green); where it is is the stripe',async()=>{
  const r=await p.evaluate(()=>[statusStyle(EVENTS.find(e=>e.id==='cal:p1')),statusStyle(Object.assign({},EVENTS.find(e=>e.id==='cal:p1'),{pending:false,status:'done'}))]);
  if(!/st-pend/.test(r[0])||!/dashed/.test(r[0])||!/c-nyc/.test(r[0]))throw new Error('pending NYC: '+r[0]);
  if(!/st-ok/.test(r[1])||/dashed/.test(r[1])||!/c-nyc/.test(r[1]))throw new Error('approved NYC: '+r[1]);
});
await step('every campus and calendar on the key has its own colour',async()=>{
  const r=await p.evaluate(()=>['la','nyc','chicago','london','mexico','ecuador','online','erwin','staff','fac'].map(k=>getComputedStyle(document.documentElement).getPropertyValue(WHERE[k].hue.slice(4,-1)).trim()));
  if(new Set(r).size!==r.length)throw new Error(JSON.stringify(r));
});
await step('NYC once approved turns blue',async()=>{
  const k=await p.evaluate(()=>strategicKey({type:'other',title:'NYC',pending:false,campus:'New York City'}));
  if(k!=='nyc')throw new Error(k);
});
await step('the Pending filter (in the Filter panel) shows only proposed dates, and says so as a chip',async()=>{
  await p.click('[data-fpanel]'); await p.click('[data-frow="status"]'); await p.click('[data-fopt="status:pending"]');
  const r=await p.evaluate(()=>EVENTS.filter(shown).map(e=>e.title));
  if(r.some(t=>!/\?/.test(t)))throw new Error(JSON.stringify(r));
  const chip=await p.textContent('.calchips');
  if(!/Pending/.test(chip))throw new Error('no chip: '+chip);
  await p.click('.calchips [data-fx="status"]');
  if(await p.evaluate(()=>S.state)!=='all')throw new Error('the chip × did not clear it');
});
await step('opens on Q1 2027 in the time range, beside Roadmap / Overview / Month / List',async()=>{
  // An admin has the Roadmap by default (Hannita, 1 Dec), so there are three
  // views here; it still opens on Month.
  const views=await p.$$eval('.seg button[data-view]',n=>n.map(x=>x.textContent.trim()));
  if(views.join('|')!=='Roadmap|Overview|Month|List')throw new Error('views: '+views.join('|'));
  if(await p.evaluate(()=>S.view)!=='month')throw new Error('opened on '+await p.evaluate(()=>S.view));
  const sel=await p.$eval('[data-timeframe] option[value=""]',o=>o.textContent);
  if(sel!=='Q1 '+Y)throw new Error('time range reads '+sel);
  const months=await p.$$eval('.mv-month b',n=>n.map(x=>x.textContent));
  if(months.join('|')!==['January','February','March'].map(m=>m+' '+Y).join('|'))throw new Error('Month view months: '+months.join('|'));
  const open=await p.$$eval('.mv-month',n=>n.map(x=>x.getAttribute('aria-expanded')));
  if(open.join()!=='true,false,false')throw new Error('only the first month should start open: '+open);
  await p.click('.mv-month[data-mtoggle="'+Y+'-02"]');
  if(await p.$eval('.mv-month[data-mtoggle="'+Y+'-02"]',x=>x.getAttribute('aria-expanded'))!=='true')throw new Error('February did not open');
  await p.click('.mv-month[data-mtoggle="'+Y+'-02"]');
  const t=await p.$$eval('.q-tile b',n=>n.map(x=>x.textContent));
  if(t[0]!=='2')throw new Error('needs approval = '+t[0]);
});
await step('Approve from the card: asks Outlook, then the card says Approved',async()=>{
  await p.click('[data-view="list"]');
  await p.click('.cl-ev[data-ev="cal:p2"]');
  await p.waitForSelector('#cardWrap.open .pendbox [data-approve]');
  const desc=await p.textContent('#cardBody');
  if(!desc.includes('Proposed by the test ministry'))throw new Error('the Outlook notes are not on the card');
  await p.click('#cardWrap [data-approve]');
  await p.waitForFunction(()=>!EVENTS.find(e=>e.id==='cal:p2').pending);
  const c=calls.find(x=>x.action==='approve');
  if(!c||c.id!=='p2'||c.erwinId!=='e2')throw new Error('both copies should be approved: '+JSON.stringify(c));
  const title=await p.evaluate(()=>EVENTS.find(e=>e.id==='cal:p2').title);
  if(title!=='Test Team Night')throw new Error(title);
  if(await p.$('#cardWrap .pendbox'))throw new Error('the pending box is still on the card');
  await p.keyboard.press('Escape');
});
await step('the same event on both calendars is one card, and says which calendars',async()=>{
  const r=await p.evaluate(y=>{const cards=evOn(D(y+'-01-31'));
    const c=cards.find(x=>(x.parts||[]).some(q=>q.id==='erwin:e2'));
    return {n:cards.length,parts:c?(c.parts||[]).map(q=>q.id):[],on:c?calendarsOf(c):''};},Y);
  if(r.n!==1||r.parts.length!==2)throw new Error(JSON.stringify(r));
  if(!/Mosaic Calendar.*Erwin/.test(r.on))throw new Error(r.on);
});
await step('the card says where it lives, and + adds it to Erwin\'s calendar',async()=>{
  await p.evaluate(()=>openCard('cal:a1'));
  await p.waitForSelector('#cardWrap .liveson');
  // The close button sits over the first row of tags; nothing may sit under it.
  const hit=await p.evaluate(()=>{const x=document.getElementById('cardClose').getBoundingClientRect();
    return [...document.querySelectorAll('#cardBody > div:first-child > *')].some(el=>{const r=el.getBoundingClientRect();
      return r.width&&r.right>x.left&&r.left<x.right&&r.bottom>x.top&&r.top<x.bottom;});});
  if(hit)throw new Error('something on the card sits under its close button');
  const before=await p.textContent('#cardWrap .liveson');
  if(!/Lives on/.test(before)||!/Mosaic Calendar/.test(before))throw new Error(before);
  // The menu is closed until + is pressed: a display rule once beat [hidden]
  // and left "Add to Erwin's calendar" showing on every card.
  if(await p.isVisible('#cardWrap [data-addcal$="|erwin"]'))throw new Error('the Add menu shows before + is pressed');
  await p.click('#cardWrap [data-addcalopen]');
  if(!(await p.isVisible('#cardWrap [data-addcal$="|erwin"]')))throw new Error('+ did not open the Add menu');
  await p.click('#cardWrap [data-addcal$="|erwin"]');
  await p.waitForFunction(()=>EVENTS.some(e=>e.id==='erwin:copy'));
  const c=calls.find(x=>x.action==='copy');
  if(!c||c.id!=='a1'||c.from!=='mosaic'||c.to!=='erwin')throw new Error(JSON.stringify(c));
  const after=await p.textContent('#cardWrap .liveson');
  if(!/Erwin/.test(after))throw new Error('the card does not say it is on Erwin\'s now: '+after);
  if(await p.$('#cardWrap [data-addcalopen]'))throw new Error('+ is still offered with nothing left to add');
  await p.keyboard.press('Escape');
});
await step('one of Erwin\'s entries can be added to the Mosaic Calendar',async()=>{
  await p.evaluate(()=>openCard('erwin:e1'));
  await p.waitForSelector('#cardWrap [data-addcalopen]');
  await p.click('#cardWrap [data-addcalopen]');
  if(!(await p.$('#cardWrap [data-addcal$="|mosaic"]')))throw new Error('no Add to Mosaic Calendar');
  await p.keyboard.press('Escape');
});
await step('a planning-board item marked Global is church-wide, not "other campuses"',async()=>{
  const k=await p.evaluate(()=>strategicKey({type:'event',campus:'Global',title:'Shape on Track'}));
  if(k!=='la')throw new Error(k);
});
await step('calendar entries are never labelled "Sent"',async()=>{
  const r=await p.evaluate(()=>[statusLabel(EVENTS.find(e=>e.id==='cal:a1')),statusLabel(EVENTS.find(e=>e.id==='cal:p1'))]);
  if(r[0]!=='Approved'||r[1]!=='Proposed')throw new Error(JSON.stringify(r));
});
await step('milestones use the planning board\'s names (Launch … Go), with their meaning',async()=>{
  const h=await p.evaluate(()=>milestonesHTML({kickoff:'2027-01-01',approved:'2027-02-01',ready:'2027-03-01',launch:'2027-03-10'}));
  for(const w of ['Launch','Approved','Set','Go','The start of Execute'])if(!h.includes(w))throw new Error('missing '+w);
  if(/Kick-Off|>Ready</.test(h))throw new Error('old names');
});
await step('the time range: a year, the arrows, a custom range, a quarter',async()=>{
  await p.click('[data-view="list"]');
  const lbl=()=>p.$eval('[data-timeframe] option[value=""]',o=>o.textContent);
  await p.selectOption('[data-timeframe]','year:'+Y);
  if(await lbl()!==String(Y))throw new Error(await lbl());
  if(!(await p.$('.cl-month')))throw new Error('a year-long list has no month headings');
  await p.click('[data-nav="1"]'); if(await lbl()!==String(Y+1))throw new Error('arrow: '+await lbl());
  await p.selectOption('[data-timeframe]','custom');
  await p.fill('#pFrom',Y+'-01-20'); await p.fill('#pTo',Y+'-02-10'); await p.click('[data-period="custom"]');
  const t=await p.textContent('#main .callist'); if(!t.includes('Test Team Night')||t.includes('Test Arena'))throw new Error('range: '+t.slice(0,120));
  await p.selectOption('[data-timeframe]','q:'+Y+':1');
  if(await lbl()!=='Q1 '+Y)throw new Error('quarter: '+await lbl());
  await p.click('[data-nav="1"]'); if(await lbl()!=='Q2 '+Y)throw new Error('quarter arrow: '+await lbl());
  await p.click('[data-nav="-1"]');
});
await step('the approval cards follow the status: both for All, one for Pending or Approved',async()=>{
  await p.evaluate(()=>{S.state='all';render();});
  const cards=async()=>p.$$eval('.q-tile span',n=>n.map(x=>x.textContent).join('|'));
  if(await cards()!=='Needs approval|Approved')throw new Error('All: '+await cards());
  await p.click('.q-tile[data-state="pending"]');
  if(await cards()!=='Needs approval')throw new Error('Pending: '+await cards());
  if(!(await p.$('.callist [data-approve]')))throw new Error('no Approve button in the list');
  await p.click('.q-tile[data-state="pending"]');
  if(await p.evaluate(()=>S.state)!=='all')throw new Error('tapping it again did not go back to both');
  await p.evaluate(()=>{S.state='approved';render();});
  if(await cards()!=='Approved')throw new Error('Approved: '+await cards());
  await p.evaluate(()=>{S.state='all';render();});
  await p.click('[data-view="month"]');
});
await step('the key is a switch: tapping NYC hides NYC, says so, and the panel agrees',async()=>{
  await p.evaluate(()=>{S.colorBy='strategic';render();});
  const nycShown=()=>p.evaluate(()=>EVENTS.filter(e=>e.id==='cal:p1').some(shown));
  if(!(await nycShown()))throw new Error('NYC? should start shown');
  await p.click('.legend [data-legend="where:nyc"]');
  if(await nycShown())throw new Error('NYC is still shown');
  if(await p.$eval('.legend [data-legend="where:nyc"]',b=>b.getAttribute('aria-pressed'))!=='false')throw new Error('key not marked off');
  if(!/Hiding New York City/.test(await p.textContent('.calchips')))throw new Error('no chip');
  await p.click('[data-fpanel]'); await p.click('[data-frow="where"]');
  if(await p.$eval('[data-fopt="where:nyc"]',b=>b.classList.contains('on')))throw new Error('panel disagrees');
  await p.evaluate(()=>{S.fpanel=false;render();});
  await p.click('.legend [data-legend="where:nyc"]');
  if(!(await nycShown()))throw new Error('NYC did not come back');
  await p.click('.legend [data-legend="cal:staff"]');
  if(await p.evaluate(()=>S.filters.has('staff')))throw new Error('Staff in the key did not switch the Calendars filter');
  await p.click('.legend [data-legend="cal:staff"]');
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
/* EDIT IN PLACE (Hannita, 2 Dec: "Can we have an edit option here? It should
   be available only for admin users", then "I want to be able to double click
   something and edit or click the pencil next to the title"). */
await step('an admin edits the title from the card, and Outlook decides what it says',async()=>{
  await p.evaluate(()=>{ME.role='admin';ME.preview=null;CAL_RIGHTS.can_edit=true;openCard('cal:a1');});
  await p.waitForSelector('#cardWrap h1 .cedit',{timeout:8000});
  await p.click('#cardWrap h1 .cedit');
  await p.waitForSelector('#ceditIn',{timeout:8000});
  await p.fill('#ceditIn','Test Vision Sunday — Renamed');
  const n=calls.length;
  await p.click('[data-ceditsave]');
  await p.waitForFunction(()=>!document.getElementById('ceditIn'),{timeout:8000}).catch(()=>{});
  const sent=calls.slice(n).find(c=>c.action==='update');
  if(!sent)throw new Error('no update was sent: '+JSON.stringify(calls.slice(n)));
  if(sent.title!=='Test Vision Sunday — Renamed')throw new Error('sent '+sent.title);
  if(sent.cal!=='mosaic')throw new Error('wrote to '+sent.cal);
  const shown=await p.textContent('#cardWrap h1');
  // the stub answers with Outlook's own version, which is what must be drawn
  if(!/Renamed by Outlook/.test(shown))
    throw new Error('the card shows what was typed, not what Outlook stored: '+shown);
});
await step('double-clicking the description opens the same editor',async()=>{
  await p.dblclick('#cardWrap .desc');
  await p.waitForSelector('#ceditIn',{timeout:8000});
  await p.click('[data-ceditcancel]');
  if(await p.$('#ceditIn'))throw new Error('Cancel left the editor open');
});
/* 🐛 EDIT THE SOURCE THE CARD IS SHOWING. A card can merge the planning
   board's item with Outlook's copy, and the fields on screen are the CLICKED
   part's — but cardEditPart preferred the Outlook part whatever was shown, so
   the pencil beside the board's title saved to Outlook: the field on screen
   did not change and a different source quietly did. Codex, 2 Dec. */
await step('on a merged card the pencil edits the part being shown',async()=>{
  const r=await p.evaluate(()=>{
    ME.role='admin'; ME.preview=null; CAL_RIGHTS.can_edit=true;
    // the SAME day and title as the Outlook fixture cal:a1, so the two merge
    // into one card — which is the case this guards
    // the Outlook fixture's CURRENT day and title — an earlier step in this
    // file renames it, so hard-coding the title merges nothing
    const ol=EVENTS.find(x=>x.id==='cal:a1');
    const day=ol.date;
    EVENTS.push({id:'pm:merged-item:'+day,type:'event',title:ol.title,
      boardId:'merged-item',campus:'LA',date:day,dateEnd:day,desc:'from the board'});
    const card=cardOf('pm:merged-item:'+day)||EVENTS.find(x=>x.id==='pm:merged-item:'+day);
    const parts=(card.parts||[card]).map(x=>x.id);
    const onBoard=cardEditPart(card,EVENTS.find(x=>x.id==='pm:merged-item:'+day));
    const outlookPart=EVENTS.find(x=>x.id==='cal:a1');
    const onOutlook=cardEditPart(cardOf('cal:a1')||outlookPart,outlookPart);
    EVENTS=EVENTS.filter(e=>e.id!=='pm:merged-item:'+day); render();
    return {parts,
      board:onBoard?(onBoard.board||onBoard.id):null,
      outlook:onOutlook?(onOutlook.graphId||onOutlook.id):null};});
  if(r.parts.length<2)
    throw new Error('the fixture did not merge, so this proves nothing: '+JSON.stringify(r.parts));
  if(r.board!=='merged-item')
    throw new Error('the pencil on a board item does not edit the board: '+r.board+' (parts '+r.parts+')');
  if(!r.outlook)throw new Error('an Outlook entry lost its pencil: '+r.outlook);
});
await step('nobody but an admin is offered a pencil',async()=>{
  const r=await p.evaluate(()=>{
    const out={};
    ME.role='staff'; openCard('cal:a1'); out.staff=!!document.querySelector('#cardWrap .cedit');
    ME.role='admin'; ME.preview='staff'; openCard('cal:a1'); out.preview=!!document.querySelector('#cardWrap .cedit');
    ME.preview=null; CAL_RIGHTS.can_edit=false; openCard('cal:a1'); out.noWrite=!!document.querySelector('#cardWrap .cedit');
    CAL_RIGHTS.can_edit=true; openCard('cal:a1'); out.admin=!!document.querySelector('#cardWrap .cedit');
    closeCard(); return out;});
  if(r.staff)throw new Error('a staff account is offered the pencil');
  if(r.preview)throw new Error('previewing a role still shows the pencil');
  if(r.noWrite)throw new Error('somebody who may not write the calendar is offered the pencil');
  if(!r.admin)throw new Error('an admin is NOT offered the pencil');
});
await p.close();

/* 🐛 THE PERIOD PICKER REACHES FURTHER BACK THAN THE READ DOES (Hannita,
   2 Dec: "i still do not see 2026"). The list offers last year, and the read
   starts 120 days ago — so picking last year drew eleven empty months under a
   subtitle saying hundreds of things were on it. An empty grid under a count
   reads as a broken page, not as dates nobody fetched. */
console.log('--- a period outside the loaded window is fetched ---');
p=await open();
await step('picking last year asks Outlook for last year',async()=>{
  await p.waitForFunction(()=>CAL_WINDOW&&CAL_WINDOW.from,{timeout:12000});
  const first=await p.evaluate(()=>CAL_WINDOW.from);
  const last=String(new Date().getFullYear()-1);
  if(first<=last+'-01-01')throw new Error('the default window already reaches '+first+', so this proves nothing');
  const n=calls.length;
  await p.evaluate(y=>{S.tf='year:'+y;S.range={from:y+'-01-01',to:y+'-12-31'};render();},last);
  await p.waitForFunction(w=>CAL_WINDOW.from<w,{timeout:12000},first).catch(()=>{});
  const after=await p.evaluate(()=>CAL_WINDOW.from);
  const asked=calls.slice(n).map(c=>c.start).filter(Boolean);
  if(after>=first)throw new Error('the window never widened: still '+after);
  if(!asked.some(st=>st<=last+'-01-01'))
    throw new Error('no request was made for last year: '+JSON.stringify(asked));
  // and it asks ONCE, not on every render
  const n2=calls.length;
  await p.evaluate(()=>{render();render();});
  if(calls.length>n2)throw new Error('re-rendering asked again — '+(calls.length-n2)+' more requests');
});
await p.close();

console.log('--- the last load is drawn at once ---');
{
  const q=await b.newPage({viewport:{width:1300,height:900}});
  q.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await q.addInitScript(([y])=>{
    localStorage.setItem('cal-cache-v1:me',JSON.stringify({at:Date.now(),rights:{see_erwin:false,can_edit:false},
      shared:[{id:'cal:cached',graphId:'cached',cal:'mosaic',title:'Cached Test Event',date:y+'-01-12',end:y+'-01-12',allDay:true,pending:false,kind:'cal'}]}));
    window.STUB_RIGHTS={see_erwin:false,can_edit:false};
    window.STUB_CAL=()=>new Promise(()=>{});   // Outlook never answers
  },[Y]);
  await q.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
  await q.goto('http://127.0.0.1:8100/calendar',{waitUntil:'domcontentloaded'});
  await step('with Outlook still loading, the saved copy is on screen and says Updating…',async()=>{
    await q.waitForFunction(()=>typeof EVENTS!=='undefined'&&EVENTS.some(e=>e.id==='cal:cached'),{timeout:8000});
    await q.evaluate(()=>render());
    const t=await q.textContent('#main');
    if(!t.includes('Cached Test Event'))throw new Error('not drawn');
    if(!t.includes('Updating'))throw new Error('no Updating… note');
  });
  await step('signing out clears the saved copy',async()=>{
    await q.evaluate(()=>calCacheClear());
    if(await q.evaluate(()=>localStorage.getItem('cal-cache-v1:me')))throw new Error('still there');
  });
  await q.close();
}

console.log('--- phone ---');
for(const w of [390,375,320]){
  p=await open({w,h:w===320?640:844,mobile:true});
  /* A phone now OPENS on the agenda (Hannita, 1 Dec: "I can see the calendar
     from the top", "like look the google calendar app") — seven columns at
     390px can only hold dots, and dots do not say what a day holds. The month
     grid is still there and still has to work, so these checks pick it the way
     a person does, with the Month button, instead of relying on the default. */
  await p.evaluate(()=>{S.view='month';S.viewPicked=true;render();});
  await step(w+'px: the phone opens on the agenda, not the grid',async()=>{
    const q=await open({w,h:w===320?640:844,mobile:true});
    const v=await q.evaluate(()=>S.view);
    await q.close();
    if(v!=='list')throw new Error('opened on '+v);
  });
  await step(w+'px: month is a dot per entry, not cut-off names',async()=>{
    if(!(await p.$('.mdots')))throw new Error('no phone month');
    if(await p.$('#main .cell .ev'))throw new Error('the desktop grid is drawn');
    const dots=await p.$$eval('[data-pickday="'+(new Date().getFullYear()+1)+'-01-24"] .md-dots i',n=>n.map(x=>x.getAttribute('style')));
    if(!dots.some(d=>/st-pend/.test(d)))throw new Error('NYC? on the 24th is not a mustard (pending) dot: '+JSON.stringify(dots));
  });
  await step(w+'px: tapping a day lists it underneath',async()=>{
    await p.tap('[data-pickday="'+(new Date().getFullYear()+1)+'-01-24"]');
    const txt=await p.textContent('.md-day');
    if(!txt.includes('NYC?'))throw new Error(txt.slice(0,120));
  });
  await step(w+'px: every control is on screen, no sideways scroll',async()=>{
    const r=await p.evaluate(()=>{
      const out=[...document.querySelectorAll('.calhead button,.calhead .tf,.calhead select')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect())
        .filter(x=>x.right>innerWidth-16+0.5||x.left<16-0.5).length;   // inside the page's 16px margin
      return {out,w:document.documentElement.scrollWidth,iw:innerWidth};
    });
    if(r.out)throw new Error(r.out+' header buttons off screen');
    if(r.w>r.iw)throw new Error('page is '+r.w+'px wide');
  });
  await step(w+'px: + and Filter do not touch, and Filter opens under the header',async()=>{
    // The separation between the two boxes on whichever side they are apart.
    // It used to measure only "+ is right of Filter" and "Filter is below +",
    // so once Filter moved to the right-hand end of its row — with + still
    // floating hundreds of pixels BELOW it — the one real gap, the vertical
    // one, was the term that was never measured and the pair read as touching.
    const r=await p.evaluate(()=>{const a=document.querySelector('.calnew').getBoundingClientRect(),b=document.querySelector('.fbtn').getBoundingClientRect();
      return {gap:Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom)};});
    if(r.gap<6)throw new Error('gap '+r.gap+'px');
    await p.tap('[data-fpanel]');
    const q=await p.evaluate(()=>({pop:document.getElementById('fPop').getBoundingClientRect().top,head:document.querySelector('.calhead').getBoundingClientRect().bottom}));
    if(q.pop<q.head||q.pop>q.head+20)throw new Error('panel top '+q.pop+' vs header bottom '+q.head);
    await p.evaluate(()=>{S.fpanel=false;render();});
  });
  await step(w+'px: tap targets are at least 34px',async()=>{
    const small=await p.$$eval('.calhead button,.calhead .tf,.calfilters button',n=>n.filter(b=>b.offsetParent).map(b=>[b.textContent.trim(),b.getBoundingClientRect().height]).filter(x=>x[1]<34));
    if(small.length)throw new Error(JSON.stringify(small));
  });
  await p.close();
}
p=await open({w:390,h:844,mobile:true});
await step('swiping left moves a month, right comes back',async()=>{
  const m0=await p.evaluate(()=>curRange().from);
  const swipe=async dx=>p.evaluate(dx=>{
    const el=document.querySelector('.mdots')||document.querySelector('#main');
    const t=(x)=>new Touch({identifier:1,target:el,clientX:x,clientY:400});
    el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t(200)],changedTouches:[t(200)]}));
    el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[],changedTouches:[t(200+dx)]}));
  },dx);
  await swipe(-120);
  const m1=await p.evaluate(()=>curRange().from);
  if(!(m1>m0))throw new Error('after swipe left the range starts '+m1+', was '+m0);
  await swipe(120);
  if(await p.evaluate(()=>curRange().from)!==m0)throw new Error('swipe right did not come back');
});
await step('the header stays on screen while the list scrolls',async()=>{
  await p.click('[data-view="list"]');
  await p.evaluate(()=>{render();window.scrollTo(0,600);});
  const top=await p.$eval('.calhead',n=>n.getBoundingClientRect().top);
  if(top<50||top>60)throw new Error('header at '+top+'px');
});
await step('the list shows the time',async()=>{
  await p.evaluate(()=>render());
  const t=await p.textContent('[data-ev="cal:h1"]');
  if(!t.includes('2pm'))throw new Error(t);
});
/* A proposed date keeps its proposed colour even when it merges with the
   planning board's own entry for the same thing.

   This is the trap: the board leads a merged card, and normTitle strips the
   "?" along with every other punctuation mark, so "Team Night?" and "Team
   Night" group together. Reading the lead's own pending flag answered
   "approved" for a date nobody had approved — indigo and solid, with the
   Approve button still sitting on it. On a calendar built to tell a decided
   date from a proposed one, nothing is worse to get wrong. Codex, 30 Nov (P1). */
await step('a proposal merged with a board entry still reads as proposed',async()=>{
  const r=await p.evaluate(()=>{
    const DATE='2027-02-10';
    const pend={id:'cal:p1',date:DATE,title:'Team Night?',type:'other',cal:'mosaic',
                pending:true,graphId:'g1',status:'waiting'};
    const board={id:'pm:p1',date:DATE,title:'Team Night',type:'event',
                 boardStatus:'On track',status:'scheduled'};
    const was=S.colorBy; S.colorBy='strategic';
    const card=mergeCards([pend,board])[0];
    const out={lead:card.id, merged:(card.parts||[]).length,
               pending:isPendingE(card), colour:palOf(card).label};
    S.colorBy=was; return out;
  });
  if(r.merged!==2)throw new Error('they did not merge at all ('+r.merged+') — the trap needs them in one card');
  if(r.lead!=='pm:p1')throw new Error('the board no longer leads; lead is '+r.lead);
  if(!r.pending)throw new Error('a card carrying a proposal reported itself approved');
  if(r.colour!=='Pending')throw new Error('it drew as '+r.colour+', not Pending');
});
await p.close();
await b.close();
if(errs.length){console.log(errs.join('\n'));bad++;}
console.log(bad?bad+' failed':'all passed');
process.exit(bad?1:0);
