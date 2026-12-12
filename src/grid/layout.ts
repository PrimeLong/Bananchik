import {World} from './world'
import {type Direction,type Kind,type Point} from './types'
export function lay(w:World,points:Point[],kind:Kind='belt',ending:Direction=0){
 for(let i=0;i<points.length;i++){
  const p=points[i],next=points[i+1]
  const dir=next?next.x>p.x?0:next.y>p.y?1:next.x<p.x?2:3:ending
  if(!w.place(kind,p.x,p.y,dir,true))throw Error('Occupied starter tile '+p.x+','+p.y)
 }
}
export const run=(x:number,y:number,n:number,dx:number,dy:number)=>Array.from({length:n},(_,i)=>({x:x+i*dx,y:y+i*dy}))
export function startWorld(seed=280614,sandbox=false,demo=false){
 const w=new World(seed,sandbox,demo?1:2)
 if(!demo)return w
 w.place('drill',-15,-7,0,true)
 w.place('drill',-15,5,0,true)
 lay(w,[...run(-12,-6,7,1,0),...run(-5,-6,5,0,1),...run(-5,-1,4,1,0)])
 lay(w,[...run(-12,6,7,1,0),...run(-5,6,5,0,-1),...run(-5,1,4,1,0)])
 w.place('arm',-1,-1,0,true)
 w.place('arm',-1,1,0,true)
 w.place('add',0,-1,0,true)
 w.place('arm',3,0,0,true)
 lay(w,run(4,0,9,1,0))
 w.place('arm',13,0,0,true)
 w.place('terminal',14,-1,0,true)
 w.place('filterArm',-9,7,1,true)!.filter=3
 w.place('store',-10,8,1,true)
 w.place('drill',-20,8,1,true)
 lay(w,[...run(-19,11,3,0,1),...run(-18,13,4,1,0),...run(-14,13,3,0,-1),...run(-15,10,3,-1,0)],'belt',2)
 w.place('core',9,-10,0,true)
 return w
}
