import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {progress,compareBuilds} from './readiness.mjs'

const source=readFileSync('docs/backlog.csv','utf8').trimEnd()
test('open mandatory items block release and Public Preview remains tracked',()=>{
  const deferred=source.replace(/TT-15D,15,P1,\w+/, 'TT-15D,15,P1,Pending')
  assert(progress(deferred).open.includes('TT-15D'))
  assert(!progress(deferred).blocked.includes('TT-15D'))
  const complete=source.replace(/,(Review|Pending|Planned),/g,',Done,')
  assert.equal(progress(complete).decision,'CHECKS COMPLETE')
  const report=progress(complete.replace('TT-16C,16,P0,Done','TT-16C,16,P0,Review'))
  assert.equal(report.decision,'HOLD')
  assert.deepEqual(report.blocked,['TT-16C'])
  assert.equal(report.done,46)
})
test('scope changes, missing evidence and unknown states fail closed',()=>{
  for(const bad of [source.replace('MFE-01','MFE-02'),source.replace(',Done,',',Passed,'),
    source.replace('TT-12B,12,P0','TT-12B,12,P1'),source.split('\n').slice(0,-1).join('\n'),
    source.replace('docs/contract.md','')])assert.throws(()=>progress(bad))
})
test('two matching artifacts must also match the reviewed digest',()=>{
  const a=Buffer.from('fixture'),b=Buffer.from('different')
  const digest=createHash('sha256').update(a).digest('hex')
  assert.equal(compareBuilds(a,Buffer.from(a),digest),digest)
  assert.throws(()=>compareBuilds(a,b,digest))
  assert.throws(()=>compareBuilds(b,b,digest))
  assert.throws(()=>compareBuilds(Buffer.alloc(0),Buffer.alloc(0),digest))
})
