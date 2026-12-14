import {useState} from 'react'
import {History, Plus, Settings2, Link2} from 'lucide-react'
import {type Common} from './forms'
import {type Main, type Item, type Task, today, allowed, isX, http} from './model'
import {Tag, Select, Modal, Logo, TaskRow, Empty} from './ui'
export type Management='task'|'source'|'topic'
export function Manage({m,day,edit,check,start,init,onHistory}:{onHistory:()=>void,m:Main,day:string,edit:(mode:Management,id?:string,topic?:string,source?:string)=>void,check:(t:Task)=>void,start:Management,init:string}){
 const [tab,go]=useState(start),[topic,pick]=useState(init)
 const names={task:'检索任务',source:'信息源',topic:'关注主题'}
 const tasks=m.tasks.filter(t=>!topic||t.topic===topic)
 const sources=m.sources.filter(s=>!topic||s.topics.includes(topic)||m.tasks.some(t=>t.source===s.id&&t.topic===topic))
 return <><div className="pagehead"><h1>信息源与任务</h1><button className="btn primary" onClick={()=>edit(tab,'',topic)}><Plus size={17}/>添加{names[tab]}</button></div>
 <button className="panel collectionSetting" onClick={onHistory}><span><b>自动采集</b>　每天 08:00 和 20:00 · 香港时间</span><span className="link">采集记录</span></button>
 <section className="panel manage"><div className="subtabs">{(['task','source','topic'] as Management[]).map(t=><button key={t} className={t===tab?'active':''} onClick={()=>go(t)}>{names[t]}</button>)}<div className="spacer"/>{tab!=='topic'&&<Select label="筛选主题" value={topic} options={[[ '', '全部主题'],...m.topics.map(t=>[t.id,t.name])]} onChange={pick}/>}</div>
 {tab==='task'?<><p className="hint">以下为手动检索任务。自动采集独立运行，按启用的信息源与主题筛选。X 仅手动检索。</p>{tasks.map(t=><TaskRow key={t.id} t={t} day={day} src={m.sources.find(s=>s.id===t.source)!} topic={m.topics.find(s=>s.id===t.topic)} check={()=>check(t)} open={()=>edit('task',t.id)} edit/>)}{!tasks.length&&<Empty text="当前主题没有检索任务"/>}</>:tab==='source'?<>
 {sources.map(s=><div key={s.id} className="managed"><Logo source={s.id} name={s.name}/><button className="info" onClick={()=>edit('source',s.id)}><b>{s.name}{!s.active?' · 已暂停':''}</b><div className="inline wrapline">{m.topics.filter(t=>s.topics.includes(t.id)).map(t=><Tag key={t.id} topic={t}/>)}{s.topics.length===0&&<small>未指定主题</small>}</div></button>
 {http(s.url)&&<a href={s.url.replace('{query}','')} title="打开信息源" target="_blank" rel="noreferrer" className="icon"><Link2 size={17}/></a>}
 <button className="icon" title="编辑信息源" onClick={()=>edit('source',s.id)}><Settings2 size={17}/></button>
 {s.active&&<button className="btn" onClick={()=>edit('task','',topic||s.topics[0],s.id)}><Plus size={16}/>任务</button>}</div>)}
 {!sources.length&&<Empty text="当前主题没有关联信息源"/>}</>:m.topics.map(t=><div className="managed" key={t.id}><i className="dot" style={{background:t.color}}/><button className="info" onClick={()=>edit('topic',t.id)}><b>{t.name}{!t.active?' · 已暂停':''}</b><small>{t.words||'未设置关键词'}</small></button><button className="btn" onClick={()=>edit('topic',t.id)}>编辑</button></div>)}
 </section></>
}
export function RulesPage({m,save,busy,toast,items}:{save:(m:Main)=>void,items:Item[]}&Omit<Common,'close'>){
 const cur=m.rules[0]
 const [r,set]=useState(cur),[history,show]=useState(false)
 const approved=items.filter(i=>allowed(i,{...m,rules:[r]}))
 const rated=items.filter(i=>i.rating>=0&&i.star&&!isX(i))
 const count=rated.filter(i=>i.rating>1).length
 return <><div className="pagehead"><h1>精选规则</h1><button className="btn" onClick={()=>show(true)}><History size={16}/>版本记录 · V{cur.version}</button></div>
 <div className="ruleLayout">
 <form className="panel padded stack" onSubmit={e=>{e.preventDefault();if(!r.standard.trim()||!r.reply.trim()||!r.metric.trim()){toast('请填写完整的精选标准');return}const next={...r,date:today(),version:cur.version+1};save({...m,rules:[next,...m.rules]});set(next)}}>
 <h2>相关性与排序</h2>
 <div className="between">最低相关性<b className="green">{r.min}%</b></div><input type="range" aria-label="最低相关性" value={r.min} min={1} max={100} onChange={e=>set({...r,min:+e.target.value})}/>
 <small>只有启用主题内达到门槛的内容才能新加入精选。已保存的历史精选会保留。</small>
 <div className="between">同等相关性时的排序</div><div className="between green"><b>重要性 {r.weight}%</b><b>热度 {100-r.weight}%</b></div>
 <input type="range" min="0" max="100" value={r.weight} aria-label="重要性权重" onChange={e=>set({...r,weight:+e.target.value})}/>
 {(['standard','reply','metric'] as const).map((key,n)=><label key={key}>{['精选标准','有效回复标准','复盘与评测规则'][n]}<textarea rows={3} value={r[key]} required onChange={e=>set({...r,[key]:e.target.value})}/></label>)}
 <div className="inline"><button type="button" className="btn" onClick={()=>set(cur)}>撤销修改</button><button className="btn primary" disabled={busy||JSON.stringify(cur)===JSON.stringify(r)}>保存新版本</button></div>
 </form>
 <div className="stack"><section className="panel padded stack"><h2>规则预览</h2><div className="bignum">{approved.length}<small> / {items.length} 条通过</small></div><p className="explain">基于全部候选内容试算，已忽略和未匹配主题的内容不参与排序。</p></section>
 <section className="panel padded stack"><h2>Top 10 复盘</h2><div className="bignum">{rated.length?Math.round(count*100/rated.length)+'%':'—'}</div><p className="explain">已评测 {rated.length} 条，其中 {count} 条达到 2 分或以上。可在内容详情的「学习复盘」中标注。</p></section></div>
 </div>
 {history&&<Modal title="规则版本记录" close={()=>show(false)}><div className="scroll stack">{m.rules.map(v=><div className="version" key={v.version}><div className="between"><b>V{v.version} · {v.date}</b><button className="btn" onClick={()=>{set(v);show(false);toast('已载入，可编辑后保存为新版本')}}>载入</button></div><small>门槛 {v.min}% · 重要性 {v.weight}% · 热度 {100-v.weight}%</small><p>{v.standard}</p><p>{v.reply}</p><p>{v.metric}</p></div>)}</div></Modal>}</>
}
export function Compare({list,m,close,merge}:{list:Item[],m:Main,close:()=>void,merge:()=>void}){
 const fields=['来源','收录日期','主题','相关性','重要性','热度','处理状态','标签','摘要','价值判断','回复计划','复盘记录']
 return <Modal wide title="内容对比" close={close}><div className="scroll"><div className="compare" style={{gridTemplateColumns:'90px repeat('+list.length+', minmax(210px,1fr))'}}><b>内容</b>{list.map(i=><strong key={i.id}>{i.title}</strong>)}{fields.map((label,n)=><div style={{display:'contents'}} key={label}><small>{label}</small>{list.map(i=><span key={i.id}>{[m.sources.find(s=>s.id===i.source)?.name+' '+i.author,i.date,m.topics.find(t=>t.id===i.topic)?.name,i.rel+'%',allowed(i,m)?i.importance+'/5':'范围外',allowed(i,m)?i.heat+'/5':'范围外',i.status,i.tags,i.summary,i.insight,i.angle||i.draft,i.note][n]||'—'}</span>)}</div>)}</div></div><footer>{list.length===2&&!list.some(isX)&&<button className="btn" onClick={merge}>合并同一事件</button>}<div className="spacer"/><button className="btn primary" onClick={close}>完成</button></footer></Modal>
}
export function Journal({date,m,save,busy}:{date:string,m:Main,save:(m:Main)=>void,busy:boolean}){
 const [draft,set]=useState(m.reviews[date]||'')
 return <section className="panel padded stack"><h2>{date} · 每日复盘</h2><textarea rows={4} value={draft} onChange={e=>set(e.target.value)} placeholder="今天最值得记住的是什么？有没有漏掉重要内容？明天要跟进什么？"/><div className="between"><small>切换顶部日期可回看当天的复盘。</small><button className="btn primary" disabled={busy||draft===(m.reviews[date]||'')} onClick={()=>save({...m,reviews:{...m.reviews,[date]:draft}})}>保存复盘</button></div></section>
}

