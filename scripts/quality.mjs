import {readFileSync, readdirSync, appendFileSync, statSync} from 'node:fs'
import {gzipSync, brotliCompressSync, gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import ts from 'typescript'

const version=JSON.parse(readFileSync('package.json')).version
const archive='dist/preview/tubatek-mfe-'+version+'.tgz'
const tar=gunzipSync(readFileSync(archive))
const bundle=await build({entryPoints:['dist/packages/runtime/index.js'],bundle:true,
  platform:'browser',format:'esm',target:'es2022',minify:true,write:false})
const js=bundle.outputFiles[0].contents
const rows=['### Bundle size (bytes)','', 'Artifact | Raw | gzip | Brotli','---|---:|---:|---:',
  'npm tar | '+tar.length+' | '+statSync(archive).size+' | '+brotliCompressSync(tar).length,
  'Minified root ESM | '+js.length+' | '+gzipSync(js).length+' | '+brotliCompressSync(js).length]

const functions=[], blocks=new Map()
for(const folder of ['runtime','vue']){
  for(const name of readdirSync('packages/'+folder).filter(n=>n.endsWith('.ts')&&!n.endsWith('.d.ts'))){
    const file=folder+'/'+name
    const source=ts.createSourceFile(file,readFileSync('packages/'+file,'utf8'),ts.ScriptTarget.Latest,true)
    function visit(node){
      if(ts.isFunctionLike(node)&&node.body){
        const line=n=>source.getLineAndCharacterOfPosition(n).line+1
        const start=line(node.getStart())
        const location=file+'#L'+start
        let branches=0
        function count(child){
          if(ts.isFunctionLike(child))return
          if(ts.isIfStatement(child)||ts.isIterationStatement(child,false)||ts.isConditionalExpression(child)||
            ts.isCaseClause(child)||ts.isCatchClause(child))branches++
          ts.forEachChild(child,count)
        }
        count(node.body)
        functions.push({location,branches,lines:line(node.end)-start+1})
        const key=node.body.getText(source)
        if(key.length>=120){
          if(!blocks.has(key))blocks.set(key,[])
          blocks.get(key).push(location)
        }
      }
      ts.forEachChild(node,visit)
    }
    visit(source)
  }
}
const copies=[...blocks.values()].filter(list=>list.length>1)
rows.push('','### Maintainability','','Function | Branch points | Lines','---|---:|---:')
for(const f of functions.sort((a,b)=>b.branches-a.branches||b.lines-a.lines).slice(0,8))
  rows.push(f.location+' | '+f.branches+' | '+f.lines)
rows.push('',functions.length+' functions, '+copies.length+' repeated body groups (120+ characters).',
  ...copies.slice(0,10).map(group=>'- '+group.join(', ')))
const text=rows.join('\n')+'\n'
console.log(text)
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,text)
