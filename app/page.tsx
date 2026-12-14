"use client"
import {useState, useRef, useEffect, Fragment} from 'react'
import {LayoutDashboard, Inbox, Newspaper, Flame, BookOpen, Plus, SlidersHorizontal, Radio, LockKeyhole, ChevronRight, Search, PanelLeft, Clock3, Ellipsis, FileDown, FileUp, LoaderCircle, ListOrdered, ArrowDownWideNarrow, Layers, Columns2, CircleHelp, RotateCcw} from 'lucide-react'
import {type Main, type Item, type Workspace, type Task, now, today, initial, blank, allowed, isX, inPlan, duplicate, priority, statuses, replyStates, formatDate} from './model'
import {DatePicker, TaskRow, Row, Empty, Select, Modal, XLogo, Avatar} from './ui'
import {ManagerForm, Confirm, ItemEditor, Batch, combine} from './forms'
import {Manage, type Management, RulesPage, Compare, Journal} from './extra'

import {type Run,RunCard,RunDetails,runLabel} from './collection'

const views=['今日概览','候选池','AI Daily News','AI Daily Hot','X 精选','学习复盘','信息源与任务','精选规则']
const icons=[LayoutDashboard,Inbox,Newspaper,Flame,XLogo,BookOpen,Radio,SlidersHorizontal]
const sorts=['相关性优先','最新录入','重要性优先','热度优先']
const tabNames=['全部候选','待筛选','已精选','待跟进']
const emptyFilter={batch:'',topic:'',src:'',status:'',query:'',from:'',to:'',scope:'',reply:''}
type Filter=typeof emptyFilter
type Pop='runs'|'add'|'edit'|'profile'|'demo'|'clear'|'compare'|'merge'|'duplicate'|'batch'|'search'|'manage'|'auto'|'none'
function encode(w:Workspace):Record<string,unknown>{return {main:w.main,...Object.fromEntries(w.items.map(i=>['item-'+i.id,i]))}}
export default function App(){
 const [ws,update]=useState<Workspace|null>(null)
 const rev=useRef(0)
 const [day,setDay]=useState(''),[view,page]=useState(0),[mode,setMode]=useState<Management>('task')
 const [collapsed,fold]=useState(false),[drawer,show]=useState(false),[busy,saving]=useState(false)
 const [err,error]=useState(''),[msg,say]=useState(''),timeout=useRef<any>(null)
 function toast(t:string){say(t);clearTimeout(timeout.current);timeout.current=setTimeout(()=>say(''),3200)}
 const [popup,pop]=useState<Pop>('none')
 const [edit,setEdit]=useState<Item|null>(null),[part,tab]=useState(0)
 const [clash,pair]=useState<Item[]>([])
 const [manage,config]=useState({mode:'topic' as Management,id:'',topic:'',src:''})
 const [homeTab,pivot]=useState(0),[sort,order]=useState(sorts[0]),[f,filter]=useState<Filter>(emptyFilter)
 const [find,search]=useState(''),[checked,choose]=useState<string[]>([])
 const [sub,pick]=useState(0),[limit,more]=useState(30)
 const [init,setInit]=useState('')
 const lock=useRef(false)
 const [runs,record]=useState<Run[]>([]),[dates,mark]=useState<string[]>([])
 const [cursor,setCursor]=useState<string|null>(null),[historyError,setHistoryError]=useState(false)
 const [archiveLoaded,setArchiveLoaded]=useState(false)
 const syncInput=useRef<HTMLInputElement>(null)
 async function handleSyncFile(file:File|undefined){
  if(!file||lock.current)return
  lock.current=true;saving(true)
  try{
   const text=await file.text()
   const parsed=JSON.parse(text)
   const r=await fetch('/api/sync/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(parsed)})
   const d=await r.json() as any
   if(!r.ok)throw new Error(d?.message||'导入同步失败')
   await load(true)
   close()
   toast(`同步完成：新增 ${d.added} 条，补充摘要 ${d.enriched} 条，跳过重复 ${d.skipped} 条`)
  }catch(e){toast((e as Error).message||'JSON 格式不正确或同步失败')}
  finally{saving(false);lock.current=false;if(syncInput.current)syncInput.current.value=''}
 }
 async function load(stay=false){
  error('')
  try{
   const r=await fetch('/api/desk',{cache:'no-store'})
   if(!r.ok)throw new Error(r.status===401?'请登录后重新打开工作台。':'工作台暂时无法连接，请稍后重试。')
   const result=await r.json() as {runs:Run[],days:string[],items:Item[],before:string|null,rev:number,data:{main:Main,[key:string]:any}}
   if(lock.current)return
   rev.current=result.rev
   if(!stay)setDay(today())
   record(result.runs);mark(result.days);setCursor(result.before);setHistoryError(false)
   const {main,...rows}=result.data
   update({main:main||initial(today(),false).main,items:[...Object.values(rows),...result.items]})
  }catch(e){if(stay)toast((e as Error).message);else error((e as Error).message)}
 }
 useEffect(()=>{load()},[])
 useEffect(()=>{
  if(view!==0||popup!=='none'||day&&day!==today())setArchiveLoaded(true)
 },[view,popup,day])
 useEffect(()=>{
  if(!cursor||!archiveLoaded||historyError||busy)return
  let disposed=false
  async function older(){
   try{
    const res=await fetch('/api/desk?before='+encodeURIComponent(cursor!),{cache:'no-store'})
    if(!res.ok)throw Error()
    const data=await res.json() as {items:Item[],before:string|null}
    if(disposed||lock.current)return
    update(w=>{
     if(!w)return w
     const ids=new Set(w.items.map(i=>i.id))
     return {...w,items:w.items.concat(data.items.filter(i=>!ids.has(i.id)))}
    })
    setCursor(data.before)
   }catch{if(!disposed)setHistoryError(true)}
  }
  older()
  return ()=>{disposed=true}
 },[cursor,archiveLoaded,historyError,busy])
 useEffect(()=>{
  const refresh=async()=>{
   if(document.hidden||lock.current||popup!=='none'||!ws)return
   try{
    const res=await fetch('/api/desk?status=1',{cache:'no-store'})
    if(!res.ok)return
    const latest=await res.json() as Run|null
    if(latest&&(latest.slot!==runs[0]?.slot||latest.attempts!==runs[0]?.attempts))await load(true)
   }catch{}
  }
  window.addEventListener('focus',refresh)
  const timer=setInterval(refresh,120000)
  return ()=>{window.removeEventListener('focus',refresh);clearInterval(timer)}
 },[popup,runs,!!ws])
 useEffect(()=>{
  const k=(e:KeyboardEvent)=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();if(popup==='none'){search('');pop('search')}
   }else if(e.key==='Escape')show(false)
  }
  window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)
 },[popup])
 if(!ws)return <div className="loading"><img src="/favicon.svg" alt="Lens"/>{err?<><span>{err}</span><button className="btn" onClick={()=>load()}>重新连接</button></>:<LoaderCircle className="spin"/>}</div>
 const {main:m,items}=ws
 function close(){pop('none');say('')}
 async function commit(changes:Partial<Workspace>,message='已保存',finish=true){
  if(lock.current)return
  const next={...ws!,...changes}
  const old=encode(ws!)
  if(!rev.current)delete old.main
  const fresh=encode(next)
  const ops=[...new Set([...Object.keys(old),...Object.keys(fresh)])].filter(k=>old[k]!==fresh[k]).map(k=>[k,fresh[k]??null])
  if(!ops.length){if(finish)close();return}
  lock.current=true;saving(true)
  try{
   const r=await fetch('/api/desk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rev:rev.current,ops})})
   if(!r.ok)throw new Error(r.status===409?'另一窗口已更新，请先保留草稿并刷新页面。':'未能保存，请检查连接并重试')
   rev.current=(await r.json() as {rev:number}).rev
   update(next);if(finish)close();toast(message)
  }catch(e){toast((e as Error).message)}
  finally{saving(false);lock.current=false}
 }
 function saveMain(main:Main){commit({main})}
 function go(n:number,opts:Partial<Filter>={},s=0,management:Management='task'){
  const date=[2,3].includes(n)?day:''
  filter({...emptyFilter,from:date,to:date,...opts});setMode(management);setInit(opts.topic||'')
  order(n===3?'热度优先':n===5?'最新录入':sorts[0]);pivot(0);pick(s);page(n);show(false);close();more(30);choose([])
  window.scrollTo(0,0)
 }
 function setDate(d:string){setDay(d);if(view>0&&view<6)filter({...f,batch:'',from:d,to:d});more(30)}
 function change(v:Partial<Filter>){filter({...f,...v});more(30)}
 const active=m.topics.filter(t=>t.active)
 const enabled=m.tasks.filter(t=>t.active&&active.some(topic=>t.topic===topic.id)&&m.sources.some(src=>src.id===t.source&&src.active))
 const done=enabled.filter(t=>t.done.includes(day)).length
 const daily=items.filter(i=>i.date===day)
 const news=daily.filter(i=>i.star&&!isX(i))
 const topX=daily.filter(i=>i.star&&isX(i))
 const follow=daily.filter(i=>i.status==='待跟进')
 const plans=items.filter(inPlan).sort((a,b)=>priority(a,b,m))
 const proposal=daily.filter(i=>!isX(i)&&!i.star&&allowed(i,m)).sort((a,b)=>priority(a,b,m)).slice(0,Math.max(0,10-news.length))
 const newsRecommendedIds=new Set([...news.map(i=>i.id),...proposal.map(i=>i.id)])
 const metrics=[{label:'候选内容',n:daily.length,icon:Inbox,v:1},{label:'Daily News',n:news.length,icon:Newspaper,v:2},{label:'X 精选',n:topX.length,icon:XLogo,v:4},{label:'待跟进',n:follow.length,icon:Clock3,v:1}]
 function matches(i:Item,q:string){
  const str=[i.title,i.author,i.url,i.event,i.tags,i.summary,i.insight,i.angle,i.draft,i.note,m.sources.find(t=>t.id===i.source)?.name,m.topics.find(t=>t.id===i.topic)?.name].join(' ').toLowerCase()
  return q.toLowerCase().trim().split(/\s+/).every(word=>str.includes(word))
 }
 const filtered=(view===0?daily:items).filter(i=>{
  if(view===0)return homeTab===0||homeTab===1&&i.status==='待筛选'&&!i.star&&!i.hot||homeTab===2&&(i.star||i.hot)||homeTab===3&&i.status==='待跟进'
  if(f.batch&&i.batch!==f.batch)return false
  if(view===2&&(isX(i)||(sub===0?!newsRecommendedIds.has(i.id):!i.star)))return false
  if(view===3&&(sub===0?!allowed(i,m):!i.hot))return false
  if(view===4&&(!isX(i)||sub===0&&!allowed(i,m)||sub===1&&!i.star||sub===2&&!inPlan(i)||sub===3&&i.reply!=='已回复'))return false
  if(view===5&&(sub===0&&!(i.note||i.rating>=0)||sub===1&&i.status!=='待跟进'))return false
  if(f.from&&i.date<f.from||f.to&&i.date>f.to||f.topic&&i.topic!==f.topic||f.src&&i.source!==f.src||f.status&&i.status!==f.status||f.reply&&i.reply!==f.reply||f.scope==='in'&&!allowed(i,m)||f.scope==='out'&&allowed(i,m)||f.scope==='star'&&!i.star)return false
  return matches(i,f.query)
 }).sort((a,b)=>priority(a,b,m,sort))
 const shortlist=items.filter(i=>checked.includes(i.id)).sort((a,b)=>checked.indexOf(a.id)-checked.indexOf(b.id))
 function toggle(i:Item){
  if(checked.includes(i.id))choose(checked.filter(x=>x!==i.id))
  else if(checked.length===4)toast('一次最多对比 4 条内容')
  else choose([...checked,i.id])
 }
 const manageForm=(mode:Management,id='',topic='',src='')=>{config({mode,id,topic,src});pop('manage')}
 function add(x=false){
  setEdit(blank(day,now().slice(11,16),x||view===4?'x':f.src||'other',f.topic))
  tab(0);pop('add')
 }
 function open(i:Item,n=0){setEdit(i);tab(n);pop('edit')}
 function saveItem(i:Item){
  const other=items.find(b=>duplicate(b,i))
  if(other){pair([other,i]);pop('duplicate');return}
  const original=items.find(b=>b.id===i.id)
  if(((i.star&&(!original?.star||i.date!==original.date||isX(i)!==isX(original)))||(i.hot&&!original?.hot))&&!allowed(i,m)){toast('请先匹配关注主题并达到相关性门槛');return}
  if(i.star&&!isX(i)&&items.filter(b=>b.date===i.date&&!isX(b)&&b.star&&b.id!==i.id).length>=10){toast('当日 Top 10 已满，请先移出一条');return}
  commit({items:[i,...items.filter(b=>b.id!==i.id)]},original?'修改已保存':'已收入候选池')
 }
 function star(i:Item){
  if(!i.star&&!allowed(i,m)){toast('未通过相关性筛选，请先在详情中评估');return}
  saveItem({...i,star:!i.star,...(!i.star&&i.status==='待筛选'?{status:'已读'}:{}),sample:false})
 }
 function taskCheck(t:Task){commit({main:{...m,tasks:m.tasks.map(a=>a.id===t.id?{...a,demoDone:'',done:a.done.includes(day)?a.done.filter(d=>d!==day):[...a.done,day]}:a)}},t.done.includes(day)?'已撤销完成':'已完成检索')}
 function clearSamples(){
  commit({main:{...m,demo:'',tasks:m.tasks.map(t=>({...t,done:t.done.filter(d=>t.demoDone!==d),demoDone:''}))},items:items.filter(i=>!i.sample)},'已清除示例，保留个人记录与可编辑配置')
  choose([])
 }
 function exportFile(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(ws,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='Lens-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 function merge(){
  const [a,b]=clash
  const c=combine(a,b)
  if(c.star&&!isX(c)&&items.filter(i=>i.id!==a.id&&i.id!==b.id&&i.date===c.date&&i.star&&!isX(i)).length>=10){toast('主记录日期的 Top 10 已满');return}
  if(!allowed(c,m)&&!a.star)c.star=false
  if(!allowed(c,m)&&!a.hot)c.hot=false
  commit({items:[c,...items.filter(i=>i.id!==a.id&&i.id!==b.id)]},'已合并到主记录');choose([])
 }
 const common={m,close,toast,busy}
 const sortSelect=<span className="sort"><ArrowDownWideNarrow size={17}/><Select value={sort} options={sorts} label="排序方式" onChange={order}/></span>
 const addBtn=<button className="btn primary mainAdd" onClick={()=>add()}><Plus size={18}/><span>添加内容</span></button>
 const tasks=<section className="panel tasks">
 <div className="panelhead"><div className="inline"><h2>检索任务</h2><span className="counter">{done}/{enabled.length}</span></div><button title="管理检索任务" aria-label="管理检索任务" className="icon" onClick={()=>go(6)}><ChevronRight size={19}/></button></div>
 <div className="track"><i style={{width:(enabled.length?100*done/enabled.length:0)+'%'}}/></div>
 {enabled.slice(0,5).map(t=><TaskRow key={t.id} t={t} day={day} src={m.sources.find(s=>s.id===t.source)!} check={()=>taskCheck(t)} open={()=>manageForm('task',t.id)}/>)}
 {!enabled.length&&<Empty text="暂无启用的任务" action="添加任务" click={()=>manageForm('task')}/>}
 {enabled.length>5&&<button className="all" onClick={()=>go(6)}>查看全部任务</button>}
 </section>
 const reply=<section className="panel replies">
 <div className="panelhead"><div className="inline"><XLogo size={19}/><h2>回复计划</h2><span className="counter">{plans.length}</span></div><button className="icon" title="查看全部回复计划" aria-label="查看全部回复计划" onClick={()=>go(4,{},2)}><ChevronRight size={19}/></button></div>
 {plans.slice(0,3).map(i=><button className="plan" key={i.id} onClick={()=>open(i,1)}>
 <div className="inline"><Avatar name={i.author}/><b className="truncate">{i.author||'X 用户'}</b><span className={'state s'+replyStates.indexOf(i.reply)}>{i.reply}</span></div>
 <p>{i.angle||i.title}</p></button>)}
 {!plans.length&&<Empty text="还没有待回复的帖子" action="添加 X 帖子" click={()=>add(true)}/>}
 </section>
 function inspectBatch(id:string){go(1,{batch:id})}
 const autoCard=<RunCard runs={runs} show={()=>pop('runs')} open={inspectBatch}/>
 const home=<><section className="hero"><div className="heroTitle"><h1>{day===today()?'今日概览':'当日概览'}</h1>{m.demo&&<button className="demo" onClick={()=>pop('demo')}>示例数据 <CircleHelp size={13}/></button>}</div>
 <div className="metrics">{metrics.map(({label,n,icon:Icon,v},k)=><button key={k} onClick={()=>go(v,{from:day,to:day,...(k===3?{status:'待跟进'}:{})})}><span><Icon size={17}/>{label}</span><strong>{n}{k===1&&<small> / 10</small>}</strong></button>)}</div></section>
 <div className="dashboard"><section className="panel feed">
 <div className="feedhead"><div className="tabs">{tabNames.map((s,n)=><button key={s} onClick={()=>pivot(n)} className={n===homeTab?'active':''}>{s}{n===0&&<span>{daily.length}</span>}</button>)}</div>{sortSelect}</div>
 {filtered.slice(0,9).map(i=><Row key={i.id} i={i} m={m} open={()=>open(i)} star={()=>star(i)}/>)}
 {!filtered.length&&<Empty text="当天没有符合条件的内容" action="添加内容" click={()=>add()}/>}
 <button className="all" onClick={()=>go(1,{from:day,to:day})}>查看全部候选 <ChevronRight size={15}/></button>
 </section><aside className="rightcol">{autoCard}{tasks}{reply}</aside></div></>
 const sublabels=view===4?['推荐帖子','我的收藏','回复计划','已回复','全部 X 帖子']:view===2?['今日推荐 Top 10','已锁定精选']:view===3?['热点榜（关注范围内）','我标记的热点']:view===5?['已复盘','待跟进','全部记录']:[]
 const library=<>
 <div className="pagehead"><h1>{views[view]}{view===2&&<small>{news.length} / 10</small>}</h1>
 <div className="inline">
 {view===1&&<button className="btn" onClick={()=>pop('runs')}><Radio size={16}/>采集记录</button>}
 {view===1&&<button className="btn" onClick={()=>syncInput.current?.click()}><FileUp size={16}/>导入同步</button>}
 {view===1&&<button className="btn" onClick={()=>pop('batch')}><Layers size={16}/>批量导入</button>}
 {view===2&&<button className="btn" onClick={()=>pop('auto')}><ListOrdered size={17}/>补齐当日 Top 10</button>}
 {view===4&&<button className="btn" onClick={()=>syncInput.current?.click()}><FileUp size={16}/>导入同步</button>}
 {view===4&&<button className="btn" onClick={()=>manageForm('task','','','x')}><Search size={16}/>新建 X 检索</button>}
 </div></div>
 {view===5&&<Journal key={day} date={day} m={m} save={saveMain} busy={busy}/>}
 <section className="panel listbox">
 {!!sublabels.length&&<div className="subtabs">{sublabels.map((s,n)=><button key={s} className={sub===n?'active':''} onClick={()=>{pick(n);more(30)}}>{s}</button>)}</div>}
 <div className="filters"><div className="query"><Search size={16}/><input aria-label="搜索列表" placeholder="搜索标题、标签、笔记…" value={f.query} onChange={e=>change({query:e.target.value})}/></div>
 <div className="dates"><input type="date" aria-label="起始日期" value={f.from} onChange={e=>change({from:e.target.value})}/><span>至</span><input type="date" aria-label="结束日期" value={f.to} onChange={e=>change({to:e.target.value})}/></div>
 {view===1&&<Select label="采集批次" value={f.batch} onChange={batch=>change({batch,from:'',to:''})} options={[[ '', '全部批次'],...runs.map(r=>[r.slot,runLabel(r)])]}/>}
 <Select label="主题筛选"  value={f.topic} onChange={topic=>change({topic})} options={[[ '', '全部主题'],...m.topics.map(t=>[t.id,t.name])]}/>
 {view!==4&&<Select label="来源筛选" value={f.src} onChange={src=>change({src})} options={[[ '', '全部来源'],...m.sources.map(t=>[t.id,t.name])]}/>}
 <Select label="状态筛选" value={f.status} onChange={status=>change({status})} options={[[ '', '全部状态'],...statuses]}/>
 {view===4?<Select label="回复筛选" value={f.reply} onChange={reply=>change({reply})} options={[[ '', '全部进度'],...replyStates]}/>:<Select label="筛选范围" value={f.scope} onChange={scope=>change({scope})} options={[[ '', '全部范围'],['in','通过筛选'],['out','未通过'],['star','已收藏']]}/>}
 <button className="link" onClick={()=>filter(emptyFilter)}><RotateCcw size={14}/>重置</button></div>
 <div className="listbar"><span>共 {filtered.length} 条 <small>勾选 2–4 条对比</small></span>{sortSelect}</div>
 {filtered.slice(0,limit).map((i,n)=><Fragment key={i.id}><Row i={i} m={m} detail rank={view===2&&f.from===f.to&&!!f.from?n+1:undefined} open={()=>open(i,view===4&&[2,3].includes(sub)?1:view===5?(isX(i)?2:1):0)} star={()=>star(i)} checked={checked.includes(i.id)} select={()=>toggle(i)}/>
 {(view===5&&i.note||view===4&&i.angle)&&<button className="excerpt" onClick={()=>open(i,view===4?1:isX(i)?2:1)}>{view===4?i.angle:i.note}</button>}</Fragment>)}
 {!filtered.length&&<Empty text={f.from&&f.to&&f.from>f.to?'起始日期不能晚于结束日期':view===2&&sub===1?'尚未手动锁定 Top 10，可点击右上角「补齐当日 Top 10」或点星标加入':view===3&&sub===1?'在内容详情中加入 Daily Hot 即可在这里跟踪':'没有符合条件的内容'} action={view===1?'添加内容':'浏览候选池'} click={()=>view===1?add():go(1)}/>}
 {filtered.length>limit&&<button className="all" onClick={()=>more(limit+30)}>加载更多</button>}
 </section>
 {checked.length>0&&<div className="selection"><span>已选 {checked.length} 条</span><button className="btn" onClick={()=>choose([])}>清空</button><button className="btn primary" disabled={checked.length<2} onClick={()=>pop('compare')}><Columns2 size={16}/>对比</button></div>}
 </>
 const nav=(n:number)=>{const Icon=icons[n];return <button key={n} className={'navItem '+(view===n&&!f.topic?'active':'')} onClick={()=>go(n)}><Icon size={19}/><span>{views[n]}</span>{n===1&&<small>{items.filter(i=>i.status==='待筛选'&&!i.star&&!i.hot).length}</small>}</button>}
 return <div className={'app'+(collapsed?' collapsed':'')+(drawer?' drawer':'')}>
 {drawer&&<div className="scrim" onClick={()=>show(false)}/>}
 <aside className="sidebar">
 <button className="brand" onClick={()=>go(0)}><img src="/favicon.svg" alt=""/>Lens</button>
 <nav>{[0,1,2,3,4,5].map(nav)}
 <div className="divider"/>
 <div className="caption"><button onClick={()=>go(6,{},0,'topic')}>关注主题</button><button aria-label="添加主题" title="添加主题" className="icon" onClick={()=>manageForm('topic')}><Plus size={16}/></button></div>
 {active.map(t=><button key={t.id} className={'navItem topic '+(f.topic===t.id?'here':'')} onClick={()=>go(1,{topic:t.id})}><i className="dot" style={{background:t.color}}/><span>{t.name}</span></button>)}
 {!active.length&&<button className="navItem" onClick={()=>manageForm('topic')}><Plus size={16}/>添加主题</button>}</nav>
 <div className="utility">{nav(6)}{nav(7)}</div>
 <button className="account" onClick={()=>pop('profile')}><span className="avatar">AY</span><div><strong>Albert Yang</strong><small><LockKeyhole size={12}/>个人工作区</small></div><Ellipsis size={18}/></button>
 </aside>
 <main><header className="toolbar"><button className="icon sideBtn" title="切换侧栏" onClick={()=>window.matchMedia('(max-width: 960px)').matches?show(true):fold(!collapsed)}><PanelLeft size={19}/></button><i className="bar"/><DatePicker day={day} change={setDate} marked={new Set([...dates,...items.map(i=>i.date),...Object.keys(m.reviews).filter(d=>m.reviews[d])])}/>
 <div className="spacer"/>{busy&&<LoaderCircle size={17} className="spin"/>}
 <button className="search" aria-label="全局搜索" onClick={()=>{search('');pop('search')}}><Search size={17}/><span>搜索内容...</span><kbd>{typeof navigator!=='undefined'&&/mac/i.test(navigator.platform)?'⌘ K':'Ctrl K'}</kbd></button>{addBtn}
 </header>
 <div className="content">{cursor&&archiveLoaded&&<div className="historyHint">{historyError?<button onClick={()=>setHistoryError(false)}>更早记录加载失败，点击重试</button>:'正在加载更早的采集记录…'}</div>}{view===0?home:view===6?<Manage onHistory={()=>pop('runs')}  key={mode+init} m={m} day={day} edit={manageForm} start={mode} init={init} check={taskCheck}/>:view===7?<RulesPage m={m} save={saveMain} busy={busy} toast={toast} items={items}/>:library}</div></main>
 {(popup==='add'||popup==='edit')&&edit&&<ItemEditor {...common} start={edit} tab={part} remove={popup==='edit'?()=>{choose(checked.filter(x=>x!==edit.id));commit({items:items.filter(i=>i.id!==edit.id)},'内容已删除')}:undefined} onSave={saveItem} batch={popup==='add'?()=>pop('batch'):undefined}/>}
 {popup==='runs'&&<RunDetails runs={runs} m={m} close={close} open={inspectBatch} refresh={()=>load(true)}/>}
 {popup==='manage'&&<ManagerForm day={day} {...common} {...manage} save={saveMain}/>}
 {popup==='batch'&&<Batch {...common} items={items} topic={f.topic} day={day} save={v=>commit({items:[...v,...items]},'已导入 '+v.length+' 条候选')}/>}
 {popup==='compare'&&<Compare list={shortlist} m={m} close={close} merge={()=>{pair(shortlist);pop('merge')}}/>}
 {(popup==='duplicate'||popup==='merge')&&<Confirm title={popup==='duplicate'?'发现重复内容':'合并为一个事件？'} text={'保留「'+clash[0].title+'」的日期、主题和评分，将「'+clash[1].title+'」的链接、摘要、标签、判断、回复与笔记并入其中。'} label="合并记录" close={()=>{if(popup==='duplicate'){setEdit(clash[1]);pop(items.some(i=>i.id===clash[1].id)?'edit':'add')}else pop('compare')}} ok={merge}/>}
 {popup==='auto'&&<Confirm title={'补齐 '+formatDate(day)+' 的 Top 10'} text={proposal.length?'保留已有精选，按相关性优先加入以下 '+proposal.length+' 条。\n\n'+proposal.map(i=>'· '+i.title).join('\n'):news.length>=10?'当日 Top 10 已满。':'当日没有其他通过筛选的非 X 候选。'} label={proposal.length?'确认加入':'知道了'} close={close} ok={()=>{if(!proposal.length){close();return}commit({items:items.map(i=>proposal.includes(i)?{...i,star:true,status:i.status==='待筛选'?'已读':i.status,sample:false}:i)},'已更新当日 Top 10');filter({...emptyFilter,from:day,to:day})}}/>}
 {popup==='search'&&<Modal title="搜索工作区" close={close}><div className="scroll stack"><div className="query"><Search size={17}/><input autoFocus value={find} placeholder="标题、作者、摘要、标签、回复和复盘…" onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')go(1,{query:find})}}/></div>{find.trim()&&Object.entries(m.reviews).filter(([d,v])=>(d+' '+v).toLowerCase().includes(find.trim().toLowerCase())).map(([d,v])=><button key={d} className="tip" onClick={()=>{setDay(d);go(5,{from:d,to:d})}}>{d} · 每日复盘<br/>{v.slice(0,100)}</button>)}<div className="between"><small>{find?'匹配内容':'最近收录'}</small><button className="link" onClick={()=>go(1,{query:find})}>查看全部结果</button></div><div>{items.filter(i=>matches(i,find)).sort((a,b)=>priority(a,b,m,'最新录入')).slice(0,12).map(i=><Row key={i.id} i={i} m={m} open={()=>open(i)} star={()=>star(i)}/>)}{!items.some(i=>matches(i,find))&&!Object.entries(m.reviews).some(([d,v])=>(d+' '+v).toLowerCase().includes(find.trim().toLowerCase()))&&<Empty text="未找到相关内容"/>}</div></div></Modal>}
 {popup==='profile'&&<Modal narrow title="个人工作区" close={close}><div className="scroll stack"><div className="reference"><span className="avatar">AY</span><b>Albert Yang</b></div><small>个人情报与笔记 · 香港时间 UTC+8</small><button className="btn primary" disabled={busy} onClick={()=>syncInput.current?.click()}><FileUp size={16}/>导入上游 Lens JSON 同步</button><button className="btn" disabled={!!cursor} onClick={exportFile}><FileDown size={16}/>导出全部数据为 JSON</button>{m.demo&&<button className="btn" onClick={()=>pop('demo')}>管理示例数据</button>}<button className="btn" onClick={()=>go(6,{},0,'topic')}>管理我的关注主题</button></div></Modal>}
 <input ref={syncInput} type="file" accept=".json,application/json" style={{display:'none'}} onChange={e=>handleSyncFile(e.target.files?.[0])}/>
 {popup==='demo'&&<Confirm title="示例数据" text="示例使用公开文章和帖子演示筛选与回复流程。收录时间、相关性、任务进度和笔记均为演示值。清除后，保留你添加或修改过的内容，以及可编辑的主题、来源、任务与规则。" label="清除示例" close={close} ok={()=>pop('clear')}/>}
 {popup==='clear'&&<Confirm danger title="确认清除示例？" text={'将永久清除 '+items.filter(i=>i.sample).length+' 条未修改的示例及示例任务进度。'} label="确认清除" close={close} ok={clearSamples}/>}
 {msg&&popup==='none'&&<div className="toast" role="status">{msg}</div>}
 {msg&&popup!=='none'&&<DialogToast msg={msg}/>}
 </div>
}
function DialogToast({msg}:{msg:string}){
 useEffect(()=>{
  const target=Array.from(document.querySelectorAll('dialog[open]')).at(-1)
  if(!target)return
  const node=document.createElement('div');node.className='toast';node.textContent=msg;target.appendChild(node)
  return ()=>{node.remove()}
 },[msg])
 return null
}

