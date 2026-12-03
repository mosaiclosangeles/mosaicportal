// The Executive Roadmap (Erwin's brief via Hannita, 1 Dec 2026): the year on
// one horizontal timeline, category rows down the side, only for the people an
// admin enables it for — plus the "opens on" preference asked for in the same
// breath. Every name and date here is made up.
// Run after building portal.html and starting spa.py (see README.md).
import {chromium} from '/opt/node22/lib/node_modules/playwright/index.mjs';
const b=await chromium.launch();
let bad=0; const errs=[];
const step=async(n,f)=>{try{await f();console.log('  ok  '+n);}catch(e){console.log('  FAIL '+n+' — '+e.message);bad++;}};
const Y=2027;
const ev=(id,title,date,o={})=>Object.assign({id:'cal:'+id,graphId:id,cal:'mosaic',title,date,end:(o.end||date),
  allDay:true,where:null,notes:null,categories:[],pending:/\?/.test(title),recurring:false,private:false,
  kind:'cal',link:'https://outlook.example/'+id},o);
const FIX=[
  ev('a','21 Days of Prayer',Y+'-01-05',{end:Y+'-01-25'}),
  ev('b','Arena Call: Business Focus',Y+'-01-12'),
  ev('c','Arena Community Call',Y+'-01-19'),
  ev('d','NYC Launch Sunday?',Y+'-01-24'),
  ev('e','Eric Johnson - Guest speaker',Y+'-01-17'),
  ev('f','MSC Brazil show',Y+'-01-29',{end:Y+'-01-31'}),
  ev('g','Vision Sunday',Y+'-01-11',{uid:'UID-VS'}),
  ev('h','Team Huddle',Y+'-01-13'),
  ev('i',"Maria's Birthday",Y+'-01-06'),
  ev('j','Office Closed - Holiday',Y+'-01-01'),
  ev('k','Leadership Advance?',Y+'-01-20',{end:Y+'-01-22'}),
  Object.assign(ev('l','ERM Travel: London',Y+'-01-26',{end:Y+'-01-28'}),{id:'erwin:l',cal:'erwin'}),
  ev('m','LA Marathon',Y+'-01-10'),
  // the same Vision Sunday, invited onto Erwin's calendar: one event, two rows
  Object.assign(ev('g2','Vision Sunday',Y+'-01-11'),{id:'erwin:g2',graphId:'g2',cal:'erwin',uid:'UID-VS'}),
  ev('feb',"Dana's Birthday",Y+'-02-09'),
  Object.assign(ev('r','Weekly Prayer',Y+'-01-06'),{recurring:true})
];
/* Mosaic Metrics' service rows for the speaking history. Dates are relative to
   today so the four-month window is the same whenever the suite runs. Three
   rows share one Sunday ON PURPOSE: the count must be of DAYS, not rows. */
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
const D20=day(-20), D40=day(-40), D200=day(-200), DF=day(10);
const SERVICES=[
  {date:D20,speaker:'Dana Ruiz',campus_id:'c1'},
  {date:D20,speaker:'Dana Ruiz',campus_id:'c1'},
  {date:D20,speaker:'Dana Ruiz',campus_id:'c1'},
  {date:D40,speaker:'Dana Ruiz & Sam Castillo',campus_id:'c1'},
  {date:D200,speaker:'Dana Ruiz',campus_id:'c1'},
  // not yet happened: a speaker can be entered weeks ahead
  {date:DF,speaker:'Dana Ruiz',campus_id:'c1'},
  // one word is not a name, and "varios" is not a person
  {date:D20,speaker:'varios',campus_id:'c2'},
  {date:D40,speaker:'Erwin McManus',campus_id:'c2'}
];
const calls=[];
const open=async({w=1500,h=980,canEdit=true}={})=>{
  const p=await b.newPage({viewport:{width:w,height:h}});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.exposeFunction('logCall',x=>calls.push(JSON.parse(x)));
  await p.addInitScript(([fix,canEdit,services])=>{
    window.STUB_RIGHTS={see_erwin:true,can_edit:canEdit};
    window.__services=services;
    window.STUB_CAL=body=>{
      window.logCall(JSON.stringify(body));
      if(body.action==='move'){
        if(body.id==='fail')return {data:{ok:false,error:'Outlook refused the move (409)'},error:null};
        const src=fix.find(e=>e.graphId===body.id)||{};
        return {data:{ok:true,event:Object.assign({},src,{date:body.date,end:body.end})},error:null};
      }
      return {data:{ok:true,configured:true,complete:true,
        events:fix.filter(e=>e.cal!=='erwin'||(body.include||[]).includes('erwin')),can_write:true},error:null};
    };
  },[FIX,canEdit,SERVICES]);
  await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
  await p.goto('http://127.0.0.1:8100/calendar',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>typeof EVENTS!=='undefined'&&EVENTS.length>5,{timeout:12000});
  await p.evaluate(()=>{ME.app_access={roadmap:true};S.section='calendar';S.view='roadmap';S.viewPicked=true;
    S.range=monthRange(new Date(2027,0,1));S.rmRow='';S.rmZoom=1;render();});
  return p;
};

console.log('--- who may see it ---');
let p=await open();
/* Hannita, 1 Dec: "anybody that's admin needs to have it enabled as a
   default". That AMENDS her own rule from the same morning that nobody's role
   grants it — which still holds for every role but admin, and an admin can
   still take it away from one person with an override. */
await step('admins get the Roadmap by default; nobody else does without a tick',async()=>{
  const r=await p.evaluate(()=>{
    const save=S.role;
    S.role='comms';
    const staffOff=(ME.app_access=null,allowedSections().includes('roadmap'));
    const staffOn=(ME.app_access={roadmap:true},allowedSections().includes('roadmap'));
    S.role='leadership';
    const adminOn=(ME.app_access=null,allowedSections().includes('roadmap'));
    const adminOff=(ME.app_access={roadmap:false},allowedSections().includes('roadmap'));
    ME.app_access=null; S.role=save;
    // it is no longer a card of its own — it lives inside the Calendar card
    return {staffOff,staffOn,adminOn,adminOff,
      ownCard:PERM_SECTIONS.some(x=>x.id==='roadmap')};
  });
  if(r.staffOff)throw new Error('a non-admin role grants it; it is meant to be per-person');
  if(!r.staffOn)throw new Error('ticking it does not show it');
  if(!r.adminOn)throw new Error('an admin did not get it by default');
  if(r.adminOff)throw new Error('an admin override cannot take it away again');
  if(r.ownCard)throw new Error('the Roadmap is still its own card instead of living in Calendar');
});
// It is a VIEW of the Calendar, not a section of its own (Hannita, 1 Dec).
await step('Roadmap sits beside Month and List, and not in the rail',async()=>{
  const r=await p.evaluate(()=>{ME.app_access={roadmap:true};S.section='calendar';render();
    return {rail:[...document.querySelectorAll('.rail [data-go]')].some(x=>/Roadmap/.test(x.textContent)),
      seg:[...document.querySelectorAll('.seg [data-view]')].map(x=>x.textContent.trim()),
      h:(document.querySelector('#main h1')||{}).textContent};});
  if(r.rail)throw new Error('the Roadmap is still its own rail section');
  // Overview joined them on 2 Dec — the months side by side, same rows.
  if(r.seg.join('|')!=='Roadmap|Overview|Month|List')throw new Error('the view segment reads '+r.seg.join('|'));
  if(r.h!=='Calendar')throw new Error('it drew "'+r.h+'"');
});
await step('somebody without the tick is not offered the Roadmap view',async()=>{
  const seg=await p.evaluate(()=>{ME.app_access={roadmap:false};S.view='roadmap';render();
    const out=[...document.querySelectorAll('.seg [data-view]')].map(x=>x.textContent.trim());
    ME.app_access={roadmap:true};S.view='roadmap';render();return out;});
  if(seg.includes('Roadmap'))throw new Error('offered without the tick: '+seg.join('|'));
});

console.log('--- which row an entry lands in ---');
// On the CARDS, not on raw rows: one event invited onto two calendars is one
// card, and judging the Erwin copy on its own would file Vision Sunday in ERM.
await step('each entry goes to its own row, read off the title and the calendar',async()=>{
  const got=await p.evaluate(()=>Object.fromEntries(rmCards().map(c=>[c.title,rmRow(c)])));
  // Hannita's eleven categories, 1 Dec. Mosaic LA takes the rhythms with it.
  const want={'21 Days of Prayer':'la','Arena Call: Business Focus':'arena','Arena Community Call':'arena',
    'NYC Launch Sunday?':'nyc','Eric Johnson - Guest speaker':'speakers','MSC Brazil show':'msc',
    'Vision Sunday':'la','ERM Travel: London':'erm','LA Marathon':'other'};
  for(const [t,r] of Object.entries(want))
    if(got[t]!==r)throw new Error(t+' → '+got[t]+', expected '+r);
});
// The regression: INTERNAL (the Calendar's staff filter) counts "arena call" as
// staff business, which hid every Arena call from the one row they exist for.
await step('an Arena call is Arena, although the Calendar calls it staff business',async()=>{
  const r=await p.evaluate(()=>{
    const e=EVENTS.find(x=>x.title==='Arena Call: Business Focus');
    return {lane:laneOf(e),staff:rmIsStaff(e),drawn:[...document.querySelectorAll('.rm-ev')].some(b=>/Business Focus/.test(b.getAttribute('aria-label')||''))};
  });
  if(r.lane!=='staff')throw new Error('the fixture no longer reproduces it: lane='+r.lane);
  if(r.staff)throw new Error('still treated as staff noise');
  if(!r.drawn)throw new Error('not drawn on the roadmap');
});

console.log('--- staff business is never on the roadmap ---');
// Hannita, 1 Dec: "the show staff, I already told you we don't need that...
// for the roadmap, it's not necessary". Birthdays, PTO and closures are not
// roadmap work; Month and List still show them.
// THE HUDDLE IS NO LONGER ONE OF THEM. It was, until Meeting Rhythms arrived
// on 2 Dec naming it ("Campus Leads, Creative Leads, NYC Team Leads and the
// huddle, which were landing in Mosaic LA or being dropped as staff noise").
// It is asserted as DRAWN two blocks down; this list must not claim it twice.
await step('staff business never appears, and there is no toggle for it',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  const r=await p.evaluate(()=>({
    seen:[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||''),
    toggle:!!document.querySelector('[data-rmzoom="staff"]'),
    sub:document.querySelector('.rm-bar .sub').textContent}));
  if(r.toggle)throw new Error('Show staff is still offered');
  const staff=r.seen.filter(t=>/Birthday|Bday|PTO|Office Closed|Anniversary/i.test(t));
  if(staff.length)throw new Error('staff business is drawn: '+staff.join(' | '));
  if(/staff/i.test(r.sub))throw new Error('the subtitle still talks about staff: '+r.sub);
  if(/hidden/i.test(r.sub))throw new Error('the subtitle still counts hidden things: '+r.sub);
});
await step('a row name filters to that row alone, and All rows comes back',async()=>{
  const one=await p.evaluate(()=>{S.rmRow='arena';render();return document.querySelectorAll('.rm-ev').length;});
  if(one!==2)throw new Error(one+' blocks for Arena, expected 2');
  const all=await p.evaluate(()=>{S.rmRow='';render();return document.querySelectorAll('.rm-ev').length;});
  if(all!==12)throw new Error('All rows gave '+all);
});
// A step that throws leaves the state it was holding; the filter above would
// then hide every bar from every test after it, and 11 failures would all read
// as one broken roadmap rather than one broken filter.
await step('the row filter is cleared before anything else runs',async()=>{
  await p.evaluate(()=>{S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  const n=await p.evaluate(()=>document.querySelectorAll('.rm-ev').length);
  if(n!==12)throw new Error(n+' bars with nothing filtered');
});

console.log('--- it reads as a roadmap ---');
await step('a whole month fits the screen — no sideways scroll to reach the 31st',async()=>{
  const r=await p.evaluate(()=>{const w=document.querySelector('.rm-wrap');
    return {over:w.scrollWidth-w.clientWidth,days:document.querySelectorAll('.rm-d').length};});
  if(r.days!==31)throw new Error(r.days+' day columns for January');
  if(r.over>2)throw new Error('the month runs '+r.over+'px off the right');
});
await step('a short entry keeps its name beside it, readable and not overlapping',async()=>{
  const r=await p.evaluate(()=>{
    const chips=[...document.querySelectorAll('.rm-ev.chip')];
    if(!chips.length)return {none:true};
    const withLab=chips.filter(c=>c.nextElementSibling&&c.nextElementSibling.classList.contains('rm-lab'));
    if(!withLab.length)return {nolab:true};
    const lab=withLab[0].nextElementSibling;
    // every label in a lane must sit clear of every other box in it
    const bad=[];
    document.querySelectorAll('.rm-lane').forEach(lane=>{
      const boxes=[...lane.children].map(el=>({el,r:el.getBoundingClientRect()}));
      boxes.forEach((x,i)=>boxes.slice(i+1).forEach(y=>{
        if(x.r.right>y.r.left+1&&y.r.right>x.r.left+1)bad.push((x.el.getAttribute('aria-label')||x.el.textContent)+' / '+(y.el.getAttribute('aria-label')||y.el.textContent));
      }));
    });
    return {text:lab.textContent.trim(),colour:getComputedStyle(lab).color,
      name:withLab[0].getAttribute('aria-label'),bad};
  });
  if(r.none)throw new Error('no short entries drew at all');
  if(r.nolab)throw new Error('a short entry drew with no name beside it');
  if(!r.text)throw new Error('the label beside the chip is empty');
  if(/255,\s*255,\s*255/.test(r.colour))throw new Error('white label on a white page');
  if(r.bad.length)throw new Error('these overlap: '+r.bad.slice(0,3).join(' · '));
});
// NOTHING SAYS PENDING (Hannita, 1 Dec, hours after asking for the tag: "we
// don't need anything to say pending because everything is pending"). In a
// year where every date is proposed, a mark on every bar marks nothing.
await step('nothing on a bar says pending — everything in 2027 is',async()=>{
  const r=await p.evaluate(()=>{
    const bars=[...document.querySelectorAll('.rm-ev')];
    const btn=bars.find(x=>/NYC Launch/.test(x.getAttribute('aria-label')||''));
    return {found:!!btn,pend:btn&&btn.classList.contains('pend'),
      tags:bars.filter(x=>[...x.querySelectorAll('.rm-tag')].some(t=>/PENDING/i.test(t.textContent))).length,
      key:document.querySelector('.rm-key').textContent};
  });
  if(!r.found)throw new Error('the proposed fixture is not drawn at all');
  if(r.pend)throw new Error('a bar is still drawn as pending');
  if(r.tags)throw new Error(r.tags+' bars still carry a PENDING tag');
  if(/PENDING/.test(r.key))throw new Error('the colour key still shows Pending');
});
await step('clicking an entry opens its card, without leaving the page',async()=>{
  await p.evaluate(()=>{[...document.querySelectorAll('.rm-ev')].find(x=>/Vision Sunday/.test(x.getAttribute('aria-label')||'')).click();});
  await p.waitForTimeout(250);
  const r=await p.evaluate(()=>({card:!!document.querySelector('.cardWrap'),section:S.section,path:location.pathname}));
  if(!r.card)throw new Error('no card opened');
  if(r.section!=='calendar'||r.path!=='/roadmap')throw new Error('it navigated away: '+r.section+' '+r.path);
  await p.keyboard.press('Escape');
});
// The Calendar's own period control moves the roadmap too — there is one
// idea of "which dates", not two.
// ONE GRID, READ LEFT TO RIGHT (Hannita, 1 Dec: "i need to be able to move
// left to right horizontally not vertically"). Codex's rule still holds — a
// quarter must not silently drop February and March — but the period runs
// ACROSS now, as one grid with a month band, not as three stacked grids.
await step('the whole period is ONE grid running left to right',async()=>{
  const q=await p.evaluate(()=>{S.range=qRange(2027,1);render();
    return {grids:document.querySelectorAll('.rm-grid').length,
            months:[...document.querySelectorAll('.rm-mcell')].map(x=>x.textContent.trim()),
            days:document.querySelectorAll('.rm-d[data-d]').length,
            sub:document.querySelector('.rm-bar .sub').textContent};});
  if(q.grids!==1)throw new Error('Q1 drew '+q.grids+' grids — it should be one timeline');
  if(q.months.length!==3)throw new Error('the month band reads '+q.months.join(' | '));
  if(!/January 2027/.test(q.months[0])||!/March 2027/.test(q.months[2]))
    throw new Error('the months are '+q.months.join(' | '));
  if(q.days!==31+28+31)throw new Error('Q1 drew '+q.days+' day columns, expected 90');
  if(!/Q1 2027/.test(q.sub))throw new Error('the subtitle says "'+q.sub+'"');
  const dec=await p.evaluate(()=>{S.range=monthRange(new Date(2027,11,1));render();
    return [...document.querySelectorAll('.rm-mcell')].map(x=>x.textContent.trim());});
  if(dec.length!==1||!/December 2027/.test(dec[0]))throw new Error('December gave '+dec.join(' | '));
  if(await p.evaluate(()=>!!document.querySelector('[data-rmzoom="next"]')))
    throw new Error('the roadmap still has month arrows of its own');
  await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));render();});
});
await step('a month with nothing on it says so, rather than drawing an empty grid',async()=>{
  const t=await p.evaluate(()=>{S.range=monthRange(new Date(2027,6,1));render();
    return (document.querySelector('#main .empty')||{}).textContent||'';});
  if(!/Nothing on the roadmap/.test(t))throw new Error('no empty state: "'+t+'"');
  await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));render();});
});

console.log('--- Others is what the city is doing ---');
await step('a marathon is a city event, not one of Mosaic\'s own',async()=>{
  const r=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='LA Marathon');
    return {row:rmRow(e),staff:rmIsStaff(e)};});
  if(r.row!=='other')throw new Error('LA Marathon → '+r.row);
  if(r.staff)throw new Error('a city event is being hidden as staff business');
});
await step('"NYC Marathon" is the city, not the New York campus row',async()=>{
  const row=await p.evaluate(()=>rmRow({title:'NYC Marathon',date:'2027-11-07',type:'cal'}));
  if(row!=='other')throw new Error('NYC Marathon → '+row+'; it must not land in Mosaic\'s NYC work');
});
// The two rows nothing on the calendar maps to automatically: they are filled
// by naming them on calendar@mosaic.org, not from a second list.
// An event naming both MSC and ERM is MSC work (Hannita filed the Jan 31
// Team Night / Commissioning under the MSC lane, 1 Dec). ERM Travel is for
// ERM's own trips.
await step('an event naming MSC and ERM is MSC, not ERM Travel',async()=>{
  const got=await p.evaluate(()=>({
    both:rmRow({title:'Team Night / Commissioning — MSC + ERM?',date:'2027-01-31',type:'cal'}),
    ermOnly:rmRow({title:'ERM Travel: Nashville',date:'2027-01-31',type:'cal'}),
    mscOnly:rmRow({title:'MSC Tour Window (tentative)?',date:'2027-04-21',type:'cal'})}));
  if(got.both!=='msc')throw new Error('MSC + ERM → '+got.both);
  if(got.ermOnly!=='erm')throw new Error('an ERM trip → '+got.ermOnly);
  if(got.mscOnly!=='msc')throw new Error('an MSC entry → '+got.mscOnly);
});
// Focus and Dates were taken out (Hannita, 1 Dec: "remove dates", "remove
// focus as well"). Both were filled only by naming an entry that way and both
// were empty on the real calendar, so they were two blank rows at the top.
await step('Campuses is reachable from a title, and Focus and Dates are gone',async()=>{
  const got=await p.evaluate(()=>({
    chi:rmRow({title:'Chicago Gathering',date:'2027-01-10',type:'cal'}),
    lon:rmRow({title:'London Launch',date:'2027-02-10',type:'cal'}),
    glob:rmRow({title:'Global Leaders Night',date:'2027-02-10',type:'cal'}),
    rows:RM_ROWS.map(r=>r[0])}));
  const want={chi:'campuses',lon:'campuses',glob:'global'};
  for(const k in want)if(got[k]!==want[k])throw new Error(k+' → '+got[k]+', expected '+want[k]);
  if(got.rows.includes('focus')||got.rows.includes('dates'))
    throw new Error('Focus or Dates is still a row: '+got.rows.join(' '));
  // and a title that used to land in them still lands somewhere, not nowhere
  const stray=await p.evaluate(()=>{const keys=RM_ROWS.map(r=>r[0]);
    return [rmRow({title:'Focus: Culture',date:'2027-01-01',type:'cal'}),
            rmRow({title:'Key Dates 2027',date:'2027-01-01',type:'cal'})].filter(x=>!keys.includes(x));});
  if(stray.length)throw new Error('an entry fell out of every row: '+stray.join(' '));
});

console.log('--- click and drag ---');
const colW=()=>p.evaluate(()=>rmColW());
const barOf=async name=>{
  // a short entry is a chip with no text of its own; its name is its aria-label
  const h=await p.evaluateHandle(n=>[...document.querySelectorAll('.rm-ev')]
    .find(x=>(x.getAttribute('aria-label')||'').includes(n)),name);
  const el=h.asElement(); if(!el)throw new Error('no bar for '+name);
  const bx=await el.boundingBox(); if(!bx)throw new Error(name+' is not on screen'); return bx;
};
const dragBy=async(name,days,grip)=>{
  const bx=await barOf(name), w=await colW();
  const x = grip==='end' ? bx.x+bx.width-4 : grip==='start' ? bx.x+4 : bx.x+bx.width/2;
  await p.mouse.move(x,bx.y+bx.height/2);
  await p.mouse.down();
  await p.mouse.move(x+w*days,bx.y+bx.height/2,{steps:8});
  await p.waitForTimeout(80);
  const hint=await p.evaluate(()=>document.getElementById('rmHint').textContent);
  await p.mouse.up();
  await p.waitForTimeout(500);
  return hint;
};
await step('dragging a bar writes the new dates, and says so',async()=>{
  await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));render();});
  calls.length=0;
  const hint=await dragBy('Vision Sunday',3);
  if(!/Move to Jan 14/.test(hint))throw new Error('the hint said "'+hint+'"');
  // TWO calls, not one: Vision Sunday is on the shared calendar and on
  // Erwin's, and each copy is its own Outlook event.
  const c=calls.filter(x=>x.action==='move');
  if(c.length!==2)throw new Error(c.length+' move calls, expected one per copy');
  if(!c.every(x=>x.date==='2027-01-14'&&x.end==='2027-01-14'))throw new Error(JSON.stringify(c));
  if(new Set(c.map(x=>x.cal)).size!==2)throw new Error('both writes went to the same calendar: '+JSON.stringify(c.map(x=>x.cal)));
  const now=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='Vision Sunday');return e.date;});
  if(now!=='2027-01-14')throw new Error('on screen it reads '+now);
  const toast=await p.evaluate(()=>(document.getElementById('calToast')||{}).textContent||'');
  if(!/saved to Outlook/.test(toast))throw new Error('no confirmation: "'+toast+'"');
});
await step('a drag moves EVERY copy of the event, not just the bar\'s lead',async()=>{
  const both=await p.evaluate(()=>EVENTS.filter(e=>e.title==='Vision Sunday').map(e=>e.date));
  if(both.length!==2)throw new Error('the fixture no longer has two copies');
  if(both[0]!==both[1])throw new Error('the copies are on different dates: '+both.join(' vs '));
  const n=await p.evaluate(()=>[...document.querySelectorAll('.rm-ev')].filter(x=>/Vision Sunday/.test(x.getAttribute('aria-label')||'')).length);
  if(n!==1)throw new Error('one event drew as '+n+' bars after the move');
});
// The preview is the only thing anybody looks at while dragging, so it has to
// show the duration that will be saved.
await step('a resize preview grows and shrinks with the dates it will save',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  const bar=await barOf('21 Days of Prayer'), w=await colW();
  await p.mouse.move(bar.x+bar.width-4,bar.y+bar.height/2);
  await p.mouse.down();
  await p.mouse.move(bar.x+bar.width-4+w*2,bar.y+bar.height/2,{steps:8});
  await p.waitForTimeout(120);
  const wider=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('.rm-ev')].find(x=>/21 Days/.test(x.getAttribute('aria-label')||''));
    return b.getBoundingClientRect().width;});
  if(wider<=bar.width+4)throw new Error('the bar did not grow: '+Math.round(bar.width)+' → '+Math.round(wider));
  // and back the other way
  await p.mouse.move(bar.x+bar.width-4-w*2,bar.y+bar.height/2,{steps:8});
  await p.waitForTimeout(120);
  const narrower=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('.rm-ev')].find(x=>/21 Days/.test(x.getAttribute('aria-label')||''));
    return b.getBoundingClientRect().width;});
  if(narrower>=bar.width-4)throw new Error('the bar did not shrink: '+Math.round(bar.width)+' → '+Math.round(narrower));
  // back where it started, so this check leaves the dates exactly as it found
  // them and the step after it is not testing this one's leftovers
  await p.mouse.move(bar.x+bar.width-4,bar.y+bar.height/2,{steps:8});
  await p.waitForTimeout(120);
  await p.mouse.up(); await p.waitForTimeout(500);
});
await step('dragging an end changes the length, not the start',async()=>{
  calls.length=0;
  await dragBy('21 Days of Prayer',2,'end');
  const c=calls.filter(x=>x.action==='move').pop();
  if(!c)throw new Error('nothing was written');
  if(c.date!=='2027-01-05')throw new Error('the start moved too: '+c.date);
  if(c.end!=='2027-01-27')throw new Error('the end went to '+c.end+', expected 2027-01-27');
});
await step('a drag that moved nothing is a click, and opens the card',async()=>{
  const bx=await barOf('NYC Launch');
  await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);
  await p.mouse.down(); await p.mouse.up();
  await p.waitForTimeout(400);
  if(!await p.evaluate(()=>!!document.querySelector('.cardWrap.open')))throw new Error('the card did not open');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
});
await step('a drag that DID move does not also open the card',async()=>{
  await dragBy('Eric Johnson',2);
  if(await p.evaluate(()=>!!document.querySelector('.cardWrap.open')))throw new Error('a drag opened the card');
});
// The flag that stops a drag opening the card has to clear itself: a mouse
// drag often produces no click at all, and a flag left set swallows the next
// real one.
await step('and the click after that still works',async()=>{
  const bx=await barOf('Eric Johnson');
  await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);
  await p.mouse.down(); await p.mouse.up();
  await p.waitForTimeout(400);
  if(!await p.evaluate(()=>!!document.querySelector('.cardWrap.open')))throw new Error('the click after a drag was swallowed');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
});
await step('a write that fails puts the bar back and says it did not move',async()=>{
  await p.evaluate(()=>{EVENTS.find(e=>e.title==='MSC Brazil show').graphId='fail';render();});
  const was=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='MSC Brazil show');return e.date+'|'+e.dateEnd;});
  await dragBy('MSC Brazil',-3);
  const now=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='MSC Brazil show');return e.date+'|'+e.dateEnd;});
  if(now!==was)throw new Error('a failed write left it at '+now+', not '+was);
  const t=await p.evaluate(()=>{const x=document.getElementById('calToast');return x.className+'|'+x.textContent;});
  if(!/bad/.test(t))throw new Error('a failed write did not read as a failure: '+t);
  if(/saved/i.test(t))throw new Error('it claimed a save that did not happen: '+t);
  await p.evaluate(()=>{EVENTS.find(e=>e.title==='MSC Brazil show').graphId='f';});
});
await step('a repeating event cannot be dragged at all',async()=>{
  const r=await p.evaluate(()=>{
    const e=EVENTS.find(x=>x.title==='Weekly Prayer');
    const btn=[...document.querySelectorAll('.rm-ev')].find(x=>(x.getAttribute('aria-label')||'').includes('Weekly Prayer'));
    return {can:rmCanDrag(e),cls:btn?btn.className:'(not drawn)'};});
  if(r.can)throw new Error('a repeating event is draggable — moving the series moves every date');
  if(/can-drag/.test(r.cls))throw new Error('it is still marked grabbable: '+r.cls);
});

