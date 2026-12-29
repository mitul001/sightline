const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const {windowFor,project,targetFor,fit,track,patch,salient}=vm.runInNewContext(fs.readFileSync('vision.js','utf8')+';({windowFor,project,targetFor,fit,track,patch,salient})')
let checks=0
for (const ratio of [4/3,.75,1,9/16,16/9]) for(const mode of ['thirds','center','golden']){
 const base=windowFor(1448,1086,ratio,1,{x:.5,y:.5})
 for(let x=0;x<=1;x+=.05)for(let y=0;y<=1;y+=.05){
   const p={x,y},t=targetFor(p,mode),{zoom,center}=fit(p,t,base)
   const rect=windowFor(1448,1086,ratio,zoom,center),q=project(p,rect)
   assert(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=1.000001&&rect.y+rect.height<=1.000001)
   if(zoom<2.5)assert(Math.hypot(q.x-t.x,q.y-t.y)<1e-6)
   checks++
 }
}
function img(cx){
 const d=new Uint8Array(128*96*4)
 for(let y=38;y<58;y++)for(let x=cx-8;x<=cx+8;x++){
   d[(128*y+x)*4]=230;d[(128*y+x)*4+1]=(x-cx+8)*14;d[(128*y+x)*4+2]=(y-38)*12
 }
 return [d,128,96]
}
const p={x:60/128,y:48/96}
assert(Math.abs(salient(...img(60)).x-p.x)<.1)
assert.equal(track(...img(67),p,patch(...img(60),p)).x,67/128)
assert.equal(salient(new Uint8Array(128*96*4),128,96),null)
console.log(checks,'crop cases passed, contrast detection, subject motion and blank frame passed')
const {aim,panStart}=vm.runInNewContext(fs.readFileSync('vision.js','utf8')+';({aim,panStart})')
const subject={x:.596,y:.579},goal=targetFor(subject,'thirds')
for(const ratio of [4/3,.75,1,9/16,16/9]){
 const base=windowFor(1000*ratio,1000,ratio,1,{x:.5,y:.5})
 const {zoom,r}=panStart(subject,goal,base,base,1)
 const start=project(subject,r)
 assert(Math.hypot(start.x-subject.x,start.y-subject.y)<1e-6)
 const end=windowFor(1000*ratio,1000,ratio,zoom,{
   x:r.x+r.width*(.5-goal.x+start.x),y:r.y+r.height*(.5-goal.y+start.y)})
 assert(aim(project(subject,end),goal,ratio,false).close)
}
for(const [x,y,drag,move] of [[.2,0,'right','left'],[-.2,0,'left','right'],[0,.2,'down','up'],[0,-.2,'up','down']]){
 const t={x:subject.x+x,y:subject.y+y}
 assert.equal(aim(subject,t,1,false).dir,drag)
 assert.equal(aim(subject,t,1,true).dir,move)
}
const near={x:goal.x+.03,y:goal.y}
assert(!aim(near,goal,1,true).close)
assert(aim(near,goal,1,true,true).close)
assert(!aim(near,goal,2,true,true).close)
console.log('Square lock, camera directions and guided dragging passed')
assert.equal(aim(subject,goal,4/3,false).dir,'down and right')
assert.equal(aim(subject,goal,4/3,true).dir,'up and left')
const {critique,followShot}=vm.runInNewContext(fs.readFileSync('vision.js','utf8')+';({critique,followShot})')
const fixed=Object.freeze({x:.33,y:.33})
const state={position:{...p},rawPoint:p,ref:patch(...img(60),p),target:fixed,misses:0}
followShot(state,img(67))
assert(state.position.x>p.x&&state.position.x<67/128)
const last=state.position.x
for(let i=0;i<12;i++)followShot(state,[new Uint8Array(128*96*4).fill(255),128,96])
assert(state.lost)
followShot(state,img(64))
assert.equal(state.position.x,last)
assert.equal(state.target,fixed)
const scene=new Uint8Array(96*96*4).fill(90)
for(let i=0;i<96;i++)scene.fill(255,(i*96+87)*4,(i+1)*96*4)
const tips=critique(scene,96,96,{x:.5,y:.5},fixed)
assert.match(tips[0].title,/highlight/)
assert.match(tips[1].title,/right/)
assert.match(tips[2].body,/right/)
assert.match(critique(scene.fill(0),96,96,null,null)[0].title,/shadow/)
console.log('Stable tracking, persistent loss and scene-specific advice passed')
const {planFrames,normalizeDetections,sceneLines}=vm.runInNewContext(
 fs.readFileSync('vision.js','utf8')+'\n'+fs.readFileSync('scout.js','utf8')+';({planFrames,normalizeDetections,sceneLines})')
const fake=normalizeDetections([{class:'person',bbox:[48,12,26,58],score:.91}],128,96)[0]
const frameData=img(62)
for(const format of [.5625,.75,1,4/3,16/9]){
 for(const sourceRatio of [.5625,1,4/3,16/9]){
  const result=planFrames(frameData,sourceRatio,format,fake,'thirds')
  assert(result.pick>=0&&result.pick<=2)
  for(const {rect:r} of result.proposals){
    assert(r.x>=0&&r.y>=0&&r.x+r.width<=1.000001&&r.y+r.height<=1.000001)
    assert(Math.abs(r.width*sourceRatio/r.height-format)<.00001)
    const pt=project(fake.p,r)
    assert(pt.x>=0&&pt.y>=0&&pt.x<=1&&pt.y<=1)
    if(r.height>=fake.bounds.height+.05)assert(r.y<=fake.bounds.y+.00001&&r.y+r.height>=fake.bounds.y+fake.bounds.height-.00001)
  }
 }
}
const sky=new Uint8Array(128*96*4)
assert.equal(sceneLines(sky,128,96).level,null)
sky.fill(220,0,128*48*4)
assert.equal(sceneLines(sky,128,96).level.angle,0)
console.log('All crop shapes, person bounds, blank frame and horizon passed')

