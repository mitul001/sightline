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

// Analyze one visible crop when requested. All coordinates are local to the crop.
function critique(d,w,h,subject,target){
 const lum=new Float32Array(w*h)
 let white=0,dark=0,sum=0
 for(let i=0;i<lum.length;i++){
   const v=lum[i]=.2126*d[4*i]+.7152*d[4*i+1]+.0722*d[4*i+2]
   sum+=v
   if(v>248)white++
   if(v<14)dark++
 }
 const mean=sum/lum.length
 const zone=()=>({n:0,detail:0,light:0,bright:0})
 const [left,right,top,bottom,core,around,field]=Array.from({length:7},zone)
 function add(z,l,edge){
   z.n++;z.detail+=edge;z.light+=l
   if(l>Math.max(205,mean+65))z.bright++
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x,l=lum[i],u=x/w,v=y/h
   const edge=Math.min(110,Math.abs(lum[i-1]-lum[i+1])+Math.abs(lum[i-w]-lum[i+w]))
   if(subject){
     const distance=Math.hypot((u-subject.x)*w,(v-subject.y)*h)/Math.min(w,h)
     if(distance<.09){add(core,l,edge);continue}
     if(distance<.22)add(around,l,edge)
   }
   add(field,l,edge)
   if(u<.15)add(left,l,edge)
   if(u>.85)add(right,l,edge)
   if(v<.15)add(top,l,edge)
   if(v>.85)add(bottom,l,edge)
 }
 const avg=(z,key)=>z[key]/Math.max(1,z.n)
 const balance=avg(core,'light')-avg(around,'light')
 const brightest=white/lum.length,darkest=dark/lum.length
 const tips=[]
 const note=(title,body)=>tips.push({title,body})
 if(brightest>.035)note('Protect the highlights',Math.round(100*brightest)+'% of this frame is nearly white. If that area matters, try a tighter angle that excludes the brightest patch. Darkening a saved image cannot restore lost detail.')
 else if(core.n&&balance< -34)note('Bring light to the subject','The selected area is darker than its surroundings. Try a side angle with light falling on the subject, or keep the silhouette and simplify its outline.')
 else if(darkest>.23)note('Look into the shadows',Math.round(100*darkest)+'% of this frame is nearly black. If the shadows hide important details, move toward softer light before taking the shot.')
 else if(core.n&&balance>34)note('Keep the light contrast','Your subject area is brighter than the area around it. Keep that darker backdrop so the eye goes straight to the subject.')
 else if(core.n&&Math.abs(balance)<15)note('Separate the subject','The subject and its surroundings have similar brightness. Try lowering the camera to put a different background behind the subject. Color contrast can help too.')
 else if(Math.abs(avg(left,'light')-avg(right,'light'))>25){
   const side=avg(left,'light')>avg(right,'light')?'left':'right'
   note('Balance the light','The '+side+' side is brighter. Cover that edge with a finger on the preview. If your subject becomes easier to see, crop that side a little.')
 }else if(avg(top,'light')-avg(bottom,'light')>40)
   note('Balance the bright top','The top is much brighter than the foreground. Try tilting down slightly, keeping the subject in view. Compare how much attention goes to the foreground.')
 else note('Shape the light','Most tones fall between black and white. Try a second shot with light coming from the side and compare how much texture you see.')
 const sides=[left,right,top,bottom]
 const score=z=>avg(z,'detail')+avg(z,'bright')*115
 const busiest=sides.reduce((a,b)=>score(a)>score(b)?a:b)
 const side=['left','right','top','bottom'][sides.indexOf(busiest)]
 if(subject&&Math.min(subject.x,1-subject.x,subject.y,1-subject.y)<.11)
   note('Allow breathing room','Your chosen detail is close to the edge. Step back slightly and check that the frame does not cut through the subject.')
 else if(score(busiest)>score(field)*1.35+5)
   note('Check the '+side+' edge','The '+side+' side has more '+(avg(busiest,'bright')*115>avg(busiest,'detail')?'bright patches':'contrasting detail')+' than the rest of the frame. Try excluding a little of that edge and see if the subject stands out more.')
 else if(avg(around,'detail')>28)
   note('Simplify the background','There is a lot of detail around your subject. Shift sideways and look for a quieter patch behind it without changing its size.')
 else note('Check the outline','No single border dominates. Trace the subject’s outline and check for a line or object that appears to grow out of it.')
 if(target&&target.x===.5)note('Use the center deliberately','Compare the space on either side of the subject. Matching the margins makes symmetry feel intentional.')
 else if(target){
   const space=target.x>.5?'left':'right'
   note('Give the eye a path','The square leaves more room on the '+space+'. Use that space for the view or direction of movement. If your subject faces the other way, reset and place it on the opposite side.')
 }else note('Choose the first thing to see','Pick the detail you want someone to notice first. Tap it in the viewfinder to set a fixed composition guide.')
 return tips
}

// Track the original patch without changing the target or learning a new subject.
function followShot(state,raw){
 if(!state.ref||state.lost)return
 const found=track(...raw,state.rawPoint,state.ref)
 if(!found){
   state.misses++
   if(state.misses>=3)state.lost=true
   return
 }
 state.misses=0
 state.rawPoint=found
 for(const key of ['x','y']){
   const gap=found[key]-state.position[key]
   if(Math.abs(gap)>.007)state.position[key]+=gap*.45
 }
}