console.log('--- the left side is colour-coded ---');
await step('every row carries its own colour, and none of them share one',async()=>{
  const r=await p.evaluate(()=>[...document.querySelectorAll('.rm-rowname')]
    .map(x=>({label:x.textContent.trim(),hue:x.style.getPropertyValue('--rowhue'),
               ink:x.style.getPropertyValue('--rowink'),bg:getComputedStyle(x).backgroundColor})));
  // ten since Meeting Rhythms joined them on 2 Dec
  if(r.length!==10)throw new Error(r.length+' rows, expected ten');
  if(r.some(x=>!x.hue))throw new Error('a row has no colour: '+JSON.stringify(r));
  if(r.some(x=>!x.ink))throw new Error('a row has no ink chosen for its fill');
  const hues=new Set(r.map(x=>x.hue.trim().toLowerCase()));
  if(hues.size!==10)throw new Error('rows share colours: '+[...hues].join(' '));
});
// FILLED with the category colour (Hannita, 1 Dec), with ink picked for it.
await step('every row name is filled, and its text can be read on the fill',async()=>{
  const bad=await p.evaluate(()=>{
    const lum=c=>{const m=c.match(/\d+/g).slice(0,3).map(n=>{const v=n/255;
      return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});
      return .2126*m[0]+.7152*m[1]+.0722*m[2];};
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    return [...document.querySelectorAll('.rm-rowname')].map(x=>{
      const c=getComputedStyle(x);
      return {label:x.textContent.trim(),bg:c.backgroundColor,r:ratio(c.color,c.backgroundColor)};
    }).filter(x=>/rgba\(0, 0, 0, 0\)/.test(x.bg)||x.r<4.5);
  });
  if(bad.length)throw new Error('unreadable or unfilled: '+JSON.stringify(bad));
});

console.log('--- somebody who may look but not change ---');
{
  const q=await open({canEdit:false});
  await q.evaluate(()=>{ME.app_access={roadmap:true};S.section='calendar';S.view='roadmap';S.viewPicked=true;S.range=monthRange(new Date(2027,0,1));render();});
  await step('nothing is grabbable when you may not edit the calendar',async()=>{
    const r=await q.evaluate(()=>({can:document.querySelectorAll('.rm-ev.can-drag').length,
      all:document.querySelectorAll('.rm-ev').length}));
    if(r.all===0)throw new Error('nothing drew at all');
    if(r.can!==0)throw new Error(r.can+' bars are still draggable');
  });
  await q.close();
}

console.log('--- Codex, 1 Dec ---');
// P2: the Calendar already merges one event's two copies with mergeCards();
// the roadmap deduped on the exact id, so an event on both calendars drew twice.
await step('an event on two calendars is ONE bar, not two',async()=>{
  await p.evaluate(()=>{ME.app_access={roadmap:true};S.section='calendar';S.view='roadmap';S.viewPicked=true;S.range=monthRange(new Date(2027,0,1));S.rmRow='';render();});
  const n=await p.evaluate(()=>[...document.querySelectorAll('.rm-ev')].filter(x=>/Vision Sunday/.test(x.getAttribute('aria-label')||'')).length);
  if(n!==1)throw new Error(n+' bars for one Vision Sunday');
});
// P2: the hidden count was taken over every event loaded — a ~14-month window —
// while the number beside it counts one month, so January claimed February's.
// The subtitle counts what IS on the roadmap for the period on screen, and
// nothing else — no staff tally, no hidden tally (both toggles are gone).
await step('the count is this period\'s, and counts only what is drawn',async()=>{
  const jan=await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));render();
    return {sub:document.querySelector('.rm-bar .sub').textContent,
            bars:new Set([...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label'))).size};});
  const n=+(jan.sub.match(/·\s*(\d+)\s*on the roadmap/)||[])[1];
  if(!n)throw new Error('January says: '+jan.sub);
  if(n!==jan.bars)throw new Error('it says '+n+' but draws '+jan.bars);
  const feb=await p.evaluate(()=>{S.range=monthRange(new Date(2027,1,1));render();
    return document.querySelector('.rm-bar .sub').textContent;});
  const fn=+(feb.match(/·\s*(\d+)\s*on the roadmap/)||[])[1]||0;
  if(fn>=n)throw new Error('February counted '+fn+' against January\'s '+n+' — it is not period-scoped');
  await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));render();});
});
// P2: approving from the roadmap's card redrew only the Calendar, so the bar
// stayed pending while the card said Approved.
await step('approving from the roadmap redraws the roadmap',async()=>{
  await p.evaluate(()=>{S.section='calendar';S.view='roadmap';S.viewPicked=true;S.range=monthRange(new Date(2027,0,1));render();});
  const btn=await p.evaluateHandle(()=>[...document.querySelectorAll('.rm-ev')].find(x=>/NYC Launch/.test(x.getAttribute('aria-label')||'')));
  await btn.asElement().click();
  await p.waitForTimeout(350);
  const ok=await p.evaluate(async()=>{
    const a=[...document.querySelectorAll('.cardWrap button')].find(b=>/^Approve/.test(b.textContent.trim()));
    if(!a)return 'no Approve button';
    a.click(); return 'clicked';
  });
  if(ok!=='clicked')throw new Error(ok);
  await p.waitForTimeout(800);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const still=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('.rm-ev')].find(x=>/NYC Launch/.test(x.getAttribute('aria-label')||''));
    return b?b.classList.contains('pend'):'gone';});
  if(still===true)throw new Error('the bar still reads as proposed after Outlook confirmed');
});

console.log('--- Codex, second pass ---');
// P1: Sundays are 1.7fr and every other day 1fr, so dividing the pointer's
// whole travel by ONE column width lands on the wrong day the moment a drag
// crosses a Sunday. The first drag test never crossed one.
await step('a drag across a Sunday lands on the day it was dropped on',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  calls.length=0;
  // Eric Johnson sits on Thu Jan 14 by now; drop it on Mon Jan 25, crossing
  // two Sundays (the 17th and the 24th), both of them wider columns.
  const bar=await barOf('Eric Johnson');
  const target=await p.evaluate(()=>{
    const d=[...document.querySelectorAll('.rm-d')].find(x=>x.querySelector('.rm-num').textContent==='25');
    const r=d.getBoundingClientRect(); return {x:r.left+r.width/2};});
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  await p.mouse.move(target.x,bar.y+bar.height/2,{steps:14});
  await p.waitForTimeout(100);
  const hint=await p.evaluate(()=>document.getElementById('rmHint').textContent);
  await p.mouse.up();
  await p.waitForTimeout(600);
  const c=calls.filter(x=>x.action==='move').pop();
  if(!c)throw new Error('nothing was written (hint read "'+hint+'")');
  if(c.date!=='2027-01-25')throw new Error('dropped on the 25th, wrote '+c.date+' (hint said "'+hint+'")');
});

console.log('--- self-review, Codex out of credits ---');
// P1: with several month grids on screen, the date was read off whichever ROW
// OF DAY HEADERS was nearest in Y — so everything below the midpoint between
// January's header and February's (about row 6 of 11) resolved its date off
// FEBRUARY's columns. February packs 28 columns into January's width, so the
// same pixel travel is a different number of days. LA Marathon is the last row
// of eleven, which is exactly where it bit.
await step('a low row reads its date off its OWN month, not the next one',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmZoom=1;S.range=qRange(2027,1);render();});
  calls.length=0;
  const bar=await barOf('LA Marathon');            // the 'other' row, Jan 10
  const target=await p.evaluate(()=>{
    // the 22nd IN JANUARY'S OWN GRID, the first of the three
    const g=document.querySelectorAll('.rm-grid')[0];
    const d=g.querySelector('.rm-d[data-d="2027-01-22"]');
    const r=d.getBoundingClientRect();return {x:r.left+r.width/2};});
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  // purely horizontal: the row it is in must not change the answer
  await p.mouse.move(target.x,bar.y+bar.height/2,{steps:14});
  await p.waitForTimeout(120);
  const hint=await p.evaluate(()=>document.getElementById('rmHint').textContent);
  await p.mouse.up(); await p.waitForTimeout(600);
  const c=calls.filter(x=>x.action==='move').pop();
  if(!c)throw new Error('nothing was written (hint read "'+hint+'")');
  if(c.date!=='2027-01-22')throw new Error('dropped on 22 Jan, wrote '+c.date+' (hint said "'+hint+'")');
  await p.evaluate(()=>{EVENTS.filter(e=>/LA Marathon/.test(e.title))
      .forEach(e=>{e.date='2027-01-10';e.dateEnd='2027-01-10';});
    S.range=monthRange(new Date(2027,0,1));render();});
});
// The hint is the only thing anybody reads while dragging, and it was inside
// the scrolling grid at top:-24px — start-side overflow, clipped, never on
// screen. Asserting textContent could not catch that, so assert the pixel.
await step('the drag hint is actually on screen, not clipped by the grid',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmZoom=1;S.range=monthRange(new Date(2027,0,1));render();});
  const bar=await barOf('Vision Sunday'), w=await colW();
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  await p.mouse.move(bar.x+bar.width/2+w*2,bar.y+bar.height/2,{steps:8});
  await p.waitForTimeout(100);
  const r=await p.evaluate(()=>{
    const h=document.getElementById('rmHint');
    const b=h.getBoundingClientRect();
    const seen=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {text:h.textContent,w:b.width,
      inView:b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth,
      // pointer-events:none means the hit is whatever is UNDER it — what
      // matters is that the hint's box is on screen and has been painted
      painted:getComputedStyle(h).display!=='none'&&b.width>0,under:seen&&seen.tagName};
  });
  await p.mouse.up(); await p.waitForTimeout(400);
  if(!/Move to/.test(r.text))throw new Error('the hint said "'+r.text+'"');
  if(!r.painted)throw new Error('the hint has no box');
  if(!r.inView)throw new Error('the hint is off screen: '+JSON.stringify(r));
});
// And the other half of the same mistake: running off the side of ONE month is
// not running off the end of the period when the months either side are drawn.
// With ONE grid across the period, February is in the middle of the timeline
// rather than its own grid — so the only true edges are the quarter's own
// first and last day, and a point inside February is neither.
await step('only the period\'s own ends are the end of the period',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmZoom=1;S.range=qRange(2027,1);render();});
  const r=await p.evaluate(()=>{
    const g=document.querySelector('.rm-grid'), b=g.getBoundingClientRect();
    const feb=document.querySelector('.rm-d[data-d="2027-02-01"]').getBoundingClientRect();
    const jan=document.querySelector('.rm-d[data-d="2027-01-01"]').getBoundingClientRect();
    const y=b.top+b.height/2;
    return {mid:rmPastEdge(feb.left+feb.width/2,y), midDay:rmDayAt(feb.left+feb.width/2,y),
            before:rmPastEdge(jan.left-40,y)};});
  if(r.mid)throw new Error('a point inside February read as past the end');
  if(r.midDay!=='2027-02-01')throw new Error('1 Feb resolved as '+r.midDay);
  if(!r.before)throw new Error('dragging off the START of the quarter was not an edge');
});

console.log('--- Codex, third pass ---');
// P1: pointercancel ran the same commit path as pointerup, so a drag the
// browser took away — an OS gesture, palm rejection — wrote to Outlook.
// A drag cannot cross into the next month yet. That is a real limit, and the
// test is that it SAYS so rather than the bar silently refusing to move.
await step('dragging past the end of the PERIOD says so, and stays inside it',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  calls.length=0;
  const bar=await barOf('MSC Brazil');
  const wrap=await p.evaluate(()=>document.querySelector('.rm-wrap').getBoundingClientRect().right);
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  await p.mouse.move(wrap+180,bar.y+bar.height/2,{steps:10});
  await p.waitForTimeout(120);
  const hint=await p.evaluate(()=>document.getElementById('rmHint').textContent);
  if(!/widen the time range/.test(hint))throw new Error('the hint said "'+hint+'"');
  await p.mouse.up(); await p.waitForTimeout(500);
  const last=calls.filter(x=>x.action==='move').pop();
  if(last&&!last.date.startsWith('2027-01'))throw new Error('it left the period: '+last.date);
});
// With a wider period the next month's columns are on screen, so a drag CAN
// cross into it — the old wall was the single-month grid, not a rule.
await step('with a quarter showing, a drag crosses into the next month',async()=>{
  await p.evaluate(()=>{S.range=qRange(2027,1);S.rmZoom=1;render();});
  calls.length=0;
  const bar=await barOf('Eric Johnson');
  const target=await p.evaluate(()=>{
    const d=document.querySelector('.rm-d[data-d="2027-02-03"]');
    const r=d.getBoundingClientRect();return {x:r.left+r.width/2,y:r.bottom+40};});
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  // February is its own grid BELOW January's, so crossing into it means
  // dragging down into that grid as well as across — which is exactly what
  // giving every day cell its own date makes possible.
  await p.mouse.move(target.x,target.y,{steps:14});
  await p.waitForTimeout(120);
  await p.mouse.up(); await p.waitForTimeout(600);
  const c=calls.filter(x=>x.action==='move').pop();
  if(!c)throw new Error('nothing was written');
  if(c.date!=='2027-02-03')throw new Error('dropped on 3 Feb, wrote '+c.date);
  // put the fixture back in January so the steps after this one are testing
  // themselves rather than this one's leftovers
  await p.evaluate(()=>{EVENTS.filter(e=>/Eric Johnson/.test(e.title))
      .forEach(e=>{e.date='2027-01-17';e.dateEnd='2027-01-17';});
    S.range=monthRange(new Date(2027,0,1));render();});
});
await step('a cancelled drag writes nothing',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  calls.length=0;
  const was=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='Eric Johnson - Guest speaker');return e.date;});
  const bar=await barOf('Eric Johnson'), w=await colW();
  await p.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
  await p.mouse.down();
  await p.mouse.move(bar.x+bar.width/2+w*3,bar.y+bar.height/2,{steps:8});
  await p.waitForTimeout(80);
  // the browser takes the drag away mid-gesture
  await p.evaluate(()=>document.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true})));
  await p.waitForTimeout(500);
  await p.mouse.up(); await p.waitForTimeout(300);
  const moves=calls.filter(x=>x.action==='move');
  if(moves.length)throw new Error('a cancelled drag wrote '+JSON.stringify(moves));
  const now=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='Eric Johnson - Guest speaker');return e.date;});
  if(now!==was)throw new Error('a cancelled drag moved it on screen: '+was+' → '+now);
});
// P2: a card merging the planning board's copy with Outlook's can only have
// its Outlook half written from here, and moving half splits the card in two.
await step('a card the board also owns can still be dragged',async()=>{
  const r=await p.evaluate(()=>{
    // the planning board's own copy of an event: type 'event', no graphId, so
    // nothing here can write it — the board owns its date
    const a=EVENTS.find(x=>x.title==='Arena Community Call');
    const board={id:'pm:x',graphId:null,type:'event',title:a.title,date:a.date,dateEnd:a.date,
      allDay:true,pending:false,recurring:false,private:false};
    EVENTS.push(board); render();
    const card=rmCards().find(c=>(c.parts||[]).includes(board));
    const out={merged:!!card&&card.parts.length>1,
      can:card?rmCanDrag(card):null,
      cls:card?((document.querySelector('[data-ev="'+card.id+'"]')||{}).className||'(not drawn)'):'(no card)'};
    EVENTS.splice(EVENTS.indexOf(board),1); render();
    return out;
  });
  if(!r.merged)throw new Error('the board copy did not merge with the Outlook one');
  // Hannita, 1 Dec: she needs to drag "basically everything" on the 2027
  // calendar, and a card routinely carries a board copy this cannot write.
  if(!r.can)throw new Error('it is not draggable, which takes the drag off most of the real board');
  if(!/can-drag/.test(r.cls))throw new Error('it is not marked grabbable: '+r.cls);
});
// P2: one copy saved and the other refused left the refused one showing the
// new date, so the page disagreed with Outlook about where it is.
await step('when one copy fails, THAT copy goes back and the other stays',async()=>{
  const r=await p.evaluate(async()=>{
    // a two-copy card where the Erwin half will be refused
    const a=EVENTS.find(x=>x.title==='Vision Sunday'&&x.type!=='erwin'&&x.graphId);
    const b=EVENTS.find(x=>x.type==='erwin'&&x.title==='Vision Sunday');
    if(!a||!b)return {none:true};
    b.graphId='fail';
    const was={a:a.date,b:b.date};
    const card=rmCards().find(c=>(c.parts||[]).includes(a));
    RMDRAG.on=card;RMDRAG.btn=document.querySelector('.rm-ev');RMDRAG.mode='move';
    RMDRAG.shift=2;RMDRAG.moved=true;RMDRAG.d0=1;
    await rmDragEnd();
    return {was,a:a.date,b:b.date};
  });
  if(r.none)throw new Error('the fixture no longer has two copies of Vision Sunday');
  if(r.a===r.was.a)throw new Error('the copy that saved did not move: '+r.a);
  if(r.b!==r.was.b)throw new Error('the copy Outlook refused is showing '+r.b+', not '+r.was.b);
});

console.log('--- the second round (Hannita, 1 Dec afternoon) ---');
// "all the days need to be the same size". Sundays were 1.7fr, which made the
// grid read as a calendar and made a bar's length mean something other than
// how many days it runs.
await step('every day column is the same width, Sundays included',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmZoom=1;
    S.range=monthRange(new Date(2027,0,1));render();});
  const w=await p.evaluate(()=>[...document.querySelectorAll('.rm-d[data-d]')]
    .map(x=>+x.getBoundingClientRect().width.toFixed(1)));
  if(w.length!==31)throw new Error(w.length+' day columns in January');
  const spread=Math.max(...w)-Math.min(...w);
  if(spread>1.5)throw new Error('columns differ by '+spread.toFixed(1)+'px: '+Math.min(...w)+'…'+Math.max(...w));
});
// "soft gray lines vertically" — one per day, so a bar can be read back to a
// column without a calendar's heavy ruling.
await step('the rows carry soft vertical lines, one per day',async()=>{
  const r=await p.evaluate(()=>{
    const b=document.querySelector('.rm-rowbody'), g=document.querySelector('.rm-grid');
    const st=getComputedStyle(b);
    return {img:st.backgroundImage,size:st.backgroundSize,days:g.style.getPropertyValue('--days').trim()};});
  if(!/gradient/.test(r.img))throw new Error('no gridlines are drawn: '+r.img);
  if(r.days!=='31')throw new Error('--days is "'+r.days+'", so the lines would not land on the days');
});
// "Roadmap does not need the birthday / also road map does not need ptos" —
// and an anniversary in a NAMED row was the one kind that still showed.
/* Hannita asked on 1 Dec for birthdays and PTO to go ("Roadmap does not need
   the birthday... also road map does not need ptos"), and later the SAME DAY
   named five that must stay: Erwin's, Kim's, Mariah's and Aaron's birthdays
   and the Erwin & Kim anniversary. So "Erwin & Kim's Anniversary (1984)" —
   which this test used to assert WAS staff noise — is now the one anniversary
   that is not. Everybody else's is unchanged, which is what the rest asserts. */
