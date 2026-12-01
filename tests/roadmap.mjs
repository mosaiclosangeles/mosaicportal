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
  ev('g','Vision Sunday',Y+'-01-11'),
  ev('h','Team Huddle',Y+'-01-13'),
  ev('i',"Maria's Birthday",Y+'-01-06'),
  ev('j','Office Closed - Holiday',Y+'-01-01'),
  ev('k','Leadership Advance?',Y+'-01-20',{end:Y+'-01-22'}),
  Object.assign(ev('l','ERM Travel: London',Y+'-01-26',{end:Y+'-01-28'}),{id:'erwin:l',cal:'erwin'})
];
const open=async({w=1500,h=980}={})=>{
  const p=await b.newPage({viewport:{width:w,height:h}});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.addInitScript(fix=>{
    window.STUB_RIGHTS={see_erwin:true,can_edit:true};
    window.STUB_CAL=body=>({data:{ok:true,configured:true,complete:true,
      events:fix.filter(e=>e.cal!=='erwin'||(body.include||[]).includes('erwin')),can_write:true},error:null});
  },FIX);
  await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8100')?r.continue():r.abort());
  await p.goto('http://127.0.0.1:8100/roadmap',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>typeof EVENTS!=='undefined'&&EVENTS.length>5,{timeout:12000});
  await p.evaluate(()=>{ME.app_access={roadmap:true};S.section='roadmap';S.rmYear=2027;S.rmMonth=0;S.rmStaff=false;S.rmRow='';render();});
  return p;
};

console.log('--- who may see it ---');
let p=await open();
await step('nobody gets the Roadmap from their role — an admin ticks it per person',async()=>{
  const r=await p.evaluate(()=>{
    const off=(ME.app_access=null,allowedSections().includes('roadmap'));
    const on=(ME.app_access={roadmap:true},allowedSections().includes('roadmap'));
    return {off,on,box:PERM_SECTIONS.some(s=>s.id==='roadmap')};
  });
  if(r.off)throw new Error('a role grants it; it is meant to be per-person');
  if(!r.on)throw new Error('ticking it does not show it');
  if(!r.box)throw new Error('no checkbox in Admin → Users');
});
await step('the rail shows it once ticked, and the deep link opens the page',async()=>{
  const r=await p.evaluate(()=>{render();return {rail:[...document.querySelectorAll('[data-go]')].some(x=>/Roadmap/.test(x.textContent)),
    h:(document.querySelector('#main h1')||{}).textContent};});
  if(!r.rail)throw new Error('no rail button');
  if(r.h!=='Roadmap')throw new Error('/roadmap drew "'+r.h+'" — the router chain is missing it');
});

console.log('--- which row an entry lands in ---');
await step('each entry goes to its own row, read off the title and the calendar',async()=>{
  const got=await p.evaluate(()=>Object.fromEntries(EVENTS.filter(e=>e.date&&laneOf(e)).map(e=>[e.title,rmRow(e)])));
  const want={'21 Days of Prayer':'rhythms','Arena Call: Business Focus':'arena','Arena Community Call':'arena',
    'NYC Launch Sunday?':'nyc','Eric Johnson - Guest speaker':'speakers','MSC Brazil show':'msc',
    'Vision Sunday':'mosaic','ERM Travel: London':'erm'};
  for(const [t,r] of Object.entries(want))
    if(got[t]!==r)throw new Error(t+' → '+got[t]+', expected '+r);
});
// The regression: INTERNAL (the Calendar's staff filter) counts "arena call" as
// staff business, which hid every Arena call from the one row they exist for.
await step('an Arena call is Arena, although the Calendar calls it staff business',async()=>{
  const r=await p.evaluate(()=>{
    const e=EVENTS.find(x=>x.title==='Arena Call: Business Focus');
    return {lane:laneOf(e),staff:rmIsStaff(e),drawn:[...document.querySelectorAll('.rm-ev')].some(b=>/Business Focus/.test(b.textContent))};
  });
  if(r.lane!=='staff')throw new Error('the fixture no longer reproduces it: lane='+r.lane);
  if(r.staff)throw new Error('still treated as staff noise');
  if(!r.drawn)throw new Error('not drawn on the roadmap');
});

console.log('--- staff business is off, and counted ---');
await step('birthdays, closures and the huddle are hidden, and the page says how many',async()=>{
  const r=await p.evaluate(()=>({n:document.querySelectorAll('.rm-ev').length,
    sub:document.querySelector('.rmhead .sub').textContent,
    titles:[...document.querySelectorAll('.rm-ev')].map(x=>x.textContent)}));
  if(r.titles.some(t=>/Birthday|Office Closed|Huddle/.test(t)))throw new Error('staff business is on the roadmap');
  if(!/3 staff entries hidden/.test(r.sub))throw new Error('the count is not shown: '+r.sub);
  if(r.n!==9)throw new Error(r.n+' blocks, expected 9');
});
await step('Show staff puts them back and the count goes',async()=>{
  const r=await p.evaluate(()=>{S.rmStaff=true;render();
    return {n:document.querySelectorAll('.rm-ev').length,sub:document.querySelector('.rmhead .sub').textContent};});
  if(r.n!==12)throw new Error(r.n+' blocks with staff on, expected 12');
  if(/hidden/.test(r.sub))throw new Error('still says something is hidden: '+r.sub);
  await p.evaluate(()=>{S.rmStaff=false;render();});
});
await step('a row name filters to that row alone, and All rows comes back',async()=>{
  const one=await p.evaluate(()=>{S.rmRow='arena';render();return document.querySelectorAll('.rm-ev').length;});
  if(one!==2)throw new Error(one+' blocks for Arena, expected 2');
  const all=await p.evaluate(()=>{S.rmRow='';render();return document.querySelectorAll('.rm-ev').length;});
  if(all!==9)throw new Error('All rows gave '+all);
});

