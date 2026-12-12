import {arms,belts,catalog,editableBelt,framed,inputCount,localTile,replacesBelt,sizeOf} from './catalog'
import {redirectTrack} from './logistics'
import {contract,newOrders} from './contracts'
import {openConcept,conceptFor,concepts,unlocked} from './discoveries'
import {address,Terrain,type Geology,type CustomPatch} from './terrain'
import {CHUNK,move,tileKey,turn,type Building,type Contract,type Direction,type Kind,type Point} from './types'

export const boundsOverlap=(x:number,y:number,w:number,h:number,left:number,top:number,right:number,bottom:number)=>x+w>left&&y+h>top&&x<right&&y<bottom
export function makeBuilding(id:number,kind:Kind,x:number,y:number,dir:Direction,ore=0):Building{
 return {id,kind,x,y,dir,ore,size:0,off:false,inputs:Array.from({length:inputCount(kind)},()=>[]),output:[],stock:[],
  tracks:Array.from({length:belts.has(kind)?kind==='split'?2:1:0},()=>[]),transit:[],held:null,progress:0,ready:0,last:null,
  history:[],pairs:[],handled:0,times:[],contract:0,priority:-1,filter:null,cursor:0,fault:'',lastWork:-1}
}
export class World{
 readonly terrain:Terrain
 readonly buildings=new Map<number,Building>()
 readonly belts=new Map<number,Building>()
 readonly arms=new Map<number,Building>()
 readonly machines=new Map<number,Building>()
 readonly inventory=new Map<number,number>()
 contracts:Contract[]
 credit=430
 tick=0
 next=1
 nextPacket=1
 received=0
 completed=0
 topology=0
 constructor(readonly seed:number,readonly sandbox=false,readonly geology:Geology=2){
  this.terrain=new Terrain(seed,geology)
  this.contracts=sandbox?[{...contract(1),goal:999999999}]:geology===1?[1,2,3,9].map(id=>contract(id,true)):newOrders([])
 }
 get level(){
  const throughput=this.contracts.filter(c=>c.mode==='rate'&&c.claimed).length
  return Math.min(6,1+Math.floor(this.completed/2),2+throughput*2)
 }
 setUnlimited(active:boolean){this.terrain.unlimited=this.sandbox&&active}
 plant(spec:CustomPatch){return this.sandbox&&this.terrain.plant(spec)}
 get discoveries(){return concepts.filter(c=>this.isDiscovered(c))}
 isDiscovered(c:typeof concepts[number]){
  if(this.sandbox)return true
  if(this.geology===1)return c.kinds.some(kind=>unlocked(kind,this.contracts,false,this.level))
  return openConcept(c,this.contracts)
 }
 canBuild(kind:Kind){return unlocked(kind,this.contracts,this.sandbox,this.geology===1?this.level:null)}
 requirement(kind:Kind){
  return this.geology===1?'Развитие ядра':conceptFor(kind)?.title??'Математическое открытие'
 }
 getAt(x:number,y:number):Building|undefined{
  const {cx,cy,i}=address(x,y)
  const id=this.terrain.chunks.get(tileKey(cx,cy))?.occupancy[i]
  return id?this.buildings.get(id):undefined
 }
 *cells(x:number,y:number,w:number,h:number){
  for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)yield this.terrain.cell(x+dx,y+dy)
 }
 drillOre(x:number,y:number){
  const stock=new Map<number,number>()
  for(const {chunk,index} of this.cells(x,y,3,3)){
   const remaining=this.terrain.available(chunk,index),ore=chunk.ore[index]
   if(remaining&&ore)stock.set(ore,(stock.get(ore)??0)+remaining)
  }
  return [...stock].sort((a,b)=>b[1]-a[1])[0]?.[0]??0
 }
 check(kind:Kind,x:number,y:number,dir:Direction,size=0,skip=0):string {
  const {w,h}=sizeOf(kind,dir,size)
  if(kind==='core'&&[...this.machines.values()].some(item=>item.kind==='core'&&item.id!==skip))return 'Ядро уже построено'
  if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y))return 'Вне сетки'
  for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++){
   const found=this.getAt(x+dx,y+dy)
   if(found&&found.id!==skip&&!replacesBelt(kind,found.kind))return 'Клетка занята'
  }
  if(kind==='drill'&&!this.drillOre(x,y))return 'Нет залежи под корпусом'
  if(!this.canBuild(kind))return 'Требуется открытие: '+this.requirement(kind)
  if(!this.sandbox&&this.credit<catalog[kind].cost)return 'Недостаточно NF'
  return ''
 }
 place(kind:Kind,x:number,y:number,dir:Direction,free=false):Building|undefined {
  const reason=this.check(kind,x,y,dir)
  if(reason&&!(free&&reason.startsWith('Требуется открытие:')))return
  const b=makeBuilding(this.next++,kind,x,y,dir,kind==='drill'?this.drillOre(x,y):0)
  if(kind==='terminal')b.contract=this.contracts.find(c=>!c.claimed)?.id??0
  if(belts.has(kind)){
   const slots=b.tracks.map((_,i)=>kind==='split'?localTile(b,0,i):b)
   for(const [i,cell] of slots.entries()){
    const old=this.getAt(cell.x,cell.y)
    if(!old||!replacesBelt(kind,old.kind))continue
    redirectTrack(old,dir,dir)
    b.tracks[i]=old.tracks[0]
    const {chunk,index}=this.terrain.cell(old.x,old.y)
    chunk.occupancy[index]=0
    this.buildings.delete(old.id);this.belts.delete(old.id)
   }
  }
  if(!this.insert(b))return
  if(!free&&!this.sandbox)this.credit-=catalog[kind].cost
  return b
 }
 insert(b:Building){
  if(this.buildings.has(b.id))return false
  const {w,h}=sizeOf(b.kind,b.dir,b.size)
  const cells=[...this.cells(b.x,b.y,w,h)]
  if(cells.some(({chunk,index})=>chunk.occupancy[index]))return false
  for(const {chunk,index} of cells)chunk.occupancy[index]=b.id
  this.buildings.set(b.id,b)
  this.topology++
  if(belts.has(b.kind))this.belts.set(b.id,b)
  else if(arms.has(b.kind))this.arms.set(b.id,b)
  else this.machines.set(b.id,b)
  return true
 }
 redirectBelt(b:Building,dir:Direction){
  if(!editableBelt(b.kind)||b.dir===dir)return false
  const oldEntry=b.tracks[0][0]?.entry??dir
  const inlet=move(b,turn(oldEntry,2))
  const source=this.getAt(inlet.x,inlet.y)
  const entry=oldEntry!==turn(dir,2)&&source?.dir===oldEntry?oldEntry:dir
  redirectTrack(b,dir,entry)
  b.dir=dir;this.topology++
  return true
 }
 rotate(b:Building){
  const dir=((b.dir+1)%4) as Direction
  if(editableBelt(b.kind))return this.redirectBelt(b,dir)
  if(b.kind==='core'||b.held!==null||b.transit.length||b.tracks.some(track=>track.length))return false
  const old=sizeOf(b.kind,b.dir,b.size),next=sizeOf(b.kind,dir,b.size)
  const target=[...this.cells(b.x,b.y,next.w,next.h)]
  if(target.some(({chunk,index})=>chunk.occupancy[index]&&chunk.occupancy[index]!==b.id))return false
  for(const {chunk,index} of this.cells(b.x,b.y,old.w,old.h))chunk.occupancy[index]=0
  b.dir=dir;b.motion=undefined;b.progress=0
  for(const {chunk,index} of target)chunk.occupancy[index]=b.id
  this.topology++
  return true
 }
 expand(b:Building){
  if(!framed(b.kind)||b.size===7||(!this.sandbox&&this.credit<60))return false
  if(this.check(b.kind,b.x,b.y,b.dir,7,b.id)==='Клетка занята')return false
  // Keep the five-tile input edge and all existing samples.
  if([...this.cells(b.x,b.y,7,7)].some(({chunk,index})=>chunk.occupancy[index]&&chunk.occupancy[index]!==b.id))return false
  b.size=7;this.topology++
  for(const {chunk,index} of this.cells(b.x,b.y,7,7))chunk.occupancy[index]=b.id
  if(!this.sandbox)this.credit-=60
  return true
 }
 recover(n:number){this.inventory.set(n,(this.inventory.get(n)??0)+1)}
 withdraw(n:number,b:Building){
  const amount=this.inventory.get(n)??0
  if(b.kind!=='store'||!amount||b.stock.length>=64)return false
  if(amount===1)this.inventory.delete(n)
  else this.inventory.set(n,amount-1)
  b.stock.push(n)
  return true
 }
 remove(x:number,y:number){
  const b=this.getAt(x,y)
  if(!b||b.kind==='core')return false
  const {w,h}=sizeOf(b.kind,b.dir,b.size)
  for(const {chunk,index} of this.cells(b.x,b.y,w,h))chunk.occupancy[index]=0
  for(const n of [...b.inputs.flat(),...b.output,...b.stock])this.recover(n)
  for(const track of b.tracks)for(const item of track)this.recover(item.n)
  for(const item of b.transit)this.recover(item.n)
  if(b.held!==null)this.recover(b.held)
  if(b.kind==='tunnelOut')for(const entry of this.belts.values()){
   if(entry.kind!=='tunnelIn')continue
   entry.transit=entry.transit.filter(item=>{
    if(item.target!==b.id)return true
    this.recover(item.n);return false
   })
  }
  this.buildings.delete(b.id)
  this.belts.delete(b.id);this.topology++
  this.arms.delete(b.id);this.machines.delete(b.id)
  if(!this.sandbox)this.credit+=Math.floor(catalog[b.kind].cost*.75)
  return true
 }
 claim(id:number){
  const c=this.contracts.find(item=>item.id===id)
  if(!c||c.claimed||c.mode==='continuous'||c.done<c.goal||this.sandbox)return false
  c.claimed=true;this.completed++;this.credit+=c.reward
  if(this.geology===2)this.contracts.push(...newOrders(this.contracts))
  else{
   const ids=new Set(this.contracts.map(item=>item.id))
   const next=Array.from({length:this.contracts.length+1},(_,i)=>i+1).find(n=>!ids.has(n))!
   this.contracts.push(contract(next,true))
  }
  return true
 }
 *visible(left:number,top:number,right:number,bottom:number){
  const seen=new Set<number>()
  for(let cy=Math.floor(top/CHUNK);cy<=Math.floor(bottom/CHUNK);cy++)for(let cx=Math.floor(left/CHUNK);cx<=Math.floor(right/CHUNK);cx++){
   const chunk=this.terrain.chunks.get(tileKey(cx,cy))
   if(!chunk)continue
   for(const id of chunk.occupancy){
    if(!id||seen.has(id))continue
    seen.add(id)
    const b=this.buildings.get(id)!
    const {w,h}=sizeOf(b.kind,b.dir,b.size)
    if(boundsOverlap(b.x,b.y,w,h,left,top,right,bottom))yield b
   }
  }
 }
}
export function cursorAnchor(kind:Kind,cell:Point,dir:Direction):Point{
 const {w,h}=sizeOf(kind,dir)
 return {x:cell.x-Math.floor(w/2),y:cell.y-Math.floor(h/2)}
}