await step('birthdays and PTO never show, apart from the five that were named',async()=>{
  const r=await p.evaluate(()=>{
    const seen=[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||'');
    return {seen,anniv:rmIsStaff({title:"Erwin & Kim's Anniversary (1984)",date:'2027-01-06',type:'erwin',cal:'erwin'}),
            other:rmIsStaff({title:"Mariah's wedding anniversary - 2016",date:'2027-01-06',type:'erwin',cal:'erwin'}),
            bday:rmIsStaff({title:"Maria's Birthday",date:'2027-01-06',type:'cal'}),
            pto:rmIsStaff({title:'Andres F PTO',date:'2027-01-06',type:'cal'})};});
  if(r.anniv)throw new Error('the Erwin & Kim anniversary was hidden — she asked for it to stay');
  if(!r.other)throw new Error('an anniversary nobody named is not treated as staff business');
  if(!r.bday||!r.pto)throw new Error('a birthday or PTO is not treated as staff business');
  const drawn=r.seen.filter(t=>/Birthday|Anniversary|PTO/i.test(t)
    &&!/(erwin|erm|kim|mariah|aaron)/i.test(t));
  if(drawn.length)throw new Error('one is still drawn: '+drawn.join(' | '));
});
// "Speakers are not showing" — nothing on the calendar is NAMED after a
// speaker; who is speaking lives in the planning board's own speaker field.
await step('LA Speakers is drawn from the board\'s speaker field',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'pm:sun1',type:'event',title:'Sunday Gathering',date:'2027-01-10',
      dateEnd:'2027-01-10',speaker:'Erwin McManus',campus:'LA',boardId:'b1'});
    render();
    const bars=[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||'');
    return {bars,row:rmRow({rmSpeaker:true,title:'Erwin McManus',date:'2027-01-10'}),
            staff:rmIsStaff({rmSpeaker:true,title:'Erwin McManus',date:'2027-01-10'})};});
  if(r.row!=='speakers')throw new Error('a speaker lands in '+r.row);
  if(r.staff)throw new Error('a speaker is treated as staff noise');
  if(!r.bars.some(t=>/Erwin McManus/.test(t)))throw new Error('the speaker is not drawn: '+r.bars.join(' | '));
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>e.id!=='pm:sun1');render();});
});
// "whatever is in erwin's calendar that is already in mosaic's calendar do not
// duplicate it" — a COPY gets its own uid and rarely the same title.
await step('an Erwin copy of a Mosaic entry is ONE card, not two',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:os',graphId:'os',cal:'mosaic',type:'cal',title:'Only Spirit',
      date:'2027-01-20',dateEnd:'2027-01-20',allDay:true,recurring:false,private:false});
    EVENTS.push({id:'erwin:os2',graphId:'os2',cal:'erwin',type:'erwin',title:'Only Spirit Tour',
      date:'2027-01-20',dateEnd:'2027-01-20',allDay:true,recurring:false,private:false});
    render();
    return [...document.querySelectorAll('.rm-ev')]
      .filter(x=>/Only Spirit/.test(x.getAttribute('aria-label')||'')).length;});
  if(r!==1)throw new Error('one event drew as '+r+' bars');
  // and the guard holds: a short name must not swallow its day
  const short=await p.evaluate(()=>{
    EVENTS.push({id:'cal:n1',graphId:'n1',cal:'mosaic',type:'cal',title:'NYC',
      date:'2027-01-21',dateEnd:'2027-01-21',allDay:true});
    EVENTS.push({id:'erwin:n2',graphId:'n2',cal:'erwin',type:'erwin',title:'NYC Leaders Dinner',
      date:'2027-01-21',dateEnd:'2027-01-21',allDay:true});
    render();
    return [...document.querySelectorAll('.rm-ev')]
      .filter(x=>/NYC/.test(x.getAttribute('aria-label')||'')).length;});
  if(short<2)throw new Error('a three-letter name swallowed a different event');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!['cal:os','erwin:os2','cal:n1','erwin:n2'].includes(e.id));render();});
});
// "have a hide from the roadmap option" — by NAME, because "Sunday Gathering"
// is thirteen entries in a quarter.
await step('hiding by name takes every date of it off, and nothing else',async()=>{
  // three entries sharing one name, as the weekly Sunday Gathering does
  await p.evaluate(()=>{window.__rmHidden=[];RM_HIDDEN=new Set();
    S.range=monthRange(new Date(2027,0,1));
    [10,17,24].forEach((d,i)=>EVENTS.push({id:'cal:sg'+i,graphId:'sg'+i,cal:'mosaic',type:'cal',
      title:'Sunday Gathering',date:'2027-01-'+d,dateEnd:'2027-01-'+d,allDay:true}));
    render();});
  const before=await p.evaluate(()=>[...document.querySelectorAll('.rm-ev')]
    .filter(x=>/Sunday Gathering/.test(x.getAttribute('aria-label')||'')).length);
  if(before<3)throw new Error('the fixture has only '+before+' to hide');
  const after=await p.evaluate(async()=>{
    const card=EVENTS.find(e=>/^Sunday Gathering$/.test(e.title||''));
    const r=await setRoadmapHidden(card,true); render();
    return {ok:r.ok,bars:[...document.querySelectorAll('.rm-ev')]
      .filter(x=>/Sunday Gathering/.test(x.getAttribute('aria-label')||'')).length,
      sub:document.querySelector('.rm-bar .sub').textContent,
      others:document.querySelectorAll('.rm-ev').length};});
  if(!after.ok)throw new Error('the write was refused');
  if(after.bars)throw new Error(after.bars+' are still drawn');
  // HIDDEN MEANS HIDDEN: no count, and nothing offers to show them again.
  if(/hidden/i.test(after.sub))throw new Error('the subtitle still counts them: '+after.sub);
  if(await p.evaluate(()=>!!document.querySelector('[data-rmzoom="hidden"]')))
    throw new Error('Show hidden is still offered');
  await p.evaluate(async()=>{
    const card=EVENTS.find(e=>/^Sunday Gathering$/.test(e.title||''));
    await setRoadmapHidden(card,false);
    EVENTS=EVENTS.filter(e=>!/^cal:sg/.test(e.id)); render();});
});
// NOTHING SAYS IT WORKED BEFORE THE DATABASE DOES.
await step('a refused hide changes nothing and says so',async()=>{
  const r=await p.evaluate(async()=>{
    window.__rmHideFail=true;
    const card=EVENTS.find(e=>/Arena Call/.test(e.title||''));
    const was=card&&card.title;
    const res=await setRoadmapHidden(card,true);
    window.__rmHideFail=false;
    render();
    return {ok:res.ok,hidden:RM_HIDDEN.size,
      bars:[...document.querySelectorAll('.rm-ev')]
        .filter(x=>/Arena Call/.test(x.getAttribute('aria-label')||'')).length};});
  if(r.ok)throw new Error('a refused write reported success');
  if(r.hidden)throw new Error('it hid something locally anyway');
  if(!r.bars)throw new Error('the bar went even though the write failed');
});
// "add fullscreen view button instead"
await step('full screen fills the window, and Escape leaves it',async()=>{
  const on=await p.evaluate(()=>{rmFullScreen(true);
    return {cls:document.body.classList.contains('rm-full'),state:S.rmFull,
      label:[...document.querySelectorAll('[data-rmzoom="full"]')].map(b=>b.textContent)[0]};});
  if(!on.cls||!on.state)throw new Error('full screen did not turn on');
  if(!/Exit/.test(on.label||''))throw new Error('the button still offers to enter: '+on.label);
  const off=await p.evaluate(()=>{rmFullScreen(false);
    return {cls:document.body.classList.contains('rm-full'),state:S.rmFull,
      label:[...document.querySelectorAll('[data-rmzoom="full"]')].map(b=>b.textContent)[0]};});
  if(off.cls||off.state)throw new Error('it did not come back out');
  if(!/Full screen/.test(off.label||''))throw new Error('the button reads "'+off.label+'"');
});

console.log('--- self-review, Codex out of credits (round two) ---');
// 🐛 P1: the loose cross-calendar title rule ran inside mergeCards(), which is
// what Month, List and evOn() use — so it could HIDE a real event from the
// Calendar. A rule about what gets included must not reach past the view it
// was asked for.
await step('the loose title rule is the roadmap\'s alone, not the Calendar\'s',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:la1',graphId:'la1',cal:'mosaic',type:'cal',title:'Leadership Advance',
      date:'2027-01-19',dateEnd:'2027-01-19',allDay:true});
    EVENTS.push({id:'erwin:la2',graphId:'la2',cal:'erwin',type:'erwin',title:'Leadership Advance Prep Call',
      date:'2027-01-19',dateEnd:'2027-01-19',allDay:true});
    const mine=c=>/Leadership Advance/.test(c.title||'')&&c.date==='2027-01-19';
    const onDay=evOn(new Date(2027,0,19)).filter(mine);
    const onRoad=rmCards().filter(mine);
    return {cal:onDay.length,road:onRoad.length};});
  if(r.cal!==2)throw new Error('the Calendar folded them into '+r.cal+' — the Prep Call is gone from Month and List');
  if(r.road!==1)throw new Error('the roadmap drew '+r.road+', so the merge is not applied where it was asked for');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!['cal:la1','erwin:la2'].includes(e.id));render();});
});
// 🐛 P1: .rm-corner-top carries BOTH classes, so the shared top:28px pushed the
// empty black cell down over the period label and covered it at z-index 6.
await step('the period label in the corner is not covered by the band\'s corner',async()=>{
  await p.evaluate(()=>{S.range=qRange(2027,1);render();});
  const r=await p.evaluate(()=>{
    const c=[...document.querySelectorAll('.rm-corner')].find(x=>!x.classList.contains('rm-corner-top'));
    const b=c.getBoundingClientRect();
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {text:c.textContent.trim(),covered:hit!==c&&!c.contains(hit)};});
  if(!/Q1 2027/.test(r.text))throw new Error('the corner reads "'+r.text+'"');
  if(r.covered)throw new Error('something is drawn over the period label');
});
// 🐛 a speaker bar was inert — a 'spk:' id is not in EVENTS, so openCard()
// bailed on its first line and clicking did nothing at all.
await step('clicking a speaker opens the gathering it was read from',async()=>{
  await p.evaluate(()=>{S.range=monthRange(new Date(2027,0,1));
    EVENTS.push({id:'pm:sun9',type:'event',title:'Sunday Gathering',date:'2027-01-10',
      dateEnd:'2027-01-10',speaker:'Erwin McManus',campus:'LA',boardId:'b9'});
    render();});
  const id=await p.evaluate(()=>{
    const b=[...document.querySelectorAll('.rm-ev')].find(x=>/Erwin McManus/.test(x.getAttribute('aria-label')||''));
    return b?b.dataset.ev:null;});
  if(!id)throw new Error('the speaker is not drawn');
  const real=await p.evaluate(i=>EVENTS.some(e=>e.id===i),id);
  if(!real)throw new Error('the bar points at '+id+', which is not an event — the click would do nothing');
  const bx=await barOf('Erwin McManus');
  await p.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);
  await p.waitForTimeout(300);
  if(!await p.evaluate(()=>!!document.querySelector('.cardWrap.open')))throw new Error('no card opened');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>e.id!=='pm:sun9');render();});
});
/* "Last time Carlos spoke was on XYZ ... in the last 4 months, he has spoken
   X amount of times" (Hannita, 2 Dec). The counts are of DAYS: Dana has five
   past rows across three days, and a card that said "spoken 5 times" would be
   wrong by the width of a Sunday's service times. */
await step('a card with a speaker says when they last spoke, counting days',async()=>{
  const r=await p.evaluate(([d20,d40,d200])=>{
    const h=speakerHistory('Dana Ruiz',null);
    return {loaded:SPK_LOADED,h,
            // the second name in "Dana Ruiz & Sam Castillo" counts too
            sam:speakerHistory('Sam Castillo',null),
            // accents and case are not identity
            accent:!!speakerHistory('Erwin Mcmanus',null),
            // one word is not a name; "varios" is not a person
            varios:speakerHistory('varios',null),
            one:speakerHistory('Dana',null),
            // a card may not count ITSELF as a past appearance
            own:speakerHistory('Dana Ruiz',d20),
            seen:{d20,d40,d200}};
  },[D20,D40,D200]);
  if(!r.loaded)throw new Error('the services read never landed');
  if(!r.h)throw new Error('no history for a speaker who has five rows');
  if(r.h.recent!==2)throw new Error('the last four months count '+r.h.recent+' — three rows on one day were counted separately, or the older one was folded in');
  if(r.h.total!==3)throw new Error('the eighteen-month count is '+r.h.total+', expected 3 days (a future row must not count)');
  if(r.h.last!==r.seen.d20)throw new Error('last spoke reads '+r.h.last+', expected '+r.seen.d20);
  if(!r.sam||r.sam.total!==1)throw new Error('the second name in a joint entry was dropped');
  if(!r.accent)throw new Error('"Erwin Mcmanus" did not reach "Erwin McManus"');
  if(r.varios)throw new Error('"varios" was treated as a person');
  if(r.one)throw new Error('a single word was treated as a name');
  if(!r.own||r.own.last!==r.seen.d40||r.own.recent!==1)
    throw new Error('the card counted its own date as a past appearance');
});
await step('the speaking history is on the card, and names its scope',async()=>{
  const r=await p.evaluate(d20=>{
    EVENTS.push({id:'pm:spksun',type:'event',title:'Sunday Gathering',date:d20,dateEnd:d20,
      speaker:'Dana Ruiz',campus:'LA',boardId:'bspk'});
    render(); openCard('pm:spksun');
    const t=(document.querySelector('#cardWrap')||{}).textContent||'';
    return {has:/SPEAKING HISTORY/.test(t),
            four:/In the last 4 months/.test(t),
            times:/In the last 4 months1 time(?!s)/.test(t),
            scope:/A day counts once/.test(t)&&/Mosaic Metrics/.test(t),
            snip:t.slice(t.indexOf('SPEAKING HISTORY'),t.indexOf('SPEAKING HISTORY')+200)};
  },D20).finally(()=>p.evaluate(()=>{closeCard&&closeCard();EVENTS=EVENTS.filter(e=>e.id!=='pm:spksun');render();}));
  if(!r.has)throw new Error('no speaking history on a card with a speaker');
  if(!r.four)throw new Error('the four-month line is missing');
  if(!r.times)throw new Error('the card did not exclude its own date — expected "1 time" in the last four months: '+r.snip);
  if(!r.scope)throw new Error('the panel does not say where the figures come from');
});
await step('a name Metrics has never recorded adds nothing',async()=>{
  const has=await p.evaluate(()=>{
    EVENTS.push({id:'pm:nospk',type:'event',title:'Sunday Gathering',date:'2027-01-10',dateEnd:'2027-01-10',
      speaker:'Nobody Here',campus:'LA',boardId:'bns'});
    render(); openCard('pm:nospk');
    const t=(document.querySelector('#cardWrap')||{}).textContent||'';
    return /SPEAKING HISTORY/.test(t);})
    .finally(()=>p.evaluate(()=>{closeCard&&closeCard();EVENTS=EVENTS.filter(e=>e.id!=='pm:nospk');render();}));
  if(has)throw new Error('an empty panel reads as "they have never spoken"');
});
// The only way OUT of full screen is the roadmap's own toolbar, so leaving the
// view while full screen left the rail and top bar hidden with no exit.
await step('leaving the roadmap leaves full screen with it',async()=>{
  await p.evaluate(()=>{rmFullScreen(true);});
  if(!await p.evaluate(()=>document.body.classList.contains('rm-full')))throw new Error('full screen did not turn on');
  const after=await p.evaluate(()=>{S.view='month';render();
    return {cls:document.body.classList.contains('rm-full'),state:S.rmFull};});
  if(after.cls||after.state)throw new Error('the page is still full screen on Month, with no way back');
  await p.evaluate(()=>{S.view='roadmap';render();});
});

console.log('--- the third round (Hannita, 1 Dec evening) ---');
// "wherever there was a question mark, we don't need the question mark on this
// roadmap view... when I click on something, it should just have the pending
// tag in the box". The "?" is still how pending is RECORDED.
await step('the roadmap drops the "?", and still knows what is pending',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmHideRows=new Set();
    S.range=monthRange(new Date(2027,0,1));render();});
  const r=await p.evaluate(()=>{
    const names=[...document.querySelectorAll('.rm-ev,.rm-lab')].map(x=>x.getAttribute('aria-label')||x.textContent||'');
    return {q:names.filter(t=>/\?/.test(t)),
      stillPending:isPendingE({title:'Something?',pending:true}),
      rmT:rmT({title:'NYC Launch Sunday?'}),raw:rawT({title:'NYC Launch Sunday?'})};});
  if(r.q.length)throw new Error('a "?" is still drawn: '+r.q.join(' | '));
  if(r.rmT!=='NYC Launch Sunday')throw new Error('rmT gave "'+r.rmT+'"');
  if(r.raw!=='NYC Launch Sunday?')throw new Error('the title itself was changed: "'+r.raw+'"');
  if(!r.stillPending)throw new Error('pending stopped being readable');
});
// "Each Sunday has an LA speaker confirmed. Why don't I see it on here?" —
// because the speaker is in the calendar entry's DESCRIPTION, not on the board.
await step('a speaker written in the description fills LA Speakers',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:spk1',graphId:'spk1',cal:'mosaic',type:'cal',title:'Sunday Gathering LA',
      date:'2027-01-24',dateEnd:'2027-01-24',allDay:true,
      desc:'Sunday. Speaker: Eric Bryant. Source: Mosaic Q1 2027 "Always Jesus".'});
    EVENTS.push({id:'cal:spk2',graphId:'spk2',cal:'mosaic',type:'cal',title:'Sunday Gathering LA 2',
      date:'2027-01-26',dateEnd:'2027-01-26',allDay:true,desc:'Sunday. Speaker: TBD.'});
    render();
    return {bars:[...document.querySelectorAll('.rm-ev,.rm-lab')].map(x=>x.getAttribute('aria-label')||x.textContent||''),
            one:speakerOf({desc:'Sunday. Speaker: Eric Bryant. Source: x'}),
            tbd:speakerOf({desc:'Speaker: TBD'}), none:speakerOf({desc:'no speaker here'}),
            board:speakerOf({speaker:'Erwin McManus'})};});
  if(r.one!=='Eric Bryant')throw new Error('read the description as "'+r.one+'"');
  if(r.tbd)throw new Error('TBD was treated as a speaker: "'+r.tbd+'"');
  if(r.none)throw new Error('invented a speaker from nothing: "'+r.none+'"');
  if(r.board!=='Erwin McManus')throw new Error('the board field stopped working');
  if(!r.bars.some(t=>/Eric Bryant/.test(t)))throw new Error('the speaker is not drawn: '+r.bars.join(' | '));
  if(r.bars.some(t=>/TBD/i.test(t)))throw new Error('a TBD speaker was drawn');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^cal:spk/.test(e.id));render();});
});
// "All of them should be defaulted selected, but then if I want to unselect
// some, I should have the option to do that."
await step('the Roadmap rows filter starts all-on and switches a row off',async()=>{
  const start=await p.evaluate(()=>{S.rmHideRows=new Set();render();
    return {rows:document.querySelectorAll('.rm-rowname').length,
            n:+(document.querySelector('.rm-bar .sub').textContent.match(/·\s*(\d+)\s*on the roadmap/)||[])[1]};});
  if(start.rows!==10)throw new Error(start.rows+' rows drawn, expected ten');
  const off=await p.evaluate(()=>{applyFilterOpt('rmrow:arena');render();
    return {rows:document.querySelectorAll('.rm-rowname').length,
            names:[...document.querySelectorAll('.rm-rowname')].map(x=>x.textContent.trim()),
            arena:[...document.querySelectorAll('.rm-ev')].filter(x=>/Arena/.test(x.getAttribute('aria-label')||'')).length,
            n:+(document.querySelector('.rm-bar .sub').textContent.match(/·\s*(\d+)\s*on the roadmap/)||[])[1],
            struck:!!document.querySelector('.rm-kitem.off')};});
  if(off.rows!==9)throw new Error('switching Arena off left '+off.rows+' rows');
  if(off.names.some(n=>/Arena/i.test(n)))throw new Error('the Arena row is still drawn');
  if(off.arena)throw new Error(off.arena+' Arena bars are still drawn');
  if(!(off.n<start.n))throw new Error('the count did not drop: '+off.n+' of '+start.n);
  if(!off.struck)throw new Error('the colour key does not show it is off');
  await p.evaluate(()=>{applyFilterOpt('rmrow:arena');render();});
});
// "why are there two campus categories in the filter?"
await step('the Filter panel has ONE Campus row',async()=>{
  const labels=await p.evaluate(()=>{S.fpanel=true;render();
    return [...document.querySelectorAll('#fPop [data-frow]')].map(x=>x.textContent.replace(/\s+/g,' ').trim());});
  const campus=labels.filter(t=>t.startsWith('Campus'));
  if(campus.length!==1)throw new Error(campus.length+' Campus rows: '+labels.join(' | '));
  if(!labels.some(t=>/^Roadmap rows/.test(t)))throw new Error('the Roadmap rows filter is missing: '+labels.join(' | '));
  await p.evaluate(()=>{S.fpanel=false;render();});
});

console.log('--- the names are frozen, the month stays (Hannita, 1 Dec) ---');
// "as I'm scrolling to the left, I should not block the Q1 2027. Like that
// should be a frozen row completely." A sticky GRID ITEM can only travel
// inside its own grid area, so the old single grid let the names slide away
// after about a screen's width. The names are their own pane now.
await step('the names and the corner stay put at any scroll',async()=>{
  await p.evaluate(()=>{S.rmRow='';S.rmHideRows=new Set();S.rmZoom=1.3;
    S.range=qRange(2027,1);render();});
  const at=async x=>{await p.evaluate(v=>{document.querySelector('.rm-wrap').scrollLeft=v;},x);
    await p.waitForTimeout(80);
    return p.evaluate(()=>{
      const cor=[...document.querySelectorAll('.rm-corner')].find(c=>!c.classList.contains('rm-corner-top'));
      const nm=document.querySelector('.rm-rowname');
      return {corner:+cor.getBoundingClientRect().left.toFixed(0),
              name:+nm.getBoundingClientRect().left.toFixed(0),
              text:cor.textContent.trim()};});};
  const a=await at(0), b=await at(1500), c=await at(3000);
  if(a.corner!==b.corner||b.corner!==c.corner)
    throw new Error('the corner moved: '+[a.corner,b.corner,c.corner].join(' → '));
  if(a.name!==b.name||b.name!==c.name)
    throw new Error('the row names moved: '+[a.name,b.name,c.name].join(' → '));
  if(!/Q1 2027/.test(c.text))throw new Error('the corner reads "'+c.text+'" after scrolling');
  await p.evaluate(()=>{document.querySelector('.rm-wrap').scrollLeft=0;S.rmZoom=1;render();});
});
// "The month title should still be visible until I actually go into the next
// month." The label sticks to the left of the view, and no further than the
// last day of its own month.
await step('the month name stays until the next month starts',async()=>{
  await p.evaluate(()=>{S.rmZoom=1.3;S.range=qRange(2027,1);render();});
  /* 🐛 VISIBLE MEANS PAST THE FROZEN COLUMN, not merely inside the scroller.
     This used to measure from the scroller's own left edge — but the first
     190px of that scroller is the frozen column, painted on top at z-index 7.
     So a label that had slid underneath the black "2027" corner, which is the
     one place it cannot be read, counted as on screen and the test passed
     while Hannita was looking at a month with no name on it. */
  const seen=async x=>{await p.evaluate(v=>{document.querySelector('.rm-wrap').scrollLeft=v;},x);
    await p.waitForTimeout(80);
    return p.evaluate(()=>{const sc=document.querySelector('.rm-wrap').getBoundingClientRect();
      const frz=document.querySelector('.rm-corner');
      const edge=frz?frz.getBoundingClientRect().right:sc.left;
      return [...document.querySelectorAll('.rm-mcell>span')]
        .map(s=>({t:s.textContent.trim(),l:s.getBoundingClientRect().left}))
        .filter(m=>m.l>=edge-2&&m.l<sc.right).map(m=>m.t);});};
  const mid=await seen(600);
  if(!mid.some(t=>/January/.test(t)))throw new Error('January is gone while still inside January: '+mid.join(', '));
  // and the label is actually the thing on top where it sits
  const onTop=await p.evaluate(()=>{
    const s=[...document.querySelectorAll('.rm-mcell>span')].find(x=>/January/.test(x.textContent));
    if(!s)return 'no January label at all';
    const b=s.getBoundingClientRect();
    const hit=document.elementFromPoint(b.left+4,b.top+b.height/2);
    return hit&&(hit===s||s.contains(hit)||hit.closest('.rm-mcell'))?'':
      'covered by '+(hit?(hit.className||hit.tagName):'nothing');});
  if(onTop)throw new Error('the January label is '+onTop);
  const far=await seen(3000);
  if(!far.length)throw new Error('no month name is on screen at the end of the period');
  await p.evaluate(()=>{document.querySelector('.rm-wrap').scrollLeft=0;S.rmZoom=1;render();});
});
// Both panes have to agree about how tall every row is, or the names drift
// out of line with the lanes they name.
await step('each row is the same height in both panes',async()=>{
  const bad=await p.evaluate(()=>{
    const names=[...document.querySelectorAll('.rm-rowname')];
    const bodies=[...document.querySelectorAll('.rm-rowbody')];
    if(names.length!==bodies.length)return ['counts differ: '+names.length+' vs '+bodies.length];
    return names.map((n,i)=>{
      const a=n.getBoundingClientRect().height, b=bodies[i].getBoundingClientRect().height;
      return Math.abs(a-b)>1?(n.textContent.trim()+': '+a.toFixed(0)+' vs '+b.toFixed(0)):null;
    }).filter(Boolean);});
  if(bad.length)throw new Error('rows out of step — '+bad.join(' | '));
});

