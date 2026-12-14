import {createServer} from 'node:http'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {open, readdir, stat, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'


process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const host = '127.0.0.1:4176'
const base = join(process.env.CODEX_HOME || join(homedir(),'.codex'),'sessions')
const bundle = await build({entryPoints:['widget.tsx'],bundle:true,jsx:'automatic',minify:true,write:false})
const assets = new Map([
  ['/', ['text/html',await readFile('index.html')]],
  ['/app.js',['text/javascript',bundle.outputFiles[0].contents]],
  ['/style.css',['text/css',await readFile('style.css')]]
])

function parse(line) {
  if (!line.includes('"token_count"') || !line.includes('"rate_limits"')) return
  let event
  try {event=JSON.parse(line)} catch {return}
  const limits=event.payload?.rate_limits
  if(event.type!=='event_msg'||event.payload.type!=='token_count'||!limits||
    (limits.limit_id && limits.limit_id!=='codex')) return
  const at=Date.parse(event.timestamp)
  const windows=[limits.primary,limits.secondary].filter(w=>w &&
    Number.isFinite(w.used_percent) && w.used_percent>=0 && w.used_percent<=100 &&
    Number.isFinite(w.resets_at) && w.resets_at>0 && Number.isFinite(w.window_minutes))
    .map(w=>({minutes:w.window_minutes,used:w.used_percent,reset:w.resets_at*1000}))
  if(windows.length && Number.isFinite(at)) return {at,windows}
}

// Read backwards in chunks. Never send chat entries or file paths to the browser.
const cache=new Map()
async function latest(file) {
  const prior=cache.get(file.path)
  if(prior?.mtime===file.mtime) return prior
  const handle=await open(file.path,'r')
  let end=file.size, tail='',data,active
  try {
    while(end>0 && file.size-end<8*1024*1024 && (!data || active===undefined)){
      const size=Math.min(end,128*1024)
      end-=size
      const {buffer,bytesRead}=await handle.read(Buffer.alloc(size),0,size,end)
      const lines=(buffer.toString('latin1',0,bytesRead)+tail).split('\n')
      tail=end ? lines.shift() : ''
      for(const line of lines.reverse()){
        if(active===undefined && /"(task_started|task_complete|turn_aborted|turn_complete|turn_started)"/.test(line)){
          try {
            const event=JSON.parse(line)
            if(event.type==='event_msg' && /^(task_started|task_complete|turn_aborted|turn_complete|turn_started)$/.test(event.payload.type))
              active=event.payload.type.endsWith('_started')
          } catch {}
        }
        data ??= parse(line)
        if(data && active!==undefined) break
      }
    }
  } finally {await handle.close()}
  const result={mtime:file.mtime,data,active}
  cache.set(file.path,result)
  return result
}
async function usage(){
  let paths
  try {paths=await readdir(base,{recursive:true})}
  catch(e){if(e.code==='ENOENT') return null; throw e}
  const files=await Promise.all(paths.filter(p=>p.endsWith('.jsonl')).map(async p=>{
    const path=join(base,p)
    const {size,mtimeMs:mtime}=await stat(path)
    return {path,size,mtime}
  }))
  let best=null, working=false
  for(const file of files.sort((a,b)=>b.mtime-a.mtime)){
    const recent=Date.now()-file.mtime<180000
    if(!recent && best && best.at>file.mtime+1000) break
    const {data,active}=await latest(file)
    if(recent && active) working=true
    if(data && (!best || data.at>best.at)) best=data
  }
  return {windows:best?.windows??[],working}
}
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  if(req.headers.host!==host || req.method!=='GET'|| req.headers['sec-fetch-site']==='cross-site') return res.writeHead(403).end()
  if(req.url==='/usage'){
    try{
      const data=await usage()
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    }catch{res.writeHead(500).end()}
    return
  }
  const asset=assets.get(req.url)
  if(!asset)return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':asset[0]+'; charset=utf-8'}).end(asset[1])
})
const desktop=process.argv.includes('--desktop')
function launch(){
  const app=spawn(join(process.cwd(),'desktop/bin/Release/net9.0-windows/Usage.exe'),[],{stdio:'inherit'})
  app.once('exit',()=>server.close())
}
server.on('error',async e=>{
  if(desktop && e.code==='EADDRINUSE'){
    const r=await fetch('http://'+host)
    if((await r.text()).includes('<title>AI Usage · Codex</title>')) return launch()
  }
  throw e
})
server.listen(4176,'127.0.0.1',()=>{
  console.log('AI Usage   http://'+host+'   Ctrl+C to stop')
  if(desktop) launch()
})
