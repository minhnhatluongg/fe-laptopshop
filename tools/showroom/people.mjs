import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {basic,box,group,metal,plane,radial,texture} from './device.mjs'

// CC BY 4.0, vinish.dev. See people/CREDITS.txt for the four original skinned meshes.
const kin = {
 man:'casual-man', woman:'casual-woman', host:'business-man', advisor:'business-woman'
}
const v=(...components)=>new T.Vector3(...components)
const align=(from,to)=>new T.Quaternion().setFromUnitVectors(from.clone().normalize(),to.normalize())
const idle=[[.05,-1,.12],[-.07,-1,.16]]
const actions={
 rest:idle,
 listen:[[.1,-1,.12],[-.82,-.35,.62]],
 laptop:[[.02,-1,.33],[-.1,-.21,1]],
 present:[[.14,-1,.44],[-.3,.11,1]],
 explain:[[.22,-1,.24],[.35,.43,1]],
 desk:[[.07,-1,.25],[-.36,.17,1]],
 tablet:[[.09,-1,.31],[-.42,.1,1]]
}

function aimArm(body,side,action){
 const sign=side==='L'?1:-1
 const shoulder=body.getObjectByName('UpperArm_'+side)
 const elbow=body.getObjectByName('LowerArm_'+side)
 const wrist=body.getObjectByName('Hand_'+side)
 const [a,b]=actions[action]
 const upper=align(elbow.position,v(sign*a[0],a[1],a[2]))
 const fore=align(wrist.position,v(sign*b[0],b[1],b[2]))
 shoulder.quaternion.copy(upper)
 elbow.quaternion.copy(upper).invert().multiply(fore)
 return {elbow,base:elbow.quaternion.clone(),speaks:['present','explain'].includes(action)}
}
function addBag(chest,color){
 const textile=metal(color,.02,.78)
 const trim=metal('#2a2627',.06,.57)
 box(chest,textile,0,-.037,-.185,.286,.394,.151,.058)
 box(chest,trim,0,-.105,-.264,.238,.174,.042,.018)
 box(chest,metal('#bb815a'),0,-.055,-.289,.06,.028,.006,.003)
 for(const s of [-1,1]){
  const curve=new T.CatmullRomCurve3([v(s*.095,.134,-.158),v(s*.124,.216,-.05),v(s*.129,.196,.063),v(s*.131,.078,.111),v(s*.13,-.091,.075),v(s*.113,-.182,-.144)])
  chest.add(new T.Mesh(new T.TubeGeometry(curve,16,.014,6),trim))
 }
}
function addTablet(chest){
 const slate=group(chest,0,-.018,.388)
 slate.rotation.x=-.53
 box(slate,metal('#292a34'),0,0,0,.232,.163,.012,.006)
 plane(slate,basic('#435672'),0,0,-.007,.215,.147).rotation.y=Math.PI
 box(slate,basic('#dedde6'),0,0,.007,.026,.015,.002)
}

