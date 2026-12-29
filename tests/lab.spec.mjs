import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.beforeEach(async ({page}) => {
  await page.goto('/contacts')
  await expect(page.locator('#phase')).toHaveText('active')
})

test('Vue and vanilla share the shell but not state across tenants', async ({page}) => {
  await page.getByRole('searchbox').fill('Linh')
  await expect(page.locator('#events')).toHaveText('2')
  await expect(page.locator('#outlet tbody tr')).toHaveCount(1)
  await page.getByRole('link',{name:'Projects'}).click()
  await expect(page.locator('#framework')).toHaveText('Vue 3')
  const complete = page.getByRole('button',{name:/Complete task/})
  await complete.click()
  await expect(complete).toHaveText('Complete task (1)')
  await expect(page.locator('#history')).toContainText('projects.completed')
  await page.selectOption('#filter','contacts')
  await expect(page.locator('#history')).not.toContainText('Projects')
  await page.selectOption('#tenant','south')
  await expect(complete).toHaveText('Complete task (0)')
  await expect(page.locator('#outlet')).toContainText('Portal launch')
  await expect(page.locator('#history')).not.toContainText('contacts.filtered')
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page.locator('#outlet')).not.toContainText('Linh')
  await page.selectOption('#tenant','north')
  await expect(page.locator('#outlet tbody tr')).toHaveCount(4)
  await expect(page.locator('#listeners')).toHaveText('4')
  await page.click('#clear')
  await expect(page.locator('#history tr')).toHaveCount(0)
  await page.click('#reload')
  await expect(page.locator('#history')).toContainText('active')
})

test('tenant switch during slow import clears old DOM and cancels obsolete requests',async({page})=>{
  await page.selectOption('#delay','1500')
  await page.click('#reload')
  await expect(page.locator('#phase')).toHaveText('loading')
  await page.selectOption('#delay','0')
  await page.selectOption('#tenant','south')
  await expect(page.locator('#outlet')).toContainText('Mai Ho')
  await expect(page.locator('#history [data-step=active]')).toHaveCount(1)
  await expect(page.locator('#outlet')).not.toContainText('An Nguyen')
  await expect(page.locator('#events')).toHaveText('1')
})

test('expired context cannot emit, subscribe or retain old state',async({page})=>{
  const result = await page.evaluate(async()=>{
    const {createWorkspace} = await import('/packages/runtime/index.js')
    const retained=[]
    const received=[]
    const w=createWorkspace(document.createElement('div'),[{
      id:'contacts',path:'/contacts',async load(){return {activate(ctx){
        retained.push(ctx)
        ctx.events.on('note', value=>received.push(value))
      }}}
    }])
    await w.start()
    const old=retained[0]
    old.state.set('secret','private')
    old.events.emit('note','initial')
    await w.switchSession({tenant:'next',locale:'vi'})
    old.events.on('note',()=>received.push('stale'))
    old.events.emit('note','expired')
    const fresh=retained[1]
    const off=fresh.events.on('note',()=>received.push('removed'))
    off(); off()
    fresh.events.emit('note','current')
    const values=[old.signal.aborted,old.state.size,fresh.state.size,Object.isFrozen(fresh.session),w.listeners]
    w.stop()
    return [values,received,w.listeners]
  })
  expect(result).toEqual([[true,0,0,true,1],['initial','current'],0])
})

test('Vue render errors stop the failed instance and allow recovery',async({page})=>{
  const phases=await page.evaluate(async()=>{
    const {createWorkspace}=await import('/packages/runtime/index.js')
    const {vueApp}=await import('/packages/vue/index.js')
    const {h,onUnmounted}=await import('/vue.js')
    let unmounts=0
    const outlet=document.createElement('div')
    const w=createWorkspace(outlet,[{id:'contacts',path:'/contacts',async load(){
      return vueApp(()=>({setup(){
        onUnmounted(()=>unmounts++)
        return ()=>h('button',{onClick(){throw Error('sample')}},'Test')
      }}))
    }}])
    await w.start()
    outlet.querySelector('button').click()
    await Promise.resolve()
    const error=w.phase
    await w.open('/contacts')
    const recovered=w.phase
    w.stop()
    return [error,recovered,unmounts]
  })
  expect(phases).toEqual(['error','active',2])
})

for (const width of [320,768,1440]) {
  test('responsive layout and keyboard navigation at '+width,async({page}, info)=>{
    await page.setViewportSize({width,height:950})
    const capture=async name=>{
      await page.screenshot({path:info.outputPath(name+'.png'),fullPage:true})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    }
    await capture('contacts')
    await page.focus('#density')
    await page.keyboard.press('Space')
    await expect(page.locator('#density')).toHaveAttribute('aria-pressed','true')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.locator('#theme')).toHaveAttribute('aria-pressed','true')
    await page.getByRole('link',{name:'Projects'}).press('Enter')
    await expect(page.locator('#outlet h2')).toHaveText('Projects')
    await capture('projects-dark')
  })
}

test('WCAG automated checks for both themes and app failure',async({page})=>{
  test.setTimeout(60000)
  for (const step of ['contacts','projects','error']) {
    if (step==='projects') {
      await page.click('#theme')
      await page.getByRole('link',{name:'Projects'}).click()
      await expect(page.locator('#outlet h2')).toHaveText('Projects')
    }
    if (step==='error') {
      await page.click('#fault')
      await expect(page.locator('#phase')).toHaveText('error')
    }
    const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
    expect.soft(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),step).toEqual([])
  }
})

test('a browser history refusal leaves the app usable and allows a later retry', async ({page})=>{
  await page.evaluate(()=>{
    const push=history.pushState
    history.pushState=function(){
      history.pushState=push
      throw new DOMException('Rate limited','SecurityError')
    }
  })
  await page.getByRole('link',{name:'Projects'}).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('#outlet h2')).toHaveText('Contacts')
  await page.getByRole('link',{name:'Projects'}).click()
  await expect(page.locator('#outlet h2')).toHaveText('Projects')
  await expect(page.getByRole('alert')).toBeHidden()
})
