/* Life app: Food section.
   What's in the fridge, freezer and pantry with use-by dates, cook-or-freeze warnings,
   your usual dishes, meal ideas that use what goes off first, how long your protein lasts,
   and the calories log (drawn by index.html). Stays in localStorage and goes into the Export backup. */
(function(){
'use strict';
const LSK='lifeapp.food.v1';
const PORTION=225; // grams of meat per meal (Josh: about half a 454 g pack)
let H={go:()=>{},render:()=>{},toast:()=>{},cal:null,logFood:null};
const DEF=()=>({v:1,items:[],dishes:[],hist:[],pace:2,portion:PORTION,seeded:false});
let D=Object.assign(DEF(),load()||{});fix();
let ui={ing:null};

function load(){try{return JSON.parse(localStorage.getItem(LSK)||'null')}catch(e){return null}}
function save(){try{localStorage.setItem(LSK,JSON.stringify(D))}catch(e){H.toast('Could not save on this phone.')}}
function fix(){for(const k of ['items','dishes','hist'])if(!Array.isArray(D[k]))D[k]=[];if(!(D.pace>0))D.pace=2;if(!(D.portion>0))D.portion=PORTION}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ymd(d)};
const today=()=>ymd(new Date());
const dl=s=>Math.round((pd(s)-pd(today()))/864e5);
const nid=()=>'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const short=s=>pd(s).toLocaleDateString(undefined,{month:'short',day:'numeric'});

/* ---------- what kind of food it is ---------- */
const CATS=[['meat','Meat'],['fish','Fish'],['dairy','Dairy and eggs'],['produce','Fruit and veg'],['cooked','Leftovers'],['bread','Bread'],['other','Other']];
const RX={
 cooked:/\b(left ?overs?|cooked|meal ?prep|takeout|take-out)\b/i,
 shelf:/\b(cann?ed|can|tins?|tinned|jerky|dried|dry|powder|bars?|chips|cereal|oats|granola|sauce|marinara|salsa|broth|spice|seasoning|pasta|rice|noodles?|flour|sugar|oil|peanut butter)\b/i,
 meat:/\b(chicken|beef|steak|pork|turkey|ground|mince|minced|sausages?|bacon|ham|lamb|wings?|thighs?|drumsticks?|ribs|deli|salami|pepperoni|chorizo|veal|cold cuts?|meatballs?|hot dogs?|breasts?)\b/i,
 fish:/\b(salmon|fish|shrimp|prawns?|cod|tilapia|trout|halibut|scallops?|sushi)\b/i,
 dairy:/\b(milk|yogh?urt|cheese|cream|butter|eggs?|cottage|kefir|mozzarella|cheddar|parmesan|feta|skyr)\b/i,
 bread:/\b(bread|buns?|bagels?|tortillas?|wraps?|pitas?|naan|english muffins?|rolls?)\b/i,
 produce:/\b(spinach|lettuce|romaine|salad|kale|tomato(es)?|peppers?|onions?|broccoli|cauliflower|carrots?|cucumbers?|zucchini|mushrooms?|potato(es)?|sweet potato(es)?|yams?|avocados?|bananas?|apples?|berr(y|ies)|strawberr(y|ies)|blueberr(y|ies)|grapes?|oranges?|lemons?|limes?|garlic|celery|asparagus|green beans|corn|fruit|veg|vegetables?|herbs?|cilantro|parsley|mango|pineapple|melon|peas)\b/i};
function guessCat(n){if(RX.cooked.test(n))return 'cooked';if(RX.fish.test(n)&&!RX.shelf.test(n))return 'fish';if(RX.meat.test(n)&&!/\b(cann?ed|jerky|broth)\b/i.test(n))return 'meat';if(RX.dairy.test(n))return 'dairy';if(RX.produce.test(n))return 'produce';if(RX.bread.test(n))return 'bread';return 'other'}
// these keep best on the counter or in a cupboard, not the fridge
const COUNTER=/\b(sweet potato(es)?|yams?|potato(es)?|onions?|garlic|bananas?|avocados?|whole tomato(es)?)\b/i;
const guessAt=(c,n)=>c==='produce'&&COUNTER.test(n||'')?'pantry':['meat','fish','dairy','produce','cooked'].includes(c)?'fridge':'pantry';
const isProt=it=>it.cat==='meat'||it.cat==='fish';
const freezable=it=>['meat','fish','cooked','bread'].includes(it.cat);
// how many days ahead the warning starts
const warn=it=>it.at==='freezer'||it.at==='pantry'?7:(isProt(it)||it.cat==='other')?2:1;
// a date guess when none is typed (fridge only): raw meat 2 days, leftovers 3, fruit and veg 5
function guessExp(it){if(it.at!=='fridge')return '';const n={meat:2,fish:2,cooked:3,produce:5}[it.cat];return n?add(today(),n):''}

/* ---------- dates and warnings ---------- */
// an opened pack of raw meat in the fridge: cook it by tomorrow at the latest
function eff(it){let e=it.exp||'';if(it.at==='fridge'&&it.open&&isProt(it)){const o=add(it.open,1);if(!e||o<e)e=o}return e}
const byEff=(a,b)=>(eff(a)||'9999')<(eff(b)||'9999')?-1:(eff(a)||'9999')>(eff(b)||'9999')?1:a.n.localeCompare(b.n);
function state(it){const e=eff(it);if(!e)return 'ok';const d=dl(e);return d<0?'past':d<=warn(it)?'soon':'ok'}
const when=d=>d<0?(d===-1?'yesterday':(-d)+' days ago'):d===0?'today':d===1?'tomorrow':'in '+d+' days';
function dueLabel(it){const e=eff(it);if(!e)return it.at==='fridge'?'no date':'';const d=dl(e);return d<0?'past date':d===0?'today':d===1?'tomorrow':d<14?d+' days':short(e)}

/* ---------- amounts and meals ---------- */
function grams(q){q=String(q||'').toLowerCase().replace(',','.');const m=q.match(/(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g|grams?|lbs?|pounds?|oz)\b/);if(!m)return 0;const n=(m[1]?+m[1]:1)*+m[2];const u=m[3];return Math.round(n*(u==='kg'?1000:/^(lb|pound)/.test(u)?453.6:u==='oz'?28.35:1))}
function count(q){const m=String(q||'').match(/^\s*(\d+(?:\.\d+)?)/);return m?+m[1]:0}
function meals(it){if(it.m>0)return it.m;if(!isProt(it))return 0;const g=grams(it.q);if(g)return Math.max(0.5,Math.round(g/D.portion*2)/2);const c=count(it.q);return c>0?c:1}
const mealsTxt=n=>(n%1?n.toFixed(1):n)+' '+(n===1?'meal':'meals');

// eat the fridge's protein in date order at this many home meals a day; which packs won't you reach in time?
function plan(){const pace=D.pace||2,prot=D.items.filter(it=>isProt(it)&&state(it)!=='past');
  const fr=prot.filter(it=>it.at==='fridge').sort(byEff);let c=0;const late=new Set();
  for(const it of fr){const day=Math.floor(c/pace+1e-9),e=eff(it);if(e&&day>dl(e))late.add(it.id);c+=meals(it)}
  const total=prot.reduce((a,it)=>a+meals(it),0);return {pace,total,fridge:c,late,prot}}

function alerts(){const pl=plan(),out=[];
  for(const it of D.items){const s=state(it),e=eff(it);
    if(s==='past')out.push({it,s,o:-1e3+dl(e),t:isProt(it)||it.cat==='cooked'?'Past its date. Toss it.':'Past its date. Check it before you use it.'});
    else if(s==='soon'){const d=dl(e),w=when(d);
      if(it.at==='freezer')out.push({it,s,o:d+20,t:'In the freezer a while. Use it '+(d<=0?'today':'this week')+' for best taste.'});
      else if(it.at==='fridge'&&freezable(it))out.push({it,s,o:d,t:(it.open&&isProt(it)?'Opened pack. ':'')+(isProt(it)?'Cook':'Eat')+' it or freeze it by '+w+'.'});
      else out.push({it,s,o:d+.5,t:'Use it by '+w+'.'})}
    else if(pl.late.has(it.id))out.push({it,s:'plan',o:10,t:'You won\'t get to it before its date at '+plural(pl.pace,'home meal')+' a day. Freeze it now.'})}
  return out.sort((a,b)=>a.o-b.o)}

/* ---------- dishes and ideas ---------- */
const ING={
 'ground meat':/\b(ground|mince|minced)\b/,
 'deli turkey':n=>/\b(deli|cold cuts?|sliced|slices|smoked turkey|turkey breast slices|ham)\b/.test(n)||(/\bturkey\b/.test(n)&&!/\bground\b/.test(n)),
 'sweet potato':/\b(sweet potato(es)?|yams?)\b/,
 'pasta':/\b(pasta|spaghetti|penne|rotini|fusilli|macaroni|linguine)\b/,
 'noodles':/\b(noodles?|ramen|udon)\b/,
 'rice':/\brice\b/,
 'eggs':/\beggs?\b/,
 'cheese':/\b(cheese|mozzarella|cheddar|parmesan|feta|marble|swiss)\b/,
 'bread':/\b(bread|buns?|bagels?|english muffins?|sourdough|toast)\b/,
 'tortillas':/\b(tortillas?|wraps?)\b/,
 'marinara':/\b(marinara|pasta sauce|tomato sauce|passata)\b/,
 'salsa':/\bsalsa\b/,
 'veg':/\b(broccoli|bell peppers?|peppers?|spinach|carrots?|zucchini|mushrooms?|onions?|green beans|peas|kale|vegetables?|veg|veggies|stir ?fry mix|cauliflower|asparagus|bok choy|corn)\b/,
 'chicken':/\bchicken\b/,
 'salmon':/\bsalmon\b/,
 'tuna':/\btuna\b/,
 'mayo':/\bmayo(nnaise)?\b/,
 'greek yogurt':/\b(yogh?urt|skyr)\b/,
 'fruit':/\b(berr(y|ies)|strawberr(y|ies)|blueberr(y|ies)|bananas?|apples?|fruit|mango|grapes?|peach(es)?)\b/,
 'granola':/\b(granola|oats|muesli)\b/,
 'beans':/\b(beans?|chickpeas?|lentils?)\b/,
 'canned tomatoes':/\b(diced tomato(es)?|crushed tomato(es)?|canned tomato(es)?|tomato(es)?)\b/,
 'lettuce':/\b(lettuce|romaine|salad|spinach|greens)\b/,
 'soy sauce':/\b(soy sauce|teriyaki)\b/,
 'avocado':/\bavocados?\b/,
 'potato':n=>/\bpotato(es)?\b/.test(n.replace(/sweet potato/g,''))};
function matcher(ing){const k=String(ing).toLowerCase().trim();const r=ING[k];if(typeof r==='function')return r;if(r)return n=>r.test(n);
  const alts=[k];if(k.length>4&&/es$/.test(k))alts.push(k.slice(0,-2));if(k.length>3&&/s$/.test(k))alts.push(k.slice(0,-1));return n=>alts.some(a=>n.includes(a))}

// Josh's usual meals (from the Dec 26 call), editable in Meals
const MINE=[
 {n:'Ground meat and sweet potatoes',ing:['ground meat','sweet potato'],how:'Poke the sweet potatoes, bake at 400°F (200°C) for 45 to 60 minutes until soft. Brown half the pack (about 225 g) in a pan until no pink is left: 160°F (71°C) for beef, 165°F (74°C) for chicken or turkey.'},
 {n:'Ground meat and protein pasta',ing:['ground meat','pasta'],how:'Boil the pasta while half the pack browns in a pan. Season the meat well, then toss it all together.'},
 {n:'Ground meat and rice',ing:['ground meat','rice'],how:'Start the rice first (see the rice cooker card below), then brown half the pack.'},
 {n:'Turkey sandwich',ing:['deli turkey','cheese','bread','mayo'],how:'Deli turkey, cheese and mayo on low-cal bread.'}];
// simple new ones, most built on what Josh already buys
const IDEAS=[
 {n:'Turkey taco bowl',ing:['ground meat','rice','salsa','cheese'],how:'Brown half the pack with taco seasoning. Serve on rice with salsa and shredded cheese.'},
 {n:'Meat sauce protein pasta',ing:['ground meat','pasta','marinara'],how:'Brown the meat, stir in jarred marinara and simmer 5 minutes. Pour over the cooked pasta.'},
 {n:'Sweet potato hash with eggs',ing:['sweet potato','ground meat','eggs'],how:'Dice a sweet potato small, pan-fry covered 10 to 12 minutes, add the meat until browned, crack 2 eggs on top and cover until set.'},
 {n:'Turkey melt',ing:['deli turkey','cheese','bread'],how:'Mayo on the outside of the bread, turkey and cheese inside. Pan over medium, 3 minutes a side, until golden.'},
 {n:'Stuffed sweet potato',ing:['sweet potato','ground meat','cheese','salsa'],how:'Split a baked sweet potato and fill it with taco-seasoned meat, cheese and salsa.'},
 {n:'Egg fried rice',ing:['rice','eggs','veg','soy sauce'],how:'Best with rice from yesterday. Scramble 2 eggs, add rice and veg, a splash of soy sauce, fry hot for 5 minutes.'},
 {n:'Quick chili',ing:['ground meat','beans','canned tomatoes'],how:'Brown the whole pack with an onion, add a can of beans, a can of tomatoes and chili powder. Simmer 20 minutes. Makes 3 to 4 meals.'},
 {n:'Breakfast burrito',ing:['eggs','tortillas','cheese','salsa'],how:'Scramble 3 eggs with cheese, roll in a warm tortilla with salsa. Add leftover meat if you have some.'},
 {n:'Chicken stir fry',ing:['chicken','veg','rice','soy sauce'],how:'Slice chicken thin, cook in a hot pan 5 to 6 minutes, add veg for 3, then soy or teriyaki sauce. Serve on rice.'},
 {n:'Quesadilla',ing:['tortillas','cheese','ground meat'],how:'Cheese and meat on half a tortilla, fold it, pan 2 to 3 minutes a side.'},
 {n:'Tuna rice bowl',ing:['tuna','rice','mayo'],how:'Mix canned tuna with mayo and a little sriracha. Spoon over rice.'},
 {n:'Cheese omelette',ing:['eggs','cheese','veg'],how:'Whisk 3 eggs, pour into a buttered pan, add cheese and any veg, fold when almost set.'},
 {n:'Salmon and rice',ing:['salmon','rice','veg'],how:'Salmon at 400°F (200°C) for 12 to 15 minutes, with rice and whatever veg you have.'},
 {n:'Greek yogurt bowl',ing:['greek yogurt','fruit','granola'],how:'No cooking. Yogurt, fruit, a handful of granola. Easy protein.'}];
function seed(){if(D.seeded)return;if(!D.dishes.length)D.dishes=MINE.map(d=>Object.assign({id:nid(),mine:1},JSON.parse(JSON.stringify(d))));D.seeded=true;save()}
seed();

const weight=it=>{if(it.at==='freezer')return .5;const e=eff(it);if(!e)return 1;const d=dl(e);return d<=0?10:d===1?8:d===2?6:d<=4?3:d<=7?2:1};
function score(dish){const stock=D.items.filter(it=>state(it)!=='past');const used=new Set(),got=[],miss=[];
  for(const ing of dish.ing||[]){const m=matcher(ing);const c=stock.filter(it=>!used.has(it.id)&&m(it.n.toLowerCase())).sort((a,b)=>weight(b)-weight(a))[0];if(c){used.add(c.id);got.push(c)}else miss.push(ing)}
  const s=got.reduce((a,it)=>a+weight(it),0)+(miss.length?0:3)-miss.length*1.5+(dish.mine?.5:0);return {dish,got,miss,s}}
function ideas(){const all=[...D.dishes,...IDEAS.filter(x=>!D.dishes.some(d=>d.n.toLowerCase()===x.n.toLowerCase()))];
  return all.map(score).filter(r=>r.got.length&&r.miss.length<=2).sort((a,b)=>b.s-a.s)}

/* ---------- adding from a typed list ---------- */
const MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11};
const MRX='(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\\.?';
function mkDate(m,d,y){const t=pd(today());let yy=y?(+y<100?2000+ +y:+y):t.getFullYear();let dt=new Date(yy,m,d);if(dt.getMonth()!==m)return '';if(!y&&dt<new Date(t.getFullYear(),t.getMonth(),t.getDate()-60))dt=new Date(yy+1,m,d);return ymd(dt)}
function takeDate(s){let m,r='';const cut=x=>{s=s.replace(x,' ')};
  if((m=s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))){r=mkDate(+m[2]-1,+m[3],m[1]);cut(m[0])}
  else if((m=s.match(new RegExp('\\b'+MRX+'\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?','i')))){r=mkDate(MON[m[1].toLowerCase()],+m[2],m[3]);cut(m[0])}
  else if((m=s.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+'+MRX+'(?:,?\\s*(\\d{4}))?','i')))){r=mkDate(MON[m[2].toLowerCase()],+m[1],m[3]);cut(m[0])}
  else if((m=s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))){r=mkDate(+m[1]-1,+m[2],m[3]);cut(m[0])}
  else if((m=s.match(/\b(\d+)\s*(d|days?|w|wks?|weeks?)\s+ago\b/i))){r=add(today(),-(+m[1])*(/^w/i.test(m[2])?7:1));cut(m[0])}
  else if((m=s.match(/\b(?:in\s+)?(\d+)\s*(d|days?|w|wks?|weeks?)\b/i))){r=add(today(),+m[1]*(/^w/i.test(m[2])?7:1));cut(m[0])}
  else if((m=s.match(/\b(today|tomorrow|tmrw|yesterday)\b/i))){r=add(today(),/^to?da/i.test(m[1])?0:/^y/i.test(m[1])?-1:1);cut(m[0])}
  s=s.replace(/\b(exp(ires?|iry)?|best before|bb|use by|until|by|on)\b[:.]?/gi,' ');return [r,s]}
