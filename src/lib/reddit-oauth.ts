// Optional: app-only OAuth (client_credentials grant) against Reddit's sanctioned developer
// API. Entirely optional — src/lib/reddit.ts falls back to the unauthenticated public JSON
// endpoint when no credentials are configured. See CLAUDE.md "Known limitations" for why
// this exists: the unauthenticated path is subject to Reddit's anti-scraping bot detection,
// while the OAuth token endpoint (tested directly) answers with a normal JSON error rather
// than an anti-bot block page, suggesting authenticated traffic takes a different path.
const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';

let cachedToken: { value: string; expires: number } | null = null;

export function hasOAuthCredentials(): boolean {
  return Boolean(import.meta.env.REDDIT_CLIENT_ID && import.meta.env.REDDIT_CLIENT_SECRET);
}

export async function getAccessToken(userAgent: string): Promise<string | null> {
  const clientId = import.meta.env.REDDIT_CLIENT_ID;
  const clientSecret = import.meta.env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (cachedToken && cachedToken.expires > Date.now()) return cachedToken.value;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent,
    },
    body: 'grant_type=client_credentials',
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Reddit OAuth token request failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  return cachedToken.value;
}
