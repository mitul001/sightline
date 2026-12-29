const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s)
const sample=$('#sample'),video=$('video'),stage=$('#stage'),frame=$('#frame'),dlg=$('dialog'),content=$('#content')
const middle=()=>({x:.5,y:.5}),buf=document.createElement('canvas'),ctx=buf.getContext('2d',{willReadFrequently:true})
let source=sample,kind='Sample photo',w,h,ratio=1,zoom=1,crop,point,target,mode='thirds',grid=true,ev=0
let shot=null,scanAfter=0,stream,facing='environment',loop,timer,session=0,saveURL,offline=false,lastStill,quiet=false
const prefs={power:false,quality:true,guide:true}
try{Object.assign(prefs,JSON.parse(localStorage.getItem('sightline')))}catch{}
function notice(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3300)}
function modal(title,html){
 if(countJob)cancelTimer()
 dlg.classList.remove('sceneResult');$('#title').textContent=title;content.innerHTML=html
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
$('#close').onclick=()=>dlg.close()
dlg.onclose=()=>{stopScan();if(saveURL)URL.revokeObjectURL(saveURL);saveURL=null;content.replaceChildren()}
dlg.onclick=e=>{if(e.target===dlg&& !inside(e,dlg.getBoundingClientRect()))dlg.close()}
function inside(e,r){return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom}
let locked=false
function clearLock(){locked=false}
function cue(el,symbol,angle){
 if(el.dataset.current!==symbol){icon(el,symbol);el.dataset.current=symbol}
 el.style.transform='rotate('+angle+'deg)'
}
function read(){
 const scale=(stream?192:128)/Math.max(w,h)
 const a=Math.max(24,Math.round(w*scale)),b=Math.max(24,Math.round(h*scale))
 if(buf.width!==a||buf.height!==b){buf.width=a;buf.height=b}
 ctx.drawImage(source,0,0,a,b)
 const raw=[ctx.getImageData(0,0,a,b).data,a,b]
 if(stream)raw.pose=axes
 return raw
}
function histogram(raw=read()){
 const [d,a,b]=raw,bins=new Uint16Array(80),gain=2**ev
 let n=0,bright=0,black=0
 for(let j=Math.floor(b*crop.y);j<b*(crop.y+crop.height);j++)for(let i=Math.floor(a*crop.x);i<a*(crop.x+crop.width);i++){
   const k=(j*a+i)*4
   const lum=.2126*Math.min(255,d[k]*gain)+.7152*Math.min(255,d[k+1]*gain)+.0722*Math.min(255,d[k+2]*gain)
   bins[Math.floor(lum*80/256)]++;n++;if(lum>=251)bright++;if(lum<9)black++
 }
 const c=$('#hist').getContext('2d'),peak=Math.max(...bins,1)
 c.clearRect(0,0,600,100);c.fillStyle='#adb2b7'
 bins.forEach((v,i)=>{const size=94*(v/peak)**.67;c.fillRect(i*7.5,100-size,6.5,size)})
 $('#lightTip').textContent=bright/n>.04?'Bright areas are clipping. Try −0.3 EV.':black/n>.19?'Deep shadows. Try raising brightness.':'Highlights look balanced.'
}
const labels=['Wide','Balanced','Tight'],ruleNames={thirds:'Thirds',center:'Center',golden:'Golden'}
const box=$('#box')
let axes=null,nextZoom=1
function orientation(e){
 if(!stream||![e.alpha,e.beta,e.gamma].every(Number.isFinite))return
 axes=cameraAxes(e.alpha,e.beta,e.gamma,screen.orientation?.angle??window.orientation??0,facing==='user')
}
function pinned(){return !!(stream&&shot?.pin)}
function requireReset(){
 if(!pinned())return false
 notice('Tap Reset to choose a different view')
 return true
}
function syncLock(){
 const on=pinned()
 document.body.classList.toggle('pinned',on)
 document.body.classList.toggle('choosing',!!stream&&!shot&&!scanAfter)
 for(const id of ['ratio','flip','ai','scene','auto','quickAI','quickScene'])$('#'+id).disabled=on
 for(const b of all('aside [data-view]'))b.disabled=on
 $('#newshot span').textContent=stream?'Reset':'New shot'
 $('#newshot').title=stream?'Reset the locked view':'Clear the shot and pick a new subject'
 $('#snap').disabled=!!stream&&(!on||!shot.pin.visible)
 $('#tips').disabled=on&&!shot.pin.visible
}
function rememberView(raw){
 const [d,a,b]=raw,pin=pinView(raw,crop)
 shot.pin=pin
 const canvas=$('#memory')
 const r=pin.base
 canvas.width=a;canvas.height=b
 const c=canvas.getContext('2d')
 c.putImageData(new ImageData(d,a,b),0,0)
 c.strokeStyle='#c1fb65';c.lineWidth=2
 c.strokeRect(r.x*a+1,r.y*b+1,r.width*a-2,r.height*b-2)
 if(pin.features.length<4){pin.missing=true;pin.visible=false}
}
function trackView(raw){
 const pin=shot.pin
 const r=locateView(pin,raw)
 if(!pin.pose&&axes&&pin.visible&&Math.abs(pin.dx)+Math.abs(pin.dy)<.025)pin.pose=axes
 if(r){
   outline=crop=r
   point={x:subject.p.x+pin.dx,y:subject.p.y+pin.dy}
 }
 shot.lost=pin.missing
 if(!pin.visible&&countJob)cancelTimer()
 renderOverlay()
 guide()
 if(!document.body.classList.contains('big')&&pin.visible&&performance.now()-lastMeter>450){
   histogram(raw);lastMeter=performance.now()
 }
}

let subject,plan,outline,choice=1,version=0,scene,levelOn=false,drag=null,viewMoving=false,scanID=0
function setText(s,t){if($(s).textContent!==t)$(s).textContent=t}
function imageCanvas(src,rect,max=640){
 const out=document.createElement('canvas'),sw=src.naturalWidth||src.videoWidth||src.width,sh=src.naturalHeight||src.videoHeight||src.height
 const a=sw*rect.width,b=sh*rect.height,k=Math.min(1,max/Math.max(a,b))
 out.width=Math.max(1,Math.round(a*k));out.height=Math.max(1,Math.round(b*k))
 out.getContext('2d').drawImage(src,rect.x*sw,rect.y*sh,a,b,0,0,out.width,out.height)
 return out
}
const whole={x:0,y:0,width:1,height:1}
function drawPreviews(scope,src,options,selected){
 scope.querySelectorAll('[data-view]').forEach(btn=>{
   const i=+btn.dataset.view,c=btn.querySelector('canvas')
   const img=imageCanvas(src,options[i].rect,240)
   c.width=img.width;c.height=img.height
   c.getContext('2d').drawImage(img,0,0)
   c.style.filter='brightness('+2**ev+')'
   btn.classList.toggle('active',i===selected)
   btn.setAttribute('aria-pressed',i===selected)
 })
}
function renderOverlay(){
 const width=Math.min(stage.clientWidth,stage.clientHeight*w/h)
 frame.style.width=width+'px';frame.style.height=width*h/w+'px'
 // The box stays in screen coordinates. Only the underlying image moves.
 Object.assign(source.style,{width:100*zoom+'%',height:100*zoom+'%',left:100*(outline.x-crop.x*zoom)+'%',top:100*(outline.y-crop.y*zoom)+'%',filter:'brightness('+2**ev+')'})
 box.hidden=!shot||!!(shot.pin?.missing&&shot.pin.misses!==1)
 Object.assign(box.style,{left:outline.x*100+'%',top:outline.y*100+'%',width:outline.width*100+'%',height:outline.height*100+'%'})
 $('#lines').hidden=!grid
 $('#grid').setAttribute('aria-pressed',grid)
 $('#lines').className=mode;$('#lines').style.setProperty('--g',mode==='thirds'?'33.3333%':'38.2%')
 $('#aimpoint').hidden=pinned()||!!subject?.landscape||!stream||!target||shot?.lost
 if(target){$('#aimpoint').style.left=100*target.x+'%';$('#aimpoint').style.top=100*target.y+'%'}
}
function update(){
 if(!w||!crop)return
 stage.style.setProperty('--view',w/h)
 renderOverlay()
 $('#light').style.setProperty('--pos',(ev+2)*25+'%')
 $('#light').value=ev;setText('#zero',(ev>0?'+':'')+ev.toFixed(1)+' EV')
 setText('#rule',ruleNames[mode])
 $('aside').inert=document.body.classList.contains('big')
 $('header').inert=document.body.classList.contains('big')
 for(const btn of all('[data-z]')){
   const currentZoom=stream?nextZoom:zoom
   btn.classList.toggle('active',currentZoom===+btn.dataset.z)
   btn.setAttribute('aria-pressed',currentZoom===+btn.dataset.z)
   btn.disabled=stream?pinned():!shot
 }
 syncLock()
 if(!stream&&!drag)histogram()
 guide()
}
new ResizeObserver(()=>{if(crop)renderOverlay()}).observe(stage)
function guide(){
 let head='Pick a subject',why='Tap a detail in the image or let Auto frame choose a subject.',symbol='focus',angle=0
 if(!shot){
   clearLock()
   if(stream){head='Tap to lock';why='Tap a detail, choose Auto, or pick an AI frame.'}
   if(scanAfter){head='Finding a frame';why='Hold the camera still for a moment.'}
 }else if(pinned()){
   const pin=shot.pin
   locked=pin.visible
   $('#snap').disabled=!pin.visible
   $('#tips').disabled=!pin.visible
   document.body.classList.toggle('returning',!pin.visible)
   if(pin.visible){
     head='View locked';symbol='lock'
     why='Move your phone and the frame stays with this scene. Tap Reset to choose again.'
   }else{
     const hint=returnHint(pin,axes)
     const rotated=pin.w!==Math.max(24,Math.round(192*w/Math.max(w,h)))||pin.h!==Math.max(24,Math.round(192*h/Math.max(w,h)))
     head=rotated?'Rotate back':pin.features.length<4?'Reset for detail':hint?'Pan '+hint.dir:'Find original view'
     why=rotated?'Return to the original phone orientation.':pin.features.length<4?'Too little detail to track. Tap Reset, then aim at a clear edge or texture.':'Match the saved preview. The shutter unlocks when the original frame is back in view.'
     if(hint&&!rotated){symbol='arrow';angle=hint.angle}
   }
   setText('#returnLabel',head)
   cue($('#returnIcon'),symbol,angle)
 }else if(subject?.landscape){
   clearLock();symbol='scenery'
   head=subject.landscape.report.name
   why=sceneAdvice(subject.landscape.report,plan.proposals[choice],viewMoving)
 }else{
   locked=true;symbol='check'
   head=viewMoving?'Custom crop':labels[choice]+' frame'
   why='Drag the photo to adjust the crop. Only the area inside the box will be saved.'
   if(!viewMoving&&subject.label)why='Framed around '+article(subject.label)+'. Drag to fine-tune the crop or compare the other views.'
 }
 const pin=pinned()?'Pinned':shot?'Locked':'Unlocked'
 if($('#pin').dataset.state!==pin){
   $('#pin').dataset.state=pin;$('#pin').innerHTML='<i></i>'+pin
   icon($('#pin i'),shot?'lock':'focus')
 }
 document.body.dataset.ready=String(locked)
 setText('#action',head);setText('#why',why);setText('#hint span',pinned()&&!shot.pin.visible?'Match the original view':head)
 cue($('#direction'),symbol,angle);cue($('#hint i'),symbol,angle)
 $('#hint').hidden=!prefs.guide&&!pinned()
 setText('#auto span',shot&&(viewMoving||choice!==plan.pick)?'Reset crop':'Auto frame')
 $('#newshot').disabled=!shot&&!scanAfter
}
function article(label){return (/^[aeiou]/i.test(label)?'an ':'a ')+label}
function choose(i){
 if(!plan||pinned())return
 choice=i;outline={...plan.proposals[i].rect};crop={...outline}
 zoom=1;viewMoving=false;clearLock()
 // Preserve a protected subject if the ideal intersection cannot fit.
 const q=project(subject.p,crop),ideal=plan.target
 // Leave detected subjects fully in frame when a strict thirds placement would clip them.
 const bounds=subject.bounds
 const protect=(axis,size)=>{
   if(!bounds)return ideal[axis]
   const before=(subject.p[axis]-bounds[axis])/crop[size]
   const after=bounds[size]/crop[size]-before
   if(before+after>.84)return q[axis]
   return clamp(ideal[axis],before+.08,1-after-.08)
 }
 target=subject.landscape?middle():{x:protect('x','width'),y:protect('y','height')}
 for(const b of all('aside [data-view]')){
   b.classList.toggle('active',+b.dataset.view===choice)
   b.setAttribute('aria-pressed',+b.dataset.view===choice)
 }
 update()
}
function rebuild(index){
 if(!subject||pinned())return
 plan=subject.landscape?scenePlan(subject.landscape):planFrames(scene,w/h,ratio,subject,mode)
 const i=index??plan.pick
 drawPreviews($('aside'),source,plan.proposals,i)
 choose(i)
}
function installShot(info,raw=read(),index){
 if(requireReset())return
 scanAfter=0
 scene=raw;subject=info;point={...info.p}
 shot={misses:0,lost:false}
 rebuild(index)
 if(stream){
   if(nextZoom>1){
     const width=crop.width/nextZoom,height=crop.height/nextZoom
     const center=info.landscape?{x:crop.x+crop.width/2,y:crop.y+crop.height/2}:info.p
     outline=crop={x:clamp(center.x-width/2,0,1-width),y:clamp(center.y-height/2,0,1-height),width,height}
   }
   rememberView(raw)
   update()
   if(!shot.pin.visible)notice('Reset and aim at more detail')
 }
}
function autoPick(){
 const raw=read(),p=source===sample?{x:.596,y:.579}:salient(...raw)
 installShot({p:p||middle(),neutral:!p},raw)

}
function clearShot(){
 scanAfter=0;subject=point=shot=target=plan=null
 document.body.classList.remove('returning')
 $('#memory').width=1
 nextZoom=1
 crop=outline={...whole};zoom=1;viewMoving=false;clearLock()
 for(const b of all('aside [data-view]')){
   b.classList.remove('active');b.setAttribute('aria-pressed',false)
   b.querySelector('canvas').width=1
 }
 update()
}
$('#newshot').onclick=()=>{
 cancelTimer();scanID++;stopScan();drag=null
 clearShot()
 notice(stream?'Tap a spot, Auto or AI to lock a new view':'Tap a subject, or choose AI frame or Scene AI')
}
$('#pinAuto').onclick=()=>{if(stream&&!shot)autoPick()}
$('#auto').onclick=()=>{
 if(requireReset())return
 if(!shot){autoPick();return}
 if(!viewMoving&&choice===plan.pick){notice('Suggested crop already applied');return}
 choose(plan.pick)
}
all('aside [data-view]').forEach(b=>b.onclick=()=>{
 if(requireReset())return
 if(stream&&!plan){const raw=read();installShot({p:salient(...raw)||middle()},raw,+b.dataset.view);return}
 if(!plan)autoPick()
 choose(+b.dataset.view)
})
function analyze(){
 if(scanAfter&&performance.now()>=scanAfter&&!drag){autoPick();return}
 if(pinned())trackView(read())
}
function schedule(){
 clearInterval(loop)
 if(stream)loop=setInterval(()=>{
   if(!dlg.open&&!document.hidden&&video.readyState>=2&&!quiet)analyze()
 },prefs.power?160:65)
}
function init(src,label){
 version++;scanID++;drag=null
 if(dlg.open)dlg.close()
 if(source!==src){source.hidden=true;if(source!==video&&source!==sample)source.remove()}
 source=src;kind=label;source.hidden=false
 if(!src.parentNode)frame.prepend(src)
 w=src.videoWidth||src.naturalWidth;h=src.videoHeight||src.naturalHeight
 setText('#status',label)
 $('#status').disabled=!!stream
 $('#status').setAttribute('aria-label',stream?'Live camera':'Choose practice photo')
 document.body.classList.toggle('camera',!!stream)
 $('.dock').hidden=!!stream;$('#live').hidden=!stream;$('#delay').hidden=!stream
 ev=0;stopLevel();clearShot()
 if(stream){scanAfter=performance.now()+900;syncLock();guide()}
 else autoPick()
 schedule()
}
function zoomTo(z){
 if(requireReset())return
 if(stream){nextZoom=z;update();notice(z+'× for the next frame');return}
 if(!shot)return
 const c={x:crop.x+crop.width*.5,y:crop.y+crop.height*.5}
 zoom=z
 const width=outline.width/z,height=outline.height/z
 crop={x:clamp(c.x-width/2,0,1-width),y:clamp(c.y-height/2,0,1-height),width,height}
 viewMoving=true;update()
}
all('[data-z]').forEach(b=>b.onclick=()=>zoomTo(+b.dataset.z))
$('#grid').onclick=()=>{grid=!grid;update()}
$('#expand').onclick=()=>{document.body.classList.toggle('big');update()}
document.onkeydown=e=>{if(e.key==='Escape'&&!dlg.open){document.body.classList.remove('big');update()}}
$('#ratio').onclick=()=>{
 if(requireReset())return
 const ratios=[['1:1',1],['3:4',.75],['4:3',4/3],['9:16',9/16],['16:9',16/9],['Original',w/h]]
 modal('Aspect ratio',ratios.map(([l],i)=>'<button data-r="'+i+'">'+l+'</button>').join('')+'<p>Changes the output shape and resets the crop. Use Wide at the original ratio to include the entire image.</p>')
 all('[data-r]').forEach(b=>b.onclick=()=>{
   const [label,num]=ratios[b.dataset.r];ratio=num;setText('#ratio',label)
   if(!stream){if(label==='Original'){if(!plan)autoPick();rebuild(0)}else rebuild()}
   dlg.close()
 })
}
function setLight(v){
 ev=+v
 all('.choices canvas').forEach(c=>c.style.filter='brightness('+2**ev+')')
 update()
}
$('#light').oninput=e=>setLight(e.target.value)
$('#zero').onclick=()=>setLight(0)
frame.onpointerdown=e=>{
 if(!w||!e.isPrimary||countJob||requireReset())return
 frame.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,rect:frame.getBoundingClientRect(),r:crop}
}
frame.onpointermove=e=>{
 if(!drag||!e.isPrimary)return
 const dx=(e.clientX-drag.x)/drag.rect.width,dy=(e.clientY-drag.y)/drag.rect.height
 if(Math.hypot(dx,dy)<.012&&!drag.moved)return
 drag.moved=true
 if(!shot||stream)return
 const r=drag.r
 crop={...r,x:clamp(r.x-dx/zoom,0,1-r.width),y:clamp(r.y-dy/zoom,0,1-r.height)}
 viewMoving=true;renderOverlay()
}
frame.onpointercancel=()=>{drag=null;update()}
frame.onpointerup=e=>{
 if(!drag||!e.isPrimary)return
 const gesture=drag;drag=null
 if(!gesture.moved){
   if(shot)return notice('Frame locked. Tap New shot to choose another subject.')
   const r=gesture.rect
   installShot({p:{x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}})
 }else update()
}
function release(){
 cancelTimer();stopLevel()
 axes=null;window.removeEventListener('deviceorientation',orientation)
 clearInterval(loop);session++
 if(stream)stream.getTracks().forEach(t=>t.stop())
 stream=null;video.srcObject=null;video.hidden=true
}
function back(){
 release();document.body.classList.remove('big')
 const prev=lastStill||[sample,'Sample photo'];lastStill=null
 init(...prev)
}
async function openCamera(side){
 if(!stream)lastStill=[source,kind]
 release()
 const attempt=session
 try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Unavailable')
   notice('Starting camera…')
   const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:side},width:{ideal:prefs.quality?3840:1920},height:{ideal:prefs.quality?2160:1080},frameRate:{ideal:24,max:30}}})
   if(attempt!==session||document.hidden){s.getTracks().forEach(t=>t.stop());if(attempt===session)back();return}
   stream=s;video.srcObject=s;video.muted=true
   video.hidden=false;video.style.opacity=0

   await video.play()
   if(attempt!==session)return
   const track=s.getVideoTracks()[0]
   facing=track.getSettings().facingMode||side
   track.onended=()=>{if(session===attempt){back();notice('Camera disconnected')}}
   window.addEventListener('deviceorientation',orientation)
   document.body.classList.add('big')
   video.style.opacity=1;init(video,'Live');notice('Hold still for the first frame')
 }catch(e){
   if(attempt!==session)return
   back()
   modal('Camera unavailable','<p>'+(e.name==='NotAllowedError'?'Allow camera access in Safari’s Website Settings and try again.':'Check that your camera is available and close any other apps using it.')+'</p><p>Open this site directly in Safari. If camera access is restricted, take a photo with your phone and import it here.</p><button id="pick" class="primary">Choose photo</button>')
   $('#pick').onclick=()=>{dlg.close();$('#file').click()}
 }
}
$('#start').onclick=()=>openCamera(facing)
$('#stop').onclick=back
$('#flip').onclick=()=>{if(!requireReset())openCamera(facing==='environment'?'user':'environment')}
video.onresize=()=>{
 if(!stream||source!==video||!video.videoWidth||!video.videoHeight)return
 if(video.videoWidth===w&&video.videoHeight===h)return
 w=video.videoWidth;h=video.videoHeight;version++
 if(pinned()){
   shot.pin.missing=true;shot.pin.misses=2;shot.pin.visible=false;shot.lost=true
   cancelTimer()
 }else if(dlg.open){dlg.close();notice('Camera view changed. Scan again.')}
 update()
}
window.addEventListener('pagehide',()=>{if(stream)back()})
document.onvisibilitychange=()=>{if(document.hidden&&stream&&!quiet)back()}
$('#import').onclick=()=>$('#file').click()
async function loadFile(file){
 const url=URL.createObjectURL(file),img=new Image()
 try{
   img.src=url;await img.decode()
   if(!img.naturalWidth)throw Error()
   init(img,'Imported');notice('Drag the photo to fine-tune the frame')
 }catch{notice('Could not read photo. Try a JPEG or PNG.')}
 finally{URL.revokeObjectURL(url)}
}
$('#file').onchange=e=>{const f=e.target.files[0];if(f)loadFile(f);e.target.value=''}
function exportPhoto(){
 const out=document.createElement('canvas')
 const a=crop.width*w,b=crop.height*h,scale=Math.min(1,4096/Math.max(a,b),Math.sqrt(12000000/(a*b)))
 out.width=Math.max(1,Math.round(a*scale));out.height=Math.max(1,Math.round(b*scale))
 const c=out.getContext('2d'),gain=2**ev
 if(!c)throw Error()
 c.imageSmoothingQuality='high'
 if('filter' in c)c.filter='brightness('+gain+')'
 c.drawImage(source,w*crop.x,h*crop.y,a,b,0,0,out.width,out.height)
 if(ev&&!('filter' in c)){
   const lut=Uint8ClampedArray.from({length:256},(_,i)=>i*gain)
   for(let y=0;y<out.height;y+=128){
     const strip=c.getImageData(0,y,out.width,Math.min(out.height-y,128)),d=strip.data
     for(let i=0;i<d.length;i+=4){d[i]=lut[d[i]];d[i+1]=lut[d[i+1]];d[i+2]=lut[d[i+2]]}
     c.putImageData(strip,0,y)
   }
 }
 return new Promise((resolve,reject)=>out.toBlob(blob=>{
   const size=out.width+' × '+out.height
   out.width=out.height=1
   blob?resolve({blob,size}):reject(Error())
 },'image/jpeg',.95))
}
async function save(){
 if(quiet||!w)return
 if(pinned()){
   trackView(read())
   if(!shot.pin.visible)return notice('Return to the locked view to capture')
 }
 if(!shot)return notice('Tap a subject, or choose AI frame or Scene AI first')
 quiet=true
 try{
   const {blob,size}=await exportPhoto()
   saveURL=URL.createObjectURL(blob)
   const file=new File([blob],'Sightline-'+Date.now()+'.jpg',{type:blob.type})
   modal('Your photo','<img alt="Captured photo" src="'+saveURL+'"><p>'+size+' · JPEG</p><a class="primary" download="'+file.name+'" href="'+saveURL+'">Download</a> <button id="share">Share</button><p>On iPhone, press and hold the photo to save it to Photos.</p>')
   $('#share').hidden=!navigator.canShare?.({files:[file]})
   $('#share').onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')$('#share').textContent='Use Download'}}
 }catch{notice('Unable to save. Try a smaller image.')}
 finally{quiet=false}
}
let delaySeconds=0,countJob=null
function cancelTimer(){
 clearInterval(countJob);countJob=null;$('#countdown').hidden=true
 $('#snap').setAttribute('aria-label','Capture photo')
}
$('#delay').onclick=()=>{
 cancelTimer()
 delaySeconds=delaySeconds===0?3:delaySeconds===3?10:0
 $('#delay').classList.toggle('active',delaySeconds>0)
 setText('#delay span',delaySeconds?delaySeconds+'s':'')
 notice(delaySeconds?delaySeconds+' second timer. Tap the shutter again to cancel.':'Timer off')
}
$('#save').onclick=save
$('#snap').onclick=()=>{
 if(countJob){cancelTimer();return}
 if(!shot||!delaySeconds)return save()
 let left=delaySeconds
 $('#snap').setAttribute('aria-label','Cancel countdown')
 $('#countdown').hidden=false;setText('#countdown',String(left))
 countJob=setInterval(()=>{
   if(dlg.open||!stream||!shot||document.hidden){cancelTimer();return}
   if(--left===0){cancelTimer();save()}
   else setText('#countdown',String(left))
 },1000)
}
$('#settings').onclick=()=>{
 modal('Settings',Object.entries({guide:'Show direction prompts',power:'Analyze fewer frames to save power',quality:'Request high resolution on camera start'}).map(([k,v])=>'<label>'+v+'<input type="checkbox" data-pref="'+k+'" '+(prefs[k]?'checked':'')+'></label>').join('')+
 '<p>Photos stay on this device. Only these settings are saved.</p><p>'+(offline?'Offline files cached in this browser.':'Offline files unavailable. Keep an internet connection.')+'</p><button id="restore">Load sample photo</button>')
 all('[data-pref]').forEach(box=>box.onchange=()=>{
   prefs[box.dataset.pref]=box.checked;try{localStorage.setItem('sightline',JSON.stringify(prefs))}catch{}
   schedule();update()
 })
 $('#restore').onclick=practice
}
$('#tips').onclick=()=>{
 if(!w||!crop)return
 if(pinned()){trackView(read());if(!shot.pin.visible)return}
 const preview=document.createElement('canvas')
 preview.className='tipPhoto'
 preview.width=Math.max(1,Math.round(540*Math.min(shot?ratio:w/h,1)))
 preview.height=Math.max(1,Math.round(540*Math.min(shot?1/ratio:h/w,1)))
 const draw=c=>c.drawImage(source,w*crop.x,h*crop.y,w*crop.width,h*crop.height,0,0,c.canvas.width,c.canvas.height)
 draw(preview.getContext('2d'))
 preview.style.filter='brightness('+2**ev+')'
 const thumb=document.createElement('canvas')
 thumb.width=Math.max(8,Math.round(160*Math.min(shot?ratio:w/h,1)))
 thumb.height=Math.max(8,Math.round(160*Math.min(shot?1/ratio:h/w,1)))
 const c=thumb.getContext('2d')
 draw(c)
 const pixels=c.getImageData(0,0,thumb.width,thumb.height).data
 if(ev)for(let i=0;i<pixels.length;i++)if(i%4!==3)pixels[i]*=2**ev
 let detail=point&&!shot?.lost&&!shot?.misses?project(point,crop):null
 if(subject?.landscape||detail&&(detail.x<0||detail.y<0||detail.x>1||detail.y>1))detail=null
 const tips=critique(pixels,thumb.width,thumb.height,detail,targetFor(detail||middle(),mode))
 if(subject?.landscape){
   const {report}=subject.landscape
   tips.pop()
   if(tips[1]?.title==='Check the outline')tips[1]={title:'Check the corners',body:'Look around all four corners for distracting slivers of branches, signs or bright sky.'}
   tips.unshift({title:report.name,body:sceneAdvice(report,plan.proposals[choice],viewMoving)})
 }
 addInsights(tips,pixels,thumb.width,thumb.height)
 modal('Photo tips',tips.map(t=>'<section class="tip"><h3>'+t.title+'</h3><p>'+t.body+'</p></section>').join(''))
 content.prepend(preview)
 dlg.scrollTop=0
}

