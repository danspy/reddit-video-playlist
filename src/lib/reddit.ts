import type { FetchSubredditVideosResult, RedditListingResponse, Sort, TimeWindow } from '../types';
import { normalizePost } from './video-sources';
import { getAccessToken } from './reddit-oauth';

// Runs server-side only (called from src/actions/index.ts). A client-side fetch was tried
// first but Reddit's .json endpoints send no Access-Control-Allow-Origin header, so the
// browser hard-blocks reading the response via CORS regardless of origin — this has to be
// server-to-server. See CLAUDE.md "Known limitations" for the flip side of that trade-off.
const PUBLIC_BASE = 'https://www.reddit.com';
const OAUTH_BASE = 'https://oauth.reddit.com';
const MAX_PAGES = 5;
const PAGE_SIZE = 100;
const CACHE_TTL_MS = 60_000;

export class RedditNotFoundError extends Error {}
export class RedditPrivateError extends Error {}
export class RedditRateLimitError extends Error {
  retryAfterSec?: number;
  constructor(message: string, retryAfterSec?: number) {
    super(message);
    this.retryAfterSec = retryAfterSec;
  }
}
export class RedditFetchError extends Error {}
export class RedditBlockedError extends Error {}

interface FetchSubredditVideosInput {
  subreddit: string;
  sort: Sort;
  timeWindow?: TimeWindow;
  limit: number;
  after?: string | null;
}

const cache = new Map<string, { expires: number; result: FetchSubredditVideosResult }>();

function cacheKey(input: FetchSubredditVideosInput): string {
  return `${input.subreddit}:${input.sort}:${input.timeWindow ?? ''}:${input.limit}:${input.after ?? ''}`;
}

function userAgent(): string {
  return import.meta.env.REDDIT_USER_AGENT ?? 'web:reddit-video-playlist:v1.0 (by /u/replace-me)';
}

async function fetchListingPage(
  subreddit: string,
  sort: Sort,
  timeWindow: TimeWindow | undefined,
  after: string | null,
): Promise<RedditListingResponse> {
  const params = new URLSearchParams({ raw_json: '1', limit: String(PAGE_SIZE) });
  if (after) params.set('after', after);
  if (sort === 'top' && timeWindow) params.set('t', timeWindow);

  const ua = userAgent();
  const token = await getAccessToken(ua);

  // OAuth calls hit oauth.reddit.com with a Bearer token and no .json suffix (the OAuth
  // API returns JSON natively). Falls back to the public, unauthenticated .json endpoint
  // when no REDDIT_CLIENT_ID/SECRET are configured.
  const url = token
    ? `${OAUTH_BASE}/r/${subreddit}/${sort}?${params}`
    : `${PUBLIC_BASE}/r/${subreddit}/${sort}.json?${params}`;
  const headers: HeadersInit = token
    ? { 'User-Agent': ua, Authorization: `Bearer ${token}` }
    : { 'User-Agent': ua };

  const res = await fetch(url, { headers });

  if (res.status === 404) throw new RedditNotFoundError(`r/${subreddit} doesn't exist`);
  if (res.status === 403) {
    // Reddit's real API always answers errors as JSON. An HTML body on a 403 means Reddit's
    // anti-bot layer intercepted the request before it reached the API — not that the
    // subreddit itself is private/banned. See CLAUDE.md "Known limitations."
    const isHtml = (res.headers.get('content-type') ?? '').includes('text/html');
    if (isHtml) {
      throw new RedditBlockedError(
        "Reddit is blocking this server's requests (anti-bot protection) — this isn't specific to r/" + subreddit,
      );
    }
    throw new RedditPrivateError(`r/${subreddit} is private, banned, or quarantined`);
  }
  if (res.status === 429) {
    const retryAfter = res.headers.get('Retry-After');
    throw new RedditRateLimitError(
      'Reddit is rate-limiting requests — try again shortly',
      retryAfter ? Number(retryAfter) : undefined,
    );
  }
  if (!res.ok) {
    throw new RedditFetchError(`Couldn't reach Reddit (status ${res.status})`);
  }

  return res.json() as Promise<RedditListingResponse>;
}

export async function fetchSubredditVideos(
  input: FetchSubredditVideosInput,
): Promise<FetchSubredditVideosResult> {
  const key = cacheKey(input);
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.result;

  const items: FetchSubredditVideosResult['items'] = [];
  let after: string | null = input.after ?? null;
  let exhausted = false;

  for (let page = 0; page < MAX_PAGES && items.length < input.limit; page++) {
    const listing = await fetchListingPage(input.subreddit, input.sort, input.timeWindow, after);
    for (const child of listing.data.children) {
      const item = normalizePost(child.data);
      if (item) items.push(item);
      if (items.length >= input.limit) break;
    }
    after = listing.data.after;
    if (!after) {
      exhausted = true;
      break;
    }
  }

  const result: FetchSubredditVideosResult = { items, nextAfter: after, exhausted };
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, result });
  return result;
}
