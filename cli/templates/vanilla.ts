import type { Application } from '../../vendor/runtime/index.js'

export const activate: Application['activate'] = ({root, resources, state}) => {
  const title=document.createElement('h1')
  title.textContent='__APP__'
  const button=document.createElement('button')
  function render(){ button.textContent='Count: '+(state.get('count') ?? 0) }
  resources.listen(button,'click',()=>{
    state.set('count',Number(state.get('count') ?? 0)+1)
    render()
  })
  render()
  root.append(title,button)
}
