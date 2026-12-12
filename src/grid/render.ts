import {escapeTime,fibonacciTiles,phyllotaxis,spectrum,ulamPoint} from '../art-math'
import {arms,belts,catalog,framed,inlets,outlet,sizeOf} from './catalog'
import {beltPoint,beltSpeed,network,packetPosition,type Line} from './logistics'
import {hash,ores,type Chunk,type Patch} from './terrain'
import {CHUNK,DIR,move,numberLabel,tileKey,turn,type Building,type Camera,type Direction,type Kind,type Point} from './types'
import {arithmeticKinds,packetGlyph,progressMonument,transformation} from './math-motion'
import {EXHAUSTED_ORE} from './machines'
import {makeBuilding,type World} from './world'

import {TAU as twoPi,circle,ease,face,path,polygon,rect,ring,text,warmLight,type Context} from './art-primitives'
import {arithmeticPaint,armPaint,brass,drillPaint,inkFor,ivory,pill,shell,storePaint,terminalPaint} from './industry-art'
export const TILE=27
export type Ghost={kind:Kind;dir:Direction;points:Point[];valid:boolean[];directions?:Direction[];destination?:Building}
export type Effect={type:'build'|'remove'|'reward'|'upgrade';at:Point;kind:Kind;dir:Direction;stamp:number}
export type Overlay={selected:number;ghost:Ghost|null;cursor:Point|null;paused:boolean;grid:boolean;effects:Effect[];turnAt:number;math:number;erase:{from:Point;to:Point}|null}
const groups={transport:'#c6a16a',handling:'#b29bdd',production:'#65bba7',instruments:'#799fdc'}
const steel=['#1b1e25','#1e222a','#21252e','#222731','#252933','#272c35']
const oreActual=ores.map(o=>o.color)
const floor=new Map<Chunk,{canvas:HTMLCanvasElement;revision:number;unlimited:boolean;coarse:boolean}>()
const fracture=new WeakMap<Building,{canvas:HTMLCanvasElement;key:string;tick:number}>()

