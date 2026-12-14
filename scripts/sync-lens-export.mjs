#!/usr/bin/env node
/**
 * One-click sync helper: pushes an exported Lens-*.json (from ChatGPT Sites Lens)
 * into your Los Angeles VPS Lens instance via POST /api/sync/import.
 *
 * Usage:
 *   1. Keep SSH tunnel open: ssh -L 3456:127.0.0.1:3456 root@67.209.176.31
 *   2. Run without args (auto-picks newest Lens-*.json in Downloads):
 *        node scripts/sync-lens-export.mjs
 *      Or pass an explicit file path:
 *        node scripts/sync-lens-export.mjs C:\Users\andmi\Downloads\Lens-2026-12-14.json
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const endpoint = (process.env.LENS_SYNC_URL || 'http://127.0.0.1:3456/api/sync/import').trim();
const token = (process.env.X_INGEST_TOKEN || '').trim();

function findLatestExport() {
  const downloads = path.join(os.homedir(), 'Downloads');
  if (!fs.existsSync(downloads)) return null;
  const candidates = fs
    .readdirSync(downloads)
    .filter((name) => /^Lens-.*\.json$/i.test(name))
    .map((name) => {
      const full = path.join(downloads, name);
      return { full, mtimeMs: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.full || null;
}

async function main() {
  const filePath = process.argv[2] ? path.resolve(process.argv[2]) : findLatestExport();
  if (!filePath || !fs.existsSync(filePath)) {
    console.error('未找到可同步的 Lens-*.json 文件。请先在线上 Lens 导出 JSON，或显式传入文件路径。');
    process.exit(1);
  }

  console.log(`[sync-lens] Reading ${filePath}`);
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(raw);

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Ingest-Token'] = token;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(parsed),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[sync-lens] Failed (HTTP ${res.status}):`, out);
    process.exit(1);
  }
  console.log(
    `[sync-lens] OK -> added=${out.added}, enriched=${out.enriched}, skipped=${out.skipped}, invalid=${out.invalid}, rev=${out.rev}`
  );
}

main().catch((err) => {
  console.error('[sync-lens] Error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
