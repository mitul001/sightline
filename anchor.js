// Compare every live view to the unchanged lock image. Chaining matches from
// frame to frame would gradually drift and could latch on to another scene.
function sceneFeatures([rgba,w,h],limit=160){
 const gray=new Uint8Array(w*h),points=[]
 for(let i=0;i<gray.length;i++)gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])>>2
 // Strong gradients in two directions give corners that are easy to relocate.
 for(let y=6;y<h-6;y+=3)for(let x=6;x<w-6;x+=3){
   let strongest=null,peak=0
   for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++){
     let xx=0,xy=0,yy=0
     for(let j=-2;j<=2;j+=2)for(let i=-2;i<=2;i+=2){
       const k=(v+j)*w+u+i
       const a=gray[k+1]-gray[k-1],b=gray[k+w]-gray[k-w]
       xx+=a*a;xy+=a*b;yy+=b*b
     }
     const score=(xx*yy-xy*xy)/(xx+yy+1)
     if(score>peak){peak=score;strongest={x:u,y:v,score}}
   }
   if(peak>250)points.push(strongest)
 }
 const selected=[],used=new Uint8Array(w*h)
 points.sort((a,b)=>b.score-a.score)
 for(const p of points){
   if(used[p.y*w+p.x])continue
   for(let y=p.y-5;y<=p.y+5;y++)used.fill(1,y*w+p.x-5,y*w+p.x+6)
   // Sample a local patch and normalize for changes in exposure.
   const d=new Float32Array(64)
   let sum=0,sq=0,k=0
   for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
     const a=(p.y+j)*w+p.x+i
     const z=gray[a]+gray[a+1]+gray[a+w]+gray[a+w+1]
     d[k++]=z;sum+=z;sq+=z*z
   }
   const norm=Math.sqrt(sq-sum*sum/64)
   if(norm<100)continue
   for(let i=0;i<64;i++)d[i]=(d[i]-sum/64)/norm
   p.d=d;selected.push(p)
   if(selected.length>=limit)break
 }
 return selected
}

function pinView(raw,rect){
 return {base:Object.freeze({...rect}),features:sceneFeatures(raw,80),w:raw[1],h:raw[2],pose:raw.pose,
   dx:0,dy:0,missing:false,visible:true}
}
function matchView(pin,raw){
 const {features,w,h,base}=pin
 if(w!==raw[1]||h!==raw[2]||features.length<4)return null
 const live=sceneFeatures(raw),pairs=[]
 for(const p of features){
   let best=-1,next=-1,hit
   for(const q of live){
     let dot=0
     for(let i=0;i<64;i++)dot+=p.d[i]*q.d[i]
     if(dot>best){next=best;best=dot;hit=q}
     else if(dot>next)next=dot
   }
   if(best>.78&&best-next>.035&&!hit.taken){
     hit.taken=true
     pairs.push({p,q:hit})
   }
 }
 if(pairs.length<4)return null
 // Fit rotation, scale and translation from pairs of corners. Require agreement
 // across the original view, even after the subject has been out of sight.
 let inliers=[],bestCost=Infinity,attempts=0
 candidates:for(let i=0;i<pairs.length;i++)for(let j=0;j<i;j++){
   const {p,q}=pairs[i],other=pairs[j]
   const u=other.p.x-p.x,v=other.p.y-p.y,du=other.q.x-q.x,dv=other.q.y-q.y
   const length=u*u+v*v
   if(length<14*14)continue
   const a=(du*u+dv*v)/length,b=(dv*u-du*v)/length
   if(a<.72||a>1.32||Math.abs(b)>.38)continue
   if(++attempts>128)break candidates
   const matches=[]
   let cost=0
   for(const m of pairs){
     const x=m.p.x-p.x,y=m.p.y-p.y
     const err=(q.x+a*x-b*y-m.q.x)**2+(q.y+b*x+a*y-m.q.y)**2
     if(err<6.25){matches.push(m);cost+=err}
   }
   if(matches.length>inliers.length||matches.length===inliers.length&&cost<bestCost){
     inliers=matches;bestCost=cost
     if(matches.length===pairs.length&&cost<.01)break candidates
   }
 }
 const n=inliers.length
 if(n<4||n<pairs.length*.32||(n<14&&bestCost>1.65*n))return null
 // Least squares refinement around the matched centroids.
 let x=0,y=0,X=0,Y=0
 for(const {p,q} of inliers){x+=p.x;y+=p.y;X+=q.x;Y+=q.y}
 x/=n;y/=n;X/=n;Y/=n
 let s=0,t=0,len=0
 for(const {p,q} of inliers){
   const u=p.x-x,v=p.y-y
   s+=(q.x-X)*u+(q.y-Y)*v;t+=(q.y-Y)*u-(q.x-X)*v;len+=u*u+v*v
 }
 if(len<n*50)return null
 const cx=(base.x+base.width/2)*w,cy=(base.y+base.height/2)*h
 // Avoid extrapolating a large motion from a tiny blur of nearby details.
 if(n<9&&(cx-x)**2+(cy-y)**2>9*len/n)return null
 return {dx:(X+(s*(cx-x)-t*(cy-y))/len-cx)/w,dy:(Y+(t*(cx-x)+s*(cy-y))/len-cy)/h}
}

