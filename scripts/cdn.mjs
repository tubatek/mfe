import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'

const modules=['index','testing','services','manifest','dependencies','events','remote','permissions','router','resources']
const write=process.argv.includes('--write')
const output=new Map()
for(const name of modules){
  const js=readFileSync('dist/packages/runtime/'+name+'.js','utf8').replaceAll('\r\n','\n')
  output.set(name+'.js',js)
}
for(const name of ['LICENSE','NOTICE'])output.set(name,readFileSync(name,'utf8').replaceAll('\r\n','\n'))
output.set('SHA256SUMS',Array.from(output,([name,data])=>createHash('sha256').update(data).digest('hex')+'  '+name).join('\n')+'\n')
if(write)mkdirSync('cdn',{recursive:true})
for(const [name,data] of output){
  if(write)writeFileSync('cdn/'+name,data)
  assert.equal(readFileSync('cdn/'+name,'utf8'),data,'Unexpected CDN bytes for '+name)
}
assert.deepEqual(readdirSync('cdn').sort(),[...output.keys()].sort())
for(const [name,expected] of Object.entries(JSON.parse(readFileSync('docs/api-1.0.json')).bindings)){
  const entry=name==='.'?'index':'testing'
  assert.deepEqual(Object.keys(await import('../cdn/'+entry+'.js')).sort(),expected)
}
console.log('CDN bytes and public entry points verified')
