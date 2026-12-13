import crypto from 'node:crypto';
import { enrichItemsWithTranslation } from './translator.mjs';

const USER_AGENT = 'AI-Daily-Hot/1.0 (+https://localhost:3456)';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

let cachedPayload = null;
let cachedAt = 0;
let inFlightPromise = null;

// --- HTML & XML utilities ---

function decodeHtmlEntities(str = '') {
  if (!str) return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return '';
      }
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rdquo;/g, '”')
    .replace(/&ldquo;/g, '“');
}

function stripHtml(html = '') {
  const decoded = decodeHtmlEntities(html);
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text = '', maxLen = 240) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > maxLen * 0.6 ? lastSpace : maxLen)}…`;
}

function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractAllTags(block, tagName) {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const results = [];
  let match;
  while ((match = regex.exec(block)) !== null) {
    results.push(match[1].trim());
  }
  return results;
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (alt) return decodeHtmlEntities(alt[1]);
  const hrefFirst = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i);
  if (hrefFirst) return decodeHtmlEntities(hrefFirst[1]);
  const anyHref = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (anyHref) return decodeHtmlEntities(anyHref[1]);
  const textLink = extractTag(block, 'link');
  return stripHtml(textLink);
}

function parseRssOrAtom(xml) {
  const entries = [];
  const isAtom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml);
  const blockRegex = isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi;
  let match;

  while ((match = blockRegex.exec(xml)) !== null) {
    const block = match[0];
    const title = stripHtml(extractTag(block, 'title'));
    const link = isAtom ? extractAtomLink(block) : stripHtml(extractTag(block, 'link'));
    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content');
    const summary = truncate(stripHtml(rawDesc), 260);
    const pubDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');

    let author =
      stripHtml(extractTag(block, 'dc:creator')) ||
      stripHtml(extractTag(block, 'author'));
    if (isAtom) {
      const authorBlock = extractTag(block, 'author');
      const authorName = stripHtml(extractTag(authorBlock, 'name'));
      if (authorName) author = authorName;
    }

    const categories = extractAllTags(block, 'category').map((c) => stripHtml(c)).filter(Boolean);
    if (title && link) {
      entries.push({ title, link, summary, pubDate, author, categories, rawBlock: block });
    }
  }
  return entries;
}

// --- AI Relevance, Taxonomy & Scoring ---

const AI_KEYWORDS_REGEX =
  /(\b(ai|a\.i\.|llm|llms|gpt|gpt-\d|chatgpt|claude|gemini|deepseek|qwen|llama|mistral|grok|anthropic|openai|deepmind|hugging\s?face|perplexity|nvidia|cuda|transformer|diffusion|neural|machine learning|deep learning|reinforcement learning|fine-?tun|rag|agentic|ai agent|agents|mcp|model context protocol|multimodal|reasoning|inference|vllm|ollama|open weights|robotics|embodied|vision-language|vlm|synthetic data|benchmark|alignment|superintelligence|copilot|cursor|windsurf|codex|sora|veo|midjourney|flux|whisper|tts|embedding|vector db|arxiv|neural network)\b|人工智能|大模型|智能体|具身智能|多模态|算力|英伟达|深度学习|强化学习|开源模型|推理模型|生成式|机器人)/i;

const TAG_RULES = [
  { tag: '大模型', pattern: /(\b(llm|llms|language model|gpt|claude|gemini|llama|qwen|deepseek|mistral|grok)\b|大模型|语言模型|千问|豆包|智谱|通义)/i },
  { tag: '智能体', pattern: /(\b(agent|agents|agentic|autonomous|workflow|tool use|computer use|browser use)\b|智能体|工作流|自主代理)/i },
  { tag: 'MCP 协议', pattern: /\b(mcp|model context protocol)\b/i },
  { tag: '开源权重', pattern: /(\b(open[- ]?source|open[- ]?weights|apache 2|mit license|ollama|llama\.cpp|hugging\s?face|gguf)\b|开源|权重)/i },
  { tag: 'AI 编程', pattern: /(\b(coding|code generation|copilot|cursor|claude code|codex|swe-bench|developer|ide|programming)\b|编程|代码生成|开发者)/i },
  { tag: '深度推理', pattern: /(\b(reasoning|chain[- ]of[- ]thought|test-time|o1|o3|r1|rlvr|math|theorem|verification)\b|推理|思维链|强化学习)/i },
  { tag: '多模态', pattern: /(\b(multimodal|vision|image|video|audio|voice|speech|sora|veo|diffusion|3d|vlm)\b|多模态|视频生成|图像|语音|视觉)/i },
  { tag: '推理与算力', pattern: /(\b(inference|vllm|quantiz|fp8|fp4|kv cache|latency|throughput|gpu|cuda|tensorrt|triton|chip|nvidia|tpu)\b|算力|芯片|显卡|英伟达|量化|加速)/i },
  { tag: 'RAG 与记忆', pattern: /(\b(rag|retrieval|vector|embedding|memory|knowledge graph|context window)\b|检索增强|向量|记忆|上下文)/i },
  { tag: '具身机器人', pattern: /(\b(robot|robotics|humanoid|embodied|world model|physical ai)\b|机器人|具身|世界模型|人形)/i },
  { tag: '模型微调', pattern: /(\b(fine-?tun|lora|rlhf|dpo|grpo|post-training|distill|pretrain|dataset)\b|微调|蒸馏|预训练|数据集)/i },
  { tag: '安全与政策', pattern: /(\b(safety|alignment|regulation|copyright|lawsuit|policy|red team|interpretability|hallucination|privacy|security)\b|安全|对齐|监管|版权|诉讼|隐私)/i },
  { tag: '融资与商业', pattern: /(\b(raises|funding|billion|million|valuation|acquisition|acquires|ipo|startup|series [a-e]|revenue)\b|融资|估值|收购|营收|亿美元|创业)/i },
];

const ENTITY_RULES = [
  { name: 'OpenAI', pattern: /\bOpenAI\b|ChatGPT/i },
  { name: 'Anthropic', pattern: /\bAnthropic\b|\bClaude\b/i },
  { name: 'Google', pattern: /\bGoogle\b|\bDeepMind\b|\bGemini\b|谷歌/i },
  { name: 'NVIDIA', pattern: /\bNVIDIA\b|英伟达/i },
  { name: 'Meta', pattern: /\bMeta\b|\bLlama\b/i },
  { name: 'DeepSeek', pattern: /\bDeepSeek\b|深度求索/i },
  { name: 'Microsoft', pattern: /\bMicrosoft\b|微软/i },
  { name: 'Apple', pattern: /\bApple\b|苹果/i },
  { name: 'xAI', pattern: /\bxAI\b|\bGrok\b/i },
  { name: 'Qwen', pattern: /\bQwen\b|通义千问|阿里/i },
  { name: 'Mistral', pattern: /\bMistral\b/i },
  { name: 'Hugging Face', pattern: /Hugging\s?Face/i },
  { name: '字节/豆包', pattern: /字节|豆包|\bByteDance\b|\bDoubao\b/i },
  { name: '智谱/月之暗面', pattern: /智谱|Kimi|月之暗面|\bGLM\b/i },
];

function extractTags(title, summary, extra = []) {
  const hay = `${title} ${summary} ${extra.join(' ')}`;
  const tags = [];
  for (const rule of TAG_RULES) {
    if (rule.pattern.test(hay)) {
      tags.push(rule.tag);
    }
    if (tags.length >= 3) break;
  }
  if (tags.length === 0) tags.push('AI 脉搏');
  return tags;
}

function classifyCategory(source, title, summary, tags) {
  const hay = `${title} ${summary}`;
  if (source === 'arxiv') return 'research';
  if (source === 'github') {
    if (/(\b(agent|mcp|cli|sdk|copilot|coding|workflow|framework)\b|智能体|工具|框架)/i.test(hay)) {
      return 'agents';
    }
    return 'opensource';
  }
  if (
    tags.includes('融资与商业') ||
    tags.includes('安全与政策') ||
    /(\b(ceo|billion|million|lawsuit|deal|market|datacenter|chip|acquire|ban|senate|eu)\b|融资|估值|收购|财报|营收|裁员)/i.test(hay)
  ) {
    return 'industry';
  }
  if (
    tags.includes('智能体') ||
    tags.includes('MCP 协议') ||
    tags.includes('AI 编程') ||
    /(\b(tool|plugin|cli|ide|framework|sdk|assistant)\b|智能体|助手|插件)/i.test(hay)
  ) {
    return 'agents';
  }
  if (
    /(\b(release|launches|announces|introduces|model|gpt|claude|gemini|deepseek|qwen|llama|mistral|grok|benchmark|weights)\b|发布|上线|模型|开源|评测)/i.test(
      hay
    )
  ) {
    return 'models';
  }
  if (source === 'techcrunch' || source === 'verge' || source === 'qbitai') return 'industry';
  if (tags.includes('开源权重')) return 'opensource';
  return 'models';
}

function normalizeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|ref|source|fbclid|gclid|mc_)/i.test(key)) {
        u.searchParams.delete(key);
      }
    }
    u.hash = '';
    return u.toString().replace(/\/$/, '');
  } catch {
    return rawUrl;
  }
}

function makeId(source, key) {
  return `${source}-${crypto.createHash('sha1').update(`${source}:${key}`).digest('hex').slice(0, 10)}`;
}

function safeIsoDate(dateStr) {
  if (!dateStr) return new Date().toISOString();
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

function hoursSince(isoDate) {
  const diff = (Date.now() - new Date(isoDate).getTime()) / (1000 * 60 * 60);
  return Math.max(0.1, diff);
}

// --- Live Source Fetchers ---

async function fetchJson(url, timeoutMs = 7000, headers = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      ...headers,
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url, timeoutMs = 7000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchQbitAI() {
  const xml = await fetchText('https://www.qbitai.com/feed', 6500);
  const entries = parseRssOrAtom(xml);

  return entries.slice(0, 12).map((entry, idx) => {
    const publishedAt = safeIsoDate(entry.pubDate);
    const tags = extractTags(entry.title, entry.summary, entry.categories);
    const category = classifyCategory('qbitai', entry.title, entry.summary, tags);
    const ageH = hoursSince(publishedAt);
    const freshness = Math.max(0, 20 - ageH * 0.28);
    const editorialRank = Math.max(58, 76 - idx * 1.6);

    return {
      id: makeId('qbitai', entry.link),
      title: entry.title,
      url: entry.link,
      source: 'qbitai',
      sourceLabel: '量子位',
      category,
      summary: entry.summary || '来自量子位的最新人工智能前沿资讯。',
      author: entry.author || '量子位',
      publishedAt,
      heatScore: Math.min(93, Math.round(editorialRank + freshness * 0.75)),
      metrics: {},
      tags,
    };
  });
}

async function fetchHackerNews() {
  const sinceSec = Math.floor(Date.now() / 1000) - 7 * 24 * 3600;
  const queries = [
    `https://hn.algolia.com/api/v1/search?query=AI%20OR%20LLM%20OR%20Claude%20OR%20GPT%20OR%20Gemini%20OR%20DeepSeek%20OR%20OpenAI%20OR%20Anthropic&tags=story&numericFilters=created_at_i>${sinceSec},points>25&hitsPerPage=35`,
    `https://hn.algolia.com/api/v1/search_by_date?query=AI%20OR%20agent%20OR%20LLM%20OR%20model%20OR%20MCP&tags=story&numericFilters=points>15&hitsPerPage=20`,
  ];

  const results = await Promise.allSettled(queries.map((u) => fetchJson(u, 7000)));
  const seen = new Set();
  const items = [];

  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const hit of r.value?.hits || []) {
      if (!hit.title || seen.has(hit.objectID)) continue;
      const targetUrl = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      if (!AI_KEYWORDS_REGEX.test(`${hit.title} ${targetUrl}`)) continue;
      seen.add(hit.objectID);

      const points = Number(hit.points || 0);
      const comments = Number(hit.num_comments || 0);
      const publishedAt = safeIsoDate(hit.created_at);
      const domain = (() => {
        try {
          return new URL(targetUrl).hostname.replace(/^www\./, '');
        } catch {
          return 'news.ycombinator.com';
        }
      })();

      const summary = hit.story_text
        ? truncate(stripHtml(hit.story_text), 230)
        : `Trending on Hacker News via ${domain} with ${points.toLocaleString()} points and ${comments.toLocaleString()} community comments.`;

      const tags = extractTags(hit.title, summary, [domain]);
      const category = classifyCategory('hackernews', hit.title, summary, tags);

      const ageH = hoursSince(publishedAt);
      const engagement = Math.log10(points + comments * 1.4 + 10) * 32;
      const freshness = Math.max(0, 26 - ageH * 0.25);
      const rawScore = Math.min(99, Math.round(engagement + freshness));

      items.push({
        id: makeId('hackernews', hit.objectID),
        title: decodeHtmlEntities(hit.title),
        url: targetUrl,
        discussionUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
        source: 'hackernews',
        sourceLabel: 'Hacker News',
        category,
        summary,
        author: hit.author || 'hn',
        publishedAt,
        heatScore: rawScore,
        metrics: { points, comments },
        tags,
      });
    }
  }

  return items.sort((a, b) => b.heatScore - a.heatScore).slice(0, 20);
}

