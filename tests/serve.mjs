import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registry } from '../release.mjs'
import { serve } from '../server.mjs'

// Always exercise the working sources, even if Lab is pinned to an older deployment.
const root=mkdtempSync(join(tmpdir(),'tubatek-suite-'))
process.on('exit',()=>rmSync(root,{recursive:true,force:true}))
const store=registry(root)
for (const app of ['contacts','projects']) {
  await store.pack(app,'1.0.0')
  store.promote(app,'1.0.0')
}
const server=serve(Number(process.env.TUBATEK_TEST_PORT||4173),root)
process.on('SIGTERM',()=>server.close())
