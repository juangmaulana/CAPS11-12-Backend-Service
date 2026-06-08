import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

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
const APP_NAME = process.env.APP_NAME;

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  try {
    await transporter.sendMail({
      from: `"${APP_NAME}" <${FROM_ADDRESS}>`,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });
    console.log(`Email sent to ${options.to}: ${options.subject}`);
    return true;
  } catch (error) {
    console.error('Failed to send email:', error);
    return false;
  }
}

/**
 * Send password reset email with reset link
 */
export async function sendPasswordResetEmail(to: string, name: string, otpCode: string): Promise<boolean> {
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
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;">Reset Password</p>
    </div>

    <!-- Body -->
    <div style="padding:32px 40px;">
      <h2 style="margin:0 0 8px;color:#1a1a1a;font-size:20px;">Halo, ${name}!</h2>
      <p style="margin:0 0 24px;color:#666;font-size:14px;line-height:1.6;">
        Kami menerima permintaan untuk mereset password akun Anda. Gunakan kode OTP berikut untuk melanjutkan proses pembuatan password baru:
      </p>

      <!-- OTP BOX (MAIN FOCUS) -->
      <div style="text-align:center;margin:28px 0;">
        <div style="
          display:inline-block;
          background:#f8faf9;
          border:2px dashed #1a5632;
          padding:20px 28px;
          border-radius:10px;
          font-size:32px;
          font-weight:700;
          letter-spacing:6px;
          color:#1a5632;
          font-family:monospace;
        ">
          ${otpCode}
        </div>
      </div>


      <!-- Warning -->
      <div style="margin:24px 0 0;background:#fff0f0;border:1px solid #ffd0d0;border-radius:8px;padding:12px 16px;">
        <p style="margin:0;color:#c00;font-size:13px;line-height:1.5;">
          ⏰ Link ini hanya berlaku selama <strong>beberapa menit saja</strong>. Jika Anda tidak meminta reset password, abaikan email ini.
        </p>
      </div>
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
    subject: `[${APP_NAME}] Reset Password`,
    html,
  });
}