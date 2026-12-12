import {arms,belts,catalog,framed,inputCount} from './catalog'
import {GAP,lineLength} from './logistics'
import {CHUNK,type Building,type Camera,type Contract} from './types'
import type {Geology,CustomPatch} from './terrain'
import {World} from './world'

const LEGACY='numflow.cell.v3.'
const PREFIX='numflow.cell.v4.'
type Mode='campaign'|'sandbox'
type Save={v:4;geology?:Geology;laboratory?:{unlimited:boolean;patches:CustomPatch[]};nextPacket:number;seed:number;sandbox:boolean;credit:number;tick:number;next:number;received:number;completed:number;camera:Camera;
  inventory:[number,number][];contracts:Contract[];buildings:Building[];resources:[number,number,[number,number][]][]}
export function snapshot(w:World,camera:Camera):Save{
 return {v:4,geology:w.geology,nextPacket:w.nextPacket,seed:w.seed,sandbox:w.sandbox,credit:w.credit,tick:w.tick,next:w.next,received:w.received,completed:w.completed,camera,
  laboratory:w.sandbox?{unlimited:w.terrain.unlimited,patches:[...w.terrain.custom.values()]}:undefined,
  inventory:[...w.inventory],contracts:w.contracts,buildings:[...w.buildings.values()],
  resources:[...w.terrain.chunks.values()].filter(c=>c.dirty.size).map(c=>[c.cx,c.cy,[...c.dirty]])}
}
export const encode=(w:World,camera:Camera)=>JSON.stringify(snapshot(w,camera))
const integers=(...values:number[])=>values.every(Number.isSafeInteger)
const finite=(...values:number[])=>values.every(Number.isFinite)
const numbers=(values:unknown):values is number[]=>Array.isArray(values)&&values.every(Number.isFinite)
function validBuilding(b:Building):boolean{
 if(b?.motion&&(!arms.has(b.kind)||!['approach','carry','return'].includes(b.motion.phase)||
  !b.motion.from||!b.motion.to||b.motion.id!==undefined&&(!integers(b.motion.id)||b.motion.id<1)||!finite(b.motion.from.x,b.motion.from.y,b.motion.to.x,b.motion.to.y,b.motion.value)))return false
 if(b?.sample&&(!finite(b.sample.a)||b.sample.b!==undefined&&!finite(b.sample.b)||b.sample.at&&!finite(b.sample.at.x,b.sample.at.y)))return false
 if(!b||!Object.hasOwn(catalog,b.kind)||!integers(b.id,b.x,b.y,b.dir,b.ore,b.size,b.cursor,b.ready,b.handled,b.contract,b.lastWork)||
 b.id<1||b.id>0xffffffff||b.dir<0||b.dir>3||b.ore<0||b.ore>8||b.cursor<0||
 (b.size!==0&&!(b.size===7&&framed(b.kind)))||!finite(b.progress)||b.progress<0||b.progress>1||
 (b.control!==undefined&&(!integers(b.control)||b.control<0))||(b.last!==null&&!finite(b.last))||(b.held!==null&&!finite(b.held))||(b.filter!==null&&!finite(b.filter))||
 ![-1,0,1].includes(b.priority)||typeof b.off!=='boolean'||typeof b.fault!=='string')return false
 return Array.isArray(b.inputs)&&b.inputs.length===inputCount(b.kind)&&b.inputs.every(numbers)&&
 numbers(b.output)&&numbers(b.stock)&&numbers(b.history)&&numbers(b.times)&&
 Array.isArray(b.pairs)&&b.pairs.every(p=>p&&finite(p.x,p.y))&&
 Array.isArray(b.tracks)&&b.tracks.length===(b.kind==='split'?2:belts.has(b.kind)?1:0)&&
 b.tracks.every(track=>Array.isArray(track)&&track.length<=2&&track.every(p=>p&&integers(p.id)&&p.id>0&&finite(p.n,p.p,p.prev)&&p.p>=0&&p.p<=1&&[0,1,2,3].includes(p.entry)&&(p.exit===undefined||(b.kind==='split'&&[0,1].includes(p.exit)))))&&
 Array.isArray(b.transit)&&b.transit.every(p=>p&&integers(p.id,p.target)&&p.id>0&&finite(p.n,p.progress)&&p.progress>=0)&&
 (!arms.has(b.kind)||b.tracks.length===0)
}
type LegacyBuilding=Omit<Building,'tracks'|'transit'>&{
 lanes:{n:number;p:number;entry:Building['dir']}[][][];
 transit:{n:number;target:number;progress:number}[]
}
function migrate(old:Omit<Save,'v'|'buildings'>&{v:3;buildings:LegacyBuilding[]}):Save{
 let nextPacket=1
 const inventory=new Map(old.inventory)
 const recover=(n:number)=>inventory.set(n,(inventory.get(n)??0)+1)
 const buildings=old.buildings.map(({lanes,transit,...b})=>{
  const tracks=lanes.map(pair=>{
   const sorted=pair.flat().sort((a,b)=>b.p-a.p),entry=sorted[0]?.entry??b.dir
   const gap=GAP/lineLength(entry,b.dir)
   let front=1,placed=0
   return sorted.flatMap(packet=>{
    const p=Math.min(front,packet.p)
    if(p<0||placed>=2){recover(packet.n);return []}
    front=p-gap;placed++
    return [{id:nextPacket++,n:packet.n,entry,p,prev:p}]
   })
  })
  let front=Infinity
  const underground=transit.slice().sort((a,b)=>b.progress-a.progress).flatMap(packet=>{
   const progress=Math.min(front,packet.progress)
   if(progress<0){recover(packet.n);return []}
   front=progress-GAP
   return [{id:nextPacket++,n:packet.n,target:packet.target,progress}]
  })
  return {...b,tracks,transit:underground}
 })
 return {...old,v:4,nextPacket,inventory:[...inventory],buildings}
}
export function decode(text:string):{world:World;camera:Camera}{
 const parsed=JSON.parse(text)
 const s:Save=parsed?.v===3?migrate(parsed):parsed
 if(!s||s.v!==4||(s.geology!==undefined&&s.geology!==1&&s.geology!==2)||!s.camera||!finite(s.seed,s.credit,s.camera.x,s.camera.y,s.camera.scale)||typeof s.sandbox!=='boolean'||
 !integers(s.tick,s.next,s.nextPacket,s.received,s.completed)||s.nextPacket<1||s.tick<0||s.next<1||s.camera.scale<.15||s.camera.scale>2.65||
 !Array.isArray(s.inventory)||!s.inventory.every(v=>Array.isArray(v)&&v.length===2&&finite(v[0])&&integers(v[1])&&v[1]>=1)||
 !Array.isArray(s.contracts)||!s.contracts.every(c=>c&&integers(c.id,c.goal,c.done,c.reward,c.window,c.second,c.recent)&&finite(c.value)&&c.goal>=1&&c.done>=0&&c.done<=c.goal&&typeof c.claimed==='boolean'&&['batch','rate','continuous'].includes(c.mode)&&(c.mode==='batch'||(integers(c.minimum!)&&c.minimum!>0)))||
 !Array.isArray(s.buildings)||!s.buildings.every(validBuilding)||!Array.isArray(s.resources))throw Error('save')
 const w=new World(s.seed,s.sandbox,s.geology??1)
 w.credit=s.credit;w.tick=s.tick;w.next=s.next;w.nextPacket=s.nextPacket;w.received=s.received;w.completed=s.completed;w.contracts=s.contracts
 if(s.laboratory!==undefined){
  if(!w.sandbox||!s.laboratory||typeof s.laboratory.unlimited!=='boolean'||!Array.isArray(s.laboratory.patches))throw Error('laboratory')
  for(const spec of s.laboratory.patches)if(!spec||!w.plant(spec))throw Error('deposit')
  w.setUnlimited(s.laboratory.unlimited)
 }
 s.inventory.forEach(([n,amount])=>w.inventory.set(n,amount))
 for(const item of s.resources){
  if(!Array.isArray(item)||!integers(item[0],item[1])||!Array.isArray(item[2]))throw Error('terrain')
  const [x,y,changes]=item,c=w.terrain.get(x,y)
  for(const [index,n] of changes){
   if(!integers(index,n)||index<0||index>=CHUNK*CHUNK||n<0||n>c.initial[index])throw Error('ore')
   c.remaining[index]=n;c.dirty.set(index,n)
  }
  c.revision++
 }
 const ids=new Set<number>()
 for(const b of s.buildings){
  if(b.id>=s.next||!w.insert(b))throw Error('occupancy')
  const cargo=[...b.tracks.flat(),...b.transit].map(packet=>packet.id)
  if(b.held!==null&&b.motion?.id!==undefined)cargo.push(b.motion.id)
  for(const id of cargo){
   if(id>=s.nextPacket||ids.has(id))throw Error('packet')
   ids.add(id)
  }
 }
 return {world:w,camera:s.camera}
}
export function writeSave(w:World,camera:Camera){
 localStorage.setItem(PREFIX+(w.sandbox?'sandbox':'campaign'),encode(w,camera))
 localStorage.setItem(PREFIX+'mode',w.sandbox?'sandbox':'campaign')
}
export function loadSave(mode:Mode){
 try{
  const file=localStorage.getItem(PREFIX+mode)??localStorage.getItem(LEGACY+mode)
  if(file)return decode(file)
 }catch{}
 return null
}
export function lastMode():Mode{
 return (localStorage.getItem(PREFIX+'mode')??localStorage.getItem(LEGACY+'mode'))==='sandbox'?'sandbox':'campaign'
}
export function legacyBackup(){
 const values:Record<string,string>={}
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(key?.startsWith('numflow.')&&!key.startsWith(PREFIX)&&(!key.startsWith(LEGACY)||key===LEGACY+'campaign'||key===LEGACY+'sandbox')){
   const value=localStorage.getItem(key)
   if(value!==null)values[key]=value
  }
 }
 return Object.keys(values).length?JSON.stringify({format:'NUMFLOW legacy backup',values},null,2):null
}
