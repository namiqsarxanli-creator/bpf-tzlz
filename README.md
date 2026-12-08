# BPF & TZLZ 2026: event app

The phone web app for the **International Retail Forum & III Supply Chain Leaders Summit**
(Baku Congress Centre, 8 December 2026). Organiser: FACEMARK. Built and run by AIWorks.

Attendees open it in the phone browser (no install), in Azerbaijani, English or Russian.
It was live from late November through the event day, then shut down.

## What it does

| | |
|---|---|
| **Sign-in** | First time: a 6-digit code by e-mail, then the attendee sets a password. Later: e-mail + password. A forgotten password is reset with a new code. |
| **Programme** | Panels in two halls with speakers, times and a link to ask questions (Qmeter). |
| **My programme** | Attendees pick panels and are warned about overlaps. |
| **Networking** | Matches people by role, what they look for and offer, interests and shared panels, with a match score and the reasons. Search and filters. |
| **Meetings** | Request → accept / decline. Contact details (e-mail, phone, LinkedIn) appear only after acceptance. 20 requests a day, blocking. |
| **QR card** | Scan someone's card to open their profile and connect face to face. |
| **Live quiz** | Kahoot-style quiz on the hall screen: attendees join on their phones, answer against a timer, points for speed, top 5 and podium. |
| **Sponsors and feedback** | Sponsor pages with logos, and a feedback form. |
| **Organiser panel** (`/facemark`) | Its own sign-in. Registrations, interest in sessions, roles and interests, networking stats; editors for the programme, sponsors and quiz; feedback inbox. |

## How it was built and run

- **Stack:** Next.js 16 (App Router, server actions) · Drizzle ORM · PostgreSQL 17 (PGlite locally) · Tailwind 4 · Vitest.
- **Production:** Docker Compose on one DigitalOcean droplet. Caddy (HTTPS) in front of 4 app replicas, picked by DNS with least-connections and retries.
  Sized for the venue, where every attendee arrives from one Wi-Fi IP: per-IP limits are high, and real abuse limits sit on the account
  (codes per e-mail, tries per code, password guesses per name and IP).
- **E-mail:** sign-in codes go through Resend's batch endpoint from a short queue that keeps under the provider's rate limit.
  A batch refused because of one bad address is split in halves, so the others are not held up.
- **Live quiz:** server-sent events from one loop per process (a few small queries a second, however many phones watch), with a cached snapshot fallback for networks that hold streams back.
- **Load test** (before the event, on the smaller 2-vCPU server): 500 virtual users browsing at 40 requests/s with 0 errors (p50 0.47 s, p95 3.8 s); 200 sign-ins at once all succeeded.
- **Operations:**
  - backups every night, and every 30 minutes on the event day, each checked for completeness;
  - copies pulled to an off-site machine every day;
  - a monitor every 5 minutes with Telegram and e-mail alerts.

  Three days before the event the hosting server was deleted by mistake; the app was restored on a new server the same day from an off-site backup.
- **Security:** a source audit with sandboxed reproduction before the event. The one confirmed issue (a password lockout that revealed which accounts exist) was fixed and deployed, along with hardening of the mail queue, the quiz stream and QR links.
- **Event-day change** (a new interest option): rolled out by starting new replicas before stopping the old ones, with no failed requests.
- **Tests:** 87 Vitest tests (auth, rate limits, matching, meetings, the mail queue against a mock provider, the quiz, security regressions). CI runs lint, typecheck, tests and build.

## Run it locally

```
npm install
npm run dev              # http://localhost:3000, database in ./.data/pglite, codes printed to the console
npm test
npm run typecheck
npm run lint
npm run build
DATABASE_URL=pglite:./.data/dev npx tsx scripts/seed-demo.ts   # 8 demo attendees (@demo.invalid)
```

For a local production build (`next start`): `APP_SECRET=<32+ characters> MAIL_TRANSPORT=log`.
Organiser accounts: `node scripts/staff.mjs set|list|remove` (the password is read from stdin).

Schema changes: edit `src/db/schema.ts`, run `npm run db:generate`; migrations in `drizzle/` apply when the server starts.

`deploy/` holds the production Compose file, Caddyfile, backup and monitor scripts.
The app must be reachable only through the proxy: the client IP is taken from `X-Forwarded-For`
counted `TRUSTED_PROXY_HOPS` entries from the right (1 with Caddy alone).
