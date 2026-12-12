import {TAU,circle,ease,mix,path,rect,ring,warmLight,type Context} from './art-primitives'
import type {Building,Kind,Point} from './types'

const paper='#f2eee5',first='#9edbd4',second='#c2b0ee',answer='#e8bc89',axis='#83879f'
const small=(n:number,max=24)=>Number.isInteger(n)&&n>0&&n<=max
const glyphs:Partial<Record<Kind,string>>={add:'+',sub:'−',mul:'×',div:'÷',pow:'^',mod:'mod',root:'√',log:'ln',sin:'sin'}
export const arithmeticKinds=new Set<Kind>(['add','sub','mul','div','pow','root','mod','log','sin','memory','sequence'])

export function numberText(value:number){
 const n=Object.is(value,-0)?0:value
 if(Number.isInteger(n))return String(n).replace('-','−')
 return String(Number(n.toPrecision(6))).replace('-','−')
}
function operand(n:number){return n<0?'('+numberText(n)+')':numberText(n)}
export function equation(kind:Kind,a:number,b?:number){
 if(kind==='root')return '√'+operand(a)
 if(kind==='log'||kind==='sin')return glyphs[kind]+'('+numberText(a)+')'
 if(kind==='sequence')return 'Fₙ₋₁ + Fₙ₋₂'
 if(b===undefined||!glyphs[kind])return numberText(a)
 return operand(a)+' '+glyphs[kind]+' '+operand(b)
}
function relation(kind:Kind,a:number,b:number|undefined,result:number){
 if(kind==='memory'||kind==='sequence')return Number.isSafeInteger(result)?'=':'≈'
 if(!Number.isSafeInteger(a)||b!==undefined&&!Number.isSafeInteger(b))return '≈'
 if(kind==='log'||kind==='sin')return '≈'
 if(Number.isSafeInteger(result))return '='
 if(kind==='div'&&b!==undefined&&exactDyadic(a,b)&&Number(numberText(result).replace('−','-'))===result)return '='
 return '≈'
}
export function formulaOf(b:Building){
 if(!b.sample||b.last===null||!arithmeticKinds.has(b.kind))return ''
 const {a,b:c}=b.sample
 return equation(b.kind,a,c)+' '+relation(b.kind,a,c,b.last)+' '+numberText(b.last)
}
export function gcd(a:number,b:number){
 a=Math.abs(a);b=Math.abs(b)
 while(b){const r=a%b;a=b;b=r}
 return a
}
function exactDyadic(a:number,b:number){
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!b)return false
 let d=Math.abs(b)/gcd(a,b)
 while(d>1&&d%2===0)d/=2
 return d===1
}
function print(c:Context,s:string,x:number,y:number,size:number,color=paper,alpha=1,maxWidth=Infinity){
 if(alpha<=0||!s)return
 c.save();c.globalAlpha*=alpha;c.fillStyle=color
 c.textAlign='center';c.textBaseline='middle'
 c.font='500 '+size+'px "STIX Two Math", "Cambria Math", "DejaVu Serif", serif'
 if(Number.isFinite(maxWidth))c.fillText(s,x,y,maxWidth);else c.fillText(s,x,y)
 c.restore()
}
function stage(p:number,a:number,b:number){return ease((p-a)/(b-a))}
function units(c:Context,count:number,a:Point,b:Point,spacing:number,t:number,color:string,r:number,opacity=1){
 if(!count||opacity<=0)return
 c.save();c.globalAlpha*=opacity
 for(let i=0;i<count;i++){
  const u=i-(count-1)/2
  circle(c,mix(a.x+u*spacing,b.x+u*spacing,t),mix(a.y,b.y,t),r,color)
 }
 c.restore()
}
function fraction(c:Context,x:number,y:number,w:number,a:number,b:number,s:number,ink=paper){
 const d=gcd(a,b),sign=b<0?-1:1
 print(c,numberText(a/d*sign),x,y-s*.55,s*.65,ink,1,w)
 path(c,[{x:x-w*.40,y},{x:x+w*.40,y}],ink,Math.max(.8,s*.045))
 print(c,numberText(Math.abs(b)/d),x,y+s*.56,s*.65,ink,1,w)
}
function line(c:Context,x:number,y:number,w:number,h:number,a:number,b:number,result:number,p:number){
 const lo=Math.min(0,a,result),hi=Math.max(0,a,result),span=Math.max(1,hi-lo)
 const lx=x-w*.44,rx=x+w*.44,coord=(n:number)=>lx+(n-lo)/span*(rx-lx)
 path(c,[{x:lx-2,y},{x:rx+3,y}],axis,1)
 const marks=[...new Set([lo,0,a,result,hi])],dist=w*.11
 let last=-Infinity
 for(const n of marks.sort((v,q)=>v-q)){
  const v=coord(n)
  path(c,[{x:v,y:y-3},{x:v,y:y+3}],axis,.9)
  if(v-last>dist){print(c,numberText(n),v,y+h*.21,h*.20);last=v}
 }
 const start=coord(a),end=coord(result),pos=mix(start,end,stage(p,.18,.69))
 path(c,[{x:start,y:y-h*.09},{x:pos,y:y-h*.09}],second,1.5)
 circle(c,pos,y-h*.09,h*.055,answer)
 print(c,(b>=0?'−':'+')+numberText(Math.abs(b)),(start+end)/2,y-h*.28,h*.21,second,stage(p,.0,.11))
}
function grid(c:Context,x:number,y:number,w:number,h:number,rows:number,columns:number,p:number){
 const dx=Math.min(w/(columns+1),h*.90/Math.max(rows,2),h*.42),r=Math.max(1,dx*.155)
 const t=stage(p,.23,.68),fade=1-stage(p,.81,1)*.7
 c.save();c.globalAlpha*=fade
 for(let row=0;row<rows;row++){
  const parts=columns>1?columns:1,offset=(row-(rows-1)/2)*dx
  const col=rows===1?first:row%2?second:first
  for(let i=0;i<parts;i++){
   const flat=(row*columns+i-(rows*columns-1)/2)*Math.min(dx*.85,w/(rows*columns+1))
   const grouped=(i-(columns-1)/2)*dx
   const sx=x+mix(flat,grouped,t),sy=y+offset*t
   circle(c,sx,sy,r,col)
  }
  if(row<rows-1&&t>.75){
   const yy=y+offset+dx*.5
   path(c,[{x:x-dx*(columns*.5),y:yy},{x:x+dx*(columns*.5),y:yy}],col+'42',.72)
  }
 }
 c.restore()
}
function squareRoot(c:Context,x:number,y:number,w:number,h:number,n:number,result:number,p:number){
 const side=h*.39
 const perfect=Number.isInteger(result)&&small(result,9)
 if(perfect){
  grid(c,x,y,w,h,result,result,p)
  const dx=Math.min(w/(result+1),h*.90/Math.max(result,2),h*.42),lx=x-result*dx/2
  path(c,[{x:lx,y:y+result*dx*.56},{x:lx+result*dx,y:y+result*dx*.56}],answer,1.2)
 }else if(n===2){
  rect(c,x-side,y-side,side*2,side*2,0,'#8cb7dc13',first,1.1)
  path(c,[{x:x-side,y:y+side},{x:mix(x-side,x+side,stage(p,.16,.72)),y:mix(y+side,y-side,stage(p,.16,.72))}],answer,2)
  print(c,'1',x,y+side+h*.16,h*.22,first)
  print(c,'√2',x+side+h*.65,y-h*.09,h*.27,answer)
 }else{
  rect(c,x-side*1.22,y-side*1.22,side*2.44,side*2.44,0,'#9bb9e015',first,1)
  print(c,numberText(n),x,y,h*.32,first)
 }
}
function cube(c:Context,x:number,y:number,s:number,n:number,p:number){
 const step=s/n,t=stage(p,.21,.71)
 c.save();c.globalAlpha*=.5+t*.5
 for(let j=n-1;j>=0;j--)for(let row=0;row<n;row++)for(let col=0;col<n;col++){
  const offset=col-(n-1)/2,yoff=row-(n-1)/2
  circle(c,x+(offset+j*.39*t)*step,y+(yoff-j*.44*t)*step,Math.max(1,step*.11),j%2?first:second)
 }
 c.restore()
}
function expression(c:Context,kind:Kind,a:number,b:number|undefined,x:number,y:number,s:number,w:number){
 if(kind==='pow'&&b!==undefined){
  const base=operand(a),power=numberText(b)
  const baseWidth=Math.min(w*.61,base.length*s*.57),powerWidth=Math.min(w*.31,power.length*s*.32)
  print(c,base,x-powerWidth*.50,y,s,paper,1,w*.61)
  print(c,power,x+baseWidth*.50,y-s*.40,s*.57,second,1,w*.31)
 }else print(c,equation(kind,a,b),x,y,s,paper,1,w)
}

