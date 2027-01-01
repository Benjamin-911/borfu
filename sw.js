const C='borfu-v28',F=['./','index.html','styles.css','app.js','audio.js','vendor/supabase.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(caches.match(r,{ignoreSearch:true}).then(c=>{
  if(c)return c;
  return fetch(r).then(n=>{
    if(n.ok&&n.type==='basic'){const k=n.clone();caches.open(C).then(x=>x.put(r,k))}
    return n;
  }).catch(()=>r.mode==='navigate'?caches.match('index.html'):Response.error());
}))});
