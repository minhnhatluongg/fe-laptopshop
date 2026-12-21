import * as T from 'three'
import {studioLights,models,laptop,logoMaps,radial,place,group,plane,box,basic,metal,texture} from './device.mjs'

const logos=await logoMaps(window.brandIcons)
const rend=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:true})
const scene=new T.Scene()
studioLights(scene,rend)
const items=group(scene)
const sphere=new T.SphereGeometry(1,48,36)
const ball=(o,m,x,y,z,r)=>{let s=place(o,new T.Mesh(sphere,m),x,y,z);s.scale.setScalar(r);return s}
const ring=(o,m,x,y,z,r,t)=>place(o,new T.Mesh(new T.TorusGeometry(r,t,24,160),m),x,y,z)
const cylinder=(o,m,x,y,z,r,h)=>place(o,new T.Mesh(new T.CylinderGeometry(r,r,h,120),m),x,y,z)
const pi=Math.PI
function wire(parent,m,points,r){
 return place(parent,new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),100,r,12,false),m))
}
function backdrop(w,h,cx,colors,light){
 const [base,dark,hot]=colors
 const map=texture(2048,1024,(c,W,H)=>{
  c.fillStyle=base;c.fillRect(0,0,W,H)
  const g=c.createRadialGradient(cx*W,.48*H,0,cx*W,.48*H,H*.87)
  g.addColorStop(0,hot);g.addColorStop(.38,dark);g.addColorStop(1,base)
  c.fillStyle=g;c.fillRect(0,0,W,H)
  if(!light){
   const g=c.createLinearGradient(0,0,0,H)
   g.addColorStop(0,'#00041233');g.addColorStop(.7,'#00031800');g.addColorStop(1,'#00020dbe')
   c.fillStyle=g;c.fillRect(0,0,W,H)
  }
 })
 scene.background=map
}
const themes={
 gaming:['samurai','#010c21','#061e69','#1269ff','#4ad7ff'],
 air:['sky','#021d39','#025e81','#5ebadc','#abfaff'],
 studio:['amber','#190211','#820c3c','#f65b85','#ffb65a'],
 sale:['dragon','#7a0000','#e90a13','#ff6913','#ffcb65'],
 bonus:['neon','#00095c','#132dcc','#496afa','#ffcf3d'],
 campus:['sky','#c0f4e9','#82ded7','#e7ffeb','#fffbd3'],
 bundle:['amber','#ffd9bd','#ffa65f','#ffe6d8','#ffe5ba'],
 horizon:['samurai','#020b20','#0b2475','#2055d9','#45c7ff'],
 daylight:['sky','#1f4c61','#439395','#d2f5d9','#ffe9b9'],
 craft:['amber','#270627','#9b1245','#ff653c','#ffcf93'],
 afterhours:['dragon','#0c051a','#440742','#f31c5a','#ff5854']
}
function pedestal(parent,y,r,pal,light){
 const [,base,dark,hot,accent]=pal
 const platform=group(parent,0,y,0)
 const top=metal(light?'#ffe7d5':dark,.42,.38)
 const rim=metal(light?hot:base,.84,.23)
 cylinder(platform,rim,0,-.078,0,r*.94,.15)
 cylinder(platform,top,0,-.021,0,r,.034)
 cylinder(platform,basic(accent),0,-.037,0,r+.0001,.002)
 cylinder(platform,rim,0,-.042,0,r,.007)
 for(const delta of [.003,.017,.024]){
  ring(platform,delta===.017?basic(accent):rim,0,-.0038,0,r-delta,.00065).rotation.x=-pi/2
 }
 plane(platform,radial('#050a1c',light?.38:.62),0,-.002,0,r*1.94,r*1.65,-pi/2)
 for(let i=0;i<100;i++){
  const a=i*pi*.02
  const m=box(platform,i%10?rim:basic(accent),Math.cos(a)*(r-.01),-.0038,Math.sin(a)*(r-.01),.007,.0006,.001)
  m.rotation.y=-a
 }
}
function arcs(pal,kind){
 const [,base,dark,hot,accent]=pal
 const o=group(items,.033,.012,-.33)
 o.rotation.set(-.18,-.64,.29)
 const shiny=metal(hot,.72,.22)
 if(kind==='studio'||kind==='craft'){
  const flower=group(o,0,.01,0)
  flower.rotation.set(.23,.43,-.27)
  for(let i=0;i<41;i++){
   const pivot=group(flower,0,0,0)
   pivot.rotation.z=2*pi*i/41
   const petal=ball(pivot,metal(new T.Color(hot).lerp(new T.Color(accent),.5+.48*Math.cos(i*.37)),.71,.2),0,.204,0,1)
   petal.scale.set(.074,.155+.033*Math.sin(i*.44),.013)
   petal.rotation.set(-.41,.68,-.59)
  }
 }else if(kind==='air'||kind==='daylight'){
  for(let j=0;j<8;j++){
   const g=ring(o,j===1?basic(accent):metal(j%2?hot:accent,.87,.17),0,.012,-j*.012,.211+j*.017,.0057)
   g.rotation.y=j*.075
   g.rotation.x=-.25
  }
 }else{
  for(let j=0;j<5;j++){
   const r=.243+j*.02
   ring(o,j%2?basic(accent):shiny,0,0,0,r,j%2?.0022:.012)
  }
  for(let j=0;j<94;j++){
   const a=j*pi/47
   const p=box(o,j%3===0?basic(accent):shiny,Math.cos(a)*.352,Math.sin(a)*.352,0,.025,.007,.019)
   p.rotation.z=a
  }
 }
 let state=28
 const random=()=> (state=state*16807%2147483647)/2147483647
 for(let j=0;j<27;j++){
  const side=j%2?-1:1
  const x=(.197+random()*.19)*side,y=random()*.49-.205,z=random()*.32-.26
  const s=.002+Math.pow(random(),3)*.024
  if(kind==='gaming'||kind==='afterhours'||kind==='horizon'){
   const tile=box(items,shiny,x,y,z,s*1.7,s*1.7,s*.35,.001)
   tile.rotation.set(.43+j,.32*j,.7+j)
  }else ball(items,j%2?metal(accent,.95,.1):shiny,x,y,z,s)
 }
 if(['gaming','afterhours','horizon','air'].includes(kind)){
  for(let j=0;j<22;j++){
   const side=j%2?1:-1
   const line=wire(items,basic(j%4===0?'#ff8352':j%3?hot:accent),[
    [side*1.2,-.82+j*.003,-.6],[side*.42,-.25+j*.002,-.47],
    [side*.241,-.155+j*.001,-.36],[side*.03,-.085+j*.003,-.36],[-side*.264,.095+j*.003,-.49],[-side*1.2,.75+j*.009,-.71]
   ],j%5?.00063:.0024)
  }
 }
 const shine=radial(accent,.54,true)
 for(const side of [1,-1])plane(items,shine,.209*side,.047*side,-.15,.37,.37)
}
function props(name,pal){
 const [,base,dark,hot,accent]=pal
 const gold=metal('#ffc140',.77,.22),white=metal('#fff5e7',.16,.31)
 if(name==='sale'){
  const pct=group(items,.148,-.072,.196)
  pct.rotation.set(.03,.38,-.22)
  const chrome=metal('#fff1de',.96,.14)
  for(const i of [-1,1])ring(pct,chrome,i*.037,-i*.04,0,.023,.009)
  box(pct,chrome,0,0,0,.015,.157,.019,.006).rotation.z=-.57
 }
 if(['campus','daylight','bundle'].includes(name)){
  const set=group(items,-.16,-.124,.144)
  set.rotation.y=.36
  set.scale.setScalar(name==='campus'?.82:1)
  for(let i=0;i<3;i++){
   const book=group(set,0,i*.024,0)
   book.rotation.y=i*.19
   const cover=metal(['#1b4b62','#f2c245','#237774'][i],.13,.51)
   box(book,white,0,0,0,.144,.02,.102,.001)
   for(const dy of [-.011,.011])box(book,cover,0,dy,0,.15,.002,.105,.001)
   box(book,cover,-.074,0,0,.004,.022,.106,.001)
  }
  const pen=cylinder(set,gold,.015,.066,0,.004,.142)
  pen.rotation.z=1.52
  pen.rotation.y=.16
 }
 if(['bonus','bundle','afterhours'].includes(name)){
  const g=group(items,name==='afterhours'?.183:-.022,name==='afterhours'?-.034:.026,name==='afterhours'?.124:0)
  g.rotation.set(-.16,-.46,-.24)
  if(name==='afterhours')g.scale.setScalar(.54)
  const pad=metal('#202638',.18,.59)
  const band=metal('#f2f4ff',.5,.26)
  const a=[]
  for(let i=0;i<=32;i++){const t=pi*i/32;a.push([.133*Math.cos(t),.136*Math.sin(t),0])}
  for(let j=-4;j<=4;j++)wire(g,band,a.map(([x,y])=>[x,y,j*.005]),.008)
  for(const side of [-1,1]){
   box(g,gold,.132*side,-.017,0,.011,.061,.046,.004)
   const cup=group(g,.113*side,-.069,0)
   cup.rotation.z=-.3*side
   for(const [dx,r,m] of [[-.024,.069,pad],[.006,.074,band],[.027,.057,white]]){
    const disc=cylinder(cup,m,dx*side,0,0,r,.033)
    disc.rotation.z=pi/2
   }
   ring(cup,gold,.043*side,0,0,.048,.002).rotation.y=pi/2
  }
  const mouse=group(g,.223,-.102,.127)
  mouse.rotation.set(.55,.24,-.3)
  const shell=ball(mouse,white,0,0,0,1)
  shell.scale.set(.043,.029,.074)
  box(mouse,pad,0,.024,-.018,.009,.012,.027,.004)
  for(let i=0;i<6;i++){
    box(items,gold,Math.sin(i+1)*.214,Math.cos(i*2)*.164,-.103,.022,.043,.004,.001).rotation.set(i*.5,i*.28,i*.6)
  }
 }
}
window.shot=(name,w,h)=>{
 scene.background?.dispose()
 scene.background=null
 items.traverse(m=>{
  if(!m.isMesh)return
  if(!m.geometry.isBoxGeometry&&!m.geometry.isPlaneGeometry&&m.geometry!==sphere)m.geometry.dispose()
  m.material.map?.dispose();m.material.dispose()
 })
 items.clear()
 const plain=!!models[name]
 const story=['daylight','afterhours','craft'].includes(name)
 const light=['campus','bundle'].includes(name)
 const pal=themes[name]
 const slug=plain?name:pal[0]
 const span=plain?.402:story?.555:name==='horizon'?.58:.492
 const width=span*w/h
 const cx=plain?.5:story?.54:name==='horizon'?.713:.728
 const offset=width*(.5-cx)
 const cam=new T.OrthographicCamera(offset-width*.5,offset+width*.5,span*.5,-span*.5,.01,20)
 cam.position.set(0,plain?.86:.625,2.62);cam.lookAt(0,0,0)
 if(!plain){
  backdrop(w,h,cx,pal.slice(1),light)
  if(!light)arcs(pal,name)
  pedestal(items,-.172,light?.237:.279,pal,light)
  props(name,pal)
  place(items,new T.PointLight(pal[4],.17,1.5),-.228,.14,.032)
  place(items,new T.PointLight(pal[3],.28,1.42),.23,.15,-.17)
  if(name==='bonus'||name==='bundle')place(items,new T.PointLight('#ffffff',.14,1.8),.025,.17,.2)
 }
 if(!['bonus','bundle'].includes(name)){
  const {root}=laptop(items,slug,logos)
  root.rotation.order='ZXY'
  root.rotation.y=models[slug][4]
  root.rotation.z=plain?0:slug==='sky'?-.16:.136
  root.position.y=plain?-.018:.005
  if(!plain){
   root.rotation.x=.1
   if(light||name==='sale')root.scale.setScalar(.88)
  }else{
   plane(root,radial('#021231',.33),0,-.111,.005,.532,.368,-pi/2)
   plane(root,radial('#080c1b',.8),0,-.110,.015,.435,.27,-pi/2)
  }
 }
 rend.setSize(w,h)
 rend.render(scene,cam)
 return rend.domElement.toDataURL('image/png')
}
