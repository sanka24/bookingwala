import { put, get, list, del } from '@vercel/blob';
import crypto from 'node:crypto';

const DEFAULT_SETTINGS = {
  configured: false,
  businessName: 'Pranika Tours & Travels',
  carDetails: 'Hyundai Aura (Petrol + CNG + AC)',
  whatsappNumber: '91XXXXXXXXXX',
  upiId: '',
  payeeName: 'Pranika Tours & Travels',
  reviewLink: '',
  blockedDates: [],
  coupons: [],
  businessType: 'tour',
  services: [
    { id: 'mumbai-pune', name: 'Mumbai to Pune', desc: 'One way / return — Hyundai Aura (Petrol + CNG + AC)', price: 2500, advance: 500, active: true },
    { id: 'airport', name: 'Airport Pickup / Drop', desc: 'Mumbai Airport pickup ya drop', price: 1200, advance: 300, active: true },
    { id: 'konkan', name: 'Konkan Trip', desc: 'Konkan tour package — route ke hisaab se rate confirm hoga', price: 6000, advance: 1000, active: true },
    { id: 'shirdi-nashik', name: 'Shirdi – Nashik', desc: 'Shirdi / Nashik darshan trip', price: 5500, advance: 1000, active: true }
  ]
};

async function readJson(path) {
  try {
    const r = await get(path, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return null;
    const text = await new Response(r.stream).text();
    return JSON.parse(text);
  } catch { return null; }
}
async function writeJson(path, obj) {
  await put(path, JSON.stringify(obj), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true,
    contentType: 'application/json', cacheControlMaxAge: 0
  });
}
async function listAllBlobs(prefix) {
  const all = [];
  let cursor;
  do {
    const res = await list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    if (Array.isArray(res.blobs)) all.push(...res.blobs);
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return all;
}
async function listJson(prefix) {
  const blobs = await listAllBlobs(prefix);
  const out = [];
  const BATCH = 10;
  for (let i = 0; i < blobs.length; i += BATCH) {
    const chunk = await Promise.all(blobs.slice(i, i + BATCH).map(bl => readJson(bl.pathname)));
    for (const v of chunk) if (v) out.push(v);
  }
  return out;
}
async function getSettings() {
  const saved = await readJson('settings.json');
  if (!saved) return DEFAULT_SETTINGS;
  const merged = { ...DEFAULT_SETTINGS, ...saved };
  merged.services = (Array.isArray(saved.services) && saved.services.length ? saved.services : DEFAULT_SETTINGS.services)
    .map(sv => ({ ...sv, active: sv.active !== false }));
  merged.blockedDates = Array.isArray(saved.blockedDates) ? saved.blockedDates.filter(isValidDateStr).slice(0, 365) : [];
  merged.coupons = Array.isArray(saved.coupons) ? saved.coupons : [];
  return merged;
}
const publicSettings = (s) => { const { coupons, ...rest } = s || {}; return rest; };
const publicBooking = (booking) => { if (!booking) return booking; const { ownerNote, ...rest } = booking; return rest; };
const clean = (s, n = 200) => String(s ?? '').trim().slice(0, n);
const normalizeMobile = raw => clean(raw, 15).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

// ---------- Validation helpers ----------
const MOBILE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^\d{4}$/;
const BOOKING_ID_RE = /^BW-[A-Z0-9]{4,32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const SESSION_DAYS = 30;
const OWNER_SESSION_HOURS = 24;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const OWNER_LOCK_PATH = 'security/owner_lock.json';

function isValidDateStr(d) {
  if (!DATE_RE.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.toISOString().slice(0, 10) === d;
}
function isValidHttpUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch { return false; }
}
function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest();
}

// ---------- Owner auth (lockout + hashed sessions) ----------
function ownerPinMatches(pin) {
  const expected = process.env.OWNER_PIN || '';
  if (!expected || !pin) return false;
  return crypto.timingSafeEqual(sha256(pin), sha256(expected));
}
async function verifyOwnerPinWithLockout(pin) {
  const expected = process.env.OWNER_PIN || '';
  if (!expected) return { ok: false, status: 401, error: 'PIN galat hai' };
  const lock = (await readJson(OWNER_LOCK_PATH)) || { failedAttempts: 0, lockedUntil: null };
  if (lock.lockedUntil && new Date(lock.lockedUntil).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(lock.lockedUntil).getTime() - Date.now()) / 60000);
    return { ok: false, status: 429, error: `Bahut baar galat PIN dala. ${mins} minute baad try karo.` };
  }
  if (!ownerPinMatches(pin)) {
    lock.failedAttempts = (lock.failedAttempts || 0) + 1;
    if (lock.failedAttempts >= MAX_FAILS) {
      lock.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
      lock.failedAttempts = 0;
    }
    await writeJson(OWNER_LOCK_PATH, lock);
    return { ok: false, status: 401, error: 'PIN galat hai' };
  }
  if (lock.failedAttempts || lock.lockedUntil) {
    await writeJson(OWNER_LOCK_PATH, { failedAttempts: 0, lockedUntil: null });
  }
  return { ok: true };
}
async function createOwnerSession() {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await writeJson(`owner_sessions/${tokenHash}.json`, {
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + OWNER_SESSION_HOURS * 3600 * 1000).toISOString()
  });
  return token;
}
async function ownerFromToken(req) {
  const token = req.headers['x-owner-token'] || '';
  if (!token || token.length < 20) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const sess = await readJson(`owner_sessions/${tokenHash}.json`);
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    try { await del(`owner_sessions/${tokenHash}.json`); } catch {}
    return null;
  }
  return { tokenHash };
}
async function requireOwner(req) {
  if (await ownerFromToken(req)) return { ok: true };
  const pin = req.headers['x-owner-pin'];
  if (typeof pin === 'string' && pin.length > 0) return verifyOwnerPinWithLockout(pin);
  return { ok: false, status: 401, error: 'PIN galat hai' };
}

