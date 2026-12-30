/* Life app: Investing section.
   Portfolio, P&L, factor risk model, per-position news, earnings and thesis notes.
   Everything personal (positions, theses, keys) stays in this browser's localStorage.
   Nothing about holdings is in this file. */
(function(){
'use strict';
const LSK='lifeapp.invest.v1', LSC='lifeapp.invest.cache.v1';
const STY=[['Size','IWM','SPY'],['Value','IWD','IWF'],['Momentum','MTUM','SPY'],['Quality','QUAL','SPY'],['Low vol','USMV','SPY']];
const SECT={'Technology':'XLK','Semiconductors':'SMH','Communication Services':'XLC','Consumer Discretionary':'XLY','Consumer Staples':'XLP','Industrials':'XLI','Financials':'XLF','Health Care':'XLV','Energy':'XLE','Materials':'XLB','Utilities':'XLU','Real Estate':'XLRE'};
const SECN=Object.keys(SECT);
const FACTOR_TIP={Market:'how much you move with the S&P 500',Size:'small caps beat large caps',Value:'cheap stocks beat growth stocks',Momentum:'recent winners keep winning','Quality':'profitable, steady companies lead','Low vol':'defensive, low-volatility stocks lead'};
const LOOK=252, HL=63, REB=21, KEEP=540, FXF=1.38;
const VIEWS=['inv-port','inv-risk','inv-events','inv-setup','inv-pos','inv-fx'];
const FXS='USD/CAD';
const STRESSX=['SMH','XLK'];
const HOURS={bmo:'before the open',amc:'after the close',dmh:'during market hours'};

let H={go:()=>{},render:()=>{},toast:()=>{}};
const DEF=()=>({v:1,pos:[],cash:{CAD:0,USD:0},th:{},ev:[],keys:{fh:'',td:'',ai:''},fx:{manual:null},demo:false,risk:{cap:0.10,capTheme:0.25,dd:0.20,intent:{}}});
const CDEF=()=>({px:{},q:{},news:{},earn:{},surp:{},prof:{},fx:null});
let D=Object.assign(DEF(),load(LSK)||{});
let C=Object.assign(CDEF(),load(LSC)||{});
for(const k of ['cash','th','keys','fx','risk'])D[k]=Object.assign(DEF()[k],D[k]||{});
if(!Array.isArray(D.pos))D.pos=[];if(!Array.isArray(D.ev))D.ev=[];
let fxRange='1Y', sel=null, model=null, modelKey='', P={run:false,done:0,total:0,label:'',errs:[],note:''}, lastAuto=0, busy={};
const test={};

/* ---------- small helpers ---------- */
function load(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function save(){try{localStorage.setItem(LSK,JSON.stringify(D))}catch(e){H.toast('Could not save on this phone.')}}
function saveCache(){
  for(let i=0;i<3;i++){try{localStorage.setItem(LSC,JSON.stringify(C));return}catch(e){
    // out of space: trim older price history and news, then try again
    for(const s in C.px){const h=C.px[s];if(h&&h.d.length>300){h.d=h.d.slice(-300);h.c=h.c.slice(-300)}}
    C.news={};}}
}
let saveT=null;const saveSoon=()=>{clearTimeout(saveT);saveT=setTimeout(save,300)};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d)};
const dDiff=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);
const fmtD=s=>new Date(s+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
const fmtT=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const isCad=s=>/\.(TO|V|NE|CN)$/i.test(s||'');
const num=v=>{const x=parseFloat(String(v??'').replace(/[$,\s]/g,''));return isNaN(x)?null:x};
const money=(v,dp=0)=>v==null||isNaN(v)?'–':(v<0?'−':'')+'$'+Math.abs(v).toLocaleString(undefined,{minimumFractionDigits:dp,maximumFractionDigits:dp});
const smoney=v=>v==null||isNaN(v)?'–':(v>0.5?'+':v<-0.5?'−':'')+'$'+Math.abs(Math.round(v)).toLocaleString();
const pct=(v,dp=1)=>v==null||isNaN(v)?'–':(v>0?'+':v<0?'−':'')+Math.abs(v*100).toFixed(dp)+'%';
const upct=(v,dp=1)=>v==null||isNaN(v)?'–':(Math.abs(v*100)<0.5*Math.pow(10,-dp)?0:v*100).toFixed(dp)+'%';
const sg=(v,dp=2)=>v==null||isNaN(v)?'–':(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(dp);
const cl=v=>v>0?'up':v<0?'dn':'';
const px$=(v)=>v==null?'–':v>=1000?money(v,0):money(v,2);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const safeUrl=u=>/^https?:\/\//i.test(String(u||''))?String(u):'';
const thOf=s=>D.th[s]||(D.th[s]={thesis:'',right:'',wrong:'',kw:'',log:[]});

/* ---------- prices and book ---------- */
function quote(sym){
  const q=C.q[sym],h=C.px[sym];const mp=(D.pos.find(p=>p.sym===sym)||{}).mp;
  if(q&&q.c>0)return {c:q.c,pc:q.pc||q.c,t:q.t,src:'quote'};
  if(h&&h.c.length>1){const n=h.c.length;return {c:h.c[n-1],pc:h.c[n-2],t:h.t,src:'close',d:h.d[n-1]}}
  if(+mp>0)return {c:+mp,pc:+mp,t:null,src:'manual'};
  return null;
}
function fxRate(){if(+D.fx.manual>0)return +D.fx.manual;if(D.demo)return 1.37;return C.fx&&C.fx.r>0?C.fx.r:null}
function book(){
  const fxr=fxRate(),fx=fxr||FXF;
  const rows=D.pos.filter(p=>p.sym&&p.sh).map(p=>{
    const q=quote(p.sym),m=p.ccy==='USD'?fx:1,px=q?q.c:null,cost=+p.cost||null;
    const mv=px!=null?p.sh*px*m:(cost?p.sh*cost*m:0);
    return Object.assign({},p,{q,px,m,mv,day:q?p.sh*(q.c-q.pc)*m:0,dayp:q&&q.pc?q.c/q.pc-1:null,
      pl:px!=null&&cost?p.sh*(px-cost)*m:null,plp:px!=null&&cost?(px/cost-1)*(p.sh<0?-1:1):null,cb:cost?Math.abs(p.sh*cost*m):null});
  });
  const cash=(+D.cash.CAD||0)+(+D.cash.USD||0)*fx;
  const inv=rows.reduce((a,r)=>a+r.mv,0),nav=inv+cash;
  rows.forEach(r=>r.w=nav?r.mv/nav:0);
  const day=rows.reduce((a,r)=>a+r.day,0),pl=rows.reduce((a,r)=>a+(r.pl||0),0),cb=rows.reduce((a,r)=>a+(r.cb||0),0);
  const lg=rows.filter(r=>r.mv>0).reduce((a,r)=>a+r.mv,0),sh=rows.filter(r=>r.mv<0).reduce((a,r)=>a+r.mv,0);
  const usdNeeded=rows.some(r=>r.ccy==='USD')||+D.cash.USD;
  const qt=rows.map(r=>r.q&&r.q.src!=='manual'&&r.q.t).filter(Boolean);
  return {rows,cash,nav,fx,fxOk:!!fxr||!usdNeeded,day,dayp:nav-day?day/(nav-day):0,pl,plp:cb?pl/cb:null,long:lg,short:sh,
    unpriced:rows.filter(r=>!r.q||r.q.src==='manual').map(r=>r.sym),asof:qt.length?Math.min(...qt):null};
}

/* ---------- factor risk model (port of the Python risk monitor) ---------- */
function rets(h){const m=new Map();if(!h)return m;for(let i=1;i<h.d.length;i++){const a=h.c[i-1],b=h.c[i];if(a>0&&b>0)m.set(h.d[i],b/a-1)}return m}
function factorSyms(secs){return [...new Set(['SPY',...STY.flatMap(s=>[s[1],s[2]]),...secs.map(s=>SECT[s])])]}
const MINH=130;
const hasH=s=>C.px[s]&&C.px[s].d.length>=MINH;
function buildFactors(secs){
  // Runs with whatever has loaded: SPY is required, a missing style or sector fund counts as flat until it arrives.
  const need=factorSyms(secs),miss=need.filter(s=>!hasH(s));
  if(!hasH('SPY'))return {miss,none:1};
  const R={};need.forEach(s=>R[s]=hasH(s)?rets(C.px[s]):null);const got=need.filter(s=>R[s]);
  const dates=[...R.SPY.keys()].filter(d=>got.every(s=>R[s].has(d))).sort();
  const g=(s,d)=>R[s]?R[s].get(d):0;
  const names=['Market',...STY.map(s=>s[0]),...secs];
  const F=names.map(()=>new Float64Array(dates.length));
  dates.forEach((d,t)=>{const m=R.SPY.get(d);F[0][t]=m;STY.forEach((s,j)=>F[1+j][t]=R[s[1]]&&R[s[2]]?g(s[1],d)-g(s[2],d):0);secs.forEach((sc,j)=>F[6+j][t]=R[SECT[sc]]?g(SECT[sc],d)-m:0)});
  return {dates,names,F,miss};
}
function solve(A,b){ // Gaussian elimination with partial pivoting
  const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];
    const v=M[c][c];if(Math.abs(v)<1e-14)continue;for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/v;if(f)for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}
  return M.map((r,i)=>Math.abs(r[i])<1e-14?0:r[n]/r[i]);
}
function ols(X,y){
  const n=y.length,p=X[0].length+1,A=Array.from({length:p},()=>new Array(p).fill(0)),v=new Array(p).fill(0);
  for(let t=0;t<n;t++){const row=[1,...X[t]];for(let i=0;i<p;i++){v[i]+=row[i]*y[t];for(let j=i;j<p;j++)A[i][j]+=row[i]*row[j]}}
  for(let i=0;i<p;i++)for(let j=0;j<i;j++)A[i][j]=A[j][i];
  for(let i=1;i<p;i++)A[i][i]+=1e-9*n;
  const b=solve(A,v),res=new Array(n);let ss=0;
  for(let t=0;t<n;t++){let f=b[0];for(let i=1;i<p;i++)f+=b[i]*X[t][i-1];res[t]=y[t]-f;ss+=res[t]*res[t]}
  return {a:b[0],b:b.slice(1),res,s2:ss/Math.max(1,n-p)};
}
function ewmaCov(F,T){
  const K=F.length,lam=Math.pow(.5,1/HL);let ws=0;const w=new Float64Array(T);
  for(let t=0;t<T;t++){w[t]=Math.pow(lam,T-1-t);ws+=w[t]}
  const mu=F.map(f=>{let s=0;for(let t=0;t<T;t++)s+=w[t]*f[t];return s/ws});
  const S=Array.from({length:K},()=>new Array(K).fill(0));
  for(let i=0;i<K;i++)for(let j=i;j<K;j++){let s=0;for(let t=0;t<T;t++)s+=w[t]*(F[i][t]-mu[i])*(F[j][t]-mu[j]);S[i][j]=S[j][i]=s/ws*252}
  return S;
}
const mv=(M,x)=>M.map(r=>r.reduce((a,v,j)=>a+v*x[j],0));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function runModel(bk){
  const pos=bk.rows.filter(r=>r.mv&&C.px[r.sym]&&C.px[r.sym].d.length>60);
  const skipped=bk.rows.filter(r=>!pos.includes(r)).map(r=>r.sym);
  if(!pos.length)return {err:'nohist',skipped};
  const secs=[...new Set(pos.map(r=>r.sector).filter(s=>SECT[s]))];
  const fac=buildFactors(secs);if(fac.none)return {err:'nofactors',miss:['SPY']};
  const T=fac.dates.length,K=fac.names.length;if(T<MINH-10)return {err:'short'};
  const SR=pos.map(r=>rets(C.px[r.sym]));
  const fit=k=>pos.map((r,i)=>{
    const cols=[0,1,2,3,4,5],si=fac.names.indexOf(r.sector);if(si>=6)cols.push(si);
    const X=[],y=[],ds=[];
    for(let t=Math.max(0,k-LOOK);t<k;t++){const d=fac.dates[t],v=SR[i].get(d);if(v!==undefined&&Math.abs(v)<0.6){X.push(cols.map(c=>fac.F[c][t]));y.push(v);ds.push(d)}}
    const b=new Array(K).fill(0);
    if(y.length<60){const m=y.reduce((a,v)=>a+v,0)/(y.length||1);return {b,s2:y.length>2?y.reduce((a,v)=>a+(v-m)**2,0)/(y.length-1):0.0004,ok:false,n:y.length}}
    const o=ols(X,y);cols.forEach((c,j)=>b[c]=o.b[j]);
    return {b,s2:o.s2,ok:true,n:y.length,res:o.res,ds};
  });
  const cur=fit(T),w=pos.map(r=>r.w);
  const x=new Array(K).fill(0);cur.forEach((f,i)=>f.b.forEach((v,k)=>x[k]+=w[i]*v));
  const Fm=ewmaCov(fac.F,T),Fx=mv(Fm,x),fvar=dot(x,Fx);
  const s2a=cur.map(f=>f.s2*252),spec=w.reduce((a,v,i)=>a+v*v*s2a[i],0),tot=fvar+spec,vol=Math.sqrt(Math.max(tot,0));
  const fc=x.map((v,k)=>tot?v*Fx[k]/tot:0);
  const pc=pos.map((r,i)=>tot?(w[i]*dot(cur[i].b,Fx)+w[i]*w[i]*s2a[i])/tot:0);
  const wi=pos.map((r,i)=>{const x2=x.map((v,k)=>v-w[i]*cur[i].b[k]);const t2=dot(x2,mv(Fm,x2))+spec-w[i]*w[i]*s2a[i];return Math.sqrt(Math.max(t2,0))-vol});
  const grp={Market:fc[0],Styles:fc.slice(1,6).reduce((a,v)=>a+v,0),Sectors:fc.slice(6).reduce((a,v)=>a+v,0),Idio:tot?spec/tot:0};
  // attribution: betas refit every 21 days with only earlier data, current weights held through history
  const at={d:[],tot:[],mkt:[],sty:[],sec:[],idio:[]};let c=[0,0,0,0,0];
  for(let k=LOOK;k<T;k+=REB){
    const fk=fit(k),xk=new Array(K).fill(0);fk.forEach((f,i)=>f.b.forEach((v,j)=>xk[j]+=w[i]*v));
    for(let t=k;t<Math.min(k+REB,T);t++){const d=fac.dates[t];let rp=0;SR.forEach((m,i)=>{const v=m.get(d);if(v!==undefined&&Math.abs(v)<0.6)rp+=w[i]*v});
      const mk=xk[0]*fac.F[0][t];let st=0,se=0;for(let j=1;j<6;j++)st+=xk[j]*fac.F[j][t];for(let j=6;j<K;j++)se+=xk[j]*fac.F[j][t];
      c=[c[0]+rp,c[1]+mk,c[2]+st,c[3]+se,c[4]+rp-mk-st-se];at.d.push(d);at.tot.push(c[0]);at.mkt.push(c[1]);at.sty.push(c[2]);at.sec.push(c[3]);at.idio.push(c[4])}
  }
  // residual correlation between names over the current window
  const pairs=[];
  for(let i=0;i<pos.length;i++)for(let j=i+1;j<pos.length;j++){
    if(!cur[i].ok||!cur[j].ok)continue;const mj=new Map(cur[j].ds.map((d,t)=>[d,cur[j].res[t]]));const a=[],b=[];
    cur[i].ds.forEach((d,t)=>{const v=mj.get(d);if(v!==undefined){a.push(cur[i].res[t]);b.push(v)}});
    if(a.length<60)continue;const ma=a.reduce((s,v)=>s+v,0)/a.length,mb=b.reduce((s,v)=>s+v,0)/b.length;let sab=0,saa=0,sbb=0;
    a.forEach((v,t)=>{sab+=(v-ma)*(b[t]-mb);saa+=(v-ma)**2;sbb+=(b[t]-mb)**2});const r=sab/Math.sqrt(saa*sbb||1);pairs.push([pos[i].sym,pos[j].sym,r]);
  }
  pairs.sort((p,q)=>Math.abs(q[2])-Math.abs(p[2]));
  const per={};pos.forEach((r,i)=>per[r.sym]={b:cur[i].b,beta:cur[i].b[0],spec:Math.sqrt(s2a[i]),pc:pc[i],wi:wi[i],ok:cur[i].ok,sector:r.sector});
  return {names:fac.names,x,fc,pc,wi,grp,vol,fvol:Math.sqrt(Math.max(fvar,0)),svol:Math.sqrt(spec),idio:tot?spec/tot:0,
    miss:fac.miss,var95:1.645*vol/Math.sqrt(252)*bk.nav,pos:pos.map(r=>r.sym),w,at,Fm,pairs:pairs.filter(p=>Math.abs(p[2])>=0.25).slice(0,5),per,skipped,asof:fac.dates[T-1],days:T};
}
function getModel(bk){
  const key=JSON.stringify([D.pos.map(p=>[p.sym,p.sh,p.ccy,p.sector]),D.cash,fxRate(),Object.keys(C.px).map(s=>C.px[s].t),Object.keys(C.q).length]);
  if(key!==modelKey){modelKey=key;try{model=runModel(bk)}catch(e){model={err:'fail',msg:String(e&&e.message||e)}}}
  return model;
}

