import {after,before,test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

let server,World,startWorld,lay,run,tickWorld,localStock,network,beltPoint,packetPosition,decode,encode,move,turn
const base={x:1,y:.3,scale:1}
before(async()=>{
 server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 const [world,layout,machines,logistics,save,types]=await Promise.all(
  ['world','layout','machines','logistics','save','types'].map(name=>server.ssrLoadModule('/src/grid/'+name+'.ts')))
 ;({World}=world);({startWorld,lay,run}=layout);({tickWorld,localStock}=machines)
 ;({network,beltPoint,packetPosition}=logistics);({decode,encode}=save);({move,turn}=types)
})
after(()=>server?.close())
const tick=(w,n)=>{for(let i=0;i<n;i++)tickWorld(w)}
const place=(w,kind,x,y,dir=0)=>{const b=w.place(kind,x,y,dir);assert.ok(b,`${kind} ${x}:${y}`);return b}
const packets=(b,slot=0)=>b.tracks[slot].map(p=>p.n)
const addPacket=(w,b,n,p=.1,slot=0,entry=b.dir)=>b.tracks[slot].push({id:w.nextPacket++,n,p,prev:p,entry})
const all=(w)=>[...w.buildings.values()].flatMap(b=>[
 ...b.inputs.flat(),...b.output,...b.stock,...b.tracks.flat().map(p=>p.n),...b.transit.map(p=>p.n),...(b.held===null?[]:[b.held])
])
test('footprints block overlapping construction, rotate in x/y, dismantle only the occupied tiles',()=>{
 const w=new World(22,true)
 const sum=place(w,'add',5,5)
 assert.equal(w.getAt(7,7),sum)
 assert.equal(w.place('belt',5,7,0),undefined)
 assert.equal(w.place('div',7,7,1),undefined)
 const belt=place(w,'belt',8,6)
 assert.equal(w.rotate(sum),true)
 assert.equal(sum.dir,1)
 sum.inputs[0].push(41);sum.output.push(42)
 assert.equal(w.remove(6,6),true)
 assert.equal(w.getAt(8,6),belt)
 assert.deepEqual([...w.inventory],[[41,1],[42,1]])
 const store=place(w,'store',5,5)
 assert.equal(w.withdraw(42,store),true)
 assert.deepEqual(store.stock,[42])
})
test('a single central track preserves ID, spacing and visible continuity through all corners',()=>{
 for(const right of [0,1,2,3])for(const side of [1,3]){
  const w=new World(24,true),entry=turn(right,side)
  const corner=place(w,'belt',0,0,right),first=move(corner,turn(entry,2)),last=move(corner,right)
  const input=place(w,'belt',first.x,first.y,entry),out=place(w,'belt',last.x,last.y,right)
  addPacket(w,input,2,.82);addPacket(w,input,22,.25)
  const nw=network(w)
  assert.equal(nw.byTile.get('0:0').entry,entry)
  const a=beltPoint(entry,entry,1),b=beltPoint(entry,right,0)
  assert.ok(Math.hypot(first.x+a.x-b.x,first.y+a.y-b.y)<1e-8)
  let before
  for(let i=0;i<90;i++){
   tick(w,1)
   for(const alpha of [0,.33,.66,1]){
    const pos=id=>{
     for(const line of nw.lines){
      const p=line.b.tracks[0].find(p=>p.id===id)
      if(p)return packetPosition(line,p,alpha)
     }
     assert.fail('Packet disappeared')
    }
    const p=pos(1),q=pos(2)
    if(before)assert.ok(Math.hypot(p.x-before.x,p.y-before.y)<.031)
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>.44)
    before=p
   }
  }
  assert.deepEqual(packets(out),[2,22])
  assert.deepEqual(out.tracks[0].map(p=>p.id),[1,2])
 }
})
test('a side input merges into the same track, and filtered split transport conserves packets',()=>{
 const w=new World(24,true)
 place(w,'belt',-1,0)
 const target=place(w,'belt',0,0),side=place(w,'belt',0,-1,1)
 const downstream=place(w,'belt',1,0)
 addPacket(w,target,3,.4);addPacket(w,side,2,.9)
 tick(w,100)
 assert.deepEqual(packets(downstream),[3,2])
 const split=place(w,'split',4,0)
 const up=place(w,'belt',5,0),down=place(w,'belt',5,1)
 split.filter=2
 addPacket(w,split,3,0)
 tick(w,30)
 addPacket(w,split,2,0,1)
 tick(w,60)
 assert.deepEqual(packets(up),[2]);assert.deepEqual(packets(down),[3])
 assert.equal(all(w).length,4)
})
test('physical underground stretch preserves IDs and recovers packets on removal',()=>{
 const w=new World(23,true),portal=place(w,'tunnelIn',0,0),exit=place(w,'tunnelOut',7,0)
 assert.ok(place(w,'store',3,0))
 addPacket(w,portal,7,.95);addPacket(w,portal,8,.38)
 tick(w,24)
 assert.equal(portal.transit.length,2)
 assert.equal(packets(exit).length,0)
 tick(w,125)
 assert.deepEqual(packets(exit),[7,8])
 assert.deepEqual(exit.tracks[0].map(p=>p.id),[1,2])
 addPacket(w,portal,9,.95)
 tick(w,5)
 assert.equal(portal.transit.length,1)
 w.remove(exit.x,exit.y)
 assert.deepEqual([...w.inventory],[[7,1],[8,1],[9,1]])
})
test('two-lane migration retains machines, in-flight cargo, and overflow inventory',()=>{
 const w=new World(280614,true)
 place(w,'store',5,0).stock.push(7)
 place(w,'belt',0,0)
 place(w,'tunnelIn',0,2);place(w,'tunnelOut',7,2)
 const old=JSON.parse(encode(w,base))
 old.v=3
 for(const b of old.buildings){b.lanes=b.tracks.map(()=>[[],[]]);delete b.tracks}
 const oldBelt=old.buildings[1]
 oldBelt.lanes[0]=[[{n:1,p:.92,entry:0},{n:2,p:.7,entry:0}],[{n:3,p:.9,entry:0},{n:4,p:.63,entry:0}]]
 old.buildings[2].transit=[{n:8,lane:0,target:4,progress:4},{n:9,lane:1,target:4,progress:4}]
 old.inventory.push([10,1])
 const migrated=decode(JSON.stringify(old)).world
 assert.equal(migrated.buildings.size,4)
 assert.equal(migrated.getAt(0,0).tracks[0].length,2)
 assert.deepEqual([...all(migrated),...migrated.inventory.keys()].sort((a,b)=>a-b),[1,2,3,4,7,8,9,10])
 assert.deepEqual(all(decode(encode(migrated,base)).world),all(migrated))
})
test('new campaign and sandbox start with deposits and no prebuilt factory',()=>{
 for(const sandbox of [false,true]){
  const w=startWorld(280614,sandbox)
  assert.equal(w.buildings.size,0)
  assert.equal(w.belts.size,0)
  assert.ok(w.terrain.deposit({x:-18,y:-8}))
  assert.ok(w.place('drill',-19,-9,0))
 }
})
test('starter uses two different inputs, finishes order and naturally pauses under backpressure',()=>{
 const w=startWorld(280614,false,true)
 const add=[...w.machines.values()].find(m=>m.kind==='add')
 const terminal=[...w.machines.values()].find(m=>m.kind==='terminal')
 const drills=[...w.machines.values()].filter(m=>m.kind==='drill')
 tick(w,300)
 assert.equal(add.last,3)
 assert.ok(drills.some(m=>m.last===1)&&drills.some(m=>m.last===2))
 tick(w,7400)
 assert.equal(w.received,w.contracts[0].goal)
 assert.equal(terminal.handled,48)
 const progress=drills.map(b=>b.handled),remaining=drills.map(b=>localStock(w,b))
 tick(w,900)
 assert.deepEqual(drills.map(b=>b.handled),progress)
 assert.deepEqual(drills.map(b=>localStock(w,b)),remaining)
 assert.ok(w.claim(1))
 w.contracts[1].value=3
 terminal.contract=w.contracts[1].id
 tick(w,900)
 assert.ok(w.received>48)
 assert.ok(drills.some((b,i)=>b.handled>progress[i]))
})
test('manipulators respect filters, travel distance and full destinations',()=>{
 const w=new World(7,true),from=place(w,'store',0,0),to=place(w,'store',5,0)
 const cap=place(w,'longArm',3,1)
 from.stock.push(10,11)
 to.stock.push(...Array(64).fill(91))
 tick(w,50)
 assert.equal(cap.held,null);assert.deepEqual(from.stock,[10,11])
 to.stock.pop();tick(w,50)
 assert.equal(to.stock.at(-1),10)
 const s=place(w,'store',-5,0),d=place(w,'store',-2,0),arm=place(w,'filterArm',-3,1)
 arm.filter=13;s.stock.push(12,13,14)
 tick(w,50)
 assert.deepEqual(s.stock,[12,14]);assert.deepEqual(d.stock,[13])
})
test('feedback loop transports the same packet without creating resources',()=>{
 const w=new World(55,true)
 const memory=place(w,'memory',0,0)
 place(w,'arm',-1,1);place(w,'arm',3,1)
 lay(w,[...run(4,1,2,1,0),...run(6,1,3,0,1),...run(6,4,8,-1,0),...run(-2,4,4,0,-1)])
 memory.inputs[0].push(7)
 tick(w,2300)
 assert.ok(memory.handled>5)
 assert.deepEqual(all(w),[7])
})
test('a large seeded patch runs 50 drills and exhausts individual tiles',()=>{
 const w=new World(280614,true),drills=[]
 for(let row=0;row<5;row++)for(let col=0;col<10;col++){
  const drill=place(w,'drill',74+col*5,-8+row*4)
  drills.push(drill);place(w,'belt',drill.x+3,drill.y+1)
 }
 assert.equal(drills.length,50)
 const drill=drills[12]
 const dirty=[...w.cells(drill.x,drill.y,3,3)].find(({chunk,index})=>chunk.ore[index]===drill.ore&&chunk.remaining[index]>0)
 dirty.chunk.remaining[dirty.index]=2
 tick(w,350)
 assert.ok(drills.every(b=>b.handled>=3))
 assert.equal(dirty.chunk.remaining[dirty.index],0)
 assert.ok(localStock(w,drill)>0)
 assert.equal(all(w).length,drills.reduce((a,b)=>a+b.handled,0))
 const total=drills.reduce((a,b)=>a+b.handled,0)
 tick(w,400)
 const later=drills.reduce((a,b)=>a+b.handled,0)
 tick(w,200)
 assert.equal(drills.reduce((a,b)=>a+b.handled,0),later)
 assert.ok(later>=total)
})
test('parallel long lines cross chunks, and reload restores every packet, building and deposit',()=>{
 const w=new World(627,true)
 for(let row=0;row<4;row++)lay(w,run(-137,row*4,285,1,0),'fastBelt')
 for(let row=0;row<4;row++)addPacket(w,w.getAt(-137,row*4),row+2)
 tick(w,100)
 const ore=w.terrain.cell(-18,-8)
 w.terrain.mine(-18,-8)
 const data=decode(encode(w,base))
 assert.equal(data.world.buildings.size,w.buildings.size)
 assert.deepEqual(all(data.world),all(w))
 assert.equal(data.world.terrain.cell(-18,-8).chunk.remaining[ore.index],ore.chunk.remaining[ore.index])
 assert.deepEqual(data.camera,base)
 tick(data.world,3000)
 for(let row=0;row<4;row++)assert.deepEqual(packets(data.world.getAt(147,row*4)),[row+2])
 const bad=JSON.parse(encode(w,base));bad.buildings[1].x=bad.buildings[0].x
 assert.throws(()=>decode(JSON.stringify(bad)))
})
test('300 machines and 3,200 active conveyor tiles run the fixed step',()=>{
 const w=new World(34,true)
 for(let row=0;row<32;row++){
  lay(w,run(-50,2*row,100,1,0),'fastBelt')
  for(let col=0;col<100;col+=2){
   const b=w.getAt(-50+col,2*row)
   addPacket(w,b,2,.87);addPacket(w,b,3,.22)
  }
 }
 for(let i=0;i<300;i++)place(w,i%3===0?'add':'store',60+(i%15)*4,Math.floor(i/15)*4)
 const time=performance.now(),total=all(w).length
 tick(w,300)
 console.log('300 ticks, 300 machines, 3,200 belts:',Math.round(performance.now()-time),'ms')
 assert.equal(w.belts.size,3200)
 assert.equal(w.machines.size,300)
 assert.equal(all(w).length,total)
})
test('an arm moves the same packet between belts and can reload while holding it',()=>{
 const w=new World(51,true),from=place(w,'belt',0,0),arm=place(w,'arm',1,0)
 place(w,'belt',2,0)
 addPacket(w,from,51,.5)
 for(let i=0;arm.held===null&&i<50;i++)tick(w,1)
 assert.equal(arm.held,51)
 assert.equal(arm.motion.id,1)
 const restored=decode(encode(w,base)).world
 tick(restored,80)
 const packet=restored.getAt(2,0).tracks[0][0]
 assert.equal(packet.n,51)
 assert.equal(packet.id,1)
 assert.deepEqual(all(restored),[51])
})
test('conveyor preview permits redirection and prevents loops',async()=>{
 const {draft,growStroke}=await server.ssrLoadModule('/src/grid/input.ts')
 const w=new World(280614,true)
 const existing=place(w,'belt',1,0,1)
 const points=[{x:0,y:0}]
 growStroke(points,{x:3,y:0})
 assert.deepEqual(draft(w,'belt',0,points[3],points).valid,[true,true,true,true])
 assert.equal(existing.dir,1)
 growStroke(points,{x:1,y:0})
 assert.deepEqual(points,[{x:0,y:0},{x:1,y:0}])
 growStroke(points,{x:0,y:0})
 assert.deepEqual(points,[{x:0,y:0}])
 const loop=[{x:0,y:0}]
 for(const end of [{x:3,y:0},{x:3,y:2},{x:0,y:2},{x:0,y:0}])growStroke(loop,end)
 assert.deepEqual(loop,[{x:0,y:0}])
})
test('sum accepts A and B through correctly oriented arms from each side of the map',async()=>{
 const {inlets,outlet}=await server.ssrLoadModule('/src/grid/catalog.ts')
 for(const dir of [0,1,2,3]){
  const w=new World(280614,true),sum=place(w,'add',0,0,dir)
  for(const [i,port] of inlets(sum).entries()){
   const loader=move(port,turn(dir,2)),begin=move(loader,turn(dir,2))
   place(w,'arm',loader.x,loader.y,dir)
   const start=place(w,'belt',begin.x,begin.y,dir)
   addPacket(w,start,i===0?2:3,.38,0,dir)
  }
  const loader=move(outlet(sum),dir),end=move(loader,dir)
  place(w,'arm',loader.x,loader.y,dir)
  const sink=place(w,'belt',end.x,end.y,dir)
  tick(w,120)
  assert.equal(sum.last,5)
  assert.equal(sum.handled,1)
  assert.deepEqual(packets(sink),[5])
 }
})
test('new orders unlock real operations and ongoing income consumes matching packets only',()=>{
 const w=new World(280614,false)
 assert.equal(w.canBuild('add'),true)
 assert.equal(w.canBuild('mul'),false)
 assert.equal(w.canBuild('pow'),false)
 const terminal=place(w,'terminal',1,0),source=place(w,'store',-2,0)
 place(w,'arm',0,1)
 source.stock.push(...Array(20).fill(3))
 tick(w,1250)
 assert.equal(terminal.handled,20)
 assert.ok(w.claim(1))
 assert.equal(w.canBuild('mul'),true)
 assert.equal(w.canBuild('pow'),false)
 const order=w.contracts.find(c=>c.mode==='continuous')
 assert.equal(order.value,3)
 terminal.contract=order.id
 w.remove(0,1)
 const arm=place(w,'fastArm',0,1)
 const stock=w.credit
 source.stock.push(999,...Array(48).fill(3))
 tick(w,620)
 assert.equal(source.stock[0],999)
 assert.ok(w.credit>stock)
 assert.equal(arm.held===999,false)
 assert.equal(w.claim(order.id),false)
 const saved=decode(encode(w,base)).world
 assert.equal(saved.canBuild('mul'),true)
 assert.equal(saved.geology,2)
 for(const at of [{x:-18,y:-8},{x:-18,y:8}]){
  const p=saved.terrain.deposit(at),stock=saved.terrain.stock(p)
  assert.ok(stock>=1000&&stock<=2500)
 }
})
test('sandbox paints a finite deposit, preserves it in saves, and can mine it infinitely',()=>{
 const spec={x:1,y:0,r:3,total:327,ore:8}
 const laboratory=new World(640,true)
 const campaign=new World(640,false)
 assert.equal(campaign.plant(spec),false)
 campaign.setUnlimited(true)
 assert.equal(campaign.terrain.unlimited,false)
 assert.equal(laboratory.plant(spec),true)
 const patch=laboratory.terrain.deposit(spec)
 assert.equal(laboratory.terrain.stock(patch),spec.total)
 assert.equal(laboratory.terrain.mine(1,0),4)
 assert.equal(laboratory.terrain.stock(patch),spec.total-1)
 laboratory.setUnlimited(true)
 for(let i=0;i<16;i++)assert.equal(laboratory.terrain.mine(1,0,i),4)
 const restored=decode(encode(laboratory,base)).world
 assert.equal(restored.terrain.unlimited,true)
 restored.setUnlimited(false)
 assert.equal(restored.terrain.stock(restored.terrain.deposit(spec)),326)
})
test('math display keeps exact integer results and marks repeating or irrational decimals approximate',async()=>{
 const {formulaOf}=await server.ssrLoadModule('/src/grid/math-motion.ts')
 const w=new World(8,true)
 const add=place(w,'add',0,0),divide=place(w,'div',4,0),root=place(w,'root',8,0)
 add.inputs[0].push(2);add.inputs[1].push(3)
 divide.inputs[0].push(1);divide.inputs[1].push(3)
 root.inputs[0].push(2)
 tick(w,1)
 assert.equal(formulaOf(add),'2 + 3 = 5')
 assert.equal(formulaOf(divide),'1 ÷ 3 ≈ 0.333333')
 assert.equal(formulaOf(root),'√2 ≈ 1.41421')
 divide.inputs[0].push(1);divide.inputs[1].push(0)
 tick(w,30)
 assert.equal(divide.fault,'Деление на ноль')
 assert.deepEqual(divide.inputs,[ [1], [0] ])
 assert.equal(divide.output.length,1)
})
test('legacy world keeps its original geological stock when loading the new release',()=>{
 const old=new World(280614,false,1)
 const at={x:-18,y:-8}
 old.terrain.mine(at.x,at.y)
 const parsed=JSON.parse(encode(old,base))
 delete parsed.geology
 const restored=decode(JSON.stringify(parsed)).world
 assert.equal(restored.geology,1)
 assert.equal(restored.terrain.stock(restored.terrain.deposit(at)),old.terrain.stock(old.terrain.deposit(at)))
 assert.equal(restored.contracts[0].goal,48)
})
test('stroke uses a machine edge for direction and omits its footprint at either end',async()=>{
 const {draft}=await server.ssrLoadModule('/src/grid/input.ts')
 const w=new World(77,true),sum=place(w,'add',0,0)
 const approach=run(-2,0,4,1,0)
 const input=draft(w,'belt',3,approach.at(-1),approach)
 assert.deepEqual(input.points,[{x:-2,y:0},{x:-1,y:0}])
 assert.deepEqual(input.directions,[0,0])
 assert.ok(input.valid.every(Boolean))
 assert.equal(input.destination,sum)
 const exit=run(1,1,4,1,0)
 assert.deepEqual(draft(w,'belt',3,exit.at(-1),exit).points,[{x:3,y:1},{x:4,y:1}])
 const through=run(-2,0,7,1,0)
 assert.equal(draft(w,'belt',3,through.at(-1),through).valid.every(Boolean),false)
})
test('loaded conveyor reroutes in place and preserves packet IDs and spacing on a bend',()=>{
 const w=new World(55,true)
 place(w,'belt',-1,0)
 const belt=place(w,'fastBelt',0,0)
 addPacket(w,belt,1,.9);addPacket(w,belt,2,.36)
 assert.ok(w.rotate(belt))
 assert.equal(belt.dir,1)
 assert.equal(w.getAt(0,0),belt)
 assert.deepEqual(belt.tracks[0].map(p=>p.id),[1,2])
 assert.ok((belt.tracks[0][0].p-belt.tracks[0][1].p)*Math.PI/4>=.529)
 assert.ok(w.redirectBelt(belt,2))
 assert.deepEqual(packets(belt),[1,2])
 assert.equal(w.inventory.size,0)
})
test('direct input and output work on a sum in every orientation, with no arm or lost extras',async()=>{
 const {inlets,outlet}=await server.ssrLoadModule('/src/grid/catalog.ts')
 for(const dir of [0,1,2,3]){
  const w=new World(77,true),sum=place(w,'add',0,0,dir)
  for(const [i,port] of inlets(sum).entries()){
   const source=move(port,turn(dir,2)),line=place(w,'belt',source.x,source.y,dir)
   addPacket(w,line,i===0?1:2,.96,0,dir)
  }
  const port=move(outlet(sum),dir),out=place(w,'belt',port.x,port.y,dir)
  tick(w,95)
  assert.equal(sum.last,3)
  assert.deepEqual(packets(out),[3])
  assert.equal(sum.handled,1)
  assert.equal(w.arms.size,0)
 }
})
test('dismantling an extractor leaves ore and depletion intact and recovers its mined packages',()=>{
 for(const mode of [false,true]){
  const world=new World(280614,mode)
  const drill=place(world,'drill',-18,-8)
  place(world,'belt',-15,-7)
  tick(world,140)
  assert.ok(drill.output.length>0)
  const buffered=drill.output.length
  const patch=world.terrain.deposit({x:-17,y:-7})
  const initial=world.terrain.stock(patch)
  const resources=JSON.parse(encode(world,base)).resources
  assert.ok(world.remove(-17,-7))
  assert.equal(world.getAt(-17,-7),undefined)
  assert.equal(world.terrain.stock(patch),initial)
  assert.equal(world.inventory.get(1),buffered)
  const reload=decode(encode(world,base)).world
  assert.deepEqual(JSON.parse(encode(reload,base)).resources,resources)
  assert.ok(reload.place('drill',-18,-8,0))
 }
})
test('splitters, tunnel portals and upgraded belts can replace a loaded belt without losing packets',()=>{
 for(const dir of [0,1,2,3]){
  const w=new World(280614,true)
  const second=dir%2?{x:1,y:0}:{x:0,y:1}
  const a=place(w,'belt',0,0,dir),b=place(w,'belt',second.x,second.y,dir)
  addPacket(w,a,2,.86,0,dir);addPacket(w,b,4,.90,0,dir)
  const split=place(w,'split',0,0,dir)
  assert.equal(w.getAt(second.x,second.y),split)
  assert.deepEqual(split.tracks.flat().map(p=>p.id).sort(),[1,2])
  assert.equal(w.belts.size,1)
  assert.equal(w.inventory.size,0)
 }
 for(const kind of ['fastBelt','sensor','tunnelIn','tunnelOut']){
  const w=new World(280614,true),belt=place(w,'belt',0,0)
  addPacket(w,belt,9,.81)
  const replacement=place(w,kind,0,0,1)
  assert.equal(replacement.tracks[0][0].id,1)
  assert.equal(replacement.tracks[0][0].n,9)
  assert.equal(w.belts.size,1)
 }
 const w=new World(280614,true),belt=place(w,'belt',0,0)
 place(w,'arm',0,1)
 assert.equal(w.place('split',0,0,0),undefined)
 assert.equal(w.getAt(0,0),belt)
})
test('a continuous line and splitter keep moving independently of a full arithmetic inlet',()=>{
 const w=new World(280614,true)
 const input=place(w,'belt',0,0),split=place(w,'split',1,0)
 const full=place(w,'add',2,-2)
 full.inputs[1].push(3,3,3,3)
 place(w,'belt',2,1);place(w,'belt',3,1)
 const store=place(w,'store',4,1)
 addPacket(w,input,2,.98);addPacket(w,input,4,.43)
 tick(w,150)
 assert.deepEqual(store.stock,[2,4])
 assert.deepEqual(full.inputs[1],[3,3,3,3])
 assert.equal(split.handled,2)
})
test('transport and extraction use the requested 25 percent reduction',async()=>{
 const {beltSpeed}=await server.ssrLoadModule('/src/grid/logistics.ts')
 const w=new World(280614,true)
 const line=place(w,'belt',0,0)
 addPacket(w,line,8,.1)
 tick(w,1)
 assert.ok(Math.abs(line.tracks[0][0].p-(.1+2.35*.75/30))<1e-10)
 assert.equal(beltSpeed('fastBelt'),4.5*.75)
 const drill=place(w,'drill',-18,-8)
 place(w,'belt',-15,-7)
 tick(w,1)
 assert.equal(drill.ready-drill.lastWork,Math.round(.59*30/.75))
})
test('a drill is marked exhausted on the last extraction and retains the state when transport backs up',async()=>{
 const {EXHAUSTED_ORE}=await server.ssrLoadModule('/src/grid/machines.ts')
 const w=new World(280614,true)
 const drill=place(w,'drill',-18,-8)
 place(w,'belt',-15,-7)
 for(const {chunk,index} of w.cells(-18,-8,3,3)){
  chunk.remaining[index]=0;chunk.dirty.set(index,0)
 }
 const {chunk,index}=w.terrain.cell(-17,-7)
 chunk.remaining[index]=1;chunk.dirty.set(index,1)
 tick(w,1)
 assert.equal(drill.fault,EXHAUSTED_ORE)
 assert.deepEqual(drill.output,[1])
 w.remove(-15,-7)
 tick(w,60)
 assert.equal(drill.fault,EXHAUSTED_ORE)
 const restored=decode(encode(w,base)).world
 assert.equal(restored.getAt(-18,-8).fault,EXHAUSTED_ORE)
 restored.setUnlimited(true)
 tick(restored,45)
 assert.notEqual(restored.getAt(-18,-8).fault,EXHAUSTED_ORE)
})
