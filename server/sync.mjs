import crypto from 'node:crypto';
import { initial, blank, duplicate, inferTopic, today, now, http } from '../app/model.ts';
import { getOwner } from './env.mjs';

function isAuthorized(req) {
  const expected = (process.env.X_INGEST_TOKEN || '').trim();
  if (!expected) {
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }
  const auth = req.headers.authorization || '';
  const headerToken = req.headers['x-ingest-token'] || '';
  return auth === `Bearer ${expected}` || headerToken === expected;
}

function extractIncomingItems(body) {
  const out = [];
  if (Array.isArray(body)) {
    return body;
  }
  if (!body || typeof body !== 'object') return out;
  if (Array.isArray(body.items)) {
    out.push(...body.items);
  }
  if (body.data && typeof body.data === 'object') {
    for (const [k, v] of Object.entries(body.data)) {
      if (k.startsWith('item-') && v && typeof v === 'object') {
        out.push(v);
      }
    }
  }
  return out;
}

function normalizeExisting(raw) {
  return {
    title: '',
    url: '',
    event: '',
    summary: '',
    insight: '',
    angle: '',
    draft: '',
    note: '',
    tags: '',
    author: '',
    ...raw,
    links: Array.isArray(raw?.links) ? raw.links : [],
  };
}

function normalizeIncoming(raw, main, fallbackDay, fallbackTime) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim();
  const url = String(raw.url || '').trim();
  if (!title || (url && !http(url))) return null;

  let source = String(raw.source || '').trim() || 'other';
  let author = String(raw.author || '').trim();
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^(www\.|mobile\.)/, '');
      if (host === 'x.com' || host === 'twitter.com') {
        source = 'x';
        if (!author) {
          const seg = new URL(url).pathname.split('/')[1];
          if (seg && seg !== 'i') author = `@${seg}`;
        }
      }
    } catch {
      // ignore invalid URL
    }
  }
  if (source === 'x' && author && !author.startsWith('@')) {
    author = `@${author}`;
  }

  const summary = String(raw.summary || raw.oneLiner || raw.tldr || raw.text || '').trim();
  const insight = String(raw.insight || raw.reason || raw.why || raw.why_it_matters || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : fallbackDay;
  const time = /^\d{2}:\d{2}$/.test(String(raw.time || '')) ? String(raw.time) : fallbackTime;

  const validTopicIds = new Set(main.topics.map((t) => t.id));
  const topic =
    raw.topic && validTopicIds.has(raw.topic)
      ? raw.topic
      : inferTopic(`${title} ${summary} ${insight}`, main.topics);

  const base = blank(date, time, source, topic);
  const id =
    typeof raw.id === 'string' && /^[\w-]{3,80}$/.test(raw.id)
      ? raw.id
      : `${source === 'x' ? 'x' : 'sync'}-${crypto.randomUUID()}`;

  return {
    ...base,
    id,
    title,
    url,
    source,
    topic,
    author,
    date,
    time,
    event: String(raw.event || '').trim(),
    summary,
    insight,
    tags: Array.isArray(raw.tags) ? raw.tags.join(', ') : String(raw.tags || '').trim(),
    rel: Number.isFinite(Number(raw.rel)) ? Math.min(100, Math.max(0, Number(raw.rel))) : topic ? 80 : 60,
    importance: Number.isFinite(Number(raw.importance))
      ? Math.min(5, Math.max(1, Number(raw.importance)))
      : 3,
    heat: Number.isFinite(Number(raw.heat)) ? Math.min(5, Math.max(1, Number(raw.heat))) : 3,
    status: typeof raw.status === 'string' && raw.status ? raw.status : '待筛选',
    star: Boolean(raw.star),
    hot: Boolean(raw.hot),
    reply: typeof raw.reply === 'string' && raw.reply ? raw.reply : base.reply,
    angle: String(raw.angle || '').trim(),
    draft: String(raw.draft || '').trim(),
    note: String(raw.note || '').trim(),
    rating: Number.isFinite(Number(raw.rating)) ? Number(raw.rating) : -1,
    links: Array.isArray(raw.links) ? raw.links.filter(http) : [],
    published: typeof raw.published === 'string' ? raw.published : undefined,
    kind: typeof raw.kind === 'string' ? raw.kind : undefined,
    matched: Array.isArray(raw.matched) ? raw.matched : undefined,
    batch: typeof raw.batch === 'string' ? raw.batch : undefined,
    sample: false,
  };
}

