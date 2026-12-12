import {catalog} from './catalog'
import type {Contract,Kind} from './types'

export const concepts=[
 {id:'unit',title:'Натуральные числа',symbol:'1',requires:[],contract:0,kinds:['drill','store','belt','arm','terminal','split','sensor','tunnelIn','tunnelOut','longArm','filterArm'],form:'unit'},
 {id:'addition',title:'Сложение',symbol:'+',requires:['unit'],contract:0,kinds:['add'],form:'add'},
 {id:'multiply',title:'Умножение',symbol:'×',requires:['addition'],contract:1,kinds:['mul','fastBelt','fastArm','core'],form:'mul'},
 {id:'signed',title:'Разности',symbol:'−',requires:['addition'],contract:2,kinds:['sub'],form:'sub'},
 {id:'division',title:'Деление',symbol:'÷',requires:['multiply'],contract:4,kinds:['div','mod'],form:'div'},
 {id:'power',title:'Степени',symbol:'x²',requires:['multiply'],contract:5,kinds:['pow'],form:'pow'},
 {id:'root',title:'Корни',symbol:'√',requires:['power'],contract:6,kinds:['root','log'],form:'root'},
 {id:'sequence',title:'Последовательности',symbol:'Fₙ',requires:['addition'],contract:7,kinds:['memory','sequence','fib','ulam','plot'],form:'sequence'},
 {id:'geometry',title:'Координаты и волны',symbol:'∿',requires:['root','sequence'],contract:8,kinds:['sin','phyllo','polar','wave','complex','fractal','spectrum'],form:'wave'},
] as const satisfies readonly {id:string;title:string;symbol:string;requires:readonly string[];contract:number;kinds:readonly Kind[];form:string}[]
export type Concept=(typeof concepts)[number]
export type ConceptId=Concept['id']
export const conceptFor=(kind:Kind)=>concepts.find(c=>(c.kinds as readonly Kind[]).includes(kind))
export const contractClaimed=(orders:readonly Contract[],id:number)=>!!orders.find(order=>order.id===id&&order.claimed)
export function openConcept(concept:Concept,orders:readonly Contract[]):boolean{
 return (concept.contract===0||contractClaimed(orders,concept.contract))&&
  concept.requires.every(id=>openConcept(concepts.find(c=>c.id===id)!,orders))
}
export function unlocked(kind:Kind,orders:readonly Contract[],sandbox:boolean,legacyLevel:number|null){
 if(sandbox)return true
 if(legacyLevel!==null)return kind==='core'?legacyLevel>=2:catalog[kind].depth<legacyLevel
 const concept=conceptFor(kind)
 return !!concept&&openConcept(concept,orders)
}
