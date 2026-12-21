import * as T from 'three'
import { studioLights, laptop, models, logoMaps, radial, plane } from './device.mjs'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const limit=(x,min,max)=>Math.max(min,Math.min(max,x))
const template=document.createElement('template')
template.innerHTML=`
<style>
 :host{display:block;position:relative;border-radius:16px;overflow:hidden;isolation:isolate;background:radial-gradient(ellipse at 48% 40%,#fff,#edf2ff 86%);color:#122448;font:500 14px/1.2 system-ui,sans-serif}
 canvas{display:block;width:100%;height:calc(100% - 50px);cursor:grab;touch-action:none}
 canvas:active{cursor:grabbing}
 :focus-visible{outline:3px solid #364ff2;outline-offset:-3px}
 div{display:flex;position:absolute;bottom:6px;left:0;width:100%;gap:5px;justify-content:center}
 button{cursor:pointer;border-radius:12px;background:white;color:inherit;border:1px solid #cdd6ea;min-width:40px;height:40px;font:600 18px/1 system-ui}
 button:hover{color:#364ff2;border-color:currentColor}
 button:nth-child(3){font-size:13px;padding:0 10px}
 p{position:absolute;top:10px;left:0;width:100%;text-align:center;margin:0;font-size:12px;pointer-events:none}
</style>
<canvas tabindex="0" aria-label="Kéo để xoay laptop hoặc dùng các phím mũi tên"></canvas>
<p>Kéo để xoay 360°</p>
<div>
 <button aria-label="Xoay trái" title="Xoay trái">↶</button>
 <button aria-label="Xoay phải" title="Xoay phải">↷</button>
 <button title="Khôi phục góc ban đầu">Đặt lại</button>
 <button aria-label="Thu nhỏ" title="Thu nhỏ">−</button>
 <button aria-label="Phóng to" title="Phóng to">+</button>
</div>`
const materials=logoMaps(BRAND_ICONS)
class ProductTurntable extends HTMLElement{
 constructor(){
  super()
  this.attachShadow({mode:'open'}).append(template.content.cloneNode(true))
 }
 async connectedCallback(){
  const slug=this.getAttribute('model')
  const canvas=this.shadowRoot.querySelector('canvas')
  const abort=new AbortController()
  const options={signal:abort.signal}
  let renderer,frame,observer
  const scene=new T.Scene()
  this.release=()=>{
   abort.abort()
   cancelAnimationFrame(frame)
   observer?.disconnect()
   scene.traverse(obj=>{
    if(obj.isMesh){obj.geometry.dispose();obj.material.map?.dispose();obj.material.dispose()}
   })
   scene.environment?.dispose()
   renderer?.dispose()
   renderer?.forceContextLoss()
  }
  const fail=()=>{
   this.dispatchEvent(new Event('modelerror'))
  }
  try{
   const logos=await materials
   if(abort.signal.aborted)return
   renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
   renderer.setPixelRatio(Math.min(2,devicePixelRatio))
   studioLights(scene,renderer)
   const brand=this.getAttribute('brand')
   const casingLogos=brand ? { [models[slug][5]]: logos[brand] } : logos
   const {root}=laptop(scene,slug,casingLogos)
   plane(scene,radial('#132144',.38),0,-.112,0,.56,.375,-Math.PI/2)
   const camera=new T.PerspectiveCamera(30,1,.012,10)
   let yaw=models[slug][4],pitch=.31,zoom=1
   let renderedYaw=yaw+(reduced.matches?0:.44)
   let renderedPitch=pitch,renderedZoom=zoom,distance=1,drag=null
   function draw(){
    frame=0
    const k=reduced.matches||drag?1:.21
    renderedYaw+=(yaw-renderedYaw)*k
    renderedPitch+=(pitch-renderedPitch)*k
    renderedZoom+=(zoom-renderedZoom)*k
    root.rotation.y=renderedYaw
    camera.position.set(0,Math.sin(renderedPitch)*distance/renderedZoom,Math.cos(renderedPitch)*distance/renderedZoom)
    camera.lookAt(0,0,0)
    renderer.render(scene,camera)
    if(Math.abs(renderedYaw-yaw)+Math.abs(renderedPitch-pitch)+Math.abs(renderedZoom-zoom)>.001)queue()
   }
   function queue(){if(!frame)frame=requestAnimationFrame(draw)}
   function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    camera.aspect=w/h
    distance=Math.max(.86,1.03/camera.aspect)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    queue()
   }
   observer=new ResizeObserver(resize);observer.observe(canvas);resize()
   const actions=[
    ()=>yaw-=Math.PI/4,()=>yaw+=Math.PI/4,
    ()=>{yaw=models[slug][4];pitch=.31;zoom=1},
    ()=>zoom=limit(zoom-.2,.8,1.8),()=>zoom=limit(zoom+.2,.8,1.8),
    ()=>pitch=limit(pitch+.14,.02,1.42),()=>pitch=limit(pitch-.14,.02,1.42)
   ]
   this.shadowRoot.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{actions[i]();queue()})
   canvas.onkeydown=e=>{
    const ix=['ArrowLeft','ArrowRight','Home','-','+','ArrowUp','ArrowDown'].indexOf(e.key)
    if(ix<0)return
    e.preventDefault()
    actions[ix]();queue()
   }
   canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw,pitch}
   }
   canvas.onpointermove=e=>{
    if(!drag)return
    yaw=drag.yaw+(e.clientX-drag.x)/canvas.clientWidth*2*Math.PI
    pitch=limit(drag.pitch+(e.clientY-drag.y)*.008,.02,1.42)
    queue()
   }
   canvas.onlostpointercapture=()=>{drag=null}
   canvas.addEventListener('webglcontextlost',fail,options)
  }catch{fail()}
 }
 disconnectedCallback(){this.release?.()}
}
if(!customElements.get('laptop-model'))customElements.define('laptop-model',ProductTurntable)
