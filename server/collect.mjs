import crypto from 'node:crypto';
import { initial, blank } from '../app/model.ts';
import { feedIds, collectFeeds } from '../app/feeds.mjs';
import { target, minimum, slotFor, qualify, choose, linkKey, eventKey } from '../app/selection.mjs';
import { summarizeItem } from './summarize.mjs';

function slot(initialRun) {
  return slotFor(new Date().toISOString(), initialRun);
}

async function state(db, id) {
  const result = await db
    .prepare(
      'SELECT report, (SELECT COUNT(*) FROM collection_items WHERE slot=?) AS stored FROM collection_runs WHERE slot=?'
    )
    .bind(id, id)
    .first();
  return result ? { ...JSON.parse(result.report), stored: result.stored } : null;
}

async function settings(db, day) {
  const rows = await db.prepare("SELECT value FROM desk WHERE key='main' LIMIT 2").all();
  if (rows.results.length > 1) throw new Error('Multiple owners');
  return rows.results.length ? JSON.parse(rows.results[0].value) : initial(day, false).main;
}

async function memory(db, day) {
  const known = [];
  const [personal, past] = await db.batch([
    db.prepare(
      "SELECT json_extract(value,'$.title') AS title,json_extract(value,'$.url') AS url,json_extract(value,'$.links') AS links,json_extract(value,'$.event') AS event FROM desk WHERE key LIKE 'item-%' AND value!='null' AND json_extract(value,'$.source')!='x'"
    ),
    db
      .prepare(
        "SELECT link_key AS link,event_key AS event,json_extract(item,'$.title') AS title FROM collection_items WHERE day >= date(?,'-16 days')"
      )
      .bind(day),
  ]);

  for (const i of personal.results) {
    known.push({ link: linkKey(i.url), event: eventKey(i.title), title: i.title });
    if (i.event) known.push({ link: '', event: eventKey(i.event) });
    for (const u of JSON.parse(i.links || '[]')) {
      known.push({ link: linkKey(u), event: '' });
    }
  }
  return known.concat(past.results);
}

async function historical(db, qualified) {
  const seen = [];
  for (let n = 0; n < qualified.length; n += 300) {
    const chunk = qualified.slice(n, n + 300);
    const found = await db
      .prepare(
        'SELECT link_key AS link,event_key AS event FROM collection_items WHERE link_key IN (SELECT value FROM json_each(?)) OR event_key IN (SELECT value FROM json_each(?))'
      )
      .bind(JSON.stringify(chunk.map((r) => r.link)), JSON.stringify(chunk.map((r) => r.event)))
      .all();
    seen.push(...found.results);
  }
  return seen;
}

export async function handleCollectGet(db, url) {
  const id = url.searchParams.get('slot') || slot(false).slot;
  if (!/^(?:initial|\d{4}-\d\d-\d\d-(?:am|pm))$/.test(id)) {
    return { status: 400, body: { error: 'invalid_slot' } };
  }
  const report = await state(db, id);
  const { day } = slot(false);
  const enabled = (await settings(db, day)).sources
    .filter((s) => s.active && feedIds.includes(s.id))
    .map((s) => s.id);
  return { status: 200, body: { slot: id, day, enabled, target, minimum, report } };
}

