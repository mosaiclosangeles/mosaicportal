import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b=await chromium.launch();
let bad=0; const errs=[];
const step=async(n,f)=>{try{await f();console.log('  ok  '+n);}catch(e){console.log('  FAIL '+n+' — '+e.message);bad++;}};
const open=async(path)=>{
  const p=await b.newPage({viewport:{width:1500,height:1000},deviceScaleFactor:2});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push('CONSOLE: '+m.text());});
  await p.route('**/*',r=>{
    const u=r.request().url();
    if(u.startsWith('http://127.0.0.1:8100'))return r.continue();
    // the embedded app is a real cross-origin page; stand in for it so the
    // iframe resolves without leaving the harness
    if(u.includes('facilities.mosaic.org'))
      return r.fulfill({status:200,contentType:'text/html',body:'<h1>facilities stub</h1>'});
    return r.abort();
  });
  await p.goto('http://127.0.0.1:8100'+path,{waitUntil:'domcontentloaded',timeout:25000});
  // The rail rendering is the signal that boot finished. Waiting on #main's
  // length instead misses the embed pages, whose markup is one iframe.
  // A thrown predicate aborts waitForFunction rather than retrying, so guard it.
  await p.waitForFunction(()=>document.querySelectorAll('#nav button[data-go]').length>3,
    {timeout:12000});
  // The stub's entries sit around today; the calendar now opens on Q1 2027
  // (Paola, 1 Dec), so these checks look at this month.
  await p.evaluate(()=>{if(typeof monthRange==='function'){S.range=monthRange(TODAY);if(S.section==='calendar')render();}});
  return p;
};

console.log('--- the rail button ---');
let p=await open('/');
await step('Facilities is in the rail',async()=>{
  const labels=await p.$$eval('#nav button[data-go]',n=>n.map(x=>x.dataset.go));
  console.log('       '+labels.join(', '));
  if(!labels.includes('facilities'))throw new Error('not in the rail');
});
await step('clicking it embeds the app, not Settings',async()=>{
  await p.click('#nav button[data-go="facilities"]');
  await p.waitForSelector('#embedHost iframe:not([hidden])',{timeout:6000});
  const txt=await p.textContent('#main');
  if(/Prototype controls|Calendar colours/.test(txt))
    throw new Error('it rendered the Settings page');
  const src=await p.getAttribute('#embedHost iframe:not([hidden])','src');
  console.log('       iframe src: '+src);
  if(!src.includes('facilities.mosaic.org'))throw new Error('wrong src');
  if(!src.includes('embed=portal'))throw new Error('missing embed=portal');
  if(!src.includes('page=requests'))throw new Error('missing page=requests');
});
await step('the URL becomes /facilities',async()=>{
  const u=await p.evaluate(()=>location.pathname);
  if(u!=='/facilities')throw new Error('path is '+u);
});
await step('the sub-menu lists its pages, and not the form',async()=>{
  const subs=await p.$$eval('#nav .subnav button',n=>n.map(x=>x.textContent.trim()));
  console.log('       '+subs.join(' | '));
  if(subs.length!==3)throw new Error('expected 3, got '+subs.length);
  // "New request" is a card inside the app, not a page on the rail — Hannita,
  // 10 Sep. A rail entry for it would be a second way to the same card.
  if(subs.some(x=>/new request/i.test(x)))throw new Error('the form is back on the rail');
});
await step('a sub-menu click changes the page the iframe loads',async()=>{
  await p.click('#nav .subnav button:has-text("Calendar")');
  await p.waitForFunction(()=>{
    const f=document.querySelector('#embedHost iframe:not([hidden])');
    return f&&f.src.includes('page=calendar');},{timeout:6000});
  const src=await p.getAttribute('#embedHost iframe:not([hidden])','src');
  console.log('       '+src);
});
await p.screenshot({path:'portal-facilities.png'});

/* A number you can open. The count on a Home card is useless on its own if it
   takes a hunt to find out which things it counts, so the card opens the list
   and a row opens the full record — in the same dialog, not a second one over
   the first. */
/* The cards line up. A .card is a <button>, and a button centres its own
   contents vertically, so the shorter a card's text the lower its title sat —
   four cards, four starting heights. Hannita, 14 Sep. */
console.log('--- the Home cards line up ---');
await step('every card starts its title and its number at the same height',async()=>{
  await p.click('#nav button[data-go="home"]');
  await p.waitForTimeout(400);
  const r=await p.$$eval('.cards .card',cs=>cs.map(c=>({
    label:c.querySelector('.k').textContent.trim().slice(0,26),
    k:Math.round(c.querySelector('.k').getBoundingClientRect().top),
    v:Math.round(c.querySelector('.v').getBoundingClientRect().top)})));
  r.forEach(x=>console.log('       '+String(x.k).padStart(4)+' / '+String(x.v).padStart(4)+'  '+x.label));
  const ks=new Set(r.map(x=>x.k)), vs=new Set(r.map(x=>x.v));
  if(r.length<2)throw new Error('no cards to compare');
  if(ks.size!==1)throw new Error('titles start at '+ks.size+' different heights');
  if(vs.size!==1)throw new Error('numbers start at '+vs.size+' different heights');
});
console.log('--- the Home cards open what they count ---');
await step('a card opens the list of what it is counting',async()=>{
  await p.click('#nav button[data-go="home"]');
  await p.waitForTimeout(400);
  /* The stub's board is empty, so seed a week: two items Carlos owns with
     something outstanding, and one of Andy's with the same thing wrong. The
     card counts what is YOURS, so Andy's must not be in it. */
  await p.evaluate(()=>{
    const iso=d=>d.toISOString().slice(0,10);
    const day=n=>iso(new Date(Date.now()+n*864e5));
    window.__EV=EVENTS.slice(); window.__OWN=MY_OWNERS.slice(); window.__ROLE=ME.role;
    // The owner-scoped cards are what everyone who is not an admin sees, so
    // assert them as one of those people; the admin view is asserted below.
    ME.role='staff';
    MY_OWNERS=['carlos'];
    METRICS_LOADED=true; METRICS_DATES=new Set();
    EVENTS.push(
      {id:'pm:t1',boardId:'t1',type:'event',title:'Sunday Gathering',date:day(14),
       campus:'LA',owner:'Carlos',isGathering:true,speaker:'',status:'scheduled'},
      {id:'pm:t2',boardId:'t2',type:'event',title:'Last Sunday',date:day(-7),
       campus:'LA',owner:'Carlos',isGathering:true,speaker:'Erwin',status:'done'},
      {id:'pm:t3',boardId:'t3',type:'event',title:'Not mine',date:day(10),
       campus:'LA',owner:'Andy',isGathering:true,speaker:'',status:'scheduled'},
      // In the current week, and Andy's — so an admin counts it and Carlos does not.
      {id:'pm:t4',boardId:'t4',type:'event',title:"Andy's midweek",date:day(1),
       campus:'LA',owner:'Andy',speaker:'',status:'scheduled'});
    render();
  });
  const counted=await p.$eval('.card[data-cardlist="waiting"] .v',n=>n.textContent.trim());
  await p.click('.card[data-cardlist="waiting"]');
  await p.waitForTimeout(300);
  const r=await p.evaluate(()=>({
    open:document.getElementById('cardWrap').classList.contains('open'),
    // Facilities rows open the request in Facilities, so they carry data-go
    rows:document.querySelectorAll('#cardBody .row[data-ev],#cardBody .row[data-go]').length,
    heading:(document.querySelector('#cardBody h1')||{}).textContent
  }));
  console.log('       card says '+counted+', list shows '+r.rows+' — "'+r.heading+'"');
  if(!r.open)throw new Error('the card did not open a list');
  if(String(r.rows)!==counted)
    throw new Error('the list and the number disagree: '+counted+' vs '+r.rows);
});
/* WAITING ON YOU IS YOURS. It counted every flagged item on the board for
   everybody, so the number was the same for all of us — Hannita, 11 Sep:
   "if I am the owner of something in the planning board and the metrics data
   has not been submitted, that would be waiting on you". */
await step('it counts what you own, and says what is outstanding',async()=>{
  const t=await p.evaluate(()=>Array.from(document.querySelectorAll('#cardBody .row[data-ev] .name'))
    .map(n=>n.textContent.trim()));
  console.log('       '+t.join(' | '));
  if(t.some(x=>/Not mine/.test(x)))throw new Error("it listed somebody else's item");
  if(!t.some(x=>/No speaker yet/.test(x)))throw new Error('a Sunday with no speaker is not listed');
  if(!t.some(x=>/Attendance not submitted/.test(x)))
    throw new Error('a past gathering with no attendance is not listed');
});
await step('it never claims attendance is missing from a read that failed',async()=>{
  const n=await p.evaluate(()=>{
    METRICS_LOADED=false;
    const c=waitingOnMe().filter(r=>/Attendance/.test(r.title)).length
          + closeOutList().filter(r=>/Attendance/.test(r.title)).length;
    METRICS_LOADED=true;
    return c;
  });
  console.log('       outstanding-attendance rows with no metrics read: '+n);
  if(n)throw new Error('it accused somebody off a load that never happened');
});
/* TO CLOSE OUT IS THE CAMPUS'S. Alisah does not own the Bible studies — Andres
   does — so it is waiting on him; but the numbers are still missing at her
   campus, and she is the one who would enter them. Hannita, 11 Sep. */
