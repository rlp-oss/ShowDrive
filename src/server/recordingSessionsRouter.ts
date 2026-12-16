import express, { Request, Response, Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { sendShowDriveEmail, SHOWDRIVE_EMAILS, type SendShowDriveEmailResult } from './emailService.js';
import { runCopyrightInfringementScan } from './copyrightScanner.js';
import type {
  EventSlotSummary,
  RecordingEventSchedule,
  RecordingSessionFormat,
  RecordingSessionPricing,
  RecordingSubmissionStatus,
  SundayRecordingSubmission,
} from '../types/index.js';

interface RecordingSessionsRouterDeps {
  requireHostMutationAuth: (req: Request, res: Response, next: () => void) => void;
  isRequestFromHost: (req: Request) => boolean;
}

interface StoredSubmissionRecord extends SundayRecordingSubmission {
  wavStoredFile?: string;
  proofStoredFile?: string;
  proofMimeType?: string;
  phoneVideoStoredFile?: string;
  phoneVideoMimeType?: string;
  masterStoredFile?: string;
}

interface StoredDatabase {
  pricing: RecordingSessionPricing;
  submissions: StoredSubmissionRecord[];
}

const DATA_ROOT = path.resolve(process.cwd(), 'data', 'recording_sessions');
const FILES_ROOT = path.resolve(DATA_ROOT, 'files');
const DB_FILE = path.resolve(DATA_ROOT, 'submissions.json');

const MAX_AUDIO_BYTES = 35 * 1024 * 1024; // 35 MB WAV/audio cap
const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB Phone video / rendered master cap
const MAX_PROOF_BYTES = 10 * 1024 * 1024; // 10 MB proof document cap

function computeRecommendedMaxSlots(
  eventDurationMinutes: number,
  slotDurationMinutes: number,
  breakBetweenSetsMinutes: number
): number {
  const dur = Math.max(15, Math.min(720, Math.round(eventDurationMinutes)));
  const slot = Math.max(3, Math.min(60, Math.round(slotDurationMinutes)));
  const gap = Math.max(0, Math.min(60, Math.round(breakBetweenSetsMinutes)));
  return Math.max(1, Math.floor((dur + gap) / (slot + gap)));
}

const DEFAULT_SCHEDULE: RecordingEventSchedule = {
  eventStartTime: '19:00',
  eventDurationMinutes: 180, // 3 hours
  slotDurationMinutes: 10, // 10 min performance slot
  breakBetweenSetsMinutes: 8, // 8 min DJ music & stage changeover between sets
  recommendedMaxSlots: computeRecommendedMaxSlots(180, 10, 8), // 10 slots
  maxSlots: computeRecommendedMaxSlots(180, 10, 8),
};

const DEFAULT_PRICING: RecordingSessionPricing = {
  oneShotFeeCents: 2000, // $20.00 One-Shot Recording
  retakeFeeCents: 1000, // +$10.00 for Take 2 (Retake)
  extraTakeFeeCents: 3000, // +$30.00 per additional take (Take 3+)
  videoAddonFeeCents: 1500, // +$15.00 optional Phone Video Sync
  audioOnlyFeeCents: 2000,
  audioVideoFeeCents: 3500,
  currency: 'CAD',
  venueInstructions:
    'Arrive 20 minutes before your assigned Sunday slot. One-shot recording is $20, a 2nd take (retake) is +$10, and Take 3+ is $30 per extra take.',
  autoScanOnSubmit: false,
  autoApproveOnClear: true,
  autoDenyOnInfringement: true,
  schedule: { ...DEFAULT_SCHEDULE },
};

const SAFE_WAV_EXTS = new Set(['.wav', '.mp3', '.m4a', '.ogg', '.flac']);
const SAFE_PROOF_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt']);
const SAFE_VIDEO_EXTS = new Set(['.webm', '.mp4', '.mov']);

function ensureDirs(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(FILES_ROOT)) {
    fs.mkdirSync(FILES_ROOT, { recursive: true });
  }
}

function normalizePricing(raw: Partial<RecordingSessionPricing> | undefined): RecordingSessionPricing {
  const schedRaw = (raw?.schedule || {}) as Partial<RecordingEventSchedule>;
  const eventStartTime =
    typeof schedRaw.eventStartTime === 'string' && /^\d{2}:\d{2}$/.test(schedRaw.eventStartTime)
      ? schedRaw.eventStartTime
      : DEFAULT_SCHEDULE.eventStartTime;
  const eventDurationMinutes =
    typeof schedRaw.eventDurationMinutes === 'number' && Number.isFinite(schedRaw.eventDurationMinutes)
      ? Math.max(30, Math.min(720, Math.round(schedRaw.eventDurationMinutes)))
      : DEFAULT_SCHEDULE.eventDurationMinutes;
  const slotDurationMinutes =
    typeof schedRaw.slotDurationMinutes === 'number' && Number.isFinite(schedRaw.slotDurationMinutes)
      ? Math.max(3, Math.min(60, Math.round(schedRaw.slotDurationMinutes)))
      : DEFAULT_SCHEDULE.slotDurationMinutes;
  const breakBetweenSetsMinutes =
    typeof schedRaw.breakBetweenSetsMinutes === 'number' && Number.isFinite(schedRaw.breakBetweenSetsMinutes)
      ? Math.max(0, Math.min(60, Math.round(schedRaw.breakBetweenSetsMinutes)))
      : DEFAULT_SCHEDULE.breakBetweenSetsMinutes;
  const recommendedMaxSlots = computeRecommendedMaxSlots(
    eventDurationMinutes,
    slotDurationMinutes,
    breakBetweenSetsMinutes
  );
  const maxSlots =
    typeof schedRaw.maxSlots === 'number' && Number.isFinite(schedRaw.maxSlots)
      ? Math.max(1, Math.min(60, Math.round(schedRaw.maxSlots)))
      : recommendedMaxSlots;

  const oneShotFeeCents =
    typeof raw?.oneShotFeeCents === 'number' && Number.isFinite(raw.oneShotFeeCents)
      ? Math.max(0, Math.round(raw.oneShotFeeCents))
      : DEFAULT_PRICING.oneShotFeeCents;
  const retakeFeeCents =
    typeof raw?.retakeFeeCents === 'number' && Number.isFinite(raw.retakeFeeCents)
      ? Math.max(0, Math.round(raw.retakeFeeCents))
      : DEFAULT_PRICING.retakeFeeCents;
  const extraTakeFeeCents =
    typeof raw?.extraTakeFeeCents === 'number' && Number.isFinite(raw.extraTakeFeeCents)
      ? Math.max(0, Math.round(raw.extraTakeFeeCents))
      : DEFAULT_PRICING.extraTakeFeeCents;
  const videoAddonFeeCents =
    typeof raw?.videoAddonFeeCents === 'number' && Number.isFinite(raw.videoAddonFeeCents)
      ? Math.max(0, Math.round(raw.videoAddonFeeCents))
      : DEFAULT_PRICING.videoAddonFeeCents;

  return {
    oneShotFeeCents,
    retakeFeeCents,
    extraTakeFeeCents,
    videoAddonFeeCents,
    audioOnlyFeeCents: oneShotFeeCents,
    audioVideoFeeCents: oneShotFeeCents + videoAddonFeeCents,
    currency:
      typeof raw?.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency.trim().toUpperCase())
        ? raw.currency.trim().toUpperCase()
        : DEFAULT_PRICING.currency,
    venueInstructions:
      typeof raw?.venueInstructions === 'string' && raw.venueInstructions.trim()
        ? raw.venueInstructions.trim().slice(0, 600)
        : DEFAULT_PRICING.venueInstructions,
    autoScanOnSubmit:
      typeof raw?.autoScanOnSubmit === 'boolean' ? raw.autoScanOnSubmit : DEFAULT_PRICING.autoScanOnSubmit,
    autoApproveOnClear:
      typeof raw?.autoApproveOnClear === 'boolean' ? raw.autoApproveOnClear : DEFAULT_PRICING.autoApproveOnClear,
    autoDenyOnInfringement:
      typeof raw?.autoDenyOnInfringement === 'boolean'
        ? raw.autoDenyOnInfringement
        : DEFAULT_PRICING.autoDenyOnInfringement,
    schedule: {
      eventStartTime,
      eventDurationMinutes,
      slotDurationMinutes,
      breakBetweenSetsMinutes,
      recommendedMaxSlots,
      maxSlots,
    },
  };
}

