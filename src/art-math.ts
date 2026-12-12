import type {Point} from './grid/types'

/** The square spiral has 1 at the origin and its first step points right. */
export function ulamPoint(n:number):Point {
 if(!Number.isSafeInteger(n)||n<1)return {x:0,y:0}
 const layer=Math.ceil((Math.sqrt(n)-1)/2)
 if(!layer)return {x:0,y:0}
 const edge=layer*2,offset=(edge+1)**2-n
 if(offset<edge)return {x:layer-offset,y:layer}
 if(offset<edge*2)return {x:-layer,y:layer-(offset-edge)}
 if(offset<edge*3)return {x:-layer+offset-edge*2,y:-layer}
 return {x:layer,y:-layer+offset-edge*3}
}

export type FibonacciTile = Point & {size:number;center:Point;start:number}
export function fibonacciTiles(values:number[]):FibonacciTile[] {
 const begin=values.findIndex((v,i)=>v>0&&v===values[i+1]&&v+v===values[i+2])
 if(begin<0)return []
 const sequence=values.slice(begin)
 const tiles:FibonacciTile[]=[]
 let left=0,top=0,right=0,bottom=0
 for(let i=0;i<Math.min(22,sequence.length);i++){
  const n=sequence[i]
  if(n<=0||!Number.isSafeInteger(n)||(i>=2&&n!==sequence[i-1]+sequence[i-2]))break
  if(i===0){
   tiles.push({x:0,y:0,size:n,center:{x:n,y:n},start:Math.PI})
   right=n;bottom=n;continue
  }
  switch((i-1)%4){
   case 0:tiles.push({x:right,y:bottom-n,size:n,center:{x:right,y:bottom},start:-Math.PI/2});right+=n;break
   case 1:tiles.push({x:left,y:bottom,size:n,center:{x:left,y:bottom},start:0});bottom+=n;break
   case 2:tiles.push({x:left-n,y:top,size:n,center:{x:left,y:top},start:Math.PI/2});left-=n;break
   case 3:tiles.push({x:left,y:top-n,size:n,center:{x:right,y:top},start:Math.PI});top-=n;break
  }
 }
 return tiles
}

export function spectrum(input:number[]):number[]{
 const n=input.length
 if(n<4)return []
 const mean=input.reduce((a,x)=>a+x,0)/n
 return Array.from({length:Math.floor(n/2)},(_,index)=>{
  const k=index+1
  let re=0,im=0
  for(let i=0;i<n;i++){
   const angle=2*Math.PI*k*i/n
   const v=input[i]-mean
   re+=v*Math.cos(angle);im-=v*Math.sin(angle)
  }
  return Math.hypot(re,im)*(k*2===n?1:2)/n
 })
}

export function escapeTime(x:number,y:number,re:number,im:number,limit:number):number{
 const radius=Math.max(2,.5+Math.sqrt(.25+Math.hypot(re,im)))
 for(let i=0;i<limit;i++){
  if(x*x+y*y>radius*radius)return i
  const next=x*x-y*y+re
  y=2*x*y+im;x=next
 }
 return limit
}

export function phyllotaxis(index:number):Point{
 const angle=Math.PI*(3-Math.sqrt(5))*index,radius=Math.sqrt(index)
 return {x:radius*Math.cos(angle),y:radius*Math.sin(angle)}
}
