import * as T from 'three'
import {populateAisle} from './people.mjs'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { box, plane, place, texture, group, basic, metal, laptop, logoMaps, radial } from './device.mjs'

// Positions along the same central aisle, from entrance to reception.
export const stops = [11.9,8,4,0,-4,-5.78]
const down=-Math.PI/2

// Reuse the same mesh for repeated architectural parts and small details like keycaps.
function batch(scene) {
 const batches = new Map()
 scene.updateMatrixWorld(true)
 scene.traverse(obj=>{
  if(!obj.isMesh || obj.material.transparent || obj.isReflector || obj.userData.dynamic)return
  const geo=obj.geometry, p=geo.parameters
  const key=geo.type==='BoxGeometry' && p ? [p.width,p.height,p.depth,geo.attributes.position.count].join(':') : geo.uuid
  const id=obj.material.uuid+'-'+key
  if(!batches.has(id))batches.set(id,[])
  batches.get(id).push(obj)
 })
 for(const list of batches.values()){
  if(list.length<2)continue
  const mesh=new T.InstancedMesh(list[0].geometry,list[0].material,list.length)
  list.forEach((obj,i)=>{mesh.setMatrixAt(i,obj.matrixWorld);obj.removeFromParent()})
  scene.add(mesh)
 }
}

