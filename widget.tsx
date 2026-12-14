import {useEffect,useState,useRef,useCallback} from 'react'
import {createRoot} from 'react-dom/client'

type Limit = {minutes:number, used:number, reset:number}
type Snapshot = {working:boolean, windows:Limit[]}
const digits:Record<string,number[]> = {
  '0':[14,17,17,17,17,17,14], '1':[4,12,4,4,4,4,14],
  '2':[14,17,1,2,4,8,31], '3':[30,1,1,14,1,1,30],
  '4':[2,6,10,18,31,2,2], '5':[31,16,16,30,1,1,30],
  '6':[14,16,16,30,17,17,14], '7':[31,1,2,4,8,8,8],
  '8':[14,17,17,14,17,17,14], '9':[14,17,17,15,1,1,14],
  '%':[24,25,2,4,8,19,3], '—':[0,0,0,31,0,0,0]
}
function Matrix({value}:{value:string}){
  return <svg aria-hidden viewBox={`0 0 ${value.length*7-2} 7`} style={{width:(value.length*7-2)*3.35}}>
    {Array.from(value,(c,i)=>digits[c].map((row,y)=>Array.from({length:5},(_,x)=>
      row & (16>>x) ? <circle key={i+'-'+x+'-'+y} cx={i*7+x+.5} cy={y+.5} r=".376" fill={'currentColor'}/> : null)))}
  </svg>
}

function Face({working,missing}:{working:boolean,missing:boolean}){
  const [mood,setMood]=useState(0)
  const [hit,setHit]=useState(0)
  const [spin,setSpin]=useState(0)
  const [burst,setBurst]=useState({id:0,stars:false})
  const clicks=useRef({at:-Infinity,count:0,face:0})
  const react=useCallback(()=>{
    const now=performance.now(), c=clicks.current
    c.count=now-c.at<650?c.count%8+1:1
    c.at=now
    c.face=c.face%3+1
    setHit(n=>n+1)
    if(c.count===3 || c.count===8)setSpin(n=>n+1)
    if(c.count===5 || c.count===8)setBurst(b=>({id:b.id+1,stars:c.count===8}))
    setMood(c.count===8?4:c.count===5?2:c.face)
  },[])
  useEffect(()=>{
    const bridge=(window as Window & {chrome?:{webview?:EventTarget}}).chrome?.webview
    const receive=(e:Event)=>{if((e as MessageEvent).data==='emotion')react()}
    bridge?.addEventListener('message',receive)
    return ()=>bridge?.removeEventListener('message',receive)
  },[react])
  useEffect(()=>{
    if(!mood)return
    const timer=setTimeout(()=>setMood(0),2200)
    return ()=>clearTimeout(timer)
  },[mood,hit])
  return <button className={'pet'+(working?' working':'')} data-mood={mood} type="button" onClick={react} title="Сменить эмоцию">
    <span key={spin} className={spin?'cat turn':'cat'}>
    <svg key={hit} className={hit?'bounce':''} viewBox="0 0 56 56" aria-hidden="true">
      <path d="M7 25V7h4v4h4v4h4v3h18v-3h4v-4h4V7h4v18h3v15h-4v4h-7v3H15v-3H8v-4H4V25Z"
        fill="#29292e" stroke="#eeeef2" strokeWidth="2.6" strokeLinejoin="round"/>
      <path d="M11 20v-6l6 6zm34 0v-6l-6 6z" fill="#ff936d"/>
      {working && <g fill="#ff9867">{[0,1,2].map(i=><circle key={i} className="thought" style={{animationDelay:i*.2+'s'}} cx={22+i*6} cy="8" r="1.7"/>)}</g>}
      <g className={mood?'reaction':'eyes'} key={mood}>
        {[19,37].map(x=><g key={x} transform={`translate(${x} 28)`}>
          {mood===1 ? <path d="M-4 2Q0-6 4 2" fill="none" stroke="#ffb084" strokeWidth="2.8" strokeLinecap="round"/>
          :mood===2 ? <path d="M0 5L-5 0Q-7-6 0-3Q7-6 5 0Z" fill="#ff8098"/>
          :mood===4 ? <path d="M0 -6L1.7 -2L6 0L1.7 2L0 6L-1.7 2L-6 0L-1.7 -2Z" fill="#ffdc83"/>
          :mood===3 && x===37 ? <path d="M-3 -3L3 0L-3 3" fill="none" stroke="#90d5ff" strokeWidth="2.6" strokeLinecap="round"/>
          :<rect className={working?'glance':''} x="-1.9" y="-3" width="3.8" height="6.6" rx="1.9" fill={working?'#ffab79':'var(--blue)'}/>}
        </g>)}
      </g>
      <path d="M2 32l10 2M2 40l10-2m42-6-10 2m10 6-10-2" stroke="#eee" strokeWidth="2" strokeLinecap="round"/>
      <path d="M26 33h4l-2 2z" fill="#ffb99e"/>
      <path d="M22 36q3 5 6 0q3 5 6 0" fill="none" stroke="#eee" strokeWidth="2" strokeLinecap="round"/>
    </svg>
    </span>
    {burst.id>0 && <span className="burst" key={'burst'+burst.id} aria-hidden="true">
      {[-66,-34,0,34,66].map(angle=><span key={angle} style={{transform:'rotate('+angle+'deg)'}}>
        <b style={{color:burst.stars?'#ffdc83':'#ff829c'}}>{burst.stars?'✦':'♥'}</b>
      </span>)}
    </span>}
    <span role="status">{missing?'Нет связи':working?'Думаю':'На связи'}</span>
  </button>
}