async function fetchGitHubTrendingAI() {
  const d30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const d7 = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const queries = [
    `https://api.github.com/search/repositories?q=(ai+OR+llm+OR+agent+OR+mcp+OR+claude+OR+deepseek)+created:>${d30}&sort=stars&order=desc&per_page=14`,
    `https://api.github.com/search/repositories?q=(topic:llm+OR+topic:ai-agents+OR+topic:mcp)+pushed:>${d7}&sort=stars&order=desc&per_page=10`,
  ];

  const results = await Promise.allSettled(
    queries.map((u) => fetchJson(u, 7500, { Accept: 'application/vnd.github+json' }))
  );

  const seen = new Set();
  const items = [];

  for (const [qIdx, r] of results.entries()) {
    if (r.status !== 'fulfilled') continue;
    for (const repo of r.value?.items || []) {
      if (!repo.full_name || seen.has(repo.full_name)) continue;
      seen.add(repo.full_name);

      const desc = repo.description || 'Open-source AI repository gaining rapid developer traction on GitHub.';
      const topics = Array.isArray(repo.topics) ? repo.topics : [];
      if (!AI_KEYWORDS_REGEX.test(`${repo.full_name} ${desc} ${topics.join(' ')}`)) continue;

      const title = `${repo.full_name} — ${truncate(desc, 96)}`;
      const tags = extractTags(repo.full_name, desc, topics);
      const category = classifyCategory('github', repo.full_name, desc, tags);

      const stars = Number(repo.stargazers_count || 0);
      const forks = Number(repo.forks_count || 0);
      const isRisingNew = qIdx === 0;
      const publishedAt = safeIsoDate(isRisingNew ? repo.created_at : repo.pushed_at);

      const ageDays = Math.max(1, hoursSince(publishedAt) / 24);
      const starsPerDay = stars / Math.min(ageDays, 30);
      const velocity = Math.log10(starsPerDay + 1) * 11;
      const scale = Math.log10(stars + 10) * 9.5;
      const heatScore = Math.min(93, Math.max(58, Math.round(scale + velocity + (isRisingNew ? 10 : 4))));

      items.push({
        id: makeId('github', repo.full_name),
        title,
        url: repo.html_url,
        discussionUrl: `${repo.html_url}/issues`,
        source: 'github',
        sourceLabel: 'GitHub 开源',
        category,
        summary: truncate(desc, 250),
        author: repo.owner?.login || 'github',
        publishedAt,
        heatScore,
        metrics: {
          stars,
          forks,
          language: repo.language || undefined,
        },
        tags,
      });
    }
  }

  return items.sort((a, b) => b.heatScore - a.heatScore).slice(0, 15);
}

