export const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
export function checkId(id: string) {
  if (!['contacts','projects'].includes(id)) throw Error('Invalid application')
}
export function check(id: string, version: string) {
  checkId(id)
  if (typeof version !== 'string' ||
      version.length > 48 || !versionPattern.test(version)) throw Error('Invalid release')
}
export function manifest(id: string, version: string, hash: string) {
  check(id, version)
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) throw Error('Invalid SHA-256')
  const entry = '/releases/'+id+'/'+version+'/app.js'
  return {schemaVersion:1,id,version,route:'/'+id,entry,runtimeRange:'0.3.x',
    buildId:hash,files:[{path:entry,sha256:hash}]}
}
// Restrict v1 to exactly one same-origin bundle and one supported ABI.
export function validate(data: unknown, id: string, version: string, hash: string) {
  const expected = manifest(id,version,hash)
  function matches(actual: unknown, spec: unknown): boolean {
    if (!spec || typeof spec !== 'object') return actual === spec
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)!==Array.isArray(spec)) return false
    return Object.keys(actual).length===Object.keys(spec).length &&
      Object.entries(spec).every(([k,v])=>matches((actual as Record<string,unknown>)[k],v))
  }
  if (!matches(data,expected)) throw Error('Manifest mismatch')
  return expected
}