export function transformation(c:Context,kind:Kind,a:number,b:number|undefined,result:number,x:number,y:number,w:number,h:number,p:number,detailed=true){
 const size=Math.min(h*.19,w*.20),content=h*.45,my=y+h*.02,top=y-h*.34
 const end=stage(p,.78,.98)
 if(detailed)warmLight(c,x,y,Math.min(w,h)*.62,'#9da7df','1c')
 expression(c,kind,a,b,x,top,size,w*.96)
 if(kind==='add'&&b!==undefined&&small(a,12)&&small(b,12)&&result<=18){
  const spacing=w/Math.max(19,result+5),t=stage(p,.24,.70),opacity=1-end*.62
  const gap=w*.08*(1-t)
  units(c,a,{x:x-spacing*b*.24-gap,y:my-content*.22},{x:x-b*spacing*.5,y:my},spacing,t,first,spacing*.225,opacity)
  units(c,b,{x:x+spacing*a*.24+gap,y:my+content*.22},{x:x+a*spacing*.5,y:my},spacing,t,second,spacing*.225,opacity)
  if(detailed&&p>.13&&p<.55){
   const list=(n:number)=>n<=5?Array(n).fill('1').join(' + '):n+' единиц'
   print(c,'('+list(a)+') + ('+list(b)+')',x,y+h*.21,size*.61,first,1-end,w*.96)
  }
 }else if(kind==='sub'&&b!==undefined&&result>=0&&small(a,24)&&b>=0&&Number.isInteger(b)){
  const space=w/Math.max(14,a+4),t=stage(p,.22,.69)
  for(let i=0;i<a;i++){
   const removed=i>=result
   const dotX=removed?x+(i-(a-1)/2)*space+t*w*.09:mix(x+(i-(a-1)/2)*space,x+(i-(result-1)/2)*space,t)
   c.save();c.globalAlpha*=removed?1-t:1
   circle(c,dotX,my+(removed?t*content*.37:0),space*.24,removed?second:first);c.restore()
  }
 }else if(kind==='sub'&&b!==undefined){
  line(c,x,my,w,content,a,b,result,p)
 }else if(kind==='mul'&&b!==undefined&&small(a,9)&&small(b,12)){
  grid(c,x,my,w,content*.72,a,b,p)
  if(detailed&&b&&p<.70)print(c,a<=6?Array(a).fill(numberText(b)).join(' + '):a+' × ('+numberText(b)+')',x,y+h*.259,size*.56,first,stage(p,.08,.24)*(1-end),w*.94)
 }else if(kind==='div'&&b!==undefined&&small(a,36)&&small(b,9)&&small(result,12)){
  grid(c,x,my,w,content*.70,b,result,p)
 }else if(kind==='div'&&b!==undefined&&b!==0&&Number.isSafeInteger(a)&&Number.isSafeInteger(b)){
  fraction(c,x,my,w*.28,a,b,content*.49,first)
  if(small(Math.abs(b),16)){
   const blocks=Math.abs(b),pitch=w*.55/blocks,filled=Math.abs(a)%blocks
   for(let i=0;i<blocks;i++)rect(c,x-w*.275+i*pitch,my+content*.30,pitch-1,content*.105,1,i<filled?first:'#3c4862')
  }
 }else if(kind==='pow'&&b===2&&small(a,12)){
  grid(c,x,my,w,content*.75,a,a,p)
 }else if(kind==='pow'&&b===3&&small(a,6)){
  cube(c,x-content*.06,my+content*.06,content*.65,a,p)
 }else if(kind==='pow'&&b!==undefined&&small(b,8)){
  print(c,Array(b).fill(operand(a)).join(' × '),x,my,size*.82,first,stage(p,.15,.44),w*.94)
 }else if(kind==='root'&&a>=0){
  squareRoot(c,x,my,w,content*.80,a,result,p)
 }else{
  print(c,numberText(a)+(b===undefined?'':' · '+numberText(b)),x,my,size*.9,first,1-end*.72,w*.8)
 }
 const comparison=relation(kind,a,b,result)
 const resultOpacity=detailed?.02+.98*stage(p,.63,.94):.4+end*.60
 print(c,comparison+' '+numberText(result),x,y+h*.36,size*mix(.82,1.14,end),answer,resultOpacity,w*.94)
}