// ---------- Customer auth (mobile + 4-digit PIN, no OTP) ----------
function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}
function makePinRecord(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, pinHash: hashPin(pin, salt) };
}
function pinMatches(pin, cust) {
  if (!cust || !cust.salt || !cust.pinHash) return false;
  const a = Buffer.from(hashPin(pin, cust.salt), 'hex');
  const b = Buffer.from(cust.pinHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const custPath = mobile => `customers/${mobile}.json`;
const publicCustomer = c => c ? { name: c.name, mobile: c.mobile, pinResetRequired: !!c.pinResetRequired } : null;

async function createSession(mobile) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  await writeJson(`sessions/${tokenHash}.json`, {
    mobile,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000).toISOString()
  });
  return token;
}
async function deleteCustomerSessions(mobile, keepTokenHash = null) {
  const blobs = await listAllBlobs('sessions/');
  const BATCH = 10;
  for (let i = 0; i < blobs.length; i += BATCH) {
    await Promise.all(blobs.slice(i, i + BATCH).map(async bl => {
      const hash = bl.pathname.replace(/^sessions\//, '').replace(/\.json$/, '');
      if (keepTokenHash && hash === keepTokenHash) return;
      const s = await readJson(bl.pathname);
      if (s && s.mobile === mobile) { try { await del(bl.pathname); } catch {} }
    }));
  }
}
async function customerFromToken(req) {
  const token = req.headers['x-customer-token'] || '';
  if (!token || token.length < 20) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const sess = await readJson(`sessions/${tokenHash}.json`);
  if (!sess || !sess.mobile) return null;
  if (new Date(sess.expiresAt).getTime() < Date.now()) {
    try { await del(`sessions/${tokenHash}.json`); } catch {}
    return null;
  }
  const cust = await readJson(custPath(sess.mobile));
  return cust ? { cust, tokenHash } : null;
}
function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}


