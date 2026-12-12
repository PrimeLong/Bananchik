import {tileKey,turn,type Camera,type Direction,type Kind,type Point} from './types'
import {catalog,editableBelt,replacesBelt} from './catalog'
import {TILE,type Ghost} from './render'
import {cursorAnchor} from './world'
import type {World} from './world'
export const directions=['→','↓','←','↑']
export const quick:Kind[]=['belt','arm','drill','add','store','terminal']
export const beltTool=editableBelt
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
export const keyDirection=(a:Point,b:Point):Direction=>b.x>a.x?0:b.y>a.y?1:b.x<a.x?2:3
export function screenCell(p:Point,c:Camera,width:number,height:number):Point{
 return {x:Math.floor(c.x+(p.x-width/2)/(TILE*c.scale)),y:Math.floor(c.y+(p.y-height/2)/(TILE*c.scale))}
}
export function growStroke(points:Point[],end:Point){
 const last=points.at(-1)!
 if(points.length>=4096||last.x===end.x&&last.y===end.y)return
 const history=new Map(points.map((p,i)=>[tileKey(p.x,p.y),i]))
 let {x,y}=last
 const xFirst=Math.abs(end.x-x)>=Math.abs(end.y-y)
 for(const axis of xFirst?['x','y'] as const:['y','x'] as const){
  while((axis==='x'?x:y)!==end[axis]&&points.length<4096){
   if(axis==='x')x+=Math.sign(end.x-x)
   else y+=Math.sign(end.y-y)
   const key=tileKey(x,y),prior=history.get(key)
   if(prior!==undefined){
    for(const old of points.splice(prior+1))history.delete(tileKey(old.x,old.y))
   }else{
    history.set(key,points.length);points.push({x,y})
   }
  }
 }
}
export function draft(w:World,kind:Kind,direction:Direction,cell:Point,stroke:Point[]|null):Ghost{
 const route=stroke??[cursorAnchor(kind,cell,direction)]
 const occupied=(p:Point)=>{
  const b=w.getAt(p.x,p.y)
  return b&&!editableBelt(b.kind)?b:undefined
 }
 const origin=stroke&&route.length>1?occupied(route[0]):undefined
 let start=0
 if(origin){
  const exit=route.findIndex(p=>occupied(p)!==origin)
  if(exit!==-1)start=exit
 }
 const collision=stroke?route.findIndex((p,i)=>i>=start&&!!occupied(p)):-1
 const obstruction=collision>start?occupied(route[collision]):undefined
 // The stroke keeps its direction from the cursor inside either footprint.
 const clipped=!!obstruction&&route.slice(collision).every(p=>occupied(p)===obstruction)
 const points=route.slice(start,clipped?collision:undefined)
 const directions=points.map((p,i)=>{
  const index=start+i
  return route[index+1]?keyDirection(p,route[index+1]):index?keyDirection(route[index-1],p):direction
 })
 const repaint=!!(stroke&&w.getAt(route[start].x,route[start].y)&&!occupied(route[start]))
 const claimed=new Set<string>()
 let money=w.credit
 const valid=points.map((p,i)=>{
  const key=tileKey(p.x,p.y)
  if(claimed.has(key))return false
  claimed.add(key)
  const present=w.getAt(p.x,p.y)
  if(present&&editableBelt(kind)&&editableBelt(present.kind)){
   if(!stroke||stroke.length===1&&replacesBelt(kind,present.kind))directions[i]=present.dir
   if(stroke&&points.length>1&&!clipped&&!repaint&&i===points.length-1&&present.dir!==turn(directions[i],2))directions[i]=present.dir
   if(!replacesBelt(kind,present.kind))return true
  }
  if(w.check(kind,p.x,p.y,directions[i]))return false
  money-=catalog[kind].cost
  return w.sandbox||money>=0
 })
 return {kind,dir:direction,points,valid,directions,destination:clipped?obstruction:undefined}
}