/**
 * Losslessly merges upstream Lens workspace exports (or item arrays) into VPS SQLite.
 * - New items are inserted into `desk` with their upstream 一句话 (summary) & 推荐理由 (insight).
 * - Existing items NEVER lose local VPS notes, stars, hot flags, ratings, status, or reply drafts;
 *   only missing summary / insight / links / angle / draft are enriched from upstream.
 */
export async function handleSyncImportPost(req, db, body) {
  if (!isAuthorized(req)) {
    return { status: 401, body: { error: 'unauthorized_sync' } };
  }

  const rawItems = extractIncomingItems(body);
  if (rawItems.length === 0) {
    return {
      status: 400,
      body: { error: 'no_items', message: '导入文件中未找到任何条目（期望 items 数组或 Lens 导出 JSON）。' },
    };
  }

  const owner = getOwner();
  const fallbackDay = today();
  const fallbackTime = now();

  const [revRow, deskRows, poolRows] = await db.batch([
    db.prepare('SELECT COALESCE(MAX(revision),0) AS v FROM revisions WHERE owner=?').bind(owner),
    db.prepare("SELECT key,value FROM desk WHERE owner=? AND value!='null'").bind(owner),
    db.prepare('SELECT id,item FROM collection_items ORDER BY day DESC, id DESC LIMIT 2000'),
  ]);

  const currentRev = Number(revRow.results[0]?.v || 0);
  let main = initial(fallbackDay, false).main;
  const existingById = new Map();
  const existingList = [];

  for (const row of deskRows.results) {
    if (row.key === 'main') {
      main = JSON.parse(row.value);
    } else if (row.key.startsWith('item-')) {
      const norm = normalizeExisting(JSON.parse(row.value));
      existingById.set(norm.id, norm);
      existingList.push(norm);
    }
  }

  for (const row of poolRows.results) {
    const norm = normalizeExisting(JSON.parse(row.item));
    if (!existingById.has(norm.id)) {
      existingById.set(norm.id, norm);
      existingList.push(norm);
    }
  }

  const toWrite = new Map();
  let added = 0;
  let enriched = 0;
  let skipped = 0;
  let invalid = 0;

  for (const raw of rawItems.slice(0, 1500)) {
    if (raw?.sample) {
      skipped++;
      continue;
    }
    const incoming = normalizeIncoming(raw, main, fallbackDay, fallbackTime);
    if (!incoming) {
      invalid++;
      continue;
    }

    // Find match by ID or Lens duplicate rules (URL, X status ID, event, normalized title)
    const match =
      existingById.get(incoming.id) ||
      existingList.find((ex) => duplicate(ex, incoming)) ||
      [...toWrite.values()].find((ex) => duplicate(ex, incoming));

    if (!match) {
      toWrite.set(incoming.id, incoming);
      existingById.set(incoming.id, incoming);
      existingList.push(incoming);
      added++;
      continue;
    }

    // Lossless enrichment: fill empty summary / insight / angle / draft / extra links only
    const mergedLinks = [...new Set([...(match.links || []), ...(incoming.links || [])].filter((u) => u && u !== match.url))];
    const needsSummary = !match.summary && Boolean(incoming.summary);
    const needsInsight = !match.insight && Boolean(incoming.insight);
    const needsAngle = !match.angle && Boolean(incoming.angle);
    const needsDraft = !match.draft && Boolean(incoming.draft);
    const needsLinks = mergedLinks.length > (match.links || []).length;

    if (needsSummary || needsInsight || needsAngle || needsDraft || needsLinks) {
      const updated = {
        ...match,
        summary: match.summary || incoming.summary,
        insight: match.insight || incoming.insight,
        angle: match.angle || incoming.angle,
        draft: match.draft || incoming.draft,
        links: mergedLinks,
      };
      toWrite.set(updated.id, updated);
      existingById.set(updated.id, updated);
      enriched++;
    } else {
      skipped++;
    }
  }

  if (toWrite.size === 0) {
    return {
      status: 200,
      body: {
        ok: true,
        added: 0,
        enriched: 0,
        skipped,
        invalid,
        rev: currentRev,
      },
    };
  }

  const statements = [
    db.prepare('INSERT INTO revisions(owner,revision) VALUES (?,?)').bind(owner, currentRev + 1),
    ...[...toWrite.values()].map((item) =>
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
      added,
      enriched,
      skipped,
      invalid,
      rev: currentRev + 1,
    },
  };
}
