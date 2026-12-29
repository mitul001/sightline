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
