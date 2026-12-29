// Coordinates are fractions of the uncropped source, except projected view points.
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(h,x))
function windowFor(w,h,aspect,zoom,center){
 const width=Math.min(1,aspect*h/w)/zoom,height=Math.min(1,w/h/aspect)/zoom
 return {x:clamp(center.x-width/2,0,1-width),y:clamp(center.y-height/2,0,1-height),width,height}
}
function project(p,r){return {x:(p.x-r.x)/r.width,y:(p.y-r.y)/r.height}}
function targetFor(p,mode){
 const g=mode==='thirds'?1/3:mode==='golden'?.382:.5
 return {x:p.x<.5?g:1-g,y:p.y<.5?g:1-g}
}
// Find the widest crop that can position the anchor at the target.
function fit(p,t,base){
 const z=clamp(Math.max(base.width*t.x/Math.max(.001,p.x),base.width*(1-t.x)/Math.max(.001,1-p.x),
 base.height*t.y/Math.max(.001,p.y),base.height*(1-t.y)/Math.max(.001,1-p.y)),1,2.5)
 return {zoom:z,center:{x:p.x+(.5-t.x)*base.width/z,y:p.y+(.5-t.y)*base.height/z}}
}
// Score regions by color rarity, saturation, local contrast and distance from edges.
function salient(d,w,h){
 const freq=new Uint16Array(512),key=new Uint16Array(w*h),map=new Float32Array(w*h)
 for(let i=0;i<w*h;i++)freq[key[i]=(d[i*4]>>5)*64+(d[i*4+1]>>5)*8+(d[i*4+2]>>5)]++
 const step=4
 for(let y=step;y<h-step;y++)for(let x=step;x<w-step;x++){
   const k=x+y*w,i=k*4,r=d[i],g=d[i+1],b=d[i+2]
   const color=Math.max(r,g,b)-Math.min(r,g,b)
   let contrast=0
   for(let c=i;c<i+3;c++)contrast+=Math.abs(d[c]-(d[c-16]+d[c+16]+d[c-16*w]+d[c+16*w])/4)
   map[k]=(contrast*.36+color*1.25)/(1+Math.sqrt(freq[key[k]]/(w*h)*85))
 }
 let best=0,point=null
 for(let y=6;y<h-6;y+=2)for(let x=6;x<w-6;x+=2){
   let score=0
   for(let j=y-5;j<=y+5;j++)for(let i=x-5;i<=x+5;i++)score+=map[j*w+i]
   score*=Math.exp(-3*((x/w-.5)**2+(y/h-.5)**2))
   if(score>best){best=score;point={x:x/w,y:y/h}}
 }
 return best>750?point:null
}
// Small RGB template search. Reject ambiguous matches instead of following noise.
function patch(d,w,h,p){
 const x=clamp(Math.round(p.x*w),4,w-5),y=clamp(Math.round(p.y*h),4,h-5),values=[]
 for(let j=-4;j<=4;j+=2)for(let i=-4;i<=4;i+=2){
   let k=((y+j)*w+x+i)*4
   values.push(d[k],d[k+1],d[k+2])
 }
 return values
}
function track(d,w,h,p,ref){
 let best=Infinity,result=p
 const a=Math.round(p.x*w),b=Math.round(p.y*h)
 for(let j=Math.max(4,b-11);j<=Math.min(h-5,b+11);j++)for(let i=Math.max(4,a-11);i<=Math.min(w-5,a+11);i++){
   let cost=8*(Math.abs(i-a)+Math.abs(j-b)),n=0
   for(let y=j-4;y<=j+4;y+=2)for(let x=i-4;x<=i+4;x+=2){
     let k=(y*w+x)*4
     for(let c=0;c<3;c++)cost+=Math.abs(d[k+c]-ref[n++])
   }
   if(cost<best){best=cost;result={x:i/w,y:j/h}}
 }
 return best<75*35?result:null
}

// Use the shorter edge as a common unit so the lock area stays square.
// A wider release threshold prevents flicker when the phone shakes slightly.
function aim(p,t,ratio,live,locked=false){
 const dx=(t.x-p.x)*Math.max(1,ratio),dy=(t.y-p.y)*Math.max(1,1/ratio)
 const delta=Math.max(Math.abs(dx),Math.abs(dy))
 const horizontal=Math.abs(dx)>=Math.abs(dy)
 const sign=live?-1:1
 const xDir=dx*sign>0?'right':'left',yDir=dy*sign>0?'down':'up'
 const diagonal=delta>0&&Math.min(Math.abs(dx),Math.abs(dy))>delta*.48
 const dir=diagonal?yDir+' and '+xDir:horizontal?xDir:yDir
 return {dir,angle:Math.atan2(sign*dy,sign*dx)*180/Math.PI+180,
         close:delta<=(locked ? .033 : .022),delta}
}
// Preserve the anchor's screen position when opening space for a manual crop.
function panStart(p,t,r,base,zoom){
 const next=Math.max(zoom,fit(p,t,base).zoom)
 const q=project(p,r),width=base.width/next,height=base.height/next
 return {zoom:next,r:{x:p.x-q.x*width,y:p.y-q.y*height,width,height}}
}
