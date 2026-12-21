import './viewer.mjs'
import {makeAisle,stops} from './aisle.mjs'
const $=id=>document.getElementById(id)
const assets=ROOM_ASSETS
const format=new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0})
const samples=[
 ['Apple',['MacBook Air 13 M4','sky'],['MacBook Pro 14','dune'],['MacBook Air 15','amber'],['MacBook Pro 16','bloom']],
 ['ASUS',['Zenbook 14 OLED','amber'],['ROG Strix G16','samurai'],['TUF Gaming A15','dragon'],['Vivobook S 14','alpine']],
 ['Lenovo',['IdeaPad Slim 5','alpine'],['ThinkPad E14','dune'],['Legion 5','pulse'],['Yoga Slim 7','bloom']],
 ['Dell',['Inspiron 14 Plus','bloom'],['XPS 13','sky'],['G15 Gaming','samurai'],['Latitude 7450','dune']],
 ['HP',['OMEN Transcend 14','neon'],['Pavilion 15','bloom'],['Envy x360','amber'],['Victus 16','pulse']],
 ['Acer',['Nitro V 15','pulse'],['Swift Go 14','alpine'],['Predator Helios','dragon'],['Aspire 5','sky']],
 ['MSI',['Katana 15','dragon'],['Prestige 14','alpine'],['Raider 18 HX','neon'],['Stealth 16','samurai']],
 ['Razer',['Blade 14','neon'],['Blade 15','samurai'],['Blade 16','pulse'],['Blade 18','dragon']]
].map(([brand,...list])=>({brand,demo:true,items:list.map(([name,model])=>({brand,name,model,img:assets.images[model]}))}))
const lastStop=stops.length-1
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const local=location.protocol==='file:'
const link=path=>local?'http://127.0.0.1:5188'+path:path
if(local)document.querySelectorAll('a[href^="/"]').forEach(a=>a.href=link(a.getAttribute('href')))

