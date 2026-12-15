// Pull to refresh: swipe down from the top of any screen to load the newest app version.
// On Invest it also re-fetches prices and reruns the risk model after the reload.
(function(){
  const TRIG=70,MAX=110,FLAG='lifeapp.ptr.inv';
  let y0=null,x0=0,dy=0,on=false,busy=false;
  const ind=document.createElement('div');ind.id='ptr';ind.setAttribute('aria-hidden','true');
  ind.innerHTML='<div class="ptr-c"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 4v4l-3-3m3 3 3-3M12 8a6 6 0 1 1-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
  const css=document.createElement('style');css.textContent=`#ptr{position:fixed;left:0;right:0;top:calc(env(safe-area-inset-top,0px) - 50px);height:44px;display:flex;justify-content:center;pointer-events:none;z-index:60;transition:transform .2s ease}
#ptr.drag{transition:none}#ptr .ptr-c{width:40px;height:40px;border-radius:50%;background:var(--card,#fff);color:var(--ink,#111);box-shadow:0 2px 10px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center}
#ptr svg{transition:transform .15s}#ptr.ready svg{transform:rotate(180deg)}#ptr.spin svg{animation:ptrspin .8s linear infinite}
@keyframes ptrspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){#ptr.spin svg{animation-duration:2.4s}}`;
  document.head.appendChild(css);
  const add=()=>document.body&&document.body.appendChild(ind);if(document.body)add();else document.addEventListener('DOMContentLoaded',add);
  const cur=()=>{try{return view}catch(e){return location.hash.slice(1)}};
  const resting=()=>!!document.querySelector('.wbar.rest');
  const blocked=t=>{const d=document.getElementById('dlg');if(d&&d.open)return true;const a=document.activeElement;
    if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return true;return !!(t&&t.closest&&t.closest('input,textarea,select,[contenteditable],svg,canvas'))};
  const show=(p,cls)=>{ind.style.transform=`translateY(${p}px)`;ind.className=cls||''};
  const say=m=>{try{toast(m)}catch(e){}};
  document.addEventListener('touchstart',e=>{
    if(busy||e.touches.length!==1||window.scrollY>0||(document.scrollingElement||document.documentElement).scrollTop>0||blocked(e.target)){y0=null;return}
    y0=e.touches[0].clientY;x0=e.touches[0].clientX;dy=0;on=false},{passive:true});
  document.addEventListener('touchmove',e=>{
    if(y0==null)return;const t=e.touches[0],d=t.clientY-y0,dx=Math.abs(t.clientX-x0);
    if(!on){if(d<8&&dx<8)return;if(d<=0||dx>d||window.scrollY>0){y0=null;return}on=true}
    dy=Math.max(0,d);const p=Math.min(MAX,dy*0.5);show(p,'drag'+(p>=TRIG?' ready':''));if(e.cancelable)e.preventDefault()},{passive:false});
  const end=()=>{if(y0==null)return;y0=null;if(!on){return}on=false;
    if(Math.min(MAX,dy*0.5)<TRIG){show(0);return}
    if(resting()){show(0);say('Finish or skip your rest first, then pull to refresh.');return}
    go()};
  document.addEventListener('touchend',end,{passive:true});document.addEventListener('touchcancel',()=>{y0=null;on=false;show(0)},{passive:true});
  async function go(){
    busy=true;show(56,'spin');
    try{const r=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(r)await Promise.race([r.update(),new Promise(z=>setTimeout(z,2500))])}catch(e){}
    try{if(String(cur()).startsWith('inv-'))sessionStorage.setItem(FLAG,'1')}catch(e){}
    location.reload();
  }
  // After a pull on Invest, fetch fresh prices and rerun the model once the app is back.
  window.addEventListener('load',()=>{let f=null;try{f=sessionStorage.getItem(FLAG);sessionStorage.removeItem(FLAG)}catch(e){}
    if(!f||!window.Invest||!Invest.refresh)return;show(56,'spin');
    Promise.resolve(Invest.refresh(false)).catch(()=>{}).finally(()=>{show(0);say('Prices and risk updated.')})});
})();
