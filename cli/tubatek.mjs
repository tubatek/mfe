#!/usr/bin/env node
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import http from 'node:http'
import {createRequire} from 'node:module'
import {basename,dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'

const here=dirname(fileURLToPath(import.meta.url))
const base=dirname(here)
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n')
const parse=path=>JSON.parse(read(path))
const encode=value=>JSON.stringify(value,null,2)+'\n'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const write=(path,bytes)=>writeFileSync(path,bytes,{flag:'wx'})
const help='tubatek create <directory> | add <id> --template vue|vanilla | dev [--port N] | build [--version X.Y.Z] | check [--version X.Y.Z] | serve [--version X.Y.Z] [--port N]'
function requireThat(ok,reason){if(!ok)throw Error(reason)}
function name(id){
  requireThat(typeof id==='string' && /^[a-z][a-z0-9-]{0,62}$/.test(id) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9]|apps)$/.test(id),'Invalid or reserved app ID')
  return id
}
function folder(path){
  requireThat(lstatSync(path).isDirectory(),'Expected directory, no links: '+path)
}
function template(path){return read(join(here,'templates',path))}
function create(destination){
  requireThat(destination,'Directory required')
  const dest=resolve(destination)
  if(!existsSync(dest))mkdirSync(dest)
  folder(dest)
  requireThat(!readdirSync(dest).length,'Destination is not empty')
  const pkg=parse(join(base,'package.json'))
  const runtime=existsSync(join(base,'vendor'))?join(base,'vendor'):join(base,'dist/packages')
  const modules=['runtime/index','runtime/remote','runtime/manifest','runtime/permissions','runtime/router','runtime/events','runtime/resources','runtime/services','runtime/dependencies','vue/index']
  const files=new Map()
  for(const name of ['LICENSE','NOTICE','THIRD_PARTY.md'])files.set('vendor/'+name,read(join(existsSync(join(base,'vendor'))?join(base,'vendor'):base,name)))
  for(const key of modules)for(const ext of ['js','d.ts'])
    files.set('vendor/'+key+'.'+ext,read(join(runtime,key+'.'+ext)))
  const lock=parse(join(base,'package-lock.json'))
  const devDependencies=Object.fromEntries(['vue','typescript','esbuild'].map(k=>[k,pkg.devDependencies[k]]))
  const scripts={tubatek:'node tools/tubatek.mjs',dev:'node tools/tubatek.mjs dev',
    build:'node tools/tubatek.mjs build',check:'node tools/tubatek.mjs check',serve:'node tools/tubatek.mjs serve'}
  const root={name:'tubatek-workspace',version:'1.0.0',license:'UNLICENSED',devDependencies,engines:{node:'>=22'}}
  lock.name=root.name
  lock.version=root.version
  lock.packages['']=root
  for(const key of Object.keys(lock.packages))
    if(/^node_modules\/(?:@angular|@types|react|react-dom|rxjs|scheduler|tslib|@axe-core|@playwright|axe-core|playwright|playwright-core|fsevents)(\/|$)/.test(key))delete lock.packages[key]
  files.set('package.json',encode({...root,type:'module',private:true,scripts}))
  files.set('package-lock.json',encode(lock))
  files.set('tsconfig.json',encode({compilerOptions:{strict:true,noEmit:true,target:'ES2022',module:'NodeNext',types:[]},include:['shell.ts','apps/**/*.ts']}))
  files.set('.gitignore','node_modules/\nreleases/\n.env*\n')
  files.set('README.md','# Private TubaTek workspace\n\nRun npm ci --ignore-scripts then npm run tubatek -- add contacts --template vue and npm run dev. Run npm run build then npm run check and npm run serve for release 1.0.0. Use a new --version after edits.\n')
  files.set('tools/tubatek.mjs',read(fileURLToPath(import.meta.url)))
  for(const file of ['index.html','shell.ts','shell.css','vue.ts','vanilla.ts'])
    files.set('tools/templates/'+file,template(file))
  for(const file of ['index.html','shell.ts','shell.css'])
    files.set(file,template(file).replaceAll('__WORKSPACE__',basename(dest).replace(/[^a-zA-Z0-9 _-]/g,'-')))
  mkdirSync(join(dest,'apps'))
  for(const [key,bytes] of files){
    const path=join(dest,key)
    mkdirSync(dirname(path),{recursive:true})
    write(path,bytes)
  }
  console.log('Created',dest,'\nRun npm ci --ignore-scripts inside the workspace.')
}