console.log('--- it reads as a roadmap ---');
await step('a whole month fits the screen — no sideways scroll to reach the 31st',async()=>{
  const r=await p.evaluate(()=>{const w=document.querySelector('.rm-wrap');
    return {over:w.scrollWidth-w.clientWidth,days:document.querySelectorAll('.rm-d').length};});
  if(r.days!==31)throw new Error(r.days+' day columns for January');
  if(r.over>2)throw new Error('the month runs '+r.over+'px off the right');
});
await step('a one-day entry still shows its whole name, in readable colour',async()=>{
  const r=await p.evaluate(()=>{
    const btn=[...document.querySelectorAll('.rm-ev')].find(x=>/Eric Johnson/.test(x.textContent));
    const sp=btn.querySelector('span'), c=getComputedStyle(sp);
    return {narrow:btn.classList.contains('narrow'),text:sp.textContent,
      w:sp.getBoundingClientRect().width,barW:btn.getBoundingClientRect().width,colour:c.color};
  });
  if(!r.narrow)throw new Error('a single day is not treated as narrow');
  if(r.text!=='Eric Johnson - Guest speaker')throw new Error('label is "'+r.text+'"');
  // the label must be wider than the bar — i.e. actually spilled, not clipped
  if(r.w<=r.barW)throw new Error('the name is clipped to the bar ('+Math.round(r.w)+'px of '+Math.round(r.barW)+')');
  // and NOT white, or it spills onto a white page and reads as missing
  if(/255,\s*255,\s*255/.test(r.colour))throw new Error('white text spilled onto the page');
});
await step('a proposed date reads as proposed, not as decided',async()=>{
  const r=await p.evaluate(()=>{
    const btn=[...document.querySelectorAll('.rm-ev')].find(x=>/NYC Launch/.test(x.textContent));
    return {pend:btn.classList.contains('pend'),style:getComputedStyle(btn).borderStyle};
  });
  if(!r.pend)throw new Error('a "?" title is drawn as approved');
  if(!/dashed/.test(r.style))throw new Error('nothing but colour says it is proposed');
});
await step('clicking an entry opens its card, without leaving the page',async()=>{
  await p.evaluate(()=>{[...document.querySelectorAll('.rm-ev')].find(x=>/Vision Sunday/.test(x.textContent)).click();});
  await p.waitForTimeout(250);
  const r=await p.evaluate(()=>({card:!!document.querySelector('.cardWrap'),section:S.section,path:location.pathname}));
  if(!r.card)throw new Error('no card opened');
  if(r.section!=='roadmap'||r.path!=='/roadmap')throw new Error('it navigated away: '+r.section+' '+r.path);
  await p.keyboard.press('Escape');
});
await step('the months move, and December steps into the next year',async()=>{
  const r=await p.evaluate(()=>{S.rmMonth=11;S.rmYear=2027;render();
    document.querySelector('[data-rmzoom="next"]').click();
    return {m:S.rmMonth,y:S.rmYear};});
  if(r.m!==0||r.y!==2028)throw new Error('next from Dec 2027 gave '+r.m+'/'+r.y);
  const back=await p.evaluate(()=>{document.querySelector('[data-rmzoom="prev"]').click();return {m:S.rmMonth,y:S.rmYear};});
  if(back.m!==11||back.y!==2027)throw new Error('prev did not come back: '+back.m+'/'+back.y);
});
await step('a month with nothing on it says so, rather than drawing an empty grid',async()=>{
  const t=await p.evaluate(()=>{S.rmYear=2027;S.rmMonth=6;render();
    return (document.querySelector('#main .empty')||{}).textContent||'';});
  if(!/Nothing on the roadmap/.test(t))throw new Error('no empty state: "'+t+'"');
  await p.evaluate(()=>{S.rmMonth=0;render();});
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
    const revoked=(ME.app_access=null,defaultSection());
    return {granted,revoked};});
  if(r.granted!=='roadmap')throw new Error('granted gave '+r.granted);
  if(r.revoked!=='home')throw new Error('revoked still lands on '+r.revoked);
});
await step('the picker offers only what this person may see',async()=>{
  await p.evaluate(()=>{ME.app_access=null;ME.default_section='numbers';S.section='profile';render();});
  await p.waitForSelector('#pfLands',{timeout:10000});
  const r=await p.evaluate(()=>{const s=document.getElementById('pfLands');
    return {opts:[...s.options].map(o=>o.value),sel:s.value};});
  if(r.opts.includes('roadmap'))throw new Error('offers a section they cannot see');
  if(!r.opts.includes('home'))throw new Error('Home is not on offer');
  if(r.sel!=='numbers')throw new Error('the current choice is not selected: '+r.sel);
});

console.log('\nJS errors: '+(errs.length?'\n  '+errs.join('\n  '):'none'));
await b.close();
console.log(bad||errs.length?'FAILURES: '+(bad+errs.length):'all passed');
process.exit(bad||errs.length?1:0);