function hint(w:Limit|undefined,now:number){
  if(!w)return 'Нет данных'
  if(w.reset<=now)return 'Ждём замер'
  const total=Math.ceil((w.reset-now)/60000)
  const days=Math.floor(total/1440),hours=Math.floor(total/60)%24
  return 'До сброса '+(days?days+' д ':'')+(hours||days?hours+' ч ':'')+total%60+' мин'
}

function Tile({name,w,now,tip}:{name:string,w?:Limit,now:number,tip:string}){
  const value=w && w.reset>now?Math.round(100-w.used):null
  const text=value===null?'—':value+'%'
  const el=useRef<HTMLElement>(null)
  return <section className="tile" tabIndex={0} aria-label={name+' · '+tip} onPointerMove={e=>{
    if(!el.current)return
    const width=el.current.offsetWidth
    const x=Math.max(2,Math.min(innerWidth-width-2,e.clientX-width/2))
    const y=e.clientY+50<innerHeight?e.clientY+16:Math.max(1,e.clientY-42)
    el.current.style.transform=`translate(${x}px,${y}px)`
  }}>
    <span>{name}</span>
    <div role="img" aria-label={'Осталось '+text}><Matrix value={text}/></div>
    <div className="bar" aria-hidden="true">
      {Array.from({length:20},(_,i)=><i key={i} className={value && i<Math.max(1,Math.round(value/5))?'on':''}/>)}
    </div>
    <aside ref={el} role="tooltip">{tip}</aside>
  </section>
}

function Widget(){
  const [data,setData]=useState<Snapshot>()
  const [error,setError]=useState(false)
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    let stopped=false, poll=0
    async function refresh(){
      try{
        const r=await fetch('/usage',{signal:AbortSignal.timeout(6000)})
        if(!r.ok)throw Error()
        setData(await r.json())
        setError(false)
      }catch{setError(true);setData(undefined)}
      if(!stopped)poll=window.setTimeout(refresh,2500)
    }
    refresh()
    const clock=setInterval(()=>setNow(Date.now()),1000)
    return ()=>{stopped=true; clearTimeout(poll);clearInterval(clock)}
  },[])
  const short=data?.windows.find(w=>w.minutes===300)
  const week=data?.windows.find(w=>w.minutes===10080)
  const a=hint(short,now),b=hint(week,now)
  useEffect(()=>{
    const bridge=(window as Window & {chrome?:{webview?:{postMessage:(tips:string[])=>void}}}).chrome?.webview
    bridge?.postMessage([a,b])
  },[a,b])
  return <article>
    <Face working={!!data?.working} missing={error}/>
    <Tile name="5 часов" w={short} tip={a} now={now}/>
    <Tile name="Неделя" w={week} tip={b} now={now}/>
  </article>
}
createRoot(document.getElementById('root')!).render(<Widget/>)