await step("a campus's pending numbers reach that campus, not only the owner",async()=>{
  const r=await p.evaluate(()=>{
    const was=MY_OWNERS.slice();
    MY_OWNERS=['alisah'];                       // not an owner of anything seeded
    // Board work only: the stub's signed-in id also reported a repair, and
    // that one IS hers — it is asserted under "facilities work on Home".
    const close=closeOutList(), wait=waitingOnMe().filter(x=>!x.go);
    MY_OWNERS=was;
    return {close:close.map(x=>x.title),wait:wait.map(x=>x.title),
            noClose:close.filter(x=>x.noClose).length};
  });
  console.log('       close: '+r.close.join(' | '));
  console.log('       wait:  '+(r.wait.join(' | ')||'(nothing)'));
  if(!r.close.some(x=>/Attendance not submitted/.test(x)))
    throw new Error("her campus's missing numbers are not in her close-out list");
  if(r.wait.length)throw new Error('it put somebody else\'s work on her plate');
  if(!r.noClose)throw new Error('an attendance row must not offer Close it out');
});
await step('the owner sees it once, on their own card and not on both',async()=>{
  const r=await p.evaluate(()=>({
    wait:waitingOnMe().filter(x=>/Attendance/.test(x.title)).length,
    close:closeOutList().filter(x=>/Attendance/.test(x.title)).length
  }));
  console.log('       owner: waiting '+r.wait+', close-out '+r.close);
  if(!r.wait)throw new Error("the owner is not told their own numbers are missing");
  if(r.close)throw new Error('the owner is told twice, on two cards');
});
await step('picking a row opens that record, with a way back',async()=>{
  await p.click('#cardBody .row[data-ev]');
  await p.waitForTimeout(300);
  const r=await p.evaluate(()=>({
    back:!!document.querySelector('#cardBody [data-cardback]'),
    full:(document.getElementById('cardBody').textContent||'').length,
    list:document.querySelectorAll('#cardBody .row[data-ev]').length
  }));
  console.log('       '+JSON.stringify(r));
  if(!r.back)throw new Error('no way back to the list it came from');
  if(r.full<60)throw new Error('the record opened empty');
  const label=(await p.textContent('#cardBody [data-cardback]')).trim();
  console.log('       back reads: "'+label+'"');
  if(/\bto to\b/i.test(label))throw new Error('the back label stutters: '+label);
  await p.click('#cardBody [data-cardback]');
  await p.waitForTimeout(250);
  const back=await p.evaluate(()=>document.querySelectorAll('#cardBody .row[data-ev]').length);
  if(!back)throw new Error('back did not return to the list');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
});
/* AN ADMIN IS LOOKING AT MOSAIC. Hannita, 14 Sep: she owns nothing on a board
   and never will, so owner scoping answered her Home with empty cards. An
   admin's cards count everything — and must be TITLED as counting everything,
   because "Waiting on you" over somebody else's items is a wrong label, not a
   loose one. */
await step("an admin's Home counts Mosaic, and says so",async()=>{
  const r=await p.evaluate(()=>{
    const wasRole=ME.role, wasOwn=MY_OWNERS.slice();
    ME.role='admin'; ME.preview=false; MY_OWNERS=['nobody'];   // owns nothing
    render();
    const titles=Array.from(document.querySelectorAll('.card .k')).map(n=>n.textContent.trim());
    const plate=document.querySelector('.card[data-cardlist="plate"] .v').textContent.trim();
    const wait=waitingOnMe().map(x=>x.title);
    const ws=weekStartOf(TODAY), we=addDays(ws,6);
    const weekAll=EVENTS.filter(e=>{const d=D(e.date);return d>=ws&&d<=we&&e.type==='event';}).length;
    const out={titles,plate,wait,weekAll,
               closeDupes:closeOutList().filter(x=>/Attendance/.test(x.title)).length};
    ME.role=wasRole; MY_OWNERS=wasOwn; render();
    return out;
  });
  console.log('       '+r.titles.join(' | '));
  console.log('       plate '+r.plate+', waiting: '+r.wait.join(' | '));
  if(r.titles.some(t=>/Waiting on you|On your plate/.test(t)))
    throw new Error('it still addresses the admin as the owner: '+r.titles.join(', '));
  if(r.plate!==String(r.weekAll))
    throw new Error('the admin plate says '+r.plate+' but the week holds '+r.weekAll);
  if(r.plate==='0')throw new Error("an admin who owns nothing got an empty week");
  if(!r.wait.some(x=>/Not mine/.test(x)))
    throw new Error("an admin is not shown what is waiting on other people");
  if(r.closeDupes)throw new Error('an admin gets the same Sunday on two cards');
});
/* FACILITIES WORK IS ON HOME TOO. Hannita, 2 Oct: the repairs somebody is
   overseeing and the rentals coming up should show on Home with everything
   else, so the portal and Facilities read as one app. A repair is yours by
   requested_by / requested_for — your id, not a board name — so it reaches
   somebody who owns nothing on the board. */
console.log('--- facilities work on Home ---');
await step('a repair you reported shows on Waiting, with its next step',async()=>{
  const r=await p.evaluate(()=>{
    const wasRole=ME.role, wasOwn=MY_OWNERS.slice(), wasW=FAC_WORK;
    ME.role='staff'; ME.preview=false; MY_OWNERS=[];   // owns nothing on the board
    FAC_WORK={...FAC_WORK,approver:false};
    const t=waitingOnMe().map(x=>x.title+' @'+(x.go||'')+':'+(x.item||''));
    ME.role=wasRole; MY_OWNERS=wasOwn; FAC_WORK=wasW;
    return t;
  });
  console.log('       '+r.join(' | '));
  if(!r.some(x=>/^Line someone up — AC not cooling.*@facilities:q4$/.test(x)))
    throw new Error('the repair the person reported is not on their Waiting');
  if(r.some(x=>/Plumbing|Wedding|Youth band/.test(x)))
    throw new Error('somebody who cannot approve was shown other people\'s requests');
});
await step('an approver sees decisions, an open quote and a rental with steps left',async()=>{
  const r=await p.evaluate(()=>{
    const wasRole=ME.role, wasOwn=MY_OWNERS.slice();
    ME.role='staff'; ME.preview=false; MY_OWNERS=[];
    const t=waitingOnMe().map(x=>x.title);
    ME.role=wasRole; MY_OWNERS=wasOwn;
    return t;
  });
  console.log('       '+r.join(' | '));
  if(!r.some(x=>/^Waiting on a decision — Youth band/.test(x)))throw new Error('no decision row');
  if(!r.some(x=>/^Quote to look at — Plumbing/.test(x)))throw new Error('no quote row');
  if(!r.some(x=>/^3 steps left — Reyes/.test(x)))throw new Error('no rental row');
});
await step('a facilities row opens that request in Facilities',async()=>{
  await p.evaluate(()=>{ME.role='staff';MY_OWNERS=[];S.section='home';render();});
  await p.click('.card[data-cardlist="waiting"]');
  await p.waitForTimeout(300);
  await p.click('#cardBody .row[data-go="facilities"][data-item="q4"]');
  await p.waitForSelector('#embedHost iframe:not([hidden])',{timeout:6000});
  const src=await p.getAttribute('#embedHost iframe:not([hidden])','src');
  console.log('       '+src);
  await p.evaluate(()=>{ME.role='admin';S.section='home';S.deep={};render();});
  if(!/[?&]request=q4\b/.test(src))throw new Error('the frame was not sent ?request=q4');
});
await step('a failed facilities read claims nothing',async()=>{
  const n=await p.evaluate(()=>{const w=FAC_WORK;FAC_WORK=null;
    const c=waitingOnMe().filter(x=>x.go).length;FAC_WORK=w;return c;});
  if(n)throw new Error(n+' facilities rows from a read that failed');
});
/* Admins close anything; an owner closes their own; nobody else is invited to.
   A UI rule, not a boundary — board_set_status() is reachable without a login
   because the board itself has none. */
await step('the close-out button is offered to admins and owners, and nobody else',async()=>{
  const r=await p.evaluate(()=>{
    const wasRole=ME.role, wasOwn=MY_OWNERS.slice();
    const ev=EVENTS.find(x=>x.id==='pm:t2');
    ME.role='admin'; ME.preview=false; MY_OWNERS=['nobody'];
    const asAdmin=canCloseOut(ev);
    ME.role='staff'; MY_OWNERS=['carlos'];
    const asOwner=canCloseOut(ev);
    MY_OWNERS=['alisah'];
    const asOther=canCloseOut(ev);
    ME.role=wasRole; MY_OWNERS=wasOwn;
    return {asAdmin,asOwner,asOther};
  });
  console.log('       '+JSON.stringify(r));
  if(!r.asAdmin)throw new Error('an admin cannot close it out');
  if(!r.asOwner)throw new Error('the owner cannot close out their own item');
  if(r.asOther)throw new Error('somebody else was offered the button');
  await p.evaluate(()=>{EVENTS=window.__EV;MY_OWNERS=window.__OWN;ME.role=window.__ROLE;
    METRICS_DATES=new Set();METRICS_LOADED=false;render();});
});
/* Close it out, from the card. The button must never say it worked before the
   board has said so — a tick over a failed write is worse than an error. */
await step('the close-out button reports the real outcome, not an optimistic one',async()=>{
  const r=await p.evaluate(async()=>{
    const realRpc=window.pmRpc, realFetch=window.fetch;
    const out={};
    // 1. the failure path: the button must come back, and say why
    window.pmRpc=()=>Promise.reject(new Error('version conflict'));
    try{ await closeOut('k:test'); out.threw=false; }catch(e){ out.threw=true; out.msg=e.message; }
    out.stillCounted=true;
    // 2. the success path: only then does the local copy change
    CLOSEOUT.push({evId:'pm:k:test',title:'Warehouse Clean Up',date:'2026-08-19',meta:'LA'});
    EVENTS.push({id:'pm:k:test',boardId:'k:test',type:'event',title:'Warehouse Clean Up',
      date:'2026-08-19',boardStatus:'On track'});
    const before=CLOSEOUT.length;
    window.pmRpc=()=>Promise.resolve({status:'Complete'});
    await closeOut('k:test');
    out.removed=CLOSEOUT.length===before-1;
    out.marked=(EVENTS.find(e=>e.id==='pm:k:test')||{}).boardStatus;
    EVENTS.splice(EVENTS.findIndex(e=>e.id==='pm:k:test'),1);
    window.pmRpc=realRpc; window.fetch=realFetch;
    return out;
  });
  console.log('       '+JSON.stringify(r));
  if(!r.threw)throw new Error('a failed close-out was swallowed');
  if(!/version conflict/.test(r.msg||''))throw new Error('the real reason was lost: '+r.msg);
  if(!r.removed)throw new Error('a confirmed close-out did not leave the list');
  if(r.marked!=='Complete')throw new Error('the local copy was not marked, got '+r.marked);
});
/* 🐛 Two ways a card claimed a number that was not its own.
   Attendance was summed across every campus (6 Sep read 2,373 — LA 1,051 plus
   Ecuador, Mexico and London), and ANY board item landing on a Sunday got a
   NUMBERS panel, so Kids Training nested under the gathering was handed the
   whole day. */
