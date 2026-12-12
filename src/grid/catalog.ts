import {type Building,type Direction,type Group,type Kind,type Point} from './types'
export type Spec={name:string;symbol:string;group:Group;w:number;h:number;cost:number;depth:number;description:string}
const spec=(name:string,symbol:string,group:Group,w:number,h:number,cost:number,depth:number,description:string):Spec=>({name,symbol,group,w,h,cost,depth,description})
export const catalog:Record<Kind,Spec>={
 belt:spec('Конвейер','⇢','transport',1,1,1,0,'Один центральный поток. Соединяется только с соседними секциями.'),
 fastBelt:spec('Скоростная лента','»','transport',1,1,3,1,'Быстрее перемещает пакеты по центральной ленте.'),
 tunnelIn:spec('Вход тоннеля','⇣','transport',1,1,14,0,'Передаёт пакеты по подземной трассе к соосному выходу на расстоянии до 8 клеток.'),
 tunnelOut:spec('Выход тоннеля','⇡','transport',1,1,14,0,'Выводит пакеты тоннеля на соседний конвейер.'),
 split:spec('Разделитель','⑂','transport',1,2,24,0,'Можно поставить поверх ленты. Направляет пакеты на свободный выход с учётом приоритета и фильтра.'),
 sensor:spec('Счётчик ленты','#','transport',1,1,10,0,'Участок с измерением заполненности и числа прошедших пакетов.'),
 arm:spec('Манипулятор','⤴','handling',1,1,8,0,'Захватывает пакет сзади и выгружает впереди.'),
 fastArm:spec('Быстрый захват','↠','handling',1,1,16,1,'Ускоренный захват с тем же вылетом в одну клетку.'),
 longArm:spec('Дальний захват','⟼','handling',1,1,14,0,'Захватывает и выгружает через две клетки.'),
 filterArm:spec('Захват с фильтром','⌁','handling',1,1,16,0,'Перемещает только заданное число.'),
 store:spec('Хранилище','▤','handling',2,2,28,0,'Хранит до 64 пакетов. Вход и выход доступны со всех сторон.'),
 drill:spec('Экстрактор','⊙','production',3,3,42,0,'Добывает число из клеток под корпусом и выгружает на переднюю ленту.'),
 add:spec('Сумматор','+','production',3,3,36,0,'Два входа A и B. Выход A + B.'),
 sub:spec('Вычитатель','−','production',3,3,36,0,'Два входа A и B. Выход A − B.'),
 mul:spec('Умножитель','×','production',3,3,48,1,'Два входа A и B. Выход A × B.'),
 div:spec('Делитель','÷','production',3,3,50,1,'Два входа A и B. Выход A ÷ B.'),
 pow:spec('Степень','xʸ','production',3,3,65,2,'Возводит A в степень B.'),
 root:spec('Корень','√','production',3,3,55,2,'Извлекает квадратный корень из A.'),
 mod:spec('Остаток','%','production',3,3,44,1,'Вычисляет остаток от деления A на B.'),
 log:spec('Логарифм','ln','production',3,3,55,2,'Вычисляет натуральный логарифм A.'),
 sin:spec('Синус','∿','production',3,3,56,2,'Вычисляет синус угла A в радианах.'),
 memory:spec('Память','▣','production',3,3,38,0,'Передаёт число дальше и держит последнее значение на дисплее.'),
 sequence:spec('Рекурсия','Fₙ','production',3,3,68,1,'Каждый входной пакет запускает следующий шаг Фибоначчи.'),
 terminal:spec('Терминал поставок','⇥','production',3,3,45,0,'Принимает только числа назначенного контракта.'),
 core:spec('Математическое ядро','◇','production',5,5,0,9,'Архитектурный центр. Развивается от глобальных поставок.'),
 plot:spec('Панорама ряда','⌁','instruments',5,5,65,0,'Строит ряд реально поступивших чисел. Пакеты сохраняются на выходе.'),
 phyllo:spec('Филлотаксис','✽','instruments',5,5,76,1,'Каждый натуральный индекс n добавляет точку золотой спирали и проходит дальше.'),
 polar:spec('Полярная камера','◎','instruments',5,5,72,1,'Значение задаёт радиус, номер отсчёта — угол.'),
 fib:spec('Спираль Фибоначчи','↻','instruments',5,5,100,1,'Строит квадраты и дуги по входной последовательности Фибоначчи.'),
 ulam:spec('Спираль Улама','ℙ','instruments',5,5,94,1,'Размечает фактически полученные простые числа на спирали Улама.'),
 wave:spec('Фигуры Лиссажу','∞','instruments',5,5,94,2,'Строит кривую по парам X и Y с отдельных входов.'),
 complex:spec('Комплексный атлас','ℂ','instruments',5,5,94,2,'Размещает пары Re и Im на комплексной плоскости.'),
 fractal:spec('Реактор Жюлиа','ℱ','instruments',5,5,118,2,'Два потока задают реальную и мнимую части параметра Жюлиа.'),
 spectrum:spec('Спектр Фурье','∑','instruments',5,5,100,2,'Рассчитывает спектр последних 64 поступивших чисел.')
}
export const arms=new Set<Kind>(['arm','fastArm','longArm','filterArm'])
export const belts=new Set<Kind>(['belt','fastBelt','sensor','tunnelIn','tunnelOut','split'])
export const editableBelt=(kind:Kind)=>kind==='belt'||kind==='fastBelt'||kind==='sensor'
export const replacesBelt=(kind:Kind,old:Kind)=>editableBelt(old)&&kind!==old&&(kind==='fastBelt'||kind==='sensor'||kind==='split'||kind==='tunnelIn'||kind==='tunnelOut')
export const automaticOutput=(kind:Kind)=>kind==='drill'||!belts.has(kind)&&!arms.has(kind)&&!['core','store','terminal'].includes(kind)
export const framed=(kind:Kind)=>catalog[kind].group==='instruments'
export const binary=(kind:Kind)=>['add','sub','mul','div','mod','pow','wave','complex','fractal'].includes(kind)
export const inputCount=(kind:Kind)=>binary(kind)?2:kind==='drill'||kind==='core'||belts.has(kind)||arms.has(kind)?0:1
export const sizeOf=(kind:Kind,dir:Direction,size=0)=> {
 const w=size||catalog[kind].w,h=size||catalog[kind].h
 return dir%2?{w:h,h:w}:{w,h}
}
export function localTile(b:Building,x:number,y:number):Point{
 const w=b.size||catalog[b.kind].w,h=b.size||catalog[b.kind].h
 switch(b.dir){
  case 1:return {x:b.x+h-1-y,y:b.y+x}
  case 2:return {x:b.x+w-1-x,y:b.y+h-1-y}
  case 3:return {x:b.x+y,y:b.y+w-1-x}
  default:return {x:b.x+x,y:b.y+y}
 }
}
export function inlets(b:Building):Point[]{
 const n=inputCount(b.kind),h=b.size||catalog[b.kind].h
 return n===2?[localTile(b,0,0),localTile(b,0,h-1)]:n===1?[localTile(b,0,Math.floor(h/2))]:[]
}
export function outlet(b:Building):Point{
 const d=catalog[b.kind]
 return localTile(b,(b.size||d.w)-1,Math.floor((b.size||d.h)/2))
}
