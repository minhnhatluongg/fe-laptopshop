import * as T from 'three'
import {laptop as detailedLaptop} from './device.mjs'
import { RoundedBoxGeometry } from 'addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'addons/environments/RoomEnvironment.js'
import { Reflector } from 'addons/objects/Reflector.js'

const scene=new T.Scene(), camera=new T.PerspectiveCamera(61,16/9,.018,90)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1920,1080)
scene.background=new T.Color('#110905')
scene.fog=new T.FogExp2('#442416',.016)
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture
scene.environmentIntensity=.13
scene.add(new T.HemisphereLight('#fff3dc','#bd6a40',.44))
function light(x,y,z,c,p,d){
 const l=new T.PointLight(c,p,d,1.6);l.position.set(x,y,z);scene.add(l)
}
for(let z of [5.4,1.55,-2.3,-6.15])light(0,3.4,z,'#ffe5c6',7,6)
light(-2.7,2.4,-2.7,'#7bbfff',2.5,3)
light(0,3,-8,'#ff9454',4,5)
const flat=(color,opts={})=>new T.MeshBasicMaterial({color,...opts})
const mat=(color,metalness=.12,roughness=.45,map=null)=>new T.MeshStandardMaterial({color,metalness,roughness,map})
const add=(obj,x,y,z,parent=scene)=>{obj.position.set(x,y,z);parent.add(obj);return obj}
const group=(...args)=>add(new T.Group(),...args)
const geo=new T.BoxGeometry(),plane=new T.PlaneGeometry()
function box(x,y,z,w,h,d,m,parent,r=0){
 const mesh=add(new T.Mesh(r?new RoundedBoxGeometry(w,h,d,2,r):geo,m),x,y,z,parent)
 if(!r)mesh.scale.set(w,h,d)
 return mesh
}
function face(x,y,z,w,h,m,parent,rx=0){
 const mesh=add(new T.Mesh(plane,m),x,y,z,parent)
 mesh.rotation.x=rx;mesh.scale.set(w,h,1);return mesh
}
function texture(w,h,fn){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d');fn(ctx,w,h)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map
}
let seed=253
function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
function woodMap(w,h){
 return texture(1024,1024,(c,W,H)=>{
  c.fillStyle='#966342';c.fillRect(0,0,W,H)
  for(let i=0;i<8000;i++){
   c.fillStyle=rnd()>.5?'#ffcd9216':'#15070116'
   c.fillRect(rnd()*W,rnd()*H-H*.3,1+rnd()*6,rnd()*H*.6)
  }
 })
}
const wood=mat('#ca936c',.04,.55,woodMap()),ebony=mat('#653c2b',.1,.49,woodMap())
const walnut=mat('#926454',.06,.48,woodMap())
const copper=mat('#cd8752',.77,.28),champagne=mat('#ffd2ad',.64,.26),black=mat('#191819',.45,.32)
const silver=mat('#bdc0c3',.77,.29),metal=mat('#484447',.7,.29),glass=mat('#141417',.27,.22)
const led=flat('#ffe7ba'),strip=flat('#ffa461'),white=flat('#fff6e8')
const glowMap=texture(128,128,(c,w,h)=>{
 let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'white');g.addColorStop(.34,'#ffffff69');g.addColorStop(1,'#fff0')
 c.fillStyle=g;c.fillRect(0,0,w,h)
})
const glow=flat('#ff8232',{map:glowMap,transparent:true,opacity:.63,blending:T.AdditiveBlending,depthWrite:false})
const pool=flat('#ffaf6b',{map:glowMap,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false})
const shadow=flat('#000000',{map:glowMap,transparent:true,opacity:.91,depthWrite:false})
const floorY=-Math.PI/2
const logoTex=async src=>{
 const img=new Image(); img.src=src;await img.decode()
 return img
}
const logos={}, names=['apple','asus','msibusiness','lenovo','dell','hp','acer','razer']
await Promise.all(names.map(async name=>{
 const svg=await (await fetch('/simple-icons/icons/'+name+'.svg')).text()
 const img=await logoTex('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg width="768" height="768" fill="#fff6ec" ')))
 logos[name]=flat('white',{map:texture(768,768,c=>c.drawImage(img,0,0,768,768)),transparent:true})
}))
const mark=await logoTex('/images/logo/laptopshop-dark.png')
const logo=flat('white',{map:texture(1800,388,c=>c.drawImage(mark,0,0,1800,388)),transparent:true})
function label(s,size=70,fg='#fff4de',bg='transparent'){
 return flat('white',{transparent:true,map:texture(1024,160,(c,w,h)=>{
 c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle=fg;c.font='bold '+size+'px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(s,w/2,h/2)
 })})
}
const wallpapers=[]
for(let k=0;k<8;k++){
 const sets=[['#0a143e','#166eff','#73faff'],['#21002b','#ac14c8','#ffd39b'],['#33040c','#ff380e','#ffc870'],['#01172c','#00988f','#a6ffdf'],['#180741','#5031ff','#c5b3ff'],['#110435','#db1765','#ffb33f'],['#101731','#4266fe','#ffdab7'],['#191a61','#008add','#affff2']]
 wallpapers.push(flat('white',{map:texture(1024,640,(c,w,h)=>{
  const [a,b,d]=sets[k]
  let g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,b);g.addColorStop(.46,a);g.addColorStop(.85,b);g.addColorStop(1,d);c.fillStyle=g;c.fillRect(0,0,w,h)
  for(let j=0;j<9;j++){
   c.save();c.translate(w*.5,320+j*37);c.rotate(-.5+j*.04+k*.023+Math.sin(k*9)*.5)
   let g=c.createLinearGradient(0,-170,18,210);g.addColorStop(0,d);g.addColorStop(.27,b);g.addColorStop(.84,a);g.addColorStop(1,b)
   c.fillStyle=g;c.strokeStyle=d;c.lineWidth=2;c.beginPath();c.moveTo(-800,10);c.bezierCurveTo(-300,180-j*70,80,-320+j*37,300,-85+j*2);c.bezierCurveTo(520,165-j*71,590,90,800,-390);c.lineTo(880,800);c.lineTo(-850,800);c.closePath();c.fill();c.stroke();c.restore()
  }
 })}))
}
const keys=flat('#ffffff',{map:texture(1024,366,(c,w,h)=>{
 c.fillStyle='#222125';c.fillRect(0,0,w,h)
 for(let j=0;j<6;j++)for(let i=0;i<15;i++){
  if(j===5&&i>3&&i<10)continue
  const x=4+i*68,y=5+j*60;
  c.fillStyle='#7b797e';c.beginPath();c.roundRect(x,y,j===5&&i===3?466:58,52,6);c.fill()
  c.fillStyle='#100f13';c.beginPath();c.roundRect(x+1,y+1,j===5&&i===3?464:56,49,5);c.fill()
  c.fillStyle='#e5dfdd';c.font='14px Arial';c.fillText(['●1234567890–=←',' QWERTYUIOP{}',' ASDFGHJKL:',' ZXCVBNM<>'][j-1]?.[i]||'–',x+14,y+20)
 }
})})
const tag=flat('white',{map:texture(400,240,(c,w,h)=>{
 c.fillStyle='#f6f0df';c.fillRect(0,0,w,h);c.fillStyle='#111';c.font='bold 30px Arial';c.fillText('LaptopShop',22,49)
 for(let i=0;i<6;i++) c.fillRect(24,84+20*i,105+rnd()*113,6)
 for(let i=0;i<19;i++)for(let j=0;j<19;j++)if(rnd()>.5)c.fillRect(263+i*6,86+j*6,6,6)
})})
function laptop(parent,x,y,z,ry,k,scale=1){
 const g=group(x,y,z,parent);g.rotation.y=ry;g.scale.setScalar(scale)
 const m=k%3===0?silver:metal
 face(0,.001,0,1.29,.94,shadow,g,floorY)
 face(0,.002,0,.99,.72,shadow,g,floorY)
 face(0,.002,.207,.99,.108,shadow,g,floorY)
 box(0,.026,0,.64,.032,.429,m,g,.011)
 box(0,.024,.214,.115,.006,.002,black,g)
 face(0,.043,-.067,.586,.21,keys,g,floorY)
 box(0,.042,.119,.234,.139*.015,.133,black,g)
 box(0,.044,.119,.229,.002,.128,m,g)
 for(let i=-1;i<=1;i++)box(.32,.026,.055*i,.003,.011,.031,black,g)
 const lid=group(0,.04,-.195,g)
 lid.rotation.x=-.22
 box(0,.205,0,.64,.413,.021,m,lid,.009)
 face(0,.205,.011,.633,.403,flat('#08080a'),lid)
 face(0,.211,.012,.611,.374,wallpapers[k%8],lid)
 if(k===1)face(0,.014,.012,.077,.077,logos.asus,lid)
 box(0,.404,.012,.014,.005,.002,metal,lid)
 face(0,.206,-.011,.105,.105,logos[names[k%8]],lid).rotation.y=Math.PI
 box(.368,.01,.103,.09,.012,.062,champagne,g)
 face(.368,.017,.103,.088,.055,tag,g,floorY)
}
const roof=group(0,0,0)
const mirror=new Reflector(new T.PlaneGeometry(13.4,18.6),{color:0x525252,textureWidth:768,textureHeight:432,multisample:2})
mirror.rotation.x=floorY;scene.add(mirror)
const tiles=texture(1024,1024,(c,w,h)=>{
 c.fillStyle='#3b312c';c.fillRect(0,0,w,h)
 for(let i=0;i<65000;i++){c.fillStyle=rnd()>.5?'#fff2':'#0002';c.fillRect(rnd()*w,rnd()*h,1,1)}
 c.strokeStyle='#181311';c.lineWidth=5;c.strokeRect(0,0,w,h)
})
tiles.wrapS=tiles.wrapT=T.RepeatWrapping;tiles.repeat.set(10,14)
const floor=mat('#ebded5',.42,.5,tiles);floor.transparent=true;floor.opacity=.83
face(0,.003,0,13.4,18.6,floor,scene,floorY).renderOrder=-1
box(0,-.18,0,13.6,.35,18.8,black)
box(0,-.11,0,13.62,.036,18.82,strip)
box(0,4.22,0,13.4,.2,18.6,black,roof)
for(let i=-34;i<=34;i++)box(i*.19,4.02,0,.117,.18,18.5,i%4?walnut:wood,roof)
for(const s of [-1,1]){
 for(let x of [1.19,3.82,6.05]){
  box(s*x,3.90,0,.103,.12,18.4,copper,roof)
  box(s*x,3.833,0,.068,.016,18.4,led,roof)
  face(s*x,3.821,0,1.18,26,glow,roof,Math.PI/2)
 }
 box(s*1.09,.009,0,.017,.008,18.5,strip)
 box(s*1.15,.008,0,.028,.008,18.5,copper)
}
box(0,2,-9.25,13.4,4,.2,ebony)
for(let i=-49;i<=49;i++)box(i*.132,2,-9.09,.078,4,.08,i%2?wood:walnut)
face(0,.5,-7.651,2.1,.45,logo)
box(0,.49,-8.16,4.9,.96,1,walnut,scene,.06)
box(0,1,-8.16,4.98,.08,1.03,wood,scene,.025)
box(0,.904,-7.65,4.79,.024,.01,led)
for(let s of [-1,1])laptop(scene,s*1.35,1.04,-8.12,-s*.17,0)
const poster=async name=>{
 const img=await logoTex('/images/popout/'+name+'.webp')
 return flat('white',{map:texture(1024,576,c=>c.drawImage(img,0,0,1024,576))})
}
const ads=await Promise.all(['office','gaming','studio'].map(poster))
for(let s of [-1,1]){
 const side=group(s*6.57,0,0);side.rotation.y=-s*Math.PI*.5
 box(0,2,0,18.6,4,.23,ebony,side)
 for(let i=-66;i<=66;i++) box(i*.14,2,.144,.094,4,.11,i%4?walnut:wood,side)
 for(let i=0;i<4;i++){
  const z=[5.4,1.55,-2.3,-6.15][i],k=(s===1?[4,5,6,7]:[0,3,1,2])[i],x=z*s
  const wall=group(x,0,.2,side)
  box(0,2,0,3.48,3.7,.1,black,wall,.04)
  face(0,1.97,.065,3.15,1.83,ads[(k+1)%3],wall)
  box(0,3.35,.066,3.2,.75,.03,ebony,wall)
  const sz=[.56,1.65,1.5,1.68,.62,.61,1.54,.65][k]
  face(0,3.35,.091,sz,sz,logos[names[k]],wall)
  for(const j of [-1,1]){
   box(j*1.78,2,.084,.031,3.82,.034,led,wall)
   face(j*1.78,2,.126,.68,5.96,glow,wall)
  }
  box(0,.5,.44,3.38,.98,.86,walnut,wall)
  box(0,.99,.46,3.46,.07,.9,champagne,wall)
  box(0,.884,.886,3.28,.023,.01,strip,wall)
  for(let j=-1;j<=1;j++)laptop(wall,j*1.08,1.026,.52,-j*.19,(k+j+8)%8,.86)
  const table=group(s*2.24,0,z);table.rotation.y=-s*Math.PI*.5
  face(0,.009,0,5.4,3.9,shadow,table,floorY)
  face(0,.01,0,4.8,2.8,shadow,table,floorY)
  box(0,.405,0,2.91,.77,1.06,ebony,table,.045)
  box(0,.06,0,2.92,.052,1.08,strip,table)
  box(0,.435,0,3.005,.62,1.175,walnut,table,.036)
  for(let j=-20;j<=20;j++)box(j*.071,.437,.59,.039,.583,.04,wood,table)
  box(0,.79,0,3.16,.054,1.27,led,table,.02)
  box(0,.867,0,3.32,.128,1.44,wood,table,.035)
  box(0,.937,0,3.28,.024,1.4,champagne,table,.01)
  face(0,.013,0,5.7,3.2,pool,table,floorY)
  for(let j=-1;j<=1;j++){
   if(i===2&&s===-1&&j===0){
    const {root}=detailedLaptop(table,'amber',logos)
    root.scale.setScalar(2.06)
    root.position.set(0,1.18,.245)
    face(0,.954,.245,1.38,1.07,shadow,table,floorY)
    face(.46,.964,.36,.123,.076,tag,table,floorY)
   }else laptop(table,j*1.04,.95,.245,-j*.23,j===0?k:(8+k+j*2)%8,j===0?1.17:.96)
   laptop(table,j*1.04,.95,-.354,Math.PI,k,.78)
  }
  const sign=group(s*2.29,2.4,z,roof)
  sign.rotation.y=-s*.38;sign.scale.set(.84,.84,.84)
  for(let j of [-1,1])box(j*.72,1.14,0,.018,1.97,.018,champagne,sign)
  box(0,0,0,1.96,.784,.075,copper,sign,.026)
  box(0,0,.034,1.926,.751,.036,black,sign,.018)
  face(0,0,.055,sz*.87,sz*.87,logos[names[k]],sign)
 }
}
const clamp=x=>Math.max(0,Math.min(1,x))
function smooth(x){x=clamp(x);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+(b-a)*t
window.showroomPoster=()=>{
 camera.position.set(-.67,1.47,5.14)
 camera.lookAt(1.1,1.52,-2.8)
 camera.fov=65
 camera.updateProjectionMatrix()
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL('image/png')
}
window.frame=t=>{
 const travel=smooth(t/3.42),turn=smooth((t-2.4)/1.22),rise=smooth((t-4.45)/1.51)
 let x=-.96*turn-.056*smooth((t-3.62)/.83),y=mix(1.57,1.452,turn),z=mix(8.68,-2.3,travel)
 const yaw=turn*Math.PI*.5,pitch=.045+.193*turn
 const r=rise
 camera.position.set(mix(x,5.85,r),mix(y,20.5,r),mix(z,8.55,r))
 camera.rotation.order='YXZ'
 camera.rotation.set(-mix(pitch,1.136,smooth((t-4.46)/1.48)),mix(yaw,.596,smooth((t-4.48)/1.49)),0)
 camera.fov=mix(60-8*turn,61,r)
 camera.updateProjectionMatrix()
 roof.visible=camera.position.y<2.27
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL('image/jpeg',.97)
}
