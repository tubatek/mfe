import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compare,summary} from './performance-gate.mjs'

function report(values){
  return {schema:1,platform:'test',arch:'x64',chromium:'test',node:'test',
    runs:values.map(x=>({cold:[...Array(18).fill(1),x,999],warm:[...Array(37).fill(1),x,999,999],heap:x}))}
}
test('nearest rank p95 per run and median across five equivalent runs',()=>{
  const base=report([80,90,100,110,130])
  assert.deepEqual(summary(base),{coldP95:100,warmP95:100,heapBytes:100})
  assert.deepEqual(compare(base,report([120,120,120,200,200])),[])
  assert.deepEqual(compare(base,report([100,100,121,121,121])),['coldP95','warmP95','heapBytes'])
  assert.throws(()=>compare(base,{...base,platform:'other'}))
  assert.throws(()=>summary(report([1,1,1,1])))
  assert.throws(()=>summary(report([1,1,1,1,NaN])))
})
