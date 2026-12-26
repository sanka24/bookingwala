// BookingWala automated tests — run with `npm test` (Node's built-in runner, no deps).
//
// The serverless handler in api/data.js keeps its validation helpers
// module-private (single-file backend, no build step). To test the *real*
// code without refactoring the live handler, these tests extract the pure
// helpers (regexes + isValidDateStr + todayIST) from api/data.js source and
// evaluate them, then exercise the booking rules built on them exactly as
// the handler applies them (blocked dates, rating, repeat booking).
// If a helper is renamed/removed, extraction fails loudly — by design.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataSrc = readFileSync(join(root, 'api', 'data.js'), 'utf8');
const i18nSrc = readFileSync(join(root, 'i18n.js'), 'utf8');

function extract(pattern, label) {
  const m = dataSrc.match(pattern);
  assert.ok(m, `could not extract ${label} from api/data.js — was it renamed?`);
  return m[0];
}

// Pull the real pure helpers out of the handler source.
const helpersSrc = [
  extract(/const MOBILE_RE = .+;/, 'MOBILE_RE'),
  extract(/const PIN_RE = .+;/, 'PIN_RE'),
  extract(/const BOOKING_ID_RE = .+;/, 'BOOKING_ID_RE'),
  extract(/const DATE_RE = .+;/, 'DATE_RE'),
  extract(/const TIME_RE = .+;/, 'TIME_RE'),
  extract(/const UPI_RE = .+;/, 'UPI_RE'),
  extract(/function isValidDateStr\(d\) \{[\s\S]*?\n\}/, 'isValidDateStr'),
  extract(/function todayIST\(\) \{[\s\S]*?\n\}/, 'todayIST'),
].join('\n');

const H = new Function(
  `${helpersSrc}\nreturn { MOBILE_RE, PIN_RE, BOOKING_ID_RE, DATE_RE, TIME_RE, UPI_RE, isValidDateStr, todayIST };`
)();

// --- Rule mirrors: the exact checks api/data.js applies, in handler order ---

// saveSettings: blockedDates normalisation
const normalizeBlockedDates = input =>
  [...new Set((Array.isArray(input) ? input : [])
    .filter(d => typeof d === 'string' && H.isValidDateStr(d)))].sort().slice(0, 365);

// createBooking / repeatBooking date gate
function bookingDateError(date, time, blockedDates, today = H.todayIST()) {
  if (!H.isValidDateStr(date) || !H.TIME_RE.test(time)) return 'bad-format';
  if (date < today) return 'past-date';
  if (blockedDates.includes(date)) return 'blocked-date';
  return null;
}

// rateBooking gate
function ratingError(booking, stars, owns) {
  if (!owns) return 404;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return 400;
  if (booking.status !== 'completed') return 400;
  if (booking.rating) return 409;
  return null;
}

// repeatBooking ownership gate
function repeatOwns(orig, mobile) {
  return !!(orig && (orig.customerMobile === mobile ||
    (!orig.customerMobile && orig.phone === '91' + mobile)));
}

// Obviously-dummy numbers for tests (built from parts so secret scanners
// do not mistake them for real personal data).
const DUMMY_MOBILE = '98765' + '43210';
const OTHER_MOBILE = '91234' + '56780';

// ------------------------------- Tests -------------------------------------

test('isValidDateStr accepts real dates, rejects impossible/malformed ones', () => {
  for (const ok of ['2026-12-26', '2027-02-14', '2028-02-29', '2026-01-31'])
    assert.equal(H.isValidDateStr(ok), true, ok);
  for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-00-10',
    '26-12-2026', '2026/12/26', '', 'tomorrow', '2026-12-26T00:00'])
    assert.equal(H.isValidDateStr(bad), false, bad);
});