const oreSprites=new Map<string,HTMLCanvasElement>()
function oreSprite(ore:number,variant:number){
 const key=ore+':'+variant,old=oreSprites.get(key)
 if(old)return old
 const canvas=document.createElement('canvas'),resolution=160
 canvas.width=canvas.height=resolution
 const c=canvas.getContext('2d')!,ink=oreActual[ore],v=variant/8,r=4.55
 c.scale(resolution/16,resolution/16)
 c.translate(8,8);c.lineJoin='round';c.lineCap='round'
 const shard=(x:number,y:number,w:number,angle:number)=>{
  c.save();c.translate(x,y);c.rotate(angle)
  const tip={x:-w*.08,y:-w},right={x:w*.60,y:-w*.21},base={x:w*.33,y:w*.66},
   heel={x:-w*.47,y:w*.50},left={x:-w*.51,y:-w*.21},ridge={x:w*.07,y:w*.12}
  face(c,[tip,right,base,heel,left],'#202c38','#131b25',.48)
  face(c,[tip,left,heel,ridge],ink+'55',ink+'8b',.22)
  face(c,[tip,ridge,right],ink,ink,.20)
  face(c,[ridge,right,base,heel],ink+'80','#142637',.26)
  path(c,[left,tip,ridge],'#e8f2f0a5',.28)
  c.restore()
 }
 const facets=(points:Point[])=>{
  face(c,points,ink+'2e',ink+'ac',.35)
  for(const [i,point] of points.entries())shard(point.x,point.y,r*.34,(i-v)*.46)
 }
 if(ore===1){
  shard(0,0,r*.64,(v-.5)*.6)
  circle(c,-r*.40,r*.35,.38,ink+'a4')
 }else if(ore===2){
  shard(-r*.48,r*.05,r*.57,-.46);shard(r*.53,-r*.05,r*.62,.42)
  path(c,[{x:-r*.57,y:r*.81},{x:r*.68,y:r*.73}],ink+'76',.28)
 }else if(ore===3){
  facets(polygon(0,0,r*.76,3,-Math.PI/2+(v-.5)*.22));circle(c,0,0,.46,ink+'cd')
 }else if(ore===8){
  facets(polygon(0,0,r*.75,4,Math.PI/4));path(c,polygon(0,0,r*.35,4,Math.PI/4),ink+'88',.31,true)
 }else if(ore===4){
  const prime=ulamPoint([2,3,5,7,11,13,17,19][variant])
  path(c,polygon(0,0,r*.78,5,-.38+v*.39),ink+'9b',.45,true)
  shard(prime.x*.76,prime.y*.64,r*.42,v)
 }else if(ore===5){
  for(let j=1;j<=3;j++)face(c,polygon(0,0,r*j*.31,4,.19+j*.36+v*.25),ink+'0a',ink+(j===3?'d0':'85'),.37)
  circle(c,0,0,.53,ink)
 }else if(ore===6){
  ring(c,0,0,r*.71,0,Math.PI,ink,.55);ring(c,0,0,r*.73,Math.PI,Math.PI+Math.PI*(.25+v*.71),ink+'b8',.56)
  path(c,[{x:-r*.77,y:0},{x:r*.77,y:0}],ink,.36)
  circle(c,-r*.67,0,.40,ink);circle(c,r*.72,0,.40,ink)
 }else{
  const angle=v*twoPi
  ring(c,0,0,r*.76,angle,angle+3.4,ink,.48)
  shard(Math.cos(angle)*r*.72,Math.sin(angle)*r*.72,r*.41,angle)
  circle(c,0,0,.40,ink+'ad')
 }
 oreSprites.set(key,canvas)
 return canvas
}
function oreMarks(c:Context,chunk:Chunk,unlimited:boolean,s:number,x0:number,y0:number,
 left=0,top=0,right=CHUNK,bottom=CHUNK){
 const stock=unlimited?chunk.initial:chunk.remaining
 for(let row=top;row<bottom;row++)for(let col=left;col<right;col++){
  const i=row*CHUNK+col,ore=chunk.ore[i]
  if(!ore||!stock[i])continue
  const x=chunk.cx*CHUNK+col,y=chunk.cy*CHUNK+row,d=hash(x,y,10)
  const variant=ore===7?Math.floor((((x+y*.618)*.381966%1+1)%1)*8):Math.floor(d*8)
  const ratio=stock[i]/chunk.initial[i],size=s*(.71+ratio*.29)*(.86+d*.19)
  const px=x0+(col+.50+(d-.5)*.26)*s,py=y0+(row+.50+(hash(x,y,91)-.5)*.25)*s
  c.drawImage(oreSprite(ore,variant),px-size*.5,py-size*.5,size,size)
 }
}
function geologyRaster(chunk:Chunk,unlimited:boolean,coarse:boolean){
 const cached=floor.get(chunk)
 if(cached?.revision===chunk.revision&&cached.unlimited===unlimited&&cached.coarse===coarse){floor.delete(chunk);floor.set(chunk,cached);return cached.canvas}
 const canvas=cached?.canvas??document.createElement('canvas'),s=16
 canvas.width=canvas.height=CHUNK*s
 const c=canvas.getContext('2d')!,remaining=unlimited?chunk.initial:chunk.remaining
 for(let i=0;i<chunk.surface.length;i++){
  const col=i%CHUNK,row=Math.floor(i/CHUNK),x=col*s,y=row*s
  const d=hash(chunk.cx*CHUNK+col,chunk.cy*CHUNK+row,18)
  c.fillStyle=steel[chunk.surface[i]];c.fillRect(x,y,s,s)
  if(d>.60){
   c.fillStyle=d>.88?'#b6a69321':'#10142142'
   c.fillRect(x+d*s*.72,y+(1-d)*s*.91,1+d*2,.7)
  }
 }
 for(let i=0;i<chunk.ore.length;i++){
  const ore=chunk.ore[i],stock=remaining[i]
  if(!ore||!stock)continue
  const col=i%CHUNK,row=Math.floor(i/CHUNK),x=col*s,y=row*s,wx=chunk.cx*CHUNK+col,wy=chunk.cy*CHUNK+row
  const ratio=stock/chunk.initial[i],ink=oreActual[ore],d=hash(wx,wy,18)
  const cx=x+s*.50+(d-.5)*5,cy=y+s*.53+(hash(wx,wy,63)-.5)*4
  const haze=c.createRadialGradient(cx,cy,0,cx,cy,s*.72)
  haze.addColorStop(0,ink+(ratio>.45?'39':'19'))
  haze.addColorStop(1,ink+'00');c.fillStyle=haze;c.fillRect(x-4,y-4,s+8,s+8)
 }
 if(coarse)oreMarks(c,chunk,unlimited,s,0,0)
 floor.set(chunk,{canvas,revision:chunk.revision,unlimited,coarse})
 if(floor.size>112)floor.delete(floor.keys().next().value!)
 return canvas
}
function floorPaint(c:Context,w:World,cam:Camera,width:number,height:number,left:number,top:number,right:number,bottom:number,s:number,grid:boolean,cursor:Point|null,building:boolean){
 const x0=Math.floor(left/CHUNK),x1=Math.floor(right/CHUNK),y0=Math.floor(top/CHUNK),y1=Math.floor(bottom/CHUNK)
 c.imageSmoothingEnabled=true
 const coarse=s<20
 for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
  const tx=cx*CHUNK,ty=cy*CHUNK,x=tx*s,y=ty*s,chunk=w.terrain.get(cx,cy)
  c.drawImage(geologyRaster(chunk,w.terrain.unlimited,coarse),x,y,CHUNK*s,CHUNK*s)
  if(!coarse&&chunk.deposits.size)oreMarks(c,chunk,w.terrain.unlimited,s,x,y,
   Math.max(0,Math.floor(left-tx)),Math.max(0,Math.floor(top-ty)),
   Math.min(CHUNK,Math.ceil(right-tx)),Math.min(CHUNK,Math.ceil(bottom-ty)))
 }
 c.save();c.translate(cam.x*s,cam.y*s)
 const tint=c.createRadialGradient(0,0,80,0,0,Math.max(width,height)*.72)
 tint.addColorStop(0,'#a69cb31a');tint.addColorStop(.52,'#211c2a04');tint.addColorStop(1,'#0e111b8c')
 c.fillStyle=tint;c.fillRect(-width/2,-height/2,width,height)
 c.restore()
 if(s>12&&grid){
  c.beginPath()
  for(let x=Math.floor(left);x<=right;x++){c.moveTo(x*s,top*s);c.lineTo(x*s,bottom*s)}
  for(let y=Math.floor(top);y<=bottom;y++){c.moveTo(left*s,y*s);c.lineTo(right*s,y*s)}
  c.lineWidth=.6;c.strokeStyle='#b3bac1'+Math.round(ease((s-11)/22)*27).toString(16).padStart(2,'0');c.stroke()
 }
 c.beginPath()
 for(let x=Math.floor(left/8)*8;x<=right;x+=8){c.moveTo(x*s,top*s);c.lineTo(x*s,bottom*s)}
 for(let y=Math.floor(top/8)*8;y<=bottom;y+=8){c.moveTo(left*s,y*s);c.lineTo(right*s,y*s)}
 c.strokeStyle='#98a2b631';c.lineWidth=.65;c.stroke()
 if(s>20){
  for(let y=Math.floor(top/8)*8;y<=bottom;y+=8)for(let x=Math.floor(left/8)*8;x<=right;x+=8){
   path(c,[{x:x*s-4,y:y*s},{x:x*s+4,y:y*s}],'#b3b1c748',1)
   path(c,[{x:x*s,y:y*s-4},{x:x*s,y:y*s+4}],'#b3b1c748',1)
  }
 }
 if(building&&cursor&&s>12){
  const x=cursor.x,y=cursor.y,r=3
  for(let i=-r;i<=r+1;i++){
   const shade='#cec1a66b'
   path(c,[{x:(x+i)*s,y:(y-r)*s},{x:(x+i)*s,y:(y+r+1)*s}],shade,.58)
   path(c,[{x:(x-r)*s,y:(y+i)*s},{x:(x+r+1)*s,y:(y+i)*s}],shade,.58)
  }
 }
}
const trackShapes=new Map<string,Path2D>()
function trackShape(entry:Direction,d:Direction){
 const key=entry+':'+d,found=trackShapes.get(key)
 if(found)return found
 const p=new Path2D()
 for(let i=0;i<=20;i++){
  const coord=beltPoint(entry,d,i/20)
  if(i===0)p.moveTo(coord.x,coord.y);else p.lineTo(coord.x,coord.y)
 }
 trackShapes.set(key,p)
 return p
}
const beltBases=new Map<string,HTMLCanvasElement>()
function beltBase(entry:Direction,dir:Direction){
 const key=entry+':'+dir,existing=beltBases.get(key)
 if(existing)return existing
 const canvas=document.createElement('canvas'),unit=88
 canvas.width=canvas.height=unit
 const c=canvas.getContext('2d')!,shape=trackShape(entry,dir)
 c.scale(unit,unit);c.lineCap='butt'
 const layers:[string,number][]=[['#11131b',.83],['#918776',.72],['#46454d',.64],['#a49b8e',.53],['#222531',.47]]
 for(const [ink,width] of layers){c.strokeStyle=ink;c.lineWidth=width;c.stroke(shape)}
 beltBases.set(key,canvas);return canvas
}
function drawBelt(c:Context,line:Line,s:number,time:number,selected:number){
 const {at,b,entry}=line,kind=b.kind
 const tint=kind==='sensor'?'#a0cdbd':kind==='tunnelIn'||kind==='tunnelOut'?'#b6a5dc':inkFor(kind)
 const px=at.x*s,py=at.y*s
 if(s<8){
  c.fillStyle=b.off?'#62606a':tint+'a4'
  const d=DIR[b.dir],thickness=s*.48
  if(entry===b.dir){
   c.fillRect(px+(d.x?0:(s-thickness)/2),py+(d.y?0:(s-thickness)/2),d.x?s:thickness,d.y?s:thickness)
  }else c.drawImage(beltBase(entry,b.dir),px,py,s+.15,s+.15)
  return
 }
 c.drawImage(beltBase(entry,b.dir),px,py,s+.20,s+.20)
 const shape=trackShape(entry,b.dir)
 c.save();c.translate(px,py);c.scale(s,s);c.lineCap='butt'
 const stroke=(ink:string,width:number)=>{c.strokeStyle=ink;c.lineWidth=width;c.stroke(shape)}
 if(selected===b.id)stroke('#eadcc652',.73)
 if(s>=12){
  const d=DIR[b.dir]
  c.lineDashOffset=b.off?0:-time*beltSpeed(kind)+at.x*d.x+at.y*d.y
  c.setLineDash([.104,.059]);stroke(b.off?'#4d4649':'#685e57',.432);c.setLineDash([]);c.lineDashOffset=0
 }
 if(s>=8){
  const a=beltPoint(entry,b.dir,.42),n=beltPoint(entry,b.dir,.56)
  c.save();c.translate(n.x,n.y);c.rotate(Math.atan2(n.y-a.y,n.x-a.x))
  path(c,[{x:-.072,y:-.107},{x:.028,y:0},{x:-.072,y:.107}],b.off?'#74676b':tint,.041)
  c.restore()
 }
 if(s>20||kind==='split'){
  const d=DIR[b.dir]
  c.save();c.translate(.5,.5);c.rotate(Math.atan2(d.y,d.x))
  if(kind==='tunnelIn'||kind==='tunnelOut'){
   const x=kind==='tunnelIn'?.08:-.45
   rect(c,x,-.39,.37,.78,.065,'#3b384d',tint,.039)
   for(const y of [-.22,0,.22])path(c,[{x:x+.07,y},{x:x+.27,y}],tint,.02)
  }else if(kind==='split'){
   rect(c,-.23,line.slot===0?.28:-.49,.46,.21,.05,'#635368',tint,.032)
  }else if(s>23){
   circle(c,.33,.31,.036,b.off?'#756567':tint,'#252531',.022)
  }
  c.restore()
 }
 c.restore()
}
function drawPackages(c:Context,line:Line,s:number,alpha:number,math:number){
 if(s<6)return
 for(const item of line.b.tracks[line.slot]){
  const v=packetPosition(line,item,alpha)
  if(s<11){c.fillStyle=item.n===2?'#b8d6f7':item.n===3?'#f1c995':'#c3e2c7';c.fillRect(v.x*s-s*.115,v.y*s-s*.115,s*.23,s*.23)}
  else if(math>.06&&s>=20){
   c.save();c.globalAlpha*=1-math;pill(c,item.n,v.x*s,v.y*s,s);c.restore()
   c.save();c.globalAlpha*=math;packetGlyph(c,item.n,v.x*s,v.y*s,s);c.restore()
  }else pill(c,item.n,v.x*s,v.y*s,s)
 }
}
function portPaint(c:Context,b:Building,t:Point,s:number,out:boolean,index:number,ink:string){
 const d=DIR[out?b.dir:((b.dir+2)%4)],x=(t.x+.5+d.x*.40)*s,y=(t.y+.5+d.y*.40)*s
 c.save();c.translate(x,y);c.rotate(Math.atan2(d.y,d.x))
 rect(c,-s*.21,-s*.30,s*.43,s*.60,s*.08,'#1e202a',ink,s*.048)
 for(const offset of [-.14,0,.14])path(c,[{x:-s*.12,y:s*offset},{x:s*.10,y:s*offset}],out?brass:'#716c70',s*.035)
 c.restore()
 if(!out&&s>17)text(c,String.fromCharCode(65+index),x-d.x*s*.38,y-d.y*s*.38,s*.25,ivory,700)
}
function plotFractal(b:Building,time:number){
 const d=b.pairs.at(-1)
 if(!d)return null
 const key=d.x+':'+d.y,old=fracture.get(b)
 if(old&&(old.key===key||time-old.tick<.24))return old.canvas
 const canvas=old?.canvas??document.createElement('canvas')
 const ww=86,hh=72
 canvas.width=ww;canvas.height=hh
 const c=canvas.getContext('2d')!,data=c.createImageData(ww,hh)
 for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){
  const steps=escapeTime((x-ww/2)/26,(y-hh/2)/26,d.x,d.y,40),i=(y*ww+x)*4
  const p=steps===40?0:Math.min(1,Math.log1p(steps)/3.45)
  data.data[i]=17+p*185;data.data[i+1]=29+p*155;data.data[i+2]=41+p*111;data.data[i+3]=255
 }
 c.putImageData(data,0,0);fracture.set(b,{canvas,key,tick:time})
 return canvas
}
function prime(n:number){
 if(!Number.isSafeInteger(n)||n<2||n>1e8)return false
 if(n%2===0)return n===2
 for(let f=3;f*f<=n;f+=2)if(n%f===0)return false
 return true
}
function plot(c:Context,b:Building,x:number,y:number,w:number,h:number,s:number,time:number){
 const ink=groups.instruments,ox=x+w/2,oy=y+h/2
 rect(c,x,y,w,h,4,'#10252b','#698d91')
 c.save();c.beginPath();c.rect(x+2,y+2,w-4,h-4);c.clip()
 for(let i=1;i<8;i++){
  path(c,[{x:x+w*i/8,y},{x:x+w*i/8,y:y+h}],'#86afb227',.65)
  path(c,[{x,y:y+h*i/8},{x:x+w,y:y+h*i/8}],'#86afb227',.65)
 }
 const values=b.history
 if(!values.length){
  if(s>16)text(c,'ОЖИДАНИЕ ОТСЧЁТОВ',ox,oy,s*.29,'#809a9d')
 }else if(b.kind==='fractal'){
  const image=plotFractal(b,time)
  if(image)c.drawImage(image,x+2,y+2,w-4,h-4)
 }else if(b.kind==='fib'){
  const tiles=fibonacciTiles(values).slice(0,12)
  if(tiles.length){
   const minX=Math.min(...tiles.map(t=>t.x)),maxX=Math.max(...tiles.map(t=>t.x+t.size))
   const minY=Math.min(...tiles.map(t=>t.y)),maxY=Math.max(...tiles.map(t=>t.y+t.size))
   const z=Math.min(w*.91/(maxX-minX),h*.9/(maxY-minY)),a=ox-(minX+maxX)*z/2,g=oy-(minY+maxY)*z/2
   tiles.forEach((v,i)=>{
    const tint=['#97d8bd','#c5c58b','#e2b87b','#d5a5a4'][i%4]
    rect(c,a+v.x*z,g+v.y*z,v.size*z,v.size*z,0,tint+'21',tint+'85',.75)
    ring(c,a+v.center.x*z,g+v.center.y*z,v.size*z,v.start,v.start+Math.PI/2,tint,Math.max(.8,s*.06))
   })
  }
 }else if(b.kind==='ulam'){
  const pts=values.filter(prime).map(ulamPoint)
  const max=Math.max(2,...pts.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y)))),unit=Math.min(w,h)*.42/max
  for(const p of pts)circle(c,ox+p.x*unit,oy+p.y*unit,Math.max(.85,s*.065),'#e5c494')
 }else if(b.kind==='complex'||b.kind==='wave'){
  const max=Math.max(1,...b.pairs.map(p=>Math.max(Math.abs(p.x),Math.abs(p.y))))
  const z=Math.min(w,h)*.42/max
  const pts=b.pairs.map(p=>({x:ox+p.x*z,y:oy-p.y*z}))
  if(b.kind==='wave')path(c,pts,ink,1.45)
  else for(const p of pts)circle(c,p.x,p.y,1.8,ink)
 }else if(b.kind==='phyllo'){
  const indices=values.filter(n=>Number.isSafeInteger(n)&&n>=0)
  const radius=Math.sqrt(Math.max(1,...indices)),stride=Math.min(w,h)*.44/radius
  for(const [i,n] of indices.entries()){
   const pos=phyllotaxis(n)
   const tint=['#93d3c3','#b2afe8','#e6bc8c'][Math.floor(n%3)]
   circle(c,ox+pos.x*stride,oy+pos.y*stride,Math.max(1,s*(i===indices.length-1?.087:.054)),tint)
  }
 }else if(b.kind==='polar'){
  const max=Math.max(1,...values.map(Math.abs)),r=Math.min(w,h)*.46
  for(let j=1;j<=3;j++)ring(c,ox,oy,r*j/3,0,twoPi,'#8eb9b64d',.8)
  path(c,values.map((n,i)=>({x:ox+Math.cos(i*.32)*n/max*r,y:oy+Math.sin(i*.32)*n/max*r})),ink,1.55,true)
 }else if(b.kind==='spectrum'){
  const bins=spectrum(values),max=Math.max(.001,...bins)
  for(let i=0;i<bins.length;i++){
   const bw=w/bins.length,high=Math.max(1,bins[i]/max*h*.82)
   rect(c,x+i*bw+1,y+h-high-2,Math.max(1,bw-2),high,1,i%4===0?'#e4be84':ink)
  }
 }else{
  const min=Math.min(...values),max=Math.max(...values)
  path(c,values.map((n,i)=>({x:x+w*.07+i/Math.max(1,values.length-1)*w*.86,y:y+h*.86-(max===min?.5:(n-min)/(max-min))*h*.72})),ink,1.6)
 }
 c.restore()
}
function machine(c:Context,w:World,b:Building,s:number,time:number,selected:boolean,corePulse:number,math:number){
 const {w:tiles,h:rows}=sizeOf(b.kind,b.dir,b.size),x=b.x*s,y=b.y*s,a=tiles*s,h=rows*s,ox=x+a/2,oy=y+h/2
 if(b.kind==='core'){
  progressMonument(c,ox,oy,s*(1+corePulse*.024),time,w.discoveries.map(concept=>concept.id));return
 }
 const ink=b.kind==='drill'?oreActual[b.ore]:inkFor(b.kind)
 const revealing=math>.01&&s>=18&&arithmeticKinds.has(b.kind)&&b.sample&&b.last!==null
 if(revealing){c.save();c.globalAlpha*=1-math*.79}
 shell(c,b.kind,x,y,a,h,s)
 if(s<13){
  const d=DIR[b.dir];path(c,[{x:ox,y:oy},{x:ox+d.x*s*.8,y:oy+d.y*s*.8}],ink,Math.max(1,s*.17))
  if(s>7)text(c,catalog[b.kind].symbol,ox-d.x*s*.35,oy-d.y*s*.35,s*.58,ivory,700)
  return
 }
 const elapsed=Math.max(0,time-b.lastWork/30),active=!b.off&&!b.fault&&b.lastWork>=0&&elapsed<(b.kind==='drill'?.60:.37)
 const age=b.off?Infinity:elapsed
 if(framed(b.kind)){
  plot(c,b,x+s*.37,y+s*.37,a-s*.74,h-s*.74,s,time)
 }else if(b.kind==='store'){
  storePaint(c,b,ox,oy,s,age)
 }else if(b.kind==='terminal'){
  const contract=w.contracts.find(c=>c.id===b.contract),progress=contract?contract.done/contract.goal:0
  terminalPaint(c,b,ox,oy,s,progress,contract?.value,b.lastWork<0?Infinity:age)
  if(progress>=1&&elapsed<.75){
   const r=s*(.94+elapsed),shade=Math.round((1-elapsed/.75)*180).toString(16).padStart(2,'0')
   ring(c,ox,oy,r,0,twoPi,'#b0d9c5'+shade,1.4)
  }
 }else if(b.kind==='drill'){
  drillPaint(c,b,ox,oy,s,Math.min(1,age/.6),active)
 }else{
  arithmeticPaint(c,b,ox,oy,s,Math.min(1,age/.35),active)
 }
 if(b.kind!=='store'){
  for(const [i,p] of inlets(b).entries())portPaint(c,b,p,s,false,i,ink)
  if(b.kind!=='terminal')portPaint(c,b,outlet(b),s,true,0,ink)
 }
 const light=b.off?'#474451':b.fault&&!b.fault.startsWith('Ожидает')?'#d1a269':active?'#b2dac4':'#83796f'
 circle(c,x+a-s*.43,y+s*.43,s*.071,light,'#1b1d27',s*.035)
 if(active&&s>24)warmLight(c,x+a-s*.43,y+s*.43,s*.25,light,'57')
 if(revealing&&b.sample&&b.last!==null){
  c.restore();c.save();c.globalAlpha*=math
  const reveal=Math.min(1,elapsed/.35)
  rect(c,x+s*.26,y+s*.26,a-s*.52,h-s*.52,4,'#1b1e2ce9','#8c97b27d',.9)
  transformation(c,b.kind,b.sample.a,b.sample.b,b.last,ox,oy,a-s*.57,h-s*.57,reveal,s>=37)
  c.restore()
 }
 if(selected)rect(c,x+1,y+1,a-2,h-2,5,'#e6bc7a08',ivory,1.5)
 if(s>27&&selected){
  const name=catalog[b.kind].name.toUpperCase()
  text(c,name,ox,y+h+s*.14,Math.min(8.8,(a-8)/(name.length*.58)),ink)
 }
}
const reserve=new WeakMap<World,Map<string,{stock:number;tick:number;unlimited:boolean;customVersion:number}>>()
export function depositStock(w:World,p:Patch){
 let cache=reserve.get(w)
 if(!cache){cache=new Map();reserve.set(w,cache)}
 const key=tileKey(p.x,p.y),old=cache.get(key)
 if(old&&old.unlimited===w.terrain.unlimited&&old.customVersion===w.terrain.customVersion&&Math.abs(old.tick-w.tick)<40)return old.stock
 const stock=w.terrain.stock(p)
 if(cache.size>80)cache.delete(cache.keys().next().value!)
 cache.set(key,{stock,tick:w.tick,unlimited:w.terrain.unlimited,customVersion:w.terrain.customVersion});return stock
}
const formatter=new Intl.NumberFormat('ru-RU')
const displayOre=['','1','2','3','ℙ','2ⁿ','½','π','4']
function labels(c:Context,w:World,patches:Iterable<Patch>,s:number,cursor:Point|null){
 const hover=cursor?w.terrain.deposit(cursor):undefined
 for(const patch of patches){
  const isHover=hover?.x===patch.x&&hover.y===patch.y
  const stock=depositStock(w,patch)
  if(!stock)continue
  const ore=ores[patch.type], a=Math.max(17,Math.min(31,s*.95)),width=ore.name.length*6.3+a+33
  const preferred=[{x:patch.x,y:patch.y-patch.ry*.77},{x:patch.x-patch.rx*.37,y:patch.y},{x:patch.x,y:patch.y+patch.ry*.84}]
  const pin=preferred.find(p=>{
   for(let dx=-Math.ceil(width/(s*2));dx<=width/(s*2);dx++)for(let dy=-1;dy<=1;dy++){
    if(w.getAt(Math.floor(p.x)+dx,Math.floor(p.y)+dy))return false
   }
   return true
  })
  if(!pin||s<3.9)continue
  const x=(pin.x+.5)*s,y=(pin.y+.5)*s
  c.save();c.globalAlpha=isHover?1:s>38?.78:.94
  rect(c,x-width/2,y-15,width,30,4,'#20232eeb',ore.color+'7b',.9)
  rect(c,x-width/2,y-15,a+8,30,4,ore.color+'28')
  text(c,displayOre[patch.type],x-width/2+(a+8)/2,y+1,a*.76,ore.color,700)
  c.font='700 9px Manrope, sans-serif';c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle=ivory
  c.fillText(ore.name,x-width/2+a+15,y-2)
  c.fillStyle=ore.color+'b9';c.font='600 8.5px "IBM Plex Mono", monospace'
  c.fillText(formatter.format(stock),x-width/2+a+15,y+9)
  c.restore()
 }
}
function paintEffect(c:Context,e:Effect,s:number,now:number){
 const duration=e.type==='reward'||e.type==='upgrade'?950:360
 const p=Math.min(1,Math.max(0,(now-e.stamp)/duration)),a=1-p
 const footprint=sizeOf(e.kind,e.dir),x=e.at.x*s,y=e.at.y*s,w=footprint.w*s,h=footprint.h*s
 const tint=e.type==='remove'?'#dfa58f':e.type==='reward'?'#a9dbc2':ivory
 c.save();c.globalAlpha=a*.78
 if(e.type==='build'){
  rect(c,x+.5,y+.5,w-1,h-1,3,'#b8d0c91b',tint,1.35)
  if(s>10)path(c,[{x:x+w*p,y},{x:x+w*p,y:y+h}],tint,1.4)
 }else{
  const cx=x+w/2,cy=y+h/2
  ring(c,cx,cy,(.23+p)*Math.min(w,h)*.78,0,twoPi,tint,1.3)
  for(let i=0;i<6;i++){
   const ang=i*twoPi/6,rx=cx+Math.cos(ang)*w*(.21+p*.41),ry=cy+Math.sin(ang)*h*(.21+p*.41)
   face(c,polygon(rx,ry,s*(.06+a*.043),4,p+ang),tint,tint,0)
  }
 }
 c.restore()
}
function connectionHints(c:Context,b:Building,s:number){
 if(!arithmeticKinds.has(b.kind)&&b.kind!=='terminal'||s<15)return
 const input=inlets(b).map((p,i)=>({point:move(p,turn(b.dir,2)),label:String.fromCharCode(65+i),ink:i?'#c1b0eb':'#9cd8d2'}))
 const slots=b.kind==='terminal'?input:[...input,{point:move(outlet(b),b.dir),label:'→',ink:'#e8bc89'}]
 for(const {point,label,ink} of slots){
  const x=point.x*s,y=point.y*s
  c.save();c.setLineDash([3,3]);rect(c,x+1.5,y+1.5,s-3,s-3,3,ink+'14',ink,1.35);c.restore()
  text(c,label,x+s*.5,y+s*.19,s*.26,ink,700)
 }
}
function drillWarning(c:Context,b:Building,s:number){
 const exit=outlet(b),dir=DIR[b.dir],x=(exit.x+.5+dir.x*.75)*s,y=(exit.y+.5+dir.y*.75)*s
 const size=Math.max(11,Math.min(36,s*.99)),label=size>=22
 rect(c,x-size/2+.9,y-size/2+1.3,size,size,3,'#0a1018d5')
 rect(c,x-size/2,y-size/2,size,size,3,'#492f27','#f1be82',Math.max(.7,size*.046))
 if(label){
  text(c,'НЕТ',x,y-size*.19,size*.27,'#ffdcaf',700)
  text(c,'РУДЫ',x,y+size*.19,size*.25,'#ffdcaf',700)
 }else text(c,'!',x,y+size*.04,size*.71,'#ffdcaf',700)
}
export function render(c:Context,w:World,cam:Camera,width:number,height:number,alpha:number,overlay:Overlay,now=performance.now()){
 const s=TILE*cam.scale,left=cam.x-width/(2*s)-2,top=cam.y-height/(2*s)-2,right=cam.x+width/(2*s)+2,bottom=cam.y+height/(2*s)+2
 const time=(w.tick+(overlay.paused?0:alpha))/30
 c.save();c.translate(width/2-cam.x*s,height/2-cam.y*s);c.lineCap='round';c.lineJoin='round'
 floorPaint(c,w,cam,width,height,left,top,right,bottom,s,overlay.grid,overlay.cursor,!!overlay.ghost)
 const nw=network(w),visible=[...w.visible(left,top,right,bottom)],lines:Line[]=[]
 const forming=new Map(overlay.effects.filter(e=>e.type==='build').map(e=>[tileKey(e.at.x,e.at.y),ease((now-e.stamp)/240)]))
 const fade=(b:Building,paint:()=>void)=>{
  const opacity=forming.size?forming.get(tileKey(b.x,b.y)):undefined
  if(opacity!==undefined&&opacity<1){c.save();c.globalAlpha=.22+.78*opacity;paint();c.restore()}
  else paint()
 }
 for(const b of visible)if(belts.has(b.kind)){
  for(let i=0;i<b.tracks.length;i++){
   const p=b.kind==='split'?localSplit(b,i):b,l=nw.byTile.get(tileKey(p.x,p.y))
   if(l){lines.push(l);fade(b,()=>drawBelt(c,l,s,time,overlay.selected))}
  }
 }
 for(const l of lines)drawPackages(c,l,s,overlay.paused?1:alpha,overlay.math)
 const upgrade=overlay.effects.find(e=>e.type==='upgrade')
 const pulse=upgrade?Math.max(0,1-(now-upgrade.stamp)/900):0
 for(const b of visible)if(!arms.has(b.kind)&&!belts.has(b.kind))fade(b,()=>machine(c,w,b,s,time,overlay.selected===b.id,pulse,overlay.math))
 for(const b of visible)if(arms.has(b.kind)){
  const speed=b.kind==='fastArm'?6.2:b.kind==='longArm'?2.8:3.9
  const phase=b.motion?.phase==='approach'?2.2:b.motion?.phase==='return'?1.45:1
  const delta=b.off||overlay.paused?0:(alpha-1)*speed*phase/30
  fade(b,()=>armPaint(c,b,s,Math.max(0,b.progress+delta)))
 }
 const deposits=new Map<string,Patch>()
 for(let cy=Math.floor(top/CHUNK);cy<=Math.floor(bottom/CHUNK);cy++)for(let cx=Math.floor(left/CHUNK);cx<=Math.floor(right/CHUNK);cx++){
  for(const [key,patch] of w.terrain.get(cx,cy).deposits)deposits.set(key,patch)
 }
 labels(c,w,deposits.values(),s,overlay.cursor)
 for(const b of visible)if(b.kind==='drill'&&b.fault===EXHAUSTED_ORE)drillWarning(c,b,s)
 overlay.effects=overlay.effects.filter(e=>now-e.stamp<(e.type==='reward'||e.type==='upgrade'?950:360))
 for(const e of overlay.effects)paintEffect(c,e,s,now)
 const selected=w.buildings.get(overlay.selected)
 if(!overlay.ghost&&selected)connectionHints(c,selected,s)
 if(overlay.erase){
  const {from,to}=overlay.erase,x=Math.min(from.x,to.x),y=Math.min(from.y,to.y)
  rect(c,x*s+.8,y*s+.8,(Math.abs(from.x-to.x)+1)*s-1.6,(Math.abs(from.y-to.y)+1)*s-1.6,3,'#d8808440','#f6aaa2',1.4)
 }
 const ghost=overlay.ghost
 if(ghost?.destination)connectionHints(c,ghost.destination,s)
 if(ghost&&!overlay.erase)ghost.points.forEach((p,i)=>{
  const dir=ghost.directions?.[i]??ghost.dir,{w:a,h:b}=sizeOf(ghost.kind,dir),color=ghost.valid[i]?'#afdac2':'#e69f9a'
  rect(c,p.x*s+.75,p.y*s+.75,a*s-1.5,b*s-1.5,3,color+'25',color,1.3)
  if(s>13&&ghost.points.length<80){
   const cx=(p.x+a/2)*s,cy=(p.y+b/2)*s
   if(!belts.has(ghost.kind)&&!arms.has(ghost.kind)){
    c.save();c.globalAlpha=.53;shell(c,ghost.kind,p.x*s,p.y*s,a*s,b*s,s);c.restore()
    text(c,catalog[ghost.kind].symbol,cx,cy,s*.64,color,700)
   }
   c.save();c.translate(cx,cy)
   c.rotate(dir*Math.PI/2-(1-ease((now-overlay.turnAt)/175))*Math.PI/2)
   path(c,[{x:-s*.26,y:0},{x:s*.25,y:0},{x:s*.06,y:-s*.16},{x:s*.25,y:0},{x:s*.06,y:s*.16}],color,1.6)
   c.restore()
   if(ghost.valid[i]&&arithmeticKinds.has(ghost.kind))connectionHints(c,makeBuilding(0,ghost.kind,p.x,p.y,dir),s)
  }
 })
 else if(!overlay.erase&&overlay.cursor&&s>10){
  const p=overlay.cursor
  rect(c,p.x*s+.5,p.y*s+.5,s-1,s-1,2,'#e1d2a516','#bfb09270',.8)
 }
 c.restore()
}
function localSplit(b:Building,i:number){
 const right=DIR[(b.dir+1)%4]
 return {x:b.x+(right.x<0?1-i:right.x*i),y:b.y+(right.y<0?1-i:right.y*i)}
}

