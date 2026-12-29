import http from 'node:http'
import { readFile } from 'node:fs/promises'

const assets = new Map([
  ...['runtime/index','runtime/events','vue/index'].map(name => ['/packages/'+name+'.js','dist/packages/'+name+'.js']),
  ['/vue.js','node_modules/vue/dist/vue.runtime.esm-browser.prod.js'],
  ['/lab.css','examples/workspace/lab.css'],
  ...['main','contacts','projects'].map(name => ['/'+name+'.js','dist/examples/workspace/'+name+'.js'])
])
const port = Number(process.env.PORT || 4173)
http.createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const asset = assets.get(path)
  if (req.method !== 'GET' || (!asset && !/^\/[a-z0-9\/-]*$/.test(path))) {
    res.writeHead(404).end()
    return
  }
  try {
    const data = await readFile(asset || 'examples/workspace/index.html')
    res.writeHead(200, {
      'Content-Type': path === '/lab.css' ? 'text/css' : asset ? 'text/javascript' : 'text/html; charset=utf-8',
      'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'sha256-R7Vc92Mc4NhXqssm/Bk3/nWfXmFbpqcCpSpZc/sJULI='; style-src 'self'; object-src 'none'; base-uri 'none'"
    }).end(data)
  } catch { res.writeHead(500).end('Run npm run build') }
}).listen(port,'127.0.0.1',()=>console.log('TubaTek Lab http://127.0.0.1:'+port))
