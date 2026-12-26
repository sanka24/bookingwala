# Codex Evidence Pack — BookingWala

Submission evidence for the **GeeksforGeeks × OpenAI "Build with Codex" 1-month Build Challenge** (workshop attended 26 Dec 2026; deadline one month from workshop day).

- **Project:** BookingWala — booking system for small local service businesses
- **Live URL:** https://bookingwala-fawn.vercel.app (owner dashboard `/owner`, PIN-protected)
- **Repository:** https://github.com/sanka24/bookingwala (public, commit history visible)
- **Builder:** Sanket More (solo), Full Stack .NET Developer, Thane (W), Mumbai

## Honesty note on tools and models

This pack documents what was actually used, stage by stage. BookingWala was **not** originally built with Codex: it was built before the workshop with **Muse (Meta's personal AI agent) as building partner** to my own product logic, plus one improvement commit made with **Antigravity** (see Build stage). I attended the **Build with Codex workshop on 26 Dec 2026**, installed Codex CLI on Windows (npm `@openai/codex`, signed in with ChatGPT, default model left selected as instructed), and the workshop's way of working — *understand an unfamiliar app first, then make a tested fix* — is what I am now applying to this codebase. The next feature (owner blocked dates) is planned to be built **with Codex** against `AGENTS.md`, and this file will be updated with that session's evidence (prompts, diff, tests) before final submission. Nothing below claims Codex usage that did not happen.

## The problem (why this project)

Small service businesses in India — cab/tour operators, salons, clinics, coaching classes — take bookings inside WhatsApp chats. Bookings get buried, there is no advance payment, no-shows cost money, and owners have no record of who booked what. Existing WhatsApp automation tools charge ₹899–₹2,999/month and target bigger teams. BookingWala is the simple ₹499/month version: one customer link to book and pay a UPI advance directly to the owner, one private owner dashboard to manage everything, in the customer's own language (Hinglish / English / Hindi / Marathi). First pilot: a real tour operator (Pranika Tours & Travels); the product is generic for any booking-based business.

## Lifecycle stages and evidence

### 1. Understand
- Researched the micro-SaaS space and India SMB pain points (23 Dec 2026): WhatsApp booking chaos identified as the core problem; competitor pricing checked — WhatsApp automation at ₹899–₹2,999/month, leaving a gap for a simple ₹499 tool.
- Validation rule set before building: talk to businesses, get real yeses and an advance before a full SaaS. I chose to build a demo first, then a real pilot for one known business instead of a generic launch.
- Tool/model: Muse (research + synthesis) with web search; decision and product logic mine.

### 2. Plan
- Pilot-first scope: free UPI deep link + WhatsApp click-to-chat (₹0 running cost) before paid WhatsApp API / payment gateway / OTP.
- Two-link architecture planned: public customer page, PIN-protected owner dashboard; server-saved data so bookings are visible from any phone.
- Pricing logic: ₹499/month × 50 businesses ≈ ₹25,000/month.
- Tool/model: Muse for options and trade-offs; scope decisions mine.

### 3. Design
- Mobile-first customer flow: choose service → date/time → UPI advance (QR/deep link) → WhatsApp handoff; booking in under a minute.
- 4-language UI (Hinglish default, English, Hindi, Marathi) because local customers don't all read English — this is the feature commenters praised most on LinkedIn.
- Honest UI copy as a design rule: manual payment verification and tap-to-send WhatsApp are stated in the UI, never dressed up as automation.
- Tool/model: Muse built the UI to my specifications, iterated from my feedback (separate customer/owner views, language selector on both pages, analytics card).

### 4. Build
Built in small, separately tested increments (23–25 Dec 2026):
- Demo MVP (booking page, owner dashboard, simulated UPI/WhatsApp) → deployed live on Vercel.
- Real pilot: server-side storage (Vercel Blob), real UPI QR/deep link, WhatsApp click-to-chat, owner-editable services/prices/settings.
- Separate customer and owner views; owner can add/edit/deactivate/reorder destinations and edit prices/advance.
- Customer accounts: mobile + 4-digit PIN signup/login, My Bookings, cancel, UTR entry; owner customer list + PIN reset.
- 4-language i18n across both pages, including WhatsApp message templates.
- Website-views analytics in the owner dashboard (privacy-friendly hashed visitor IDs, no third-party tracker).
- Installable PWA (manifest, service worker that never caches API calls, install button, icons).
- **Antigravity commit `3d7930b` "New_changes" (25 Dec 2026)** — I made improvements in Antigravity and committed to GitHub: blob-list pagination (1000+ records), owner token login with lockout, past-date booking block, UPI/WhatsApp/review-link validation, QR endpoint restricted to UPI + own host, XSS escaping, CSV formula-injection guard, service-worker cache v2. Muse then reviewed the diff, deployed it live and tested it. This commit is visible in the repo history.
- Public GitHub repo created 25 Dec 2026 with a secrets audit before push (owner PIN only in Vercel env, real WhatsApp number replaced by placeholder in the public copy).

### 5. Test
- Every feature tested end-to-end on the live site before being announced: test booking → UTR save → owner status change → cancel visible to owner; second customer cannot see/cancel/UTR another's booking; wrong owner PIN rejected (401); unauthenticated booking rejected; PIN reset flow (old PIN blocked, temporary PIN login, new PIN set); language switching persists across pages; PWA manifest/service worker/icons served correctly; QR endpoint rejects external URLs.
- Test bookings/customers deleted after each test; real pilot data untouched.
- Known limitation stated openly: full visual checks are done on a real phone by me/the owner; some checks are API-level.

### 6. Deploy
- Live on Vercel: https://bookingwala-fawn.vercel.app — production deploys verified (pages, manifest, service worker, API auth behaviour) after each change.
- Public repo https://github.com/sanka24/bookingwala kept in sync with the live site (sanitized: no PIN, phone, or UPI).
- Build-in-public: LinkedIn launch post with 11-slide document (24 Dec 2026) and a feature series every 2–3 days (PWA post 26 Dec 2026; blocked dates, templates, repeat booking next). Only live, tested features are announced.

### 7. Operate
- Owner dashboard shows visits, unique visitors, signups and bookings — the pilot's real usage numbers.
- Daily checks of LinkedIn comments/stats with replies; honest reporting (growth in impressions, business enquiries still to come — not inflated).
- Pilot activation loop: real rates/UPI from the pilot owner, first real booking and feedback tracked.

### 8. Automate (roadmap, honestly labelled)
- Next feature — **owner blocked/unavailable dates** — planned to be built with **Codex** using `AGENTS.md` in this repo, following the workshop method: first ask Codex to explain the settings/booking flow (including the known gotcha that settings save rebuilds the whole object, so a new `blockedDates` field must be added there or it won't persist), then implement with server-side enforcement, 4-language strings, and live tests before deploy. Evidence from that session will be appended here.
- Later: salon/clinic templates, one-tap repeat booking, OTP login, payment gateway, WhatsApp Business API notifications, native app (React Native / Expo).

## Model and reasoning-effort discipline

- **Right tool per stage:** research/planning with a conversational agent + web search; code generation in small increments with review of every diff before deploy; Antigravity for my own hands-on improvement commit; Codex (default model, as the workshop instructed) for the upcoming feature against a written `AGENTS.md`.
- **Verification over trust:** no feature is called done from a model's say-so — live tests, wrong-PIN/unauthenticated checks, secrets grep before every public push, and read-back of pushed files.
- **Cost discipline:** ₹0 running cost for the pilot (free tiers, click-to-chat instead of paid APIs); paid pieces (OTP SMS, WhatsApp API, gateway) deferred until validation justifies them.
- **Honesty discipline:** demo vs real, manual vs automatic, and which AI built what are stated plainly in the UI, the README, LinkedIn posts, and this pack.

## Links

- Live pilot: https://bookingwala-fawn.vercel.app
- Owner dashboard: https://bookingwala-fawn.vercel.app/owner (PIN-protected; PIN not shared publicly)
- GitHub: https://github.com/sanka24/bookingwala
- Agent guidance: `AGENTS.md` in this repo

## Codex session evidence — owner blocked dates (26 Dec 2026)

After the GeeksforGeeks × OpenAI Build with Codex workshop on 26 Dec 2026,
Codex CLI was used in the BookingWala repository to build the
"owner blocked dates" feature.

- **Prompt summary:** Add owner blocked dates so customers cannot book
  unavailable dates. Store `blockedDates` in settings (default `[]`),
  include it in the settings-save rebuild in `api/data.js` with date
  validation, dedupe, sort and a 365-entry cap, reject blocked-date
  bookings server-side in `createBooking`, add owner dashboard
  add/list/remove UI, show a customer-page error before submit, add
  i18n strings in all 4 languages (Hinglish, English, Hindi, Marathi),
  match existing style with no new library/framework, and never read
  secrets or put real phone/PIN/UPI values in code.
- **Commit:** `06b9855` — "Add owner blocked dates feature with Codex"
  (4 files changed, 38 insertions, 2 deletions:
  `api/data.js`, `owner.html`, `index.html`, `i18n.js`).
- **Review:** Diff reviewed before deployment — settings-save rebuild
  includes `blockedDates`, validation/dedupe/sort/cap present,
  server-side rejection in `createBooking`, owner add/list/remove UI,
  customer UI error, 4-language i18n keys, no secrets/PIN/phone/UPI
  in the repo copy (placeholder WhatsApp number preserved in repo;
  live values kept only on the deployed site).
- **Deployment:** Reviewed code deployed to Vercel production
  (deployment `dpl_28mTHan3TLkyNGJ9DqTyoKi9DbQr`, READY,
  https://bookingwala-fawn.vercel.app).
- **Live tests (26 Dec 2026, all passed, test data cleaned up):**
  customer page, owner page, i18n, manifest and service worker all
  returned 200; settings loaded with `blockedDates: []` and 4 services;
  unauthenticated booking rejected (401); wrong owner PIN rejected
  (401); owner login succeeded; blocking a test future date saved
  correctly (duplicate/invalid entries filtered); booking on the
  blocked date was rejected server-side (400); booking on a normal
  date succeeded; test booking and test customer were deleted;
  original settings restored with `blockedDates: []`; owner logout
  succeeded.


## Post-workshop feature round — 26 Dec 2026 (Muse partner, honestly labelled)

After the blocked-dates Codex session, five more features were built
the same day with Muse as building partner (not Codex — stated
plainly so the evidence stays honest), reviewed, deployed live and
tested end to end:

1. **Tour / Salon / Clinic templates** — owner dashboard one-tap
   ready services; explicit confirm before replacing the services
   list, prices editable, and nothing goes live until Save Settings,
   so the live pilot's real services cannot be overwritten by a tap.
   `businessType` is preserved through the settings-save rebuild.
2. **One-tap repeat booking** — from My Bookings, pre-filled service
   and notes, new date/time asked; server-side ownership check,
   past-date and blocked-date rules enforced, current price/advance
   applied.
3. **Owner charts** — bookings and advance-received bars for the
   last 7 / 30 days, pure CSS bars from existing bookings data,
   cancelled bookings excluded.
4. **Customer ratings** — 1–5 stars + optional text, once per
   booking, only after the owner marks it completed; server-side
   ownership and status checks; owner sees average and review list.
5. **Owner search/filter** — bookings filtered client-side by
   name/mobile/booking ID, status and date.

- **Deployment:** Vercel production `dpl_8Ai5cMqx7uRvVd8qVeFgLMfay7mj`,
  https://bookingwala-fawn.vercel.app. All new UI strings added to
  `i18n.js` in 4 languages (230 keys, complete). No framework or
  library added; existing UI motion/effects, PWA, blocked dates and
  auth unchanged.
- **Live tests (26 Dec 2026, all passed, test data cleaned up):**
  customer/owner/i18n/manifest/service-worker 200 with new feature
  code live; unauthenticated booking 401; wrong owner PIN 401;
  owner login OK; salon template saved and visible in settings,
  then original settings restored exactly (verified deep-equal);
  test customer signup, booking, repeat booking linked to the
  original, repeat on past date rejected (400), rating before
  completion rejected (400), invalid stars rejected (400), rating
  after completion saved, double rating rejected (409), another
  customer's repeat/rating attempts blocked (404), repeat on a
  blocked date rejected (400); test bookings/customers deleted,
  final settings exact, booking/customer counts back to baseline,
  owner logout OK. Visual UI was verified by code markers and API
  tests, not by screenshot render.

## Prize-winning plan Phase 1 — 26 Dec 2026 (Muse partner, honestly labelled)

Challenge submitted 26 Dec 2026; submission is editable until the
~26 Jan 2027 deadline, so the entry keeps improving in phases.
Phase 1 (built with Muse as partner, not Codex — stated plainly):

1. **Automated tests** — `tests/bookingwala.test.js`, Node's built-in
   runner (`npm test`), zero new dependencies. 11 tests, all passing:
   date validation, blocked-dates normalisation + booking gate,
   rating rules (owner-only, completed-only, 1–5 stars, once),
   repeat-booking ownership, input regexes, settings-save regression
   guard (blockedDates/businessType survive the rebuild), i18n
   completeness (every key in 4 languages), and a no-secrets check
   on the repo copy. The pure validation helpers are extracted from
   `api/data.js` source so the real handler code is tested without
   refactoring the live backend.
2. **README polish** — Mermaid architecture diagram, tests section,
   current feature list, live/GitHub links, honest roadmap.
3. **Demo video script** — 2-minute shot list with Hinglish voiceover
   and English subtitles, prepared for recording.
4. **Codex next-feature prompt pack** — three paste-ready Codex prompts
   (tomorrow's-bookings reminder list, coupon codes, owner notes) so
   the next features are built with Codex and their evidence appended
   here per session.

Next phases: build those features with Codex (evidence per session),
activate the real pilot (owner UPI + first real bookings/ratings),
record the demo video, and update the submission before the deadline.

## Codex session 2 — Tomorrow's bookings reminder (26 Dec 2026)

Built by Sanket with Codex (default model, CLI) in the local
BookingWala folder, from the prepared prompt pack: a "Tomorrow's
bookings" section in the owner dashboard listing tomorrow's IST
bookings in time order (cancelled/completed excluded), showing
customer, service, time and advance status, with a WhatsApp
click-to-chat reminder pre-filled in the selected UI language
(owner taps Send; names escaped). Codex changed `owner.html` and
`i18n.js` (local commit `5a789ef`).

Integration note (honest): that local commit was based on an older
main and hit a merge conflict with the features shipped earlier the
same day (templates, repeat booking, ratings, charts, search,
UI effects). The merge was aborted locally and the same feature was
integrated onto the current codebase by Muse as partner, preserving
all current features, UI effects and 4 languages, with new strings
(`tomorrow_title`, `tomorrow_sub`, `tomorrow_none`,
`wa_tomorrow_msg`) in Hinglish/English/Hindi/Marathi.

- **Tests:** JS syntax checked; `npm test` 11/11 pass (including
  i18n completeness and no-secrets repo check).
- **Deployment:** Vercel production `dpl_Eqk5JngbxSZqHEHJbTnPW5CFL2Dk`,
  READY, https://bookingwala-fawn.vercel.app.
- **Live tests (26 Dec 2026, all passed, test data cleaned up):**
  customer/owner/i18n/manifest/service-worker 200 with the new
  section live; settings unchanged (deep-equal before/after);
  unauthenticated booking 401; wrong owner PIN 401; owner login OK;
  test customer booked for tomorrow (27 Dec 2026 IST) and the booking
  appeared in the owner list under the tomorrow filter logic
  (date = tomorrow IST, status not cancelled/completed); test
  booking and customer deleted; owner logout OK. Visual UI verified
  by code markers and API tests, not screenshot render.

## Codex session 3 — Coupon codes (26 Dec 2026)

Built by Sanket with Codex (default model, CLI) from the prepared
prompt pack, commit `389b3f1` ("Add coupon codes with Codex",
4 files: `api/data.js`, `index.html`, `owner.html`, `i18n.js`):
owner creates percent/flat discount coupons in the dashboard
(code, value, optional expiry, optional max uses, active toggle,
saved through the existing settings flow); customer enters an
optional coupon code while booking; the server validates the code
(active, not expired, uses remaining), applies the discount to the
service price while keeping the configured advance unchanged,
records coupon code + discount on the booking, and increments
usage. Repeat bookings receive no coupon and use the regular
price. Settings-save rebuild preserves coupons and carries prior
usage counts forward (owner cannot reset uses by re-saving). New
UI strings in all 4 languages (258 keys, complete).

Review fix by Muse as partner (honest): the public/customer
settings responses originally included the full coupon list, which
would have exposed every code to anyone. A `publicSettings()`
helper now strips `coupons` from public, booking, repeat and
my-bookings responses; only the owner dashboard/save responses
include coupons. No other behaviour changed.

- **Tests:** JS syntax checked (api, i18n, inline scripts);
  `npm test` 11/11 pass.
- **Deployment:** Vercel production `dpl_E68UWE9FQBQuGWyRjdsvU9EBeAdw`,
  READY, https://bookingwala-fawn.vercel.app.
- **Live tests (26 Dec 2026, all passed, test data cleaned up):**
  customer/owner/i18n/manifest/service-worker 200 with coupon code
  live; public settings contain no coupon list; unauthenticated
  booking 401; wrong owner PIN 401; owner login OK; test coupons
  created via owner save (10% percent + expired flat); public
  settings still expose neither list nor test code; test customer
  booking with the 10% coupon: price ₹3,500 → ₹3,150, discount
  ₹350, advance unchanged ₹500; wrong coupon rejected 400;
  expired coupon rejected 400; repeat booking charged full ₹3,500
  with no coupon/discount; test bookings and customer deleted;
  original settings restored exactly (deep-equal, coupons back to
  empty); booking/customer counts back to baseline (2/1); owner
  logout OK. Visual UI verified by code markers and API tests,
  not screenshot render.

## Codex session 4 — Private owner notes (26 Dec 2026)

Built by Sanket with Codex (default model, CLI) from the prepared
prompt pack, commit `01bb085` ("Add private owner notes with
Codex", 3 files: `api/data.js`, `owner.html`, `i18n.js`, +41/−6):
the owner dashboard shows an editable private note field on each
booking card (500-character limit, saved through the existing
owner-session check); the saved note renders escaped on the card.
A `publicBooking()` helper strips `ownerNote` from every customer
response — booking creation, repeat booking, my-bookings list,
rating, cancellation and UTR submission — so customers never see
the owner's private note. New UI strings in all 4 languages
(262 keys, complete).

Review by Muse as partner: owner-auth gate placement verified
(`saveBookingNote` sits below the owner-only check), 500-char
server limit, escaping via existing `esc()`, i18n completeness,
no secrets/PIN/phone/UPI in the repo copy (placeholder WhatsApp
only). No review fix was needed this session.

- **Tests:** JS syntax checked (api, i18n, inline scripts);
  `npm test` 11/11 pass.
- **Deployment:** Vercel production `dpl_D9Ae352PxRkq75Be2YGJAj3X1ytU`,
  READY, aliases https://bookingwala-fawn.vercel.app and
  bookingwala-sanka5.vercel.app. Live number/settings/data/PIN
  preserved; placeholder never deployed.
- **Live tests (26 Dec 2026, all passed, test data cleaned up):**
  customer/owner/i18n/manifest/service-worker 200 with note UI
  live; public settings exact vs before deploy; unauthenticated
  booking 401; wrong owner PIN 401; owner login OK; test customer
  signup + booking (creation response has no `ownerNote`);
  unauthenticated note save 401; note over 500 chars rejected 400;
  note saved and visible after owner list reload; customer
  my-bookings contains neither `ownerNote` nor the note text;
  test booking/customer deleted; counts back to baseline (2/1);
  owner settings and public settings exact after cleanup; owner
  logout OK. Visual UI verified by code markers and API tests,
  not screenshot render.

## UI round — demo-style landing hero (26 Dec 2026, Muse partner)

Dee asked for the live customer page to look as impressive as the
earlier demo Space. Muse as partner added a landing hero above the
real booking system: "Booking WhatsApp par, bina jhanjhat!"
headline, cab/tour/salon/clinic subtext, Book now + Owner dashboard
buttons, ₹499/month / advance / 10-minute-setup points, Cab-Tour /
Salon / Clinic preview buttons (preview text only — real Pranika
services unchanged), a WhatsApp phone preview clearly labelled as
a simulated preview, and a "Roz ki ye 4 pareshaaniyan?" problem
section. The live page is not labelled as a demo. All existing
functionality preserved (auth, booking, coupon, blocked dates,
repeat, rating, PWA, UI effects); 20 new i18n keys, 282 total,
all 4 languages complete.

- **Tests:** JS syntax checked (i18n + inline scripts);
  `npm test` 11/11 pass.
- **Deployment:** Vercel production `dpl_Dc6WBe6CSNdrVnNyEjfijAPbp9AG`,
  aliases https://bookingwala-fawn.vercel.app and
  bookingwala-sanka5.vercel.app. Live number/settings/data/PIN
  preserved; placeholder never deployed.
- **Live tests (26 Dec 2026, all passed, no test data created):**
  customer/owner/i18n/manifest/service-worker 200 with landing
  hero code live; public settings exact vs before deploy
  (Pranika Tours & Travels, 4 services, coupons not exposed);
  unauthenticated booking 401; wrong owner PIN 401. Visual UI
  verified by code markers and API tests, not screenshot render.

## UI round — pricing & FAQ section (26 Dec 2026, Muse partner)

Dee pointed out the demo Space's pricing/FAQ section was missing on
the live page. Muse as partner added it below the problem section:
"Daam seedha, koi chhupa charge nahi" headline, honest comparison
(₹899–₹2,999/month big WhatsApp tools vs BookingWala ₹499/month),
three FAQ cards (where payment goes, WhatsApp number unchanged,
~10-minute setup), and a BookingWala Plan card (₹499/month, ~₹17/day,
feature checklist, CTA scrolling to the booking form). Copy stays
honest: WhatsApp messages are one-tap sends, reminders are an owner
list with one-tap send, Google review is a request button — nothing
claims automatic sending. 21 new i18n keys, 303 total, all 4
languages complete. All existing functionality preserved.

- **Tests:** JS syntax checked (i18n + inline scripts);
  `npm test` 11/11 pass.
- **Deployment:** Vercel production `dpl_GJcaXTJTv32jDZU83v8hLqfnfbSd`,
  READY, aliases https://bookingwala-fawn.vercel.app and
  bookingwala-sanka5.vercel.app. Live number/settings/data/PIN
  preserved; placeholder never deployed.
- **Live tests (26 Dec 2026, all passed, no test data created):**
  customer/owner/i18n/manifest/service-worker 200 with pricing/FAQ
  code live; public settings exact vs before deploy;
  unauthenticated booking 401; wrong owner PIN 401. Visual UI
  verified by code markers and API tests, not screenshot render.
