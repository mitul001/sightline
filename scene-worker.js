// Model loading and inference stay off the camera UI thread.
importScripts('./landscape.js?v=5.1')
const cdn='https://cdn.jsdelivr.net/npm/'
const wasm=cdn+'@tensorflow/tfjs-backend-wasm@4.22.0/dist/'
const hub='https://tfhub.dev/tensorflow/tfjs-model/deeplab/ade20k/1/quantized/1/1/'
const aestheticURL='https://raw.githubusercontent.com/idealo/image-quality-assessment/dceaf7c2d218bc6e80b21d6e147e3b56a21b7f31/models/MobileNet/weights_mobilenet_aesthetic_0.07.hdf5'

async function bytes(url,digest){
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),60000)
 try{
 const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal})
 if(!response.ok)throw Error('Model download failed '+response.status)
 const data=await response.arrayBuffer()
 if(btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',data))))!==digest)throw Error('Model file mismatch')
 return data
 }finally{clearTimeout(timeout)}
}
async function setup(){
 importScripts(cdn+'@tensorflow/tfjs@4.22.0/dist/tf.min.js')
 try{
   importScripts(wasm+'tf-backend-wasm.min.js')
   tf.wasm.setWasmPaths(wasm)
   if(!await tf.setBackend('wasm'))throw Error('WASM unavailable')
 }catch{await tf.setBackend('cpu')}
 await tf.ready()
}
async function segmenter(){
 const [json,weightData]=await Promise.all([
   bytes(hub+'model.json?tfjs-format=file','MnQMg+1nRkV2LQ1mTuhMSFS5boDxa6aoAgLTrxdr9OE='),
   bytes(hub+'group1-shard1of1?tfjs-format=file','gvYmZeAc8NlOXfFy1L0e+23c3bqpu0D6xzueVdHn4ZI=')
 ])
 const graph=JSON.parse(new TextDecoder().decode(json))
 return tf.loadGraphModel(tf.io.fromMemory({modelTopology:graph.modelTopology,weightSpecs:graph.weightsManifest[0].weights,weightData}))
}
function send(status){postMessage({status})}
self.onmessage=async({data:input})=>{
 const {pixels,w,h,format,rule}=input
 try{
   send('Loading the local models…')
   await setup()
   const load=Promise.allSettled([segmenter(),bytes(aestheticURL,'5WOtkbPUdBDkX3I48Hq49qvRvQxLGKSwr5xoGiGpHLI=')])
   const [semantic,beauty]=await load
   const net=semantic.value,nima=beauty.value
   if(!net)console.warn('Segmentation unavailable',semantic.reason)
   if(!nima)console.warn('Aesthetic model unavailable',beauty.reason)
   let mask=null
   if(net){
     send('Mapping the scene…')
     try{
       mask=tf.tidy(()=>{
         const img=tf.tensor3d(pixels,[h,w,4],'int32').slice([0,0,0],[h,w,3]).expandDims()
         const output=net.execute(img)
         if(output.size!==w*h)throw Error('Unexpected segmentation dimensions')
         return Uint8Array.from(output.dataSync())
       })
     }catch(e){console.warn('Segmentation failed',e)}
   }
   net?.dispose()
   if(!mask&&!nima)throw Error('Both models unavailable')
   const report=mask?summarize(mask,w,h,pixels):{name:'Whole scene',tip:'Compare the entire view across three crops.',boundary:null,stand:null,sky:0,regions:[]}
   const options=scenePlans(mask||new Uint8Array(w*h),w,h,format,report,rule,input.aspect)
   if(nima){
     try{
       for(const option of options){
         send('Scoring crop '+(option.index+1)+' of 3…')
         option.score=nimaScore(tf,nima,pixels,w,h,option.rect)
       }
     }catch(e){console.warn('NIMA scoring failed',e);options.forEach(o=>delete o.score)}
   }
   if(!mask&&options[0].score==null)throw Error('No model result')
   postMessage({report,mask,w,h,options,pick:rankFrames(options)})
 }catch(e){console.warn('Scene scan failed',e);postMessage({failed:true})}
}
