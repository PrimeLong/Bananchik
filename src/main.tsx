import {useEffect,useRef,useState,type MouseEvent as ReactMouseEvent,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Activity,Aperture,ArrowDownToLine,ArrowRight,Box,Check,ChevronDown,ChevronsRight,CircleHelp,Coins,Compass,Crosshair,Download,FlaskConical,Focus,Grid2X2,Hand,Hexagon,Layers3,Maximize,Minus,MousePointer2,PanelRightClose,PanelRightOpen,Pause,Pickaxe,Play,Plus,Route,Save,Settings2,Target,Upload,Volume2,VolumeX,Sparkles,Waypoints,X} from 'lucide-react'
import {defaultMix,playValue,productionAudio,setMix,setupAudio,sound,type Mix} from './audio'
import {arms,belts,catalog,replacesBelt,framed} from './grid/catalog'
import {beltTool,clamp,directions,draft,growStroke,quick,screenCell} from './grid/input'
import {startWorld} from './grid/layout'
import {EXHAUSTED_ORE,localStock,tickWorld} from './grid/machines'
import {depositStock,preview,render,TILE,type Effect,type Overlay} from './grid/render'
import {formulaOf} from './grid/math-motion'
import type {Concept} from './grid/discoveries'
import {DiscoveryFilm,DiscoveryMap,TitleScreen} from './universe'
import {decode,encode,lastMode,legacyBackup,loadSave,writeSave} from './grid/save'
import {makeBuilding} from './grid/world'
import {ores,type CustomPatch} from './grid/terrain'
import {numberLabel,STEP,tileKey,turn,type Building,type Camera,type Contract,type Direction,type Group,type Kind,type Point} from './grid/types'
import './style.css'

const digits=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1})
const num=(n:number)=>digits.format(n)
const baseCamera:Camera={x:1,y:.3,scale:1}
function fresh(seed:number,sandbox:boolean){
 const world=startWorld(seed,sandbox)
 return {world,camera:{...baseCamera,scale:innerWidth<=660?.43:1}}
}
const groups:Record<Group,string>={transport:'Конвейеры',handling:'Манипуляторы',production:'Производство',instruments:'Визуализаторы'}
const soundNames:Record<keyof Mix,string>={music:'Музыка',mechanisms:'Механизмы',math:'Математические звуки'}
function loadMix():Mix{
 try{
  const saved=JSON.parse(localStorage.getItem('numflow.universe.audio')??'{}')
  return {music:typeof saved.music==='number'?clamp(saved.music,0,1):defaultMix.music,mechanisms:typeof saved.mechanisms==='number'?clamp(saved.mechanisms,0,1):defaultMix.mechanisms,math:typeof saved.math==='number'?clamp(saved.math,0,1):defaultMix.math}
 }catch{return {...defaultMix}}
}
const labels:Record<string,string>={help:'Управление',settings:'Настройки',reset:'Новый мир',resources:'Месторождения песочницы'}
type Gesture={mode:'pan'|'belt'|'stamp'|'erase';start:Point;origin?:Point;camera?:Camera;cells?:Point[];visited?:Set<string>;moved:boolean}
function Icon({label,children,onClick,active=false}:{label:string;children:ReactNode;onClick:()=>void;active?:boolean}){
 return <button type="button" className={'icon '+(active?'active':'')} aria-label={label} title={label} onClick={onClick}>{children}</button>
}
function Order({c,active,onAssign,onClaim}:{c:Contract;active:boolean;onAssign:()=>void;onClaim:()=>void}){
 const continuous=c.mode==='continuous',timed=c.mode!=='batch',ready=!continuous&&c.done>=c.goal
 return <article className={'order '+(active?'featured':'')}>
  <div className="order-top"><div className="order-number">{numberLabel(c.value)}</div><div><span className="overline">{continuous?'Постоянный заказ':timed?'Контракт по темпу':'Партия'}</span><h3>{timed?'Поток '+numberLabel(c.value):'Поставка '+numberLabel(c.value)}</h3></div><b className="reward"><Coins size={13}/>{c.reward}</b></div>
  <div className="order-data"><span>{timed?'≥ '+c.minimum+' пак./с':'Доставлено'}</span><strong>{c.done} / {c.goal}{timed?' с':''}</strong></div>
  <div className="progress" role="progressbar" aria-label={'Контракт '+c.value} aria-valuenow={c.done} aria-valuemax={c.goal}><i style={{width:100*c.done/c.goal+'%'}}/></div>
  {ready?<button className="order-action primary" onClick={onClaim}><Check size={14}/> Получить награду</button>:<button className="order-action" onClick={onAssign}><Target size={13}/> Назначить терминал</button>}
 </article>
}
function download(name:string,data:string){
 const url=URL.createObjectURL(new Blob([data],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download=name;a.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),500)
}

function Model({kind,animated}:{kind:Kind;animated:boolean}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const c=ref.current?.getContext('2d')
  if(!c)return
  const b=makeBuilding(0,kind,0,0,0,1)
  if(kind==='store')b.stock=[1,2,3,4,5]
  if(kind==='add'||kind==='sub'||kind==='mul'||kind==='div'){b.sample={a:3,b:2};b.last=kind==='mul'?6:kind==='sub'?1:kind==='div'?1.5:5}
  if(arms.has(kind)&&animated){b.motion={phase:'carry',from:{x:-.14,y:.5},to:{x:1.13,y:.5},value:3};b.held=3}
  let id=0
  const paint=(now:number)=>{preview(c,b,68,64,animated?now/1100:0);if(animated)id=requestAnimationFrame(paint)}
  paint(0)
  return ()=>cancelAnimationFrame(id)
 },[kind,animated])
 return <canvas className="tool-model" ref={ref} width={68} height={64} aria-hidden="true"/>
}

