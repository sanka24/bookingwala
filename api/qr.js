import QRCode from 'qrcode';

export default async function handler(req, res) {
  const text = String(req.query.text || '');
  if (!text || text.length > 600 || !(text.startsWith('upi://') || text.startsWith('https://bookingwala')))
    return res.status(400).send('bad request');
  const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 320 });
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).send(svg);
}
