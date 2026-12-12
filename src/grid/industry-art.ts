import {catalog,framed} from './catalog'
import {ores} from './terrain'
import {DIR,numberLabel,type Building,type Kind,type Point} from './types'
import {TAU,circle,ease,face,metal,mix,path,polygon,rect,ring,text,warmLight,type Context} from './art-primitives'

export const brass='#d6b184',ivory='#eadcc6',shadow='#13161d'
export const inkFor=(kind:Kind)=>{
 switch(kind){
  case 'fastArm':case 'fastBelt':case 'div':case 'root':return '#87a9d8'
  case 'filterArm':case 'pow':case 'store':case 'log':return '#b29bdd'
  case 'mul':case 'drill':case 'add':case 'memory':return '#8fcaba'
  case 'sub':case 'mod':return '#db9b87'
  default:return brass
 }
}
export function numberInk(n:number){
 if(n<0)return '#e1a293'
 if(!Number.isInteger(n))return '#b2ace7'
 return (['#dccca6','#a2d7bd','#a0c2ec','#e5bd80','#c1aceb'])[n%5]
}
export function pill(c:Context,n:number,x:number,y:number,s:number,lift=0){
 const ink=numberInk(n),a=s*.43,r=s*.075
 if(s>=16){
  rect(c,x-a/2+.7,y-a*.45+a*.15+lift*.24,a,a*.95,r,'#10131b')
  rect(c,x-a/2,y-a*.45,a,a*.88,r,ink,'#202229',s*.035)
  rect(c,x-a*.39,y-a*.34,a*.78,a*.66,r*.63,'#25252e',ink+'8c',s*.018)
  const value=numberLabel(n),label=value.length>5?String(Number(n.toPrecision(2))):value
  const px=Math.min(s*.32,(a*.88)/(label.length*.60))
  if(px>=4.2)text(c,label,x,y+.2,px,ivory,700)
 }else circle(c,x,y,s*.15,ink+'e6')
}
function rivet(c:Context,x:number,y:number,r:number){
 circle(c,x,y+.8,r+1,shadow);circle(c,x,y,r,'#a39a8a','#3d3935',.7)
 path(c,[{x:x-r*.54,y:y+r*.43},{x:x+r*.54,y:y-r*.43}],'#504942',.7)
}
const chassisCache=new Map<string,HTMLCanvasElement>()
function cut(x:number,y:number,w:number,h:number,bevel:number){
 return [{x:x+bevel,y},{x:x+w-bevel,y},{x:x+w,y:y+bevel},{x:x+w,y:y+h-bevel},{x:x+w-bevel,y:y+h},{x:x+bevel,y:y+h},{x,y:y+h-bevel},{x,y:y+bevel}]
}
function construct(kind:Kind,tiles:number,rows:number,detail:boolean){
 const q=detail?42:22,w=tiles*q,h=rows*q,p=q*.13
 const canvas=document.createElement('canvas');canvas.width=w+q;canvas.height=h+q
 const c=canvas.getContext('2d')!;c.translate(q/2,q/2);c.lineJoin='round'
 const floor=cut(p,p*.82,w-p*2,h-p*2,q*.30),rim=cut(p*1.35,p*1.12,w-p*2.7,h-p*2.7,q*.27)
 c.save();c.translate(1,q*.15);c.shadowBlur=q*.24;c.shadowColor='#060812bd'
 face(c,floor,'#11141b','#11141b',q*.12);c.restore()
 face(c,floor,'#29282b','#151720',q*.1)
 path(c,floor,'#18191e',q*.05,true)
 path(c,floor.slice(0,4),'#a59a83',q*.054)
 c.beginPath();c.moveTo(rim[0].x,rim[0].y);for(const point of rim.slice(1))c.lineTo(point.x,point.y);c.closePath()
 c.fillStyle=metal(c,0,0,w,h,['#989289','#585860','#3c3f49','#62616a']);c.fill()
 c.strokeStyle='#c6b499';c.lineWidth=q*.022;c.stroke()
 const inset=q*.28
 const bay=cut(inset,inset,w-inset*2,h-inset*2,q*.20)
 face(c,bay,kind==='drill'?'#2c2e38':'#282832','#817568',q*.028)
 const supports=kind==='drill'||framed(kind)?4:2
 for(let i=0;i<supports;i++){
  const x=i%2?w-inset:inset,y=i<2?inset:h-inset
  rivet(c,x,y,q*.054)
 }
 if(detail){
  for(const x of [q*.66,w-q*.66]){
   for(let i=0;i<5;i++){
    rect(c,x-q*.19,yEdge(h,q,i),q*.37,q*.044,q*.01,'#24262e')
    path(c,[{x:x-q*.18,y:yEdge(h,q,i)-1},{x:x+q*.18,y:yEdge(h,q,i)-1}],'#8c7e6c',.65)
   }
  }
  for(const x of [q*.34,w-q*.34])rivet(c,x,h-q*.35,q*.048)
 }
 return canvas
}
function yEdge(h:number,q:number,i:number){return h-q*(.47+i*.095)}
export function shell(c:Context,kind:Kind,x:number,y:number,w:number,h:number,s:number){
 if(s<13){
  face(c,cut(x+.9,y+.9,w-1.8,h-1.8,s*.22),'#48454e',inkFor(kind),.75);return
 }
 const a=Math.round(w/s),b=Math.round(h/s),detail=s>22,key=[kind,a,b,detail].join('/')
 let image=chassisCache.get(key)
 if(!image){image=construct(kind,a,b,detail);chassisCache.set(key,image)}
 c.drawImage(image,x-s/2,y-s/2,w+s,h+s)
}
export function armPaint(c:Context,b:Building,s:number,progress:number){
 const x=(b.x+.5)*s,y=(b.y+.5)*s,d=DIR[b.dir],angle=Math.atan2(d.y,d.x),ink=inkFor(b.kind)
 face(c,polygon(x+1,y+s*.10,s*.43,8,Math.PI/8),shadow,'#11141d',s*.075)
 face(c,polygon(x,y,s*.41,8,Math.PI/8),'#61595b','#a58e71',s*.043)
 circle(c,x,y,s*.31,'#33313b','#16171e',s*.05)
 if(s<13){circle(c,x,y,s*.19,ink);return}
 const motion=b.motion,travel=ease(progress)
 let target:Point={x:x-d.x*s*.51,y:y-d.y*s*.51},open=.12,lift=0
 if(motion){
  const from={x:motion.from.x*s,y:motion.from.y*s},to={x:motion.to.x*s,y:motion.to.y*s}
  if(motion.phase==='approach'){
   target={x:mix(target.x,from.x,travel),y:mix(target.y,from.y,travel)};open=travel*.32
  }else if(motion.phase==='carry'){
   const start=Math.atan2(from.y-y,from.x-x),end=Math.atan2(to.y-y,to.x-x)
   let diff=(end-start+TAU)%TAU
   if(diff>Math.PI+.25)diff-=TAU
   const p=start+diff*travel,dist=mix(Math.hypot(from.x-x,from.y-y),Math.hypot(to.x-x,to.y-y),travel)
   target={x:x+Math.cos(p)*dist,y:y+Math.sin(p)*dist}
   lift=Math.sin(travel*Math.PI)*s*.27;open=.055
  }else{
   target={x:mix(to.x,target.x,travel),y:mix(to.y,target.y,travel)}
   target.x-=d.y*Math.sin(progress*Math.PI)*s*.55
   target.y+=d.x*Math.sin(progress*Math.PI)*s*.55
   open=(1-travel)*.31
  }
 }
 const dx=target.x-x,dy=target.y-y,theta=Math.hypot(dx,dy)>.01?Math.atan2(dy,dx):angle
 const elbow={x:x+dx*.49-dy*.18,y:y+dy*.49+dx*.18-lift}
 const tip={x:target.x,y:target.y-lift}
 path(c,[{x:x+1,y:y+2},{x:elbow.x+2,y:elbow.y+3},{x:tip.x+2,y:tip.y+4}],'#0d1017ae',s*.27)
 path(c,[{x,y},elbow],'#1a1920',s*.28);path(c,[{x,y},elbow],ink,s*.205)
 path(c,[{x:x+dy*.07,y:y-dx*.07},{x:elbow.x+dy*.05,y:elbow.y-dx*.05}],ivory+'b8',s*.04)
 path(c,[elbow,tip],'#1c1c24',s*.185);path(c,[elbow,tip],'#b0a995',s*.12)
 if(s>25){
  const joint={x:mix(elbow.x,tip.x,.65),y:mix(elbow.y,tip.y,.65)}
  path(c,[{x:elbow.x+dy*.055,y:elbow.y-dx*.055},joint],ink,s*.047)
 }
 circle(c,elbow.x,elbow.y,s*.10,'#42424b',brass,s*.035)
 circle(c,x,y,s*.16,'#3e3d46',brass,s*.043)
 rivet(c,x,y,s*.063)
 if(b.held!==null)pill(c,b.held,tip.x,tip.y,s*.88,lift)
 c.save();c.translate(tip.x,tip.y);c.rotate(theta)
 for(const i of [-1,1]){
  const spread=(.18+open*.3)*s*i
  path(c,[{x:-s*.17,y:i*s*.073},{x:-s*.10,y:spread},{x:s*.12,y:spread},{x:s*.178,y:spread*.73}],'#282630',s*.076)
  path(c,[{x:-s*.17,y:i*s*.073},{x:-s*.10,y:spread},{x:s*.12,y:spread},{x:s*.178,y:spread*.73}],ivory,s*.038)
 }
 c.restore()
 circle(c,x-s*.23,y+s*.22,s*.042,b.off?'#55515a':motion?'#b7e2c7':'#97836e')
}
const vertices=(x:number,y:number,r:number,count:number)=>count===1?[{x,y}]:polygon(x,y,r,count,count===4?Math.PI/4:-Math.PI/2)
function smallMatter(c:Context,n:number,x:number,y:number,r:number,opacity=1){
 const ink=numberInk(n);c.save();c.globalAlpha*=opacity
 if(Number.isInteger(n)&&Math.abs(n)>0&&Math.abs(n)<=6){
  const a=Math.abs(n),points=vertices(x,y,r,a)
  if(a>2)path(c,points,ink+'65',r*.08,true)
  for(const point of points)circle(c,point.x,point.y,r*.22,n<0?'#181a21':ink,ink,r*.09)
 }else if(n===0)circle(c,x,y,r*.28,'#242630',ink,r*.10)
 else{
  rect(c,x-r,y-r*.28,r*2,r*.56,r*.19,'#201f2a',ink,r*.09)
  const part=Math.abs(n)%1
  if(part)rect(c,x-r,y-r*.28,r*2*part,r*.56,r*.16,ink+'b8')
  text(c,numberLabel(n),x,y,r*.63,ivory)
 }
 c.restore()
}
export function drillPaint(c:Context,b:Building,x:number,y:number,s:number,age:number,active:boolean){
 const tint=ores[b.ore]?.color??brass,turn=active?Math.min(1,age)*TAU:0
 const sample=b.sample?.at
 c.save();c.translate(x,y);c.rotate(b.dir*Math.PI/2)
 for(const v of [-.88,.88]){
  rect(c,-s*1.13,v*s-s*.13,s*2.26,s*.26,s*.06,'#262530','#a89277',s*.044)
  for(let i=-3;i<=3;i++)rect(c,i*s*.29-.6,v*s-s*.105,1.2,s*.21,.4,'#7d7567')
 }
 for(const v of [-.76,.76]){
  rect(c,s*.61,v*s-s*.13,s*.56,s*.26,s*.07,'#a1866a','#292931',s*.048)
  path(c,[{x:s*.69,y:v*s},{x:s*1.09,y:v*s}],ivory,s*.037)
 }
 face(c,cut(-s*1.01,-s*.74,s*1.62,s*1.48,s*.17),'#171a24','#7f736a',s*.055)
 const drillX=-s*.27+(active?Math.sin(age*Math.PI)*s*.18:0)
 warmLight(c,drillX,0,s*.83,tint,'2d')
 circle(c,drillX,0,s*.52,'#242630','#b4a085',s*.077)
 circle(c,drillX,0,s*.42,'#38353e','#65616b',s*.049)
 for(let i=0;i<5;i++){
  c.save();c.translate(drillX,0);c.rotate(i*TAU/5+turn)
  face(c,[{x:s*.14,y:-s*.10},{x:s*.39,y:-s*.18},{x:s*.47,y:-s*.03},{x:s*.35,y:s*.10},{x:s*.17,y:s*.08}],'#9c9083','#1d2029',s*.042)
  path(c,[{x:s*.23,y:-s*.07},{x:s*.38,y:-s*.115}],ivory,s*.03);c.restore()
 }
 circle(c,drillX,0,s*.145,'#b19778','#201f29',s*.048)
 rect(c,s*.38,-s*.34,s*.76,s*.68,s*.13,'#1d2029','#b4a085',s*.045)
 for(let i=0;i<Math.min(b.output.length,5);i++)rect(c,s*(.48+i*.123),-s*.25,s*.10,s*.50,s*.032,tint+'b7')
 c.restore()
 const value=b.last??(b.ore<=3?b.ore:b.ore===8?4:null)
 if(value!==null&&s>17)text(c,numberLabel(value),x,y+s*.97,s*.29,tint,700)
 if(sample&&active){
  const u=ease(age*1.55),sx=(sample.x+.5)*s,sy=(sample.y+.5)*s
  circle(c,sx,sy,s*(.19+u*.08),tint+'14',tint+'81',1)
  smallMatter(c,b.sample!.a,mix(sx,x,u),mix(sy,y,u),s*.18,1-u*.77)
 }
}
function tracks(c:Context,kind:Kind,s:number,ink:string){
 const r=s*.91
 const inlet=[{x:-r,y:-s*.89},{x:-s*.61,y:-s*.61},{x:s*.20,y:0},{x:r,y:0}]
 const bottom=inlet.map(p=>({x:p.x,y:-p.y}))
 const paths=kind==='add'||kind==='sub'?[inlet,bottom]:kind==='div'?[inlet.map(p=>({x:-p.x,y:p.y})),bottom.map(p=>({x:-p.x,y:p.y}))]:[[{x:-r,y:0},{x:r,y:0}]]
 for(const pts of paths){path(c,pts,'#151720',s*.28);path(c,pts,'#746c63',s*.20);path(c,pts,ink+'80',s*.041)}
}
export function arithmeticPaint(c:Context,b:Building,x:number,y:number,s:number,age:number,active:boolean){
 const ink=inkFor(b.kind),r=s*.72
 c.save();c.translate(x,y);c.rotate(b.dir*Math.PI/2)
 tracks(c,b.kind,s,ink)
 const wide=b.kind==='mul'||b.kind==='div'||b.kind==='memory'
 const bay=cut(-r*(wide?1.30:1.12),-r,r*(wide?2.60:2.24),r*2,s*.22)
 face(c,bay,'#1a1d28','#a48e76',s*.052)
 path(c,bay.slice(0,3),ivory+'94',s*.027)
 for(const i of [-1,1]){
  rect(c,-r*.46,i*r*.81-s*.055,r*.92,s*.11,s*.05,ink+'61')
  if(active)rect(c,-r*.43+(i===1?age:1-age)*r*.66,i*r*.81-s*.06,r*.21,s*.12,s*.05,ink)
 }
 c.restore()
 warmLight(c,x,y,r*1.02,ink,active?'33':'1a')
 const sample=b.sample,result=b.last,out=DIR[b.dir]
 if(sample&&result!==null&&s>16){
  if(b.kind==='mul'&&Number.isInteger(sample.a)&&Number.isInteger(sample.b)&&sample.a>0&&sample.b!>0&&sample.a<=9&&sample.b!<=9){
   const a=sample.a,v=sample.b!,gap=Math.min(r*.31,r*1.56/Math.max(a,v)),total=a*v,limit=active?Math.max(1,Math.ceil(age*1.65*total)):total
   for(let i=0;i<Math.min(total,limit);i++)circle(c,x+(i%v-(v-1)/2)*gap,y+(Math.floor(i/v)-(a-1)/2)*gap,gap*.30,ink)
  }else if(b.kind==='div'&&Number.isInteger(sample.a)&&Number.isInteger(sample.b)&&sample.a>0&&sample.a<=24&&sample.b!>0&&sample.b!<=6){
   const groups=sample.b!,extent=r*1.49,cell=extent/groups
   for(let i=0;i<groups;i++){
    const cx=x-extent/2+cell*(i+.5)
    rect(c,cx-cell*.44,y-r*.37,cell*.88,r*.74,s*.025,'#242b3b',ink+'a0',.65)
    const whole=Math.floor(result),fraction=result-whole
    for(let j=0;j<whole;j++)circle(c,cx,y-r*.29+(j+.5)*r*.58/(whole+fraction),Math.min(cell*.19,r*.16/(whole||1)),ink)
    if(fraction)ring(c,cx,y+r*.24,cell*.18,-Math.PI/2,-Math.PI/2+fraction*TAU,ink,1)
   }
  }else if(b.kind==='sub'&&Number.isInteger(sample.a)&&Number.isInteger(sample.b)&&sample.a>=0&&sample.a<=12&&sample.b!>=0&&sample.b!<=sample.a){
   const gap=r*1.56/Math.max(4,sample.a)
   for(let i=0;i<sample.a;i++){
    const removed=i>=result,t=removed&&active?ease(age*1.4):removed?1:0
    const start=x+(i-(sample.a-1)/2)*gap
    const end=removed?start:x+(i-(result-1)/2)*gap
    c.save();c.globalAlpha=1-t*.79
    circle(c,mix(start,end,ease(age)),y-t*r*.49,gap*.27,removed?'#b77e82':ink,removed?'#d298a0':ink,.8);c.restore()
   }
  }else if(b.kind==='pow'&&Number.isInteger(sample.b)&&sample.b!>0&&sample.b!<=8){
   for(let j=0;j<sample.b!;j++)path(c,polygon(x,y,r*(.20+j*.49/sample.b!),4,Math.PI/4+j*.08),ink,s*.025,true)
  }else if(b.kind==='add'&&active&&sample.a>0&&sample.b!==undefined&&sample.b>0&&Number.isInteger(sample.a)&&Number.isInteger(sample.b)&&result<=6){
   const t=ease(age*1.48),side={x:-out.y,y:out.x}
   const combined=vertices(x,y,r*.43,result)
   const parts=[sample.a,sample.b]
   let index=0
   for(const [i,n] of parts.entries()){
    const a=(i===0?-1:1)*r*.57
    const group=vertices(x-out.x*r*.54+side.x*a,y-out.y*r*.54+side.y*a,r*.29,n)
    const joined=group.map((point,j)=>({x:mix(point.x,combined[index+j].x,t),y:mix(point.y,combined[index+j].y,t)}))
    if(n>2&&t<.8)path(c,joined,numberInk(n)+'68',s*.024,true)
    for(const location of joined)circle(c,location.x,location.y,r*.104,t>.87?numberInk(result):numberInk(n))
    index+=n
   }
   if(t>.65&&result>=3)path(c,combined,numberInk(result)+'65',s*.023,true)
  }else smallMatter(c,result,x,y,r*.43)
 }else{
  text(c,catalog[b.kind].symbol,x,y,s*.63,ink,700)
 }
 if(result!==null&&s>18)text(c,numberLabel(result),x,y+s*1.035,s*.25,ivory,700)
}
export function storePaint(c:Context,b:Building,x:number,y:number,s:number,age:number){
 const w=s*.73,x0=x-w,y0=y-w
 rect(c,x0,y0,w*2,w*2,s*.13,'#20212b','#ad927b',s*.045)
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const a=w*.455,cx=x0+w*.09+i*a,cy=y0+w*.09+j*a,k=j*4+i
  rect(c,cx,cy,a*.91,a*.90,s*.033,'#33333f','#171820',s*.025)
  const value=b.stock[k]
  if(value!==undefined){
   const layers=Math.min(3,Math.floor((b.stock.length-k-1)/16))
   for(let layer=layers;layer>0;layer--)rect(c,cx+s*.055+layer*.55,cy+s*.051+layer*.65,a*.61,a*.61,s*.036,numberInk(value)+'9b')
   pill(c,value,cx+a*.44,cy+a*.46,s*(.62+(k===b.stock.length-1&&age<.4?.10*(1-age/.4):0)))
  }
 }
 if(s>20)text(c,b.stock.length+'/64',x,y+w*.92,s*.177,ivory)
}
export function terminalPaint(c:Context,b:Building,x:number,y:number,s:number,p:number,value:number|undefined,age:number){
 const ink=p>=1?'#9bccb2':brass
 c.save();c.translate(x,y);c.rotate(b.dir*Math.PI/2)
 const body=cut(-s*1.04,-s*.76,s*2.11,s*1.52,s*.23)
 face(c,body,'#24232d','#ae987d',s*.065)
 rect(c,-s*1.01,-s*.47,s*1.28,s*.94,s*.13,'#181a23','#827468',s*.046)
 for(let i=0;i<7;i++)path(c,[{x:s*(-.92+i*.157),y:-s*.40},{x:s*(-.92+i*.157),y:s*.40}],'#625b59',s*.045)
 for(const i of [-1,1])rect(c,-s*.25,i*s*.46-s*.067,s*.72,s*.134,s*.061,'#a98964','#2b2830',s*.039)
 rect(c,s*.49,-s*.57,s*.46,s*1.14,s*.075,'#40404a','#24242e',s*.052)
 for(let j=0;j<5;j++)rect(c,s*.57,s*(-.43+j*.204),s*.28,s*.124,s*.037,p>(j/5)?ink:'#68636b')
 if(age<.45&&b.last!==null){
  const t=ease(age/.42)
  const px=mix(-s*1.23,s*.28,t)
  rect(c,px-s*.044,-s*.43,s*.085,s*.86,s*.03,ink+'b0')
  c.restore()
  const out=DIR[b.dir]
  c.save();c.globalAlpha=1-t*.82
  pill(c,b.last,x+px*out.x,y+px*out.y,s)
 }
 c.restore()
 if(s>16)text(c,value===undefined?'—':numberLabel(value),x,y+s*.95,s*.32,ink,700)
}
