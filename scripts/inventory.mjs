import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'

const read = file => JSON.parse(readFileSync(file,'utf8'))
const pkg=read('package.json')
const lock=read('package-lock.json').packages
assert.equal(pkg.private,true)
assert.equal(pkg.license,'UNLICENSED')
assert.equal(lock[''].version,pkg.version)
assert.deepEqual(lock[''].devDependencies,pkg.devDependencies)
for (const [key,value] of Object.entries(pkg.devDependencies))
  assert.equal(value,lock['node_modules/'+key].version)

const allowed=new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC'])
const restricted=new Set(['axe-core','@axe-core/playwright'])
const rows=[]
for (const [path,p] of Object.entries(lock)) {
  if (!path) continue
  const name=path.split('node_modules/').at(-1)
  assert.equal(p.dev,true,path)
  assert.equal(p.resolved,'https://registry.npmjs.org/'+name+'/-/'+name.split('/').at(-1)+'-'+p.version+'.tgz',path)
  assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,path)
  if (p.hasInstallScript) assert.ok(['esbuild','fsevents'].includes(name),path)
  if (restricted.has(name)) assert.equal(p.license,'MPL-2.0')
  else if(name==='tslib') assert.equal(p.license,'0BSD')
  else assert.ok(allowed.has(p.license),path)
  rows.push([name,p.version,p.license,p.hasInstallScript?'yes':'no',p.optional?'yes':'no'])
}
const csv='name,version,license,install_script,optional\n'+rows.map(row=>row.join(',')).join('\n')+'\n'
const bom=JSON.parse(execFileSync(process.execPath,[process.env.npm_execpath,'sbom','--offline','--package-lock-only','--sbom-format','cyclonedx'],{encoding:'utf8'}))
// npm can derive the root display name from the checkout folder.
assert.equal(bom.metadata.component['bom-ref'],pkg.name+'@'+pkg.version)
const [group,name]=pkg.name.split('/')
Object.assign(bom.metadata.component,{group,name})
assert.equal(bom.components.length,rows.length)
for (const [name,version,license] of rows) {
  const c=bom.components.find(c=>c.name===name && c.version===version)
  assert.equal(c?.licenses[0].license.id,license,name)
  const hex=Buffer.from(lock['node_modules/'+name].integrity.slice(7),'base64').toString('hex')
  assert.ok(c.hashes.some(h=>h.alg==='SHA-512' && h.content===hex),name)
}
const path='docs/sbom.cdx.json'
const list='docs/licenses.csv'
if (process.argv.includes('--write')) {
  writeFileSync(path,JSON.stringify(bom,null,2)+'\n')
  writeFileSync(list,csv)
} else {
  const saved=read(path)
  for (const item of [saved,bom]) {
    delete item.serialNumber
    delete item.metadata.timestamp
    delete item.metadata.tools
  }
  assert.deepEqual(saved,bom,'SBOM drift. Review dependencies before running npm run sbom')
  assert.equal(readFileSync(list,'utf8').replaceAll('\r\n','\n'),csv)
}
console.log(rows.length,'locked components reviewed against inventory policy')
