#!/usr/bin/env node
/**
 * Local helper to push locally captured X posts (JSON file or stdin) to your Lens VPS.
 * Usage:
 *   1. Open SSH tunnel: ssh -L 3456:127.0.0.1:3456 root@67.209.176.31
 *   2. Run: node scripts/push-x-to-vps.mjs ./x-posts.json [--summarize]
 *
 * Expected JSON format (array or { posts: [...] }):
 *   [{ "url": "https://x.com/karpathy/status/...", "author": "@karpathy", "text": "...", "likes": 120 }]
 */
import fs from 'node:fs';

const fileArg = process.argv.find((a, idx) => idx >= 2 && !a.startsWith('--'));
const autoSummarize = process.argv.includes('--summarize');
const endpoint = (process.env.LENS_INGEST_URL || 'http://127.0.0.1:3456/api/x/ingest').trim();
const token = (process.env.X_INGEST_TOKEN || '').trim();

async function readInput() {
  if (fileArg) {
    return fs.readFileSync(fileArg, 'utf-8');
  }
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf-8');
}

async function main() {
  const raw = (await readInput()).trim();
  if (!raw) {
    console.error('Usage: node scripts/push-x-to-vps.mjs <posts.json> [--summarize]');
    process.exit(1);
  }
  const parsed = JSON.parse(raw);
  const posts = Array.isArray(parsed) ? parsed : parsed.posts;
  if (!Array.isArray(posts) || posts.length === 0) {
    console.error('Input JSON must be a non-empty array or { "posts": [...] }');
    process.exit(1);
  }

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Ingest-Token'] = token;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ posts, autoSummarize }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Ingest failed (HTTP ${res.status}):`, out);
    process.exit(1);
  }
  console.log('Push succeeded:', JSON.stringify(out));
}

main().catch((err) => {
  console.error('Push error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
