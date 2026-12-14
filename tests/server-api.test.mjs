import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server/index.mjs';

function tempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-v2-test-'));
  return { dir, dbPath: path.join(dir, 'test.db') };
}

test('Node 24 SQLite API: desk optimistic lock, summarize graceful fallback, and X ingest dedup', async () => {
  const { dir, dbPath } = tempDbPath();
  const { server, db } = createServer({ dbPath });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    // 2. Initial GET /api/desk returns rev=0
    const desk0 = await (await fetch(`${base}/api/desk`)).json();
    assert.equal(desk0.rev, 0);
    assert.deepEqual(desk0.items, []);

    // 3. POST /api/desk writes rev=1, duplicate rev=0 returns 409 conflict
    const write1 = await fetch(`${base}/api/desk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rev: 0,
        ops: [['item-manual-1', { id: 'manual-1', source: 'other', title: 'Test Item', url: 'https://example.com/a' }]],
      }),
    });
    assert.equal(write1.status, 200);
    assert.equal((await write1.json()).rev, 1);

    const conflict = await fetch(`${base}/api/desk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rev: 0,
        ops: [['item-manual-2', { id: 'manual-2', source: 'other', title: 'Conflict Item', url: 'https://example.com/b' }]],
      }),
    });
    assert.equal(conflict.status, 409);

    // 4. POST /api/summarize without LLM_API_KEY degrades gracefully (200, configured:false)
    const prevKey = process.env.LLM_API_KEY;
    delete process.env.LLM_API_KEY;
    try {
      const sumRes = await fetch(`${base}/api/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Agent Harness', summary: 'Checkpoints for long-running agents' }),
      });
      assert.equal(sumRes.status, 200);
      const sumBody = await sumRes.json();
      assert.equal(sumBody.configured, false);
    } finally {
      if (prevKey !== undefined) process.env.LLM_API_KEY = prevKey;
    }

    // 5. POST /api/x/ingest inserts unique X posts and skips duplicates
    const ingest1 = await fetch(`${base}/api/x/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        posts: [
          {
            url: 'https://x.com/karpathy/status/1234567890?s=20',
            author: 'karpathy',
            text: 'Agent harness and context engineering patterns for coding agents.',
            likes: 320,
          },
          {
            url: 'https://twitter.com/karpathy/status/1234567890',
            author: '@karpathy',
            text: 'Duplicate status link with different host should be deduplicated.',
          },
        ],
      }),
    });
    assert.equal(ingest1.status, 200);
    const ingest1Body = await ingest1.json();
    assert.equal(ingest1Body.added, 1);
    assert.equal(ingest1Body.duplicates, 1);

    // 6. Second identical push adds 0
    const ingest2 = await fetch(`${base}/api/x/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        posts: [
          {
            url: 'https://x.com/karpathy/status/1234567890',
            author: '@karpathy',
            text: 'Agent harness and context engineering patterns for coding agents.',
          },
        ],
      }),
    });
    assert.equal((await ingest2.json()).added, 0);

    // 7. Verify ingested X post appears in GET /api/desk
    const deskAfter = await (await fetch(`${base}/api/desk`)).json();
    const xItems = Object.values(deskAfter.data).filter((v) => v && v.source === 'x');
    assert.equal(xItems.length, 1);
    assert.equal(xItems[0].author, '@karpathy');

    // 8. POST /api/sync/import merges upstream Lens export losslessly (adds new + enriches empty summary/insight, never overwrites local note/star)
    const syncRes = await fetch(`${base}/api/sync/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            id: 'manual-1',
            source: 'other',
            title: 'Test Item',
            url: 'https://example.com/a',
            summary: '上游补充的一句话摘要',
            insight: '上游补充的推荐理由',
            star: true,
          },
          {
            id: 'upstream-x-1',
            source: 'x',
            author: '@Arindam_1729',
            title: 'Andrew Ng just released a new short course on Agent Harness Engineering',
            url: 'https://x.com/Arindam_1729/status/999888777',
            oneLiner: '作者介绍了吴恩达的 Agent Harness 工程短课',
            reason: '适合拿自己的调度器逐项核对模型调用、工具执行和终止条件。',
            rel: 99,
            topic: 'agent',
          },
        ],
      }),
    });
    assert.equal(syncRes.status, 200);
    const syncBody = await syncRes.json();
    assert.equal(syncBody.added, 1);
    assert.equal(syncBody.enriched, 1);

    const deskSynced = await (await fetch(`${base}/api/desk`)).json();
    assert.equal(deskSynced.data['item-manual-1'].summary, '上游补充的一句话摘要');
    assert.equal(deskSynced.data['item-manual-1'].insight, '上游补充的推荐理由');
    assert.equal(deskSynced.data['item-manual-1'].star, undefined); // local star NOT overwritten
    assert.equal(deskSynced.data['item-upstream-x-1'].summary, '作者介绍了吴恩达的 Agent Harness 工程短课');
    assert.equal(deskSynced.data['item-upstream-x-1'].insight, '适合拿自己的调度器逐项核对模型调用、工具执行和终止条件。');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
