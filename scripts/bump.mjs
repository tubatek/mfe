import {insertNotes,notesSince} from './release-notes.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync, copyFileSync} from 'node:fs'

const read=file=>readFileSync(file,'utf8')
const version=()=>JSON.parse(read('package.json')).version
const npm=(...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args],{stdio:'inherit'})
const increment=process.argv[2]
assert.ok(['patch','minor','major'].includes(increment),'Use npm run bump -- patch, minor or major')
const before=version()
npm('version',increment,'--no-git-tag-version','--ignore-scripts','--no-audit')
const after=version()
const notes=await notesSince(before,after,process.env.RELEASE_BASE_SHA || 'HEAD')
writeFileSync('CHANGELOG.md',insertNotes(read('CHANGELOG.md'),after,notes))
for(const file of ['README.md','docs/consumer.md']){
  const original=read(file)
  const updated=original.replaceAll('@v'+before+'/', '@v'+after+'/')
    .replaceAll('/v'+before+'/', '/v'+after+'/')
    .replaceAll('/tag/v'+before+')','/tag/v'+after+')')
    .replaceAll('/runtime/'+before+'/', '/runtime/'+after+'/')
    .replaceAll('tubatek-mfe-'+before+'.tgz','tubatek-mfe-'+after+'.tgz')
    .replace('**'+before+'**','**'+after+'**')
  writeFileSync(file,updated)
}
npm('run','sbom')
npm('run','build:cdn')
npm('run','preview')
copyFileSync('dist/preview/tubatek-mfe-'+after+'.tgz.sha256','.github/npm-release.sha256')
console.log('Prepared v'+after+'. Review the diff and submit a PR to main. No commit or tag was created.')
