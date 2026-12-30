import {chromium} from 'playwright'
import {readFileSync,readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const {version}=JSON.parse(readFileSync('package.json'))
const files=readdirSync('cdn').filter(name=>name.endsWith('.js'))
const local=process.argv.includes('--local')
const server=createServer((req,res)=>{
  const file=req.url.slice(1)
  if(local && files.includes(file)){
    res.writeHead(200,{'content-type':'text/javascript'}).end(readFileSync('cdn/'+file))
  }else if(file==='vue-peer.js'){
    res.writeHead(200,{'content-type':'text/javascript'}).end(readFileSync('node_modules/vue/dist/vue.runtime.esm-browser.prod.js'))
  }else if(file==='contract')res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><script type="importmap">{"imports":{"vue":"/vue-peer.js"}}</script><main></main>')
  else res.writeHead(404).end()
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const home='http://127.0.0.1:'+server.address().port+'/'
const base=local?home:'https://cdn.jsdelivr.net/gh/tubatek/mfe@v'+version+'/cdn/'
let browser
try{
  for(const name of files){
    const res=await fetch(base+name,{redirect:'error',signal:AbortSignal.timeout(20000)})
    assert.equal(res.status,200,name)
    assert.match(res.headers.get('content-type'),/javascript/)
    if(!local)assert.equal(res.headers.get('access-control-allow-origin'),'*')
    const bytes=Buffer.from(await res.arrayBuffer())
    assert(bytes.equals(readFileSync('cdn/'+name)),'Unexpected bytes for '+name)
    console.log(name,createHash('sha256').update(bytes).digest('hex'))
  }
  browser=await chromium.launch()
  const page=await browser.newPage()
  await page.goto(home+'contract')
  const result=await page.evaluate(async base=>{
    const {createWorkspace}=await import(base+'index.js')
    const {runContract}=await import(base+'testing.js')
    const {defineVueApplication}=await import(base+'vue.js')
    const {h}=await import('vue')
    const app=defineVueApplication({component:{render:()=>h('p','Ready')}})
    const root=document.querySelector('main')
    const workspace=createWorkspace(root,[{id:'sample',path:'/contract',load:async()=>app}],{session:{tenant:'demo',locale:'en'}})
    await workspace.start()
    const text=root.textContent
    workspace.stop()
    return {text,contract:await runContract(app)}
  },base)
  assert.deepEqual(result,{text:'Ready',contract:{ok:true}})
  console.log('Browser import and SDK passed',base)
}finally{
  await browser?.close()
  server.close()
}
