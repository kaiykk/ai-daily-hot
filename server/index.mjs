import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './env.mjs';
import { getDb } from './db.mjs';
import { handleDeskGet, handleDeskPost } from './desk.mjs';
import { handleCollectGet, handleCollectPost } from './collect.mjs';
import { getSummarizeStatus, summarizeItem } from './summarize.mjs';
import { handleXIngestPost, handleXFetchPost } from './x-ingest.mjs';
import { handleSyncImportPost } from './sync.mjs';

loadEnv();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3456);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw Object.assign(new Error('payload_too_large'), { status: 413 });
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  return raw ? JSON.parse(raw) : {};
}

async function serveStatic(res, reqPath) {
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(data);
  } catch {
    try {
      const indexHtml = await fs.readFile(path.join(DIST_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexHtml);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Frontend not built yet. Run "npm run build" or "npm run dev".');
    }
  }
}

export function createServer({ dbPath } = {}) {
  const db = getDb(dbPath);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

    try {
      if (url.pathname === '/api/health') {
        const llm = await getSummarizeStatus(db);
        sendJson(res, 200, {
          ok: true,
          service: 'lens-ai-daily-v2',
          now: new Date().toISOString(),
          llmConfigured: llm.configured,
        });
        return;
      }

      if (url.pathname === '/api/desk') {
        if (req.method === 'GET') {
          const out = await handleDeskGet(db, url);
          sendJson(res, out.status, out.body);
          return;
        }
        if (req.method === 'POST') {
          if (
            req.headers['sec-fetch-site'] === 'cross-site' ||
            !String(req.headers['content-type'] || '').startsWith('application/json')
          ) {
            sendJson(res, 403, { error: 'forbidden' });
            return;
          }
          const body = await readJsonBody(req);
          const out = await handleDeskPost(db, body);
          sendJson(res, out.status, out.body);
          return;
        }
      }

      if (url.pathname === '/api/collect') {
        if (req.method === 'GET') {
          const out = await handleCollectGet(db, url);
          sendJson(res, out.status, out.body);
          return;
        }
        if (req.method === 'POST') {
          if (
            req.headers['sec-fetch-site'] === 'cross-site' ||
            !String(req.headers['content-type'] || '').startsWith('application/json')
          ) {
            sendJson(res, 403, { error: 'forbidden' });
            return;
          }
          const body = await readJsonBody(req);
          const out = await handleCollectPost(db, body);
          sendJson(res, out.status, out.body);
          return;
        }
      }

      if (url.pathname === '/api/summarize/status' && req.method === 'GET') {
        sendJson(res, 200, await getSummarizeStatus(db));
        return;
      }

      if (url.pathname === '/api/summarize' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await summarizeItem(db, body);
        sendJson(res, out.status, out.body);
        return;
      }

      if (url.pathname === '/api/x/ingest' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await handleXIngestPost(req, db, body);
        sendJson(res, out.status, out.body);
        return;
      }

      if (url.pathname === '/api/x/fetch' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await handleXFetchPost(req, db, body);
        sendJson(res, out.status, out.body);
        return;
      }

      if (url.pathname === '/api/sync/import' && req.method === 'POST') {
        const body = await readJsonBody(req, 15 * 1024 * 1024);
        const out = await handleSyncImportPost(req, db, body);
        sendJson(res, out.status, out.body);
        return;
      }

      await serveStatic(res, url.pathname);
    } catch (err) {
      const status = err?.status || 500;
      console.error('[lens-v2] request error:', err);
      sendJson(res, status, {
        error: 'internal_error',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return { server, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { server } = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`[lens-v2] Server listening on http://${HOST}:${PORT}`);
  });
}
