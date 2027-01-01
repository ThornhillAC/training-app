/* Serves the whole app from the iPad, so it opens with no internet. */
const V='training-log-e9c4fad60f',FILES=["./", "fonts/b400.woff2", "fonts/b500.woff2", "fonts/b600.woff2", "fonts/b700.woff2", "fonts/c600.woff2", "fonts/c700.woff2", "garmin-script.js", "icon-180.png", "icon-192.png", "icon-512.png", "local.js", "manifest.webmanifest", "plan.js"];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('training-log-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})||fetch(e.request)))});
