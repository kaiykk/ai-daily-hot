export type Topic={id:string,name:string,color:string,words:string,active:boolean}
export type Source={id:string,name:string,url:string,topics:string[],active:boolean}
export type Task={id:string,name:string,source:string,topic:string,query:string,slot:string,active:boolean,done:string[],demoDone?:string,days?:string,sortX?:string}
export type Rules={min:number,weight:number,standard:string,reply:string,metric:string,version:number,date:string}
export type Main={topics:Topic[],sources:Source[],tasks:Task[],rules:Rules[],demo:string,reviews:Record<string,string>}
export const statuses=['待筛选','已读','待跟进','已完成','已忽略']
export const replyStates=['暂无计划','待构思','草稿中','待发送','已回复','已放弃']
export const colors=['#239a7c','#5287dd','#936cd5','#ea9650','#e36c77','#47a1b3','#a19639','#74869a']
export const uid=()=>crypto.randomUUID()
export type Item={batch?:string,published?:string,kind?:string,matched?:string[],id:string,date:string,time:string,title:string,source:string,topic:string,url:string,author:string,summary:string,insight:string,tags:string,rel:number,importance:number,heat:number,status:string,star:boolean,hot:boolean,angle:string,draft:string,reply:string,note:string,rating:number,links:string[],sample:boolean,event:string}
export type Workspace={main:Main,items:Item[]}
export function blank(date:string,time:string,source:string,topic:string):Item{
  return {id:uid(),date,time,title:'',source,topic,url:'',author:'',summary:'',insight:'',tags:'',rel:80,importance:3,heat:3,status:statuses[0],star:false,hot:false,angle:'',draft:'',reply:replyStates[0],note:'',rating:-1,links:[],sample:false,event:''}
}
export const now=()=>new Date(Date.now()+8*3600000).toISOString()
export const today=()=>now().slice(0,10)
export function offset(date:string,n:number){return new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)}
export function formatDate(d:string){
  const [y,m,n]=d.split('-')
  return y+'年'+Number(m)+'月'+Number(n)+'日'
}
export function http(raw:string){
  try{return /^https?:$/.test(new URL(raw).protocol)}catch{return false}
}
export function urlKey(raw:string){
  if(!http(raw))return ''
  const url=new URL(raw)
  const host=url.hostname.toLowerCase().replace(/^(www\.|mobile\.)/,'')
  const match=url.pathname.match(/\/status\/(\d+)/)
  if(['x.com','twitter.com'].includes(host)&&match)return 'x/'+match[1]
  for(const key of [...url.searchParams.keys()])if(/^(utm_|fbclid|gclid|ref$|spm$)/i.test(key))url.searchParams.delete(key)
  url.searchParams.sort()
  return host+url.pathname.replace(/\/+$/,'')+url.search
}
export const isX=(i:Item)=>i.source==='x'
export const inPlan=(i:Item)=>isX(i)&&replyStates.slice(1,4).includes(i.reply)
const norm=(s:string)=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'')
export const duplicate=(a:Item,b:Item)=>{
 if(a.id===b.id)return false
 const urls=[a.url,...a.links].map(urlKey).filter(Boolean)
 if(urls.length && [b.url,...b.links].some(s=>urls.includes(urlKey(s)))) return true
 if(isX(a)!==isX(b)) return false
 return !!(norm(a.event)&&norm(a.event)===norm(b.event)||norm(a.title)&&norm(a.title)===norm(b.title))
}
export const allowed=(i:Item,m:Main)=>m.topics.some(t=>t.active&&t.id===i.topic)&&i.rel>=m.rules[0].min&&i.status!=='已忽略'
export function priority(a:Item,b:Item,m:Main,sort='相关性优先'){
 const eligible=Number(allowed(b,m))-Number(allowed(a,m))
 const recent=(b.date+b.time).localeCompare(a.date+a.time)
 if(sort==='最新录入')return recent
 if(eligible)return eligible
 if(!allowed(a,m))return b.rel-a.rel||recent
 const w=m.rules[0].weight
 return (sort==='热度优先'?b.heat-a.heat:sort==='重要性优先'?b.importance-a.importance:0)||b.rel-a.rel||(b.importance-a.importance)*w+(b.heat-a.heat)*(100-w)||recent
}
export function inferTopic(text:string,topics:Topic[]){
 return topics.filter(t=>t.active).map(t=>({id:t.id,hits:[t.name,...t.words.split(/[,，、\n]/)].filter(w=>w.trim()&&text.toLowerCase().includes(w.trim().toLowerCase())).length})).filter(t=>t.hits>0).sort((a,b)=>b.hits-a.hits)[0]?.id||''
}
export const searchURL=(s:Source,q:string,prefs?:Pick<Task,'days'|'sortX'>,day=today())=>{
 if(s.id==='x'&&prefs?.days&&Number(prefs.days)>0&&!/(?:since|until):/i.test(q))q=q+' since:'+offset(day,1-Number(prefs.days))+' until:'+offset(day,1)

 if(!q.trim())return s.url
 const query=encodeURIComponent(q.trim())
 if(s.id==='x')return 'https://x.com/search?q='+query+'&src=typed_query'+(prefs?.sortX==='最新'?'&f=live':'')
 if(s.id==='github')return 'https://github.com/search?q='+query+'&type=repositories'
 if(s.id==='arxiv')return 'https://arxiv.org/search/?query='+query+'&searchtype=all'
 if(s.url.includes('{query}'))return s.url.replace('{query}',query)
 return 'https://www.google.com/search?q='+encodeURIComponent((http(s.url)?'site:'+new URL(s.url).hostname+' ':'')+q)
}
export const ruleDefaults=(date:string):Rules=>({version:1,date,min:70,weight:70,
 standard:'优先一手资料、可复现的实验和真实落地经验。重点看 Agent 的长程执行、记忆、评测与开发效率。同一事件保留信息最完整的原文，补充其他来源。',reply:'先点出原帖一个具体观点，再补充实验、反例或自己的应用场景。结尾提出一个作者可以直接回答的问题。',metric:'复盘时为每条内容标注 0–3 分。0 无关，1 已知，2 带来新认识，3 能推动实践。检查 Top 10 中有多少内容达到 2 分，以及漏选了什么。'})