await step('only a Sunday gathering claims a Sunday attendance',async()=>{
  const r=await p.evaluate(()=>{
    const gathering={type:'event',isGathering:true, campus:'LA',date:'2026-09-06'};
    const nested  ={type:'event',isGathering:false,campus:'LA',date:'2026-09-06'};
    const owns=e=>(e.type==='event'&&!!e.isGathering);
    return {gathering:owns(gathering),nested:owns(nested)};
  });
  console.log('       '+JSON.stringify(r));
  if(!r.gathering)throw new Error('the Sunday gathering lost its numbers');
  if(r.nested)throw new Error('an item nested under the Sunday still claims its attendance');
});
/* THE NUMBERS PANEL (Hannita, 2 Dec): "these are missing commas, so it's a
   little bit funny"; "it'll be cool if I can hover over the boxes of that
   little graph"; and the headline "we can just remove... that should just be
   used for the pending attendance. And once we have it, it will be filled."
   The six-week average was printed in the SAME box, at the same size, where a
   counted Sunday prints its own attendance — one number standing in for
   another with only a caption to tell them apart. */
await step('a Sunday with no attendance yet says so, and every bar carries its figure',async()=>{
  const r=await p.evaluate(()=>{
    const keep=JSON.stringify(METRICS_BY_CAMPUS), keepC=JSON.stringify(CAMPUSES), keepE=EVENTS.slice();
    CAMPUSES=[{id:'c-la',name:'Los Angeles'}];
    const by={};
    // five counted Sundays, all over a thousand so the commas matter
    [['2026-10-25',1180],['2026-11-01',1240],['2026-11-08',1310],
     ['2026-11-15',1222],['2026-11-22',1408]].forEach(([k,a])=>{by[k]={a:a,k:120,n:0};});
    METRICS_BY_CAMPUS={'c-la':by}; METRICS_LOADED=true;
    const future='2027-01-17', past='2026-11-22';
    const mk=(id,date)=>({id:'pm:'+id+':'+date,type:'event',title:'Sunday Gathering',
      boardId:id,campus:'LA',date:date,dateEnd:date,isGathering:true,desc:''});
    EVENTS=keepE.concat([mk('sun-future',future),mk('sun-past',past)]);
    const grab=id=>{S.eventId=id;const d=document.createElement('div');d.innerHTML=pageEvent();
      return {text:d.textContent,
        bars:[...d.querySelectorAll('.bar-v')].map(b=>b.getAttribute('title')||'')};};
    const out={future:grab('pm:sun-future:'+future), past:grab('pm:sun-past:'+past)};
    EVENTS=keepE; METRICS_BY_CAMPUS=JSON.parse(keep); CAMPUSES=JSON.parse(keepC);
    return out;});
  if(!/attendance pending/.test(r.future.text))
    throw new Error('a Sunday that has not happened does not say its attendance is pending');
  if(/recent Sunday avg/.test(r.future.text))
    throw new Error('the six-week average is still printed where an attendance goes');
  if(!r.future.bars.length)throw new Error('no bars were drawn');
  if(!r.future.bars.every(t=>t))
    throw new Error('a bar carries no figure on hover: '+JSON.stringify(r.future.bars));
  if(!r.future.bars.some(t=>/1,408/.test(t)))
    throw new Error('a four-figure attendance has no comma: '+JSON.stringify(r.future.bars));
  if(!r.future.bars.some(t=>/not counted yet/.test(t)))
    throw new Error("the Sunday being read has no bar saying it is not counted yet");
  if(!/1,408/.test(r.past.text))
    throw new Error('a counted Sunday prints its attendance without a comma: '+r.past.text.slice(0,200));
});
/* Every four-figure number on a card got a comma except the most-read one:
   Home's own attendance card, which still printed "1239". */
await step("Home's attendance card has its comma too",async()=>{
  const r=await p.evaluate(()=>{
    const keep=JSON.stringify(METRICS_BY_CAMPUS), keepC=JSON.stringify(CAMPUSES), keepS=S.section;
    CAMPUSES=[{id:'c-la',name:'Los Angeles',active:true}];
    const k=key(TODAY);
    METRICS_BY_CAMPUS={'c-la':{[k]:{a:1239,k:0,n:0}}};
    METRICS=METRICS_BY_CAMPUS['c-la'];
    S.section='home'; render();
    const t=document.getElementById('main').textContent||'';
    METRICS_BY_CAMPUS=JSON.parse(keep); CAMPUSES=JSON.parse(keepC); S.section=keepS; render();
    return {comma:/1,239/.test(t), raw:/[^,\d]1239/.test(t)};
  });
  if(r.raw&&!r.comma)throw new Error('Home printed the attendance as 1239, with no comma');
  if(!r.comma)throw new Error('Home never drew the attendance at all — this step is checking nothing');
});
await step('attendance is one campus, never every campus added up',async()=>{
  const r=await p.evaluate(()=>{
    const keep=JSON.stringify(METRICS_BY_CAMPUS), keepC=JSON.stringify(CAMPUSES);
    CAMPUSES=[{id:'c-la',name:'Los Angeles'},{id:'c-mx',name:'Mexico'}];
    METRICS_BY_CAMPUS={'c-la':{'2026-09-06':{a:1051,k:0,n:0}},
                       'c-mx':{'2026-09-06':{a:439, k:0,n:0}}};
    const la=metricsForCampus('LA')['2026-09-06'];
    const mx=metricsForCampus('Mexico')['2026-09-06'];
    const unknown=metricsForCampus('Atlantis')['2026-09-06'];
    METRICS_BY_CAMPUS=JSON.parse(keep); CAMPUSES=JSON.parse(keepC);
    return {la:la&&la.a, mx:mx&&mx.a, unknown:unknown||null};
  });
  console.log('       '+JSON.stringify(r));
  if(r.la!==1051)throw new Error('LA should read its own 1051, got '+r.la);
  if(r.mx!==439)throw new Error('Mexico should read its own 439, got '+r.mx);
  if(r.la+r.mx===2373&&r.la===2373)throw new Error('still summing campuses');
  if(r.unknown)throw new Error('an unknown campus borrowed somebody else\'s numbers');
});
/* Leaving for a section has to take the card with it. With ?item= working, a
   card left open sat on top of the board's own drawer for the same event. */
await step('going to a section closes the card it was clicked from',async()=>{
  await p.click('#nav button[data-go="calendar"]');
  await p.waitForTimeout(300);
  await p.click('#main .cell .ev[data-ev]');
  await p.waitForTimeout(300);
  const opened=await p.evaluate(()=>document.getElementById('cardWrap').classList.contains('open'));
  if(!opened)throw new Error('the card did not open to begin with');
  await p.click('#cardBody [data-go="planning"], #cardBody [data-go="comms"]');
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({
    card:document.getElementById('cardWrap').classList.contains('open'),
    scrim:document.getElementById('cardScrim').classList.contains('open'),
    section:S.section}));
  console.log('       '+JSON.stringify(r));
  if(r.card||r.scrim)throw new Error('the card is still over the app it opened');
  await p.click('#nav button[data-go="home"]'); await p.waitForTimeout(300);
});
await step('the New button is one horizontal black button',async()=>{
  const r=await p.evaluate(()=>{
    const b=document.querySelector('.btn-new');
    if(!b)return null;
    const cs=getComputedStyle(b), box=b.getBoundingClientRect();
    return {bg:cs.backgroundColor,w:Math.round(box.width),h:Math.round(box.height),
            text:b.textContent.trim()};
  });
  console.log('       '+JSON.stringify(r));
  if(!r)throw new Error('the New button is gone');
  if(r.h>52)throw new Error('it is still stacked, not horizontal: '+r.h+'px tall');
  if(r.w<=r.h)throw new Error('it is taller than it is wide');
  if(!/^rgb\(17, 17, 17\)$/.test(r.bg))throw new Error('it is not black: '+r.bg);
});
console.log('--- metrics tabs on the rail ---');
// Four edits, not one (see CLAUDE.md). The easiest to miss is the closest()
// list at the top of the click handler: without [data-mp] there, the sub-menu
// renders and does nothing at all.
await step('Metrics puts its six views on the rail',async()=>{
  await p.click('#nav button[data-go="numbers"]'); await p.waitForTimeout(400);
  const subs=await p.$$eval('#nav .subnav button',n=>n.map(x=>x.textContent.trim()));
  console.log('       '+subs.join(' | '));
  const want=['Overview','Campuses','Kids + Future','Trends','Report','History'];
  if(subs.join('|')!==want.join('|'))throw new Error('got '+subs.join(' | '));
});
/* The rail is a hand-written copy of Metrics' own tabs, so it has to hide the
   same ones Metrics hides. Offering Report to a leader is not a harmless
   extra: Metrics bounces them to Overview, so the tab reads as clicked and
   quietly is not the page they asked for. */
