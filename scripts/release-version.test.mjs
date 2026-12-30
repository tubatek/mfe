import test from 'node:test'
import assert from 'node:assert/strict'
import {isBump} from './release-version.mjs'

test('numeric stable releases and unchanged versions',()=>{
  for(const v of ['1.1.10','1.2.0','2.0.0'])assert.ok(isBump('1.1.9',v))
  assert.equal(isBump('1.1.9','1.1.9'),false)
})
test('reject invalid versions, prereleases and downgrades',()=>{
  for(const v of ['1.1.8','0.2.0','1.2.0-rc.1','1.2.0+test','01.2.0','v1.2.0','1.2'])
    assert.throws(()=>isBump('1.1.9',v))
})
