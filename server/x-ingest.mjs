import crypto from 'node:crypto';
import { initial, blank, duplicate, inferTopic, today, now, http } from '../app/model.ts';
import { getOwner } from './env.mjs';
import { summarizeItem } from './summarize.mjs';
import {
  isTwitterApiConfigured,
  searchTweetsViaTwitterApi,
  getUserTweetsViaTwitterApi,
} from './x-provider.mjs';

function isAuthorized(req) {
  const expected = (process.env.X_INGEST_TOKEN || '').trim();
  if (!expected) {
    // When no token is configured, allow localhost/loopback only
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }
  const auth = req.headers.authorization || '';
  const headerToken = req.headers['x-ingest-token'] || '';
  return auth === `Bearer ${expected}` || headerToken === expected;
}

function estimateHeat(post) {
  const engagement =
    Number(post.likes || 0) + Number(post.retweets || 0) * 3 + Number(post.replies || 0) * 2;
  if (engagement >= 500) return 5;
  if (engagement >= 150) return 4;
  if (engagement >= 40) return 3;
  if (engagement >= 10) return 2;
  return 1;
}

function estimateRelevance(text, topicId, topics) {
  const t = topics.find((x) => x.id === topicId);
  if (!t) return 60;
  const hay = text.toLowerCase();
  const words = (t.words || '')
    .split(/[，,、/\s]+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 2);
  let hits = 0;
  for (const w of words) {
    if (hay.includes(w)) hits++;
  }
  return Math.min(96, 72 + hits * 6);
}

/**
 * Ingests an array of X posts (from local free Chrome/script push OR TwitterAPI.io)
 * into Lens's `desk` table under source='x', deduplicating cleanly without overwriting
 * existing manual notes, reply drafts, or stars.
 */