function App(){
 const [initial]=useState(()=>{
  const mode=lastMode(),loaded=loadSave(mode)
  return loaded??fresh(280614,mode==='sandbox')
 })
 const world=useRef(initial.world),camera=useRef({...initial.camera}),target=useRef({...initial.camera})
 const overlay=useRef<Overlay>({selected:0,ghost:null,cursor:null,paused:false,grid:true,effects:[],turnAt:-1000,math:0,erase:null})
 const canvas=useRef<HTMLCanvasElement>(null),stage=useRef<HTMLDivElement>(null),upload=useRef<HTMLInputElement>(null)
 const viewport=useRef({width:0,height:0,dpr:1})
 const gesture=useRef<Gesture|null>(null),keyHeld=useRef(new Set<string>())
 const tool=useRef<Kind|null>(null),facing=useRef<Direction>(0),chosenContract=useRef(0),pause=useRef(false),speed=useRef(1)
 const [selectedTool,setSelectedTool]=useState<Kind|null>(null),[heading,setHeading]=useState<Direction>(0)
 const [rev,refresh]=useState(0),[sidebar,setSidebar]=useState(()=>innerWidth>660),[panel,setPanel]=useState<'orders'|'object'|'stock'>('orders')
 const [library,setLibrary]=useState<Group|null>(null),[modal,setModal]=useState<'help'|'settings'|'reset'|'resources'|null>(null)
 const [title,setTitle]=useState(()=>!localStorage.getItem('numflow.universe.entered')&&initial.world.tick===0)
 const [showTree,setShowTree]=useState(false),[film,setFilm]=useState<Concept|null>(null)
 const [math,setMath]=useState(false),mathRef=useRef(false)
 const [paused,setPaused]=useState(false),[rate,setRate]=useState(1),[toast,setToast]=useState(''),toastTimer=useRef<number|undefined>(undefined)
 const [volumeMix,setVolumeMix]=useState(loadMix)
 const [muted,setMuted]=useState(()=>localStorage.getItem('numflow.cell.v3.mute')==='1')
 const [hoverTool,setHoverTool]=useState<Kind|null>(null)
 const [brush,setBrush]=useState(false),[depositForm,setDepositForm]=useState<Omit<CustomPatch,'x'|'y'>>({r:4,ore:1,total:800})
 const [seed,setSeed]=useState(''),[pausedGrid,setPausedGrid]=useState(true)
 const [legacy]=useState(()=>legacyBackup())
 const [legacyNotice,setLegacyNotice]=useState(()=>!!legacy&&!localStorage.getItem('numflow.cell.v4.legacySeen'))
 const usedAudio=useRef(false)
 const audioEnabled=useRef(!muted)
 useEffect(()=>{setMix(volumeMix);localStorage.setItem('numflow.universe.audio',JSON.stringify(volumeMix))},[volumeMix])
 const closeTitle=()=>{localStorage.setItem('numflow.universe.entered','1');setTitle(false)}
 const flipMath=()=>{
  const enabled=!mathRef.current
  mathRef.current=enabled;setMath(enabled)
  if(enabled&&target.current.scale<1.2){
   const b=world.current.buildings.get(overlay.current.selected)
   if(b){target.current.x=b.x+1.5;target.current.y=b.y+1.5}
   target.current.scale=1.55
  }
 }
 const notice=(message:string)=>{setToast(message);window.clearTimeout(toastTimer.current);toastTimer.current=window.setTimeout(()=>setToast(''),2350)}
 const update=()=>refresh(n=>n+1)
 const save=()=>{try{writeSave(world.current,target.current)}catch{notice('Не удалось сохранить в браузере')}}
 const local=(e:{clientX:number;clientY:number})=>{const box=stage.current!.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top}}
 const cellAt=(s:Point)=>screenCell(s,camera.current,viewport.current.width,viewport.current.height)
 const pickTool=(k:Kind|null)=>{
  setBrush(false)
  tool.current=k;setSelectedTool(k);setLibrary(null);overlay.current.ghost=null
  if(k&&overlay.current.cursor)overlay.current.ghost=draft(world.current,k,facing.current,overlay.current.cursor,null)
 }
 const setFace=(dir:Direction)=>{
  overlay.current.turnAt=performance.now()
  facing.current=dir;setHeading(dir)
  if(tool.current&&overlay.current.cursor)overlay.current.ghost=draft(world.current,tool.current,dir,overlay.current.cursor,gesture.current?.cells??null)
 }
 function effect(type:Effect['type'],b:Building){
  const list=overlay.current.effects
  if(list.length>=96)list.shift()
  list.push({type,at:{x:b.x,y:b.y},kind:b.kind,dir:b.dir,stamp:performance.now()})
 }
 function pickBuilding(b:Building|null){
  overlay.current.selected=b?.id??0;setPanel(b?'object':'orders')
  if(b)setSidebar(true)
  update()
 }
 function selectKind(kind:Kind){
  const w=world.current
  if(!w.canBuild(kind)){notice('Сначала открой: '+w.requirement(kind));return}
  pickTool(kind)
 }
 function build(p:Point,kind:Kind,dir:Direction,quiet=false){
  const w=world.current
  const placed=w.place(kind,p.x,p.y,dir)
  if(placed){
   effect('build',placed)
   if(kind==='terminal'&&chosenContract.current)placed.contract=chosenContract.current
   return true
  }
  if(!quiet)notice(w.check(kind,p.x,p.y,dir)||'Нет места для постройки')
  return false
 }
 function stamp(cell:Point,g:Gesture,initial=false){
  const kind=tool.current
  if(!kind)return
  const pg=draft(world.current,kind,facing.current,cell,null)
  overlay.current.ghost=pg
  const p=pg.points[0],key=tileKey(p.x,p.y)
  if(g.visited?.has(key))return
  g.visited?.add(key)
  if(build(p,kind,facing.current,!initial)){sound('place');update()}
 }
 function commitBelt(cells:Point[]){
  const w=world.current,kind=tool.current
  if(!kind||!cells.length)return
  const pg=draft(w,kind,facing.current,cells.at(-1)!,cells)
  if(!pg.valid.every(Boolean)){notice('Маршрут проходит сквозь постройку или превышает бюджет');return}
  let count=0
  for(const [i,p] of pg.points.entries()){
   const existing=w.getAt(p.x,p.y),direction=pg.directions![i]
   if(existing&&!replacesBelt(kind,existing.kind)){
    if(w.redirectBelt(existing,direction)){effect('build',existing);count++}
   }else if(build(p,kind,direction,true))count++
  }
  if(count){sound('wire');update()}
 }
 function eraseArea(from:Point,to:Point){
  const w=world.current
  const left=Math.min(from.x,to.x),top=Math.min(from.y,to.y),right=Math.max(from.x,to.x)+1,bottom=Math.max(from.y,to.y)+1
  const selected=[...w.visible(left,top,right,bottom)].filter(b=>b.kind!=='core')
  for(const b of selected){
   if(!w.remove(b.x,b.y))continue
   effect('remove',b)
   if(b.id===overlay.current.selected){overlay.current.selected=0;setPanel('orders')}
  }
  if(selected.length){sound('wire');update();save()}
 }
 function cancelDrag(){
  gesture.current=null
  overlay.current.ghost=null
  overlay.current.erase=null
 }
 function onMouseDown(e:ReactMouseEvent<HTMLCanvasElement>){
  // Pointer Events emit no second pointerdown while the primary mouse button is still held.
  if(e.button===2&&gesture.current?.mode==='belt'){
   e.preventDefault();cancelDrag();pickTool(null)
  }
 }
 function onDown(e:ReactPointerEvent<HTMLCanvasElement>){
  const pos=local(e),cell=cellAt(pos)
  if(!usedAudio.current){usedAudio.current=true;setupAudio(muted?0:.28,true)}
  if(brush){
   if(e.button===2){setBrush(false);return}
   if(e.button===0){
    if(world.current.plant({...cell,...depositForm})){sound('place');save();update();notice('Месторождение размещено')}
    else notice('Выбери свободный участок без других залежей и построек')
    return
   }
  }
  if(e.button===2){
   if(gesture.current?.mode==='belt'){cancelDrag();pickTool(null);return}
   gesture.current={mode:'erase',start:pos,origin:cell,moved:false}
   overlay.current.ghost=null;overlay.current.erase={from:cell,to:cell}
  }
  else if(e.button===1||keyHeld.current.has('Space')||!tool.current){
   target.current={...camera.current}
   gesture.current={mode:'pan',start:pos,camera:{...camera.current},moved:false}
  }else if(e.button===0&&tool.current&&beltTool(tool.current)){
   gesture.current={mode:'belt',start:pos,cells:[cell],moved:false}
   overlay.current.ghost=draft(world.current,tool.current,facing.current,cell,[cell])
  }else if(e.button===0){
   gesture.current={mode:'stamp',start:pos,moved:false,visited:new Set()};stamp(cell,gesture.current,true)
  }
  if(gesture.current)e.currentTarget.setPointerCapture(e.pointerId)
 }
 function onMove(e:ReactPointerEvent<HTMLCanvasElement>){
  const pos=local(e),cell=cellAt(pos),g=gesture.current,k=tool.current
  overlay.current.cursor=cell
  if(g){
   const dx=pos.x-g.start.x,dy=pos.y-g.start.y
   if(Math.hypot(dx,dy)>3)g.moved=true
   if(g.mode==='pan'&&g.camera&&g.moved){
    target.current.x=g.camera.x-dx/(TILE*g.camera.scale)
    target.current.y=g.camera.y-dy/(TILE*g.camera.scale)
   }else if(g.mode==='belt'&&g.cells&&k){
    growStroke(g.cells,cell);overlay.current.ghost=draft(world.current,k,facing.current,cell,g.cells)
   }else if(g.mode==='erase'&&g.origin)overlay.current.erase={from:g.origin,to:cell}
   else if(g.mode==='stamp'&&e.shiftKey)stamp(cell,g)
  }else if(k)overlay.current.ghost=draft(world.current,k,facing.current,cell,null)
  e.currentTarget.style.cursor=g?.mode==='pan'&&g.moved?'grabbing':k?'crosshair':'default'
 }
 function onUp(e:ReactPointerEvent<HTMLCanvasElement>,cancel=false){
  const g=gesture.current
  if(!g)return
  gesture.current=null;overlay.current.erase=null
  const cell=cellAt(local(e))
  if(g.mode==='belt'&&g.cells&&!cancel){growStroke(g.cells,cell);commitBelt(g.cells)}
  if(g.mode==='erase'&&g.origin&&!cancel){
   if(!g.moved&&tool.current)pickTool(null)
   else eraseArea(g.origin,cell)
  }
  if(g.mode==='pan'&&!g.moved&&!cancel&&e.button===0&&!tool.current)pickBuilding(world.current.getAt(cell.x,cell.y)??null)
  if(g.mode==='belt'||g.mode==='stamp'||g.mode==='erase')save()
  overlay.current.ghost=tool.current?draft(world.current,tool.current,facing.current,cell,null):null
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
 }
 function zoom(amount:number,point?:Point){
  const c=target.current,s=clamp(amount,.15,2.65)
  if(point){
   const dx=(point.x-viewport.current.width/2)/TILE,dy=(point.y-viewport.current.height/2)/TILE
   c.x+=dx/c.scale-dx/s;c.y+=dy/c.scale-dy/s
  }
  c.scale=s;update()
 }
 function setWorld(next:typeof initial){
  cancelDrag();overlay.current.effects=[]
  world.current=next.world;target.current={...next.camera};camera.current={...next.camera}
  pause.current=false;setPaused(false);chosenContract.current=0
  pickTool(null);pickBuilding(null);save();setModal(null)
 }
 function openMode(sandbox:boolean){
  save()
  const mode=sandbox?'sandbox':'campaign'
  if(world.current.sandbox!==sandbox)setWorld(loadSave(mode)??fresh(280614,sandbox))
  closeTitle()
 }
 function swapMode(){openMode(!world.current.sandbox)}
 const goCore=()=>{
  const core=[...world.current.machines.values()].find(m=>m.kind==='core')
  target.current.x=core?core.x+2.5:baseCamera.x;target.current.y=core?core.y+2.5:baseCamera.y;update()
 }
 useEffect(()=>{
  const host=stage.current!,cv=canvas.current!,ctx=cv.getContext('2d',{alpha:false})!
  let id=0,stamp=performance.now(),lag=0,lastUI=0,lastAudio=0,audioTick=0,current=world.current
  const resize=()=>{
   const r=host.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2)
   viewport.current={width:r.width,height:r.height,dpr}
  }
  const ro=new ResizeObserver(resize);ro.observe(host);resize()
  function wheel(e:WheelEvent){e.preventDefault();zoom(target.current.scale*Math.exp(-clamp(e.deltaY,-150,150)*.0024),local(e))}
  cv.addEventListener('wheel',wheel,{passive:false})
  function frame(now:number){
   const dt=Math.min(.09,(now-stamp)/1000);stamp=now
   if(current!==world.current){current=world.current;lag=0;audioTick=current.tick}
   const k=keyHeld.current,focus=target.current,amount=14*dt/Math.max(.45,focus.scale)
   if(k.has('KeyA')||k.has('ArrowLeft'))focus.x-=amount
   if(k.has('KeyD')||k.has('ArrowRight'))focus.x+=amount
   if(k.has('KeyW')||k.has('ArrowUp'))focus.y-=amount
   if(k.has('KeyS')||k.has('ArrowDown'))focus.y+=amount
   if(!pause.current){
    lag+=dt*speed.current
    for(let i=0;lag>=STEP&&i<12;i++,lag-=STEP)tickWorld(current)
   }
   const visible=camera.current,kick=1-Math.exp(-dt*20)
   visible.x+=(focus.x-visible.x)*kick;visible.y+=(focus.y-visible.y)*kick;visible.scale+=(focus.scale-visible.scale)*kick
   const {width,height,dpr}=viewport.current,res=visible.scale<.48?Math.min(dpr,1):dpr
   const a=Math.round(width*res),b=Math.round(height*res)
   if(cv.width!==a||cv.height!==b){cv.width=a;cv.height=b}
   ctx.setTransform(res,0,0,res,0,0)
   overlay.current.paused=pause.current
   const frameOverlay=overlay.current
   frameOverlay.math+=(Number(mathRef.current)-frameOverlay.math)*(1-Math.exp(-dt*8))
   if(width&&height)render(ctx,current,visible,width,height,Math.min(1,lag/STEP),overlay.current)
   if(usedAudio.current&&audioEnabled.current&&now-lastAudio>115){
    lastAudio=now
    const range=13/Math.max(.48,visible.scale)
    let drills=0,beltsActive=0,musical:number|undefined,event:Parameters<typeof productionAudio>[2],priority=0
    if(!pause.current)for(const item of current.visible(visible.x-range,visible.y-range,visible.x+range,visible.y+range)){
     if(item.off)continue
     const distance=Math.hypot(item.x+.5-visible.x,item.y+.5-visible.y)/range,weight=Math.max(0,1-distance*.85)
     if(item.kind==='drill'&&!item.fault&&current.tick-item.lastWork<19)drills+=weight
     if(belts.has(item.kind))beltsActive+=weight
     if(item.lastWork<=audioTick||weight<.18)continue
     if(item.kind==='sequence'&&item.last!==null&&weight>.42)musical=item.last
     const e=item.kind==='terminal'?'ship':arms.has(item.kind)?item.held===null?'release':'grip':
      item.kind==='add'?'sum':item.kind==='mul'?'product':item.kind==='div'?'division':item.sample&&!belts.has(item.kind)&&item.kind!=='drill'?'process':undefined
     const importance=e==='ship'?4:e==='grip'||e==='release'?1.2:2
     if(e&&importance*weight>priority){priority=importance*weight;event=e}
    }
    productionAudio(drills,beltsActive,event);if(musical!==undefined)playValue(musical);audioTick=current.tick
   }
   if(now-lastUI>200){refresh(n=>n+1);lastUI=now}
   id=requestAnimationFrame(frame)
  }
  id=requestAnimationFrame(frame)
  const timer=window.setInterval(save,3000)
  const hide=()=>save()
  window.addEventListener('pagehide',hide)
  return ()=>{cancelAnimationFrame(id);clearInterval(timer);cv.removeEventListener('wheel',wheel);ro.disconnect();window.removeEventListener('pagehide',hide)}
 },[])
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{
   if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return
   if(e.code==='Escape'){
    if(film){setFilm(null);return}
    if(showTree){setShowTree(false);return}
    if(title){closeTitle();return}
    cancelDrag();pickTool(null);setModal(null);setLibrary(null);return
   }
   if(modal||showTree||film||title)return
   if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();save();notice('Сохранено');return}
   keyHeld.current.add(e.code)
   if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault()
   if(e.repeat)return
   if(e.code==='KeyR'){
    const p=overlay.current.cursor
    const hovered=p&&world.current.getAt(p.x,p.y)
    const b=hovered??(!tool.current?world.current.buildings.get(overlay.current.selected):undefined)
    if(b&&beltTool(b.kind)&&!gesture.current&&(!tool.current||beltTool(tool.current))){
     if(world.current.rotate(b)){
      if(tool.current&&p)overlay.current.ghost=draft(world.current,tool.current,facing.current,p,null)
      effect('build',b);save();update()
     }
    }else if(tool.current)setFace(turn(facing.current))
    else if(b&&world.current.rotate(b)){effect('build',b);save();update()}
    else if(b)notice('Для поворота освободите клетки и разгрузите механизм')
   }else if(e.code==='KeyQ'){
    const p=overlay.current.cursor,b=p&&world.current.getAt(p.x,p.y)
    if(b){selectKind(b.kind);setFace(b.dir);if(b.kind==='terminal')chosenContract.current=b.contract}
    else pickTool(null)
   }else if(e.code==='KeyM')flipMath()
   else if(e.code==='KeyT')setShowTree(true)
   else if(e.code==='KeyB')selectKind('belt')
   else if(e.code==='KeyP'){pause.current=!pause.current;setPaused(pause.current)}
   else if(e.code==='Equal')zoom(target.current.scale*1.2)
   else if(e.code==='Minus')zoom(target.current.scale/1.2)
   else if(e.code==='KeyF')goCore()
   else if(/^Digit[1-6]$/.test(e.code))selectKind(quick[Number(e.code[5])-1])
  }
  const up=(e:KeyboardEvent)=>keyHeld.current.delete(e.code),blur=()=>keyHeld.current.clear()
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
  return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)}
 },[modal,rev,showTree,film,title])
 const state=world.current,b=state.buildings.get(overlay.current.selected)
 const hasCore=[...state.machines.values()].some(item=>item.kind==='core')
 const active=state.contracts.filter(c=>!c.claimed)
 const cursor=overlay.current.cursor,terrain=cursor?state.terrain.cell(cursor.x,cursor.y):null
 const patch=terrain?.chunk.owners[terrain.index]
 const cellStock=terrain?state.terrain.available(terrain.chunk,terrain.index):0
 const deposit=patch?ores[patch.type]:undefined
 const hovered=cursor&&state.getAt(cursor.x,cursor.y)
 const showOreTip=!(hovered&&hovered.kind==='drill'&&hovered.fault===EXHAUSTED_ORE)
 const tip=cursor&&patch&&showOreTip&&!gesture.current&&!overlay.current.ghost?{
  x:Math.min(viewport.current.width-160,Math.max(8,viewport.current.width/2+(cursor.x+1.16-camera.current.x)*TILE*camera.current.scale)),
  y:Math.min(viewport.current.height-145,Math.max(72,viewport.current.height/2+(cursor.y-.2-camera.current.y)*TILE*camera.current.scale))
 }:null
 const stored=[...state.inventory].reduce((sum,[,count])=>sum+count,0)
 const bank=state.sandbox?'∞':num(state.credit)
 const assign=(c:Contract)=>{
  if(b?.kind==='terminal'){b.contract=c.id;save();notice('Контракт назначен')}
  else{chosenContract.current=c.id;selectKind('terminal');notice('Терминал для числа '+c.value)}
 }
 const claim=(c:Contract)=>{
  const before=new Set(state.discoveries.map(concept=>concept.id))
  if(!state.claim(c.id))return
  const discovery=state.discoveries.find(concept=>!before.has(concept.id))
  const core=[...state.machines.values()].find(b=>b.kind==='core')
  for(const b of state.machines.values())if(b.kind==='terminal'&&b.contract===c.id)effect('reward',b)
  if(core&&discovery)effect('upgrade',core)
  if(discovery)setFilm(discovery)
  sound(discovery?'unlock':'reward')
  save();notice('Контракт выполнен · +'+c.reward+' NF')
 }
 const reset=()=>{
  const value=seed.trim()
  const key=value?[...value].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,0):280614
  setWorld(fresh(key,state.sandbox))
 }
 return <div className="app">
  <header className="top">
   <button type="button" className="brand" onClick={()=>setTitle(true)} aria-label="Главное меню"><div className="brand-logo"><Hexagon size={24}/><Aperture size={15}/></div><div><strong>NUMFLOW<span>.</span></strong><small>ПРОМЫШЛЕННАЯ МАТЕМАТИКА</small></div></button>
   <div className="metrics"><div><Coins size={15}/><span>Баланс</span><strong>{bank} <small>NF</small></strong></div><div><Route size={16}/><span>Конвейеры</span><strong>{num(state.belts.size)}</strong></div><div><Activity size={16}/><span>Поставки</span><strong>{num(state.received)}</strong></div></div>
   <div className="right-tools">
    <Icon label={math?'Промышленный режим (M)':'Математический режим (M)'} onClick={flipMath} active={math}><Focus size={17}/></Icon>
    <Icon label="Карта открытий (T)" onClick={()=>setShowTree(true)}><Sparkles size={16}/></Icon>
    <button className="mode" onClick={swapMode}>{state.sandbox?<Compass size={15}/>:<FlaskConical size={15}/>}<span>{state.sandbox?'Производство':'Песочница'}</span></button>
    <Icon label={muted?'Включить звук':'Выключить звук'} onClick={()=>{localStorage.setItem('numflow.cell.v3.mute',muted?'0':'1');setMuted(!muted);audioEnabled.current=muted;usedAudio.current=true;setupAudio(muted?.28:0,true)}}>{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</Icon>
    <Icon label="Управление" onClick={()=>setModal('help')}><CircleHelp size={17}/></Icon>
    <Icon label="Настройки" onClick={()=>setModal('settings')}><Settings2 size={17}/></Icon>
   </div>
  </header>
  <div className="body">
   <main className="stage" ref={stage}>
    <canvas className="factory-canvas" ref={canvas} aria-label="Клеточное поле фабрики" onContextMenu={e=>e.preventDefault()} onMouseDown={onMouseDown} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={e=>onUp(e,true)} onPointerLeave={()=>{if(!gesture.current){overlay.current.cursor=null;overlay.current.ghost=null}}}/>
    {tip&&deposit&&patch&&<div className="deposit-tip" style={{left:tip.x,top:tip.y,'--ore-ink':deposit.color} as React.CSSProperties}>
     <b>{deposit.name}</b><span>{num(depositStock(state,patch))} в залежи</span><small>{cellStock?num(cellStock)+' в клетке':'Клетка выработана'}</small>
    </div>}
    <div className="board-head">
     <div className="sector"><div className="overline"><Compass size={13}/> {math?'МАТЕМАТИЧЕСКИЙ РЕЖИМ':state.sandbox?'СВОБОДНЫЙ РЕЖИМ':'ПРОИЗВОДСТВО'}</div><h1>{state.sandbox?'Лаборатория':Math.abs(camera.current.x)<42&&Math.abs(camera.current.y)<35?'Сектор Ноль':'Сектор '+Math.floor(camera.current.x/32)+' / '+Math.floor(camera.current.y/32)}</h1></div>
     <div className="board-actions"><div className={'running '+(paused?'paused':'')}><i/>{paused?'Симуляция на паузе':'Симуляция запущена'}</div><div className="speed"><Icon label={paused?'Продолжить (P)':'Пауза (P)'} onClick={()=>{pause.current=!pause.current;setPaused(pause.current)}}>{paused?<Play size={15}/>:<Pause size={15}/>}</Icon><button type="button" aria-label="Скорость симуляции" onClick={()=>{speed.current=rate>=4?1:rate*2;setRate(speed.current)}}>{rate}×<ChevronDown size={11}/></button></div>{!sidebar&&<Icon label="Открыть панель" onClick={()=>setSidebar(true)}><PanelRightOpen size={17}/></Icon>}</div>
    </div>
    {brush&&<div className="build-hint"><b>{ores[depositForm.ore].name}</b><span>ЛКМ — разместить залежь</span><kbd>Esc</kbd></div>}
    {selectedTool&&<div className="build-hint"><b>{catalog[selectedTool].name}</b><span>{beltTool(selectedTool)?'ЛКМ — проложить · ПКМ — отменить':'Щелчок для установки'}</span><kbd>R {directions[heading]}</kbd><kbd>Esc</kbd></div>}
    {library&&<div className="catalog">
     <div className="catalog-head"><b>Оборудование</b><Icon label="Закрыть оборудование" onClick={()=>setLibrary(null)}><X size={16}/></Icon></div>
     <div className="catalog-tabs">{(Object.keys(groups) as Group[]).map(g=><button key={g} className={library===g?'active':''} onClick={()=>setLibrary(g)}>{groups[g]}</button>)}</div>
     <div className="catalog-list">{(Object.entries(catalog) as [Kind,typeof catalog[Kind]][]).filter(([,s])=>s.group===library).map(([k,s])=><button key={k} className={library} onPointerEnter={()=>setHoverTool(k)} onPointerLeave={()=>setHoverTool(null)} onFocus={()=>setHoverTool(k)} onBlur={()=>setHoverTool(null)} onClick={()=>selectKind(k)} title={s.description}><span className="symbol"><Model kind={k} animated={hoverTool===k}/></span><div><b>{s.name}</b><small>{!state.canBuild(k)?state.requirement(k):state.sandbox?'Свободно':s.cost+' NF'}</small></div></button>)}</div>
    </div>}
    <div className="dock"><Icon label="Курсор / панорамирование" onClick={()=>pickTool(null)} active={!selectedTool}><MousePointer2 size={19}/></Icon><i/>
     {quick.map((k,i)=><button type="button" key={k} data-tool={k} className={'tool '+catalog[k].group+(selectedTool===k?' chosen':'')} onClick={()=>selectKind(k)} aria-label={catalog[k].name+' ('+(i+1)+')'}><span><Model kind={k} animated={selectedTool===k}/></span><b>{catalog[k].name}</b></button>)}<i/>
     {state.sandbox&&<Icon label="Месторождения песочницы" onClick={()=>setModal('resources')}><Pickaxe size={16}/></Icon>}
     <button className="machines" onClick={()=>setLibrary(library?null:'transport')}><Grid2X2 size={18}/><span>Механизмы</span></button>
    </div>
    <footer className="board-foot">
     <div className="coordinates"><Crosshair size={13}/>{(cursor?.x??Math.floor(camera.current.x))+' / '+(cursor?.y??Math.floor(camera.current.y))}{deposit&&<><i/> <span style={{color:deposit.color}}>{deposit.name} · {cellStock}</span></>}</div>
     <div className="zoom"><Icon label="Уменьшить" onClick={()=>zoom(target.current.scale/1.22)}><Minus size={16}/></Icon><button title="Масштаб 100%" onClick={()=>zoom(1)}>{Math.round(target.current.scale*100)}%</button><Icon label="Увеличить" onClick={()=>zoom(target.current.scale*1.22)}><Plus size={16}/></Icon><i/><Icon label={hasCore?'Вернуться к ядру (F)':'Вернуться к старту (F)'} onClick={goCore}><Maximize size={15}/></Icon></div>
    </footer>
   </main>
   {sidebar&&<aside>
    <div className="sidebar-head"><span className="sidebar-icon"><Target size={22}/></span><div><h2>{panel==='object'?'Инспектор':panel==='stock'?'Инвентарь':'Заказы'}</h2><p>{panel==='orders'?(active.length+' активных'):panel==='stock'?stored+' возвращено':'Параметры объекта'}</p></div><Icon label="Свернуть панель" onClick={()=>setSidebar(false)}><PanelRightClose size={18}/></Icon></div>
    <div className="tabs"><button className={panel==='orders'?'active':''} onClick={()=>setPanel('orders')}>Заказы</button><button className={panel==='object'?'active':''} onClick={()=>setPanel('object')}>Объект</button><button className={panel==='stock'?'active':''} onClick={()=>setPanel('stock')}>Инвентарь</button></div>
    <div className="sidebar-content">
     {panel==='orders'&&active.map((c,i)=><Order key={c.id} c={c} active={i===0} onAssign={()=>assign(c)} onClaim={()=>claim(c)}/>)}
     {panel==='object'&&(b?inspect(b):<div className="info"><MousePointer2 size={19}/><p>Выбери объект на поле, чтобы открыть его параметры.</p></div>)}
     {panel==='stock'&&<div className="info"><h3>Возвращённые пакеты</h3><p>Здесь хранятся пакеты из разобранных построек и пакеты, которым не хватило места при переходе на однополосные ленты.</p>{[...state.inventory].map(([n,count])=><div className="data-row" key={n}><strong>{numberLabel(n)}</strong><span>× {count}</span></div>)}</div>}
    </div>
    <footer className="sidebar-foot"><button className="core-link" onClick={goCore}><Aperture size={20}/><span><b>{hasCore?'Математическое ядро':'Прогресс фабрики'}</b><small>Открытий {state.discoveries.length} · контрактов {state.completed}</small></span><ArrowRight size={15}/></button><div className="autosave"><i/> Автосохранение <button aria-label="Сохранить сейчас" onClick={()=>{save();notice('Сохранено')}}><Save size={15}/></button></div></footer>
   </aside>}
  </div>
  {title&&<TitleScreen onContinue={closeTitle} onNew={()=>{closeTitle();setModal('reset')}} onSandbox={()=>openMode(true)} onSettings={()=>{closeTitle();setModal('settings')}}/>}
  {showTree&&<DiscoveryMap world={state} onClose={()=>setShowTree(false)} onReplay={setFilm}/>}
  {film&&<DiscoveryFilm concept={film} onClose={()=>setFilm(null)}/>}
  {legacy&&legacyNotice&&<div className="legacy"><span>Резервные копии прежних сохранений доступны в настройках.</span><Icon label="Скрыть уведомление" onClick={()=>{setLegacyNotice(false);localStorage.setItem('numflow.cell.v4.legacySeen','1')}}><X size={16}/></Icon></div>}
  {toast&&<div className="toast" role="status">{toast}</div>}
  <input type="file" accept=".json,application/json" hidden ref={upload} onChange={async e=>{
   const f=e.currentTarget.files?.[0]
   if(f)try{const next=decode(await f.text());save();setWorld(next);notice('Мир загружен')}catch{notice('Требуется сохранение NUMFLOW 2.0')}
  }}/>
  {modal&&<div className="modal-back" onPointerDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><section className="modal" role="dialog" aria-modal="true" aria-label={labels[modal]}>
   <header><span className="sidebar-icon">{modal==='help'?<CircleHelp size={20}/>:<Settings2 size={20}/>}</span><h2>{labels[modal]}</h2><Icon label="Закрыть" onClick={()=>setModal(null)}><X size={17}/></Icon></header>
   {modal==='help'&&<><p>Экстрактор выгружает на переднюю клетку. Подведи ленту прямо к отмеченному входу и веди курсор до корпуса. На выходе проложи ленту от корпуса, по направлению стрелки. Манипулятор тоже может переносить пакеты между лентой и машиной.</p><div className="keys">{[['Конвейер','B'],['Поворот','R'],['Взять инструмент с поля','Q'],['Строительство','ЛКМ'],['Отмена прокладки / удаление области','ПКМ / ПКМ + перетаскивание'],['Быстро строить','Shift + ЛКМ'],['Камера','WASD / перетаскивание'],['Математический режим','M'],['Карта открытий','T'],['Остановить симуляцию','P'],['Завершить строительство','Esc']].map(([a,b])=><div key={a}><span>{a}</span><kbd>{b}</kbd></div>)}</div></>}
   {modal==='settings'&&<>{(Object.keys(soundNames) as (keyof Mix)[]).map(key=><label className="data-row" key={key}>{soundNames[key]} <input aria-label={soundNames[key]} type="range" min={0} max={100} value={Math.round(volumeMix[key]*100)} onChange={e=>setVolumeMix(current=>({...current,[key]:Number(e.target.value)/100}))}/></label>)}<label className="data-row">Сетка <input type="checkbox" checked={pausedGrid} onChange={e=>{setPausedGrid(e.target.checked);overlay.current.grid=e.target.checked}}/></label><div className="modal-actions"><button onClick={()=>download('numflow-2-world.json',encode(state,target.current))}><Download size={16}/> Экспорт мира</button><button onClick={()=>upload.current?.click()}><Upload size={16}/> Импорт мира</button>{legacy&&<button onClick={()=>download('numflow-legacy-backup.json',legacy)}><Download size={16}/> Старые сохранения</button>}<button onClick={()=>setModal('reset')}><Plus size={16}/> Новый мир</button></div></>}
   {modal==='resources'&&state.sandbox&&<>
    <label className="field">Ресурс<select value={depositForm.ore} onChange={e=>setDepositForm(v=>({...v,ore:Number(e.target.value) as CustomPatch['ore']}))}>{([1,2,3,8] as const).map(ore=><option value={ore} key={ore}>{ores[ore].name}</option>)}</select></label>
    <label className="field">Общий запас<input type="number" value={depositForm.total} min={50} max={30000} step={1} onChange={e=>setDepositForm(v=>({...v,total:Number(e.target.value)}))}/></label>
    <label className="field">Радиус<input type="number" value={depositForm.r} min={3} max={8} step={1} onChange={e=>setDepositForm(v=>({...v,r:Number(e.target.value)}))}/></label>
    <label className="data-row">Бесконечные залежи<input type="checkbox" checked={state.terrain.unlimited} onChange={e=>{state.setUnlimited(e.target.checked);save();update()}}/></label>
    <div className="modal-actions"><button onClick={()=>{pickTool(null);setBrush(true);setModal(null)}} disabled={!Number.isInteger(depositForm.total)||depositForm.total<50||depositForm.total>30000||!Number.isInteger(depositForm.r)||depositForm.r<3||depositForm.r>8}><Pickaxe size={15}/> Выбрать место</button></div>
   </>}
   {modal==='reset'&&<><p>Новый мир заменит сохранение выбранного режима. Текущий мир можно экспортировать перед заменой.</p><label className="field">Seed мира<input value={seed} onChange={e=>setSeed(e.target.value)} placeholder="280614"/></label><div className="modal-actions"><button onClick={()=>download('numflow-2-world.json',encode(state,target.current))}><Download size={16}/> Экспорт</button><button className="primary" onClick={reset}><Plus size={16}/> Создать мир</button></div></>}
  </section></div>}
 </div>

 function inspect(item:Building){
  const spec=catalog[item.kind],count=item.tracks.reduce((n,q)=>n+q.length,0),c=state.contracts.find(order=>order.id===item.contract)
  const incoming=item.inputs.map(q=>q.map(numberLabel).join(' · '))
  const control=item.kind!=='terminal'&&item.kind!=='core'&&item.kind!=='store'&&spec.group==='production'
  return <section className="inspect">
   <div className="inspect-title"><span className={'symbol '+spec.group}>{spec.symbol}</span><div><h3>{spec.name}</h3><span>{item.x} / {item.y} · направление {directions[item.dir]}</span></div></div><p>{spec.description}</p>
   {item.kind!=='core'&&<button className="order-action" onClick={()=>{item.off=!item.off;save();update()}}>{item.off?<Play size={15}/>:<Pause size={15}/>} {item.off?'Включить':'Остановить'}</button>}
   {belts.has(item.kind)&&<><div className="data-row">На ленте<b>{count}</b></div><div className="data-row">Заполнение<b>{item.tracks.map(track=>track.length).join(' · ')}</b></div><div className="data-row">Прошло пакетов<b>{num(item.handled)}</b></div></>}
   {item.kind==='split'&&<label className="field">Приоритет выхода<select value={item.priority} onChange={e=>{item.priority=Number(e.target.value) as Building['priority'];save();update()}}><option value="-1">Равномерно</option><option value="0">A</option><option value="1">B</option></select></label>}
   {(item.kind==='filterArm'||item.kind==='split')&&<label className="field">{item.kind==='split'?'Фильтр в выход A':'Пропускать число'}<input aria-label="Фильтр" type="number" step="any" value={item.filter??''} onChange={e=>{item.filter=e.target.value===''?null:Number(e.target.value);save();update()}}/></label>}
   {arms.has(item.kind)&&<div className="data-row">В захвате<b>{item.held===null?'—':numberLabel(item.held)}</b></div>}
   {item.kind==='drill'&&<div className="data-row">Запас под корпусом<b>{state.terrain.unlimited&&localStock(state,item)>0?'∞':num(localStock(state,item))}</b></div>}
   {item.kind==='terminal'&&<>
    <label className="field">Контракт<select aria-label="Контракт" value={item.contract} onChange={e=>{item.contract=Number(e.target.value);save();update()}}><option value="0">Не назначен</option>{state.contracts.map(order=><option key={order.id} value={order.id}>{order.value} · {order.goal}{order.claimed?' · закрыт':''}</option>)}</select></label>
    <div className="data-row">Требуемое число<b>{c?.value??'—'}</b></div><div className="data-row">Прогресс<b>{c?c.done+' / '+c.goal:'—'}</b></div><div className="data-row">Скорость<b>{num(item.times.length/5)} пак./с</b></div><div className="data-row">Состояние<b>{!c?'Ожидает':c.mode!=='continuous'&&c.done>=c.goal?'Завершён':'Принимает'}</b></div>
   </>}
   {item.kind==='core'&&<><div className="data-row">Уровень<b>{state.level}</b></div><div className="data-row">Выполнено контрактов<b>{state.completed}</b></div>{state.level>=2&&<div className="data-row">Контракты по темпу<b>{state.contracts.filter(c=>c.mode==='rate'&&c.claimed).length}</b></div>}</>}
   {control&&<label className="field">Остановить после заказа<select value={item.control??0} aria-label="Остановка по контракту" onChange={e=>{item.control=Number(e.target.value)||undefined;save();update()}}><option value="0">Без условия</option>{state.contracts.map(order=><option key={order.id} value={order.id}>{order.value} · {order.goal}{order.claimed?' · закрыт':''}</option>)}</select></label>}
   {formulaOf(item)&&<div className="object-formula">{formulaOf(item)}</div>}
   {item.kind==='add'&&<p>Подведи ленты к подсвеченным входам A и B. Сумматор выдаёт результат на ленту перед выходной стрелкой. На этих же клетках можно поставить манипуляторы.</p>}
   {!!incoming.length&&item.kind!=='terminal'&&incoming.map((q,i)=><div className="data-row" key={i}>Вход {String.fromCharCode(65+i)}<b>{q||'—'}</b></div>)}
   {!!item.output.length&&<div className="data-row">Выход<b>{item.output.map(numberLabel).join(' · ')}</b></div>}
   {item.kind==='store'&&<><div className="data-row">Хранилище<b>{item.stock.length} / 64</b></div>{[...state.inventory].slice(0,10).map(([n,qty])=><button key={n} className="order-action" onClick={()=>{if(state.withdraw(n,item)){save();update()}}}><ArrowDownToLine size={14}/> Загрузить {numberLabel(n)} · ×{qty}</button>)}</>}
   {framed(item.kind)&&<button className="order-action" disabled={item.size===7} onClick={()=>{if(state.expand(item)){save();update()}else notice('Освободи площадку 7 × 7 и проверь баланс')}}><Maximize size={14}/>{item.size===7?'Установка 7 × 7':'Расширить до 7 × 7'+(state.sandbox?'':' · 60 NF')}</button>}
   {item.fault&&<div className="warning">{item.fault}</div>}
  </section>
 }
}

createRoot(document.getElementById('root')!).render(<App/>)
