import {useState, type ReactNode} from 'react'
import {Check, Copy, Flame, Layers, Link2, Trash2, Bookmark, ClipboardCheck, Search, Sparkles} from 'lucide-react'
import {type Item, type Main, uid, blank, now, colors, http, duplicate, allowed, isX, statuses, replyStates, inferTopic, searchURL, excerpt} from './model'
import {Modal, Select, Tag, XLogo, Logo} from './ui'
export type Common={m:Main,close:()=>void,toast:(t:string)=>void,busy:boolean}
export function Footer({children,close,save='保存',busy=false,extra}:{children?:ReactNode,close:()=>void,save?:string,busy?:boolean,extra?:ReactNode}){
 return <footer>{extra}<div className="spacer"/>{children}<button className="btn cancel" type="button" onClick={close}>取消</button><button type="submit" className="btn primary" disabled={busy}>{busy?'正在保存…':save}</button></footer>
}
export function Confirm({title,text,close,ok,label='确认',danger=false}:{title:string,text:string,close:()=>void,ok:()=>void,label?:string,danger?:boolean}){
 return <Modal narrow title={title} close={close}><div className="scroll"><p className="explain">{text}</p></div><footer><div className="spacer"/><button className="btn" onClick={close}>取消</button><button className={'btn '+(danger?'danger':'primary')} onClick={ok}>{label}</button></footer></Modal>
}
function words(s:string){return s.split(/[，,、\n]/g).map(x=>x.trim()).filter(Boolean)}
export function combine(a:Item,b:Item):Item{
 const both=(v:string,w:string)=>[...new Set([v,w].filter(Boolean))].join('\n')
 return {...a,links:[...new Set([...a.links,b.url,...b.links].filter(u=>u&&u!==a.url))],tags:[...new Set([...words(a.tags),...words(b.tags)])].join(', '),summary:both(a.summary,b.summary),insight:both(a.insight,b.insight),note:both(a.note,b.note),angle:both(a.angle,b.angle),draft:both(a.draft,b.draft),reply:a.reply==='暂无计划'?b.reply:a.reply,hot:a.hot||b.hot,star:a.star||b.star,sample:false}
}
export function ItemEditor({m,start,onSave,close,toast,busy,tab:initialTab=0,remove,batch}:{start:Item,tab?:number,onSave:(i:Item)=>void,remove?:()=>void,batch?:()=>void}&Common){
 const [i,set]=useState(start)
 const [tab,go]=useState(initialTab)
 const patch=(changes:Partial<Item>)=>set(v=>({...v,...changes}))
 const [manual,setManual]=useState(!!i.topic)
 const [ask,confirm]=useState(false)
 const [extract,showExtract]=useState(false)
 const [passage,write]=useState('')
 const [aiBusy,setAiBusy]=useState(false)
 async function runAiSummary(){
  if(aiBusy)return
  if(!i.title.trim()&&!i.summary.trim()){toast('请先填写标题或摘要片段');return}
  setAiBusy(true)
  try{
   const r=await fetch('/api/summarize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:i.title,summary:i.summary,url:i.url,source:i.source})})
   const d=await r.json() as any
   if(!r.ok){toast(d?.message||'AI 摘要生成失败');return}
   if(!d.configured){toast(d.message||'未配置 LLM_API_KEY，请在 .env 中填写后重启启用');return}
   patch({
    summary:d.summary||i.summary,
    insight:d.insight||i.insight,
    ...(x&&d.angle?{angle:d.angle,reply:i.reply===replyStates[0]?'待构思':i.reply}:{}),
    ...(x&&d.draft?{draft:d.draft,reply:replyStates.indexOf(i.reply)<2?'草稿中':i.reply}:{})
   })
   toast(d.cached?'已载入缓存的 AI 摘要':'已生成 AI 摘要'+(x&&d.draft?'与回复草稿':''))
  }catch{toast('无法连接 AI 摘要服务')}
  finally{setAiBusy(false)}
 }
 const snippet=extract?excerpt(passage,i.title+' '+i.tags+' '+(m.topics.find(t=>t.id===i.topic)?.words||'')):''
 const x=isX(i),ok=allowed(i,m)
 const src=(source:string)=>patch({source,...(x!==(source==='x')?{star:false,reply:replyStates[0]}:{})})
 const match=(v:string)=>{
  if(!manual){const topic=inferTopic(v,m.topics);patch({topic})}
 }
 const tabs=['内容与判断',...(x?['回复计划']:[]),'学习复盘']
 const clip=async(text:string)=>{try{await navigator.clipboard.writeText(text);toast('草稿已复制')}catch{toast('请选中草稿后复制')}}
 return <Modal title={remove?'内容详情':'添加内容'} close={close}>
 <form onSubmit={e=>{
   e.preventDefault()
   if(!i.title.trim()){go(0);toast('请填写标题或帖子内容');return}
   if(!i.date||!i.time){go(0);toast('请选择日期和时间');return}
   if(i.url&&!http(i.url)){go(0);toast('请填写 http 或 https 链接');return}
   if(i.star&&!ok&&!start.star){go(0);toast('先选择关注主题，并达到相关性门槛');return}
   onSave({...i,status:(i.star||i.hot)&&i.status==='待筛选'?'已读':i.status,title:i.title.trim(),url:i.url.trim(),sample:false,star:i.status==='已忽略'?false:i.star,hot:i.status==='已忽略'?false:i.hot})
 }}>
 <div className="subtabs">{tabs.map((s,n)=><button type="button" key={s} className={tab===n?'active':''} onClick={()=>go(n)}>{s}</button>)}<div className="spacer"/>{batch&&<button type="button" className="link" onClick={batch}><Layers size={15}/>批量导入</button>}</div>
 <div className="scroll stack">
 {tab>0&&<div className="reference"><Logo source={i.source} name={m.sources.find(s=>s.id===i.source)?.name}/><b>{i.title||'未填写标题'}</b></div>}
 {tab===0?<>{i.batch&&<div className="tip">自动采集 · {i.kind} · {i.published}<br/>匹配关键词　{i.matched?.join('、')}</div>}<label>原文链接<div className="inline"><input value={i.url} type="text" placeholder="粘贴文章或 X 帖子链接" onChange={e=>{
  const url=e.target.value.trim()
  patch({url})
  if(!http(url))return
  const u=new URL(url)
  const host=u.hostname.replace(/^(www\.|mobile\.)/,'')
  if(host==='x.com'||host==='twitter.com'){src('x');const a=u.pathname.split('/')[1];if(a&&a!=='i')patch({author:'@'+a})}
  else{const s=m.sources.find(s=>s.active&&http(s.url)&&new URL(s.url).hostname.replace(/^www\./,'')===host);if(s)src(s.id)}
 }}/>{http(i.url)&&<a className="btn" target="_blank" rel="noreferrer" href={i.url}><Link2 size={16}/>原文</a>}</div></label>
 {i.links.length>0&&<div className="stack smallgap"><small>合并来源</small>{i.links.map(l=><a className="link wrap" key={l} href={l} target="_blank" rel="noreferrer">{l}</a>)}</div>}
 <label>{x?'帖子标题或核心观点':'标题'}<input maxLength={400} value={i.title} placeholder="用一句话记录新发现" onChange={e=>{patch({title:e.target.value});match(e.target.value+' '+i.summary)}}/></label>
 <div className="two">
 <label>来源<Select value={i.source} onChange={src} label="来源" options={m.sources.filter(s=>s.active||s.id===i.source).map(s=>[s.id,s.name])}/></label>
 <label>关注主题<Select value={i.topic} onChange={v=>{setManual(true);patch({topic:v})}} label="关注主题" options={[[ '', '未分类'],...m.topics.filter(t=>t.active||t.id===i.topic).map(t=>[t.id,t.name])]}/></label>
 {x&&<label>博主<input placeholder="@用户名" value={i.author} onChange={e=>patch({author:e.target.value})}/></label>}
 <label>处理状态<Select label="处理状态" options={statuses} value={i.status} onChange={status=>patch({status})}/></label>
 <label>标签<input value={i.tags} placeholder="多个标签用逗号分隔" onChange={e=>patch({tags:e.target.value})}/></label>
 </div>
 <div className="scorecard">
 <div className="between"><b>个人相关性　{ i.rel }%</b><small className={ok?'green':'orange'}>{ok?'已通过筛选':!m.topics.some(t=>t.active&&t.id===i.topic)?'尚未匹配关注主题':i.status==='已忽略'?'已忽略':'低于门槛 '+m.rules[0].min+'%'}</small></div>
 <input aria-label="相关性" type="range" min="0" max="100" value={i.rel} onChange={e=>patch({rel:+e.target.value})}/>
 {ok&&<div className="two">{(['importance','heat'] as const).map((k,n)=><label key={k}>{n?'热度':'重要性'}<Select options={[1,2,3,4,5].map(v=>[''+v,v+' / 5'])} label={n?'热度':'重要性'} value={String(i[k])} onChange={v=>patch({[k]:+v})}/></label>)}</div>}
 <div className="inline wrapline"><button className={'btn '+(i.star?'tinted':'')} type="button" disabled={!ok&&!i.star} onClick={()=>patch({star:!i.star})}><Bookmark size={16} fill={i.star?'currentColor':'none'}/>{i.star?'已加入':'加入'} {x?'X 精选':'Top 10'}</button>
 <button className={'btn '+(i.hot?'tinted':'')} type="button" disabled={!ok&&!i.hot} onClick={()=>patch({hot:!i.hot})}><Flame size={16}/>{i.hot?'已加入':'加入'} Daily Hot</button></div>
 </div>
 <div className="stack smallgap"><div className="between"><label htmlFor="summary">摘要</label><div className="inline"><button className="link" type="button" disabled={aiBusy} onClick={runAiSummary}><Sparkles size={15}/>{aiBusy?'生成中…':'AI 摘要'}</button><button className="link" type="button" onClick={()=>showExtract(true)}><ClipboardCheck size={15}/>从正文提取</button></div></div><textarea id="summary" value={i.summary} placeholder="核心结论和证据是什么？" onChange={e=>{patch({summary:e.target.value});match(i.title+' '+e.target.value)}}/></div>
 <label>价值判断<textarea value={i.insight} placeholder="对我的项目或学习有什么用？接下来要验证什么？" onChange={e=>patch({insight:e.target.value})}/></label>
 <label>事件名称（可选）<input value={i.event} placeholder="多篇报道使用同一名称，自动提示合并" onChange={e=>patch({event:e.target.value})}/></label>
 <div className="two"><label>收录日期<input type="date" value={i.date} onChange={e=>patch({date:e.target.value})}/></label><label>收录时间<input type="time" value={i.time} onChange={e=>patch({time:e.target.value})}/></label></div>
 {i.sample&&<small>示例的收录时间和评分仅供体验。修改并保存后将转为个人记录。</small>}
 </>:x&&tab===1?<><p className="tip">{m.rules[0].reply}</p>
 <label>回复进度<Select label="回复进度" value={i.reply} onChange={reply=>patch({reply})} options={replyStates}/></label>
 <label>回复角度<textarea value={i.angle} onChange={e=>patch({angle:e.target.value,...(i.reply===replyStates[0]?{reply:'待构思'}:{})})} placeholder="补充案例、对照实验或一个具体问题"/></label>
 <label>回复草稿<textarea rows={6} value={i.draft} placeholder="写下希望和作者交流的内容…" onChange={e=>patch({draft:e.target.value,...(replyStates.indexOf(i.reply)<2?{reply:'草稿中'}:{})})}/></label>
 <div className="between"><small>{Array.from(i.draft).length} 字符 · 手动发布</small><div className="inline"><button type="button" className="btn" disabled={!i.draft} onClick={()=>clip(i.draft)}><Copy size={15}/>复制</button>{http(i.url)&&<a className="btn" target="_blank" rel="noreferrer" href={i.url}><XLogo size={15}/>原帖</a>}</div></div>
 </>:<><p className="tip">{m.rules[0].metric}</p><label>学习价值<Select label="学习价值" value={String(i.rating)} options={['未评测','0 · 无关','1 · 已知','2 · 新认识','3 · 能落地'].map((s,n)=>[String(n-1),s])} onChange={v=>patch({rating:+v})}/></label>
 <label>复盘记录<textarea rows={8} value={i.note} placeholder="学到了什么？实际验证的结果如何？下次应该调整哪条精选标准？" onChange={e=>patch({note:e.target.value})}/></label>
 <label>处理状态<Select label="处理状态" options={statuses} value={i.status} onChange={status=>patch({status})}/></label></>}
 </div>
 <Footer close={close} save={remove?'保存修改':'保存内容'} busy={busy} extra={remove&&<button type="button" aria-label="删除内容" className="icon red" onClick={()=>confirm(true)}><Trash2 size={18}/></button>}/>
 </form>
 {extract&&<Modal title="从正文提取摘要" close={()=>showExtract(false)}>
 <div className="scroll stack"><p className="explain">粘贴原文后，在浏览器中根据标题、主题关键词和实验结论选取最多三句。仅将你确认的摘要填入表单。</p>
 <label>正文<textarea value={passage} onChange={e=>write(e.target.value)} maxLength={40000} rows={7} placeholder="粘贴文章或帖子正文…"/></label>
 {snippet&&<div className="tip">{snippet}</div>}</div>
 <footer><div className="spacer"/><button className="btn" type="button" onClick={()=>showExtract(false)}>取消</button><button className="btn primary" type="button" disabled={!snippet} onClick={()=>{patch({summary:snippet});match(i.title+' '+snippet);showExtract(false)}}>{i.summary?'替换摘要':'填入摘要'}</button></footer></Modal>}
 {ask&&<Confirm danger title="删除这条内容？" text="内容、回复草稿及复盘笔记将一起删除。" label="删除" close={()=>confirm(false)} ok={remove!}/>}
 </Modal>
}
export function Batch({m,items,day,topic,save,close,toast,busy}:{items:Item[],day:string,topic:string,save:(items:Item[])=>void}&Common){
 const [raw,set]=useState(''),[src,source]=useState('other'),[t,choose]=useState(topic)
 const rows=raw.split('\n').map(s=>s.trim()).filter(Boolean)
 const valid:Item[]=[]
 let dupe=0,bad=0
 for(const s of rows.slice(0,100)){
  const [title,url='',event='',summary='']=s.split(/\s*[|｜\t]\s*/)
  if(!title||url&&!http(url)){bad++;continue}
  const it=blank(day,now().slice(11,16),src,t||inferTopic(title+' '+summary,m.topics))
  Object.assign(it,{title,url,event,summary})
  if(url){
   const u=new URL(url)
   const host=u.hostname.replace(/^(www\.|mobile\.)/,'')
   if(['x.com','twitter.com'].includes(host)){it.source='x';it.author='@'+u.pathname.split('/')[1]}
   else if(src==='other')it.source=m.sources.find(s=>s.active&&http(s.url)&&new URL(s.url).hostname.replace(/^www\./,'')===host)?.id||src
  }
  if([...valid,...items].some(v=>duplicate(v,it)))dupe++
  else valid.push(it)
 }
 return <Modal title="批量导入候选" close={close}><form onSubmit={e=>{e.preventDefault();if(!valid.length||bad||rows.length>100){toast('请检查内容格式、行数和重复项');return}save(valid)}}>
 <div className="scroll stack"><p className="explain">每行一条，使用竖线或制表符分隔，最多 100 条。仅标题必填，链接可自动识别 X 帖子。</p>
 <div className="two"><label>默认来源<Select label="默认来源" value={src} options={m.sources.filter(s=>s.active).map(s=>[s.id,s.name])} onChange={source}/></label><label>关注主题<Select label="关注主题" value={t} options={[['','按关键词匹配'],...m.topics.filter(t=>t.active).map(t=>[t.id,t.name])]} onChange={choose}/></label></div>
 <label>标题 | 链接 | 事件名称 | 摘要<textarea rows={8} value={raw} placeholder="读懂长程 Agent | https://example.org/agent | 长程任务评测 | 记录实验结果" onChange={e=>set(e.target.value)}/></label>
 <p className="tip">{day} · 可导入 {valid.length} 条 · 跳过重复 {dupe} 条 · 格式错误 {bad} 条{rows.length>100?' · 请分批导入':''}</p>
 {valid.slice(0,6).map((v,n)=><div className="between" key={n}><span className="truncate">{v.title}</span><Tag topic={m.topics.find(t=>t.id===v.topic)}/></div>)}</div>
 <Footer close={close} busy={busy} save="导入候选"/></form></Modal>
}
export function ManagerForm({m,mode,day,id,topic,save,close,toast,busy,src}:{mode:'topic'|'task'|'source',id:string,topic:string,save:(v:Main)=>void,src?:string,day:string}&Common){
 const existing=mode==='topic'?m.topics.find(t=>t.id===id):mode==='task'?m.tasks.find(t=>t.id===id):m.sources.find(t=>t.id===id)
 const [v,set]=useState({id:uid(),name:'',active:true,words:'',color:colors[m.topics.length%colors.length],topics:topic?[topic]:[] as string[],url:'',source:src||'x',topic:topic||m.topics.find(t=>t.active)?.id||'',query:'',slot:'上午',days:'3',sortX:'综合',done:[] as string[],...existing})
 const patch=(updates:Partial<typeof v>)=>set(s=>({...s,...updates}))
 const source=m.sources.find(s=>s.id===v.source)
 const key=mode==='topic'?'topics':mode==='task'?'tasks':'sources'
 const label=mode==='topic'?'关注主题':mode==='task'?'检索任务':'信息源'
 return <Modal title={(id?'编辑':'添加')+label} close={close}><form onSubmit={e=>{
  e.preventDefault()
  if(!v.name.trim()||m[key].some(it=>it.id!==id&&it.name.toLowerCase()===v.name.trim().toLowerCase())){toast('请输入不重复的名称');return}
  if(mode==='source'&&v.id!=='other'&&!http(v.url)){toast('请填写有效的来源网址');return}
  if(mode==='task'&&(!v.topic||!source||!http(searchURL(source,v.query,v,day)))){toast('请选择主题并设置有效的检索条件');return}
  const clean={...v,name:v.name.trim()}
  const obj=Object.fromEntries((mode==='topic'?['id','name','active','words','color']:mode==='task'?['id','name','source','topic','query','slot','active','done','demoDone','days','sortX']:['id','name','url','topics','active']).map(k=>[k,clean[k as keyof typeof v]]))
  save({...m,[key]:id?m[key].map(s=>s.id===id?obj:s):[...m[key],obj]})
 }}><div className="scroll stack">
 <label>名称<input maxLength={45} value={v.name} required onChange={e=>patch({name:e.target.value})} placeholder={mode==='task'?'例如，长程 Agent 论文追踪':mode==='topic'?'例如，多智能体协作':'例如，研究团队博客'}/></label>
 {mode==='topic'?<><label>关键词<textarea placeholder="多个关键词用逗号分隔，用来匹配新内容" value={v.words} onChange={e=>patch({words:e.target.value})}/></label><label>主题色<div className="inline">{colors.map(c=><button type="button" aria-label={c} onClick={()=>patch({color:c})} className="swatch" style={{background:c}} key={c}>{v.color===c&&<Check size={16}/>}</button>)}</div></label></>:mode==='source'?<><label>来源网址<input placeholder="https://example.org/search?q={query}" disabled={['x','other'].includes(id)} value={v.url} onChange={e=>patch({url:e.target.value.trim()})}/></label><small>支持用 {'{query}'} 代入检索词。普通网址使用站内限定搜索。</small>
 <label>关联主题</label><div className="wrapline inline">{m.topics.map(t=><button type="button" className={'btn '+(v.topics.includes(t.id)?'tinted':'')} key={t.id} onClick={()=>patch({topics:v.topics.includes(t.id)?v.topics.filter(a=>a!==t.id):[...v.topics,t.id]})}>{t.name}</button>)}</div></>:<>
 <div className="two"><label>主题<Select value={v.topic} onChange={topic=>patch({topic})} label="主题" options={m.topics.filter(t=>t.active||t.id===v.topic).map(t=>[t.id,t.name])}/></label>
 <label>来源<Select value={v.source} onChange={source=>patch({source})} label="来源" options={m.sources.filter(s=>s.active||s.id===v.source).map(t=>[t.id,t.name])}/></label></div>
 <label>检索表达式<textarea placeholder='例如，from:karpathy (agent OR eval) -filter:replies' value={v.query} onChange={e=>patch({query:e.target.value})}/></label><label>每日检索时段<Select value={v.slot} options={['上午','下午','晚上','不限']} label="时段" onChange={slot=>patch({slot})}/></label>
  {v.source==='x'&&<div className="two"><label>检索时间范围<Select label="检索时间范围" options={[['1','工作日期当天'],['3','近 3 天'],['7','近 7 天'],['0','不限']]} value={v.days} onChange={days=>patch({days})}/></label><label>结果排序<Select label="结果排序" options={['综合','最新']} value={v.sortX} onChange={sortX=>patch({sortX})}/></label></div>}
 <small>手动打开检索，每天单独记录完成情况。{source?.id==='x'?'请在自己的浏览器中登录 X。时间范围以工作日期为准，表达式中的 since 或 until 优先。':''}</small>{source&&http(searchURL(source,v.query,v,day))&&<a className="link" target="_blank" rel="noreferrer" href={searchURL(source,v.query,v,day)}><Search size={15}/>试运行检索</a>}</>}
 {existing&&id!=='other'&&id!=='x'&&<label className="checklabel"><input type="checkbox" checked={v.active} onChange={e=>patch({active:e.target.checked})}/>启用{label}（关闭后保留历史记录）</label>}
 </div><Footer close={close} busy={busy}/></form></Modal>
}

