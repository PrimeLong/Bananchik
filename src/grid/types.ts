export type Direction=0|1|2|3
export type Point={x:number;y:number}
export const DIR:ReadonlyArray<Point>=[{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}]
export const turn=(d:Direction,n=1)=>((d+n+4)%4) as Direction
export const move=(p:Point,d:Direction,n=1):Point=>({x:p.x+DIR[d].x*n,y:p.y+DIR[d].y*n})
export const tileKey=(x:number,y:number)=>x+':'+y
export const STEP=1/30
export const CHUNK=32
export type Kind='belt'|'fastBelt'|'tunnelIn'|'tunnelOut'|'split'|'sensor'|'arm'|'fastArm'|'longArm'|'filterArm'|'drill'|'store'|'add'|'sub'|'mul'|'div'|'pow'|'root'|'mod'|'log'|'sin'|'memory'|'sequence'|'terminal'|'core'|'plot'|'phyllo'|'polar'|'fib'|'ulam'|'wave'|'complex'|'fractal'|'spectrum'
export type Group='transport'|'handling'|'production'|'instruments'
export type Packet={id:number;n:number;p:number;prev:number;entry:Direction;exit?:number}
export type TunnelPacket={id:number;n:number;target:number;progress:number}
export type Building=Point&{
 id:number;kind:Kind;dir:Direction;off:boolean;inputs:number[][];output:number[];stock:number[];
 tracks:Packet[][];transit:TunnelPacket[];held:number|null;progress:number;ready:number;last:number|null;
 history:number[];pairs:Point[];handled:number;times:number[];contract:number;priority:-1|0|1;
 filter:number|null;control?:number;cursor:number;ore:number;size:number;fault:string;lastWork:number;
 motion?:{phase:'approach'|'carry'|'return';from:Point;to:Point;id?:number;value:number};
 sample?:{a:number;b?:number;at?:Point};
}
export type Contract={id:number;value:number;goal:number;done:number;reward:number;claimed:boolean;mode:'batch'|'rate'|'continuous';minimum?:number;window:number;second:number;recent:number}
export type Camera={x:number;y:number;scale:number}
export const numberLabel=(value:number)=>Number.isInteger(value)&&Math.abs(value)<1e7?String(value):String(Number(value.toPrecision(5)))
