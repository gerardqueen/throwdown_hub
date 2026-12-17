# Throwdown Hub

Competition management for functional fitness events, built for **GRAFT Events** to run their own calendar — Arnold Fitness Games qualifiers, The Castle Games, Mayhem, Rep It Out, Winter Soldiers and GRAFT Hybrid — and to host other organisers' events for a platform fee.

**Stack:** Next.js 15 (App Router, server actions) · Postgres + Drizzle ORM · Stripe (Checkout, subscriptions for instalments, Connect for other organisers) · Tailwind · Resend (email, optional) · Shopify storefront (merch, Shop Pay checkout).

---

## What it does

**Athletes**
- One account for every event; public profile with results history and podium count
- Register individuals, pairs, threes or fours — captains invite teammates by email; teammates join with one click
- Athlete details (DOB, emergency contact, gym, nation, Instagram, t-shirt), waiver acceptance, discount / gym codes
- Pay in full or by **instalments** (e.g. 3 × £130) via Stripe; Apple Pay / Google Pay / Link
- Dashboard: current, past (with placing) and **finals invitations**
- Online qualifiers: submit score + video for each released workout before the deadline; team qualifiers collect each member's score and total them
- See judge decisions, **appeal within 24 h**, pay the **£5 late / amendment fee** to reopen a workout
- Heat and lane assignments; edit team / swap teammates until the edit deadline; withdraw