async function loadPicks(){
 if(local || new URLSearchParams(location.search).get('preview')==='images')return samples
 try{
  const config=await (await fetch('./config.json',{signal:AbortSignal.timeout(15000)})).json()
  const origin=new URL(config.api||location.origin,location.href).origin
  const res=await fetch(origin+'/api/v1/showroom-picks',{signal:AbortSignal.timeout(10000)})
  if(!res.ok)return samples
  const {data}=await res.json(),brands=new Map()
  for(const p of data){
   if(!p.name||!p.slug||!p.brand)continue
   if(!brands.has(p.brand))brands.set(p.brand,{brand:p.brand,items:[]})
   const items=brands.get(p.brand).items
   const image=p.imageUrl?new URL(p.imageUrl,origin):null
   const price=Number(p.price)*(1-(p.discount||0)/100)
   if(items.length<4)items.push({...p,price,img:image&&/^https?:$/.test(image.protocol)?image.href:assets.logo})
  }
  const ranked=[...brands.values()]
  const extra=samples.filter(g=>!ranked.some(b=>b.brand.toLowerCase()===g.brand.toLowerCase()))
  return [...ranked,...extra].slice(0,samples.length)
 }catch{return samples}
}
function openProduct(p){
 const dialog=$('turntable'),mount=$('mount')
 $('model-title').textContent=p.name
 $('note').textContent=p.model?'Mô hình minh họa · Kéo để xoay 360°':p.brand+' · '+format.format(p.price)
 $('detail').href=link(p.model?'/products?search='+encodeURIComponent(p.name):'/products/'+encodeURIComponent(p.slug))
 $('detail').textContent=p.model?'Tìm máy trong cửa hàng':'Xem sản phẩm'
 function fallback(){
  const pic=new Image()
  pic.alt=p.name;pic.src=p.img
  pic.onerror=()=>{pic.onerror=null;pic.src=assets.logo}
  mount.replaceChildren(pic)
 }
 fallback()
 dialog.showModal()
 if(!p.model)return
 if(customElements.get('laptop-model')){
  const model=document.createElement('laptop-model')
  model.setAttribute('model',p.model)
  model.setAttribute('brand',p.brand.toLowerCase())
  model.addEventListener('modelerror',fallback)
  mount.replaceChildren(model)
 }
}
$('turntable').onclose=()=>$('mount').replaceChildren()
let groups=samples,room,side=0,look=0,active=-1,slot=-1,raf=0,last=0
let distance=0,goal=0
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const stepAt=p=>clamp(Math.round(p),0,lastStop)
function choose(n){
 side=n
 jump(clamp(stepAt(goal),1,lastStop-1),n)
}
function jump(step,n=0){
 side=n
 scrollTo({top:step/lastStop*(document.documentElement.scrollHeight-innerHeight),behavior:'instant'})
 goal=step
 update()
}
function point(index){
 const n=index%2===0?-1:1
 jump(1+Math.floor(index/2),n)
}
function renderShelf(index){
 slot=index
 const g=groups[index]
 $('caption').textContent=g.brand+(g.demo?' · Sản phẩm minh họa':' · Bán chạy trong 30 ngày qua')
 $('items').replaceChildren(...g.items.map(p=>{
  const btn=document.createElement('button'),img=new Image(),span=document.createElement('span')
  const name=document.createElement('b'),detail=document.createElement('small')
  img.alt='';img.src=p.img;img.onerror=()=>{img.onerror=null;img.src=assets.logo}
  name.textContent=p.name;detail.textContent=p.model?'Xoay 360° ↗':format.format(p.price)
  span.append(name,detail);btn.append(img,span)
  btn.onclick=()=>openProduct(p)
  return btn
 }))
}
const labels=stops.map((_,i)=>i===0?'Lối vào':i===lastStop?'Lễ tân':'Quầy '+i)
function populate(){
 for(const id of ['rail','stops']){
  $(id).replaceChildren(...labels.map((name,i)=>{
   const btn=document.createElement('button')
   const label=i>0&&i<lastStop?groups[2*i-2].brand+' / '+groups[2*i-1].brand:name
   btn.setAttribute('aria-label',label);btn.title=label
   if(id==='stops')btn.textContent=label
   btn.onclick=()=>jump(i)
   return btn
  }))
 }
 $('enterLeft').textContent=groups[0].brand
 $('enterRight').textContent=groups[1].brand
 groups.forEach(({brand},i)=>room?.signText(i,brand))
 active=slot=-1
 update()
}
function controls(){
 const step=stepAt(distance)
 const base=(step-1)*2
 const desk=step>=1&&step<lastStop
 if(step!==active){
  active=step
  $('entrance').hidden=$('intro').hidden=step!==0
  $('reception').hidden=step!==lastStop
  $('desk').hidden=!desk
  $('prev').hidden=step===0
  $('next').hidden=step===lastStop
  $('next').firstElementChild.hidden=step!==0
  $('next').setAttribute('aria-label',step===0?'Cuộn để khám phá':'Đi tiếp')
  ;[...$('rail').children].forEach((b,i)=>b.setAttribute('aria-current',String(step===i)))
  if(desk){
   $('left').textContent='← '+groups[base].brand
   $('right').textContent=groups[base+1].brand+' →'
  }
 }
 if(desk){
  const index=base+(side>0||(!side && distance>step+.12)?1:0)
  if(slot!==index)renderShelf(index)
  $('left').classList.toggle('featured',!side&&index===base)
  $('right').classList.toggle('featured',!side&&index!==base)
  for(const [i,id] of ['left','front','right'].entries())$(id).setAttribute('aria-pressed',String(i-1===side))
 }
 $('progress').style.transform='scaleX('+distance/lastStop+')'
}
let idleFrame,activity=0,motionTime=0
function draw(now){
 raf=0
 const elapsed=clamp(now-last,0,100)
 const dt=clamp(elapsed/1000,.008,.06)
 last=now
 const move=(a,b,speed)=>Math.abs(a-b)<.0003||reduced.matches?b:a+(b-a)*(1-Math.exp(-speed*dt))
 distance=move(distance,goal,6.6)
 look=move(look,side*Math.max(0,1-Math.abs(distance-goal)*1.6),7)
 const i=Math.min(lastStop-1,Math.floor(distance)),f=distance-i
 const z=stops[i]+(stops[i+1]-stops[i])*f
 controls()
 if(!reduced.matches)motionTime+=elapsed
 room?.render(z,look,clamp((distance-lastStop+.62)/.62,0,1),reduced.matches?null:motionTime)
 clearTimeout(idleFrame)
 if(distance!==goal||look!==side)update()
 else if(room&&!reduced.matches&&!document.hidden&&!$('turntable').open&&now-activity<15000){
  idleFrame=setTimeout(update,50)
 }
}
function update(){if(!raf)raf=requestAnimationFrame(draw)}
function onScroll(){
 activity=performance.now()
 const next=clamp(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)*lastStop,0,lastStop)
 if(Math.abs(next-Math.round(goal))>.015)side=0
 goal=next
 update()
}
$('enterLeft').onclick=()=>point(0)
$('enterRight').onclick=()=>point(1)
$('left').onclick=()=>choose(-1)
$('right').onclick=()=>choose(1)
$('front').onclick=()=>choose(0)
$('prev').onclick=()=>jump(Math.max(0,stepAt(goal)-1))
$('next').onclick=()=>jump(Math.min(lastStop,stepAt(goal)+1))
$('restart').onclick=()=>jump(0)
document.addEventListener('click',e=>{
 for(const item of document.querySelectorAll('details[open]'))if(!item.querySelector('summary').contains(e.target))item.open=false
})
document.addEventListener('keydown',e=>{
 if($('turntable').open)return
 if(e.key==='Escape'){side=0;update();document.querySelectorAll('details').forEach(d=>d.open=false)}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();choose(e.key==='ArrowLeft'?-1:1)}
})
const canvas=$('room')
let down
canvas.onpointerdown=e=>{down=[e.clientX,e.clientY]}
canvas.onpointerup=e=>{
 if(!down)return
 const dx=e.clientX-down[0],dy=e.clientY-down[1]
 down=null
 if(Math.abs(dx)>58&&Math.abs(dx)>Math.abs(dy)*1.6){choose(dx>0?-1:1);return}
 if(Math.hypot(dx,dy)>12)return
 const hit=room?.pick(e.clientX,e.clientY)
 if(!hit)return
 if(slot===hit.idx&&side!==0&&hit.j!==null){
  const items=groups[slot].items
  openProduct(items[hit.j])
 }else point(hit.idx)
}
canvas.onpointermove=e=>{if(e.pointerType==='mouse')canvas.style.cursor=room?.pick(e.clientX,e.clientY)?'pointer':''}
document.addEventListener('visibilitychange',onScroll)
document.addEventListener('pointerdown',()=>{activity=performance.now();update()})
$('turntable').addEventListener('close',onScroll)
window.addEventListener('scroll',onScroll,{passive:true})
window.addEventListener('resize',()=>{room?.resize();onScroll()})
reduced.addEventListener('change',update)
function fallback(){
 room=null;canvas.classList.remove('ready')
 $('loading').hidden=false
 $('loading').textContent='Chế độ ảnh tĩnh · Cuộn để xem các quầy'
}
canvas.addEventListener('webglcontextlost',fallback)
populate();onScroll();distance=goal
const catalog=loadPicks().then(list=>{groups=list;populate();return list})
makeAisle(canvas,assets,samples,catalog).then(view=>{
 room=view;populate()
 activity=performance.now()
 room.render(stops[0],0,0,reduced.matches?null:motionTime)
 canvas.classList.add('ready');$('loading').hidden=true
}).catch(error=>{console.warn('Showroom',error);fallback()})

