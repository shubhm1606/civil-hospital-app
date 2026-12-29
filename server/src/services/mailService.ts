import nodemailer from 'nodemailer';
import { HOSPITAL_INFO } from '@hospital/shared';
import {
  getEffectiveSmtpConfig,
  type EffectiveSmtpConfig,
} from './smtpSettingsService.js';

export interface StaffCredentialMailPayload {
  to: string;
  name: string;
  email: string;
  password: string;
  role: 'admin' | 'user';
  isPasswordReset?: boolean;
}

export interface MailSendResult {
  sent: boolean;
  reason?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function isSmtpConfiguredAsync(): Promise<boolean> {
  const cfg = await getEffectiveSmtpConfig();
  return cfg.configured;
}

function parseFromAddress(fromRaw: string): { name: string; email: string } {
  const trimmed = fromRaw.trim();
  const match = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, '') || HOSPITAL_INFO.brandTitle,
      email: match[2].trim(),
    };
  }
  return { name: HOSPITAL_INFO.brandTitle, email: trimmed };
}

function createTransporter(cfg: EffectiveSmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
}

async function sendViaGmailScript(
  cfg: EffectiveSmtpConfig,
  message: { to: string; subject: string; text: string; html: string }
): Promise<void> {
  const sender = parseFromAddress(cfg.from);
  const res = await fetch(cfg.gmailScriptUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
    },
    redirect: 'follow',
    body: JSON.stringify({
      secret: cfg.gmailScriptSecret,
      senderName: sender.name,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal: AbortSignal.timeout(20000),
  });

  const rawText = await res.text();
  let json: { ok?: boolean; error?: string } | null = null;
  try {
    json = JSON.parse(rawText) as { ok?: boolean; error?: string };
  } catch {
    // Non-JSON response usually means Apps Script was not deployed as "Anyone"
  }

  if (!res.ok) {
    throw new Error(`Gmail Script HTTP ${res.status}${json?.error ? `: ${json.error}` : ''}`);
  }
  if (!json || !json.ok) {
    throw new Error(
      json?.error ||
        'Unexpected Apps Script response. Make sure Deploy → Web App access is set to "Anyone".'
    );
  }
}