export async function populateAisle(scene,assets){
 const loader=new GLTFLoader()
 const models={}
 let walkingClip
 await Promise.all(Object.entries(kin).map(async ([key,name])=>{
  const bytes=Uint8Array.from(atob(assets.people[name]),c=>c.charCodeAt(0))
  const gltf=await loader.parseAsync(bytes.buffer,'')
  models[key]=gltf.scene
  if(key==='man')walkingClip=gltf.animations.find(a=>a.name==='Walk')
 }))
 const card=basic('white',{map:texture(320,152,(c,w,h)=>{
  c.fillStyle='#fafaf8';c.fillRect(0,0,w,h)
  c.fillStyle='#374aff';c.fillRect(0,0,w,96)
  c.font='bold 49px Arial';c.fillStyle='white';c.fillText('Laptop',21,68)
  c.fillStyle='#ffdb3a';c.fillText('Shop',187,68)
  c.fillStyle='#101d37';c.font='bold 29px Arial';c.fillText('TƯ VẤN VIÊN',57,135)
 })})
 const cloth=metal('#244bca',.12,.56)
 const darkShadow=radial('#130b08',.76),footShadow=radial('#120704',.83)
 const people=[]
 function person(kind,x,z,yaw,style={}){
  const {height=1,top,staff=false,lean=.04,gaze=.15,head=0,right='rest',left='rest',bag}=style
  const root=group(scene,x,.009,z)
  const body=clone(models[kind])
  body.rotation.y=yaw;body.scale.setScalar(height)
  root.add(body)
  const chest=body.getObjectByName('Chest'),neck=body.getObjectByName('Neck')
  const spine=body.getObjectByName('Spine')
  const arms=[aimArm(body,'R',right),aimArm(body,'L',left)]
  body.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material=o.material.clone()
   o.userData.owned=true
   o.userData.wasTransparent=m.transparent
   if(top&&/^(Suit|Tee|Knit)/.test(m.name))m.color.set(top)
   if(style.hair&&/^Hair_/.test(m.name))m.color.set(style.hair)
   if(/^(Tie_|Shirt_)/.test(m.name))m.color.set(top||'#283662')
   if(m.name.startsWith('Face_'))m.map.anisotropy=4
   m.roughness=Math.max(.48,m.roughness)
   if(m.name.startsWith('Face_'))m.emissive.setRGB(.044,.024,.014)
  })
  if(staff){
   const y=kind==='advisor'?.038:.057
   const strap=metal('#e5ae36',.22,.47)
   for(const s of [-1,1]){
    const cord=new T.CatmullRomCurve3([v(s*.069,.198,-.012),v(s*.073,.196,.052),v(s*.058,.163,.11),v(s*.012,y+.014,.142)])
    chest.add(new T.Mesh(new T.TubeGeometry(cord,10,.005,6),strap))
   }
   box(chest,cloth,0,y+.026,.144,.016,.023,.005)
   plane(chest,card,0,y,.151,.091,.05)
  }
  if(style.glasses){
   const head=body.getObjectByName('Head')
   const rim=metal('#31262b',.21,.42)
   for(const s of [-1,1]){
    const lens=new T.Mesh(new T.TorusGeometry(.026,.0023,6,24),rim)
    lens.position.set(s*.033,.067,.124)
    lens.scale.y=.81
    head.add(lens)
    box(head,rim,s*.068,.073,.072,.003,.003,.117).rotation.y=-s*.15
   }
   box(head,rim,0,.07,.124,.017,.003,.003)
  }
  if(bag)addBag(chest,bag)
  if(left==='tablet')addTablet(chest)
  plane(root,darkShadow,0,.003,0,1.18,.73,-Math.PI/2)
  for(const s of [-1,1])plane(body,footShadow,.105*s,.006,.037,.28,.47,-Math.PI/2)
  const phase=people.length*2.49
  people.push({root,spine,chest,neck,arms,lean,gaze,head,phase})
  return body
 }
 // At the displays, staff stand opposite the customer or beside the end of the counter.
 const uniform='#244fbe'
 person('woman',-.94,8.59,-1.91,{height:1.01,top:'#c79655',hair:'#281b16',lean:.13,gaze:.29,bag:'#724338',left:'laptop'})
 person('man',-.87,7.68,-.76,{staff:true,top:uniform,height:.974,left:'present',head:.14,gaze:.17})
 person('host',.91,8.16,1.35,{top:'#465369',height:.977,right:'tablet',left:'tablet',head:.14,gaze:.42,glasses:true})
 person('advisor',2.91,8.56,-1.85,{staff:true,top:uniform,left:'present',gaze:.26})
 person('man',.95,5.01,1.94,{bag:'#263341',top:'#647768',lean:.16,right:'laptop',gaze:.39})
 person('woman',.84,4.16,1.06,{top:'#d1c3ae',height:.976,head:-.23,right:'listen'})
 person('host',-2.97,4.86,1.85,{staff:true,height:1.03,top:'#24376a',right:'present',gaze:.25})
 person('woman',-.89,4.31,-1.29,{top:'#9e4642',lean:.08,gaze:.19,head:.21})
 person('man',-.94,.82,-1.77,{right:'laptop',top:'#d0c6aa',gaze:.45,lean:.2})
 person('advisor',-.81,-.08,-.73,{staff:true,top:'#173d95',height:1.028,left:'present',head:.22})
 person('man',.94,-.65,1.35,{height:.96,top:'#753437',bag:'#2f2425',head:-.3,gaze:.24})
 person('man',2.95,-.18,-1.73,{staff:true,top:uniform,right:'explain'})
 person('woman',.98,-3.18,1.61,{top:'#456771',hair:'#2f201c',left:'laptop',lean:.15,gaze:.37})
 person('host',-.9,-3.26,-1.62,{height:.95,top:'#34363e',right:'listen',gaze:.38})
 person('man',-2.91,-3.55,1.46,{top:uniform,staff:true,left:'present',height:1.018})
 // Keep guests out of the camera path as the visitor approaches reception.
 person('host',.62,-8.64,.50,{top:'#1538a2',staff:true,head:.11,gaze:.18,left:'tablet',right:'tablet',glasses:true,hair:'#231914'})
 person('advisor',-.54,-8.62,.12,{staff:true,top:uniform,height:1.035,left:'present',right:'desk',gaze:.035,head:.07})
 person('woman',1.065,-7.35,-2.51,{bag:'#20334c',top:'#d79546',height:.998,hair:'#231c19',right:'listen',head:-.12,gaze:.025})

 // A single through route keeps the other half of the aisle open to visitors.
 const guest=person('man',-.36,6.55,-Math.PI,{top:'#2a7568',height:.951,bag:'#343747',gaze:.27})
 const walker=people.at(-1)
 const mixer=new T.AnimationMixer(guest)
 const stride=mixer.clipAction(walkingClip)
 stride.play()

 return (camera,turn,time)=>{
  const phaseTime=time*.001
  const side=Math.abs(turn)
  const seconds=time===null?9:phaseTime
  const stop=T.MathUtils.smoothstep(seconds,6.25,7.26)
  const approach=T.MathUtils.smoothstep(seconds,5.8,7.15)
  const progress=Math.min(1,(seconds-.5*Math.max(0,seconds-6.25)*stop)/6.755)
  walker.root.position.z=6.55-7.92*progress
  walker.root.position.x=-.36-.55*approach
  guest.rotation.y=-Math.PI+1.75*approach
  stride.weight=1-stop
  mixer.setTime(Math.min(seconds,7.26))
  for(const p of people){
   const {root,phase,arms}=p
   const dz=Math.abs(camera.position.z-root.position.z)
   const close=Math.abs(root.position.x)<1.24 && dz<1.89
   // Clear the foreground while the camera swings around a display.
   let opacity=close?1-T.MathUtils.smoothstep(side,.08,.51):1
   if(p===walker)opacity*=T.MathUtils.smoothstep(dz,.72,1.8)
   root.visible=opacity>.02
   if(!root.visible)continue
   if(root.userData.opacity!==opacity){
    root.traverse(o=>{
     if(!o.isMesh)return
     if(o.userData.fullOpacity===undefined)o.userData.fullOpacity=o.material.opacity
     if(!o.userData.owned){
      o.material=o.material.clone()
      o.userData.owned=true
      o.userData.wasTransparent=o.material.transparent
     }
     o.material.transparent=o.userData.wasTransparent||opacity<1
     o.material.opacity=o.userData.fullOpacity*opacity
     o.material.depthWrite=!o.material.transparent
    })
    root.userData.opacity=opacity
   }
   if(p===walker&&stop<1)continue
   const t=phaseTime*(.89+.08*Math.sin(phase))+phase
   p.spine.rotation.x=p.lean+.013*Math.sin(t*1.62)
   p.chest.rotation.y=.042*Math.sin(t*.93)
   p.neck.rotation.set(p.gaze+.043*Math.sin(t*2.2),p.head+.105*Math.sin(t*.79),.032*Math.cos(t))
   for(const arm of arms){
    if(!arm.speaks)continue
    arm.elbow.quaternion.copy(arm.base)
    arm.elbow.rotateX(.13*Math.sin(t*2.17))
    arm.elbow.rotateZ(.064*Math.cos(t*1.83))
   }
  }
 }
}

