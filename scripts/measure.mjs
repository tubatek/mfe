import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {build,version as esbuild} from 'esbuild'
import {gzipSync,brotliCompressSync} from 'node:zlib'
import {createHash} from 'node:crypto'

export async function measure(tag){
  const current=JSON.parse(readFileSync('package.json')).version
  if(tag&&!/^v\d+\.\d+\.\d+$/.test(tag))throw Error('Expected stable tag')
  const dir=mkdtempSync(join(tmpdir(),'mfe-lab-'))
  try{
    // Keep Lab, loader and toolchain fixed. Swap only the published browser modules.
    for(const path of ['packages','examples/workspace','dist/examples','dist/packages','node_modules/vue/package.json','node_modules/vue/dist/vue.runtime.esm-browser.prod.js'])
      cpSync(path,join(dir,path),{recursive:true})
    const runtime=join(dir,'dist/packages/runtime')
    const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
    const files=tag?git('ls-tree','--name-only',tag+':cdn').split(/\r?\n/):readFileSync('cdn/SHA256SUMS','utf8').trim().split(/\r?\n/).map(line=>line.split('  ')[1])
    const hash=createHash('sha256')
    for(const name of files.sort()){
      if(!/^[a-z-]+\.js$/.test(name)||name==='vue.js')continue
      const bytes=tag?execFileSync('git',['show',tag+':cdn/'+name]):readFileSync('cdn/'+name)
      writeFileSync(join(runtime,name),bytes)
      hash.update(name).update(bytes)
    }
    const js=(await build({entryPoints:[join(runtime,'index.js')],bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,write:false})).outputFiles[0].contents
    execFileSync(process.execPath,[resolve('scripts/benchmark.mjs'),'--sample'],{cwd:dir,stdio:'inherit'})
    const m=JSON.parse(readFileSync(join(dir,'dist/measurement.json')))
    return {version:tag?tag.slice(1):current,sha256:hash.digest('hex'),esbuild,raw:js.length,gzip:gzipSync(js).length,brotli:brotliCompressSync(js).length,
      ...m,coldP95:+m.coldP95.toFixed(2),warmP95:+m.warmP95.toFixed(2)}
  }finally{rmSync(dir,{recursive:true,force:true})}
}