function parseLine(line){let s=' '+String(line).replace(/^[\s\-•*·]+/,'')+' ';if(!s.trim())return null;
  let at='';if(/\bfreezer\b/i.test(s)){at='freezer';s=s.replace(/\b(in (the )?)?freezer\b/i,' ')}else if(/\bpantry\b/i.test(s)){at='pantry';s=s.replace(/\b(in (the )?)?pantry\b/i,' ')}else if(/\bfridge\b/i.test(s)){at='fridge';s=s.replace(/\b(in (the )?)?fridge\b/i,' ')}else if(/\bfrozen\b/i.test(s))at='freezer';
  const [exp,s2]=takeDate(s);s=s2;
  let q='';let qm=s.match(/\b(\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(kg|g|grams?|lbs?|pounds?|oz|ml|l|litres?|liters?|packs?|pk|dozen|ct|count|cans?|bags?|boxes?|bottles?|cartons?|pieces?|pcs|slices?|loaf|loaves|bunch(es)?|jars?|tubs?)?(?=\s|,|$)/i);
  if(qm){q=qm[0].trim();s=s.replace(qm[0],' ')}
  else if((qm=s.match(/\b(half|a|one) (pack|dozen|bag|box|loaf|carton)\b/i))){q=qm[0].trim();s=s.replace(qm[0],' ')}
  const n=cap(s.replace(/[,;|]+/g,' ').replace(/\s+-\s+/g,' ').replace(/\s+/g,' ').trim().replace(/^(of|and)\s+/i,''));if(!n)return null;
  const cat=guessCat(n);at=at||guessAt(cat,n);const it={id:nid(),n:n.slice(0,60),q:q.slice(0,30),exp,at,cat,added:today()};if(!it.exp){it.exp=guessExp(it);if(it.exp)it.est=1}return it}

/* ---------- views ---------- */
const dot=it=>{const s=state(it);return s==='past'?'past':s==='soon'?'soon':''};
function row(it,pl){const s=state(it),lab=dueLabel(it),late=pl&&pl.late.has(it.id);
  return `<button class="fdi" data-fd="edit" data-id="${esc(it.id)}"><i class="fdo ${dot(it)}${late&&s==='ok'?' plan':''}"></i><span class="grow fdn"><b>${esc(it.n)}</b>${it.q||it.open?`<span class="muted small">${esc(it.q)}${it.open&&isProt(it)&&it.at==='fridge'?(it.q?' · ':'')+'opened':''}</span>`:''}</span>${lab?`<span class="fdd ${s}">${esc(lab)}${it.est&&s==='ok'?'<small> guess</small>':''}</span>`:''}</button>`}
function vKitchen(){const al=alerts(),pl=plan(),by=a=>D.items.filter(it=>it.at===a).sort(byEff);
  const ym=today().slice(0,7),h=D.hist.filter(x=>x.d.slice(0,7)===ym),used=h.filter(x=>x.how==='used').length,tossed=h.filter(x=>x.how==='tossed').length;
  const n=D.items.length;
  const head=!n?'What\'s in your kitchen?':al.length?plural(al.length,'thing')+' to deal with':'Nothing going off soon';
  return `<section class="band ink"><div class="wrap">
  <h1>${head}</h1>
  <p class="muted2" style="margin:4px 0 0">${n?`${by('fridge').length} in the fridge · ${by('freezer').length} in the freezer · ${by('pantry').length} in the pantry`:'Add what you have with its date. You\'ll get a heads-up a day or two before it goes off, and meat comes first.'}</p>
  ${n?`<div class="stats"><div class="stat"><b>${pl.total%1?pl.total.toFixed(1):pl.total}</b><span>protein meals on hand</span></div><div class="stat"><b>${used}</b><span>used this month</span></div><div class="stat"><b class="${tossed?'dn':''}">${tossed}</b><span>tossed this month</span></div></div>`:''}
  <div class="row" style="margin-top:16px"><button class="wb" data-fd="new">Add food</button><button class="wg" data-fd="bulk">Add a list</button></div>
  </div></section>
  <section class="band"><div class="wrap list">
  ${al.length?`<div class="fdal">${al.map(a=>`<div class="fda ${a.s}"><div class="grow fdat" data-fd="edit" data-id="${esc(a.it.id)}"><b>${esc(a.it.n)}</b><span>${esc(a.t)}</span></div><div class="fdab">${a.s!=='past'&&a.it.at!=='freezer'&&freezable(a.it)?`<button class="chip on" data-fd="freeze" data-id="${esc(a.it.id)}">Freeze</button>`:''}${a.s==='past'?`<button class="chip" data-fd="toss" data-id="${esc(a.it.id)}">Toss</button>`:`<button class="chip" data-fd="used" data-id="${esc(a.it.id)}">Used</button>`}</div></div>`).join('')}</div>`:''}
  ${n?['fridge','freezer','pantry'].map(a=>{const l=by(a);return l.length?`<div class="card list"><h3>${{fridge:'Fridge',freezer:'Freezer',pantry:'Pantry'}[a]}</h3><div class="fdl">${l.map(it=>row(it,pl)).join('')}</div></div>`:''}).join(''):`<div class="empty"><p style="margin:0">After an Instacart order, tap <b>Add a list</b> and type one item per line, like<br><span class="muted">ground beef 454 g Jan 2</span></p></div>`}
  ${n?'<p class="muted small">Tap an item to change it, move it or mark it used.</p>':''}
  </div></section>`}

function vMeals(){const id=ideas(),top=id.slice(0,6),pl=plan(),fr=pl.prot.filter(it=>it.at==='fridge').sort(byEff),fz=pl.prot.filter(it=>it.at==='freezer');
  const days=pl.total/pl.pace;
  const ideaCard=(r,i)=>{const d=r.dish;return `<div class="fdm${i===0?' first':''}"><div class="row"><b class="grow">${esc(d.n)}</b><span class="fdtag${d.mine?' mine':''}">${d.mine?'Yours':'New idea'}</span></div>
    <div class="small">Uses ${r.got.map(it=>{const s=state(it),e=eff(it);return `<span class="${s==='soon'?'fdhot':''}">${esc(it.n.toLowerCase())}${s==='soon'&&e?' ('+when(dl(e))+')':it.at==='freezer'?' (freezer)':''}</span>`}).join(', ')}${r.miss.length?`<span class="muted"> · need ${r.miss.map(esc).join(', ')}</span>`:''}</div>
    ${d.how?`<div class="muted small">${esc(d.how)}</div>`:''}
    <div class="row"><button class="chip" data-fd="cooked" data-d="${esc(d.id||d.n)}">Cooked it</button></div></div>`};
  return `<section class="band ink"><div class="wrap">
  <p class="muted2" style="margin:0 0 4px">${top.length?'Cook next':'Meal ideas'}</p>
  <h1>${top.length?esc(top[0].dish.n):'Add food to get ideas'}</h1>
  <p class="muted2" style="margin:4px 0 0">${top.length?'Picked to use what goes off first.':'Ideas use your dishes plus a few simple new ones, matched to what you have.'}</p>
  </div></section>
  <section class="band"><div class="wrap list">
  ${top.length?`<div class="fdms">${top.map(ideaCard).join('')}</div>`:''}
  <div class="card list"><div class="row"><h3 class="grow">Want more ideas?</h3></div><div class="muted small">Opens Claude with your kitchen list and your usual dishes filled in.</div><div class="row"><button class="g" data-fd="ask">Ask Claude for meal ideas</button></div></div>
  <div class="card list"><h3>How long your protein lasts</h3>
   <div class="row small"><span class="grow">Home meals a day</span><span class="seg">${[1,2,3].map(n=>`<button data-fd="pace" data-n="${n}" aria-pressed="${pl.pace===n}">${n}</button>`).join('')}</span></div>
   ${pl.prot.length?`<div class="fdbig"><b>${days>=1?'About '+(Math.round(days*2)/2)+' '+(Math.round(days*2)/2===1?'day':'days'):'Less than a day'}</b><span class="muted small">${mealsTxt(pl.total)} at about ${D.portion} g each${fz.length?', counting the freezer':''}</span></div>
   <div class="fdl">${[...fr,...fz].map(it=>`<div class="fdr"><span class="grow">${esc(it.n)}${it.at==='freezer'?' <span class="muted small">freezer</span>':''}</span><span class="muted small">${mealsTxt(meals(it))}</span>${pl.late.has(it.id)?`<button class="chip on" data-fd="freeze" data-id="${esc(it.id)}">Freeze</button>`:''}</div>`).join('')}</div>
   ${pl.late.size?`<div class="warnb small">At ${plural(pl.pace,'meal')} a day you won't reach ${pl.late.size===1?'one pack':pl.late.size+' packs'} before the date. Freeze ${pl.late.size===1?'it':'them'} now and move one to the fridge the night before.</div>`:''}`:`<div class="muted small">Add meat or fish in Kitchen and this shows how many days it covers, and what to freeze so nothing goes off.</div>`}
   <div class="row small"><span class="grow muted">Meat per meal</span><input class="fdsm" data-ff="portion" inputmode="numeric" value="${esc(D.portion)}" aria-label="Grams of meat per meal"><span class="muted">g</span></div>
  </div>
  <div class="card list"><div class="row"><h3 class="grow">Your usual dishes</h3><button class="g" data-fd="dish">Add</button></div>
   <div class="fdl">${D.dishes.map(d=>`<button class="fdi" data-fd="dish" data-id="${esc(d.id)}"><span class="grow fdn"><b>${esc(d.n)}</b><span class="muted small">${esc((d.ing||[]).join(', '))}</span></span><span class="muted">›</span></button>`).join('')||'<p class="muted small">Add the dishes you make, with what goes in them.</p>'}</div></div>
  <details class="card fdhow"><summary><h3>Rice cooker in 5 steps</h3></summary><ol class="small">
   <li>Use the cup that came with it. One cup of dry rice makes about 2 bowls.</li>
   <li>Rinse the rice in the pot 2 or 3 times, until the water is mostly clear.</li>
   <li>Add water to the line that matches your number of cups. No lines? About 1¼ cups water per cup of white rice, 1¾ for brown.</li>
   <li>Close the lid and press Cook (or White or Brown). Leave it alone.</li>
   <li>When it clicks to Warm, wait 10 minutes, then fluff with a spoon.</li></ol>
   <p class="muted small" style="margin:0">Put leftover rice in the fridge within an hour and eat it within 3 days. It makes the best fried rice.</p></details>
  </div></section>`}

/* ---------- dialogs (shares the app's one dialog) ---------- */
const $d=()=>document.getElementById('dlg'),$i=()=>document.getElementById('dlgin');
function open(html,onclick,oninput){const i=$i();i.innerHTML=html;i.onclick=onclick;i.oninput=oninput||null;const g=$d();try{if(!g.open)g.showModal()}catch(e){g.setAttribute('open','')}}
function close(){const g=$d();try{g.close()}catch(e){g.removeAttribute('open')}const i=$i();i.onclick=null;i.oninput=null}
const v=id=>{const e=document.getElementById(id);return e?e.value.trim():''};
const seg=(name,opts,cur)=>`<div class="seg fdseg" data-seg="${name}">${opts.map(([k,l])=>`<button type="button" data-sv="${k}" aria-pressed="${k===cur}">${l}</button>`).join('')}</div>`;
const segVal=name=>{const b=$i().querySelector(`[data-seg="${name}"] [aria-pressed=true]`);return b?b.dataset.sv:''};
function segClick(e){const b=e.target.closest('[data-sv]');if(!b)return false;b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));return true}
const PLACES=[['fridge','Fridge'],['freezer','Freezer'],['pantry','Pantry']];