export function packetGlyph(c:Context,n:number,x:number,y:number,s:number){
 if(!Number.isInteger(n)&&Math.abs(n)<2){
  for(const den of [2,4,8,16,32])if(Number.isSafeInteger(n*den)){
   fraction(c,x,y,s*.29,n*den,den,s*.26,first);return
  }
 }
 if(n===Math.SQRT2||n===Math.PI||n===Math.E){
  // The transported value is numerical; the tilde makes the approximation explicit.
  print(c,n===Math.SQRT2?'≈√2':n===Math.PI?'≈π':'≈e',x,y,s*.31,first,1,s*.47);return
 }
 print(c,numberText(n),x,y,s*.34,paper,1,s*.47)
}
export function progressMonument(c:Context,x:number,y:number,s:number,time:number,open:readonly string[]){
 const r=s*(1.22+Math.min(.85,open.length*.084))
 const contains=(key:string)=>open.includes(key)
 warmLight(c,x,y,r*1.34,'#a2a9d6','33')
 for(const width of [r*.92,r])ring(c,x,y,width,0,TAU,'#a5a9ca42',1)
 path(c,[{x:x-r,y},{x:x+r,y}],first,1.4)
 for(let i=-3;i<=3;i++){
  const x0=x+i*r/3.5
  path(c,[{x:x0,y:y-.06*r},{x:x0,y:y+.06*r}],'#a3b7d283',1)
 }
 circle(c,x+r*.28,y,Math.max(2,s*.09),first)
 if(contains('signed'))circle(c,x-r*.28,y,Math.max(2,s*.08),second)
 if(contains('multiply')){
  const a=time*.33,tx=x+Math.cos(a)*r*.63,ty=y+Math.sin(a)*r*.63
  path(c,[{x,y},{x:tx,y:ty}],second,1.2);circle(c,tx,ty,s*.094,answer)
 }
 if(contains('power')){
  const v=r*.60
  path(c,[{x:x-v,y:y-v},{x:x+v,y:y-v},{x:x+v,y:y+v},{x:x-v,y:y+v}],second+'7d',1,true)
  if(contains('root'))path(c,[{x:x-v,y:y+v},{x:x+v,y:y-v}],answer+'a6',1.3)
 }
 if(contains('geometry')){
  path(c,[{x,y:y-r},{x,y:y+r}],first,1)
  const wave=Array.from({length:61},(_,i)=>({x:x+(i-30)*r/32,y:y+Math.sin(i*.14+time*.46)*r*.28}))
  path(c,wave,answer,1.2)
 }
 if(s>=13)print(c,'1',x,y-r*.86,Math.max(10,s*.42),paper)
}

