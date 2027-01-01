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
- `vendor/supabase.js` — pinned Supabase browser client, served from this origin
- `_headers` — CSP and caching headers for static hosts
- `_redirects` — Netlify rewrite so `/privacy` opens the in-game privacy notice

## Run locally

A service worker and web manifest require HTTP(S), so don't open `index.html` with `file://`.

```bash
node tools/serve.js
# open http://127.0.0.1:4173
```

The dev server applies the same `_headers` rules as production, so CSP and caching behave locally. It refuses dotfiles such as `.git`.

The live site is deployed on Netlify, which applies `_headers` automatically. Netlify and Cloudflare Pages both support this file; GitHub Pages ignores it, so it should not be used without moving those headers into a meta tag or a proxy. HTTPS is required for service workers.

## Controls

- **Solo:** tap a teammate, swipe toward one, use the on-screen arrow pad, or press arrow keys / WASD.
- **Pause:** the pause button, or `P` / `Esc`.
- **Two players:** player 1 passes; player 2 drags inside the red defender zone on the right.
- **Settings:** sound, control style (arrow pad or joystick), and control side.

PWA shortcuts: `?play=1` starts solo, `?two=1` starts a local match, `?board=1` opens the scoreboard, `?rules=1` opens the weekly cup rules, `?privacy=1` or `/privacy` opens the privacy notice.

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

The menu shows a daily target derived from the Freetown date (UTC+0, 8–22 passes), so it changes at midnight Freetown time and is the same for everyone that day. Best and completion are stored in `localStorage` under `borfu-daily`; attempts are unlimited, and replaying keeps the same target.

Weeks are ISO weeks in Freetown time. The menu shows the current season plus your weekly best (`borfu-week`). The cup week itself is decided by the server.

## Accessibility and performance

Screens are rendered as a labelled modal dialog, and focus moves to the card heading when a screen opens. `Escape` closes sub-screens back to the menu. The canvas, nickname, and room-code inputs have accessible names, the streak is a polite live region, and reduced-motion preferences are respected.

The canvas only redraws while a game is running or after a state change or resize, so menus, pause screens, and results do not keep rendering frames.

## Weekly cup

The scoreboard's **This week** tab is the weekly cup. The highest streak from Monday 00:00 (Freetown time) wins a **7-day internet bundle** — Orange Kolat, or the Africell/QCell equivalent — activated on the winner's phone number.

- Entry is optional and free. After a run, **Enter** opens the cup form for a nickname and phone number. One entry per phone number per week; the best streak counts.
- Entries are **phone-linked, not phone-verified**. The first device to submit a number owns that week's entry. A different device cannot change the nickname or score. Ownership is still confirmed by hand before payout; there is no SMS OTP.
- Phone numbers are stored in a locked-down table and are never shown on the board. Only nickname, streak, and a short public tag (like `#a3f1`) are public.
- Ties go to whoever reached the score first, and the server decides the week, not the device clock.
- The cup is for Sierra Leone residents aged 18 or older only. The entry checkbox matches that rule.
- The full terms live behind **Weekly cup → Rules** on the menu. The privacy notice is on the main menu, the cup form, the rules, `?privacy=1`, and `/privacy`.

### Apply the cup migrations

Run the files in order:

1. `supabase/migrations/20261201000000_weekly_cup.sql` — tables, phone normalization, public board, last winner, admin winner lookup.
2. `supabase/migrations/20261206000000_cup_hardening.sql` — run tickets, real-time checks, per-device/IP limits, audit columns, tags, reserved names.
3. `supabase/migrations/20270101000000_security_review.sql` — pass logs, live checkpoints, server-issued run tokens, device-bound cup entries, committed attempt notes, all-time run tickets, and revoked unused table privileges.
4. `supabase/migrations/20270101120000_privacy_retention.sql` — 18+ rules version, contact-data retention, and a schedulable purge of old run tables.

Apply `20270101000000_security_review.sql` before deploying the matching client. The new client sends app version 3, a run token, and a pass log. Older cached clients receive HTTP `426` and must refresh. Apply `20270101120000_privacy_retention.sql` before merging the privacy client. When the migration lands, reload the app so the new `borfu-v28` service worker is picked up.

A browser game cannot be made perfectly cheat-proof. The server now rejects a waited ticket that has no pass timeline, and high streaks also need checkpoints that arrived during the run. A script that stays online and obeys those timing rules can still fabricate a log. Keep the manual winner check below.

`20261206000000_cup_hardening.sql` adds:

- `cup_runs` — a short-lived run ticket; `start_cup_run()` is called when a solo run starts
- `submit_cup_score(..., p_run, p_device, p_ver)` — requires a ticket from W50, checks wall-clock elapsed time, marks the ticket used, and rate-limits per phone, device, and hashed IP
- `cup_leaderboard()` — now includes the public tag
- `cup_winner()` — now includes the tag, `paid_before`, and `last_paid_at` for the 7-day cooldown
- audit columns: `consent_at`, `rules_version`, `verified_at`, `verified_by`, `paid_at`, `payout_ref`, `payout_note`
- reserved brand and admin names (Borfu, Orange, Africell, QCell, …) are rejected

### Monday payout

Pick the candidates with `cup_winner()`:

```sql
select * from cup_winner('2026-W49');
```

Before paying, verify the winner by hand:

1. Call or WhatsApp the number on the top entry and ask them to confirm the nickname, tag, and streak.
2. Ask for a short screen recording of a run, or watch one live. A top score that cannot be demonstrated is disqualified.
3. Check `paid_before` / `last_paid_at` for the 7-day activation cooldown.
4. Treat `ms / streak` below ~550ms as suspicious and review the top five.
5. Check conflicting claims with `select * from cup_conflicts('2026-W53');`.

Then activate the bundle (or send equivalent airtime if their number already has one) and record the payout:

```sql
update cup_entries
set verified = true,
    verified_at = now(),
    verified_by = 'your name',
    paid = true,
    paid_at = now(),
    payout_ref = 'Kolat receipt / airtime reference',
    payout_note = 'delivered by ...'
where id = <id>;
```

The "last week" line on the scoreboard updates automatically. The client stores the nickname, the last 3 digits of the number (`borfu-phone-tail`), and a random device id (`borfu-device`) in `localStorage`; the full number is never persisted.

### Privacy and retention

The in-game privacy notice lists every field the app stores. Phone numbers and other contact data are removed automatically on the schedule below; the notice does not offer a deletion contact.

`20270101120000_privacy_retention.sql` adds `cup_retain_personal_data()`:

- Unpaid cup entries: 30 days after the week ends, phone numbers, device ids, and IP hashes are replaced. Nickname, streak, and the public tag stay.
- Paid winners: the same contact fields stay 90 days after payout so a dispute can be checked, then they are removed. Nickname, streak, paid flags, `payout_ref`, `payout_note`, and `paid_at` stay.
- `cup_submissions` phones and device ids are anonymized after 30 days and the rows are deleted after 90 days. `cup_conflicts()` still returns those rows while they exist.
- `cup_runs`, `cup_checkpoints`, `cup_attempts`, `cup_notes`, and `score_runs` older than 2 days are deleted.

The weekly board, last-winner line, and `cup_conflicts()` do not need the phone number, so they keep working after anonymization.

Schedule the job once a day. If `pg_cron` is already enabled when the migration runs, it registers `borfu-retain-personal-data` at 03:15 UTC. Otherwise enable Cron, then run:

```sql
-- Dashboard: Integrations → Cron → enable pg_cron
-- or in the SQL editor:
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'borfu-retain-personal-data',
  '15 3 * * *',
  $$select public.cup_retain_personal_data()$$
);
```

To run a pass by hand:

```sql
select public.cup_retain_personal_data();
```

The function is not callable with the public anon key.

## Supabase

`app.js` contains a project URL and publishable key in the `SB` object. The app expects:

- a `scores` table with `nickname`, `streak`, `ms`, and `created_at` columns
- RPC functions `start_score_run(p_device)` and `submit_score(...)` with a run ticket, token, and pass log
- Realtime broadcast enabled for room channels
- `vendor/supabase.js` served from the same origin; the Content-Security-Policy in `_headers` no longer allows jsDelivr

The public key is safe to ship; the backend should not trust client input.

### Apply the security migration

The migration in `supabase/migrations/20261127000000_harden_scores.sql` adds:

- RLS on `scores` with public read access
- revoked direct `insert` / `update` / `delete` for `anon` and `authenticated`
- server-side validation of nickname, streak, and duration
- a minimum plausible time per pass (`streak * 250ms` originally; later migrations raise this)
- a per-nickname rate limit (5 submissions per 10 minutes), later joined by device and IP limits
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
npm run test:sql
```

`npm run test:sql` applies every migration to a local PostgreSQL database and checks the cup, privilege, score, and retention rules. It does not use the production project.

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
