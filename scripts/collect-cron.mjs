#!/usr/bin/env node
/**
 * Scheduled collector trigger for VPS systemd timer (08:00 & 20:00 HKT).
 * Calls the local running Lens server's POST /api/collect endpoint.
 */
const base = (process.env.LENS_API_BASE || 'http://127.0.0.1:3456').replace(/\/$/, '');
const action = process.argv.includes('--initial') ? 'initial' : 'run';

async function main() {
  const started = Date.now();
  const res = await fetch(`${base}/api/collect`, {
    method: 'POST',
    signal: AbortSignal.timeout(120000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`[collect-cron] HTTP ${res.status}`, JSON.stringify(body));
    process.exit(1);
  }
  console.log(
    `[collect-cron] ok slot=${body.slot} stored=${body.stored} latest=${body.latest} ok=${body.ok} missing=${body.missing} elapsed=${Date.now() - started}ms`
  );
}

main().catch((err) => {
  console.error('[collect-cron] fatal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
