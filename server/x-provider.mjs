/**
 * Pluggable X Provider adapter for TwitterAPI.io.
 * Reads TWITTERAPI_IO_KEY strictly from environment (.env), never hardcoded.
 */

const BASE = 'https://api.twitterapi.io/twitter';

function getApiKey() {
  return (process.env.TWITTERAPI_IO_KEY || '').trim();
}

export function isTwitterApiConfigured() {
  return Boolean(getApiKey());
}

function normalizeTweet(t) {
  const authorHandle = t?.author?.userName ? `@${t.author.userName}` : '';
  const url = t?.url || (t?.id ? `https://x.com/i/status/${t.id}` : '');
  const text = String(t?.text || '').replace(/\s+/g, ' ').trim();
  const title = text.length > 140 ? `${text.slice(0, 137)}…` : text;
  const created = t?.createdAt ? new Date(t.createdAt) : new Date();
  const iso = Number.isNaN(created.getTime()) ? new Date().toISOString() : created.toISOString();

  return {
    id: String(t?.id || ''),
    url,
    author: authorHandle,
    title,
    text,
    published: iso.slice(0, 10),
    likes: Number(t?.likeCount || 0),
    retweets: Number(t?.retweetCount || 0),
    replies: Number(t?.replyCount || 0),
    views: Number(t?.viewCount || 0),
  };
}

export async function searchTweetsViaTwitterApi({ query, queryType = 'Latest', limit = 20 }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('TWITTERAPI_IO_KEY is not configured in .env');
  }
  const url = `${BASE}/tweet/advanced_search?query=${encodeURIComponent(query)}&queryType=${encodeURIComponent(queryType)}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    headers: { 'X-API-Key': apiKey },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`TwitterAPI.io HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const tweets = Array.isArray(data?.tweets) ? data.tweets : [];
  return tweets.slice(0, limit).map(normalizeTweet).filter((x) => x.url && x.text);
}

export async function getUserTweetsViaTwitterApi({ userName, limit = 15 }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('TWITTERAPI_IO_KEY is not configured in .env');
  }
  const cleanUser = userName.replace(/^@/, '').trim();
  const url = `${BASE}/user/last_tweets?userName=${encodeURIComponent(cleanUser)}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    headers: { 'X-API-Key': apiKey },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`TwitterAPI.io HTTP ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const tweets = Array.isArray(data?.data?.tweets)
    ? data.data.tweets
    : Array.isArray(data?.tweets)
      ? data.tweets
      : [];
  return tweets.slice(0, limit).map(normalizeTweet).filter((x) => x.url && x.text);
}
