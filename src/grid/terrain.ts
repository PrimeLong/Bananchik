import {CHUNK,tileKey,type Point} from './types'
export const ores=[
 {name:'Пустая порода',color:'#223032',kind:0},
 {name:'Единицы',color:'#8ed5b5',kind:1},
 {name:'Двойки',color:'#87badf',kind:2},
 {name:'Тройки',color:'#e4b979',kind:3},
 {name:'Простые',color:'#c6a9dc',kind:4},
 {name:'Степени',color:'#df967e',kind:5},
 {name:'Дроби',color:'#91d1d0',kind:6},
 {name:'Иррациональные',color:'#ddaac8',kind:7},
 {name:'Четвёрки',color:'#aa98dc',kind:8}
] as const
const primes=[2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59]
export function oreValue(ore:number,n:number){
 switch(ore){
  case 8:return 4
  case 4:return primes[n%primes.length]
  case 5:return 2**(1+n%8)
  case 6:return [0.25,0.5,0.75,1.25][n%4]
  case 7:return [Math.PI, Math.SQRT2, Math.E, (1+Math.sqrt(5))/2][n%4]
  default:return ore
 }
}
export type Chunk={cx:number;cy:number;surface:Uint8Array;ore:Uint8Array;remaining:Uint16Array;initial:Uint16Array;occupancy:Uint32Array;dirty:Map<number,number>;revision:number; deposits:Map<string,Patch>; owners:(Patch|undefined)[]}
export function hash(x:number,y:number,seed:number){
 let n=Math.imul(x^seed,374761393)+Math.imul(y,668265263)|0
 n=Math.imul(n^(n>>>13),1274126177)
 return ((n^(n>>>16))>>>0)/4294967296
}
export function address(x:number,y:number){
 const cx=Math.floor(x/CHUNK),cy=Math.floor(y/CHUNK)
 return {cx,cy,i:(y-cy*CHUNK)*CHUNK+x-cx*CHUNK}
}
export type Geology=1|2
export type CustomPatch=Point&{r:number;ore:1|2|3|8;total:number}
export type Patch={x:number;y:number;rx:number;ry:number;type:number;limit?:number}
function patches(cx:number,cy:number,seed:number):Patch[]{
 const zero=[{x:-18,y:-8,rx:11,ry:7,type:1,limit:1250},{x:-18,y:8,rx:12,ry:7,type:2,limit:1400},{x:-17,y:33,rx:15,ry:9,type:3,limit:1800},{x:97,y:3,rx:31,ry:23,type:3,limit:6900},{x:18,y:38,rx:16,ry:11,type:8,limit:2100}]
 const out:Patch[]=[...zero]
 const sx=Math.floor(cx*CHUNK/96),sy=Math.floor(cy*CHUNK/96)
 for(let y=sy-1;y<=sy+1;y++)for(let x=sx-1;x<=sx+1;x++){
  if(Math.abs(x)<=1&&Math.abs(y)<=1)continue
  const type=1+Math.floor(hash(x+20,y-25,seed)*Math.min(7,3+Math.max(Math.abs(x),Math.abs(y))))
  out.push({x:x*96+Math.round((hash(x,y,seed)-.5)*39),y:y*96+Math.round((hash(x+7,y-9,seed)-.5)*36),rx:19+hash(x+5,y,seed)*23,ry:13+hash(x,y+5,seed)*19,type})
 }
 return out.filter(p=>p.x+p.rx*1.17>=cx*CHUNK&&p.x-p.rx*1.17<(cx+1)*CHUNK&&p.y+p.ry*1.17>=cy*CHUNK&&p.y-p.ry*1.17<(cy+1)*CHUNK)
}
export class Terrain{
 chunks=new Map<string,Chunk>()
 readonly custom=new Map<string,CustomPatch>()
 unlimited=false
 customVersion=0
 constructor(readonly seed:number,readonly geology:Geology=2){}
 get(cx:number,cy:number){
  const key=tileKey(cx,cy),old=this.chunks.get(key)
  if(old)return old
  const n=CHUNK*CHUNK
  const d:Chunk={cx,cy,surface:new Uint8Array(n),ore:new Uint8Array(n),remaining:new Uint16Array(n),initial:new Uint16Array(n),occupancy:new Uint32Array(n),dirty:new Map(),revision:0,deposits:new Map(),owners:Array(n)}
  const region=patches(cx,cy,this.seed)
  for(let i=0;i<n;i++){
   const x=cx*CHUNK+i%CHUNK,y=cy*CHUNK+Math.floor(i/CHUNK),noise=hash(x,y,this.seed)
   d.surface[i]=Math.min(5,Math.floor(3+Math.sin(x*.062+y*.027)*1.32+Math.cos(y*.081-x*.014)*1.12))
   let best=0
   for(const p of region){
    const edge=1-((x-p.x)/p.rx)**2-((y-p.y)/p.ry)**2+(noise-.5)*.24
    if(edge>best){
     best=edge;d.ore[i]=p.type;d.owners[i]=p
     const raw=44+edge*115+noise*31
     const area=Math.PI*p.rx*p.ry
     const limit=p.limit??(p.type>=6?5000+hash(p.x,p.y,this.seed)*17000:2000+hash(p.x,p.y,this.seed)*10000)
     d.remaining[i]=d.initial[i]=this.geology===1?Math.floor(raw):Math.max(1,Math.round(raw*limit/(117*area)))
    }
   }
  }
  for(const patch of d.owners)if(patch)d.deposits.set(tileKey(patch.x,patch.y),patch)
  this.chunks.set(key,d)
  return d
 }
 plant(spec:CustomPatch){
  const {x,y,r,ore,total}=spec
  if(![x,y,r,total].every(Number.isSafeInteger)||r<3||r>8||total<50||total>30000||![1,2,3,8].includes(ore))return false
  const key=tileKey(x,y),old=this.custom.get(key)
  const proposed:{chunk:Chunk;index:number;distance:number}[]=[],clear:{chunk:Chunk;index:number}[]=[]
  const bounds=Math.max(r,old?.r??0)
  for(let dy=-bounds;dy<=bounds;dy++)for(let dx=-bounds;dx<=bounds;dx++){
   const distance=dx*dx+dy*dy,isNew=distance<=r*r,isOld=old!==undefined&&distance<=old.r*old.r
   if(!isNew&&!isOld)continue
   const {chunk,index}=this.cell(x+dx,y+dy),owner=chunk.owners[index]
   if(chunk.occupancy[index]||isNew&&chunk.ore[index]&&!(isOld&&owner?.x===x&&owner.y===y))return false
   if(isOld)clear.push({chunk,index})
   if(isNew)proposed.push({chunk,index,distance})
  }
  const patch:Patch={x,y,rx:r,ry:r,type:ore,limit:total}
  const changed=new Set<Chunk>()
  for(const {chunk,index} of clear){
   chunk.ore[index]=0;chunk.initial[index]=0;chunk.remaining[index]=0;chunk.owners[index]=undefined
   chunk.dirty.delete(index);chunk.deposits.delete(key);changed.add(chunk)
  }
  proposed.sort((a,b)=>a.distance-b.distance)
  const base=Math.floor(total/proposed.length),extra=total%proposed.length
  proposed.forEach(({chunk,index},i)=>{
   const amount=base+(i<extra?1:0)
   if(!amount)return
   chunk.ore[index]=ore;chunk.initial[index]=amount;chunk.remaining[index]=amount;chunk.owners[index]=patch
   chunk.deposits.set(key,patch);changed.add(chunk)
  })
  for(const chunk of changed)chunk.revision++
  this.custom.set(key,{...spec});this.customVersion++;return true
 }
 available(chunk:Chunk,index:number){return this.unlimited?chunk.initial[index]:chunk.remaining[index]}
 cell(x:number,y:number){const a=address(x,y);return {chunk:this.get(a.cx,a.cy),index:a.i}}
 deposit(at:Point){
  const {chunk,index}=this.cell(at.x,at.y)
  return this.available(chunk,index)>0?chunk.owners[index]:undefined
 }
 stock(p:Patch){
  let amount=0
  for(let cy=Math.floor((p.y-p.ry*1.17)/CHUNK);cy<=Math.floor((p.y+p.ry*1.17)/CHUNK);cy++){
   for(let cx=Math.floor((p.x-p.rx*1.17)/CHUNK);cx<=Math.floor((p.x+p.rx*1.17)/CHUNK);cx++){
    const chunk=this.get(cx,cy)
    for(let i=0;i<chunk.owners.length;i++){
     const owner=chunk.owners[i]
     if(owner?.x===p.x&&owner.y===p.y)amount+=this.available(chunk,i)
    }
   }
  }
  return this.unlimited&&amount>0?Infinity:amount
 }
 mine(x:number,y:number,cycle=0){
  const {chunk,index}=this.cell(x,y),amount=this.available(chunk,index)
  if(!amount)return undefined
  if(this.unlimited)return oreValue(chunk.ore[index],cycle)
  chunk.remaining[index]=amount-1;chunk.dirty.set(index,amount-1)
  if(amount===1||this.geology===2&&amount%3===0||Math.ceil(amount/18)!==Math.ceil((amount-1)/18))chunk.revision++
  return oreValue(chunk.ore[index],chunk.initial[index]-amount)
 }
}