console.log('--- one day, one thing (Hannita, 1 Dec) ---');
// "there's 3 dates for MLK, and all of this should be consolidated into one...
// We can't have duplicate things."
await step('three namings of one holiday are ONE card',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.rmHideRows=new Set();S.rmZoom=1;
    S.range=monthRange(new Date(2027,0,1));
    [['h1','MLK Day','mosaic'],['h2','MLK Holiday (Office Closed)','mosaic'],
     ['h3','Martin Luther King Day','erwin']].forEach(([id,title,cal])=>
      EVENTS.push({id:cal+':'+id,graphId:id,cal,type:cal==='erwin'?'erwin':'cal',title,
        date:'2027-01-18',dateEnd:'2027-01-18',allDay:true}));
    render();});
  const r=await p.evaluate(()=>{
    const bars=[...document.querySelectorAll('.rm-ev')]
      .map(x=>x.getAttribute('aria-label')||'')
      .filter(t=>/MLK|Martin Luther/i.test(t));
    const card=rmCards().find(c=>/MLK|Martin Luther/i.test(c.title||''));
    return {bars,parts:card?(card.parts||[]).length:0};});
  if(r.bars.length!==1)throw new Error(r.bars.length+' MLK bars: '+r.bars.join(' | '));
  if(r.parts<3)throw new Error('the card carries '+r.parts+' parts, so it cannot say which calendars');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/:h[123]$/.test(e.id));render();});
});
// "NYC Gathering?" and "NYC?" are one gathering — but the city's marathon is not.
await step('a short name joins the longer one, and the marathon stays out',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:n1',graphId:'n1',cal:'mosaic',type:'cal',title:'NYC?',
      date:'2027-01-26',dateEnd:'2027-01-26',allDay:true,pending:true});
    EVENTS.push({id:'erwin:n2',graphId:'n2',cal:'erwin',type:'erwin',title:'NYC Gathering?',
      date:'2027-01-26',dateEnd:'2027-01-26',allDay:true,pending:true});
    EVENTS.push({id:'erwin:n3',graphId:'n3',cal:'erwin',type:'erwin',title:'NYC Marathon',
      date:'2027-01-26',dateEnd:'2027-01-26',allDay:true});
    render();
    const names=[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||'');
    return {names,
            nyc:rmCards().filter(c=>c.date==='2027-01-26'&&/^NYC/.test(c.title||'')&&!/Marathon/i.test(c.title||'')).length,
            mar:rmCards().filter(c=>c.date==='2027-01-26'&&/Marathon/i.test(c.title||'')).length};});
  if(r.nyc!==1)throw new Error(r.nyc+' NYC gathering cards on 26 Jan, expected one — '+r.names.filter(t=>/NYC/.test(t)).join(' | '));
  if(r.mar!==1)throw new Error('the marathon was folded in');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/:n[123]$/.test(e.id));render();});
});
// "Eric Johnson, he's 2 times as an LA speaker"
await step('a speaker is one entry, not one per record',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:ej',graphId:'ej',cal:'mosaic',type:'cal',title:'Dana Ruiz -Guest speaker',
      date:'2027-01-31',dateEnd:'2027-01-31',allDay:true,desc:'Sunday. Speaker: Dana Ruiz.'});
    render();
    const rows=[...document.querySelectorAll('.rm-rowname')];
    const spk=rows.find(x=>/LA SPEAKERS/i.test(x.textContent));
    const body=spk?spk.parentElement.querySelector('.rm-rowbody'):null;
    return {inRow:body?[...body.querySelectorAll('.rm-ev')]
              .map(x=>x.getAttribute('aria-label')||'')
              .filter(t=>/Dana Ruiz/i.test(t)):['no speakers row'],
            // every record of that person that day is folded into the one
            // entry, so the card can say which calendars carry it
            src:rmCards().filter(c=>/Dana Ruiz/i.test(c.title||''))
              .map(c=>rmRow(c)).sort(),
            parts:(rmCards().find(c=>/Dana Ruiz/i.test(c.title||''))||{}).parts||[]};});
  if(r.inRow.length!==1)throw new Error(r.inRow.length+' Dana Ruiz entries in LA Speakers: '+r.inRow.join(' | '));
  if(r.src.join(',')!=='speakers')throw new Error('rows are '+r.src.join(',')+', expected just speakers');
  if(!r.parts.length)throw new Error('the entry carries no parts, so its card cannot say which calendars');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>e.id!=='cal:ej');render();});
});

/* 🐛 The other half of folding: a speaker bar carries the GATHERING's id in
   data-ev, and the gathering is folded out of rmCards(), so the drag's lookup
   missed and fell through to EVENTS.find — a lead copy with no `parts`.
   Dragging "Dana Ruiz" would have moved the Sunday Gathering, and moved only
   one of its two calendar copies while reporting a clean save. A speaker is
   the board's field; it is not draggable here at all. */
await step('a speaker entry cannot be dragged, and does not look like it can',async()=>{
  const r=await p.evaluate(()=>{
    CAL_RIGHTS.can_edit=true;
    // NOT "Sunday Gathering": that name is on the seeded hidden list, so its
    // bar is never drawn and the two-bars-share-an-id premise cannot be seen
    EVENTS.push({id:'cal:dr1',graphId:'dr1',cal:'mosaic',type:'cal',title:'LA Gathering',
      date:'2027-01-24',dateEnd:'2027-01-24',allDay:true,desc:'Speaker: Dana Ruiz.'});
    EVENTS.push({id:'cal:dr2',graphId:'dr2',cal:'erwin',type:'cal',title:'LA Gathering',
      date:'2027-01-24',dateEnd:'2027-01-24',allDay:true});
    render();
    const cards=rmCards();
    const spk=cards.find(c=>c.rmSpeaker&&/Dana Ruiz/i.test(c.title||''));
    if(!spk)return {err:'no speaker entry was built'};
    // the GATHERING's own bar: explicitly not the derived one, since LA
    // Speakers is the first row and would otherwise be found first
    const bar=[...document.querySelectorAll('.rm-ev:not([data-spk])')]
      .find(b=>b.dataset.ev===(spk.evId||spk.id));
    // the speaker bar and the gathering's own bar share a data-ev, so the
    // bar itself has to say which it is, or the drag cannot tell them apart
    const spkBar=[...document.querySelectorAll('.rm-ev[data-spk]')]
      .find(b=>/Dana Ruiz/i.test(b.getAttribute('aria-label')||''));
    RMDRAG.on=null;
    if(spkBar)rmDragStart({clientX:0,clientY:0,preventDefault(){},pointerId:1},spkBar);
    return {canDrag:rmCanDrag(spk),
      marked:!!spkBar,
      startedADrag:!!RMDRAG.on,
      sharesId:!!(bar&&spkBar&&bar!==spkBar&&bar.dataset.ev===spkBar.dataset.ev),
      barGrabs:spkBar?spkBar.classList.contains('can-drag'):null};});
  if(r.err)throw new Error(r.err);
  if(!r.marked)throw new Error('the speaker bar is not marked, so nothing can tell it from its gathering');
  // the PREMISE of the defect: the two bars share a data-ev. Left unasserted,
  // this test would keep passing while testing nothing if that ever changed.
  if(!r.sharesId)throw new Error('the speaker bar no longer shares its gathering’s data-ev — this test is checking nothing');
  if(r.canDrag)throw new Error('the speaker entry is draggable — dragging it would move the gathering');
  if(r.startedADrag)throw new Error('a drag began on the speaker bar; it would have moved the gathering');
  if(r.barGrabs)throw new Error('the bar still shows a drag cursor it will not honour');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^cal:dr/.test(e.id));render();});
});

console.log('--- nothing says pending, but the filter still works ---');
// Hannita, 1 Dec: "we don't need anything to say pending because everything is
// pending". The MARKS go; the Calendar's own Everything / Still pending /
// Approved filter stays, because that is a question somebody asks rather than
// a label on every bar.
await step('no bar, tag or key entry mentions pending',async()=>{
  await p.evaluate(()=>{S.state='all';S.rmRow='';S.range=monthRange(new Date(2027,0,1));render();});
  const r=await p.evaluate(()=>({
    pend:document.querySelectorAll('.rm-ev.pend').length,
    tags:[...document.querySelectorAll('.rm-tag')].filter(t=>/PENDING/i.test(t.textContent)).length,
    swatches:[...document.querySelectorAll('.rm-key .rm-kitem i')].length,
    key:document.querySelector('.rm-key').textContent}));
  if(r.pend)throw new Error(r.pend+' bars are still drawn as pending');
  if(r.tags)throw new Error(r.tags+' PENDING tags are still on screen');
  if(/PENDING|not settled/i.test(r.key))throw new Error('the colour key still talks about pending');
  if(r.swatches!==10)throw new Error(r.swatches+' colour swatches, expected the ten categories');
});
await step('the subtitle no longer counts what is pending',async()=>{
  const sub=await p.evaluate(()=>document.querySelector('.rm-bar .sub').textContent);
  if(/still pending/.test(sub))throw new Error('the subtitle still counts it: '+sub);
  if(!/on the roadmap/.test(sub))throw new Error('the subtitle says "'+sub+'"');
});
await step('"Still pending" still narrows the roadmap to the undecided',async()=>{
  const all=await p.evaluate(()=>{S.state='all';render();return document.querySelectorAll('.rm-ev').length;});
  const pend=await p.evaluate(()=>{S.state='pending';render();
    return {n:document.querySelectorAll('.rm-ev').length,
      sub:document.querySelector('.rm-bar .sub').textContent};});
  if(pend.n===0)throw new Error('nothing is pending in the fixture');
  if(pend.n>=all)throw new Error('the filter did not narrow anything: '+pend.n+' of '+all);
  if(!/still pending/.test(pend.sub))throw new Error('the subtitle does not say what is shown: '+pend.sub);
  const appr=await p.evaluate(()=>{S.state='approved';render();return document.querySelectorAll('.rm-ev').length;});
  if(appr===0||appr>=all)throw new Error('Approved showed '+appr+' of '+all);
  await p.evaluate(()=>{S.state='all';render();});
});
await step('clicking a colour key entry filters to that row',async()=>{
  const r=await p.evaluate(()=>{
    const k=[...document.querySelectorAll('.rm-key .rm-kitem')].find(x=>/Arena/.test(x.textContent));
    k.click(); return {row:S.rmRow,n:document.querySelectorAll('.rm-ev').length};});
  if(r.row!=='arena')throw new Error('the key did not filter: '+r.row);
  if(r.n!==2)throw new Error(r.n+' bars for Arena');
  await p.evaluate(()=>{S.rmRow='';render();});
});

/* Hannita, 1 Dec: "when I select one, it looks so weird... everything else
   just is like maybe not highlighted or something". The selected row used to
   get a 3px inset ring in its own ink — a white rectangle inside MOSAIC MSC's
   purple one. The selection is said by what RECEDES now, so the test asserts
   the ring is gone and that the others are actually dimmed. */
await step('picking a row dims the others and does not box the one picked',async()=>{
  const r=await p.evaluate(()=>{
    S.rmRow='arena'; render();
    const rows=[...document.querySelectorAll('.rm-grid .rm-row:not(.rm-head)')];
    const on=rows.find(x=>x.querySelector('.rm-rowname.on'));
    const off=rows.find(x=>x!==on&&x.querySelector('.rm-rowname'));
    return {
      total:rows.length,
      haveOn:!!on,
      onDim:on?on.classList.contains('rm-dim'):null,
      offDim:off?off.classList.contains('rm-dim'):null,
      onShadow:on?getComputedStyle(on.querySelector('.rm-rowname')).boxShadow:'',
      onOpacity:on?getComputedStyle(on.querySelector('.rm-rowname')).opacity:'',
      offOpacity:off?getComputedStyle(off.querySelector('.rm-rowname')).opacity:''};});
  if(!r.haveOn)throw new Error('no row was marked as chosen out of '+r.total);
  if(r.onDim)throw new Error('the chosen row dimmed itself');
  if(!r.offDim)throw new Error('the other rows were not dimmed');
  if(r.onShadow&&r.onShadow!=='none')
    throw new Error('the chosen row still draws a ring: '+r.onShadow);
  if(Number(r.onOpacity)!==1)throw new Error('the chosen row is not at full strength: '+r.onOpacity);
  if(Number(r.offOpacity)>=0.6)throw new Error('the others are barely dimmed: '+r.offOpacity);
});

/* "if I click back on the Q1 2027, it will show me all of them" — the frozen
   corner the category names sit under is the way back to everything. */
await step('clicking the period corner shows every category again',async()=>{
  const r=await p.evaluate(()=>{
    S.rmRow='arena'; render();
    const narrowed=document.querySelectorAll('.rm-ev').length;
    const corner=[...document.querySelectorAll('.rm-corner')]
      .find(c=>c.dataset.rmrow!==undefined&&c.textContent.trim());
    if(!corner)return {err:'the period corner is not clickable'};
    const lit=corner.classList.contains('rm-corner-on');
    corner.click();
    return {narrowed,lit,row:S.rmRow,
      all:document.querySelectorAll('.rm-ev').length,
      stillLit:document.querySelector('.rm-corner-on')!==null,
      dimmed:document.querySelectorAll('.rm-row.rm-dim').length};});
  if(r.err)throw new Error(r.err);
  if(!r.lit)throw new Error('the corner gave no sign it would do anything');
  if(r.row!=='')throw new Error('the corner did not clear the row: '+r.row);
  if(r.all<=r.narrowed)throw new Error('it showed '+r.all+', no more than the '+r.narrowed+' it was narrowed to');
  if(r.stillLit)throw new Error('the corner still looks clickable with nothing to clear');
  if(r.dimmed)throw new Error(r.dimmed+' rows are still dimmed with no row chosen');
});

/* The bleed Hannita reported twice, in two browsers: "The left main column is
   not freezing. It's getting bleed." Every frozen cell has to be the SAME
   width, and the dates have to start where it ends — a row name wider than
   the corner overlaps the first day column and puts every bar off its day. */
await step('every frozen cell is one width, and the days start where it ends',async()=>{
  const r=await p.evaluate(()=>{
    S.rmRow=''; render();
    const box=el=>{const b=el.getBoundingClientRect();return {l:Math.round(b.left),w:Math.round(b.width),r:Math.round(b.right)};};
    const frz=[...document.querySelectorAll('.rm-frz')].map(box);
    const days=document.querySelector('.rm-days');
    const first=document.querySelector('.rm-days .rm-d');
    return {frz,days:days?box(days):null,first:first?box(first):null};});
  if(!r.frz.length)throw new Error('no frozen cells were drawn');
  const widths=[...new Set(r.frz.map(f=>f.w))];
  if(widths.length>1)throw new Error('the frozen cells are '+widths.join('/')+'px wide — they must match');
  const edges=[...new Set(r.frz.map(f=>f.r))];
  if(edges.length>1)throw new Error('the frozen cells end at '+edges.join('/')+' — one bleeds past the others');
  if(r.first&&r.first.l<edges[0]-1)
    throw new Error('the first day starts at '+r.first.l+', inside the frozen column ending at '+edges[0]);
});

/* 🐛 THE BLEED, AND WHY FOUR ROUNDS OF MEASURING MISSED IT. Every width was
   already correct — the frozen column really was 190px and the days really
   did start at its edge. What was wrong was the PAINT ORDER: .rm-corner was
   declared three times with three z-indexes, the last (3) won, and .rm-days
   sat at 4, so scrolling right slid the day headers over the top of the
   frozen corner. Geometry cannot see that. So this asks the browser the
   question a person asks with their eyes: after scrolling, WHAT IS ON TOP
   at this point? (Hannita, 1 Dec: "When I scroll to the left, it's bleeding
   into the left. And it cannot do that at the top.") */
await step('scrolled right, nothing paints over the frozen column',async()=>{
  const r=await p.evaluate(async()=>{
    // zoom in so the quarter is wider than the window and there is something
    // to scroll — which is the state she is in when it bleeds
    S.rmRow=''; S.rmZoom=2.5; render();
    const w=document.querySelector('.rm-wrap');
    if(!w)return {err:'no roadmap scroller'};
    w.scrollLeft=600;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const hit=el=>{const b=el.getBoundingClientRect();
      const t=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
      return t?(t.closest('.rm-frz')?'frozen':(t.className||t.tagName)+''):'nothing';};
    const corner=[...document.querySelectorAll('.rm-corner')].find(c=>c.textContent.trim());
    const top=document.querySelector('.rm-corner-top');
    const name=document.querySelector('.rm-rowname');
    return {scrolled:w.scrollLeft,
      corner:corner?hit(corner):'missing',
      top:top?hit(top):'missing',
      name:name?hit(name):'missing'};});
  if(r.err)throw new Error(r.err);
  if(!r.scrolled)throw new Error('the roadmap did not scroll, so this proves nothing');
  ['corner','top','name'].forEach(k=>{
    if(r[k]!=='frozen')
      throw new Error('scrolled right, the '+k+' has "'+r[k]+'" painted over it');});
  await p.evaluate(()=>{S.rmZoom=1;render();});
});

/* 🐛 esc() escaped only & < >, and nearly every caller drops the result into
   a double-quoted attribute. A title on the shared calendar could therefore
   close the attribute and add its own handler — and an inbound Outlook
   invitation is enough to set a title. The portal holds the Supabase session
   it hands to every app it frames, so this is the worst thing on the page. */
await step('an event title cannot write HTML attributes',async()=>{
  const r=await p.evaluate(async()=>{
    window.__pwn=0;
    EVENTS.push({id:'cal:xss',graphId:'xss',cal:'mosaic',type:'cal',
      title:'A" onmouseenter="window.__pwn=1" z="',
      date:'2027-01-12',dateEnd:'2027-01-12',allDay:true});
    render();
    const bar=[...document.querySelectorAll('.rm-ev,.rm-lab')]
      .find(b=>/onmouseenter|__pwn|^A"/.test((b.getAttribute('aria-label')||'')+b.outerHTML));
    if(!bar)return {err:'the hostile entry was not drawn at all, so this proves nothing'};
    bar.dispatchEvent(new MouseEvent('mouseenter',{bubbles:false}));
    bar.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
    await new Promise(r=>setTimeout(r,30));
    return {pwn:window.__pwn,
      attrs:[...bar.attributes].map(a=>a.name).join(','),
      label:bar.getAttribute('aria-label')||''};});
  if(r.err)throw new Error(r.err);
  if(r.pwn)throw new Error('the title ran script: a calendar invitation can own the portal session');
  if(/onmouseenter|\bz\b/.test(r.attrs))
    throw new Error('the title created attributes: '+r.attrs);
  if(!r.label.includes('"'))
    throw new Error('the quote was not preserved as text in the name: '+r.label);
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>e.id!=='cal:xss');render();});
});

/* 🐛 The fold took EVERY card that day holding the speaker's name, from any
   row, into a card that is one day long — so a multi-day trip disappeared
   from its own row with nothing on screen saying so. */
await step('a speaker entry does not swallow a multi-day trip',async()=>{
  const r=await p.evaluate(()=>{
    EVENTS.push({id:'cal:sg',graphId:'sg',cal:'mosaic',type:'cal',title:'Sunday Gathering',
      date:'2027-01-10',dateEnd:'2027-01-10',allDay:true,desc:'Speaker: Erwin McManus.'});
    EVENTS.push({id:'cal:tour',graphId:'tour',cal:'mosaic',type:'cal',
      title:'Erwin McManus Brazil Tour',
      date:'2027-01-10',dateEnd:'2027-01-20',allDay:true});
    render();
    const cards=rmCards();
    const tour=cards.find(c=>/Brazil Tour/i.test(c.title||''));
    return {kept:!!tour,
      row:tour?rmRow(tour):null,
      ends:tour?(tour.dateEnd||tour.date):null,
      onScreen:[...document.querySelectorAll('.rm-ev,.rm-lab')]
        .some(b=>/Brazil Tour/i.test((b.getAttribute('aria-label')||'')+b.textContent)),
      speaker:cards.some(c=>c.rmSpeaker&&/Erwin McManus/i.test(c.title||''))};});
  if(!r.speaker)throw new Error('the speaker entry was not built, so the fold never ran');
  if(!r.kept)throw new Error('the 11-day tour was folded away into a one-day speaker chip');
  if(r.ends!=='2027-01-20')throw new Error('the tour lost its end date: '+r.ends);
  if(!r.onScreen)throw new Error('the tour is in the data but draws no bar');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^cal:(sg|tour)$/.test(e.id));render();});
});

/* 🐛 The throttle rewrite dropped the per-event clamp while the comment above
   it went on claiming it was there. A trackpad sends many small deltas; a
   MOUSE WHEEL sends one notch of 100, which unclamped is 100% → 400%. */
/* 🐛 FIT HAS TO FIT, AND − HAS TO BE ABLE TO GET THERE (Hannita, 2 Dec: "the
   zoom in and zoom out is not working"). The middle button said "Fit the
   period" and set the zoom to 1 — 100% is not a fit, and at 100% Q1 2027 is
   2,890px wide. The floor was 0.6, where that quarter is still 1,810px, so on
   a normal screen you could press − until it stopped moving and the quarter
   still ran off the edge. */
await step('Fit puts the whole period on screen, and zoom out can reach it',async()=>{
  const r=await p.evaluate(async()=>{
    const read=()=>{const w=document.querySelector('.rm-wrap'),g=document.querySelector('.rm-grid');
      return {grid:Math.round(g.getBoundingClientRect().width),wrap:w.clientWidth,z:S.rmZoom};};
    S.range=qRange(2027,1); S.rmZoom=1; render();
    const before=read();
    document.querySelector('[data-rmzoom="reset"]').click();
    const fit=read();
    // and − keeps going from there rather than stopping above the fit
    document.querySelector('[data-rmzoom="out"]').click();
    const out=read();
    S.rmZoom=1; render();
    return {before,fit,out};});
  if(!(r.before.grid>r.before.wrap))
    throw new Error('the fixture period already fits at 100%, so this proves nothing');
  if(r.fit.grid>r.fit.wrap+1)
    throw new Error('Fit left '+(r.fit.grid-r.fit.wrap)+'px off the right-hand edge');
  if(!(r.fit.z<r.before.z))throw new Error('Fit did not change the zoom: '+r.fit.z);
  if(!(r.out.z<r.fit.z))throw new Error('zoom out stopped at '+r.out.z+' — it cannot reach a fit');
});

/* A BOARD ITEM IS EDITABLE TOO (Hannita, 2 Dec, on Jesus 2027: "i still
   don't see the option to edit things", then "can you please make sure that
   the board cards get the pencil, for admins"). It writes through
   board_edit_field() in the board's own database — the same shape as the
   board_set_status() that "Close it out" already uses. */
await step('a board item gets the pencil, and saves through the board',async()=>{
  const r=await p.evaluate(async()=>{
    ME.role='admin'; ME.preview=null;
    S.range=qRange(2027,1);
    EVENTS.push({id:'pm:board-item-1:2027-02-10',type:'event',title:'Jesus 2027',
      boardId:'board-item-1',campus:'LA',date:'2027-02-10',dateEnd:'2027-02-10',desc:''});
    render(); openCard('pm:board-item-1:2027-02-10');
    const pencil=!!document.querySelector('#cardWrap h1 .cedit');
    if(!pencil)return {pencil:false};
    document.querySelector('#cardWrap h1 .cedit').click();
    const box=document.getElementById('ceditIn');
    if(!box)return {pencil:true,box:false};
    box.value='Jesus 2027 — Spring';
    window.__writes.length=0;
    document.querySelector('[data-ceditsave]').click();
    await new Promise(r=>setTimeout(r,300));
    const w=window.__writes.filter(x=>x.op==='rpc');
    const title=(document.querySelector('#cardWrap h1')||{}).textContent||'';
    closeCard(); EVENTS=EVENTS.filter(e=>e.id!=='pm:board-item-1:2027-02-10'); render();
    return {pencil:true,box:true,writes:w,title:title.trim()};});
  if(!r.pencil)throw new Error('a board item is offered no pencil');
  if(!r.box)throw new Error('the pencil opened no editor');
  const w=(r.writes||[]).find(x=>x.table==='rpc:board_edit_field');
  if(!w)throw new Error('nothing was written to the board: '+JSON.stringify(r.writes));
  if(w.patch.p_item_id!=='board-item-1')throw new Error('wrong item: '+w.patch.p_item_id);
  if(w.patch.p_field!=='title'||w.patch.p_value!=='Jesus 2027 — Spring')
    throw new Error('wrong field or value: '+JSON.stringify(w.patch));
  if(!/Spring/.test(r.title))throw new Error('the card still shows the old title: '+r.title);
});
await step('a board edit that the database cannot do says exactly what is missing',async()=>{
  const r=await p.evaluate(async()=>{
    window.__rpcFail={board_edit_field:true};
    EVENTS.push({id:'pm:board-item-2:2027-02-11',type:'event',title:'Another Board Thing',
      boardId:'board-item-2',campus:'LA',date:'2027-02-11',dateEnd:'2027-02-11',desc:''});
    render(); openCard('pm:board-item-2:2027-02-11');
    document.querySelector('#cardWrap h1 .cedit').click();
    document.getElementById('ceditIn').value='Nope';
    document.querySelector('[data-ceditsave]').click();
    await new Promise(r=>setTimeout(r,300));
    const note=(document.getElementById('ceditNote')||{}).textContent||'';
    const still=!!document.getElementById('ceditIn');
    window.__rpcFail=null; closeCard();
    EVENTS=EVENTS.filter(e=>e.id!=='pm:board-item-2:2027-02-11'); render();
    return {note,still};});
  if(!/switched on yet/.test(r.note))
    throw new Error('the failure says nothing a person can act on: '+r.note);
  if(!r.still)throw new Error('a failed save closed the editor and lost what was typed');
});

/* THE NAME STARTS INSIDE THE BAR (Hannita, 2 Dec: "the Only Spirit text to
   the right of the green box, it could have fit inside... the first Sunday
   one is perfect because I can see the start of that inside of that box").
   `wide` asks whether the WHOLE name fits, which is a higher bar than being
   able to read the start of it — so a bar with room for "Only Spiri…" printed
   its name outside in black while a shorter name beside it read perfectly
   inside. This AMENDS the 1 Dec "a label may only use empty space" rule,
   which was about labels overlapping EACH OTHER; a name clipped inside its
   own bar overlaps nothing. */
