import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const pkg=JSON.parse(readFileSync('package.json'))
const signatures={}
const files=['index','testing','services','manifest','dependencies','events','remote','permissions','router','resources']
for(const path of [...files.map(name=>'runtime/'+name),'vue/index','angular/index','react/index','elements/index']){
  const source=readFileSync('dist/packages/'+path+'.d.ts','utf8').replaceAll('\r\n','\n')
  signatures[path]=createHash('sha256').update(source).digest('hex')
}
const snapshot={exports:pkg.exports,signatures,bindings:{}}
for(const [name,entry] of Object.entries(pkg.exports)){
  snapshot.bindings[name]=Object.keys(await import('../'+entry.import)).sort()
}
if(process.argv[2]==='--print')console.log(JSON.stringify(snapshot,null,2))
else{
  assert.deepEqual(snapshot,JSON.parse(readFileSync('docs/api-1.1.json')),'API drift. Review signatures against docs/api-1.1.json')
  console.log('RC API matches frozen declarations and ESM exports')
}
