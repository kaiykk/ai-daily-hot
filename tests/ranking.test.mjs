import test from "node:test"
import assert from "node:assert/strict"
import {initial,allowed,priority,duplicate,offset,searchURL,inferTopic,isX} from '../app/model.ts'
const date='2026-12-13'
const {items,main}=initial(date)
const original=items[0]
test('Irrelevant, muted and unclassified candidates cannot compete with an eligible event',()=>{
 const qualified={...original,rel:70,importance:1,heat:1}
 for (const changes of [{topic:''},{rel:69},{status:'已忽略'},{topic:'inactive'}]){
  const out={...original,rel:100,heat:5,importance:5,...changes}
  assert.equal(allowed(out,main),false)
  for (const key of ['热度优先','相关性优先','重要性优先'])assert.ok(priority(out,qualified,main,key)>0)
 }
})
test('Relevance is primary, then personal weights resolve ties',()=>{
 const high={...original,rel:82,heat:1,importance:5},popular={...original,rel:81,heat:5,importance:1}
 assert.ok(priority(high,popular,main)<0)
 popular.rel=82
 assert.ok(priority(high,popular,main)<0)
 assert.ok(priority(high,popular,{...main,rules:[{...main.rules[0],weight:10}]})>0)
})
test('Normalize links, X status, punctuation and shared event labels',()=>{
 const other={...items[1],title:'另一条',url:'https://www.openai.com/index/harness-engineering?utm_source=one#location'}
 assert.ok(duplicate(original,other))
 const tweet=items.find(isX)
 assert.ok(duplicate(tweet,{...other,source:'x',url:tweet.url.replace('x.com','twitter.com')+'?s=20'}))
 assert.ok(duplicate({...original,event:'一次 测试'}, {...other,url:'',event:'一次，测试'}))
 assert.ok(duplicate(original,{...other,url:'',title:original.title+'。'}))
 assert.ok(!duplicate(original,{...other,url:'',source:'x',title:original.title}))
})
test('Source-specific precision searches, day boundaries and keyword matching',()=>{
 const x=main.sources.find(s=>s.id==='x')
 assert.equal(offset('2026-01-01',-1),'2025-12-31')
 assert.equal(new URL(searchURL(x,'from:example',{days:'3',sortX:'最新'},date)).searchParams.get('q'),'from:example since:2026-12-11 until:2026-12-14')
 assert.equal(new URL(searchURL(x,'since:2026-11-01',{days:'1'},date)).searchParams.get('q'),'since:2026-11-01')
 assert.equal(inferTopic('Codex',main.topics),'coding')
 assert.equal(inferTopic('其他领域',main.topics),'')
})
import {excerpt} from '../app/model.ts'
test('Extractive summary keeps the original results in order, without adding claims',()=>{
 const text='实验使用两个不同的 Agent。第一次试验是预热。重复两次。对照组不变。最终结果提升了 12%。'
 const summary=excerpt(text,'Agent')
 assert.ok(summary.includes('最终结果提升了 12%。'))
 assert.ok(summary.split('。').length<=4)
 assert.equal(excerpt('','Agent'),'')
})
import {choose,qualify,linkKey,slotFor} from '../app/selection.mjs'
import {collectFeeds,feedIds} from '../app/feeds.mjs'
const sample={source:'arxiv',kind:'论文',url:'https://arxiv.org/abs/2612.00001',title:'Measuring memory for long horizon LLM agents in deployed workspaces',published:'2026-12-13',summary:'Benchmark agent harness and memory for coding agents',keywords:'',activity:1}
test('No automatic X, no untrusted endpoints, no irrelevant popularity and no stale work',()=>{
 const rejected=[{source:'x',url:'https://x.com/user/status/12'},{url:'https://x.com/user/status/12'},{title:'A starlit night',summary:'',activity:50000},{published:'2026-10-01'},{source:'github',url:'https://github.com.evil.example/a/b'}]
 assert.equal(qualify(rejected.map(m=>({...sample,...m})),main,date).length,0)
 assert.equal(qualify([sample],main,date).length,1)
 assert.equal(qualify([sample],{...main,topics:main.topics.map(t=>({...t,active:false}))},date).length,0)
 assert.equal(qualify([sample],{...main,sources:main.sources.map(s=>({...s,active:false}))},date).length,0)
 assert.equal(qualify([sample],{...main,rules:[{...main.rules[0],min:100}]},date).length,0)
})
test('The same paper or closely matching title is counted once despite different hosts and versions',()=>{
 const rows=qualify([sample,{...sample,source:'hf',url:'https://huggingface.co/papers/2612.00001',title:'Updated title for the same LLM agent paper'},{...sample,url:'https://arxiv.org/abs/2612.22222',title:sample.title+' today'}],main,date)
 assert.equal(choose(rows,[]).picked.length,1)
 assert.equal(choose(rows,[{link:linkKey('https://arxiv.org/pdf/2612.00001v3.pdf'),title:sample.title}]).picked.length,0)
})
test('Hong Kong morning and evening execution keys are stable across midnight',()=>{
 assert.equal(slotFor('2026-12-14T00:00:00Z').slot,'2026-12-14-am')
 assert.equal(slotFor('2026-12-14T12:00:00Z').slot,'2026-12-14-pm')
 assert.equal(slotFor('2026-12-14T16:30:00Z').slot,'2026-12-14-pm')
})
test('Repeated collections skip entire historical pools and keep over 100 distinct records per pass',()=>{
 const fixture=Array.from({length:300},(_,i)=>({...sample,url:'https://arxiv.org/abs/2612.'+(10000+i),title:'LLM Agent Evaluation '+i}))
 const q=qualify(fixture,main,date)
 const a=choose(q,[]).picked,b=choose(q,a).picked
 assert.equal(a.length,120);assert.equal(b.length,120)
 assert.equal(new Set(a.concat(b).map(x=>x.link)).size,240)
 assert.equal(choose(q,a.concat(b)).picked.length,60)
})
test('Collection never contacts X or a disabled adapter',async()=>{
 const fetched=[]
 await collectFeeds(date,0,['hf','x'],async url=>{fetched.push(url);return new Response('[]')})
 assert.ok(fetched.length>0&&fetched.every(url=>url.startsWith('https://huggingface.co/')))
 assert.ok(!feedIds.includes('x'))
})
