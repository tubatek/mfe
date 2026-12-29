import {test,expect} from '@playwright/test'
import http from 'node:http'
import {once} from 'node:events'

test('Lab mock report is denied after role downgrade or tenant change',async({page})=>{
  await page.goto('/access')
  const role=page.getByLabel('Demo role')
  const read=page.getByRole('button',{name:'Read report'})
  await read.click()
  await expect(page.getByText('Permission denied')).toBeVisible()
  await role.selectOption('reviewer')
  await read.click()
  await expect(page.getByText(/Sample report · 3/)).toBeVisible()
  await role.selectOption('viewer')
  await expect(page.getByText('Denied',{exact:true})).toBeVisible()
  await role.selectOption('reviewer')
  await page.selectOption('#tenant','south')
  await read.click()
  await expect(page.getByText('Permission denied')).toBeVisible()
})

test('revoke captured widget rights and in-flight requests even across re-grant',async({page})=>{
  await page.goto('/access')
  const result=await page.evaluate(async()=>{
    const {createWorkspace,createComposition}=await import('/packages/runtime/index.js')
    const calls=[],aborts=[],handles=[],late=[]
    const denied=p=>p.then(()=>false,e=>e.message==='Permission denied')
    const rule={
      name:'ledger.read',
      authorize:({session,path})=>session.tenant==='a' && session.role==='admin' && path.join('/')==='access/main/book',
      request:x=>typeof x==='number',
      response:x=>typeof x==='number',
      handle:(x,{signal})=>{
        calls.push(x)
        if(x===0)return 'invalid response'
        if(x===1)return 7
        return new Promise(resolve=>{
          signal.addEventListener('abort',()=>aborts.push(x))
          late.push(()=>resolve(100))
        })
      }
    }
    const board=createComposition(['main','other'].map(slot=>({slot,id:slot==='main'?'book':'other',label:slot,
      load:async()=>({activate:({permissions})=>{handles.push(permissions)}})})))
    const app=createWorkspace(document.createElement('div'),[{id:'access',path:'/access',load:async()=>board}],{capabilities:[rule]})
    await app.start()
    const session=(tenant,role)=>({tenant,role,locale:'en'})
    const checks=[!handles[0].allows(rule.name)]
    for(const next of [session('a','viewer'),session('b','admin')]){
      await app.switchSession(session('a','admin'))
      const {invoke,allows}=handles.at(-2)
      checks.push(!handles.at(-1).allows(rule.name),allows(rule.name),
        await denied(invoke('other',0)),await denied(invoke(rule.name,{tenant:'a'})),
        await denied(invoke(rule.name,0)),await invoke(rule.name,1)===7)
      const pending=denied(invoke(rule.name,2))
      await Promise.resolve()
      const replacing=app.switchSession(next)
      checks.push(!allows(rule.name),await pending)
      await replacing
      late.pop()()
      checks.push(await denied(invoke(rule.name,1)),!handles.at(-2).allows(rule.name))
    }
    await app.switchSession(session('a','admin'))
    checks.push(handles.slice(0,-2).every(p=>!p.allows(rule.name)))
    app.stop()
    checks.push(handles.every(p=>!p.allows(rule.name)))
    return {ok:checks.every(Boolean),calls,aborts}
  })
  expect(result).toEqual({ok:true,calls:[0,1,2,0,1,2],aborts:[2,2]})
})