async function fetchArxivAI() {
  const url =
    'https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG&sortBy=submittedDate&sortOrder=descending&max_results=14';
  const xml = await fetchText(url, 8000);
  const entries = parseRssOrAtom(xml);

  return entries.map((entry, idx) => {
    const cleanTitle = entry.title.replace(/\s+/g, ' ').trim();
    const authors = extractAllTags(entry.rawBlock, 'name').map((n) => stripHtml(n));
    const authorLabel =
      authors.length > 2 ? `${authors[0]}, ${authors[1]} 等 ${authors.length} 人` : authors.join(', ') || 'arXiv';
    const tags = extractTags(cleanTitle, entry.summary);
    const publishedAt = safeIsoDate(entry.pubDate);

    const hotTopicBoost = /\b(agent|reasoning|llm|multimodal|rl|scaling|benchmark|open|video|robot|code|efficiency|memory)\b/i.test(
      cleanTitle
    )
      ? 11
      : 0;
    const rankScore = Math.max(58, 82 - idx * 1.4) + hotTopicBoost;

    return {
      id: makeId('arxiv', entry.link),
      title: cleanTitle,
      url: entry.link,
      source: 'arxiv',
      sourceLabel: 'arXiv 论文',
      category: 'research',
      summary: entry.summary,
      author: authorLabel,
      publishedAt,
      heatScore: Math.min(93, Math.round(rankScore)),
      metrics: {},
      tags,
    };
  });
}

