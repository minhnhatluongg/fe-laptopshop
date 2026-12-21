const $ = id => document.getElementById(id)
const scene = document.querySelector('.scene'), cards = [...$('plans').children]
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const lin = (t,a,b)=>clamp((t-a)/(b-a))
const mix = (a,b,t)=>a+(b-a)*t
const easeOut = t=>1-(1-t)**3, easeIn = t=>t**3
const easeIO = t=> t<.5 ? 4*t**3 : 1-(-2*t+2)**3/2
function show(el,op,transform,blur=0,active=false) {
  el.style.opacity=op
  el.style.visibility=op<.01?'hidden':'visible'
  el.style.transform=transform
  el.style.filter=blur>.03?'blur('+blur+'px)':'none'
  el.style.pointerEvents=active?'auto':'none'
  el.inert=!active
}
let S,VW,VH,VX,VY,tight,narrow,extent,slideManual=null,sm=0
let target=0,p=0,T=0,raf=0,last=0
const KEYS=[[0,0],[4.3,3.62],[6,3.95],[7,4.3],[7.6,4.45],[8.6,5.96],[9.8,6.12]]
function filmTime(t){
 for(let i=1;i<KEYS.length;i++){
  const [a,b]=KEYS[i-1],[c,d]=KEYS[i]
  if(t<=c)return mix(b,d,lin(t,a,c))
 }
 return 6.12
}
function placeSign(el,q,y,size,fade,turn){
 const s=1/Math.max(.06,1-q),blur=Math.max(0,s-2.6)*1.6
 const x=800+turn*900
 el.style.fontSize=size+'px'
 show(el,fade*(1-lin(s,5.5,9)),`translate(${x}px,${455+y*s}px) translate(-50%,-50%) scale(${s})`,blur/s)
}
const fx=(x,w,pad=24)=>clamp(x,VX+pad,VX+VW-w-pad)
function animate(){
 const turn=easeIO(lin(T,2.8,4.3))
 placeSign($('signA'),easeIn(lin(T,0,1.65))*.93,-70,34,1,turn)
 placeSign($('signB'),mix(-1.4,.93,easeIn(lin(T,1.5,3.4))),-60,30,lin(T,1.5,1.9),turn)
 const h=easeIn(lin(T,.22,1.55))
 show($('hero'),1-h,`translateY(${h*55}%) scale(${1+h*.15})`,h*8)
 const sin=easeOut(lin(T,3.3,4.2)),sout=easeIn(lin(T,6,6.6))
 const wall=$('wall')
 show(wall,sin*(1-sout)*.95,`translate(${fx(1040,wall.offsetWidth)-sout*420+(1-sin)*260}px,${VY+VH*(narrow?.22:.18)}px) perspective(900px) rotateY(-10deg)`,(1-sin)*6+sout*8)
 const zin=easeOut(lin(T,3.95,4.3)),zout=lin(T,5.95,6.3),z=zin*(1-zout)
 const zs=Math.min(1,(VW-42)/330,VH/500),zx=narrow?800-165*zs:fx(170,330)
 show($('zone'),z,`translate(${zx-zout*160}px,${VY+VH*(narrow?.48:.38)}px) perspective(1000px) rotateY(${narrow?0:16}deg) scale(${zs*(.94+.06*zin)})`,(1-zin)*10+zout*12,z>.5)
 const pout=easeIn(lin(T,7.35,7.95)),interactive=T>6.4&&T<7.4
 const fan=$('plans'),pw=narrow?340:692
 const fit=Math.min(1,(VW-(tight?38:100))/pw,VH/650)
 const px=narrow?800-pw*fit/2:fx(250,pw*fit,20)
 fan.style.visibility='visible'
 fan.style.transform=`translate(${px-pout*40}px,${450-fan.offsetHeight*(1-fit/2)+pout*60}px) scale(${fit*(1-pout*.45)})`
 cards.forEach((el,i)=>{
  const start=[6.15,6.35,6.75][i],k=easeOut(lin(T,start,start+.3))
  if(!interactive||narrow)el.classList.remove('lift')
  show(el,k*(1-lin(T,7.6,7.95)),`perspective(1200px) rotateY(${narrow?0:-16}deg) translateY(${(1-k)*30}px) scale(${narrow?1:[.78,.89,1][i]})`,(1-k)*12,interactive&&k>.5)
 })
 const o=easeOut(lin(T,7.7,8.1))
 if(T<8.8)slideManual=null
 const goal=slideManual??lin(T,8.85,9.3)
 sm=mix(sm,goal,slideManual===null||reduced.matches?1:.12)
 if(Math.abs(goal-sm)<.001)sm=goal
 show($('s1'),o*(1-sm),`translateY(-50%) scale(${1.25-.25*o})`,(1-o)*14+sm*10,o>.6&&sm<.5)
 show($('s2'),o*sm,'translateY(-50%)',(1-sm)*10,o>.6&&sm>=.5)
 const a=lin(T,8.75,9)
 show($('dots'),o,'translateX(-50%)',0,o>.5)
 $('arrows').style.opacity=a
 $('arrows').style.visibility=a>.01?'visible':'hidden'
 ;[...$('arrows').children].forEach(b=>b.style.pointerEvents=a>.5?'auto':'none')
 ;[...$('dots').children].forEach((b,i)=>b.classList.toggle('active',i===Number(sm>=.5)))
 $('next').querySelector('span').style.opacity=1-lin(T,.1,.6)
 $('next').querySelector('svg').style.transform=T>=9.3?'rotate(180deg)':''
 $('next').setAttribute('aria-label',T>=9.3?'Về lối vào':'Đến phần tiếp theo')
 drawFilm(filmTime(T))
 if(sm!==goal)update()
}
function tick(now){
 raf=0
 const dt=Math.min(.05,(now-last)/1000)
 last=now
 p=reduced.matches?target:mix(p,target,1-Math.exp(-dt*7))
 if(Math.abs(p-target)<.00005)p=target
 T=p*9.8
 animate()
 if(p!==target)update()
}
function update(){if(!raf)raf=requestAnimationFrame(tick)}
function onScroll(){target=clamp(scrollY/extent);update()}
function resize(){
 S=Math.max(innerWidth/1600,innerHeight/900)
 VW=innerWidth/S;VH=innerHeight/S;VX=800-VW/2;VY=450-VH/2
 tight=VW<560;narrow=VW<760
 scene.classList.toggle('compact',narrow)
 scene.style.transform=`translate(${-800*S}px,${-450*S}px) scale(${S})`
 extent=Math.max(1,document.documentElement.scrollHeight-innerHeight)
 onScroll()
}
function go(t){
 slideManual=null
 scrollTo({top:extent*t/9.8,behavior:'instant'})
 onScroll()
}
document.querySelectorAll('[data-time]').forEach(el=>el.onclick=()=>go(+el.dataset.time))
$('next').onclick=()=>go([1.94,4.95,7.12,8.97,9.8].find(v=>v>T+.2)??0)
for(const id of ['arrows','dots']) [...$(id).children].forEach((el,i)=>{
 el.onclick=()=>{
  if(T<8.8)go(i?9.65:8.82)
  else {slideManual=i;update()}
 }
})
const elite=cards[2]
for(const e of ['mouseenter','focusin'])elite.addEventListener(e,()=>{
 if(!narrow&&T>6.4&&T<7.4&&VH>740)elite.classList.add('lift')
})
for(const e of ['mouseleave','focusout'])elite.addEventListener(e,()=>elite.classList.remove('lift'))
function closeMenus(except){document.querySelectorAll('details[open]').forEach(d=>{if(d!==except)d.open=false})}
document.addEventListener('click',e=>closeMenus(e.target.closest('summary')?.parentElement))
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()})
window.addEventListener('scroll',onScroll,{passive:true})
window.addEventListener('resize',resize)
reduced.addEventListener('change',update)
// A downloaded copy links back to the local storefront. Hosted copies use the current origin.
if(location.protocol==='file:')document.querySelectorAll('a[href^="/"]').forEach(a=>a.href='http://127.0.0.1:5188'+a.getAttribute('href'))

// One viewer for the three cards. Release the WebGL context when the dialog closes.
const turntable=$('turntable'),mount=$('mount')
turntable.onclose=()=>mount.replaceChildren()
turntable.onclick=e=>{if(e.target===turntable)turntable.close()}
for(const button of document.querySelectorAll('button[data-model]')){
 button.onclick=()=>{
  $('model-title').textContent=button.closest('article').querySelector('.sub').textContent
  const el=document.createElement('laptop-model')
  el.setAttribute('model',button.dataset.model)
  const fallback=()=>mount.replaceChildren(button.querySelector('img').cloneNode())
  el.addEventListener('modelerror',fallback)
  mount.replaceChildren(el)
  turntable.showModal()
  if(!customElements.get('laptop-model')){
   const script=document.createElement('script')
   script.textContent=new TextDecoder().decode(bytes('model-script'))
   document.head.append(script)
   script.remove()
  }
 }
}
