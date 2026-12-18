import express, { Request, Response, Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { sendShowDriveEmail, SHOWDRIVE_EMAILS, type SendShowDriveEmailResult } from './emailService.js';
import { runCopyrightInfringementScan } from './copyrightScanner.js';
import { isStripeConfigured, resolveSafeAppBaseUrl } from './stripeService.js';
import {
  DEFAULT_ENGINEER_ACCOUNT,
  DEFAULT_ENGINEER_MARKETPLACE,
  DEFAULT_VENUE_ACCOUNT,
  PACKAGE_TIER_META,
  computeSessionPriceBreakdown,
  createConnectExpressLoginLink,
  createOrResumeConnectExpressOnboarding,
  createOrResumeVenueConnectExpressOnboarding,
  createRecordingSessionStripeCheckout,
  formatStripeConnectError,
  isValidPackageTier,
  normalizeEngineerMarketplace,
  refundHeldRecordingSessionPayment,
  releaseHostEngineeringPayoutTransfer,
  releaseVenueLocationPayoutTransfer,
  syncConnectAccountFromStripe,
  verifyRecordingSessionCheckout,
} from './stripeConnectService.js';
import type {
  EngineerLiveOfferBroadcast,
  EngineerPayoutAccountStatus,
  EventSlotSummary,
  RecordingEventSchedule,
  RecordingPackageTierId,
  RecordingSessionFormat,
  RecordingSessionPricing,
  RecordingSubmissionStatus,
  ServiceContractAgreement,
  SundayRecordingSubmission,
  TrialMeteredMetric,
  VenuePayoutAccountStatus,
} from '../types/index.js';

export interface TrialQuotaCheckResult {
  allowed: boolean;
  isTrial: boolean;
  used: number;
  limit: number | null;
  metric?: TrialMeteredMetric;
  payPerUsePriceStr?: string;
  topUpQuantity?: number;
  error?: string;
}

interface RecordingSessionsRouterDeps {
  requireHostMutationAuth: (req: Request, res: Response, next: () => void) => void;
  isRequestFromHost: (req: Request) => boolean;
  getAuthenticatedUser?: (req: Request) => { id: string; email?: string; role?: string } | null;
  checkTrialQuota?: (req: Request, metric: TrialMeteredMetric) => TrialQuotaCheckResult;
  onLiveOfferChanged?: (offer: EngineerLiveOfferBroadcast | null) => void;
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
  engineerAccount: EngineerPayoutAccountStatus;
  venueAccount: VenuePayoutAccountStatus;
  submissions: StoredSubmissionRecord[];
}

const BASE_DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : process.cwd();
const DATA_ROOT = path.resolve(BASE_DATA_DIR, 'data', 'recording_sessions');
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
  engineerMarketplace: { ...DEFAULT_ENGINEER_MARKETPLACE },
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
    engineerMarketplace: normalizeEngineerMarketplace(raw?.engineerMarketplace),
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

function normalizeEngineerAccount(
  raw: Partial<EngineerPayoutAccountStatus> | undefined
): EngineerPayoutAccountStatus {
  return {
    stripeAccountId:
      typeof raw?.stripeAccountId === 'string' && raw.stripeAccountId.startsWith('acct_')
        ? raw.stripeAccountId.trim()
        : undefined,
    country:
      typeof raw?.country === 'string' && /^[A-Z]{2}$/.test(raw.country.trim().toUpperCase())
        ? raw.country.trim().toUpperCase()
        : 'CA',
    onboardingComplete: Boolean(raw?.onboardingComplete),
    chargesEnabled: Boolean(raw?.chargesEnabled),
    payoutsEnabled: Boolean(raw?.payoutsEnabled),
    detailsSubmitted: Boolean(raw?.detailsSubmitted),
    contractorAgreementAcceptedAt:
      typeof raw?.contractorAgreementAcceptedAt === 'number' && Number.isFinite(raw.contractorAgreementAcceptedAt)
        ? raw.contractorAgreementAcceptedAt
        : undefined,
    engineerDisplayName:
      typeof raw?.engineerDisplayName === 'string' && raw.engineerDisplayName.trim()
        ? raw.engineerDisplayName.trim().slice(0, 120)
        : DEFAULT_ENGINEER_ACCOUNT.engineerDisplayName,
    engineerBio:
      typeof raw?.engineerBio === 'string' && raw.engineerBio.trim()
        ? raw.engineerBio.trim().slice(0, 400)
        : DEFAULT_ENGINEER_ACCOUNT.engineerBio,
    gstHstNumber:
      typeof raw?.gstHstNumber === 'string' && raw.gstHstNumber.trim()
        ? raw.gstHstNumber.trim().slice(0, 40)
        : undefined,
    lastSyncedAt:
      typeof raw?.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt)
        ? raw.lastSyncedAt
        : undefined,
  };
}

function normalizeVenueAccount(
  raw: Partial<VenuePayoutAccountStatus> | undefined,
  fallbackVenueName?: string
): VenuePayoutAccountStatus {
  const defaultName = (fallbackVenueName || DEFAULT_VENUE_ACCOUNT.venueDisplayName || 'Hosting Venue').trim().slice(0, 120);
  return {
    stripeAccountId:
      typeof raw?.stripeAccountId === 'string' && raw.stripeAccountId.startsWith('acct_')
        ? raw.stripeAccountId.trim()
        : undefined,
    country:
      typeof raw?.country === 'string' && /^[A-Z]{2}$/.test(raw.country.trim().toUpperCase())
        ? raw.country.trim().toUpperCase()
        : 'CA',
    onboardingComplete: Boolean(raw?.onboardingComplete),
    chargesEnabled: Boolean(raw?.chargesEnabled),
    payoutsEnabled: Boolean(raw?.payoutsEnabled),
    detailsSubmitted: Boolean(raw?.detailsSubmitted),
    venueDisplayName:
      typeof raw?.venueDisplayName === 'string' && raw.venueDisplayName.trim()
        ? raw.venueDisplayName.trim().slice(0, 120)
        : defaultName,
    venueContactEmail:
      typeof raw?.venueContactEmail === 'string' && raw.venueContactEmail.trim()
        ? raw.venueContactEmail.trim().slice(0, 254)
        : undefined,
    lastSyncedAt:
      typeof raw?.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt)
        ? raw.lastSyncedAt
        : undefined,
  };
}

function withPublicEngineerSummary(
  pricing: RecordingSessionPricing,
  engineerAccount: EngineerPayoutAccountStatus,
  venueAccount?: VenuePayoutAccountStatus
): RecordingSessionPricing {
  return {
    ...pricing,
    engineerAccount: {
      payoutsEnabled: Boolean(engineerAccount.payoutsEnabled && engineerAccount.stripeAccountId),
      engineerDisplayName: engineerAccount.engineerDisplayName,
      engineerBio: engineerAccount.engineerBio,
    },
    venueAccount: {
      payoutsEnabled: Boolean(venueAccount?.payoutsEnabled && venueAccount?.stripeAccountId),
      venueDisplayName:
        pricing.engineerMarketplace?.venueDisplayName ||
        venueAccount?.venueDisplayName ||
        'Hosting Venue',
    },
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
        const engineerAccount = normalizeEngineerAccount(parsed.engineerAccount);
        const venueAccount = normalizeVenueAccount(
          parsed.venueAccount,
          pricing.engineerMarketplace?.venueDisplayName
        );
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
        return { pricing, engineerAccount, venueAccount, submissions };
      }
    }
  } catch (err) {
    console.warn('[SundaySessions] Failed reading submissions.json:', err);
  }
  return {
    pricing: normalizePricing(DEFAULT_PRICING),
    engineerAccount: normalizeEngineerAccount(DEFAULT_ENGINEER_ACCOUNT),
    venueAccount: normalizeVenueAccount(DEFAULT_VENUE_ACCOUNT),
    submissions: [],
  };
}

// --- STRIPE WEBHOOK HOOKS (CALLED BY server.ts /api/stripe/webhook) ---
export function handleStripeConnectAccountUpdated(account: {
  id?: string;
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  details_submitted?: boolean;
  country?: string;
}): boolean {
  if (!account?.id) return false;
  const db = loadDb();

  if (db.engineerAccount.stripeAccountId === account.id) {
    db.engineerAccount = {
      ...db.engineerAccount,
      chargesEnabled: Boolean(account.charges_enabled),
      payoutsEnabled: Boolean(account.payouts_enabled),
      detailsSubmitted: Boolean(account.details_submitted),
      onboardingComplete: Boolean(account.details_submitted && account.payouts_enabled),
      country: (account.country || db.engineerAccount.country || 'CA').toUpperCase(),
      lastSyncedAt: Date.now(),
    };
    saveDb(db);
    return true;
  }

  if (db.venueAccount.stripeAccountId === account.id) {
    db.venueAccount = {
      ...db.venueAccount,
      chargesEnabled: Boolean(account.charges_enabled),
      payoutsEnabled: Boolean(account.payouts_enabled),
      detailsSubmitted: Boolean(account.details_submitted),
      onboardingComplete: Boolean(account.details_submitted && account.payouts_enabled),
      country: (account.country || db.venueAccount.country || 'CA').toUpperCase(),
      lastSyncedAt: Date.now(),
    };
    saveDb(db);
    return true;
  }

  return false;
}

const activeSettlementLocks = new Set<string>();

function isMasterDownloadLockedForSinger(rec: StoredSubmissionRecord): boolean {
  if (!rec.hasMasterRecording && !rec.externalMasterLink) return false;
  return (
    rec.paymentStatus === 'deposit_paid_held' ||
    rec.paymentStatus === 'balance_checkout_pending' ||
    rec.paymentStatus === 'deposit_forfeited'
  );
}

