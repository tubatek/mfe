export const limits={raw:32000,gzip:12000,brotli:11000,coldP95:150,warmP95:15,heapBytes:8000000}
export function check(row){
  for(const [key,max] of Object.entries(limits)){
    if(!Number.isFinite(row[key])||row[key]<=0||row[key]>max)
      throw Error(key+' measured '+row[key]+', expected (0, '+max+']')
  }
}
export function verify(rows,sample){
  const saved=rows.at(-1)
  check(sample)
  check(saved)
  for(const key of ['version','sha256','raw','gzip','brotli','esbuild']){
    if(!saved[key]||saved[key]!==sample[key])throw Error('Dashboard mismatch for '+key)
  }
}