await step('a bar wide enough to read a few characters carries its own name',async()=>{
  const r=await p.evaluate(()=>{
    S.range=qRange(2027,1); S.rmZoom=3; S.rmRow='';
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e||d,allDay:true});
    // two days at this zoom: room for the start of a name, not the whole one
    EVENTS.push(mk('lb1','Only Spirit Tour of the Whole Country','2027-02-01','2027-02-02'));
    // and something after it in the lane, so there IS a gap to print beside
    EVENTS.push(mk('lb2','Something Else Entirely','2027-02-20','2027-02-24'));
    render();
    const bar=[...document.querySelectorAll('.rm-ev')]
      .find(b=>/Only Spirit Tour/.test(b.getAttribute('aria-label')||''));
    const lab=[...document.querySelectorAll('.rm-lab')]
      .find(b=>/Only Spirit Tour/.test(b.getAttribute('aria-label')||''));
    const out={inside:(bar&&bar.textContent||'').trim(), beside:!!lab,
      w:bar?Math.round(bar.getBoundingClientRect().width):0};
    EVENTS=EVENTS.filter(e=>!/^cal:lb[12]$/.test(e.id)); S.rmZoom=1; render();
    return out;});
  if(!(r.w>40))throw new Error('the fixture bar is only '+r.w+'px, so this proves nothing');
  if(!r.inside)throw new Error('a '+r.w+'px bar printed no name inside itself');
  if(r.beside)throw new Error('it printed the name beside the bar as well as inside it');
});

/* 🐛 THE HOLIDAY BADGE IS NOT OPTIONAL. Moving the name inside the bar left
   the badge as the only thing in the beside-label, which is drawn only when
   there is a free column after the bar — so a holiday followed immediately by
   another entry lost "US HOLIDAY" altogether. Codex, 2 Dec. */
/* 🐛 A BADGE NOBODY CAN READ IS NOT A BADGE. The earlier version of this
   step asked only whether a .rm-tag.hol existed in the DOM — which it did,
   inside a 26px bar, with about one of its 24 characters on screen. Presence
   is not legibility, and a test that cannot tell them apart reads as proof
   that nothing is wrong. So: measure. Where the badge fits beside a few
   characters of name it is drawn; where it cannot be, the NAME wins (which
   is what was asked for) and the day is still called a US holiday in the
   accessible name and on the hover card. */
await step('a holiday badge is drawn only where it can be read',async()=>{
  const look=(zoom)=>p.evaluate(z=>{
    S.range=qRange(2027,1); S.rmZoom=z; S.rmRow='';
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e||d,allDay:true});
    // back to back: the holiday has no free column after it
    EVENTS.push(mk('hb1',"New Year's Day",'2027-01-01'));
    EVENTS.push(mk('hb2','Rose Parade and Rose Bowl','2027-01-02','2027-01-04'));
    render();
    const bar=[...document.querySelectorAll('.rm-ev')]
      .find(b=>/New Year/.test(b.getAttribute('aria-label')||''));
    const tag=bar&&bar.querySelector('.rm-tag.hol');
    const out={
      span:bar?Math.round(bar.getBoundingClientRect().width):0,
      // what the badge NEEDS, measured off the real element when it is there
      tagW:tag?Math.round(tag.getBoundingClientRect().width):0,
      badge:!!tag,
      aria:bar?bar.getAttribute('aria-label'):'',
      name:(bar&&bar.textContent||'').replace(/US HOLIDAY/,'').trim()};
    EVENTS=EVENTS.filter(e=>!/^cal:hb[12]$/.test(e.id)); S.rmZoom=1; render();
    return out;},zoom);

  // A one-day bar at a normal zoom is far too narrow for a 75px badge.
  const tight=await look(2);
  if(tight.badge)throw new Error('a '+tight.span+'px bar drew the badge, where it cannot be read');
  if(!/New Year/.test(tight.name))throw new Error("the holiday's name is not inside its bar: "+tight.name);
  if(!/US holiday/i.test(tight.aria||''))
    throw new Error('with no badge on screen, nothing says it is a holiday: '+tight.aria);

  /* 🐛 AND WITH ONE FREE COLUMN. Only gap<=0 was measured, so a holiday with
     a single day's gap fell through to the beside-label — a cell about one
     column wide holding a 75px badge, and the NAME went in there too, so the
     entry had no readable name anywhere on the page. */
  const gap1=await p.evaluate(()=>{
    S.range=qRange(2027,1); S.rmZoom=1; S.rmRow='';
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('hg1',"New Year's Day",'2027-01-01'));
    EVENTS.push(mk('hg2','Rose Parade and Rose Bowl','2027-01-03','2027-01-05'));
    render();
    const bar=[...document.querySelectorAll('.rm-ev')]
      .find(b=>/New Year/.test(b.getAttribute('aria-label')||''));
    const lab=[...document.querySelectorAll('.rm-lab')]
      .find(b=>/New Year|US HOLIDAY/.test((b.getAttribute('aria-label')||'')+b.textContent));
    const out={
      labW:lab?Math.round(lab.getBoundingClientRect().width):0,
      labText:lab?(lab.textContent||'').trim():'',
      inBar:(bar&&bar.textContent||'').trim(),
      barW:bar?Math.round(bar.getBoundingClientRect().width):0};
    EVENTS=EVENTS.filter(e=>!/^cal:hg[12]$/.test(e.id)); render();
    return out;});
  if(gap1.labW&&gap1.labText&&gap1.labW<46)
    throw new Error('with one free column it printed "'+gap1.labText+'" into a '+gap1.labW+'px cell');
  if(!/New Year/.test(gap1.inBar+gap1.labText))
    throw new Error('with one free column the name went nowhere readable at all');

  // Zoomed right in, the same bar is wide enough and the badge comes back.
  const wide=await look(14);
  if(!wide.badge)throw new Error('a '+wide.span+'px bar still refuses the badge');
  if(wide.tagW&&wide.span<wide.tagW)
    throw new Error('the badge ('+wide.tagW+'px) is wider than its bar ('+wide.span+'px)');
  if(!/New Year/.test(wide.name))throw new Error('the name was pushed out by the badge: '+wide.name);
});

/* 🐛 AN ABANDONED READ MUST NOT SPEAK FOR THE PAGE. The stale-read check sat
   BELOW the throws and was skippable by passing no token, so a read for a
   period nobody is on could still paint "Erwin's calendar took too long to
   arrive" over a page whose Erwin bars were present and correct, and its
   quiet network retry could still reset ERWIN_STATE and ERWIN_RANGE to the
   abandoned period — which Try again, the one caller that passed no token,
   then replayed. */
await step('a read for an abandoned period says nothing, and writes nothing',async()=>{
  const r=await p.evaluate(async()=>{
    const hm=t=>t||'';
    ERWIN_STATE='ok'; ERWIN_ERR=''; ERWIN_RANGE={from:'2027-01-01',to:'2027-03-31',ask:null,hm};
    const before=JSON.stringify({s:ERWIN_STATE,e:ERWIN_ERR,r:ERWIN_RANGE.from});
    const n=EVENTS.filter(e=>e.type==='erwin').length;
    // a read started one period ago: CAL_LOAD has moved on since
    const stale=CAL_LOAD-1;
    const slowFail=()=>new Promise(res=>setTimeout(()=>res({error:new Error('timeout')}),10));
    await loadErwin('2026-01-01','2026-12-31',slowFail,hm,false,stale);
    const afterFail=JSON.stringify({s:ERWIN_STATE,e:ERWIN_ERR,r:ERWIN_RANGE.from});
    // and the quiet network retry path, which re-enters loadErwin
    const netErr=()=>Promise.resolve({error:new Error('Failed to send a request to the Edge Function')});
    await loadErwin('2026-01-01','2026-12-31',netErr,hm,false,stale);
    const afterNet=JSON.stringify({s:ERWIN_STATE,e:ERWIN_ERR,r:ERWIN_RANGE.from});
    // a read that WOULD have written, with a stale token
    const ok=()=>Promise.resolve({data:{ok:true,events:[{id:'ghost',graphId:'ghost',cal:'erwin',
      title:'Ghost of an old period',date:'2026-05-05',end:'2026-05-05',allDay:true,categories:[]}]},error:null});
    await loadErwin('2026-01-01','2026-12-31',ok,hm,false,stale);
    return {before,afterFail,afterNet,
            erwinBefore:n, erwinAfter:EVENTS.filter(e=>e.type==='erwin').length,
            ghost:EVENTS.some(e=>/Ghost of an old period/.test(e.title||''))};
  });
  if(r.afterFail!==r.before)
    throw new Error('a timed-out read for an abandoned period changed the page: '+r.before+' -> '+r.afterFail);
  if(r.afterNet!==r.before)
    throw new Error('the quiet retry reset the state to the abandoned period: '+r.before+' -> '+r.afterNet);
  if(r.ghost)throw new Error("an abandoned period's events were drawn over the page");
  if(r.erwinAfter!==r.erwinBefore)
    throw new Error('an abandoned read changed the Erwin events on screen: '+r.erwinBefore+' -> '+r.erwinAfter);
});
/* The scope line is a CLAIM. `size!==1` caught zero campuses and two-of-eight
   alike, so somebody scoped to two campuses was told the figures covered all
   of Mosaic — and a nullable campus_id made "across Mosaic" reachable from no
   campus at all. */
await step('the speaking panel claims only the campuses it read',async()=>{
  const r=await p.evaluate(()=>{
    const was=SPK_CAMPUSES, wasC=CAMPUSES;
    CAMPUSES=[{id:'c1',name:'Los Angeles',active:true},{id:'c2',name:'New York City',active:true},
              {id:'c3',name:'Mexico',active:true},{id:'c4',name:'London',active:true}];
    const out={};
    SPK_CAMPUSES=new Set();              out.none=speakerScope();
    SPK_CAMPUSES=new Set(['c1']);        out.one=speakerScope();
    SPK_CAMPUSES=new Set(['c1','c2']);   out.two=speakerScope();
    SPK_CAMPUSES=new Set(['c1','c2','c3','c4']); out.all=speakerScope();
    /* 🐛 A COUNT IS NOT A SET. CAMPUSES is loaded with no active filter and
       the window reaches eighteen months back, well into the campuses that
       closed in 2025 — so four ids against four active campuses claimed
       Mosaic while two live campuses had never been read. */
    CAMPUSES=CAMPUSES.concat([{id:'x1',name:'Sherman Oaks',active:false},
                              {id:'x2',name:'Pasadena',active:false}]);
    SPK_CAMPUSES=new Set(['c1','c2','x1','x2']); out.closed=speakerScope();
    SPK_CAMPUSES=new Set(['zz']);        out.unknown=speakerScope();
    SPK_CAMPUSES=was; CAMPUSES=wasC;
    return out;});
  if(/Mosaic/.test(r.none))throw new Error('no campus read, and it claimed: "'+r.none+'"');
  if(/Mosaic/.test(r.two))throw new Error('two of four campuses read, and it claimed: "'+r.two+'"');
  if(!/New York City/.test(r.two))throw new Error('two campuses read and neither named: "'+r.two+'"');
  if(r.one!=='in Los Angeles')throw new Error('one campus: "'+r.one+'"');
  if(r.all!=='across Mosaic')throw new Error('every active campus read, and it would not say Mosaic: "'+r.all+'"');
  if(/Mosaic/.test(r.unknown))throw new Error('an unnamed campus claimed Mosaic: "'+r.unknown+'"');
  if(/Mosaic/.test(r.closed))
    throw new Error('two live campuses and two closed ones claimed Mosaic: "'+r.closed+'"');
});
/* OUTLOOK → THE PAGE WITHOUT A RELOAD (Hannita, 2 Dec). The three things a
   background refresh must not do, each of which is how this normally goes
   wrong. */
await step('a refresh keeps the period, keeps the scroll, and waits for an editor',async()=>{
  const r=await p.evaluate(async()=>{
    const out={}; const wasWin=CAL_WINDOW;
    // 1. it refetches the period ON SCREEN, not the default window
    CAL_WINDOW={from:'2026-01-01',to:'2026-12-31'};
    const asked=[]; const realLoad=window.loadCalendar;
    window.loadCalendar=w=>{asked.push(w&&w.from||'(default)');return Promise.resolve();};
    await calRefresh();
    out.asked=asked.slice();
    // 2. an open editor holds it off entirely
    asked.length=0; S.cardEdit={f:'title',id:'x'};
    await calRefresh();
    out.whileEditing=asked.slice();
    S.cardEdit=null;
    // 3. a drag whose write is in flight does too
    asked.length=0; RM_SAVING.add('cal:a1');
    await calRefresh();
    out.whileSaving=asked.slice();
    RM_SAVING.delete('cal:a1');
    window.loadCalendar=realLoad; CAL_WINDOW=wasWin; CAL_WIDENING='';
    return out;});
  if(r.asked[0]!=='2026-01-01')
    throw new Error('a refresh asked for '+r.asked[0]+' — the period on screen would have been emptied');
  if(r.whileEditing.length)throw new Error('it refreshed over an open editor');
  if(r.whileSaving.length)throw new Error('it refreshed with a drag still in flight');
});
/* THE REAL LOAD PATH, not a stubbed one: the shared read AND the Erwin
   follow-up, which is a separate promise that redrew unconditionally — so
   for the strategic group, the people this view was built for, every refresh
   rebuilt the grid whether anything had changed or not. */
await step('a refresh that changed nothing does not redraw, and never moves the page',async()=>{
  const prep=()=>p.evaluate(()=>{
    CAL_BUSY=false; S.cardEdit=null; RM_SAVING.clear(); RMDRAG.on=null;
    S.view='roadmap'; S.range=qRange(2027,1); S.rmZoom=2;
    CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'};
    render(); CAL_WIDENING='';
    const w=document.querySelector('.rm-wrap');
    if(!w)return false;
    w.dataset.sentinel='1'; w.scrollLeft=300; return true;});
  const look=()=>p.evaluate(()=>{const w=document.querySelector('.rm-wrap');
    return w?{kept:w.dataset.sentinel==='1',left:Math.round(w.scrollLeft)}:null;});

  /* One refresh FIRST, to normalise. Earlier steps push synthetic cal:
     events, and a real read replaces every shared-calendar event with the
     fixture's — so without this the page genuinely has changed and the step
     would be measuring the fixtures, not the mechanism. */
  await p.evaluate(()=>{CAL_BUSY=false;CAL_WIDENING='';S.cardEdit=null;RM_SAVING.clear();
    RMDRAG.on=null;CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'};return calRefresh();});
  await p.waitForTimeout(600);
  if(!await prep())throw new Error('no roadmap grid on screen to test with');
  if(!await p.evaluate(()=>!calHeld()))throw new Error('calHeld() is true with nothing held');
  await p.evaluate(()=>calRefresh());
  await p.waitForTimeout(600);          // long enough for Erwin's to land too
  const quiet=await look();
  if(!quiet||!quiet.kept)
    throw new Error('a refresh that changed nothing rebuilt the page anyway');

  // now the calendar really does answer differently
  if(!await prep())throw new Error('lost the grid');
  /* COPY BEFORE MUTATING, AND PUT THE STUB BACK. The stub hands out the SAME
     fixture objects every call, so appending to a title grew it on every
     refresh — and left behind, the override gives every later step a calendar
     whose signature can never settle, which would read as a bug in calSig()
     rather than in this file. */
  await p.evaluate(()=>{window.__wasCal=window.STUB_CAL;
    window.STUB_CAL=body=>{const r=window.__wasCal(body);
      r.data=Object.assign({},r.data,{events:(r.data.events||[]).map(e=>
        (e.graphId==='g'||e.id==='cal:g')
          ? Object.assign({},e,{subject:'Vision Sunday (moved)',title:'Vision Sunday (moved)'})
          : e)});
      return r;};});
  await p.evaluate(()=>calRefresh());
  await p.waitForTimeout(600);
  const after=await look();
  await p.evaluate(()=>{window.STUB_CAL=window.__wasCal;delete window.__wasCal;});
  await p.evaluate(()=>calRefresh()); await p.waitForTimeout(600);   // back to the fixtures
  if(!after||after.kept)throw new Error('a refresh that DID change something never redrew');
  if(after.left<250)throw new Error('the redraw threw the scroll back to '+after.left+'px');
});
/* 🐛 EVERY FIELD THE PAGE DRAWS. The signature left the TIME out, so the most
   common Outlook edit there is — a meeting moved from 9am to 10am — was
   fetched, compared equal and never drawn: the data right and the screen
   wrong, for as long as the tab stayed open. */
await step('a time change in Outlook is seen by the refresh',async()=>{
  const r=await p.evaluate(()=>{
    const e=EVENTS.find(x=>x.cal==='mosaic');
    if(!e)return {err:'no shared-calendar event'};
    // detail, not location: calEvent() puts Outlook's room in detail, and
    // nothing with a `cal` ever carries `location` — asserting on that was a
    // green test over a property the loader never writes.
    const out={}; const was=e.timeOfDay, wasL=e.detail;
    const a=calSig();
    e.timeOfDay='10am–11am';  out.time=calSig()!==a;
    e.timeOfDay=was;
    e.detail='Rialto';        out.where=calSig()!==a;
    e.detail=wasL;
    out.same=calSig()===a;
    return out;});
  if(r.err)throw new Error(r.err);
  if(!r.time)throw new Error('a time change does not move the signature — it would be fetched and never drawn');
  if(!r.where)throw new Error('a room change does not move the signature');
  if(!r.same)throw new Error('the signature does not come back to itself — every refresh would redraw');
});
/* A poll firing mid-gesture replaces every EVENTS object, so the drag's own
   references are orphaned: the move reaches Outlook and the bar is drawn back
   on the old date under a toast saying it saved. */
await step('a drag under the finger holds a refresh off',async()=>{
  const r=await p.evaluate(async()=>{
    CAL_BUSY=false; S.cardEdit=null; RM_SAVING.clear(); RMDRAG.on=null; CAL_WIDENING='';
    const out={clear:calHeld()};
    RMDRAG.on=EVENTS.find(x=>x.cal==='mosaic')||{id:'x'};
    out.dragging=calHeld();
    const asked=[]; const real=window.loadCalendar;
    window.loadCalendar=w=>{asked.push(1);return Promise.resolve();};
    await calRefresh();
    out.fetched=asked.length;
    RMDRAG.on=null; window.loadCalendar=real;
    return out;});
  if(r.clear)throw new Error('calHeld() was already true — this step is checking nothing');
  if(!r.dragging)throw new Error('a drag in progress does not hold a refresh off');
  if(r.fetched)throw new Error('it refetched mid-drag anyway');
});
/* "Synced 2:41 PM" is a readout of the last READ. It is printed by render(),
   and a quiet refresh deliberately does not render — so it froze on exactly
   the page it was added to reassure. */
await step('the Synced time keeps up on a calendar where nothing changes',async()=>{
  const r=await p.evaluate(async()=>{
    CAL_BUSY=false; CAL_WIDENING=''; S.cardEdit=null; RM_SAVING.clear(); RMDRAG.on=null;
    S.view='month'; CAL_LAST=Date.parse('2027-01-05T19:07:00'); render();
    const el=()=>document.querySelector('.calttl .synced');
    if(!el())return {err:'no Synced label on the Calendar heading'};
    const before=el().textContent;
    // a read that succeeds and changes nothing: the label must still move
    const real=window.loadCalendar;
    window.loadCalendar=()=>{CAL_LAST=Date.parse('2027-01-05T19:54:00');return Promise.resolve();};
    await calRefresh();
    const after=el()?el().textContent:'(the label is gone)';
    window.loadCalendar=real; S.view='roadmap'; render();
    return {before,after};});
  if(r.err)throw new Error(r.err);
  if(r.before===r.after)
    throw new Error('a successful quiet refresh left the label on "'+r.after+'"');
  if(!/54/.test(r.after))throw new Error('the label reads "'+r.after+'", not the newer read');
});
/* 🐛 A FAILED ERWIN READ HAS TO SAY SO. loadErwin signals failure through
   ERWIN_STATE/ERWIN_ERR and never through EVENTS — it throws before the
   filter — so gating the redraw on calSig() alone meant a timeout painted
   nothing: no bars, no message, and no Try again button. An empty grid reads
   as a broken page rather than as data nobody could fetch. */
await step('a failed Erwin read paints its message and its Try again',async()=>{
  const r=await p.evaluate(async()=>{
    CAL_BUSY=false; CAL_WIDENING=''; S.cardEdit=null; RM_SAVING.clear(); RMDRAG.on=null;
    ERWIN_STATE='ok'; ERWIN_ERR=''; S.view='roadmap'; render();
    // the Try again BUTTON is the signal, not body text: DATA_ERR draws its
    // own banner and would make this step pass or fail for the wrong reason.
    const seen=()=>{const b=document.querySelector('[data-erwinretry]');
      return {retry:!!b,banner:b?(b.parentElement.textContent||'').trim():''};};
    const before=seen();
    const wasCal=window.STUB_CAL;
    // the shared read still answers; Erwin's times out
    window.STUB_CAL=body=>(body.only==='erwin')
      ? {error:new Error('timeout')} : wasCal(body);
    await calRefresh();
    await new Promise(r=>setTimeout(r,500));
    const after=seen();
    const state=ERWIN_STATE;
    window.STUB_CAL=wasCal;
    await calRefresh(); await new Promise(r=>setTimeout(r,500));
    return {before,after,state};});
  if(r.before.retry)throw new Error('a banner was already up — this step is checking nothing');
  if(r.state!=='failed')throw new Error("the read did not fail, so there is nothing to paint: "+r.state);
  if(!r.after.retry)throw new Error("Erwin's calendar failed and the page said nothing");
  if(!/Erwin/.test(r.after.banner))throw new Error('the banner reads "'+r.after.banner+'"');
});
/* 🐛 THE SPEAKERS READ MAY ONLY REPAINT AN EVENT CARD. S.cardOpen is set by
   openList() as well as openCard() — they share one dialog — and openList()
   leaves S.eventId null, so pageEvent() returned "Not found" and wiped an
   open Home list out from under whoever had just clicked it. */
await step('the speakers read does not wipe an open list',async()=>{
  const r=await p.evaluate(async()=>{
    const wasLoaded=SPK_LOADED, wasSpk=SPEAKERS;
    S.section='home'; render();
    const card=[...document.querySelectorAll('[data-cardlist]')][0];
    if(!card)return {err:'no list card on Home to open'};
    card.click();
    const opened=(document.getElementById('cardBody').textContent||'').trim().slice(0,60);
    // the real thing, not a copy of its guard
    SPK_LOADED=true;
    speakersRepaint();
    const after=(document.getElementById('cardBody').textContent||'').trim().slice(0,60);
    const st={eventId:S.eventId,cardList:S.cardList};
    closeCard(); SPK_LOADED=wasLoaded; SPEAKERS=wasSpk; S.section='calendar'; render();
    return {opened,after,st};});
  if(r.err)throw new Error(r.err);
  if(r.st.eventId)throw new Error('the list set an event id — this step is checking nothing');
  if(/Not found/.test(r.after))
    throw new Error('the speakers read replaced the open list with "Not found"');
  if(r.after!==r.opened)
    throw new Error('the open list changed under the repaint: "'+r.opened+'" -> "'+r.after+'"');
});
/* 🐛 A HOLIDAY WITH A MIDDLING GAP LOST ITS BADGE ALTOGETHER. Requiring the
   full 78px beside and 78+46 inside left a band — MLK Day with two free
   columns (60px) and a 56px bar satisfied neither — where "US HOLIDAY" was
   drawn nowhere at all, and a closed office changes what can be planned
   around it. */
await step('a holiday with room beside it keeps its badge',async()=>{
  const r=await p.evaluate(()=>{
    S.range=qRange(2027,1); S.rmZoom=1; S.rmRow=''; S.state='all';
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('mlk','Martin Luther King Jr. Day','2027-01-18','2027-01-19'));
    // the neighbour has to land in the SAME ROW, or the gap runs to the end
    // of the row and the old rule drew the badge anyway — a marathon is the
    // city's business, which is Other, same as a US holiday.
    EVENTS.push(mk('nxt','LA Marathon Expo','2027-01-22','2027-01-23'));
    render();
    const bar=[...document.querySelectorAll('.rm-ev')]
      .find(b=>/Martin Luther King/.test(b.getAttribute('aria-label')||''));
    /* THIS bar's badge, not any badge on the page: the fixtures already
       carry "Office Closed - Holiday" on 1 January, so a body-wide search
       passed with the fix reverted — the step was checking nothing. */
    const lane=bar&&bar.parentElement;
    const mine=lane?[...lane.children].filter(el=>
      el===bar||/Martin Luther King/.test((el.getAttribute('aria-label')||'')+el.textContent)):[];
    const out={drawn:!!bar,
      badge:mine.some(el=>!!el.querySelector('.rm-tag.hol')),
      aria:bar?bar.getAttribute('aria-label'):''};
    out.lane=lane?[...lane.children].length:0;
    EVENTS=EVENTS.filter(e=>!/^cal:(mlk|nxt)$/.test(e.id)); render();
    return out;});
  if(!r.drawn)throw new Error('the holiday bar is not drawn at all');
  if(r.lane<3)throw new Error('the neighbour is not in the same lane ('+r.lane+' children) — the gap runs to the end of the row and this step is checking nothing');
  if(!/US holiday/i.test(r.aria||''))throw new Error('the accessible name does not say holiday');
  if(!r.badge)throw new Error('a holiday with two free columns beside it drew no US HOLIDAY badge');
});
/* 🐛 THE PARTIAL-FAILURE TOAST MUST SURVIVE A REFRESH LANDING MID-WRITE.
   `before` was keyed on the ORIGINAL part objects while the catch pushed the
   RESOLVED one — a different object whenever a read landed while the writes
   were out, which is exactly what live() exists for. before.get() then
   answered undefined and the toast threw, so a drag where one copy moved and
   the other did not said NOTHING: one event quietly becoming two. */
await step('one copy refused still says so, even if the page reloaded mid-write',async()=>{
  const errs=[]; const onErr=e=>errs.push(e.message); p.on('pageerror',onErr);
  const r=await p.evaluate(async()=>{
    S.range=monthRange(new Date(2027,0,1)); S.rmZoom=1; S.rmRow=''; S.state='all';
    S.filters.add('erwin'); render();
    const wasInvoke=window.calInvoke;
    // Erwin's copy is refused; the shared one saves — and a read lands in
    // between and replaces every EVENTS object, orphaning the originals.
    window.calInvoke=o=>new Promise((res,rej)=>setTimeout(()=>{
      if(o.cal==='erwin')rej(new Error('Outlook refused the move (409)'));
      else res({event:{date:o.date,end:o.end}});},120));
    const swap=setTimeout(()=>{EVENTS=EVENTS.map(e=>e.cal?Object.assign({},e):e);},40);
    return {wasInvoke:!!wasInvoke,swap:!!swap};});
  // a real drag on the one event that lives on both calendars
  let hint='';
  try{ hint=await dragBy('Vision Sunday',2); }catch(e){ /* reported below */ }
  const out=await p.evaluate(()=>{
    const t=document.querySelector('.cal-toast,#calToast,.toast');
    return {toast:t?(t.textContent||'').trim():'',
            body:(document.body.textContent||'')};});
  p.off('pageerror',onErr);
  await p.evaluate(()=>{delete window.calInvoke;});
  if(errs.length)throw new Error('the drag threw: '+errs[0]);
  if(!/still on|Didn't move|Moved to/.test(out.toast+out.body))
    throw new Error('a part-refused move said nothing at all');
});
/* 🐛 THE CAMPUS PREFERENCE HAS TO REACH THE FILTER THAT FILTERS (Codex,
   2 Dec). It set S.campus, and shown() stopped consulting S.campus when
   campus scoping moved to the Where row — so every campus kept showing while
   the Filter button counted a campus filter as active. */
await step('opening filtered to a campus actually filters',async()=>{
  const r=await p.evaluate(()=>{
    const wasHide=S.hideWhere, wasCampus=S.campus;
    S.range=qRange(2027,1); S.state='all'; S.rmRow='';
    const mk=(id,title,campus)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus,
      title,date:'2027-01-14',dateEnd:'2027-01-14',allDay:true});
    EVENTS.push(mk('cla','LA Thing','Los Angeles'));
    EVENTS.push(mk('cny','NYC Thing','New York City'));
    const all={la:shown(EVENTS.find(e=>e.id==='cal:cla')),
               ny:shown(EVENTS.find(e=>e.id==='cal:cny'))};
    // what the boot path does for somebody whose calendar opens on New York
    S.campus='New York City';
    const CAMPUS_KEYS=['la','nyc','chicago','london','mexico','ecuador','online','other'];
    const want=whereKey({type:'event',campus:'New York City'});
    S.hideWhere=new Set(CAMPUS_KEYS.filter(k=>k!==want));
    const out={all,want,
      la:shown(EVENTS.find(e=>e.id==='cal:cla')),
      ny:shown(EVENTS.find(e=>e.id==='cal:cny')),
      count:filterCount()};
    S.hideWhere=wasHide; S.campus=wasCampus;
    EVENTS=EVENTS.filter(e=>!/^cal:c(la|ny)$/.test(e.id)); render();
    return out;});
  if(!r.all.la||!r.all.ny)throw new Error('both were already hidden — this step is checking nothing');
  if(r.want!=='nyc')throw new Error('New York maps to where-key "'+r.want+'"');
  if(r.la)throw new Error("a calendar opened on New York still shows Los Angeles");
  if(!r.ny)throw new Error('it hid the campus it was supposed to show');
  if(!r.count)throw new Error('the Filter button says nothing is filtered while it is');
});
/* 🐛 THE SPEAKERS REPAINT OBEYS THE HELD-CARD RULE (Codex, 2 Dec). It hits
   the same card body a background refresh refuses to touch, and had no such
   check — so somebody typing into a card inside the 2.5s services read lost
   what they wrote. */
