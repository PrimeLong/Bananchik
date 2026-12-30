import test from 'node:test'
import assert from 'node:assert/strict'
import {create,act} from '../src/match.ts'
import {publicState} from '../src/validate.ts'
import {decide} from '../src/bot.ts'
import {cards} from '../src/cards.ts'
import type {Action} from '../src/types.ts'
const config={color:0,minutes:0,points:0,level:3,frequency:0,disabled:[],wins:1}
test('bot finishes a match by mate from standard setup',()=>{
let m=create(config)
for(const s of [0,1] as const)m=act(m,s,{type:'ready'})
for(const [id,x,y] of [['0p5',5,5],['1p4',4,3],['0p6',6,4]] as const)m=act(m,m.pos.turn,{type:'move',id,x,y})
const a=decide(publicState(m,1),1,[])!
m=act(m,1,a)
assert.equal(m.phase,'over')
assert.equal(m.winner,1)
})
test('every card in bot hand, every level, full information stays private',()=>{
for(let level=1;level<=5;level++)for(let i=0;i<cards.length;i++){
let m=create({...config,level})
m.players[0].hand=[i];m.players[1].hand=[27]
const view=publicState(m,0)
assert.deepEqual(view.players[1].hand,[-1])
const a=decide(view,0,[])!
assert.ok(a)
act(m,0,a)
}
})