function locateView(pin,raw){
 const offset=matchView(pin,raw)
 // After a loss, a small strip of repeating scenery at an edge is not
 // enough to recover the pin. Wait for its center to be in view as well.
 const cx=pin.base.x+pin.base.width/2,cy=pin.base.y+pin.base.height/2
 if(!offset||pin.missing&&(Math.abs(cx+offset.dx-.5)>.5||Math.abs(cy+offset.dy-.5)>.5)){
   pin.missing=true;pin.visible=false;pin.misses=(pin.misses||0)+1
   return null
 }
 for(const key of ['dx','dy']){
   const delta=offset[key]-pin[key]
   if(pin.missing||Math.abs(delta)>.025)pin[key]=offset[key]
   else if(Math.abs(delta)>.003)pin[key]+=delta*.65
   if(Math.abs(offset[key])<.002)pin[key]=0
 }
 pin.missing=false;pin.misses=0
 const {base,dx,dy}=pin
 const r={...base,x:base.x+dx,y:base.y+dy}
 // Never slide the overlay to the nearest edge. Let the frame leave the view.
 const tolerance=.012
 pin.visible=r.x>=-tolerance&&r.y>=-tolerance&&r.x+r.width<=1+tolerance&&r.y+r.height<=1+tolerance
 if(pin.visible){
   r.x=clamp(r.x,0,1-r.width);r.y=clamp(r.y,0,1-r.height)
 }
 return r
}

// Camera axes in earth coordinates. Orientation is a direction hint only.
// A compass reading never substitutes for recognizing the original image.
function cameraAxes(alpha,beta,gamma,screenAngle=0,front=false){
 const rad=Math.PI/180,a=alpha*rad,b=beta*rad,g=gamma*rad,r=screenAngle*rad
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g)
 const x=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],y=[-sa*cb,ca*cb,sb]
 const z=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg]
 return {right:x.map((v,i)=>(v*Math.cos(r)-y[i]*Math.sin(r))*(front?-1:1)),
   down:x.map((v,i)=>-v*Math.sin(r)-y[i]*Math.cos(r)),forward:z.map(v=>front?v:-v)}
}
function returnHint(pin,axes){
 let x=pin.dx*pin.w,y=pin.dy*pin.h
 if(pin.missing&&axes&&pin.pose){
   const dot=v=>v.reduce((sum,n,i)=>sum+n*pin.pose.forward[i],0)
   x=dot(axes.right);y=dot(axes.down)
   if(Math.hypot(x,y)<.055)return null
 }else{
   if(!pin.missing){
     // Only direct the photographer along an axis where a border is clipped.
     const b=pin.base
     if(b.x+pin.dx>=-.012&&b.x+b.width+pin.dx<=1.012)x=0
     if(b.y+pin.dy>=-.012&&b.y+b.height+pin.dy<=1.012)y=0
   }
   if(Math.hypot(x,y)<1)return null
 }
 const dir=Math.abs(x)>Math.abs(y)?(x<0?'left':'right'):(y<0?'up':'down')
 return {dir,angle:Math.atan2(y,x)*180/Math.PI+180}
}
