import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export function progress(csv){
  const [header,...lines]=csv.trimEnd().split(/\r?\n/)
  assert.equal(header,'id,sprint,priority,status,owner,depends_on,deliverable,acceptance,evidence')
  const ids=new Set(),open=[],mandatory=[]
  for(const line of lines){
    const fields=line.split(',')
    const [id,,priority,status]=fields
    assert.equal(fields.length,9,'Expected nine plain fields per ticket')
    assert.match(id,/^(MFE-\d{2}|TT-\d{2}[A-Z])$/)
    assert(!ids.has(id),'Duplicate ticket')
    ids.add(id)
    assert(['P0','P1'].includes(priority))
    assert(['Done','Review','Pending','Planned'].includes(status))
    if(status==='Done')assert(fields[8].trim(),'Missing evidence reference')
    else open.push(id)
    if(priority==='P0')mandatory.push(id)
  }
  assert.equal(ids.size,47,'Review RC scope before changing the ticket count')
  assert.equal(mandatory.length,42,'Review mandatory scope')
  for(const id of ['MFE-09','TT-12B','TT-15D','TT-16A','TT-16B','TT-16C'])assert(mandatory.includes(id))
  const blocked=mandatory.filter(id=>open.includes(id))
  return {done:ids.size-open.length,total:ids.size,mandatoryDone:mandatory.length-blocked.length,
    mandatoryTotal:mandatory.length,blocked,decision:blocked.length?'HOLD':'REVIEW REQUIRED'}
}

export function compareBuilds(left,right,expected){
  assert(left.length && left.equals(right),'Builds differ or are empty')
  const digest=createHash('sha256').update(left).digest('hex')
  assert.equal(digest,expected,'Candidate differs from the reviewed digest')
  return digest
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const pkg=JSON.parse(readFileSync('package.json'))
  assert(pkg.private===true && pkg.license==='UNLICENSED')
  const report=progress(readFileSync('docs/backlog.csv','utf8'))
  console.log(JSON.stringify({version:pkg.version,...report},null,2))
  const args=process.argv.slice(2).filter(a=>a!=='--require-ready')
  if(args.length){
    assert.equal(args.length,2,'Supply Windows and Linux runtime archives')
    const evidence=JSON.parse(readFileSync('docs/rc-evidence.json'))
    assert.equal(evidence.version,pkg.version)
    console.log('Verified SHA-256',compareBuilds(readFileSync(args[0]),readFileSync(args[1]),evidence.runtime))
  }
  // A status report never grants permission to release.
  if(process.argv.includes('--require-ready') && report.blocked.length)process.exitCode=1
}
