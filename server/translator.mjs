import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.join(__dirname, '.translation-cache.json');
const MAX_CACHE_ENTRIES = 2500;

const cache = new Map();
let cacheLoaded = false;
let saveTimer = null;

function hashKey(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
}

export function detectLang(text = '') {
  if (!text) return 'en';
  const cjkMatches = text.match(/[\u4e00-\u9fff]/g) || [];
  const latinMatches = text.match(/[A-Za-z]/g) || [];
  const total = cjkMatches.length + latinMatches.length;
  if (total === 0) return 'en';
  return cjkMatches.length / total >= 0.2 ? 'zh' : 'en';
}

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf-8');
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string' && v.trim()) {
          cache.set(k, v);
        }
      }
    }
  } catch {
    // Cache file does not exist yet
  }
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    try {
      // Keep most recent entries within cap
      const entries = [...cache.entries()].slice(-MAX_CACHE_ENTRIES);
      const obj = Object.fromEntries(entries);
      await fs.writeFile(CACHE_FILE, JSON.stringify(obj), 'utf-8');
    } catch {
      // Ignore disk write errors
    }
  }, 1500);
}

function getCached(text) {
  return cache.get(hashKey(text));
}

function setCached(text, translated) {
  if (!translated || !translated.trim()) return;
  cache.set(hashKey(text), translated.trim());
  if (cache.size > MAX_CACHE_ENTRIES + 200) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  scheduleSave();
}

function isValidTranslation(out) {
  if (!out || typeof out !== 'string') return false;
  const trimmed = out.trim();
  if (!trimmed) return false;
  if (/MYMEMORY WARNING/i.test(trimmed)) return false;
  if (/QUERY LENGTH LIMIT/i.test(trimmed)) return false;
  return true;
}