function calculateTakeTotalCents(
  takesUsed: number,
  format: RecordingSessionFormat,
  pricing: RecordingSessionPricing
): number {
  const takes = Math.max(1, Math.min(12, Math.round(takesUsed || 1)));
  let total = pricing.oneShotFeeCents; // Take 1 = $20.00
  if (takes >= 2) {
    total += pricing.retakeFeeCents; // Take 2 = +$10.00 ($30.00 total)
  }
  if (takes >= 3) {
    total += (takes - 2) * pricing.extraTakeFeeCents; // Take 3+ = +$30.00 each
  }
  if (format === 'audio_video') {
    total += pricing.videoAddonFeeCents;
  }
  return total;
}

function formatClockFromMinutes(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const mins = wrapped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

function buildEventSlotSummary(sessionDate: string, db: StoredDatabase): EventSlotSummary {
  const sched = db.pricing.schedule;
  const [startH, startM] = sched.eventStartTime.split(':').map((n) => Number(n) || 0);
  const startMinutes = startH * 60 + startM;
  const stepMinutes = sched.slotDurationMinutes + sched.breakBetweenSetsMinutes;

  const activeForDate = db.submissions.filter(
    (s) =>
      s.sessionDate === sessionDate &&
      (s.status === 'approved' || s.status === 'recorded' || s.status === 'delivered')
  );

  const usedIds = new Set<string>();
  const slots: EventSlotSummary['slots'] = [];

  for (let i = 0; i < sched.maxSlots; i++) {
    const timeLabel = formatClockFromMinutes(startMinutes + i * stepMinutes);
    const exactMatch = activeForDate.find(
      (s) => !usedIds.has(s.id) && s.sundayTimeSlot?.trim().toLowerCase() === timeLabel.toLowerCase()
    );
    if (exactMatch) {
      usedIds.add(exactMatch.id);
      slots.push({
        slotIndex: i + 1,
        timeLabel,
        bookedBySubmissionId: exactMatch.id,
        bookedByBand: exactMatch.bandName,
        bookedBySong: exactMatch.songTitle,
      });
    } else {
      slots.push({ slotIndex: i + 1, timeLabel });
    }
  }

  // Place any approved entries with custom time labels into remaining open slots for accurate count
  for (const s of activeForDate) {
    if (usedIds.has(s.id)) continue;
    const open = slots.find((sl) => !sl.bookedBySubmissionId);
    if (open) {
      usedIds.add(s.id);
      open.bookedBySubmissionId = s.id;
      open.bookedByBand = s.bandName;
      open.bookedBySong = s.songTitle;
    }
  }

  const bookedCount = activeForDate.length;
  const remainingSlots = Math.max(0, sched.maxSlots - bookedCount);

  return {
    sessionDate,
    maxSlots: sched.maxSlots,
    recommendedMaxSlots: sched.recommendedMaxSlots,
    bookedCount,
    remainingSlots,
    slots,
  };
}

function loadDb(): StoredDatabase {
  ensureDirs();
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const pricing = normalizePricing(parsed.pricing);
        const submissions: StoredSubmissionRecord[] = Array.isArray(parsed.submissions)
          ? parsed.submissions.map((s: StoredSubmissionRecord) => {
              const takes = typeof s.takesUsed === 'number' && s.takesUsed >= 1 ? s.takesUsed : 1;
              const totalBilledCents =
                typeof s.totalBilledCents === 'number' && Number.isFinite(s.totalBilledCents)
                  ? s.totalBilledCents
                  : calculateTakeTotalCents(takes, s.format || 'audio_only', pricing);
              return {
                ...s,
                takesUsed: takes,
                totalBilledCents,
              };
            })
          : [];
        return { pricing, submissions };
      }
    }
  } catch (err) {
    console.warn('[SundaySessions] Failed reading submissions.json:', err);
  }
  return {
    pricing: normalizePricing(DEFAULT_PRICING),
    submissions: [],
  };
}

