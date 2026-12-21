const {chromium}=require('playwright'),fs=require("fs"),path=require("path"),sharp=require("sharp"),{spawn}=require('child_process'),{once}=require('events')
const out=__dirname+'/render/'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
const browser=await chromium.launch({channel:"chrome",args:['--enable-gpu','--ignore-gpu-blocklist']})
try {
const page=await browser.newPage()
page.on('pageerror',e=>console.log("error",e.stack)); page.on("console",x=>console.log(x.text().slice(0,450)))
await page.route("**/*",async r=>{
 const key=new URL(r.request().url()).pathname.slice(1)
 if(!key)return r.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/","addons/":"/three/examples/jsm/"}}</script><script type="module" src="/studio.mjs"></script>'})
 let file=key.startsWith('images/')?path.resolve('public',key):['studio.mjs','device.mjs'].includes(key)?__dirname+'/'+key:__dirname+'/node_modules/'+key
 if(!fs.existsSync(file))return r.fulfill({status:404})
 return r.fulfill({path:file})
})
await page.goto("https://studio.test/")
await page.waitForFunction(()=>window.frame,{},{timeout:24000})
const render=async i=>Buffer.from((await page.evaluate(i=>window.frame(i/25),i)).split(',')[1],'base64')
if(process.argv.includes('--film')){
const poster=await page.evaluate(()=>window.showroomPoster().split(',')[1])
await sharp(Buffer.from(poster,'base64')).webp({quality:93}).toFile('public/images/marketing/about.webp')
const proc=spawn(process.env.FFMPEG||__dirname+'/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe',['-y','-loglevel','error','-f','image2pipe','-framerate','25','-i','pipe:0','-an','-c:v','libx264','-threads','5','-preset','fast','-crf','18','-g','20','-pix_fmt','yuv420p','-movflags','+faststart',out+'showroom.mp4'],{windowsHide:true})
proc.stderr.on("data",d=>console.log(String(d)))
for(let i=0;i<154;i++){
 let bytes=await render(i)
 if(!proc.stdin.write(bytes))await once(proc.stdin,'drain')
 if([0,47,97,153].includes(i))await sharp(bytes).webp({quality:92}).toFile(out+'plate'+i+'.webp')
 if(i%25===0)console.log(i)
}
proc.stdin.end()
console.log('ffmpeg',await once(proc,'close'))
}else{
for(const i of [0,45,71,95,123,152]){
 const buf=await render(i)
 await sharp(buf).resize(900).png().toFile(__dirname+'/room'+i+'.png')
}
}
}finally{await browser.close()}
})()