function itemDlg(it){const isNew=!it;it=it||{n:'',q:'',exp:'',at:'fridge',cat:''};
  open(`<h2>${isNew?'Add food':esc(it.n)}</h2><div class="list">
  <label class="f">What it is<input id="fdn" value="${esc(it.n)}" placeholder="Ground beef" autocomplete="off"></label>
  <div class="two"><label class="f">How much<input id="fdq" value="${esc(it.q)}" placeholder="454 g, 12, 1 bag"></label><label class="f">Use by<input id="fde" type="date" value="${esc(it.exp)}"></label></div>
  <div class="chips">${[['2','2 days'],['5','5 days'],['7','1 week'],['14','2 weeks']].map(([d,l])=>`<button type="button" class="chip" data-x="d" data-n="${d}">${l}</button>`).join('')}<button type="button" class="chip" data-x="nod">No date</button></div>
  ${seg('at',PLACES,it.at)}
  ${isNew?'':`<label class="f">Kind<select id="fdc">${CATS.map(([k,l])=>`<option value="${k}"${k===it.cat?' selected':''}>${l}</option>`).join('')}</select></label>
  ${isProt(it)?`<label class="f">Meals it makes<input id="fdm" inputmode="decimal" value="${it.m>0?esc(it.m):''}" placeholder="${mealsTxt(meals(Object.assign({},it,{m:0})))} at ${D.portion} g"></label>`:''}`}
  <div class="muted small">${isNew?'Leave the date empty and raw meat gets 2 days, leftovers 3, fruit and veg 5. Use the package date when you have it.':it.est?'The date is a guess. Put the package date if you have it.':''}</div>
  </div>
  <div class="row"><button class="p grow" data-x="save">${isNew?'Add':'Save'}</button>${isNew?'':`${it.at==='freezer'?'<button class="g" data-x="thaw">Move to fridge</button>':freezable(it)?'<button class="g" data-x="freeze">Freeze</button>':''}`}<button class="t" data-x="close">Cancel</button></div>
  ${isNew?'':`<div class="row"><button class="g grow" data-x="used">Used it up</button><button class="g grow d" data-x="toss">Tossed it</button></div>`}`,
  e=>{if(segClick(e))return;const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;
    if(x==='close'){close();return}
    if(x==='d'){document.getElementById('fde').value=add(today(),+b.dataset.n);return}
    if(x==='nod'){document.getElementById('fde').value='';return}
    if(x==='used'||x==='toss'){close();finish(it,x==='used'?'used':'tossed');return}
    if(x==='freeze'){close();freeze(it);return}
    if(x==='thaw'){close();thaw(it);return}
    if(x==='save'){const n=v('fdn');if(!n){H.toast('Type what it is.');return}
      const nu={n:cap(n).slice(0,60),q:v('fdq').slice(0,30),exp:v('fde'),at:segVal('at')||'fridge'};
      if(isNew){const cat=guessCat(nu.n);const ni=Object.assign({id:nid(),cat,added:today()},nu);if(!ni.exp){ni.exp=guessExp(ni);if(ni.exp)ni.est=1}D.items.push(ni);save();close();H.render();H.toast(ni.n+' added'+(ni.est?', with a guessed date':'')+'.');return}
      if(nu.exp!==it.exp)delete it.est;if(nu.at!==it.at&&nu.at!=='fridge')delete it.open;Object.assign(it,nu);const c=v('fdc');if(c)it.cat=c;
      const m=parseFloat(v('fdm').replace(',','.'));if(m>0)it.m=m;else delete it.m;save();close();H.render();H.toast('Saved.')}});
  if(isNew)setTimeout(()=>{const f=document.getElementById('fdn');f&&f.focus()},60)}