async function fetchTechCrunchAI() {
  const xml = await fetchText('https://techcrunch.com/category/artificial-intelligence/feed/', 7000);
  const entries = parseRssOrAtom(xml);

  return entries.slice(0, 14).map((entry, idx) => {
    const publishedAt = safeIsoDate(entry.pubDate);
    const tags = extractTags(entry.title, entry.summary, entry.categories);
    const category = classifyCategory('techcrunch', entry.title, entry.summary, tags);
    const ageH = hoursSince(publishedAt);
    const freshness = Math.max(0, 22 - ageH * 0.3);
    const editorialRank = Math.max(56, 76 - idx * 1.5);

    return {
      id: makeId('techcrunch', entry.link),
      title: entry.title,
      url: entry.link,
      source: 'techcrunch',
      sourceLabel: 'TechCrunch AI',
      category,
      summary: entry.summary || 'Breaking AI industry coverage from TechCrunch.',
      author: entry.author || 'TechCrunch',
      publishedAt,
      heatScore: Math.min(96, Math.round(editorialRank + freshness * 0.8)),
      metrics: {},
      tags,
    };
  });
}

async function fetchVergeAI() {
  const xml = await fetchText('https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 7000);
  const entries = parseRssOrAtom(xml);

  return entries.slice(0, 12).map((entry, idx) => {
    const publishedAt = safeIsoDate(entry.pubDate);
    const tags = extractTags(entry.title, entry.summary, entry.categories);
    const category = classifyCategory('verge', entry.title, entry.summary, tags);
    const ageH = hoursSince(publishedAt);
    const freshness = Math.max(0, 20 - ageH * 0.25);
    const editorialRank = Math.max(55, 74 - idx * 1.5);

    return {
      id: makeId('verge', entry.link),
      title: entry.title,
      url: entry.link,
      source: 'verge',
      sourceLabel: 'The Verge AI',
      category,
      summary: entry.summary || 'AI product and industry reporting from The Verge.',
      author: entry.author || 'The Verge',
      publishedAt,
      heatScore: Math.min(94, Math.round(editorialRank + freshness * 0.75)),
      metrics: {},
      tags,
    };
  });
}

async function fetchDevToAI() {
  const articles = await fetchJson('https://dev.to/api/articles?tag=ai&top=7&per_page=14', 7000);
  if (!Array.isArray(articles)) return [];

  return articles
    .filter((a) => a.title && a.url)
    .map((a) => {
      const reactions = Number(a.public_reactions_count || a.positive_reactions_count || 0);
      const comments = Number(a.comments_count || 0);
      const publishedAt = safeIsoDate(a.published_at || a.created_at);
      const summary = truncate(a.description || 'Top AI engineering post on DEV Community.', 240);
      const tags = extractTags(a.title, summary, a.tag_list || []);
      const category = classifyCategory('devto', a.title, summary, tags);

      const engagement = Math.log10(reactions + comments * 2 + 10) * 28;
      const freshness = Math.max(0, 22 - hoursSince(publishedAt) * 0.15);
      const heatScore = Math.min(92, Math.round(engagement + freshness));

      return {
        id: makeId('devto', String(a.id)),
        title: a.title,
        url: a.url,
        source: 'devto',
        sourceLabel: 'DEV.to 社区',
        category,
        summary,
        author: a.user?.name || a.user?.username || 'DEV Community',
        publishedAt,
        heatScore,
        metrics: {
          reactions,
          comments,
          readingTime: a.reading_time_minutes || undefined,
        },
        tags,
      };
    })
    .sort((a, b) => b.heatScore - a.heatScore)
    .slice(0, 12);
}

// --- Fallback Snapshot ---

function getOfflineFallbackItems() {
  const now = Date.now();
  return [
    {
      id: 'fallback-1',
      title: '实时信息源暂时不可达 — 请点击右上角“同步最新”重试',
      titleZh: '实时信息源暂时不可达 — 请点击右上角“同步最新”重试',
      lang: 'zh',
      url: 'https://news.ycombinator.com/',
      source: 'hackernews',
      sourceLabel: '系统提示',
      category: 'industry',
      summary: '当前网络环境下所有上游 AI 数据源均超时或受限，请检查网络连接后点击同步重试。',
      summaryZh: '当前网络环境下所有上游 AI 数据源均超时或受限，请检查网络连接后点击同步重试。',
      author: '系统',
      publishedAt: new Date(now).toISOString(),
      heatScore: 50,
      metrics: {},
      tags: ['AI 脉搏'],
    },
  ];
}

// --- Aggregation & Daily Digest Synthesis ---

function deduplicateItems(items) {
  const byUrl = new Map();
  const seenTitleKeys = new Set();

  for (const item of items) {
    const normUrl = normalizeUrl(item.url);
    const titleKey = item.title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
      .trim()
      .slice(0, 56);

    if (byUrl.has(normUrl)) {
      const existing = byUrl.get(normUrl);
      if (item.heatScore > existing.heatScore) {
        byUrl.set(normUrl, item);
      }
      continue;
    }
    if (titleKey.length > 14 && seenTitleKeys.has(titleKey)) continue;

    byUrl.set(normUrl, item);
    seenTitleKeys.add(titleKey);
  }

  return [...byUrl.values()];
}

function buildDailyDigest(items) {
  const tagCounts = new Map();
  const entityCounts = new Map();
  const categoryCounts = { models: 0, opensource: 0, research: 0, agents: 0, industry: 0 };

  for (const item of items) {
    categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    for (const tag of item.tags) {
      const prev = tagCounts.get(tag) || { tag, count: 0, totalHeat: 0 };
      prev.count += 1;
      prev.totalHeat += item.heatScore;
      tagCounts.set(tag, prev);
    }
    const hay = `${item.title} ${item.titleZh || ''} ${item.summary}`;
    for (const entity of ENTITY_RULES) {
      if (entity.pattern.test(hay)) {
        entityCounts.set(entity.name, (entityCounts.get(entity.name) || 0) + 1);
      }
    }
  }

  const trendingTags = [...tagCounts.values()]
    .map((entry) => ({
      tag: entry.tag,
      count: entry.count,
      avgHeat: Math.round(entry.totalHeat / entry.count),
    }))
    .sort((a, b) => b.count - a.count || b.avgHeat - a.avgHeat)
    .slice(0, 10);

  const trendingEntities = [...entityCounts.entries()]
    .map(([name, mentions]) => ({ name, mentions }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 8);

  const top3 = items.slice(0, 3);
  const topTagNames = trendingTags
    .filter((t) => t.tag !== 'AI 脉搏')
    .slice(0, 3)
    .map((t) => t.tag);
  const topLabNames = trendingEntities.slice(0, 3).map((e) => e.name);

  const headlineInsight =
    topTagNames.length > 0
      ? `今日 AI 热点聚焦「${topTagNames.join('」「')}」方向${
          topLabNames.length > 0 ? `，其中 ${topLabNames.join('、')} 相关动态最为活跃。` : '。'
        }`
      : '实时聚合全球主流 AI 资讯、开源项目与前沿论文动态。';

  const todayStr = new Date().toISOString().slice(0, 10);
  const markdownDigest = [
    `# AI 每日热点简报 — ${todayStr}`,
    '',
    `> ${headlineInsight}`,
    '',
    '## 今日 Top 10 AI 热点',
    ...items.slice(0, 10).map((item, i) => {
      const displayTitle =
        item.lang === 'en' && item.titleZh
          ? `${item.titleZh}（${item.title}）`
          : item.title;
      return `${i + 1}. **[${displayTitle}](${item.url})** — _${item.sourceLabel}_ · 🔥 ${item.heatScore}°（${item.tags.join(' / ')}）`;
    }),
    '',
    `由 AI 每日热点实时生成（共追踪 ${items.length} 条信号）。`,
  ].join('\n');

  return {
    headlineInsight,
    trendingTags,
    trendingEntities,
    categoryCounts,
    topStoryId: top3[0]?.id || null,
    markdownDigest,
  };
}

async function runSource(id, label, fn) {
  const started = Date.now();
  try {
    const items = await fn();
    return {
      status: {
        id,
        label,
        ok: true,
        count: items.length,
        latencyMs: Date.now() - started,
      },
      items,
    };
  } catch (err) {
    return {
      status: {
        id,
        label,
        ok: false,
        count: 0,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      },
      items: [],
    };
  }
}

export async function getHotFeed({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now - cachedAt < CACHE_TTL_MS) {
    // Refresh markdown digest in case background translations completed
    const digest = buildDailyDigest(cachedPayload.items);
    cachedPayload.digest = digest;
    return {
      ...cachedPayload,
      cache: {
        hit: true,
        ageSeconds: Math.round((now - cachedAt) / 1000),
        ttlSeconds: Math.round(CACHE_TTL_MS / 1000),
      },
    };
  }

  if (inFlightPromise && !forceRefresh) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    const sourceRuns = await Promise.all([
      runSource('qbitai', '量子位', fetchQbitAI),
      runSource('hackernews', 'Hacker News', fetchHackerNews),
      runSource('github', 'GitHub 开源', fetchGitHubTrendingAI),
      runSource('arxiv', 'arXiv 论文', fetchArxivAI),
      runSource('techcrunch', 'TechCrunch AI', fetchTechCrunchAI),
      runSource('verge', 'The Verge AI', fetchVergeAI),
      runSource('devto', 'DEV.to 社区', fetchDevToAI),
    ]);

    const sources = sourceRuns.map((r) => r.status);
    let allItems = sourceRuns.flatMap((r) => r.items);

    const anyLiveSuccess = sources.some((s) => s.ok && s.count > 0);
    if (!anyLiveSuccess) {
      allItems = getOfflineFallbackItems();
    }

    const deduped = deduplicateItems(allItems);
    const entityFrequency = new Map();
    for (const item of deduped) {
      for (const entity of ENTITY_RULES) {
        if (entity.pattern.test(item.title)) {
          entityFrequency.set(entity.name, (entityFrequency.get(entity.name) || 0) + 1);
        }
      }
    }

    const scored = deduped
      .map((item) => {
        let buzzBoost = 0;
        for (const [name, count] of entityFrequency.entries()) {
          const rule = ENTITY_RULES.find((e) => e.name === name);
          if (count >= 3 && rule && rule.pattern.test(item.title)) {
            buzzBoost = Math.max(buzzBoost, 3);
          }
        }
        const finalHeat = Math.min(100, item.heatScore + buzzBoost);
        const ageH = hoursSince(item.publishedAt);
        return {
          ...item,
          heatScore: finalHeat,
          isBreaking: ageH <= 18 && finalHeat >= 85,
        };
      })
      .sort(
        (a, b) =>
          b.heatScore - a.heatScore ||
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      );

    // Enrich English sources with fluent Chinese translations (top 22 immediate + rest background)
    await enrichItemsWithTranslation(scored, { immediateLimit: 22 });

    const digest = buildDailyDigest(scored);

    const payload = {
      generatedAt: new Date().toISOString(),
      mode: anyLiveSuccess ? 'live' : 'offline-fallback',
      totalItems: scored.length,
      sources,
      digest,
      items: scored,
      cache: {
        hit: false,
        ageSeconds: 0,
        ttlSeconds: Math.round(CACHE_TTL_MS / 1000),
      },
    };

    cachedPayload = payload;
    cachedAt = Date.now();
    return payload;
  })();

  try {
    return await inFlightPromise;
  } finally {
    inFlightPromise = null;
  }
}
