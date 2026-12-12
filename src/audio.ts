type Sound='place'|'wire'|'packet'|'process'|'extract'|'reward'|'unlock'
let context:AudioContext|undefined
let master:GainNode|undefined
let volume=0
let ambience=false
let bed:GainNode|undefined
let machines:GainNode|undefined
let math:GainNode|undefined
export type Mix={music:number;mechanisms:number;math:number}
export const defaultMix:Mix={music:.56,mechanisms:.72,math:.78}
let mix={...defaultMix}
export function setMix(next:Mix){
 mix={...next}
 if(!context)return
 machines?.gain.setTargetAtTime(mix.mechanisms,context.currentTime,.08)
 math?.gain.setTargetAtTime(mix.math,context.currentTime,.08)
 bed?.gain.setTargetAtTime(ambience?mix.music*.032:0,context.currentTime,.28)
}
export function setupAudio(amount:number,ambient:boolean){
 volume=amount
 ambience=ambient
 if(!volume)return turnDown()
 if(!context){
  context=new AudioContext()
  master=context.createGain()
  master.gain.value=0
  master.connect(context.destination)
  machines=context.createGain();machines.gain.value=mix.mechanisms;machines.connect(master)
  math=context.createGain();math.gain.value=mix.math;math.connect(master)
  bed=context.createGain()
  bed.gain.value=0
  bed.connect(master)
  for(const frequency of [43.65,65.41,87.5,131]){
   const oscillator=context.createOscillator()
   oscillator.type='sine';oscillator.frequency.value=frequency;oscillator.connect(bed);oscillator.start()
  }
 }
 if(context.state==='suspended')void context.resume().catch(()=>{})
 master!.gain.setTargetAtTime(volume,context.currentTime,.06)
 bed!.gain.setTargetAtTime(ambience?mix.music*.032:0,context.currentTime,.35)
}
function turnDown(){if(context&&master)master.gain.setTargetAtTime(0,context.currentTime,.05)}
export function sound(type:Sound){
 if(!context||!master||!volume)return
 const tones={place:[147,220],wire:[349,523],packet:[523],process:[293,440],extract:[109,164],reward:[523,659,784],unlock:[392,587,784,988]}[type]
 tones.forEach((frequency,i)=>{
  const ctx=context!,start=ctx.currentTime+i*(type==='reward'||type==='unlock'?.095:.038)
  const oscillator=ctx.createOscillator(),gain=ctx.createGain()
  const quiet=type==='packet'||type==='process'||type==='extract'
  oscillator.frequency.value=frequency
  oscillator.connect(gain);gain.connect(type==='place'||type==='wire'||type==='extract'?machines!:math!)
  gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(quiet?.012:.14,start+.012)
  gain.gain.exponentialRampToValueAtTime(.0001,start+(quiet?.065:.22))
  oscillator.start(start);oscillator.stop(start+(quiet?.075:.235))
 })
}

let lastValueNote=0
export function playValue(n:number){
 if(!context||!master||!volume||context.currentTime-lastValueNote<.19)return
 lastValueNote=context.currentTime
 const pitches=[0,3,5,7,10,12,15,17,19,22]
 const note=((Math.round(n*3)%pitches.length)+pitches.length)%pitches.length
 const time=context.currentTime,osc=context.createOscillator(),gain=context.createGain()
 osc.frequency.value=130.8128*2**(pitches[note]/12)
 osc.connect(gain);gain.connect(math!)
 gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(.073,time+.034);gain.gain.exponentialRampToValueAtTime(.0001,time+.68)
 osc.start(time);osc.stop(time+.7)
}

let motor:GainNode|undefined
let tape:GainNode|undefined
let lastMachinery=0
export function productionAudio(drills:number,belts:number,event?:'grip'|'release'|'ship'|'sum'|'product'|'division'|'process'){
 if(!context||!master||!volume)return
 if(!motor||!tape){
  const oscillator=context.createOscillator()
  oscillator.type='triangle';oscillator.frequency.value=49
  motor=context.createGain();motor.gain.value=0
  oscillator.connect(motor);motor.connect(machines!);oscillator.start()
  const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  const stream=context.createBufferSource(),filter=context.createBiquadFilter()
  stream.buffer=buffer;stream.loop=true;filter.type='lowpass';filter.frequency.value=670
  tape=context.createGain();tape.gain.value=0
  stream.connect(filter);filter.connect(tape);tape.connect(machines!);stream.start()
 }
 const now=context.currentTime
 motor.gain.setTargetAtTime(Math.min(.045,Math.log1p(drills)*.016),now,.16)
 tape.gain.setTargetAtTime(Math.min(.067,Math.log1p(belts)*.012),now,.14)
 if(!event||now-lastMachinery<.13||context.state!=='running')return
 lastMachinery=now
 const notes={grip:[1280],release:[940],ship:[349,523],sum:[268,402],product:[196,293,392],division:[430,287],process:[232,325]}[event]
 for(const [i,f] of notes.entries()){
  const osc=context.createOscillator(),env=context.createGain(),at=now+i*.043,click=event==='grip'||event==='release'
  osc.type=click?'triangle':'sine';osc.frequency.setValueAtTime(f,at)
  osc.frequency.exponentialRampToValueAtTime(f*(click?.35:.92),at+.055)
  osc.connect(env);env.connect(click?machines!:math!)
  env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(event==='ship'?.14:click?.085:.052,at+.006)
  env.gain.exponentialRampToValueAtTime(.0001,at+(click?.06:.16))
  osc.start(at);osc.stop(at+(click?.065:.17))
 }
}
