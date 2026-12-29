// Byte ranges for the 27 convolution blocks in the pinned Keras HDF5 weight file.
const blocks=[[0,2,[3,3,3,32],12224,18488,18616,18360,18232],
 [1,1,[3,3,32,1],18744,20152,28720,20024,19896],
 [0,1,[1,1,32,64],34400,29360,29616,29104,28848],
 [1,2,[3,3,64,1],50640,30384,56328,30128,29872],
 [0,1,[1,1,64,128],61680,57608,97832,57096,56584],
 [1,1,[3,3,128,1],104352,99368,112776,98856,98344],
 [0,1,[1,1,128,128],118376,114312,187296,113800,113288],
 [1,2,[3,3,128,1],193488,188832,201808,188320,187808],
 [0,1,[1,1,128,256],207160,342424,345496,341400,202320],
 [1,1,[3,3,256,1],350192,363272,366344,362248,346520],
 [0,1,[1,1,256,256],370528,636536,639608,635512,367368],
 [1,2,[3,3,256,1],644640,657720,660792,656696,640632],
 [0,1,[1,1,256,512],665448,1198368,1200416,1196320,1192224],
 [1,1,[3,3,512,1],1205736,1232880,1234928,1230832,1226736],
 [0,1,[1,1,512,512],1239440,2296688,2298736,2294640,2290544],
 [1,1,[3,3,512,1],2304056,2331528,2333576,2329480,2325384],
 [0,1,[1,1,512,512],2337760,3395336,3397384,3393288,3389192],
 [1,1,[3,3,512,1],3402376,3429520,3431568,3427472,3423376],
 [0,1,[1,1,512,512],3436048,4493336,4495384,4491288,4487192],
 [1,1,[3,3,512,1],4500704,4527856,4529904,4525808,4521712],
 [0,1,[1,1,512,512],4534088,5591344,5593392,5589296,5585200],
 [1,1,[3,3,512,1],5598712,5626192,5628240,5624144,5620048],
 [0,1,[1,1,512,512],5632424,6689680,6691728,6687632,6683536],
 [1,2,[3,3,512,1],6696720,6723872,6725920,6721824,6717728],
 [0,1,[1,1,512,1024],6730728,8842296,8846392,8838200,8832056],
 [1,1,[3,3,1024,1],8853600,8903280,8907376,8899184,8893040],
 [0,1,[1,1,1024,1024],8913608,13121016,13125112,13116920,13110776]]
const regionNames='background|wall|building|sky|floor|tree|ceiling|road|bed|windowpane|grass|cabinet|sidewalk|person|earth|door|table|mountain|plant|curtain|chair|car|water|painting|sofa|shelf|house|sea|mirror|rug|field|armchair|seat|fence|desk|rock|wardrobe|lamp|bathtub|railing|cushion|base|box|column|signboard|chest|counter|sand|sink|skyscraper|fireplace|refrigerator|grandstand|path|stairs|runway|case|pool|pillow|screen|stairway|river|bridge|bookcase|blind|coffee|toilet|flower|book|hill|bench|countertop|stove|palm|kitchen|computer|swivel|boat|bar|arcade|hovel|bus|towel|light|truck|tower|chandelier|awning|streetlight|booth|television|airplane|dirt|apparel|pole|land|bannister|escalator|ottoman|bottle|buffet|poster|stage|van|ship|fountain|conveyer|canopy|washer|plaything|swimming|stool|barrel|basket|waterfall|tent|bag|minibike|cradle|oven|ball|food|step|tank|trade|microwave|pot|animal|bicycle|lake|dishwasher|screen|blanket|sculpture|hood|sconce|vase|traffic|tray|ashcan|fan|pier|screen|plate|monitor|bulletin|shower|radiator|glass|clock|flag'.split('|')

