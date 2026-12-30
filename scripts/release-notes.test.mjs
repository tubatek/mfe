import test from 'node:test'
import assert from 'node:assert/strict'
import {mergedPRs,formatNotes,insertNotes,extractNotes} from './release-notes.mjs'

const pr=(number,sha,overrides={})=>({
  number,title:'Change '+number,merge_commit_sha:sha,merged_at:'2026-01-01',
  base:{ref:'main'},head:{ref:'feature'},...overrides
})

test('merged PRs are paginated, deduplicated and ordered by main history',async()=>{
  const pages=[
    [pr(8,'b'),pr(3,'a',{merged_at:null}),pr(2,'a',{base:{ref:'dev'}}),
      ...Array(97).fill(pr(1,'outside'))],
    [pr(8,'b'),pr(5,'a'),pr(9,'c',{title:'Release TubaTek MFE 1.1.3',head:{ref:'release/auto-v1.1.3-42-1'}})]
  ]
  const result=await mergedPRs(['a','b','c'],n=>pages[n-1])
  assert.deepEqual(result.map(p=>p.number),[5,8])
})

test('failed API reads stop generation and empty ranges need no requests',async()=>{
  await assert.rejects(mergedPRs(['a'],async()=>{throw Error('unavailable')}),/unavailable/)
  assert.deepEqual(await mergedPRs([],()=>assert.fail()),[])
  assert.match(formatNotes('1.1.3','1.1.4',[]),/No additional pull requests/)
})

test('only trusted links and text are rendered from PR titles',()=>{
  const notes=formatNotes('1.1.3','1.1.4',[pr(10,'a',{title:'Fix [link](bad) <img> @team\n## Fake'})])
  assert.doesNotMatch(notes,/<img>|@team|\[link\]|\n## Fake/)
  assert.match(notes,/\/pull\/10\)/)
  assert.match(notes,/\/compare\/v1\.1\.3\.\.\.v1\.1\.4/)
})

test('preserve history and publish the exact reviewed section including subheadings',()=>{
  const original='# Changelog\r\n\r\n## 1.1.3\r\n- Old\r\n'
  const body='### Fixes\n\n- Reviewed change'
  const updated=insertNotes(original,'1.1.4',body)
  assert.ok(updated.endsWith(original.slice('# Changelog'.length)))
  assert.equal(extractNotes(updated,'1.1.4'),body)
  assert.equal(extractNotes(updated,'1.1.3'),'- Old')
  assert.throws(()=>insertNotes(updated,'1.1.4',body))
  assert.throws(()=>extractNotes(updated,'1.1.5'))
  assert.throws(()=>extractNotes(updated+updated,'1.1.4'))
  assert.throws(()=>extractNotes('## 1.1.4\n\n','1.1.4'))
})
