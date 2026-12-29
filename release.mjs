import { build } from 'esbuild'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { check, manifest, validate, vueVersion } from './dist/packages/runtime/manifest.js'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const json = path => JSON.parse(readFileSync(path,'utf8'))
const encode = value => JSON.stringify(value,null,2)+'\n'
export function registry(root) {
  function inspect(id, version, pin, schema) {
    check(id,version)
    const dir=join(root,id,version)
    const hash=sha(readFileSync(join(dir,'app.js')))
    if (pin !== undefined && hash!==pin) throw Error('Release changed')
    return validate(json(join(dir,'manifest.json')),id,version,hash,schema)
  }
  async function pack(id,version,entry='examples/workspace/'+id+'.ts') {
    check(id,version)
    const dir=join(root,id,version)
    if (existsSync(dir)) throw Error('Immutable version already exists')
    const result=await build({entryPoints:[entry],bundle:true,format:'esm',target:'es2022',
      external:['vue'],write:false,metafile:true,minify:true})
    const [output]=Object.values(result.metafile.outputs)
    if (result.outputFiles.length!==1 || !output.exports.includes('activate') ||
        output.imports.some(item=>item.path!=='vue')) throw Error('Unsupported bundle')
    if ((id==='projects')!==output.imports.some(item=>item.path==='vue'))
      throw Error('Bundle imports disagree with dependency policy')
    if (json('node_modules/vue/package.json').version!==vueVersion) throw Error('Vue pin differs from installation')
    const bytes=result.outputFiles[0].contents
    const data=manifest(id,version,sha(bytes))
    const temp=dir+'-'+randomUUID()
    mkdirSync(temp,{recursive:true})
    try {
      writeFileSync(join(temp,'app.js'),bytes)
      writeFileSync(join(temp,'manifest.json'),encode(data))
      renameSync(temp,dir)
    } finally {rmSync(temp,{recursive:true,force:true})}
    return {version,buildId:data.buildId,gzip:gzipSync(bytes).length}
  }
  function promote(id,version,rollback=false) {
    check(id,version)
    const file=join(root,id,'current.json')
    const lock=file+'.lock'
    mkdirSync(lock)
    const temp=file+'.'+randomUUID()
    try {
      const current=existsSync(file) ? json(file) : null
      const target=rollback ? current?.previous : {version}
      if (!target) throw Error('No previous version')
      if (rollback && !target.buildId) throw Error('Missing rollback hash')
      const next=inspect(id,target.version,target.buildId,target.schemaVersion)
      if (!rollback && next.schemaVersion!==2 && current?.version!==next.version)
        throw Error('Repack legacy artifacts before promotion')
      if (current?.version===next.version && current.buildId===next.buildId) return current
      const pointer={version:next.version,buildId:next.buildId,schemaVersion:next.schemaVersion===2 ? 2 : undefined,
        previous:current && {version:current.version,buildId:current.buildId,schemaVersion:current.schemaVersion}}
      writeFileSync(temp,encode(pointer))
      renameSync(temp,file)
      return pointer
    } finally {rmSync(temp,{force:true}); rmSync(lock,{recursive:true})}
  }
  return {pack,inspect,promote,rollback:id=>promote(id,'0.0.0',true)}
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [cmd,id,version]=process.argv.slice(2)
  const root=process.env.RELEASE_DIR || 'dist/releases'
  const store=registry(root)
  if (cmd==='init') {
    for (const app of ['contacts','projects']) {
      if (existsSync(join(root,app,'current.json'))) continue
      if (!existsSync(join(root,app,'1.0.0'))) console.log(app,await store.pack(app,'1.0.0'))
      store.promote(app,'1.0.0')
    }
  } else if (cmd==='pack') {
    check(id,version)
    const entry='examples/workspace/'+id+'.ts'
    execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--noEmit','--strict',
      '--target','ES2022','--module','NodeNext',entry],{stdio:'inherit'})
    console.log(await store.pack(id,version))
  } else if (cmd==='deploy') console.log(store.promote(id,version))
  else if (cmd==='rollback') console.log(store.rollback(id))
  else throw Error('Expected pack <app> <version>, deploy <app> <version> or rollback <app>')
}
