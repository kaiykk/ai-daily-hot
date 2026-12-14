export const target=120
export const minimum=101
const trusted={
 arxiv:/^arxiv\.org\/abs\/\d{4}\.\d+(?:v\d+)?$/i,
 hf:/^huggingface\.co\/[\w.-]+\/[\w.-]+$/i,
 github:/^github\.com\/[\w.-]+\/[\w.-]+$/i,
 openai:/^openai\.com\/(?:index|research|news|blog)\/[\w-]+\/?$/i,
 google:/^deepmind\.google\/(?:blog|research)\/[\w-]+\/?$/i,
 claude:/^anthropic\.com\/(?:research|engineering)\/[\w-]+\/?$/i
}
export function linkKey(raw){
 try{
  const u=new URL(raw)
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return ''
  const key=u.host.toLowerCase().replace(/^www\./,'')+u.pathname.replace(/\/+$/,'').toLowerCase()
  const paper=key.match(/^(?:arxiv\.org\/(?:pdf|abs)|huggingface\.co\/papers)\/(\d{4}\.\d+)(?:v\d+)?(?:\.pdf)?$/)
  return paper?'paper:'+paper[1]:key
 }catch{return ''}
}
export const eventKey=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
function keyTitle(title){
 const tokens=title.toLowerCase().normalize('NFKC').match(/[a-z0-9]+|[\u3400-\u9fff]/g)||[]
 return new Set(tokens.filter(x=>!/^(the|a|an|of|for|with|to|and|in|on|from|by|using|new)$/.test(x)))
}
function near(a,b){
 const n=a.size,m=b.size
 if(n<6||m<6||Math.min(n,m)/Math.max(n,m)<.8)return false
 let shared=0
 for(const t of a)if(b.has(t))shared++
 return shared/Math.max(n,m)>=.86
}
export function slotFor(iso,initial=false){
 const local=new Date(Date.parse(iso)+8*3600000).toISOString()
 const day=local.slice(0,10), time=local.slice(11,16)
 const slot=initial?'initial':new Date(Date.parse(iso)).toISOString().slice(0,10)+(local.slice(11,13)>='08'&&local.slice(11,13)<'20'?'-am':'-pm')
 return {day,time,slot}
}
const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[‐‑–—_/-]/g,' ').replace(/\s+/g,' ').trim()
const aliases={
 'ai agent':['ai agents','agentic','autonomous agents','agent harness','tool use','tool calling','agent memory','agent skills','multi agent','agent evaluation'],
 'agent':['agents','agentic'],
 '多智能体':['multi agent','multiagent'],
 '上下文工程':['context engineering','context management'],
 '长程任务':['long horizon','long running agents'],
 'ai 编程':['coding agents','coding agent','ai coding','software engineering agents','code agents','code generation','agentic coding','swe bench','developer tools'],
 '代码生成':['code generation','code synthesis','program repair'],
 '大模型':['large language model','language models','llms','vlm','multimodal language','foundation models','language model','deepseek','gpt','llama','text generation'],
 'llm':['llms','large language models','language model'],
 '推理':['reasoning','inference'],
 'rl':['reinforcement learning','rlhf','grpo','rlvr'],
 '开源项目':['open source','open weight','open weights','sdk','framework','library','agent framework','mcp server','agents sdk','toolkit','cli'],
 '框架':['framework','library','sdk'],
 'ai 产品':['ai product','chatgpt','ai assistant','copilot','ai assistant','workspace agent','ai workspace','ai tools'],
 '应用':['use cases','deployment','deployed','production','app','apps','application'],
 '商业化':['pricing','enterprise','business','subscription']
}
const machine=/\b(?:gpt\d*|ai|artificial intelligence|agents?|agentic|mcp|copilot|llm\w*|vlms?|language models?|foundation models?|anthropic|openai|chatgpt|codex|claude|gemini|qwen\w*|deepseek|machine learning|transformers?|generative|rag|langchain|langgraph|multimodal|text generation)\b|大模型|智能体|多模态|生成式/i
const lowSignal=/\b(?:forex|proxy list|crypto trading|token airdrop|free proxies|casino|free gift|bypass captcha|jailbreaks?|exploit kits?|phishing|pentest|keygen|malware|red teaming|credential theft)\b/i
const ambiguous=new Set(['memory','harness','rl','github','ai','编程','代码生成','推理','应用','模型','产品','框架','app','apps','library','sdk','cli','application'])
function phrases(topic){
 const base=Array.from(new Set([topic.name,...topic.words.split(/[,，、\n]/)].map(normalize).filter(Boolean)))
 const terms=new Set(base)
 for(const term of base)for(const word of aliases[term]||[])terms.add(word)
 return [...terms].map(word=>{
  if(/^[a-z0-9 ]+$/.test(word)){
   const re=new RegExp('(?:^|[^a-z0-9])'+word+'(?=$|[^a-z0-9]'+(/^(?:qwen|gemini|gpt|llama|claude|deepseek)$/.test(word)?'|[0-9]':'')+')')
   return [word,s=>re.test(s)]
  }
  return [word,s=>s.includes(word)]
 })
}
function textExcerpt(s){
 const part=s.trim()
 if(part.length<=265)return part
 const cut=part.slice(0,256)
 const end=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('。'))
 return end>90?cut.slice(0,end+1):cut.replace(/\s+\S*$/,'')+'…'
}
export function qualify(rows,main,day){
 const map=new Map(main.sources.filter(s=>s.active&&trusted[s.id]).map(s=>[s.id,s]))
 const topicList=main.topics.filter(t=>t.active).map(t=>({...t,phrases:phrases(t)}))
 const eligible=[]
 for(const row of rows){
  const {source,title,url,summary,keywords,published,activity,kind}=row
  const conf=map.get(source)
  if(!conf||!title||!url||!url.startsWith('https://')||!trusted[source].test(url.replace(/^https:\/\/(?:www\.)?/,'').split(/[?#]/)[0]))continue
  const age=(Date.parse(day)-Date.parse(published))/86400000
  if(!Number.isFinite(age)||age<0||age>14)continue
  const header=normalize(title),abstract=normalize(summary),tags=normalize(keywords)
  const text=header+' '+abstract+' '+tags
  if(!header||lowSignal.test(text)||/https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(url))continue
  if(source==='github'&&(!machine.test(text)||/^.*\/awesome[-_]/i.test(title)||/\b(aggregator|mirror of|list of|directory of|proxy pool)\b/.test(abstract)))continue
  const ai=machine.test(text)
  if(/\b(?:multi agent|reinforcement learning)\b/.test(header)&&!/(?:llm|language model|agentic|reasoning|foundation model|tool use|gpt|harness|chatbot|generative ai|vision language|memory)/.test(text)&&/(?:control|voltage|power grid|robot|vehicle|traffic|routing|uav|intersection|wireless)/.test(text))continue
  let winning
  for(const topic of topicList){
   if(conf.topics.length&&!conf.topics.includes(topic.id))continue
   let inTitle=0,inText=0,inTags=0
   const hits=[]
   for(const [word,test] of topic.phrases){
    if(ambiguous.has(word)&&!ai)continue
    if(test(header))inTitle++
    else if(test(abstract))inText++
    else if(test(tags))inTags++
    else continue
    hits.push(word)
   }
   if(!hits.length)continue
   if(!inTitle&&!inText&&inTags===1&&source!=='hf')continue
   if(hits.every(w=>ambiguous.has(w))&&!inTitle&&!ai)continue
   let rel=Math.min(99,64+Math.min(2,inTitle)*12+Math.min(3,inText)*5+Math.min(3,inTags)*4+(ai?4:0)+(/agent|workflow|context engineering|harness|评测|多智能体|长程/.test(header)?3:0))
   if(rel<main.rules[0].min)continue
   if(!winning||rel>winning.rel)winning={rel,topic:topic.id,hits:hits.slice(0,4)}
  }
  if(!winning)continue
  const official=['openai','claude','google'].includes(source)
  const importance=official?5:/benchmark|evaluat|empirical|ablation|production|deployment|real world|评测|实验/.test(text)?4:3
  const heat=activity>0?Math.min(5,1+Math.floor(Math.log10(activity+1))):1
  const link=linkKey(url),event=eventKey(title)
  if(!link||!event)continue
  eligible.push({...winning,kind,title,url,source,published,age,link,event,importance,heat,summary:textExcerpt(summary),activity})
 }
 const w=main.rules[0].weight
 return eligible.sort((a,b)=>Math.floor(a.age/7)-Math.floor(b.age/7)||b.rel-a.rel||a.age-b.age||(b.importance-a.importance)*w+(b.heat-a.heat)*(100-w)||a.link.localeCompare(b.link))
}
export function choose(rows,history,limit=target){
 const links=new Set(),events=new Set(),signatures=new Map()
 function remember(link,event,title){
  if(link)links.add(link)
  if(event)events.add(event)
  if(title){
   const set=keyTitle(title)
   if(set.size>=6)for(const word of set){
    const bin=signatures.get(word)||[]
    bin.push(set);signatures.set(word,bin)
   }
  }
 }
 for(const old of history)remember(old.link,old.event,old.title)
 const unique=[]
 for(const item of rows){
  if(links.has(item.link)||events.has(item.event))continue
  const set=keyTitle(item.title)
  if(set.size>=6){
   // A close paraphrase must share at least one of the first k distinctive words.
   const prefix=[...set].sort((a,b)=>(signatures.get(a)?.length||0)-(signatures.get(b)?.length||0)).slice(0,Math.floor(set.size*.14)+1)
   if(prefix.some(word=>signatures.get(word)?.some(other=>near(set,other))))continue
  }
  remember(item.link,item.event,item.title)
  unique.push(item)
 }
 // Keep room for more than one source family when possible. Backfill only with qualified rows.
 const picked=[],deferred=[]
 const official=unique.filter(x=>['openai','claude','google'].includes(x.source)&&x.age<=6&&x.rel>=80).slice(0,8)
 const ordered=[...official,...unique.filter(x=>!official.includes(x))]
 const counts={}
 for(const item of ordered){
  const n=counts[item.source]||0
  if(n>=Math.ceil(target*.55))deferred.push(item)
  else{picked.push(item);counts[item.source]=n+1}
 }
 return {picked:[...picked,...deferred].slice(0,limit),duplicates:rows.length-unique.length,unique:unique.length}
}