/* ---------- data services ---------- */
class ApiErr extends Error{constructor(kind,msg){super(msg||kind);this.kind=kind}}
async function getJSON(url){
  if(navigator.onLine===false)throw new ApiErr('offline','This phone is offline.');
  let r;try{r=await fetch(url,{cache:'no-store'})}catch(e){throw new ApiErr('blocked','The browser could not reach the data service.')}
  let j=null;try{j=await r.json()}catch(e){}
  if(r.status===401)throw new ApiErr('key',(j&&(j.error||j.message))||'The key was refused.');
  if(r.status===403)throw new ApiErr('plan',(j&&(j.error||j.message))||'This data is not on the free plan.');
  if(r.status===429)throw new ApiErr('rate','Too many requests for the free plan right now.');
  if(!r.ok)throw new ApiErr('http','The service answered with error '+r.status+'.');
  return j;
}
let tdLast=0,fhLast=0,GAP={td:8000,fh:1100,wait:61000};
let tdQ=Promise.resolve(),fhQ=Promise.resolve();
function gate(which,gap){const prev=which==='td'?tdQ:fhQ;const p=prev.then(async()=>{const last=which==='td'?tdLast:fhLast;const w=last+gap-Date.now();if(w>0)await sleep(w);if(which==='td')tdLast=Date.now();else fhLast=Date.now()});
  if(which==='td')tdQ=p.catch(()=>{});else fhQ=p.catch(()=>{});return p}
async function td(path,params){
  await gate('td',GAP.td);
  const j=await getJSON('https://api.twelvedata.com/'+path+'?'+new URLSearchParams(Object.assign({},params,{apikey:D.keys.td})));
  if(j&&j.status==='error'){const c=+j.code,msg=String(j.message||'No data.').replace(/\*\*/g,'');throw new ApiErr(c===429?'rate':c===401?'key':c===403||/plan/i.test(msg)?'plan':'data',/plan/i.test(msg)?'Not on the free Twelve Data plan.':msg)}
  return j;
}
async function tdR(path,params){
  try{return await td(path,params)}catch(e){if(e.kind!=='rate')throw e;P.label='Waiting a minute for the free data limit';H.render();await sleep(GAP.wait);return td(path,params)}
}
async function fh(path,params){
  await gate('fh',GAP.fh);
  return getJSON('https://finnhub.io/api/v1/'+path+'?'+new URLSearchParams(Object.assign({},params,{token:D.keys.fh})));
}
function tdSym(s){const m=String(s).match(/^(.*)\.(TO|V|NE|CN)$/i);if(!m)return {symbol:s};return {symbol:m[1],exchange:{TO:'TSX',V:'TSXV',NE:'NEO',CN:'CSE'}[m[2].toUpperCase()]}}
async function fetchHist(sym,force){
  const h=C.px[sym];let n=KEEP;
  if(h&&h.d.length>LOOK&&!force){const gap=dDiff(h.d[h.d.length-1],today());n=Math.min(KEEP,Math.max(5,gap+5))}
  const j=await tdR('time_series',Object.assign(tdSym(sym),{interval:'1day',outputsize:n}));
  const vals=(j&&j.values||[]).map(v=>[String(v.datetime).slice(0,10),+v.close]).filter(v=>v[1]>0);
  if(!vals.length)throw new ApiErr('data','No price history came back.');
  const m=new Map(h&&!force?h.d.map((d,i)=>[d,h.c[i]]):[]);vals.forEach(([d,c])=>m.set(d,c));
  const ds=[...m.keys()].sort().slice(-KEEP);C.px[sym]={d:ds,c:ds.map(d=>m.get(d)),t:Date.now()};
}
const stale=(s,ms)=>!C.px[s]||Date.now()-C.px[s].t>ms;
function syms(){return [...new Set(D.pos.filter(p=>p.sym&&p.sh).map(p=>p.sym))]}
async function refresh(force){
  if(P.run||D.demo)return;const ss=syms();if(!ss.length)return;
  if(!D.keys.fh&&!D.keys.td){P.note='nokeys';return}
  P={run:true,done:0,total:0,label:'Updating prices',errs:[],note:''};H.render();
  const stop=e=>['blocked','key','offline'].includes(e.kind);
  try{
    if(D.keys.fh){
      for(const s of ss){if(isCad(s))continue;P.label='Live price for '+s;
        try{const q=await fh('quote',{symbol:s});if(q&&q.c>0)C.q[s]={c:q.c,pc:q.pc,t:Date.now()};else delete C.q[s]}
        catch(e){P.errs.push('Finnhub, '+s+': '+e.message);if(stop(e))break}
        if(!C.prof[s]){try{const p=await fh('stock/profile2',{symbol:s});C.prof[s]=p&&p.name?{name:p.name,ind:p.finnhubIndustry||'',ccy:p.currency||''}:{none:1};applyProfile(s)}catch(e){if(stop(e))break}}
      }
      saveCache();H.render();
    }
    if(D.keys.td){
      const usd=D.pos.some(p=>p.ccy==='USD')||+D.cash.USD;
      if(usd&&!(+D.fx.manual>0)&&(!C.fx||Date.now()-C.fx.t>6*36e5||force)){
        P.label='USD/CAD rate';try{const j=await tdR('exchange_rate',{symbol:'USD/CAD'});if(+j.rate>0)C.fx={r:+j.rate,t:Date.now()}}catch(e){P.errs.push('USD/CAD: '+e.message);if(stop(e))throw e}
      }
      const secs=[...new Set(D.pos.map(p=>p.sector).filter(s=>SECT[s]))];
      const need=[...new Set(['SPY',...ss,...factorSyms(secs),...STRESSX,FXS])].filter(s=>force||stale(s,12*36e5));
      P.total=need.length;P.done=0;
      for(const s of need){P.label='Price history '+(P.done+1)+' of '+need.length+': '+s;H.render();
        try{await fetchHist(s,force)}catch(e){
          // a request cut off when the phone pauses the app: wait a moment and try once more
          let err=e;if(e.kind==='blocked'){await sleep(4000);try{await fetchHist(s,force);err=null}catch(e2){err=e2}}
          if(err){P.errs.push(s+': '+err.message);if(stop(err))break}}
        P.done++;if(P.done%4===0)saveCache();
        if(P.done===1+ss.length){saveCache();modelKey='';H.render()} // SPY and your names are in: show rough suggestions now
      }
    }
  }catch(e){}
  finally{P.run=false;P.label='';C.lastErr=P.errs.length?{t:Date.now(),list:P.errs.slice(0,6)}:null;saveCache();modelKey='';H.render()}
}
const IND={semiconductors:'Semiconductors',technology:'Technology','electrical equipment':'Industrials',machinery:'Industrials','aerospace & defense':'Industrials','building':'Industrials','construction':'Industrials',logistics:'Industrials','road & rail':'Industrials','airlines':'Industrials','industrial conglomerates':'Industrials','commercial services & supplies':'Industrials','professional services':'Industrials','trading companies & distributors':'Industrials',retail:'Consumer Discretionary','hotels, restaurants & leisure':'Consumer Discretionary','textiles, apparel & luxury goods':'Consumer Discretionary',automobiles:'Consumer Discretionary','auto components':'Consumer Discretionary','leisure products':'Consumer Discretionary','household durables':'Consumer Discretionary','diversified consumer services':'Consumer Discretionary','consumer products':'Consumer Staples','food products':'Consumer Staples',beverages:'Consumer Staples',tobacco:'Consumer Staples','food & staples retailing':'Consumer Staples','personal products':'Consumer Staples',media:'Communication Services',telecommunication:'Communication Services',communications:'Communication Services',banking:'Financials',financial:'Financials','financial services':'Financials',insurance:'Financials','capital markets':'Financials',pharmaceuticals:'Health Care',biotechnology:'Health Care','health care':'Health Care','life sciences tools & services':'Health Care',energy:'Energy','oil & gas':'Energy',chemicals:'Materials',metals:'Materials','metals & mining':'Materials',packaging:'Materials',utilities:'Utilities','real estate':'Real Estate'};
function applyProfile(s){const pr=C.prof[s];if(!pr||pr.none)return;let ch=false;
  D.pos.forEach(p=>{if(p.sym!==s)return;if(!p.name){p.name=pr.name;ch=true}if(!p.sector&&pr.ind){const g=IND[pr.ind.toLowerCase()];if(g){p.sector=g;ch=true}}});if(ch)save()}
async function loadNews(s,force){
  if(!D.keys.fh||busy['n'+s])return;const c=C.news[s];if(c&&!force&&Date.now()-c.t<20*6e4)return;
  busy['n'+s]=1;try{const j=await fh('company-news',{symbol:s,from:addDays(today(),-21),to:today()});
    C.news[s]={t:Date.now(),items:(Array.isArray(j)?j:[]).sort((a,b)=>b.datetime-a.datetime).slice(0,30).map(n=>({h:n.headline,s:n.source,u:n.url,t:n.datetime*1000,x:String(n.summary||'').slice(0,280)}))};saveCache()}
  catch(e){C.news[s]={t:Date.now(),err:e.message,items:(c&&c.items)||[]}}
  finally{delete busy['n'+s];H.render()}
}
async function loadEarn(s,force){
  if(!D.keys.fh||busy['e'+s])return;const c=C.earn[s];if(c&&!force&&Date.now()-c.t<12*36e5)return;
  busy['e'+s]=1;try{
    const j=await fh('calendar/earnings',{symbol:s,from:addDays(today(),-400),to:addDays(today(),200)});
    const list=((j&&j.earningsCalendar)||[]).map(e=>({d:e.date,h:e.hour||'',eps:e.epsEstimate,epsA:e.epsActual,rev:e.revenueEstimate,revA:e.revenueActual,q:e.quarter,y:e.year})).sort((a,b)=>a.d<b.d?-1:1);
    C.earn[s]={t:Date.now(),list};
    try{const su=await fh('stock/earnings',{symbol:s});C.surp[s]=(Array.isArray(su)?su:[]).slice(0,4).map(e=>({p:e.period,a:e.actual,e:e.estimate,sp:e.surprisePercent}))}catch(e){}
    saveCache()}
  catch(e){C.earn[s]={t:Date.now(),err:e.message,list:(c&&c.list)||[]}}
  finally{delete busy['e'+s];H.render()}
}
async function loadEarnAll(force){for(const s of syms())if(!isCad(s))await loadEarn(s,force)}
function nextEarn(s){const l=C.earn[s]&&C.earn[s].list||[];const t=today();return l.find(e=>e.d>=t)||null}
function lastEarn(s){const l=C.earn[s]&&C.earn[s].list||[];const t=today();return [...l].reverse().find(e=>e.d<t)||null}
function autoRefresh(){
  if(D.demo||P.run||Date.now()-lastAuto<120000||!syms().length||(!D.keys.fh&&!D.keys.td))return;
  const qOld=syms().filter(s=>!isCad(s)).some(s=>!C.q[s]||Date.now()-C.q[s].t>3*6e4)&&D.keys.fh;
  const secs=[...new Set(D.pos.map(p=>p.sector).filter(s=>SECT[s]))];
  const hOld=D.keys.td&&[...syms(),...factorSyms(secs),...STRESSX,FXS].some(s=>stale(s,12*36e5));
  if(qOld||hOld){lastAuto=Date.now();setTimeout(()=>refresh(false),30)}
}
// When the phone brings the app back, pick up any price load that the pause cut off.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){lastAuto=0;try{autoRefresh()}catch(e){}}});
async function testKey(which){
  test[which]={run:1};H.render();
  try{if(which==='ai'){const r=await fetch('https://api.anthropic.com/v1/models?limit=1',{headers:{'x-api-key':D.keys.ai,'anthropic-version':'2026-10-21','anthropic-dangerous-direct-browser-access':'true'}});test.ai=r.ok?{ok:1,msg:'Works.'}:{msg:r.status===401||r.status===403?'The key was refused. Copy it again from the Anthropic console.':'Anthropic answered with an error ('+r.status+').'}}
    else if(which==='fh'){const q=await fh('quote',{symbol:'SPY'});test.fh=q&&q.c>0?{ok:1,msg:'Works. SPY is at '+money(q.c,2)+'.'}:{msg:'Reached Finnhub, but it sent no price back.'}}
    else{const j=await td('exchange_rate',{symbol:'USD/CAD'});test.td={ok:1,msg:'Works. USD/CAD is '+(+j.rate).toFixed(4)+'.'};C.fx={r:+j.rate,t:Date.now()};saveCache()}}
  catch(e){test[which]={msg:e.kind==='blocked'?'The browser could not reach the service. Check the connection, or the service may block apps like this one.':e.kind==='key'?'The key was refused. Copy it again from the site.':e.message}}
  H.render();
}

