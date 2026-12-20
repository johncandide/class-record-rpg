const files=["./", "franuka_08.png", "icon.png", "index.html", "pixelify_sans.ttf", "franuka_02.png", "franuka_03.png", "franuka_01.png", "manifest.webmanifest", "franuka_04.png", "franuka_05.png", "app.js","drive.js", "sw.js", "franuka_07.png", "franuka_06.png"]
const key='crpg-shell-21'
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(key).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}

// Keep short-lived grants only in the running worker. A tab holds a random lookup key.
const sessions=new Map()
self.addEventListener('message',event=>{
 const msg=event.data,source=event.source
 if(!source||!source.url.startsWith(self.registration.scope)||!msg||!/^[-a-f0-9]{36}$/.test(msg.slot))return
 for(const [k,v] of sessions)if(!(v.expiry>Date.now()+15000))sessions.delete(k)
 if(msg.op==='remember'&&msg.grant?.expiry>Date.now()+15000)sessions.set(msg.slot,msg.grant)
 if(msg.op==='forget')sessions.delete(msg.slot)
 if(msg.op==='resume')event.ports[0]?.postMessage(sessions.get(msg.slot)||null)
})
