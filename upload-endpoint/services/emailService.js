const nodemailer = require('nodemailer');
require('dotenv').config();

// Transporter dibangun sekali dari env SMTP_* — pola yang sama dengan
// auth-service (src/services/email.ts). Boleh pakai akun SMTP yang sama.
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD,
  },
});

const FROM_ADDRESS = process.env.SMTP_FROM;
const APP_NAME = process.env.APP_NAME || 'TAMAN BALURAN';

/**
 * Kirim email generik. Best-effort: error ditangkap & di-log, tidak pernah
 * di-throw — caller tidak boleh gagal hanya karena email gagal terkirim.
 * @param {{ to: string, subject: string, html: string }} options
 * @returns {Promise<boolean>} true kalau terkirim, false kalau gagal.
 */
async function sendEmail({ to, subject, html }) {
  try {
    await transporter.sendMail({
      from: `"${APP_NAME}" <${FROM_ADDRESS}>`,
      to,
      subject,
      html,
    });
    console.log(`Email sent to ${to}: ${subject}`);
    return true;
  } catch (error) {
    console.error('Failed to send email:', error);
    return false;
  }
}

const escapeHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Email ke admin saat ranger menambahkan spesies baru.
 * @param {string} to - email admin tujuan
 * @param {{ rangerName: string, plant: object }} payload
 * @returns {Promise<boolean>}
 */
async function sendNewSpeciesEmail(to, { rangerName, rangerEmail, rangerId, plant }) {
  const commonName = escapeHtml(plant.common_name);
  const scientificName = escapeHtml(plant.scientific_name);
  const ranger = escapeHtml(rangerName);
  const rangerMail = escapeHtml(rangerEmail || '-');
  const rangerIdStr = escapeHtml(rangerId != null ? `#${rangerId}` : '-');
  const family = escapeHtml(plant.family);
  const genus = escapeHtml(plant.genus);
  const addedAt = plant.created_at ? new Date(plant.created_at).toLocaleString('id-ID') : '-';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f4f7f6;font-family:'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:40px auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,0.08);">
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#1a5632,#2d8a56);padding:32px 40px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;">🌿 ${APP_NAME}</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;">Spesies Baru Ditambahkan</p>
    </div>

    <!-- Body -->
    <div style="padding:32px 40px;">
      <h2 style="margin:0 0 8px;color:#1a1a1a;font-size:20px;">Halo, Admin!</h2>
      <p style="margin:0 0 24px;color:#666;font-size:14px;line-height:1.6;">
        Ranger <strong>${ranger}</strong> baru saja menambahkan spesies baru ke database. Berikut detailnya:
      </p>

      <!-- DETAIL BOX -->
      <div style="background:#f8faf9;border:1px solid #e0ebe4;border-radius:10px;padding:20px 24px;margin:8px 0;">
        <p style="margin:0 0 6px;font-size:18px;font-weight:700;color:#1a5632;">${commonName}</p>
        <p style="margin:0 0 16px;font-size:14px;font-style:italic;color:#666;">${scientificName}</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;color:#444;">
          <tr><td style="padding:4px 0;color:#888;width:140px;">Family</td><td style="padding:4px 0;">${family}</td></tr>
          <tr><td style="padding:4px 0;color:#888;">Genus</td><td style="padding:4px 0;">${genus}</td></tr>
          <tr><td style="padding:4px 0;color:#888;">Ditambahkan oleh</td><td style="padding:4px 0;">${ranger} <span style="color:#888;">(ranger ${rangerIdStr})</span></td></tr>
          <tr><td style="padding:4px 0;color:#888;">Email ranger</td><td style="padding:4px 0;"><a href="mailto:${rangerMail}" style="color:#1a5632;text-decoration:none;">${rangerMail}</a></td></tr>
          <tr><td style="padding:4px 0;color:#888;">Waktu</td><td style="padding:4px 0;">${escapeHtml(addedAt)}</td></tr>
        </table>
      </div>

      <p style="margin:24px 0 0;color:#666;font-size:13px;line-height:1.6;">
        Silakan tinjau entri ini melalui dashboard admin bila diperlukan.
      </p>
    </div>

    <!-- Footer -->
    <div style="background:#f8faf9;border-top:1px solid #e8e8e8;padding:20px 40px;text-align:center;">
      <p style="margin:0;color:#999;font-size:12px;">
        Email ini dikirim otomatis oleh sistem ${APP_NAME}. Jangan balas email ini.
      </p>
    </div>
  </div>
</body>
</html>`;

  return sendEmail({
    to,
    subject: `[${APP_NAME}] Spesies baru ditambahkan oleh ranger ${rangerName}`,
    html,
  });
}

module.exports = { sendEmail, sendNewSpeciesEmail };