export function initial(date:string, demo=true):Workspace{
 const topics:Topic[]=[
  ['agent','AI Agent','Agent,长程任务,多智能体,Harness,Memory,上下文工程'],
  ['coding','AI 编程','Codex,Claude Code,Cursor,编程,代码生成'],
  ['model','大模型','LLM,推理,模型,Gemini,Qwen,RL'],
  ['open','开源项目','开源,GitHub,框架,LangGraph'],
  ['product','AI 产品','产品,应用,商业化,落地']
 ].map(([id,name,words],i)=>({id,name,words,color:colors[i],active:true}))
 const sources:Source[]=[
 ['openai','OpenAI','https://openai.com/news/','agent,coding,model,product'],
 ['claude','Anthropic','https://www.anthropic.com/engineering','agent,coding,model,product'],
 ['x','X','https://x.com/','agent,coding,model,open,product'],
 ['github','GitHub','https://github.com/trending','open,coding,agent'],
 ['google','Google DeepMind','https://deepmind.google/blog/','model,product,agent'],
 ['hf','Hugging Face','https://huggingface.co/blog','open,model,agent'],
 ['arxiv','arXiv','https://arxiv.org/','model,agent'],
 ['other','其他','','']
 ].map(([id,name,url,t])=>({id,name,url,topics:t.split(',').filter(Boolean),active:true}))
 const tasks:Task[]=[
 ['重点博主动态','x','agent','(from:karpathy OR from:simonw OR from:tobi) (agent OR context OR coding) -filter:replies','上午'],
 ['Agent 研究进展','arxiv','agent','"long-horizon" AND "agent"','上午'],
 ['AI 编程精品帖','x','coding','("coding agent" OR "Claude Code" OR Codex) min_faves:50 -filter:replies','下午'],
 ['开源项目追踪','github','open','agent language:python stars:>500 sort:updated-desc','下午']
 ].map(([name,source,topic,query,slot],n)=>({name,source,topic,query,slot,id:'t'+n,days:'3',sortX:n===0?'最新':'综合',active:true,done:demo&&n<2?[date]:[],demoDone:demo&&n<2?date:''}))
 const main={topics,sources,tasks,rules:[ruleDefaults(date)],demo:demo?date:"",reviews:{}}
 const items:Item[]=[]
 if(!demo)return {main,items}
 function add(title:string,source:string,topic:string,url:string,summary:string,insight:string,props:Partial<Item>={}){
  const i=items.length
  const minutes=10*60+38-8*i
  items.push({...blank(date,String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'),source,topic),id:'demo'+i,title,url,summary,insight,sample:true,rel:98-2*i,importance:5-i%3,heat:5-i%4,...props})
 }
 add('OpenAI 分享 Codex 的 Harness 工程实践','openai','coding','https://openai.com/index/harness-engineering/','团队把仓库知识、自动化测试和反馈机制放进开发流程，让编码 Agent 能够持续验证自己的修改。','适合对照自己的任务编排流程，检查失败后是否有明确、可执行的修复反馈。',{star:true,hot:true,status:'待跟进',tags:'Codex, Harness',rating:3,note:'先选一个真实缺陷，记录从复现到测试通过需要几次人工介入。'})
 add('Anthropic：如何为 AI Agent 设计高效的上下文','claude','agent','https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents','梳理长任务里工具输出、记忆、上下文压缩和子任务隔离的取舍。','把成功率和累计输入 Token 放在一起比较，检查压缩是否丢失关键信息。',{tags:'上下文工程, Memory',hot:true})
 add('Karpathy 的 autoresearch：让 Agent 自主迭代实验','x','agent','https://x.com/karpathy/status/2030371219518931079','把实验目标、可编辑范围和验证方式写清楚，交给 Agent 反复试验。','可以把类似方法迁移到工具调用轨迹评测。',{author:'@karpathy',reply:'草稿中',angle:'如何避免反复实验对验证集过拟合？',draft:'How do you check that repeated improvements on the same validation set transfer to held-out tasks? I’d be curious to compare the two curves.',star:true,status:'待跟进',tags:'自进化, 评测'})
 add('LangGraph：构建可中断和恢复的多智能体工作流','github','open','https://github.com/langchain-ai/langgraph','用图组织任务节点，保存中间状态并支持人为干预。','可用来验证重试时是否会重复执行已成功的操作。',{tags:'Workflow, Multi-Agent',star:true,status:'已读'})
 add('Gemini 3 Deep Think 探索并行推理路径','google','model','https://blog.google/products-and-platforms/products/gemini/gemini-3-deep-think/','模型在回答问题前并行探索多种假设，适用于复杂推理问题。','比较多路径推理与单路采样的延迟和正确率。',{hot:true})
 add('Hugging Face 发布轻量级代码智能体框架 smolagents','hf','open','https://huggingface.co/blog/smolagents','在 Agent 执行循环里，使用代码组织多步工具调用。','值得测量函数调用与代码执行在同一任务下的差异。',{star:true,status:'待跟进',tags:'Code Agent'})
 add('Tobi Lütke 谈上下文工程的核心问题','x','agent','https://x.com/tobi/status/1935533422589399127','如何在每一步给模型提供正好需要的信息？','用上下文消融实验给出一个具体案例。',{author:'@tobi',star:true,angle:'用长程任务举例，讨论保留哪些信息',reply:'待构思',status:'已读'})
 add('构建可靠的长程 Agent：如何交接工作进度','claude','agent','https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents','跨会话的代码任务需要留下明确的进度和验证记录。','尝试让下一次会话只依据进度文件接手。',{star:true,status:'已读',hot:true})
 add('从自然语言描述到原型，如何理解 Vibe Coding','x','coding','https://x.com/karpathy/status/1886192184808149383','自然语言驱动的快速编程方式降低了原型开发门槛。','记录原型交付前仍需人工验证的环节。',{author:'@karpathy',star:true,status:'已完成'})
 add('ReAct：交替执行推理和行动','arxiv','agent','https://arxiv.org/abs/2210.03629','将推理和环境交互串联起来，采用工具反馈调整下一步行动。','建立工具型智能体的实验基线。',{star:true,status:'已完成',rating:2})
 add('OpenAI Agents SDK 的工具与任务交接','github','open','https://github.com/openai/openai-agents-python','通过代码定义工具、交接条件和跟踪信息。','关注交接前后共享哪些上下文。')
 add('Karpathy 谈如何组织模型可用的上下文','x','agent','https://x.com/karpathy/status/1937902205765607626','上下文工程覆盖了比编写提示词更广的设计问题。','整理长任务中必需的状态与可以重建的信息。',{author:'@karpathy',star:true,angle:'对比按需检索和预加载的成本',reply:'待构思',status:'待跟进'})
 add('从零开始实现 GPT 训练流程','github','model','https://github.com/karpathy/nanoGPT','阅读精简的模型训练代码。','用于回顾数据加载与训练循环。',{star:true,status:'已读'})
 add('SWE-bench 如何评测真实代码仓库中的问题','arxiv','coding','https://arxiv.org/abs/2310.06770','从真实仓库问题构建软件工程任务。','借鉴独立重跑和回归测试流程。')
 add('面向实际需求搭建 Agent 的基础模式','claude','product','https://www.anthropic.com/engineering/building-effective-agents','梳理工作流和自主智能体的常用模式。','先评估单次调用能否满足任务需求。')
 add('Transformers 模型推理与训练工具集','github','model','https://github.com/huggingface/transformers','了解模型使用接口。','保留为查阅入口。',{rel:62,status:'已忽略'})
 return {main,items}
}

// A short, editable extract of text pasted by the reader. Never send the passage to a provider.
export function excerpt(text:string,focus:string) {
 const raw=text.replace(/\r/g,'').trim().slice(0,40000)
 const sentences=Array.from(new Set(raw.split(/(?<=[。！？!?])\s*|(?<=\.)\s+|\n+/).map(s=>s.trim()).filter(Boolean)))
 const terms=Array.from(new Set(focus.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(s=>s.length>1)))
 const score=(s:string,n:number)=>{
  const lower=s.toLowerCase()
  return Math.min(4,terms.filter(t=>lower.includes(t)).length)*2
    +(/\d+(?:\.\d+)?%|结果|实验|提升|降低|发现|结论|results?|improv|compar|showed|found/i.test(s)?2:0)
    +(n===0?1.25:0)+(s.length>14&&s.length<220?1.5:0)-(s.length<8?2:0)
 }
 const chosen=sentences.map((s,n)=>({s,n,weight:score(s,n)})).sort((a,b)=>b.weight-a.weight).slice(0,3).sort((a,b)=>a.n-b.n).map(o=>o.s).join(' ')
 return chosen.length>480?chosen.slice(0,477)+'…':chosen
}