// ---------- Visitor analytics (anonymous, no IP / personal data) ----------
// One blob per visitor-session per IST day: analytics/views/<date>/<visitorHash>-<sessionHash>.json
// Refresh within the same browser session overwrites the same path, so it never double-counts.
const ANALYTICS_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const analyticsHash = v => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 24);
async function analyticsStats(totalCustomers, totalBookings) {
  const today = todayIST();
  let blobs = [];
  try { blobs = await listAllBlobs('analytics/views/'); } catch {}
  const visitors = new Set(), visitorsToday = new Set();
  let todayVisits = 0;
  for (const bl of blobs) {
    const parts = bl.pathname.split('/'); // analytics/views/<date>/<vHash>-<sHash>.json
    const date = parts[2], file = (parts[3] || '').replace(/\.json$/, '');
    const vHash = file.split('-')[0];
    if (vHash) visitors.add(vHash);
    if (date === today) { todayVisits++; if (vHash) visitorsToday.add(vHash); }
  }
  return {
    totalVisits: blobs.length,
    todayVisits,
    uniqueVisitors: visitors.size,
    uniqueToday: visitorsToday.size,
    totalCustomers,
    totalBookings
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const s = await getSettings();
      return res.status(200).json({ settings: publicSettings(s) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = body.action;


    // ----- Visitor analytics ping (customer page, anonymous) -----
    if (action === 'trackVisit') {
      const visitorId = clean(body.visitorId, 64), sessionId = clean(body.sessionId, 64);
      if (!ANALYTICS_ID_RE.test(visitorId) || !ANALYTICS_ID_RE.test(sessionId))
        return res.status(400).json({ error: 'Invalid analytics id' });
      const date = todayIST();
      await writeJson(`analytics/views/${date}/${analyticsHash(visitorId)}-${analyticsHash(sessionId)}.json`,
        { date, at: new Date().toISOString() });
      return res.status(200).json({ ok: true });
    }

    // ----- Owner login / logout (hashed session token, lockout) -----
    if (action === 'ownerLogin') {
      const pin = typeof body.pin === 'string' ? body.pin : String(req.headers['x-owner-pin'] || '');
      const check = await verifyOwnerPinWithLockout(pin);
      if (!check.ok) return res.status(check.status).json({ error: check.error });
      const token = await createOwnerSession();
      return res.status(200).json({ token });
    }
    if (action === 'ownerLogout') {
      const token = req.headers['x-owner-token'] || '';
      if (token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        try { await del(`owner_sessions/${tokenHash}.json`); } catch {}
      }
      return res.status(200).json({ ok: true });
    }

    // ----- Customer signup / login -----
    if (action === 'signup') {
      const name = clean(body.name, 80);
      const mobile = normalizeMobile(body.mobile);
      const pin = clean(body.pin, 4);
      if (!name) return res.status(400).json({ error: 'Apna naam bharo.' });
      if (!MOBILE_RE.test(mobile)) return res.status(400).json({ error: 'Sahi 10 digit mobile number bharo.' });
      if (!PIN_RE.test(pin)) return res.status(400).json({ error: 'PIN 4 digit ka hona chahiye.' });
      const existing = await readJson(custPath(mobile));
      if (existing) return res.status(409).json({ error: 'Ye mobile number pehle se registered hai. Login karo, ya PIN bhool gaye ho to owner se reset karwao.' });
      const cust = {
        name, mobile, ...makePinRecord(pin),
        pinResetRequired: false, failedAttempts: 0, lockedUntil: null,
        createdAt: new Date().toISOString()
      };
      await writeJson(custPath(mobile), cust);
      const token = await createSession(mobile);
      return res.status(200).json({ token, customer: publicCustomer(cust) });
    }

    if (action === 'login') {
      const mobile = normalizeMobile(body.mobile);
      const pin = clean(body.pin, 4);
      if (!MOBILE_RE.test(mobile) || !PIN_RE.test(pin))
        return res.status(400).json({ error: 'Mobile number aur 4 digit PIN sahi bharo.' });
      const cust = await readJson(custPath(mobile));
      if (!cust) return res.status(401).json({ error: 'Ye number registered nahi hai. Pehle signup karo.' });
      if (cust.lockedUntil && new Date(cust.lockedUntil).getTime() > Date.now()) {
        const mins = Math.ceil((new Date(cust.lockedUntil).getTime() - Date.now()) / 60000);
        return res.status(429).json({ error: `Bahut baar galat PIN dala. ${mins} minute baad try karo, ya owner se PIN reset karwao.` });
      }
      if (!pinMatches(pin, cust)) {
        cust.failedAttempts = (cust.failedAttempts || 0) + 1;
        if (cust.failedAttempts >= MAX_FAILS) {
          cust.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
          cust.failedAttempts = 0;
        }
        await writeJson(custPath(mobile), cust);
        return res.status(401).json({ error: 'PIN galat hai. Dobara try karo.' });
      }
      cust.failedAttempts = 0; cust.lockedUntil = null;
      await writeJson(custPath(mobile), cust);
      const token = await createSession(mobile);
      return res.status(200).json({ token, customer: publicCustomer(cust) });
    }

    if (action === 'logout') {
      const token = req.headers['x-customer-token'] || '';
      if (token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        try { await del(`sessions/${tokenHash}.json`); } catch {}
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'me') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      return res.status(200).json({ customer: publicCustomer(auth.cust) });
    }

    if (action === 'changePin') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const newPin = clean(body.newPin, 4);
      if (!PIN_RE.test(newPin)) return res.status(400).json({ error: 'Naya PIN 4 digit ka hona chahiye.' });
      const cust = auth.cust;
      Object.assign(cust, makePinRecord(newPin));
      cust.pinResetRequired = false; cust.failedAttempts = 0; cust.lockedUntil = null;
      await writeJson(custPath(cust.mobile), cust);
      await deleteCustomerSessions(cust.mobile, auth.tokenHash);
      return res.status(200).json({ customer: publicCustomer(cust) });
    }

    // ----- Booking (login zaroori) -----
    if (action === 'createBooking') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Booking ke liye pehle mobile number + PIN se login/signup karo.', needLogin: true });
      const serviceId = clean(body.serviceId, 40);
      const date = clean(body.date, 10), time = clean(body.time, 5);
      const notes = clean(body.notes, 500);
      if (!serviceId || !date || !time)
        return res.status(400).json({ error: 'Service, date aur time zaroori hai' });
      if (!isValidDateStr(date) || !TIME_RE.test(time))
        return res.status(400).json({ error: 'Date ya time sahi format me bharo.' });
      if (date < todayIST())
        return res.status(400).json({ error: 'Pichli date ki booking nahi ho sakti.' });
      const settings = await getSettings();
      if (settings.blockedDates.includes(date))
        return res.status(400).json({ error: 'Is date par booking available nahi hai.' });
      const svc = settings.services.find(s => s.id === serviceId && s.active !== false);
      if (!svc) return res.status(400).json({ error: 'Service galat hai' });
      const couponCode = clean(body.couponCode, 32).toUpperCase();
      let coupon = null, discount = 0;
      if (couponCode) {
        coupon = settings.coupons.find(c => c && c.code === couponCode && c.active !== false);
        if (!coupon) return res.status(400).json({ error: 'Coupon code galat ya active nahi hai.' });
        if (coupon.expiresAt && (!isValidDateStr(coupon.expiresAt) || coupon.expiresAt < todayIST()))
          return res.status(400).json({ error: 'Coupon expire ho gaya hai.' });
        if (coupon.maxUses && Number(coupon.uses || 0) >= coupon.maxUses)
          return res.status(400).json({ error: 'Coupon ke uses khatam ho gaye.' });
        discount = coupon.type === 'percent'
          ? Math.round(Number(svc.price) * Number(coupon.value) / 100)
          : Math.min(Number(svc.price), Number(coupon.value));
      }
      const id = 'BW-' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
      const booking = {
        id, name: auth.cust.name, phone: '91' + auth.cust.mobile, customerMobile: auth.cust.mobile,
        serviceId, serviceName: svc.name, price: Math.max(0, Number(svc.price) - discount), advance: svc.advance,
        couponCode: coupon ? coupon.code : '', discount,
        date, time, notes, utr: '', status: 'pending_advance',
        createdAt: new Date().toISOString()
      };
      await writeJson(`bookings/${id}.json`, booking);
      if (coupon) {
        coupon.uses = Number(coupon.uses || 0) + 1;
        await writeJson('settings.json', settings);
      }
      return res.status(200).json({ booking: publicBooking(booking), settings: publicSettings(settings) });
    }

    if (action === 'myBookings') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const all = await listJson('bookings/');
      const bookings = all
        .filter(b => b.customerMobile === auth.cust.mobile || (!b.customerMobile && b.phone === '91' + auth.cust.mobile))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(publicBooking);
      return res.status(200).json({ bookings, customer: publicCustomer(auth.cust), settings: publicSettings(await getSettings()) });
    }

    if (action === 'repeatBooking') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Booking ke liye pehle mobile number + PIN se login/signup karo.', needLogin: true });
      const id = clean(body.id, 40);
      const date = clean(body.date, 10), time = clean(body.time, 5);
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      if (!date || !time) return res.status(400).json({ error: 'Service, date aur time zaroori hai' });
      if (!isValidDateStr(date) || !TIME_RE.test(time))
        return res.status(400).json({ error: 'Date ya time sahi format me bharo.' });
      if (date < todayIST())
        return res.status(400).json({ error: 'Pichli date ki booking nahi ho sakti.' });
      const orig = await readJson(`bookings/${id}.json`);
      const owns = orig && (orig.customerMobile === auth.cust.mobile ||
        (!orig.customerMobile && orig.phone === '91' + auth.cust.mobile));
      if (!owns) return res.status(404).json({ error: 'Booking nahi mili' });
      const settings = await getSettings();
      if (settings.blockedDates.includes(date))
        return res.status(400).json({ error: 'Is date par booking available nahi hai.' });
      const svc = settings.services.find(sv => sv.id === orig.serviceId && sv.active !== false);
      if (!svc) return res.status(400).json({ error: 'Ye service ab available nahi hai.' });
      const notes = body.notes !== undefined ? clean(body.notes, 500) : clean(orig.notes, 500);
      const newId = 'BW-' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
      const booking = {
        id: newId, name: auth.cust.name, phone: '91' + auth.cust.mobile, customerMobile: auth.cust.mobile,
        serviceId: svc.id, serviceName: svc.name, price: svc.price, advance: svc.advance,
        couponCode: '', discount: 0,
        date, time, notes, utr: '', status: 'pending_advance',
        repeatedFrom: orig.id, createdAt: new Date().toISOString()
      };
      await writeJson(`bookings/${newId}.json`, booking);
      return res.status(200).json({ booking: publicBooking(booking), settings: publicSettings(settings) });
    }

    if (action === 'rateBooking') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const id = clean(body.id, 40);
      const stars = Number(body.stars);
      const text = clean(body.text, 300);
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      if (!Number.isInteger(stars) || stars < 1 || stars > 5)
        return res.status(400).json({ error: 'Rating 1 se 5 stars ke beech honi chahiye.' });
      const b = await readJson(`bookings/${id}.json`);
      const owns = b && (b.customerMobile === auth.cust.mobile ||
        (!b.customerMobile && b.phone === '91' + auth.cust.mobile));
      if (!owns) return res.status(404).json({ error: 'Booking nahi mili' });
      if (b.status !== 'completed')
        return res.status(400).json({ error: 'Booking complete hone ke baad hi rating de sakte ho.' });
      if (b.rating) return res.status(409).json({ error: 'Rating pehle hi di ja chuki hai.' });
      b.rating = { stars, text, at: new Date().toISOString() };
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: publicBooking(b) });
    }

    if (action === 'cancelBooking') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const id = clean(body.id, 40);
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b || b.customerMobile !== auth.cust.mobile)
        return res.status(404).json({ error: 'Booking nahi mili' });
      if (['completed', 'cancelled'].includes(b.status))
        return res.status(400).json({ error: 'Ye booking cancel nahi ho sakti.' });
      if (b.date < todayIST())
        return res.status(400).json({ error: 'Purani booking cancel nahi ho sakti. Owner ko WhatsApp karo.' });
      b.status = 'cancelled';
      b.cancelledBy = 'customer';
      b.cancelledAt = new Date().toISOString();
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: publicBooking(b) });
    }

    if (action === 'submitUtr') {
      const id = clean(body.id, 40), utr = clean(body.utr, 40);
      if (!utr) return res.status(400).json({ error: 'UTR bharo.' });
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
      const auth = await customerFromToken(req);
      if (b.customerMobile) {
        if (!auth || auth.cust.mobile !== b.customerMobile)
          return res.status(403).json({ error: 'Sirf booking wala customer hi UTR daal sakta hai. Login karo.' });
      } else {
        const phone = normalizeMobile(body.phone);
        if (!MOBILE_RE.test(phone) || !String(b.phone || '').endsWith(phone))
          return res.status(403).json({ error: 'Mobile number match nahi hua' });
      }
      b.utr = utr; b.utrAt = new Date().toISOString();
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: publicBooking(b) });
    }

    // ----- Owner-only actions below -----
    const ownerAuth = await requireOwner(req);
    if (!ownerAuth.ok) return res.status(ownerAuth.status).json({ error: ownerAuth.error });

    if (action === 'listBookings') {
      const [rawBookings, rawCustomers, settings] = await Promise.all([
        listJson('bookings/'),
        listJson('customers/'),
        getSettings()
      ]);
      const bookings = rawBookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const customers = rawCustomers.map(c => ({
        name: c.name, mobile: c.mobile, createdAt: c.createdAt,
        pinResetRequired: !!c.pinResetRequired,
        totalBookings: bookings.filter(b => b.customerMobile === c.mobile).length
      })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      const analytics = await analyticsStats(customers.length, bookings.length);
      return res.status(200).json({ bookings, customers, analytics, settings });
    }
    if (action === 'resetCustomerPin') {
      const mobile = normalizeMobile(body.mobile);
      const tempPin = clean(body.tempPin, 4);
      if (!MOBILE_RE.test(mobile)) return res.status(400).json({ error: 'Sahi 10 digit mobile number bharo.' });
      if (!PIN_RE.test(tempPin)) return res.status(400).json({ error: 'Temporary PIN 4 digit ka rakho.' });
      const cust = await readJson(custPath(mobile));
      if (!cust) return res.status(404).json({ error: 'Customer nahi mila' });
      Object.assign(cust, makePinRecord(tempPin));
      cust.pinResetRequired = true; cust.failedAttempts = 0; cust.lockedUntil = null;
      await writeJson(custPath(mobile), cust);
      await deleteCustomerSessions(mobile);
      return res.status(200).json({ ok: true });
    }
    if (action === 'deleteCustomer') {
      const mobile = normalizeMobile(body.mobile);
      if (!MOBILE_RE.test(mobile)) return res.status(400).json({ error: 'Sahi 10 digit mobile number bharo.' });
      await del(custPath(mobile));
      await deleteCustomerSessions(mobile);
      return res.status(200).json({ ok: true });
    }
    if (action === 'updateStatus') {
      const id = clean(body.id, 40);
      const status = clean(body.status, 30);
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      if (!['pending_advance','advance_received','confirmed','completed','cancelled'].includes(status))
        return res.status(400).json({ error: 'Status galat hai' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
      b.status = status;
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: b });
    }
    if (action === 'saveBookingNote') {
      const id = clean(body.id, 40);
      if (!BOOKING_ID_RE.test(id)) return res.status(400).json({ error: 'Booking ID galat hai.' });
      if (typeof body.note !== 'string' || body.note.length > 500)
        return res.status(400).json({ error: 'Note 500 characters se chhota hona chahiye.' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
      b.ownerNote = clean(body.note, 500);
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: b });
    }
    if (action === 'deleteBooking') {
      const id = clean(body.id, 40);
      if (!BOOKING_ID_RE.test(id)) return res.status(404).json({ error: 'Booking nahi mili' });
      await del(`bookings/${id}.json`);
      return res.status(200).json({ ok: true });
    }
    if (action === 'saveSettings') {
      const s = body.settings || {};
      const whatsappDigits = clean(s.whatsappNumber, 15).replace(/\D/g, '');
      if (whatsappDigits && (whatsappDigits.length < 10 || whatsappDigits.length > 15))
        return res.status(400).json({ error: 'WhatsApp number sahi nahi hai (10–15 digit, country code ke saath).' });
      const upiId = clean(s.upiId, 80);
      if (upiId && !UPI_RE.test(upiId))
        return res.status(400).json({ error: 'UPI ID sahi format me bharo (jaise name@bank).' });
      const reviewLink = clean(s.reviewLink, 300);
      if (reviewLink && !isValidHttpUrl(reviewLink))
        return res.status(400).json({ error: 'Review link http:// ya https:// se shuru hona chahiye.' });
      const seen = new Set();
      const blockedDates = [...new Set((Array.isArray(s.blockedDates) ? s.blockedDates : [])
        .filter(d => typeof d === 'string' && isValidDateStr(d)))].sort().slice(0, 365);
      const priorCoupons = await getSettings();
      const priorCouponUses = new Map(priorCoupons.coupons.filter(c => c && c.code)
        .map(c => [clean(c.code, 32).toUpperCase(), Number(c.uses) || 0]));
      const couponCodes = new Set();
      const coupons = (Array.isArray(s.coupons) ? s.coupons : []).slice(0, 100).map(c => {
        c = c && typeof c === 'object' ? c : {};
        const code = clean(c.code, 32).toUpperCase();
        const type = c.type === 'percent' ? 'percent' : c.type === 'flat' ? 'flat' : '';
        const value = Number(c.value);
        const expiresAt = clean(c.expiresAt, 10);
        const maxUses = c.maxUses === '' || c.maxUses == null ? null : Number(c.maxUses);
        if (!/^[A-Z0-9_-]{2,32}$/.test(code) || couponCodes.has(code) || !type ||
            !Number.isInteger(value) || value <= 0 || (type === 'percent' && value > 100) ||
            (expiresAt && !isValidDateStr(expiresAt)) ||
            (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)))
          return null;
        couponCodes.add(code);
        return { code, type, value, expiresAt, maxUses,
          uses: priorCouponUses.get(code) || 0, active: c.active !== false };
      }).filter(Boolean);
      const settings = {
        configured: s.configured === false ? false : true,
        businessName: clean(s.businessName, 80) || 'Pranika Tours & Travels',
        carDetails: clean(s.carDetails, 120),
        whatsappNumber: whatsappDigits || DEFAULT_SETTINGS.whatsappNumber,
        upiId,
        payeeName: clean(s.payeeName, 80) || 'Pranika Tours & Travels',
        reviewLink,
        blockedDates,
        coupons,
        businessType: ['tour','salon','clinic','custom'].includes(s.businessType) ? s.businessType : 'custom',
        services: (Array.isArray(s.services) ? s.services : []).slice(0, 20).map(sv => {
          let id = clean(sv.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || crypto.randomBytes(3).toString('hex');
          while (seen.has(id)) id = id + '-' + crypto.randomBytes(2).toString('hex');
          seen.add(id);
          const price = Math.max(0, Number(sv.price) || 0);
          return {
            id,
            name: clean(sv.name, 80), desc: clean(sv.desc, 160),
            price,
            advance: Math.min(price, Math.max(0, Number(sv.advance) || 0)),
            active: sv.active !== false
          };
        }).filter(sv => sv.name)
      };
      await writeJson('settings.json', settings);
      return res.status(200).json({ settings });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    return res.status(500).json({ error: 'Server error: ' + (e.message || 'unknown') });
  }
}