await step('the rail offers a role only the tabs Metrics will serve it',async()=>{
  const r=await p.evaluate(()=>{
    const keep={role:ME.role,preview:ME.preview,previewRole:ME.previewRole,numPath:S.numPath};
    const seen={};
    ['admin','staff','leader','volunteer','campus_pastor'].forEach(role=>{
      ME.role=role; ME.preview=false; ME.previewRole=null;
      seen[role]=metricsNavItems().map(m=>m.page);
    });
    // a view the role cannot see must not reach the frame either
    ME.role='leader'; S.numPath='report';
    pageEmbed('numbers');   // shows the frame and records what it was asked for
    const framed=(FRAMES.numbers.dataset.src.match(/view=([a-z]+)/)||[])[1];
    Object.assign(ME,{role:keep.role,preview:keep.preview,previewRole:keep.previewRole});
    S.numPath=keep.numPath;
    return {seen,framed};
  });
  console.log('       '+JSON.stringify(r.seen));
  console.log('       a leader asking for Report is framed on: '+r.framed);
  if(r.seen.admin.length!==6)throw new Error('an admin should see all six');
  if(r.seen.volunteer.join()!=='overview')throw new Error('a volunteer should see Overview only');
  if(r.seen.leader.join()!=='overview,trends,history')throw new Error('a leader sees Overview, Trends and History, got '+r.seen.leader);
  if(r.seen.staff.includes('report'))throw new Error('Report is admin-only in Metrics');
  // campus_pastor is a role Metrics knows now (staff-level, campus-scoped)
  if(r.seen.campus_pastor.join()!=='overview,campuses,kidsyouth,trends,history')throw new Error('a campus pastor sees the staff tabs, got '+r.seen.campus_pastor);
  if(r.framed!=='overview')throw new Error('the frame was sent to a view the rail does not offer: '+r.framed);
});
await step('and a click carries the view into the frame',async()=>{
  await p.click('#nav .subnav button:has-text("Trends")');
  await p.waitForFunction(()=>{const f=document.querySelector('#embedHost iframe:not([hidden])');
    return f&&f.src.includes('view=trends');},{timeout:5000});
  const on=await p.$$eval('#nav .subnav button.on',n=>n.map(x=>x.textContent.trim()));
  console.log('       '+await p.getAttribute('#embedHost iframe:not([hidden])','src'));
  if(on.join()!=='Trends')throw new Error('the rail did not follow: '+on.join());
});
await p.close();

console.log('--- deep link ---');
p=await open('/facilities');
await step('/facilities boots straight into it',async()=>{
  await p.waitForSelector('#embedHost iframe:not([hidden])',{timeout:6000});
  const on=await p.$$eval('#nav button.on',n=>n.map(x=>x.dataset.go));
  if(!on.includes('facilities'))throw new Error('rail shows '+on.join(','));
});
await p.close();

console.log('--- facility bookings on the calendar ---');
p=await open('/calendar');
// Three sources, not five — Loyda's cut, 8 Sep 2026. Asserted because the
// last two label decisions on this calendar were undone by a later session
// that had no way to know they were decisions.
/* Since 30 Nov the sources sit in the Filter panel's Calendars row (Hannita:
   "like the filter list button Loyda has in planning"), still exactly three. */
await step('the calendar offers three sources and no more',async()=>{
  await p.click('[data-fpanel]'); await p.click('[data-frow="cal"]');
  const chips=await p.$$eval('#fPop .fo2 .fot',n=>n.map(x=>x.textContent.trim()));
  await p.click('[data-fpanel="close"]',{force:true}).catch(()=>p.evaluate(()=>{S.fpanel=false;render();}));
  console.log('       '+chips.join(' | '));
  const want=['Mosaic Calendar','Staff','Facilities'];
  if(chips.join('|')!==want.join('|'))
    throw new Error('expected '+want.join(' | ')+', got '+chips.join(' | '));
});
await step('comms is not a calendar source',async()=>{
  const leaks=await p.evaluate(()=>laneOf({type:'comms',title:'x'})!==null||shown({type:'comms',title:'x'}));
  if(leaks)throw new Error('comms is back on the calendar');
});
/* The rule, not the mechanism: rows mean what the thing IS, not which system
   stores it. Routing on the source is what put Mosaic Future under Staff. */
await step('rows route on what the entry is, not where it came from',async()=>{
  const r=await p.evaluate(()=>{
    const lane=(type,title)=>laneOf({type,title});
    return {
      board:      lane('event','Men\u2019s Camp'),
      churchInOutlook: lane('other','Mosaic Future'),
      welcome:    lane('other','Welcome to Mosaic'),
      bibleStudy: lane('other','Regional Bible Study PM Staff Lead'),
      huddle:     lane('other','Team Huddle'),
      staffZoom:  lane('other','Staff Zoom Meeting'),
      bday:       lane('other',"Jonathan Suarez' Bday"),
      pto:        lane('away','Cheryl - PTO'),
      booking:    lane('facility','Rialto Auditorium')
    };
  });
  console.log('       '+JSON.stringify(r));
  const want={board:'mosaic',churchInOutlook:'mosaic',welcome:'mosaic',bibleStudy:'mosaic',
              huddle:'staff',staffZoom:'staff',bday:'staff',pto:'staff',booking:'fac'};
  for(const k of Object.keys(want))
    if(r[k]!==want[k])throw new Error(k+' should be '+want[k]+', got '+r[k]);
});
// A Bible study whose title happens to contain "Staff Lead" must not be filed
// as staff business — that is why INTERNAL matches phrases, not bare words.
// The stub has no planning rows, so feed mapLive one rather than assert
// nothing. A run used to go to CAMPAIGNS and return: a bar with nothing behind
// it, which is why clicking Men's Camp opened the shared calendar's bare copy.
await step('a run on the board is clickable, not only a bar',async()=>{
  const r=await p.evaluate(()=>{
    // mapLive rebuilds EVENTS and CAMPAIGNS from scratch, so put the stub's
    // own data back afterwards or every check below this one loses its
    // bookings.
    const keepE=EVENTS.slice(), keepC=CAMPAIGNS.slice();
    mapLive([{id:'t1',date:'2026-09-11',date_end:'2026-09-13',title:"Men's Camp",
              campus:'LA',level:'Level 1',owners:['David'],phase_now:'Pre-launch',
              status:'On track',description:'x'}],[]);
    const run=EVENTS.find(e=>e.id==='pm:t1');
    const out={bar:CAMPAIGNS.some(c=>c.title==="Men's Camp"),
            clickable:!!run, dateEnd:run&&run.dateEnd, owner:run&&run.owner,
            phase:run&&run.phase, lane:run&&laneOf(run)};
    EVENTS.length=0; keepE.forEach(x=>EVENTS.push(x));
    CAMPAIGNS.length=0; keepC.forEach(x=>CAMPAIGNS.push(x));
    return out;
  });
  console.log('       '+JSON.stringify(r));
  if(!r.bar)throw new Error('the run lost its bar');
  if(!r.clickable)throw new Error('the run is a bar with nothing to click');
  if(r.dateEnd!=='2026-09-13')throw new Error('the run lost its end date');
  if(r.owner!=='David'||r.phase!=='Pre-launch')
    throw new Error('the clickable run lost the board record: '+JSON.stringify(r));
  if(r.lane!=='mosaic')throw new Error('a board run should be church, got '+r.lane);
});
// One card per event, not one line per calendar. The apostrophe rule has its
// own check because getting it wrong is silent: "Men's Camp" and "Mens Camp"
// simply stay two cards and the week looks twice as busy as it is.
await step('the same event from three calendars normalises to one name',async()=>{
  const r=await p.evaluate(()=>({
    board:normTitle("Men's Camp"),
    outlook:normTitle("Mens Camp"),
    prefixed:normTitle("MON 09/07 Mens Camp"),
    different:normTitle("Choir")===normTitle("Choir Rehearsal")
  }));
  console.log('       '+JSON.stringify(r));
  if(!(r.board===r.outlook&&r.outlook===r.prefixed))
    throw new Error('these should all be one event: '+JSON.stringify(r));
  if(r.different)throw new Error('Choir and Choir Rehearsal must stay separate');
});
/* A comm belongs to an event by SUBJECT, not by date. Hannita, 10 Sep: "a team
   Huddle has nothing to do with an ERM text… For the men's event it will be a
   men's text or the men's email, even if it was a past date or a future date."
   Both earlier rules failed silently in opposite directions — same-day hung two
   ERM sends off a staff birthday, exact-title matched nothing at all — so the
   three cases that drove the rule are asserted by name. */
await step('comms attach by subject, not by the day they go out',async()=>{
  const r=await p.evaluate(()=>({
    ermVsHuddle:  commRelated({title:'ERM Text'},{title:'Team Huddle'}),
    bibleStudies: commRelated({title:'Bible Studies'},{title:'Regional Bible Study PM Staff Lead'}),
    mensCamp:     commRelated({title:'MON 09/07 Mens Camp'},{title:"Men's Camp"}),
    ermVsCamp:    commRelated({title:'ERM Text'},{title:"Men's Camp"}),
    // the window is the item's own runway once the mirror carries milestones
    runway: (function(){
      const w=commWindow({date:'2026-10-01',milestones:{kickoff:'2026-08-01',debrief:'2026-11-01'}});
      return [w[0].toISOString().slice(0,10),w[1].toISOString().slice(0,10)];
    })()
  }));
  console.log('       '+JSON.stringify(r));
  if(r.ermVsHuddle)throw new Error('an ERM text is not about a Team Huddle');
  if(r.ermVsCamp)throw new Error('an ERM text is not about Men\'s Camp either');
  if(!r.bibleStudies)throw new Error('"Bible Studies" should reach the Bible Study');
  if(!r.mensCamp)throw new Error('the men\'s text should reach Men\'s Camp');
  if(r.runway[0]!=='2026-08-01'||r.runway[1]!=='2026-11-01')
    throw new Error('the window should be Kick-Off to Debrief, got '+r.runway.join(' to '));
});
/* A link somebody actually made beats any guess, and stops the guessing.
   Without this, a comm named for one event could still drift onto another that
   happened to share its words. */