function bulkDlg(){open(`<h2>Add a list</h2><div class="list">
  <div class="muted small">One item per line. Put the amount and the date if you have them. Add "freezer" or "pantry" if it's not in the fridge.</div>
  <textarea id="fdb" rows="7" placeholder="ground beef 454 g Jan 2&#10;eggs 12 Jan 10&#10;sweet potatoes 3&#10;ground turkey 454 g freezer&#10;protein pasta pantry"></textarea>
  <div id="fdbp" class="fdl small"></div></div>
  <div class="row"><button class="p grow" data-x="add">Add</button><button class="t" data-x="close">Cancel</button></div>`,
  e=>{const b=e.target.closest('[data-x]');if(!b)return;if(b.dataset.x==='close'){close();return}
    const its=String(document.getElementById('fdb').value).split(/\n/).map(parseLine).filter(Boolean);if(!its.length){H.toast('Type at least one item.');return}
    D.items.push(...its);save();close();H.render();H.toast(plural(its.length,'item')+' added. Tap any to fix it.')},
  ()=>{const its=String(document.getElementById('fdb').value).split(/\n/).map(parseLine).filter(Boolean);
    document.getElementById('fdbp').innerHTML=its.length?its.map(it=>`<div class="fdr"><span class="grow"><b>${esc(it.n)}</b>${it.q?' <span class="muted">'+esc(it.q)+'</span>':''}</span><span class="muted">${{fridge:'Fridge',freezer:'Freezer',pantry:'Pantry'}[it.at]}${it.exp?' · '+short(it.exp)+(it.est?' (guess)':''):''}</span></div>`).join(''):''});
  setTimeout(()=>{const f=document.getElementById('fdb');f&&f.focus()},60)}