// DeepLab supplies pixel classes. This scene classifier combines class coverage,
// the layout of the sky boundary and the color of the sky in the current photo.
const regionsPalette=['#86cbff','#ecb275','#52d7c3','#da94f3','#f1ec79','#ff8c82']
function summarize(mask,w,h,pixels){
 const counts=new Uint32Array(151),xs=new Uint32Array(w),ys=new Uint32Array(h)
 let warm=0,sky=0
 for(let i=0;i<mask.length;i++){
   const id=mask[i];counts[id]++
   if(id===3){
     sky++
     const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2]
     if(r>125&&r-b>38&&r-g>12)warm++
   }
   if(id===73||id===5){xs[i%w]++;ys[Math.floor(i/w)]++}
 }
 const coverage=(...ids)=>ids.reduce((s,k)=>s+counts[k],0)/mask.length
 const regions=Array.from(counts,(count,id)=>({name:regionNames[id],id,part:count/mask.length}))
  .filter(r=>r.id&&r.part>=.008).sort((a,b)=>b.part-a.part).slice(0,6)
 regions.forEach((r,i)=>r.color=regionsPalette[i])
 const trees=coverage(5,73),ground=coverage(10,14,30,53),water=coverage(22,27,61,114,129)
 let name='Open scene',tip='Check the frame edges. Keep the clearest shapes and simplify anything that draws attention away from them.'
 if(coverage(27)>.025||coverage(47)>.06&&water>.02){
   name=coverage(73)>.009?'Palm coast':'Coast'
   tip='Keep the shoreline level. Leave sky above the palm fronds and a little ground under the trunk.'
   if(coverage(73)<=.009)tip='Use the shoreline to divide the scene. Put it low for dramatic clouds or high to give the foreground more room.'
 }else if(coverage(17,69)>.08){
   name=water>.07?'Mountain waterside':'Mountains'
   tip='Leave breathing room over the ridge. Keep a little foreground to show the scale of the peaks.'
 }else if(coverage(6,4,8,11,16,19,20,24,25)>.23){
   name='Interior';tip='Line up vertical edges and check the corners for cut-off furniture or bright windows.'
 }else if(coverage(2,7,12,26,49,62,84)>.18){
   name=coverage(7,12)>.07?'Street':'Architecture';tip='Use the strongest road or building edge to lead the eye. Watch the vertical lines near the sides.'
 }else if(water>.13){
   name='Waterside';tip='Try placing the bank near a third. Center it if the reflection is the strongest part of the view.'
 }else if(trees>.055){
   name=coverage(73)>.009?'Palm landscape':'Woodland';tip='Leave space above the canopy. Check whether one trunk stands apart from the background.'
 }else if(coverage(3)>.53){name='Skyscape';tip='Leave the most space for cloud shapes. A slim strip of land can give the sky scale.'}
 else if(ground>.15){name='Open landscape';tip='Try keeping a foreground texture near the bottom so the eye can travel into the distance.'}
 if(coverage(3)>.12&&warm>sky*.15)name+=' · warm sky'
 const edge=[]
 for(let x=0;x<w;x++){
   let y=0
   while(y<h&&mask[y*w+x]===3)y++
   if(y>=.08*h&&y<.95*h)edge.push(y/h)
 }
 edge.sort((a,b)=>a-b)
 const boundary=edge.length>w*.28?edge[Math.floor(edge.length/2)]:null
 function range(v){
   const trim=trees*mask.length*.008
   let l=0,r=v.length-1,s=0
   while(l<r&&s+v[l]<=trim)s+=v[l++]
   s=0
   while(r>l&&s+v[r]<=trim)s+=v[r--]
   return [l/v.length,(r+1)/v.length]
 }
 const [x0,x1]=range(xs),[y0,y1]=range(ys)
 const stand=trees>.012&&trees<.32&&x1-x0<.66&&y1-y0>.18?{x0,x1,y0,y1}:null
 return {name,tip,boundary,stand,regions,sky:coverage(3)}
}
function scenePlans(mask,w,h,format,report,rule='thirds',aspect=w/h){
 const fw=Math.min(1,format/aspect),fh=Math.min(1,aspect/format)
 const {stand,boundary,sky}=report
 const g=rule==='center'?.5:rule==='golden'?.382:1/3
 // Prefer preserving entire narrow groups of trees and both sides of the skyline.
 const fill=stand?Math.max((stand.x1-stand.x0)/fw,(stand.y1-stand.y0)/fh):0
 return [1,Math.min(.955,Math.max(.85,fill*1.1)),Math.min(.9,Math.max(.66,fill*1.02))].map((scale,index)=>{
   const width=fw*scale,height=fh*scale
   let best=null
   for(let i=0;i<=18;i++)for(let j=0;j<=18;j++){
     const x=(1-width)*i/18,y=(1-height)*j/18
     let penalty=.18*Math.hypot(x+width/2-.5,y+height/2-.5),cut=0
     if(boundary!==null){
       const z=(boundary-y)/height
       penalty+=Math.abs(z-(sky>.46?1-g:g))*.95+4*Math.max(0,.14-z,z-.86)
     }
     if(stand){
       const gaps=[(stand.x0-x)/width,(x+width-stand.x1)/width,(stand.y0-y)/height,(y+height-stand.y1)/height]
       cut=Math.max(0,...gaps.map(a=>-a))
       const u=((stand.x0+stand.x1)/2-x)/width
       penalty+=12*cut+Math.max(0,.05-Math.min(...gaps))*2+Math.min(Math.abs(u-g),Math.abs(u-1+g))
     }
     // Penalize borders that cut through isolated people, palms, boats or cars.
     let cuts=0
     for(let k=0;k<24;k++){
       const at=(a,b)=>mask[Math.min(h-1,Math.floor((y+b*height)*h))*w+Math.min(w-1,Math.floor((x+a*width)*w))]
       const q=(k+.5)/24
       for(const id of [at(q,.01),at(q,.99),at(.01,q),at(.99,q)])if(id===13||id===73||id===77||id===21)cuts++
     }
     penalty+=cuts*.05
     if(!best||penalty<best.penalty)best={index,penalty,cut,rect:{x,y,width,height}}
   }
   return best
 })
}
function rankFrames(proposals){
 const hasScores=proposals.every(p=>Number.isFinite(p.score))
 return proposals.reduce((best,p)=>{
   // Do not allow a marginal predicted aesthetic gain to outweigh a clipped tree.
   p.cost=p.penalty+[0,.04,.13][p.index]-(hasScores?p.score*.85:0)
   return !best||p.cost<best.cost?p:best
 },null).index
}

