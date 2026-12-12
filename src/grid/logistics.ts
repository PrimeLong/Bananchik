import {automaticOutput,localTile,outlet} from './catalog'
import {DIR,STEP,move,tileKey,turn,type Building,type Direction,type Packet,type Point} from './types'
import type {World} from './world'

export const GAP=.53
export const TRANSPORT_RATE=.75
const SPEED=2.35*TRANSPORT_RATE
export const beltSpeed=(kind:Building['kind'])=>kind==='fastBelt'?4.5*TRANSPORT_RATE:SPEED
const EPS=1e-8
export type Line={b:Building;slot:number;at:Point;entry:Direction;next?:Line;index:number;split?:Line[]}
type Network={lines:Line[];order:Line[];byTile:Map<string,Line>;exits:Map<number,Line>;version:number}
const networks=new WeakMap<World,Network>()
function enters(line:Line,d:Direction){
 return line.b.kind!=='tunnelOut'&&d!==turn(line.b.dir,2)&&
  ((line.b.kind!=='tunnelIn'&&line.b.kind!=='split')||d===line.b.dir)
}
function downstreamFirst(lines:Line[]){
 const visited=new Uint8Array(lines.length),order:Line[]=[]
 for(const first of lines){
  if(visited[first.index])continue
  const stack=[first]
  while(stack.length){
   const line=stack.at(-1)!
   if(visited[line.index]){
    stack.pop()
    if(visited[line.index]===1){visited[line.index]=2;order.push(line)}
    continue
   }
   visited[line.index]=1
   for(const next of line.split??(line.next?[line.next]:[]))if(!visited[next.index])stack.push(next)
  }
 }
 return order
}
export function network(w:World){
 const cached=networks.get(w)
 if(cached?.version===w.topology)return cached
 const lines:Line[]=[],byTile=new Map<string,Line>(),exits=new Map<number,Line>()
 for(const b of w.belts.values())for(let slot=0;slot<b.tracks.length;slot++){
  const at=b.kind==='split'?localTile(b,0,slot):b
  const line:Line={b,slot,at,entry:b.dir,index:lines.length}
  lines.push(line);byTile.set(tileKey(at.x,at.y),line)
 }
 for(const line of lines){
  const b=line.b
  if(b.kind==='belt'||b.kind==='fastBelt'||b.kind==='sensor'){
   for(const d of [b.dir,turn(b.dir,1),turn(b.dir,3)]){
    const from=move(line.at,turn(d,2)),feed=byTile.get(tileKey(from.x,from.y))
    const machine=feed?undefined:w.getAt(from.x,from.y)
    if(feed?.b.dir===d&&feed.b.kind!=='tunnelIn'||machine&&machine.dir===d&&automaticOutput(machine.kind)){
     if(machine){const port=outlet(machine);if(port.x!==from.x||port.y!==from.y)continue}
     line.entry=d;break
    }
   }
  }
  if(b.kind==='tunnelIn'){
   for(let d=1;d<=8;d++){
    const at=move(line.at,b.dir,d),to=byTile.get(tileKey(at.x,at.y))
    if(to?.b.dir!==b.dir)continue
    if(to.b.kind==='tunnelOut'){exits.set(b.id,to);break}
    if(to.b.kind==='tunnelIn')break
   }
  }else{
   const at=move(line.at,b.dir),to=byTile.get(tileKey(at.x,at.y))
   if(to&&enters(to,b.dir))line.next=to
  }
 }
 for(const line of lines)if(line.b.kind==='split'){
  line.split=[0,1].flatMap(slot=>{
   const at=move(localTile(line.b,0,slot),line.b.dir),to=byTile.get(tileKey(at.x,at.y))
   return to&&enters(to,line.b.dir)?[to]:[]
  })
 }
 const value={version:w.topology,lines,order:downstreamFirst(lines),byTile,exits}
 networks.set(w,value)
 return value
}
function diagonal(p:number){
 const t=p*p*(3-2*p)
 return {x:p,y:t}
}
const intervals=24, diagonalDistances=[0]
for(let i=1;i<=intervals;i++){
 const a=diagonal((i-1)/intervals),b=diagonal(i/intervals)
 diagonalDistances.push(diagonalDistances[i-1]+Math.hypot(b.x-a.x,b.y-a.y))
}
const diagonalLength=diagonalDistances[intervals]
export function lineLength(entry:Direction,out:Direction,cross=0){
 return cross?diagonalLength:entry===out?1:Math.PI/4
}
export function beltPoint(entry:Direction,out:Direction,progress:number,cross=0):Point{
 const a=DIR[entry],b=DIR[out],p=Math.max(0,Math.min(1,progress))
 if(cross){
  const distance=p*diagonalLength
  let i=1
  while(i<intervals&&diagonalDistances[i]<distance)i++
  const t=diagonal(((i-1)+(distance-diagonalDistances[i-1])/(diagonalDistances[i]-diagonalDistances[i-1]))/intervals)
  return {x:.5+b.x*(t.x-.5)-b.y*t.y*cross,y:.5+b.y*(t.x-.5)+b.x*t.y*cross}
 }
 if(entry===out)return {x:.5+a.x*(p-.5),y:.5+a.y*(p-.5)}
 const cx=.5-a.x/2+b.x/2,cy=.5-a.y/2+b.y/2
 const angle=Math.sign(a.x*b.y-a.y*b.x)*p*Math.PI/2
 return {x:cx+(-b.x*Math.cos(angle)+b.y*Math.sin(angle))/2,y:cy+(-b.x*Math.sin(angle)-b.y*Math.cos(angle))/2}
}
const queue=(line:Line)=>line.b.tracks[line.slot]
const crossOf=(line:Line,p:Packet)=>(p.exit??line.slot)-line.slot
const lengthOf=(line:Line,p:Packet)=>lineLength(p.entry,line.b.dir,crossOf(line,p))
function compatible(line:Line,entry:Direction){
 if(line.b.off)return false
 const track=queue(line)
 if(track.length>=2||track.some(p=>p.entry!==entry))return false
 if(line.b.kind==='split'&&line.b.tracks[1-line.slot].some(p=>p.exit===line.slot))return false
 return true
}
function entryRoom(line:Line,entry:Direction){
 const tail=queue(line).at(-1)
 const distance=tail?tail.p*lengthOf(line,tail)-GAP:Infinity
 if(compatible(line,entry))return distance
 return Math.min(distance,-.001)
}
function add(w:World,line:Line,n:number,entry:Direction,p:number,id=w.nextPacket++){
 const track=queue(line),i=track.findIndex(item=>item.p<p)
 track.splice(i<0?track.length:i,0,{id,n,p,prev:p,entry})
}
function dropPosition(line:Line,d:Direction){
 const portal=line.b.kind==='tunnelIn'||line.b.kind==='split'
 if(portal&&!enters(line,d))return null
 const entry=queue(line)[0]?.entry??line.entry
 const p=d===entry?0:portal?0:.5
 if(!compatible(line,entry))return null
 const gap=GAP/lineLength(entry,line.b.dir)
 return queue(line).every(item=>Math.abs(item.p-p)>=gap-EPS)?{entry,p}:null
}
export function hasBeltRoom(w:World,at:Point,d:Direction){
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 return !!line&&line.b.kind!=='tunnelOut'&&!!dropPosition(line,d)
}
export function dropBelt(w:World,at:Point,d:Direction):((n:number,id?:number)=>boolean)|null{
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 if(!line||line.b.kind==='tunnelOut'||line.b.off)return null
 return (n,id)=>{
  const slot=dropPosition(line,d)
  if(!slot)return false
  add(w,line,n,slot.entry,slot.p,id);return true
 }
}
export function dropFromPort(w:World,at:Point,d:Direction,n:number){
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 if(!line||!enters(line,d)||entryRoom(line,d)<-EPS)return false
 add(w,line,n,d,0);return true
}
export function beltLanding(w:World,at:Point,d:Direction):Point|null{
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 const slot=line&&dropPosition(line,d)
 if(!line||!slot)return null
 const point=beltPoint(slot.entry,line.b.dir,slot.p)
 return {x:at.x+point.x,y:at.y+point.y}
}
export function beltPeek(w:World,at:Point,accept:(n:number)=>boolean){
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 const p=line&&queue(line).find(p=>p.p>=.07&&accept(p.n))
 if(!line||!p)return null
 const v=beltPoint(p.entry,line.b.dir,p.p,crossOf(line,p))
 return {id:p.id,n:p.n,x:at.x+v.x,y:at.y+v.y}
}
export function beltPickup(w:World,at:Point,accept:(n:number)=>boolean,id?:number){
 const line=network(w).byTile.get(tileKey(at.x,at.y))
 if(!line)return null
 const track=queue(line),index=track.findIndex(p=>p.p>=.07&&(id===undefined||p.id===id)&&accept(p.n))
 return index<0?null:track.splice(index,1)[0].n
}
function splitTarget(line:Line,nw:Network,slot:number){
 const at=move(localTile(line.b,0,slot),line.b.dir),next=nw.byTile.get(tileKey(at.x,at.y))
 return next&&enters(next,line.b.dir)?next:undefined
}
type PortCheck=(at:Point,dir:Direction,n:number)=>boolean
function exitPoint(line:Line,slot:number){return move(localTile(line.b,0,slot),line.b.dir)}
function chooseSplit(line:Line,p:Packet,nw:Network,portReady?:PortCheck){
 const b=line.b
 if(p.exit!==undefined)return
 const first=b.filter!==null?(Math.abs(p.n-b.filter)<EPS?0:1):b.priority>=0?b.priority:b.cursor%2
 const attempts=b.filter!==null?[first]:[first,1-first]
 const peer=b.tracks[1-line.slot]
 for(const slot of attempts){
  const to=splitTarget(line,nw,slot)
  const ready=to?entryRoom(to,b.dir)>=-EPS:portReady?.(exitPoint(line,slot),b.dir,p.n)
  if(!ready||peer.some(packet=>packet.exit===slot))continue
  if(slot!==line.slot&&peer.some(packet=>packet.exit!==undefined))continue
  p.exit=slot;b.cursor=1-slot;return
 }
}
type Crossing={line:Line;entry:Direction;at:number;length:number;cross:number}
const crossings=new WeakMap<Packet,Crossing>()
const arrived=new WeakMap<Packet,number>()
export function redirectTrack(b:Building,dir:Direction,entry:Direction){
 const track=b.tracks[0]
 if(!track.length)return
 const spacing=GAP/lineLength(entry,dir)
 let limit=1
 for(const [i,p] of track.entries()){
  p.entry=entry;p.prev=p.p=Math.max((track.length-i-1)*spacing,Math.min(limit,p.p))
  limit=p.p-spacing;crossings.delete(p)
 }
}
export function packetPosition(line:Line,p:Packet,alpha:number):Point{
 const before=crossings.get(p)
 const length=lengthOf(line,p)
 if(before){
  const remaining=(1-before.at)*before.length,travel=(remaining+p.p*length)*alpha
  if(travel<remaining){
   const v=beltPoint(before.entry,before.line.b.dir,before.at+travel/before.length,before.cross)
   return {x:before.line.at.x+v.x,y:before.line.at.y+v.y}
  }
  const v=beltPoint(p.entry,line.b.dir,(travel-remaining)/length,crossOf(line,p))
  return {x:line.at.x+v.x,y:line.at.y+v.y}
 }
 const v=beltPoint(p.entry,line.b.dir,p.prev+(p.p-p.prev)*alpha,crossOf(line,p))
 return {x:line.at.x+v.x,y:line.at.y+v.y}
}
function pass(w:World,line:Line,to:Line,p:Packet,at:number,length:number){
 const b=line.b
 crossings.set(p,{line,entry:p.entry,at:p.prev,length,cross:crossOf(line,p)})
 p.entry=b.dir;p.exit=undefined
 p.p=p.prev=to.b.kind==='split'?0:Math.max(0,at)/lineLength(b.dir,to.b.dir)
 queue(to).push(p);arrived.set(p,w.tick)
}
export function beltTick(w:World,receive?:(at:Point,dir:Direction,packet:Packet)=>boolean,portReady?:PortCheck){
 const nw=network(w)
 for(const line of nw.lines)for(const p of queue(line)){p.prev=p.p;crossings.delete(p)}
 for(const line of nw.order){
  const {b}=line,track=queue(line)
  if(b.off)continue
  const portal=b.kind==='tunnelIn',split=b.kind==='split',dest=portal?nw.exits.get(b.id):undefined
  if(dest&&b.transit.length){
   const end=Math.abs(dest.at.x-b.x)+Math.abs(dest.at.y-b.y)-1
   let cap=end+Math.min(0,entryRoom(dest,b.dir))
   if(!Number.isFinite(cap))cap=end
   let consumed=0
   for(const packet of b.transit){
    if(packet.target!==dest.b.id)continue
    packet.progress=Math.max(packet.progress,Math.min(cap,packet.progress+SPEED*STEP))
    if(packet.progress>=end-EPS&&entryRoom(dest,b.dir)>=-EPS){
     const p:Packet={id:packet.id,n:packet.n,p:0,prev:0,entry:b.dir}
     queue(dest).push(p);arrived.set(p,w.tick);consumed++
    }
    cap=packet.progress-GAP
   }
   if(consumed)b.transit.splice(0,consumed)
  }
  let leader=Infinity
  for(let i=0;i<track.length;i++){
   const p=track[i]
   if(arrived.get(p)===w.tick){leader=p.p*lengthOf(line,p);continue}
   if(split&&i===0)chooseSplit(line,p,nw,portReady)
   const len=lengthOf(line,p)
   const next=split?(p.exit===undefined?undefined:splitTarget(line,nw,p.exit)):line.next
   const room=next?entryRoom(next,b.dir):portal&&dest?(b.transit.at(-1)?.progress??Infinity)-GAP:0
   const start=p.p*len
   const splitLimit=split&&p.exit===undefined?0:Infinity
   const limit=Math.min(leader-GAP,len+room)
   const at=Math.max(start,Math.min(limit,splitLimit,start+beltSpeed(b.kind)*STEP))
   const delivered=i===0&&at>=len-EPS&&!next&&!portal&&(!split||p.exit!==undefined)&&
    receive?.(split?exitPoint(line,p.exit!):move(line.at,b.dir),b.dir,p)
   if(i===0&&at>=len-EPS&&room>=-EPS&&(next||portal&&dest||delivered)){
    track.shift();i--
    if(next)pass(w,line,next,p,at-len,len)
    else if(dest)b.transit.push({id:p.id,n:p.n,target:dest.b.id,progress:Math.max(0,at-len)})
    b.handled++;b.last=p.n;b.lastWork=w.tick;leader=at
   }else{p.p=Math.min(1,at/len);leader=at}
  }
 }
}
