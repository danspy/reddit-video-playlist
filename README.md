# Reddit Video Playlist

Turn any subreddit's videos into a playable queue. Enter a subreddit, pick a sort, and it
builds a playlist from that subreddit's video posts (native Reddit video, YouTube,
Streamable, Gfycat/Redgifs, Imgur) that plays back-to-back in the browser.

See [CLAUDE.md](./CLAUDE.md) for the tech stack, key files, and known limitations
(notably: Reddit's anti-bot protection can block server-side requests — read that section
before assuming a fetch failure is a bug).

## Commands

| Command | Action |
| :--- | :--- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the dev server at `https://localhost:4321` |
| `npm run build` | Build to `./dist/` (Node standalone server) |
| `npm run preview` | Preview the production build locally |
| `npm run astro check` | Type-check the project |
