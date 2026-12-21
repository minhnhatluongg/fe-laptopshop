import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// Geometry in metres. All product views share these models, including the turntable.
export const models={
 sky:['#aec5e1','#0037ab','#73edff','#e4faff',.44,'apple'],
 samurai:['#23283d','#001b93','#00dfff','#ff5b20',-.54,'asus'],
 bloom:['#c1c4cf','#3000c1','#a579ff','#74f4ff',-.29,'dell'],
 alpine:['#8195a9','#00616a','#21ffdc','#fff095',.54,'lenovo'],
 dragon:['#282431','#700019','#ff263a','#ffac50',-.43,'msi'],
 amber:['#efc693','#a52a08','#ff972b','#ffedd9',.36,'asus'],
 neon:['#3a364a','#4500a4','#fd38fa','#51f8ff',-.6,'hp'],
 dune:['#303037','#032464','#448dff','#ffa232',.55,'lenovo'],
 pulse:['#191f29','#004229','#80ff0f','#00fff0',-.41,'acer']
}
export const basic=(color,options={})=>new T.MeshBasicMaterial({color,...options})
export const metal=(color,m=.75,r=.29)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r})
export function place(parent,mesh,x=0,y=0,z=0){
 mesh.position.set(x,y,z)
 parent.add(mesh)
 return mesh
}
export const group=(parent,...pos)=>place(parent,new T.Group(),...pos)
const cube=new T.BoxGeometry(),quad=new T.PlaneGeometry()
export function box(parent,m,x,y,z,w,h,d,r=0){
 const mesh=place(parent,new T.Mesh(r?new RoundedBoxGeometry(w,h,d,3,r):cube,m),x,y,z)
 if(!r)mesh.scale.set(w,h,d)
 return mesh
}
export function plane(parent,m,x,y,z,w,h,rx=0){
 const mesh=place(parent,new T.Mesh(quad,m),x,y,z)
 mesh.scale.set(w,h,1)
 mesh.rotation.x=rx
 return mesh
}
export function texture(w,h,paint){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 paint(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c)
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 return t
}
export function studioLights(scene,renderer){
 const env=new RoomEnvironment()
 const pm=new T.PMREMGenerator(renderer)
 const target=pm.fromScene(env,.025)
 scene.environment=target.texture
 scene.environmentIntensity=.86
 pm.dispose();env.dispose()
 scene.add(new T.HemisphereLight(0xf5faff,0x686d85,.69))
 for(const [x,y,z,col,intensity] of [[3,4,2,0xffffff,1.8],[-2,1,2,0xc3dcff,1.1],[-3,3,-2,0xb9e3ff,2.3]]){
  place(scene,new T.DirectionalLight(col,intensity),x,y,z)
 }
}
export function radial(color,alpha=1,add=false){
 const map=texture(256,256,(c,w,h)=>{
  const g=c.createRadialGradient(128,128,0,128,128,128)
  for(const [pos,value] of [[0,1],[.25,.78],[.56,.33],[.82,.07],[1,0]])g.addColorStop(pos,'rgba(255,255,255,'+value+')')
  c.fillStyle=g;c.fillRect(0,0,w,h)
 })
 return basic(color,{map,transparent:true,opacity:alpha,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending})
}
function wallpaper(slug){
 const [,deep,mid,shine]=models[slug],idx=Object.keys(models).indexOf(slug)
 const gaming=['samurai','dragon','pulse','neon'].includes(slug)
 return texture(1536,960,(c,w,h)=>{
  const bg=c.createRadialGradient(1150,40,0,1050,120,1280)
  bg.addColorStop(0,mid);bg.addColorStop(.47,deep);bg.addColorStop(1,'#020419')
  c.fillStyle=bg;c.fillRect(0,0,w,h)
  c.translate(w/2,h/2)
  if(gaming){
   c.rotate(-.64+idx*.02)
   for(let j=0;j<19;j++){
    const y=-900+j*90
    const g=c.createLinearGradient(0,y,0,y+190)
    const col=j%5===0?shine:mid
    g.addColorStop(0,'#ffffff');g.addColorStop(.035,col);g.addColorStop(.19,deep);g.addColorStop(.76,'#040319');g.addColorStop(1,'#000209')
    c.fillStyle=g;c.beginPath();c.moveTo(-1200,y+130)
    const tip=Math.sin(j*5.4+idx)*520
    c.lineTo(tip-340,y);c.lineTo(tip+100,y+15);c.lineTo(tip+185,y+147);c.lineTo(1220,y-115)
    c.lineTo(1250,y+360);c.lineTo(-1200,y+360);c.fill()
    c.shadowColor=col;c.shadowBlur=18;c.strokeStyle=col;c.lineWidth=3;c.stroke();c.shadowBlur=0
   }
   c.globalCompositeOperation='lighter'
   for(let j=0;j<200;j++){
    c.fillStyle=j%3?mid+'80':shine+'ab';c.fillRect(Math.sin(135*j)*1200,Math.cos(23*j)*934,Math.abs(Math.sin(53*j)*280),.85+j%2)
   }
  }else{
   c.rotate(-.42+idx*.12)
   for(let j=0;j<12;j++){
    c.save();c.translate(-130+idx*33,-305+83*j)
    c.rotate(-.13+j*.043)
    const grad=c.createLinearGradient(-210,-360,150,280)
    for(const [at,col] of [[0,deep],[.19,mid],[.32,shine],[.44,mid],[.7,deep],[1,'#02051b']])grad.addColorStop(at,col)
    c.beginPath();c.moveTo(-1300,120)
    c.bezierCurveTo(-600,380-j*50,-440,-550+j*9,60,-164+j*20)
    c.bezierCurveTo(450,170+j*23,670,10-j*12,1310,-550)
    c.lineTo(1350,1450);c.lineTo(-1350,1450);c.closePath()
    c.shadowColor=deep;c.shadowBlur=58;c.fillStyle=grad;c.fill()
    c.strokeStyle=shine;c.lineWidth=3;c.stroke();c.restore()
   }
  }
  const glare=c.createRadialGradient(-470,-430,0,-470,-430,900)
  glare.addColorStop(0,'#ffffff38');glare.addColorStop(1,'#ffffff00')
  c.fillStyle=glare;c.fillRect(-1300,-1300,2600,2600)
 })
}
function keyboard(parent,gaming,accent,compact){
 const keyCap=metal('#080810',.13,.39)
 const keyboard=group(parent,0,0,-.043)
 const keyW=.0205
 box(keyboard,metal('#101016'),0,0,0,.315,.002,.117,.001)
 const base=texture(1500,600,(c,w,h)=>{
  const grad=c.createLinearGradient(0,h,w,0)
  for (const [at,col] of [[0,'#ff2e4e'],[.25,'#be46ff'],[.52,'#008aff'],[.78,accent],[1,'#8dffdf']])grad.addColorStop(at,col)
  c.fillStyle=gaming?grad:'#606576';c.fillRect(0,0,w,h)
 })
 plane(keyboard,basic('white',{map:base}),0,.0011,0,.308,.113,-Math.PI/2)
 const labels=texture(1536,604,(c,w,h)=>{
  c.font='500 23px Arial';c.fillStyle='white';c.textAlign='center';c.textBaseline='middle'
  const rows=['esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ins del','~ 1 2 3 4 5 6 7 8 9 0 - = ←','tab Q W E R T Y U I O P [ ] |','caps A S D F G H J K L : " enter','shift Z X C V B N M , . / shift','fn ctrl alt cmd _ alt ctrl ◀ ▲ ▶']
  rows.forEach((line,j)=>{
   const keys=line.split(' ')
   const units=keys.map((l,i)=>l==='_'?5.7:j===0?1:l.length>1?(l==='shift'?2:1.49):1)
   const sum=units.reduce((a,b)=>a+b)
   let left=0
   units.forEach((size,i)=>{
    const x=(left+size/2)/sum
    const z=(j+.5)/6
    box(keyboard,keyCap,(x-.5)*keyW*15,.00245,(z-.5)*.113,size/sum*.3075-.0012,.0027,.0174,compact?0:.0012)
    if(keys[i]!=='_')c.fillText(keys[i],w*x,h*z)
    left+=size
   })
  })
 })
 plane(keyboard,basic('#ffffff',{map:labels,transparent:true}),0,.00385,0,.3075,.113,-Math.PI/2)
}
export function laptop(scene,slug,logos,compact=false){
 const [body,,accent,,,brand]=models[slug]
 const gaming=['samurai','dragon','pulse','neon'].includes(slug)
 const height=gaming?.022:.013
 const root=group(scene)
 const metalBody=metal(body,.71,.285), edge=metal(body,.92,.16)
 const black=metal('#10121b',.4,.36),voidMat=basic('#03050c')
 const chassis=group(root,0,-.109,0)
 box(chassis,black,0,.001,0,.344,.005,.224,.002)
 box(chassis,metalBody,0,height/2+.001,0,.352,height,.23,.005)
 box(chassis,edge,0,height-.001,0,.3525,.00065,.2304,.0002)
 box(chassis,black,0,.004,.114,.056,.002,.002)
 const deck=group(chassis,0,height+.001,0)
 keyboard(deck,gaming,accent,compact)
 const tx=gaming?-.018:0
 box(deck,edge,tx,.0001,.063,.13,.0008,.079,.00035)
 box(deck,metalBody,tx,.00048,.063,.128,.00035,.077)
 if(slug==='dune')box(deck,basic('#de1020'),-.004,.005,-.042,.006,.004,.006,.0018)
 for(let side of [-1,1]){
  for(let i=0;i<3;i++)box(deck,black,side*.164,.00025,-.046+.0013*i,.0012,.0005,.089)
  for(let i=0;i<2;i++){
   box(chassis,black,side*.176,height*.52,-.024+i*.025,.001,.005,.016,.0004)
   box(chassis,metal('#597491'),side*.1766,height*.52,-.024+i*.025,.00035,.0012,.012)
  }
  if(gaming){
   for(let j=0;j<13;j++)box(chassis,voidMat,side*.176,height*.52,-.095+j*.0043,.001,.009,.0026)
   for(let j=0;j<26;j++)box(chassis,voidMat,side*(.049+j*.0045),height*.47,-.115,.0025,.01,.001)
  }
  box(deck,edge,side*.124,.001,-.107,.061,.009,.012,.003)
 }
 if(gaming){
  const rgb=texture(512,8,(c,w,h)=>{
   const g=c.createLinearGradient(0,0,w,0)
   g.addColorStop(0,'#ff335e');g.addColorStop(.36,'#c53aff');g.addColorStop(.7,'#24d5ff');g.addColorStop(1,accent)
   c.fillStyle=g;c.fillRect(0,0,w,h)
  })
  plane(chassis,basic('white',{map:rgb}),0,height*.37,.1153,.335,.00165)
 }
 const hinge=group(deck,0,.003,-.105)
 hinge.rotation.x=-.245
 box(hinge,metalBody,0,.115,0,.351,.23,.007,.0033)
 box(hinge,black,0,.115,.0034,.349,.228,.002,.001)
 plane(hinge,basic('white',{map:wallpaper(slug)}),0,.118,.0045,.340,.211)
 if(slug==='sky')box(hinge,black,0,.222,.0046,.033,.006,.0006)
 place(hinge,new T.Mesh(new T.CircleGeometry(.0015,24),basic('#383d4c')),0,.225,.00495)
 if(logos[brand]){
  const mark=plane(hinge,logos[brand],0,.119,-.0036,.052,.052)
  mark.rotation.y=Math.PI
  if(brand==='asus'||brand==='acer')plane(hinge,logos[brand],0,.007,.0047,.028,.028)
 }
 return {root,hinge}
}
export async function logoMaps(data){
 const materials={}
 await Promise.all(Object.entries(data).map(async ([k,src])=>{
  const img=new Image();img.src=src;await img.decode()
  materials[k]=basic('#f9fafc',{transparent:true,map:texture(512,512,c=>{c.drawImage(img,0,0,512,512);c.globalCompositeOperation='source-in';c.fillStyle='white';c.fillRect(0,0,512,512)})})
 }))
 return materials
}