export async function ingestXPosts(db, posts, { autoSummarize = false } = {}) {
  const owner = getOwner();
  const day = today();
  const time = now();

  const [revRow, deskRows] = await db.batch([
    db.prepare('SELECT COALESCE(MAX(revision),0) AS v FROM revisions WHERE owner=?').bind(owner),
    db.prepare("SELECT key,value FROM desk WHERE owner=? AND value!='null'").bind(owner),
  ]);

  const currentRev = Number(revRow.results[0]?.v || 0);
  let main = initial(day, false).main;
  const existingItems = [];

  for (const row of deskRows.results) {
    if (row.key === 'main') {
      main = JSON.parse(row.value);
    } else if (row.key.startsWith('item-')) {
      const parsed = JSON.parse(row.value);
      existingItems.push({
        title: '',
        url: '',
        event: '',
        ...parsed,
        links: Array.isArray(parsed?.links) ? parsed.links : [],
      });
    }
  }

  const inserted = [];
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  for (const raw of posts.slice(0, 150)) {
    const url = String(raw?.url || '').trim();
    const text = String(raw?.text || raw?.summary || '').replace(/\s+/g, ' ').trim();
    const title = String(raw?.title || (text.length > 140 ? `${text.slice(0, 137)}…` : text)).trim();

    if (!title || (url && !http(url))) {
      skippedInvalid++;
      continue;
    }

    let author = String(raw?.author || '').trim();
    if (!author && url) {
      try {
        const u = new URL(url);
        const seg = u.pathname.split('/')[1];
        if (seg && seg !== 'i') author = `@${seg}`;
      } catch {
        // ignore URL parse error
      }
    }
    if (author && !author.startsWith('@')) author = `@${author}`;

    const topic = raw?.topic || inferTopic(`${title} ${text}`, main.topics);
    const candidate = {
      ...blank(raw?.date || day, raw?.time || time, 'x', topic),
      id: 'x-' + crypto.randomUUID(),
      title,
      url,
      author,
      published: raw?.published || day,
      summary: text.slice(0, 1200),
      rel: Number.isFinite(raw?.rel) ? raw.rel : estimateRelevance(`${title} ${text}`, topic, main.topics),
      importance: Number.isFinite(raw?.importance) ? raw.importance : topic ? 4 : 3,
      heat: Number.isFinite(raw?.heat) ? raw.heat : estimateHeat(raw),
      tags: Array.isArray(raw?.tags) ? raw.tags.join(', ') : String(raw?.tags || 'X 帖子'),
      reply: '待构思',
      links: Array.isArray(raw?.links) ? raw.links.filter(http) : [],
    };

    const isDup =
      existingItems.some((ex) => duplicate(ex, candidate)) ||
      inserted.some((ex) => duplicate(ex, candidate));
    if (isDup) {
      skippedDuplicates++;
      continue;
    }

    if (autoSummarize && process.env.LLM_API_KEY && inserted.length < 10) {
      const sum = await summarizeItem(db, {
        title: candidate.title,
        text: candidate.summary,
        url: candidate.url,
        source: 'x',
      });
      if (sum.status === 200 && sum.body?.configured && sum.body?.summary) {
        candidate.summary = sum.body.summary;
        if (sum.body.insight) candidate.insight = sum.body.insight;
        if (sum.body.angle) candidate.angle = sum.body.angle;
        if (sum.body.draft) candidate.draft = sum.body.draft;
      }
    }

    inserted.push(candidate);
  }

  if (inserted.length === 0) {
    return {
      status: 200,
      body: {
        ok: true,
        added: 0,
        duplicates: skippedDuplicates,
        invalid: skippedInvalid,
        rev: currentRev,
      },
    };
  }

  const statements = [
    db.prepare('INSERT INTO revisions(owner,revision) VALUES (?,?)').bind(owner, currentRev + 1),
    ...inserted.map((item) =>
      db
        .prepare('INSERT OR REPLACE INTO desk(owner,key,value) VALUES (?,?,?)')
        .bind(owner, `item-${item.id}`, JSON.stringify(item))
    ),
  ];

  await db.batch(statements);

  return {
    status: 200,
    body: {
      ok: true,
      added: inserted.length,
      duplicates: skippedDuplicates,
      invalid: skippedInvalid,
      rev: currentRev + 1,
      ids: inserted.map((i) => i.id),
    },
  };
}

export async function handleXIngestPost(req, db, body) {
  if (!isAuthorized(req)) {
    return { status: 401, body: { error: 'unauthorized_ingest' } };
  }
  const posts = Array.isArray(body?.posts) ? body.posts : Array.isArray(body) ? body : null;
  if (!posts || posts.length === 0) {
    return { status: 400, body: { error: 'empty_posts' } };
  }
  return ingestXPosts(db, posts, { autoSummarize: Boolean(body?.autoSummarize) });
}

export async function handleXFetchPost(req, db, body) {
  if (!isAuthorized(req)) {
    return { status: 401, body: { error: 'unauthorized' } };
  }
  if (!isTwitterApiConfigured()) {
    return {
      status: 400,
      body: {
        error: 'twitterapi_not_configured',
        message: '请在 .env 中配置 TWITTERAPI_IO_KEY，或使用 POST /api/x/ingest 从本机免费推送。',
      },
    };
  }

  const query = String(body?.query || '').trim();
  const handle = String(body?.handle || '').trim();
  const limit = Math.min(50, Math.max(1, Number(body?.limit || 20)));

  if (!query && !handle) {
    return { status: 400, body: { error: 'missing_query_or_handle' } };
  }

  const fetched = handle
    ? await getUserTweetsViaTwitterApi({ userName: handle, limit })
    : await searchTweetsViaTwitterApi({ query, queryType: body?.queryType || 'Latest', limit });

  const result = await ingestXPosts(db, fetched, { autoSummarize: Boolean(body?.autoSummarize) });
  return {
    status: result.status,
    body: { fetched: fetched.length, ...result.body },
  };
}