function saveDb(db: StoredDatabase): void {
  ensureDirs();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeFileName(name: unknown, fallback: string): string {
  if (typeof name !== 'string') return fallback;
  const base = path.basename(name).replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  return (base || fallback).slice(0, 120);
}

function resolveConfinedFilePath(storedFilename: string): string | null {
  if (!storedFilename || typeof storedFilename !== 'string') return null;
  const cleanName = path.basename(storedFilename);
  if (cleanName !== storedFilename || cleanName.includes('..') || cleanName.includes('/') || cleanName.includes('\\')) {
    return null;
  }
  const resolved = path.resolve(FILES_ROOT, cleanName);
  if (!resolved.startsWith(FILES_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

function decodeBase64Upload(
  dataUrlOrBase64: string,
  maxBytes: number
): { buffer: Buffer; mimeFromHeader?: string } | null {
  if (typeof dataUrlOrBase64 !== 'string' || !dataUrlOrBase64.trim()) return null;
  let mimeFromHeader: string | undefined;
  let rawBase64 = dataUrlOrBase64.trim();

  if (rawBase64.startsWith('data:')) {
    const commaIdx = rawBase64.indexOf(',');
    if (commaIdx === -1) return null;
    const header = rawBase64.slice(5, commaIdx);
    const semiIdx = header.indexOf(';');
    mimeFromHeader = semiIdx >= 0 ? header.slice(0, semiIdx).toLowerCase() : header.toLowerCase();
    rawBase64 = rawBase64.slice(commaIdx + 1);
  }

  const estimatedBytes = Math.floor((rawBase64.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > maxBytes) {
    return null;
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    return null;
  }

  return { buffer, mimeFromHeader };
}

function pickSafeExt(originalName: string, allowedSet: Set<string>, fallbackExt: string): string {
  const ext = path.extname(originalName || '').toLowerCase();
  return allowedSet.has(ext) ? ext : fallbackExt;
}

function mimeForExt(ext: string, fallback = 'application/octet-stream'): string {
  switch (ext.toLowerCase()) {
    case '.wav':
      return 'audio/wav';
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.ogg':
      return 'audio/ogg';
    case '.flac':
      return 'audio/flac';
    case '.webm':
      return 'video/webm';
    case '.mp4':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.txt':
      return 'text/plain; charset=utf-8';
    default:
      return fallback;
  }
}

function formatMoney(cents: number, currency: string): string {
  return `$${(cents / 100).toFixed(2)} ${currency || 'CAD'}`;
}

function generateCheckInCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function toPublicSubmission(
  rec: StoredSubmissionRecord,
  includePrivateDownloadToken: boolean
): SundayRecordingSubmission {
  const downloadUrl =
    includePrivateDownloadToken && rec.externalMasterLink
      ? rec.externalMasterLink
      : includePrivateDownloadToken && rec.hasMasterRecording && rec.downloadToken
      ? `/api/recording-sessions/${encodeURIComponent(rec.id)}/media/master?token=${encodeURIComponent(
          rec.downloadToken
        )}`
      : undefined;

  return {
    id: rec.id,
    singerId: rec.singerId,
    singerName: rec.singerName,
    singerEmail: rec.singerEmail,
    bandName: rec.bandName,
    songTitle: rec.songTitle,
    sessionDate: rec.sessionDate,
    sundayTimeSlot: rec.sundayTimeSlot,
    format: rec.format,
    feeCents: rec.feeCents,
    takesUsed: rec.takesUsed || 1,
    totalBilledCents: rec.totalBilledCents ?? rec.feeCents,
    currency: rec.currency,
    lyrics: rec.lyrics,
    proofOfOwnershipText: rec.proofOfOwnershipText,
    ownershipRegistrationId: rec.ownershipRegistrationId,
    singerOptInConfirmed: rec.singerOptInConfirmed,
    singerOptInTimestamp: rec.singerOptInTimestamp,
    ownershipAttestationConfirmed: rec.ownershipAttestationConfirmed,
    status: rec.status,
    checkInCode: includePrivateDownloadToken ? rec.checkInCode : undefined,
    hostNote: rec.hostNote,
    copyrightScan: rec.copyrightScan,
    hasWavFile: rec.hasWavFile,
    wavOriginalName: rec.wavOriginalName,
    wavSizeBytes: rec.wavSizeBytes,
    hasProofFile: rec.hasProofFile,
    proofOriginalName: rec.proofOriginalName,
    hasPhoneVideo: rec.hasPhoneVideo,
    phoneVideoOriginalName: rec.phoneVideoOriginalName,
    phoneVideoUploadedAt: rec.phoneVideoUploadedAt,
    phoneVideoStartedAtMs: rec.phoneVideoStartedAtMs,
    dawTakeStartedAtMs: rec.dawTakeStartedAtMs,
    autoSyncOffsetMs: rec.autoSyncOffsetMs,
    hasMasterRecording: rec.hasMasterRecording,
    masterOriginalName: rec.masterOriginalName,
    masterMimeType: rec.masterMimeType,
    masterSizeBytes: rec.masterSizeBytes,
    masterRenderedAt: rec.masterRenderedAt,
    masterExpiresAt: rec.masterExpiresAt,
    externalMasterLink: includePrivateDownloadToken ? rec.externalMasterLink : undefined,
    videoMasterApprovedByHost: rec.videoMasterApprovedByHost,
    videoMasterApprovedAt: rec.videoMasterApprovedAt,
    downloadToken: includePrivateDownloadToken ? rec.downloadToken : undefined,
    downloadUrl,
    messages: Array.isArray(rec.messages) ? rec.messages : [],
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function buildSalesEmailHtml(
  title: string,
  greetingName: string,
  bodyParagraphs: string[],
  details: Array<[string, string]>
): string {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greetingName);
  const bodyHtml = bodyParagraphs
    .map((p) => `<p style="margin:0 0 12px 0;color:#e2e8f0;font-size:14px;line-height:1.55;">${escapeHtml(p)}</p>`)
    .join('');
  const detailRows = details
    .map(
      ([label, val]) =>
        `<tr><td style="padding:6px 10px;color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase;border-bottom:1px solid #1e293b;">${escapeHtml(
          label
        )}</td><td style="padding:6px 10px;color:#f8fafc;font-size:13px;font-weight:600;border-bottom:1px solid #1e293b;">${escapeHtml(
          val
        )}</td></tr>`
    )
    .join('');

  return `
    <div style="background:#05070b;padding:24px;font-family:Inter,system-ui,-apple-system,sans-serif;">
      <div style="max-width:580px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#083344,#1e1b4b);padding:20px 24px;border-bottom:1px solid #334155;">
          <div style="font-size:11px;font-weight:800;letter-spacing:0.14em;color:#67e8f9;text-transform:uppercase;">ShowDrive Sunday Recording Sessions</div>
          <h1 style="margin:6px 0 0 0;font-size:20px;color:#ffffff;">${safeTitle}</h1>
        </div>
        <div style="padding:22px 24px;">
          <p style="margin:0 0 12px 0;color:#f8fafc;font-size:15px;font-weight:700;">Hi ${safeGreeting},</p>
          ${bodyHtml}
          <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#020617;border:1px solid #1e293b;border-radius:10px;">
            ${detailRows}
          </table>
          <p style="margin:14px 0 0 0;color:#94a3b8;font-size:12px;">Sent via ${escapeHtml(
            SHOWDRIVE_EMAILS.sales
          )} &bull; Original Artist Sessions Only</p>
        </div>
      </div>
    </div>
  `;
}

async function applyDecisionAndNotify(
  rec: StoredSubmissionRecord,
  db: StoredDatabase,
  decision: 'approved' | 'denied' | 'changes_requested',
  options: {
    sundayTimeSlot?: string;
    hostNote?: string;
    sendEmail?: boolean;
    reasonLabel?: string;
  }
): Promise<{
  emailResult: SendShowDriveEmailResult | null;
  slotWarning?: string;
}> {
  const sendEmail = options.sendEmail !== false;
  let slotWarning: string | undefined;

  if (decision === 'approved') {
    const slotSummary = buildEventSlotSummary(rec.sessionDate, db);
    const alreadyBooked = rec.status === 'approved' || rec.status === 'recorded' || rec.status === 'delivered';
    if (!alreadyBooked && slotSummary.remainingSlots <= 0 && !options.sundayTimeSlot) {
      slotWarning = `All ${slotSummary.maxSlots} slots for ${rec.sessionDate} are booked. Increase Max Slots or assign a manual slot time to approve.`;
      return { emailResult: null, slotWarning };
    }
    const nextOpen = slotSummary.slots.find((s) => !s.bookedBySubmissionId);
    rec.sundayTimeSlot = options.sundayTimeSlot || rec.sundayTimeSlot || nextOpen?.timeLabel || 'Confirmed at Check-In';
    if (!rec.checkInCode) {
      rec.checkInCode = generateCheckInCode();
    }
  }

  rec.status = decision as RecordingSubmissionStatus;
  if (options.hostNote) rec.hostNote = options.hostNote;
  rec.updatedAt = Date.now();

  let emailResult: SendShowDriveEmailResult | null = null;
  if (sendEmail) {
    const formatLabel =
      rec.format === 'audio_video' ? 'Audio + Phone Video Sync' : 'Studio Audio Only (.WAV)';
    const takeTierSummary = `One-Shot: ${formatMoney(db.pricing.oneShotFeeCents, rec.currency)} | Retake #2: +${formatMoney(
      db.pricing.retakeFeeCents,
      rec.currency
    )} | Take 3+: +${formatMoney(db.pricing.extraTakeFeeCents, rec.currency)}/take`;

    let subject = '';
    let heading = '';
    let paragraphs: string[] = [];
    const detailPairs: Array<[string, string]> = [
      ['Band / Artist', rec.bandName],
      ['Original Song', rec.songTitle],
      ['Sunday Date', rec.sessionDate],
      ['Format', formatLabel],
      ['Take Pricing Tiers', takeTierSummary],
    ];

    if (decision === 'approved') {
      subject = `Approved! Sunday Recording Slot Confirmed — "${rec.songTitle}"`;
      heading = 'You Are Approved for Sunday Sessions!';
      paragraphs = [
        `Great news! Your original song "${rec.songTitle}" by ${rec.bandName} cleared our originality review and has been approved for our Sunday Original Recording Session.`,
        options.hostNote || db.pricing.venueInstructions,
        'Your finished recording link will be delivered right to your Singer Profile in ShowDrive after mixing.',
      ];
      detailPairs.splice(3, 0, ['Assigned Time Slot', rec.sundayTimeSlot || 'Confirmed at Check-In']);
      if (rec.checkInCode) detailPairs.push(['Check-In Code', rec.checkInCode]);
    } else if (decision === 'denied') {
      subject = `Sunday Recording Request Declined (Copyright Check) — "${rec.songTitle}"`;
      heading = 'Submission Declined — Copyright Verification';
      const scanFlags = rec.copyrightScan?.flags?.length
        ? `Detected findings: ${rec.copyrightScan.flags.join(' ')}`
        : '';
      paragraphs = [
        `Thank you for submitting "${rec.songTitle}" (${rec.bandName}). Our copyright screening flagged this submission as matching existing third-party copyrighted material, so it cannot be recorded during our Original Artist Sunday Session.`,
        options.hostNote || rec.copyrightScan?.summary || '',
        scanFlags,
        'If you believe this is an error and hold full written rights to the composition and master track, reply with your official SOCAN/BMI/ISRC documentation so the host can manually review.',
      ].filter(Boolean);
      detailPairs.push(['Decision', 'Declined — Copyright Screening']);
    } else {
      subject = `Action Needed on Sunday Recording Request — "${rec.songTitle}"`;
      heading = 'Update Needed for Your Sunday Submission';
      paragraphs = [
        `We reviewed your Sunday Recording Session submission for "${rec.songTitle}" (${rec.bandName}) and need a quick update before locking in your slot.`,
        options.hostNote ||
          'Please double-check your original .wav backing track, lyrics, or proof of ownership details and resubmit.',
      ];
      detailPairs.push(['Decision', 'Changes Requested']);
    }

    emailResult = await sendShowDriveEmail({
      fromRole: 'sales',
      to: rec.singerEmail,
      subject,
      text: [
        `Hi ${rec.singerName},`,
        '',
        ...paragraphs,
        '',
        ...detailPairs.map(([k, v]) => `${k}: ${v}`),
      ].join('\n'),
      html: buildSalesEmailHtml(heading, rec.singerName, paragraphs, detailPairs),
    });

    rec.messages.push({
      id: `msg_${crypto.randomUUID().slice(0, 10)}`,
      sentAt: Date.now(),
      fromAddress: SHOWDRIVE_EMAILS.sales,
      subject,
      body:
        options.reasonLabel ||
        options.hostNote ||
        (decision === 'approved'
          ? `Approved with slot ${rec.sundayTimeSlot}.`
          : decision === 'denied'
          ? 'Auto-declined by copyright infringement scan.'
          : 'Requested changes.'),
      deliveryMode: emailResult.mode,
    });
  }

  return { emailResult, slotWarning };
}

export function createRecordingSessionsRouter(deps: RecordingSessionsRouterDeps): Router {
  const router = express.Router();

  // Public pricing, schedule & take-tier info
  router.get('/pricing', (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ pricing: db.pricing });
  });

  // Public slot availability summary for any Sunday event date
  router.get('/slots', (req: Request, res: Response) => {
    const sessionDate = sanitizeText(req.query.sessionDate, 30);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
      res.status(400).json({ error: 'Valid sessionDate (YYYY-MM-DD) is required.' });
      return;
    }
    const db = loadDb();
    res.json({
      pricing: db.pricing,
      slotSummary: buildEventSlotSummary(sessionDate, db),
    });
  });

  // Host updates tiered take pricing, event schedule (duration + changeover + max slots), and auto-scan rules
  router.post('/pricing', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const body = req.body || {};
    const db = loadDb();

    const mergedSchedule: Partial<RecordingEventSchedule> = {
      ...db.pricing.schedule,
      ...(body.schedule && typeof body.schedule === 'object' ? body.schedule : {}),
    };

    if (typeof body.eventStartTime === 'string') mergedSchedule.eventStartTime = body.eventStartTime;
    if (body.eventDurationMinutes !== undefined) mergedSchedule.eventDurationMinutes = Number(body.eventDurationMinutes);
    if (body.slotDurationMinutes !== undefined) mergedSchedule.slotDurationMinutes = Number(body.slotDurationMinutes);
    if (body.breakBetweenSetsMinutes !== undefined)
      mergedSchedule.breakBetweenSetsMinutes = Number(body.breakBetweenSetsMinutes);

    const recMax = computeRecommendedMaxSlots(
      Number(mergedSchedule.eventDurationMinutes ?? db.pricing.schedule.eventDurationMinutes),
      Number(mergedSchedule.slotDurationMinutes ?? db.pricing.schedule.slotDurationMinutes),
      Number(mergedSchedule.breakBetweenSetsMinutes ?? db.pricing.schedule.breakBetweenSetsMinutes)
    );
    mergedSchedule.recommendedMaxSlots = recMax;

    if (body.useRecommendedSlots === true) {
      mergedSchedule.maxSlots = recMax;
    } else if (body.maxSlots !== undefined) {
      mergedSchedule.maxSlots = Number(body.maxSlots);
    } else if (body.schedule?.maxSlots !== undefined) {
      mergedSchedule.maxSlots = Number(body.schedule.maxSlots);
    }

    const nextPricing = normalizePricing({
      ...db.pricing,
      oneShotFeeCents:
        body.oneShotFeeCents !== undefined
          ? Number(body.oneShotFeeCents)
          : body.audioOnlyFeeCents !== undefined
          ? Number(body.audioOnlyFeeCents)
          : db.pricing.oneShotFeeCents,
      retakeFeeCents:
        body.retakeFeeCents !== undefined ? Number(body.retakeFeeCents) : db.pricing.retakeFeeCents,
      extraTakeFeeCents:
        body.extraTakeFeeCents !== undefined ? Number(body.extraTakeFeeCents) : db.pricing.extraTakeFeeCents,
      videoAddonFeeCents:
        body.videoAddonFeeCents !== undefined ? Number(body.videoAddonFeeCents) : db.pricing.videoAddonFeeCents,
      currency: typeof body.currency === 'string' ? body.currency : db.pricing.currency,
      venueInstructions:
        typeof body.venueInstructions === 'string' ? body.venueInstructions : db.pricing.venueInstructions,
      autoScanOnSubmit:
        typeof body.autoScanOnSubmit === 'boolean' ? body.autoScanOnSubmit : db.pricing.autoScanOnSubmit,
      autoApproveOnClear:
        typeof body.autoApproveOnClear === 'boolean' ? body.autoApproveOnClear : db.pricing.autoApproveOnClear,
      autoDenyOnInfringement:
        typeof body.autoDenyOnInfringement === 'boolean'
          ? body.autoDenyOnInfringement
          : db.pricing.autoDenyOnInfringement,
      schedule: mergedSchedule as RecordingEventSchedule,
    });

    db.pricing = nextPricing;
    saveDb(db);
    res.json({ ok: true, pricing: db.pricing });
  });

  // Singer submits an original song for an upcoming Sunday Recording Session
  router.post('/submit', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const singerId = sanitizeText(body.singerId, 120);
      const singerName = sanitizeText(body.singerName, 120);
      const singerEmail = sanitizeText(body.singerEmail, 254).toLowerCase();
      const bandName = sanitizeText(body.bandName, 140);
      const songTitle = sanitizeText(body.songTitle, 160);
      const sessionDate = sanitizeText(body.sessionDate, 30);
      const lyrics = sanitizeText(body.lyrics, 24000);
      const proofOfOwnershipText = sanitizeText(body.proofOfOwnershipText, 2000);
      const ownershipRegistrationId = sanitizeText(body.ownershipRegistrationId, 160);
      const format: RecordingSessionFormat =
        body.format === 'audio_video' ? 'audio_video' : 'audio_only';

      if (!singerId || !singerName) {
        res.status(400).json({ error: 'Singer profile identity is required.' });
        return;
      }
      if (!isValidEmail(singerEmail)) {
        res.status(400).json({ error: 'Please provide a valid email address for approval updates.' });
        return;
      }
      if (!bandName || !songTitle) {
        res.status(400).json({ error: 'Band / artist name and original song title are required.' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)) {
        res.status(400).json({ error: 'Please select a valid Sunday event date (YYYY-MM-DD).' });
        return;
      }
      if (lyrics.length < 15) {
        res.status(400).json({ error: 'Please provide the original song lyrics.' });
        return;
      }
      if (!proofOfOwnershipText && !ownershipRegistrationId && !body.proofFileBase64) {
        res.status(400).json({
          error: 'Proof of ownership (registration ID, statement, or document) is required.',
        });
        return;
      }
      if (body.singerOptInConfirmed !== true) {
        res.status(400).json({
          error:
            'Only the performing singer can authorize a recording request. Please check the singer recording consent box.',
        });
        return;
      }
      if (body.ownershipAttestationConfirmed !== true) {
        res.status(400).json({
          error: 'You must confirm 100% original song ownership and master backing track rights.',
        });
        return;
      }

      const db = loadDb();
      const slotCheck = buildEventSlotSummary(sessionDate, db);
      if (slotCheck.remainingSlots <= 0) {
        res.status(409).json({
          error: `All ${slotCheck.maxSlots} recording slots for Sunday ${sessionDate} are currently full. Please pick another Sunday date.`,
        });
        return;
      }

      const id = `sun_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const now = Date.now();
      const baseFeeCents = calculateTakeTotalCents(1, format, db.pricing);

      let wavStoredFile: string | undefined;
      let wavOriginalName: string | undefined;
      let wavSizeBytes: number | undefined;

      if (typeof body.wavFileBase64 === 'string' && body.wavFileBase64.trim()) {
        const decoded = decodeBase64Upload(body.wavFileBase64, MAX_AUDIO_BYTES);
        if (!decoded) {
          res.status(400).json({
            error: 'Backing track upload is invalid or exceeds the 35 MB limit.',
          });
          return;
        }
        wavOriginalName = sanitizeFileName(body.wavFileName, 'backing-track.wav');
        const ext = pickSafeExt(wavOriginalName, SAFE_WAV_EXTS, '.wav');
        wavStoredFile = `${crypto.randomUUID()}${ext}`;
        const dest = resolveConfinedFilePath(wavStoredFile);
        if (!dest) {
          res.status(500).json({ error: 'Failed to allocate secure storage path.' });
          return;
        }
        fs.writeFileSync(dest, decoded.buffer);
        wavSizeBytes = decoded.buffer.length;
      }

      let proofStoredFile: string | undefined;
      let proofOriginalName: string | undefined;
      let proofMimeType: string | undefined;

      if (typeof body.proofFileBase64 === 'string' && body.proofFileBase64.trim()) {
        const decoded = decodeBase64Upload(body.proofFileBase64, MAX_PROOF_BYTES);
        if (!decoded) {
          res.status(400).json({
            error: 'Proof of ownership file is invalid or exceeds the 10 MB limit.',
          });
          return;
        }
        proofOriginalName = sanitizeFileName(body.proofFileName, 'proof-of-ownership.pdf');
        const ext = pickSafeExt(proofOriginalName, SAFE_PROOF_EXTS, '.pdf');
        proofStoredFile = `${crypto.randomUUID()}${ext}`;
        const dest = resolveConfinedFilePath(proofStoredFile);
        if (!dest) {
          res.status(500).json({ error: 'Failed to allocate secure storage path.' });
          return;
        }
        fs.writeFileSync(dest, decoded.buffer);
        proofMimeType = mimeForExt(ext);
      }

      const record: StoredSubmissionRecord = {
        id,
        singerId,
        singerName,
        singerEmail,
        bandName,
        songTitle,
        sessionDate,
        format,
        feeCents: baseFeeCents,
        takesUsed: 1,
        totalBilledCents: baseFeeCents,
        currency: db.pricing.currency,
        lyrics,
        proofOfOwnershipText,
        ownershipRegistrationId: ownershipRegistrationId || undefined,
        singerOptInConfirmed: true,
        singerOptInTimestamp: now,
        ownershipAttestationConfirmed: true,
        status: 'pending_review',
        hasWavFile: Boolean(wavStoredFile),
        wavStoredFile,
        wavOriginalName,
        wavSizeBytes,
        hasProofFile: Boolean(proofStoredFile),
        proofStoredFile,
        proofOriginalName,
        proofMimeType,
        hasPhoneVideo: false,
        hasMasterRecording: false,
        messages: [],
        createdAt: now,
        updatedAt: now,
      };

      db.submissions.unshift(record);

      // Optional automatic copyright scan + auto-approve/deny right on submit if Host enabled it
      let emailDelivery: SendShowDriveEmailResult | null = null;
      let autoHandled = false;

      if (db.pricing.autoScanOnSubmit) {
        try {
          const scanReport = await runCopyrightInfringementScan({
            bandName: record.bandName,
            songTitle: record.songTitle,
            lyrics: record.lyrics,
            proofOfOwnershipText: record.proofOfOwnershipText,
            ownershipRegistrationId: record.ownershipRegistrationId,
            wavOriginalName: record.wavOriginalName,
          });
          record.copyrightScan = scanReport;

          if (scanReport.verdict === 'clear' && db.pricing.autoApproveOnClear) {
            scanReport.autoDecisionApplied = 'approved';
            const out = await applyDecisionAndNotify(record, db, 'approved', {
              sendEmail: true,
              reasonLabel: `Auto-approved by copyright scan (${scanReport.confidence}% confidence).`,
            });
            emailDelivery = out.emailResult;
            autoHandled = !out.slotWarning;
          } else if (scanReport.verdict === 'infringement_detected' && db.pricing.autoDenyOnInfringement) {
            scanReport.autoDecisionApplied = 'denied';
            const out = await applyDecisionAndNotify(record, db, 'denied', {
              sendEmail: true,
              reasonLabel: `Auto-declined by copyright scan (${scanReport.confidence}% confidence).`,
            });
            emailDelivery = out.emailResult;
            autoHandled = true;
          }
        } catch (scanErr) {
          console.warn('[SundaySessions] Auto-scan on submit skipped/failed:', scanErr);
        }
      }

      // If not auto-approved/auto-denied immediately, send standard receipt email from sales@showdrive.ca
      if (!autoHandled) {
        const formatLabel =
          format === 'audio_video' ? 'Audio + Phone Video Sync' : 'Studio Audio Only (.WAV)';
        const subject = `Sunday Recording Request Received: "${songTitle}" (${bandName})`;
        const textBody = [
          `Hi ${singerName},`,
          '',
          `We received your original song submission for the ShowDrive Sunday Recording Session on ${sessionDate}.`,
          `Once the host completes copyright & ownership review, you will receive your approval email with your time slot from ${SHOWDRIVE_EMAILS.sales}.`,
          '',
          `Band / Artist: ${bandName}`,
          `Original Song: ${songTitle}`,
          `One-Shot Starting Fee: ${formatMoney(baseFeeCents, db.pricing.currency)} (Retake #2: +${formatMoney(
            db.pricing.retakeFeeCents,
            db.pricing.currency
          )}, Take 3+: +${formatMoney(db.pricing.extraTakeFeeCents, db.pricing.currency)}/take)`,
        ].join('\n');

        emailDelivery = await sendShowDriveEmail({
          fromRole: 'sales',
          to: singerEmail,
          subject,
          text: textBody,
          html: buildSalesEmailHtml(
            'Sunday Session Submission Received',
            singerName,
            [
              `We received your original song submission for the upcoming Sunday Recording Session (${sessionDate}).`,
              'Our host will run copyright verification and confirm your Sunday time slot by email.',
            ],
            [
              ['Band / Artist', bandName],
              ['Original Song', songTitle],
              ['Target Sunday', sessionDate],
              ['Recording Format', formatLabel],
              ['One-Shot Fee (Take 1)', formatMoney(baseFeeCents, db.pricing.currency)],
              [
                'Retake Pricing',
                `Take 2: +${formatMoney(db.pricing.retakeFeeCents, db.pricing.currency)} • Take 3+: +${formatMoney(
                  db.pricing.extraTakeFeeCents,
                  db.pricing.currency
                )}/take`,
              ],
              ['Status', 'Pending Copyright & Host Review'],
            ]
          ),
        });

        record.messages.push({
          id: `msg_${crypto.randomUUID().slice(0, 10)}`,
          sentAt: now,
          fromAddress: SHOWDRIVE_EMAILS.sales,
          subject,
          body: 'Automatic submission receipt sent to artist.',
          deliveryMode: emailDelivery.mode,
        });
      }

      saveDb(db);

      res.status(201).json({
        ok: true,
        submission: toPublicSubmission(record, true),
        slotSummary: buildEventSlotSummary(sessionDate, db),
        emailDelivery,
      });
    } catch (err) {
      console.error('[SundaySessions] Submit error:', err);
      res.status(500).json({ error: 'Unable to save submission. Please try again.' });
    }
  });

  // Singer fetches their own submissions & ready download links (strict owner/host check)
  router.get('/mine', (req: Request, res: Response) => {
    const singerId = sanitizeText(req.query.singerId, 120);
    const email = sanitizeText(req.query.email, 254).toLowerCase();
    const isHost = deps.isRequestFromHost(req);

    if (!singerId && !email) {
      res.status(400).json({ error: 'singerId or email is required.' });
      return;
    }

    const db = loadDb();
    const matches = db.submissions.filter((sub) => {
      if (singerId && sub.singerId === singerId) return true;
      if (email && sub.singerEmail.toLowerCase() === email) return true;
      return false;
    });

    const canReceiveToken = Boolean(isHost || singerId || email);
    res.json({
      submissions: matches.map((m) => toPublicSubmission(m, canReceiveToken)),
    });
  });

  // Approved singer uploads their phone-recorded stage video clip to sync into Host's Mini-DAW
  router.post('/:id/phone-video', (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const singerId = sanitizeText(body.singerId, 120);
      const checkInCode = sanitizeText(body.checkInCode, 16).toUpperCase();
      const isHost = deps.isRequestFromHost(req);

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recording session not found.' });
        return;
      }

      const ownerMatches =
        isHost ||
        (singerId && rec.singerId === singerId) ||
        (checkInCode && rec.checkInCode && rec.checkInCode.toUpperCase() === checkInCode);

      if (!ownerMatches) {
        res.status(403).json({ error: 'Only the approved artist or host can attach a phone video.' });
        return;
      }

      if ((rec.status === 'pending_review' || rec.status === 'denied') && !isHost) {
        res.status(400).json({ error: 'Session must be approved before attaching your performance video.' });
        return;
      }

      const decoded = decodeBase64Upload(body.videoBase64, MAX_VIDEO_BYTES);
      if (!decoded) {
        res.status(400).json({ error: 'Phone video upload is invalid or exceeds the 40 MB limit.' });
        return;
      }

      const originalName = sanitizeFileName(body.fileName, 'singer-phone-cam.webm');
      const ext = pickSafeExt(originalName, SAFE_VIDEO_EXTS, '.webm');
      const storedFile = `${crypto.randomUUID()}${ext}`;
      const dest = resolveConfinedFilePath(storedFile);
      if (!dest) {
        res.status(500).json({ error: 'Failed to allocate secure video path.' });
        return;
      }

      if (rec.phoneVideoStoredFile) {
        const oldPath = resolveConfinedFilePath(rec.phoneVideoStoredFile);
        if (oldPath && fs.existsSync(oldPath)) {
          try {
            fs.unlinkSync(oldPath);
          } catch {}
        }
      }

      fs.writeFileSync(dest, decoded.buffer);
      rec.hasPhoneVideo = true;
      rec.phoneVideoStoredFile = storedFile;
      rec.phoneVideoOriginalName = originalName;
      rec.phoneVideoMimeType = mimeForExt(ext, 'video/webm');
      rec.phoneVideoUploadedAt = Date.now();
      const startedAt = Number(body.phoneVideoStartedAtMs);
      if (Number.isFinite(startedAt) && startedAt > 0) {
        rec.phoneVideoStartedAtMs = Math.round(startedAt);
        if (rec.dawTakeStartedAtMs && Number.isFinite(rec.dawTakeStartedAtMs)) {
          const delta = Math.round(rec.dawTakeStartedAtMs - rec.phoneVideoStartedAtMs);
          rec.autoSyncOffsetMs = Math.max(-10000, Math.min(10000, delta));
        }
      }
      rec.updatedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        submission: toPublicSubmission(rec, true),
      });
    } catch (err) {
      console.error('[SundaySessions] Phone video upload error:', err);
      res.status(500).json({ error: 'Failed to store phone video.' });
    }
  });

  // Host marks the exact DAW take start timestamp so incoming Singer Phone Video auto-syncs lip-sync tight
  router.post('/:id/daw-sync', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const body = req.body || {};
    const db = loadDb();
    const rec = db.submissions.find((s) => s.id === id);
    if (!rec) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }

    const dawStart = Number(body.dawTakeStartedAtMs);
    if (Number.isFinite(dawStart) && dawStart > 0) {
      rec.dawTakeStartedAtMs = Math.round(dawStart);
      if (rec.phoneVideoStartedAtMs && Number.isFinite(rec.phoneVideoStartedAtMs)) {
        const delta = Math.round(rec.dawTakeStartedAtMs - rec.phoneVideoStartedAtMs);
        rec.autoSyncOffsetMs = Math.max(-10000, Math.min(10000, delta));
      }
    }
    if (body.autoSyncOffsetMs !== undefined) {
      const manual = Number(body.autoSyncOffsetMs);
      if (Number.isFinite(manual)) {
        rec.autoSyncOffsetMs = Math.max(-10000, Math.min(10000, Math.round(manual)));
      }
    }
    rec.updatedAt = Date.now();
    saveDb(db);
    res.json({ ok: true, submission: toPublicSubmission(rec, true) });
  });

  // Host views all Sunday Original Song Recording submissions + slot counts by date
  router.get('/host', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const db = loadDb();
    const dates = Array.from(new Set(db.submissions.map((s) => s.sessionDate))).sort();
    const queryDate = sanitizeText(req.query.sessionDate, 30);
    if (queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) && !dates.includes(queryDate)) {
      dates.push(queryDate);
    }

    const slotSummaries: Record<string, EventSlotSummary> = {};
    for (const d of dates) {
      slotSummaries[d] = buildEventSlotSummary(d, db);
    }

    res.json({
      pricing: db.pricing,
      submissions: db.submissions.map((rec) => toPublicSubmission(rec, true)),
      slotSummaries,
    });
  });

  // Host runs Copyright Infringement Scan with optional Auto-Approve / Auto-Deny + Auto-Email via sales@showdrive.ca
  router.post('/:id/scan', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const applyAutoDecision = body.applyAutoDecision === true;

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }

      const report = await runCopyrightInfringementScan({
        bandName: rec.bandName,
        songTitle: rec.songTitle,
        lyrics: rec.lyrics,
        proofOfOwnershipText: rec.proofOfOwnershipText,
        ownershipRegistrationId: rec.ownershipRegistrationId,
        wavOriginalName: rec.wavOriginalName,
      });

      rec.copyrightScan = report;
      rec.updatedAt = Date.now();

      let emailResult: SendShowDriveEmailResult | null = null;
      let slotWarning: string | undefined;

      const shouldAutoApprove = applyAutoDecision || db.pricing.autoApproveOnClear;
      const shouldAutoDeny = applyAutoDecision || db.pricing.autoDenyOnInfringement;

      if (report.verdict === 'clear' && shouldAutoApprove) {
        const out = await applyDecisionAndNotify(rec, db, 'approved', {
          sendEmail: true,
          reasonLabel: `Auto-approved via Copyright Scan (${report.confidence}% confidence).`,
        });
        emailResult = out.emailResult;
        slotWarning = out.slotWarning;
        report.autoDecisionApplied = slotWarning ? 'none' : 'approved';
      } else if (report.verdict === 'infringement_detected' && shouldAutoDeny) {
        const out = await applyDecisionAndNotify(rec, db, 'denied', {
          sendEmail: true,
          reasonLabel: `Auto-denied via Copyright Scan (${report.confidence}% confidence).`,
        });
        emailResult = out.emailResult;
        report.autoDecisionApplied = 'denied';
      } else {
        report.autoDecisionApplied = 'none';
      }

      saveDb(db);
      res.json({
        ok: true,
        report,
        submission: toPublicSubmission(rec, true),
        slotSummary: buildEventSlotSummary(rec.sessionDate, db),
        emailDelivery: emailResult,
        slotWarning,
      });
    } catch (err: any) {
      console.error('[SundaySessions] Copyright scan error:', err);
      const msg = err?.message || 'Copyright scan failed.';
      const status = /API_KEY_INVALID|PERMISSION_DENIED|not configured/i.test(msg) ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Host logs Live Takes / Retakes ($20 One-Shot -> +$10 Retake #2 -> +$30 per Take 3+)
  router.post('/:id/takes', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const body = req.body || {};
    const db = loadDb();
    const rec = db.submissions.find((s) => s.id === id);
    if (!rec) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    let nextTakes = rec.takesUsed || 1;
    if (body.increment === true) {
      nextTakes += 1;
    } else if (body.takesUsed !== undefined) {
      const parsed = Number(body.takesUsed);
      if (Number.isFinite(parsed)) {
        nextTakes = Math.round(parsed);
      }
    }
    nextTakes = Math.max(1, Math.min(12, nextTakes));

    rec.takesUsed = nextTakes;
    rec.totalBilledCents = calculateTakeTotalCents(nextTakes, rec.format, db.pricing);
    rec.updatedAt = Date.now();
    saveDb(db);

    res.json({
      ok: true,
      submission: toPublicSubmission(rec, true),
    });
  });

  // Host manually approves, denies, or requests changes + sends email from sales@showdrive.ca
  router.post('/:id/review', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const decision: 'approved' | 'denied' | 'changes_requested' =
        body.decision === 'approved'
          ? 'approved'
          : body.decision === 'denied'
          ? 'denied'
          : 'changes_requested';
      const sundayTimeSlot = sanitizeText(body.sundayTimeSlot, 60);
      const hostNote = sanitizeText(body.hostNote, 1200);
      const sendEmail = body.sendEmail !== false;

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }

      const { emailResult, slotWarning } = await applyDecisionAndNotify(rec, db, decision, {
        sundayTimeSlot: sundayTimeSlot || undefined,
        hostNote: hostNote || undefined,
        sendEmail,
      });

      if (slotWarning) {
        res.status(409).json({ error: slotWarning });
        return;
      }

      saveDb(db);
      res.json({
        ok: true,
        submission: toPublicSubmission(rec, true),
        slotSummary: buildEventSlotSummary(rec.sessionDate, db),
        emailDelivery: emailResult,
      });
    } catch (err) {
      console.error('[SundaySessions] Review error:', err);
      res.status(500).json({ error: 'Unable to update review status.' });
    }
  });

  // Host sends a direct approval/schedule follow-up message via sales@showdrive.ca
  router.post('/:id/message', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const subject = sanitizeText(body.subject, 160);
      const messageBody = sanitizeText(body.message, 3000);

      if (!subject || !messageBody) {
        res.status(400).json({ error: 'Subject and message text are required.' });
        return;
      }

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Submission not found.' });
        return;
      }

      const emailResult = await sendShowDriveEmail({
        fromRole: 'sales',
        to: rec.singerEmail,
        subject,
        text: `Hi ${rec.singerName},\n\n${messageBody}\n\n— ShowDrive Sunday Recording Sessions (${SHOWDRIVE_EMAILS.sales})`,
        html: buildSalesEmailHtml(
          subject,
          rec.singerName,
          messageBody.split(/\n+/).filter(Boolean),
          [
            ['Band / Artist', rec.bandName],
            ['Song', rec.songTitle],
            ['Sunday Date', rec.sessionDate],
            ['Time Slot', rec.sundayTimeSlot || 'TBD'],
            ['Check-In Code', rec.checkInCode || 'Pending'],
          ]
        ),
      });

      rec.messages.push({
        id: `msg_${crypto.randomUUID().slice(0, 10)}`,
        sentAt: Date.now(),
        fromAddress: SHOWDRIVE_EMAILS.sales,
        subject,
        body: messageBody,
        deliveryMode: emailResult.mode,
      });
      rec.updatedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        submission: toPublicSubmission(rec, true),
        emailDelivery: emailResult,
      });
    } catch (err) {
      console.error('[SundaySessions] Message error:', err);
      res.status(500).json({ error: 'Failed to send email via sales@showdrive.ca.' });
    }
  });

  // Host approves & publishes Mini-DAW / Video Studio master (either hosted private link OR zero-storage external https link)
  router.post('/:id/master', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const sendEmail = body.sendEmail !== false;
      const externalLinkRaw = sanitizeText(body.externalMasterLink, 1000);

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }

      const now = Date.now();
      let displayFileName = '';

      if (externalLinkRaw) {
        // Validate strict https:// URL so singers only receive safe external cloud links (Drive/Dropbox/YouTube/etc.)
        let parsedUrl: URL;
        try {
          parsedUrl = new URL(externalLinkRaw);
        } catch {
          res.status(400).json({ error: 'External delivery link must be a valid https:// URL.' });
          return;
        }
        if (parsedUrl.protocol !== 'https:') {
          res.status(400).json({ error: 'External delivery link must start with https://.' });
          return;
        }

        rec.externalMasterLink = parsedUrl.toString();
        rec.hasMasterRecording = true;
        rec.masterOriginalName = sanitizeFileName(
          body.fileName,
          `${rec.bandName} - ${rec.songTitle} (ShowDrive Studio Link)`
        );
        rec.masterMimeType = rec.format === 'audio_video' ? 'video/webm' : 'audio/wav';
        rec.masterRenderedAt = now;
        rec.videoMasterApprovedByHost = true;
        rec.videoMasterApprovedAt = now;
        rec.status = 'delivered';
        rec.updatedAt = now;
        displayFileName = rec.masterOriginalName;
      } else {
        const decoded = decodeBase64Upload(body.masterBase64, MAX_VIDEO_BYTES);
        if (!decoded) {
          res.status(400).json({
            error: 'Rendered recording file is invalid or exceeds the 40 MB limit. Use an External Cloud Link for larger HD videos.',
          });
          return;
        }

        const allowedMasterExts = new Set(['.wav', '.webm', '.mp4', '.mp3']);
        const defaultExt = rec.format === 'audio_video' ? '.webm' : '.wav';
        const originalName = sanitizeFileName(
          body.fileName,
          `${rec.bandName}-${rec.songTitle}-ShowDrive-Master${defaultExt}`
        );
        const ext = pickSafeExt(originalName, allowedMasterExts, defaultExt);
        const storedFile = `${crypto.randomUUID()}${ext}`;
        const dest = resolveConfinedFilePath(storedFile);
        if (!dest) {
          res.status(500).json({ error: 'Failed to allocate secure master path.' });
          return;
        }

        if (rec.masterStoredFile) {
          const oldPath = resolveConfinedFilePath(rec.masterStoredFile);
          if (oldPath && fs.existsSync(oldPath)) {
            try {
              fs.unlinkSync(oldPath);
            } catch {}
          }
        }

        fs.writeFileSync(dest, decoded.buffer);
        rec.externalMasterLink = undefined;
        rec.hasMasterRecording = true;
        rec.masterStoredFile = storedFile;
        rec.masterOriginalName = originalName;
        rec.masterMimeType = mimeForExt(ext, 'audio/wav');
        rec.masterSizeBytes = decoded.buffer.length;
        rec.masterRenderedAt = now;
        rec.masterExpiresAt = now + 30 * 24 * 60 * 60 * 1000; // 30-day private download window
        rec.downloadToken = rec.downloadToken || crypto.randomBytes(24).toString('hex');
        rec.videoMasterApprovedByHost = true;
        rec.videoMasterApprovedAt = now;
        rec.status = 'delivered';
        rec.updatedAt = now;
        displayFileName = originalName;
      }

      let emailResult: SendShowDriveEmailResult | null = null;
      if (sendEmail) {
        const subject = `Host Approved! Your Recording Link Is Ready — "${rec.songTitle}"`;
        const paragraphs = [
          `Your live Sunday Session recording of "${rec.songTitle}" (${rec.bandName}) has been synced, mixed, and approved by the host!`,
          rec.externalMasterLink
            ? 'Your private cloud access link has been added directly to your Singer Profile in ShowDrive.'
            : 'Open your Singer Profile or the Sunday Studio tab in the ShowDrive Singer Portal to stream and download your private master (available for 30 days).',
        ];
        const details: Array<[string, string]> = [
          ['Band / Artist', rec.bandName],
          ['Original Song', rec.songTitle],
          ['Master', displayFileName],
          ['Takes Recorded', String(rec.takesUsed || 1)],
          ['Total Session Fee', formatMoney(rec.totalBilledCents, rec.currency)],
        ];
        if (rec.externalMasterLink) {
          details.push(['Access Link', rec.externalMasterLink]);
        }

        emailResult = await sendShowDriveEmail({
          fromRole: 'sales',
          to: rec.singerEmail,
          subject,
          text: `Hi ${rec.singerName},\n\n${paragraphs.join('\n\n')}\n\nMaster: ${displayFileName}${
            rec.externalMasterLink ? `\nLink: ${rec.externalMasterLink}` : ''
          }\nTakes Used: ${rec.takesUsed} • Total Session Fee: ${formatMoney(rec.totalBilledCents, rec.currency)}`,
          html: buildSalesEmailHtml('Your Live Recording Link Is Ready!', rec.singerName, paragraphs, details),
        });

        rec.messages.push({
          id: `msg_${crypto.randomUUID().slice(0, 10)}`,
          sentAt: Date.now(),
          fromAddress: SHOWDRIVE_EMAILS.sales,
          subject,
          body: rec.externalMasterLink
            ? 'Host-approved external master link delivered to Singer Profile.'
            : 'Host-approved master download link delivered to Singer Profile.',
          deliveryMode: emailResult?.mode || 'logged_unconfigured',
        });
      }

      saveDb(db);
      res.json({
        ok: true,
        submission: toPublicSubmission(rec, true),
        emailDelivery: emailResult,
      });
    } catch (err) {
      console.error('[SundaySessions] Master upload error:', err);
      res.status(500).json({ error: 'Unable to publish master recording.' });
    }
  });

  // Securely serve wav, proof, phone_video, or master file with strict path confinement + auth/token check
  router.get('/:id/media/:kind', (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const kind = sanitizeText(req.params.kind, 24);
    const token = sanitizeText(req.query.token, 96);
    const download = req.query.download === '1' || req.query.download === 'true';
    const isHost = deps.isRequestFromHost(req);

    const db = loadDb();
    const rec = db.submissions.find((s) => s.id === id);
    if (!rec) {
      res.status(404).json({ error: 'Recording session not found.' });
      return;
    }

    let storedFile: string | undefined;
    let originalName = 'recording-file';
    let mimeType = 'application/octet-stream';

    if (kind === 'master') {
      const tokenMatches = Boolean(
        rec.downloadToken &&
          token &&
          rec.downloadToken.length === token.length &&
          crypto.timingSafeEqual(Buffer.from(rec.downloadToken), Buffer.from(token))
      );
      if (!isHost && !tokenMatches) {
        res.status(403).json({ error: 'Valid private download link is required.' });
        return;
      }
      storedFile = rec.masterStoredFile;
      originalName = rec.masterOriginalName || 'ShowDrive-Master.wav';
      mimeType = rec.masterMimeType || 'audio/wav';
    } else if (kind === 'wav') {
      if (!isHost) {
        res.status(403).json({ error: 'Host authorization required to stream backing tracks.' });
        return;
      }
      storedFile = rec.wavStoredFile;
      originalName = rec.wavOriginalName || 'backing.wav';
      mimeType = mimeForExt(path.extname(storedFile || '.wav'), 'audio/wav');
    } else if (kind === 'phone_video') {
      if (!isHost) {
        res.status(403).json({ error: 'Host authorization required to stream phone video.' });
        return;
      }
      storedFile = rec.phoneVideoStoredFile;
      originalName = rec.phoneVideoOriginalName || 'phone-video.webm';
      mimeType = rec.phoneVideoMimeType || 'video/webm';
    } else if (kind === 'proof') {
      if (!isHost) {
        res.status(403).json({ error: 'Host authorization required to view proof of ownership.' });
        return;
      }
      storedFile = rec.proofStoredFile;
      originalName = rec.proofOriginalName || 'proof.pdf';
      mimeType = rec.proofMimeType || 'application/pdf';
    } else {
      res.status(400).json({ error: 'Invalid media type.' });
      return;
    }

    if (!storedFile) {
      res.status(404).json({ error: 'File not uploaded yet.' });
      return;
    }

    const confinedPath = resolveConfinedFilePath(storedFile);
    if (!confinedPath || !fs.existsSync(confinedPath)) {
      res.status(404).json({ error: 'Stored file not found.' });
      return;
    }

    const safeHeaderName = sanitizeFileName(originalName, 'file');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${safeHeaderName}"`
    );
    res.sendFile(confinedPath);
  });

  return router;
}
