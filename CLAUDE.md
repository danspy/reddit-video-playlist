# Reddit Video Playlist — CLAUDE.md

## What this project is

A single-page Astro app: enter a subreddit, it fetches that subreddit's video posts from
Reddit's public JSON API and plays them back-to-back as a queue — a "playlist distilled
from Reddit." No account, no persistence, no video merging — it's a client-side player
queue over a server-fetched list of posts.

## Tech stack

- **Astro** with `output: 'server'` + `@astrojs/node` adapter
- **TailwindCSS v4** via `@tailwindcss/vite`
- **@vitejs/plugin-basic-ssl** — HTTPS dev server (required so `preview.innovativstud.io`,
  which reverse-proxies to `https://127.0.0.1:4321`, can reach this app's dev server)
- No database, no auth, no Astro Actions beyond the single Reddit-fetch action

## Dev server

```bash
npm run dev
# Opens at https://localhost:4321 (self-signed cert — accept the browser warning)
# Also reachable at https://preview.innovativstud.io while this is the running dev server
```

## Build

```bash
npm run build
# Produces dist/ with a node standalone server (dist/server/entry.mjs)
```

## Key files

| File | Purpose |
|------|---------|
| `src/lib/reddit.ts` | Server-side fetch + pagination + typed errors + 60s in-memory cache |
| `src/lib/reddit-oauth.ts` | Optional app-only OAuth token fetch (`client_credentials` grant) |
| `src/lib/video-sources.ts` | `normalizePost()` — turns a raw Reddit post into a playable `PlaylistItem` |
| `src/actions/index.ts` | The one Astro Action: `fetchSubredditVideos` |
| `src/components/playlist/SubredditForm.astro` | Input + sort/time-window/limit controls, calls the action |
| `src/components/playlist/PlaylistPlayer.astro` | Queue UI, stage swapping per source, auto-advance, load-more |
| `src/types.ts` | `PlaylistItem`, source/sort/time-window types, Reddit response shapes |

## Video source support matrix

| Source | Detection | Auto-advance | Notes |
|---|---|---|---|
| Reddit native (v.redd.it) | `is_video: true` | `ended` event | No audio in most browsers — see limitations |
| YouTube | oembed provider | YT IFrame API `ENDED` state | |
| Streamable | oembed provider | none (manual) | No public "ended" event without their SDK |
| Gfycat / Redgifs | oembed provider | native if resolves to `.mp4`, else manual | Gfycat's API shut down in 2023 — some links are stale |
| Imgur | domain + `.gifv`/`.mp4`/`.webm` | `ended` event | Albums/galleries are skipped, not a single video |
| Direct `.mp4`/`.webm` link | URL suffix | `ended` event | |

## Known limitations

- **No audio on v.redd.it in most browsers.** Reddit serves video and audio as separate
  DASH tracks; only Safari's native HLS support (`hls_url`) merges them. Everywhere else
  the player falls back to the video-only `fallback_url` and shows a "no audio" badge.
  True audio/video muxing is out of scope for v1.
- **Streamable / legacy Gfycat have no reliable auto-advance** — only Prev/Next.
- **Quarantined subreddits are inaccessible.** Reddit requires a logged-in, opted-in
  account for those; this app is intentionally unauthenticated (public JSON only), so
  quarantined subs will always 403. NSFW posts in *non-quarantined* subreddits work fine
  — nothing in `normalizePost()` filters on `over_18`.
- **Reddit's bot-detection can block the unauthenticated path outright.** Confirmed on
  this host: every dynamic Reddit endpoint hit *unauthenticated* (`www.reddit.com`,
  `old.reddit.com`) returns a `403` "Robot"/anti-bot page — even with a full browser-style
  header set — while static files like `/robots.txt` pass. Since a full Chrome fingerprint
  via Playwright hit the same wall, this looks like a TLS-fingerprint/IP-reputation block
  on datacenter traffic, not a header or User-Agent problem.
  `src/lib/reddit.ts` distinguishes this case (HTML body on a 403) from a genuinely
  private/banned subreddit (JSON body on a 403) and surfaces an accurate message rather
  than blaming the subreddit.
  - **Fix: set `REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET`** (see `.env.example`). When
    present, `src/lib/reddit.ts` authenticates via `src/lib/reddit-oauth.ts`
    (`client_credentials` grant) and calls `oauth.reddit.com` with a Bearer token instead
    of the public `.json` endpoint. Verified directly: Reddit's OAuth token endpoint
    (`/api/v1/access_token`) answers with a normal JSON `401` for bad credentials, not the
    anti-bot HTML page — its infrastructure is not behind the same block, since it's
    Reddit's sanctioned developer route rather than anonymous scraping traffic. Get
    credentials by creating a **script**-type app at reddit.com/prefs/apps (client ID is
    the string under the app name, secret is labeled "secret"). Without credentials, the
    app still runs — it just falls back to the unauthenticated path, which may or may not
    be blocked depending on the host.
  - **Client-side fetch is not a workaround for the above.** It was tried and reverted:
    Reddit's `.json` endpoints send no `Access-Control-Allow-Origin` header, so browsers
    hard-block reading the response via CORS regardless of the visitor's network or the
    server's reputation. The fetch has to stay server-side.
- **Browser autoplay policy:** audio-on autoplay requires a prior user gesture. Submitting
  the subreddit form satisfies this for the first item; later auto-advances inherit that
  activation.

## Deploy

`deploy/reddit-video-playlist.service` (systemd, port 4333) and `deploy/Caddyfile.snippet`
(`reddit-playlist.dev.innovativstud.io`) are prepared but **not installed/applied** — that
requires copying the build to `/srv/previews/reddit-video-playlist/`, enabling the systemd
unit, and appending the Caddy snippet to `/etc/caddy/Caddyfile`, all of which need explicit
approval before touching shared infrastructure.