function dishDlg(d){const isNew=!d;d=d||{n:'',ing:[],how:''};
  open(`<h2>${isNew?'Add a dish':'Edit dish'}</h2><div class="list">
  <label class="f">Name<input id="fdsn" value="${esc(d.n)}" placeholder="Chicken and rice"></label>
  <label class="f">What goes in it, with commas<input id="fdsi" value="${esc((d.ing||[]).join(', '))}" placeholder="ground meat, sweet potato"></label>
  <label class="f">How you make it (optional)<textarea id="fdsh" rows="3">${esc(d.how||'')}</textarea></label>
  <div class="two"><label class="f">Calories a serving<input id="fdsk" inputmode="numeric" value="${d.k>0?esc(d.k):''}" placeholder="optional"></label><label class="f">Protein g<input id="fdsp" inputmode="decimal" value="${d.p>0?esc(d.p):''}" placeholder="optional"></label></div>
  <div class="muted small">With calories here, Cooked it can add the meal to your calories log.</div></div>
  <div class="row"><button class="p grow" data-x="save">Save</button>${isNew?'':'<button class="g d" data-x="rm">Remove</button>'}<button class="t" data-x="close">Cancel</button></div>`,
  e=>{const b=e.target.closest('[data-x]');if(!b)return;const x=b.dataset.x;if(x==='close'){close();return}
    if(x==='rm'){const i=D.dishes.indexOf(d);if(i>=0){D.dishes.splice(i,1);save();close();H.render();H.toast(d.n+' removed.',()=>{D.dishes.splice(i,0,d);save();H.render()})}return}
    const n=v('fdsn'),ing=v('fdsi').split(/[,;\n]/).map(s=>s.trim().toLowerCase()).filter(Boolean);if(!n){H.toast('Give the dish a name.');return}if(!ing.length){H.toast('Add at least one thing that goes in it.');return}
    const k=parseInt(v('fdsk')),p=parseFloat(v('fdsp').replace(',','.'));
    Object.assign(d,{n:cap(n).slice(0,60),ing,how:v('fdsh').slice(0,400),k:k>0?k:undefined,p:p>0?p:undefined});
    if(isNew){d.id=nid();d.mine=1;D.dishes.push(d)}save();close();H.render();H.toast(isNew?n+' added.':'Saved.')})}