await step('the speakers read does not type over somebody',async()=>{
  const r=await p.evaluate(()=>{
    const wasLoaded=SPK_LOADED;
    const ev=EVENTS.find(e=>e.cal==='mosaic');
    openCard(ev.id);
    const body=document.getElementById('cardBody');
    /* A CHILD, not a dataset on the body: innerHTML replaces the children and
       leaves the element's own attributes alone, so a dataset sentinel
       survives the very repaint this step is trying to detect. */
    const mark=document.createElement('i'); mark.id='spkSentinel'; body.appendChild(mark);
    const kept=()=>!!document.getElementById('spkSentinel');
    SPK_LOADED=true;
    // 1. an open editor
    S.cardEdit={f:'title',id:ev.id};
    speakersRepaint();
    const whileEditing=kept();
    S.cardEdit=null;
    // 2. a note half typed — the card draws its OWN #noteNew for the
    //    strategic group, so type into that one rather than adding a second
    //    element with the same id, which getElementById would never reach.
    const n=document.getElementById('noteNew');
    if(!n)return {err:'the card has no note box to type into'};
    n.value='half a thought';
    speakersRepaint();
    const whileTyping=kept();
    n.value='';
    // 3. and with nothing held, it DOES repaint
    speakersRepaint();
    const clear=kept();
    closeCard(); SPK_LOADED=wasLoaded; render();
    return {whileEditing,whileTyping,clear};});
  if(r.err)throw new Error(r.err);
  if(!r.whileEditing)throw new Error('it repainted over an open editor');
  if(!r.whileTyping)throw new Error('it repainted over a note being typed');
  if(r.clear)throw new Error('with nothing held it did not repaint — this step is checking nothing');
});
/* 🐛 A WIDEN THAT FAILED MUST NOT BE ASKED AGAIN ON EVERY RENDER (Codex,
   2 Dec). loadCalendar() leaves CAL_WINDOW alone when the read fails, and the
   continuation rendered — pageCalendar() then called ensureCalWindow() for
   the same missing range, which asked again, which rendered again. */
await step('a widen that failed is not retried on every render',async()=>{
  const r=await p.evaluate(async()=>{
    CAL_FAILED.clear(); CAL_WIDENING=''; CAL_BUSY=false;
    CAL_WINDOW={from:'2027-01-01',to:'2027-03-31'};
    const real=window.loadCalendar; let asked=0;
    window.loadCalendar=()=>{asked++;return Promise.resolve();};   // never updates CAL_WINDOW
    S.range=qRange(2026,1);                                        // outside the window
    ensureCalWindow(); await new Promise(r=>setTimeout(r,60));
    const first=asked;
    for(let i=0;i<5;i++){ ensureCalWindow(); await new Promise(r=>setTimeout(r,20)); }
    const after=asked;
    window.loadCalendar=real; CAL_FAILED.clear(); CAL_WIDENING='';
    S.range=qRange(2027,1); CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'}; render();
    return {first,after};});
  if(r.first!==1)throw new Error('the first widen asked '+r.first+' times, expected 1');
  if(r.after!==1)throw new Error('a failed widen was asked '+r.after+' times — an unbounded loop against Graph');
});
/* A LONG BAR KEEPS ITS NAME WHILE ANY OF IT IS ON SCREEN (Hannita, 2 Dec).
   An entry running a whole quarter had its name at its start date and nothing
   after it, so most of what you scroll past is an unlabelled coloured band. */
await step('a long bar keeps its name as you scroll along it',async()=>{
  const r=await p.evaluate(async()=>{
    S.view='roadmap'; S.range=qRange(2027,1); S.rmZoom=1; S.rmRow='';
    CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'};
    EVENTS.push({id:'cal:long',graphId:'long',cal:'mosaic',type:'cal',campus:'LA',
      title:'Jesus 2027',date:'2027-01-03',dateEnd:'2027-03-28',allDay:true});
    render(); CAL_WIDENING='';
    const w=document.querySelector('.rm-wrap');
    const bar=[...document.querySelectorAll('.rm-ev')]
      .find(b=>/Jesus 2027/.test(b.getAttribute('aria-label')||''));
    if(!w||!bar)return {err:'the long bar is not drawn'};
    const lab=bar.querySelector('span');
    if(!lab)return {err:'the long bar carries no name at all'};
    const frz=parseFloat(getComputedStyle(w).getPropertyValue('--frz'))||190;
    const read=()=>{const wb=w.getBoundingClientRect(), lb=lab.getBoundingClientRect(),
                          bb=bar.getBoundingClientRect();
      return {labLeft:Math.round(lb.left-wb.left), labW:Math.round(lb.width),
              barRight:Math.round(bb.right-wb.left), wrapW:Math.round(wb.width),
              text:(lab.textContent||'').trim()};};
    const start=read();
    // scroll a long way along the bar, well past where its name began
    w.scrollLeft=900; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const mid=read();
    const out={frz,start,mid,sticky:getComputedStyle(lab).position};
    EVENTS=EVENTS.filter(e=>e.id!=='cal:long'); render();
    return out;});
  if(r.err)throw new Error(r.err);
  if(r.sticky!=='sticky')throw new Error('the label is '+r.sticky+', so it cannot follow the scroll');
  if(!/Jesus 2027/.test(r.mid.text))throw new Error('the name is gone once scrolled: "'+r.mid.text+'"');
  // still on screen, and clear of the frozen category column
  if(r.mid.labLeft<r.frz)
    throw new Error('the name slid under the frozen column — '+r.mid.labLeft+'px, column is '+r.frz+'px');
  if(r.mid.labLeft+r.mid.labW>r.mid.wrapW)
    throw new Error('the name is off the right-hand edge at '+r.mid.labLeft+'px');
  // and it actually MOVED: a label that never left its start was never tested
  if(Math.abs(r.mid.labLeft-r.start.labLeft)<2&&r.start.labLeft>=r.frz+40)
    throw new Error('the label did not travel with the scroll — this step is checking nothing');
});
console.log('--- the Overview, and printing (from Carlos\'s 2027 roadmap) ---');
/* THE MONTHS SIDE BY SIDE, CATEGORIES DOWN THE PAGE (Hannita, 2 Dec: "this is
   the design that my boss wanted... I'm curious if we can have this version
   available as well"). Same rows, same cards, read the other way up. */
await step('the Overview draws a month per column and a section per row',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    S.view='overview'; S.range=qRange(2027,1); S.rmRow=''; S.state='all';
    CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'}; render(); CAL_WIDENING='';
    const out={months:[...document.querySelectorAll('.ov-m')].map(m=>m.textContent.trim()),
      sections:[...document.querySelectorAll('.ov-sec h2')].map(h=>h.textContent.trim()),
      chips:document.querySelectorAll('.ov-ev').length,
      // a chip opens the same card the roadmap's bar does
      ev:(document.querySelector('.ov-ev')||{}).dataset};
    S.view=was; render();
    return out;});
  if(r.months.length!==3)throw new Error('a quarter drew '+r.months.length+' month columns, expected 3');
  if(!/JANUARY 2027/.test(r.months[0]))throw new Error('the first column reads "'+r.months[0]+'"');
  if(!r.sections.length)throw new Error('no category sections drawn');
  if(!r.chips)throw new Error('no entries drawn in the Overview');
  if(!r.ev||!r.ev.ev)throw new Error('an Overview entry carries no event id, so clicking it would do nothing');
});
/* THE MONTH'S FOCUS, from an entry named "Focus: Culture" on the shared
   calendar — a header, never a bar. */
await step('a month focus fills the header and draws no bar of its own',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    EVENTS.push({id:'cal:foc',graphId:'foc',cal:'mosaic',type:'cal',campus:'LA',
      title:'Focus: Culture',date:'2027-01-01',dateEnd:'2027-01-01',allDay:true});
    S.view='overview'; S.range=qRange(2027,1); S.rmRow=''; render();
    const head=(document.querySelector('.ov-m')||{}).textContent||'';
    const asChip=[...document.querySelectorAll('.ov-ev')].some(e=>/Focus/i.test(e.textContent));
    S.view='roadmap'; render();
    const asBar=[...document.querySelectorAll('.rm-ev')].some(e=>/Focus/i.test(e.getAttribute('aria-label')||''));
    const direct=focusFor(2027,0);
    EVENTS=EVENTS.filter(e=>e.id!=='cal:foc'); S.view=was; render();
    return {head,asChip,asBar,direct};});
  if(r.direct!=='Culture')throw new Error('focusFor read "'+r.direct+'"');
  if(!/Culture/.test(r.head))throw new Error('the January header reads "'+r.head+'"');
  if(r.asChip)throw new Error('the focus drew a chip of its own in the Overview');
  if(r.asBar)throw new Error('the focus drew a bar of its own on the Roadmap');
});
/* A RHYTHM IS ONE ENTRY A MONTH, NOT ONE A WEEK. The Executive Meeting is
   twelve Outlook entries a quarter; drawn per occurrence they bury every
   other row — the Sunday Gathering problem by another name. */
await step('a meeting rhythm collapses to one entry a month, with its cadence',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    const mk=(id,t,d)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title:t,date:d,dateEnd:d,allDay:true});
    ['2027-01-05','2027-01-19','2027-02-02','2027-02-16'].forEach((d,i)=>EVENTS.push(mk('tl'+i,'NYC Team Leads',d)));
    ['2027-01-07','2027-01-14','2027-01-21','2027-01-28'].forEach((d,i)=>EVENTS.push(mk('xm'+i,'Executive Meeting',d)));
    S.view='overview'; S.range=qRange(2027,1); S.rmRow=''; S.state='all'; render();
    const sec=[...document.querySelectorAll('.ov-sec')].find(x=>/Meeting Rhythms/.test(x.textContent));
    const out=sec?{chips:[...sec.querySelectorAll('.ov-ev')].map(e=>e.textContent.trim())}:{chips:null};
    // and the row itself exists on the Roadmap
    out.row=rmRow({title:'NYC Team Leads'});
    out.exec=rmRow({title:'Executive Meeting · ERM · ACM · Alisah'});
    /* 🐛 THE INPUT IS THE WHOLE TEST. This asked about "Campus Leads
       Meeting" — the one RM_MEET title that does NOT also match RM_STAFF —
       so it was green while the two rhythms the row was built for were being
       dropped. RM_STAFF matches "huddle" and "staff meeting" by title and
       that half fired first. Ask about those. */
    out.staff=rmIsStaff({title:'Campus Leads Meeting',type:'cal'});
    out.staffHuddle=rmIsStaff({title:'Team Huddle',type:'cal'});
    out.staffMtg=rmIsStaff({title:'Staff Meeting',type:'cal'});
    out.rowHuddle=rmRow({title:'Team Huddle'});
    EVENTS=EVENTS.filter(e=>!/^cal:(tl|xm)\d$/.test(e.id)); S.view=was; render();
    return out;});
  if(!r.chips)throw new Error('no Meeting Rhythms section drawn');
  if(r.row!=='meetings')throw new Error('"NYC Team Leads" landed in '+r.row+', not meetings');
  if(r.exec!=='meetings')throw new Error('an Executive Meeting naming ERM landed in '+r.exec);
  if(r.staff)throw new Error('a meeting rhythm is being dropped as staff noise');
  if(r.rowHuddle!=='meetings')throw new Error('"Team Huddle" landed in '+r.rowHuddle+', not meetings');
  if(r.staffHuddle)throw new Error('the Team Huddle is dropped as staff noise — thirteen entries a quarter, the row\'s own reason for existing');
  if(r.staffMtg)throw new Error('the Staff Meeting is dropped as staff noise');
  const jan=r.chips.filter(t=>/Executive/.test(t));
  if(jan.length!==1)throw new Error('four weekly Executive Meetings drew '+jan.length+' entries in January');
  if(!/Weekly/.test(jan[0]))throw new Error('the cadence is missing: "'+jan[0]+'"');
  const tl=r.chips.filter(t=>/Team Leads/.test(t));
  if(tl.length!==2)throw new Error('NYC Team Leads over two months drew '+tl.length+' entries, expected one each');
  if(!/Every other week/.test(tl[0]))throw new Error('the fortnightly cadence reads "'+tl[0]+'"');
});
await step('Print / PDF is reachable from every view, and prints landscape',async()=>{
  const r=await p.evaluate(()=>{
    const out={};
    ['roadmap','overview','month','list'].forEach(v=>{const w=S.view;S.view=v;render();
      out[v]=!!document.querySelector('[data-rmprint]');S.view=w;});
    render();
    // the print rules exist and say landscape
    let land=false, hides=false;
    for(const sh of document.styleSheets){
      let rules; try{rules=sh.cssRules;}catch(_){continue;}
      for(const rl of rules||[]){
        if(rl.conditionText==='print'||String(rl.cssText||'').startsWith('@media print')){
          const t=rl.cssText;
          if(/landscape/.test(t))land=true;
          if(/\.calctl[^{]*\{[^}]*display:\s*none/.test(t)||/\.calctl[,\s]/.test(t))hides=true;
        }
      }
    }
    out.landscape=land; out.hidesControls=hides;
    return out;});
  ['roadmap','overview','month','list'].forEach(v=>{
    if(!r[v])throw new Error('no Print button on the '+v+' view');});
  if(!r.landscape)throw new Error('the print rules do not ask for landscape');
  if(!r.hidesControls)throw new Error('the controls are not hidden when printing');
});
/* 🐛 A FOURTH VIEW AND A PRINT BUTTON ON ONE PHONE ROW. Three already pushed
   List past the gutter once; this measures the PAGE's own width, not the
   buttons, because that is what the earlier test got wrong. */
await step('four views and Print still fit a phone',async()=>{
  for(const w of [320,375,390]){
    const p2=await open({w,h:760});
    const r=await p2.evaluate(()=>{S.view='overview';render();
      return {doc:document.documentElement.scrollWidth,win:innerWidth,
              seg:document.querySelectorAll('[data-view]').length,
              print:!!document.querySelector('[data-rmprint]')};});
    await p2.close();
    if(r.doc>r.win+1)throw new Error('at '+w+'px the page is '+r.doc+'px wide — it overflows');
    if(r.print&&r.seg<3)throw new Error('at '+w+'px only '+r.seg+' view buttons are drawn');
  }
});
/* LONGEST AT THE TOP (Hannita, 2 Dec: "sort the items from biggest to
   smallest from top to bottom... Jesus 2027 should be at top bc it is the
   biggest range"). The lanes pack first-fit, so the order they are fed in is
   the order they stack — and unsorted, a one-day entry that happened to come
   first took the top line while the thing running the whole quarter sat
   under it. */
await step('the longest run in a row takes the top lane',async()=>{
  const r=await p.evaluate(()=>{
    S.range=qRange(2027,1); S.rmZoom=1;
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e||d,allDay:true});
    // fed shortest-first on purpose: the old code stacked them in this order
    EVENTS.push(mk('ln1','One Day Thing','2027-01-05'));
    EVENTS.push(mk('ln2','Three Week Thing','2027-01-06','2027-01-27'));
    EVENTS.push(mk('ln3','Whole Quarter Thing','2027-01-02','2027-03-30'));
    render();
    const row=document.querySelector('.rm-rowbody');
    const lanes=[...document.querySelectorAll('.rm-rowbody')].map(b=>
      [...b.querySelectorAll('.rm-lane')].map(L=>[...L.querySelectorAll('.rm-ev')]
        .map(x=>x.getAttribute('aria-label')||'')));
    const la=lanes.find(ls=>ls.some(L=>L.some(t=>/Whole Quarter/.test(t))))||[];
    EVENTS=EVENTS.filter(e=>!/^cal:ln[123]$/.test(e.id)); render();
    return {top:(la[0]||[]).join(' | '), lanes:la.map(L=>L.join(' | '))};});
  if(!/Whole Quarter Thing/.test(r.top))
    throw new Error('the top lane is "'+r.top+'" — the longest run is not on it. Lanes: '+JSON.stringify(r.lanes));
});

/* 🐛 SAFARI SENDS A PINCH AS gesture*, NOT AS ctrl+wheel (Hannita, 2 Dec:
   "it is working great with the button but not with my trackpad"). That is
   the shape of it exactly: the buttons go through the click handler, and the
   gesture went through a wheel listener Safari never fires for a pinch — so
   the page zoomed and the roadmap sat still. */
await step('a trackpad pinch zooms the roadmap, spread and squeeze',async()=>{
  const r=await p.evaluate(async()=>{
    S.range=qRange(2027,1); S.rmZoom=1; render();
    // the scroller is replaced on every render, so re-read it each time
    const fire=(t,scale)=>{const ev=new Event(t,{bubbles:true,cancelable:true});ev.scale=scale;
      document.querySelector('.rm-wrap').dispatchEvent(ev);};
    const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    fire('gesturestart',1); fire('gesturechange',1.2); fire('gesturechange',1.44);
    await settle(); const spread=S.rmZoom; fire('gestureend',1.44);
    fire('gesturestart',1); fire('gesturechange',0.8);
    await settle(); const squeeze=S.rmZoom; fire('gestureend',0.8);
    // and a gesture that starts outside the roadmap is the browser's own
    S.rmZoom=1; render();
    const ev=new Event('gesturestart',{bubbles:true,cancelable:true}); ev.scale=1;
    document.body.dispatchEvent(ev);
    const ev2=new Event('gesturechange',{bubbles:true,cancelable:true}); ev2.scale=2;
    document.body.dispatchEvent(ev2);
    await settle(); const outside=S.rmZoom;
    S.rmZoom=1; render();
    return {spread:+spread.toFixed(3),squeeze:+squeeze.toFixed(3),outside};});
  /* AND IT MOVES FURTHER THAN THE FINGERS (Hannita, 2 Dec: "it only goes up
     like 1 percent at a time and i want to have bigger jumps"). Following
     Safari's `scale` 1:1 means a full spread barely doubles on a grid this
     wide, and each event creeps a percent. 1.44 of finger travel must be
     worth appreciably more than 1.44 of zoom. */
  if(!(r.spread>2))throw new Error('a 1.44 spread only reached '+r.spread+'× — the pinch is following the fingers 1:1');
  if(!(r.spread>1.3))throw new Error('spreading two fingers did not zoom in: '+r.spread);
  if(!(r.squeeze<r.spread))throw new Error('squeezing did not zoom back out: '+r.squeeze);
  if(r.outside!==1)throw new Error('a pinch outside the roadmap zoomed it: '+r.outside);
});

await step('one mouse-wheel notch cannot jump the whole zoom range',async()=>{
  const r=await p.evaluate(async()=>{
    const w=document.querySelector('.rm-wrap');
    if(!w)return {err:'no roadmap scroller'};
    const notch=async dy=>{ S.rmZoom=1;
      w.dispatchEvent(new WheelEvent('wheel',{deltaY:dy,ctrlKey:true,bubbles:true,cancelable:true}));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return S.rmZoom; };
    return {inZoom:await notch(-100), out:await notch(100)};});
  if(r.err)throw new Error(r.err);
  if(!(r.inZoom>1))throw new Error('a wheel notch did not zoom in at all: '+r.inZoom);
  if(r.inZoom>1.6001)throw new Error('one notch jumped to '+r.inZoom+'× — the clamp is gone');
  if(r.out<0.6249)throw new Error('one notch out dropped to '+r.out+'× — the clamp is gone');
  await p.evaluate(()=>{S.rmZoom=1;render();});
});

/* 🐛 A short bar prints its name beside itself, but only where there IS a gap
   before the next entry. Back to back with nothing wide enough, the old rule
   emitted neither and the bar was blank everywhere on the page — and a phone
   has no hover to recover it with. */
await step('a bar always has its name somewhere on the page',async()=>{
  const r=await p.evaluate(()=>{
    // ids are deliberately distinctive: cal:n1/cal:n2 belong to the NYC test
    EVENTS.push({id:'cal:gap1',graphId:'gap1',cal:'mosaic',type:'cal',
      title:'Campus Leads Strategy Meeting',date:'2027-01-02',dateEnd:'2027-01-06',allDay:true});
    EVENTS.push({id:'cal:gap2',graphId:'gap2',cal:'mosaic',type:'cal',
      title:'Baptism Sunday Preparation',date:'2027-01-07',dateEnd:'2027-01-11',allDay:true});
    // zoomed out, nothing is wide enough to hold its own name, so every bar
    // depends on the label beside it — and back-to-back entries have no gap
    S.rmZoom=0.6; render();
    const seen=t=>[...document.querySelectorAll('.rm-ev,.rm-lab')]
      .some(b=>b.textContent.replace(/US HOLIDAY/,'').includes(t));
    // and the general invariant, over the whole roadmap: no bar is nameless
    const nameless=[...document.querySelectorAll('.rm-ev')].filter(b=>{
      if(b.textContent.replace(/US HOLIDAY/,'').trim())return false;
      const lab=[...document.querySelectorAll('.rm-lab')]
        .some(l=>l.dataset.ev===b.dataset.ev&&l.textContent.trim());
      return !lab;
    }).map(b=>b.getAttribute('aria-label')||'(no label)');
    return {first:seen('Campus Leads Strategy Meeting'),
      second:seen('Baptism Sunday Preparation'),nameless};});
  if(!r.first||!r.second)
    throw new Error('a back-to-back bar prints no name at all (first:'+r.first+' second:'+r.second+')');
  if(r.nameless.length)
    throw new Error(r.nameless.length+' bar(s) print no name anywhere: '+r.nameless.slice(0,3).join(' | '));
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^cal:gap[12]$/.test(e.id));S.rmZoom=1;render();});
});

