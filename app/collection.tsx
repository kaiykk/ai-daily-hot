import {Radio,CalendarClock,ChevronRight,RotateCcw} from 'lucide-react'
import {type Main} from './model'
import {Modal,Empty} from './ui'
export type Run={slot:string,day:string,time:string,ok:boolean,missing:number,raw:number,duplicates:number,unmatched:number,qualified:number,added:number,latest:number,attempts:number,sources:Record<string,number>,topics:Record<string,number>,failed:{source:string,error:string}[],version:number,threshold:number}
export const slotName=(id:string)=>id==='initial'?'首次采集':id.endsWith('-am')?'早间采集':'晚间采集'
export const runLabel=(r:Run)=>r.day+' · '+slotName(r.slot)
export function RunCard({runs,show,open}:{runs:Run[],show:()=>void,open:(id:string)=>void}){
 const r=runs[0]
 return <section className="panel runs">
 <button className="panelhead runTitle" onClick={show}><span className="inline"><Radio size={19} className="green"/><h2>自动采集</h2></span><ChevronRight size={17}/></button>
 <div className="runbody">
 <div className="inline when"><CalendarClock size={15}/>每天 08:00 和 20:00 · 香港时间</div>
 {r?<button className="runSummary" onClick={()=>open(r.slot)}>
 <span className="between"><span>{r.day.slice(5)}　{r.time}</span><b className={r.ok?'green':'orange'}>新增 {r.added} 条</b></span>
 <span className="between meter"><i style={{width:Math.min(100,r.added/120*100)+'%'}}/></span>
 <span className="between"><small>{r.ok?'已达到本轮目标':'距 101 条还差 '+r.missing+' 条'}</small><span className="link">查看候选</span></span>
 </button>:<button className="link" onClick={show}>查看采集设置</button>}
 </div></section>
}
export function RunDetails({runs,m,close,open,refresh}:{runs:Run[],m:Main,close:()=>void,open:(id:string)=>void,refresh:()=>void}){
 const source=(id:string)=>m.sources.find(s=>s.id===id)?.name||id
 const topic=(id:string)=>m.topics.find(t=>t.id===id)?.name||'已停用主题'
 const active=m.sources.filter(s=>s.active&&['openai','google','claude','arxiv','hf','github'].includes(s.id))
 return <Modal title="自动采集记录" close={close}>
 <div className="scroll stack">
 <div className="between"><b>每天 08:00 和 20:00</b><button className="link" onClick={refresh}><RotateCcw size={15}/>刷新记录</button></div>
 <p className="tip">按香港时间运行。每轮目标 120 条，去重后新增至少 101 条才算达标。只收入候选池，Top 10 由你确认。X 仍为手动检索。</p>
 <div className="stack smallgap"><b>已启用的采集来源</b><p className="explain">{active.map(s=>s.name).join('、')||'暂无可用来源'}</p>
 <small>每轮读取「信息源与任务」中的启用状态、关联主题和关键词，以及「精选规则」的相关性门槛。优先查找近期更新，必要时查找近 14 天内尚未收录的内容。GitHub 以最近推送日期为准。</small></div>
 {!runs.length&&<Empty text="暂无采集记录"/>}
 {runs.map(r=><section key={r.slot} className="stack runrecord">
 <div className="between"><b>{runLabel(r)} · {r.time}</b><strong className={r.ok?'green':'orange'}>{r.ok?'已达标':'缺 '+r.missing+' 条'}</strong></div>
 <div className="runNums">{[['读取',r.raw],['未通过',r.unmatched],['重复',r.duplicates],['合格',r.qualified],['入池',r.added]].map(([label,val])=><div key={label}><small>{label}</small><b>{val}</b></div>)}</div>
 {r.attempts>1&&<small>本轮共尝试 {r.attempts} 次。前四列为最近一次统计，入池为本轮累计，最近一次新增 {r.latest} 条。</small>}
 <div className="inline wrapline">{Object.entries(r.sources).map(([id,n])=><span className="chip" key={id}>{source(id)} {n}</span>)}</div>
 <small>{Object.entries(r.topics).map(([id,n])=>topic(id)+' '+n).join(' · ')}</small>
 {r.failed.length>0&&<small className="orange">部分请求失败　{[...new Set(r.failed.map(f=>source(f.source)+' '+f.error))].join('，')}</small>}
 <div className="between"><small>规则 V{r.version} · 门槛 {r.threshold}%</small><button className="link" onClick={()=>open(r.slot)}>查看本轮候选</button></div>
 </section>)}
 </div></Modal>
}