function cookedDlg(key){const d=D.dishes.find(x=>x.id===key)||IDEAS.find(x=>x.n===key);if(!d)return;const r=score(d);
  const def=it=>{if(isProt(it)&&grams(it.q)>D.portion*1.3)return 'some';if(it.at==='pantry'||it.at==='freezer'&&!isProt(it)||!isProt(it)&&count(it.q)>1)return 'some';return 'all'};
  open(`<h2>Cooked: ${esc(d.n)}</h2><div class="list">
  ${r.got.length?`<div class="muted small">What's left of each?</div>${r.got.map(it=>`<div class="fdck"><div><b>${esc(it.n)}</b>${it.q?` <span class="muted small">${esc(it.q)}</span>`:''}</div>${seg('c'+it.id,[['all','All used'],['some','Some left'],['none','Not used']],def(it))}</div>`).join('')}`:''}
  ${d.k>0&&H.logFood?`<label class="row small"><input type="checkbox" id="fdlog" checked style="width:auto"> Add to today's calories: ${d.k} kcal${d.p?', '+d.p+' g protein':''}</label>`:''}
  </div><div class="row"><button class="p grow" data-x="ok">Done</button><button class="t" data-x="close">Cancel</button></div>`,
  e=>{if(segClick(e))return;const b=e.target.closest('[data-x]');if(!b)return;if(b.dataset.x==='close'){close();return}
    const msgs=[];
    for(const it of r.got){const c=segVal('c'+it.id);
      if(c==='all'){D.items.splice(D.items.indexOf(it),1);hist(it,'used')}
      else if(c==='some'&&isProt(it)&&it.at!=='pantry'){const g=grams(it.q);if(g){it.q=Math.max(0,Math.round(g-D.portion))+' g';delete it.m}else if(it.m>1)it.m=it.m-1;if(it.at==='fridge'){it.open=today();msgs.push(it.n+' left: cook it tomorrow or freeze it today.')}}
      else if(c==='some'&&!isProt(it)&&count(it.q)>1){const n=count(it.q);it.q=String(it.q).replace(/^\s*\d+(\.\d+)?/,String(n-1))}}
    const lg=document.getElementById('fdlog');if(lg&&lg.checked&&H.logFood)H.logFood(d.n,d.k,d.p||0);
    save();close();H.render();H.toast(msgs[0]||'Nice. Logged.')})}

/* ---------- actions ---------- */
function hist(it,how){D.hist.push({d:today(),n:it.n,how});if(D.hist.length>300)D.hist=D.hist.slice(-300)}
function finish(it,how){const i=D.items.indexOf(it);if(i<0)return;D.items.splice(i,1);hist(it,how);save();H.render();
  H.toast(it.n+(how==='used'?' used up.':' tossed.'),()=>{D.items.splice(Math.min(i,D.items.length),0,it);D.hist.pop();save();H.render()})}
function freeze(it){const old=Object.assign({},it);it.at='freezer';it.fz=today();it.exp=add(today(),isProt(it)?90:60);delete it.open;delete it.est;save();H.render();
  H.toast(it.n+' is in the freezer. Move it to the fridge the night before you cook it.',()=>{for(const k of Object.keys(it))delete it[k];Object.assign(it,old);save();H.render()})}
function thaw(it){const old=Object.assign({},it);it.at='fridge';it.exp=add(today(),isProt(it)?2:it.cat==='cooked'?3:4);delete it.fz;delete it.est;save();H.render();
  H.toast(it.n+' moved to the fridge. Cook it by '+when(dl(it.exp))+'.',()=>{for(const k of Object.keys(it))delete it[k];Object.assign(it,old);save();H.render()})}
function askClaude(){const list=D.items.slice().sort(byEff).map(it=>{const e=eff(it);return '- '+it.n+(it.q?' ('+it.q+')':'')+', '+it.at+(e?', use by '+e+' ('+when(dl(e))+')':'')}).join('\n')||'- (nothing logged yet)';
  const prompt='Help me plan easy, simple meals so I stop ordering out and stop wasting food. Today is '+today()+'.\n\nWhat I have:\n'+list+'\n\nDishes I usually make:\n'+D.dishes.map(d=>'- '+d.n+': '+(d.ing||[]).join(', ')).join('\n')+'\n\nI eat about '+D.portion+' g of meat per meal and cook about '+plural(D.pace,'meal')+' a day at home. Give me 3 to 5 meals for the next few days that use what goes off first, with short steps, a couple of new ideas beyond my usual dishes, and tell me what to freeze now. Keep it simple.';
  try{navigator.clipboard&&navigator.clipboard.writeText(prompt).catch(()=>{})}catch(e){}
  window.open('https://claude.ai/new?q='+encodeURIComponent(prompt),'_blank','noopener');H.toast('Opening Claude. Your list is copied too, in case it doesn\'t fill in.')}

document.addEventListener('click',e=>{const b=e.target.closest('[data-fd]');if(!b)return;const k=b.dataset.fd,it=b.dataset.id&&D.items.find(x=>x.id===b.dataset.id);
  if(k==='new')itemDlg(null);else if(k==='bulk')bulkDlg();else if(k==='edit'&&it)itemDlg(it);
  else if(k==='freeze'&&it)freeze(it);else if(k==='used'&&it)finish(it,'used');else if(k==='toss'&&it)finish(it,'tossed');
  else if(k==='dish')dishDlg(b.dataset.id?D.dishes.find(x=>x.id===b.dataset.id):null);
  else if(k==='cooked')cookedDlg(b.dataset.d);else if(k==='ask')askClaude();
  else if(k==='pace'){D.pace=+b.dataset.n||2;save();H.render()}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.ff==='portion'){const n=parseInt(t.value);if(!(n>=50&&n<=1000)){t.value=D.portion;H.toast('Pick a number from 50 to 1000 g.');return}D.portion=n;save();H.render()}});
let lastDay=today();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&today()!==lastDay){lastDay=today();if(/^#(food-|home)/.test(String(location.hash))||!location.hash)H.render()}});

window.Food={
  attach(h){H=Object.assign(H,h||{})},
  sub(v){return [['food-home','Kitchen'],['food-meals','Meals'],['food-cal','Calories']].map(([k,l])=>[k,l,k===v])},
  html(v){try{if(v==='food-cal')return H.cal?H.cal():'<section class="band"><p>Calories did not load.</p></section>';return v==='food-meals'?vMeals():vKitchen()}catch(err){console.error(err);return '<section class="band"><p>Food hit a problem showing this page. Close and reopen the app.</p></section>'}},
  // a strip at the top of Home when something needs cooking, freezing or tossing
  homeAlert(){try{const al=alerts().filter(a=>a.s!=='ok');if(!al.length)return '';
    return `<section class="band fdhome"><div class="wrap"><button class="fdhb" data-go="food-home"><div class="row"><b class="grow">${al.some(a=>isProt(a.it)&&a.it.at==='fridge')?'Cook or freeze soon':'Use soon'}</b><span aria-hidden="true">›</span></div>${al.slice(0,3).map(a=>`<div class="fdhl ${a.s}"><i></i><span><b>${esc(a.it.n)}</b> · ${esc(a.t)}</span></div>`).join('')}${al.length>3?`<div class="muted small">and ${al.length-3} more</div>`:''}</button></div></section>`}catch(e){return ''}},
  tile(){const al=alerts().length,n=D.items.length;return `<button class="tile live" data-go="food-home"><span class="small">${!n?'Add what you have':al?plural(al,'thing')+' to use soon':n+' items, all fresh'}</span><h3>Food</h3></button>`},
  exportData(){return {v:1,items:D.items,dishes:D.dishes,hist:D.hist,pace:D.pace,portion:D.portion,seeded:true}},
  importData(o){if(!o||typeof o!=='object')return;D=Object.assign(DEF(),o,{seeded:true});fix();save()},
  _t:{parseLine,guessCat,alerts,plan,ideas,meals,grams,state,eff,D:()=>D,reset(){D=DEF();fix();seed()}}
};
})();
