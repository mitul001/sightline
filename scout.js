// Pinned libraries run only after AI frame is tapped. No images are transmitted.
const cdn='https://cdn.jsdelivr.net/npm/'
const wasmBase=cdn+'@tensorflow/tfjs-backend-wasm@4.22.0/dist/'
const libraries=new Map()
function loadScript(url,digest){
 if(!libraries.has(url))libraries.set(url,new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.crossOrigin='anonymous';script.integrity='sha384-'+digest;script.src=url
   script.onload=resolve
   script.onerror=()=>{libraries.delete(url);script.remove();reject(Error('Library unavailable'))}
   document.head.append(script)
 }))
 return libraries.get(url)
}
let detectorJob
function getDetector(){
 if(!detectorJob)detectorJob=(async()=>{
   await loadScript(cdn+'@tensorflow/tfjs@4.22.0/dist/tf.min.js','vE8hbVJ4lezako5rlvE7bY0BVzWlFhZncPlckrqNwcUQpVtgbENTgZ8TBbnPjZre')
   const tf=window.tf
   const modelCode=loadScript(cdn+'@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js','7qLdgfEQyO9ZQi9ArRHigK+IBto4XPk468jAqc+fnsXaZIcMAhQeLwzggRK7aESl')
   const engine=(async()=>{
     try{
       await loadScript(wasmBase+'tf-backend-wasm.min.js','8zJmraBl5B7v26aoZux6x4HhlWKyW2wD1RVC4LUkQxHS99ATPEvmsTL6D44t0Acv')
       tf.wasm.setWasmPaths(wasmBase)
       if(await tf.setBackend('wasm'))return
     }catch{}
     await tf.setBackend('cpu')
   })()
   await Promise.all([modelCode,engine])
   await tf.ready()
   return window.cocoSsd.load({base:'lite_mobilenet_v2'})
 })().catch(e=>{detectorJob=null;throw e})
 return detectorJob
}
function normalizeDetections(result,w,h){
 return result.filter(d=>d.bbox&&d.class&&d.score>=.38).map(d=>{
   const [l,t,bw,bh]=d.bbox,label=d.class
   const x=clamp(l/w),y=clamp(t/h)
   const width=clamp(bw/w,0,1-x),height=clamp(bh/h,0,1-y)
   const p={x:x+width*.5,y:y+height*(label==='person' ? .39 : .5)}
   return {p,bounds:{x,y,width,height},label,confidence:d.score,
     priority:d.score+.65*Math.sqrt(width*height)-.2*Math.hypot(p.x-.5,p.y-.5)+(label==='person' ? .09 : 0)}
 }).sort((a,b)=>b.priority-a.priority)
}
// Vote for coherent lines across several columns. Ignore weak and short edges.
function sceneLines(d,w,h){
 const light=new Float32Array(w*h)
 for(let i=0;i<light.length;i++)light[i]=.21*d[i*4]+.72*d[i*4+1]+.07*d[i*4+2]
 let level=null,diagonal=null
 for(let angle=-60;angle<=60;angle+=Math.abs(angle)>12?4:1){
   const slope=Math.tan(angle*Math.PI/180)
   for(let mid=3;mid<h-3;mid+=2){
     let support=0,energy=0,left=w,right=0,sign=0,chain=0,longest=0
     for(let x=2;x<w-2;x+=2){
       const y=Math.round(mid+(x-w*.5)*slope)
       if(y<2||y>=h-2){chain=0;continue}
       const i=y*w+x
       const delta=Math.abs(light[i+w]-light[i-w])
       if(delta<21||delta<.48*Math.abs(light[i+1]-light[i-1])){chain=0;continue}
       sign+=Math.sign(light[i+w]-light[i-w])
       longest=Math.max(longest,++chain)
       support++;energy+=Math.min(delta,85);left=Math.min(left,x);right=x
     }
     const span=(right-left)/w,rate=2*support/w
     if(span<.52||rate<.32||longest<Math.max(6,w*.07)||Math.abs(sign)<.67*support)continue
     if(Math.abs(angle)<=12&&(rate<.54||span<.74||mid/h<.12||mid/h>.88))continue
     const score=energy*rate*span
     const candidate={angle,y:mid/h,score}
     if(Math.abs(angle)<=12&&score>(level?.score||0))level=candidate
     if(Math.abs(angle)>=22&&score>(diagonal?.score||0))diagonal=candidate
   }
 }
 return {level,diagonal}
}
// Evaluate crop positions against the whole bounding box, alignment, and edge activity.
function planFrames(raw,aspect,format,subject,rule){
 const [data,w,h]=raw,p=subject.p,b=subject.bounds
 const maxW=Math.min(1,format/aspect),maxH=Math.min(1,aspect/format)
 const target=targetFor(p,rule)
 const minSize=b?Math.max(b.width/maxW,b.height/maxH)*1.14:0
 const sizes=[1,Math.min(.97,Math.max(.85,minSize)),Math.min(.94,Math.max(.63,minSize*.95))]
 const edges=new Float32Array(w*h)
 for(let i=w+1;i<w*h;i++){
   const k=i*4
   edges[i]=(Math.abs(data[k+1]-data[k-3])+Math.abs(data[k+1]-data[k-4*w+1]))/255
 }
 const proposals=sizes.map((s,index)=>{
   const width=maxW*s,height=maxH*s
   let best=null
   const candidates=(size,pos,ideal)=>{
     const m=1-size
     const a=clamp(pos-size*ideal,0,m)
     return [a,clamp(pos-size*.5,0,m),...Array.from({length:13},(_,i)=>m*i/12)]
   }
   for(const x of candidates(width,p.x,target.x))for(const y of candidates(height,p.y,target.y)){
     const rect={x,y,width,height},q=project(p,rect)
     const dist=Math.hypot(q.x-target.x,q.y-target.y)
     const margin=Math.min(q.x,1-q.x,q.y,1-q.y)
     let penalty=dist*2.8+Math.max(0,.16-margin)*10
     if(b){
       const gaps=[(b.x-x)/width,(b.y-y)/height,(x+width-b.x-b.width)/width,(y+height-b.y-b.height)/height]
       for(const gap of gaps)penalty+=Math.max(0,-gap)*32+Math.max(0,.08-gap)*5
     }
     let noise=0
     for(let i=0;i<24;i++){
       const at=(u,v)=>edges[Math.min(w-1,Math.floor((x+u*width)*w))+Math.min(h-1,Math.floor((y+v*height)*h))*w]
       noise+=at(i/24,.02)+at(i/24,.98)+at(.02,i/24)+at(.98,i/24)
     }
     penalty+=noise/96*.65
     if(!best||penalty<best.penalty)best={rect,penalty,index}
   }
   return best
 })
 const pick=proposals.reduce((a,b)=>a.penalty+[.18,0,.22][a.index]<=b.penalty+[.18,0,.22][b.index]?a:b)
 return {proposals,pick:pick.index,target}
}
