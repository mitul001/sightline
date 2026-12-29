const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s)
const sample=$('#sample'),video=$('video'),stage=$('#stage'),frame=$('#frame'),dlg=$('dialog'),content=$('#content')
const middle=()=>({x:.5,y:.5}),buf=document.createElement('canvas'),ctx=buf.getContext('2d',{willReadFrequently:true})
let source=sample,kind='Sample photo',w,h,ratio,zoom=1,center=middle(),crop,point,target,mode='thirds',coach=true,grid=true,ev=0,undo
let shot=null,scanAfter=0,stream,facing='environment',loop,timer,session=0,saveURL,offline=false,lastStill,quiet=false
const prefs={power:false,quality:true,guide:true}
try{Object.assign(prefs,JSON.parse(localStorage.getItem('sightline')))}catch{}
function notice(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3300)}
function modal(title,html){
 $('#title').textContent=title;content.innerHTML=html
 if(!dlg.open)dlg.showModal()
}
$('#close').onclick=()=>dlg.close()
dlg.onclose=()=>{if(saveURL)URL.revokeObjectURL(saveURL);saveURL=null;content.replaceChildren()}
dlg.onclick=e=>{if(e.target===dlg&& !inside(e,dlg.getBoundingClientRect()))dlg.close()}
function inside(e,r){return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom}
function base(){return windowFor(w,h,ratio,1,middle())}
function update(){
 if(!w)return
 stage.style.setProperty('--aspect',ratio)
 const width=Math.min(stage.clientWidth,stage.clientHeight*ratio)
 viewWidth=width;viewHeight=width/ratio
 frame.style.setProperty('--box',clamp(Math.min(viewWidth,viewHeight)*.165,40,110)+'px')
 frame.style.width=width+'px';frame.style.height=width/ratio+'px'
 crop=windowFor(w,h,ratio,zoom,center)
 Object.assign(source.style,{width:100/crop.width+'%',height:100/crop.height+'%',left:-100*crop.x/crop.width+'%',top:-100*crop.y/crop.height+'%',filter:'brightness('+2**ev+')'})
 $('#light').style.setProperty('--pos',(ev+2)*25+'%')
 $('#light').value=ev;$('#ev').textContent=(ev>0?'+':'')+ev.toFixed(1)+' EV'
 $('#lines').hidden=!grid
 $('#lines').className=mode;$('#lines').style.setProperty('--g',mode==='thirds'?'33.3333%':'38.2%')
 $('#grid').setAttribute('aria-pressed',grid)
 $('#coach').setAttribute('aria-checked',coach)
 all('[data-mode]').forEach(b=>{const v=b.dataset.mode===mode;b.classList.toggle('active',v);b.setAttribute('aria-pressed',v)})
 all('[data-z]').forEach(b=>{

   b.textContent=b.dataset.z+'×'
   b.classList.toggle('active',zoom===+b.dataset.z)
 })
 $('#auto span').textContent=undo?'Undo framing · '+zoom.toFixed(2)+'×':'Auto frame'
 guide()
 if(!stream)histogram()
}
new ResizeObserver(update).observe(stage)
function place(id,p){
 const el=$(id);el.hidden=!p
 if(p){el.style.left=p.x*100+'%';el.style.top=p.y*100+'%'}
}
let lockStart=null,locked=false,viewWidth=0,viewHeight=0
function clearLock(){lockStart=null;locked=false}
function drawSquares(p){
 place('#mark',stream?null:p)
 place('#goal',coach?target:null)
 const line=$('#trail')
 line.hidden=true
 if(stream||!p||locked)return
 const x=(target.x-p.x)*viewWidth,y=(target.y-p.y)*viewHeight
 const length=Math.hypot(x,y)
 if(length<22)return
 place('#trail',p)
 line.style.width=length-16+'px'
 line.style.transform='translateY(-1px) rotate('+Math.atan2(y,x)+'rad) translateX(8px)'
}
function cue(el,symbol,angle){
 if(el.dataset.current!==symbol){icon(el,symbol);el.dataset.current=symbol}
 el.style.transform='rotate('+angle+'deg)'
}
function guide(){
 const p=point&&project(point,crop)
 const visible=p&&p.x>=0&&p.y>=0&&p.x<=1&&p.y<=1
 const lost=shot?.lost
 const valid=coach&&visible&&!lost
 const selecting=!target
 const pin=!coach?'Paused':selecting?(scanAfter?'Scanning':'Pick a point'):'Shot locked'
 if($('#pin').textContent!==pin)$('#pin').textContent=pin
 const button=selecting?'Auto pick':'Find new shot'
 if($('#newshot span').textContent!==button)$('#newshot span').textContent=button
 let head='Tap your subject',desc='Tap the detail you want to frame, or choose Auto pick.',symbol='focus',angle=0
 if(!valid){
   clearLock()
   if(!coach){head='Coach paused';desc='Turn on the coach for framing suggestions.'}
   else if(scanAfter){head='Finding a shot';desc='Hold the camera still for a moment.'}
   else if(target){head='Align by eye';desc='The subject is out of view or tracking is uncertain. Your square stays fixed until you choose Find new shot.'}
 }else{
   const a=aim(p,target,ratio,!!stream,locked)
   if(shot?.misses)a.close=false
   if(!a.close)clearLock()
   else{
     lockStart??=performance.now()
     locked=!stream||performance.now()-lockStart>=350
   }
   const goal=mode==='center'?'center':mode==='golden'?'golden ratio intersection':'thirds intersection'
   if(shot?.misses){head='Hold steady';desc='Checking the original subject. The square stays fixed.'}
   else if(locked){
     head=stream?'Ready to shoot':'Frame aligned'
     symbol='check'
     desc=stream?'Your subject is in the fixed square. Tap the shutter.':'Your subject is near the '+goal+'. Save the photo or try another composition.'
   }else if(a.close){
     head='Hold steady';desc='Keep the subject inside the square for a moment.'
   }else{
     const limit=!stream&&fit(point,target,base()).zoom>=2.5
     head=(stream?(a.dir==='up'||a.dir==='down'?'Tilt ':'Move '):'Drag ')+a.dir
     symbol='arrow';angle=a.angle
     desc=stream?'Follow the arrow to bring the original subject into the fixed square.':limit?'This subject is near the edge. Try another point if the crop reaches its limit.':'Drag the white dot into the fixed square, or use Auto frame.'
   }
 }
 const state=locked?'ready':lockStart!==null?'hold':'aim'
 if(document.body.dataset.lock!==state)document.body.dataset.lock=state
 drawSquares(valid?p:null)
 cue($('#direction'),symbol,angle)
 cue($('#hint i'),symbol,angle)
 if($('#action').textContent!==head)$('#action').textContent=head
 if($('#why').textContent!==desc)$('#why').textContent=desc
 if($('#hint span').textContent!==head)$('#hint span').textContent=head
 $('#hint').classList.toggle('low',!!(target&&target.y<.39))
 $('#hint').hidden=!coach||!prefs.guide
 $('#auto').hidden=!coach||(!valid&&!undo)
 $('#quick').hidden=!stream||$('#auto').hidden||(!undo&&locked)
 if($('#quick').dataset.undo!==String(!!undo)){
   $('#quick').dataset.undo=String(!!undo)
   $('#quick').setAttribute('aria-label',undo?'Undo framing':'Auto frame')
   icon($('#quick i'),undo?'reset':'focus')
 }
}
function read(){
 const scale=128/Math.max(w,h)
 const a=Math.max(24,Math.round(w*scale)),b=Math.max(24,Math.round(h*scale))
 if(buf.width!==a||buf.height!==b){buf.width=a;buf.height=b}
 ctx.drawImage(source,0,0,a,b)
 return [ctx.getImageData(0,0,a,b).data,a,b]
}
function anchor(p,raw){
 if(target||!p)return
 clearLock()
 scanAfter=0
 point={...p}
 target=Object.freeze(targetFor(project(point,crop),mode))
 shot={rawPoint:{...p},position:point,ref:stream?patch(...raw,p):null,misses:0,lost:false}
}
function forgetShot(){
 scanAfter=0
 shot=point=target=null
 undo=null
 clearLock()
}
function pick(raw){
 if(target)return
 const [,a,b]=raw
 const full=crop.width===1&&crop.height===1
 if(full){
   anchor(source===sample?{x:.596,y:.579}:salient(...raw),raw)
 }else{
   const x=Math.floor(crop.x*a),y=Math.floor(crop.y*b)
   const width=Math.floor(a*crop.width),height=Math.floor(b*crop.height)
   const part=ctx.getImageData(x,y,width,height)
   const found=salient(part.data,width,height)
   if(found)anchor({x:(x+found.x*width)/a,y:(y+found.y*height)/b},raw)
 }
}
$('#newshot').onclick=()=>{
 if(!w)return
 coach=true
 if(target){
   forgetShot()
   notice('Tap your subject or choose Auto pick')
 }else{
   scanAfter=0
   pick(read())
   if(!target)notice('Tap a detail to set the square')
 }
 update()
}
function histogram(raw=read()){
 const [d,a,b]=raw,bins=new Uint16Array(80),gain=2**ev
 let n=0,bright=0,black=0
 for(let j=Math.floor(b*crop.y);j<b*(crop.y+crop.height);j++)for(let i=Math.floor(a*crop.x);i<a*(crop.x+crop.width);i++){
   const k=(j*a+i)*4
   const lum=.2126*Math.min(255,d[k]*gain)+.7152*Math.min(255,d[k+1]*gain)+.0722*Math.min(255,d[k+2]*gain)
   bins[Math.floor(lum*80/256)]++;n++;if(lum>=251)bright++;if(lum<9)black++
 }
 const c=$('canvas').getContext('2d'),peak=Math.max(...bins,1)
 c.clearRect(0,0,600,120);c.fillStyle='#adb2b7'
 bins.forEach((v,i)=>{const size=112*(v/peak)**.67;c.fillRect(i*7.5,120-size,6.5,size)})
 $('#lightTip').textContent=bright/n>.04?'Bright areas are clipping. Try −0.3 EV.':black/n>.19?'Deep shadows. Try raising brightness.':'Highlights look balanced.'
}
function analyze(){
 if(document.body.classList.contains('big')&&(!coach||shot?.lost||(!shot&&!scanAfter)))return
 const raw=read()
 if(scanAfter&&performance.now()>=scanAfter&&!target){
   scanAfter=0
   pick(raw)
 }else if(coach&&stream&&shot?.ref&&!shot.lost){
   followShot(shot,raw)
 }
 guide()
 if(!document.body.classList.contains('big'))histogram(raw)
}
function schedule(){
 clearInterval(loop)
 if(stream)loop=setInterval(()=>{if(!dlg.open&&!document.hidden&&video.readyState>=2&&!quiet)analyze()},prefs.power?420:155)
}
function init(src,label){
 if(source!==src){source.hidden=true;if(source!==video&&source!==sample)source.remove()}
 source=src;kind=label;source.hidden=false
 if(!src.parentNode)frame.prepend(src)
 w=src.videoWidth||src.naturalWidth;h=src.videoHeight||src.naturalHeight
 $('#status').textContent=label
 document.body.classList.toggle('camera',!!stream)
 $('.dock').hidden=!!stream;$('#live').hidden=!stream
 zoom=1;center=middle();ev=0;forgetShot();ratio=w/h
 $('#ratio').textContent=Math.abs(ratio-4/3)<.01?'4:3':Math.abs(ratio-.75)<.01?'3:4':'Original'
 crop=base()
 const raw=read()
 if(stream)scanAfter=performance.now()+650
 else pick(raw)
 update();histogram(raw);schedule()
}
if(sample.complete&&sample.naturalWidth)init(sample,kind)
else sample.onload=()=>{if(source===sample)init(sample,'Sample photo')}
function resetFrame(){
 clearLock()
 center=middle();zoom=1;undo=null;crop=base()

}
$('#reset').onclick=()=>{
 ratio=w/h;ev=0;resetFrame()
 $('#ratio').textContent='Original'
 update();notice('Crop and exposure reset')
}
$('#coach').onclick=()=>{
 coach=!coach

 update()
}
$('#grid').onclick=()=>{grid=!grid;update()}
$('#expand').onclick=()=>{document.body.classList.toggle('big');update()}
document.onkeydown=e=>{if(e.key==='Escape'&&!dlg.open)document.body.classList.remove('big')}
all('[data-mode]').forEach(b=>b.onclick=()=>{
 if(target&&b.dataset.mode!==mode){
   modal('Change composition?', '<p>Your guide is locked. Start a new shot to switch to '+b.textContent.trim()+' and set a new square.</p><button class="primary" id="switchMode">Find new shot</button>')
   $('#switchMode').onclick=()=>{dlg.close();forgetShot();mode=b.dataset.mode;coach=true;grid=true;resetFrame();pick(read());update()}
   return
 }
 mode=b.dataset.mode;coach=true;grid=true;update()
})
all('[data-z]').forEach(b=>b.onclick=()=>{
 zoom=+b.dataset.z;center=zoom===1?middle():point||middle();undo=null;update()
 if(zoom>1)notice('Digital crop · '+zoom+'×')
})
$('#ratio').onclick=()=>{
 const ratios=[['Original',w/h],['1:1',1],['3:4',.75],['4:3',4/3],['9:16',9/16],['16:9',16/9]]
 modal('Aspect ratio',ratios.map(([l],i)=>'<button data-r="'+i+'">'+l+'</button>').join(' ')+'<p>Changing the aspect ratio resets the crop.</p>')
 all('[data-r]').forEach(b=>b.onclick=()=>{
   const [label,num]=ratios[b.dataset.r];ratio=num;$('#ratio').textContent=label;resetFrame();center=point||middle()
   crop=windowFor(w,h,ratio,zoom,center)

   update();dlg.close()
 })
}
$('#quick').onclick=$('#auto').onclick=()=>{
 if(undo){({zoom,center}=undo);undo=null}
 else if(point){
   const next=fit(point,target,base())
   if(aim(project(point,crop),target,ratio,!!stream,locked).close)return notice('Already aligned')
   undo={zoom,center};({zoom,center}=next)
   if(zoom>=2.5)notice('Crop limited to 2.5× to preserve detail')
 }
 update()
}
$('#light').oninput=e=>{ev=+e.target.value;update()}
$('#zero').onclick=()=>{ev=0;update()}
let drag
frame.onpointerdown=e=>{
 if(!w||!e.isPrimary)return
 frame.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,rect:frame.getBoundingClientRect(),r:crop}
}
frame.onpointermove=e=>{
 if(!drag||!e.isPrimary)return
 const dx=(e.clientX-drag.x)/drag.rect.width,dy=(e.clientY-drag.y)/drag.rect.height
 if(Math.hypot(dx,dy)<.022&&!drag.moved)return
 if(stream){drag.moved=true;return}
 if(!drag.moved&&coach&&point&&!locked&&!$('#mark').hidden){
   const start=panStart(point,target,drag.r,base(),zoom)
   zoom=start.zoom;drag.r=start.r
 }
 const r=drag.r
 drag.moved=true;undo=null
 center={x:r.x+r.width*(.5-dx),y:r.y+r.height*(.5-dy)}
 update()
}
frame.onpointercancel=()=>drag=null
frame.onpointerup=e=>{
 if(!drag||!e.isPrimary)return
 if(!drag.moved){
   if(target){drag=null;notice('Shot locked. Use Find new shot to change it.');return}
   const r=drag.rect
   anchor({x:crop.x+crop.width*clamp((e.clientX-r.left)/r.width),y:crop.y+crop.height*clamp((e.clientY-r.top)/r.height)},read())
   coach=true;undo=null;update()
 }else if(!stream&&crop.width===1&&crop.height===1)notice('Zoom in to drag the crop')
 drag=null
}
function release(){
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
   document.body.classList.add('big')
   video.style.opacity=1;coach=true;init(video,'Live');notice('Hold still to choose a shot')
 }catch(e){
   if(attempt!==session)return
   back()
   modal('Camera unavailable','<p>'+(e.name==='NotAllowedError'?'Allow camera access in Safari’s Website Settings and try again.':'Check that your camera is available and close any other apps using it.')+'</p><p>Open this site directly in Safari. If camera access is restricted, take a photo with your phone and import it here.</p><button id="pick" class="primary">Choose photo</button>')
   $('#pick').onclick=()=>{dlg.close();$('#file').click()}
 }
}
$('#start').onclick=()=>openCamera(facing)
$('#stop').onclick=back
$('#flip').onclick=()=>openCamera(facing==='environment'?'user':'environment')
video.onresize=()=>{
 if(!stream||source!==video||!video.videoWidth||!video.videoHeight)return
 if(video.videoWidth===w&&video.videoHeight===h)return
 w=video.videoWidth;h=video.videoHeight;ratio=w/h
 $('#ratio').textContent='Original'
 if(shot)shot.lost=true
 resetFrame();update()
}
window.addEventListener('pagehide',()=>{if(stream)back()})
document.onvisibilitychange=()=>{if(document.hidden&&stream&&!quiet)back()}
$('#import').onclick=()=>$('#file').click()
async function loadFile(file){
 const url=URL.createObjectURL(file),img=new Image()
 try{
   img.src=url;await img.decode()
   if(!img.naturalWidth)throw Error()
   init(img,'Imported');notice(target?'Shot locked':'Tap your subject')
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
$('#save').onclick=$('#snap').onclick=save
$('#settings').onclick=()=>{
 modal('Settings',Object.entries({guide:'Show direction prompts',power:'Analyze fewer frames to save power',quality:'Request high resolution on camera start'}).map(([k,v])=>'<label>'+v+'<input type="checkbox" data-pref="'+k+'" '+(prefs[k]?'checked':'')+'></label>').join('')+
 '<p>Photos stay on this device. Only these settings are saved.</p><p>'+(offline?'Offline files cached in this browser.':'Offline files unavailable. Keep an internet connection.')+'</p><button id="restore">Load sample photo</button>')
 all('[data-pref]').forEach(box=>box.onchange=()=>{
   prefs[box.dataset.pref]=box.checked;try{localStorage.setItem('sightline',JSON.stringify(prefs))}catch{}
   schedule();update()
 })
 $('#restore').onclick=()=>{release();lastStill=null;init(sample,'Sample photo');dlg.close()}
}
$('#tips').onclick=()=>{
 if(!w||!crop)return
 const preview=document.createElement('canvas')
 preview.className='tipPhoto'
 preview.width=Math.max(1,Math.round(540*Math.min(ratio,1)))
 preview.height=Math.max(1,Math.round(540*Math.min(1/ratio,1)))
 const draw=c=>c.drawImage(source,w*crop.x,h*crop.y,w*crop.width,h*crop.height,0,0,c.canvas.width,c.canvas.height)
 draw(preview.getContext('2d'))
 preview.style.filter='brightness('+2**ev+')'
 const thumb=document.createElement('canvas')
 thumb.width=Math.max(8,Math.round(160*Math.min(ratio,1)))
 thumb.height=Math.max(8,Math.round(160*Math.min(1/ratio,1)))
 const c=thumb.getContext('2d')
 draw(c)
 const pixels=c.getImageData(0,0,thumb.width,thumb.height).data
 if(ev)for(let i=0;i<pixels.length;i++)if(i%4!==3)pixels[i]*=2**ev
 let subject=point&&!shot?.lost&&!shot?.misses?project(point,crop):null
 if(subject&&(subject.x<0||subject.y<0||subject.x>1||subject.y>1))subject=null
 const tips=critique(pixels,thumb.width,thumb.height,subject,target)
 modal('Photo tips',tips.map(t=>'<section class="tip"><h3>'+t.title+'</h3><p>'+t.body+'</p></section>').join(''))
 content.prepend(preview)
 dlg.scrollTop=0
}
$('#help').onclick=()=>modal('Using Sightline','<h3>One fixed square</h3><p>Sightline picks a subject once using color and contrast. Follow the arrow to bring it inside the green square. If tracking fails, align by eye. Your guide stays fixed. A still photo shows the subject as a white dot.</p><h3>Choose a different shot</h3><p>Press Find new shot, then tap a subject or choose Auto pick. Switching cameras or loading another photo starts a fresh shot. Open Photo tips for a local reading of light, edges and composition.</p><h3>Crop and adjust</h3><p>Auto frame crops toward the guide. Zoom and drag to fine-tune. Zoom is digital. Exposure adjusts image brightness, not the camera sensor. The chart shows dark pixels on the left and bright ones on the right.</p><h3>Save or install</h3><p>Tap the shutter or Save to preview a JPEG without overlays. Live photos use the video resolution. In Safari, use Share and Add to Home Screen to install.</p>')
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async r=>{
 offline=r.active?.scriptURL===new URL('sw.js',location.href).href&&!!await caches.match('./peak.jpg')
}).catch(()=>{})
