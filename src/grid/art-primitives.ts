import type {Point} from './types'

export type Context=CanvasRenderingContext2D
export const TAU=Math.PI*2
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const ease=(t:number)=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x)}
export function rect(c:Context,x:number,y:number,w:number,h:number,r:number,fill:string,stroke?:string,width=1){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function circle(c:Context,x:number,y:number,r:number,fill:string,stroke?:string,width=1){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill()
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function path(c:Context,pts:Point[],color:string,width=1,closed=false){
 if(!pts.length)return
 c.beginPath();c.moveTo(pts[0].x,pts[0].y)
 for(let i=1;i<pts.length;i++)c.lineTo(pts[i].x,pts[i].y)
 if(closed)c.closePath()
 c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function face(c:Context,pts:Point[],fill:string,stroke:string,width=1){
 path(c,pts,stroke,width,true);c.fillStyle=fill;c.fill();if(width)c.stroke()
}
export function ring(c:Context,x:number,y:number,r:number,a:number,b:number,color:string,width=1){
 c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function text(c:Context,s:string,x:number,y:number,size:number,color='#e8e6df',weight=600){
 c.font=weight+' '+size+'px "IBM Plex Mono", monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y)
}
export function polygon(x:number,y:number,r:number,n:number,a:number){
 return Array.from({length:n},(_,i)=>({x:x+Math.cos(a+TAU*i/n)*r,y:y+Math.sin(a+TAU*i/n)*r}))
}
export function metal(c:Context,x:number,y:number,w:number,h:number,colors:string[]){
 const g=c.createLinearGradient(x,y,x+w*.36,y+h)
 colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
 return g
}
export function warmLight(c:Context,x:number,y:number,r:number,ink:string,opacity='45'){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,ink+opacity);g.addColorStop(1,ink+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
