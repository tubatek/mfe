import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,X509Certificate} from 'node:crypto'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const releases=[
  {version:'1.2.0',commit:'66affaa01d4328e9aa762b165699805707d0afad',
    sha256:'c1fc722323f0d65aee176223e9fb2862b3574d9cf34d6d464eb7936341b1c02f'},
  {version:'1.2.1',commit:'583e9f4cf8739cc58a53f32726084314309ffcb8',
    sha256:'7bf5644d318a2c9d9da1e50866aea46374895103bb6e3f7fa5d277cdc87548cd'}
]
const name='@tubatek/mfe'
const vue='3.5.48'
const registry='https://registry.npmjs.org/'
const repository='https://github.com/tubatek/mfe'
const provenance='https://slsa.dev/provenance/v1'
const [mode,input]=process.argv.slice(2)
assert(input && ['prepare','run'].includes(mode),
  'Usage: npm exec --offline -c "node scripts/offline-rollback.mjs <prepare|run> <work-dir>"')
assert(process.env.npm_execpath,'Invoke this script through npm exec')
const work=resolve(input)
const readJson=file=>JSON.parse(readFileSync(file,'utf8'))
const hash=(bytes,algorithm,encoding='hex')=>createHash(algorithm).update(bytes).digest(encoding)
const archive=version=>join(work,'mfe-'+version+'.tgz')
const verification=version=>join(work,'verify-'+version)
const installFlags=['--ignore-scripts','--no-audit','--no-fund']

function npm(cwd,...args){
  return execFileSync(process.execPath,[process.env.npm_execpath,...args,
    '--offline='+(mode==='run'),'--registry='+registry,'--cache='+join(work,'npm-cache')],
  {cwd,encoding:'utf8'})
}

function verify(release,bytes,audit,lock){
  const {version,commit,sha256}=release
  assert.equal(hash(bytes,'sha256'),sha256,'Reviewed release SHA-256')
  const integrity='sha512-'+hash(bytes,'sha512','base64')
  const entry=lock.packages['node_modules/'+name]
  assert.equal(entry.version,version)
  assert.equal(entry.integrity,integrity,'npm lockfile SHA-512')
  assert.deepEqual(audit.invalid,[])
  assert.deepEqual(audit.missing,[])
  const target=audit.verified.find(record=>record.name===name && record.version===version)
  assert.equal(target?.registry,registry)
  const bundle=target.attestationBundles.find(item=>item.predicateType===provenance)
  assert(bundle,'Expected verified SLSA provenance for '+name+'@'+version)
  const certificate=new X509Certificate(Buffer.from(
    bundle.bundle.verificationMaterial.certificate.rawBytes,'base64'))
  const workflow='.github/workflows/npm-publish.yml'
  const ref='refs/heads/main'
  assert.equal(certificate.subjectAltName,'URI:'+repository+'/'+workflow+'@'+ref)
  const statement=JSON.parse(Buffer.from(bundle.bundle.dsseEnvelope.payload,'base64'))
  assert.equal(statement.predicateType,provenance)
  assert(statement.subject.some(subject=>subject.digest.sha512===hash(bytes,'sha512')
    && subject.name==='pkg:npm/%40tubatek/mfe@'+version),'Attestation subject must identify the archive')
  const definition=statement.predicate.buildDefinition
  assert.deepEqual(definition.externalParameters.workflow,{
    repository,ref,path:workflow
  })
  assert(definition.resolvedDependencies.some(dep=>
    dep.uri==='git+'+repository+'@'+ref && dep.digest.gitCommit===commit),
  'Attestation must identify the reviewed release commit')
  return integrity
}