/* ---------- demo book with made-up prices ---------- */
function demo(){
  let seed=42;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
  const nrm=()=>{let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
  const ds=[];const d=new Date();d.setDate(d.getDate()-1);while(ds.length<KEEP){if(d.getDay()%6)ds.unshift(ymd(d));d.setDate(d.getDate()-1)}
  const N=ds.length,mk=[],st=STY.map(()=>[]),sec={};SECN.forEach(s=>sec[s]=[]);
  for(let t=0;t<N;t++){mk.push(0.0004+0.011*nrm());st.forEach(a=>a.push(0.004*nrm()));SECN.forEach(s=>sec[s].push(0.006*nrm()))}
  const path=(r,p0)=>{const c=[p0];for(let t=1;t<N;t++)c.push(c[t-1]*(1+r[t]));return {d:ds.slice(),c:c.map(v=>Math.round(v*100)/100),t:Date.now(),demo:1}};
  const px={};const gro=mk.map((m,t)=>m+0.3*nrm()*0.003);
  px.SPY=path(mk,500);px.IWM=path(mk.map((m,t)=>m+st[0][t]),210);px.IWF=path(gro,380);px.IWD=path(gro.map((g,t)=>g+st[1][t]),180);
  px.MTUM=path(mk.map((m,t)=>m+st[2][t]),190);px.QUAL=path(mk.map((m,t)=>m+st[3][t]),170);px.USMV=path(mk.map((m,t)=>m+st[4][t]),85);
  SECN.forEach(s=>px[SECT[s]]=path(mk.map((m,t)=>m+sec[s][t]),100));
  const book=[['NVDA',40,'USD','Semiconductors',[1.6,0.2,-0.6,0.8,0.2,-0.5],95],['AMD',60,'USD','Semiconductors',[1.7,0.3,-0.4,0.5,0,-0.6],120],['ANET',50,'USD','Technology',[1.3,0.1,-0.5,0.6,0.3,-0.3],70],
    ['DELL',30,'USD','Technology',[1.2,0.2,0.3,0.2,0,-0.2],100],['CAT',15,'USD','Industrials',[1.0,0,0.5,0.2,0.2,0],300],['ETN',20,'USD','Industrials',[1.1,0,0.1,0.5,0.3,-0.1],250],
    ['COST',8,'USD','Consumer Staples',[0.7,-0.2,-0.2,0.2,0.5,0.6],700],['SHOP.TO',50,'CAD','Technology',[1.5,0.5,-0.7,0.6,-0.3,-0.6],90],['ATD.TO',60,'CAD','Consumer Staples',[0.6,0,0.3,0,0.4,0.5],70]];
  const pos=book.map(([s,sh,ccy,sc,b,p0])=>{const r=mk.map((m,t)=>b[0]*m+b.slice(1).reduce((a,v,j)=>a+v*st[j][t],0)+sec[sc][t]+0.017*nrm());
    px[s]=path(r,p0*(0.8+0.4*rnd()));return {id:nid(),sym:s,sh,cost:Math.round(px[s].c[N-260]*100)/100,ccy,sector:sc,name:''}});
  {let x=1.37;const fd=[],fc=[];px.SPY.d.forEach(d=>{x*=1+0.004*nrm();fd.push(d);fc.push(+x.toFixed(4))});const k=1.37/fc[fc.length-1];px[FXS]={d:fd,c:fc.map(v=>+(v*k).toFixed(4)),t:Date.now()}}
  C=CDEF();C.px=px;D.pos=pos;D.cash={CAD:3000,USD:500};D.demo=true;save();saveCache();modelKey='';
}
function leaveDemo(){D.pos=[];D.cash={CAD:0,USD:0};D.demo=false;C=CDEF();save();saveCache();modelKey=''}

/* ---------- drawing ---------- */
function lineSvg(series,opt={}){
  const all=series.flatMap(s=>s.v.filter(v=>v!=null&&isFinite(v)));if(!all.length)return '';
  let lo=Math.min(...all),hi=Math.max(...all);if(opt.zero){lo=Math.min(lo,0);hi=Math.max(hi,0)}if(hi-lo<1e-9){hi+=1;lo-=1}
  const pad=(hi-lo)*0.06;lo-=pad;hi+=pad;const W=300,Hh=120,n=Math.max(...series.map(s=>s.v.length));
  const X=i=>i/(Math.max(1,n-1))*W,Y=v=>Hh-(v-lo)/(hi-lo)*Hh;
  const paths=series.map(s=>{let d='';s.v.forEach((v,i)=>{if(v==null||!isFinite(v))return;d+=(d?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)});
    return `<path d="${d}" fill="none" style="stroke:${s.col}" stroke-width="${s.w||2}" ${s.dash?'stroke-dasharray="4 4"':''} vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`}).join('');
  const z=opt.zero&&lo<0&&hi>0?`<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--line)" stroke-width="1" vector-effect="non-scaling-stroke"/>`:'';
  const hl=(opt.hlines||[]).map(h=>`<line x1="0" x2="${W}" y1="${Y(h.v).toFixed(1)}" y2="${Y(h.v).toFixed(1)}" style="stroke:${h.col}" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`).join('');
  let area='';if(series.length===1&&!opt.zero){const s0=series[0];const pts=[];s0.v.forEach((v,i)=>{if(v!=null&&isFinite(v))pts.push([X(i),Y(v)])});if(pts.length>1){const gid='ivg'+(++agSeq);area=`<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${s0.col};stop-opacity:.28"/><stop offset="1" style="stop-color:${s0.col};stop-opacity:0"/></linearGradient></defs><path d="M${pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')}L${pts[pts.length-1][0].toFixed(1)} ${Hh}L${pts[0][0].toFixed(1)} ${Hh}Z" fill="url(#${gid})" stroke="none"/>`}}
  const svg=`<svg class="ivch" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="${esc(opt.label||'Chart')}">${area}${z}${hl}${paths}</svg>`;
  if(!opt.dates)return svg;
  // Scrubbable: drag a finger (or move the mouse) across the chart to read the date and value at that point.
  const k='sc'+(++scSeq);SC.set(k,{d:opt.dates,s:series,lo,hi,n,fmt:opt.fmt||(v=>v.toFixed(2)),chg:opt.chg!==false&&series.length===1});
  if(SC.size>40)SC.delete(SC.keys().next().value);
  const dots=series.map((s,j)=>`<i class="ivsc-dot" data-j="${j}" style="display:none;background:${s.col}"></i>`).join('');
  const leg=series.length>1&&series.some(s=>s.name)?`<div class="ivleg small ivsc-leg">${series.map((s,j)=>`<span><i style="background:${s.col}"></i>${esc(s.name||'')} <b data-j="${j}"></b></span>`).join('')}</div>`:'';
  const hint=`Drag across the chart to see any day${series.length===1&&opt.chg!==false?'. The % is from its first day':''}.`;
  return `<div class="ivsc" data-sc="${k}"><div class="ivsc-read small"></div><div class="ivsc-box">${svg}<div class="ivsc-x"></div>${dots}</div><div class="ivsc-hint small muted">${hint}</div>${leg}</div>`;
}
const SC=new Map();let scSeq=0,agSeq=0;
// Finds the closest point with data to fraction f across the chart.
function scIdx(c,f){let i=Math.round(Math.max(0,Math.min(1,f))*(c.n-1));const ok=j=>c.s.some(s=>s.v[j]!=null&&isFinite(s.v[j]));
  for(let r=0;r<c.n;r++){if(i-r>=0&&ok(i-r))return i-r;if(i+r<c.n&&ok(i+r))return i+r}return -1}
function scDate(c,i){const d=c.d[i];return d?fmtMY(d):''}
// Draws the readout and crosshair for point i, or the latest point when i is null.
function scShow(el,i){
  const c=SC.get(el.dataset.sc);if(!c)return;const live=i!=null;if(!live)i=scIdx(c,1);if(i<0)return;
  const v0=c.s[0].v,v=v0[i];let first=null;for(let j=0;j<c.n;j++)if(v0[j]!=null&&isFinite(v0[j])){first=v0[j];break}
  const ch=c.chg&&v!=null&&first?v/first-1:null;
  const rd=el.querySelector('.ivsc-read');
  if(rd)rd.innerHTML=`${v!=null&&isFinite(v)?`<b class="ivsc-v">${c.s.length>1&&c.s[0].name?esc(c.s[0].name)+' ':''}${esc(c.fmt(v))}</b> `:''}${ch!=null?`<span class="${cl(ch)}">${pct(ch,1)}</span> `:''}<span class="muted">${esc(scDate(c,i))}${live?'':' · latest'}</span>`;
  el.querySelectorAll('.ivsc-leg b').forEach(b=>{const x=c.s[+b.dataset.j].v[i];b.textContent=x!=null&&isFinite(x)?c.fmt(x):'–'});
  const x=el.querySelector('.ivsc-x'),left=(i/Math.max(1,c.n-1)*100)+'%';
  el.classList.toggle('on',live);
  if(x)x.style.left=left;
  el.querySelectorAll('.ivsc-dot').forEach(dt=>{const y=c.s[+dt.dataset.j].v[i];
    if(!live||y==null||!isFinite(y)){dt.style.display='none';return}
    dt.style.display='block';dt.style.left=left;dt.style.top=((c.hi-y)/(c.hi-c.lo)*100)+'%'});
}
function scAt(el,clientX){const c=SC.get(el.dataset.sc),b=el.querySelector('.ivsc-box');if(!c||!b)return;
  const r=b.getBoundingClientRect();if(!r.width)return;const i=scIdx(c,(clientX-r.left)/r.width);if(i>=0)scShow(el,i)}
let scOn=null;
function scEnd(){if(scOn){const el=scOn;scOn=null;if(el.isConnected)scShow(el,null)}}
document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest('.ivsc-box');if(!b)return;
  const el=b.closest('.ivsc');scEnd();scOn=el;try{b.setPointerCapture(e.pointerId)}catch(_){}scAt(el,e.clientX)});
document.addEventListener('pointermove',e=>{
  if(scOn&&scOn.isConnected&&(e.buttons||e.pointerType!=='mouse')){scAt(scOn,e.clientX);return}
  if(e.pointerType==='mouse'){const b=e.target.closest&&e.target.closest('.ivsc-box');
    if(b){const el=b.closest('.ivsc');if(scOn!==el){scEnd();scOn=el}scAt(el,e.clientX)}else scEnd()}});
for(const t of ['pointerup','pointercancel'])document.addEventListener(t,e=>{if(e.pointerType!=='mouse'||t==='pointercancel')scEnd()});
document.addEventListener('contextmenu',e=>{if(e.target.closest&&e.target.closest('.ivsc-box'))e.preventDefault()});
// Fill each chart's readout with its latest point whenever the page redraws.
function scInit(root){(root||document).querySelectorAll('.ivsc').forEach(el=>{if(!el.dataset.ok){el.dataset.ok=1;scShow(el,null)}})}
new MutationObserver(()=>scInit()).observe(document.documentElement,{childList:true,subtree:true});
function dvBars(items,scale,fmt){
  const mx=Math.max(scale||0,...items.map(i=>Math.abs(i.v)))||1;
  return '<div class="dv">'+items.map(i=>{const w=Math.min(50,Math.abs(i.v)/mx*50);
    return `<div class="dvr"><span>${esc(i.l)}</span><div class="dvt"><i class="${i.v<0?'n':'p'}" style="${i.v<0?'right:50%':'left:50%'};width:${w.toFixed(1)}%"></i></div><b class="${cl(i.v)}">${fmt(i.v)}</b></div>`}).join('')+'</div>';
}
function hBars(items,fmt){const mx=Math.max(...items.map(i=>Math.abs(i.v)),1e-9);
  return '<div class="bars">'+items.map(i=>`<div class="bar"><span>${esc(i.l)}</span><div class="tr"><div style="width:${Math.max(1,Math.abs(i.v)/mx*100).toFixed(1)}%${i.v<0?';background:var(--mute)':''}"></div></div><span class="v">${fmt(i.v)}</span></div>`).join('')+'</div>'}
function prog(){
  if(!P.run)return '';
  const w=P.total?Math.round(P.done/P.total*100):0;
  return `<div class="card ivprog" role="status"><div class="small"><b>${esc(P.label||'Updating')}</b></div>${P.total?`<div class="ivpt"><div style="width:${w}%"></div></div><div class="small muted">The free price plan allows 8 requests a minute, so the first load is slow. Later updates only fetch what changed.</div>`:''}</div>`;
}
function errs(){return P.errs.length&&!P.run?`<details class="card"><summary class="small"><b>${P.errs.length} item${P.errs.length>1?'s':''} did not update</b></summary><ul class="small">${P.errs.slice(0,12).map(e=>'<li>'+esc(e)+'</li>').join('')}</ul></details>`:''}
const demoBadge=()=>D.demo?`<div class="warnb small">This is a demo book with made-up prices, so you can see how it works. Add your own positions in Setup to replace it.</div>`:'';