// MobileNet NIMA, idealo image-quality-assessment, aesthetic model trained on AVA.
// Original Keras 2.1.6 uses one pixel of symmetric padding for every 3×3 filter.
function nimaScore(tf,bytes,rgba,w,h,r){
 return tf.tidy(()=>{
   const vector=(off,n)=>tf.tensor1d(new Float32Array(bytes,off,n))
   const weights=(off,dims)=>tf.tensor(new Float32Array(bytes,off,dims.reduce((v,n)=>v*n,1)),dims)
   const x0=Math.floor(r.x*w),y0=Math.floor(r.y*h)
   let x=tf.tensor3d(rgba,[h,w,4],'int32').slice([y0,x0,0],[Math.max(1,Math.min(h-y0,Math.round(h*r.height))),Math.max(1,Math.min(w-x0,Math.round(w*r.width))),3])
   x=tf.image.resizeBilinear(x,[224,224],false,true).toFloat().div(127.5).sub(1).expandDims()
   for(const [depth,stride,dims,off,mean,variance,beta,gamma] of blocks){
     const previous=x
     x=tf.tidy(()=>{
       const kernel=weights(off,dims),n=depth?dims[2]:dims[3]
       const y=depth?tf.depthwiseConv2d(x,kernel,stride,1):tf.conv2d(x,kernel,stride,dims[0]===3?1:0)
       const scale=vector(gamma,n).div(vector(variance,n).add(.001).sqrt())
       return tf.clipByValue(y.sub(vector(mean,n)).mul(scale).add(vector(beta,n)),0,6)
     })
     previous.dispose()
   }
   const output=tf.softmax(x.mean([1,2]).matMul(weights(13132984,[1024,10])).add(vector(30640,10)))
   const score=output.mul(tf.range(1,11)).sum().dataSync()[0]
   if(!Number.isFinite(score)||score<.99||score>10.01)throw Error('Invalid aesthetic score')
   return score
 })
}
