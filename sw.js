// Offline support. Pages load fresh from the network when online, so updates show on reopen,
// and fall back to the cached copy when offline.
const CACHE='life-v40';
const SHELL=['./','./index.html','./manifest.webmanifest','./invest.js','./invest.css','./ptr.js','./theme.css','./gym.css','./night.css','./habits.js','./habits.css','./food.js','./food.css','./icons/icon-192.png','./icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const url=new URL(r.url);const same=url.origin===location.origin;
  if(!same&&!url.hostname.includes('fonts.g'))return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    try{const res=await fetch(r,{cache:'no-cache'});if(res&&res.ok)c.put(r,res.clone());return res}
    catch(err){const hit=await c.match(r,{ignoreSearch:true})||(r.mode==='navigate'?await c.match('./index.html'):null);if(hit)return hit;throw err}
  }));
});