/* A TRIP IS ONE BAR (Hannita, 1 Dec: "everything is just in one line, like
   South Carolina... and then in that is like all the calendar details. But it
   should just be like one item that goes through all the days"). */
await step('ERM travel gathers a trip into one bar, with its nights on the card',async()=>{
  const r=await p.evaluate(()=>{
    CAL_RIGHTS.can_edit=true;
    // the roadmap draws the chosen period, so say which one these fall in
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:sc','South Carolina','2027-03-12','2027-03-15'));
    EVENTS.push(mk('erwin:hot','Canopy Hotel','2027-03-13'));
    EVENTS.push(mk('erwin:din','Dinner with the team','2027-03-14'));
    // NOT part of it: a day later, outside the span
    EVENTS.push(mk('erwin:az','Jeff Jobe Event in AZ','2027-03-16'));
    render();
    const cards=rmCards();
    const trip=cards.find(c=>c.rmTrip&&/South Carolina/.test(c.title||''));
    const bars=[...document.querySelectorAll('.rm-ev,.rm-lab')]
      .map(b=>(b.getAttribute('aria-label')||b.textContent||'').trim());
    return {
      made:!!trip,
      row:trip?rmRow(trip):null,  // asserted below
      span:trip?trip.date+'..'+trip.dateEnd:null,
      nights:trip?trip.trip.map(x=>x.title):[],
      canDrag:trip?rmCanDrag(trip):null,
      marked:!!document.querySelector('.rm-ev[data-trip]'),
      // the hotel and the dinner are off the chart as bars of their own
      hotelBar:bars.some(t=>/Canopy Hotel/.test(t)),
      dinnerBar:bars.some(t=>/Dinner with the team/.test(t)),
      // and the Arizona event, outside the span, is untouched
      azBar:bars.some(t=>/Jeff Jobe/.test(t)),
      azCard:cards.some(c=>/Jeff Jobe/.test(c.title||'')&&!c.rmTrip),
      };});
  if(!r.made)throw new Error('no trip was gathered for South Carolina');
  if(r.row!=='erm')throw new Error('the trip landed in '+r.row+', not ERM Travel');
  if(r.span!=='2027-03-12..2027-03-15')throw new Error('the trip bar does not run the whole trip: '+r.span);
  if(r.nights.length!==3)throw new Error('the card carries '+r.nights.length+' entries, expected 3: '+r.nights.join(' | '));
  if(!r.nights.some(t=>/Canopy Hotel/.test(t))||!r.nights.some(t=>/Dinner/.test(t)))
    throw new Error('a night is missing from the card: '+r.nights.join(' | '));
  if(r.hotelBar||r.dinnerBar)throw new Error('the nights still draw their own bars');
  if(r.canDrag)throw new Error('the trip is draggable — a drag would move one event and strand the rest');
  if(!r.marked)throw new Error('the trip bar is not marked, so the drag cannot tell it from its anchor');
  if(!r.azBar||!r.azCard)throw new Error('an event OUTSIDE the trip was swallowed by it');
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^erwin:(sc|hot|din|az)$/.test(e.id));
    S.range=qRange(2027,1);render();});
});

/* 🐛 THE TEST THAT WAS MISSING, and the reason the feature shipped dead.
   The first version read the trip off the DATA and never rendered the card,
   so it was green while tripBox() threw on its very first row — fmtRange
   takes date STRINGS and was handed Date objects, so pageEvent() blew up
   before the dialog was written. Clicking a trip bar did nothing at all,
   and the nights were off the chart with nowhere left to read them.
   So: click the real bar and assert the rows are on the real card. */
await step('a trip card opens and lists its nights',async()=>{
  await p.evaluate(()=>{
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:sc2','South Carolina','2027-03-12','2027-03-15'));
    EVENTS.push(mk('erwin:hot2','Canopy Hotel','2027-03-13'));
    EVENTS.push(mk('erwin:din2','Dinner with the team','2027-03-14'));
    render();});
  const errs=[]; const onErr=e=>errs.push(e.message); p.on('pageerror',onErr);
  const bar=await p.evaluateHandle(()=>[...document.querySelectorAll('.rm-ev[data-trip]')]
    .find(b=>/South Carolina/.test(b.getAttribute('aria-label')||'')));
  const el=bar.asElement();
  if(!el){p.off('pageerror',onErr);throw new Error('no trip bar was drawn');}
  await el.click();
  await p.waitForTimeout(250);
  const r=await p.evaluate(()=>({
    open:!!document.querySelector('#cardWrap.open')||S.cardOpen===true,
    rows:[...document.querySelectorAll('.tripitem')].map(b=>b.textContent.trim()),
    body:(document.getElementById('cardBody')||{}).innerHTML?.length||0}));
  p.off('pageerror',onErr);
  if(errs.length)throw new Error('opening the trip card threw: '+errs[0]);
  if(!r.body)throw new Error('the card body is empty — pageEvent produced nothing');
  if(r.rows.length!==3)throw new Error(r.rows.length+' nights on the card, expected 3: '+r.rows.join(' | '));
  if(!r.rows.some(t=>/Canopy Hotel/.test(t)))throw new Error('the hotel is not on the card: '+r.rows.join(' | '));
  if(!r.rows.some(t=>/Mar/.test(t)))throw new Error('no dates on the rows: '+r.rows.join(' | '));
  await p.evaluate(()=>{S.cardOpen=false;
    const w=document.getElementById('cardWrap'); if(w)w.classList.remove('open');
    EVENTS=EVENTS.filter(e=>!/^erwin:(sc2|hot2|din2)$/.test(e.id));
    S.range=qRange(2027,1);render();});
});

/* 🐛 A TRIP CARRIES ITS PARTS' PENDING STATE, OR THE FILTER DELETES IT.
   isPendingE() reads (e.parts||[e]).some(x=>x.pending) and a trip sets
   parts:null, so a trip of proposed dates read as approved: Still pending
   drew no bar and counted 0, and took its nights down with it because
   rmCards() had already folded them in. Every entry on the 2027 calendar is
   proposed, so that is the whole ERM Travel row gone, under a subtitle saying
   there is nothing there. Found by the pre-merge review of PR #19. */
await step('a trip of proposed dates is still there under "Still pending"',async()=>{
  const r=await p.evaluate(()=>{
    CAL_RIGHTS.can_edit=true;
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e,pend)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true,pending:!!pend});
    EVENTS.push(mk('erwin:sc4','Carolina Trip?','2027-03-20','2027-03-23',true));
    EVENTS.push(mk('erwin:hot4','Canopy Hotel?','2027-03-21',null,true));
    EVENTS.push(mk('erwin:din4','Dinner with the team?','2027-03-22',null,true));
    const out={};
    const trip=rmCards().find(c=>c.rmTrip&&/Carolina Trip/.test(c.title||''));
    out.made=!!trip; out.pending=trip?!!isPendingE(trip):null;
    S.state='pending'; render();
    out.barsPending=[...document.querySelectorAll('.rm-ev')]
      .filter(b=>/Carolina Trip/.test(b.getAttribute('aria-label')||'')).length;
    out.sub=(document.querySelector('.rm-sub')||{}).textContent||'';
    S.state='done'; render();
    out.barsApproved=[...document.querySelectorAll('.rm-ev')]
      .filter(b=>/Carolina Trip/.test(b.getAttribute('aria-label')||'')).length;
    S.state='all'; EVENTS=EVENTS.filter(e=>!/^erwin:(sc4|hot4|din4)$/.test(e.id));
    S.range=qRange(2027,1); render();
    return out;});
  if(!r.made)throw new Error('no trip was gathered');
  if(!r.pending)throw new Error('a trip of three proposed dates reads as approved');
  if(r.barsPending!==1)throw new Error('Still pending drew '+r.barsPending+' bars for a proposed trip');
  if(r.barsApproved!==0)throw new Error('Approved drew a trip that is entirely proposed');
});

/* AND A TRIP IS NOT AN EXCUSE TO SHOW STAFF NOISE. Everything on Erwin's
   calendar lands in ERM Travel, so a birthday or somebody's day off falling
   inside a trip's dates was gathered into it and listed on the card as
   itinerary. Also 🐛 the curly apostrophe: RM_STAFF took "b'day" and "b-day"
   and not "b’day", which is what Outlook's autocorrect writes. */
await step("a birthday inside a trip's dates is not part of the trip",async()=>{
  const r=await p.evaluate(()=>{
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:sc5','Georgia Trip','2027-03-20','2027-03-23'));
    EVENTS.push(mk('erwin:hot5','Marriott Atlanta','2027-03-21'));
    EVENTS.push(mk('erwin:bd5','David Arcos\u2019 b\u2019day','2027-03-21'));
    EVENTS.push(mk('erwin:pto5','Sarah PTO','2027-03-22'));
    const trip=rmCards().find(c=>c.rmTrip&&/Georgia Trip/.test(c.title||''));
    const out={made:!!trip,nights:trip?trip.trip.map(x=>x.title):[],
      curlyIsStaff:rmIsStaff(EVENTS.find(e=>e.id==='erwin:bd5')),
      curlyRow:rmRow(EVENTS.find(e=>e.id==='erwin:bd5'))};
    EVENTS=EVENTS.filter(e=>!/^erwin:(sc5|hot5|bd5|pto5)$/.test(e.id));
    S.range=qRange(2027,1); render();
    return out;});
  if(!r.made)throw new Error('no trip was gathered');
  if(!r.curlyIsStaff)throw new Error("a b\u2019day with a curly apostrophe is not read as staff noise, and sat in "+r.curlyRow);
  const bad=r.nights.filter(t=>/b\u2019day|PTO/.test(t));
  if(bad.length)throw new Error('the trip card lists somebody\'s birthday or day off as itinerary: '+bad.join(' | '));
});

/* 🐛 AND A REAL DRAG, because rmCanDrag(card) was the wrong thing to ask.
   The trip bar's data-ev is the ANCHOR's id, which rmCards() has just folded
   away — so the lookup fell through to the raw EVENTS row and the rmTrip
   guard was never consulted. A 90px drag wrote a new date to Outlook and
   left the nights behind. */
await step('dragging a trip bar writes nothing to Outlook',async()=>{
  await p.evaluate(()=>{
    CAL_RIGHTS.can_edit=true;
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:sc3','South Carolina','2027-03-12','2027-03-18'));
    EVENTS.push(mk('erwin:hot3','Canopy Hotel','2027-03-13'));
    render();});
  const h=await p.evaluateHandle(()=>[...document.querySelectorAll('.rm-ev[data-trip]')]
    .find(b=>/South Carolina/.test(b.getAttribute('aria-label')||'')));
  const el=h.asElement();
  if(!el)throw new Error('no trip bar to drag');
  const bx=await el.boundingBox();
  // the guard itself, checked while the drag would still be live: after
  // mouse-up RMDRAG.on is cleared either way, so asserting it then proves
  // nothing about whether a drag ever began
  const began=await p.evaluate(()=>{
    const b=document.querySelector('.rm-ev[data-trip]');
    RMDRAG.on=null;
    let started=false;
    try{ rmDragStart({clientX:0,clientY:0,preventDefault(){},pointerId:9,button:0},b); }
    catch(err){ started=true; }   // reached setPointerCapture: it got past the guard
    started=started||!!RMDRAG.on;
    RMDRAG.on=null; return started;});
  if(began)throw new Error('a drag began on a trip bar — it would move the anchor and strand the nights');
  calls.length=0;
  await p.mouse.move(bx.x+bx.width/2,bx.y+bx.height/2);
  await p.mouse.down();
  await p.mouse.move(bx.x+bx.width/2+90,bx.y+bx.height/2,{steps:8});
  await p.waitForTimeout(80);
  await p.mouse.up();
  await p.waitForTimeout(400);
  const moves=calls.filter(c=>JSON.stringify(c).includes('"move"'));
  if(moves.length)throw new Error('the drag wrote to Outlook: '+JSON.stringify(moves[0]));
  const stillThere=await p.evaluate(()=>{
    const e=EVENTS.find(x=>x.id==='erwin:sc3');
    return e?e.date+'..'+e.dateEnd:'gone';});
  if(stillThere!=='2027-03-12..2027-03-18')
    throw new Error('the anchor moved anyway: '+stillThere);
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^erwin:(sc3|hot3)$/.test(e.id));
    S.range=qRange(2027,1);render();});
});

/* 🐛 Hiding ONE name took three entries off the roadmap, with no count and
   no trace, because the hidden list was applied after the grouping. */
await step('hiding a trip hides the trip, not its nights',async()=>{
  const r=await p.evaluate(()=>{
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:sc4','South Carolina','2027-03-12','2027-03-15'));
    EVENTS.push(mk('erwin:hot4','Canopy Hotel','2027-03-13'));
    EVENTS.push(mk('erwin:din4','Dinner with the team','2027-03-14'));
    render();
    const before=[...document.querySelectorAll('.rm-ev,.rm-lab')]
      .map(b=>(b.getAttribute('aria-label')||b.textContent||'')).join('|');
    RM_HIDDEN.add(normTitle('South Carolina'));
    render();
    const after=[...document.querySelectorAll('.rm-ev,.rm-lab')]
      .map(b=>(b.getAttribute('aria-label')||b.textContent||'')).join('|');
    RM_HIDDEN.delete(normTitle('South Carolina'));
    return {tripBefore:/South Carolina/.test(before),
      tripAfter:/South Carolina/.test(after),
      hotelAfter:/Canopy Hotel/.test(after),
      dinnerAfter:/Dinner with the team/.test(after)};});
  if(!r.tripBefore)throw new Error('the trip was not drawn to begin with');
  if(r.tripAfter)throw new Error('hiding it did not hide it');
  if(!r.hotelAfter||!r.dinnerAfter)
    throw new Error('hiding the trip took its nights with it — hotel:'+r.hotelAfter+' dinner:'+r.dinnerAfter);
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^erwin:(sc4|hot4|din4)$/.test(e.id));
    S.range=qRange(2027,1);render();});
});

/* "Mosaic Team Night" on Erwin's calendar and "Team Night" on the Mosaic one
   are ONE evening (Hannita, 1 Dec: "I still see tonight in both Irwin Calendar
   row and the Mosaic LA row... consolidate that in the roadmap to only show in
   the Mosaic LA row"). The cross-calendar rule was anchored to the FRONT of
   the longer name, and the word they share is at the end. */
await step('a shared name joins two copies, and short words still cannot',async()=>{
  const r=await p.evaluate(()=>{
    const mk=(id,cal,title,d,e)=>({id,cal,type:cal==='erwin'?'erwin':'other',
      title,date:d,dateEnd:e||d,allDay:true,graphId:id});
    const joins=(A,B)=>rmTitleLink([A,B]).length>0;
    return {
      // the ask: the shared name sits at the END of the longer one
      teamNight:joins(mk('a','mosaic','Team Night?','2027-01-31'),
                      mk('b','erwin','Mosaic Team Night','2027-01-31')),
      // one trip, two names, neither containing the other
      salvador:joins(mk('c','mosaic','El Salvador — Erwin and Kim','2027-02-22','2027-02-26'),
                     mk('d','erwin','El Salvador with Compassion','2027-02-22','2027-02-26')),
      // GUARD 1: a 3-letter name must not reach inside a longer one
      nyc:joins(mk('e','mosaic','NYC?','2027-01-26'),
                mk('f','erwin','Mosaic NYC Launch','2027-01-26')),
      // GUARD 2: two different calls on ONE day are not one trip
      arena:joins(mk('g','mosaic','Arena Call Business Focus','2027-01-05'),
                  mk('h','erwin','Arena Call Ministry Focus','2027-01-05')),
      // GUARD 3: a shared opening over DIFFERENT runs is two things
      houses:joins(mk('i','mosaic','Mosaic Team Houses','2027-01-04','2027-01-30'),
                   mk('j','erwin','Mosaic Team Retreat','2027-01-04','2027-01-12')),
      // and the old behaviour, unchanged
      prefix:joins(mk('k','mosaic','Only Spirit','2027-01-03'),
                   mk('l','erwin','Only Spirit Tour','2027-01-03'))};});
  if(!r.teamNight)throw new Error('"Team Night" did not join "Mosaic Team Night"');
  if(!r.salvador)throw new Error('the two El Salvador entries did not join');
  if(!r.prefix)throw new Error('the existing prefix rule stopped working');
  if(r.nyc)throw new Error('a 3-letter name reached inside a longer one');
  if(r.arena)throw new Error('two different Arena calls on one day were merged');
  if(r.houses)throw new Error('a shared opening over different date runs was merged');
});

/* 🐛 AND THE CARD MUST SAY SO. The roadmap joined the two bars and then the
   CARD was rebuilt with the strict rule, so it read "Lives on: Mosaic
   Calendar" and offered to add the event to Erwin's calendar — where it
   already was. Taking that offer writes a third copy of an event we had just
   consolidated (Hannita, 2 Dec: "why is it not showing that it is already in
   erwin's calendar?"). The card merges the way its view merged, and the
   Calendar's own card must NOT: the loose rule is the roadmap's alone. */
await step("a card opened from the roadmap says it lives on both calendars",async()=>{
  const r=await p.evaluate(()=>{
    S.range=qRange(2027,1);
    EVENTS.push({id:'cal:tn',graphId:'tn',cal:'mosaic',type:'cal',title:'Team Night?',
      date:'2027-01-31',dateEnd:'2027-01-31',allDay:true,pending:true});
    EVENTS.push({id:'erwin:tn2',graphId:'tn2',cal:'erwin',type:'erwin',title:'Mosaic Team Night',
      date:'2027-01-31',dateEnd:'2027-01-31',allDay:true});
    CAL_RIGHTS.see_erwin=true; CAL_RIGHTS.can_edit=true;
    const out={};
    S.view='roadmap';
    const rc=cardOf('cal:tn');
    out.roadParts=(rc.parts||[rc]).map(x=>x.cal).sort();
    out.roadBox=livesOnBox(rc);
    S.view='month';
    const mc=cardOf('cal:tn');
    out.monthParts=(mc.parts||[mc]).map(x=>x.cal).sort();
    S.view='roadmap';
    EVENTS=EVENTS.filter(e=>!/^(cal:tn|erwin:tn2)$/.test(e.id)); render();
    return out;});
  if(r.roadParts.join()!=='erwin,mosaic')
    throw new Error('the roadmap card holds '+r.roadParts.join('/')+' — it does not know about Erwin\'s copy');
  if(!/Erwin/.test(r.roadBox))throw new Error('"Lives on" does not name Erwin\'s calendar: '+r.roadBox);
  if(/Add to Erwin/.test(r.roadBox))
    throw new Error('it offers to add the event to a calendar it is already on — that writes a third copy');
  if(r.monthParts.join()!=='mosaic')
    throw new Error("the Calendar's own card used the roadmap's loose rule: "+r.monthParts.join('/'));
});

/* 🐛 MOSAIC'S OWN FESTIVAL IS MOSAIC'S. "festival" was a city word, and
   RM_CITY is asked first, so Easter Festival — on the planning board AND on
   calendar@mosaic.org — was drawn in Other as something the city was doing
   (Hannita, 2 Dec: "easter festival is on our planning board this needs to be
   on the mosaic LA calendar"). The US Open mistake in reverse. A city
   festival is named after itself. */
await step("Mosaic's own festival is Mosaic LA's, the city's festivals are not",async()=>{
  const r=await p.evaluate(()=>{
    const t=(title)=>({title,date:'2027-03-27',dateEnd:'2027-03-27',cal:'mosaic',type:'cal',campus:'LA'});
    return {easter:rmRow(t('Easter Festival')),
      kids:rmRow(t('Kids Easter Festival')),
      coachella:rmRow(t('Coachella')),
      film:rmRow(t('LA Film Festival')),
      marathon:rmRow(t('LA Marathon')),
      usopen:rmRow(t('US Open'))};});
  if(r.easter!=='la')throw new Error('Easter Festival landed in '+r.easter+', not Mosaic LA');
  if(r.kids!=='la')throw new Error('Kids Easter Festival landed in '+r.kids);
  ['coachella','film','marathon','usopen'].forEach(k=>{
    if(r[k]!=='other')throw new Error("the city's "+k+' landed in '+r[k]+', not Other');});
});

/* FIVE PERSONAL DATES STAY, AND ONLY FIVE (Hannita, 1 Dec). Erwin's calendar
   carries dozens of birthdays; these are the ones that belong on a roadmap. */
await step('five personal dates stay in Other, every other birthday does not',async()=>{
  const r=await p.evaluate(()=>{
    const c=t=>({title:t,date:'2027-01-06',dateEnd:'2027-01-06',cal:'erwin',type:'erwin'});
    const keep=["Erwin & Kim's Anniversary (1984)","Mariah's Bday (1992)","Erwin's Bday",
                "Kim's Bday","Aaron's Bday"];
    const drop=["Mariah's wedding anniversary - 2016","David Arcos' b-day","Duffy's birthday",
                "Andres Gonzales Bday","Chris Williamson's Bday","Tom Corley's Bday (1960)"];
    return {kept:keep.filter(t=>!rmIsStaff(c(t))),
            keptRows:[...new Set(keep.map(t=>rmRow(c(t))))],
            shownAnyway:drop.filter(t=>!rmIsStaff(c(t)))};});
  if(r.kept.length!==5)throw new Error('only '+r.kept.length+' of the five are shown: '+r.kept.join(' | '));
  if(r.keptRows.join()!=='other')throw new Error('they landed in '+r.keptRows.join('/')+', not Other');
  if(r.shownAnyway.length)
    throw new Error('a birthday that should stay hidden is showing: '+r.shownAnyway.join(' | '));
});