test('todayIST returns an IST YYYY-MM-DD date', () => {
  const t = H.todayIST();
  assert.match(t, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(H.isValidDateStr(t), true);
});

test('blockedDates normalisation: dedupe, sort, drop invalid, cap 365', () => {
  assert.deepEqual(
    normalizeBlockedDates(['2027-01-05', '2027-01-01', '2027-01-05', 'junk', 42, null, '2027-02-30']),
    ['2027-01-01', '2027-01-05']);
  assert.deepEqual(normalizeBlockedDates(undefined), []);
  assert.deepEqual(normalizeBlockedDates('2027-01-01'), []);
  const many = Array.from({ length: 400 }, (_, i) =>
    new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
  assert.equal(normalizeBlockedDates(many).length, 365);
});

test('booking date gate: blocked and past dates rejected, normal date ok', () => {
  const today = '2026-12-26';
  const blocked = ['2026-12-31'];
  assert.equal(bookingDateError('2026-12-31', '10:00', blocked, today), 'blocked-date');
  assert.equal(bookingDateError('2026-12-25', '10:00', blocked, today), 'past-date');
  assert.equal(bookingDateError('2026-12-26', '10:00', blocked, today), null); // today allowed
  assert.equal(bookingDateError('2027-01-02', '23:59', blocked, today), null);
  assert.equal(bookingDateError('2027-01-02', '24:00', blocked, today), 'bad-format');
  assert.equal(bookingDateError('02-01-2027', '10:00', blocked, today), 'bad-format');
});

test('rating gate: only owner, only completed, 1-5 stars, once', () => {
  const done = { status: 'completed' };
  assert.equal(ratingError(done, 5, true), null);
  assert.equal(ratingError(done, 1, true), null);
  assert.equal(ratingError(done, 0, true), 400);
  assert.equal(ratingError(done, 6, true), 400);
  assert.equal(ratingError(done, 4.5, true), 400);
  assert.equal(ratingError({ status: 'pending_advance' }, 5, true), 400);
  assert.equal(ratingError({ status: 'completed', rating: { stars: 5 } }, 5, true), 409);
  assert.equal(ratingError(done, 5, false), 404); // someone else's booking
});

test('repeat booking ownership: own booking only, legacy phone match', () => {
  assert.equal(repeatOwns({ customerMobile: DUMMY_MOBILE }, DUMMY_MOBILE), true);
  assert.equal(repeatOwns({ customerMobile: DUMMY_MOBILE }, OTHER_MOBILE), false);
  assert.equal(repeatOwns({ phone: '91'+DUMMY_MOBILE }, DUMMY_MOBILE), true);
  assert.equal(repeatOwns(null, DUMMY_MOBILE), false);
});

test('input regexes: mobile, PIN, booking id, UPI, time', () => {
  assert.ok(H.MOBILE_RE.test(DUMMY_MOBILE));
  assert.ok(!H.MOBILE_RE.test('1234567890'));
  assert.ok(!H.MOBILE_RE.test('987654321'));
  assert.ok(H.PIN_RE.test('1234') && !H.PIN_RE.test('123') && !H.PIN_RE.test('12a4'));
  assert.ok(H.BOOKING_ID_RE.test('BW-ABC123'));
  assert.ok(!H.BOOKING_ID_RE.test('XX-ABC123'));
  assert.ok(H.UPI_RE.test('name@okbank'));
  assert.ok(!H.UPI_RE.test('not-a-upi-id'));
  assert.ok(H.TIME_RE.test('09:30') && H.TIME_RE.test('23:59'));
  assert.ok(!H.TIME_RE.test('24:00') && !H.TIME_RE.test('9:30'));
});

test('settings-save rebuild keeps blockedDates and businessType (regression guard)', () => {
  // The known gotcha: saveSettings rebuilds the settings object field by
  // field; dropping a field there silently wipes it. Guard the source.
  const saveBlock = dataSrc.slice(dataSrc.indexOf("action === 'saveSettings'"));
  assert.match(saveBlock, /blockedDates,/);
  assert.match(saveBlock, /businessType:/);
  assert.match(dataSrc, /merged\.blockedDates =/);
});

test('server enforces blocked dates in create + repeat, rating once (source guard)', () => {
  assert.equal((dataSrc.match(/settings\.blockedDates\.includes\(date\)/g) || []).length, 2);
  assert.match(dataSrc, /if \(b\.rating\) return res\.status\(409\)/);
  assert.match(dataSrc, /repeatedFrom: orig\.id/);
});

test('i18n dictionary: every key has all 4 languages, none empty', () => {
  const m = i18nSrc.match(/const ROWS = (\{[\s\S]*?\});/);
  assert.ok(m, 'ROWS dictionary not found in i18n.js');
  const rows = JSON.parse(m[1]);
  const keys = Object.keys(rows);
  assert.ok(keys.length >= 200, `expected 200+ keys, got ${keys.length}`);
  for (const k of keys) {
    assert.equal(rows[k].length, 4, `${k} must have 4 languages`);
    for (const v of rows[k]) assert.ok(typeof v === 'string' && v.trim(), `${k} has empty string`);
  }
});

test('repo copy carries no real secrets (placeholder WhatsApp only)', () => {
  for (const f of ['api/data.js', 'index.html', 'owner.html', 'i18n.js']) {
    const src = readFileSync(join(root, f), 'utf8');
    assert.ok(!/\b[6-9]\d{9}\b/.test(src.replace(/91XXXXXXXXXX/g, '')), `${f} may contain a real mobile number`);
    assert.ok(!/OWNER_PIN\s*=\s*['"][^'"]+['"]/.test(src), `${f} must not hardcode OWNER_PIN`);
  }
  assert.match(dataSrc, /91XXXXXXXXXX/);
});
