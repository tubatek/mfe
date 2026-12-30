import assert from 'node:assert/strict'

export function isBump(previous,current) {
  const parse=value=>{
    assert.match(value,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,'Expected a stable x.y.z version')
    const parts=value.split('.').map(Number)
    assert.ok(parts.every(Number.isSafeInteger))
    return parts
  }
  const from=parse(previous),to=parse(current)
  const index=from.findIndex((part,i)=>part!==to[i])
  if(index===-1)return false
  assert.ok(to[index]>from[index],'Version rollback is not a release')
  return true
}
