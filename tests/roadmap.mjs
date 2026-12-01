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
  Object.assign(ev('l','ERM Travel: London',Y+'-01-26',{end:Y+'-01-28'}),{id:'erwin:l',cal:'erwin'}),
  ev('m','LA Marathon',Y+'-01-10'),
  Object.assign(ev('r','Weekly Prayer',Y+'-01-06'),{recurring:true})
];
const calls=[];
const open=async({w=1500,h=980,canEdit=true}={})=>{
  const p=await b.newPage({viewport:{width:w,height:h}});
  p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await p.exposeFunction('logCall',x=>calls.push(JSON.parse(x)));
  await p.addInitScript(([fix,canEdit])=>{
    window.STUB_RIGHTS={see_erwin:true,can_edit:canEdit};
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
  },[FIX,canEdit]);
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
  if(r.n!==11)throw new Error(r.n+' blocks, expected 11');
});
await step('Show staff puts them back and the count goes',async()=>{
  const r=await p.evaluate(()=>{S.rmStaff=true;render();
    return {n:document.querySelectorAll('.rm-ev').length,sub:document.querySelector('.rmhead .sub').textContent};});
  if(r.n!==14)throw new Error(r.n+' blocks with staff on, expected 14');
  if(/hidden/.test(r.sub))throw new Error('still says something is hidden: '+r.sub);
  await p.evaluate(()=>{S.rmStaff=false;render();});
});
await step('a row name filters to that row alone, and All rows comes back',async()=>{
  const one=await p.evaluate(()=>{S.rmRow='arena';render();return document.querySelectorAll('.rm-ev').length;});
  if(one!==2)throw new Error(one+' blocks for Arena, expected 2');
  const all=await p.evaluate(()=>{S.rmRow='';render();return document.querySelectorAll('.rm-ev').length;});
  if(all!==11)throw new Error('All rows gave '+all);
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

console.log('--- click and drag ---');
const colW=()=>p.evaluate(()=>rmColW());
const barOf=async name=>{
  const h=await p.evaluateHandle(n=>[...document.querySelectorAll('.rm-ev')].find(x=>x.textContent.includes(n)),name);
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
  await p.evaluate(()=>{S.rmMonth=0;S.rmYear=2027;render();});
  calls.length=0;
  const hint=await dragBy('Vision Sunday',3);
  if(!/Move to Jan 14/.test(hint))throw new Error('the hint said "'+hint+'"');
  const c=calls.filter(x=>x.action==='move');
  if(c.length!==1)throw new Error(c.length+' move calls');
  if(c[0].date!=='2027-01-14'||c[0].end!=='2027-01-14')throw new Error(JSON.stringify(c[0]));
  const now=await p.evaluate(()=>{const e=EVENTS.find(x=>x.title==='Vision Sunday');return e.date;});
  if(now!=='2027-01-14')throw new Error('on screen it reads '+now);
  const toast=await p.evaluate(()=>(document.getElementById('calToast')||{}).textContent||'');
  if(!/saved to Outlook/.test(toast))throw new Error('no confirmation: "'+toast+'"');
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
    const btn=[...document.querySelectorAll('.rm-ev')].find(x=>x.textContent.includes('Weekly Prayer'));
    return {can:rmCanDrag(e),cls:btn?btn.className:'(not drawn)'};});
  if(r.can)throw new Error('a repeating event is draggable — moving the series moves every date');
  if(/can-drag/.test(r.cls))throw new Error('it is still marked grabbable: '+r.cls);
});

console.log('--- the left side is colour-coded ---');
await step('every row carries its own colour, and none of them share one',async()=>{
  const r=await p.evaluate(()=>[...document.querySelectorAll('.rm-rowname')]
    .map(x=>({label:x.textContent.trim(),hue:x.style.getPropertyValue('--rowhue'),dot:!!x.querySelector('i')})));
  if(r.length!==8)throw new Error(r.length+' rows');
  if(r.some(x=>!x.hue))throw new Error('a row has no colour: '+JSON.stringify(r));
  if(r.some(x=>!x.dot))throw new Error('a row has no colour dot');
  const hues=new Set(r.map(x=>x.hue.trim().toLowerCase()));
  // Speakers and Others are deliberately the same neutral grey; nothing else may collide.
  if(hues.size<7)throw new Error('rows share colours: '+[...hues].join(' '));
});
await step('a row name is readable, not white-on-pale',async()=>{
  const r=await p.evaluate(()=>{const x=document.querySelector('.rm-rowname');const c=getComputedStyle(x);
    return {col:c.color,bg:c.backgroundColor,edge:c.borderLeftWidth};});
  if(/255,\s*255,\s*255/.test(r.col))throw new Error('white text on a pale wash');
  if(parseFloat(r.edge)<4)throw new Error('no colour edge on the left: '+r.edge);
});

console.log('--- somebody who may look but not change ---');
{
  const q=await open({canEdit:false});
  await q.evaluate(()=>{ME.app_access={roadmap:true};S.section='roadmap';S.rmYear=2027;S.rmMonth=0;render();});
  await step('nothing is grabbable when you may not edit the calendar',async()=>{
    const r=await q.evaluate(()=>({can:document.querySelectorAll('.rm-ev.can-drag').length,
      all:document.querySelectorAll('.rm-ev').length}));
    if(r.all===0)throw new Error('nothing drew at all');
    if(r.can!==0)throw new Error(r.can+' bars are still draggable');
  });
  await q.close();
}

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
