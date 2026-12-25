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
async function listJson(prefix) {
  const { blobs } = await list({ prefix, limit: 1000 });
  const out = [];
  for (const bl of blobs) {
    const v = await readJson(bl.pathname);
    if (v) out.push(v);
  }
  return out;
}
async function getSettings() {
  const saved = await readJson('settings.json');
  if (!saved) return DEFAULT_SETTINGS;
  const merged = { ...DEFAULT_SETTINGS, ...saved };
  merged.services = (Array.isArray(saved.services) && saved.services.length ? saved.services : DEFAULT_SETTINGS.services)
    .map(sv => ({ ...sv, active: sv.active !== false }));
  return merged;
}
function pinOk(req) {
  const pin = req.headers['x-owner-pin'] || '';
  const expected = process.env.OWNER_PIN || '';
  if (!expected || pin.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(pin), Buffer.from(expected));
}
const clean = (s, n = 200) => String(s ?? '').trim().slice(0, n);

// ---------- Customer auth (mobile + 4-digit PIN, no OTP) ----------
const MOBILE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^\d{4}$/;
const SESSION_DAYS = 30;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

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
  try { blobs = (await list({ prefix: 'analytics/views/', limit: 1000 })).blobs; } catch {}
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
      return res.status(200).json({ settings: s });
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

    // ----- Customer signup / login -----
    if (action === 'signup') {
      const name = clean(body.name, 80);
      const mobile = clean(body.mobile, 15).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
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
      const mobile = clean(body.mobile, 15).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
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
      const settings = await getSettings();
      const svc = settings.services.find(s => s.id === serviceId && s.active !== false);
      if (!svc) return res.status(400).json({ error: 'Service galat hai' });
      const id = 'BW-' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase();
      const booking = {
        id, name: auth.cust.name, phone: '91' + auth.cust.mobile, customerMobile: auth.cust.mobile,
        serviceId, serviceName: svc.name, price: svc.price, advance: svc.advance,
        date, time, notes, utr: '', status: 'pending_advance',
        createdAt: new Date().toISOString()
      };
      await writeJson(`bookings/${id}.json`, booking);
      return res.status(200).json({ booking, settings });
    }

    if (action === 'myBookings') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const all = await listJson('bookings/');
      const bookings = all
        .filter(b => b.customerMobile === auth.cust.mobile || (!b.customerMobile && b.phone === '91' + auth.cust.mobile))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return res.status(200).json({ bookings, customer: publicCustomer(auth.cust), settings: await getSettings() });
    }

    if (action === 'cancelBooking') {
      const auth = await customerFromToken(req);
      if (!auth) return res.status(401).json({ error: 'Login karo pehle.' });
      const id = clean(body.id, 40);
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
      return res.status(200).json({ booking: b });
    }

    if (action === 'submitUtr') {
      const id = clean(body.id, 40), utr = clean(body.utr, 40);
      if (!utr) return res.status(400).json({ error: 'UTR bharo.' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
      const auth = await customerFromToken(req);
      if (b.customerMobile) {
        if (!auth || auth.cust.mobile !== b.customerMobile)
          return res.status(403).json({ error: 'Sirf booking wala customer hi UTR daal sakta hai. Login karo.' });
      } else {
        const phone = clean(body.phone, 15).replace(/\D/g, '');
        if (!b.phone.endsWith(phone.slice(-10))) return res.status(403).json({ error: 'Mobile number match nahi hua' });
      }
      b.utr = utr; b.utrAt = new Date().toISOString();
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: b });
    }

    // ----- Owner-only actions below -----
    if (!pinOk(req)) return res.status(401).json({ error: 'PIN galat hai' });

    if (action === 'listBookings') {
      const bookings = (await listJson('bookings/')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const customers = (await listJson('customers/')).map(c => ({
        name: c.name, mobile: c.mobile, createdAt: c.createdAt,
        pinResetRequired: !!c.pinResetRequired,
        totalBookings: bookings.filter(b => b.customerMobile === c.mobile).length
      })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      const analytics = await analyticsStats(customers.length, bookings.length);
      return res.status(200).json({ bookings, customers, analytics, settings: await getSettings() });
    }
    if (action === 'resetCustomerPin') {
      const mobile = clean(body.mobile, 15).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      const tempPin = clean(body.tempPin, 4);
      if (!PIN_RE.test(tempPin)) return res.status(400).json({ error: 'Temporary PIN 4 digit ka rakho.' });
      const cust = await readJson(custPath(mobile));
      if (!cust) return res.status(404).json({ error: 'Customer nahi mila' });
      Object.assign(cust, makePinRecord(tempPin));
      cust.pinResetRequired = true; cust.failedAttempts = 0; cust.lockedUntil = null;
      await writeJson(custPath(mobile), cust);
      return res.status(200).json({ ok: true });
    }
    if (action === 'deleteCustomer') {
      const mobile = clean(body.mobile, 15).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      await del(custPath(mobile));
      const sessions = await list({ prefix: 'sessions/', limit: 1000 });
      for (const bl of sessions.blobs) {
        const s = await readJson(bl.pathname);
        if (s && s.mobile === mobile) { try { await del(bl.pathname); } catch {} }
      }
      return res.status(200).json({ ok: true });
    }
    if (action === 'updateStatus') {
      const id = clean(body.id, 40);
      const status = clean(body.status, 30);
      if (!['pending_advance','advance_received','confirmed','completed','cancelled'].includes(status))
        return res.status(400).json({ error: 'Status galat hai' });
      const b = await readJson(`bookings/${id}.json`);
      if (!b) return res.status(404).json({ error: 'Booking nahi mili' });
      b.status = status;
      await writeJson(`bookings/${id}.json`, b);
      return res.status(200).json({ booking: b });
    }
    if (action === 'deleteBooking') {
      await del(`bookings/${clean(body.id, 40)}.json`);
      return res.status(200).json({ ok: true });
    }
    if (action === 'saveSettings') {
      const s = body.settings || {};
      const seen = new Set();
      const settings = {
        configured: s.configured === false ? false : true,
        businessName: clean(s.businessName, 80) || 'Pranika Tours & Travels',
        carDetails: clean(s.carDetails, 120),
        whatsappNumber: clean(s.whatsappNumber, 15).replace(/\D/g, '') || DEFAULT_SETTINGS.whatsappNumber,
        upiId: clean(s.upiId, 80),
        payeeName: clean(s.payeeName, 80) || 'Pranika Tours & Travels',
        reviewLink: clean(s.reviewLink, 300),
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
