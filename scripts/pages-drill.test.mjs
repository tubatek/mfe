import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createDrill,probe} from './pages-drill.mjs'

test('static snapshots check immutable bytes, conditional responses and rollback',async()=>{
  const parent=mkdtempSync(join(tmpdir(),'pages-fixture-'))
  let root,step=1,broken=false
  const server=createServer((req,res)=>{
    const dir=join(root,String(step))
    const lines=readFileSync(join(dir,'_headers'),'utf8').split('\n')
    const i=lines.indexOf(req.url)
    if(i<0)return res.writeHead(404).end()
    const body=readFileSync(join(dir,req.url))
    const tag='"'+createHash('sha256').update(body).digest('hex')+'"'
    for(const line of lines.slice(i+1,i+4)){
      const [key,value]=line.trim().split(': ')
      res.setHeader(key,value)
    }
    res.setHeader('etag',tag)
    if(req.headers['if-none-match']===tag)return res.writeHead(304).end()
    res.end(broken && req.url.endsWith('.js')?'changed':body)
  })
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    root=await createDrill(parent,'http://127.0.0.1:'+server.address().port)
    for(;step<=3;step++){
      const dir=join(root,String(step))
      const files=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
      assert.equal(files.length,4)
      for(const file of files)assert.match(file.name,/^(_headers|signed\.json|[0-9a-f]{64}\.js)$/)
      await probe(root,step)
      if(step===1){
        await assert.rejects(probe(root,2))
        broken=true
        await assert.rejects(probe(root,1),/Untrusted release/)
        broken=false
      }
    }
  }finally{
    server.close()
    rmSync(parent,{recursive:true,force:true})
  }
})
