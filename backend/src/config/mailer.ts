import nodemailer, { Transporter } from 'nodemailer';
import { env } from './env';
import { logger } from './logger';

let transporter: Transporter | null = null;

export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_USER.trim() && env.SMTP_PASS.trim());
}

export function isResendConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY.trim());
}

export function isBrevoConfigured(): boolean {
  return Boolean(env.BREVO_API_KEY.trim());
}

export function isGmailWebhookConfigured(): boolean {
  return Boolean(env.GMAIL_WEBHOOK_URL.trim());
}

function parseSenderAddress(raw: string, fallbackName = 'PulseERP'): { name: string; email: string } {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || fallbackName,
      email: match[2].trim(),
    };
  }
  return { name: fallbackName, email: trimmed };
}

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
      auth: {
        user: env.SMTP_USER.trim(),
        pass: env.SMTP_PASS.replace(/\s+/g, ''),
      },
    });
  }
  return transporter;
}

export async function verifySmtpConnection(): Promise<boolean> {
  const client = getTransporter();
  if (!client) return false;
  await client.verify();
  return true;
}

export async function sendWelcomeVerificationEmail(params: {
  to: string;
  name: string;
  role: string;
  verifyUrl: string;
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  if (env.NODE_ENV === 'test') {
    return { sent: false, skipped: true };
  }

  const subject = 'Welcome to PulseERP — Verify your email address';
  const text = [
    `Hi ${params.name},`,
    '',
    `Welcome to PulseERP (Market Price, Availability & ML Price Forecasting)!`,
    `Your account has been created with the role: ${params.role}.`,
    '',
    'Please verify your email address within 24 hours by opening the link below:',
    params.verifyUrl,
    '',
    'If you did not create this account, you can safely ignore this email.',
  ].join('\n');

  const html = `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#0f172a;padding:32px 16px;color:#e2e8f0;">
    <div style="max-width:560px;margin:0 auto;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:32px;">
      <div style="margin-bottom:20px;">
        <span style="display:inline-block;background:#38bdf822;color:#38bdf8;border:1px solid #38bdf855;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700;letter-spacing:0.05em;">
          PULSEERP
        </span>
      </div>
      <h1 style="margin:0 0 12px;font-size:22px;color:#ffffff;">Welcome to PulseERP, ${escapeHtml(params.name)}!</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Your account has been created for the <strong>Market Price, Availability &amp; Price Forecasting ERP</strong> with role
        <span style="display:inline-block;background:#6366f133;color:#a5b4fc;border-radius:6px;padding:2px 8px;font-size:12px;font-weight:600;">${escapeHtml(params.role)}</span>.
      </p>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        Click the button below to verify your email address and activate sign-in (link expires in 24 hours):
      </p>
      <div style="margin:0 0 24px;">
        <a href="${escapeHtml(params.verifyUrl)}"
           style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">
          Verify Email Address
        </a>
      </div>
      <p style="margin:0 0 8px;font-size:12px;color:#94a3b8;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin:0;font-size:12px;word-break:break-all;color:#38bdf8;">
        ${escapeHtml(params.verifyUrl)}
      </p>
    </div>
  </div>`;

  const providerErrors: string[] = [];

  if (isGmailWebhookConfigured()) {
    try {
      const response = await fetch(env.GMAIL_WEBHOOK_URL.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: env.GMAIL_WEBHOOK_SECRET.trim(),
          to: params.to,
          subject,
          text,
          html,
          senderName: 'PulseERP',
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });

      const bodyText = await response.text();
      if (response.ok) {
        let parsed: { sent?: boolean; error?: string } | null = null;
        try {
          parsed = JSON.parse(bodyText) as { sent?: boolean; error?: string };
        } catch {
          parsed = null;
        }
        if (parsed?.sent) {
          logger.info('Welcome verification email sent via Gmail Apps Script', { to: params.to });
          return { sent: true };
        }
        const scriptErr = parsed?.error || `Unexpected Apps Script response (HTTP ${response.status})`;
        providerErrors.push(`Gmail Webhook: ${scriptErr}`);
        logger.warn('Gmail Apps Script returned error; falling back to next provider', {
          to: params.to,
          error: scriptErr,
        });
      } else {
        providerErrors.push(`Gmail Webhook HTTP ${response.status}`);
        logger.warn('Gmail Apps Script failed; falling back to next provider', {
          status: response.status,
          body: bodyText.slice(0, 200),
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      providerErrors.push(`Gmail Webhook error: ${message}`);
      logger.warn('Gmail Apps Script request failed; falling back to next provider', {
        to: params.to,
        error: message,
      });
    }
  }

  if (isBrevoConfigured()) {
    const rawSender =
      env.BREVO_FROM.trim() || env.SMTP_FROM.trim() || env.SMTP_USER.trim() || 'PulseERP <noreply@erp.local>';
    const sender = parseSenderAddress(rawSender);
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.BREVO_API_KEY.trim(),
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: params.to, name: params.name }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.ok) {
        const data = (await response.json()) as { messageId?: string };
        logger.info('Welcome verification email sent via Brevo HTTPS API', {
          to: params.to,
          messageId: data.messageId,
        });
        return { sent: true };
      }

      const errorText = await response.text();
      const brevoErr = `Brevo HTTP ${response.status}: ${errorText}`;
      providerErrors.push(brevoErr);
      logger.warn('Brevo API failed; falling back to next provider if configured', {
        status: response.status,
        error: errorText,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      providerErrors.push(`Brevo error: ${message}`);
      logger.warn('Brevo request failed; falling back to next provider if configured', {
        to: params.to,
        error: message,
      });
    }
  }

  if (isResendConfigured()) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: env.RESEND_FROM || 'PulseERP <onboarding@resend.dev>',
          to: [params.to],
          subject,
          text,
          html,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.ok) {
        const data = (await response.json()) as { id?: string };
        logger.info('Welcome verification email sent via Resend HTTPS API', {
          to: params.to,
          id: data.id,
        });
        return { sent: true };
      }

      const errorText = await response.text();
      providerErrors.push(`Resend HTTP ${response.status}: ${errorText}`);
      logger.warn('Resend API failed; falling back to SMTP if configured', {
        status: response.status,
        error: errorText,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      providerErrors.push(`Resend error: ${message}`);
      logger.warn('Resend request failed; falling back to SMTP if configured', {
        to: params.to,
        error: message,
      });
    }
  }

  const client = getTransporter();
  if (!client) {
    if (providerErrors.length > 0) {
      return { sent: false, error: providerErrors.join('; ') };
    }
    logger.warn('Email credentials missing; skipped welcome email', { to: params.to });
    return { sent: false, skipped: true };
  }

  try {
    const info = await client.sendMail({
      from: env.SMTP_FROM || `PulseERP <${env.SMTP_USER}>`,
      to: params.to,
      subject,
      text,
      html,
    });
    logger.info('Welcome verification email sent', {
      to: params.to,
      messageId: info.messageId,
    });
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    providerErrors.push(`SMTP fallback failed: ${message}`);
    logger.error('Failed to send welcome verification email', {
      to: params.to,
      error: message,
    });
    return {
      sent: false,
      error: providerErrors.join('; '),
    };
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
