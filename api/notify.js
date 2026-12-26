/**
 * Partnerschaft India — new registration alert
 * Vercel serverless function. Sends ONE internal alert email to
 * business@partnerschaft.in via Titan SMTP. The registrant's own emails
 * (OTP, confirmation) are still handled by the existing registration flow.
 * Env var: TITAN_PASS (password for business@partnerschaft.in)
 */
const nodemailer = require('nodemailer');

const ALLOWED_ORIGINS = ['https://www.partnerschaft.in', 'https://partnerschaft.in'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

module.exports = async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: 'Forbidden' });
  if (!process.env.TITAN_PASS) return res.status(500).json({ error: 'Not configured' });

  let d;
  try { d = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { return res.status(400).json({ error: 'Bad body' }); }
  d = d || {};
  if (!['vendor', 'company'].includes(d.kind)) return res.status(400).json({ error: 'Bad kind' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || ''))) return res.status(400).json({ error: 'Bad email' });

  const rows = [
    ['Type', d.kind === 'vendor' ? 'Vendor / service provider' : 'Company / brand'],
    ['Reference ID', clip(d.external_id, 60)],
    ['Contact', clip(d.name, 120)],
    ['Organisation', clip(d.organisation, 160)],
    ['Email', clip(d.email, 254)],
    ['Mobile', clip(d.mobile, 20)],
    ['Location', [clip(d.city, 80), clip(d.state, 80)].filter(Boolean).join(', ')],
    ['Summary', clip(d.summary, 600)],
  ].filter((r) => r[1]);

  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1A1A2E">' +
    '<h3 style="margin:0 0 12px;color:#0D1830">New ' + esc(d.kind) + ' registration</h3>' +
    '<table cellpadding="6" style="border-collapse:collapse">' +
    rows.map((r) => '<tr><td style="color:#4A5568;padding-right:16px"><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td></tr>').join('') +
    '</table><p style="color:#4A5568">Full record is in the admin portal database (registrations table).</p></div>';

  try {
    const t = nodemailer.createTransport({
      host: 'smtp.titan.email', port: 587, secure: false,
      auth: { user: 'business@partnerschaft.in', pass: process.env.TITAN_PASS },
      tls: { rejectUnauthorized: true },
    });
    await t.sendMail({
      from: '"Partnerschaft Alerts" <business@partnerschaft.in>',
      to: 'business@partnerschaft.in',
      replyTo: d.email,
      subject: 'New ' + d.kind + ' registration: ' + clip(d.organisation || d.name || d.email, 80).replace(/[\r\n]/g, ' '),
      html,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('notify error:', err.message);
    return res.status(500).json({ error: 'Email failed' });
  }
};