export function preview(c:Context,b:Building,w:number,h:number,time:number){
 c.clearRect(0,0,w,h)
 const s=Math.min(w,h)*.37,{w:tiles,h:rows}=sizeOf(b.kind,b.dir,b.size),q=s*2.15/Math.max(tiles,rows)
 c.save();c.translate((w-tiles*q)/2,(h-rows*q)/2)
 const x=tiles*q/2,y=rows*q/2
 if(belts.has(b.kind)){
  drawBelt(c,{b,slot:0,at:{x:0,y:0},entry:b.dir,index:0},q,time,0)
 }else if(arms.has(b.kind)){
  armPaint(c,b,q,b.motion?time%1:0)
 }else{
  shell(c,b.kind,0,0,tiles*q,rows*q,Math.max(13,q))
  const renderS=Math.max(10,q*.67)
  if(b.kind==='drill')drillPaint(c,b,x,y,renderS,time%1,!!time)
  else if(b.kind==='store')storePaint(c,b,x,y,renderS,time%1)
  else if(b.kind==='terminal')terminalPaint(c,b,x,y,renderS,.47,3,1)
  else if(framed(b.kind)){
   const pts=Array.from({length:40},(_,i)=>({x:x+Math.cos(i*.23+time)*q*1.40,y:y+Math.sin(i*.46+time)*q*1.25}))
   path(c,pts,inkFor(b.kind),1.2)
  }else arithmeticPaint(c,b,x,y,renderS,time%1,!!time)
 }
 c.restore()
}