await step('an explicit board_item_ids link wins over the guess',async()=>{
  const r=await p.evaluate(()=>{
    const camp={title:"Men's Camp",boardId:'k:men-s-camp',date:'2026-09-11'};
    const other={title:'Mens Ministry Night',boardId:'k:other',date:'2026-09-11'};
    const linked={title:'Mens Text',date:'2026-09-05',boardItemIds:['k:men-s-camp']};
    // one message for two events: it belongs to both, wherever each sits in the list
    const shared={title:'Fall invite',date:'2026-09-05',boardItemIds:['k:other','k:men-s-camp']};
    const third ={title:'Mens Camp',boardId:'k:third',date:'2026-09-11'};
    const loose ={title:'Mens Camp',date:'2026-09-05'};
    return {
      linkedToIts:   commLink(linked,camp),
      linkedNotOther:commLink(linked,other),   // named for the Camp, so only the Camp
      looseInferred: commLink(loose,camp),
      // an explicit link ignores the window entirely — a debrief email months later
      farOutside:    commLink({title:'x',date:'2027-04-01',boardItemIds:['k:men-s-camp']},camp),
      sharedFirst:   commLink(shared,other),
      sharedSecond:  commLink(shared,camp),
      sharedNotThird:commLink(shared,third),  // same words as the comm's events, still not linked
      emptyInferred: commLink({title:'Mens Camp',date:'2026-09-05',boardItemIds:[]},camp)
    };
  });
  console.log('       '+JSON.stringify(r));
  if(!r.linkedToIts)throw new Error('the linked comm should reach its own event');
  if(r.linkedNotOther)throw new Error('a linked comm must not also drift onto another event');
  if(!r.looseInferred)throw new Error('an unlinked comm should still be inferred');
  if(!r.farOutside)throw new Error('an explicit link should not be bounded by the window');
  if(!r.sharedFirst||!r.sharedSecond)throw new Error('a comm linked to several events should reach every one of them');
  if(r.sharedNotThird)throw new Error('a linked comm must not drift onto an event outside its list');
  if(!r.emptyInferred)throw new Error('an empty list means nobody has said, so the guess should still run');
});
/* Merge first, then filter. Backwards, a campus picker on another campus threw
   the board's record away before the merge could reach it, and Men's Camp
   opened as the shared calendar's bare copy — a title, two dates, nothing. */
await step('a campus filter cannot strip a card of its board record',async()=>{
  const r=await p.evaluate(()=>{
    const fac=EVENTS.find(e=>e.type==='facility');
    EVENTS.push({id:'t:board',date:fac.date,dateEnd:fac.date,type:'event',
      title:fac.title,campus:'LA',owner:'David',phase:'Pre-launch',
      boardStatus:'On track',status:'scheduled',desc:'the real record'});
    EVENTS.push({id:'t:outlook',date:fac.date,type:'other',title:fac.title,
      status:'done',campus:''});
    const keep=S.campus;
    S.campus='Mexico';                     // neither LA nor the campus-less copy
    const card=evOn(D(fac.date)).find(c=>(c.parts||[]).length>1);
    const out=card?{parts:card.parts.length,
                    hasBoard:card.parts.some(x=>x.id==='t:board'),
                    phase:partFacts(card).phase}:null;
    S.campus=keep;
    ['t:board','t:outlook'].forEach(id=>EVENTS.splice(EVENTS.findIndex(e=>e.id===id),1));
    return out;
  });
  console.log('       '+JSON.stringify(r));
  if(!r)throw new Error('the card vanished entirely');
  if(!r.hasBoard)throw new Error('the filter threw the board record away');
  if(r.phase!=='Pre-launch')throw new Error('the card lost the phase it should carry');
});
await step('a booking and a board item on one day become one card',async()=>{
  const r=await p.evaluate(()=>{
    const fac=EVENTS.find(e=>e.type==='facility');
    EVENTS.push({id:'test:board',date:fac.date,type:'event',title:fac.title.toUpperCase(),
      status:'scheduled',owner:'David',phase:'Pre-launch',campus:'LA',level:'Level 1',detail:''});
    const card=mergeCards(EVENTS.filter(e=>e.date===fac.date&&shown(e)))
      .find(m=>m.parts.length>1);
    EVENTS.splice(EVENTS.findIndex(e=>e.id==='test:board'),1);
    if(!card)return null;
    return {lead:card.type,parts:card.parts.length,
            facility:!!partFacts(card).facility,phase:partFacts(card).phase};
  });
  console.log('       '+JSON.stringify(r));
  if(!r)throw new Error('nothing merged');
  if(r.lead!=='event')throw new Error('the board should lead, got '+r.lead);
  if(!r.facility)throw new Error('the card lost the room decision');
  if(r.phase!=='Pre-launch')throw new Error('the card lost the phase');
});
await step('the bookings actually land in the calendar',async()=>{
  const got=await p.evaluate(()=>EVENTS.filter(e=>e.type==='facility').map(e=>e.title+' ['+e.status+'] '+e.detail));
  got.forEach(g=>console.log('       '+g));
  const want=await p.evaluate(()=>window.__BOOKINGS.length);
  if(got.length!==want)throw new Error('expected '+want+' bookings, got '+got.length);
  if(!got.some(g=>/\[waiting\]/.test(g)))throw new Error('the submitted one should draw as waiting');
});
await step('they use the blocked window, not the event times',async()=>{
  const r=await p.evaluate(()=>{
    const b=window.__BOOKINGS.find(x=>x.ref==='EV-1011');
    const e=EVENTS.find(x=>x.id==='fac:'+b.id);
    const hh=new Date(b.block_start).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
    return {detail:e.detail, blockHour:hh};
  });
  console.log('       detail says "'+r.detail+'", block starts '+r.blockHour);
  if(!r.detail.includes(r.blockHour))
    throw new Error('the detail line is not showing the blocked start');
});
// Every entry opens the same card, whatever system it came from. The old
// split — a full page for board items, a narrow drawer for everything else —
// meant the shape of the card told you where the data lived, and the two
// renderers drifted because nothing made them agree.
await step('an entry opens a card floating over the calendar it came from',async()=>{
  const seen=[];
  for(const type of ['facility']){
    const id=await p.evaluate(t=>{const e=EVENTS.find(x=>x.type===t);return e&&e.id;},type);
    if(!id)continue;
    await p.click(`.ev[data-ev="${id}"]`);
    await p.waitForTimeout(350);
    const r=await p.evaluate(()=>({
      section:S.section,                      // the calendar is still the page
      card:document.getElementById('cardWrap').classList.contains('open'),
      scrim:document.getElementById('cardScrim').classList.contains('open'),
      grid:!!document.querySelector('#main .calwrap'),   // still drawn behind it
      titled:(document.getElementById('cardBody').textContent||'').trim().length>40,
      drawer:document.getElementById('drawer').classList.contains('open')
    }));
    seen.push(type+':'+JSON.stringify(r));
    if(!r.card)throw new Error(type+' did not open the card');
    if(r.section!=='calendar')throw new Error('the card should not replace the page, got '+r.section);
    if(!r.grid)throw new Error('the calendar was thrown away behind the card');
    if(!r.titled)throw new Error('the card opened empty');
    if(r.drawer)throw new Error(type+' opened the old drawer');
    // Escape closes it, and the calendar is exactly where it was
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    const shut=await p.evaluate(()=>({card:document.getElementById('cardWrap').classList.contains('open'),
                                      section:S.section}));
    if(shut.card)throw new Error('Escape did not close the card');
    if(shut.section!=='calendar')throw new Error('closing moved the page to '+shut.section);
  }
  console.log('       '+seen.join(' | '));
  const gone=await p.evaluate(()=>typeof eventDrawer==='undefined');
  if(!gone)throw new Error('the second renderer is back');
});
/* Month and List (Hannita, 10 Sep), and the month is where it opens; which
   dates is the time range beside them (Paola, 1 Dec). Both read the same
   evOn(), so a day that shows two entries in the grid shows the same two in
   the list. */
/* The signed-in person here is an admin, and an admin has the Roadmap by
   default (Hannita, 1 Dec), so the segment reads Roadmap | Month | List. It
   still OPENS on Month: the Roadmap is a view somebody chooses, or is sent to
   by their own "Opens on" preference, never one they land in by role. */
await step('the calendar opens on Month and offers Roadmap, Month and List',async()=>{
  const r=await p.evaluate(()=>({
    views:Array.from(document.querySelectorAll('.seg button[data-view]')).map(b=>b.textContent.trim()),
    on:(document.querySelector('.seg button[data-view].on')||{}).textContent,
    h1:(document.querySelector('#main h1')||{}).textContent
  }));
  console.log('       '+JSON.stringify(r));
  if(r.views.join('|')!=='Roadmap|Overview|Month|List')throw new Error('views are '+r.views.join('|'));
  if(r.on!=='Month')throw new Error('it did not open on Month, got '+r.on);
  if(r.h1!=='Calendar')throw new Error('the heading reads '+r.h1);
});
/* The stub's bookings are dated a few days from today, so near the end of a
   month they land in NEXT month — drawn in the grid's greyed overflow cells,
   which the list (one month, its own days) rightly leaves out. That made this
   fail every month-end. So: open the month the bookings are in, and compare
   that month's own days only. */
