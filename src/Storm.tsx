import {memo} from "react"

// Paint three seamless sheets once. The compositor moves them; no per-flake
// updates, full-window canvas clearing or animation loop on the main thread.
const textures:string[]=[]
function sheet(layer:number){
 if(textures[layer])return textures[layer]
 const tile=document.createElement("canvas"),w=640,h=320
 tile.width=w;tile.height=h
 const g=tile.getContext("2d")
 if(!g)return "none"
 let seed=721+layer
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<[660,360,130][layer];i++){
  const x=w*random(),y=h*random(),r=random(),d=.45+layer*.18+r*.64
  const length=d*(1+layer*layer*1.65*r)
  const angle=.43+(random()-.5)*.25
  g.fillStyle="rgba(235,248,255,"+(.32+r*.66)+")"
  for(const dx of [0,x<w/2?w:-w])for(const dy of [0,y<h/2?h:-h]){
   if(x+dx < -length||x+dx>w+length||y+dy < -length||y+dy>h+length)continue
   g.beginPath()
   g.ellipse(x+dx,y+dy,length,d*.77,angle,0,Math.PI*2);g.fill()
  }
 }
 return textures[layer]="url("+tile.toDataURL()+")"
}
export const Storm=memo(function Storm({age}:{age:number}){
 const storm=Math.min(1,age/14)
 return <div className="snowfall" aria-hidden="true" style={{opacity:.24+storm*.76}}>
 {[0,1,2].map(n=><i key={n} style={{backgroundImage:sheet(n),opacity:[.9,.44+.38*storm,storm*.78][n]}}/>)}
 <b style={{opacity:storm}}/>
 </div>
})