/* ---------- views ---------- */
function vEmpty(){
  return `<section class="band"><div class="wrap list"><h1>Investing</h1>
  <p class="muted">Your positions, P&L, factor risk, news and earnings dates in one place. Your holdings stay on this phone.</p>
  <div class="card list"><h3>Get started</h3>
  <p class="small">1. Add your positions in Setup, by hand or from a CSV you export from Questrade.</p>
  <p class="small">2. Add two free data keys in Setup: Twelve Data for price history and Finnhub for live prices, news and earnings dates.</p>
  <div class="row"><button class="p" data-iv="go" data-v="inv-setup">Open Setup</button><button class="g" data-iv="demo">Try a demo book</button></div></div></div></section>`;
}
function vPort(){
  if(!D.pos.length)return vEmpty();
  const b=book(),rows=[...b.rows].sort((x,y)=>Math.abs(y.mv)-Math.abs(x.mv));
  const t=today(),soon=rows.map(r=>({r,e:nextEarn(r.sym)})).filter(x=>x.e&&dDiff(t,x.e.d)<=21).sort((a,c)=>a.e.d<c.e.d?-1:1);
  const noTh=rows.filter(r=>!(D.th[r.sym]&&D.th[r.sym].thesis)).length;
  const secW={};rows.forEach(r=>{const k=r.sector||'No sector';secW[k]=(secW[k]||0)+r.w});
  const asof=b.asof?'Prices '+ago(b.asof):'No prices yet';
  return `<section class="band ink"><div class="wrap">
   <p class="small muted2" style="margin:0">Portfolio value · CAD</p><div class="big">${money(b.nav)}</div>
   <div class="stats"><div class="stat"><b class="${cl(b.day)}">${b.asof||D.demo?smoney(b.day):'–'}</b><span>Today ${b.asof||D.demo?pct(b.dayp,2):''}</span></div>
   <div class="stat"><b class="${cl(b.pl)}">${b.rows.some(r=>r.pl!=null)?smoney(b.pl):'–'}</b><span>Open P&L ${b.rows.some(r=>r.pl!=null)?pct(b.plp):''}</span></div>
   <div class="stat"><b>${money(b.cash)}</b><span>Cash</span></div></div>
   <div class="row small" style="margin-top:14px"><span class="grow muted2">${esc(asof)} · USD/CAD ${b.fx.toFixed(4)}${b.fxOk?'':' (placeholder, set it in Setup)'}</span>${D.demo?'':`<button class="wg" data-iv="refresh" ${P.run?'disabled':''}>Refresh</button>`}</div>
  </div></section>
  <section class="band"><div class="wrap list">${demoBadge()}${prog()}${errs()}
   ${P.note==='nokeys'||(!D.demo&&!D.keys.fh&&!D.keys.td)?`<div class="warnb small">No prices yet. Add your free data keys in <a href="#inv-setup" data-iv="go" data-v="inv-setup">Setup</a> to see live values and risk.</div>`:''}
   ${b.unpriced.length&&!P.run&&(D.keys.fh||D.keys.td)?`<div class="small muted">No price yet for ${esc(b.unpriced.join(', '))}. Values use your cost until one comes in.</div>`:''}
   <div class="card"><div class="row"><h3 class="grow">Positions</h3><span class="small muted">${rows.length} names</span></div>
   <div class="ivlist">${rows.map(r=>`<button class="ivrow" data-iv="pos" data-s="${esc(r.sym)}">
     <div class="ivl"><b>${esc(r.sym)}</b><span>${esc(r.name||r.sector||'')}</span></div>
     <div class="ivr"><b>${money(r.mv)}</b><span class="${cl(r.dayp)}">${r.dayp==null?'':pct(r.dayp,2)+' today'}</span></div>
     <div class="ivs small muted">${r.sh} × ${px$(r.px)} ${esc(r.ccy)} · ${upct(r.w)} of book${r.plp!=null?` · <span class="${cl(r.pl)}">${pct(r.plp)} open</span>`:''}</div></button>`).join('')}</div></div>
   <div class="grid2">
    <div class="card"><h3>Book</h3><div class="kv" style="margin-top:10px"><div><span>Long</span>${upct(b.long/b.nav)}</div><div><span>Short</span>${upct(-b.short/b.nav)}</div><div><span>Net</span>${upct((b.long+b.short)/b.nav)}</div><div><span>Gross</span>${upct((b.long-b.short)/b.nav)}</div></div></div>
    <div class="card"><h3>By sector</h3><div style="margin-top:10px">${hBars(Object.entries(secW).sort((a,c)=>c[1]-a[1]).map(([l,v])=>({l:l.replace('Consumer ','Cons. ').replace('Communication Services','Comm.').replace('Semiconductors','Semis').replace('Technology','Tech').replace('Industrials','Indust.'),v})),v=>upct(v))}</div></div>
   </div>
   ${soon.length?`<div class="card"><h3>Earnings in the next 3 weeks</h3><div class="ivlist">${soon.map(x=>`<button class="ivrow" data-iv="pos" data-s="${esc(x.r.sym)}"><div class="ivl"><b>${esc(x.r.sym)}</b><span>${fmtD(x.e.d)}${x.e.h&&HOURS[x.e.h]?', '+HOURS[x.e.h]:''}</span></div><div class="ivr"><span class="small muted">${dDiff(t,x.e.d)===0?'Today':'in '+dDiff(t,x.e.d)+' d'}</span></div></button>`).join('')}</div></div>`:''}
   ${noTh?`<div class="hint">${noTh} of ${rows.length} names have no thesis written yet. Tap a name to add one.</div>`:''}
  </div></section>`;
}
function riskHead(b,m){
  const ok=m&&!m.err,net=b.nav?(b.long+b.short)/b.nav:0,gross=b.nav?(b.long-b.short)/b.nav:0,ns=b.rows.filter(r=>r.mv<0).length;
  return `<section class="band ink"><div class="wrap">
   <p class="small muted2" style="margin:0">Your book's risk · yearly volatility</p><div class="big">${ok?upct(m.vol):'–'}</div>
   <div class="stats"><div class="stat"><b>${ok?m.x[0].toFixed(2):'–'}</b><span>Beta</span></div>
   <div class="stat"><b>${upct(net,0)}</b><span>Net</span></div><div class="stat"><b>${upct(gross,0)}</b><span>Gross</span></div></div>
   <p class="small muted2" style="margin:12px 0 0">${b.rows.length} name${b.rows.length===1?'':'s'}${ns?`, ${ns} short`:''} · ${money(b.nav)} CAD${b.fxOk?'':' (USD/CAD placeholder)'}</p></div></section>`;
}
/* ---------- suggestions: trades that cut risk, ranked by volatility removed per $1,000 traded ---------- */
const SNAME={'Semiconductors':'semis','Technology':'tech','Communication Services':'communications','Consumer Discretionary':'consumer','Consumer Staples':'staples','Industrials':'industrials','Financials':'financials','Health Care':'health care','Energy':'energy','Materials':'materials','Utilities':'utilities','Real Estate':'real estate'};
const fname=n=>n==='Market'?'market':SNAME[n]||n.toLowerCase();
function recs(m,b){
  const K=m.names.length,B=m.pos.map(s=>m.per[s].b),s2=m.pos.map(s=>m.per[s].spec**2),nav=b.nav;
  const ev=(w,dx)=>{const x=new Array(K).fill(0);w.forEach((v,i)=>B[i].forEach((bb,k)=>x[k]+=v*bb));if(dx)dx.forEach((v,k)=>x[k]+=v);
    return {vol:Math.sqrt(Math.max(dot(x,mv(m.Fm,x))+w.reduce((a,v,i)=>a+v*v*s2[i],0),0)),x}};
  const base=ev(m.w),Fx=mv(m.Fm,base.x),tot=base.vol**2,out=[];
    const moved=(r,skip)=>{let k=-1,d=0.05;for(let j=1;j<K;j++){const c=Math.abs(r.x[j]-base.x[j]);if(j!==skip&&c>=d){d=c;k=j}}return k};
  const shift=(r,k)=>k<1?'':`, and your ${fname(m.names[k])} tilt from ${sg(base.x[k])} to ${sg(r.x[k])}`;
  m.pos.forEach((s,i)=>{
    const row=b.rows.find(r=>r.sym===s);if(!row||!row.sh||!row.px||convOf(s)==='high')return;
    const abs=Math.abs(row.sh),n=abs>=2?Math.round(abs/2):abs,f=n/abs,w=m.w.slice();w[i]*=1-f;
    const r=ev(w),wf=m.w.slice();wf[i]=0;const rf=ev(wf),usd=n*row.px,cad=Math.abs(row.mv)*f;
    const own=m.w[i]**2*s2[i],fac=m.w[i]*dot(B[i],Fx);let kk=0,bv=0;B[i].forEach((v,k)=>{const c=m.w[i]*v*Fx[k];if(c>bv){bv=c;kk=k}});
    const why=own>=fac?'mostly from its own stock-specific moves':`mostly from its ${fname(m.names[kk])} exposure`;
    const short=row.sh<0,qty=Number.isInteger(n)?n:n.toFixed(2),k=moved(r);
    out.push({act:`${short?'Buy back':'Sell'} ${qty} share${n===1?'':'s'} of ${s}`,amt:`about ${money(usd)} ${row.ccy}`,cad,r,
      why:`${s} is ${upct(Math.abs(m.w[i]),0)} of the book ${short?'as a short ':''}but ${upct(Math.max((own+fac)/tot,0),0)} of its risk, ${why}. ${f<1?'Cutting it in half':'Closing it'} ${upct(base.vol,0)===upct(r.vol,0)?`barely moves volatility (${upct(base.vol,1)} to ${upct(r.vol,1)})`:`takes volatility from ${upct(base.vol,0)} to ${upct(r.vol,0)}`}${shift(r,k)}.${f<1?` Closing it all would give ${upct(rf.vol,0)}.`:''}`});
  });
  const hedge=(k,dx,act,cad,lead)=>{const r=ev(m.w,dx),k2=k===0?moved(r):0;
    out.push({act,amt:`about ${money(cad)} CAD`,cad,r,hedge:1,why:`${lead} Taking half of it off moves volatility from ${upct(base.vol,0)} to ${upct(r.vol,0)}${k>0?` and beta from ${base.x[0].toFixed(2)} to ${r.x[0].toFixed(2)}`:shift(r,k2)}.`})};
  const x0=base.x[0];
  if(Math.abs(x0)>=0.15){const dx=new Array(K).fill(0);dx[0]=-x0/2;const c=Math.abs(x0/2)*nav;
    hedge(0,dx,`${x0>0?'Short':'Buy'} SPY`,c,`Your book moves about ${x0.toFixed(2)} times the S&P 500, so a market drop hits all of it at once.`)}
  for(let k=6;k<K;k++){const xk=base.x[k];if(Math.abs(xk)<0.15)continue;const etf=SECT[m.names[k]];if(!etf)continue;
    const dx=new Array(K).fill(0);dx[k]=-xk/2;dx[0]=-xk/2;const c=Math.abs(xk/2)*nav;
    hedge(k,dx,`${xk>0?'Short':'Buy'} ${etf}`,c,`Your ${fname(m.names[k])} tilt is ${sg(xk)}, so a bad month for that sector hurts you more than a bad month for the market.`)}
  for(let k=1;k<6;k++){const xk=base.x[k];if(Math.abs(xk)<0.3)continue;const st=STY[k-1],dx=new Array(K).fill(0);dx[k]=-xk/2;const c=Math.abs(xk/2)*nav;
    hedge(k,dx,xk>0?`Sell ${st[1]}, buy ${st[2]}`:`Buy ${st[1]}, sell ${st[2]}`,c*2,`Your ${st[0].toLowerCase()} tilt is ${sg(xk)}, a bet on ${st[1]} ${xk>0?'beating':'lagging'} ${st[2]}.`)}
  out.forEach(o=>{o.cut=base.vol-o.r.vol;o.eff=o.cad?o.cut/(o.cad/1000):0});
  const top=out.filter(o=>o.cut>=0.005).sort((a,c)=>c.eff-a.eff).slice(0,5);
  let all=null;if(top.length>1){const w=m.w.slice(),dx=new Array(K).fill(0);
    top.slice(0,3).forEach(o=>{if(o.hedge)o.r.x.forEach((v,k)=>dx[k]+=v-base.x[k])});
    top.slice(0,3).forEach(o=>{if(!o.hedge){const i=m.pos.findIndex(s=>o.act.endsWith(' '+s));if(i>=0){const row=b.rows.find(r=>r.sym===m.pos[i]);const abs=Math.abs(row.sh),n=abs>=2?Math.round(abs/2):abs;w[i]*=1-n/abs}}});
    all=ev(w,dx)}
  return {base,top,all};
}
function safeRecs(m,b){
  try{return vRecs(m,b)}catch(e){return `<div class="card"><h3>Suggestions to cut risk</h3><p class="small">The suggestions hit a problem: ${esc(e&&e.message||e)}. Pull down to try again.</p></div>`}
}
function vRecs(m,b){
  const R=recs(m,b);
  if(!D.demo){const snap={d:m.asof||today(),top:R.top.slice(0,3).map(o=>({act:o.act,amt:o.amt,v0:R.base.vol,v1:o.r.vol}))};
    if(JSON.stringify(snap)!==JSON.stringify(C.lastRecs)){C.lastRecs=snap;saveCache()}}
  if(!R.top.length)return `<div class="card"><h3>Suggestions to cut risk</h3><p class="small muted">The model found no single trade that cuts volatility by more than half a point. Your risk is already spread out.</p></div>`;
  const hc=b.rows.filter(r=>r.mv&&convOf(r.sym)==='high').map(r=>r.sym);
  return `<div class="card"><h3>Suggestions to cut risk</h3><p class="small muted">Ranked by risk removed per dollar traded. Ideas to weigh, not orders, and nothing here places a trade.${hc.length?` You marked ${esc(hc.join(', '))} as high conviction, so these leave ${hc.length>1?'them':'it'} alone.`:''}</p>
   <div class="ivrecs">${R.top.map((o,j)=>`<div class="ivrec"><div class="row"><b class="grow">${j+1}. ${esc(o.act)}</b><span class="up small">−${(o.cut*100).toFixed(1)} pts</span></div>
    <div class="small muted">${esc(o.amt)} · volatility ${upct(R.base.vol,0)} → ${upct(o.r.vol,0)} · beta ${R.base.x[0].toFixed(2)} → ${o.r.x[0].toFixed(2)}</div><p class="small" style="margin:6px 0 0">${esc(o.why)}</p></div>`).join('')}</div>
   ${R.all?`<p class="small" style="margin:12px 0 0">Doing the top ${Math.min(3,R.top.length)} together: volatility ${upct(R.base.vol,0)} → ${upct(R.all.vol,0)}, beta ${R.base.x[0].toFixed(2)} → ${R.all.x[0].toFixed(2)}.</p>`:''}
   ${R.top.some(o=>o.hedge)?`<p class="small muted" style="margin:8px 0 0">Shorting an ETF needs a margin account. A TFSA can't hold shorts.</p>`:''}</div>`;
}

/* ---------- single-manager risk view: sizing, themes, stress, intended bets, drawdowns ---------- */
const CONV={high:[1,'High'],med:[0.6,'Medium'],low:[0.3,'Low']};
const ETFTHEME={SOXX:'Semiconductors',SMH:'Semiconductors',SOXL:'Semiconductors',XSD:'Semiconductors',SOXQ:'Semiconductors',XLK:'Technology',QQQ:'Technology',IGV:'Software'};
const TILT=0.15;
const isETF=s=>!!ETFTHEME[s]||/^(SPY|VOO|IVV|VTI|IWM|DIA|XL[A-Z]{1,2}|VFV\.TO|XIU\.TO|XEQT\.TO|VEQT\.TO|ZSP\.TO|XQQ\.TO)$/.test(s);
const RK=()=>Object.assign({cap:0.10,capTheme:0.25,dd:0.20,intent:{}},D.risk||{});
const convOf=s=>{const c=(D.th[s]||{}).conv;return CONV[c]?c:'med'};
const capOf=s=>RK().cap*CONV[convOf(s)][0];
function themeOf(r){const t=(D.th[r.sym]||{}).theme;return t&&String(t).trim()||r.sector||ETFTHEME[r.sym]||'No theme set'}
const SCEN=[
 {ref:'SPY',shock:-0.10,l:'S&P 500 falls 10%',why:'A normal correction, which happens about once a year on average.'},
 {ref:'SMH',shock:-0.20,l:'Semis fall 20%',why:'Chip stocks have dropped this much several times in recent years, often on a spending or inventory scare.'},
 {ref:'XLK',shock:-0.15,l:'Tech falls 15%',why:'A growth sell-off, the kind that comes when rates jump.'},
 {ref:'IWM',shock:-0.15,l:'Small caps fall 15%',why:'Smaller companies get hit hardest when credit gets tight.'}];
function sbeta(s,ref){
  const a=rets(C.px[s]),b=rets(C.px[ref]);if(!a.size||!b.size)return null;
  const ds=[...a.keys()].filter(d=>b.has(d)&&Math.abs(a.get(d))<0.6&&Math.abs(b.get(d))<0.6).sort().slice(-LOOK);if(ds.length<60)return null;
  let ma=0,mb=0;ds.forEach(d=>{ma+=a.get(d);mb+=b.get(d)});ma/=ds.length;mb/=ds.length;let sab=0,sbb=0,saa=0;
  ds.forEach(d=>{const x=a.get(d)-ma,y=b.get(d)-mb;sab+=x*y;sbb+=y*y;saa+=x*x});
  return {beta:sbb?sab/sbb:0,corr:saa&&sbb?sab/Math.sqrt(saa*sbb):0,n:ds.length}}
