function quantile(values,count,p){
  if(!Array.isArray(values)||values.length!==count||!values.every(x=>Number.isFinite(x)&&x>0))
    throw Error('Invalid performance samples')
  return [...values].sort((a,b)=>a-b)[Math.ceil(count*p)-1]
}
export function summary({runs}){
  const median=values=>quantile(values,5,0.5)
  return {
    coldP95:median(runs.map(run=>quantile(run.cold,20,0.95))),
    warmP95:median(runs.map(run=>quantile(run.warm,40,0.95))),
    heapBytes:median(runs.map(run=>run.heap))
  }
}
export function compare(reference,current){
  for(const key of ['schema','platform','arch','chromium','node']){
    if(!reference[key]||current[key]!==reference[key])throw Error('Incompatible benchmark: '+key)
  }
  const a=summary(reference),b=summary(current)
  return Object.keys(a).filter(key=>b[key]>a[key]*1.2)
}
