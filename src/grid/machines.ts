import {arms,automaticOutput,belts,binary,framed,inlets,outlet} from './catalog'
import {accepts,contractTick,deliver} from './contracts'
import {beltLanding,beltPeek,beltPickup,beltTick,dropBelt,dropFromPort,hasBeltRoom,TRANSPORT_RATE} from './logistics'
import {DIR,STEP,move,turn,type Building,type Point} from './types'
import type {World} from './world'

const same=(a:Point,b:Point)=>a.x===b.x&&a.y===b.y
const INPUT_LIMIT=4,OUTPUT_LIMIT=5
export const EXHAUSTED_ORE='Руда под экстрактором закончилась'
function targetSlot(b:Building,p:Point){
 return b.kind==='store'?0:inlets(b).findIndex(inlet=>same(inlet,p))
}
function targetAccepts(w:World,p:Point,dir:Building['dir'],n:number){
 const b=w.getAt(p.x,p.y)
 if(!b||b.off)return false
 if(belts.has(b.kind))return hasBeltRoom(w,p,dir)
 if(b.kind==='core'||b.kind==='drill'||arms.has(b.kind))return false
 const slot=targetSlot(b,p)
 if(slot<0)return false
 if(b.kind==='terminal')return accepts(w.contracts.find(c=>c.id===b.contract),n)
 return b.kind==='store'?b.stock.length<64:b.inputs[slot].length<INPUT_LIMIT
}
function load(w:World,p:Point,dir:Building['dir'],n:number,id?:number){
 if(!targetAccepts(w,p,dir,n))return false
 const b=w.getAt(p.x,p.y)!
 if(belts.has(b.kind))return dropBelt(w,p,dir)?.(n,id)??false
 if(b.kind==='terminal'){
  const c=w.contracts.find(c=>c.id===b.contract)!
  deliver(c)
  w.received++;b.handled++;b.last=n;b.lastWork=w.tick
  b.times.push(w.tick)
 }else if(b.kind==='store'){
  b.stock.push(n);b.last=n;b.lastWork=w.tick;b.handled++
 }else b.inputs[targetSlot(b,p)].push(n)
 return true
}
function sourceTake(w:World,p:Point,canTake:(n:number)=>boolean,id?:number){
 const b=w.getAt(p.x,p.y)
 if(!b)return null
 if(belts.has(b.kind))return beltPickup(w,p,canTake,id)
 if(b.kind==='core'||b.kind==='terminal'||arms.has(b.kind))return null
 const queue=b.kind==='store'?b.stock:b.output
 if(b.kind!=='store'&&!same(outlet(b),p))return null
 // Buffered machinery preserves its output order; a storage can sort.
 const i=b.kind==='store'?queue.findIndex(canTake):queue.length&&canTake(queue[0])?0:-1
 return i<0?null:queue.splice(i,1)[0]
}
export const reachOf=(b:Building)=>b.kind==='longArm'?2:1
export const sourceOf=(b:Building)=>move(b,turn(b.dir,2),reachOf(b))
export const targetOf=(b:Building)=>move(b,b.dir,reachOf(b))
function seek(w:World,p:Point,d:Building['dir'],accept:(n:number)=>boolean){
 const b=w.getAt(p.x,p.y)
 if(!b)return null
 if(belts.has(b.kind))return beltPeek(w,p,accept)
 if(b.kind==='core'||b.kind==='terminal'||arms.has(b.kind))return null
 if(b.kind!=='store'&&!same(outlet(b),p))return null
 const n=b.kind==='store'?b.stock.find(accept):b.output[0]
 return n===undefined||!accept(n)?null:{n,id:undefined,x:p.x+.5+DIR[d].x*.18,y:p.y+.5+DIR[d].y*.18}
}
function landing(w:World,p:Point,d:Building['dir']){
 const b=w.getAt(p.x,p.y)
 if(b&&belts.has(b.kind)){
  const at=beltLanding(w,p,d)
  if(at)return at
 }
 const inset=b&&!belts.has(b.kind)?.33:0
 return {x:p.x+.5-DIR[d].x*inset,y:p.y+.5-DIR[d].y*inset}
}
export function armTick(w:World){
 for(const b of w.arms.values()){
  if(b.off)continue
  const to=targetOf(b),from=sourceOf(b),speed=b.kind==='fastArm'?6.2:b.kind==='longArm'?2.8:3.9
  const accept=(n:number)=>(b.kind!=='filterArm'||b.filter===null||Math.abs(n-b.filter)<1e-8)&&targetAccepts(w,to,b.dir,n)
  if(b.held!==null){
   b.motion??={phase:'carry',from:{x:from.x+.5,y:from.y+.5},to:landing(w,to,b.dir),value:b.held}
   b.progress=Math.min(1,b.progress+speed*STEP)
   if(b.progress>=1&&load(w,to,b.dir,b.held,b.motion.id)){
    b.last=b.held;b.held=null;b.lastWork=w.tick;b.handled++
    b.motion.phase='return';b.progress=0
   }
  }else if(b.motion?.phase==='return'){
   b.progress=Math.min(1,b.progress+speed*STEP*1.45)
   if(b.progress>=1){b.progress=0;b.motion=undefined}
  }else if(b.motion?.phase==='approach'){
   const candidate=seek(w,from,b.dir,accept)
   if(!candidate){b.motion=undefined;b.progress=0;continue}
   b.motion.from=candidate
   b.progress=Math.min(1,b.progress+speed*STEP*2.2)
   if(b.progress<1)continue
   const picked=sourceTake(w,from,n=>n===candidate.n&&accept(n),candidate.id)
   if(picked!==null){b.held=picked;b.lastWork=w.tick;b.motion.phase='carry';b.motion.value=picked;b.motion.id=candidate.id;b.motion.to=landing(w,to,b.dir)}
   else b.motion=undefined
   b.progress=0
  }else{
   const candidate=seek(w,from,b.dir,accept)
   b.progress=0
   if(candidate)b.motion={phase:'approach',from:candidate,to:landing(w,to,b.dir),id:candidate.id,value:candidate.n}
  }
 }
}
export function localStock(w:World,b:Building){
 let count=0
 for(const {chunk,index} of w.cells(b.x,b.y,3,3))if(chunk.ore[index]===b.ore)count+=w.terrain.available(chunk,index)
 return count
}
function quotaReached(w:World,b:Building){
 if(!b.control)return false
 const c=w.contracts.find(order=>order.id===b.control)
 return !!c&&c.done>=c.goal
}
function updateDrill(w:World,b:Building){
 const out=outlet(b),next=move(out,b.dir)
 const adjacent=w.getAt(next.x,next.y)
 const direct=dropBelt(w,next,b.dir)
 if(b.output.length&&dropFromPort(w,next,b.dir,b.output[0]))b.output.shift()
 const distant=move(out,b.dir,2),long=w.getAt(distant.x,distant.y)
 const loader=[adjacent,long].some(a=>!!a&&arms.has(a.kind)&&same(sourceOf(a),out))
 const blocked=quotaReached(w,b)?'Цель поставки достигнута':
  (!direct&&!loader||b.output.length>=OUTPUT_LIMIT)?'Выход ждёт разгрузки':''
 if(blocked||b.ready>w.tick){
  if(w.tick%30===b.id%30){
   if(localStock(w,b)===0){b.fault=EXHAUSTED_ORE;return}
   if(b.fault===EXHAUSTED_ORE)b.fault=''
  }
  if(blocked&&b.fault!==EXHAUSTED_ORE)b.fault=blocked
  return
 }
 const cells=[...w.cells(b.x,b.y,3,3)]
 const index=cells.findIndex(({chunk,index})=>chunk.ore[index]===b.ore&&w.terrain.available(chunk,index)>0)
 if(index<0){b.fault=EXHAUSTED_ORE;return}
 const x=b.x+index%3,y=b.y+Math.floor(index/3),cell=cells[index]
 const value=w.terrain.mine(x,y,b.handled)
 if(value===undefined)return
 b.sample={a:value,at:{x,y}}
 b.output.push(value);b.last=value;b.handled++;b.lastWork=w.tick
 b.fault=w.terrain.available(cell.chunk,cell.index)===0&&localStock(w,b)===0?EXHAUSTED_ORE:''
 b.ready=w.tick+Math.round(.59/(STEP*TRANSPORT_RATE))
}
function calculate(b:Building,a:number,c:number):number{
 switch(b.kind){
  case 'add':return a+c
  case 'sub':return a-c
  case 'mul':return a*c
  case 'div':return a/c
  case 'pow':return a**c
  case 'root':return Math.sqrt(a)
  case 'mod':return a%c
  case 'log':return Math.log(a)
  case 'sin':return Math.sin(a)
  case 'sequence':{
   const i=b.handled%16
   if(i<2)return 1
   return (b.history.at(-1)??1)+(b.history.at(-2)??1)
  }
  default:return a
 }
}
function remember(b:Building,result:number){
 const cap=b.kind==='spectrum'?64:144
 if(b.history.length>=cap)b.history.shift()
 b.history.push(result)
}
export function machineTick(w:World){
 for(const b of w.machines.values()){
  if(b.kind==='drill'){
   if(!b.off)updateDrill(w,b)
   else if(w.tick%30===b.id%30){
    if(localStock(w,b)===0)b.fault=EXHAUSTED_ORE
    else if(b.fault===EXHAUSTED_ORE)b.fault=''
   }
   continue
  }
  if(b.off||b.kind==='core'||b.kind==='store')continue
  if(b.kind==='terminal'){
   while(b.times[0]<=w.tick-150)b.times.shift()
   continue
  }
  if(automaticOutput(b.kind)&&b.output.length&&dropFromPort(w,move(outlet(b),b.dir),b.dir,b.output[0]))b.output.shift()
  if(quotaReached(w,b)){b.fault='Цель поставки достигнута';continue}
  if(b.ready>w.tick)continue
  const a=b.inputs[0]?.[0],c=b.inputs[1]?.[0]
  if(a===undefined||(binary(b.kind)&&c===undefined)){
   b.fault=a===undefined&&binary(b.kind)&&c===undefined?'Ожидает пакеты на входах A и B':a===undefined?'Ожидает пакет на входе A':'Ожидает пакет на входе B'
   continue
  }
  const visual=framed(b.kind),pair=visual&&c!==undefined
  if(b.output.length+(pair?2:1)>OUTPUT_LIMIT){b.fault='Выход ждёт разгрузки';continue}
  const result=calculate(b,a,c??0)
  if(!Number.isFinite(result)||Math.abs(result)>1e12){
   b.fault=(b.kind==='div'||b.kind==='mod')&&c===0?'Деление на ноль':b.kind==='root'&&a<0?'Подкоренное число отрицательное':
    b.kind==='log'&&a<=0?'Логарифм определён для положительных чисел':Math.abs(result)>1e12?'Переполнение':'Операция не определена'
   continue
  }
  b.inputs[0].shift()
  if(c!==undefined)b.inputs[1].shift()
  b.output.push(result)
  if(pair){
   b.output.push(c)
   if(b.pairs.length>=144)b.pairs.shift()
   b.pairs.push({x:a,y:c})
  }
  if(visual||b.kind==='sequence')remember(b,result)
  b.sample={a,b:c};b.last=result;b.handled++;b.lastWork=w.tick;b.fault=''
  b.ready=w.tick+Math.round((visual?.16:.35)/STEP)
 }
}
function conveyorInput(w:World,at:Point,dir:Building['dir']){
 const machine=w.getAt(at.x,at.y)
 return !!machine&&!belts.has(machine.kind)&&(machine.kind==='store'||machine.dir===dir)
}
export function tickWorld(w:World){
 w.tick++
 const income=contractTick(w.contracts,w.tick)
 if(!w.sandbox)w.credit+=income
 beltTick(w,(at,dir,packet)=>conveyorInput(w,at,dir)&&load(w,at,dir,packet.n,packet.id),
  (at,dir,n)=>conveyorInput(w,at,dir)&&targetAccepts(w,at,dir,n))
 armTick(w)
 machineTick(w)
}