/* The rule that saves a real event from being read as somebody's hotel. */
await step('a trip never swallows a shared event or another trip',async()=>{
  const r=await p.evaluate(()=>{
    S.range={from:'2027-03-01',to:'2027-03-31'};
    const mk=(id,cal,title,d,e)=>({id,graphId:id.split(':')[1],cal,type:cal==='erwin'?'erwin':'cal',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:tr2','erwin','Brazil','2027-03-20','2027-03-27'));
    // one legitimate night, so a trip actually forms and the refusals below
    // are proved against a real trip rather than against nothing
    EVENTS.push(mk('erwin:fas','erwin','Hotel Fasano','2027-03-21'));
    // on BOTH calendars, so somebody put it there on purpose
    EVENTS.push(mk('erwin:shared','erwin','Global Leaders Call','2027-03-22'));
    EVENTS.push(mk('cal:shared','mosaic','Global Leaders Call','2027-03-22'));
    // a multi-day run inside the trip is its own thing, not a detail
    EVENTS.push(mk('erwin:inner','erwin','Sao Paulo Sessions','2027-03-23','2027-03-25'));
    // same length as the anchor: not a detail of it
    EVENTS.push(mk('erwin:eq','erwin','Equal Length Run','2027-03-20','2027-03-27'));
    render();
    const cards=rmCards();
    const trip=cards.find(c=>c.rmTrip&&/Brazil/.test(c.title||''));
    return {made:!!trip,
      nights:trip?trip.trip.map(x=>x.title):[],
      sharedKept:cards.some(c=>/Global Leaders Call/.test(c.title||'')&&!c.rmTrip),
      innerKept:cards.some(c=>/Sao Paulo Sessions/.test(c.title||'')&&!c.rmTrip),
      // an EQUALLY long run must stay its own card — whichever of the two
      // becomes the anchor, the other must not be folded away into it
      equalKept:cards.some(c=>/Equal Length Run/.test(c.title||''))
             && cards.some(c=>/Brazil/.test(c.title||''))};});
  // the swallow checks were guarded on r.made, so with the feature deleted
  // they were all vacuously true and the test proved nothing
  if(!r.made)throw new Error('no trip formed, so this test is checking nothing');
  if(!r.nights.some(t=>/Hotel Fasano/.test(t)))
    throw new Error('the trip did not even gather its own night: '+r.nights.join(' | '));
  if(r.nights.some(t=>/Global Leaders Call/.test(t)))
    throw new Error('a shared event was swallowed into the trip');
  // a SHORTER multi-day run inside the trip IS part of it — "Studio Church
  // Greensville, SC" runs two days inside the four-day South Carolina trip
  if(!r.nights.some(t=>/Sao Paulo/.test(t)))
    throw new Error('a shorter multi-day run inside the trip was left out of it');
  if(!r.sharedKept)throw new Error('the shared event vanished');
  if(r.innerKept)throw new Error('the shorter run is still drawing its own bar as well');
  if(!r.equalKept)throw new Error('two runs of the same length swallowed each other — '+JSON.stringify(r.dbg));
  await p.evaluate(()=>{EVENTS=EVENTS.filter(e=>!/^(erwin:(tr2|fas|shared|inner|eq)|cal:shared)$/.test(e.id));
    S.range=qRange(2027,1);render();});
});

/* The corner announces itself as a button, so it has to answer Enter. */
await step('the period corner works from the keyboard',async()=>{
  const r=await p.evaluate(()=>{
    S.rmRow='arena'; render();
    const c=document.querySelector('.rm-corner[role="button"][data-rmrow]');
    if(!c)return {err:'the corner is not exposed as a button while a row is focused'};
    c.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    const after=S.rmRow;
    // and with nothing focused it must NOT claim to be a button
    return {after,stillButton:!!document.querySelector('.rm-corner[role="button"]')};});
  if(r.err)throw new Error(r.err);
  if(r.after!=='')throw new Error('Enter on the corner did nothing: row is still '+r.after);
  if(r.stillButton)throw new Error('the corner announces itself as a button with nothing to clear');
});

console.log('--- "and also be able to select default view" ---');
await step('the chosen section is where the portal opens, and rubbish falls back to Home',async()=>{
  const r=await p.evaluate(()=>{
    const o={};
    ME.app_access={roadmap:true};
    ME.default_section=null;      o.unset=defaultSection();
    ME.default_section='numbers'; o.set=defaultSection();
    ME.default_section='nonsense';o.junk=defaultSection();
    return o;});
  if(r.unset!=='home')throw new Error('unset gave '+r.unset);
  if(r.set!=='numbers')throw new Error('a chosen section gave '+r.set);
  if(r.junk!=='home')throw new Error('an unknown section gave '+r.junk);
});
// It is a preference, not a permission: taking the section away must not leave
// a way back into it.
await step('a section taken away stops being the landing page',async()=>{
  const r=await p.evaluate(()=>{ME.default_section='roadmap';
    const granted=(ME.app_access={roadmap:true},defaultSection());
    // an admin now gets roadmap from their role, so "taken away" has to be
    // the explicit override rather than simply having no overrides at all
    const revoked=(ME.app_access={roadmap:false},defaultSection());
    return {granted,revoked};});
  if(r.granted!=='roadmap')throw new Error('granted gave '+r.granted);
  if(r.revoked!=='home')throw new Error('revoked still lands on '+r.revoked);
});
// P1 from Codex: PATH_SECTION["/"] is "home", which is always allowed, so the
// first branch ran and the branch that honours the preference was unreachable.
// defaultSection() was right and never consulted — the feature did nothing.
await step('opening the bare / actually lands on the chosen section',async()=>{
  const q=await open();
  await q.evaluate(()=>{ME.app_access={roadmap:true};ME.default_section='numbers';});
  const r=await q.evaluate(()=>{S.section='home';bootLanding('/');return {s:S.section,path:location.pathname};});
  if(r.s!=='numbers')throw new Error('/ landed on '+r.s+', not the chosen section');
  if(r.path!=='/metrics')throw new Error('the address bar still says '+r.path);
  const deep=await q.evaluate(()=>{S.section='home';bootLanding('/calendar');return S.section;});
  if(deep!=='calendar')throw new Error('a deep link was overridden by the preference: '+deep);
  const gone=await q.evaluate(()=>{ME.app_access={roadmap:false};ME.default_section='roadmap';S.section='home';bootLanding('/');return S.section;});
  if(gone!=='home')throw new Error('a section they may not see was still opened: '+gone);
  await q.close();
});
/* The two Calendar defaults an admin can set for somebody (Hannita, 1 Dec).
   They are PREFERENCES: the whole point of these assertions is that neither
   can hand anybody something they may not already have. */
await step('the opening view is honoured, and grants nothing',async()=>{
  const r=await p.evaluate(()=>{
    const out={};
    ME.app_access={roadmap:true};
    ME.calendar_view='roadmap'; out.withTick=calendarView();
    // the same stored choice, for somebody who may NOT see the Roadmap
    ME.app_access={roadmap:false}; out.withoutTick=calendarView();
    ME.calendar_view='list';     out.list=calendarView();
    ME.calendar_view=null;       out.unset=calendarView();
    ME.calendar_view='nonsense'; out.junk=calendarView();
    ME.app_access=null; ME.calendar_view=null;
    return out;});
  if(r.withTick!=='roadmap')throw new Error('a chosen Roadmap view was not honoured: '+r.withTick);
  if(r.withoutTick)throw new Error('choosing Roadmap granted it to somebody without access: '+r.withoutTick);
  if(r.list!=='list')throw new Error('List was not honoured: '+r.list);
  if(r.unset)throw new Error('an unset preference invented one: '+r.unset);
  if(r.junk)throw new Error('a stored value that is not a view was honoured: '+r.junk);
});

// calendarView() answering correctly proves nothing on its own: the Calendar
// has to ASK it. Everything above here called it directly, so the one line in
// render() that reads it was unasserted and could be deleted with the suite
// still green — which is exactly how a preference stops working silently.
await step('the Calendar actually opens on the chosen view',async()=>{
  const r=await p.evaluate(()=>{
    const out={};
    ME.app_access={roadmap:true}; ME.calendar_view='roadmap';
    S.viewPicked=false; S.section='calendar'; render(); out.chosen=S.view;
    // picking a view by hand wins from then on, as the phone default already does
    S.viewPicked=true; S.view='list'; render(); out.afterPicking=S.view;
    // and the same stored choice may not open a Roadmap they cannot see
    ME.app_access={roadmap:false}; S.viewPicked=false; render(); out.noAccess=S.view;
    ME.app_access=null; ME.calendar_view=null; S.viewPicked=false; S.section='calendar'; render();
    return out;});
  if(r.chosen!=='roadmap')throw new Error('it did not open on the chosen view: '+r.chosen);
  if(r.afterPicking!=='list')throw new Error('the preference overrode a view picked by hand: '+r.afterPicking);
  if(r.noAccess!=='month')throw new Error('it opened on a Roadmap this person may not see: '+r.noAccess);
});

await step('the Calendar card carries the Roadmap switch and both defaults',async()=>{
  const r=await p.evaluate(()=>{
    const cal=SECTIONS.find(x=>x.id==='calendar');
    const html=calExtras({calendar_view:'list',calendar_campus:''},['calendar','roadmap']);
    const d=document.createElement('div'); d.innerHTML=html;
    const view=d.querySelector('[data-calview]');
    const off=document.createElement('div');
    off.innerHTML=calExtras({calendar_view:'',calendar_campus:''},['calendar']);
    return {hasCal:!!cal,
      road:!!d.querySelector('select.pu-yesno[data-app="roadmap"]'),
      roadYes:(d.querySelector('select.pu-yesno[data-app="roadmap"]')||{}).value,
      view:!!view, viewSel:view?view.value:null,
      campus:!!d.querySelector('[data-calcampus]'),
      // with no Roadmap access the option is there but cannot be chosen
      roadmapOptDisabled:(off.querySelector('[data-calview] option[value="roadmap"]')||{}).disabled};});
  if(!r.hasCal)throw new Error('no Calendar section');
  if(!r.road)throw new Error('the Roadmap switch is not inside the Calendar card');
  if(r.roadYes!=='yes')throw new Error('the Roadmap switch does not reflect the person: '+r.roadYes);
  if(!r.view||!r.campus)throw new Error('the Calendar card is missing a default control');
  if(r.viewSel!=='list')throw new Error('the stored view is not selected: '+r.viewSel);
  if(!r.roadmapOptDisabled)throw new Error('Roadmap can be chosen as the opening view without access to it');
});

/* 🐛 AND THE CONTROLS HAVE TO FIT THE CARD. .pa-in carries width:100%, so
   `flex:0 0 auto` took its basis from that and each select tried to be the
   full width of its row — running out past the card and over its own border
   (Hannita, 2 Dec: "the view is off for the road map options"). */
await step('the Calendar defaults fit inside the card',async()=>{
  const r=await p.evaluate(()=>{
    const box=document.createElement('div');
    box.className='pu-app'; box.style.cssText='width:560px;position:fixed;left:0;top:0;padding:14px';
    box.innerHTML=calExtras({calendar_view:'roadmap',calendar_campus:'all'},['calendar','roadmap']);
    document.body.appendChild(box);
    const lim=box.getBoundingClientRect().right-14;
    const out=[...box.querySelectorAll('select')].map(sel=>({
      k:(sel.closest('.pu-calrow')||{}).textContent||sel.className,
      over:Math.round(sel.getBoundingClientRect().right-lim),
      w:Math.round(sel.getBoundingClientRect().width)}));
    box.remove();
    return out;});
  const over=r.filter(x=>x.over>0.5);
  if(over.length)throw new Error(over.map(x=>x.k.trim()+' runs '+x.over+'px past the card').join('; '));
  if(r.some(x=>x.w<80))throw new Error('a control collapsed: '+JSON.stringify(r));
});

await step('the picker offers only what this person may see',async()=>{
  await p.evaluate(()=>{ME.app_access={roadmap:false};ME.default_section='numbers';S.section='profile';render();});
  await p.waitForSelector('#pfLands',{timeout:10000});
  const r=await p.evaluate(()=>{const s=document.getElementById('pfLands');
    return {opts:[...s.options].map(o=>o.value),sel:s.value};});
  if(r.opts.includes('roadmap'))throw new Error('offers a section they cannot see');
  if(!r.opts.includes('home'))throw new Error('Home is not on offer');
  if(r.sel!=='numbers')throw new Error('the current choice is not selected: '+r.sel);
});

console.log('--- the self-review on 96c87d5 (Codex was out of credits) ---');
/* The block above ends on Profile with the roadmap permission taken away, and
   a step that leaves that state makes every test after it read as a broken
   roadmap rather than a stale fixture — the same trap the "row filter is
   cleared" step was written for. Put the page back on the Calendar first. */
await step('the page is back on the Calendar, with the roadmap allowed',async()=>{
  const ok=await p.evaluate(()=>{
    ME.app_access={roadmap:true}; ME.default_section=null;
    S.section='calendar'; S.viewPicked=true; S.view='roadmap';
    S.range=qRange(2027,1); S.rmRow=''; S.rmHideRows=null; S.state='all';
    CAL_WINDOW={from:'2026-01-01',to:'2027-12-31'}; render(); CAL_WIDENING='';
    return !!document.querySelector('.rm-wrap');});
  if(!ok)throw new Error('the roadmap is not on screen, so nothing below is testing it');
});
/* Every one of these reproduces a finding from that review on the real page.
   Each fails with its own fix reverted and nothing else changed. */

/* 🐛 THE TWO RHYTHMS THE ROW EXISTS FOR, drawn — on BOTH views. The row test
   above asks the predicate; this asks the page, because rmIsStaff is applied
   separately by roadmapBody and by overviewBody. */
await step('the huddle and the staff meeting are drawn, on both roadmap views',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    const mk=(id,t,d)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title:t,date:d,dateEnd:d,allDay:true});
    ['2027-01-06','2027-01-13','2027-01-20'].forEach((d,i)=>EVENTS.push(mk('hud'+i,'Team Huddle',d)));
    ['2027-01-05','2027-01-12'].forEach((d,i)=>EVENTS.push(mk('smt'+i,'Staff Meeting',d)));
    S.range=qRange(2027,1); S.rmRow=''; S.rmHideRows=null; S.state='all';
    S.view='roadmap'; render();
    const bars=[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||'');
    S.view='overview'; render();
    const sec=[...document.querySelectorAll('.ov-sec')].find(x=>/Meeting Rhythms/.test(x.textContent));
    const chips=sec?[...sec.querySelectorAll('.ov-ev')].map(x=>x.textContent.trim()):[];
    EVENTS=EVENTS.filter(e=>!/^cal:(hud|smt)\d$/.test(e.id)); S.view=was; render();
    return {bars,chips};});
  if(!r.bars.some(t=>/Team Huddle/.test(t)))
    throw new Error('the huddle draws no bar on the Roadmap: '+r.bars.join(' | '));
  if(!r.bars.some(t=>/Staff Meeting/.test(t)))
    throw new Error('the staff meeting draws no bar on the Roadmap');
  if(!r.chips.some(t=>/Team Huddle/.test(t)))
    throw new Error('the huddle draws no chip in the Overview: '+r.chips.join(' | '));
  if(!r.chips.some(t=>/Staff Meeting/.test(t)))
    throw new Error('the staff meeting draws no chip in the Overview');
});

/* 🐛 A CARD OPENED FROM THE OVERVIEW MERGES THE WAY THE OVERVIEW MERGED.
   The 2 Dec rule, one view along: the Overview draws from rmCards(), which
   merges loosely, so its chip joined the two copies — and cardMerge asked for
   S.view==='roadmap' by name, so the card came apart and offered a + to add
   the event to a calendar it is already on. */
await step('a card opened from the Overview says it lives on both calendars',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    S.range=qRange(2027,1);
    EVENTS.push({id:'cal:ovtn',graphId:'ovtn',cal:'mosaic',type:'cal',title:'Team Night?',
      date:'2027-01-31',dateEnd:'2027-01-31',allDay:true,pending:true});
    EVENTS.push({id:'erwin:ovtn2',graphId:'ovtn2',cal:'erwin',type:'erwin',title:'Mosaic Team Night',
      date:'2027-01-31',dateEnd:'2027-01-31',allDay:true});
    CAL_RIGHTS.see_erwin=true; CAL_RIGHTS.can_edit=true;
    S.view='overview'; S.rmRow=''; S.state='all'; render();
    const c=cardOf('cal:ovtn');
    const out={parts:(c.parts||[c]).map(x=>x.cal).sort(),box:livesOnBox(c),
      chips:[...document.querySelectorAll('.ov-ev')].filter(x=>/Team Night/i.test(x.textContent)).length};
    EVENTS=EVENTS.filter(e=>!/^(cal:ovtn|erwin:ovtn2)$/.test(e.id)); S.view=was; render();
    return out;});
  if(r.chips!==1)throw new Error('the Overview drew '+r.chips+' chips for one event');
  if(r.parts.join()!=='erwin,mosaic')
    throw new Error('the Overview card holds '+r.parts.join('/')+' — it does not know about Erwin\'s copy');
  if(/Add to Erwin/.test(r.box))
    throw new Error('it offers to add the event to a calendar it is already on — that writes a third copy');
});

/* 🐛 A TRIP OPENED FROM THE OVERVIEW KEEPS ITS NIGHTS. The Overview groups
   them (it calls the same rmCards()), so without the box three real entries
   are off the chip AND off the card — which is tripBox's own comment
   describing what it must never do. */
await step('a trip card opened from the Overview still lists its nights',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    S.range=qRange(2027,1);
    const mk=(id,title,d,e)=>({id,graphId:id.split(':')[1],cal:'erwin',type:'erwin',
      title,date:d,dateEnd:e||d,allDay:true});
    EVENTS.push(mk('erwin:ovsc','South Carolina','2027-01-15','2027-01-18'));
    EVENTS.push(mk('erwin:ovhot','Canopy Hotel','2027-01-16'));
    EVENTS.push(mk('erwin:ovdin','Dinner with the team','2027-01-17'));
    S.view='overview'; S.rmRow=''; S.state='all'; render();
    const box=tripBox(cardOf('erwin:ovsc'));
    EVENTS=EVENTS.filter(e=>!/^erwin:ov(sc|hot|din)$/.test(e.id)); S.view=was; render();
    return {box:box||''};});
  if(!/Canopy Hotel/.test(r.box)||!/Dinner with the team/.test(r.box))
    throw new Error('the trip gathered its nights and the card does not list them: "'+r.box.slice(0,120)+'"');
});

/* 🐛 A RUN READS ITS DAY AGAINST THE COLUMN IT IS DRAWN IN. cellOf repeats a
   run in every month it touches, so a start date printed bare said a thing
   started on the 3rd of February AND of March — and, worse, said Winter Camp
   started on 26 March when it ended on the 4th. */
await step('a run repeated in a later month says it continues, not that it starts',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    const mk=(id,title,d,e)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title,date:d,dateEnd:e,allDay:true});
    EVENTS.push(mk('jq','Jesus 2027','2027-01-03','2027-03-31'));
    EVENTS.push(mk('wc','Winter Camp','2027-02-26','2027-03-04'));
    S.view='overview'; S.range=qRange(2027,1); S.rmRow=''; S.rmHideRows=null; S.state='all'; render();
    const out={};
    [...document.querySelectorAll('.ov-row')].forEach(row=>{
      [...row.querySelectorAll('.ov-cell')].forEach((cell,i)=>{
        [...cell.querySelectorAll('.ov-ev')].forEach(ch=>{
          const t=ch.textContent.trim();
          if(/Jesus 2027/.test(t))out['jesus'+i]=(ch.querySelector('.ov-d')||{}).textContent||'';
          if(/Winter Camp/.test(t))out['camp'+i]=(ch.querySelector('.ov-d')||{}).textContent||'';
        });});});
    EVENTS=EVENTS.filter(e=>!/^cal:(jq|wc)$/.test(e.id)); S.view=was; render();
    return out;});
  if(!/^03 /.test(r.jesus0||''))throw new Error('January reads "'+r.jesus0+'", not its real start');
  if(/\b03\b/.test(r.jesus1||''))throw new Error('February reads "'+r.jesus1+'" — a run that began in January claiming the 3rd of February');
  if(/\b26\b/.test(r.camp2||''))throw new Error('March reads "'+r.camp2+'" for a camp that ENDED on 4 March');
  if(!/←/.test(r.camp2||''))throw new Error('March does not say the camp continues from February: "'+r.camp2+'"');
});

/* 🐛 A FILTERED OVERVIEW SAYS SO, AND CAN BE UNDONE. It obeys S.rmRow and
   S.rmHideRows — clicking a row on the Roadmap sets the first — and drew no
   key, no All rows, no chip and a footer counting only what survived. "A row
   that quietly disappears reads as 'this is everything'." */
await step('the Overview shows the colour key and the way back out of a row filter',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    S.view='overview'; S.range=qRange(2027,1); S.rmHideRows=null; S.state='all';
    S.rmRow='arena'; render();
    const out={key:document.querySelectorAll('.ov-wrap ~ .rm-key .rm-kitem, .rm-key .rm-kitem').length,
      all:!!document.querySelector('[data-rmrow=""]'),
      sel:!!document.querySelector('.rm-kitem.sel'),
      panel:/Roadmap rows/.test(filterPanel())};
    S.rmRow=''; S.view=was; render();
    return out;});
  if(r.key!==10)throw new Error('the Overview drew '+r.key+' key entries');
  if(!r.all)throw new Error('nothing on the Overview can clear the row filter');
  if(!r.sel)throw new Error('the key does not mark which row is being looked at');
  if(!r.panel)throw new Error('the Filter panel does not offer Roadmap rows on the Overview');
});

/* 🐛 A CADENCE IS A FACT ABOUT THE RHYTHM, so it is read off the whole
   period. Per month, a MONTHLY rhythm had one date and said nothing, and two
   meetings 26 days apart inside one February were labelled "Monthly". */
await step('a cadence is read over the period, not inside one month',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    const mk=(id,t,d)=>({id:'cal:'+id,graphId:id,cal:'mosaic',type:'cal',campus:'LA',
      title:t,date:d,dateEnd:d,allDay:true});
    ['2027-01-06','2027-02-03','2027-03-03'].forEach((d,i)=>EVENTS.push(mk('cl'+i,'Campus Leads',d)));
    ['2027-02-02','2027-02-28'].forEach((d,i)=>EVENTS.push(mk('lm'+i,'Creative Leads',d)));
    S.view='overview'; S.range=qRange(2027,1); S.rmRow=''; S.rmHideRows=null; S.state='all'; render();
    const sec=[...document.querySelectorAll('.ov-sec')].find(x=>/Meeting Rhythms/.test(x.textContent));
    const chips=sec?[...sec.querySelectorAll('.ov-ev')].map(x=>x.textContent.trim()):[];
    EVENTS=EVENTS.filter(e=>!/^cal:(cl|lm)\d$/.test(e.id)); S.view=was; render();
    return {chips};});
  const cl=r.chips.filter(t=>/Campus Leads/.test(t));
  if(cl.length!==3)throw new Error('a monthly rhythm drew '+cl.length+' entries over three months');
  if(!cl.every(t=>/Monthly/.test(t)))
    throw new Error('a monthly rhythm prints no cadence, so each entry reads as a one-off: '+cl.join(' | '));
  /* And a month that holds two says so. One chip stands for the month, so
     "Monthly" over two February meetings is a label its own month
     contradicts unless the count is beside it. */
  const lm=r.chips.filter(t=>/Creative Leads/.test(t));
  if(lm.length!==1)throw new Error('two meetings in one February drew '+lm.length+' chips');
  if(!/2 this month/.test(lm[0]))
    throw new Error('a chip standing for two February meetings does not say so: "'+lm[0]+'"');
});

/* 🐛 THE STICKY MONTH BAND ONLY STICKS IF ITS BOX SCROLLS. overflow-x:auto
   makes overflow-y compute to auto, so .ov-wrap IS the scrollport — and with
   no height it never scrolled, so the band scrolled off with the page exactly
   as a static header would. */
await step('the Overview month band is in a box that can actually scroll',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    S.view='overview'; S.range=qRange(2027,1); render();
    const w=document.querySelector('.ov-wrap'), band=document.querySelector('.ov-months');
    const cw=getComputedStyle(w), cb=band?getComputedStyle(band):{};
    const out={max:cw.maxHeight,oy:cw.overflowY,pos:cb.position};
    S.view=was; render();
    return out;});
  if(r.pos!=='sticky')throw new Error('the month band is '+r.pos+', not sticky');
  if(r.oy==='visible')throw new Error('the wrap does not scroll vertically, so nothing inside it can stick');
  if(r.max==='none')throw new Error('.ov-wrap has no height, so it never scrolls and the band never sticks');
});

/* 🐛 THE LEGEND PRINTS IN COLOUR OR THE PRINTOUT SAYS NOTHING. The colour IS
   the category, and print-color-adjust was set on named elements the key's
   swatches descend from none of. */
await step('every coloured thing prints in colour, the legend included',async()=>{
  const r=await p.evaluate(()=>{
    let onBody=false;
    for(const sh of document.styleSheets){
      let rules; try{rules=sh.cssRules;}catch(_){continue;}
      for(const rl of rules||[]){
        if(rl.conditionText==='print'||String(rl.cssText||'').startsWith('@media print')){
          if(/(^|[{,\s])body[,\s{][^}]*print-color-adjust:\s*exact/.test(rl.cssText))onBody=true;
        }}}
    return {onBody};});
  if(!r.onBody)throw new Error('print-color-adjust:exact is not on body, so anything not named loses its colour');
});

/* 🐛 THE ONE NEW ROW HAD NO HOVER TEXT, and it is the least self-explanatory
   of the ten. */
await step('every roadmap row says what it is for on hover',async()=>{
  const miss=await p.evaluate(()=>RM_ROWS.filter(([k])=>!RM_WHAT[k]).map(([k])=>k));
  if(miss.length)throw new Error('no hover text for: '+miss.join(', '));
});

/* 🐛 THE FOCUS DROP AND THE FOCUS USE ASK THE SAME QUESTION. focusFor()
   requires e.cal; the drop did not, so a planning-board item named "Focus: …"
   was taken off both views and then headed no month. */
await step('a board item named like a focus is still drawn',async()=>{
  const r=await p.evaluate(()=>{
    const was=S.view;
    EVENTS.push({id:'pm:focusy',type:'event',campus:'LA',title:'Focus: Q1 Culture',
      date:'2027-02-03',dateEnd:'2027-02-03'});
    S.view='roadmap'; S.range=qRange(2027,1); S.rmRow=''; S.rmHideRows=null; S.state='all'; render();
    const bars=[...document.querySelectorAll('.rm-ev')].map(x=>x.getAttribute('aria-label')||'');
    const feb=focusFor(2027,1);
    EVENTS=EVENTS.filter(e=>e.id!=='pm:focusy'); S.view=was; render();
    return {drawn:bars.some(t=>/Q1 Culture/.test(t)),feb};});
  if(r.feb)throw new Error('a board item set the month\'s focus: "'+r.feb+'" — the focus comes off the shared calendar');
  if(!r.drawn)throw new Error('the board item was dropped from the roadmap and used as nothing');
});

console.log('\nJS errors: '+(errs.length?'\n  '+errs.join('\n  '):'none'));
await b.close();
console.log(bad||errs.length?'FAILURES: '+(bad+errs.length):'all passed');
process.exit(bad||errs.length?1:0);
