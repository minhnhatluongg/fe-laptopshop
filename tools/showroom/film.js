const film=$('film'),ctx=film.getContext('2d',{alpha:false})
const frames=[],cache=new Map(),pending=new Set()
let decoder,src,requested=0,direction=1,n=154,fps=25,painted='',fallback
function reveal(){
 if(!film.classList.contains('ready')){
   film.classList.add('ready')
   if(reduced.matches)$('plate').hidden=true
 }
}
film.addEventListener('transitionend',()=>{$('plate').hidden=true},{once:true})
function bitmap(i){
 if(!frames[i]||pending.has(i)||cache.has(i))return
 pending.add(i)
 createImageBitmap(frames[i]).then(img=>{
   pending.delete(i)
   cache.set(i,img)
   if(cache.size>36){
     let far=i
     for(const k of cache.keys())if(Math.abs(k-requested)>Math.abs(far-requested))far=k
     cache.get(far).close()
     cache.delete(far)
   }
   if(Math.abs(i-requested)<=1)update()
 }).catch(useVideo)
}
function drawFilm(t){
 if(fallback){
   if(fallback.readyState>=1&&!fallback.seeking&&Math.abs(fallback.currentTime-t)>.014)fallback.currentTime=t
   return
 }
 const pos=clamp(t*fps,0,n-1)
 if(pos!==requested)direction=pos>requested?1:-1
 requested=pos
 const i=Math.floor(pos),a=pos-i
 bitmap(i);bitmap(i+1)
 for(let j=-2;j<=6;j++)bitmap(i+direction*j)
 const first=cache.get(i),next=cache.get(i+1)
 if(!first)return
 const key=i+':'+(next?a:0)
 if(key===painted)return
 ctx.drawImage(first,0,0)
 if(a&&next){ctx.globalAlpha=a;ctx.drawImage(next,0,0);ctx.globalAlpha=1}
 painted=key
 reveal()
}
function stopDecode(){
 decoder?.terminate()
 if(src)URL.revokeObjectURL(src)
}
function bytes(id){
 const el=$(id),bin=atob(el.textContent.trim()),out=new Uint8Array(bin.length)
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
 return out
}
// Older browsers can still scrub the embedded H.264 video, or leave the poster visible.
function useVideo(){
 if(fallback)return
 stopDecode()
 fallback=document.createElement('video')
 fallback.muted=true;fallback.playsInline=true;fallback.preload='auto'
 fallback.onloadeddata=fallback.onseeked=()=>{
   ctx.drawImage(fallback,0,0,1280,720)
   reveal();update()
 }
 fallback.src=URL.createObjectURL(new Blob([bytes('movie')],{type:'video/mp4'}))
}
function startDecode(){
 if(!('VideoDecoder' in window && 'OffscreenCanvas' in window && 'createImageBitmap' in window))return useVideo()
 try{
   src=URL.createObjectURL(new Blob([bytes('codec')],{type:'text/javascript'}))
   decoder=new Worker(src)
   decoder.onmessage=({data})=>{
     if(data.error){console.warn(data.error);return useVideo()}
     if(data.meta){n=data.n;fps=data.fps;return}
     if(data.done){stopDecode();update();return}
     frames[data.i]=data.blob
     if(Math.abs(data.i-requested)<7)update()
   }
   decoder.onerror=useVideo
   const file=bytes('movie').buffer
   decoder.postMessage(file,[file])
 }catch{useVideo()}
}
resize()
p=target
startDecode()