function previewChoices(){
 return '<div class="choices">'+labels.map((l,i)=>'<button data-view="'+i+'"><canvas></canvas>'+l+'</button>').join('')+'</div>'
}
function compare(photo,raw,objects,note){
 modal('Choose a frame','<p id="aiNote"></p><div class="choicebar"></div><canvas class="tipPhoto" id="large"></canvas>'+previewChoices()+'<p id="decision"></p><button class="primary" id="use">Use frame</button>')
 setText('#aiNote',note)
 let info,ideas,selected
 function select(i){
   selected=i
   drawPreviews(content,photo,ideas.proposals,i)
   const image=imageCanvas(photo,ideas.proposals[i].rect,540)
   const large=$('#large')
   large.width=image.width;large.height=image.height;large.style.filter='brightness('+2**ev+')'
   large.getContext('2d').drawImage(image,0,0)
   setText('#decision',(ideas.pick===i?'Suggested · ':'')+['Keep more of the scene around your subject.','Balance subject placement with space for context.','Reduce the background to emphasize your subject.'][i])
   setText('#use','Use '+labels[i].toLowerCase()+' frame')
 }
 function setSubject(obj){
   info=obj
   ideas=planFrames(raw,w/h,ratio,info,mode)
   all('.choicebar button').forEach((b,i)=>b.classList.toggle('active',objects[i]===obj))
   select(ideas.pick)
 }
 const counts={}
 for(const obj of objects){
   if(!obj.label)continue
   const btn=document.createElement('button')
   counts[obj.label]=(counts[obj.label]||0)+1
   btn.textContent=obj.label+(counts[obj.label]>1?' '+counts[obj.label]:'')+' · '+Math.round(obj.confidence*100)+'%'
   btn.onclick=()=>setSubject(obj)
   $('.choicebar').append(btn)
 }
 all('#content [data-view]').forEach(b=>b.onclick=()=>select(+b.dataset.view))
 setSubject(objects[0])
 $('#use').onclick=()=>{
   installShot(info,raw,selected)
   if(pinned())trackView(read())
   dlg.close()
   notice(pinned()&&!shot.pin.visible?'Return to the locked view':'Frame locked')
 }
}
async function aiFrame(){
 if(!w||requireReset())return
 const id=++scanID,v=version
 const valid=()=>id===scanID&&v===version&&dlg.open&&!!$('#loading')
 modal('AI frame','<p id="loading">Loading the on-device subject detector…</p><p>The first scan downloads about 20 MB for local detection. Photos stay on your device.</p><button id="basic">Use quick analysis</button>')
 const quick=msg=>{
   if(!valid())return
   const raw=read()
   compare(imageCanvas(source,whole,960),raw,[{p:salient(...raw)||middle()}],msg)
 }
 $('#basic').onclick=()=>quick('Quick analysis uses contrast and color to suggest a subject.')
 let timeout
 try{
   const model=await Promise.race([getDetector(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Loading timeout')),75000)})])
   if(!valid())return
   setText('#loading','Looking for a subject…')
   const photo=imageCanvas(source,whole,960),raw=read()
   const objects=normalizeDetections(await model.detect(photo,8,.38),photo.width,photo.height)
   if(!valid())return
   if(!objects.length){
     modal('No clear subject','<p>Analyze the whole view with Scene AI, or use a quick crop based on color and contrast.</p><button class="primary" id="wholeView">Analyze scene</button><button id="quickColor">Quick crop</button>')
     $('#wholeView').onclick=()=>scanScene(photo,raw)
     $('#quickColor').onclick=()=>compare(photo,raw,[{p:salient(...raw)||middle()}],'Using local color and contrast.')
     return
   }
   compare(photo,raw,objects,'COCO-SSD found '+objects.length+(objects.length===1?' subject.':' subjects. Pick one to recompose.')+' Percentages show detection confidence.')
 }catch(e){
   console.warn('Subject detection unavailable',e)
   quick('AI is unavailable. These crops use local color and contrast. You can retry with AI frame.')
 }finally{clearTimeout(timeout)}
}
$('#ai').onclick=$('#quickAI').onclick=aiFrame

function addInsights(tips,d,a,b){
 const {level,diagonal}=sceneLines(d,a,b)
 const effective=Math.sqrt((w*h)/(w*h*crop.width*crop.height))
 if(effective>1.85)tips.push({title:'Keep more detail',body:'This crop uses '+Math.round(100*crop.width*crop.height)+'% of the source pixels. Try Wide, or move closer and shoot again at 1×.'})
 if(level){
   const tilt=Math.abs(level.angle)
   tips.push({title:'Check the horizon',body:tilt>1?'A long edge slopes '+tilt+'° '+(level.angle>0?'down':'up')+' to the right. If it is the horizon, level the camera until it looks horizontal.':'A strong horizontal edge looks level. Keep it away from the center unless you want a reflection or symmetry.'})
 }
 if(diagonal)tips.push({title:'Follow the diagonal',body:'A line slopes '+(diagonal.angle>0?'down':'up')+' to the right. Try shifting sideways so it leads from a corner toward your subject.'})
 if(subject?.landscape||!subject?.bounds||shot?.lost||shot?.misses)return
 const r=subject.bounds,dx=point.x-subject.p.x,dy=point.y-subject.p.y
 const before=project({x:r.x+dx,y:r.y+dy},crop),after=project({x:r.x+r.width+dx,y:r.y+r.height+dy},crop)
 const cut=Math.min(before.x,before.y,1-after.x,1-after.y)<.015
 const person=subject.label==='person'
 const size=Math.max(after.y-before.y,after.x-before.x)
 let body=cut?'The detected outline touches the crop. Try Wide or step back to give it room.':person?'Try keeping the camera at chest height for a standing portrait. Watch the top margin and leave room in the direction of the gaze.':'Try lowering your camera to the height of the subject to separate its outline from the ground.'
 if(size<.27)body+=' For a closer view, move nearer or try an optical telephoto lens in the native camera. Digital zoom here crops pixels.'
 tips.unshift({title:person?'Portrait framing':'Subject placement',body})
}
function setLevel(angle,caption){
 $('#spirit span').style.transform='rotate('+angle+'deg)'
 setText('#spirit output',caption)
 $('#spirit').hidden=false
}
function stopLevel(){
 levelOn=false;window.removeEventListener('deviceorientation',tilt)
 $('#level').setAttribute('aria-pressed','false');$('#spirit').hidden=true
}
let smoothAngle=null
function tilt(e){
 if(!levelOn||e.beta==null||e.gamma==null)return
 const rad=Math.PI/180
 const x=Math.sin(e.gamma*rad)*Math.cos(e.beta*rad),y=Math.sin(e.beta*rad)
 if(Math.hypot(x,y)<.14)return
 const theta=Math.atan2(x,y)/rad+(screen.orientation?.angle??window.orientation??0)
 const norm=((theta%180)+270)%180-90
 smoothAngle=smoothAngle==null?norm:.75*smoothAngle+.25*norm
 const value=Math.round(smoothAngle)
 setLevel(-value,Math.abs(value)<=1?'Level':Math.abs(value)+'° tilt')
}
$('#level').onclick=async()=>{
 if(levelOn)return stopLevel()
 levelOn=true;smoothAngle=null;$('#level').setAttribute('aria-pressed','true')
 const estimate=()=>{
   if(!levelOn||smoothAngle!=null)return
   const line=sceneLines(...read()).level
   setLevel(line?.angle||0,line?'Edge · '+line.angle+'°':'Level reference')
 }
 if(!stream)return estimate()
 try{
   if(window.DeviceOrientationEvent?.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return estimate()
   if(!levelOn)return
   window.addEventListener('deviceorientation',tilt)
   setTimeout(estimate,800)
 }catch{estimate()}
}
function controls(){
 modal('Shot controls','<div class="choicebar">'+Object.keys(ruleNames).map(m=>'<button data-mode="'+m+'">'+ruleNames[m]+'</button>').join('')+'</div>'+previewChoices()+'<p>Exposure <span id="amount"></span></p><div class="slider"><input id="adjustLight" aria-label="Photo brightness" type="range" min="-2" max="2" step=".1"></div><button id="restoreCrop">Auto frame</button> <button class="primary" id="done">Done</button>')
 function refresh(){
   $('#restoreCrop').hidden=pinned()
   $('#content .choicebar').hidden=pinned()
   $('#content .choices').hidden=pinned()||!plan
   all('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))
   if(plan)drawPreviews(content,source,plan.proposals,choice)
   else $('#content .choices').hidden=true
   $('#adjustLight').value=ev;$('#adjustLight').style.setProperty('--pos',(ev+2)*25+'%')
   setText('#amount',ev.toFixed(1)+' EV')
 }
 all('[data-mode]').forEach(b=>b.onclick=()=>{if(requireReset())return;mode=b.dataset.mode;grid=true;if(stream)update();else if(!plan)autoPick();else rebuild();refresh()})
 all('#content [data-view]').forEach(b=>b.onclick=()=>{choose(+b.dataset.view);refresh()})
 $('#restoreCrop').onclick=()=>{$('#auto').click();$('#content .choices').hidden=false;refresh()}
 $('#adjustLight').oninput=e=>{setLight(e.target.value);setText('#amount',ev.toFixed(1)+' EV');e.target.style.setProperty('--pos',(ev+2)*25+'%')}
 $('#done').onclick=()=>dlg.close()
 refresh()
}
$('#rule').onclick=$('#adjust').onclick=controls
$('#help').onclick=()=>modal('Using Sightline','<h3>One large frame</h3><p>The bright area inside the corners is your final crop. For still photos, drag the image or choose a zoom. Choose New shot, then tap a subject. In camera mode, tap the timer to cycle through 3 seconds, 10 seconds and off. For an uncropped photo choose Original in the aspect menu.</p><h3>Scene AI</h3><p>For a whole landscape, compare three frames with no target point. The map shows approximate DeepLab regions. Scene names come from the regions and colors. NIMA estimates the average human rating of each crop. The suggestion also weighs composition and clipping. Scans download model files from TensorFlow Hub and GitHub. Tap the sample menu to try a beach or mountain scene.</p><h3>AI frame</h3><p>Choose a detected subject and compare three crops before applying one. A trained detector recognizes common objects. Local rules evaluate margins, edges and subject placement. If detection fails, color and contrast guide the crop.</p><h3>Line up the shot</h3><p>The camera saves one reference view. The square follows that spot as you pan. If it disappears, match the preview to bring it back. Tap Reset before changing the view, zoom or lens. For direction hints, allow motion access using the level button before locking. The level uses motion sensors when permitted, otherwise a line estimate or a horizontal reference. Photo tips explains what to look at.</p><h3>Quality and privacy</h3><p>Zoom and brightness are digital. Live photos use video resolution. For more detail, import an original from Camera. JPEG exports are capped at 12 MP and 4096 pixels per side. AI frame downloads TensorFlow.js from jsDelivr and COCO-SSD weights from Google. No photos are sent.</p>')
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async r=>{
 offline=r.active?.scriptURL===new URL('sw.js',location.href).href&&!!await caches.match('./peak.jpg')
}).catch(()=>{})
let worker=null,jobTimer=null,lastMeter=0
function stopScan(){
 worker?.terminate();worker=null
 clearTimeout(jobTimer)
}
function practice(){
 modal('Practice photos','<div class="pair"><button class="practice" id="coast"><img src="palm.jpg" alt="">Palm beach</button><button class="practice" id="mountain"><img src="peak.jpg" alt="">Mountain lake</button></div><p>Try Scene AI on the beach, or AI frame on the hiker.</p>')
 $('#coast').onclick=()=>loadPractice('palm.jpg','Palm beach')
 $('#mountain').onclick=()=>loadPractice('peak.jpg','Sample photo')
}
async function loadPractice(url,name){
 const img=url==='peak.jpg'?sample:new Image()
 if(img!==sample){img.alt='Palm tree on a beach at sunset';img.src=url}
 try{
   await img.decode()
   if(!dlg.open||!$('#coast'))return
   release();lastStill=null;init(img,name)
 }catch{notice('Practice photo unavailable')}
}
$('#status').onclick=practice
function scenePlan(result){
 if(result.format===ratio&&result.mode===mode&&Math.abs(result.aspect-w/h)<.001){
   return {proposals:result.options,pick:result.pick,target:middle()}
 }
 const choices=scenePlans(result.mask||new Uint8Array(result.w*result.h),result.w,result.h,ratio,result.report,mode,w/h)
 return {proposals:choices,pick:rankFrames(choices),target:middle()}
}
function paintMap(canvas,photo,result){
 const {mask,w,h,report}=result
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d')
 ctx.drawImage(photo,0,0,w,h)
 const image=ctx.getImageData(0,0,w,h)
 const palette={}
 for(const r of report.regions)palette[r.id]=[1,3,5].map(i=>parseInt(r.color.slice(i,i+2),16))
 for(let k=0;k<mask.length;k++){
   const c=palette[mask[k]]||[60,60,60]
   for(let j=0;j<3;j++)image.data[k*4+j]=image.data[k*4+j]*.28+c[j]*.72
 }
 ctx.putImageData(image,0,0)
}
function sceneAdvice(report,option,adjusted=false){
 if(!adjusted&&option.cut>.018)return 'This crop cuts into the tree. Try a wider frame or change the aspect ratio.'
 return report.tip
}
function sceneResult(photo,raw,result){
 const {report,options,mask,pick}=result
 const scored=Number.isFinite(options[0].score)
 modal('Scene AI','<div class="row"><span id="resultName"></span><button id="mapToggle">Region map</button></div><canvas id="large" class="tipPhoto" role="img"></canvas><div id="legend"></div>'+previewChoices()+'<p id="decision"></p><p id="resultsHelp"></p><button class="primary" id="applyScene">Use frame</button>')
 dlg.classList.add('sceneResult')
 setText('#resultName',report.name)
 const mapBtn=$('#mapToggle'),preview=$('#large')
 mapBtn.hidden=!mask
 for(const region of report.regions){
   const tag=document.createElement('span')
   tag.textContent=region.name+' '+Math.round(region.part*100)+'%'
   tag.style.setProperty('--swatch',region.color)
   $('#legend').append(tag)
 }
 const status=[mask?'Areas refer to the full view.':'Region mapping unavailable.',scored?'NIMA ratings are estimates out of 10. The suggestion also considers framing.':'NIMA unavailable. Ranking by composition only.']
 if(ev!==0)status.push('Scores use the original brightness.')
 setText('#resultsHelp',status.join(' '))
 let chosen=pick,showMap=false
 function show(){
   const option=options[chosen]
   drawPreviews(content,photo,options,chosen)
   mapBtn.setAttribute('aria-pressed',showMap)
   mapBtn.textContent=showMap?'Crop preview':'Region map'
   if(showMap){
     paintMap(preview,photo,result);preview.style.filter='none'
     preview.setAttribute('aria-label','Color-coded region map of the entire view')
   }else{
     const img=imageCanvas(photo,option.rect,540)
     preview.width=img.width;preview.height=img.height
     preview.getContext('2d').drawImage(img,0,0)
     preview.style.filter='brightness('+2**ev+')'
     preview.setAttribute('aria-label',labels[chosen]+' crop')
   }
   const warning=sceneAdvice(report,option)
   setText('#decision',(chosen===pick?'Suggested · ':'')+warning)
   setText('#applyScene','Use '+labels[chosen].toLowerCase()+' frame')
 }
 mapBtn.onclick=()=>{showMap=!showMap;show()}
 all('#content [data-view]').forEach((b,i)=>{
   if(scored){
     const label=document.createElement('span');label.className='score'
     label.textContent=options[i].score.toFixed(2)+' / 10';b.append(label)
   }
   b.onclick=()=>{chosen=i;showMap=false;show()}
 })
 $('#applyScene').onclick=()=>{
   installShot({p:middle(),landscape:result},raw,chosen)
   if(pinned())trackView(read())
   dlg.close();notice(pinned()&&!shot.pin.visible?'Return to the locked view':'Scene locked')
 }
 show()
}
function scanScene(photo=imageCanvas(source,whole,1050),raw=read()){
 stopScan()
 const id=++scanID,started=version,format=ratio,aspect=w/h,rule=mode
 modal('Scene AI','<p id="scanStatus" role="status">Preparing your scene…</p><p>One image is analyzed on your device.'+(stream?' Keep the same view until you apply the crop.':'')+' The first scan downloads about 19 MB. You can close this window to cancel.</p><button id="skip">Use quick framing</button>')
 function valid(){return id===scanID&&dlg.open&&!!$('#scanStatus')}
 let finished=false
 function fallback(){
   if(!valid())return
   stopScan()
   const report={name:'Whole scene',regions:[],tip:'Compare the three crops by eye. No subject has been selected.',boundary:null,sky:0,stand:null}
   const options=scenePlans(new Uint8Array(128*96),128,96,format,report,rule,aspect)
   sceneResult(photo,raw,{options,pick:rankFrames(options),report,w:128,h:96,format,aspect,mode:rule})
 }
 $('#skip').onclick=fallback
 function fail(){
   if(!valid()||finished)return
   finished=true
   stopScan()
   setText('#scanStatus','The models could not finish. Check your connection or use quick framing.')
   const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>scanScene(photo,raw)
   content.append(retry)
 }
 const frameImage=imageCanvas(photo,whole,prefs.power?321:513)
 const pixels=new Uint8Array(frameImage.getContext('2d').getImageData(0,0,frameImage.width,frameImage.height).data.buffer)
 try{
   worker=new Worker('./scene-worker.js?v=6')
   worker.onerror=fail
   worker.onmessage=({data})=>{
     if(!valid()||finished)return
     if(started!==version){stopScan();dlg.close();notice('Camera view changed. Scan again.');return}
     if(data.status){setText('#scanStatus',data.status);return}
     if(data.failed)return fail()
     stopScan()
     sceneResult(photo,raw,{...data,format,aspect,mode:rule})
   }
   worker.postMessage({pixels,w:frameImage.width,h:frameImage.height,aspect,format,rule},[pixels.buffer])
   jobTimer=setTimeout(fail,110000)
 }catch{fail()}
}
$('#scene').onclick=$('#quickScene').onclick=()=>{if(w&&!requireReset())scanScene()}

if(sample.complete&&sample.naturalWidth)init(sample,kind)
else sample.onload=()=>{if(source===sample)init(sample,'Sample photo')}
