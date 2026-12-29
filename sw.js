const cacheName='sightline-6'
const assets=['./','./index.html','./landscape.js?v=6','./scene-worker.js?v=6','./anchor.js?v=6','./app.js?v=6','./vision.js?v=6','./style.css?v=6','./scout.js?v=6','./icons.js?v=6','./icon.png','./icon.svg','./peak.jpg','./palm.jpg','./app.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('sightline-')&&k!==cacheName&&!k.startsWith('sightline-model-'))await caches.delete(k)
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
// The optional model is never part of the initial install.
self.addEventListener('fetch',e=>{
 const url=e.request.url
 if(e.request.method!=='GET'||!['https://tfhub.dev/tensorflow/tfjs-model/deeplab/ade20k/1/quantized/1/1/','https://raw.githubusercontent.com/idealo/image-quality-assessment/dceaf7c2d218bc6e80b21d6e147e3b56a21b7f31/models/MobileNet/weights_mobilenet_aesthetic_0.07.hdf5','https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/','https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/','https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@4.22.0/dist/','https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/'].some(prefix=>url.startsWith(prefix)))return
 e.respondWith((async()=>{
   const cache=await caches.open('sightline-model-ssd-1')
   const saved=await cache.match(e.request)
   if(saved)return saved
   const response=await fetch(e.request)
   if(response.ok||response.type==='opaque')await cache.put(e.request,response.clone()).catch(()=>{})
   return response
 })())
})