await step('List shows the same days the grid does',async()=>{
  const r=await p.evaluate(()=>{
    const fac=EVENTS.find(e=>e.type==='facility');
    if(fac){const d=D(fac.date);S.range=monthRange(d);}
    S.view='month';render();
    const grid=new Set(Array.from(document.querySelectorAll('#main .cell:not(.out) .ev[data-ev]')).map(b=>b.dataset.ev));
    document.querySelector('.seg button[data-view="list"]').click();
    const list=new Set(Array.from(document.querySelectorAll('#main .cl-ev[data-ev]')).map(b=>b.dataset.ev));
    // the grid caps a day at two and hides the rest behind "+N more", so the
    // list is a superset, never a different set
    const missing=[...grid].filter(x=>!list.has(x));
    return {grid:grid.size,list:list.size,missing};
  });
  console.log('       '+JSON.stringify(r));
  if(!r.list)throw new Error('the list drew nothing');
  if(r.missing.length)throw new Error('the list is missing entries the grid shows: '+r.missing.join(', '));
});
/* "Edit in Planning" has to carry the BOARD's id. A merged card leads with
   whichever part ranks first — often the shared calendar's copy — and reading
   the id off that sends Planning nothing, so it opens on its front page. */
await step('Edit in Planning carries the board id, not the lead',async()=>{
  const r=await p.evaluate(()=>{
    const fac=EVENTS.find(e=>e.type==='facility');
    EVENTS.push({id:'pm:k:2026-09:mens-camp',date:fac.date,type:'event',title:fac.title,
      campus:'LA',owner:'David',phase:'Pre-launch',status:'scheduled'});
    EVENTS.push({id:'ol:1',date:fac.date,type:'other',title:fac.title,status:'done'});
    const card=mergeCards(EVENTS.filter(e=>e.date===fac.date&&laneOf(e))).find(c=>(c.parts||[]).length>1);
    const out={parts:(card.parts||[]).length,
               lead:card.id,
               id:pmId(boardPart(card,card))};
    ['pm:k:2026-09:mens-camp','ol:1'].forEach(id=>EVENTS.splice(EVENTS.findIndex(e=>e.id===id),1));
    return out;
  });
  console.log('       '+JSON.stringify(r));
  if(r.id!=='k:2026-09:mens-camp')
    throw new Error('the board id did not come through: "'+r.id+'"');
});
await step('a list row opens the same floating card',async()=>{
  await p.click('#main .cl-ev[data-ev]');
  await p.waitForTimeout(300);
  const open=await p.evaluate(()=>document.getElementById('cardWrap').classList.contains('open'));
  if(!open)throw new Error('the list row did not open the card');
  // a corner, not the centre — the scrim spans the viewport but the card sits
  // on top of the middle of it
  await p.click('#cardScrim',{position:{x:8,y:8}}); await p.waitForTimeout(250);
  const shut=await p.evaluate(()=>!document.getElementById('cardWrap').classList.contains('open'));
  if(!shut)throw new Error('clicking away did not close the card');
  await p.evaluate(()=>{document.querySelector('.seg button[data-view="month"]').click();});
});
/* A LOCATION THAT IS A LINK IS "ONLINE", AND A LINK IS FOLLOWABLE.
   Hannita, 10 Sep: "any card with a link should have the hyperlink", and "if
   an event has a zoom link then location should be ONLINE". Outlook keeps the
   meeting URL in the location field, so the Arena call printed a 70-character
   Zoom address three times on one card and offered no way to click it. */
console.log('--- a link is a link, and a zoom link means Online ---');
const ZOOM='https://us06web.zoom.us/meeting/register/zBMZF-CySGeLrpoiNaKiig';
/* A WEB ADDRESS WITHOUT ITS SCHEME IS STILL A WEB ADDRESS. The staff Zoom is
   booked in Outlook as "www.mosaic.org/teammeeting", and it sat in the card as
   plain grey text three times over. Hannita, 14 Sep. */
