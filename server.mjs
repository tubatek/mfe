import { pathToFileURL } from 'node:url'
import http from 'node:http'
import { checkOrigin } from './dist/packages/runtime/remote.js'
import { readFile } from 'node:fs/promises'

const assets = new Map([
  ...['runtime/testing','runtime/index','runtime/remote','runtime/permissions','runtime/services','runtime/resources','runtime/dependencies','runtime/router','runtime/events','runtime/loader','runtime/manifest','vue/index','elements/index'].map(name => ['/packages/'+name+'.js','dist/packages/'+name+'.js']),
  ['/vue.js','node_modules/vue/dist/vue.runtime.esm-browser.prod.js'],
  ['/lab.css','examples/workspace/lab.css'],
  ['/events.js','dist/examples/workspace/events.js'],
  ['/element-demo.js','dist/examples/workspace/element-demo.js'],
  ['/react-demo.js','dist/examples/workspace/react-demo.js'],
  ['/host.js','dist/examples/workspace/host.js'],
  ['/docs/index.html','dist/portal/index.html'],
  ['/docs/style.css','dist/portal/style.css'],
  ['/main.js','dist/examples/workspace/main.js'],
  ['/lifecycle-shell.js','dist/examples/lifecycle/shell.js'],
  ['/lifecycle','examples/lifecycle/index.html'],
  ['/lifecycle-failure','examples/lifecycle/index.html']
])
const port = Number(process.env.PORT || 4173)
export function serve(port,root=process.env.RELEASE_DIR || 'dist/releases',delivery) {
  const connect=new Set()
  const config={}
  if(delivery){
    if(!Object.keys(delivery).length)throw Error('Empty delivery config')
    for(const [id,{origin,keys,minimum}] of Object.entries(delivery)){
      if(!['contacts','projects'].includes(id))throw Error('Invalid remote app')
      connect.add(checkOrigin(origin))
      config[id]={origin,keys,minimum}
    }
  }
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
    const authority = req.headers.host
    const localPort = req.socket.localPort
    if (!['127.0.0.1','localhost'].some(host => authority === host+':'+localPort ||
        (localPort===80 && authority===host))) {
      res.writeHead(403).end()
      return
    }
    const path = req.url.split('?')[0]
    const release = /^\/releases\/(contacts|projects)\/(current\.json|\d+\.\d+\.\d+\/(app\.js|manifest\.json))$/.test(path)
    const asset = release ? root+path.slice('/releases'.length) : assets.get(path)
    if (req.method !== 'GET' || (!asset && !/^\/[a-zA-Z0-9%_\/-]*$/.test(path))) {
      res.writeHead(404).end()
      return
    }
    try {
      let data = await readFile(asset || 'examples/workspace/index.html')
      if(!asset && delivery){
        const encoded=Buffer.from(JSON.stringify(config)).toString('base64')
        data=data.toString().replace('<head>','<head><meta name="delivery" content="'+encoded+'">')
      }
      res.writeHead(200, {
        'Content-Type': path.endsWith('.json') ? 'application/json' : path.endsWith('.css') ? 'text/css' : !asset || asset.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript',
        'Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'self'; script-src 'self' blob: 'sha256-R7Vc92Mc4NhXqssm/Bk3/nWfXmFbpqcCpSpZc/sJULI='; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; worker-src 'none'; connect-src 'self' "+[...connect].join(' ')
      }).end(data)
    } catch { res.writeHead(release ? 404 : 500).end('Run npm run build') }
  }).listen(port,'127.0.0.1')
}
if (import.meta.url===pathToFileURL(process.argv[1]).href)
  serve(port,undefined,process.env.TUBATEK_TRUST_FILE?JSON.parse(await readFile(process.env.TUBATEK_TRUST_FILE,'utf8')):undefined).on('listening',()=>console.log('TubaTek Lab http://127.0.0.1:'+port))
