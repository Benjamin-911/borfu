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
- `og.png` — 1200×630 link preview image for WhatsApp, Facebook, and X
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

PWA shortcuts: `?play=1` starts solo, `?two=1` starts a local match, `?board=1` opens the scoreboard, `?rules=1` opens the weekly cup rules.

## Tutorial

The first time someone plays solo, a short interactive tutorial runs on the real pitch:

1. A scripted demo passes the ball a few times and shows the defender.
2. The player is asked to make a pass themselves.
3. Short steps explain the streak, the defender, and the controls.

It can be skipped at any point, and replayed from **How to play → Tutorial**. The completion flag is stored in `localStorage` under `borfu-tutorial`.

## Install app

The menu shows an install card when the browser offers `beforeinstallprompt`, or when the device is iOS and the app is not already running standalone. Tapping it opens the native install prompt; iOS gets **Add to Home Screen** instructions instead. The card is hidden in standalone mode and after `appinstalled`. On short landscape screens it collapses to an **Install app** button so the menu still fits.

## Share card

After a solo run, **Share streak** opens a preview of a generated 1080×1080 result card. The card is drawn on a canvas with the streak, best, nickname, and a challenge link. **Share** sends the JPEG through the Web Share API when the browser supports files; otherwise it saves the image. **Save image** downloads it directly. The card is cached per run so it is only drawn once.

## Daily challenge and seasons

The menu shows a daily target derived from the local date (8–22 passes), so it changes at midnight and is the same for everyone that day. Best and completion are stored in `localStorage` under `borfu-daily`; attempts are unlimited, and replaying keeps the same target.

Weeks are ISO weeks. The scoreboard's **This week** view filters from Monday 00:00 local, and the menu shows the current season plus your local weekly best (`borfu-week`).

## Accessibility and performance

Screens are rendered as a labelled modal dialog, and focus moves to the card heading when a screen opens. `Escape` closes sub-screens back to the menu. The canvas, nickname, and room-code inputs have accessible names, the streak is a polite live region, and reduced-motion preferences are respected.

The canvas only redraws while a game is running or after a state change or resize, so menus, pause screens, and results do not keep rendering frames.

## Weekly cup

The scoreboard's **This week** tab is the weekly cup. The highest streak from Monday 00:00 (Freetown time) wins a **7-day internet bundle** — Orange Kolat, or the Africell/QCell equivalent — activated on the winner's phone number.

- Entry is optional and free. After a run, **Enter** opens the cup form for a nickname and phone number. One entry per phone number per week; the best streak counts.
- Phone numbers are stored in a locked-down table and are never shown on the board. Only nickname and streak are public.
- Ties go to whoever reached the score first, and the server decides the week, not the device clock.
- The full terms live behind **Weekly cup → Rules** on the menu.

### Apply the cup migration

`supabase/migrations/20261201000000_weekly_cup.sql` adds:

- `cup_entries` (private, holds phone numbers) and `cup_attempts` (per-phone rate limiting)
- `submit_cup_score()` — normalizes Sierra Leone numbers to `232XXXXXXXX`, validates the run, rate-limits per phone, and keeps the week's best streak
- `cup_leaderboard()` — the public top 20 with the tie-break
- `cup_last_winner()` — last paid winner, for the scoreboard banner
- `cup_winner()` — admin-only top 5 with phone numbers; not callable with the public key

Apply it in the Supabase dashboard (SQL editor) or with `supabase db push`.

### Monday payout

Pick the candidates with `cup_winner()`:

```sql
select * from cup_winner('2026-W49');
```

Contact the top entry on the number they entered, activate the bundle (or send equivalent airtime if their number already has one), then mark it paid:

```sql
update cup_entries set verified = true, paid = true where id = <id>;
```

The "last week" line on the scoreboard updates automatically. The client keeps the last nickname and number in `localStorage` (`borfu-name`, `borfu-phone`) to prefill the form.

## Supabase

`app.js` contains a project URL and publishable key in the `SB` object. The app expects:

- a `scores` table with `nickname`, `streak`, `ms`, and `created_at` columns
- an RPC function `submit_score(p_nickname, p_streak, p_ms)`
- Realtime broadcast enabled for room channels

The public key is safe to ship; the backend should not trust client input.

### Apply the security migration

The migration in `supabase/migrations/20261127000000_harden_scores.sql` adds:

- RLS on `scores` with public read access
- revoked direct `insert` / `update` / `delete` for `anon` and `authenticated`
- server-side validation of nickname, streak, and duration
- a minimum plausible time per pass (`streak * 250ms`)
- a per-nickname rate limit (5 submissions per 10 minutes)
- indexes for the weekly and all-time leaderboard queries

Apply it in the Supabase dashboard (SQL editor) or with the CLI:

```bash
supabase db push
```

Submissions fail with HTTP `422` for invalid scores and `429` when rate limited; the game shows a matching message.

## Tests

```bash
npm install
npx playwright install chromium
npm test
```

The Playwright harness starts its own static server and checks the main flows, deep links, navigation, console errors, and viewport overflow at several sizes. Screenshots are written to `test-results/screenshots`.

GitHub Actions runs the same suite on every push and pull request (`.github/workflows/test.yml`).

### Online tests

The online suite uses the real Supabase project, so it is opt-in:

```bash
ONLINE_TESTS=1 npx playwright test tests/online.spec.js
```

It opens two browser contexts, creates a room, joins it, starts a round, and checks the disconnect message.

## Production audit

After deploying, run:

```bash
npm run audit:prod -- https://your-site.example
```

This checks HTTPS, the CSP header, cache headers, manifest and icons, service-worker registration, page errors, and horizontal overflow at a phone viewport. It exits non-zero if anything fails, so it can be wired into a deploy pipeline.