const {summarize,scenePlans,rankFrames}=vm.runInNewContext(
 fs.readFileSync('landscape.js','utf8')+';({summarize,scenePlans,rankFrames})')
const mask=new Uint8Array(120*90),pixels=new Uint8Array(mask.length*4)
assert.equal(summarize(mask,120,90,pixels).stand,null)
const empty=summarize(mask,120,90,pixels)
assert.equal(empty.boundary,null)
const fallback=scenePlans(mask,120,90,1,empty)
assert.equal(rankFrames(fallback),0)
assert.equal(rankFrames(fallback.map((p,i)=>({...p,score:[5,6,5][i]}))),1)
for(let y=0;y<90;y++)for(let x=0;x<120;x++){
 const i=y*120+x
 mask[i]=x>80&&x<96&&y>8&&y<83?73:y<60?3:y<75?27:47
 pixels.set([220,151,95,255],4*i)
}
const beach=summarize(mask,120,90,pixels)
assert.equal(beach.name,'Palm coast · warm sky')
assert.equal(beach.boundary,2/3)
assert.equal(beach.regions[0].name,'sky')
assert.ok(beach.stand)
for(const aspect of [.5625,1,4/3,16/9])for(const format of [.5625,.75,1,4/3,16/9]){
 const options=scenePlans(mask,120,90,format,beach,'thirds',aspect)
 assert.equal(options.length,3)
 for(const {rect:r} of options){
   assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=1.000001&&r.y+r.height<=1.000001)
   assert.ok(Math.abs(r.width*aspect/r.height-format)<1e-6)
 }
}
const coast=scenePlans(mask,120,90,1,beach)
assert.equal(coast[0].cut,0)
assert.ok(coast[0].rect.x<=beach.stand.x0&&coast[0].rect.x+coast[0].rect.width>=beach.stand.x1)
assert.equal(rankFrames(coast.map((p,i)=>({...p,score:[5.5,5.54,5.58][i]}))),0)
mask.fill(17,0,120*65);mask.fill(22,120*65)
assert.equal(summarize(mask,120,90,pixels).name,'Mountain waterside')
console.log('Scene labels, palm protection, skyline, aspect ratios, aesthetic ranking and fallback passed')

// A repeatable, textured scene. Moving the viewport to the right must move
// the pinned landmark left. Losing sight of it must not replace the reference.
const {pinView,locateView,returnHint,cameraAxes}=vm.runInNewContext(
 fs.readFileSync('vision.js','utf8')+'\n'+fs.readFileSync('anchor.js','utf8')+';({pinView,locateView,returnHint,cameraAxes})')
function scenePan(dx,dy,brightness=0){
 const rgba=new Uint8ClampedArray(108*192*4)
 for(let y=0;y<192;y++)for(let x=0;x<108;x++){
   const u=x+dx,v=y+dy,i=(y*108+x)*4
   const a=Math.sin(u*31.5+v*7.4)*1935.25
   const light=25+Math.round((a-Math.floor(a))*175)+brightness
   rgba[i]=rgba[i+1]=rgba[i+2]=light;rgba[i+3]=255
 }
 return [rgba,108,192]
}
const pinnedRect={x:.12,y:.26,width:.76,height:.76*108/192}
const ref=scenePan(0,0)
ref.pose=cameraAxes(0,90,0)
const pin=pinView(ref,pinnedRect),original=pin.features
const move=locateView(pin,scenePan(9,-8,12))
assert.ok(pin.visible&&Math.abs(move.x-pinnedRect.x+9/108)<.005)
assert.ok(Math.abs(move.y-pinnedRect.y-8/192)<.005)
assert.equal(move.width,pinnedRect.width)
assert.ok(locateView(pin,scenePan(32,0)).x<0)
assert.equal(pin.visible,false)
assert.equal(returnHint(pin,null).dir,'left')
const blank=[new Uint8ClampedArray(108*192*4),108,192]
for(let i=0;i<15;i++)assert.equal(locateView(pin,blank),null)
// The periodic texture here repeats along an edge. It must not reacquire.
assert.equal(locateView(pin,scenePan(900,61)),null)
const unrelated=scenePan(0,0)
let seed=1423
for(let i=0;i<unrelated[0].length;i++){
 seed=(1664525*seed+1013904223)>>>0
 unrelated[0][i]=seed>>>24
}
assert.equal(locateView(pin,unrelated),null)
assert.equal(locateView(pin,[blank[0],192,108]),null)
assert.ok(pin.missing&&!pin.visible)
assert.equal(returnHint(pin,cameraAxes(330,90,0)).dir,'left')
assert.equal(returnHint(pin,cameraAxes(30,90,0)).dir,'right')
assert.equal(returnHint(pin,cameraAxes(0,90,0)),null)
const recovered=locateView(pin,ref)
assert.ok(pin.visible&&!pin.missing)
assert.equal(pin.features,original)
assert.equal(recovered.x,pinnedRect.x)
assert.equal(recovered.y,pinnedRect.y)
assert.equal(locateView(pinView(blank,pinnedRect),ref),null)
console.log('Scene pin, pan, exposure shift, offscreen, orientation, unrelated views and reacquisition passed')
