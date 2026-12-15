/* Life app: Habits section.
   Daily check-offs, streaks, a month calendar, and habits you can add, rename, schedule and remove.
   Everything stays in this browser's localStorage and goes into the Export backup. */
(function(){
'use strict';
const LSK='lifeapp.habits.v1';
const STARTERS=['Sleep 7 hours','7k steps','Bible 15 minutes','Investing 30-45 minutes','No caffeine'];
// habits you keep by not doing something: every day counts unless you log a slip
const QUIT=new Set(['No caffeine']);
const DOW=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']; // index 0 = Monday
const BACK=120; // how many days back you can tick
// goals for the starter habits you log as a number
const TARGETS={'sleep 7 hours':[7,'hours'],'7k steps':[7000,'steps'],'bible 15 minutes':[15,'minutes'],'investing 30-45 minutes':[30,'minutes']};
const NEAR=0.8; // yellow from 80% of the goal, red below that (change per habit in Edit)

let H={go:()=>{},render:()=>{},toast:()=>{},gym:null};
const DEF=()=>({v:1,list:[],log:{},val:{},offered:false,qAdded:false});
let D=Object.assign(DEF(),load()||{});
if(!Array.isArray(D.list))D.list=[];if(!D.log||typeof D.log!=='object')D.log={};if(!D.val||typeof D.val!=='object')D.val={};
let sel=null, month=null, filt=null;

function load(){try{return JSON.parse(localStorage.getItem(LSK)||'null')}catch(e){return null}}
function save(){try{localStorage.setItem(LSK,JSON.stringify(D))}catch(e){H.toast('Could not save on this phone.')}}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const today=()=>ymd(new Date());
const dow=s=>(pd(s).getDay()+6)%7;
const nid=()=>'h'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const active=()=>D.list;
const sched=(h,s)=>!h.days||!h.days.length||h.days.includes(dow(s));
const isQ=h=>h.kind==='quit';
const slip=(h,s)=>!!(D.log[s]&&D.log[s][h.id]==='x');
const isN=h=>!isQ(h)&&h.target>0;
const val=(h,s)=>{const v=D.val[s]&&D.val[s][h.id];return typeof v==='number'?v:null};
const nearOf=h=>h.near>0&&h.near<1?h.near:NEAR;
// hit, near or low against the goal; null when nothing is logged (an old check-off counts as hit)
function grade(h,s){if(!isN(h))return null;const v=val(h,s);if(v==null)return D.log[s]&&D.log[s][h.id]?'hit':null;return v>=h.target?'hit':v>=h.target*nearOf(h)?'near':'low'}
const done=(h,s)=>isQ(h)?(s>=since(h)&&s<=today()&&!slip(h,s)):isN(h)?grade(h,s)==='hit':!!(D.log[s]&&D.log[s][h.id]);
const fmt=v=>v==null?'':Math.abs(v)>=1000?Math.round(v).toLocaleString():String(+(+v).toFixed(2));
const short=v=>v==null?'':v>=10000?(v/1000).toFixed(0)+'k':v>=1000?(v/1000).toFixed(1).replace(/\.0$/,'')+'k':String(+(+v).toFixed(1));
// '7.5', '8,000', '8k' -> number
function parseNum(t){t=String(t).trim().toLowerCase().replace(/[\s,]/g,'');let m=1;if(/k$/.test(t)){m=1000;t=t.slice(0,-1)}if(!/^\d*\.?\d+$/.test(t))return null;return +t*m}
// "No caffeine" -> "without caffeine"
const qWord=h=>/^no\s+/i.test(h.name)?'without '+h.name.replace(/^no\s+/i,''):h.name;
// first day a habit counts from: the day it was added, or an earlier day you ticked
function since(h){if(isQ(h))return h.start||h.created||today();let f=h.created||today();for(const k in D.log)if(k<f&&D.log[k][h.id])f=k;for(const k in D.val)if(k<f&&D.val[k][h.id]!=null)f=k;return f}

/* ---------- streaks and rates ---------- */
// Current streak in scheduled days. Today only adds once ticked; an unticked today doesn't break it.
function streak(h,end){end=end||today();if(isQ(h)&&slip(h,end))return 0;let n=0,s=end,first=since(h);
  if(sched(h,s)&&done(h,s))n++;
  s=add(s,-1);
  for(let i=0;i<3700&&s>=first;i++,s=add(s,-1)){if(!sched(h,s))continue;if(done(h,s))n++;else break}
  return n}
function best(h){let b=0,c=0,s=since(h),t=today();
  for(let i=0;i<3700&&s<=t;i++,s=add(s,1)){if(!sched(h,s))continue;if(done(h,s)){c++;if(c>b)b=c}else if(s<t)c=0}
  return b}
// share of scheduled days ticked over the last n days (counting from when the habit started)
function rate(h,n,end){end=end||today();let a=0,b=0,first=since(h);
  for(let i=0;i<n;i++){const s=add(end,-i);if(s<first)break;if(!sched(h,s))continue;
    if(s===today()&&!done(h,s))continue; // today isn't missed yet
    b++;if(done(h,s))a++}
  return b?a/b:null}
function dayFrac(s,list){const hs=(list||active()).filter(h=>sched(h,s)&&s>=since(h));if(!hs.length)return null;
  return hs.filter(h=>done(h,s)).length/hs.length}
const pct=x=>x==null?'–':Math.round(x*100)+'%';
const dayWord=n=>n===1?'day':'days';
const schedTxt=h=>!h.days||!h.days.length||h.days.length===7?'Every day':h.days.length===5&&[0,1,2,3,4].every(i=>h.days.includes(i))?'Weekdays':h.days.length===2&&h.days.includes(5)&&h.days.includes(6)?'Weekends':h.days.slice().sort().map(i=>DOW[i]).join(', ');

/* ---------- gym, read from the workout log ---------- */
function gym(){try{return H.gym?H.gym():null}catch(e){return null}}

/* ---------- views ---------- */
const CHECK='<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const XMARK='<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>';
const FLAME='<svg class="hbf" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 3.2 5 5.4 5 10a5 5 0 0 1-10 0c0-2.3 1.2-3.9 2.4-5 .2 1.6.9 2.6 1.9 3.1C11 8.6 11.3 5.6 12 3z"/></svg>';

function hero(){
  const t=today(),hs=active().filter(h=>sched(h,t));
  const dn=hs.filter(h=>done(h,t)).length;
  const top=active().reduce((m,h)=>Math.max(m,streak(h)),0);
  let a=0,b=0;active().forEach(h=>{for(let i=0;i<7;i++){const s=add(t,-i);if(s<since(h)||!sched(h,s))continue;if(s===t&&!done(h,s))continue;b++;if(done(h,s))a++}});
  return `<section class="band hero hbhero"><div class="wrap"><p style="margin:0 0 6px">${new Date().toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}</p>
  <h1>${!active().length?'Pick a few habits':!hs.length?'Nothing scheduled today':dn===hs.length?'All done today':(hs.length-dn)+' left today'}</h1>
  ${!active().length?'':`<div class="stats"><div class="stat"><b>${dn}<small>/${hs.length}</small></b><span>done today</span></div><div class="stat"><b>${top}</b><span>longest current streak</span></div><div class="stat"><b>${b?Math.round(a/b*100)+'%':'–'}</b><span>last 7 days</span></div></div>`}</div></section>`;
}

// "No caffeine" -> "caffeine", for "I had caffeine"
const qThing=h=>/^no\s+/i.test(h.name)?h.name.replace(/^no\s+/i,''):null;
let justT=null; // habit just ticked, for a small pop
function numRow(h,s){const t=today(),isT=s===t,g=grade(h,s),v=val(h,s),st=streak(h,isT?null:s),u=esc(h.unit||'');
  const p=v!=null?Math.round(v/h.target*100):null;
  const state=g==='hit'?(v==null?'Goal hit (checked off)':'Goal hit'):g==='near'?'Close: '+p+'% of goal':g==='low'?'Well short: '+p+'% of goal':'Type how much you did';
  const dots=[...Array(7)].map((_,i)=>{const d=add(s,i-6);const r=grade(h,d);const cls=d<since(h)?'pre':!sched(h,d)?'off':r==='hit'?'on':r==='near'?'nr':r==='low'?'lo':d===t?'':'miss';return `<i class="${cls}" title="${d}"></i>`}).join('');
  return `<div class="hbrow hbnum${g?' g-'+g:''}" data-row="${esc(h.id)}"><div class="grow"><b>${esc(h.name)}</b>
  <span class="hbmeta"><span class="hbstate">${state}</span>${st?'<span class="hbst2">'+FLAME+'<span>'+st+' '+dayWord(st)+'</span></span>':''}</span>
  <span class="hbgoal">Goal ${fmt(h.target)} ${u}<span class="hbdots" aria-hidden="true">${dots}</span></span></div>
  <label class="hbin"><input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" data-hf="val" data-id="${esc(h.id)}" data-s="${s}" value="${v==null?'':esc(fmt(v))}" placeholder="–" aria-label="${esc(h.name)}: how many ${u}"><span>${u}</span></label></div>`}
function vToday(){
  const t=today();if(!sel||sel>t||sel<add(t,-BACK))sel=t;
  const isT=sel===t;
  const lbl=isT?'Today':sel===add(t,-1)?'Yesterday':pd(sel).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  const longLbl=pd(sel).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
  if(!active().length)return hero()+`<section class="band"><div class="wrap list">${starter()}</div></section>`;
  const reg=active().filter(h=>!isQ(h));
  const on=reg.filter(h=>sched(h,sel)),off=reg.filter(h=>!sched(h,sel));
  const pop=justT;justT=null;
  const row=h=>{if(isN(h))return numRow(h,sel);const d=done(h,sel),st=streak(h,isT?null:sel);
    const dots=[...Array(7)].map((_,i)=>{const s=add(sel,i-6);const cls=s<since(h)?'pre':!sched(h,s)?'off':done(h,s)?'on':s===t?'':'miss';return `<i class="${cls}" title="${s}"></i>`}).join('');
    return `<button class="hbrow hbtap${d?' done':''}${pop===h.id?' pop':''}" data-hb="tick" data-id="${esc(h.id)}" aria-pressed="${d}" aria-label="${esc(h.name)}: ${d?'done, tap to undo':'tap to mark done'}">
    <span class="hbcirc">${CHECK}</span>
    <span class="grow"><b>${esc(h.name)}</b><span class="hbmeta"><span class="hbstate">${d?'Done':'Tap when done'}</span>${st?'<span class="hbst2">'+FLAME+'<span>'+st+' '+dayWord(st)+'</span></span>':''}</span></span>
    <span class="hbdots" aria-hidden="true">${dots}</span></button>`};
  const g=gym();
  const gymRow=g?(()=>{const tr=g.days.has(sel);const dots=[...Array(7)].map((_,i)=>{const s=add(sel,i-6);return `<i class="${g.days.has(s)?'on':'off'}"></i>`}).join('');
    return `<button class="hbrow hbtap hbgym${tr?' done':''}" data-go="gym-log"><span class="hbcirc">${CHECK}</span><span class="grow"><b>Gym</b><span class="hbmeta"><span>${g.week} of ${g.per} plan sessions this week. Logs itself from the Gym tab.</span></span></span><span class="hbdots" aria-hidden="true">${dots}</span></button>`})():'';
  const quit=active().filter(isQ).map(h=>{const n=streak(h),sl=slip(h,sel),th=qThing(h);
    const what=th?'I had '+esc(th):'I slipped';
    const when=isT?'today':lbl==='Yesterday'?'yesterday':'on '+esc(longLbl);
    return `<div class="hbquit${slip(h,t)?' slip':''}"><div class="hbqn"><b>${n}</b><span>${dayWord(n)} ${esc(qWord(h))}</span></div>
    <div class="muted small">${sl?`You logged ${th?esc(th):'a slip'} ${when}.${isT?' The count starts again tomorrow.':''}`:`This counts up by itself every day. Only tap the button if you ${th?'had '+esc(th):'slipped'}. Best run: ${Math.max(best(h),n)} ${dayWord(Math.max(best(h),n))}.`}</div>
    <button class="${sl?'g':'g hbslip'}" data-hb="tick" data-id="${esc(h.id)}" data-s="${sel}">${sl?'Undo':what+' '+when}</button></div>`}).join('');
  const hint=D.hintOff?'':`<div class="hbhint"><b>How to log your day</b>
    <ol>${active().some(isN)?'<li>Type how much you did in each box, like 7.5 for hours or 8000 (or 8k) for steps.</li><li>Green means you hit the goal, yellow is close, red is well short.</li>':''}${active().some(h=>!isN(h)&&!isQ(h))?'<li>For a check-off habit, tap it once you\'ve done it.</li>':''}<li>Missed a day? Tap ‹ above to go back and fill it in.</li>${active().some(isQ)?'<li>No caffeine counts up on its own. Only tap its button if you had caffeine.</li>':''}</ol>
    <button class="g" data-hb="hint">Got it</button></div>`;
  return hero()+`<section class="band"><div class="wrap list">
  <div class="hbday${isT?'':' past'}"><button class="wg" data-hb="day" data-d="-1" aria-label="Go back a day" ${sel<=add(t,-BACK)?'disabled':''}>‹</button>
    <div class="grow"><span>${isT?'Logging for':'Filling in'}</span><b>${esc(isT?'Today, '+pd(sel).toLocaleDateString(undefined,{month:'short',day:'numeric'}):lbl==='Yesterday'?'Yesterday, '+pd(sel).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}):longLbl)}</b></div>
    <button class="wg" data-hb="day" data-d="1" aria-label="Go forward a day" ${isT?'disabled':''}>›</button></div>
  ${isT?'':`<button class="p hbback" data-hb="totoday">Back to today</button>`}
  ${hint}
  <div class="hblist">${on.map(row).join('')||'<p class="muted">Nothing scheduled on this day.</p>'}</div>
  ${off.length?`<h3 style="margin-top:8px">Not scheduled ${isT?'today':'this day'}</h3><div class="hblist hboff">${off.map(row).join('')}</div>`:''}
  ${quit}
  ${gymRow?`<div class="hblist">${gymRow}</div>`:''}
  <div class="row" style="margin-top:6px"><button class="g" data-hb="go" data-v="hab-edit">Add or edit habits</button></div>
  </div></section>`;
}

function starter(){
  return `<div class="empty hbempty">${CHECK.replace('<svg','<svg class="hbbig"')}<p style="margin:0 0 6px"><b>No habits yet.</b></p><p class="muted" style="margin:0 0 14px">Add your ${STARTERS.length} back, or make your own. You can rename, schedule or remove any of them later.</p>
  <div class="hbst">${STARTERS.map(n=>`<span>${esc(n)}</span>`).join('')}</div>
  <div class="row" style="justify-content:center;margin-top:14px"><button class="p" data-hb="starters">Add these ${STARTERS.length}</button><button class="g" data-hb="go" data-v="hab-edit">Make my own</button></div></div>`;
}

function vHistory(){
  const t=today();if(!month)month=t.slice(0,7);
  const [y,m]=month.split('-').map(Number);const first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),pad=(first.getDay()+6)%7;
  if(filt==null||(filt!=='all'&&!active().some(h=>h.id===filt)))filt=(active().find(isN)||active()[0]||{id:'all'}).id;
  const h1=filt==='all'?null:active().find(h=>h.id===filt);
  const cells=[];for(let i=0;i<pad;i++)cells.push('<span class="hbc blank"></span>');
  for(let d=1;d<=days;d++){const s=y+'-'+p2(m)+'-'+p2(d);let cls='',lab='';
    if(s>t){cls='fut'}
    else if(h1&&isN(h1)){const r=grade(h1,s),v=val(h1,s);cls=s<since(h1)?'pre':!sched(h1,s)&&!r?'off':r==='hit'?'full':r==='near'?'near':r==='low'?'low':s===t?'':'none';if(v!=null)lab=short(v)}
    else if(h1){cls=s<since(h1)?'pre':!sched(h1,s)?'off':done(h1,s)?'full':s===t?'':'none'}
    else{const f=dayFrac(s);cls=f==null?'pre':f>=1?'full':f>0?'part':s===t?'':'none';if(f!=null&&f>0&&f<1)lab=Math.round(f*100)+'%'}
    cells.push(`<button class="hbc ${cls}${s===t?' today':''}" data-hb="pick" data-s="${s}" ${s>t||s<add(t,-BACK)?'disabled':''} aria-label="${s}${lab?' '+lab:''}"><b>${d}</b>${h1&&isN(h1)&&lab?'<small>'+esc(lab)+'</small>':''}</button>`)}
  const prevOk=active().length&&month>active().map(since).sort()[0].slice(0,7);
  const nextOk=month<t.slice(0,7);
  const avg=h=>{let a=0,n=0;for(let i=0;i<30;i++){const v=val(h,add(t,-i));if(v!=null){a+=v;n++}}return n?short(a/n):'–'};
  const per=active().map(h=>`<div class="hbstat"><b>${esc(h.name)}</b><span>${isN(h)?'Goal '+fmt(h.target)+' '+esc(h.unit||''):schedTxt(h)}</span><div class="hbsn"><div><b>${streak(h)}</b><span>now</span></div><div><b>${best(h)}</b><span>best</span></div>${isN(h)?`<div><b>${avg(h)}</b><span>30-day avg</span></div>`:''}<div><b>${pct(rate(h,30))}</b><span>${isN(h)?'goal hit':'30 days'}</span></div></div></div>`).join('');
  return `<section class="band"><div class="wrap list"><h1>History</h1>
  ${active().length?`<div class="hbchips"><button class="chip${filt==='all'?' on':''}" data-hb="filt" data-id="all">All habits</button>${active().map(h=>`<button class="chip${filt===h.id?' on':''}" data-hb="filt" data-id="${esc(h.id)}">${esc(h.name)}</button>`).join('')}</div>`:''}
  <div class="row fnav"><button class="wg" data-hb="mon" data-d="-1" aria-label="Previous month" ${prevOk?'':'disabled'}>‹</button><b class="grow" style="text-align:center">${first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button class="wg" data-hb="mon" data-d="1" aria-label="Next month" ${nextOk?'':'disabled'}>›</button></div>
  <div class="hbcal"><div class="hbdow">${DOW.map(d=>`<span>${d[0]}</span>`).join('')}</div><div class="hbgrid">${cells.join('')}</div></div>
  ${h1&&isN(h1)?`<div class="hbkey"><span><i class="full"></i>Hit ${fmt(h1.target)} ${esc(h1.unit||'')}</span><span><i class="near"></i>Close (${Math.round(nearOf(h1)*100)}%+ of goal)</span><span><i class="low"></i>Well short</span><span><i class="none"></i>Not logged</span></div>`:
  `<div class="hbkey"><span><i class="full"></i>${h1?'Done':'All done'}</span>${h1?'':'<span><i class="part"></i>Some</span>'}<span><i class="none"></i>Missed</span>${h1?'<span><i class="off"></i>Not scheduled</span>':''}</div>`}
  <p class="muted small" style="margin:0">Tap a day to fill it in.</p>
  ${per?`<h2 style="margin-top:10px">Streaks</h2><div class="hbstats">${per}</div>`:'<p class="muted">No habits yet.</p>'}
  </div></section>`;
}

function vEdit(){
  const n=active().length;
  const row=(h,i)=>`<div class="hbed"><div class="row" style="flex-wrap:nowrap"><input data-hf="name" data-id="${esc(h.id)}" value="${esc(h.name)}" maxlength="60" aria-label="Habit name">
    <button class="x" data-hb="up" data-id="${esc(h.id)}" aria-label="Move up" ${i?'':'disabled'}>↑</button><button class="x" data-hb="down" data-id="${esc(h.id)}" aria-label="Move down" ${i<n-1?'':'disabled'}>↓</button><button class="x" data-hb="rm" data-id="${esc(h.id)}" aria-label="Remove ${esc(h.name)}">×</button></div>
    <div class="hbdays" role="group" aria-label="Days for ${esc(h.name)}">${DOW.map((d,k)=>`<button class="chip${sched1(h,k)?' on':''}" data-hb="dow" data-id="${esc(h.id)}" data-k="${k}" aria-pressed="${sched1(h,k)}">${d}</button>`).join('')}</div>
    ${isQ(h)?'':`<div class="hbmode" role="group" aria-label="How you log ${esc(h.name)}"><button class="chip${isN(h)?'':' on'}" data-hb="mode" data-m="check" data-id="${esc(h.id)}" aria-pressed="${!isN(h)}">Check off</button><button class="chip${isN(h)?' on':''}" data-hb="mode" data-m="num" data-id="${esc(h.id)}" aria-pressed="${isN(h)}">Type a number</button></div>
    ${isN(h)?`<div class="hbgoals"><label class="f">Goal<input type="text" inputmode="decimal" data-hf="target" data-id="${esc(h.id)}" value="${esc(fmt(h.target))}"></label><label class="f">Unit<input data-hf="unit" data-id="${esc(h.id)}" value="${esc(h.unit||'')}" maxlength="16" placeholder="hours"></label><label class="f">Yellow from<span class="hbpct"><input type="text" inputmode="numeric" data-hf="near" data-id="${esc(h.id)}" value="${Math.round(nearOf(h)*100)}">% of goal</span></label></div>`:''}`}
    ${isQ(h)?`<label class="f hbstart">Counts every day unless you log a slip. Last slip or start date<input type="date" data-hf="start" data-id="${esc(h.id)}" value="${esc(since(h))}" max="${today()}"></label>`:`<div class="muted small">${schedTxt(h)} · started ${pd(since(h)).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</div>`}</div>`;
  const missing=STARTERS.filter(s=>!active().some(h=>h.name.toLowerCase()===s.toLowerCase()));
  return `<section class="band"><div class="wrap list"><h1>Your habits</h1>
  <p class="muted" style="margin:0">Rename a habit by typing over it. Tap days to set when it counts; days left off don't break a streak.</p>
  <div class="hbeds">${active().map(row).join('')||'<p class="muted">No habits yet. Add one below.</p>'}</div>
  <div class="card"><h3>Add a habit</h3><div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="hbnew" maxlength="60" placeholder="e.g. No phone after midnight" enterkeyhint="done"><button class="p" data-hb="add">Add</button></div>
  ${missing.length?`<div class="hbchips" style="margin-top:10px">${missing.map(s=>`<button class="chip" data-hb="addn" data-n="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>`:''}</div>
  </div></section>`;
}
const sched1=(h,k)=>!h.days||!h.days.length||h.days.includes(k);

/* ---------- actions ---------- */
function newHabit(name){name=String(name||'').trim().slice(0,60);if(!name)return null;
  const h={id:nid(),name,days:null,created:today()};if(QUIT.has(name))h.kind='quit';const tg=TARGETS[name.toLowerCase()];if(tg){h.target=tg[0];h.unit=tg[1]}D.list.push(h);return h}
// after typing a number: redraw that row and the summary without stealing focus from the next box
function patch(h){const el=document.querySelector('[data-row="'+h.id+'"]');if(el)el.outerHTML=numRow(h,sel||today());const hb=document.querySelector('.hbhero');if(hb){const w=document.createElement('div');w.innerHTML=hero();hb.replaceWith(w.firstElementChild)}}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-hb]');if(!b)return;const k=b.dataset.hb,id=b.dataset.id;
  const h=id&&D.list.find(x=>x.id===id);
  if(k==='tick'&&h){const s=b.dataset.s||sel||today();D.log[s]=D.log[s]||{};try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}if(!D.log[s][id]&&!isQ(h))justT=id;if(D.log[s][id])delete D.log[s][id];else D.log[s][id]=isQ(h)?'x':1;if(!Object.keys(D.log[s]).length)delete D.log[s];
    save();H.render();
    if(isQ(h)){if(slip(h,s))H.toast((qThing(h)?qThing(h)[0].toUpperCase()+qThing(h).slice(1):'Slip')+' logged for '+(s===today()?'today':s)+'. The count starts over.',()=>{if(D.log[s]){delete D.log[s][id];if(!Object.keys(D.log[s]).length)delete D.log[s]}save();H.render()});return}
    const was=!!(D.log[s]&&D.log[s][id]);
    if(was){const n=streak(h,s===today()?null:s);if(n>=3&&[3,5,7,10,14,21,30,50,75,100,150,200,365].includes(n))H.toast(h.name+': '+n+' days in a row.')}}
  else if(k==='hint'){D.hintOff=true;save();H.render()}
  else if(k==='mode'&&h){if(b.dataset.m==='num'&&!isN(h)){h.target=h._t||1;h.unit=h.unit||'';delete h._t;save();H.render();H.toast('Set the goal and unit below.')}else if(b.dataset.m==='check'&&isN(h)){h._t=h.target;delete h.target;save();H.render()}}
  else if(k==='day'){sel=add(sel||today(),+b.dataset.d);H.render()}
  else if(k==='totoday'){sel=today();H.render()}
  else if(k==='go')H.go(b.dataset.v);
  else if(k==='starters'){STARTERS.forEach(n=>{if(!D.list.some(x=>x.name===n))newHabit(n)});D.offered=true;save();H.render();H.toast('Habits added. Change them any time in Edit.')}
  else if(k==='pick'){sel=b.dataset.s;H.go('hab-today')}
  else if(k==='filt'){filt=id;H.render()}
  else if(k==='mon'){const [y,m]=month.split('-').map(Number);const d=new Date(y,m-1+(+b.dataset.d),1);month=d.getFullYear()+'-'+p2(d.getMonth()+1);H.render()}
  else if(k==='add'){const i=document.getElementById('hbnew');const nh=newHabit(i&&i.value);if(!nh){H.toast('Type a habit name first.');i&&i.focus();return}save();if(i){i.value='';i.blur()}H.render();H.toast(nh.name+' added.')}
  else if(k==='addn'){const nh=newHabit(b.dataset.n);if(nh){save();H.render()}}
  else if((k==='up'||k==='down')&&h){const i=D.list.indexOf(h),j=k==='up'?i-1:i+1;if(j<0||j>=D.list.length)return;D.list.splice(i,1);D.list.splice(j,0,h);save();H.render()}
  else if(k==='rm'&&h){const i=D.list.indexOf(h);D.list.splice(i,1);save();H.render();
    H.toast(h.name+' removed.',()=>{D.list.splice(Math.min(i,D.list.length),0,h);save();H.render()})}
  else if(k==='dow'&&h){const kk=+b.dataset.k;let ds=h.days&&h.days.length?h.days.slice():[0,1,2,3,4,5,6];
    if(ds.includes(kk)){if(ds.length===1){H.toast('Keep at least one day.');return}ds=ds.filter(x=>x!==kk)}else ds.push(kk);
    ds.sort();h.days=ds.length===7?null:ds;save();H.render()}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.dataset&&t.dataset.hf==='val'){const h=D.list.find(x=>x.id===t.dataset.id);if(!h)return;const s=t.dataset.s||sel||today();const raw=t.value.trim();
    if(raw===''){if(D.val[s])delete D.val[s][h.id]}else{const n=parseNum(raw);if(n==null){t.value=fmt(val(h,s));H.toast('Type a number, like 7.5 or 8000.');return}D.val[s]=D.val[s]||{};D.val[s][h.id]=n}
    if(D.val[s]&&!Object.keys(D.val[s]).length)delete D.val[s];
    if(D.log[s]&&D.log[s][h.id]){delete D.log[s][h.id];if(!Object.keys(D.log[s]).length)delete D.log[s]}
    save();patch(h);try{navigator.vibrate&&navigator.vibrate(12)}catch(err){}
    if(grade(h,s)==='hit'){const n=streak(h,s===today()?null:s);if(n>=3&&[3,5,7,10,14,21,30,50,75,100,150,200,365].includes(n))H.toast(h.name+': '+n+' days in a row.')}return}
  if(t.dataset&&(t.dataset.hf==='target'||t.dataset.hf==='near'||t.dataset.hf==='unit')){const h=D.list.find(x=>x.id===t.dataset.id);if(!h)return;
    if(t.dataset.hf==='unit'){h.unit=t.value.trim().slice(0,16);save();H.toast('Saved.');return}
    const n=parseNum(t.value);
    if(t.dataset.hf==='target'){if(!n||n<=0){t.value=fmt(h.target);H.toast('A goal needs a number above 0.');return}h.target=n;save();H.toast('Goal saved.');return}
    if(n==null||n<1||n>99){t.value=Math.round(nearOf(h)*100);H.toast('Pick a number from 1 to 99.');return}h.near=n/100;save();H.toast('Yellow now starts at '+Math.round(n)+'% of the goal.');return}if(t.dataset&&t.dataset.hf==='start'){const h=D.list.find(x=>x.id===t.dataset.id);if(!h)return;
    const v=t.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v>today()){t.value=since(h);H.toast('Pick a day up to today.');return}h.start=v;save();H.render();H.toast(h.name+': '+streak(h)+' '+dayWord(streak(h))+' so far.');return}
  if(!t.dataset||t.dataset.hf!=='name')return;const h=D.list.find(x=>x.id===t.dataset.id);if(!h)return;
  const v=t.value.trim().slice(0,60);if(!v){t.value=h.name;H.toast('A habit needs a name.');return}if(v!==h.name){h.name=v;save();H.toast('Renamed.')}});
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;if(e.target.dataset&&['val','target','unit','near'].includes(e.target.dataset.hf)){e.preventDefault();e.target.blur();return}if(e.target.id==='hbnew'){e.preventDefault();document.querySelector('[data-hb=add]')?.click()}else if(e.target.dataset&&e.target.dataset.hf==='name'){e.preventDefault();e.target.blur()}});
// a new day while the app was in the background: start from today again
let lastDay=today();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&today()!==lastDay){lastDay=today();sel=null;if(String(location.hash).startsWith('#hab-'))H.render()}});

// first open: start with Josh's four habits (still editable)
// (an earlier build offered three generic starters; swap them if they were never ticked)
{const OLD=['Sleep 7+ hours','Read 20 minutes','Stretch or walk 10 minutes'];if(D.list.length&&D.list.every(h=>OLD.includes(h.name)&&!Object.values(D.log).some(l=>l[h.id]))){D.list=[];D.offered=false}}
if(!D.offered&&!D.list.length){STARTERS.forEach(n=>newHabit(n));D.offered=true;D.qAdded=true;save()}
// No caffeine came after the first four: add it once for anyone who already has habits
// Josh swapped the earnings habit for 30-45 minutes of any investing work (keeps its ticks and streak)
D.list.forEach(h=>{if(h.name==='Read 1 earnings call or transcript'){h.name='Investing 30-45 minutes';save()}});
if(!D.numMig){D.list.forEach(h=>{const tg=TARGETS[h.name.toLowerCase()];if(tg&&!isQ(h)&&!h.target){h.target=tg[0];h.unit=tg[1]}});D.numMig=true;save()}
if(!D.qAdded){if(!D.list.some(h=>/caffeine/i.test(h.name)))newHabit('No caffeine');D.qAdded=true;save()}

window.Habits={
  attach(h){H=Object.assign(H,h||{})},
  sub(v){return [['hab-today','Today'],['hab-history','History'],['hab-edit','Edit']].map(([k,l])=>[k,l,k===v])},
  html(v){try{return v==='hab-history'?vHistory():v==='hab-edit'?vEdit():vToday()}catch(err){console.error(err);return '<section class="band"><p>Habits hit a problem showing this page. Close and reopen the app.</p></section>'}},
  // for the Home tile
  summary(){const t=today(),hs=active().filter(h=>sched(h,t));return {n:active().length,due:hs.length,done:hs.filter(h=>done(h,t)).length,top:active().reduce((m,h)=>Math.max(m,streak(h)),0),quit:active().filter(isQ).map(h=>({n:streak(h),w:qWord(h)}))}},
  exportData(){return {v:1,list:D.list,log:D.log,val:D.val,qAdded:D.qAdded,numMig:true,hintOff:!!D.hintOff}},
  importData(o){if(!o||typeof o!=='object')return;D=Object.assign(DEF(),{list:Array.isArray(o.list)?o.list:[],log:o.log&&typeof o.log==='object'?o.log:{},val:o.val&&typeof o.val==='object'?o.val:{},offered:true,qAdded:true,numMig:!!o.numMig,hintOff:!!o.hintOff});sel=null;month=null;filt=null;save()},
  _test:{streak,best,rate,add,sched,since,grade,parseNum,get D(){return D},set D(v){D=v}}
};
})();