**Judges**
- Video queue (only after each workout's deadline), embedded YouTube / Vimeo / Drive player
- Approve, penalise (%) or reject with a note — athlete is emailed; appeals queue to uphold or dismiss

**Judge scorecards (AI)**
- Saving a workout builds a printable judge scorecard from its description — Claude (default **Opus 5.5**) reads the movements, reps, loads, rounds, cap and tiebreak; without a key a built-in reader handles standard layouts
- Layout adapts: station checklist with tally boxes, running rep totals and split times (chippers / GRAFT Hybrid), round grids, AMRAP trackers, EMOM sheets, lift-attempt tables
- Organisers preview and correct it (plain-text editor), then print one A4 card per lane per heat — names, division, heat, lane and bib filled in — or blank cards
- Also fills in a workout's total reps for "CAP +" scoring

**Organisers**
- Events (in person or online qualifier, open or invite-only), copy an existing event to create the next edition
- Divisions (team size, gender, age / combined-age, price, instalments, capacity, competition day, standards)
- Workouts: for time, capped time (reps short), reps, load, distance, calories, points; tiebreaks; release / deadline; per-division; points weighting
- Scoring: points = placing (lowest wins, GRAFT default) or points table; ties share placings; overall ties on best finishes then final workout; withdrawals at the bottom
- Live leaderboards (auto-refresh on event day); qualifier scores hidden publicly until the deadline
- Floor score entry grid, heat generator (leaders in the last heat), schedule
- **Invitations:** map qualifier places to finals divisions (Elite 1–10, RX 11–30…), send in one click; unanswered invites expire after 7 days and cascade automatically; free higher-tier places promote the best athlete from the tier below
- Entries table: check-in, bibs, move division, withdraw, **one-click Stripe refunds**, complimentary entries, **CSV export** (incl. emergency contacts)
- Discount codes; **gym incentive** (every 5 athletes from a gym → a free entry code, automatically)
- Revenue dashboard; team roles (owner / admin / judge)

**Making money from it**
- Other gyms/organisers can run events on the platform. They connect their own Stripe account (Stripe Connect Express) and a **platform fee** (default 5%, `PLATFORM_FEE_BPS`) is taken automatically from each paid entry. GRAFT, as the home organiser, pays no fee. Superadmins add organisers in **Organiser → Settings**.

**Merch / Shop Pay**
- Products are pulled live from `SHOPIFY_STORE_DOMAIN` (GRAFT Gear) and shown on event pages and `/shop`. Buying happens on Shopify, so Shop Pay works exactly as it does today.
- Registrations themselves go through Stripe — Shop Pay can only be used inside Shopify checkout.

---

## Launch checklist (about 20 minutes)

1. **Database** — create a Postgres database (Neon, Supabase, Railway… the free tiers are fine to start). Copy its connection string.
2. **GitHub** — the code lives at github.com/gerardqueen/throwdown_hub (CI runs tests + build on every push).
3. **Vercel** — *Add New Project* → import the repo. Add environment variables from `.env.example`:
   - `DATABASE_URL`, `AUTH_SECRET` (run `openssl rand -base64 32`), `APP_URL` (e.g. `https://throwdownhub.com`)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (first organiser login)
   - `SHOPIFY_STORE_DOMAIN=graftgear.myshopify.com`
   - `CRON_SECRET` (any random string)
   - Leave Stripe blank for now → the site runs in **demo payments mode** (big yellow banner, no money taken).
4. **Create tables and load the GRAFT calendar** (from your machine, with the same `DATABASE_URL` in `.env`):
   ```bash
   npm install
   npm run db:setup        # creates tables + seeds 17 GRAFT events, invitation rules, admin login
   ```
   Set `SEED_DEMO=false` first if you don't want the clearly-labelled sample events (fake teams used to show leaderboards/judging). You can delete them later from the admin too.
5. **Domain** — in Vercel → Settings → Domains, add `throwdownhub.com` and follow the DNS instructions.
6. **Stripe (go live)**
   - Stripe Dashboard → Developers → API keys → copy the secret key into `STRIPE_SECRET_KEY`.
   - Developers → Webhooks → *Add endpoint* `https://throwdownhub.com/api/stripe/webhook` with events `checkout.session.completed`, `invoice.paid`, `charge.refunded`, `account.updated`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
   - To host other organisers: Stripe → Connect → enable **Express** accounts.
   - Redeploy. The demo banner disappears and payments are real. Use Stripe test keys first if you want to rehearse.
7. **AI scorecards (optional)** — create a key at console.anthropic.com, set `ANTHROPIC_API_KEY` (and a monthly spend limit there). Default model is `claude-opus-5-5`; set `SCORECARD_MODEL=claude-fable-5-2` for the most capable model. Roughly 3p (Opus) to 6p (Fable) per workout read.
8. **Email (optional but recommended)** — create a Resend account, verify the domain, set `RESEND_API_KEY` and `EMAIL_FROM`. Without it, emails are written to the server log.
9. Log in at `/login` with the admin details → **Organiser**. Check each event, confirm the drafts (see below) and add judges under **Settings → Team**.

### Things GRAFT needs to confirm before publishing
These are seeded as **drafts** or with placeholder numbers because they weren't published yet:
- **Mayhem 2027 — Pairs Finals**, **Rep It Out 2027 — Finals**, **Winter Soldiers 2027 — Pairs Finals**: dates/prices to confirm (draft, price £0).
- **Qualifying numbers** for every qualifier → finals rule (Admin → event → Invitations). Placeholders: Elite 1–10 / RX 11–30, others top 20–30.
- **Qualifier workouts** are placeholders ("Qualifier 1/2/3", scored as reps). Set the real score type and description before each release.
- **Trinity War** and **The Mixer** 2027 aren't listed yet — create them with *New event → copy from…*.

---

## Local development

```bash
cp .env.example .env          # set DATABASE_URL to a local Postgres
npm install
npm run db:setup              # tables + GRAFT calendar + sample data
npm run dev                   # http://localhost:3000
npm test                      # scoring engine unit tests
```
Sample athlete logins: `demo1@example.com` … `demo24@example.com`, password `demo-athlete`.

## Project map

| Path | What |
|---|---|
| `db/schema.ts` | Data model |
| `db/seed.ts` | GRAFT 2026–27 calendar, divisions, prices, invitation rules, sample data |
| `lib/scoring.ts` | Scoring engine (pure, unit-tested in `lib/scoring.test.ts`) |
| `lib/leaderboard.ts` | Loads entries/scores and builds division leaderboards |
| `lib/invitations.ts` | Qualifier → finals invitations, expiry and cascade |
| `lib/payments.ts` | Stripe checkout, instalments, late fees, refunds, Connect fees, demo mode |
| `lib/gym-incentive.ts` | Free-entry codes for gyms |
| `app/actions/*` | Server actions (auth, registration, athlete, judge, admin) |
| `app/api/stripe/webhook` | Payment fulfilment |
| `app/api/cron/invitations` | Daily invitation expiry at 06:00 UTC (`vercel.json`; Vercel's free plan allows one run a day, so an expired invite can take up to a day to pass on) |

## Notes
- Times are entered and shown in UK time (Europe/London).
- Password reset isn't built yet: an admin can create a complimentary entry for an athlete's email, but for now an athlete who forgets their password needs the reset added (planned: emailed magic link via Resend).