test('dedicated origin only receives validated bridge output',async({page,baseURL})=>{
  const host=http.createServer(async(req,res)=>{
    if(req.url==='/fixture'){
      res.writeHead(200,{'Content-Type':'text/html',
        'Content-Security-Policy':"default-src 'self'; frame-src "+origin+"; frame-ancestors 'none'"})
      res.end('<!doctype html><main></main>')
    }else if(/^\/packages\/runtime\/[a-z]+\.js$/.test(req.url)){
      const asset=await fetch(baseURL+req.url)
      res.writeHead(asset.status,{'Content-Type':'text/javascript'})
      res.end(await asset.text())
    }else res.writeHead(404).end()
  }).listen(0,'127.0.0.1')
  await once(host,'listening')
  const parentOrigin='http://127.0.0.1:'+host.address().port
  const server=http.createServer((req,res)=>{
    res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; frame-ancestors "+parentOrigin})
    res.end(`<!doctype html><title>Extension</title><script>
      window.messages=[]
      window.addEventListener('message',event=>{
        if(event.origin==='${parentOrigin}' && event.source===parent)messages.push(event.data)
      })
    </script>`)
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  try{
    await page.goto(parentOrigin+'/fixture')
    const rejected=await page.evaluate(async origin=>{
      const {createWorkspace,createSandbox}=await import('/packages/runtime/index.js')
      const config={src:origin+'/widget',origin,title:'Extension',expose:['report.read','unknown']}
      let rejected=0
      for(const change of [{origin:location.origin,src:location.href},{origin:'*'},{src:origin+'/widget?key=1'}]){
        try{createSandbox({...config,...change})}catch{rejected++}
      }
      window.calls=[]
      const capability={name:'report.read',authorize:({session})=>session.role==='reader',
        request:x=>x===null,response:x=>x===42,handle:()=>{calls.push(1);return 42}}
      const app=createSandbox(config)
      window.hostApp=createWorkspace(document.querySelector('main'),[{id:'remote',path:'/fixture',load:async()=>app}],{
        session:{role:'reader',tenant:'private-tenant',locale:'en'},
        capabilities:[capability,{...capability,name:'internal'}]
      })
      await hostApp.start()
      return rejected
    },origin)
    expect(rejected).toBe(3)
    const frame=page.frameLocator('iframe')
    const messages=()=>frame.locator('html').evaluate(()=>window.messages)
    await expect.poll(messages).toHaveLength(1)
    const [hello]=await messages()
    expect(hello).toEqual({protocol:'tubatek/1',channel:expect.any(String),type:'ready'})
    const request={protocol:hello.protocol,channel:hello.channel,id:1,name:'report.read',input:null}
    await page.evaluate(({request,origin})=>{
      const source=document.querySelector('iframe').contentWindow
      for(const bad of [{source:window,origin},{source,origin:location.origin}]){
        const event=new MessageEvent('message',{origin:bad.origin,data:request})
        Object.defineProperty(event,'source',{value:bad.source})
        window.dispatchEvent(event)
      }
    },{request,origin})
    await frame.locator('html').evaluate((_,{request,baseURL})=>{
      for(const fields of [{protocol:'v0'},{channel:'old'},{extra:true},{id:2},
        {name:'internal'},{id:2,name:'unknown'},{id:3,input:{role:'admin'}},{id:4},{id:4}]){
        parent.postMessage({...request,...fields},baseURL)
      }
    },{request,baseURL:parentOrigin})
    await expect.poll(messages).toHaveLength(5)
    const expected=[hello,...[1,2,3,4].map(id=>({protocol:hello.protocol,channel:hello.channel,id,ok:id===4,result:id===4?42:null}))]
    expect(await messages()).toEqual(expected)
    await page.evaluate(()=>hostApp.switchSession({tenant:'private-tenant',role:'viewer',locale:'en'}))
    await expect.poll(async()=> (await messages())?.[0]?.channel).toEqual(expect.any(String))
    const [next]=await messages()
    expect(next.channel).not.toBe(hello.channel)
    await frame.locator('html').evaluate((_,{request,baseURL,next})=>{
      parent.postMessage(request,baseURL)
      parent.postMessage({...request,channel:next.channel},baseURL)
    },{request,baseURL:parentOrigin,next})
    await expect.poll(messages).toHaveLength(2)
    expect((await messages())[1].ok).toBe(false)
    expect(await page.evaluate(()=>{hostApp.stop();return calls})).toEqual([1])
    await expect(page.locator('iframe')).toHaveCount(0)
  }finally{server.close();server.closeAllConnections();host.close();host.closeAllConnections()}
})
