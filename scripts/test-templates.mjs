import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

// Run after npm run build, once per OS. Compare digests for the same preview.
const root=mkdtempSync(join(tmpdir(),'tubatek-templates-'))
try{
  for(const template of ['vanilla','vue']){
    const cwd=join(root,template)
    execFileSync(process.execPath,[resolve('cli/tubatek.mjs'),'create',cwd])
    const npm=(...args)=>execFileSync(process.execPath,[process.env.npm_execpath,...args],{cwd,stdio:'inherit'})
    npm('ci','--ignore-scripts','--prefer-offline','--no-audit','--no-fund')
    npm('run','tubatek','--','add','orders','--template',template)
    for(const command of ['build','check'])npm('run',command,'--','--version','2.0.1')
    const dir=join(cwd,'releases','2.0.1')
    assert.equal(existsSync(join(dir,'vue.js')),template==='vue')
    const bytes=readFileSync(join(dir,'manifest.json'))
    assert.equal(JSON.parse(bytes).apps.length,1)
    console.log(process.platform,template,createHash('sha256').update(bytes).digest('hex'))
  }
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}
