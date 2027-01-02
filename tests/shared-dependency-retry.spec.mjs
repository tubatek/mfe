import {test,expect} from '@playwright/test'
import {createDependencies} from '../dist/packages/runtime/dependencies.js'

test('concurrent consumers share an in-flight rejection and one successful retry',async()=>{
  const failure=Error('Transient provider failure')
  const firstAttempt=Promise.withResolvers()
  const started=Promise.withResolvers()
  let calls=0
  const requirement={name:'sample',range:'1.0.0'}
  const plan=createDependencies({first:[requirement],second:[requirement]},[{
    name:'sample',version:'1.0.0',load(){
      if (++calls===1) {
        started.resolve()
        return firstAttempt.promise
      }
      return {version:'1.0.0'}
    }
  }])

  const first=plan.load('first')
  await started.promise
  const second=plan.load('second')
  const outcomes=Promise.allSettled([first,second])
  await Promise.resolve()
  const callsBeforeRejection=calls
  firstAttempt.reject(failure)
  const failures=await outcomes

  expect(callsBeforeRejection).toBe(1)
  for (const outcome of failures) {
    expect(outcome.status).toBe('rejected')
    expect(outcome.reason).toBe(failure)
  }

  const [recovered,peer]=await Promise.all([plan.load('first'),plan.load('second')])
  expect(recovered.sample).toEqual({version:'1.0.0'})
  expect(peer.sample).toBe(recovered.sample)
  expect((await plan.load('first')).sample).toBe(recovered.sample)
  expect(calls).toBe(2)
})
