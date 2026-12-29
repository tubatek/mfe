import {test,expect} from '@playwright/test'
import {createDependencies} from '../dist/packages/runtime/dependencies.js'
import {manifest,validate} from '../dist/packages/runtime/manifest.js'

const need=(name,range,local=false)=>({name,range,private:local})
const provider=(name,version,requires=[],load=()=>({name,version}))=>({name,version,requires,load})

test('stable numeric selection and backtracking across late transitive constraints',async()=>{
  const apps={a:[need('lib','^1.0.0')],b:[need('wrapper','1.0.0')]}
  const providers=[provider('lib','1.9.0'),provider('lib','1.10.1'),provider('lib','1.11.0'),
    provider('wrapper','1.0.0',[need('lib','~1.10.0')],imports=>imports.lib)]
  const plan=createDependencies(apps,providers)
  expect(plan.lock.map(p=>p.version)).toEqual(['1.10.1','1.0.0'])
  expect(createDependencies({b:apps.b,a:apps.a},providers.reverse(),plan.lock).lock).toEqual(plan.lock)
  expect((await plan.load('a')).lib).toBe((await plan.load('b')).wrapper)
  expect(Object.isFrozen(plan.lock[0])).toBe(true)
})

test('strict ranges, zero major compatibility, duplicates and missing providers',()=>{
  const candidates=['0.0.2','0.0.3','0.1.1','0.1.2','0.2.0','1.2.0','1.2.10','1.3.0','2.0.0']
    .map(v=>provider('a',v))
  const pick=range=>createDependencies({x:[need('a',range)]},candidates).lock[0].version
  expect(['^0.0.2','^0.1.1','~1.2.0','^1.2.0','1.2.0'].map(pick))
    .toEqual(['0.0.2','0.1.2','1.2.10','1.3.0','1.2.0'])
  for (const bad of ['','*','^1','01.0.0','1.0.0-rc.1','9007199254740992.0.0','3.0.0'])
    expect(()=>pick(bad)).toThrow()
  expect(()=>createDependencies({},[candidates[0],candidates[0]])).toThrow()
  const one=need('a','0.1.1')
  expect(()=>createDependencies({app:[one,one]},candidates)).toThrow()
  expect(()=>createDependencies({app:[need('../a','0.1.1')]},candidates)).toThrow()
})

test('incompatible singletons, stale locks and cycles fail before any factory',()=>{
  let calls=0
  const p=(n,v,children=[])=>provider(n,v,children,()=>{calls++})
  const deps=[p('vue','3.5.48'),p('vue','2.7.0')]
  const a=[need('vue','^3.0.0')], b=[need('vue','^2.0.0')]
  expect(()=>createDependencies({a,b},deps)).toThrow(/conflict/)
  const old=createDependencies({a},deps).lock
  expect(()=>createDependencies({a},[...deps,p('vue','3.6.0')],old)).toThrow(/Stale/)
  const x=need('x','1.0.0'), y=need('y','1.0.0')
  expect(()=>createDependencies({a:[x]},[p('x',x.range,[y]),p('y',y.range,[x])])).toThrow(/conflict/)
  expect(()=>createDependencies({a:[x]},[p('x',x.range,[{...y,private:true}]),p('y',y.range)])).toThrow()
  expect(calls).toBe(0)
})

test('private versions isolate consumers while concurrent loads share one promise and retry',async()=>{
  let calls=0
  const p=[provider('ui','1.0.0'),provider('ui','2.0.0'),provider('host','1.0.0',[],async()=>{
    if (++calls===1) throw Error('transient')
    return {}
  })]
  const local=version=>[need('ui',version,true),need('host','1.0.0')]
  const plan=createDependencies({a:local('1.0.0'),b:local('2.0.0'),c:local('1.0.0')},p)
  const failed=await Promise.allSettled([plan.load('a'),plan.load('b')])
  expect(failed.map(f=>f.status)).toEqual(['rejected','rejected'])
  const [a,b,c,d]=await Promise.all(['a','b','c','a'].map(id=>plan.load(id)))
  expect(a.host).toBe(b.host)
  expect(a.ui).toBe(d.ui)
  expect(a.ui).not.toBe(c.ui)
  expect(b.ui.version).toBe('2.0.0')
  expect(calls).toBe(2)
  await expect(plan.load('unknown')).rejects.toThrow()
})

test('schema 1 pinned pages can roll back without permitting schema 2 downgrade',()=>{
  const hash='a'.repeat(64)
  const next=manifest('projects','1.0.0',hash)
  const {dependencies,lock,...old}=next
  old.schemaVersion=1
  expect(()=>validate(old,'projects','1.0.0',hash)).toThrow()
  old.runtimeRange='0.3.x'
  expect(validate(old,'projects','1.0.0',hash).lock).toEqual(lock)
  expect(()=>validate(old,'projects','1.0.0',hash,2)).toThrow()
  expect(()=>validate({...next,dependencies:[]},'projects','1.0.0',hash,2)).toThrow()
})

test('Vue is lazy, shared across independent consumers and requested once',async({page})=>{
  let requests=0
  page.on('request',r=>{if(new URL(r.url()).pathname==='/vue.js') requests++})
  await page.goto('/contacts')
  await expect(page.locator('#shared')).toHaveText('None')
  expect(requests).toBe(0)
  await page.getByRole('link',{name:'Projects',exact:true}).click()
  await expect(page.locator('#shared')).toHaveText('vue@3.5.48')
  const shared=await page.evaluate(async()=>{
    const {labDependencies}=await import('/packages/runtime/manifest.js')
    const plan=labDependencies(()=>import('vue'))
    const [a,b]=await Promise.all([plan.load('host'),plan.load('projects')])
    return a.vue===b.vue && a.vue===await import('vue')
  })
  expect(shared).toBe(true)
  await page.getByRole('link',{name:'Contacts',exact:true}).click()
  await expect(page.locator('#shared')).toHaveText('None')
  await page.getByRole('link',{name:'Projects',exact:true}).click()
  await expect(page.locator('#shared')).toHaveText('vue@3.5.48')
  expect(requests).toBe(1)
})

for (const field of ['dependencies','lock']) {
  test('reject conflicting '+field+' before fetching Vue or app code',async({page})=>{
    const requests=[]
    page.on('request',r=>{if(/\/(vue|app)\.js$/.test(r.url())) requests.push(r.url())})
    await page.route('**/projects/*/manifest.json',async r=>{
      const response=await r.fetch()
      const json=await response.json()
      if (field==='dependencies') json.dependencies[0].range='^4.0.0'
      else json.lock[0].version='3.5.47'
      await r.fulfill({response,json})
    })
    await page.goto('/projects')
    await expect(page.locator('#phase')).toHaveText('error')
    expect(requests).toEqual([])
    await page.getByRole('link',{name:'Contacts',exact:true}).click()
    await expect(page.getByRole('searchbox')).toBeVisible()
  })
}
