# Borfu

![Tests](https://github.com/Benjamin-911/borfu/actions/workflows/test.yml/badge.svg)

**Live:** https://borfu.netlify.app

A lightweight, installable passing game. Keep the ball away from the defender in the middle and build your streak. Play solo, pass-and-play locally, or challenge a friend online with a room code.

## Files

- `index.html` — minimal page shell and DOM nodes
- `styles.css` — design tokens, cards, controls, responsive layout
- `app.js` — game loop, UI screens, input, Supabase/scoreboard, online rooms
- `audio.js` — embedded voice clips exposed as `window.BORFU_VOICE`
- `manifest.webmanifest`, `icon-192.png`, `icon-512.png` — PWA install assets
- `sw.js` — offline shell cache
- `_headers` — CSP and caching headers for static hosts

## Run locally

A service worker and web manifest require HTTP(S), so don't open `index.html` with `file://`.

```bash
node tools/serve.js
# open http://127.0.0.1:4173
```

The dev server applies the same `_headers` rules as production, so CSP and caching behave locally.

The live site is deployed on Netlify, which applies `_headers` automatically. Netlify and Cloudflare Pages both support this file; GitHub Pages ignores it, so it should not be used without moving those headers into a meta tag or a proxy. HTTPS is required for service workers.

## Controls

- **Solo:** tap a teammate, swipe toward one, use the on-screen arrow pad, or press arrow keys / WASD.
- **Pause:** the pause button, or `P` / `Esc`.
- **Two players:** player 1 passes; player 2 drags inside the red defender zone on the right.
- **Settings:** sound, control style (arrow pad or joystick), and control side.

PWA shortcuts: `?play=1` starts solo, `?two=1` starts a local match, `?board=1` opens the scoreboard.

## Supabase

`app.js` contains a project URL and publishable key in the `SB` object. The app expects:

- a `scores` table with `nickname`, `streak`, and `created_at` columns
- an RPC function `submit_score(p_nickname, p_streak, p_ms)`
- Realtime broadcast enabled for room channels

Keep RLS enabled, validate scores server-side, and rate-limit submissions. The public key is safe to ship; the backend should not trust client input.

## Tests

```bash
npm install
npx playwright install chromium
npm test
```

The Playwright harness starts its own static server and checks the main flows, deep links, navigation, console errors, and viewport overflow at several sizes. Screenshots are written to `test-results/screenshots`.

GitHub Actions runs the same suite on every push and pull request (`.github/workflows/test.yml`).

## Production audit

After deploying, run:

```bash
npm run audit:prod -- https://your-site.example
```

This checks HTTPS, the CSP header, cache headers, manifest and icons, service-worker registration, page errors, and horizontal overflow at a phone viewport. It exits non-zero if anything fails, so it can be wired into a deploy pipeline.
