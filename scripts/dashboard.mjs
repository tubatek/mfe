import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {measure} from './measure.mjs'
import {limits,verify,check} from './budgets.mjs'

const path='docs/dashboard/'
const read=name=>readFileSync(path+name,'utf8').replaceAll('\r\n','\n')
const rows=JSON.parse(read('history.json'))
const mode=process.argv[2]
assert(['--record','--gate','--render','--check'].includes(mode))
if(mode==='--record'||mode==='--gate'){
  const sample=await measure()
  console.log(sample)
  if(mode==='--record'){
    check(sample)
    assert(!rows.some(r=>r.version===sample.version),'Existing release snapshot')
    rows.push(sample)
  }
  verify(rows,sample)
}
const last=rows.at(-1)
assert.equal(last.version,JSON.parse(readFileSync('package.json')).version)
assert.equal(new Set(rows.map(r=>r.version)).size,rows.length)
for(const row of rows){
  assert(/^\d+\.\d+\.\d+$/.test(row.version))
  for(const key of Object.keys(limits))assert(Number.isFinite(row[key])&&row[key]>0)
}
function file(name,text){
  const bytes=text.trim()+'\n'
  if(mode==='--gate'||mode==='--check')assert.equal(read(name),bytes,'Stale dashboard file '+name)
  else writeFileSync(path+name,bytes)
}
file('history.json',JSON.stringify(rows,null,2))
function chart(name,title,metrics){
  const h=110+rows.length*44
  const width=810/metrics.length
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="'+h+'" viewBox="0 0 960 '+h+'" font-family="Arial,sans-serif" font-size="15">',
    '<title>'+title+'</title><rect width="960" height="100%" fill="#101c32" rx="14"/>']
  function label(x,y,value,color='#eef5ff',size=15){
    svg.push('<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'">'+value+'</text>')
  }
  label(24,34,title,'#ffffff',22)
  label(24,70,'Version','#b1c5df')
  rows.forEach((r,i)=>label(24,108+i*44,'v'+r.version))
  metrics.forEach(([key,caption,color],j)=>{
    const x=134+width*j
    label(x,70,caption,color)
    const max=Math.max(...rows.map(r=>r[key]))
    rows.forEach((r,i)=>{
      const y=94+i*44
      svg.push('<rect x="'+x+'" y="'+y+'" width="'+Math.round((width-85)*r[key]/max)+'" height="17" rx="4" fill="'+color+'"/>')
      label(x+width-75,y+14,r[key])
    })
  })
  file(name+'.svg',svg.join('\n')+'\n</svg>')
}
chart('performance','Activation latency  /  median p95',[['coldP95','Cold · ms','#67e8d2'],['warmP95','Warm · ms','#a8bfff']])
chart('bundle','Minified root ESM  /  bytes',[['raw','Raw','#d3b4ff'],['gzip','gzip','#a8bfff'],['brotli','Brotli','#67e8d2']])
for(const [id,title,value] of [['size','Brotli',last.brotli+' B'],['latency','Warm p95',last.warmP95+' ms']]){
  file(id+'.svg','<svg xmlns="http://www.w3.org/2000/svg" width="144" height="22" role="img" aria-label="'+title+' '+value+'"><rect width="144" height="22" rx="4" fill="#20344f"/><path fill="#067664" d="M76 0h65q3 0 3 3v16q0 3-3 3H76z"/><g fill="white" font-family="Verdana,sans-serif" font-size="12" text-anchor="middle"><text x="38" y="15">'+title+'</text><text x="110" y="15">'+value+'</text></g></svg>')
}
const table=rows.map(r=>[r.version,r.platform,r.coldP95,r.warmP95,r.raw,r.gzip,r.brotli,r.heapBytes].join(' | ')).join('\n')
file('README.md',[
  '# TubaTek MFE quality dashboard',
  'Latest snapshot **v'+last.version+'** · [CI runs](https://github.com/tubatek/mfe/actions/workflows/pull-request-ci.yml) · [Measurements](history.json) · [Testing guide](../quality.md)',
  '## Performance',
  '![Cold and warm activation by version](performance.svg)',
  '## Bundle size',
  '![Minified root module sizes by version](bundle.svg)',
  'Each column starts at zero and uses its own scale. Lower values are better. The table gives exact values.',
  'Version | Host | Cold ms | Warm ms | Raw B | gzip B | Brotli B | Heap B\n---|---|---:|---:|---:|---:|---:|---:\n'+table,
  '## Release limits',
  'Cold p95 ≤ '+limits.coldP95+' ms · Warm p95 ≤ '+limits.warmP95+' ms · Heap ≤ '+limits.heapBytes+' B',
  'Raw ≤ '+limits.raw+' B · gzip ≤ '+limits.gzip+' B · Brotli ≤ '+limits.brotli+' B',
  '## Reading the data',
  'Versions 1.0.0 through 1.1.5 were remeasured from tagged CDN modules on one Windows host using the same Lab. Later snapshots come from release preparation. A snapshot is a candidate measurement. Confirm publication on the [releases page](https://github.com/tubatek/mfe/releases).',
  'Compare timings within one environment. Cold measures navigation to active with caching disabled. Warm measures in-page switches. Both use the median of five p95 values. Heap is median post-GC usage. This measures activation, not paint. Bundle sizes exclude optional entry points and npm metadata.',
  'See [methodology and reproduction](../quality.md#release-dashboard) for the exact toolchain, thresholds and limitations.'
].join('\n\n'))
