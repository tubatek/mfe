import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const pkg=JSON.parse(readFileSync('package.json'))
assert.equal(pkg.private,true)
assert.equal(pkg.license,'Apache-2.0')
const temp=mkdtempSync(join(tmpdir(),'tubatek-pack-'))
const github=process.argv.includes('--github')
const registry='https://npm.pkg.github.com'
const out=resolve(github?'dist/github-packages':'dist/preview')
const notices=['LICENSE','NOTICE','THIRD_PARTY.md']
const files=['testing.js','testing.d.ts','remote.js','remote.d.ts','manifest.js','manifest.d.ts','permissions.js','permissions.d.ts','index.js','index.d.ts','events.js','events.d.ts','router.js','router.d.ts','dependencies.js','dependencies.d.ts','resources.js','resources.d.ts','services.js','services.d.ts']
const npm=(cwd,...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args],
  {cwd,encoding:'utf8',env:{...process.env,npm_config_ignore_scripts:'true'}})

try {
  mkdirSync(out,{recursive:true})
  const stage=join(temp,'stage')
  mkdirSync(stage)
  const copyText=(src,dest)=>writeFileSync(dest,readFileSync(src,'utf8').replaceAll('\r\n','\n'))
  for (const file of files) copyText('dist/packages/runtime/'+file,join(stage,file))
  copyText('dist/packages/vue/index.js',join(stage,'vue.js'))
  const vueTypes=readFileSync('dist/packages/vue/index.d.ts','utf8').replaceAll('\r\n','\n')
  writeFileSync(join(stage,'vue.d.ts'),vueTypes.replace('../runtime/index.js','./index.js'))
  copyText('docs/consumer.md',join(stage,'README.md'))
  copyText('SECURITY.md',join(stage,'SECURITY.md'))
  for(const name of notices)copyText(name,join(stage,name))
  const meta={name:pkg.name,version:pkg.version,repository:{type:'git',url:'git+https://github.com/tubatek/mfe.git'},license:'Apache-2.0',type:'module',
    description:pkg.description,author:pkg.author,homepage:pkg.homepage,bugs:pkg.bugs,keywords:pkg.keywords,
    peerDependencies:pkg.peerDependencies,peerDependenciesMeta:pkg.peerDependenciesMeta,
    exports:{'./vue':{types:'./vue.d.ts',import:'./vue.js'},'./testing':{types:'./testing.d.ts',import:'./testing.js'},'.':{types:'./index.d.ts',import:'./index.js'}}}
  if(github){
    assert.equal(pkg.name,'@tubatek/mfe')
    assert.match(pkg.version,/^\d+\.\d+\.\d+$/)
    delete meta.private
    meta.repository={type:'git',url:'git+https://github.com/tubatek/mfe.git'}
    meta.publishConfig={registry,access:'restricted',tag:'preview'}
  }
  writeFileSync(join(stage,'package.json'),JSON.stringify(meta,null,2)+'\n')
  const [pack]=JSON.parse(npm(stage,'pack','--offline','--json','--pack-destination',out))
  const expected=[...files,'vue.js','vue.d.ts',...notices,'README.md','SECURITY.md','package.json'].sort()
  assert.deepEqual(pack.files.map(f=>f.path).sort(),expected)
  const archive=join(out,pack.filename)
  const consumer=join(temp,'consumer')
  mkdirSync(consumer)
  writeFileSync(join(consumer,'package.json'),'{"private":true,"type":"module"}')
  npm(consumer,'install','--offline','--ignore-scripts','--no-audit','--no-fund',archive)
  for (const file of expected)
    assert.deepEqual(readFileSync(join(consumer,'node_modules',pkg.name,file)),readFileSync(join(stage,file)))
  if (process.argv.includes('--scan'))
    execFileSync('gitleaks',['dir','--redact',stage],{stdio:'inherit'})
  const source="import { runContract } from '@tubatek/mfe/testing'; if(typeof runContract!=='function') throw Error(); import { createWorkspace, createDependencies } from '@tubatek/mfe'; if (typeof createWorkspace !== 'function' || typeof createDependencies !== 'function') throw Error('Missing export')"
  writeFileSync(join(consumer,'check.ts'),source)
  execFileSync(process.execPath,['--input-type=module','-e',source],{cwd:consumer})
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','es2022','--module','NodeNext','check.ts'],{cwd:consumer})
  // Verify the installed adapter with the workspace Vue peer, offline.
  const {symlinkSync}=await import('node:fs')
  symlinkSync(resolve('node_modules/vue'),join(consumer,'node_modules/vue'),'junction')
  const vueSource="import {defineVueApplication,vueApp} from '@tubatek/mfe/vue'; defineVueApplication({component:{},setup(app,ctx){app.provide('tenant',ctx.session.tenant)}});vueApp(()=>({}))"
  writeFileSync(join(consumer,'vue-check.ts'),vueSource)
  execFileSync(process.execPath,['--input-type=module','-e',vueSource],{cwd:consumer})
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','es2022','--module','NodeNext','vue-check.ts'],{cwd:consumer})
  if(github){
    const result=JSON.parse(npm(stage,'publish',archive,'--dry-run','--offline','--ignore-scripts',
      '--registry',registry,'--tag','preview','--access','restricted','--json'))
    const report=result[pkg.name]??result
    assert.equal(report.integrity,pack.integrity)
    assert.equal(report.name,pkg.name)
    assert.equal(report.version,pkg.version)
    assert.deepEqual(report.files.map(file=>file.path).sort(),expected)
    console.log('Offline GitHub Packages rehearsal passed. No upload.')
  }
  const hash=createHash('sha256').update(readFileSync(archive)).digest('hex')
  writeFileSync(archive+'.sha256',hash+'  '+pack.filename+'\n')
  console.log(pack.filename,pack.size,'bytes,',expected.length,'verified files, JS and TS consumer passed',hash)
} finally { rmSync(temp,{recursive:true,force:true}) }
