import type { Context } from '../../packages/runtime/index.js'

let count = 0
export function activate({ root, url }: Context) {
  root.innerHTML = '<h2>Projects</h2><p></p><button></button>'
  root.querySelector('p')!.textContent = 'Local task tracker · ' + url.pathname
  const button = root.querySelector('button')!
  const update = () => { button.textContent = 'Complete task (' + count + ')' }
  button.onclick = () => { count++; update() }
  update()
  return () => { button.onclick = null }
}