function pmData(b,m){
  const rk=RK(),nav=b.nav||1,rows=b.rows.filter(r=>r.mv);
  const size=rows.map(r=>{const w=r.mv/nav,etf=isETF(r.sym),cap=etf?rk.capTheme:capOf(r.sym);return {s:r.sym,w,cap,etf,conv:convOf(r.sym),over:Math.abs(w)>cap+1e-9}}).sort((a,c)=>Math.abs(c.w)-Math.abs(a.w));
  // names whose daily moves are tightly linked, grouped
  const hs=rows.filter(r=>C.px[r.sym]&&C.px[r.sym].d.length>60).map(r=>r.sym),par={};const f=x=>par[x]===x?x:(par[x]=f(par[x]));hs.forEach(x=>par[x]=x);const links=[];
  for(let i=0;i<hs.length;i++)for(let j=i+1;j<hs.length;j++){const c=sbeta(hs[i],hs[j]);if(c&&c.corr>=0.6){links.push([hs[i],hs[j],c.corr]);par[f(hs[i])]=f(hs[j])}}
  const gp={};hs.forEach(x=>{const k=f(x);(gp[k]=gp[k]||[]).push(x)});
  const clusters=Object.values(gp).filter(g=>g.length>1).map(g=>{const ls=links.filter(l=>g.includes(l[0])&&g.includes(l[1]));
    return {names:g,w:g.reduce((a,x)=>a+(rows.find(r=>r.sym===x).mv/nav),0),corr:ls.reduce((a,l)=>a+l[2],0)/(ls.length||1)}}).sort((a,c)=>c.w-a.w);
  const inh={};clusters.forEach(c=>{const th=c.names.map(x=>themeOf(rows.find(r=>r.sym===x))).find(t=>t!=='No theme set');if(th)c.names.forEach(x=>{if(themeOf(rows.find(r=>r.sym===x))==='No theme set')inh[x]=th})});
  const thm=r=>inh[r.sym]||themeOf(r);
  const tm={};rows.forEach(r=>{const t=thm(r);(tm[t]=tm[t]||{t,w:0,g:0,names:[],inh:[]});tm[t].w+=r.mv/nav;tm[t].g+=Math.abs(r.mv)/nav;tm[t].names.push(r.sym);if(inh[r.sym])tm[t].inh.push(r.sym)});
  const themes=Object.values(tm).map(t=>Object.assign(t,{over:t.t!=='No theme set'&&t.names.length>0&&Math.abs(t.w)>rk.capTheme+1e-9})).sort((a,c)=>Math.abs(c.w)-Math.abs(a.w));
  const stress=SCEN.filter(sc=>C.px[sc.ref]&&C.px[sc.ref].d.length>60).map(sc=>{let loss=0;const by=[],miss=[];
    rows.forEach(r=>{const bt=r.sym===sc.ref?{beta:1}:sbeta(r.sym,sc.ref);if(!bt){miss.push(r.sym);return}const l=r.mv*bt.beta*sc.shock;loss+=l;by.push({s:r.sym,l,beta:bt.beta})});
    by.sort((a,c)=>a.l-c.l);return Object.assign({},sc,{loss,p:loss/nav,by,miss})});
  const big=rows.filter(r=>r.mv>0).sort((a,c)=>c.mv-a.mv)[0];
  if(big)stress.push({l:`${big.sym} falls 30% on its own`,why:'One bad quarter or a broken thesis. This is the stock-specific risk that no hedge on the market or a sector removes.',loss:-0.3*big.mv,p:-0.3*big.mv/nav,by:[{s:big.sym,l:-0.3*big.mv}],miss:[],own:1});
  const dd=rows.map(r=>{const h=C.px[r.sym];if(!h||h.c.length<20)return null;const c=h.c.slice(-LOOK),hi=Math.max(...c),lo=Math.min(...c),px=r.px!=null?r.px:c[c.length-1];
    const fromHi=r.sh<0?-(px/lo-1):px/hi-1;return {s:r.sym,fromHi,plp:r.plp,flag:fromHi<=-rk.dd}}).filter(Boolean).sort((a,c)=>a.fromHi-c.fromHi);
  const tilts=m&&!m.err?m.names.map((n,k)=>({n,k,x:m.x[k],intent:!!rk.intent[n]})):[];
  const unint=tilts.filter(t=>t.k>0&&Math.abs(t.x)>=TILT&&!t.intent);
  const flags=[];
  size.filter(z=>z.over).forEach(z=>flags.push({k:'size',t:z.etf?`${z.s} is ${upct(Math.abs(z.w),0)} of your book. As an ETF it gets your theme limit of ${upct(z.cap,0)}.`:`${z.s} is ${upct(Math.abs(z.w),0)} of your book. Your limit for a ${CONV[z.conv][1].toLowerCase()} conviction name is ${upct(z.cap,0)}.`}));
  themes.filter(t=>t.over).forEach(t=>flags.push({k:'theme',t:`${t.t} is ${upct(Math.abs(t.w),0)} of your book across ${t.names.join(', ')}. Your theme limit is ${upct(rk.capTheme,0)}.`}));
  clusters.forEach(c=>{if(c.names.some(x=>thm(rows.find(q=>q.sym===x))!==thm(rows.find(q=>q.sym===c.names[0]))))flags.push({k:'theme',t:`${c.names.join(', ')} move together (correlation ${c.corr.toFixed(2)}) but sit in different themes. Together they're ${upct(c.w,0)} of your book.`})});
  unint.forEach(t=>flags.push({k:'tilt',t:`Your ${t.n.toLowerCase()} tilt of ${sg(t.x)} isn't marked as a bet you meant.`}));
  dd.filter(d=>d.flag).forEach(d=>flags.push({k:'dd',t:`${d.s} is ${upct(-d.fromHi,0)} ${d.fromHi<=0?'below its 1-year high':'against you'}. Time to re-read the thesis.`}));
  const worst=stress.filter(x=>!x.own).sort((a,c)=>a.p-c.p)[0];
  if(worst&&worst.p<=-0.10)flags.push({k:'stress',t:`If ${worst.l.charAt(0).toLowerCase()+worst.l.slice(1)}, history says your book loses about ${upct(-worst.p,0)}.`});
  const ORD={theme:0,stress:1,size:2,dd:3,tilt:4};flags.sort((a,c)=>ORD[a.k]-ORD[c.k]);
  return {rk,size,themes,clusters,stress,dd,tilts,unint,flags,worst};
}
const learn=t=>`<details class="ivlearn small"><summary>Why a PM watches this</summary><p>${t}</p></details>`;
function capBar(w,cap,mx){const W=Math.min(Math.abs(w)/mx,1)*100,C2=Math.min(cap/mx,1)*100;return `<div class="ivcap"><i class="${Math.abs(w)>cap+1e-9?'over':''}" style="width:${W.toFixed(1)}%"></i><b style="left:${C2.toFixed(1)}%"></b></div>`}
function vPM(b,m){
  const P2=pmData(b,m),rk=P2.rk;
  const lim=`<details class="ivlim"><summary class="small">Your limits: ${upct(rk.cap,0)} a name, ${upct(rk.capTheme,0)} a theme, review at ${upct(rk.dd,0)} down. Tap to change.</summary>
    <p class="small muted">Starting points, not rules. Pro single managers often cap a name at 5 to 10% and a theme at 20 to 30%. A personal book can run more concentrated if you know why.</p>
    <div class="ivlims"><label class="f">Max per name (high conviction), %<input data-f="risk:cap" value="${+(rk.cap*100).toFixed(1)}" inputmode="decimal"></label>
    <label class="f">Max per theme, %<input data-f="risk:capTheme" value="${+(rk.capTheme*100).toFixed(1)}" inputmode="decimal"></label>
    <label class="f">Review a name when it's this far below its high, %<input data-f="risk:dd" value="${+(rk.dd*100).toFixed(1)}" inputmode="decimal"></label></div>
    <p class="small muted" style="margin:0">Medium conviction names get 60% of the name limit, low get 30%.</p></details>`;
  const check=`<div class="card list"><h3>Risk check</h3>
    ${P2.flags.length?`<p class="small" style="margin:0"><b>${P2.flags.length} thing${P2.flags.length>1?'s':''} to look at.</b> These are flags to think about, not orders to sell.</p><div class="list small ivflags">${P2.flags.slice(0,5).map(f=>`<p class="ivflag ivf-${f.k}">${esc(f.t)}</p>`).join('')}${P2.flags.length>5?`<details class="ivlearn"><summary>Show ${P2.flags.length-5} more</summary>${P2.flags.slice(5).map(f=>`<p class="ivflag ivf-${f.k}">${esc(f.t)}</p>`).join('')}</details>`:''}</div>`:'<p class="small" style="margin:0">Everything is inside your limits.</p>'}
    ${lim}${learn('A PM starts each day with a short list of what has drifted outside their own rules. The rules exist so that one name, one theme or one market move can\'t do lasting damage, and so decisions get made calmly before something breaks, not after.')}</div>`;
  const mx=Math.max(rk.capTheme,...P2.size.map(z=>Math.abs(z.w)),...P2.themes.map(t=>Math.abs(t.w)))*1.05;
  const sizing=`<div class="card list"><h3>Position sizing</h3><p class="small muted" style="margin:0">Set how sure you are about each name. The line on each bar is its limit.</p>
    <div class="ivsz">${P2.size.map(z=>`<div class="ivszr"><div class="row"><b class="grow">${esc(z.s)}</b><span class="small ${z.over?'dn':'muted'}">${upct(Math.abs(z.w),1)} of ${upct(z.cap,0)}${z.etf?' (ETF)':''}</span>
      ${z.etf?'':`<select data-f="conv:${esc(z.s)}" aria-label="Conviction for ${esc(z.s)}">${Object.keys(CONV).map(c=>`<option value="${c}"${c===z.conv?' selected':''}>${CONV[c][1]}</option>`).join('')}</select>`}</div>${capBar(z.w,z.cap,mx)}</div>`).join('')}</div>
    ${learn('Size follows conviction and how much a name could fall. A fund sizes so that any one name going badly wrong costs a few percent, not a quarter of the book. High conviction names earn the most room. ETFs are already spread across many names, so they get the theme limit. Marking a name high also keeps it out of the trim ideas below.')}</div>`;
  const themes=`<div class="card list"><h3>Themes</h3><p class="small muted" style="margin:0">Names grouped by sector, or by the theme you set on each name's page. A theme over its limit is one big bet.</p>
    <div class="ivsz">${P2.themes.map(t=>`<div class="ivszr"><div class="row"><b class="grow">${esc(t.t)}</b><span class="small ${t.over?'dn':'muted'}">${upct(Math.abs(t.w),0)}${t.t==='No theme set'?'':' of '+upct(rk.capTheme,0)}</span></div>${t.t==='No theme set'?'':capBar(t.w,rk.capTheme,mx)}<div class="small muted">${esc(t.names.join(', '))}${t.inh.length?`. ${esc(t.inh.join(', '))} added because ${t.inh.length>1?'they move':'it moves'} with the rest. Set a theme on a name's page to change it.`:''}</div></div>`).join('')}</div>
    ${P2.clusters.length?`<div class="small" style="margin-top:4px">${P2.clusters.map(c=>`<p style="margin:4px 0"><b>${esc(c.names.join(', '))}</b> move together day to day (correlation ${c.corr.toFixed(2)}), so treat them as one ${upct(c.w,0)} bet.</p>`).join('')}</div>`:''}
    ${learn('Three stocks in the same theme often behave like one stock, so diversification on paper isn\'t real. PMs add up their exposure by theme, check which names actually move together, and cap the total. Set a name\'s theme on its page.')}</div>`;
  const st=P2.stress,stress=st.length?`<div class="card list"><h3>Stress tests</h3><p class="small muted" style="margin:0">What your book would lose if a bad day like this happened, based on how each name has moved with that index over the past year.</p>
    <div class="ivst">${st.map(x=>`<div class="ivstr"><div class="row"><b class="grow">${esc(x.l)}</b><span class="${x.loss<0?'dn':'up'}">${x.loss<0?'−':'+'}${money(Math.abs(x.loss))} · ${upct(Math.abs(x.p),1)}</span></div>
      <div class="small muted">${x.by.slice(0,3).map(y=>`${esc(y.s)} ${y.l<0?'−':'+'}${money(Math.abs(y.l))}`).join(' · ')}${x.miss.length?` · no history yet for ${esc(x.miss.join(', '))}`:''}</div><p class="small" style="margin:4px 0 0">${esc(x.why)}</p></div>`).join('')}</div>
    ${learn('Volatility describes a normal day. PMs care more about the bad days, and about whether they could live with the loss and keep their best ideas. If a scenario you think is plausible costs more than you\'d accept, that\'s the exposure to size down or hedge.')}</div>`:'';
  const tl=P2.tilts,mk=tl[0],tilts=tl.length?`<div class="card list"><h3>Factor bets</h3><p class="small muted" style="margin:0">Tap "Meant it" on the tilts you chose on purpose. The rest are side effects of your picks.</p>
    ${mk?`<p class="small" style="margin:0"><b>Market beta ${mk.x.toFixed(2)}.</b> When the S&P 500 moves 1%, your book tends to move about ${Math.abs(mk.x).toFixed(2)}%${mk.x<0?' the other way':''}.</p>`:''}
    <div class="ivtl">${tl.slice(1).map(t=>{const big=Math.abs(t.x)>=TILT;return `<div class="ivtlr"><span class="grow"><b>${esc(t.n)}</b> <span class="${big&&!t.intent?'dn':'muted'}">${sg(t.x)}</span><br><span class="small muted">${t.x>0?'Gains':'Loses'} when ${esc(FACTOR_TIP[t.n]||('the '+t.n.toLowerCase()+' sector beats the market'))}</span></span>
      <button class="ivchip${t.intent?' on':''}" data-iv="intent" data-n="${esc(t.n)}" aria-pressed="${t.intent}">${t.intent?'Meant it ✓':'Meant it'}</button></div>`}).join('')}</div>
    ${learn('A PM wants returns from the bets they chose, not from hidden ones. If you bought chip stocks on purpose, the semis tilt is intended. A momentum tilt that came from owning recent winners usually isn\'t, and it can reverse fast. Unintended tilts above about 0.15 are the ones worth trimming or hedging.')}</div>`:'';
  const dd=P2.dd.length?`<div class="card list"><h3>Drawdown review</h3><p class="small muted" style="margin:0">How far each name is from its 1-year high. Past your ${upct(rk.dd,0)} line, re-read the thesis on its page.</p>
    <div class="ivtbl"><div class="ivth ivth3"><span>Name</span><span>From high</span><span>Vs cost</span></div>
    ${P2.dd.map(d=>`<button class="ivtr ivtr3" data-iv="pos" data-s="${esc(d.s)}"><span><b>${esc(d.s)}</b>${d.flag?' <span class="small dn">review</span>':''}</span><span class="${d.fromHi<-0.005?'dn':'muted'}">${pct(d.fromHi)}</span><span class="${cl(d.plp||0)}">${d.plp!=null?pct(d.plp):'–'}</span></button>`).join('')}</div>
    ${learn('A big drop is a signal to check whether the reason you own it still holds, not an automatic sell. PMs write down what would break each thesis before buying, so this review is quick and honest. Many also cut a loser to half size while they decide.')}</div>`:'';
  return {html:check+sizing+themes+stress+tilts+dd,data:P2};
}
function vPM_safe(b,m){try{return vPM(b,m)}catch(e){return {html:`<div class="card"><p class="small">The risk check hit a problem: ${esc(e&&e.message||e)}</p></div>`,data:null}}}