async function callMyMemory(text, timeoutMs = 5500) {
  const cleaned = text.trim();
  if (!cleaned) return '';
  // MyMemory GET limit is ~500 bytes; keep UTF-8 query safely under 460 chars
  const safeText = cleaned.length > 420 ? `${cleaned.slice(0, 417)}...` : cleaned;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    safeText
  )}&langpair=en|zh-CN`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'AI-Daily-Hot/1.0',
      Accept: 'application/json',
    },
  });
  if (!res.ok) throw new Error(`Translate HTTP ${res.status}`);
  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (!isValidTranslation(translated)) {
    throw new Error('Invalid translation response');
  }
  return translated.trim();
}

export async function translateSingleEnToZh(text) {
  await ensureCacheLoaded();
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (detectLang(clean) === 'zh') return clean;

  const hit = getCached(clean);
  if (hit) return hit;

  try {
    const out = await callMyMemory(clean);
    if (out) {
      setCached(clean, out);
      return out;
    }
  } catch {
    // Silent fallback
  }
  return '';
}

async function runPool(tasks, concurrency = 5) {
  let idx = 0;
  async function worker() {
    while (idx < tasks.length) {
      const current = idx++;
      await tasks[current]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
}

/**
 * Translates a list of English texts using newline-packed batches (for short texts)
 * plus concurrent single calls for longer texts, backed by persistent disk cache.
 */
export async function translateManyEnToZh(texts, { concurrency = 5 } = {}) {
  await ensureCacheLoaded();
  const results = new Map();
  const uncachedShort = [];
  const uncachedLong = [];
  const seen = new Set();

  for (const raw of texts) {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);

    if (detectLang(clean) === 'zh') {
      results.set(clean, clean);
      continue;
    }
    const hit = getCached(clean);
    if (hit) {
      results.set(clean, hit);
      continue;
    }

    if (clean.length <= 140) {
      uncachedShort.push(clean);
    } else {
      uncachedLong.push(clean);
    }
  }

  // Pack short strings into <= 380 char batches
  const batches = [];
  let currentBatch = [];
  let currentLen = 0;
  for (const s of uncachedShort) {
    if (currentBatch.length > 0 && currentLen + s.length + 1 > 380) {
      batches.push(currentBatch);
      currentBatch = [];
      currentLen = 0;
    }
    currentBatch.push(s);
    currentLen += s.length + 1;
  }
  if (currentBatch.length > 0) batches.push(currentBatch);

  const tasks = [];

  for (const batch of batches) {
    tasks.push(async () => {
      if (batch.length === 1) {
        const out = await translateSingleEnToZh(batch[0]);
        if (out) results.set(batch[0], out);
        return;
      }
      try {
        const joined = batch.join('\n');
        const translatedBlock = await callMyMemory(joined, 6500);
        const lines = translatedBlock
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === batch.length) {
          for (let i = 0; i < batch.length; i++) {
            setCached(batch[i], lines[i]);
            results.set(batch[i], lines[i]);
          }
          return;
        }
      } catch {
        // Fallback to single translations below
      }
      for (const s of batch) {
        const out = await translateSingleEnToZh(s);
        if (out) results.set(s, out);
      }
    });
  }

  for (const longText of uncachedLong) {
    tasks.push(async () => {
      const out = await translateSingleEnToZh(longText);
      if (out) results.set(longText, out);
    });
  }

  if (tasks.length > 0) {
    await runPool(tasks, concurrency);
  }

  return results;
}

function splitGitHubTitle(item) {
  if (item.source === 'github' && item.title.includes(' — ')) {
    const idx = item.title.indexOf(' — ');
    return {
      prefix: item.title.slice(0, idx + 3),
      body: item.title.slice(idx + 3).trim(),
    };
  }
  return { prefix: '', body: item.title };
}

function applyTranslationsToItems(items, translatedMap) {
  for (const item of items) {
    if (item.lang === 'zh') continue;
    const { prefix, body } = splitGitHubTitle(item);
    const cleanBody = body.replace(/\s+/g, ' ').trim();
    const cleanSummary = (item.summary || '').replace(/\s+/g, ' ').trim();

    const zhBody = translatedMap.get(cleanBody) || getCached(cleanBody);
    if (zhBody) {
      item.titleZh = prefix ? `${prefix}${zhBody}` : zhBody;
    }
    const zhSummary = translatedMap.get(cleanSummary) || getCached(cleanSummary);
    if (zhSummary) {
      item.summaryZh = zhSummary;
    }
  }
}

/**
 * Enriches feed items with language detection + EN->ZH bilingual fields.
 * Translates the top `immediateLimit` English items immediately and kicks off
 * background translation for the remainder so subsequent calls hit disk cache.
 */
export async function enrichItemsWithTranslation(items, { immediateLimit = 22 } = {}) {
  await ensureCacheLoaded();

  for (const item of items) {
    const { body } = splitGitHubTitle(item);
    item.lang = detectLang(`${body} ${item.summary}`);
    if (item.lang === 'zh') {
      item.titleZh = item.title;
      item.summaryZh = item.summary;
    }
  }

  const englishItems = items.filter((i) => i.lang === 'en');

  // Apply any already-cached translations to ALL items first (0ms)
  applyTranslationsToItems(englishItems, new Map());

  // Immediately translate top priority items that aren't cached yet
  const priorityItems = englishItems.slice(0, immediateLimit);
  const priorityTexts = [];
  for (const item of priorityItems) {
    const { body } = splitGitHubTitle(item);
    if (!item.titleZh) priorityTexts.push(body);
    if (!item.summaryZh && item.summary) priorityTexts.push(item.summary);
  }

  if (priorityTexts.length > 0) {
    const map = await translateManyEnToZh(priorityTexts, { concurrency: 6 });
    applyTranslationsToItems(priorityItems, map);
  }

  // Kick off non-blocking background translation for the remaining items
  const remainingItems = englishItems.slice(immediateLimit);
  const remainingTexts = [];
  for (const item of remainingItems) {
    const { body } = splitGitHubTitle(item);
    if (!item.titleZh) remainingTexts.push(body);
    if (!item.summaryZh && item.summary) remainingTexts.push(item.summary);
  }

  if (remainingTexts.length > 0) {
    void translateManyEnToZh(remainingTexts, { concurrency: 3 })
      .then((map) => applyTranslationsToItems(remainingItems, map))
      .catch(() => {});
  }

  return items;
}

export async function translateItemsOnDemand(rawItems = []) {
  await ensureCacheLoaded();
  const texts = [];
  for (const item of rawItems.slice(0, 12)) {
    const { body } = splitGitHubTitle(item);
    if (body && detectLang(body) === 'en') texts.push(body);
    if (item.summary && detectLang(item.summary) === 'en') texts.push(item.summary);
  }
  const map = await translateManyEnToZh(texts, { concurrency: 5 });
  const out = {};
  for (const item of rawItems.slice(0, 12)) {
    const { prefix, body } = splitGitHubTitle(item);
    const cleanBody = (body || '').replace(/\s+/g, ' ').trim();
    const cleanSummary = (item.summary || '').replace(/\s+/g, ' ').trim();
    const zhBody = map.get(cleanBody) || getCached(cleanBody);
    const zhSummary = map.get(cleanSummary) || getCached(cleanSummary);
    out[item.id] = {
      titleZh: zhBody ? `${prefix}${zhBody}` : undefined,
      summaryZh: zhSummary || undefined,
    };
  }
  return out;
}
