import {test,expect} from '@playwright/test'
import {createDependencies} from '../dist/packages/runtime/dependencies.js'

test('a rejected private provider leaves the other version available and cached',async()=>{
  const failure=Error('Transient private provider failure')
  const firstAttempt=Promise.withResolvers()
  let olderCalls=0
  let newerCalls=0
  const plan=createDependencies({
    older:[{name:'sample',range:'1.0.0',private:true}],
    newer:[{name:'sample',range:'2.0.0',private:true}]
  },[{
    name:'sample',version:'1.0.0',load(){
      if (++olderCalls===1) return firstAttempt.promise
      return {version:'1.0.0'}
    }
  },{
    name:'sample',version:'2.0.0',load(){
      newerCalls++
      return {version:'2.0.0'}
    }
  }])

  const outcomes=Promise.allSettled([plan.load('older')])
  const healthy=await plan.load('newer')
  const callsWhilePending=[olderCalls,newerCalls]
  firstAttempt.reject(failure)
  const [failed]=await outcomes

  expect(callsWhilePending).toEqual([1,1])
  expect(healthy.sample).toEqual({version:'2.0.0'})
  expect(failed.status).toBe('rejected')
  expect(failed.reason).toBe(failure)
  expect((await plan.load('newer')).sample).toBe(healthy.sample)

  const recovered=await plan.load('older')
  expect(recovered.sample).toEqual({version:'1.0.0'})
  expect((await plan.load('older')).sample).toBe(recovered.sample)
  expect((await plan.load('newer')).sample).toBe(healthy.sample)
  expect([olderCalls,newerCalls]).toEqual([2,1])
})
