import {useEffect,useRef,useState,type ReactNode} from "react"
import {X,Check,ChevronDown,Bookmark,Ellipsis,Search,Inbox,Plus,CalendarDays,ChevronLeft,ChevronRight,Flame} from "lucide-react"
import {type Main,type Item,type Topic,type Source,type Task,isX,allowed,formatDate,offset,today,http,searchURL} from "./model"
export function XLogo({size=19}:{size?:number}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 2H22l-7.3 8.4L23.3 22h-6.8l-5.3-7.1-6.3 7.1H1.7l7.9-9L1.3 2h7l4.8 6.4L18.9 2ZM17.6 20h2L7.2 3.9H5.1Z"/></svg>
}
export function Logo({source,name='',small=false}:{source:string,name?:string,small?:boolean}){
 const logos:Record<string,ReactNode>={
  x:<XLogo size={small?15:21}/>,
  openai:<svg viewBox="-17 -17 34 34"><g fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">{[0,60,120,180,240,300].map(a=><path key={a} transform={'rotate('+a+')'} d="M-4.25 2.45V-6.9L3-11.08A7.25 7.25 0 0 1 13.6 -2.9"/>)}</g></svg>,
  claude:<svg viewBox="0 0 32 32">{[0,32,57,89,121,154,179,214,238,268,300,329].map((a,i)=><path fill="currentColor" transform={'rotate('+a+' 16 16)'} key={i} d={'M14.2 17 L'+(i%2?13.3:15)+' '+(i%3===0?1:2)+' l'+(i%2?3.3:2.9)+' -.3 L17.3 17Z'}/>)}</svg>,
  github:<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.1a11 11 0 0 0-3.48 21.43c.55.1.75-.24.75-.53v-2.05c-3.07.67-3.71-1.3-3.71-1.3-.5-1.28-1.23-1.62-1.23-1.62-1-.69.08-.67.08-.67 1.1.08 1.68 1.13 1.68 1.13.98 1.7 2.58 1.21 3.21.92.1-.71.39-1.21.7-1.49-2.45-.28-5.03-1.22-5.03-5.46 0-1.2.43-2.19 1.13-2.96-.11-.28-.49-1.4.11-2.93 0 0 .93-.3 3.04 1.13A10.6 10.6 0 0 1 12 6.33c.94 0 1.88.13 2.76.37 2.11-1.43 3.04-1.13 3.04-1.13.6 1.53.22 2.65.11 2.93.71.77 1.13 1.76 1.13 2.96 0 4.25-2.58 5.18-5.05 5.45.4.34.75 1.01.75 2.05V22c0 .29.2.64.76.53A11 11 0 0 0 12 1.1Z"/></svg>,
  google:<svg viewBox="0 0 32 32"><defs><linearGradient id="gm" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#ce80dd"/><stop offset=".53" stopColor="#5c78ed"/><stop offset=".98" stopColor="#43caef"/></linearGradient></defs><path fill="url(#gm)" d="M16 0Q18 14 32 16Q18 18 16 32Q14 18 0 16Q14 14 16 0Z"/></svg>,
  arxiv:<span>χ</span>,hf:<span>🤗</span>
 }
 return <span className={'logo '+source+(small?' small':'')}>{logos[source]||name.slice(0,1).toUpperCase()||'·'}</span>
}
export function Tag({topic}:{topic?:Topic}){
 return <span className="tag" style={{color:topic?.color,background:topic?.color+'16'}}>{topic?.name||'未分类'}</span>
}
export function Modal({title,children,close,wide=false,narrow=false}:{title:string,children:ReactNode,close:()=>void,wide?:boolean,narrow?:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const dlg=ref.current!;dlg.showModal();return ()=>dlg.close()},[])
 return <dialog ref={ref} className={wide?'wide':narrow?'narrow':''} aria-label={title} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
 <div className="frame"><div className="dialogtitle"><h2>{title}</h2><button type="button" aria-label="关闭" className="icon" onClick={close}><X size={20}/></button></div>{children}</div>
 </dialog>
}
export function Select({value,onChange,options,label,cls=''}:{value:string,onChange:(x:string)=>void,options:(string|string[])[],label:string,cls?:string}){
 return <span className={'select '+cls}><select value={value} aria-label={label} onChange={e=>onChange(e.target.value)}>{options.map(opt=>Array.isArray(opt)?<option key={opt[0]} value={opt[0]}>{opt[1]}</option>:<option key={opt} value={opt}>{opt}</option>)}</select><ChevronDown size={15}/></span>
}
export function DatePicker({day,change,marked}:{day:string,change:(s:string)=>void,marked:Set<string>}){
 const [month,setMonth]=useState('')
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
  if(!month)return
  function dismiss(e:PointerEvent){if(!ref.current?.contains(e.target as Node))setMonth('')}
  function key(e:KeyboardEvent){if(e.key==='Escape')setMonth('')}
  document.addEventListener('pointerdown',dismiss)
  document.addEventListener('keydown',key)
  return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',key)}
 },[month])
 function select(date:string){setMonth('');change(date)}
 const [y,m]=(month||day).split('-').map(Number)
 function shift(n:number){setMonth(new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7))}
 const first=month+'-01', start=month?offset(first,-(new Date(first).getUTCDay()+6)%7):''
 return <div className="date" ref={ref}>
 <button className="icon prev" aria-label="前一天" onClick={()=>select(offset(day,-1))}><ChevronLeft size={17}/></button>
 <button className="dateLabel" aria-expanded={!!month} onClick={()=>setMonth(month?'':day.slice(0,7))}><CalendarDays size={17}/>{formatDate(day)}<span>星期{'日一二三四五六'[new Date(day).getUTCDay()]}</span></button>
 <button className="icon" aria-label="后一天" onClick={()=>select(offset(day,1))}><ChevronRight size={17}/></button>
 {day!==today()&&<button className="link today" onClick={()=>select(today())}>今天</button>}
 {month&&<div className="calendar"><div className="between">
 <button className="icon" aria-label="上个月" onClick={()=>shift(-1)}><ChevronLeft size={17}/></button><b>{y} 年 {m} 月</b>
 <button className="icon" aria-label="下个月" onClick={()=>shift(1)}><ChevronRight size={17}/></button></div>
 <div className="days">{Array.from('一二三四五六日').map(w=><small key={w}>{w}</small>)}{Array.from({length:42},(_,k)=>{
  const v=offset(start,k)
  return <button key={v} aria-label={v} className={(v===day?'picked':v.slice(0,7)!==month?'faded':'')+(marked.has(v)?' marked':'')} onClick={()=>select(v)}>{Number(v.slice(-2))}</button>
 })}</div><div className="between"><small>圆点表示有收录或复盘</small><button className="link" onClick={()=>select(today())}>回到今天</button></div></div>}
 </div>
}
export function Empty({text,action,click}:{text:string,action?:string,click?:()=>void}){
 return <div className="empty"><Inbox size={30} strokeWidth={1.5}/><span>{text}</span>{action&&<button className="btn" onClick={click}><Plus size={16}/>{action}</button>}</div>
}
export function Row({i,m,open,star,detail=false,select,checked,rank}:{i:Item,m:Main,open:()=>void,star:()=>void,detail?:boolean,select?:()=>void,checked?:boolean,rank?:number}){
 const source=m.sources.find(s=>s.id===i.source)
 const topic=m.topics.find(t=>t.id===i.topic)
 const name=source?.name||'其他'
 const ok=allowed(i,m)
 const label=isX(i)?'X 精选':'Top 10'
 return <div className={'row'+(checked?' selected':'')+(detail?' full':'')}>
 {select&&<input type="checkbox" title="加入对比" aria-label={'对比 '+i.title} checked={checked} onChange={select}/>}
 {rank&&<b className="rank">{rank}</b>}
 <button className="rowbody" onClick={open}>
 <Logo source={i.source} name={name}/>
 <div className="rowmain"><div className="rowtitle">{i.title}</div>
 <div className="meta"><span>{isX(i)?(i.author||'X'):name}</span><i>·</i><span>{detail?i.date+' ':''}{i.time}</span><Tag topic={topic}/>{detail&&<><span className={i.status==='待跟进'?'orange':''}>{i.status}</span>{isX(i)&&i.reply!=='暂无计划'&&<span>{i.reply}</span>}{i.hot&&<Flame size={15} className="orange"/>}{i.sample&&<span>示例</span>}</>}</div>
 {detail&&i.batch&&<small className="metadata">自动采集 · {i.kind} · {i.published}</small>}
 {detail&&(i.summary||i.insight)&&<div className="brief">{i.summary&&<div className="briefline"><b className="brieflabel">一句话</b><span>{i.summary}</span></div>}{i.insight&&<div className="briefline"><b className="brieflabel">推荐理由</b><span>{i.insight}</span></div>}</div>}
 </div>
 <span className={'rel '+(!ok?'out':i.rel<85?'mid':'')} title={ok?'个人相关性 '+i.rel+' / 100':'未通过关注范围、相关性或状态筛选'}><span className="signal"><i/><i/><i/></span>{i.rel}%</span>
 </button>
 <button className={'icon star'+(i.star?' saved':'')} aria-label={(i.star?'移出':'加入')+label} title={(i.star?'移出':'加入')+label} onClick={star}><Bookmark size={19} fill={i.star?'currentColor':'none'}/></button>
 </div>
}
export function TaskRow({t,src,day,check,open,edit=false,topic}:{t:Task,src:Source,day:string,check:()=>void,open:()=>void,edit?:boolean,topic?:Topic}){
 const done=t.done.includes(day)
 return <div className={'taskRow'+(done?' checked':'')}>
 <button onClick={check} className="check" aria-label={(done?'撤销完成 ':'标记完成 ')+t.name}>{done&&<Check size={13} strokeWidth={3}/>}</button>
 <button className="taskTitle" onClick={open}><span>{t.name}</span>{edit&&<small>{topic?.name} · {src.name} · {t.slot} · {t.active?'已启用':'已暂停'}<br/>{t.query||src.url}</small>}</button>
 {edit&&<button className="icon" aria-label="编辑任务" onClick={open}><Ellipsis size={18}/></button>}
 {http(searchURL(src,t.query,t,day))&&<a className={edit?'btn':'run'} title={'检索 · '+src.name} aria-label={'检索 '+t.name} target="_blank" rel="noreferrer" href={searchURL(src,t.query,t,day)}><Search size={edit?16:15}/>{edit?'开始检索':''}</a>}
 </div>
}
export function Avatar({name}:{name:string}){
 const tobi=name==='@tobi',ak=name==='@karpathy'
 if(!tobi&&!ak)return <span className="portrait">{name.replace('@','').slice(0,2).toUpperCase()||'X'}</span>
 return <svg className="portrait" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill={tobi?'#c7dcca':'#d9e4ee'}/><path d="M3 42Q5 30 14 29L25 28Q35 30 37 42Z" fill={tobi?'#555644':'#2a3f59'}/><path d="M15 24V31Q20 36 25 30V23" fill="#cb8662"/><path d="M10 15Q10 5 20 6Q30 5 30 15V20Q29 28 21 30Q13 29 11 21Z" fill="#ebb18a"/><path d={tobi?'M10 19Q6 7 15 6Q23 2 30 9L31 20L27 13H13Z':'M10 20Q3 7 14 6Q22 1 28 7Q33 9 30 19L28 17L27 11Q21 14 13 12Z'} fill={tobi?'#ac7449':'#432d24'}/><path d="M12 21Q21 30 29 20Q29 30 21 31Q13 30 12 21" fill={tobi?'#a86541':'#734637'}/><circle cx="16" cy="18" r="1"/><circle cx="25" cy="18" r="1"/><path d="M18 25q3 2 5-1" fill="none" stroke="#fff"/>{tobi&&<path d="M10 17h20M12 17q3 9 7 0M22 17q4 9 7 0M8 12q-1-9 12-9t12 10H6" fill="#333"/>}</svg>
}

