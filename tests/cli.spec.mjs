import {test,expect} from '@playwright/test'
import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve,join,dirname} from 'node:path'
import {once} from 'node:events'

test('portable CLI workspace and immutable releases',async({page})=>{
  test.setTimeout(150000)
  const temp=mkdtempSync(join(tmpdir(),'TubaTek CLI '))
  const cwd=join(temp,'My workspace')
  const cli='tools/tubatek.mjs'
  function run(args,success=true,dir=cwd){
    const r=spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',timeout:60000})
    if(r.error)throw r.error
    expect(r.status,r.stdout+r.stderr).toBe(success?0:1)
  }
  async function browse(mode){
    const child=spawn(process.execPath,[cli,mode,'--port','0'],{cwd})
    let output=''
    child.stdout.on('data',b=>output+=b)
    child.stderr.on('data',b=>output+=b)
    try{
      await expect.poll(()=>output,{timeout:12000}).toContain('http://')
      const url=output.match(/http:\/\/127.0.0.1:\d+/)[0]
      await page.goto(url)
      const button=page.getByRole('button')
      await expect(button).toHaveText('Count: 0')
      await button.click()
      await page.getByText('projects · vanilla').click()
      await expect(page.locator('h1')).toHaveText('projects')
      await expect(button).toHaveText('Count: 0')
      await button.click()
      await expect(button).toHaveText('Count: 1')
      await page.getByText('contacts · vue').click()
      await expect(page.locator('h1')).toHaveText('contacts')
      await expect(button).toHaveText('Count: 1')
      await page.goto(url+'/projects')
      await expect(page.locator('h1')).toHaveText('projects')
      expect((await page.request.get(url+'/package.json')).status()).toBe(404)
    }finally{
      if(child.exitCode===null){const done=once(child,'exit');child.kill();await done}
    }
  }
  try{
    const create=[resolve('cli/tubatek.mjs'),'create',cwd]
    run(create,true,temp)
    run(create,false,temp)
    run([join(dirname(process.env.npm_execpath),'npm-cli.js'),'ci','--ignore-scripts','--prefer-offline','--no-audit','--no-fund'])
    for(const id of ['../escape','con','bad.id'])run([cli,'add',id,'--template','vue'],false)
    run([cli,'add','contacts','--template','other'],false)
    run([cli,'add','contacts','--template','vue'])
    run([cli,'add','contacts','--template','vanilla'],false)
    run([cli,'add','projects','--template','vanilla'])
    await browse('dev')
    run([cli,'build','--version','../escape'],false)
    run([cli,'build'])
    run([cli,'build'],false)
    run([cli,'check'])
    await browse('serve')
    const dir=join(cwd,'releases/1.0.0')
    for(const file of ['manifest.json','apps/contacts.js','shell.css']){
      const path=join(dir,file)
      const original=readFileSync(path)
      writeFileSync(path,'{}')
      run([cli,'check'],false)
      writeFileSync(path,original)
    }
    writeFileSync(join(dir,'extra.js'),'')
    run([cli,'check'],false)
  }finally{rmSync(temp,{recursive:true,force:true,maxRetries:3})}
})