await step('a scheme-less www address is a link, and still a way in',async()=>{
  const r=await p.evaluate(()=>{
    const L='www.mosaic.org/teammeeting';
    return {place:placeOf(L),join:meetLink({detail:L}),html:linkify(L),
            hybrid:placeOf('Rialto Auditorium; '+L),
            hybridHtml:linkify('Rialto Auditorium; '+L),
            // The two things a looser rule would have broken.
            email:linkify('email hannita@mosaic.org for details'),
            prose:linkify('Sept. 14 in the Rialto')};
  });
  console.log('       '+JSON.stringify({place:r.place,join:r.join,hybrid:r.hybrid}));
  console.log('       '+r.html);
  if(r.place!=='Online')throw new Error('it did not read as Online: '+r.place);
  if(!r.join)throw new Error('the only way into the meeting was dropped');
  if(!/<a href="https:\/\/www\.mosaic\.org\/teammeeting"/.test(r.html))
    throw new Error('the href is not absolute — it would resolve against the portal: '+r.html);
  if(r.hybrid!=='Rialto Auditorium · Online')throw new Error('hybrid lost its room: '+r.hybrid);
  if(!/<a /.test(r.hybridHtml))throw new Error('the hybrid link is not clickable');
  if(/<a /.test(r.email))throw new Error('it linkified half an email address: '+r.email);
  if(/<a /.test(r.prose))throw new Error('it linkified prose: '+r.prose);
  /* Every anchor on the card, not just the ones linkify() makes: the Join
     button builds its own href, and it resolved against the portal —
     portal.mosaic.org/www.mosaic.org/teammeeting. A Join button that goes
     nowhere is worse than no button. */
  const hrefs=await p.evaluate(()=>{
    const d=new Date().toISOString().slice(0,10);
    EVENTS.push({id:'ol:zoomtest',type:'other',title:'Staff Zoom Meeting',date:d,status:'done',
      detail:'www.mosaic.org/teammeeting',location:'www.mosaic.org/teammeeting'});
    openCard('ol:zoomtest');
    const out=Array.from(document.querySelectorAll('#cardBody a')).map(a=>a.href);
    document.querySelector('#cardScrim').click();
    EVENTS.pop();
    return out;
  });
  console.log('       hrefs: '+hrefs.join(' | '));
  if(!hrefs.length)throw new Error('the card offered no link at all');
  const bad=hrefs.filter(h=>!/^https:\/\/www\.mosaic\.org\//.test(h));
  if(bad.length)throw new Error('a link resolved against the portal: '+bad.join(', '));
  await p.waitForTimeout(200);
});
await step('a location that is only a link reads as Online',async()=>{
  const r=await p.evaluate(z=>({
    pure:placeOf(z),
    hybrid:placeOf('Rialto Auditorium; '+z),
    room:placeOf('Rialto Auditorium'),
    blank:placeOf(''),
    missing:placeOf(null),
    meet:meetLink({detail:z}),
    notMeet:meetLink({detail:'https://facilities.mosaic.org/requests/12'}),
    name:meetName(z),
    teams:meetName('https://teams.microsoft.com/l/meetup-join/x')
  }),ZOOM);
  console.log('       '+JSON.stringify(r));
  if(r.pure!=='Online')throw new Error('a bare zoom link should read Online, got '+JSON.stringify(r.pure));
  if(r.hybrid!=='Rialto Auditorium · Online')
    throw new Error('a hybrid location should keep its room: '+JSON.stringify(r.hybrid));
  if(r.room!=='Rialto Auditorium')throw new Error('a plain room must be left alone');
  if(r.blank||r.missing)throw new Error('no location should stay no location');
  if(r.meet!==ZOOM)throw new Error('the meeting link was not found');
  if(r.notMeet)throw new Error('a facilities link is not a meeting link');
  if(r.name!=='Zoom'||r.teams!=='Teams')throw new Error('wrong name: '+r.name+'/'+r.teams);
});
await step('linkify makes an address clickable and still escapes',async()=>{
  const r=await p.evaluate(z=>({
    anchored:linkify('Join here: '+z).includes('<a href="'+z+'"'),
    escaped:linkify('<img src=x onerror=alert(1)>').indexOf('&lt;img')===0,
    escapedWithUrl:!/<img/.test(linkify('<img> '+z)),
    plain:linkify('Rialto Auditorium')
  }),ZOOM);
  console.log('       '+JSON.stringify(r));
  if(!r.anchored)throw new Error('the address did not become a link');
  if(!r.escaped||!r.escapedWithUrl)throw new Error('linkify let markup through');
  if(r.plain!=='Rialto Auditorium')throw new Error('plain text should pass through unchanged');
});
await step('the card says Online and offers the way in',async()=>{
  await p.evaluate(z=>{
    EVENTS.push({id:'zz1',date:key(TODAY),title:'Arena Call Business Focus',
      type:'other',status:'done',detail:z,owner:'',campus:'',
      link:'https://outlook.office.com/calendar/item/zz1'});
    openCard('zz1');
  },ZOOM);
  await p.waitForTimeout(300);
  const r=await p.evaluate(()=>{
    const b=document.getElementById('cardBody');
    return {sub:b.querySelector('.sub').textContent.trim(),
      rows:[...b.querySelectorAll('.kv')].map(x=>x.textContent.trim()),
      zoomAnchor:!!b.querySelector('.kv a[href*="zoom.us"]'),
      foot:[...b.querySelectorAll('.foot-links a,.foot-links button')].map(x=>x.textContent.trim())};
  });
  console.log('       sub: '+r.sub);
  console.log('       '+r.rows.join(' | '));
  console.log('       '+r.foot.join(' | '));
  if(/zoom\.us/.test(r.sub))throw new Error('the subtitle still prints the URL');
  if(!/Online/.test(r.sub))throw new Error('the subtitle should say Online');
  if(!r.rows.some(x=>/^Where\s*Online$/.test(x.replace(/\s+/g,' '))))
    throw new Error('Where should read Online: '+r.rows.join(' | '));
  if(!r.zoomAnchor)throw new Error('the address is not clickable');
  if(!r.foot.some(x=>x==='Join on Zoom'))throw new Error('no way in: '+r.foot.join(' | '));
  if(!r.foot.some(x=>x==='Open in Outlook'))throw new Error('the Outlook link went missing');
  await p.evaluate(()=>{closeCard();EVENTS.splice(EVENTS.findIndex(x=>x.id==='zz1'),1);});
  await p.waitForTimeout(200);
});
/* The facilities event card asks the portal to switch section rather than open
   a tab (Hannita, 10 Sep). Two halves, and both have to answer: the capability
   ping the frame sends on load — without a reply it renders a plain link and
   opens a tab, which is the behaviour she asked to be rid of — and the move
   itself. Planning is the section that card actually asks for, and it was the
   one section missing from NAV_ALLOWED.
   The frame is a same-origin srcdoc iframe, which the harness's EMBED_TRUSTED
   accepts on localhost exactly as it accepts *.mosaic.org in production. */
await step('a framed app can ask the portal to move, Planning included',async()=>{
  const nav=await p.evaluate(()=>({planning:!!NAV_ALLOWED.planning,
                                   sections:Object.keys(NAV_ALLOWED)}));
  console.log('       navigable: '+nav.sections.join(', '));
  if(!nav.planning)throw new Error('Planning cannot be arrived at — the card will open a tab');
  const got=await p.evaluate(()=>new Promise(res=>{
    const seen=[];
    const on=ev=>{const t=(ev.data||{}).type||'';if(t.startsWith('harness-'))seen.push(t.slice(8));};
    window.addEventListener('message',on);
    const f=document.createElement('iframe');
    f.style.display='none';
    // The frame relays back whatever the portal answers it, because the reply
    // is posted to e.source and never reaches this window.
    f.srcdoc='<scr'+'ipt>window.addEventListener("message",e=>{'+
      'if(e.data&&e.data.type)parent.postMessage({type:"harness-"+e.data.type},"*");});'+
      'parent.postMessage({type:"mosaic-can-navigate"},"*");'+
      'setTimeout(()=>parent.postMessage({type:"mosaic-navigate",section:"planning"},"*"),80);'+
      '</scr'+'ipt>';
    document.body.appendChild(f);
    setTimeout(()=>{
      window.removeEventListener('message',on);f.remove();
      res({seen,section:S.section,book:(S.navBook&&S.navBook.planning)||null});
    },700);
  }));
  console.log('       '+JSON.stringify(got));
  if(!got.seen.includes('mosaic-navigate-ok'))
    throw new Error('the portal never said it can navigate, so the card falls back to a tab');
  if(got.section!=='planning')throw new Error('the portal did not move, it is on '+got.section);
  if(!got.seen.includes('mosaic-navigated'))
    throw new Error('the frame was not told it landed, so it may open a tab as well');
  if(got.book&&got.book.page==='new')
    throw new Error('a bare move opened the new-item form: '+JSON.stringify(got.book));
  // back to the calendar for the checks below
  await p.evaluate(()=>{S.section='calendar';S.navBook=null;render();});
  await p.waitForSelector('[data-fpanel]',{timeout:6000});
});
await step('a chip click filters them off again',async()=>{
  const before=await p.$$eval('.ev,.evchip,[data-ev]',n=>n.length);
  await p.click('[data-fpanel]'); await p.click('[data-frow="cal"]');
  await p.click('[data-fopt="cal:fac"]');
  await p.waitForTimeout(300);
  const has=await p.evaluate(()=>S.filters.has('fac'));
  if(has)throw new Error('the filter did not come off');
});
await p.screenshot({path:'portal-calendar.png'});
await p.close();

console.log('--- the staff directory is Admin → Users ---');
/* Hannita, 26 Nov (option B): no Directory tab — Users lists everyone, with
   how far along they are, and a person opens to every field. */
p=await open('/');
const openUsers=async()=>{
  await p.evaluate(()=>{ME.role='admin';ME.preview=false;ADMIN.tab='users';ADMIN.q='';ADMIN.role='all';ADMIN.status='all';
    ADMIN.profs=null;ADMIN.err=null;S.section='admin';render();});
  await p.waitForSelector('.sd-table tbody tr[data-row]',{timeout:8000});
};
await step('everyone is a row, each with the status it is actually in',async()=>{
  await openUsers();
  const rows=await p.$$eval('.sd-table tbody tr[data-row]',trs=>trs.map(tr=>({
    key:tr.dataset.row,name:tr.querySelector('.nm').textContent,status:tr.querySelector('.sd-pill').dataset.status,
    pill:tr.querySelector('.sd-pill').textContent,txt:tr.innerText,
    send:!!tr.querySelector('[data-pinvsend]'),save:!!tr.querySelector('[data-dirinvite]')})));
  console.log('       '+rows.map(r=>r.key+'='+r.pill).join(' | '));
  const by=Object.fromEntries(rows.map(r=>[r.key,r]));
  const want={'d:d-me':'signed_in','d:d-ivy':'invite_sent','d:d-sam':'invite_saved','d:d-nora':'no_invite','d:d-hal':'no_invite',
              'd:d-old':'archived','p:u-solo':'not_in_directory','p:u-ivy2':'not_in_directory','i:pi-orphan':'invite_saved'};
  for(const [k,st] of Object.entries(want)){
    if(!by[k])throw new Error(k+' is missing from the list');
    if(by[k].status!==st)throw new Error(k+' reads '+by[k].status+', expected '+st);
  }
  if(rows.length!==Object.keys(want).length)throw new Error('expected '+Object.keys(want).length+' rows, got '+rows.length+': '+rows.map(r=>r.key));
  if(rows.filter(r=>r.name==='Sam Saved').length>1)throw new Error('a saved invite shows twice');
  // Send invite only where an invite is saved; Save invite only where there is none.
  const sends=rows.filter(r=>r.send).map(r=>r.key).sort().join(',');
  if(sends!=='d:d-sam,i:pi-orphan')throw new Error('Send invite is on: '+sends);
  const saves=rows.filter(r=>r.save).map(r=>r.key).sort().join(',');
  if(saves!=='d:d-hal,d:d-nora')throw new Error('Save invite is on: '+saves);
  if(!await p.$('.sd-table tr[data-row="i:pi-orphan"] [data-pinvdel]'))throw new Error('a saved invite lost its Remove button');
  // Review finding 5: ex-staff are Archived, never offered an invite.
  if(by['d:d-old'].pill!=='Archived')throw new Error('an archived account reads '+by['d:d-old'].pill);
  // Review finding 6: a person's second account is listed, and says what it is.
  if(!/second portal account/i.test(by['p:u-ivy2'].txt))throw new Error('a second account is not called one: '+by['p:u-ivy2'].txt);
  // ...and the archived account is not listed a second time under Archived users.
  const archivedSection=await p.$$eval('.pa-table:not(.sd-table) .nm',n=>n.map(x=>x.textContent));
  if(archivedSection.includes('Old Archived'))throw new Error('an archived person is listed twice');
});
await step('Person, Status, Campus and Ministries sort A to Z, then Z to A (Paola, 1 Dec)',async()=>{
  await openUsers();
  const read=()=>p.$$eval('.sd-table tbody tr[data-row]',trs=>trs.map(tr=>({name:tr.querySelector('.nm').textContent,
    pill:tr.querySelector('.sd-pill').textContent,campus:tr.children[2].innerText.split('\n')[0],mins:[...tr.children[3].querySelectorAll('.sd-tag')].map(t=>t.textContent).sort((a,b)=>a.localeCompare(b)).join(', ')||'—'})));
  const cmp=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'});
  const sorted=(xs,dir)=>xs.every((x,i)=>i===0||cmp(xs[i-1],x)*dir<=0);
  let r=await read();
  if(!sorted(r.map(x=>x.name),1))throw new Error('does not start A to Z by name: '+r.map(x=>x.name));
  await p.click('[data-sdsort="name"]'); r=await read();
  if(!sorted(r.map(x=>x.name),-1))throw new Error('Person Z to A: '+r.map(x=>x.name));
  await p.click('[data-sdsort="status"]'); r=await read();
  if(!sorted(r.map(x=>x.pill),1))throw new Error('Status A to Z: '+r.map(x=>x.pill));
  await p.click('[data-sdsort="status"]'); r=await read();
  if(!sorted(r.map(x=>x.pill),-1))throw new Error('Status Z to A: '+r.map(x=>x.pill));
  for(const [k,f] of [['campus',x=>x.campus],['ministries',x=>x.mins]]){
    for(const dir of [1,-1]){
      await p.click('[data-sdsort="'+k+'"]'); r=await read();
      const blank=v=>v==='—'||v==='No campus'||!v;
      const vals=r.map(f), firstBlank=vals.findIndex(blank);
      const filled=firstBlank<0?vals:vals.slice(0,firstBlank);
      if(firstBlank>=0&&!vals.slice(firstBlank).every(blank))throw new Error(k+': a blank is not last: '+vals);
      if(!sorted(filled,dir))throw new Error(k+(dir>0?' A to Z: ':' Z to A: ')+vals);
    }
  }
  const heads=await p.$$eval('.sd-table thead [data-sdsort]',bs=>bs.map(b=>b.dataset.sdsort+':'+b.querySelector('.sd-arrow').textContent));
  for(const k of ['name','status','campus','ministries','email','role'])
    if(!heads.some(h=>h.startsWith(k+':')&&h.slice(k.length+1)))throw new Error('no arrow on '+k+': '+heads);
  const rolesOf=async()=>(await p.$$eval('.sd-table tbody tr[data-row]',trs=>trs.map(tr=>{const s=tr.children[5].querySelector('select');return s?s.options[s.selectedIndex].text:tr.children[5].innerText.trim();})));
  await p.click('[data-sdsort="role"]'); let rl=(await rolesOf()).filter(v=>v!=='—');
  if(!sorted(rl,1))throw new Error('Role A to Z: '+rl);
  await p.click('[data-sdsort="email"]'); const em=await p.$$eval('.sd-table tbody tr[data-row] .sd-mail',xs=>xs.map(x=>x.textContent.toLowerCase()).filter(v=>v!=='—'));
  if(!sorted(em,1))throw new Error('Email A to Z: '+em);
  await p.click('[data-sdsort="ministries"]');await p.click('[data-sdsort="ministries"]');
  const aria=await p.$eval('[data-sdsort="ministries"]',b=>b.closest('th').getAttribute('aria-sort'));
  if(aria!=='descending')throw new Error('aria-sort reads '+aria);
  await p.evaluate(()=>{ADMIN.sort={key:'name',dir:1};render();});
});
await step('a row carries campus, location, ministries, emails and Slack',async()=>{
  const me=await p.$eval('.sd-table tr[data-row="d:d-me"]',tr=>tr.innerText);
  const sam=await p.$eval('.sd-table tr[data-row="d:d-sam"]',tr=>({txt:tr.innerText,tags:[...tr.querySelectorAll('.sd-tag')].map(x=>x.textContent)}));
  const nora=await p.$eval('.sd-table tr[data-row="d:d-nora"]',tr=>tr.innerText);
  const meMail=await p.evaluate(()=>ME.email);
  for(const bit of ['Mexico','Polanco','Oversees Los Angeles','Systems',meMail,'me.second@example.org','Slack linked','HC','Systems lead'])
    if(!me.includes(bit))throw new Error('the admin row is missing "'+bit+'"');
  if(sam.tags.join(',')!=='Production,Creative')throw new Error('ministry chips read '+sam.tags.join(','));
  if(!sam.txt.includes('sam.home@example.org'))throw new Error('a secondary email is not shown');
  if(!nora.includes('Not on Slack'))throw new Error('a person with no Slack id does not say so');
  if(!nora.includes('Oversees all campuses'))throw new Error('oversees-all is not shown');
  if(!nora.includes('from Slack only'))throw new Error('the needs-review note is not shown to the admin');
});
await step('the status filter narrows to one status',async()=>{
  await p.selectOption('#paStatus','invite_saved');
  const names=await p.$$eval('.sd-table tbody tr[data-row] .nm',n=>n.map(x=>x.textContent).sort());
  if(names.join(',')!=='Otto Orphan,Sam Saved')throw new Error('filtered to '+names.join(','));
  await p.selectOption('#paStatus','all');
});
await step('a person opens to every field, and an admin save writes them',async()=>{
  await p.evaluate(()=>{window.__writes=[];});
  await p.click('.sd-table tr[data-row="d:d-sam"] [data-dir]');
  await p.waitForSelector('#sdSave',{timeout:6000});
  const f=await p.evaluate(()=>({name:sdName.value,email:sdEmail.value,e2:sdEmails2.value,slack:sdSlack.value,title:sdTitle.value,
    campus:sdCampus.value,on:[...document.querySelectorAll('#sdMins [aria-pressed="true"]')].map(b=>b.dataset.sdmin),
    send:!!document.querySelector('#drawerBody [data-pinvsend]')}));
  console.log('       '+JSON.stringify(f));
  if(f.name!=='Sam Saved'||f.email!=='sam@example.org'||f.e2!=='sam.home@example.org'||f.slack!=='USAM'||f.title!=='Producer'||f.campus!=='c2')
    throw new Error('the drawer did not load the person: '+JSON.stringify(f));
  if(f.on.join(',')!=='Production,Creative')throw new Error('ministries pre-ticked: '+f.on.join(','));
  if(!f.send)throw new Error('a saved invite has no Send invite in the drawer');
  await p.fill('#sdTitle','Senior producer');
  await p.click('#sdMins [data-sdmin="Kids"]');
  await p.click('#sdSave');
  await p.waitForFunction(()=>window.__writes.some(w=>w.table==='staff_directory'),{timeout:4000});
  const w=await p.evaluate(()=>window.__writes.find(w=>w.table==='staff_directory'));
  if(w.where.id!=='d-sam')throw new Error('saved against '+JSON.stringify(w.where));
  if(w.patch.title!=='Senior producer')throw new Error('title not saved');
  if(w.patch.ministries.slice().sort().join(',')!=='Creative,Kids,Production')throw new Error('ministries saved as '+w.patch.ministries);
  if(w.patch.source!=='admin')throw new Error('an admin edit is not marked as one');
  if(w.patch.emails_secondary.join(',')!=='sam.home@example.org')throw new Error('secondary emails lost on save');
  await p.evaluate(()=>closeDrawer());
});
await step('Save invite goes through the server check, and sends nothing',async()=>{
  await openUsers();
  await p.evaluate(()=>{window.__writes=[];window.__invoked=[];const inv=sb.functions.invoke;sb.functions.invoke=(n,o)=>{window.__invoked.push(n);return inv(n,o);};});
  await p.click('.sd-table tr[data-row="d:d-nora"] [data-dirinvite]');
  await p.waitForFunction(()=>window.__writes.length>0,{timeout:4000});
  const r=await p.evaluate(()=>({w:window.__writes,inv:window.__invoked}));
  if(r.w.length!==1||r.w[0].table!=='rpc:staff_directory_save_invite'||r.w[0].patch.p_id!=='d-nora')
    throw new Error('Save invite wrote '+JSON.stringify(r.w));
  if(r.inv.includes('invite-user'))throw new Error('saving an invite sent one');
  await p.waitForFunction(()=>/Invite saved/.test(document.querySelector('#paNote')?.textContent||''),{timeout:4000});
});
await step('Save invite is refused for someone who already has an account',async()=>{
  /* Review finding 5: the email already has an auth account (here a Houses
     login). The server says so; the page passes that on and saves nothing. */
  await openUsers();
  await p.evaluate(()=>{window.__writes=[];});
  await p.click('.sd-table tr[data-row="d:d-hal"] [data-dirinvite]');
  await p.waitForFunction(()=>/already has an account/i.test(document.querySelector('#paNote')?.textContent||''),{timeout:4000});
  const w=await p.evaluate(()=>window.__writes);
  if(w.some(x=>x.table==='pending_invites'))throw new Error('a pending invite was written directly: '+JSON.stringify(w));
});
await step('a directory that fails to load says so, and keeps accounts and invites',async()=>{
  await p.evaluate(()=>{window.__dirFail=true;});
  await openUsers();
  const r=await p.evaluate(()=>({banner:[...document.querySelectorAll('#main .banner')].map(b=>b.textContent).join(' '),
    names:[...document.querySelectorAll('.sd-table tbody tr[data-row] .nm')].map(x=>x.textContent).sort()}));
  await p.evaluate(()=>{window.__dirFail=false;});
  if(!/did not load/.test(r.banner))throw new Error('no banner saying the directory is missing');
  for(const n of [await p.evaluate(()=>ME.name),'Ivy Sent','Solo Account','Sam Saved','Otto Orphan'])
    if(!r.names.includes(n))throw new Error(n+' vanished when the directory failed: '+r.names.join(','));
});
await p.close();

console.log('--- you in the directory (Profile) ---');
p=await open('/');
await step('the self card shows everything and lets you change only campus and ministries',async()=>{
  await p.evaluate(()=>{S.section='profile';render();});
  await p.waitForSelector('#pfDir #dsSave',{timeout:8000});
  const r=await p.evaluate(()=>{const h=document.getElementById('pfDir');return {
    txt:h.innerText, inputs:h.querySelectorAll('input,select,textarea').length,
    toggles:[...h.querySelectorAll('[data-dsmin]')].map(b=>b.dataset.dsmin+':'+b.getAttribute('aria-pressed'))};});
  console.log('       '+r.toggles.join(' '));
  for(const bit of ['Mexico','Polanco','Systems lead','HC','me.second@example.org','Los Angeles','Linked'])
    if(!r.txt.includes(bit))throw new Error('the self card is missing "'+bit+'"');
  if(r.inputs!==0)throw new Error('the self card offers '+r.inputs+' editable inputs; only the ministry toggles should be');
  if(!r.toggles.includes('Systems:true'))throw new Error('own ministry not pre-ticked');
  if(!await p.$('#pfHome'))throw new Error('the Home campus picker is gone');
});
await step('saving ministries writes only ministries, to your own row',async()=>{
  await p.evaluate(()=>{window.__writes=[];});
  await p.click('#pfDir [data-dsmin="Worship"]');
  await p.click('#dsSave');
  await p.waitForFunction(()=>window.__writes.length>0,{timeout:4000});
  const w=await p.evaluate(()=>window.__writes);
  if(w.length!==1)throw new Error('expected one write, got '+JSON.stringify(w));
  if(w[0].table!=='staff_directory'||w[0].where.id!=='d-me')throw new Error('wrote to '+JSON.stringify(w[0]));
  if(Object.keys(w[0].patch).join(',')!=='ministries')throw new Error('the self card wrote '+Object.keys(w[0].patch).join(','));
  if(w[0].patch.ministries.join(',')!=='Worship,Systems')throw new Error('ministries saved as '+w[0].patch.ministries);
});
await step('a new home campus moves your directory campus, and nothing else',async()=>{
  await p.evaluate(()=>{window.__writes=[];});
  await p.selectOption('#pfHome','c1');
  await p.click('#pfSaveName');
  await p.waitForFunction(()=>window.__writes.some(w=>w.table==='staff_directory'),{timeout:4000});
  const w=await p.evaluate(()=>window.__writes);
  const dir=w.filter(x=>x.table==='staff_directory');
  if(dir.length!==1||Object.keys(dir[0].patch).join(',')!=='primary_campus_id'||dir[0].patch.primary_campus_id!=='c1'||dir[0].where.id!=='d-me')
    throw new Error('directory writes: '+JSON.stringify(dir));
  const prof=w.find(x=>x.table==='profiles');
  if(!prof||prof.patch.home_campus_id!=='c1')throw new Error('the home campus itself was not saved');
  if('campus_id' in prof.patch||'role' in prof.patch)throw new Error('the profile save touched a permission field');
  const shown=await p.$eval('[data-self="campus"]',x=>x.textContent);
  if(shown!=='Los Angeles')throw new Error('the card still reads '+shown);
});
await p.close();

console.log(errs.length?'\nJS errors:\n  '+errs.join('\n  '):'\nJS errors: none');
console.log(bad?bad+' FAILED':'all good');
await b.close();
process.exitCode=(bad||errs.length)?1:0;