export async function handleCollectPost(db, body) {
  if (!['run', 'initial'].includes(body?.action || '')) {
    return { status: 400, body: { error: 'invalid_action' } };
  }

  const { day, time, slot: id } = slot(body.action === 'initial');
  if (body.slot && body.slot !== id) {
    return { status: 409, body: { error: 'time_window_changed' } };
  }

  const previous = await state(db, id);
  if (previous?.stored >= target) {
    return { status: 200, body: { ...previous, repeated: true } };
  }

  const m = await settings(db, day);
  const enabled = m.sources.filter((s) => s.active && feedIds.includes(s.id)).map((s) => s.id);
  const history = await memory(db, day);
  const limit = target - (previous?.stored || 0);
  const raw = [];
  const logs = [];
  let qualified = [];
  let selection = { picked: [], duplicates: 0, unique: 0 };

  if (body.rows) {
    if (!Array.isArray(body.rows) || body.rows.length > 3500 || body.slot !== id) {
      return { status: 400, body: { error: 'invalid_rows' } };
    }
    if (
      body.rows.some(
        (v) =>
          !v ||
          !['source', 'title', 'url', 'published', 'summary', 'keywords', 'kind'].every(
            (k) => typeof v[k] === 'string' && v[k].length < 2200
          ) ||
          !Number.isFinite(v.activity)
      )
    ) {
      return { status: 400, body: { error: 'invalid_row_fields' } };
    }
  }

  for (let round = 0; round < (body.rows ? 1 : 3); round++) {
    const feed = body.rows
      ? {
          results: body.rows.filter((v) => enabled.includes(v.source)),
          logs: (body.logs || [])
            .filter((l) => l.error && enabled.includes(l.source))
            .slice(0, 30),
        }
      : await collectFeeds(day, round, enabled);
    logs.push(...feed.logs);
    raw.push(...feed.results);
    qualified = qualify(raw, m, day);
    selection = choose(qualified, history.concat(await historical(db, qualified)), limit);
    if (selection.picked.length >= limit || !enabled.length || !m.topics.some((t) => t.active)) {
      break;
    }
  }

  const sources = { ...previous?.sources };
  const topics = { ...previous?.topics };
  const builtItems = selection.picked.map((r) => {
    const i = {
      ...blank(day, time, r.source, r.topic),
      id: 'feed-' + crypto.randomUUID(),
      batch: id,
      published: r.published,
      kind: r.kind,
      matched: r.hits,
      title: r.title,
      url: r.url,
      rel: r.rel,
      importance: r.importance,
      heat: r.heat,
      summary: r.summary,
      tags: [r.kind, ...r.hits.slice(0, 3)].join(', '),
    };
    sources[r.source] = (sources[r.source] || 0) + 1;
    topics[r.topic] = (topics[r.topic] || 0) + 1;
    return { r, i };
  });

  // Optional auto LLM summarization for top N newly collected items when configured
  const autoTopN = Math.max(0, Number(process.env.LLM_AUTO_SUMMARIZE_TOP || 0));
  if (autoTopN > 0 && process.env.LLM_API_KEY) {
    for (const entry of builtItems.slice(0, autoTopN)) {
      const res = await summarizeItem(db, {
        title: entry.i.title,
        summary: entry.i.summary,
        url: entry.i.url,
        source: entry.i.source,
      });
      if (res.status === 200 && res.body?.configured && res.body?.summary) {
        entry.i.summary = res.body.summary;
        if (res.body.insight) entry.i.insight = res.body.insight;
      }
      if (res.status === 429) break;
    }
  }

  const entries = builtItems.map(({ r, i }) => ({
    id: i.id,
    source: i.source,
    link: r.link,
    event: r.event,
    item: JSON.stringify(i),
  }));

  const total = (previous?.stored || 0) + entries.length;
  const report = {
    slot: id,
    day,
    time,
    target,
    minimum,
    added: total,
    ok: total >= minimum,
    missing: Math.max(minimum - total, 0),
    sources,
    topics,
    raw: raw.length,
    unmatched: raw.length - qualified.length,
    duplicates: selection.duplicates,
    qualified: selection.unique,
    attempts: (previous?.attempts || 0) + 1,
    latest: entries.length,
    failed: logs.filter((l) => l.error),
    version: m.rules[0].version,
    threshold: m.rules[0].min,
  };

  const batch = [
    db
      .prepare(
        `INSERT INTO collection_runs(slot,day,report) VALUES(?,?,?)
         ON CONFLICT(slot) DO UPDATE SET report=CASE WHEN json_extract(collection_runs.report,'$.attempts')=? THEN excluded.report ELSE NULL END`
      )
      .bind(id, day, JSON.stringify(report), previous?.attempts || 0),
  ];

  for (let n = 0; n < entries.length; n += 15) {
    batch.push(
      db
        .prepare(
          `INSERT INTO collection_items(id,slot,day,source,link_key,event_key,item)
           SELECT json_extract(value,'$.id'),?,?,json_extract(value,'$.source'),json_extract(value,'$.link'),json_extract(value,'$.event'),json_extract(value,'$.item') FROM json_each(?)`
        )
        .bind(id, day, JSON.stringify(entries.slice(n, n + 15)))
    );
  }

  try {
    await db.batch(batch);
  } catch (err) {
    const saved = await state(db, id);
    if (saved && saved.attempts !== (previous?.attempts || 0)) {
      return { status: 200, body: { ...saved, repeated: true } };
    }
    throw err;
  }

  return { status: 200, body: await state(db, id) };
}
