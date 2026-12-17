import nodemailer from 'nodemailer';
import { env } from './env.js';
import { logger } from './logger.js';

let transporter = null;

export function isSmtpConfigured() {
    return Boolean(env.SMTP_USER.trim() && env.SMTP_PASS.trim());
}

export function isGmailWebhookConfigured() {
    return Boolean(env.GMAIL_WEBHOOK_URL.trim());
}

function getTransporter() {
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

export async function verifySmtpConnection() {
    const client = getTransporter();
    if (!client)
        return false;
    await client.verify();
    return true;
}

async function deliverEmail({ to, subject, text, html, tag = 'email' }) {
    if (env.NODE_ENV === 'test') {
        return { sent: false, skipped: true };
    }

    const providerErrors = [];

    if (isGmailWebhookConfigured()) {
        try {
            const response = await fetch(env.GMAIL_WEBHOOK_URL.trim(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    secret: env.GMAIL_WEBHOOK_SECRET.trim(),
                    to,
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
                let parsed = null;
                try {
                    parsed = JSON.parse(bodyText);
                }
                catch {
                    parsed = null;
                }
                if (parsed?.sent) {
                    logger.info(`${tag} sent via Gmail Apps Script`, { to });
                    return { sent: true };
                }
                const scriptErr = parsed?.error || `Unexpected Apps Script response (HTTP ${response.status})`;
                providerErrors.push(`Gmail Webhook: ${scriptErr}`);
                logger.warn('Gmail Apps Script returned error; falling back to next provider', {
                    to,
                    error: scriptErr,
                });
            }
            else {
                providerErrors.push(`Gmail Webhook HTTP ${response.status}`);
                logger.warn('Gmail Apps Script failed; falling back to next provider', {
                    status: response.status,
                    body: bodyText.slice(0, 200),
                });
            }
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            providerErrors.push(`Gmail Webhook error: ${message}`);
            logger.warn('Gmail Apps Script request failed; falling back to next provider', {
                to,
                error: message,
            });
        }
    }

    const client = getTransporter();
    if (!client) {
        if (providerErrors.length > 0) {
            return { sent: false, error: providerErrors.join('; ') };
        }
        logger.warn(`Email credentials missing; skipped ${tag}`, { to });
        return { sent: false, skipped: true };
    }

    try {
        const info = await client.sendMail({
            from: env.SMTP_FROM || `PulseERP <${env.SMTP_USER}>`,
            to,
            subject,
            text,
            html,
        });
        logger.info(`${tag} sent`, {
            to,
            messageId: info.messageId,
        });
        return { sent: true };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        providerErrors.push(`SMTP fallback failed: ${message}`);
        logger.error(`Failed to send ${tag}`, {
            to,
            error: message,
        });
        return {
            sent: false,
            error: providerErrors.join('; '),
        };
    }
}

export async function sendWelcomeVerificationEmail(params) {
    if (env.NODE_ENV === 'test') {
        return { sent: false, skipped: true };
    }

    const subject = params.approvedByAdmin
        ? `PulseERP Account Approved (${params.role}) — Verify your email address`
        : 'Welcome to PulseERP — Verify your email address';
    const introLine = params.approvedByAdmin
        ? `Great news! An Administrator has approved your ${params.role} account application.`
        : `Your account has been created with the role: ${params.role}.`;
    const text = [
        `Hi ${params.name},`,
        '',
        `Welcome to PulseERP (Market Price, Availability & ML Price Forecasting)!`,
        introLine,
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
      <h1 style="margin:0 0 12px;font-size:22px;color:#ffffff;">${params.approvedByAdmin ? `Your ${escapeHtml(params.role)} account is approved, ${escapeHtml(params.name)}!` : `Welcome to PulseERP, ${escapeHtml(params.name)}!`}</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        ${params.approvedByAdmin ? 'An Administrator has approved your registration for the' : 'Your account has been created for the'} <strong>Market Price, Availability &amp; Price Forecasting ERP</strong> with role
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

    return deliverEmail({
        to: params.to,
        subject,
        text,
        html,
        tag: 'Welcome verification email',
    });
}

export async function sendPriceAlertEmail(params) {
    if (env.NODE_ENV === 'test') {
        return { sent: false, skipped: true };
    }

    const currencySymbol = params.currency === 'INR' ? '₹' : `${params.currency} `;
    const subject = `PulseERP Price Alert: ${params.productName} hit ${currencySymbol}${params.triggeredPrice.toLocaleString('en-IN')}`;
    const text = [
        `Hi ${params.name},`,
        '',
        params.title,
        params.message,
        params.supplierName ? `Supplier: ${params.supplierName}` : '',
        '',
        `Open Market Prices in PulseERP: ${params.appUrl}/prices`,
    ].filter(Boolean).join('\n');

    const html = `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#0f172a;padding:32px 16px;color:#e2e8f0;">
    <div style="max-width:560px;margin:0 auto;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:32px;">
      <div style="margin-bottom:18px;">
        <span style="display:inline-block;background:#10b98122;color:#34d399;border:1px solid #10b98155;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700;letter-spacing:0.05em;">
          PULSEERP PRICE ALERT
        </span>
      </div>
      <h1 style="margin:0 0 12px;font-size:20px;color:#ffffff;">${escapeHtml(params.title)}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#cbd5e1;">
        ${escapeHtml(params.message)}
      </p>
      <div style="background:#0f172a;border:1px solid #334155;border-radius:12px;padding:16px;margin-bottom:20px;">
        <div style="font-size:12px;color:#94a3b8;text-transform:uppercase;">Triggered Price</div>
        <div style="font-size:24px;font-weight:700;color:#38bdf8;margin-top:4px;">
          ${escapeHtml(currencySymbol)}${escapeHtml(params.triggeredPrice.toLocaleString('en-IN'))}
        </div>
        ${params.supplierName ? `<div style="font-size:12px;color:#cbd5e1;margin-top:6px;">Supplier: <strong>${escapeHtml(params.supplierName)}</strong></div>` : ''}
      </div>
      <a href="${escapeHtml(params.appUrl)}/prices"
         style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 22px;border-radius:10px;">
        Inspect Market Prices
      </a>
    </div>
  </div>`;

    return deliverEmail({
        to: params.to,
        subject,
        text,
        html,
        tag: 'Price alert email',
    });
}

function escapeHtml(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
