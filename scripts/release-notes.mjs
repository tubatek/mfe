import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {isBump} from './release-version.mjs'

const repo='tubatek/mfe'
const url='https://github.com/'+repo
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()

// A PR merged into another branch is not a separate main-branch change.
export async function mergedPRs(commits,getPage){
  const order=new Map(commits.map((sha,i)=>[sha,i]))
  const found=new Map()
  for(let page=1;commits.length;page++){
    const prs=await getPage(page)
    assert.ok(Array.isArray(prs),'Invalid GitHub pull request response')
    for(const pr of prs){
      if(!pr.merged_at || pr.base.ref!=='main' || !order.has(pr.merge_commit_sha))continue
      if(/^release\/(?:auto-)?v\d+\.\d+\.\d+(?:-\d+)*$/.test(pr.head.ref) &&
         /^Release TubaTek MFE \d+\.\d+\.\d+\b/.test(pr.title))continue
      assert.ok(Number.isSafeInteger(pr.number))
      found.set(pr.number,pr)
    }
    if(prs.length<100)break
  }
  return [...found.values()].sort((a,b)=>order.get(a.merge_commit_sha)-order.get(b.merge_commit_sha))
}

async function getPage(page){
  const headers={Accept:'application/vnd.github+json'}
  if(process.env.GH_TOKEN)headers.Authorization='Bearer '+process.env.GH_TOKEN
  const response=await fetch('https://api.github.com/repos/'+repo+'/pulls?state=closed&base=main&per_page=100&page='+page,
    {headers,signal:AbortSignal.timeout(30000)})
  assert.ok(response.ok,'Cannot read merged PRs: HTTP '+response.status)
  return response.json()
}

// Keep titles as plain text even if they include Markdown, HTML or mentions.
function title(text){
  return text.replace(/\s+/g,' ').trim().replace(/[&<>@\\\x60*_[\]~|#!]/g,ch=>'&#'+ch.charCodeAt(0)+';')
}

export function formatNotes(previous,version,prs){
  assert.ok(isBump(previous,version))
  const changes=prs.map(pr=>'- '+title(pr.title)+' ([#'+pr.number+']('+url+'/pull/'+pr.number+'))')
  if(!changes.length)changes.push('- No additional pull requests were merged into main for this release.')
  return changes.join('\n')+'\n\n[Compare v'+previous+'...v'+version+']('+url+'/compare/v'+previous+'...v'+version+')'
}

export function insertNotes(text,version,body){
  const normalized=text.replaceAll('\r\n','\n')
  assert.ok(normalized.startsWith('# Changelog\n'),'Missing changelog heading')
  const heading='## '+version
  assert.ok(!normalized.split('\n').includes(heading),'Duplicate changelog version '+version)
  const updated='# Changelog\n\n'+heading+'\n\n'+body+'\n\n'+normalized.slice('# Changelog\n'.length).trimStart()
  return text.includes('\r\n')?updated.replaceAll('\n','\r\n'):updated
}

export function extractNotes(text,version){
  const sections=text.replaceAll('\r\n','\n').split(/^## /m).slice(1)
  const matching=sections.filter(section=>section.startsWith(version+'\n'))
  assert.equal(matching.length,1,'Expected one changelog section for '+version)
  const body=matching[0].slice(version.length).trim()
  assert.ok(body,'Empty release notes')
  return body
}

export async function notesSince(previous,version,head='HEAD'){
  assert.ok(isBump(previous,version))
  const tag='refs/tags/v'+previous
  git('merge-base','--is-ancestor',tag,head)
  const commits=git('rev-list','--first-parent','--reverse',tag+'..'+head).split('\n').filter(Boolean)
  return formatNotes(previous,version,await mergedPRs(commits,getPage))
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {version}=JSON.parse(readFileSync('package.json'))
  writeFileSync('release-assets/release-notes.md',extractNotes(readFileSync('CHANGELOG.md','utf8'),version)+'\n')
}
