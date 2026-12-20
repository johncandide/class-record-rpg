const files=["./", "franuka_08.png", "icon.png", "index.html", "pixelify_sans.ttf", "franuka_02.png", "franuka_03.png", "franuka_01.png", "manifest.webmanifest", "franuka_04.png", "franuka_05.png", "app.js","drive.js", "sw.js", "franuka_07.png", "franuka_06.png"]
const key='crpg-shell-20'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(key).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}
