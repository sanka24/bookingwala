# AGENTS.md — BookingWala

Guidance for AI coding agents (Codex, Muse, Antigravity, Cursor, etc.) and human contributors working in this repository.

## Project overview

BookingWala is a booking system for small local service businesses in India — tour and cab operators, salons, clinics, coaching classes, gyms, photographers, home services, and any business that takes bookings. The problem it solves: bookings get lost inside WhatsApp chats, owners have no advance payment, no record, and no-shows cost them money.

- **Customer page** (`/`): pick a service/destination, date and time, pay an advance by UPI (QR / deep link, money goes directly to the owner, no commission), then send the booking to the owner on WhatsApp (click-to-chat, pre-filled).
- **Customer accounts**: mobile number + 4-digit PIN signup/login (no OTP in the pilot), "My Bookings" with cancel and UTR entry.
- **Owner dashboard** (`/owner`, PIN-protected): bookings and statuses, advance totals, customer list with PIN reset, CSV export, website-views analytics, and full editing of services/destinations, prices, advance amounts, business details and UPI ID.
- **4 UI languages**: Hinglish, English, Hindi (हिंदी), Marathi (मराठी).
- **Installable PWA**: add to home screen like an app.

**Live pilot:** https://bookingwala-fawn.vercel.app (owner dashboard at `/owner`, PIN-protected — the PIN is never in this repo).

The first pilot business is a tour operator; the product is deliberately generic so any booking-based business can use it. Price point planned: ₹499/month per business.

## Architecture

Deliberately simple, zero-build, low-cost stack:

| Piece | Implementation |
|---|---|
| Frontend | Plain HTML/CSS/JavaScript, no framework, no build step |
| Customer page | `index.html` |
| Owner dashboard | `owner.html` (rewritten from `/owner` via `vercel.json`) |
| Translations | `i18n.js` — shared dictionary, 4 languages |
| Backend | Node.js serverless functions on Vercel: `api/data.js` (all data operations), `api/qr.js` (UPI/booking QR generation) |
| Storage | Vercel Blob — JSON blobs for bookings, settings, customers, sessions, analytics |
| PWA | `manifest.webmanifest`, `sw.js`, `icons/` |
| Hosting | Vercel |

Key design decisions:

- **No framework, no build step** — any small change ships by deploying the folder; keeps cost at ₹0 on free tiers for the pilot.
- **Server-side enforcement** — auth, ownership checks (a customer can only see/cancel/UTR their own bookings), validation and lockouts live in `api/data.js`, never only in the browser.
- **PIN security** — customer PINs stored only as per-user salted scrypt hashes; session tokens random with only the hash stored server-side; 5 wrong PINs = 15-minute lockout. Owner login issues a hashed session token (24h) with the same lockout.
- **Manual payment verification (pilot)** — UPI advance goes straight to the owner; the customer enters the UTR and the owner verifies manually. The UI says this honestly. Payment gateway is roadmap, not current behaviour.
- **WhatsApp click-to-chat** — no WhatsApp Business API cost in the pilot; messages are pre-filled and the user taps Send. UI never claims automatic sending.
- **Service worker safety** — `sw.js` never caches `/api/*` or non-GET requests, so bookings/rates/UPI are always live; navigations are network-first with cache only as offline fallback.

## How to run / deploy

There is no local build. To deploy your own instance:

1. Deploy this folder to Vercel.
2. Create a Vercel Blob store and connect it to the project.
3. Set environment variables in Vercel (names only — never commit values):
   - `OWNER_PIN` — PIN for the owner dashboard
   - `BLOB_READ_WRITE_TOKEN` — provided automatically when the Blob store is connected
4. Open `/owner`, log in with the PIN, set business name, services, prices, advance amounts and UPI ID.
5. Share the customer link (or its QR code from the dashboard).

Syntax-check JavaScript before deploying, e.g. `node --check api/data.js`.

## Conventions for agents

- **Read before editing.** `api/data.js` is the single backend entry point; understand its action routing and auth checks before changing behaviour.
- **Settings save rebuilds the whole settings object.** When adding a new settings field (e.g. blocked dates), add it to the save path as well, or it will silently not persist. This exact gotcha was found during review — do not reintroduce it.
- **Every UI string goes through `i18n.js`** in all 4 languages (Hinglish, English, Hindi, Marathi). Do not hardcode user-facing text in `index.html`/`owner.html`. User-entered content (business name, service names, notes) is not translated.
- **Escape user content** when rendering (XSS): names, notes and service descriptions are user input.
- **Validate on the server**: dates (no past-date bookings), time format, UPI ID format, WhatsApp number (10–15 digits with country code), review-link URL scheme. Client validation is UX only.
- **Honest UI copy**: never claim OTP, automatic WhatsApp sending, automatic payment confirmation, or features that are not live and tested.
- **Small, reviewable changes**: one feature per commit, clear commit message, test the live behaviour after deploy (customer flow, owner login, wrong-PIN rejection, booking create/cancel) and clean up any test data.
- **Do not break the pilot**: a real business uses the live site. Prefer additive changes; keep existing bookings/settings compatible.

## Security rules — non-negotiable

- **Never commit secrets or personal data**: no owner PIN, no real phone/WhatsApp numbers, no real UPI IDs, no tokens, no `.env` files. The WhatsApp number in this repo is a placeholder (`91XXXXXXXXXX`); the real number lives only in live dashboard settings. Environment variable **names** may be documented; **values** never.
- Before every push, grep the diff for PINs, phone numbers and UPI IDs.
- QR endpoint (`api/qr.js`) only generates QR codes for UPI links and this site's own URLs — keep that restriction.
- CSV export must keep its formula-injection guard.
- Do not weaken auth: hashed PINs/tokens, lockouts, ownership checks and server-side validation stay.

## Lifecycle stages (Understand → Automate)

How this project moves through the eight lifecycle stages; detail and evidence in `CODEX_EVIDENCE.md`.

1. **Understand** — problem researched from real small-business pain (WhatsApp booking chaos); competitor pricing checked (WhatsApp automation tools at ₹899–₹2,999/month leave a ₹499 gap).
2. **Plan** — pilot-first scope: one real business, free UPI + click-to-chat before paid APIs; validation before full SaaS.
3. **Design** — two-link model (customer page / owner dashboard), 4-language UI for local customers, mobile-first.
4. **Build** — demo → real pilot in small tested increments (auth, languages, analytics, PWA, security hardening).
5. **Test** — end-to-end live tests per feature (booking, UTR, cancel, PIN reset, lockout, wrong-PIN rejection), test data cleaned up.
6. **Deploy** — Vercel production, public GitHub repo kept in sync (sanitized), LinkedIn build-in-public series.
7. **Operate** — owner dashboard analytics (visits, signups, bookings), daily comment/stats checks, real pilot feedback loop.
8. **Automate** — blocked dates, templates, repeat booking, ratings, charts and search/filter are live; roadmap: OTP login, payment gateway, WhatsApp Business API notifications, native app (React Native / Expo).

## Roadmap

- Done: owner blocked dates (built with Codex, 26 Dec 2026), Tour/Salon/Clinic templates, one-tap repeat booking, customer ratings, owner charts and booking search/filter
- OTP login, payment gateway, WhatsApp Business API
- Native app (React Native / Expo), Android first

Built by Sanket More — my own logic, AI as building partner.