/* ---------- Ask AI about the suggestions and the book ---------- */
const ASKM='claude-opus-5-5';
const ASKSYS='You help the user understand their own stock portfolio and the risk suggestions in their personal portfolio app. The app\'s factor model regresses each holding\'s daily returns over the past year on the S&P 500 (SPY), five style spreads (size IWM minus SPY, value IWD minus IWF, momentum MTUM minus SPY, quality QUAL minus SPY, low volatility USMV minus SPY) and the holding\'s sector ETF minus SPY, with an exponentially weighted covariance. The suggestions rank trades by portfolio volatility removed per dollar traded, each one cutting a position in half. Use the numbers you are given. Do not invent prices, news, valuations or other figures you were not given, and say plainly when a question needs data you do not have. The user is a student learning how hedge fund single managers run risk: conviction-based sizing with per-name and per-theme limits, intended versus unintended factor bets, stress tests, ETF hedges and drawdown reviews. When it helps, explain the idea briefly the way a PM would. The user reads on a phone: answer in plain words and short paragraphs, under 150 words unless they ask for more, with no headings or tables. Explain the trade-offs and give your honest view, but the decision is theirs, and nothing you say places a trade.';
const ASKCHIPS=['How would a PM size my biggest position?','Which of my bets are intended vs accidental?','How could I hedge my biggest theme?'];
let askS={draft:'',busy:false,turns:[],msgs:[],ctx:''};
function askCtx(){
  const b=book(),m=getModel(b),R=m&&!m.err?recs(m,b):null,L=[];
  L.push(D.demo?'This is the app\'s demo book with made-up prices, not real holdings.':'Portfolio (amounts in CAD, USD/CAD '+b.fx.toFixed(4)+'):');
  L.push('Value '+money(b.nav)+', cash '+money(b.cash)+', '+b.rows.length+' positions'+(b.plp!=null?', unrealized gain '+pct(b.plp)+' on cost':'')+'.');
  const per=m&&!m.err?m.per:{},pc={};if(m&&!m.err)m.pos.forEach((s,i)=>pc[s]=m.pc[i]);
  b.rows.slice().sort((a,c)=>Math.abs(c.w)-Math.abs(a.w)).forEach(r=>{const p=per[r.sym],th=D.th[r.sym]||{};
    L.push('- '+r.sym+': '+r.sh+' shares, '+upct(r.w)+' of book'+(r.sector?', '+r.sector:'')+(r.plp!=null?', '+pct(r.plp)+' vs cost':'')+(p&&p.ok?', beta '+p.beta.toFixed(2):'')+(pc[r.sym]!=null?', '+upct(pc[r.sym])+' of risk':'')+(th.thesis?'. Their thesis: '+String(th.thesis).replace(/\s+/g,' ').slice(0,200):''))});
  if(m&&!m.err){
    L.push('Risk model as of '+m.asof+': yearly volatility '+upct(m.vol)+', beta '+m.x[0].toFixed(2)+', stock-specific share of risk '+upct(m.idio,0)+', 1-day 95% loss '+money(m.var95)+'.');
    L.push('Factor tilts: '+m.names.map((n,k)=>n+' '+sg(m.x[k])).join(', ')+'.');
    L.push('Risk by source: market '+upct(m.grp.Market,0)+', styles '+upct(m.grp.Styles,0)+', sectors '+upct(m.grp.Sectors,0)+', stock-specific '+upct(m.grp.Idio,0)+'.');
    if(m.miss&&m.miss.length)L.push('Rough model: these index funds had not loaded and count as flat: '+m.miss.join(', ')+'.');
    if(R&&R.top.length){L.push('The app\'s suggestions to cut risk:');R.top.forEach((o,j)=>L.push((j+1)+'. '+o.act+' ('+o.amt+'): volatility '+upct(R.base.vol,0)+' to '+upct(o.r.vol,0)+', beta '+R.base.x[0].toFixed(2)+' to '+o.r.x[0].toFixed(2)+'. '+o.why));
      if(R.all)L.push('Doing the top '+Math.min(3,R.top.length)+' together: volatility '+upct(R.base.vol,0)+' to '+upct(R.all.vol,0)+'.')}
    else L.push('The model found no single trade that cuts volatility by more than half a point.');
  }else if(C.lastRecs&&C.lastRecs.top&&C.lastRecs.top.length){
    L.push('The risk model has not finished loading today. The last suggestions, from '+C.lastRecs.d+':');
    C.lastRecs.top.forEach((o,j)=>L.push((j+1)+'. '+o.act+' ('+o.amt+'): volatility '+upct(o.v0,0)+' to '+upct(o.v1,0)+'.'))}
  else L.push('The risk model has not run yet, so there are no risk numbers or suggestions.');
  try{const P2=pmData(b,m&&!m.err?m:null),rk=P2.rk;
    L.push('Their own limits: '+upct(rk.cap,0)+' per high conviction name (medium 60% of that, low 30%), '+upct(rk.capTheme,0)+' per theme, review a name '+upct(rk.dd,0)+' below its 1-year high.');
    L.push('Conviction: '+P2.size.map(z=>z.s+' '+CONV[z.conv][1].toLowerCase()).join(', ')+'.');
    L.push('Themes: '+P2.themes.map(t=>t.t+' '+upct(t.w,0)+' ('+t.names.join(', ')+')').join('; ')+'.');
    P2.clusters.forEach(c=>L.push('These move together (daily correlation '+c.corr.toFixed(2)+'): '+c.names.join(', ')+', '+upct(c.w,0)+' of the book combined.'));
    if(P2.stress.length)L.push('Stress tests from one-year betas: '+P2.stress.map(x=>x.l+': book '+(x.p<0?'down':'up')+' about '+upct(Math.abs(x.p),1)).join('; ')+'.');
    if(P2.tilts.length)L.push('Tilts they marked as intended: '+(P2.tilts.filter(t=>t.intent).map(t=>t.n).join(', ')||'none')+'.');
    if(P2.dd.length)L.push('Distance from 1-year high: '+P2.dd.map(d=>d.s+' '+pct(d.fromHi)).join(', ')+'.');
    if(P2.flags.length)L.push('Flags in the app\'s risk check: '+P2.flags.map(f=>f.t).join(' '));}catch(e){}
  return L.join('\n');
}
function askFmt(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split(/\n{2,}/).map(p=>`<p>${p.replace(/\n/g,'<br>')}</p>`).join('')}
function vAsk(){
  const k=!!D.keys.ai,t=askS.turns;
  return `<div class="card list ivask"><div class="row"><h3 class="grow">Ask AI</h3>${t.length&&!askS.busy?'<button class="t" data-iv="asknew">New chat</button>':''}</div>
   <p class="small muted" style="margin:0">Ask about these suggestions or your whole book. Your question goes with your positions and risk numbers.</p>
   ${t.map(x=>`<div class="ivq"><p class="ivqq">${esc(x.q)}</p>${x.a?`<div class="ivqa">${askFmt(x.a)}</div>`:''}${x.err?`<p class="small dn" style="margin:4px 0 0">${esc(x.err)}</p>`:''}</div>`).join('')}
   ${askS.busy?'<p class="small muted ivthink" style="margin:0">Thinking…</p>':''}
   ${t.length?'':`<div class="ivchips">${ASKCHIPS.map((c,i)=>`<button class="ivchip" data-iv="askq" data-i="${i}" data-askbtn>${esc(c)}</button>`).join('')}</div>`}
   <textarea id="ivask" rows="2" placeholder="${t.length?'Ask a follow-up':'e.g. Should I keep my semis even if it adds risk?'}" ${askS.busy?'disabled':''}>${esc(askS.draft)}</textarea>
   <div class="row">${k?`<button class="p" data-iv="ask" data-askbtn ${askS.busy?'disabled':''}>Ask</button><button class="g" data-iv="askc" data-askbtn>Open in Claude</button>`:`<button class="p" data-iv="askc" data-askbtn>Ask in Claude</button>`}</div>
   <p class="small muted" style="margin:0">${k?'Answers here use your own Anthropic key from Setup, a few cents a question. Open in Claude uses your Claude plan instead.':'Opens Claude with your question and your book filled in, using your Claude plan. To get answers right here instead, add your own Anthropic key in Setup.'}</p></div>`;
}
function askText(){const a=document.getElementById('ivask');if(a)askS.draft=a.value;return askS.draft.trim()}
function askClaude(q0){
  const q=q0||askText()||'Walk me through these suggestions and the main risks in my book.';
  const prompt='Here is my stock portfolio and the output of the factor risk model in my portfolio app. The model regresses each holding\'s daily returns over the past year on the S&P 500, five style spreads (size, value, momentum, quality, low volatility) and its sector ETF minus SPY. Its suggestions rank trades by volatility removed per dollar traded, each one cutting a position in half. Please use these numbers, say when you\'d need data I haven\'t given, keep it short and plain since I\'m on my phone, and give me your honest view.\n\n'+askCtx()+'\n\nMy question: '+q;
  try{navigator.clipboard&&navigator.clipboard.writeText(prompt).catch(()=>{})}catch(e){}
  window.open('https://claude.ai/new?q='+encodeURIComponent(prompt),'_blank','noopener');
  H.toast('Opening Claude. Your question is copied too, in case it doesn\'t fill in.');
}
async function askApi(q0){
  const q=q0||askText();if(!q||askS.busy)return;
  const first=!askS.msgs.length;if(first)askS.ctx=askCtx();
  const um={role:'user',content:first?askS.ctx+'\n\nQuestion: '+q:q};
  const turn={q,a:'',err:''};askS.turns.push(turn);askS.busy=true;askS.draft='';
  const a=document.getElementById('ivask');if(a){a.value='';a.blur()}H.render();
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),120000);
  try{
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json','x-api-key':D.keys.ai,'anthropic-version':'2026-10-21','anthropic-beta':'server-side-fallback-2026-07-01','anthropic-dangerous-direct-browser-access':'true'},
      body:JSON.stringify({model:ASKM,max_tokens:2000,system:ASKSYS,messages:askS.msgs.concat([um]),output_config:{effort:'low'},fallbacks:'default'})});
    let j=null;try{j=await r.json()}catch(e){}
    if(!r.ok){const m=j&&j.error&&j.error.message||('HTTP '+r.status);
      turn.err=r.status===401||r.status===403?'Anthropic turned down the key in Setup. Copy it again from the Anthropic console.':/credit/i.test(m)?'Your Anthropic account is out of credit. Add some in the Anthropic console.':r.status===429?'Too many questions at once. Try again in a minute.':r.status>=500?'Anthropic is busy right now. Try again shortly.':'Anthropic said: '+m}
    else if(j.stop_reason==='refusal')turn.err='Claude declined to answer that one. Try asking another way.';
    else{const txt=(j.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n\n').trim();
      turn.a=(txt||'(No answer came back.)')+(j.stop_reason==='max_tokens'?'\n\n(Cut short.)':'');askS.msgs.push(um,{role:'assistant',content:j.content})}
  }catch(e){turn.err=e.name==='AbortError'?'No answer after two minutes. Try again.':'Could not reach Anthropic. Check the connection and try again.'}
  finally{clearTimeout(tm);askS.busy=false;if(turn.err&&!turn.a&&first)askS.ctx='';if(turn.err)askS.draft=q;H.render()}
}
function vAsk_safe(){try{return vAsk()}catch(e){return ''}}
function vRisk(){
  if(!D.pos.length)return vEmpty();
  const b=book();
  const top0=`<section class="band"><div class="wrap list">${demoBadge()}${prog()}${errs()}`;
  let top=riskHead(b,null)+top0;
  if(!D.demo&&!D.keys.td)return top+`<div class="card list"><h3>Suggestions to cut risk</h3><p class="small">Your suggestions, factor tilts and hedges all come from the risk model, which needs a year of daily prices. Add a free Twelve Data key in Setup and they show here on their own.</p><button class="p" data-iv="go" data-v="inv-setup">Open Setup</button></div></div></section>`;
  const m=getModel(b);
  if(!m.err)top=riskHead(b,m)+top0;
  if(m.err){
    const first=1+syms().length,left=P.run&&P.total?Math.max(1,Math.ceil((Math.max(first-P.done,1))*GAP.td/60000)):0;
    const errList=P.errs.length?P.errs:(C.lastErr&&C.lastErr.list)||[];
    const keyBad=errList.some(e=>/key|refused|401/i.test(e));
    const what=m.err==='nofactors'?'It needs S&P 500 prices first, then your names.':m.err==='nohist'?'It still needs a year of prices for your names.':m.err==='short'?'There isn\'t a full year of shared price history yet.':'The model hit a problem: '+esc(m.msg||'');
    const now=P.run?`Loading now${left?`, about ${left} minute${left>1?'s':''} left`:''}. Keep the app open on this screen. Rough suggestions appear once the S&P 500 and your names are in, then sharpen as the rest load.`:keyBad?'Twelve Data turned down the key in Setup. Check it there, then come back.':P.errs.length?'The last load stopped partway, often because of the free plan\'s limit of 8 requests a minute. Tap below to pick up where it left off.':'Tap below to load them. The first load takes a couple of minutes on the free plan.';
    const prob=errList.length&&!P.run?`<p class="small" style="margin:0"><b>Last problem:</b> ${esc(errList[0])}${errList.length>1?` (and ${errList.length-1} more)`:''}</p>`:'';
    const lr=C.lastRecs&&C.lastRecs.top&&C.lastRecs.top.length?`<div class="list small" style="margin-top:4px"><p class="muted" style="margin:0">Your last suggestions, from ${esc(fmtMY(C.lastRecs.d))}:</p>${C.lastRecs.top.map((o,j)=>`<p style="margin:0"><b>${j+1}. ${esc(o.act)}</b> (${esc(o.amt)}): volatility ${upct(o.v0,0)} → ${upct(o.v1,0)}</p>`).join('')}</div>`:'';
    return top+`<div class="card list"><h3>Suggestions to cut risk</h3><p class="small" style="margin:0">Your suggestions show here once the risk model has run. ${what}</p><p class="small muted" style="margin:0">${now}</p>${prob}${lr}${P.run?'':keyBad?'<button class="p" data-iv="go" data-v="inv-setup">Open Setup</button>':'<button class="p" data-iv="refresh">Load prices now</button>'}</div>${vPM_safe(b,null).html}${vAsk_safe()}</div></section>`}
  const fac=m.names.map((n,k)=>({l:n,v:m.x[k]}));
  const posC=m.pos.map((s,i)=>({s,pc:m.pc[i],wi:m.wi[i],w:m.w[i]})).sort((a,c)=>c.pc-a.pc);
  const hedges=m.names.map((n,k)=>({n,k,x:m.x[k]})).filter(h=>Math.abs(h.x)>=0.05).map(h=>{
    const amt=-h.x*b.nav,etf=h.k===0?['SPY']:h.k<6?[STY[h.k-1][1],STY[h.k-1][2]]:[SECT[h.n],'SPY'];
    const act=amt<0?'Sell':'Buy',inv=amt<0?'buy':'sell';
    return {n:h.n,x:h.x,txt:etf.length===1?`${act} ${money(Math.abs(amt))} of ${etf[0]}`:`${act} ${money(Math.abs(amt))} of ${etf[0]} and ${inv} the same of ${etf[1]}`}});
  const big=fac.slice(1).filter(f=>Math.abs(f.v)>=0.15).sort((a,c)=>Math.abs(c.v)-Math.abs(a.v)).slice(0,3);
  const at=m.at,last=at.d.length-1;
  const expo=m.pos.map((s,i)=>{const p=m.per[s];return {s,w:m.w[i],beta:p.beta,ok:p.ok,ba:m.w[i]*p.beta}}).sort((a,c)=>Math.abs(c.ba)-Math.abs(a.ba));
  return top+`
   <div class="kv"><div><span>Volatility, yearly</span><b class="ivk">${upct(m.vol)}</b></div><div><span>Beta to S&P 500</span><b class="ivk">${m.x[0].toFixed(2)}</b></div>
   <div><span>Stock-specific risk</span><b class="ivk">${upct(m.idio,0)}</b></div><div><span>1-day 95% loss</span><b class="ivk">${money(m.var95)}</b></div></div>
   <p class="small muted" style="margin:0">${m.idio>=0.6?'Most of your risk comes from the names themselves, which is what a stock picker wants.':m.idio>=0.4?'About half your risk is stock picking and half is market and factor exposure.':'Most of your risk is market and factor exposure you could also get with ETFs.'} Model as of ${fmtD(m.asof)}.</p>
   ${m.miss&&m.miss.length?`<p class="small muted" style="margin:0">Rough for now: ${m.miss.length} of the index funds the model compares you against ${m.miss.length>1?'are':'is'} still loading (${esc(m.miss.slice(0,6).join(', '))}), so those tilts read as zero until ${m.miss.length>1?'they arrive':'it arrives'}.</p>`:''}
   ${vPM_safe(b,m).html}
   ${safeRecs(m,b)}
   ${vAsk_safe()}
   <h3 class="ivsec2">More detail</h3>
   <div class="card"><h3>Factor tilts</h3><p class="small muted">Portfolio exposure to each factor. Beta is the market line; the others are style and sector spreads.</p>${dvBars(fac,0.5,v=>sg(v))}
   ${big.length?`<div class="small" style="margin-top:12px">${big.map(f=>`<p style="margin:4px 0"><b>${esc(f.l)} ${sg(f.v)}</b>: you ${f.v>0?'gain':'lose'} when ${esc(FACTOR_TIP[f.l]||('the '+f.l+' sector beats the market'))}.</p>`).join('')}</div>`:''}</div>
   <div class="card"><h3>Where the risk comes from</h3><div style="margin-top:10px">${hBars([{l:'Market',v:m.grp.Market},{l:'Styles',v:m.grp.Styles},{l:'Sectors',v:m.grp.Sectors},{l:'Stock-specific',v:m.grp.Idio}],v=>upct(v,0))}</div></div>
   <div class="card"><h3>Exposure by name</h3><p class="small muted">Beta-adjusted weight is weight times beta, the S&P 500 exposure each name adds. Shorts subtract.</p>
    <div class="ivtbl"><div class="ivth"><span>Name</span><span>Weight</span><span>Beta</span><span>Beta adj.</span></div>
    ${expo.map(e=>`<button class="ivtr" data-iv="pos" data-s="${esc(e.s)}"><span><b>${esc(e.s)}</b>${e.w<0?' <span class="small muted">short</span>':''}</span><span>${upct(e.w)}</span><span>${e.ok?e.beta.toFixed(2):'–'}</span><span class="${cl(e.ba)}">${pct(e.ba)}</span></button>`).join('')}</div>
    <p class="small muted" style="margin:10px 0 0">Beta-adjusted net ${pct(m.x[0])} of the book, about ${money(m.x[0]*b.nav)}.</p></div>
   <div class="card"><h3>Risk by position</h3><p class="small muted">Share of total risk, and what closing each one would do to volatility.</p>
    <div class="ivtbl"><div class="ivth"><span>Name</span><span>Weight</span><span>Risk</span><span>If closed</span></div>
    ${posC.map(p=>`<button class="ivtr" data-iv="pos" data-s="${esc(p.s)}"><span><b>${esc(p.s)}</b></span><span>${upct(p.w)}</span><span>${upct(p.pc)}</span><span class="${p.wi<0?'up':'dn'}">${pct(p.wi)}</span></button>`).join('')}</div></div>
   ${at.d.length>5?`<div class="card"><h3>Where returns came from</h3><p class="small muted">Cumulative, % of book, since ${fmtD(at.d[0])}. Uses today's holdings for the whole period.</p>
    ${lineSvg([{v:at.tot,col:'var(--ink)',w:2.5,name:'Total'},{v:at.mkt,col:'#3a7bd5',name:'Market'},{v:at.sty,col:'#a06cd5',name:'Styles'},{v:at.sec,col:'#e0a100',name:'Sectors'},{v:at.idio,col:'var(--ok)',w:2.5,name:'Stock picking'}],{zero:1,label:'Return attribution',dates:at.d,fmt:v=>pct(v),chg:false})}</div>`:''}
   ${hedges.length?`<div class="card"><h3>Hedge ideas</h3><p class="small muted">How a PM takes a tilt to zero without selling names they like: short the matching ETF, or buy puts on it. Shorting needs a margin account, and a TFSA can't hold shorts. Information only.</p><div class="list small" style="margin-top:8px">${hedges.map(h=>`<div><b>${esc(h.n)} ${sg(h.x)}</b>: ${esc(h.txt)}</div>`).join('')}</div></div>`:''}
   ${m.skipped.length?`<div class="small muted">Not in the model yet (no price history): ${esc(m.skipped.join(', '))}.</div>`:''}
   <details class="card small"><summary><b>How this is calculated</b></summary>
   <p>Each name is regressed on the last 252 days of daily returns against Market (SPY), Size (IWM minus SPY), Value (IWD minus IWF), Momentum (MTUM minus SPY), Quality (QUAL minus SPY), Low vol (USMV minus SPY) and its own sector ETF minus SPY. Semiconductors use SMH.</p>
   <p>Portfolio exposure is the weighted sum of betas. Factor risk uses an exponentially weighted covariance with a 63-day half-life. Stock-specific risk is each name's leftover variance times its weight squared.</p>
   <p>The return history re-estimates betas every 21 days using only earlier data, and holds today's weights for the whole period. Returns are in each stock's own currency, so USD/CAD moves are not counted. Weights are on total value including cash, in CAD.</p></details>
  </div></section>`;
}
function vPos(){
  const p=D.pos.find(x=>x.sym===sel);if(!p){sel=null;return vPort()}
  const b=book(),r=b.rows.find(x=>x.sym===sel)||{},h=C.px[sel],th=thOf(sel);
  if(!isCad(sel)){loadNews(sel);loadEarn(sel)}
  const m=D.keys.td||D.demo?getModel(b):null,pm=m&&m.per&&m.per[sel];
  let chart='',hi=null,lo=null;
  if(h&&h.c.length>20){const c=h.c.slice(-252);hi=Math.max(...c);lo=Math.min(...c);
    chart=`<div class="card"><div class="row"><h3 class="grow">Price, last year</h3><span class="small muted">${pct(c[c.length-1]/c[0]-1)}</span></div>${lineSvg([{v:c,col:'var(--acc)',w:2.5}],{hlines:p.cost?[{v:+p.cost,col:'var(--mute)'}]:[],label:'Price',dates:h.d.slice(-252),fmt:v=>px$(v)+' '+p.ccy})}<div class="small muted">Low ${px$(lo)} · High ${px$(hi)}${p.cost?' · dashed line is your cost':''}</div></div>`}
  const ne=nextEarn(sel),le=lastEarn(sel),su=C.surp[sel]||[];
  const ec=C.earn[sel];
  const kw=String(th.kw||'').toLowerCase().split(',').map(s=>s.trim()).filter(s=>s.length>1);
  const nw=C.news[sel],items=(nw&&nw.items)||[];
  const evs=D.ev.filter(e=>e.sym===sel).sort((a,c)=>a.d<c.d?-1:1);
  return `<section class="band"><div class="wrap list">
   <div class="row"><button class="t" data-iv="go" data-v="inv-port" aria-label="Back to positions">← Positions</button></div>
   <div><h1>${esc(sel)}</h1><div class="muted">${[p.name,p.sector].filter(Boolean).map(esc).join(' · ')}</div></div>
   <div class="row" style="align-items:baseline"><span class="big">${px$(r.px)}</span><span class="small muted">${esc(p.ccy)}</span><span class="${cl(r.dayp)}"><b>${r.dayp==null?'':pct(r.dayp,2)+' today'}</b></span></div>
   ${demoBadge()}
   ${!D.demo&&(!r.q||r.q.src==='manual')?`<div class="card list"><div class="small">No price feed for ${esc(sel)} right now. Type the last price and it is used until a feed works.</div><label class="f">Last price, ${esc(p.ccy)}<input data-f="mp" value="${esc(p.mp||'')}" inputmode="decimal"></label></div>`:''}
   <div class="kv"><div><span>Position</span>${money(r.mv)} CAD</div><div><span>Weight</span>${upct(r.w)}</div><div><span>Open P&L</span><b class="${cl(r.pl)}">${smoney(r.pl)}</b> ${pct(r.plp)}</div><div><span>Today</span><b class="${cl(r.day)}">${smoney(r.day)}</b></div>
   <div><span>Shares</span>${p.sh}</div><div><span>Average cost</span>${p.cost?px$(+p.cost)+' '+esc(p.ccy):'Not set'}</div>
   ${pm?`<div><span>Beta</span>${pm.beta.toFixed(2)}</div><div><span>Share of book risk</span>${upct(pm.pc)}</div>`:''}</div>
   ${chart}
   <div class="card list"><h3>Earnings</h3>
    ${isCad(sel)?'<p class="small muted">Earnings dates for Canadian listings are not on the free data plan. Add them below as events.</p>':!D.keys.fh?'<p class="small muted">Add a Finnhub key in Setup to see earnings dates.</p>':ec&&ec.err&&!ec.list.length?`<p class="small muted">Could not load earnings: ${esc(ec.err)}</p>`:!ec?'<p class="small muted">Loading.</p>':''}
    ${ne?`<div class="tbox"><span>Next</span><b>${fmtD(ne.d)}</b><span>${HOURS[ne.h]||''}</span></div><div class="small">${ne.eps!=null?'EPS estimate '+ne.eps.toFixed(2):''}${ne.rev?' · Revenue estimate '+money(ne.rev/1e6)+'M':''}</div>`:ec&&!isCad(sel)&&ec.list?'<p class="small muted">No upcoming date announced yet.</p>':''}
    ${le?`<div class="small"><b>Last:</b> ${fmtD(le.d)}${le.epsA!=null?` · EPS ${le.epsA.toFixed(2)} vs ${le.eps!=null?le.eps.toFixed(2):'–'} expected`:''}${le.revA?` · Revenue ${money(le.revA/1e6)}M vs ${le.rev?money(le.rev/1e6)+'M':'–'}`:''}</div>`:''}
    ${su.length?`<div class="ivtbl small"><div class="ivth"><span>Quarter</span><span>EPS</span><span>Expected</span><span>Surprise</span></div>${su.map(s=>`<div class="ivtr"><span>${esc(s.p)}</span><span>${s.a!=null?s.a.toFixed(2):'–'}</span><span>${s.e!=null?s.e.toFixed(2):'–'}</span><span class="${cl(s.sp)}">${s.sp!=null?sg(s.sp,1)+'%':'–'}</span></div>`).join('')}</div>`:''}
   </div>
   <div class="card list"><h3>Your thesis</h3>
    <label class="f">Thesis<textarea data-f="th:thesis" placeholder="Why you own it, in a few lines">${esc(th.thesis)}</textarea></label>
    <label class="f">What would prove it right<textarea data-f="th:right" placeholder="Signals, numbers or events you expect">${esc(th.right)}</textarea></label>
    <label class="f">What would break it<textarea data-f="th:wrong" placeholder="What would make you sell">${esc(th.wrong)}</textarea></label>
    <label class="f">Theme, for grouping on Risk<input data-f="th:theme" value="${esc(th.theme||'')}" placeholder="e.g. AI chips, defense, or leave empty to use the sector"></label>
    <label class="f">Conviction<select data-f="conv:${esc(sel)}">${Object.keys(CONV).map(c=>`<option value="${c}"${c===convOf(sel)?' selected':''}>${CONV[c][1]}</option>`).join('')}</select></label>
    <label class="f">Words to watch in the news, comma separated<input data-f="th:kw" value="${esc(th.kw)}" placeholder="e.g. guidance, hyperscaler, tariff"></label>
    <div><div class="small muted" style="font-weight:600;margin-bottom:6px">Thesis log</div>
     <div class="row"><input id="ivnote" class="grow" placeholder="What changed, e.g. after earnings" style="flex:1"><button class="g" data-iv="addnote">Add</button></div>
     <div class="list small" style="margin-top:8px">${(th.log||[]).slice().reverse().map((n,i)=>`<div class="ivnote"><span class="muted">${fmtD(ymd(new Date(n.t)))}</span> ${esc(n.text)} <button class="t" data-iv="rmnote" data-i="${(th.log.length-1-i)}" aria-label="Delete note">×</button></div>`).join('')}</div></div>
   </div>
   <div class="card list"><h3>Events</h3><p class="small muted">Conferences, investor days, product launches. These go into the calendar file on the Events tab.</p>
    <div class="ivev"><input type="date" id="ivevd"><input id="ivevt" placeholder="What, e.g. investor day"><button class="g" data-iv="addev">Add</button></div>
    ${evs.length?`<div class="list small">${evs.map(e=>`<div class="row"><span class="grow"><b>${fmtD(e.d)}</b> ${esc(e.title)}</span><button class="t" data-iv="rmev" data-id="${esc(e.id)}" aria-label="Delete event">×</button></div>`).join('')}</div>`:''}
   </div>
   <div class="card"><div class="row"><h3 class="grow">News</h3>${D.keys.fh&&!isCad(sel)?`<button class="t" data-iv="news">Refresh</button>`:''}</div>
    ${isCad(sel)?'<p class="small muted">News for Canadian listings is not on the free data plan.</p>':!D.keys.fh?'<p class="small muted">Add a Finnhub key in Setup to see news for this name.</p>':!nw?'<p class="small muted">Loading.</p>':nw.err&&!items.length?`<p class="small muted">Could not load news: ${esc(nw.err)}</p>`:!items.length?'<p class="small muted">No news in the last three weeks.</p>':''}
    <div class="ivnews">${items.map(n=>{const hit=kw.find(k=>(n.h+' '+n.x).toLowerCase().includes(k));const u=safeUrl(n.u);
      return `<div class="ivn">${hit?`<span class="ivtag">mentions “${esc(hit)}”</span>`:''}${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(n.h)}</b></a>`:`<b>${esc(n.h)}</b>`}<div class="small muted">${esc(n.s)} · ${ago(n.t)}</div></div>`}).join('')}</div>
   </div>
   <div class="row"><button class="g" data-iv="go" data-v="inv-setup">Edit position in Setup</button></div>
  </div></section>`;
}
function upcoming(){
  const t=today(),out=[];
  for(const s of syms()){const l=C.earn[s]&&C.earn[s].list||[];l.filter(e=>e.d>=t&&dDiff(t,e.d)<=180).forEach(e=>out.push({d:e.d,s,title:s+' earnings'+(HOURS[e.h]?' ('+HOURS[e.h]+')':''),kind:'e',e}))}
  D.ev.filter(e=>e.d>=t).forEach(e=>out.push({d:e.d,s:e.sym||'',title:(e.sym?e.sym+': ':'')+e.title,kind:'m',id:e.id}));
  return out.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
}
function vEvents(){
  if(!D.pos.length)return vEmpty();
  if(!D.demo&&D.keys.fh)setTimeout(()=>loadEarnAll(false),20);
  const u=upcoming(),t=today();
  return `<section class="band"><div class="wrap list">${demoBadge()}
   <div><h2>Earnings and events</h2><p class="small muted">Next six months for the names you hold, plus events you add on a position's page.</p></div>
   ${!D.keys.fh&&!D.demo?'<div class="warnb small">Earnings dates need a free Finnhub key, added in Setup.</div>':''}
   <div class="row"><button class="p" data-iv="ics" ${u.length?'':'disabled'}>Add to my calendar</button>${D.keys.fh?'<button class="g" data-iv="earnall">Refresh dates</button>':''}</div>
   <p class="small muted" style="margin:0">This makes a calendar file with every date below. Your phone asks before adding anything, and you can run it again after new dates are announced.</p>
   <div class="card"><div class="ivlist">${u.length?u.map(x=>`<button class="ivrow" data-iv="${x.s?'pos':'noop'}" data-s="${esc(x.s)}"><div class="ivl"><b>${esc(fmtD(x.d))}</b><span>${esc(x.title)}</span></div><div class="ivr"><span class="small muted">${dDiff(t,x.d)===0?'Today':'in '+dDiff(t,x.d)+' d'}</span></div></button>`).join(''):'<p class="small muted">No dates yet.</p>'}</div></div>
   <div class="card list"><h3>Add an event</h3><div class="ivev"><input type="date" id="ivevd"><input id="ivevt" placeholder="e.g. CES, Nvidia GTC, Fed meeting"><button class="g" data-iv="addev" data-gen="1">Add</button></div></div>
  </div></section>`;
}
const SECOPTS=s=>`<option value="">No sector</option>`+SECN.map(n=>`<option${n===s?' selected':''}>${esc(n)}</option>`).join('');
function vSetup(){
  const k=D.keys,ts=w=>test[w]?test[w].run?'<span class="small muted">Testing…</span>':`<span class="small ${test[w].ok?'up':'dn'}">${esc(test[w].msg)}</span>`:'';
  return `<section class="band"><div class="wrap list">
   <div><h2>Setup</h2><p class="small muted">Everything here stays on this phone. Positions, cash, theses and events are in Settings › Export backup. Data keys are not, so keep a copy of them.</p></div>
   ${D.demo?`<div class="warnb small row"><span class="grow">Demo book is showing.</span><button class="g" data-iv="undemo">Clear demo</button></div>`:''}
   <div class="card list"><h3>Positions</h3>
    <p class="small muted">Use Yahoo-style symbols: US as is (NVDA), Toronto with .TO (SHOP.TO). Use negative shares for a short.</p>
    <div class="list">${D.pos.map(p=>`<div class="ivpe" data-id="${esc(p.id)}">
      <label class="f">Symbol<input data-f="p:sym" value="${esc(p.sym)}" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
      <label class="f">Shares<input data-f="p:sh" value="${esc(p.sh)}" inputmode="decimal"></label>
      <label class="f">Avg cost<input data-f="p:cost" value="${esc(p.cost??'')}" inputmode="decimal"></label>
      <label class="f">Currency<select data-f="p:ccy"><option${p.ccy==='USD'?' selected':''}>USD</option><option${p.ccy==='CAD'?' selected':''}>CAD</option></select></label>
      <label class="f ivsec">Sector<select data-f="p:sector">${SECOPTS(p.sector)}</select></label>
      <button class="x" data-iv="rmpos" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.sym)}">×</button></div>`).join('')}</div>
    <div class="row"><button class="g" data-iv="addpos">Add position</button><button class="g" data-iv="import">Import CSV</button></div>
    <input type="file" id="ivimp" accept=".csv,text/csv,text/plain" hidden>
    <details><summary class="small" style="min-height:44px;display:flex;align-items:center">Or paste CSV text</summary>
     <textarea id="ivpaste" placeholder="Symbol,Quantity,Average Cost,Currency"></textarea><button class="g" data-iv="paste" style="margin-top:8px">Import pasted text</button></details>
    <p class="small muted">Import reads a Questrade positions export, or any CSV with a symbol and quantity column. Average cost, currency and sector are used when present. The same name in several accounts is added together. Options are skipped.</p>
   </div>
   <div class="card list"><h3>Cash</h3><div class="two"><label class="f">CAD<input data-f="cash:CAD" value="${esc(D.cash.CAD||'')}" inputmode="decimal"></label><label class="f">USD<input data-f="cash:USD" value="${esc(D.cash.USD||'')}" inputmode="decimal"></label></div></div>
   <div class="card list"><h3>Data keys</h3>
    <p class="small muted">Both are free. Sign up on each site, copy the key, paste it here.</p>
    <label class="f">Twelve Data key (price history and USD/CAD)<input data-f="key:td" value="${esc(k.td)}" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
    <div class="row"><button class="g" data-iv="test" data-w="td" ${k.td?'':'disabled'}>Test</button>${ts('td')}</div>
    <label class="f">Finnhub key (live prices, news, earnings dates)<input data-f="key:fh" value="${esc(k.fh)}" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
    <div class="row"><button class="g" data-iv="test" data-w="fh" ${k.fh?'':'disabled'}>Test</button>${ts('fh')}</div>
    <p class="small muted">Sign-up pages: twelvedata.com and finnhub.io. Free limits: Twelve Data 8 requests a minute and 800 a day, Finnhub 60 a minute. Toronto listings may not be on Twelve Data's free plan.</p>
   </div>
   <div class="card list"><h3>Ask AI (optional)</h3>
    <p class="small muted">Without a key, Ask in Claude on the Risk page opens Claude with your question and book filled in, on your Claude plan. With your own Anthropic API key here, answers show right in the app instead. That's billed by Anthropic, a few cents a question, and you add credit in the Anthropic console first. Setting a monthly limit there is a good idea.</p>
    <label class="f">Anthropic API key<input data-f="key:ai" value="${esc(k.ai)}" autocomplete="off" spellcheck="false" autocapitalize="off" type="password"></label>
    <div class="row"><button class="g" data-iv="test" data-w="ai" ${k.ai?'':'disabled'}>Test</button>${ts('ai')}</div>
    <p class="small muted">The key stays on this phone, is left out of the backup, and is only ever sent to Anthropic.</p>
   </div>
   <div class="card list"><h3>USD/CAD</h3><p class="small muted">Taken from Twelve Data${C.fx?' ('+C.fx.r.toFixed(4)+', '+ago(C.fx.t)+')':''}. Type a rate here to use your own instead.</p>
    <label class="f">Rate override<input data-f="fx" value="${esc(D.fx.manual||'')}" inputmode="decimal" placeholder="Leave empty to use the live rate"></label></div>
   <div class="card list"><h3>Start over</h3><div class="row">${D.demo?'':'<button class="g" data-iv="demo">Load demo book</button>'}<button class="d" data-iv="wipe">Remove all investing data</button></div></div>
  </div></section>`;
}

/* ---------- CSV import ---------- */
function parseCSV(text){
  const rows=[];let row=[],f='',q=false;const s=String(text).replace(/^﻿/,'');
  for(let i=0;i<s.length;i++){const ch=s[i];
    if(q){if(ch==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
    else if(ch==='"')q=true;else if(ch===','||ch==='\t'||ch===';'){row.push(f);f=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&s[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=ch}
  if(f!==''||row.length){row.push(f);rows.push(row)}
  return rows.filter(r=>r.some(c=>c.trim()!==''));
}
function importRows(rows){
  let hi=rows.findIndex(r=>r.some(c=>/^(symbol|ticker|sym)$/i.test(c.trim())));if(hi<0)throw new Error('No Symbol or Ticker column found.');
  const hd=rows[hi].map(c=>c.trim().toLowerCase());
  const col=re=>hd.findIndex(h=>re.test(h));
  const cs=col(/^(symbol|ticker|sym)$/),cq=col(/^(quantity|qty|shares|open ?quantity|openquantity|position|units)$/),
    cc=col(/(average|avg).*(cost|price)|averageentryprice|^cost ?per ?share|^book ?price$/),ct=col(/^(book ?cost|total ?cost|totalcost|book ?value)$/),
    ccy=col(/currency|ccy/),csec=col(/sector/),cn=col(/^(description|name|security name)$/);
  if(cq<0)throw new Error('No Quantity or Shares column found.');
  const agg=new Map(),cash={CAD:0,USD:0};let skipped=[];
  for(const r of rows.slice(hi+1)){
    let s=String(r[cs]||'').trim().toUpperCase();const sh=num(r[cq]);if(!s)continue;
    if(s==='CASH'){const c=ccy>=0&&/usd/i.test(r[ccy])?'USD':'CAD';cash[c]+=sh||0;continue}
    if(sh==null||sh===0)continue;
    if(/\d{1,2}[A-Z]{3}\d{2}[CP]\d/i.test(s)||/\s/.test(s)||s.length>12){skipped.push(s);continue}
    const cur=ccy>=0&&/usd|cad/i.test(r[ccy]||'')?(/usd/i.test(r[ccy])?'USD':'CAD'):(isCad(s)?'CAD':'USD');
    let cost=cc>=0?num(r[cc]):null;if(cost==null&&ct>=0){const tc=num(r[ct]);if(tc!=null)cost=Math.abs(tc/sh)}
    const sec=csec>=0?SECN.find(n=>n.toLowerCase()===String(r[csec]||'').trim().toLowerCase())||'':'';
    const a=agg.get(s);
    if(a){const tot=a.sh+sh;a.cost=a.cost!=null&&cost!=null&&tot?(a.cost*a.sh+cost*sh)/tot:a.cost??cost;a.sh=tot;if(!a.sector)a.sector=sec}
    else agg.set(s,{id:nid(),sym:s,sh,cost:cost!=null?Math.round(cost*10000)/10000:null,ccy:cur,sector:sec,name:cn>=0?String(r[cn]||'').trim().slice(0,60):''});
  }
  const pos=[...agg.values()].filter(p=>p.sh);
  if(!pos.length)throw new Error('No positions found in that file.');
  return {pos,cash,skipped};
}
function doImport(text){
  try{const r=importRows(parseCSV(text));
    const keep={};D.pos.forEach(p=>keep[p.sym]=p);
    if(D.pos.length&&!D.demo&&!confirm('Replace your '+D.pos.length+' positions with '+r.pos.length+' from the file? Theses and notes are kept.'))return;
    if(D.demo)leaveDemo();
    r.pos.forEach(p=>{const o=keep[p.sym];if(o){if(!p.sector)p.sector=o.sector;if(!p.name)p.name=o.name;if(p.cost==null)p.cost=o.cost}});
    D.pos=r.pos;if(r.cash.CAD||r.cash.USD)D.cash=r.cash;save();modelKey='';lastAuto=0;
    H.toast('Imported '+r.pos.length+' positions'+(r.skipped.length?', skipped '+r.skipped.length+' options or unknown rows':'')+'.');H.render()}
  catch(e){H.toast(e.message||'Could not read that file.')}
}

/* ---------- calendar file ---------- */
function icsFile(){
  const u=upcoming(),st=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const ex=s=>String(s).replace(/\\/g,'\\\\').replace(/[,;]/g,m=>'\\'+m).replace(/\n/g,'\\n');
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Life app//Investing//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Investing'];
  u.forEach(x=>{const d=x.d.replace(/-/g,''),n=addDays(x.d,1).replace(/-/g,'');
    let desc=x.kind==='e'&&x.e?[x.e.eps!=null?'EPS estimate '+x.e.eps.toFixed(2):'',x.e.rev?'Revenue estimate '+money(x.e.rev/1e6)+'M':''].filter(Boolean).join('. '):'';
    L.push('BEGIN:VEVENT','UID:'+(x.kind==='e'?'earn-'+x.s+'-'+d:'ev-'+x.id)+'@life-app','DTSTAMP:'+st,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+n,'SUMMARY:'+ex(x.title),...(desc?['DESCRIPTION:'+ex(desc)]:[]),'TRANSP:TRANSPARENT','END:VEVENT')});
  L.push('END:VCALENDAR');return L.join('\r\n');
}
const fmtMY=x=>new Date(x+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
function vFx(){
  const h=C.px[FXS],live=C.fx&&C.fx.r>0?C.fx:null;
  const last=h&&h.c.length?h.c[h.c.length-1]:null;
  const now=(D.demo?last:live?live.r:last)||fxRate();
  const book_=fxRate();
  const N={'1M':22,'3M':65,'1Y':261,'2Y':522}[fxRange]||261;
  const c=h?h.c.slice(-N):[],d=h?h.d.slice(-N):[];
  const chg=k=>h&&now&&h.c.length>k?now/h.c[h.c.length-1-k]-1:null;
  const lo=c.length?Math.min(...c):null,hi=c.length?Math.max(...c):null;
  const usd=D.pos.filter(p=>p.ccy==='USD'&&p.sym&&p.sh).reduce((a,p)=>{const q=quote(p.sym),px=q?q.c:(+p.cost||0);return a+p.sh*px},0)+(+D.cash.USD||0);
  const r4=v=>v==null?'–':v.toFixed(4);
  const asof=D.demo?'Demo rate':live?'Rate '+ago(live.t):h?'Close on '+fmtD(h.d[h.d.length-1]):'';
  return `<section class="band ink"><div class="wrap">
   <p class="small muted2" style="margin:0">US dollar in Canadian dollars</p><div class="big">${r4(now)}</div>
   <p class="small muted2" style="margin:4px 0 0">1 USD = ${r4(now)} CAD · 1 CAD = ${now?(1/now).toFixed(4):'–'} USD${asof?' · '+esc(asof):''}</p>
   <div class="stats"><div class="stat"><b class="${cl(chg(1))}">${pct(chg(1),2)}</b><span>1 day</span></div><div class="stat"><b class="${cl(chg(21))}">${pct(chg(21),1)}</b><span>1 month</span></div><div class="stat"><b class="${cl(chg(260))}">${pct(chg(260),1)}</b><span>1 year</span></div></div>
   <p class="small muted2" style="margin:10px 0 0">A rise means the US dollar is getting stronger against the Canadian dollar.</p>
  </div></section>
  <section class="band"><div class="wrap list">${demoBadge()}${prog()}
   ${!D.demo&&!D.keys.td?`<div class="warnb small">Add a free Twelve Data key in <a href="#inv-setup" data-iv="go" data-v="inv-setup">Setup</a> to track the rate. The converter below uses ${book_?'your rate from Setup':'a placeholder of '+FXF}.</div>`:''}
   <div class="card"><div class="row"><h3 class="grow">USD/CAD</h3><div class="seg" role="group" aria-label="Range">${['1M','3M','1Y','2Y'].map(k=>`<button data-iv="fxr" data-r="${k}" aria-pressed="${k===fxRange}">${k}</button>`).join('')}</div></div>
    ${c.length>1?lineSvg([{v:c,col:'var(--navy,var(--acc))',w:2}],{label:'USD/CAD rate',dates:d,fmt:r4})+`<div class="row small muted" style="margin-top:6px"><span class="grow">${fmtMY(d[0])} to ${fmtMY(d[d.length-1])}</span><span>Low ${r4(lo)} · High ${r4(hi)}</span></div>`:`<p class="small muted">${D.demo?'The demo book has no rate history. Your own book will show it.':D.keys.td?(P.run?'The rate history loads after your stock prices.':'No rate history yet. Tap Load to fetch it.'):'No rate history yet.'}</p>${D.keys.td&&!P.run&&!D.demo?'<button class="g" data-iv="refresh">Load</button>':''}`}</div>
   <div class="card"><h3>Convert</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><label class="f">CAD<input id="fxcad" inputmode="decimal" placeholder="0.00"></label><label class="f">USD<input id="fxusd" inputmode="decimal" placeholder="0.00"></label></div>
    <p class="small muted" style="margin:8px 0 0">At ${r4(now||book_||FXF)}. Before fees: banks and brokers usually charge 1 to 2.5% to convert, while Norbert's Gambit at a broker costs much less.</p></div>
   ${usd?`<div class="card"><h3>What it means for your book</h3><p class="small" style="margin:6px 0 0">You hold about ${money(usd)} USD in US stocks and cash. Each one-cent rise in USD/CAD adds about ${money(Math.abs(usd)*0.01)} CAD to your book in Canadian dollars, and each one-cent fall takes the same off.</p>${+D.fx.manual>0?`<p class="small muted" style="margin:6px 0 0">Your book uses the fixed rate ${r4(+D.fx.manual)} you set in Setup, not this live rate.</p>`:''}</div>`:''}
  </div></section>`;
}
function shareFile(text,name,type){
  const blob=new Blob([text],{type});const file=typeof File==='function'?new File([blob],name,{type}):null;
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}

/* ---------- events ---------- */
function addEvent(sym){const d=document.getElementById('ivevd'),t=document.getElementById('ivevt');
  if(!d||!d.value||!t||!t.value.trim()){H.toast('Pick a date and type what it is.');return}
  D.ev.push({id:nid(),sym:sym||'',d:d.value,title:t.value.trim().slice(0,120)});save();H.render()}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-iv]');if(!b)return;const k=b.dataset.iv;
  if(b.tagName==='A')e.preventDefault();
  if(k==='go')H.go(b.dataset.v);
  else if(k==='pos'){sel=b.dataset.s;H.go('inv-pos')}
  else if(k==='refresh'){lastAuto=Date.now();refresh(false)}
  else if(k==='fxr'){fxRange=b.dataset.r;H.render()}
  else if(k==='demo'){if(D.pos.length&&!D.demo&&!confirm('Replace your positions with the demo book?'))return;demo();H.go('inv-risk')}
  else if(k==='undemo'){leaveDemo();H.render()}
  else if(k==='addpos'){if(D.demo)leaveDemo();D.pos.push({id:nid(),sym:'',sh:'',cost:null,ccy:'USD',sector:'',name:''});save();H.render();setTimeout(()=>{const a=document.querySelectorAll('.ivpe input[data-f="p:sym"]');a[a.length-1]&&a[a.length-1].focus()},30)}
  else if(k==='rmpos'){const i=D.pos.findIndex(p=>p.id===b.dataset.id);if(i<0)return;const old=D.pos.splice(i,1)[0];save();modelKey='';H.render();H.toast((old.sym||'Position')+' removed.')}
  else if(k==='import'){const f=document.getElementById('ivimp');f.value='';f.onchange=async()=>{if(f.files[0])doImport(await f.files[0].text())};f.click()}
  else if(k==='paste'){const t=document.getElementById('ivpaste');if(t&&t.value.trim())doImport(t.value)}
  else if(k==='test')testKey(b.dataset.w);
  else if(k==='wipe'){if(!confirm('Remove all positions, theses, events, keys and saved prices from this phone?'))return;D=DEF();C=CDEF();save();saveCache();modelKey='';H.render();H.toast('Investing data removed.')}
  else if(k==='addnote'){const t=document.getElementById('ivnote');if(!t||!t.value.trim())return;const th=thOf(sel);(th.log=th.log||[]).push({t:Date.now(),text:t.value.trim().slice(0,500)});save();H.render()}
  else if(k==='rmnote'){const th=thOf(sel);th.log.splice(+b.dataset.i,1);save();H.render()}
  else if(k==='addev')addEvent(b.dataset.gen?'':sel);
  else if(k==='rmev'){D.ev=D.ev.filter(x=>x.id!==b.dataset.id);save();H.render()}
  else if(k==='news')loadNews(sel,true);
  else if(k==='earnall')loadEarnAll(true);
  else if(k==='intent'){D.risk=RK();D.risk.intent=Object.assign({},D.risk.intent);D.risk.intent[b.dataset.n]=!D.risk.intent[b.dataset.n];save();H.render()}
  else if(k==='ask')askApi();
  else if(k==='askc')askClaude();
  else if(k==='askq'){const q=ASKCHIPS[+b.dataset.i]||'';D.keys.ai?askApi(q):askClaude(q)}
  else if(k==='asknew'){askS={draft:'',busy:false,turns:[],msgs:[],ctx:''};H.render()}
  else if(k==='ics'){shareFile(icsFile(),'investing-events.ics','text/calendar')}
});
function onField(t){
  const f=t.dataset.f;if(!f)return;const v=t.value;
  if(f.startsWith('p:')){const p=D.pos.find(x=>x.id===t.closest('.ivpe').dataset.id);if(!p)return;const k=f.slice(2);
    if(k==='sym'){p.sym=v.trim().toUpperCase();if(isCad(p.sym))p.ccy='CAD'}else if(k==='sh')p.sh=num(v)??'';else if(k==='cost')p.cost=num(v);else p[k]=v;modelKey=''}
  else if(f.startsWith('cash:'))D.cash[f.slice(5)]=num(v)||0;
  else if(f.startsWith('key:')){const w=f.slice(4);D.keys[w]=v.trim();delete test[w];lastAuto=0;P.note='';const b=document.querySelector('[data-iv=test][data-w='+w+']');if(b)b.disabled=!D.keys[w]}
  else if(f==='fx')D.fx.manual=num(v);
  else if(f.startsWith('risk:')){const n=num(v);D.risk=RK();if(n!=null&&n>0&&n<=100)D.risk[f.slice(5)]=n/100}
  else if(f.startsWith('conv:')){thOf(f.slice(5)).conv=v;modelKey='';if(t.tagName==='SELECT')setTimeout(()=>{if(document.activeElement)document.activeElement.blur();H.render()},0)}
  else if(f==='mp'&&sel){const p=D.pos.find(x=>x.sym===sel);if(p){p.mp=num(v);modelKey=''}}
  else if(f.startsWith('th:')&&sel)thOf(sel)[f.slice(3)]=v;
  saveSoon();
}
document.addEventListener('input',e=>{if(e.target.dataset&&e.target.dataset.f)onField(e.target);if(e.target.id==='ivask')askS.draft=e.target.value});
document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('[data-askbtn]'))e.preventDefault()});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.f)return;onField(t);if(t.dataset.f.startsWith('risk:')){save();t.blur();H.render()}
  if(t.dataset.f==='p:sym'){const p=D.pos.find(x=>x.id===t.closest('.ivpe').dataset.id);if(p){const s=t.closest('.ivpe').querySelector('[data-f="p:ccy"]');if(s)s.value=p.ccy}}});
document.addEventListener('input',e=>{const t=e.target;if(t.id!=='fxcad'&&t.id!=='fxusd')return;const h=C.px[FXS],r=(D.demo&&h?h.c[h.c.length-1]:C.fx&&C.fx.r>0?C.fx.r:h&&h.c.length?h.c[h.c.length-1]:null)||fxRate()||FXF;
  const v=parseFloat(String(t.value).replace(/[^0-9.]/g,''));const o=document.getElementById(t.id==='fxcad'?'fxusd':'fxcad');if(!o)return;
  o.value=isFinite(v)?(t.id==='fxcad'?v/r:v*r).toFixed(2):''});
document.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const id=e.target.id;if(id==='ivnote'){e.preventDefault();document.querySelector('[data-iv=addnote]')?.click()}if(id==='ivevt'){e.preventDefault();document.querySelector('[data-iv=addev]')?.click()}});

/* ---------- hooks for the main app ---------- */
window.Invest={
  views:VIEWS,
  attach(h){H=Object.assign(H,h||{})},
  async refresh(force){while(P.run)await new Promise(r=>setTimeout(r,300));return refresh(!!force)},
  sub(v){const c=v==='inv-pos'?'inv-port':v;return [['inv-risk','Risk'],['inv-port','Positions'],['inv-fx','CAD/USD'],['inv-events','Events'],['inv-setup','Setup']].map(([k,l])=>[k,l,k===c])},
  html(v){try{if(v!=='inv-setup')autoRefresh();return v==='inv-risk'?vRisk():v==='inv-events'?vEvents():v==='inv-setup'?vSetup():v==='inv-fx'?vFx():v==='inv-pos'&&sel?vPos():vPort()}
    catch(e){return `<section class="band"><div class="wrap"><p>Something went wrong showing this page: ${esc(e&&e.message||e)}</p></div></section>`}},
  exportData(){return {v:1,pos:D.demo?[]:D.pos,cash:D.demo?{CAD:0,USD:0}:D.cash,th:D.th,ev:D.ev,fx:{manual:D.fx.manual||null},risk:RK()}},
  importData(o){if(!o||typeof o!=='object')return;const keys=D.keys;D=Object.assign(DEF(),{pos:Array.isArray(o.pos)?o.pos:[],cash:Object.assign({CAD:0,USD:0},o.cash||{}),th:o.th||{},ev:Array.isArray(o.ev)?o.ev:[],fx:Object.assign({manual:null},o.fx||{}),risk:Object.assign(RK(),o.risk||{}),keys});save();modelKey='';lastAuto=0},
  _test:{pmData,askCtx,get askS(){return askS},recs,fast(){GAP={td:0,fh:0,wait:10}},refresh,importRows,parseCSV,runModel,book,ols,icsFile,get D(){return D},get C(){return C},demo,setSel(s){sel=s}}
};
})();