async function sendMailUniversal(
  cfg: EffectiveSmtpConfig,
  message: { to: string; subject: string; text: string; html: string }
): Promise<void> {
  if (cfg.provider === 'gmail_script') {
    await sendViaGmailScript(cfg, message);
    return;
  }
  const transporter = createTransporter(cfg);
  await transporter.sendMail({
    from: cfg.from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

/**
 * Sends a test email using the active email provider (Direct Gmail Apps Script or SMTP).
 */
export async function sendTestEmail(toEmail: string): Promise<MailSendResult> {
  const cfg = await getEffectiveSmtpConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      reason:
        cfg.provider === 'gmail_script'
          ? 'Gmail Apps Script is not configured yet. Please fill Web App URL and Secret Key first.'
          : 'SMTP is not configured yet. Please fill Host, Port, Username, and Password first.',
    };
  }

  try {
    const providerLabel =
      cfg.provider === 'gmail_script'
        ? 'Direct Gmail (Apps Script • Port 443)'
        : `SMTP (${cfg.host}:${cfg.port})`;
    await sendMailUniversal(cfg, {
      to: toEmail,
      subject: `${HOSPITAL_INFO.brandTitle} — Email Test`,
      text: `Hello,\n\nYour email configuration (${providerLabel}) for ${HOSPITAL_INFO.brandTitle} is working properly!\nLogin URL: ${cfg.appLoginUrl}/login\n\nRegards,\n${HOSPITAL_INFO.englishName}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#fff;">
          <h3 style="margin:0 0 8px;color:#1d4ed8;">${escapeHtml(HOSPITAL_INFO.brandTitle)}</h3>
          <p style="margin:0 0 14px;color:#334155;font-size:14px;">
            Your email configuration is working properly! Staff login credentials can now be delivered automatically.
          </p>
          <p style="margin:0;color:#64748b;font-size:12px;">
            Provider: ${escapeHtml(providerLabel)} &bull; Source: ${escapeHtml(cfg.source)}
          </p>
        </div>
      `,
    });
    return { sent: true };
  } catch (err) {
    console.error('[mail-error] Test email failed:', (err as Error).message);
    return {
      sent: false,
      reason: `Email test failed: ${(err as Error).message}`,
    };
  }
}

/**
 * Sends login credentials to a newly added (or password-reset) staff member.
 * Never logs the plaintext password to console or error messages.
 */
export async function sendStaffCredentialsEmail(
  payload: StaffCredentialMailPayload
): Promise<MailSendResult> {
  const cfg = await getEffectiveSmtpConfig();
  if (!cfg.configured) {
    return {
      sent: false,
      reason:
        'Email provider is not configured yet. Go to Settings → Email (SMTP) Settings to configure it.',
    };
  }

  const loginUrl = `${cfg.appLoginUrl.replace(/\/+$/, '')}/login`;
  const roleLabel = payload.role === 'admin' ? 'Administrator' : 'OPD Staff Operator';
  const subject = payload.isPasswordReset
    ? `${HOSPITAL_INFO.brandTitle} — Updated Login Credentials`
    : `${HOSPITAL_INFO.brandTitle} — Your Staff Account Credentials`;

  const text = [
    `Hello ${payload.name},`,
    '',
    payload.isPasswordReset
      ? `Your ${HOSPITAL_INFO.brandTitle} login password has been updated by the administrator.`
      : `Welcome to ${HOSPITAL_INFO.brandTitle}! An administrator has created your staff account.`,
    '',
    `Role: ${roleLabel}`,
    `Login URL: ${loginUrl}`,
    `Staff ID (Email): ${payload.email}`,
    `Password: ${payload.password}`,
    '',
    'Please keep these credentials private and do not share them with anyone.',
    '',
    'Regards,',
    HOSPITAL_INFO.englishName,
  ].join('\n');

  const html = `
  <!doctype html>
  <html>
    <body style="margin:0;padding:24px;background:#f4f7fc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
      <div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
        <div style="background:linear-gradient(135deg,#1d4ed8,#0d9488);color:#fff;padding:24px 28px;">
          <h2 style="margin:0;font-size:20px;">${escapeHtml(HOSPITAL_INFO.brandTitle)}</h2>
          <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">${escapeHtml(
            payload.isPasswordReset ? 'Updated Staff Credentials' : 'New Staff Account Created'
          )}</p>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 12px;font-size:15px;">Hello <strong>${escapeHtml(payload.name)}</strong>,</p>
          <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">
            ${escapeHtml(
              payload.isPasswordReset
                ? 'Your login credentials for the Civil Hospital Management System have been updated by the administrator.'
                : 'Welcome to the team! Your account for the Civil Hospital Management System has been created.'
            )}
          </p>
          <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #dbeafe;border-radius:10px;margin-bottom:20px;">
            <tr>
              <td style="padding:10px 14px;font-size:13px;color:#64748b;width:38%;border-bottom:1px solid #e2e8f0;">Role</td>
              <td style="padding:10px 14px;font-size:14px;font-weight:bold;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(roleLabel)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;">Staff ID (Email)</td>
              <td style="padding:10px 14px;font-size:14px;font-weight:bold;color:#1d4ed8;border-bottom:1px solid #e2e8f0;">${escapeHtml(payload.email)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;font-size:13px;color:#64748b;">Password</td>
              <td style="padding:10px 14px;font-size:14px;font-weight:bold;color:#0f172a;font-family:Consolas,monospace;">${escapeHtml(payload.password)}</td>
            </tr>
          </table>
          <div style="text-align:center;margin:20px 0;">
            <a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:10px;">
              Open Login Portal
            </a>
          </div>
          <p style="margin:18px 0 0;font-size:12px;color:#64748b;line-height:1.4;">
            Please keep your login details confidential and do not share them with anyone.
          </p>
        </div>
        <div style="background:#f1f5f9;padding:14px 28px;font-size:11px;color:#64748b;text-align:center;">
          ${escapeHtml(HOSPITAL_INFO.englishName)} &bull; ${escapeHtml(HOSPITAL_INFO.englishDistrict)}
        </div>
      </div>
    </body>
  </html>`;

  try {
    await sendMailUniversal(cfg, {
      to: payload.to,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error('[mail-error] Failed to send staff credentials email:', (err as Error).message);
    return {
      sent: false,
      reason: `Could not send email (${(err as Error).message}). Please check Settings → Email (SMTP).`,
    };
  }
}
