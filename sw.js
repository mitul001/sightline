const cacheName='sightline-2'
const assets=['./','./index.html','./app.js?v=2','./vision.js?v=2','./style.css?v=2','./icons.js','./icon.png','./icon.svg','./peak.jpg','./app.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('sightline-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||!assets.some(x=>new URL(x,self.registration.scope).href===u.href))return
 e.respondWith((async()=>{
   const cached=await (await caches.open(cacheName)).match(e.request)
   if(e.request.mode==='navigate'){
     try{return await fetch(e.request)}catch{if(cached)return cached}
   }
   return cached||fetch(e.request)
 })())
})
