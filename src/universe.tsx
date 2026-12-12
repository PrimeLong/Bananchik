import {useEffect,useRef} from 'react'
import {ArrowUpRight,Compass,FlaskConical,Play,Plus,Settings2,X} from 'lucide-react'
import {catalog} from './grid/catalog'
import {concepts,type Concept,type ConceptId} from './grid/discoveries'
import {discoveryPaint,filmLength,orbitalPaint} from './grid/math-motion'
import {numberLabel} from './grid/types'
import type {World} from './grid/world'

const placement:Record<ConceptId,[number,number]>={unit:[10,46],addition:[24,46],multiply:[44,24],signed:[44,75],division:[64,15],power:[62,45],root:[77,45],sequence:[65,80],geometry:[91,65]}
function Art({concept}:{concept?:Concept}){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const node=ref.current!,c=node.getContext('2d')
  if(!c)return
  let id=0,origin:number|undefined
  function paint(now:number){
   origin??=now
   const elapsed=(now-origin)/1000,dpr=Math.min(devicePixelRatio||1,2),w=node.clientWidth,h=node.clientHeight
   const a=Math.round(w*dpr),b=Math.round(h*dpr)
   if(node.width!==a||node.height!==b){node.width=a;node.height=b}
   c!.setTransform(dpr,0,0,dpr,0,0);c!.clearRect(0,0,w,h)
   if(concept)discoveryPaint(c!,concept.form,w,h,Math.min(elapsed,filmLength))
   else orbitalPaint(c!,w,h,elapsed)
   if(!concept||elapsed<filmLength)id=requestAnimationFrame(paint)
  }
  id=requestAnimationFrame(paint)
  return ()=>cancelAnimationFrame(id)
 },[concept])
 return <canvas className="universe-art" ref={ref} aria-hidden="true"/>
}
export function TitleScreen({onContinue,onNew,onSandbox,onSettings}:{onContinue:()=>void;onNew:()=>void;onSandbox:()=>void;onSettings:()=>void}){
 return <section className="title-screen" role="dialog" aria-modal="true" aria-label="Главное меню">
  <Art/>
  <div className="title-content">
   <p>THE UNIVERSE OF MATHEMATICS</p>
   <h1>NUMFLOW<span>.</span></h1>
   <nav aria-label="Главное меню">
    <button className="title-primary" onClick={onContinue}><Play size={17}/> Продолжить <ArrowUpRight size={15}/></button>
    <button onClick={onNew}><Plus size={17}/> Новый мир</button>
    <button onClick={onSandbox}><FlaskConical size={17}/> Песочница</button>
    <button onClick={onSettings}><Settings2 size={17}/> Настройки</button>
   </nav>
  </div>
 </section>
}
export function DiscoveryMap({world,onClose,onReplay}:{world:World;onClose:()=>void;onReplay:(c:Concept)=>void}){
 return <div className="modal-back" onPointerDown={e=>{if(e.target===e.currentTarget)onClose()}}>
  <section className="modal universe-map" role="dialog" aria-modal="true" aria-label="Карта открытий">
   <header><Compass size={19}/><h2>Карта открытий</h2><button aria-label="Закрыть карту открытий" className="icon" onClick={onClose}><X size={17}/></button></header>
   <div className="constellation">
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
     {concepts.flatMap(node=>node.requires.map(prereq=>{
      const [x,y]=placement[prereq],[xx,yy]=placement[node.id]
      return <path key={prereq+node.id} className={world.isDiscovered(node)?'lit':''} d={'M '+x+' '+y+' C '+((x+xx)/2)+' '+y+' '+((x+xx)/2)+' '+yy+' '+xx+' '+yy}/>
     }))}
    </svg>
    {concepts.map(node=>{
     const [x,y]=placement[node.id],open=world.isDiscovered(node)
     const requirement=world.contracts.find(c=>c.id===node.contract)
     return <button className={'constellation-node '+(open?'unlocked':'')} key={node.id} style={{left:x+'%',top:y+'%'}}
      aria-label={open?'Смотреть: '+node.title:node.title+' закрыто'} title={open?'Посмотреть открытие':requirement?'Поставка '+numberLabel(requirement.value):'Завершите связанные открытия'}
      disabled={!open} onClick={()=>onReplay(node)}><span>{node.symbol}</span><b>{node.title}</b></button>
    })}
   </div>
  </section>
 </div>
}
export function DiscoveryFilm({concept,onClose}:{concept:Concept;onClose:()=>void}){
 const kinds=concept.kinds.filter(kind=>catalog[kind].group==='production'&&kind!=='core')
 return <div className="modal-back discovery-dim">
  <section className="discovery-film" role="dialog" aria-modal="true" aria-label={'Открытие: '+concept.title}>
   <header><div><p>МАТЕМАТИЧЕСКОЕ ОТКРЫТИЕ</p><h2>{concept.title}</h2></div><button className="icon" onClick={onClose} aria-label="Пропустить открытие"><X size={18}/></button></header>
   <div className="film-stage"><Art concept={concept}/></div>
   <footer><span>{kinds.map(k=>catalog[k].name).join(' · ')}</span><button onClick={onClose}>К фабрике <ArrowUpRight size={14}/></button></footer>
  </section>
 </div>
}
