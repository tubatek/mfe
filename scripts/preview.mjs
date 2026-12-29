import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const pkg=JSON.parse(readFileSync('package.json'))
assert.equal(pkg.private,true)
assert.equal(pkg.license,'UNLICENSED')
const temp=mkdtempSync(join(tmpdir(),'tubatek-pack-'))
const out=resolve('dist/preview')
const files=['remote.js','remote.d.ts','manifest.js','manifest.d.ts','permissions.js','permissions.d.ts','index.js','index.d.ts','events.js','events.d.ts','router.js','router.d.ts','dependencies.js','dependencies.d.ts','resources.js','resources.d.ts','services.js','services.d.ts']
const npm=(cwd,...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args],
  {cwd,encoding:'utf8',env:{...process.env,npm_config_ignore_scripts:'true'}})

try {
  mkdirSync(out,{recursive:true})
  const stage=join(temp,'stage')
  mkdirSync(stage)
  const copyText=(src,dest)=>writeFileSync(dest,readFileSync(src,'utf8').replaceAll('\r\n','\n'))
  for (const file of files) copyText('dist/packages/runtime/'+file,join(stage,file))
  copyText('docs/consumer.md',join(stage,'README.md'))
  copyText('SECURITY.md',join(stage,'SECURITY.md'))
  const meta={name:pkg.name,version:pkg.version,private:true,license:'UNLICENSED',type:'module',
    exports:{'.':{types:'./index.d.ts',import:'./index.js'}}}
  writeFileSync(join(stage,'package.json'),JSON.stringify(meta,null,2)+'\n')
  const [pack]=JSON.parse(npm(stage,'pack','--offline','--json','--pack-destination',out))
  const expected=[...files,'README.md','SECURITY.md','package.json'].sort()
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
  const source="import { createWorkspace, createDependencies } from '@tubatek/mfe'; if (typeof createWorkspace !== 'function' || typeof createDependencies !== 'function') throw Error('Missing export')"
  writeFileSync(join(consumer,'check.ts'),source)
  execFileSync(process.execPath,['--input-type=module','-e',source],{cwd:consumer})
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','es2022','--module','NodeNext','check.ts'],{cwd:consumer})
  const hash=createHash('sha256').update(readFileSync(archive)).digest('hex')
  writeFileSync(archive+'.sha256',hash+'  '+pack.filename+'\n')
  console.log(pack.filename,pack.size,'bytes,',expected.length,'verified files, JS and TS consumer passed',hash)
} finally { rmSync(temp,{recursive:true,force:true}) }
