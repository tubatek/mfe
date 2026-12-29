import {runContract} from '@tubatek/mfe/testing'

let active=0
export function checkFixture(){
  return runContract({
    activate({root,session}){
      active++
      root.textContent=session.tenant
      return ()=>{active--}
    }
  },{
    rendered:(root,tenant)=>root.textContent===tenant && active===1,
    released:()=>active===0
  })
}
