import crypto from 'node:crypto';
import { today } from '../app/model.ts';

function getLlmConfig() {
  const baseUrl = (process.env.LLM_BASE_URL || '').trim().replace(/\/$/, '');
  const apiKey = (process.env.LLM_API_KEY || '').trim();
  const model = (process.env.LLM_MODEL || '').trim();
  const dailyLimit = Math.max(1, Number(process.env.LLM_DAILY_LIMIT || 60));
  return {
    configured: Boolean(baseUrl && apiKey && model),
    baseUrl,
    apiKey,
    model,
    dailyLimit,
  };
}

function contentHash({ title = '', summary = '', text = '', url = '', source = '' }) {
  const norm = `${source}|${url.trim()}|${title.trim()}|${(text || summary).trim().slice(0, 3000)}`;
  return crypto.createHash('sha256').update(norm).digest('hex').slice(0, 24);
}

async function getTodayUsage(db, day) {
  const row = await db
    .prepare('SELECT COUNT(*) AS cnt FROM llm_summaries WHERE day = ?')
    .bind(day)
    .first();
  return Number(row?.cnt || 0);
}

function stripJsonFences(raw = '') {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export async function getSummarizeStatus(db) {
  const cfg = getLlmConfig();
  const day = today();
  const usedToday = await getTodayUsage(db, day);
  return {
    configured: cfg.configured,
    model: cfg.configured ? cfg.model : null,
    dailyLimit: cfg.dailyLimit,
    usedToday,
    remainingToday: Math.max(0, cfg.dailyLimit - usedToday),
  };
}

export async function summarizeItem(db, payload) {
  const cfg = getLlmConfig();
  const day = today();
  const title = String(payload?.title || '').trim();
  const text = String(payload?.text || payload?.summary || '').trim();
  const url = String(payload?.url || '').trim();
  const source = String(payload?.source || '').trim();
  const isX = source === 'x';

  if (!title && !text) {
    return { status: 400, body: { error: 'missing_content' } };
  }

  const hash = contentHash({ title, summary: text, url, source });
  const cached = await db
    .prepare('SELECT result, model, created_at FROM llm_summaries WHERE content_hash = ?')
    .bind(hash)
    .first();

  if (cached) {
    return {
      status: 200,
      body: {
        configured: true,
        cached: true,
        model: cached.model,
        ...JSON.parse(cached.result),
      },
    };
  }

  if (!cfg.configured) {
    return {
      status: 200,
      body: {
        configured: false,
        message:
          '服务端尚未配置 LLM API Key。可在 /srv/ai-daily-hot/data/.env 中填写免费 Gemini (AI Studio) / 智谱 glm-4-flash 或 DeepSeek 的 OpenAI 兼容配置后重启启用。',
      },
    };
  }

  const usedToday = await getTodayUsage(db, day);
  if (usedToday >= cfg.dailyLimit) {
    return {
      status: 429,
      body: {
        configured: true,
        error: 'daily_limit_reached',
        message: `已触发今日 LLM 摘要上限（${cfg.dailyLimit} 次/天），明日自动重置。`,
      },
    };
  }

  const systemPrompt = [
    '你是一名资深 AI Agent 工程师的私人情报编辑。',
    '规则：严格只依据给定的标题、链接与正文片段进行总结，禁止编造原文未出现的公司名、数字、基准成绩或结论。',
    '必须仅输出一个合法 JSON 对象，不要输出任何额外解释或 Markdown 代码块：',
    isX
      ? '{"tldr":"一句话核心结论(中文,<=60字)","why_it_matters":"对Agent/LLM工程师的技术价值(中文,<=80字)","key_points":["要点1","要点2"],"reply_angle":"有技术增量的讨论角度(中文,<=70字)","reply_draft":"可直接用于回复的简洁英文草稿(<=240 chars)"}'
      : '{"tldr":"一句话核心结论(中文,<=60字)","why_it_matters":"对Agent/LLM工程师的技术价值(中文,<=80字)","key_points":["要点1","要点2","要点3"]}',
  ].join('\n');

  const userPrompt = [
    `来源: ${source || 'unknown'}`,
    `标题: ${title}`,
    url ? `链接: ${url}` : '',
    `内容片段:\n${text.slice(0, 3200)}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(25000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        status: 502,
        body: {
          configured: true,
          error: `llm_http_${res.status}`,
          message: `LLM 接口返回 ${res.status}：${errText.slice(0, 180)}`,
        },
      };
    }

    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content || '';
    const parsed = JSON.parse(stripJsonFences(rawContent));

    const keyPoints = Array.isArray(parsed.key_points)
      ? parsed.key_points.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [];
    const tldr = String(parsed.tldr || '').trim();
    const why = String(parsed.why_it_matters || '').trim();
    const replyAngle = parsed.reply_angle ? String(parsed.reply_angle).trim() : '';
    const replyDraft = parsed.reply_draft ? String(parsed.reply_draft).trim() : '';

    const formattedSummary = [
      tldr,
      ...keyPoints.map((p) => `• ${p}`),
    ]
      .filter(Boolean)
      .join('\n');

    const resultObj = {
      tldr,
      why_it_matters: why,
      key_points: keyPoints,
      summary: formattedSummary,
      insight: why,
      angle: replyAngle,
      draft: replyDraft,
    };

    await db
      .prepare(
        'INSERT OR REPLACE INTO llm_summaries(content_hash, day, model, result, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(hash, day, cfg.model, JSON.stringify(resultObj), new Date().toISOString())
      .run();

    return {
      status: 200,
      body: {
        configured: true,
        cached: false,
        model: cfg.model,
        ...resultObj,
      },
    };
  } catch (err) {
    return {
      status: 502,
      body: {
        configured: true,
        error: 'llm_failed',
        message: `生成摘要失败：${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }
}