export async function makeAisle(canvas,assets,samples,catalog){
 const brands=samples.map(g=>g.brand.toLowerCase())
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(56,1,.03,50)
 camera.rotation.order='YXZ'
 scene.background=new T.Color('#372119')
 scene.fog=new T.FogExp2('#79513c',.011)
 const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(env,.03).texture
 pmrem.dispose();env.dispose()
 scene.environmentIntensity=.45
 scene.add(new T.HemisphereLight(0xfff3df,0xb79682,.81))
 for(const z of [10.2,6,1.8,-2.4,-7])place(scene,new T.PointLight(0xffebcd,9,7,2),0,3.5,z)
 place(scene,new T.DirectionalLight(0xfff6f0,1.08),2,5,2)
 const logos=await logoMaps(assets.icons)
 const pics=await Promise.all([assets.logo,...assets.ads].map(async src=>{
  const map=await new T.TextureLoader().loadAsync(src)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return basic('white',{map,transparent:true})
 }))
 let seed=717
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 const oak=metal('#f7d6b5',.06,.48)
 oak.map=texture(384,1024,(c,w,h)=>{
  c.fillStyle='#875339';c.fillRect(0,0,w,h)
  for(let i=0;i<4300;i++){
   c.fillStyle=rand()<.47?'#16090519':'#ffc48f18'
   c.fillRect(rand()*w,rand()*h-190,rand()*3+1,rand()*560+23)
  }
 })
 const dark=metal('#292425',.54,.31), bronze=metal('#ce9565',.7,.32)
 const ivory=metal('#e2ded4',.12,.42), black=metal('#201a18',.21,.56)
 const led=basic('#fff6e5'),amber=basic('#ffc289')
 const glow=radial('#ff9033',.32,true),shadow=radial('#100704',.91)
 const card=basic('white',{map:texture(320,192,(c,w,h)=>{
  c.fillStyle='#eee6d8';c.fillRect(0,0,w,h)
  c.fillStyle='#332621';c.font='bold 35px Arial';c.fillText('LaptopShop',15,45)
  for(let j=0;j<5;j++)c.fillRect(18,75+19*j,125+rand()*55,6)
  for(let j=0;j<16;j++)for(let k=0;k<16;k++)if(rand()<.5)c.fillRect(206+j*6,72+k*6,6,6)
 })})
 const floor=metal('#f2e4db',.22,.44)
 floor.map=texture(512,512,(c,w,h)=>{
  c.fillStyle='#918984';c.fillRect(0,0,w,h)
  for(let i=0;i<22000;i++){
   c.fillStyle=rand()>.45?'#fff1':'#0001';c.fillRect(w*rand(),h*rand(),1,1)
  }
  c.lineWidth=2;c.strokeStyle='#403631';c.strokeRect(0,0,w,h)
 })
 floor.map.wrapS=floor.map.wrapT=T.RepeatWrapping;floor.map.repeat.set(8,19)
 const mirror=place(scene,new Reflector(new T.PlaneGeometry(9.6,23.2),{textureWidth:512,textureHeight:320,multisample:0,color:0x888888}),0,0,2)
 mirror.rotation.x=down
 floor.transparent=true;floor.opacity=.835
 plane(scene,floor,0,.003,2,9.6,23.2,down).renderOrder=-2
 // Slatted canopy, recessed lights and an illuminated rear wall.
 box(scene,black,0,4.06,2,9.6,.12,23.2)
 for(let j=-26;j<=26;j++)box(scene,oak,j*.18,3.93,2,.115,.18,23.2)
 for(let s of [-1,1]){
  for(let x of [.94,3.28]){
   box(scene,bronze,s*x,3.84,2,.105,.14,23)
   box(scene,led,s*x,3.763,2,.065,.016,23)
   plane(scene,glow,s*x,3.749,2,1.32,40,-down)
  }
  for(let z=-8;z<13;z+=2){
   box(scene,dark,s*2.1,3.76,z,.205,.26,.205)
   box(scene,led,s*2.1,3.62,z,.158,.023,.158)
   plane(scene,glow,s*2.1,3.6,z,.95,.95,-down)
  }
  box(scene,bronze,s*1.12,.009,2,.024,.012,21.8)
 }
 box(scene,black,0,2,-9.18,9.6,4,.18)
 for(let j=-38;j<=38;j++)box(scene,oak,j*.125,2,-9,.082,4,.12)
 box(scene,bronze,0,2.37,-8.89,5.93,1.46,.09,.028)
 box(scene,dark,0,2.37,-8.82,5.88,1.41,.08,.024)
 const backLogo=plane(scene,pics[0],0,2.37,-8.765,4.65,1.004)
 box(scene,oak,0,.5,-8.14,4.2,.95,.92,.04)
 box(scene,ivory,0,1,-8.14,4.36,.09,1,.024)
 box(scene,amber,0,.91,-7.663,4.15,.018,.02)
 const frontLogo=plane(scene,pics[0],0,.535,-7.66,1.91,.41)
 plane(scene,shadow,0,.012,-8.1,6.8,2.9,down)
 const templates={}
 // Yield between product types so navigation and network responses stay responsive.
 for(const slug of new Set(samples.flatMap(g=>g.items.map(item=>item.model)))){
  const {root}=laptop(new T.Group(),slug,{},true)
  templates[slug]=root
  await new Promise(resolve=>setTimeout(resolve,0))
 }
 const groups=await catalog
 const boards=[],wallSigns=[],targets=[]
 function device(parent,slug,x,z,yaw,size){
  const obj=templates[slug].clone()
  obj.rotation.y=yaw
  obj.scale.setScalar(size)
  place(parent,obj,x,.96+.109*size,z)
  plane(parent,shadow,x,.957,z,1.31,.88,down)
  plane(parent,shadow,x,.958,z,.98,.7,down)
  plane(parent,shadow,x,.959,z,.84,.57,down)
 }
 for(let s of [-1,1]) {
  const wall=group(scene,s*4.72,0,0)
  wall.rotation.y=s*down
  box(wall,black,2*s,2,0,23,4,.18)
  for(let i=-5;i<=5;i++){
   const x=i*2.02+2*s
   box(wall,oak,x,2,.115,1.99,3.93,.07)
   for(let y of [1.04,2.74]){
    box(wall,ivory,x,y,.335,2.02,.065,.48)
    box(wall,led,x,y-.04,.56,2.02,.02,.02)
    plane(wall,glow,x,y-.07,.17,3.4,.9)
   }
   if(i%2===0){
    box(wall,dark,x,1.93,.17,1.84,1.25,.07)
    plane(wall,pics[1+(i+4+(s===1?1:0))%3],x,1.93,.214,1.78,1.01)
   }else{
    for(let n=-8;n<=8;n++)box(wall,oak,x+n*.112,1.97,.19,.057,1.48,.08)
    const row=stops.slice(1,-1).indexOf(2*i*s+2)
    const idx=2*row+(s===1?1:0)
    if(row>=0)wallSigns[idx]=plane(wall,logos[brands[idx]],x,1.99,.25,.72,.72)
    else plane(wall,pics[0],x,1.99,.25,1.67,.36)
   }
   box(wall,oak,x,.52,.32,1.98,.96,.47)
   for(let n=-2;n<=2;n++){
    const col=(n+i)%2?ivory:dark
    box(wall,col,x+n*.37,3.014,.38,.334,.45,.185)
    plane(wall,logos[brands[(i+n+brands.length)%brands.length]],x+n*.37,3.04,.478,.12,.12)
   }
   for(let n=-1;n<=1;n++){
    box(wall,dark,x+n*.64,1.09,.365,.45,.028,.32)
    box(wall,dark,x+n*.64,1.24,.245,.45,.29,.02).rotation.x=-.16
    const screen=plane(wall,pics[1+(i+n+6)%3],x+n*.64,1.24,.257,.432,.267)
    screen.rotation.x=-.16
   }
  }
  for(let i=0;i<stops.length-2;i++){
   const idx=i*2+(s===1?1:0), z=stops[i+1]
   const table=group(scene,s*1.9,0,z)
   table.rotation.y=s*down
   plane(table,shadow,0,.012,0,5.39,3.2,down)
   box(table,black,0,.42,0,3.36,.82,1.12,.048)
   box(table,amber,0,.105,0,3.44,.034,1.14)
   box(table,oak,0,.5,0,3.46,.706,1.18,.035)
   for(let j=-21;j<=21;j++)box(table,oak,j*.076,.493,.6,.045,.655,.048)
   box(table,led,0,.86,0,3.54,.045,1.23,.016)
   box(table,ivory,0,.918,0,3.62,.074,1.33,.018)
   plane(table,glow,0,.018,0,5.55,2.65,down)
   const {brand,items}=groups[idx]
   const preset=samples.find(g=>g.brand.toLowerCase()===brand.toLowerCase())??samples[idx]
   // Evenly centre short lists. Each clickable position has its own product.
   const spacing=Math.min(1.12,3.44/items.length)
   items.forEach((item,j)=>{
    const offset=j-(items.length-1)/2
    const spot=offset*spacing
    const slug=item.model??preset.items[j].model
    const size=items.length<4?1.86:[1.61,1.78,1.68,1.74][(idx+j)%4]
    device(table,slug,spot,.10,-offset*.14+s*.42,size)
    box(table,bronze,spot+.24,.968,.523,.147,.023,.09)
    plane(table,card,spot+.24,.981,.523,.144,.087,down)
    targets.push({idx,j,center:table.localToWorld(new T.Vector3(spot,1.153,.10))})
   })
   const sign=group(scene,s*2.36,2.71,z-.42)
   sign.rotation.y=-s*.55
   for(let j of [-1,1])box(sign,bronze,j*.63,.867,0,.017,1.27,.017)
   box(sign,bronze,0,0,0,1.61,.66,.062,.02)
   box(sign,dark,0,0,.032,1.58,.63,.04,.017)
   const board=plane(sign,logos[brands[idx]],0,0,.055,1,1)
   board.userData.dynamic=true
   boards[idx]=board
  }
 }
 // Reception equipment faces the team, with the shop mark on the lid.
 const terminal=group(scene,-.96,1.049,-8.11)
 terminal.rotation.y=.21
 box(terminal,dark,0,.008,0,.49,.016,.31,.006)
 const screen=group(terminal,0,.01,.143)
 screen.rotation.x=.20
 box(screen,dark,0,.151,0,.49,.30,.014,.006)
 plane(screen,pics[0],0,.15,.008,.23,.05)
 // A small plant, receipt pad and pen give the counter a sense of scale.
 const plant=group(scene,-1.56,1.048,-8.15)
 place(plant,new T.Mesh(new T.CylinderGeometry(.103,.079,.167,32),ivory),0,.085,0)
 place(plant,new T.Mesh(new T.CylinderGeometry(.097,.097,.006,32),black),0,.166,0)
 for(let k=0;k<16;k++){
  const a=k*2.4, r=.11+(k%4)*.025, h=.21+(k%5)*.034
  const leaf=new T.Mesh(new T.SphereGeometry(1,8,10),metal(['#325c23','#6a9637','#244e2d'][k%3],.03,.5))
  leaf.scale.set(.035,h/2,.012)
  leaf.rotation.set(.17+(k%4)*.15,a,0,'YXZ')
  place(plant,leaf,Math.sin(a)*r*.52,.16+h*.38,Math.cos(a)*r*.52)
 }
 box(scene,dark,.018,1.056,-8.12,.29,.015,.226)
 box(scene,ivory,.018,1.066,-8.12,.279,.006,.214)
 box(scene,bronze,.084,1.074,-8.12,.012,.009,.172).rotation.y=.33
 batch(scene)
 const direct=await populateAisle(scene,assets)
 function signText(idx,title){
  const key=title.toLowerCase(),board=boards[idx]
  if(logos[key]){
   board.material=logos[key]
   const size=['hp','apple','msi','dell','razer'].includes(key)?.47:1.13
   board.scale.set(size,size,1)
  }else{
   const map=texture(640,220,(c,w,h)=>{
    c.font='bold 105px Arial';c.fillStyle='white';c.textAlign='center'
    c.fillText(title,w/2,145,560)
   })
   board.material=basic('white',{map,transparent:true});board.scale.set(1.56,.56,1)
  }
  const wallSign=wallSigns[idx]
  wallSign.material=board.material
  wallSign.scale.set(board.scale.x*1.12,board.scale.y*1.12,1)
 }
 function resize(){
  const aspect=innerWidth/innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1850000/(innerWidth*innerHeight))))
  renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=aspect
 }
 function render(z,turn,end,time=0){
  const side=Math.abs(turn),portrait=camera.aspect<.9
  // Use a wider lens in the aisle, then frame the whole counter on a side turn.
  const aisleFov=portrait?97:Math.max(66,Math.min(82,74/camera.aspect**.16))
  const counterFov=2*Math.atan(1.94/((portrait?3.37:2.35)*camera.aspect))*180/Math.PI
  camera.fov=T.MathUtils.lerp(aisleFov,Math.max(58,counterFov),side)
  camera.fov=T.MathUtils.lerp(camera.fov,portrait?84:57,end)
  const widthAtWall=2*(z+8.765)*Math.tan(camera.fov*Math.PI/360)*camera.aspect
  const logoWidth=Math.min(4.65,widthAtWall*.815)
  backLogo.scale.set(logoWidth,logoWidth*.216,1)
  const deskWidth=Math.min(1.91,widthAtWall*.47)
  frontLogo.scale.set(deskWidth,deskWidth*.216,1)
  camera.position.set(-turn*(portrait?1.57:.55),1.55+.29*(1-end)+.055*side,z)
  camera.rotation.set(-.139-.224*side+end*.244,-turn*Math.PI/2,0)
  camera.updateProjectionMatrix()
  direct(camera,turn,time)
  renderer.render(scene,camera)
 }
 function pick(x,y){
  const v=new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2)
  const ray=new T.Raycaster()
  ray.setFromCamera(v,camera)
  let near=Infinity,hit=null
  for(const t of targets){
   const distance=ray.ray.distanceToPoint(t.center)
   const depth=camera.position.distanceTo(t.center)
   if(distance<.37 && depth<near){near=depth;hit=t}
  }
  for(const [idx,board] of boards.entries()){
   if(ray.intersectObject(board).length)return {idx,j:null}
  }
  return hit
 }
 resize()
 return {resize,render,pick,signText}
}
