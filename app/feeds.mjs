// Only fixed public endpoints are contacted. Credentials are never passed to sources.
export const feedIds=['openai','claude','google','hf','arxiv','github']
const clean=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]+>/g,' ').replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' '})[x]).replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/\s+/g,' ').trim()
function field(s,k){return clean(s.match(new RegExp('<'+k+'(?:\\s[^>]*?)?>([\\s\\S]*?)</'+k+'>','i'))?.[1])}
function article(source,title,url,when,summary='',keywords='',activity=0,kind='文章'){
 const time=Date.parse(when)
 if(!time||!title||!url)return null
 return {source,title:clean(title).slice(0,380),url:url.trim(),published:new Date(time).toISOString().slice(0,10),summary:clean(summary).slice(0,1500),keywords:clean(keywords).slice(0,400),activity:Number(activity)||0,kind}
}
function rss(s,source){
 return s.split(/<item(?:\s[^>]*)?>/i).slice(1,80).map(x=>article(source,field(x,'title'),field(x,'link'),field(x,'pubDate'),field(x,'description'),field(x,'category')))
}
function anthropic(s){
 const links=[]
 for(const m of s.matchAll(/<time[^>]*>([^<]+)<\/time>[\s\S]{0,650}?href="(\/(?:research|engineering)\/[\w-]+)"[^>]*>\s*<h[1-5][^>]*>([\s\S]{1,260}?)<\/h/g)){
  links.push(article('claude',m[3],'https://www.anthropic.com'+m[2],m[1]))
 }
 return links
}
function archive(xml){
 return xml.split(/<entry>/).slice(1).map(entry=>{
  const id=field(entry,'id').match(/abs\/(\d{4}\.\d+)/)?.[1]
  if(!id)return null
  return article('arxiv',field(entry,'title'),'https://arxiv.org/abs/'+id,field(entry,'published')||field(entry,'updated'),field(entry,'summary'),'',0,'论文')
 })
}
function arxivRecent(s){
 const result=[]
 for(const day of s.split(/<h3[^>]*>/i).slice(1)){
  const date=day.match(/\d{1,2} [A-Z][a-z]+ \d{4}/)?.[0]
  if(!date)continue
  for(const e of day.split('<dt>').slice(1)){
   const id=e.match(/\/abs\/(\d{4}\.\d+)/)?.[1]
   const title=e.match(/class=['"]list-title mathjax['"]>[\s\S]*?<\/span>([\s\S]+?)<\/div>/)?.[1]
   if(id&&title)result.push(article('arxiv',title,'https://arxiv.org/abs/'+id,date,'','',0,'论文'))
  }
 }
 return result
}
function papers(s){
 return JSON.parse(s).map(row=>{
  const p=row.paper
  if(!p||!/^\d{4}\.\d+$/.test(p.id))return null
  return article('hf',p.title,'https://huggingface.co/papers/'+p.id,p.publishedAt||row.publishedAt,p.summary,'',p.upvotes,'论文')
 })
}
function models(s){
 return JSON.parse(s).filter(x=>x.likes>=6&&!x.private&&!/gguf|[48]bit|quantiz|abliterat|uncensor|fp8|mlx-|gptq|awq/i.test(x.id)).map(x=>article('hf',x.id,'https://huggingface.co/'+x.id,x.createdAt,'',x.tags.slice(0,18).join(' '),x.likes,'模型'))
}
function repos(s){
 const list=JSON.parse(s).items||[]
 return list.filter(x=>!x.fork&&!x.archived&&!x.private&&!x.disabled&&x.stargazers_count>=10&&x.description&&x.description.length>=24)
 .map(x=>article('github',x.full_name,x.html_url,x.pushed_at,x.description,(x.topics||[]).slice(0,15).join(' '),x.stargazers_count,'项目更新'))
}
function feeds(day,round){
 const since=new Date(Date.parse(day)-(round===0?3:round===1?7:14)*86400000).toISOString().slice(0,10)
 const repo=(query,stars,page=1)=>['github','https://api.github.com/search/repositories?q='+encodeURIComponent(query+' fork:false archived:false stars:>='+stars+' pushed:>='+since)+'&sort=updated&order=desc&per_page=100&page='+page,repos]
 const ax=(cat,max,start=0)=>['arxiv','https://export.arxiv.org/api/query?search_query='+encodeURIComponent('cat:'+cat)+'&start='+start+'&max_results='+max+'&sortBy=submittedDate&sortOrder=descending',archive]
 const recent=(cat)=>['arxiv','https://arxiv.org/list/'+cat+'/recent?skip=0&show=2000',arxivRecent]
 const fromHF=(ago)=>['hf','https://huggingface.co/api/daily_papers?date='+new Date(Date.parse(day)-ago*86400000).toISOString().slice(0,10)+'&limit=100',papers]
 if(round===0)return [
  ['openai','https://openai.com/news/rss.xml',s=>rss(s,'openai')],
  ['google','https://deepmind.google/blog/rss.xml',s=>rss(s,'google')],
  ['claude','https://www.anthropic.com/engineering',anthropic],
  ['hf','https://huggingface.co/api/daily_papers?sort=publishedAt&limit=100',papers],
  ['hf','https://huggingface.co/api/models?pipeline_tag=text-generation&sort=trendingScore&limit=250',models],
  ax('cs.AI',360),
  repo('topic:ai-agents',30),repo('topic:llm',50),repo('topic:claude-code',20)
 ]
 if(round===1)return [
  recent('cs.CL'),recent('cs.AI'),fromHF(1),fromHF(2),fromHF(3),
  repo('topic:ai-agent',15),repo('topic:llm',25,2),repo('topic:mcp',20)
 ]
 return [
  recent('cs.LG'),recent('cs.SE'),fromHF(4),fromHF(5),fromHF(6),
  repo('topic:ai-agents',10,2),repo('topic:llm',10,3),repo('topic:codex',10)
 ]
}
export async function collectFeeds(day,round,enabled,request=fetch){
 const queue=feeds(day,round).filter(([source])=>enabled.includes(source))
 const results=[],logs=[]
 async function worker(){
  while(queue.length){
   const [source,url,parse]=queue.shift()
   const controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),11500)
   try{
    const res=await request(url,{headers:{'User-Agent':'LensAI/1.0 (+https://lens-ai-daily-yd7.adventurousmap16.chatgpt.site)'},signal:controller.signal,redirect:'follow'})
    if(!res.ok){await res.body?.cancel();logs.push({source,error:'HTTP '+res.status});continue}
    const body=await res.text()
    const parsed=parse(body).filter(Boolean)
    results.push(...parsed)
    logs.push({source,count:parsed.length})
   }catch(e){logs.push({source,error:controller.signal.aborted?'超时':'无法读取或解析'})}
   finally{clearTimeout(timer)}
  }
 }
 await Promise.all(Array.from({length:5},worker))
 return {results,logs}
}