async function tryTransferHostPayout(
  db: StoredDatabase,
  rec: StoredSubmissionRecord,
  options: {
    reason: 'full_release' | 'deposit_forfeit';
    amountCents: number;
    singleChargeId?: string;
  }
): Promise<{ released: boolean; transferId?: string; amountCents?: number; message?: string }> {
  if (rec.paymentStatus === 'payout_released') {
    return {
      released: true,
      transferId: rec.stripeTransferId,
      amountCents: rec.hostPayoutCents,
    };
  }
  if (!db.engineerAccount.stripeAccountId || !db.engineerAccount.payoutsEnabled || !isStripeConfigured()) {
    return { released: false, message: 'Host Stripe Connect Express payouts are not enabled yet.' };
  }
  if (options.amountCents < 50) {
    // Below Stripe minimum transfer (50 cents) — finalize status cleanly without failing
    rec.hostPayoutCents = 0;
    rec.hostPayoutReleasedAt = Date.now();
    rec.paymentStatus = options.reason === 'deposit_forfeit' ? 'deposit_forfeited' : 'payout_released';
    rec.payoutError = undefined;
    await trySettleVenueLocationShare(db, rec, {
      reason: options.reason,
      singleChargeId: options.singleChargeId,
    });
    return { released: true, amountCents: 0, message: 'Finalized (host share below $0.50 Stripe transfer minimum).' };
  }

  try {
    const transfer = await releaseHostEngineeringPayoutTransfer({
      submissionId: rec.id,
      hostStripeAccountId: db.engineerAccount.stripeAccountId,
      amountCents: options.amountCents,
      currency: rec.currency,
      sourceChargeId: options.singleChargeId,
      payoutReason: options.reason,
      bandName: rec.bandName,
      songTitle: rec.songTitle,
    });
    rec.stripeTransferId = transfer.transferId;
    rec.hostPayoutCents = transfer.amountCents;
    rec.hostPayoutReleasedAt = Date.now();
    rec.paymentStatus = options.reason === 'deposit_forfeit' ? 'deposit_forfeited' : 'payout_released';
    if (options.reason === 'deposit_forfeit') {
      rec.depositForfeitedAt = rec.depositForfeitedAt || Date.now();
    }
    rec.payoutError = undefined;
    rec.updatedAt = Date.now();

    // Also settle or queue the Venue / House Location Share cleanly (non-blocking if venue transfer needs manual retry)
    await trySettleVenueLocationShare(db, rec, {
      reason: options.reason,
      singleChargeId: options.singleChargeId,
    });

    return {
      released: true,
      transferId: transfer.transferId,
      amountCents: transfer.amountCents,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe transfer pending manual retry.';
    rec.payoutError = msg;
    rec.updatedAt = Date.now();
    return { released: false, message: msg };
  }
}

async function trySettleVenueLocationShare(
  db: StoredDatabase,
  rec: StoredSubmissionRecord,
  options: {
    reason: 'full_release' | 'deposit_forfeit';
    singleChargeId?: string;
  }
): Promise<{ transferred: boolean; status: SundayRecordingSubmission['venuePayoutStatus']; amountCents: number; transferId?: string; message?: string }> {
  const bd = rec.priceBreakdown;
  const venueShareCents =
    options.reason === 'deposit_forfeit'
      ? bd?.venueDepositShareCents ?? 0
      : bd?.venueLocationFeeCents ?? 0;

  if (venueShareCents <= 0) {
    rec.venuePayoutCents = 0;
    rec.venuePayoutStatus = 'none';
    rec.venuePayoutError = undefined;
    return { transferred: false, status: 'none', amountCents: 0 };
  }

  if (rec.venuePayoutStatus === 'transferred_stripe' || rec.venuePayoutStatus === 'settled_manually') {
    return {
      transferred: rec.venuePayoutStatus === 'transferred_stripe',
      status: rec.venuePayoutStatus,
      amountCents: rec.venuePayoutCents ?? venueShareCents,
      transferId: rec.venueStripeTransferId,
    };
  }

  rec.venuePayoutCents = venueShareCents;
  const venueName =
    bd?.venueDisplayName ||
    db.pricing.engineerMarketplace?.venueDisplayName ||
    db.venueAccount?.venueDisplayName ||
    'Hosting Venue';

  // If the hosting venue has connected Stripe Express payouts and amount >= $0.50, auto-transfer directly to the venue bank
  if (
    db.venueAccount?.stripeAccountId &&
    db.venueAccount?.payoutsEnabled &&
    isStripeConfigured() &&
    venueShareCents >= 50
  ) {
    try {
      const transfer = await releaseVenueLocationPayoutTransfer({
        submissionId: rec.id,
        venueStripeAccountId: db.venueAccount.stripeAccountId,
        venueDisplayName: venueName,
        amountCents: venueShareCents,
        currency: rec.currency,
        sourceChargeId: options.singleChargeId,
        payoutReason: options.reason,
        bandName: rec.bandName,
        songTitle: rec.songTitle,
      });
      rec.venueStripeTransferId = transfer.transferId;
      rec.venuePayoutCents = transfer.amountCents;
      rec.venuePayoutStatus = 'transferred_stripe';
      rec.venuePayoutSettledAt = Date.now();
      rec.venuePayoutError = undefined;
      rec.updatedAt = Date.now();
      return {
        transferred: true,
        status: 'transferred_stripe',
        amountCents: transfer.amountCents,
        transferId: transfer.transferId,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Venue Stripe transfer pending retry.';
      rec.venuePayoutStatus = 'owed_to_venue';
      rec.venuePayoutError = msg;
      rec.updatedAt = Date.now();
      return {
        transferred: false,
        status: 'owed_to_venue',
        amountCents: venueShareCents,
        message: msg,
      };
    }
  }

  // Otherwise track cleanly in the Venue House-Cut Settlement Ledger for nightly/monthly settlement
  rec.venuePayoutStatus = 'owed_to_venue';
  rec.venuePayoutError = undefined;
  rec.updatedAt = Date.now();
  return {
    transferred: false,
    status: 'owed_to_venue',
    amountCents: venueShareCents,
  };
}

async function applyCompletedStagePayment(
  db: StoredDatabase,
  rec: StoredSubmissionRecord,
  info: {
    paymentStage: 'full' | 'deposit' | 'balance';
    checkoutSessionId?: string;
    amountTotalCents?: number;
    paymentIntentId?: string;
    chargeId?: string;
  }
): Promise<{ payoutRelease?: { released: boolean; transferId?: string; amountCents?: number; message?: string } }> {
  const now = Date.now();
  const bd = rec.priceBreakdown;

  if (info.paymentStage === 'deposit') {
    if (
      rec.paymentStatus === 'paid_held' ||
      rec.paymentStatus === 'payout_released' ||
      rec.paymentStatus === 'deposit_forfeited'
    ) {
      return {};
    }
    rec.selectedPaymentPlan = 'deposit';
    rec.paymentStatus = 'deposit_paid_held';
    rec.depositCheckoutSessionId = info.checkoutSessionId || rec.depositCheckoutSessionId;
    rec.stripeCheckoutSessionId = info.checkoutSessionId || rec.stripeCheckoutSessionId;
    if (info.paymentIntentId) {
      rec.depositPaymentIntentId = info.paymentIntentId;
      rec.stripePaymentIntentId = info.paymentIntentId;
    }
    if (info.chargeId) {
      rec.depositChargeId = info.chargeId;
      rec.stripeChargeId = info.chargeId;
    }
    rec.depositPaidCents = info.amountTotalCents ?? bd?.depositDueCents ?? rec.depositPaidCents ?? 0;
    rec.depositPaidAt = rec.depositPaidAt || now;
    rec.balanceDueCents = bd?.remainingBalanceDueCents ?? 0;
    if ((bd?.venueLocationFeeCents ?? 0) > 0 && !rec.venuePayoutStatus) {
      rec.venuePayoutStatus = 'held';
      rec.venuePayoutCents = bd?.venueDepositShareCents ?? 0;
    }
    if ((rec.hasMasterRecording || rec.externalMasterLink) && !rec.balanceDeadlineAt) {
      rec.balanceDeadlineAt = now + (db.pricing.engineerMarketplace.balanceDeadlineHours || 72) * 3600 * 1000;
    }
    rec.updatedAt = now;
    return {};
  }

  if (info.paymentStage === 'balance') {
    if (rec.paymentStatus === 'payout_released') {
      return {};
    }
    rec.balanceCheckoutSessionId = info.checkoutSessionId || rec.balanceCheckoutSessionId;
    if (info.paymentIntentId) rec.balancePaymentIntentId = info.paymentIntentId;
    if (info.chargeId) rec.balanceChargeId = info.chargeId;
    rec.balancePaidCents = info.amountTotalCents ?? bd?.remainingBalanceDueCents ?? rec.balanceDueCents ?? 0;
    rec.balancePaidAt = rec.balancePaidAt || now;
    rec.balanceDueCents = 0;
    rec.paidAt = rec.paidAt || now;
    rec.singerReleasedAt = rec.singerReleasedAt || now;
    rec.paymentStatus = 'paid_held';
    if ((bd?.venueLocationFeeCents ?? 0) > 0) {
      rec.venuePayoutStatus = 'held';
      rec.venuePayoutCents = bd?.venueLocationFeeCents ?? 0;
    }
    rec.updatedAt = now;

    // Paying final balance on a delivered master unlocks download AND releases 100% of host's full Engineering Fee
    const feeCents = bd?.hostEngineeringFeeCents ?? 0;
    if ((rec.hasMasterRecording || rec.externalMasterLink) && feeCents >= 50) {
      // Split charge (deposit + balance) -> omit singleChargeId so Stripe transfers from transfer_group platform balance
      const payoutRelease = await tryTransferHostPayout(db, rec, {
        reason: 'full_release',
        amountCents: feeCents,
      });
      return { payoutRelease };
    }
    return {};
  }

  // Stage = 'full'
  if (rec.paymentStatus === 'payout_released' || rec.paymentStatus === 'refunded') {
    return {};
  }
  rec.selectedPaymentPlan = 'full';
  rec.paymentStatus = 'paid_held';
  rec.stripeCheckoutSessionId = info.checkoutSessionId || rec.stripeCheckoutSessionId;
  if (info.paymentIntentId) rec.stripePaymentIntentId = info.paymentIntentId;
  if (info.chargeId) rec.stripeChargeId = info.chargeId;
  rec.paidAt = rec.paidAt || now;
  rec.balanceDueCents = 0;
  if ((bd?.venueLocationFeeCents ?? 0) > 0) {
    rec.venuePayoutStatus = 'held';
    rec.venuePayoutCents = bd?.venueLocationFeeCents ?? 0;
  }
  if ((rec.hasMasterRecording || rec.externalMasterLink) && !rec.balanceDeadlineAt) {
    rec.balanceDeadlineAt = now + (db.pricing.engineerMarketplace.balanceDeadlineHours || 72) * 3600 * 1000;
  }
  rec.updatedAt = now;
  return {};
}

async function settleExpiredDeadlines(targetSubmissionId?: string): Promise<number> {
  const db = loadDb();
  const now = Date.now();
  let settledCount = 0;

  for (const rec of db.submissions) {
    if (targetSubmissionId && rec.id !== targetSubmissionId) continue;
    if (activeSettlementLocks.has(rec.id)) continue;
    if (!rec.balanceDeadlineAt || now < rec.balanceDeadlineAt) continue;

    const isUnpaidDepositPastDeadline =
      rec.paymentStatus === 'deposit_paid_held' || rec.paymentStatus === 'balance_checkout_pending';
    const isFullHeldPastDeadline =
      rec.paymentStatus === 'paid_held' &&
      Boolean(rec.hasMasterRecording || rec.externalMasterLink) &&
      db.pricing.engineerMarketplace.payoutReleaseMode !== 'manual_host_release';

    if (!isUnpaidDepositPastDeadline && !isFullHeldPastDeadline) continue;

    activeSettlementLocks.add(rec.id);
    try {
      if (isUnpaidDepositPastDeadline) {
        const hostShare = rec.priceBreakdown?.hostDepositShareCents ?? 0;
        const result = await tryTransferHostPayout(db, rec, {
          reason: 'deposit_forfeit',
          amountCents: hostShare,
          singleChargeId: rec.depositChargeId || rec.stripeChargeId,
        });
        if (result.released) {
          rec.depositForfeitedAt = rec.depositForfeitedAt || now;
          rec.messages.push({
            id: `msg_${crypto.randomUUID().slice(0, 10)}`,
            sentAt: now,
            fromAddress: SHOWDRIVE_EMAILS.sales,
            subject: `Deposit Forfeited (Deadline Expired) — "${rec.songTitle}"`,
            body: `Remaining balance was not paid before the deadline. The held deposit share (${formatMoney(
              result.amountCents ?? 0,
              rec.currency
            )}) was transferred to the session engineer.`,
            deliveryMode: 'logged_unconfigured',
          });
          settledCount += 1;
        }
      } else if (isFullHeldPastDeadline) {
        const feeCents = rec.priceBreakdown?.hostEngineeringFeeCents ?? 0;
        const isSplit = Boolean(rec.depositChargeId && rec.balanceChargeId);
        const result = await tryTransferHostPayout(db, rec, {
          reason: 'full_release',
          amountCents: feeCents,
          singleChargeId: isSplit ? undefined : rec.stripeChargeId,
        });
        if (result.released) {
          rec.messages.push({
            id: `msg_${crypto.randomUUID().slice(0, 10)}`,
            sentAt: now,
            fromAddress: SHOWDRIVE_EMAILS.sales,
            subject: `Escrow Auto-Released After Review Window — "${rec.songTitle}"`,
            body: `Review window completed with no dispute. Full engineering fee (${formatMoney(
              result.amountCents ?? 0,
              rec.currency
            )}) released to engineer.`,
            deliveryMode: 'logged_unconfigured',
          });
          settledCount += 1;
        }
      }
    } finally {
      activeSettlementLocks.delete(rec.id);
    }
  }

  if (settledCount > 0) {
    saveDb(db);
  }
  return settledCount;
}

export function handleRecordingSessionCheckoutCompleted(session: {
  id?: string;
  payment_status?: string;
  amount_total?: number | null;
  payment_intent?: string | { id?: string; latest_charge?: string | { id?: string } };
  metadata?: Record<string, string | undefined>;
}): boolean {
  if (session?.metadata?.kind !== 'recording_session') return false;
  const submissionId = session.metadata?.submissionId;
  if (!submissionId) return false;

  const db = loadDb();
  const rec = db.submissions.find((s) => s.id === submissionId);
  if (!rec) return false;

  if (rec.paymentStatus === 'payout_released' || rec.paymentStatus === 'refunded') {
    return true;
  }

  let paymentIntentId: string | undefined;
  let chargeId: string | undefined;
  if (typeof session.payment_intent === 'string') {
    paymentIntentId = session.payment_intent;
  } else if (session.payment_intent && typeof session.payment_intent === 'object') {
    paymentIntentId = session.payment_intent.id;
    const latest = session.payment_intent.latest_charge;
    if (typeof latest === 'string') chargeId = latest;
    else if (latest && typeof latest === 'object') chargeId = latest.id;
  }

  const rawStage = session.metadata?.paymentStage;
  const paymentStage: 'full' | 'deposit' | 'balance' =
    rawStage === 'deposit' ? 'deposit' : rawStage === 'balance' ? 'balance' : 'full';

  void applyCompletedStagePayment(db, rec, {
    paymentStage,
    checkoutSessionId: session.id,
    amountTotalCents: typeof session.amount_total === 'number' ? session.amount_total : undefined,
    paymentIntentId,
    chargeId,
  })
    .then(() => saveDb(db))
    .catch((err) => console.error('[SundaySessions] Webhook payment application error:', err));

  return true;
}

let saveSeq = 0;
let dbWriteQueue: Promise<unknown> = Promise.resolve();

function withDbLock<T>(operation: () => Promise<T> | T): Promise<T> {
  const run = dbWriteQueue.then(() => operation());
  dbWriteQueue = run.catch(() => {});
  return run;
}

function saveDb(db: StoredDatabase): void {
  ensureDirs();
  saveSeq += 1;
  const tmpFile = `${DB_FILE}.${process.pid}.${saveSeq}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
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
  includePrivateDownloadToken: boolean,
  isHostView = false
): SundayRecordingSubmission {
  const masterDownloadLocked = isMasterDownloadLockedForSinger(rec);
  const canExposeDownload = includePrivateDownloadToken && (isHostView || !masterDownloadLocked);

  const downloadUrl =
    canExposeDownload && rec.externalMasterLink
      ? rec.externalMasterLink
      : canExposeDownload && rec.hasMasterRecording && rec.downloadToken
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
    packageTier: rec.packageTier,
    priceBreakdown: rec.priceBreakdown,
    paymentStatus: rec.paymentStatus || 'unpaid',
    selectedPaymentPlan: rec.selectedPaymentPlan,
    depositTermsAcceptedAt: rec.depositTermsAcceptedAt,
    depositPaidCents: rec.depositPaidCents,
    depositPaidAt: rec.depositPaidAt,
    balanceDueCents: rec.balanceDueCents,
    balancePaidCents: rec.balancePaidCents,
    balancePaidAt: rec.balancePaidAt,
    balanceDeadlineAt: rec.balanceDeadlineAt,
    singerReleasedAt: rec.singerReleasedAt,
    depositForfeitedAt: rec.depositForfeitedAt,
    masterDownloadLocked,
    paidAt: rec.paidAt,
    stripeTransferId: isHostView ? rec.stripeTransferId : undefined,
    hostPayoutCents: rec.hostPayoutCents,
    hostPayoutReleasedAt: rec.hostPayoutReleasedAt,
    payoutError: isHostView ? rec.payoutError : undefined,
    venuePayoutCents: rec.venuePayoutCents,
    venuePayoutStatus: rec.venuePayoutStatus,
    venueStripeTransferId: isHostView ? rec.venueStripeTransferId : undefined,
    venuePayoutSettledAt: rec.venuePayoutSettledAt,
    venuePayoutNote: isHostView ? rec.venuePayoutNote : undefined,
    venuePayoutError: isHostView ? rec.venuePayoutError : undefined,
    refundId: isHostView ? rec.refundId : undefined,
    refundedAt: rec.refundedAt,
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
    serviceAgreement: rec.serviceAgreement,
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
    externalMasterLink: canExposeDownload ? rec.externalMasterLink : undefined,
    videoMasterApprovedByHost: rec.videoMasterApprovedByHost,
    videoMasterApprovedAt: rec.videoMasterApprovedAt,
    downloadToken: canExposeDownload ? rec.downloadToken : undefined,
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

export function buildLiveEngineerOfferBroadcast(
  pricing: RecordingSessionPricing,
  engineerAccount: EngineerPayoutAccountStatus
): EngineerLiveOfferBroadcast {
  const mkt = pricing.engineerMarketplace;
  const audioSingle = computeSessionPriceBreakdown({
    packageTier: 'single_song',
    format: 'audio_only',
    config: mkt,
    currency: pricing.currency,
  });
  const videoSingle = computeSessionPriceBreakdown({
    packageTier: 'single_song',
    format: 'audio_video',
    config: mkt,
    currency: pricing.currency,
  });
  const isLive = Boolean(mkt.enabled && mkt.liveForContracting);

  return {
    live: isLive,
    engineerId: engineerAccount.stripeAccountId || 'house_engineer',
    engineerDisplayName: engineerAccount.engineerDisplayName || 'ShowDrive House Engineer',
    engineerBio:
      engineerAccount.engineerBio ||
      'Live multi-input board capture, vocal/band mixing, and synced stage video production.',
    venueDisplayName: (mkt.venueDisplayName || 'Hosting Venue').trim() || 'Hosting Venue',
    venueLocationFeePercent: mkt.venueLocationFeePercent ?? 15,
    currency: pricing.currency || 'CAD',
    startingAudioPriceCents: audioSingle.artistTotalCents,
    startingAudioVideoPriceCents: videoSingle.artistTotalCents,
    tickerMessage:
      (mkt.tickerPromoText || '').trim() ||
      'Get your song recorded & on video live tonight!',
    turnaroundDays: mkt.turnaroundDays ?? 5,
    customContractTerms: (mkt.customContractTerms || '').trim() || undefined,
    depositPercent: mkt.depositPercent ?? 50,
    balanceDeadlineHours: mkt.balanceDeadlineHours ?? 72,
    updatedAt: Date.now(),
  };
}

export function getCurrentLiveEngineerOffer(): EngineerLiveOfferBroadcast | null {
  try {
    const db = loadDb();
    const offer = buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount);
    return offer.live ? offer : null;
  } catch {
    return null;
  }
}

function buildAllTierPriceBreakdowns(pricing: RecordingSessionPricing) {
  const tiers: RecordingPackageTierId[] = ['single_song', 'jam_set', 'half_show', 'full_show'];
  return tiers.map((tierId) => {
    const meta = PACKAGE_TIER_META[tierId];
    return {
      packageTier: tierId,
      label: meta.label,
      durationMinutes: meta.durationMinutes,
      audioOnly: computeSessionPriceBreakdown({
        packageTier: tierId,
        format: 'audio_only',
        config: pricing.engineerMarketplace,
        currency: pricing.currency,
      }),
      audioVideo: computeSessionPriceBreakdown({
        packageTier: tierId,
        format: 'audio_video',
        config: pricing.engineerMarketplace,
        currency: pricing.currency,
      }),
    };
  });
}

function buildServiceAgreementRecord(params: {
  engineerDisplayName: string;
  engineerId?: string;
  venueDisplayName?: string;
  venueLocationFeePercent?: number;
  venueLocationFeeCents?: number;
  performerLegalName: string;
  bandOrActName: string;
  songTitle: string;
  sessionDate: string;
  packageTier: RecordingPackageTierId;
  format: RecordingSessionFormat;
  agreedTotalCents: number;
  depositCents: number;
  balanceCents: number;
  currency: string;
  turnaroundDays: number;
  balanceDeadlineHours: number;
  customEngineerTerms?: string;
  signedAt: number;
}): ServiceContractAgreement {
  const meta = PACKAGE_TIER_META[params.packageTier];
  const fmtMoney = (cents: number) => `$${(cents / 100).toFixed(2)} ${params.currency}`;
  const formatLabel = params.format === 'audio_video' ? 'Audio + Synced Stage Video' : 'Audio Master Only (.WAV)';
  const venueName = (params.venueDisplayName || 'Hosting Venue').trim() || 'Hosting Venue';
  const venuePct = params.venueLocationFeePercent ?? 0;
  const venueFeeCents = params.venueLocationFeeCents ?? 0;

  const clauses: string[] = [
    `Scope of Work: Independent Engineer "${params.engineerDisplayName}" agrees to record, mix, and deliver "${params.songTitle}" for "${params.bandOrActName}" under the ${meta.label} (${formatLabel}) package on or around ${params.sessionDate}.`,
    `Agreed Pricing & Escrow: Total fee is ${fmtMoney(params.agreedTotalCents)} (Stage 1 Deposit: ${fmtMoney(params.depositCents)}; Remaining Balance upon delivery: ${fmtMoney(params.balanceCents)}). Funds are processed via ShowDrive escrow; the engineer receives 100% of their set engineering fee upon master delivery and release/balance settlement.`,
    ...(venueFeeCents > 0 && venuePct > 0
      ? [
          `Venue / House Location Share (${venuePct}%): Total includes ${fmtMoney(venueFeeCents)} allocated directly to "${venueName}" as a fair venue location fee supporting dedicated live recording & video shoot nights.`,
        ]
      : []),
    `Delivery & Final Balance Window: Engineer commits to deliver the reviewed master link within ${params.turnaroundDays} day(s) of the live capture. Performer agrees to review and settle any remaining balance within ${params.balanceDeadlineHours} hours of master delivery.`,
    `100% Artist Copyright Ownership: Performer/Band warrants that the song and backing tracks are 100% original or properly licensed and retains full copyright and master ownership upon payment. Engineer acts solely as an independent audio/video contractor.`,
  ];
  if (params.customEngineerTerms && params.customEngineerTerms.trim()) {
    clauses.push(`Engineer Studio Terms: ${params.customEngineerTerms.trim()}`);
  }

  const hashPayload = JSON.stringify({
    v: '2026-02',
    engineer: params.engineerDisplayName,
    venue: venueName,
    venuePct,
    venueFeeCents,
    performer: params.performerLegalName,
    band: params.bandOrActName,
    song: params.songTitle,
    date: params.sessionDate,
    tier: params.packageTier,
    format: params.format,
    total: params.agreedTotalCents,
    clauses,
    signedAt: params.signedAt,
  });
  const agreementHash = crypto.createHash('sha256').update(hashPayload).digest('hex').slice(0, 16).toUpperCase();

  return {
    agreementVersion: '2026.2',
    agreementHash,
    engineerDisplayName: params.engineerDisplayName,
    engineerId: params.engineerId,
    venueDisplayName: venueFeeCents > 0 ? venueName : undefined,
    venueLocationFeePercent: venueFeeCents > 0 ? venuePct : 0,
    venueLocationFeeCents: venueFeeCents > 0 ? venueFeeCents : 0,
    performerLegalName: params.performerLegalName,
    bandOrActName: params.bandOrActName,
    songTitle: params.songTitle,
    sessionDate: params.sessionDate,
    packageTier: params.packageTier,
    packageLabel: meta.label,
    format: params.format,
    agreedTotalCents: params.agreedTotalCents,
    depositCents: params.depositCents,
    balanceCents: params.balanceCents,
    currency: params.currency,
    turnaroundDays: params.turnaroundDays,
    customEngineerTerms: params.customEngineerTerms?.trim() || undefined,
    clauses,
    performerSignedName: params.performerLegalName,
    performerSignedAt: params.signedAt,
    status: 'awaiting_engineer_countersign',
  };
}

export function createRecordingSessionsRouter(deps: RecordingSessionsRouterDeps): Router {
  const router = express.Router();

  const emitLiveOfferUpdate = (db: ReturnType<typeof loadDb>) => {
    if (!deps.onLiveOfferChanged) return;
    const offer = buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount);
    deps.onLiveOfferChanged(offer.live ? offer : null);
  };

  // Periodic background sweep (every 5 minutes) to settle expired deposit deadlines or auto-release review holds
  const sweepTimer = setInterval(() => {
    void settleExpiredDeadlines().catch((err) =>
      console.warn('[SundaySessions] Deadline sweep warning:', err instanceof Error ? err.message : err)
    );
  }, 5 * 60 * 1000);
  if (typeof sweepTimer.unref === 'function') sweepTimer.unref();

  // Public live engineer offer + per-tier pricing sheet for the Singer App scrolling ticker & pricing modal
  router.get('/live-offer', (_req: Request, res: Response) => {
    const db = loadDb();
    const liveOffer = buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount);
    res.json({
      liveOffer,
      pricing: withPublicEngineerSummary(db.pricing, db.engineerAccount, db.venueAccount),
      tierBreakdowns: buildAllTierPriceBreakdowns(db.pricing),
      stripeConfigured: isStripeConfigured(),
    });
  });

  // Host toggles "Go Live for Contracting" & custom scrolling singer ticker / contract terms
  router.post('/contracting/toggle-live', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const body = req.body || {};
    const db = loadDb();
    const nextLive = typeof body.liveForContracting === 'boolean' ? body.liveForContracting : !db.pricing.engineerMarketplace.liveForContracting;

    const nextMkt = normalizeEngineerMarketplace({
      ...db.pricing.engineerMarketplace,
      enabled: nextLive ? true : db.pricing.engineerMarketplace.enabled,
      liveForContracting: nextLive,
      ...(typeof body.tickerPromoText === 'string' ? { tickerPromoText: body.tickerPromoText } : {}),
      ...(body.turnaroundDays !== undefined ? { turnaroundDays: Number(body.turnaroundDays) } : {}),
      ...(typeof body.customContractTerms === 'string' ? { customContractTerms: body.customContractTerms } : {}),
      wentLiveAt: nextLive ? Date.now() : db.pricing.engineerMarketplace.wentLiveAt,
    });

    db.pricing = normalizePricing({
      ...db.pricing,
      engineerMarketplace: nextMkt,
    });
    saveDb(db);
    emitLiveOfferUpdate(db);

    const liveOffer = buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount);
    res.json({
      ok: true,
      liveOffer,
      engineerMarketplace: db.pricing.engineerMarketplace,
      pricing: withPublicEngineerSummary(db.pricing, db.engineerAccount, db.venueAccount),
    });
  });

  // Public pricing, schedule, take-tier & engineer marketplace info
  router.get('/pricing', (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({
      pricing: withPublicEngineerSummary(db.pricing, db.engineerAccount, db.venueAccount),
      liveOffer: buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount),
      tierBreakdowns: buildAllTierPriceBreakdowns(db.pricing),
      stripeConfigured: isStripeConfigured(),
    });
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
      pricing: withPublicEngineerSummary(db.pricing, db.engineerAccount, db.venueAccount),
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
      engineerMarketplace:
        body.engineerMarketplace && typeof body.engineerMarketplace === 'object'
          ? normalizeEngineerMarketplace({
              ...db.pricing.engineerMarketplace,
              ...body.engineerMarketplace,
              productionCostCents: {
                ...db.pricing.engineerMarketplace.productionCostCents,
                ...(body.engineerMarketplace.productionCostCents || {}),
              },
              hostEngineeringFeeCents: {
                ...db.pricing.engineerMarketplace.hostEngineeringFeeCents,
                ...(body.engineerMarketplace.hostEngineeringFeeCents || {}),
              },
            })
          : db.pricing.engineerMarketplace,
    });

    db.pricing = nextPricing;
    if (nextPricing.engineerMarketplace?.venueDisplayName) {
      db.venueAccount.venueDisplayName = nextPricing.engineerMarketplace.venueDisplayName;
    }
    saveDb(db);
    emitLiveOfferUpdate(db);
    res.json({
      ok: true,
      liveOffer: buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount),
      pricing: withPublicEngineerSummary(db.pricing, db.engineerAccount, db.venueAccount),
    });
  });

  // --- STRIPE CONNECT EXPRESS CONTRACTOR ENGINEER & VENUE HOUSE-CUT ENDPOINTS ---

  // Host fetches Stripe Connect Express payout status, escrow ledger, venue house-cut ledger & tier breakdown
  router.get('/connect/status', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    await settleExpiredDeadlines().catch(() => {});
    const db = loadDb();
    const shouldRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    if (shouldRefresh && isStripeConfigured()) {
      let updatedAny = false;
      if (db.engineerAccount.stripeAccountId) {
        try {
          const synced = await syncConnectAccountFromStripe(db.engineerAccount.stripeAccountId);
          db.engineerAccount = {
            ...db.engineerAccount,
            ...synced,
            lastSyncedAt: Date.now(),
          };
          updatedAny = true;
        } catch (err) {
          console.warn('[Stripe Connect] Live engineer account sync warning:', err instanceof Error ? err.message : err);
        }
      }
      if (db.venueAccount.stripeAccountId) {
        try {
          const syncedVenue = await syncConnectAccountFromStripe(db.venueAccount.stripeAccountId);
          db.venueAccount = {
            ...db.venueAccount,
            ...syncedVenue,
            lastSyncedAt: Date.now(),
          };
          updatedAny = true;
        } catch (err) {
          console.warn('[Stripe Connect] Live venue account sync warning:', err instanceof Error ? err.message : err);
        }
      }
      if (updatedAny) {
        saveDb(db);
      }
    }

    let heldEscrowCents = 0;
    let releasedPayoutCents = 0;
    let heldCount = 0;
    let releasedCount = 0;
    let venueHeldCents = 0;
    let venueOwedCents = 0;
    let venueSettledCents = 0;
    let venueSessionsCount = 0;

    for (const s of db.submissions) {
      if (s.paymentStatus === 'paid_held') {
        heldEscrowCents += s.priceBreakdown?.hostEngineeringFeeCents ?? 0;
        heldCount += 1;
      } else if (s.paymentStatus === 'deposit_paid_held' || s.paymentStatus === 'balance_checkout_pending') {
        heldEscrowCents += s.priceBreakdown?.hostDepositShareCents ?? 0;
        heldCount += 1;
      } else if (s.paymentStatus === 'payout_released' || s.paymentStatus === 'deposit_forfeited') {
        releasedPayoutCents +=
          s.hostPayoutCents ??
          (s.paymentStatus === 'deposit_forfeited'
            ? s.priceBreakdown?.hostDepositShareCents ?? 0
            : s.priceBreakdown?.hostEngineeringFeeCents ?? 0);
        releasedCount += 1;
      }

      // Track Venue / House Location Share ledger independently
      if (s.paymentStatus && s.paymentStatus !== 'unpaid' && s.paymentStatus !== 'refunded') {
        const isDeposit =
          s.paymentStatus === 'deposit_paid_held' ||
          s.paymentStatus === 'balance_checkout_pending' ||
          s.paymentStatus === 'deposit_forfeited';
        const computedVenueCents = isDeposit
          ? s.priceBreakdown?.venueDepositShareCents ?? 0
          : s.priceBreakdown?.venueLocationFeeCents ?? 0;
        const venueCents = s.venuePayoutCents ?? computedVenueCents;
        if (venueCents > 0) {
          venueSessionsCount += 1;
          if (s.venuePayoutStatus === 'transferred_stripe' || s.venuePayoutStatus === 'settled_manually') {
            venueSettledCents += venueCents;
          } else if (
            s.venuePayoutStatus === 'owed_to_venue' ||
            s.paymentStatus === 'payout_released' ||
            s.paymentStatus === 'deposit_forfeited'
          ) {
            venueOwedCents += venueCents;
          } else {
            venueHeldCents += venueCents;
          }
        }
      }
    }

    res.json({
      stripeConfigured: isStripeConfigured(),
      engineerAccount: db.engineerAccount,
      venueAccount: db.venueAccount,
      engineerMarketplace: db.pricing.engineerMarketplace,
      tierMeta: PACKAGE_TIER_META,
      ledger: {
        heldEscrowCents,
        releasedPayoutCents,
        heldCount,
        releasedCount,
        venueHeldCents,
        venueOwedCents,
        venueSettledCents,
        venueSessionsCount,
        currency: db.pricing.currency,
      },
    });
  });

  // Host updates contractor engineer profile, optional Canadian GST/HST number & accepts contractor agreement
  router.post('/connect/profile', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const body = req.body || {};
    const db = loadDb();

    const engineerDisplayName = sanitizeText(body.engineerDisplayName, 120);
    const engineerBio = sanitizeText(body.engineerBio, 400);
    const gstHstNumber = sanitizeText(body.gstHstNumber, 40);

    db.engineerAccount = {
      ...db.engineerAccount,
      ...(engineerDisplayName ? { engineerDisplayName } : {}),
      ...(engineerBio ? { engineerBio } : {}),
      gstHstNumber: body.gstHstNumber !== undefined ? gstHstNumber || undefined : db.engineerAccount.gstHstNumber,
      contractorAgreementAcceptedAt:
        body.acceptContractorAgreement === true
          ? db.engineerAccount.contractorAgreementAcceptedAt || Date.now()
          : db.engineerAccount.contractorAgreementAcceptedAt,
    };
    saveDb(db);
    emitLiveOfferUpdate(db);
    res.json({
      ok: true,
      engineerAccount: db.engineerAccount,
      liveOffer: buildLiveEngineerOfferBroadcast(db.pricing, db.engineerAccount),
    });
  });

  // Host starts or resumes Stripe Connect Express onboarding (Canadian bank + ID verification)
  router.post('/connect/onboard', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const db = loadDb();
      const body = req.body || {};
      if (body.acceptContractorAgreement === true && !db.engineerAccount.contractorAgreementAcceptedAt) {
        db.engineerAccount.contractorAgreementAcceptedAt = Date.now();
      }
      if (!db.engineerAccount.contractorAgreementAcceptedAt) {
        res.status(400).json({
          error: 'Please accept the Independent Audio/Video Engineer Contractor Agreement before connecting payouts.',
        });
        return;
      }
      if (!isStripeConfigured()) {
        res.status(503).json({
          error: 'Stripe is not configured on this server yet. Add STRIPE_SECRET_KEY in your hosting environment variables to activate live Connect payouts.',
        });
        return;
      }

      const baseUrl = resolveSafeAppBaseUrl(req.get('host'), req.protocol);
      const hostEmail = sanitizeText(body.hostEmail, 254);

      const result = await createOrResumeConnectExpressOnboarding({
        existingAccountId: db.engineerAccount.stripeAccountId,
        hostEmail: hostEmail || undefined,
        engineerDisplayName: db.engineerAccount.engineerDisplayName,
        baseUrl,
      });

      db.engineerAccount.stripeAccountId = result.stripeAccountId;
      db.engineerAccount.lastSyncedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        stripeAccountId: result.stripeAccountId,
        onboardingUrl: result.onboardingUrl,
      });
    } catch (err) {
      console.error('[Stripe Connect] Onboarding error:', err);
      res.status(500).json({
        error: formatStripeConnectError(err, 'Unable to start Stripe Connect onboarding.'),
      });
    }
  });

  // Host opens their Stripe Express payout & tax dashboard
  router.post('/connect/dashboard', deps.requireHostMutationAuth, async (_req: Request, res: Response) => {
    try {
      const db = loadDb();
      if (!db.engineerAccount.stripeAccountId) {
        res.status(400).json({ error: 'Connect your Stripe Express payout account first.' });
        return;
      }
      const url = await createConnectExpressLoginLink(db.engineerAccount.stripeAccountId);
      res.json({ ok: true, url });
    } catch (err) {
      console.error('[Stripe Connect] Login link error:', err);
      res.status(500).json({
        error: formatStripeConnectError(err, 'Unable to open Stripe Express dashboard.'),
      });
    }
  });

  // Venue / Bar Owner profile update for House Location Share
  router.post('/connect/venue/profile', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const body = req.body || {};
    const db = loadDb();
    const venueDisplayName = sanitizeText(body.venueDisplayName, 120);
    const venueContactEmail = sanitizeText(body.venueContactEmail, 254);

    db.venueAccount = {
      ...db.venueAccount,
      ...(venueDisplayName ? { venueDisplayName } : {}),
      venueContactEmail:
        body.venueContactEmail !== undefined ? venueContactEmail || undefined : db.venueAccount.venueContactEmail,
    };
    if (venueDisplayName) {
      db.pricing = normalizePricing({
        ...db.pricing,
        engineerMarketplace: {
          ...db.pricing.engineerMarketplace,
          venueDisplayName,
        },
      });
    }
    saveDb(db);
    emitLiveOfferUpdate(db);
    res.json({
      ok: true,
      venueAccount: db.venueAccount,
      engineerMarketplace: db.pricing.engineerMarketplace,
    });
  });

  // Optional Venue Stripe Connect Express onboarding (direct automatic venue house-cut bank transfers)
  router.post('/connect/venue/onboard', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    try {
      const db = loadDb();
      const body = req.body || {};
      if (!isStripeConfigured()) {
        res.status(503).json({
          error: 'Stripe is not configured on this server yet. Add STRIPE_SECRET_KEY in your hosting environment variables to activate direct venue transfers.',
        });
        return;
      }

      const venueDisplayName =
        sanitizeText(body.venueDisplayName, 120) ||
        db.pricing.engineerMarketplace?.venueDisplayName ||
        db.venueAccount.venueDisplayName ||
        'Hosting Venue';
      const venueEmail =
        sanitizeText(body.venueContactEmail, 254) || db.venueAccount.venueContactEmail || undefined;

      const baseUrl = resolveSafeAppBaseUrl(req.get('host'), req.protocol);
      const result = await createOrResumeVenueConnectExpressOnboarding({
        existingAccountId: db.venueAccount.stripeAccountId,
        venueEmail,
        venueDisplayName,
        baseUrl,
      });

      db.venueAccount.stripeAccountId = result.stripeAccountId;
      db.venueAccount.venueDisplayName = venueDisplayName;
      if (venueEmail) db.venueAccount.venueContactEmail = venueEmail;
      db.venueAccount.lastSyncedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        stripeAccountId: result.stripeAccountId,
        onboardingUrl: result.onboardingUrl,
      });
    } catch (err) {
      console.error('[Stripe Connect] Venue onboarding error:', err);
      res.status(500).json({
        error: formatStripeConnectError(err, 'Unable to start Venue Stripe Connect onboarding.'),
      });
    }
  });

  // Venue owner opens their Stripe Express payout dashboard
  router.post('/connect/venue/dashboard', deps.requireHostMutationAuth, async (_req: Request, res: Response) => {
    try {
      const db = loadDb();
      if (!db.venueAccount.stripeAccountId) {
        res.status(400).json({ error: 'Connect the Venue Stripe Express account first.' });
        return;
      }
      const url = await createConnectExpressLoginLink(db.venueAccount.stripeAccountId);
      res.json({ ok: true, url });
    } catch (err) {
      console.error('[Stripe Connect] Venue login link error:', err);
      res.status(500).json({
        error: formatStripeConnectError(err, 'Unable to open Venue Stripe Express dashboard.'),
      });
    }
  });

  // Host settles an owed Venue Location Share (via Stripe Transfer if venue connected, or mark paid via e-Transfer/Cash/House Tab)
  router.post('/:id/settle-venue', deps.requireHostMutationAuth, (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const mode = body.mode === 'stripe' ? 'stripe' : 'manual';
      const note = sanitizeText(body.note, 200);

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }

      const isForfeit = rec.paymentStatus === 'deposit_forfeited';
      const venueShareCents =
        rec.venuePayoutCents ??
        (isForfeit
          ? rec.priceBreakdown?.venueDepositShareCents ?? 0
          : rec.priceBreakdown?.venueLocationFeeCents ?? 0);

      if (venueShareCents <= 0) {
        res.status(400).json({ error: 'This session has no Venue / House Location Share to settle.' });
        return;
      }

      if (rec.venuePayoutStatus === 'transferred_stripe' || rec.venuePayoutStatus === 'settled_manually') {
        res.json({ ok: true, alreadySettled: true, submission: toPublicSubmission(rec, true, true) });
        return;
      }

      if (mode === 'stripe') {
        if (!db.venueAccount.stripeAccountId || !db.venueAccount.payoutsEnabled) {
          res.status(400).json({
            error: 'Venue Stripe Express account is not connected and verified yet. Connect the venue account or mark as settled manually.',
          });
          return;
        }
        const isSplit = Boolean(rec.depositChargeId && rec.balanceChargeId);
        const result = await trySettleVenueLocationShare(db, rec, {
          reason: isForfeit ? 'deposit_forfeit' : 'full_release',
          singleChargeId: isSplit ? undefined : rec.stripeChargeId,
        });
        saveDb(db);
        if (!result.transferred) {
          res.status(400).json({ error: result.message || 'Unable to transfer venue share via Stripe.' });
          return;
        }
        res.json({
          ok: true,
          transferId: result.transferId,
          amountCents: result.amountCents,
          submission: toPublicSubmission(rec, true, true),
        });
        return;
      }

      // Manual settlement (e.g., paid to bar manager at close via e-Transfer, cash, or cheque)
      rec.venuePayoutCents = venueShareCents;
      rec.venuePayoutStatus = 'settled_manually';
      rec.venuePayoutSettledAt = Date.now();
      rec.venuePayoutNote = note || 'Settled directly with venue';
      rec.venuePayoutError = undefined;
      rec.updatedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        amountCents: venueShareCents,
        submission: toPublicSubmission(rec, true, true),
      });
    } catch (err) {
      console.error('[SundaySessions] Venue settle error:', err);
      res.status(500).json({
        error: formatStripeConnectError(err, 'Unable to settle venue location share right now.'),
      });
    }
  }));

  // Safe CSV cell sanitizer (neutralizes spreadsheet formula injection)
  const escCsv = (v: unknown) => {
    const raw = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  // Canadian T2125 contractor payout statement CSV export
  router.get('/connect/payouts-csv', deps.requireHostMutationAuth, (_req: Request, res: Response) => {
    const db = loadDb();
    const rows: string[] = [
      [
        'Submission ID',
        'Session Date',
        'Band / Artist',
        'Song Title',
        'Package Tier',
        'Format',
        'Payment Status',
        'Artist Total (CAD)',
        'ShowDrive Base +30% (CAD)',
        'Venue House Share %',
        'Venue House Share (CAD)',
        'Host Engineering Payout (CAD)',
        'Stripe Transfer ID',
        'Payout Released At',
      ]
        .map(escCsv)
        .join(','),
    ];

    for (const s of db.submissions) {
      if (!s.paymentStatus || s.paymentStatus === 'unpaid') continue;
      const bd = s.priceBreakdown;
      rows.push(
        [
          s.id,
          s.sessionDate,
          s.bandName,
          s.songTitle,
          s.packageTier || 'single_song',
          s.format,
          s.paymentStatus,
          ((bd?.artistTotalCents ?? s.totalBilledCents) / 100).toFixed(2),
          ((bd?.showDriveBaseCents ?? 0) / 100).toFixed(2),
          `${bd?.venueLocationFeePercentApplied ?? 0}%`,
          ((s.venuePayoutCents ?? bd?.venueLocationFeeCents ?? 0) / 100).toFixed(2),
          ((s.hostPayoutCents ?? bd?.hostEngineeringFeeCents ?? 0) / 100).toFixed(2),
          s.stripeTransferId || '',
          s.hostPayoutReleasedAt ? new Date(s.hostPayoutReleasedAt).toISOString() : '',
        ]
          .map(escCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ShowDrive-Engineer-Payouts-T2125.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(rows.join('\n'));
  });

  // Venue / Bar Owner Location Share Settlement Statement CSV export
  router.get('/connect/venue-payouts-csv', deps.requireHostMutationAuth, (_req: Request, res: Response) => {
    const db = loadDb();
    const defaultVenue =
      db.pricing.engineerMarketplace?.venueDisplayName || db.venueAccount?.venueDisplayName || 'Hosting Venue';
    const rows: string[] = [
      [
        'Submission ID',
        'Session Date',
        'Venue Name',
        'Band / Artist',
        'Song Title',
        'Package Tier',
        'Overall Shoot Total (CAD)',
        'House Share %',
        'Venue Location Share (CAD)',
        'Venue Settlement Status',
        'Venue Transfer ID / Note',
        'Settled At',
      ]
        .map(escCsv)
        .join(','),
    ];

    for (const s of db.submissions) {
      if (!s.paymentStatus || s.paymentStatus === 'unpaid' || s.paymentStatus === 'refunded') continue;
      const bd = s.priceBreakdown;
      const venueShare = s.venuePayoutCents ?? bd?.venueLocationFeeCents ?? 0;
      if (venueShare <= 0) continue;
      rows.push(
        [
          s.id,
          s.sessionDate,
          bd?.venueDisplayName || defaultVenue,
          s.bandName,
          s.songTitle,
          s.packageTier || 'single_song',
          ((bd?.artistTotalCents ?? s.totalBilledCents) / 100).toFixed(2),
          `${bd?.venueLocationFeePercentApplied ?? 0}%`,
          (venueShare / 100).toFixed(2),
          s.venuePayoutStatus || 'held',
          s.venueStripeTransferId || s.venuePayoutNote || '',
          s.venuePayoutSettledAt ? new Date(s.venuePayoutSettledAt).toISOString() : '',
        ]
          .map(escCsv)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ShowDrive-Venue-Location-Share-Statement.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(rows.join('\n'));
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
      const packageTier: RecordingPackageTierId = isValidPackageTier(body.packageTier)
        ? body.packageTier
        : 'single_song';
      const priceBreakdown = db.pricing.engineerMarketplace.enabled
        ? computeSessionPriceBreakdown({
            packageTier,
            format,
            config: db.pricing.engineerMarketplace,
            currency: db.pricing.currency,
          })
        : undefined;
      const baseFeeCents = priceBreakdown
        ? priceBreakdown.artistTotalCents
        : calculateTakeTotalCents(1, format, db.pricing);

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

      const performerSignedName =
        sanitizeText(body.performerSignedName, 120) || singerName || bandName;

      const serviceAgreement = buildServiceAgreementRecord({
        engineerDisplayName: db.engineerAccount.engineerDisplayName || 'ShowDrive House Engineer',
        engineerId: db.engineerAccount.stripeAccountId || 'house_engineer',
        venueDisplayName:
          priceBreakdown?.venueDisplayName ||
          db.pricing.engineerMarketplace.venueDisplayName ||
          db.venueAccount.venueDisplayName,
        venueLocationFeePercent: priceBreakdown?.venueLocationFeePercentApplied ?? 0,
        venueLocationFeeCents: priceBreakdown?.venueLocationFeeCents ?? 0,
        performerLegalName: performerSignedName,
        bandOrActName: bandName,
        songTitle,
        sessionDate,
        packageTier,
        format,
        agreedTotalCents: baseFeeCents,
        depositCents: priceBreakdown ? priceBreakdown.depositDueCents : baseFeeCents,
        balanceCents: priceBreakdown ? priceBreakdown.remainingBalanceDueCents : 0,
        currency: db.pricing.currency,
        turnaroundDays: db.pricing.engineerMarketplace.turnaroundDays ?? 5,
        balanceDeadlineHours: db.pricing.engineerMarketplace.balanceDeadlineHours ?? 72,
        customEngineerTerms: db.pricing.engineerMarketplace.customContractTerms,
        signedAt: now,
      });

      const record: StoredSubmissionRecord = {
        id,
        singerId,
        singerName,
        singerEmail,
        bandName,
        songTitle,
        sessionDate,
        format,
        packageTier,
        priceBreakdown,
        paymentStatus: 'unpaid',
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
        serviceAgreement,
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

  // Singer fetches their own submissions & ready download links (strict owner/host check + locked-until-paid gate)
  router.get('/mine', async (req: Request, res: Response) => {
    const singerId = sanitizeText(req.query.singerId, 120);
    const email = sanitizeText(req.query.email, 254).toLowerCase();
    const isHost = deps.isRequestFromHost(req);
    const authUser = deps.getAuthenticatedUser ? deps.getAuthenticatedUser(req) : null;
    const authEmail = String(authUser?.email || '').trim().toLowerCase();

    if (!singerId && !email) {
      res.status(400).json({ error: 'singerId or email is required.' });
      return;
    }

    if (email && !isHost && (!authEmail || authEmail !== email)) {
      res.status(401).json({ error: 'Sign in with the matching email address to view private session records.' });
      return;
    }

    await settleExpiredDeadlines().catch(() => {});
    const db = loadDb();
    const matches = db.submissions.filter((sub) => {
      if (singerId && sub.singerId === singerId) return true;
      if (email && sub.singerEmail.toLowerCase() === email) return true;
      return false;
    });

    res.json({
      submissions: matches.map((m) => {
        const ownsByAuth = Boolean(
          authUser &&
            ((m.singerId && m.singerId === authUser.id) ||
              (authEmail && m.singerEmail.toLowerCase() === authEmail))
        );
        return toPublicSubmission(m, Boolean(isHost || ownsByAuth), isHost);
      }),
    });
  });

  // Approved singer uploads their phone-recorded stage video clip to sync into Host's Mini-DAW
  router.post('/:id/phone-video', (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const checkInCode = sanitizeText(body.checkInCode, 16).toUpperCase();
      const isHost = deps.isRequestFromHost(req);
      const authUser = deps.getAuthenticatedUser ? deps.getAuthenticatedUser(req) : null;
      const authEmail = String(authUser?.email || '').trim().toLowerCase();

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recording session not found.' });
        return;
      }

      const ownsByAuth = Boolean(
        authUser &&
          ((rec.singerId && rec.singerId === authUser.id) ||
            (authEmail && rec.singerEmail.toLowerCase() === authEmail))
      );
      const ownerMatches =
        isHost ||
        ownsByAuth ||
        Boolean(checkInCode && rec.checkInCode && rec.checkInCode.toUpperCase() === checkInCode);

      if (!ownerMatches) {
        res.status(403).json({ error: 'Only the approved artist (signed in or with check-in code) or host can attach a phone video.' });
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
  router.get('/host', deps.requireHostMutationAuth, async (req: Request, res: Response) => {
    await settleExpiredDeadlines().catch(() => {});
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
      submissions: db.submissions.map((rec) => toPublicSubmission(rec, true, true)),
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

      if (deps.checkTrialQuota) {
        const quota = deps.checkTrialQuota(req, 'aiCopyrightScansUsed');
        if (!quota.allowed) {
          res.status(402).json({
            trialQuotaExceeded: true,
            requiresUpgrade: true,
            payPerUseAvailable: true,
            metric: 'aiCopyrightScansUsed',
            used: quota.used,
            limit: quota.limit,
            payPerUsePriceStr: quota.payPerUsePriceStr,
            topUpQuantity: quota.topUpQuantity,
            error:
              quota.error ||
              `Free Trial AI Copyright Scan limit reached (${quota.used}/${quota.limit}). Pay cost-of-use (${quota.payPerUsePriceStr || '$2.99'}) for more scans or subscribe to unlock unlimited scans. Free booth tools remain unlocked.`,
          });
          return;
        }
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

  // Host / Engineer countersigns the two-party Recording Services Agreement with the performer/band
  router.post('/:id/countersign', deps.requireHostMutationAuth, (req: Request, res: Response) => {
    const id = sanitizeText(req.params.id, 64);
    const body = req.body || {};
    const db = loadDb();
    const rec = db.submissions.find((s) => s.id === id);
    if (!rec) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const now = Date.now();
    const engineerSignedName =
      sanitizeText(body.engineerSignedName, 120) ||
      db.engineerAccount.engineerDisplayName ||
      'ShowDrive House Engineer';

    if (!rec.serviceAgreement) {
      rec.serviceAgreement = buildServiceAgreementRecord({
        engineerDisplayName: engineerSignedName,
        engineerId: db.engineerAccount.stripeAccountId || 'house_engineer',
        venueDisplayName:
          rec.priceBreakdown?.venueDisplayName ||
          db.pricing.engineerMarketplace.venueDisplayName ||
          db.venueAccount.venueDisplayName,
        venueLocationFeePercent: rec.priceBreakdown?.venueLocationFeePercentApplied ?? 0,
        venueLocationFeeCents: rec.priceBreakdown?.venueLocationFeeCents ?? 0,
        performerLegalName: rec.singerName || rec.bandName,
        bandOrActName: rec.bandName,
        songTitle: rec.songTitle,
        sessionDate: rec.sessionDate,
        packageTier: rec.packageTier || 'single_song',
        format: rec.format,
        agreedTotalCents: rec.totalBilledCents ?? rec.feeCents,
        depositCents: rec.priceBreakdown?.depositDueCents ?? rec.feeCents,
        balanceCents: rec.priceBreakdown?.remainingBalanceDueCents ?? 0,
        currency: rec.currency,
        turnaroundDays: db.pricing.engineerMarketplace.turnaroundDays ?? 5,
        balanceDeadlineHours: db.pricing.engineerMarketplace.balanceDeadlineHours ?? 72,
        customEngineerTerms: db.pricing.engineerMarketplace.customContractTerms,
        signedAt: rec.singerOptInTimestamp || rec.createdAt || now,
      });
    }

    rec.serviceAgreement = {
      ...rec.serviceAgreement,
      engineerCountersignedName: engineerSignedName,
      engineerCountersignedAt: now,
      status: 'fully_executed',
    };
    rec.updatedAt = now;
    saveDb(db);

    res.json({
      ok: true,
      submission: toPublicSubmission(rec, true, true),
    });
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

      if (deps.checkTrialQuota) {
        const quota = deps.checkTrialQuota(req, 'songVideoRecordingsUsed');
        if (!quota.allowed) {
          res.status(402).json({
            trialQuotaExceeded: true,
            requiresUpgrade: true,
            payPerUseAvailable: true,
            metric: 'songVideoRecordingsUsed',
            used: quota.used,
            limit: quota.limit,
            payPerUsePriceStr: quota.payPerUsePriceStr,
            topUpQuantity: quota.topUpQuantity,
            error:
              quota.error ||
              `Free Trial Song & Video recording limit reached (${quota.used}/${quota.limit}). Pay cost-of-use (${quota.payPerUsePriceStr || '$4.99'}) for additional recordings or subscribe to unlock unlimited recording exports. Live MIDI/VB-Cable routing and free booth tools stay unlocked.`,
          });
          return;
        }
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

      // Start deadline countdown for unpaid balance OR singer acceptance/release window
      const deadlineHours = db.pricing.engineerMarketplace.balanceDeadlineHours || 72;
      if (
        rec.paymentStatus === 'deposit_paid_held' ||
        rec.paymentStatus === 'balance_checkout_pending' ||
        rec.paymentStatus === 'paid_held'
      ) {
        rec.balanceDeadlineAt = rec.balanceDeadlineAt || now + deadlineHours * 3600 * 1000;
      }

      const downloadLockedForBalance = isMasterDownloadLockedForSinger(rec);

      let emailResult: SendShowDriveEmailResult | null = null;
      if (sendEmail) {
        const subject = downloadLockedForBalance
          ? `Master Ready! Pay Remaining Balance Within ${deadlineHours}h to Unlock — "${rec.songTitle}"`
          : `Host Approved! Your Recording Link Is Ready — "${rec.songTitle}"`;

        const balanceRemainingText = formatMoney(
          rec.balanceDueCents ?? rec.priceBreakdown?.remainingBalanceDueCents ?? 0,
          rec.currency
        );
        const deadlineText = rec.balanceDeadlineAt
          ? new Date(rec.balanceDeadlineAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })
          : `${deadlineHours} hours`;

        const paragraphs = downloadLockedForBalance
          ? [
              `Your live Sunday Session recording of "${rec.songTitle}" (${rec.bandName}) has been mixed and approved by your engineer!`,
              `Open the ShowDrive Singer Portal under "My Slots" to pay your remaining balance (${balanceRemainingText}) before ${deadlineText}. Payment immediately unlocks your private download link.`,
              `Per your deposit agreement, if the remaining balance is not paid before the deadline, the deposit is forfeited and transferred to your engineer.`,
            ]
          : [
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
        if (downloadLockedForBalance) {
          details.push(['Remaining Balance Due', balanceRemainingText]);
          details.push(['Payment Deadline', deadlineText]);
        } else if (rec.externalMasterLink) {
          details.push(['Access Link', rec.externalMasterLink]);
        }

        emailResult = await sendShowDriveEmail({
          fromRole: 'sales',
          to: rec.singerEmail,
          subject,
          text: `Hi ${rec.singerName},\n\n${paragraphs.join('\n\n')}\n\nMaster: ${displayFileName}${
            !downloadLockedForBalance && rec.externalMasterLink ? `\nLink: ${rec.externalMasterLink}` : ''
          }\nTakes Used: ${rec.takesUsed} • Total Session Fee: ${formatMoney(rec.totalBilledCents, rec.currency)}`,
          html: buildSalesEmailHtml(
            downloadLockedForBalance ? 'Your Master Is Ready — Unlock Download' : 'Your Live Recording Link Is Ready!',
            rec.singerName,
            paragraphs,
            details
          ),
        });

        rec.messages.push({
          id: `msg_${crypto.randomUUID().slice(0, 10)}`,
          sentAt: Date.now(),
          fromAddress: SHOWDRIVE_EMAILS.sales,
          subject,
          body: downloadLockedForBalance
            ? `Master ready & locked pending remaining balance (${balanceRemainingText}) due by ${deadlineText}.`
            : rec.externalMasterLink
            ? 'Host-approved external master link delivered to Singer Profile.'
            : 'Host-approved master download link delivered to Singer Profile.',
          deliveryMode: emailResult?.mode || 'logged_unconfigured',
        });
      }

      // Auto-release held Engineer Payout ONLY if full payment is already held AND mode is immediate 'on_master_delivery'
      let payoutReleaseResult: { released: boolean; transferId?: string; amountCents?: number; message?: string } | null =
        null;
      if (
        db.pricing.engineerMarketplace.payoutReleaseMode === 'on_master_delivery' &&
        rec.paymentStatus === 'paid_held' &&
        db.engineerAccount.payoutsEnabled &&
        db.engineerAccount.stripeAccountId &&
        isStripeConfigured()
      ) {
        const feeCents = rec.priceBreakdown?.hostEngineeringFeeCents ?? 0;
        if (feeCents >= 50) {
          const isSplit = Boolean(rec.depositChargeId && rec.balanceChargeId);
          payoutReleaseResult = await tryTransferHostPayout(db, rec, {
            reason: 'full_release',
            amountCents: feeCents,
            singleChargeId: isSplit ? undefined : rec.stripeChargeId,
          });
        }
      }

      saveDb(db);
      res.json({
        ok: true,
        submission: toPublicSubmission(rec, true, true),
        emailDelivery: emailResult,
        payoutRelease: payoutReleaseResult,
      });
    } catch (err) {
      console.error('[SundaySessions] Master upload error:', err);
      res.status(500).json({ error: 'Unable to publish master recording.' });
    }
  });

  // 2-Stage Stripe Checkout: 'deposit' (Stage 1), 'balance' (Stage 2 unlock), or 'full' (100% upfront)
  router.post('/:id/checkout', async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const singerId = sanitizeText(body.singerId, 120);
      const isHost = deps.isRequestFromHost(req);
      const requestedStageRaw = sanitizeText(body.paymentStage, 24);
      const depositTermsAccepted = body.depositTermsAccepted === true;

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recording session not found.' });
        return;
      }

      if (!isHost && (!singerId || rec.singerId !== singerId)) {
        res.status(403).json({ error: 'Only the submitting artist or host can initiate checkout.' });
        return;
      }

      if (rec.paymentStatus === 'paid_held' || rec.paymentStatus === 'payout_released') {
        res.status(400).json({ error: 'This recording session is already paid in full.' });
        return;
      }

      if (rec.paymentStatus === 'deposit_forfeited') {
        res.status(400).json({
          error: 'The payment deadline expired and the deposit was forfeited to the engineer.',
        });
        return;
      }

      if (rec.status === 'denied') {
        res.status(400).json({ error: 'Cannot pay for a session that did not pass copyright screening.' });
        return;
      }

      if (!isStripeConfigured()) {
        res.status(503).json({
          error: 'Stripe checkout is not configured on this server yet.',
        });
        return;
      }

      if (!db.engineerAccount.stripeAccountId || !db.engineerAccount.payoutsEnabled) {
        res.status(400).json({
          error:
            'The venue host must complete Stripe Connect Express payout verification before accepting online session payments.',
        });
        return;
      }

      const mkt = db.pricing.engineerMarketplace;
      const isPayingBalance =
        rec.paymentStatus === 'deposit_paid_held' || rec.paymentStatus === 'balance_checkout_pending';

      let paymentStage: 'full' | 'deposit' | 'balance';
      if (isPayingBalance) {
        paymentStage = 'balance';
        if (rec.balanceDeadlineAt && Date.now() >= rec.balanceDeadlineAt) {
          await settleExpiredDeadlines(rec.id);
          res.status(410).json({
            error: 'The balance payment deadline has expired and the deposit was forfeited to the engineer.',
          });
          return;
        }
      } else {
        // Stage 1: enforce host's configured payment structure
        if (mkt.paymentStructure === 'full_upfront') {
          paymentStage = 'full';
        } else if (mkt.paymentStructure === 'deposit_and_balance') {
          paymentStage = 'deposit';
        } else {
          paymentStage = requestedStageRaw === 'deposit' ? 'deposit' : 'full';
        }

        if (!isHost && !depositTermsAccepted && !rec.depositTermsAcceptedAt) {
          res.status(400).json({
            error: 'Please check the Payment, Escrow & Deadline Terms box before proceeding to Stripe Checkout.',
          });
          return;
        }
        if (depositTermsAccepted && !rec.depositTermsAcceptedAt) {
          rec.depositTermsAcceptedAt = Date.now();
        }
      }

      const packageTier: RecordingPackageTierId = isValidPackageTier(body.packageTier)
        ? body.packageTier
        : rec.packageTier || 'single_song';

      // Reuse locked breakdown on balance payments so price never drifts after deposit is paid
      const breakdown =
        isPayingBalance && rec.priceBreakdown
          ? rec.priceBreakdown
          : computeSessionPriceBreakdown({
              packageTier,
              format: rec.format,
              config: mkt,
              currency: db.pricing.currency,
            });

      // If deposit covers 100% of total (e.g. remaining balance == 0), upgrade cleanly to 'full'
      if (paymentStage === 'deposit' && breakdown.remainingBalanceSubtotalCents <= 0) {
        paymentStage = 'full';
      }

      const baseUrl = resolveSafeAppBaseUrl(req.get('host'), req.protocol);
      const checkout = await createRecordingSessionStripeCheckout({
        submissionId: rec.id,
        paymentStage,
        bandName: rec.bandName,
        songTitle: rec.songTitle,
        sessionDate: rec.sessionDate,
        singerEmail: rec.singerEmail,
        engineerDisplayName: db.engineerAccount.engineerDisplayName,
        hostStripeAccountId: db.engineerAccount.stripeAccountId,
        breakdown,
        balanceDeadlineHours: mkt.balanceDeadlineHours || 72,
        baseUrl,
      });

      rec.packageTier = packageTier;
      rec.priceBreakdown = breakdown;
      rec.feeCents = breakdown.artistTotalCents;
      rec.totalBilledCents =
        paymentStage === 'full'
          ? breakdown.artistTotalCents
          : breakdown.depositDueCents + breakdown.remainingBalanceDueCents;

      if (paymentStage === 'balance') {
        rec.balanceCheckoutSessionId = checkout.checkoutSessionId;
        rec.paymentStatus = 'balance_checkout_pending';
      } else if (paymentStage === 'deposit') {
        rec.selectedPaymentPlan = 'deposit';
        rec.depositCheckoutSessionId = checkout.checkoutSessionId;
        rec.stripeCheckoutSessionId = checkout.checkoutSessionId;
        rec.balanceDueCents = breakdown.remainingBalanceDueCents;
        rec.paymentStatus = 'checkout_pending';
      } else {
        rec.selectedPaymentPlan = 'full';
        rec.stripeCheckoutSessionId = checkout.checkoutSessionId;
        rec.balanceDueCents = 0;
        rec.paymentStatus = 'checkout_pending';
      }

      rec.updatedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        paymentStage,
        amountChargedCents: checkout.amountChargedCents,
        checkoutSessionId: checkout.checkoutSessionId,
        url: checkout.url,
        priceBreakdown: breakdown,
      });
    } catch (err) {
      console.error('[SundaySessions] Checkout error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start Stripe Checkout.',
      });
    }
  });

  // Verify completed artist checkout (deposit, balance, or full) on return from Stripe
  router.post('/:id/verify-payment', (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const body = req.body || {};
      const sessionId = sanitizeText(body.sessionId, 160);
      const singerId = sanitizeText(body.singerId, 120);
      const isHost = deps.isRequestFromHost(req);

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recording session not found.' });
        return;
      }
      if (!isHost && (!singerId || rec.singerId !== singerId)) {
        res.status(403).json({ error: 'Unauthorized to verify this session payment.' });
        return;
      }

      const targetSessionId =
        sessionId || rec.balanceCheckoutSessionId || rec.depositCheckoutSessionId || rec.stripeCheckoutSessionId || '';
      if (!targetSessionId) {
        res.status(400).json({ error: 'Missing Stripe Checkout session ID.' });
        return;
      }

      const check = await verifyRecordingSessionCheckout(targetSessionId, rec.id);
      if (!check.verified) {
        res.status(400).json({ ok: false, error: check.error || 'Payment not verified yet.' });
        return;
      }

      const applied = await applyCompletedStagePayment(db, rec, {
        paymentStage: check.paymentStage || 'full',
        checkoutSessionId: targetSessionId,
        amountTotalCents: check.amountTotalCents,
        paymentIntentId: check.paymentIntentId,
        chargeId: check.chargeId,
      });
      saveDb(db);

      res.json({
        ok: true,
        verified: true,
        paymentStage: check.paymentStage || 'full',
        payoutRelease: applied.payoutRelease || null,
        submission: toPublicSubmission(rec, true, isHost),
      });
    } catch (err) {
      console.error('[SundaySessions] Payment verification error:', err);
      res.status(500).json({ error: 'Unable to verify payment right now.' });
    }
  }));

  // Singer confirms delivery and immediately releases held full Engineering Fee to the host
  router.post('/:id/singer-release', (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const checkInCode = sanitizeText(req.body?.checkInCode, 16).toUpperCase();
      const isHost = deps.isRequestFromHost(req);
      const authUser = deps.getAuthenticatedUser ? deps.getAuthenticatedUser(req) : null;
      const authEmail = String(authUser?.email || '').trim().toLowerCase();

      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Recording session not found.' });
        return;
      }
      const ownsByAuth = Boolean(
        authUser &&
          ((rec.singerId && rec.singerId === authUser.id) ||
            (authEmail && rec.singerEmail.toLowerCase() === authEmail))
      );
      const codeMatches = Boolean(
        checkInCode && rec.checkInCode && rec.checkInCode.toUpperCase() === checkInCode
      );
      if (!isHost && !ownsByAuth && !codeMatches) {
        res.status(403).json({ error: 'Sign in or provide your session check-in code to release funds.' });
        return;
      }
      if (rec.paymentStatus === 'payout_released') {
        res.json({ ok: true, alreadyReleased: true, submission: toPublicSubmission(rec, true, isHost) });
        return;
      }
      if (rec.paymentStatus !== 'paid_held') {
        res.status(400).json({
          error:
            rec.paymentStatus === 'deposit_paid_held'
              ? 'Pay your remaining balance first to unlock your master and release funds.'
              : 'No held full payment is awaiting release on this session.',
        });
        return;
      }
      if (!rec.hasMasterRecording && !rec.externalMasterLink) {
        res.status(400).json({ error: 'Wait until your host delivers the finished master before releasing funds.' });
        return;
      }

      const feeCents = rec.priceBreakdown?.hostEngineeringFeeCents ?? 0;
      const isSplit = Boolean(rec.depositChargeId && rec.balanceChargeId);
      const result = await tryTransferHostPayout(db, rec, {
        reason: 'full_release',
        amountCents: feeCents,
        singleChargeId: isSplit ? undefined : rec.stripeChargeId,
      });

      if (!result.released) {
        saveDb(db);
        res.status(400).json({ error: result.message || 'Unable to release payout right now.' });
        return;
      }

      rec.singerReleasedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        transferId: result.transferId,
        amountCents: result.amountCents,
        submission: toPublicSubmission(rec, true, isHost),
      });
    } catch (err) {
      console.error('[SundaySessions] Singer release error:', err);
      res.status(500).json({ error: 'Unable to release held funds right now.' });
    }
  }));

  // Host settles an expired deadline (claims forfeited deposit OR releases expired full-payment review window)
  router.post('/:id/forfeit-deadline', deps.requireHostMutationAuth, (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      if (!rec.balanceDeadlineAt || Date.now() < rec.balanceDeadlineAt) {
        res.status(400).json({
          error: 'The artist payment deadline has not expired yet.',
        });
        return;
      }

      const count = await settleExpiredDeadlines(rec.id);
      const refreshed = loadDb().submissions.find((s) => s.id === id);
      if (!refreshed) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      if (count === 0 && refreshed.payoutError) {
        res.status(400).json({ error: refreshed.payoutError });
        return;
      }

      res.json({
        ok: true,
        settled: count > 0,
        submission: toPublicSubmission(refreshed, true, true),
      });
    } catch (err) {
      console.error('[SundaySessions] Deadline settlement error:', err);
      res.status(500).json({ error: 'Unable to settle expired deadline right now.' });
    }
  }));

  // Host manually releases held Engineering Fee payout to their verified Stripe Express account (requires full paid_held + delivered master)
  router.post('/:id/release-payout', deps.requireHostMutationAuth, (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      if (rec.paymentStatus === 'payout_released') {
        res.json({ ok: true, alreadyReleased: true, submission: toPublicSubmission(rec, true, true) });
        return;
      }
      if (rec.paymentStatus !== 'paid_held') {
        res.status(400).json({ error: 'Only fully paid escrow-held sessions can release the full engineer payout.' });
        return;
      }
      if (!rec.hasMasterRecording && !rec.externalMasterLink) {
        res.status(400).json({
          error: 'Deliver the approved master recording or external cloud link before releasing your engineering payout.',
        });
        return;
      }

      const feeCents = rec.priceBreakdown?.hostEngineeringFeeCents ?? 0;
      const isSplit = Boolean(rec.depositChargeId && rec.balanceChargeId);
      const transfer = await tryTransferHostPayout(db, rec, {
        reason: 'full_release',
        amountCents: feeCents,
        singleChargeId: isSplit ? undefined : rec.stripeChargeId,
      });

      saveDb(db);
      if (!transfer.released) {
        res.status(400).json({ error: transfer.message || 'Unable to release engineering payout.' });
        return;
      }

      res.json({
        ok: true,
        transferId: transfer.transferId,
        amountCents: transfer.amountCents,
        submission: toPublicSubmission(rec, true, true),
      });
    } catch (err) {
      console.error('[SundaySessions] Payout release error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to release engineering payout.',
      });
    }
  }));

  // Host cleanly refunds a held pre-payout payment (deposit or full) directly from ShowDrive's balance (zero contractor clawback!)
  router.post('/:id/refund', deps.requireHostMutationAuth, (req: Request, res: Response) => withDbLock(async () => {
    try {
      const id = sanitizeText(req.params.id, 64);
      const db = loadDb();
      const rec = db.submissions.find((s) => s.id === id);
      if (!rec) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      if (rec.paymentStatus !== 'paid_held' && rec.paymentStatus !== 'deposit_paid_held') {
        res.status(400).json({
          error:
            rec.paymentStatus === 'payout_released' || rec.paymentStatus === 'deposit_forfeited'
              ? 'Engineer payout has already been released; handle post-payout refunds directly in your Stripe Dashboard.'
              : 'This session does not have a held payment to refund.',
        });
        return;
      }

      const intentsToRefund = Array.from(
        new Set([rec.depositPaymentIntentId, rec.balancePaymentIntentId, rec.stripePaymentIntentId].filter(Boolean))
      ) as string[];

      if (intentsToRefund.length === 0) {
        res.status(400).json({ error: 'Missing Stripe PaymentIntent ID for this session.' });
        return;
      }

      let lastRefundId = '';
      for (const pi of intentsToRefund) {
        const refund = await refundHeldRecordingSessionPayment({ paymentIntentId: pi });
        lastRefundId = refund.refundId;
      }

      rec.paymentStatus = 'refunded';
      rec.venuePayoutStatus = 'none';
      rec.venuePayoutCents = 0;
      rec.refundId = lastRefundId;
      rec.refundedAt = Date.now();
      rec.updatedAt = Date.now();
      saveDb(db);

      res.json({
        ok: true,
        refundId: lastRefundId,
        submission: toPublicSubmission(rec, true, true),
      });
    } catch (err) {
      console.error('[SundaySessions] Refund error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to issue Stripe refund.',
      });
    }
  }));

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
      if (!isHost && isMasterDownloadLockedForSinger(rec)) {
        res.status(402).json({
          error:
            rec.paymentStatus === 'deposit_forfeited'
              ? 'Payment deadline expired and the deposit was forfeited. Contact the venue engineer.'
              : 'Complete your remaining balance payment in ShowDrive before the deadline to unlock this master download.',
        });
        return;
      }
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
      if (!isHost && rec.masterExpiresAt && Date.now() > rec.masterExpiresAt) {
        res.status(410).json({ error: 'This private download link has expired. Ask your venue host to re-publish.' });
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
