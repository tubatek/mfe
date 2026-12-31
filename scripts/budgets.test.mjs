import {test} from 'node:test'
import assert from 'node:assert/strict'
import {limits,check,verify} from './budgets.mjs'

test('budgets fail closed for invalid samples and each regression',()=>{
  check(limits)
  for(const [key,max] of Object.entries(limits))
    for(const bad of [0,NaN,undefined,Infinity,max+1])
      assert.throws(()=>check({...limits,[key]:bad}),new RegExp(key))
})
test('release must match the reviewed snapshot but timings may fluctuate',()=>{
  const row={...limits,version:'1.0.0',sha256:'abc',esbuild:'test'}
  verify([row],{...row,coldP95:50})
  for(const key of ['sha256','version','raw','gzip','brotli','esbuild'])
    assert.throws(()=>verify([row],{...row,[key]:1}),/mismatch/)
  assert.throws(()=>verify([row],{...row,warmP95:16}),/warmP95/)
})
