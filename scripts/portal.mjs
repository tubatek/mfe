import {mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs'

const {version}=JSON.parse(readFileSync('package.json'))
mkdirSync('dist/portal',{recursive:true})
const html=readFileSync('docs/portal/index.html','utf8')
writeFileSync('dist/portal/index.html',html.replaceAll('{{version}}',version))
copyFileSync('docs/portal/style.css','dist/portal/style.css')
