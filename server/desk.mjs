import { getOwner } from './env.mjs';

export async function handleDeskGet(db, url) {
  const owner = getOwner();
  const params = url.searchParams;
  const cursor = params.get('before');
  const limit = 800;

  if (params.has('status')) {
    const row = await db
      .prepare(
        "SELECT report FROM collection_runs ORDER BY day DESC, json_extract(report,'$.time') DESC LIMIT 1"
      )
      .first();
    return { status: 200, body: row ? JSON.parse(row.report) : null };
  }

  const sql =
    "SELECT c.id,c.day,c.item FROM collection_items c WHERE NOT EXISTS (SELECT 1 FROM desk d WHERE d.owner=? AND d.key='item-'||c.id)";
  const page = cursor
    ? db
        .prepare(`${sql} AND (c.day,c.id)<(?,?) ORDER BY c.day DESC,c.id DESC LIMIT ?`)
        .bind(owner, cursor.slice(0, 10), cursor.slice(10), limit + 1)
    : db.prepare(`${sql} ORDER BY c.day DESC,c.id DESC LIMIT ?`).bind(owner, limit + 1);

  const result = await db.batch(
    cursor
      ? [page]
      : [
          page,
          db.prepare('SELECT COALESCE(MAX(revision),0) AS v FROM revisions WHERE owner=?').bind(owner),
          db.prepare("SELECT key,value FROM desk WHERE owner=? AND value!='null'").bind(owner),
          db.prepare(
            "SELECT report FROM collection_runs ORDER BY day DESC,json_extract(report,'$.time') DESC LIMIT 180"
          ),
          db.prepare('SELECT DISTINCT day FROM collection_items ORDER BY day DESC'),
        ]
  );

  const rows = result[0].results;
  const before = rows.length > limit ? rows[limit - 1].day + rows[limit - 1].id : null;
  const extra = { before, items: rows.slice(0, limit).map((r) => JSON.parse(r.item)) };
  if (cursor) return { status: 200, body: extra };

  return {
    status: 200,
    body: {
      ...extra,
      rev: result[1].results[0].v,
      data: Object.fromEntries(result[2].results.map((r) => [r.key, JSON.parse(r.value)])),
      runs: result[3].results.map((r) => JSON.parse(r.report)),
      days: result[4].results.map((r) => r.day),
    },
  };
}

export async function handleDeskPost(db, body) {
  const owner = getOwner();
  const { rev, ops } = body || {};
  if (!Number.isSafeInteger(rev) || rev < 0 || !Array.isArray(ops) || !ops.length || ops.length > 700) {
    return { status: 400, body: { error: 'invalid_payload' } };
  }

  const statements = [
    db.prepare('INSERT INTO revisions(owner,revision) VALUES (?,?)').bind(owner, rev + 1),
  ];

  for (const [key, value] of ops) {
    if (!/^(main|item-[\w-]+)$/.test(key) || JSON.stringify(value).length > 450000) {
      return { status: 400, body: { error: 'invalid_op' } };
    }
    statements.push(
      value == null && !key.startsWith('item-feed-')
        ? db.prepare('DELETE FROM desk WHERE owner=? AND key=?').bind(owner, key)
        : db
            .prepare('INSERT OR REPLACE INTO desk(owner,key,value) VALUES (?,?,?)')
            .bind(owner, key, JSON.stringify(value))
    );
  }

  try {
    await db.batch(statements);
    return { status: 200, body: { rev: rev + 1 } };
  } catch (err) {
    if (/UNIQUE constraint failed/i.test(String(err))) {
      return { status: 409, body: { error: 'revision_conflict' } };
    }
    throw err;
  }
}
