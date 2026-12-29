import { h, ref } from 'vue'
import { vueApp } from '../../vendor/vue/index.js'

export const {activate}=vueApp(({state})=>({
  setup(){
    const count=ref(Number(state.get('count') ?? 0))
    return ()=>[
      h('h1','__APP__'),
      h('button',{onClick(){state.set('count',++count.value)}},'Count: '+count.value)
    ]
  }
}))
