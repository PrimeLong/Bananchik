import {contractClaimed,openConcept,concepts} from './discoveries'
import {STEP,type Contract} from './types'

const missions=[
 [3,48,150],[5,65,215],[6,96,270],[12,120,385],[24,180,520],[36,240,620],[48,320,780],[64,440,990],
 [6,12,375,5],[12,15,540,7],[24,18,690,9],[3,170,295],[5,240,375]
] as const
const universe:Record<number,readonly [value:number,goal:number,reward:number,minimum?:number,continuous?:true]>={
 1:[3,20,135],2:[5,38,150],3:[-2,28,120],4:[12,24,165],5:[12,9,230,2],
 6:[49,18,240],7:[6,36,135],8:[Math.sqrt(2),16,330],9:[.5,22,150],10:[3,10,18,2,true],
 11:[64,35,210],12:[24,10,26,3,true],13:[-8,55,220],14:[Math.PI,24,310]
}
export function contract(id:number,legacy=false):Contract{
 const [value,goal,reward,minimum,continuous]=legacy
  ? [...(missions[id-1]??[(id%9+3)*4,120+(id-6)*25,450+id*40]),undefined] as [number,number,number,number?,true?]
  : universe[id]
 return {id,value,goal,done:0,reward,claimed:false,mode:continuous?'continuous':minimum?'rate':'batch',minimum,window:0,second:0,recent:0}
}
export function newOrders(orders:Contract[]){
 const done=(id:number)=>contractClaimed(orders,id)
 const seen=new Set(orders.map(c=>c.id))
 const available=[1]
 if(done(1))available.push(2,4,7,10)
 if(done(2))available.push(3)
 if(done(4))available.push(5,9)
 if(done(5))available.push(6,11,12)
 if(done(3)&&done(5))available.push(13)
 if(done(6)&&done(7))available.push(8)
 const geo=concepts.find(c=>c.id==='geometry')!
 if(openConcept(geo,orders))available.push(14)
 return available.filter(id=>!seen.has(id)).map(id=>contract(id))
}
export function accepts(c:Contract|undefined,n:number){
 if(!c||c.claimed||c.mode!=='continuous'&&c.done>=c.goal)return false
 return Number.isSafeInteger(c.value*4)?n===c.value:Math.abs(n-c.value)<1e-8
}
export function deliver(c:Contract){
 if(c.mode==='batch')c.done++
 c.window++
}
export function contractTick(contracts:Contract[],tick:number){
 if(tick%Math.round(1/STEP))return 0
 let income=0
 for(const c of contracts){
  c.recent=c.window
  if(c.mode==='rate'&&c.done<c.goal){
   c.second=c.window>=(c.minimum??1)?c.second+1:0
   c.done=c.second
  }else if(c.mode==='continuous'){
   c.second=c.window>=(c.minimum??1)?c.second+1:0
   if(c.second>=c.goal){income+=c.reward;c.second=0}
   c.done=c.second
  }
  c.window=0
 }
 return income
}
