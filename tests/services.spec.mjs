import {test,expect} from '@playwright/test'

test('Lab shares only aggregate counters and resets them on A-B-A',async({page})=>{
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill('Linh')
  await expect(page.locator('#matches')).toHaveText('1')
  await page.getByRole('link',{name:'Projects',exact:true}).click()
  await expect(page.locator('#contact-summary')).toHaveText('Contacts matching filter: 1')
  await expect(page.locator('#outlet')).not.toContainText('Linh')
  await page.getByRole('button',{name:/Complete task/}).click()
  await expect(page.locator('#completed')).toHaveText('1')
  await page.getByRole('link',{name:'Contacts',exact:true}).click()
  await expect(page.getByRole('searchbox')).toHaveValue('Linh')
  await expect(page.locator('#completed')).toHaveText('1')
  await page.selectOption('#tenant','south')
  await expect(page.locator('#matches')).toHaveText('2')
  await expect(page.locator('#completed')).toHaveText('0')
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await page.goBack()
  await expect(page.locator('#contact-summary')).toHaveText('Contacts matching filter: 2')
  await page.selectOption('#tenant','north')
  await expect(page.locator('#matches')).toHaveText('—')
  await expect(page.locator('#contact-summary')).toHaveCount(0)
  await expect(page.locator('#history')).not.toContainText('Linh')
})

