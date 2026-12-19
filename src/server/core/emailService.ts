/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * ShowDrive Server-Side Email Router & SMTP Transport (Web Hosting Canada / Generic SMTP).
 *
 * Connects all four ShowDrive mailboxes behind the scenes without exposing addresses in UI:
 *  - admin@showdrive.ca    -> Master Admin notifications, system & security alerts
 *  - privacy@showdrive.ca  -> PIPEDA / Law 25 / CASL privacy & data rights requests
 *  - sales@showdrive.ca    -> Stripe billing, subscriptions, refunds, win-back & referrals
 *  - contact@showdrive.ca  -> General inquiries, support & outbound reply-to
 *
 * Credentials are read exclusively from environment variables (never hardcoded).
 */

import nodemailer, { Transporter } from 'nodemailer';

export type ShowDriveMailboxRole = 'admin' | 'privacy' | 'sales' | 'contact';

export const SHOWDRIVE_EMAILS: Record<ShowDriveMailboxRole, string> = {
  admin: (process.env.EMAIL_ADMIN || 'admin@showdrive.ca').trim().toLowerCase(),
  privacy: (process.env.EMAIL_PRIVACY || 'privacy@showdrive.ca').trim().toLowerCase(),
  sales: (process.env.EMAIL_SALES || 'sales@showdrive.ca').trim().toLowerCase(),
  contact: (process.env.EMAIL_CONTACT || 'contact@showdrive.ca').trim().toLowerCase(),
};

const ROLE_DISPLAY_NAMES: Record<ShowDriveMailboxRole, string> = {
  admin: 'ShowDrive Admin',
  privacy: 'ShowDrive Privacy Officer',
  sales: 'ShowDrive Sales & Billing',
  contact: 'ShowDrive Support',
};

const ROLE_PASS_ENV_KEYS: Record<ShowDriveMailboxRole, string> = {
  admin: 'SMTP_PASS_ADMIN',
  privacy: 'SMTP_PASS_PRIVACY',
  sales: 'SMTP_PASS_SALES',
  contact: 'SMTP_PASS_CONTACT',
};

const transporterCache = new Map<string, Transporter>();

function resolveSmtpCredentials(role: ShowDriveMailboxRole): {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromAddress: string;
} | null {
  const host = (process.env.SMTP_HOST || 'mail.showdrive.ca').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  const roleSpecificPass = (process.env[ROLE_PASS_ENV_KEYS[role]] || '').trim();
  const sharedUser = (process.env.SMTP_USER || '').trim();
  const sharedPass = (process.env.SMTP_PASS || '').trim();

  if (roleSpecificPass) {
    const addr = SHOWDRIVE_EMAILS[role];
    return { host, port, secure, user: addr, pass: roleSpecificPass, fromAddress: addr };
  }

  if (sharedPass) {
    const user = sharedUser || SHOWDRIVE_EMAILS[role];
    return { host, port, secure, user, pass: sharedPass, fromAddress: SHOWDRIVE_EMAILS[role] };
  }

  return null;
}

function getTransporter(role: ShowDriveMailboxRole): {
  transporter: Transporter;
  fromHeader: string;
} | null {
  const creds = resolveSmtpCredentials(role);
  if (!creds) return null;

  const cacheKey = `${creds.host}:${creds.port}:${creds.secure}:${creds.user}`;
  let transporter = transporterCache.get(cacheKey);
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: creds.host,
      port: creds.port,
      secure: creds.secure,
      auth: {
        user: creds.user,
        pass: creds.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    transporterCache.set(cacheKey, transporter);
  }

  return {
    transporter,
    fromHeader: `"${ROLE_DISPLAY_NAMES[role]}" <${creds.fromAddress}>`,
  };
}

export interface SendShowDriveEmailOptions {
  /** Which ShowDrive mailbox sends this message (controls From header & SMTP account selection). */
  fromRole: ShowDriveMailboxRole;
  /** Destination address(es). */
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendShowDriveEmailResult {
  delivered: boolean;
  mode: 'smtp' | 'logged_unconfigured' | 'failed';
  messageId?: string;
  error?: string;
}

export async function sendShowDriveEmail(
  options: SendShowDriveEmailOptions
): Promise<SendShowDriveEmailResult> {
  const transportBundle = getTransporter(options.fromRole);

  if (!transportBundle) {
    console.log(`[ShowDrive Mail · Pending SMTP_PASS] (${options.fromRole})`, {
      from: SHOWDRIVE_EMAILS[options.fromRole],
      to: options.to,
      cc: options.cc,
      bcc: options.bcc,
      subject: options.subject,
    });
    return { delivered: false, mode: 'logged_unconfigured' };
  }

  try {
    const info = await transportBundle.transporter.sendMail({
      from: transportBundle.fromHeader,
      to: options.to,
      cc: options.cc,
      bcc: options.bcc,
      replyTo: options.replyTo || SHOWDRIVE_EMAILS.contact,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { delivered: true, mode: 'smtp', messageId: info.messageId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
    console.error(`[ShowDrive Mail · SMTP Error] (${options.fromRole}):`, msg);
    return { delivered: false, mode: 'failed', error: msg };
  }
}

/**
 * Routes an inbound inquiry topic to the right internal ShowDrive mailbox.
 */
export function resolveInboundMailboxForTopic(topic: string): ShowDriveMailboxRole {
  const lower = String(topic || '').toLowerCase();
  if (/privacy|pipeda|law\s*25|casl|data|gdpr|delet|export|consent|officer/.test(lower)) {
    return 'privacy';
  }
  if (/bill|price|plan|sales|venue|enterprise|refund|subscri|cancel|stripe|upgrade/.test(lower)) {
    return 'sales';
  }
  if (/admin|security|abuse|copyright|dmca|legal/.test(lower)) {
    return 'admin';
  }
  return 'contact';
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_PASS ||
      process.env.SMTP_PASS_ADMIN ||
      process.env.SMTP_PASS_PRIVACY ||
      process.env.SMTP_PASS_SALES ||
      process.env.SMTP_PASS_CONTACT
  );
}
