import QRCode from 'qrcode';

function isAllowedQrText(text, req) {
  if (!text || text.length > 600) return false;
  if (text.startsWith('upi://')) return true;
  let u;
  try { u = new URL(text); } catch { return false; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;

  const allowedHosts = new Set();
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (rawHost) allowedHosts.add(rawHost.toLowerCase());
  if (process.env.ALLOWED_ORIGIN) {
    try { allowedHosts.add(new URL(process.env.ALLOWED_ORIGIN).host.toLowerCase()); } catch {}
  }
  return allowedHosts.has(u.host.toLowerCase());
}

export default async function handler(req, res) {
  const text = String(req.query.text || '');
  if (!isAllowedQrText(text, req))
    return res.status(400).send('bad request');
  try {
    const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 320 });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(svg);
  } catch {
    return res.status(500).send('qr error');
  }
}
