const fs=require('fs'),path=require('path')
for(const brand of ['apple','asus','dell','lenovo','acer','hp','msi','razer']){
 const file=fs.readFileSync(path.join(__dirname,'node_modules/simple-icons/icons',brand+'.svg'),'utf8')
 module.exports[brand]='data:image/svg+xml;base64,'+Buffer.from(file.replace('<svg ','<svg width="512" height="512" ')).toString('base64')
}
