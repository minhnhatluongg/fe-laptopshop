const path=require('path'),esbuild=require('esbuild')
const icons=require('./icons.cjs')
esbuild.buildSync({
 entryPoints:[path.join(__dirname,'viewer.mjs')],
 bundle:true,
 minify:true,
 legalComments:'inline',
 define:{BRAND_ICONS:JSON.stringify(icons)},
 format:'iife',
 outfile:'public/models/turntable.js'
})
