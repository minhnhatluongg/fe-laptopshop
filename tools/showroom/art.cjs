// Run from the FE root. Three.js and Playwright live in tools/showroom only.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),sharp=require('sharp')
const brandIcons=require('./icons.cjs')
const shots={
 products:['sky','samurai','amber','dune','neon','pulse','alpine','bloom','dragon'],
 banners:['gaming','air','studio'],marketing:['sale','bonus'],
 ads:['campus','bundle'],story:['horizon','daylight','craft','afterhours']
}
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--ignore-gpu-blocklist']})
try{
const page=await browser.newPage()
page.on('console',e=>console.log(e.text().slice(0,260)))
page.on('pageerror',e=>console.log(e.stack))
await page.addInitScript(icons=>window.brandIcons=icons,brandIcons)
await page.route("**/*",r=>{
 const key=new URL(r.request().url()).pathname.slice(1)
 if(!key)return r.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module" src="/art.mjs"></script>'})
 const file=key==='art.mjs'||key==='device.mjs'?__dirname+'/'+key:__dirname+'/node_modules/'+key
 return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404})
})
await page.goto('https://studio.test/')
await page.waitForFunction(()=>window.shot,{},{timeout:8000})
for(const [folder,keys] of Object.entries(shots)){
 for(const name of keys){
 const [w,h]=folder==='products'?[840,630]:folder==='story'?[1920,1080]:folder==='banners'?[1920,720]:[1440,576]
 const bytes=await page.evaluate(([name,w,h])=>window.shot(name,w,h).split(',')[1],[name,w*1.5,h*1.5])
 const image=sharp(Buffer.from(bytes,'base64')).resize(w,h)
 await image.webp({quality:93,alphaQuality:100}).toFile('public/images/'+folder+'/'+name+'.webp')
 console.log(name)
 }
}
}finally{await browser.close()}
})()
