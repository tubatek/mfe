import {chromium} from 'playwright'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'

let script
const server=createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  if(req.url==='/test.js')res.writeHead(200,{'Content-Type':'application/javascript'}).end(script)
  else if(req.url==='/')res.writeHead(200,{'Content-Type':'text/html'}).end('<main></main><script type=module src="/test.js"></script>')
  else res.writeHead(404).end()
})
const browser=await chromium.launch()
const modes=['single-spa','remount','retained']
const frameworks=['vue','react','angular']
const results={browser:browser.version(),node:process.version,runs:[]}
const p=(list,q)=>list.slice().sort((a,b)=>a-b)[Math.ceil(list.length*q)-1]
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const page=await browser.newPage({viewport:{width:1280,height:900}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e)})
  for(const framework of frameworks){
    const sources={}
    for(const mode of modes){
      // Avoid installing the other router's history patches in either test.
      const file='scripts/compare/page.js'
      const {outputFiles}=await build({entryPoints:[file],write:false,format:'esm',bundle:true,
        minify:true,conditions:['production'],alias:{fixture:resolve('scripts/compare/'+framework+'.js')},
        define:{'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:'true',
          __VUE_PROD_DEVTOOLS__:'false',__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:'false'},
        plugins:[{name:'isolate',setup(b){
          const spa=mode==='single-spa'
          b.onResolve({filter:spa?/cdn\/index\.js$/:/^single-spa$/},()=>({path:'unused',namespace:'empty'}))
          b.onLoad({filter:/.*/,namespace:'empty'},()=>({contents:spa
            ?'export let createWorkspace,createRetainedView,createWarmLoader'
            :'export let registerApplication,start,getMountedApps'}))
        }}]})
      sources[mode]=outputFiles[0].text
    }
    for(let round=0;round<3;round++)for(let i=0;i<3;i++){
      const mode=modes[(round+i)%3]
      script=sources[mode]
      await page.goto('http://127.0.0.1:'+server.address().port+'/')
      await page.waitForFunction(()=>window.run!==undefined,null,{timeout:8000})
      const data=await page.evaluate(mode=>Promise.race([window.run(mode),
        new Promise((_,reject)=>setTimeout(()=>reject(Error('Timed out')),20000))]),mode)
      if(errors.length)throw errors[0]

      const warm=data.samples.slice(6)
      const stats=['commit','ready'].flatMap(k=>[.5,.95].map(q=>+p(warm.map(x=>x[k]),q).toFixed(2)))
      results.runs.push({framework,round,mode,...data,stats})
      writeFileSync('dist/comparison.json',JSON.stringify(results))
      console.log(framework,round,mode,stats)
    }
  }
  for(const framework of frameworks)for(const mode of modes){
    const group=results.runs.filter(r=>r.framework===framework&&r.mode===mode)
    console.log('median',framework,mode,group[0].stats.map((_,i)=>p(group.map(r=>r.stats[i]),.5)))
  }
}finally{server.close();await browser.close()}