const templates=['vue','vanilla']
function add(id,kind){
  name(id)
  requireThat(templates.includes(kind),'Expected --template vue or vanilla')
  const dir=join('apps',id)
  const src=template(kind+'.ts').replaceAll('__APP__',id)
  mkdirSync(dir)
  write(join(dir,'index.ts'),src)
  write(join(dir,'app.json'),encode({id,template:kind}))
  console.log('Added',id,kind)
}
function metadata(version,apps,assets){
  const needsVue=apps.some(app=>app.template==='vue')
  const paths=['index.html','shell.css','shell.js',...(needsVue?['vue.js']:[])]
  const files=Object.fromEntries(paths.map(file=>[file,hash(assets.get(file))]))
  return {schemaVersion:1,version,files,apps:apps.map(({id,template})=>({
    id,template,sha256:hash(assets.get('apps/'+id+'.js'))
  }))}
}
async function compile(version,dev=false){
  const req=createRequire(resolve('package.json'))
  const {build}=req('esbuild')
  const apps=readdirSync('apps').sort().map(id=>{
    name(id)
    folder(join('apps',id))
    const item=parse(join('apps',id,'app.json'))
    requireThat(isDeepStrictEqual(item,{id,template:item.template}) && templates.includes(item.template),'Invalid app config: '+id)
    return item
  })
  requireThat(dev || apps.length,'Add an app before building')
  if(!dev)execFileSync(process.execPath,[req.resolve('typescript/bin/tsc'),'-p','tsconfig.json'],{stdio:'inherit'})
  const assets=new Map(['index.html','shell.css'].map(k=>[k,Buffer.from(read(k))]))
  async function bundle(entry,key,vue){
    const result=await build({entryPoints:[entry],platform:'browser',format:'esm',target:'es2022',
      bundle:true,external:['vue'],write:false,metafile:true,minify:!dev})
    const [info]=Object.values(result.metafile.outputs)
    requireThat(result.outputFiles.length===1 && (key==='shell.js'||info.exports.includes('activate')) &&
      info.imports.every(i=>i.path==='vue') && vue===info.imports.some(i=>i.path==='vue'),'Invalid entry or imports: '+entry)
    assets.set(key,Buffer.from(result.outputFiles[0].contents))
  }
  await bundle('shell.ts','shell.js',false)
  for(const {id,template} of apps)
    await bundle('apps/'+id+'/index.ts','apps/'+id+'.js',template==='vue')
  if(apps.some(app=>app.template==='vue'))
    assets.set('vue.js',readFileSync(req.resolve('vue/dist/vue.runtime.esm-browser.prod.js')))
  assets.set('manifest.json',Buffer.from(encode(metadata(version,apps,assets))))
  return assets
}
function check(version){
  const dir=join('releases',version)
  folder('releases')
  folder(dir)
  folder(join(dir,'apps'))
  const assets=new Map()
  for(const prefix of ['','apps/']){
    for(const file of readdirSync(join(dir,prefix))){
      if(!prefix && file==='apps')continue
      const path=join(dir,prefix,file)
      requireThat(lstatSync(path).isFile(),'Unexpected directory or link')
      assets.set(prefix+file,readFileSync(path))
    }
  }
  const manifest=JSON.parse(assets.get('manifest.json').toString())
  requireThat(Array.isArray(manifest.apps) && manifest.apps.length,'Missing apps')
  let last=''
  for(const {id,template} of manifest.apps){
    requireThat(name(id)>last && templates.includes(template),'Invalid app list')
    last=id
  }
  const expected=metadata(version,manifest.apps,assets)
  requireThat(isDeepStrictEqual(expected,manifest) &&
    assets.size===1+manifest.apps.length+Object.keys(expected.files).length,'Manifest or integrity mismatch')
  console.log('Verified',version,manifest.apps.length,'apps')
  return assets
}
async function release(version){
  if(!existsSync('releases'))mkdirSync('releases')
  folder('releases')
  const path=join('releases',version)
  requireThat(!existsSync(path),'Immutable release already exists')
  const assets=await compile(version)
  const stage=mkdtempSync(join('releases','.stage-'))
  try {
    mkdirSync(join(stage,'apps'))
    for(const [file,bytes] of assets)write(join(stage,file),bytes)
    renameSync(stage,path)
  } finally {rmSync(stage,{recursive:true,force:true})}
  check(version)
}
function serve(assets,port,dev){
  const server=http.createServer(async(req,res)=>{
    try{
      const path=req.url.split('?')[0]
      if(req.method!=='GET' || !['127.0.0.1','localhost'].includes(req.headers.host?.split(':')[0]))
        return res.writeHead(403).end()
      const html=/^\/[a-z0-9/-]*$/.test(path)
      if(dev && html)assets=await compile('dev',true)
      const key=html?'index.html':path.slice(1)
      if(!assets.has(key))return res.writeHead(404).end()
      const data=assets.get(key)
      const inline=assets.get('index.html').toString().match(/<script type="importmap">([^<]+)<\/script>/)?.[1]??''
      const digest=createHash('sha256').update(inline).digest('base64')
      const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',json:'application/json'}
      res.writeHead(200,{'Content-Type':types[key.split('.').at(-1)],'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; script-src 'self' blob: 'sha256-"+digest+"'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; worker-src 'none'"}).end(data)
    }catch(error){console.error(error.message);res.writeHead(500).end('Build failed')}
  })
  server.on('error',error=>{console.error(error.message);process.exitCode=1})
  server.listen(port,'127.0.0.1',()=>console.log('TubaTek http://127.0.0.1:'+server.address().port))
}
async function main([cmd,...args]){
  if(!cmd || cmd==='--help')return console.log(help)
  if(cmd==='create' && args.length===1)return create(args[0])
  folder('apps')
  folder('vendor')
  if(cmd==='add' && args.length===3 && args[1]==='--template')return add(args[0],args[2])
  const opts=new Map()
  for(let i=0;i<args.length;i+=2){
    const key=args[i]
    requireThat(!opts.has(key) && args[i+1] && (key==='--port' && ['serve','dev'].includes(cmd) ||
      key==='--version' && ['build','serve','check'].includes(cmd)),help)
    opts.set(key,args[i+1])
  }
  const version=opts.get('--version')??'1.0.0'
  requireThat(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) && version.length<48,'Invalid version')
  const port=opts.get('--port')??'4180'
  requireThat(/^\d{1,5}$/.test(port) && +port<=65535,'Invalid port')
  if(cmd==='build')return release(version)
  if(cmd==='check')return check(version)
  if(cmd==='serve')return serve(check(version),+port,false)
  if(cmd==='dev')return serve(await compile('dev',true),+port,true)
  throw Error(help)
}
main(process.argv.slice(2)).catch(error=>{console.error('tubatek:',error.message);process.exitCode=1})