async function prepare(){
  mkdirSync(work)
  for(const release of releases){
    const {version}=release
    const dir=verification(version)
    mkdirSync(dir)
    writeFileSync(join(dir,'package.json'),JSON.stringify({private:true}))
    npm(dir,'install',...installFlags,'--save-exact',name+'@'+version,'vue@'+vue)
    const audit=npm(dir,'audit','signatures','--json','--include-attestations')
    const lock=readJson(join(dir,'package-lock.json'))
    const url=registry+name+'/-/mfe-'+version+'.tgz'
    assert.equal(lock.packages['node_modules/'+name].resolved,url)
    const response=await fetch(url,{redirect:'error'})
    assert(response.ok,'Failed to download '+url)
    const bytes=Buffer.from(await response.arrayBuffer())
    verify(release,bytes,JSON.parse(audit),lock)
    writeFileSync(archive(version),bytes)
    writeFileSync(join(dir,'audit.json'),audit)
    console.log('Verified npm signatures, provenance and archive integrity:',version)
  }
}

async function exercise(browser,consumer,version){
  const result=await build({absWorkingDir:consumer,entryPoints:['fixture.mjs'],
    bundle:true,metafile:true,write:false,platform:'browser'})
  const vueModules=Object.keys(result.metafile.inputs).filter(path=>
    /(?:^|\/)node_modules\/vue\/dist\/vue\.runtime\.esm-bundler\.js$/.test(path.replaceAll('\\','/')))
  assert.equal(vueModules.length,1,'The host and adapter must bundle exactly one Vue runtime')
  const context=await browser.newContext({offline:true,serviceWorkers:'block'})
  try{
    const page=await context.newPage()
    const url='http://consumer.test/contract'
    const unexpected=[]
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>{
      if(route.request().url()===url && route.request().isNavigationRequest()){
        return route.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'})
      }
      unexpected.push(route.request().url())
      return route.abort()
    })
    await page.goto(url)
    await page.addScriptTag({content:result.outputFiles[0].text})
    await page.evaluate(version=>window.checkRelease(version),version)
    assert.deepEqual(errors,[])
    assert.deepEqual(unexpected,[])
  }finally{
    await context.close()
  }
}

async function run(){
  const integrities=new Map()
  for(const release of releases){
    const dir=verification(release.version)
    integrities.set(release.version,verify(release,readFileSync(archive(release.version)),
      readJson(join(dir,'audit.json')),readJson(join(dir,'package-lock.json'))))
  }
  const [prior,next]=releases.map(release=>release.version)
  // A fresh consumer preserves its lockfile and installed tree across both transitions.
  const consumer=mkdtempSync(join(work,'consumer-'))
  let browser
  try{
    for(const file of ['package.json','package-lock.json']){
      copyFileSync(join(verification(prior),file),join(consumer,file))
    }
    copyFileSync(new URL('./offline-rollback-fixture.mjs',import.meta.url),join(consumer,'fixture.mjs'))
    browser=await chromium.launch()
    let baseline
    let peers
    for(const version of [prior,next,prior]){
      npm(consumer,'install',...installFlags,'--save-exact',archive(version))
      const packages=readJson(join(consumer,'package-lock.json')).packages
      const mfe=packages['node_modules/'+name]
      const dependencies={...packages}
      delete dependencies['node_modules/'+name]
      delete dependencies['']
      assert.equal(mfe.version,version)
      assert.equal(mfe.integrity,integrities.get(version))
      assert.equal(readJson(join(consumer,'node_modules',name,'package.json')).version,version)
      assert.equal(dependencies['node_modules/vue'].version,vue)
      peers??=dependencies
      assert.deepEqual(dependencies,peers,'Expected the same Vue dependency graph')
      if(version===prior){
        baseline??=packages
        assert.deepEqual(packages,baseline,'Rollback must restore the initial lock tree')
      }
      await exercise(browser,consumer,version)
      console.log('Verified offline consumer:',version)
    }
  }finally{
    try{await browser?.close()}finally{rmSync(consumer,{recursive:true,force:true})}
  }
}

if(mode==='prepare')await prepare()
else await run()
