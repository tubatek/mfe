import {elementApp} from '../../packages/elements/index.js'
import type {LabEvents} from './events.js'

if(!customElements.get('tt-draft'))customElements.define('tt-draft',class extends HTMLElement{
  connectedCallback(){
    if(this.childElementCount)return
    const input=document.createElement('input')
    input.setAttribute('aria-label','Element draft')
    input.placeholder='Type a draft'
    this.append(input)
  }
})
export const draft=elementApp<LabEvents>('tt-draft')
