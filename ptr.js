// Pull to refresh, iOS style: the page slides down under the header and a small grey spinner
// fills in tick by tick. Release past the line to load the newest app version.
// On Invest it also fetches stale prices and reruns the risk model after the reload.
(function(){
  const TRIG=64,HOLD=52,N=12,FLAG='lifeapp.ptr.inv';
  let y0=null,x0=0,dy=0,on=false,busy=false,top0=0;
  const ind=document.createElement('div');ind.id='ptr';ind.setAttribute('aria-hidden','true');
  let ticks='';for(let i=0;i<N;i++)ticks+=`<i style="transform:rotate(${i*360/N}deg)"></i>`;
  ind.innerHTML=`<div class="ptr-s">${ticks}</div>`;
  const css=document.createElement('style');css.textContent=`
#ptr{position:fixed;left:0;right:0;top:0;height:${HOLD}px;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4;opacity:0;transition:opacity .2s}
#ptr.vis{opacity:1}
#ptr .ptr-s{position:relative;width:22px;height:22px}
#ptr .ptr-s i{position:absolute;left:10px;top:0;width:2.4px;height:6.5px;border-radius:2px;background:light-dark(#8e8e93,#98989f);transform-origin:1.2px 11px;opacity:0;transition:opacity .08s}
#ptr.spin .ptr-s{animation:ptrspin 1s steps(${N}) infinite}
#ptr.spin .ptr-s i{opacity:1}
${Array.from({length:N},(_,i)=>`#ptr.spin .ptr-s i:nth-child(${i+1}){opacity:${(0.25+0.75*(i+1)/N).toFixed(2)}}`).join('')}
@keyframes ptrspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#ptr.spin .ptr-s{animation-duration:2.4s}}
#main.ptr-back,#subnav.ptr-back{transition:transform .32s cubic-bezier(.2,.8,.2,1)}`;
  document.head.appendChild(css);
  const add=()=>document.body&&document.body.appendChild(ind);if(document.body)add();else document.addEventListener('DOMContentLoaded',add);
  const els=()=>['subnav','main'].map(i=>document.getElementById(i)).filter(Boolean);
  const cur=()=>{try{return view}catch(e){return location.hash.slice(1)}};
  const resting=()=>!!document.querySelector('.wbar.rest');
  const blocked=t=>{const d=document.getElementById('dlg');if(d&&d.open)return true;const a=document.activeElement;
    if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;return !!(t&&t.closest&&t.closest('input,textarea,select,[contenteditable],svg,canvas,.ivsc'))};
  const headBottom=()=>{const h=document.querySelector('header.top');return h?Math.max(0,h.getBoundingClientRect().bottom):0};
  // Rubber band: easy at first, stiffer the further you pull.
  const band=d=>{const m=140;return m*(1-Math.exp(-d/(m*1.6)))*1.25};
  const ticksOn=k=>{const is=ind.querySelectorAll('i');is.forEach((el,i)=>{el.style.opacity=i<k?String(0.35+0.65*(i+1)/N):'0'})};
  const clearTicks=()=>ind.querySelectorAll('i').forEach(el=>el.style.opacity='');
  function place(p,anim){ind.style.top=(top0+Math.max(0,p-HOLD)/2)+'px';
    ind.style.height=Math.min(p,HOLD)+'px';
    els().forEach(m=>{m.classList.toggle('ptr-back',!!anim);m.style.transform=p?`translateY(${p}px)`:''})}
  function reset(){ind.className='';clearTicks();place(0,true);
    setTimeout(()=>els().forEach(m=>{if(!m.style.transform)m.classList.remove('ptr-back')}),360)}
  const say=m=>{try{toast(m)}catch(e){}};
  document.addEventListener('touchstart',e=>{
    if(busy||e.touches.length!==1||window.scrollY>0||(document.scrollingElement||document.documentElement).scrollTop>0||blocked(e.target)){y0=null;return}
    y0=e.touches[0].clientY;x0=e.touches[0].clientX;dy=0;on=false;top0=headBottom()},{passive:true});
  document.addEventListener('touchmove',e=>{
    if(y0==null)return;const t=e.touches[0],d=t.clientY-y0,dx=Math.abs(t.clientX-x0);
    if(!on){if(d<8&&dx<8)return;if(d<=0||dx>d||window.scrollY>0){y0=null;return}on=true}
    dy=Math.max(0,d);const p=band(dy);ind.className='vis';place(p,false);
    ticksOn(Math.min(N,Math.floor(N*Math.max(0,p-14)/(TRIG-14))));if(e.cancelable)e.preventDefault()},{passive:false});
  const end=()=>{if(y0==null)return;y0=null;if(!on)return;on=false;
    if(band(dy)<TRIG){reset();return}
    if(resting()){reset();say('Finish or skip your rest first, then pull to refresh.');return}
    go()};
  document.addEventListener('touchend',end,{passive:true});document.addEventListener('touchcancel',()=>{if(on)reset();y0=null;on=false},{passive:true});
  function hold(){clearTicks();ind.className='vis spin';place(HOLD,true)}
  async function go(){
    busy=true;hold();
    try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r)await Promise.race([r.update(),new Promise(z=>setTimeout(z,2500))])}catch(e){}
    try{if(String(cur()).startsWith('inv-'))sessionStorage.setItem(FLAG,'1')}catch(e){}
    location.reload();
  }
  // After a pull on Invest, fetch stale prices and rerun the model once the app is back,
  // with the spinner held under the header until it finishes.
  window.addEventListener('load',()=>{if(/[?&]ptrdemo=1/.test(location.search)){top0=headBottom();hold();return}let f=null;try{f=sessionStorage.getItem(FLAG);sessionStorage.removeItem(FLAG)}catch(e){}
    if(!f||!window.Invest||!Invest.refresh)return;top0=headBottom();busy=true;hold();
    Promise.resolve(Invest.refresh(false)).catch(()=>{}).finally(()=>{busy=false;reset()})});
})();
