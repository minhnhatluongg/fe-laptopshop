const fs=require('fs'),path=require("path")
const read=f=>fs.readFileSync(path.join(__dirname,f))
const b64=f=>read(f).toString('base64')
const pub=f=>fs.readFileSync('public/images/'+f).toString('base64')
const icons={apple:'Apple',asus:'ASUS',dell:'Dell',hp:'HP',acer:'Acer',msibusiness:'MSI',lenovo:'Lenovo',razer:'Razer'}
let fonts=''
for(const family of ['montserrat','outfit']){
 const dir='node_modules/@fontsource-variable/'+family+'/'
 const parts=read(dir+'index.css').toString().match(/@font-face\s*{[^}]*}/g)
 for(const block of parts.filter(b=>/-(latin|vietnamese|latin-ext)-wght/.test(b))){
   fonts+=block.replace(/ Variable/g,'').replace(/url\(\.\/(.*?)\)/,(_,file)=>'url(data:font/woff2;base64,'+b64(dir+file)+')')+'\n'
 }
}
const art=key=>'data:image/webp;base64,'+pub('popout/'+key+'.webp')
const assets={
 icons:require('./icons.cjs'),
 people:Object.fromEntries(['casual-man','casual-woman','business-man','business-woman'].map(id=>[id,b64('people/'+id+'.glb')])),
 logo:'data:image/png;base64,'+pub('logo/laptopshop-dark.png'),
 ads:['office','gaming','studio'].map(art),
 images:Object.fromEntries(['sky','samurai','bloom','alpine','dragon','amber','neon','dune','pulse'].map(k=>[k,art('products/'+k)]))
}
const main=require('esbuild').buildSync({
 entryPoints:[path.join(__dirname,'walk.mjs')],bundle:true,write:false,minify:true,format:'iife',
 legalComments:'inline',define:{ROOM_ASSETS:JSON.stringify(assets),BRAND_ICONS:JSON.stringify(assets.icons)}
}).outputFiles[0].text
const fallback=fs.existsSync('public/images/marketing/aisle.webp')?'marketing/aisle.webp':'marketing/about.webp'
const data={css:read('walk.css').toString().replace('{{plate}}','data:image/webp;base64,'+pub(fallback)),fonts,
 mark:'data:image/svg+xml;base64,'+pub('logo/mark.svg'),
 brands:Object.entries(icons).map(([k,name])=>'<a href="/products?brand='+name.toLowerCase()+'"><img alt="" src="data:image/svg+xml;base64,'+b64('node_modules/simple-icons/icons/'+k+'.svg')+'">'+name+'</a>').join(''),
 main,
 credits:read('people/CREDITS.txt').toString()+'\n'+['three','@fontsource-variable/montserrat','@fontsource-variable/outfit'].map(k=>read('node_modules/'+k+'/LICENSE').toString()).join('\n').replace(/--/g,'—')}
const result=read('walk.html').toString().replace(/{{(\w+)}}/g,(_,k)=>data[k])
fs.mkdirSync('public/showroom',{recursive:true})
fs.writeFileSync('public/showroom/index.html',result)
console.log(result.length)