test.describe('session contracts',()=>{
  test.beforeEach(async({page})=>{
    await page.goto('/unknown')
    await expect(page.locator('#phase')).toHaveText('missing')
    await page.evaluate(async()=>{
      const {createWorkspace}=await import('/packages/runtime/index.js')
      const slot={name:'record',version:1,validate:v=>typeof v?.data?.id==='string'}
      const cmd={name:'count',version:1,request:Number.isInteger,response:Number.isInteger}
      const session=tenant=>({tenant,locale:'en'})
      const contracts={slots:[slot],commands:[cmd],events:{'update@1':slot.validate}}
      function workspace(){
        const mounts=[],hosts=[]
        const w=createWorkspace(document.createElement('div'),['unknown','other'].map(id=>({
          id,path:'/'+id,load:async()=>({activate(ctx){mounts.push(ctx)}})
        })),{contracts,session:session('a'),bind(events,info,signal,services){hosts.push(services)}})
        return {w,mounts,hosts}
      }
      const fail=async fn=>{try{await fn();return 'unexpected success'}catch(e){return e.name}}
      window.fixture={workspace,slot,cmd,contracts,session,fail}
    })
  })
  test('same IDs in separate workspaces, detached snapshots, app unmount and session revocation',async({page})=>{
    const actual=await page.evaluate(async()=>{
      const {workspace,slot,session,fail}=window.fixture
      const {w,mounts,hosts}=workspace(),peer=workspace()
      await w.start()
      await peer.w.start()
      const old=mounts[0].shared
      const seen=[]
      old.subscribe(slot,v=>{v.data.id='changed'})
      old.subscribe(slot,v=>seen.push(v.data.id))
      const source={data:{id:'north'}}
      old.set(slot,source)
      source.data.id='forged'
      old.get(slot).data.id='forged'
      const separate=peer.mounts[0].shared.get(slot)===undefined
      await w.open('/other')
      const retained=mounts[1].shared.get(slot).data.id
      mounts[1].shared.set(slot,{data:{id:'new'}})
      const denied=[await fail(()=>old.get(slot)),await fail(()=>old.set(slot,source)),
        await fail(()=>old.subscribe(slot,()=>{}))]
      await w.switchSession(session('b'))
      denied.push(await fail(()=>hosts[0].shared.get(slot)))
      const emptyB=mounts[2].shared.get(slot)===undefined
      mounts[2].shared.set(slot,{data:{id:'south'}})
      await w.switchSession(session('a'))
      const emptyA=mounts[3].shared.get(slot)===undefined
      w.stop()
      peer.w.stop()
      denied.push(await fail(()=>mounts[3].shared.get(slot)))
      return {seen,separate,retained,emptyB,emptyA,denied}
    })
    expect(actual).toEqual({seen:['north'],separate:true,retained:'north',emptyB:true,emptyA:true,
      denied:Array(5).fill('AbortError')})
  })

  test('canonical version and payload checks precede message delivery',async({page})=>{
    const result=await page.evaluate(async()=>{
      const {workspace,slot,cmd,contracts,fail}=window.fixture
      const {w,mounts}=workspace()
      await w.start()
      const {events,commands,shared}=mounts[0]
      const seen=[]
      const message={data:{id:'ok'}}
      events.on('update@1',v=>{v.data.id='forged'})
      events.on('update@1',v=>seen.push(v.data.id))
      const off=commands.handle(cmd,v=>{seen.push(v);return 'bad response'})
      const refused=[]
      for(const f of [
        ()=>shared.set({...slot,validate:()=>true},1),
        ()=>shared.set(slot,{...message,other:new ArrayBuffer(5)}),
        ()=>shared.set({...slot,version:2},message),
        ()=>events.emit('update@2',message),
        ()=>events.emit('update@1',{}),
        ()=>commands.execute({...cmd,version:0},1),
        ()=>commands.execute({...cmd,request:()=>true},'bad request'),
        ()=>commands.handle(cmd,()=>1),
        ()=>commands.execute(cmd,1)
      ]) refused.push(await fail(f))
      events.emit('update@1',message)
      off(); off()
      refused.push(await fail(()=>commands.execute(cmd,1)))
      w.stop()
      contracts.slots.push(slot)
      refused.push(await fail(()=>workspace()))
      return {seen,refused}
    })
    expect(result.seen).toEqual([1,'ok'])
    expect(result.refused).toEqual(['TypeError','TypeError','Error','Error','TypeError','TypeError',
      'TypeError','Error','TypeError','Error','Error'])
  })

  test('late replies, writes and command bindings cannot survive tenant switch',async({page})=>{
    const result=await page.evaluate(async()=>{
      const {workspace,session,slot,cmd,fail}=window.fixture
      const {w,mounts,hosts}=workspace()
      await w.start()
      const first=hosts[0]
      let release,entered,aborted=false
      const started=new Promise(resolve=>{entered=resolve})
      const wait=new Promise(resolve=>{release=resolve})
      let late
      first.commands.handle(cmd,async(value,{session,signal})=>{
        signal.addEventListener('abort',()=>{aborted=true})
        entered(session.tenant)
        await wait
        late=await fail(()=>first.shared.set(slot,{data:{id:'late'}}))
        return value
      })
      const outcome=fail(()=>mounts[0].commands.execute(cmd,1))
      const origin=await started
      await w.switchSession(session('b'))
      const status=await outcome
      release()
      const next=mounts[1]
      const missing=await fail(()=>next.commands.execute(cmd,1))
      hosts[1].commands.handle(cmd,n=>n+1)
      const reply=await next.commands.execute(cmd,4)
      const stale=await fail(()=>first.commands.execute(cmd,1))
      const clean=next.shared.get(slot)===undefined
      w.stop()
      return {origin,aborted,status,late,missing,reply,stale,clean}
    })
    expect(result).toEqual({origin:'a',aborted:true,status:'AbortError',late:'AbortError',missing:'Error',
      reply:5,stale:'AbortError',clean:true})
  })

  test('deadlines, caller cancellation, handler disposal and stop settle pending requests',async({page})=>{
    const result=await page.evaluate(async()=>{
      const {workspace,cmd,fail}=window.fixture
      const {w,mounts,hosts}=workspace()
      await w.start()
      const app=mounts[0].commands
      const host=hosts[0].commands
      const statuses=[]
      let cancelled=0
      function wait(_,ctx){
        return new Promise(()=>ctx.signal.addEventListener('abort',()=>cancelled++))
      }
      const off=app.handle(cmd,wait)
      statuses.push(await fail(()=>host.execute(cmd,1,{timeoutMs:25})))
      for(const action of ['caller','off','navigate','stop']){
        const ctrl=new AbortController()
        if(action==='navigate')app.handle(cmd,wait)
        if(action==='stop')host.handle(cmd,wait)
        const pending=fail(()=>host.execute(cmd,1,{signal:ctrl.signal}))
        await Promise.resolve()
        if(action==='caller')ctrl.abort()
        if(action==='off')off()
        if(action==='navigate')await w.open('/other')
        if(action==='stop')w.stop()
        statuses.push(await pending)
      }
      return {statuses,cancelled}
    })
    expect(result).toEqual({statuses:['TimeoutError',...Array(4).fill('AbortError')],cancelled:5})
  })

  test('1000 A-B session changes leave only the current writer and subscriber',async({page})=>{
    const result=await page.evaluate(async()=>{
      const {workspace,session,slot,cmd}=window.fixture
      const {w,mounts,hosts}=workspace()
      await w.start()
      let notices=0
      for(let i=0;i<1000;i++){
        const {shared,commands}=mounts[i]
        const current=hosts[i]
        if(shared.get(slot)!==undefined)throw Error('Prior value at '+i)
        shared.subscribe(slot,()=>notices++)
        current.commands.handle(cmd,v=>v+1)
        shared.set(slot,{data:{id:String(i)}})
        if(await commands.execute(cmd,i)!==i+1) throw Error('Wrong handler')
        await w.switchSession(session(i%2?'a':'b'))
        if(shared.supports(slot)||commands.supports(cmd)||current.shared.supports(slot))throw Error('Live stale context')
      }
      const blank=mounts.at(-1).shared.get(slot)===undefined
      w.stop()
      return {notices,blank}
    })
    expect(result).toEqual({notices:1000,blank:true})
  })
})
