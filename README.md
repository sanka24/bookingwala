# BookingWala

A simple online booking system for small local service businesses — tour and cab operators, salons, clinics, coaching classes, and any business that takes bookings. Customers book from one link, pay an advance by UPI, and the owner manages everything from a private dashboard. No bookings lost in WhatsApp chats.

**Live pilot:** https://bookingwala-fawn.vercel.app
**Owner dashboard:** https://bookingwala-fawn.vercel.app/owner (PIN-protected)
**Code:** https://github.com/sanka24/bookingwala

> Screenshots: open the live pilot link above on a phone — the customer booking page, language selector (Hinglish / English / हिंदी / मराठी) and installable PWA are best seen live. The owner dashboard needs the owner's PIN, so it is not screenshotted publicly.
>
> AI agents and contributors: read [`AGENTS.md`](AGENTS.md) first. Build-challenge evidence (lifecycle stages, tools/models used): [`CODEX_EVIDENCE.md`](CODEX_EVIDENCE.md).

## Features

- **Customer booking page** — pick a service/destination, date and time, book in under a minute
- **Customer login** — mobile number + 4-digit PIN signup/login, "My Bookings" with cancel and UTR entry
- **UPI advance** — QR code and UPI deep link; advance goes directly to the owner, no commission
- **WhatsApp handoff** — booking details open pre-filled in WhatsApp (click-to-chat)
- **Owner dashboard** — bookings, statuses, advance totals, customer list with PIN reset, CSV export
- **Owner-editable everything** — services/destinations, prices, advance amounts, business details, UPI ID
- **4 UI languages** — Hinglish, English, Hindi (हिंदी), Marathi (मराठी)
- **Business templates** — one-tap Tour / Salon / Clinic ready services in the owner dashboard (confirm first, prices editable, live only after Save Settings)
- **Owner blocked dates** — block unavailable dates; customers cannot book them (server-enforced)
- **One-tap repeat booking** — customers rebook from My Bookings with a new date/time
- **Customer ratings** — 1–5 stars + optional text after a completed booking; owner sees average and reviews
- **Bookings chart + search/filter** — last 7/30 days bookings and advance bars; search by name/mobile/ID, filter by status/date
- **Website views analytics** — visits, unique visitors, signups and bookings in the dashboard
- **Installable PWA** — add to home screen like an app, no Play Store needed
- **Security** — PINs stored as salted scrypt hashes, session tokens hashed server-side, login lockout after repeated wrong PINs

## Architecture

```mermaid
flowchart LR
  C[Customer phone<br/>index.html + i18n.js] -->|book / login / rate| API[api/data.js<br/>Vercel serverless]
  O[Owner dashboard<br/>owner.html, PIN] -->|settings / bookings| API
  API --> B[(Vercel Blob<br/>settings, bookings,<br/>customers, analytics)]
  C -->|UPI QR / deep link| U[Owner UPI<br/>advance, no commission]
  C -->|click-to-chat| W[WhatsApp<br/>pre-filled booking]
  API --> Q[api/qr.js<br/>UPI + site QR only]
```

Zero-build by design: plain HTML/CSS/JS, one serverless backend file,
JSON in Vercel Blob. Server-side validation, ownership checks, hashed
PINs/tokens and lockouts live in `api/data.js` — never only in the browser.
The service worker never caches `/api/*`, so rates/bookings are always live.

## Tests

```bash
npm test
```

Node's built-in test runner, no extra dependencies — 11 tests covering
date validation, blocked-dates normalisation and booking gate, rating
rules, repeat-booking ownership, input regexes, the settings-save
regression guard, i18n completeness (every key in all 4 languages) and
a no-secrets check on the repo copy.

## Tech

- HTML / CSS / JavaScript (no framework)
- Node.js serverless functions on Vercel (`api/`)
- Vercel Blob for data storage (bookings, settings, customers, analytics)
- Deployed on Vercel

## Setup

1. Deploy this folder to Vercel.
2. Create a Vercel Blob store and connect it to the project.
3. Set these environment variables in Vercel (names only — never commit values):

   - `OWNER_PIN` — PIN for the owner dashboard
   - `BLOB_READ_WRITE_TOKEN` — provided automatically when the Blob store is connected

4. Open `/owner`, log in with the PIN, and set your business name, services, prices and UPI ID.
5. Share the customer link (or its QR code from the dashboard) with customers.

Note: the default WhatsApp number in the code is a placeholder (`91XXXXXXXXXX`) — set the real owner number from the dashboard settings.

## Roadmap

- Real pilot activation: owner UPI ID + first real bookings/ratings
- More features built with Codex, evidence appended per session
  (see [`CODEX_EVIDENCE.md`](CODEX_EVIDENCE.md))
- OTP login, payment gateway, and WhatsApp Business API notifications
- Native app (React Native / Expo), Android first

Built by Sanket More — my own logic, AI as building partner.