export type Film='unit'|'add'|'mul'|'sub'|'div'|'pow'|'root'|'sequence'|'wave'
export const filmLength=7.8
export function discoveryPaint(c:Context,form:Film,w:number,h:number,time:number){
 const p=Math.min(1,time/(filmLength*.88)),x=w/2,y=h*.52
 const span=Math.min(w*.83,560),height=Math.min(h*.90,260)
 if(form==='unit'||form==='sequence'||form==='wave'){
  const extent=span*.42,base=y+h*.08
  path(c,[{x:x-extent,y:base},{x:x+extent,y:base}],axis,1)
  if(form==='unit'){
   const dot=mix(x-extent,x,stage(p,.06,.80))
   circle(c,dot,base,6,first);print(c,'1',dot,base-23,32,paper,stage(p,.12,.65))
  }else if(form==='sequence'){
   const values=[1,1,2,3,5,8,13],count=Math.max(1,Math.ceil(p*values.length))
   const pts=values.slice(0,count).map((n,i)=>({x:x-extent+i*extent/3,y:base-n*h*.017}))
   path(c,pts,first,1.3)
   pts.forEach((q,i)=>{circle(c,q.x,q.y,3.2,first);print(c,String(values[i]),q.x,q.y-15,17)})
  }else{
   path(c,[{x,y:y-h*.37},{x,y:y+h*.41}],axis,1)
   const radius=h*.28,q=TAU*stage(p,0,1),points=Array.from({length:Math.ceil(p*112)+1},(_,i)=>({x:x+Math.cos(q*i/Math.max(1,Math.ceil(p*112)))*span*.27,y:y+Math.sin(2*q*i/Math.max(1,Math.ceil(p*112)))*radius}))
   path(c,points,first,1.75)
   if(points.length)circle(c,points.at(-1)!.x,points.at(-1)!.y,5.5,answer)
  }
  return
 }
 const example={add:[2,3,5],mul:[3,4,12],sub:[2,5,-3],div:[12,3,4],pow:[3,3,27],root:[2,undefined,Math.SQRT2]}[form]
 transformation(c,form,example[0]!,example[1],example[2]!,x,y,span,height,p,true)
}
export function orbitalPaint(c:Context,w:number,h:number,time:number){
 const x=w*.58,y=h*.50,r=Math.min(w*.32,h*.41)
 for(let i=0;i<4;i++)ring(c,x,y,r*(.40+i*.19),0,TAU,'#7481a160',.8)
 path(c,[{x:x-r*1.14,y},{x:x+r*1.14,y}],'#8a91a640',1)
 path(c,[{x,y:y-r*1.14},{x,y:y+r*1.14}],'#8a91a640',1)
 const points=Array.from({length:420},(_,i)=>{
  const q=TAU*i/419,theta=time*.093
  return {x:x+r*Math.cos(3*q+theta)*(.45+.32*Math.sin(q)),y:y+r*.74*Math.sin(2*q)}
 })
 path(c,points,'#a4cfdba9',1.2)
 const point=points[Math.floor(time*60)%points.length]
 path(c,[{x,y},point],'#d0b3f297',1.2);circle(c,point.x,point.y,3.4,answer)
 print(c,'(x(t), y(t))',x,y+r*1.18,Math.max(10,r*.10),paper,1)
}
