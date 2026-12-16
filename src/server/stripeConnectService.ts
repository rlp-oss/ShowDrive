import type Stripe from 'stripe';
import { getStripeClient, isStripeConfigured } from './stripeService.js';
import type {
  EngineerMarketplaceConfig,
  EngineerPayoutAccountStatus,
  RecordingPackageTierId,
  RecordingSessionFormat,
  SessionPriceBreakdown,
} from '../types/index.js';

export const PLATFORM_MARKUP_PERCENT = 30; // Locked: Production Cost + 30% ShowDrive floor

export const PACKAGE_TIER_META: Record<
  RecordingPackageTierId,
  {
    label: string;
    durationMinutes: number;
    defaultProductionCostCents: number;
    defaultHostFeeCents: number;
    minHostFeeCents: number;
    maxHostFeeCents: number;
    sweetSpotMinCents: number;
    sweetSpotMaxCents: number;
  }
> = {
  single_song: {
    label: 'Single Original Song (6 min cap)',
    durationMinutes: 6,
    defaultProductionCostCents: 1000, // $10.00 -> $13.00 ShowDrive Base (+30%)
    defaultHostFeeCents: 1500, // $15.00 host engineering fee
    minHostFeeCents: 500,
    maxHostFeeCents: 15000,
    sweetSpotMinCents: 1200,
    sweetSpotMaxCents: 3500,
  },
  jam_set: {
    label: 'Live Jam Set (15 min cap)',
    durationMinutes: 15,
    defaultProductionCostCents: 2500, // $25.00 -> $32.50 ShowDrive Base (+30%)
    defaultHostFeeCents: 4500, // $45.00 host engineering fee
    minHostFeeCents: 1500,
    maxHostFeeCents: 30000,
    sweetSpotMinCents: 3500,
    sweetSpotMaxCents: 8500,
  },
  half_show: {
    label: 'Half Live Show (30 min cap)',
    durationMinutes: 30,
    defaultProductionCostCents: 4000, // $40.00 -> $52.00 ShowDrive Base (+30%)
    defaultHostFeeCents: 8500, // $85.00 host engineering fee
    minHostFeeCents: 3000,
    maxHostFeeCents: 50000,
    sweetSpotMinCents: 7000,
    sweetSpotMaxCents: 15000,
  },
  full_show: {
    label: 'Full Live Show (60 min cap)',
    durationMinutes: 60,
    defaultProductionCostCents: 6000, // $60.00 -> $78.00 ShowDrive Base (+30%)
    defaultHostFeeCents: 18000, // $180.00 host engineering fee
    minHostFeeCents: 5000,
    maxHostFeeCents: 100000,
    sweetSpotMinCents: 15000,
    sweetSpotMaxCents: 32000,
  },
};

export const DEFAULT_ENGINEER_MARKETPLACE: EngineerMarketplaceConfig = {
  enabled: true,
  platformMarkupPercent: PLATFORM_MARKUP_PERCENT,
  productionCostCents: {
    single_song: PACKAGE_TIER_META.single_song.defaultProductionCostCents,
    jam_set: PACKAGE_TIER_META.jam_set.defaultProductionCostCents,
    half_show: PACKAGE_TIER_META.half_show.defaultProductionCostCents,
    full_show: PACKAGE_TIER_META.full_show.defaultProductionCostCents,
  },
  hostEngineeringFeeCents: {
    single_song: PACKAGE_TIER_META.single_song.defaultHostFeeCents,
    jam_set: PACKAGE_TIER_META.jam_set.defaultHostFeeCents,
    half_show: PACKAGE_TIER_META.half_show.defaultHostFeeCents,
    full_show: PACKAGE_TIER_META.full_show.defaultHostFeeCents,
  },
  videoAddonProductionCents: 500, // $5.00 -> $6.50 ShowDrive base (+30%)
  hostVideoEngineeringFeeCents: 1000, // $10.00 host sync & video FX fee
  includeStripeFeePassThrough: true,
  payoutReleaseMode: 'on_master_delivery',
};

export const DEFAULT_ENGINEER_ACCOUNT: EngineerPayoutAccountStatus = {
  country: 'CA',
  onboardingComplete: false,
  chargesEnabled: false,
  payoutsEnabled: false,
  detailsSubmitted: false,
  engineerDisplayName: 'ShowDrive House Engineer',
  engineerBio: 'Live multi-input board capture, vocal/band mixing, and synced stage video production.',
};

export function isValidPackageTier(val: unknown): val is RecordingPackageTierId {
  return val === 'single_song' || val === 'jam_set' || val === 'half_show' || val === 'full_show';
}

export function normalizeEngineerMarketplace(
  raw: Partial<EngineerMarketplaceConfig> | undefined
): EngineerMarketplaceConfig {
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
    return Math.max(min, Math.min(max, n));
  };

  const rawProd = raw?.productionCostCents;
  const rawHost = raw?.hostEngineeringFeeCents;

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_ENGINEER_MARKETPLACE.enabled,
    // Always enforce the 30% platform margin floor server-side
    platformMarkupPercent: PLATFORM_MARKUP_PERCENT,
    productionCostCents: {
      single_song: clamp(rawProd?.single_song, DEFAULT_ENGINEER_MARKETPLACE.productionCostCents.single_song, 200, 50000),
      jam_set: clamp(rawProd?.jam_set, DEFAULT_ENGINEER_MARKETPLACE.productionCostCents.jam_set, 500, 100000),
      half_show: clamp(rawProd?.half_show, DEFAULT_ENGINEER_MARKETPLACE.productionCostCents.half_show, 1000, 150000),
      full_show: clamp(rawProd?.full_show, DEFAULT_ENGINEER_MARKETPLACE.productionCostCents.full_show, 1500, 200000),
    },
    hostEngineeringFeeCents: {
      single_song: clamp(
        rawHost?.single_song,
        DEFAULT_ENGINEER_MARKETPLACE.hostEngineeringFeeCents.single_song,
        PACKAGE_TIER_META.single_song.minHostFeeCents,
        PACKAGE_TIER_META.single_song.maxHostFeeCents
      ),
      jam_set: clamp(
        rawHost?.jam_set,
        DEFAULT_ENGINEER_MARKETPLACE.hostEngineeringFeeCents.jam_set,
        PACKAGE_TIER_META.jam_set.minHostFeeCents,
        PACKAGE_TIER_META.jam_set.maxHostFeeCents
      ),
      half_show: clamp(
        rawHost?.half_show,
        DEFAULT_ENGINEER_MARKETPLACE.hostEngineeringFeeCents.half_show,
        PACKAGE_TIER_META.half_show.minHostFeeCents,
        PACKAGE_TIER_META.half_show.maxHostFeeCents
      ),
      full_show: clamp(
        rawHost?.full_show,
        DEFAULT_ENGINEER_MARKETPLACE.hostEngineeringFeeCents.full_show,
        PACKAGE_TIER_META.full_show.minHostFeeCents,
        PACKAGE_TIER_META.full_show.maxHostFeeCents
      ),
    },
    videoAddonProductionCents: clamp(
      raw?.videoAddonProductionCents,
      DEFAULT_ENGINEER_MARKETPLACE.videoAddonProductionCents,
      0,
      25000
    ),
    hostVideoEngineeringFeeCents: clamp(
      raw?.hostVideoEngineeringFeeCents,
      DEFAULT_ENGINEER_MARKETPLACE.hostVideoEngineeringFeeCents,
      0,
      50000
    ),
    includeStripeFeePassThrough:
      typeof raw?.includeStripeFeePassThrough === 'boolean'
        ? raw.includeStripeFeePassThrough
        : DEFAULT_ENGINEER_MARKETPLACE.includeStripeFeePassThrough,
    payoutReleaseMode:
      raw?.payoutReleaseMode === 'manual_host_release' ? 'manual_host_release' : 'on_master_delivery',
  };
}

/**
 * Authoritative Server-Side Pricing Breakdown:
 * Production Cost + 30% Platform Margin + Host Custom Engineering Fee + optional Stripe processing pass-through.
 * Guarantees neither ShowDrive's +30% floor nor the host's quoted engineering fee loses margin.
 */
export function computeSessionPriceBreakdown(params: {
  packageTier: RecordingPackageTierId;
  format: RecordingSessionFormat;
  config: EngineerMarketplaceConfig;
  currency?: string;
}): SessionPriceBreakdown {
  const { packageTier, format, config } = params;
  const currency = (params.currency || 'CAD').toUpperCase();

  const baseProd = config.productionCostCents[packageTier] ?? PACKAGE_TIER_META[packageTier].defaultProductionCostCents;
  const videoProd = format === 'audio_video' ? config.videoAddonProductionCents : 0;
  const productionCostCents = baseProd + videoProd;

  const platformMarginCents = Math.round(productionCostCents * (PLATFORM_MARKUP_PERCENT / 100));
  const showDriveBaseCents = productionCostCents + platformMarginCents;

  const baseHostFee =
    config.hostEngineeringFeeCents[packageTier] ?? PACKAGE_TIER_META[packageTier].defaultHostFeeCents;
  const videoHostFee = format === 'audio_video' ? config.hostVideoEngineeringFeeCents : 0;
  const hostEngineeringFeeCents = baseHostFee + videoHostFee;

  const subtotalCents = showDriveBaseCents + hostEngineeringFeeCents;

  // Canadian Stripe standard card rate: 2.9% + $0.30 CAD
  const stripeProcessingCents = config.includeStripeFeePassThrough
    ? Math.max(0, Math.ceil((subtotalCents + 30) / (1 - 0.029)) - subtotalCents)
    : 0;

  return {
    packageTier,
    format,
    productionCostCents,
    platformMarginCents,
    showDriveBaseCents,
    hostEngineeringFeeCents,
    stripeProcessingCents,
    artistTotalCents: subtotalCents + stripeProcessingCents,
    currency,
  };
}

export async function createOrResumeConnectExpressOnboarding(params: {
  existingAccountId?: string;
  hostEmail?: string;
  engineerDisplayName?: string;
  baseUrl: string;
}): Promise<{
  stripeAccountId: string;
  onboardingUrl: string;
}> {
  const stripe = getStripeClient();
  if (!stripe || !isStripeConfigured()) {
    throw new Error('Stripe is not configured on the server (set STRIPE_SECRET_KEY in environment variables).');
  }

  let accountId = (params.existingAccountId || '').trim();

  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      country: 'CA',
      email: params.hostEmail || undefined,
      business_type: 'individual',
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
      business_profile: {
        product_description: 'Live audio & video recording engineering services booked through ShowDrive.',
      },
      metadata: {
        platform: 'showdrive',
        role: 'contractor_engineer',
        engineerDisplayName: (params.engineerDisplayName || 'ShowDrive Engineer').slice(0, 120),
      },
    });
    accountId = account.id;
  }

  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${params.baseUrl}/?view=host&connect_refresh=1`,
    return_url: `${params.baseUrl}/?view=host&connect_return=1`,
    type: 'account_onboarding',
  });

  return {
    stripeAccountId: accountId,
    onboardingUrl: accountLink.url,
  };
}

export async function syncConnectAccountFromStripe(stripeAccountId: string): Promise<{
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  onboardingComplete: boolean;
  country: string;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }
  const acct = await stripe.accounts.retrieve(stripeAccountId);
  const chargesEnabled = Boolean(acct.charges_enabled);
  const payoutsEnabled = Boolean(acct.payouts_enabled);
  const detailsSubmitted = Boolean(acct.details_submitted);
  return {
    chargesEnabled,
    payoutsEnabled,
    detailsSubmitted,
    onboardingComplete: Boolean(detailsSubmitted && payoutsEnabled),
    country: (acct.country || 'CA').toUpperCase(),
  };
}

export async function createConnectExpressLoginLink(stripeAccountId: string): Promise<string> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }
  const link = await stripe.accounts.createLoginLink(stripeAccountId);
  return link.url;
}

/**
 * Separate Charges & Transfers Checkout:
 * Artist pays one transparent CAD total into ShowDrive's balance (held in escrow until master delivery).
 * On delivery, ShowDrive releases `hostEngineeringFeeCents` directly to the host's Connected Express account.
 */
export async function createRecordingSessionStripeCheckout(params: {
  submissionId: string;
  bandName: string;
  songTitle: string;
  sessionDate: string;
  singerEmail: string;
  engineerDisplayName: string;
  hostStripeAccountId: string;
  breakdown: SessionPriceBreakdown;
  baseUrl: string;
}): Promise<{ checkoutSessionId: string; url: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  const { breakdown } = params;
  const currency = breakdown.currency.toLowerCase();
  const tierLabel = PACKAGE_TIER_META[breakdown.packageTier].label;
  const formatLabel = breakdown.format === 'audio_video' ? 'Audio + Synced Video' : 'Board Audio Only';
  const transferGroup = `SESSION_${params.submissionId}`;

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      price_data: {
        currency,
        unit_amount: breakdown.showDriveBaseCents,
        product_data: {
          name: `ShowDrive Studio Production — ${tierLabel}`,
          description: `${formatLabel} • Copyright screening, Mini-DAW platform & studio production (${params.bandName} — "${params.songTitle}")`,
        },
      },
      quantity: 1,
    },
    {
      price_data: {
        currency,
        unit_amount: breakdown.hostEngineeringFeeCents,
        product_data: {
          name: `Live Engineering & Mix Fee — ${params.engineerDisplayName}`,
          description: `Held in escrow until your host approves & delivers your final recording link for ${params.sessionDate}.`,
        },
      },
      quantity: 1,
    },
  ];

  if (breakdown.stripeProcessingCents > 0) {
    lineItems.push({
      price_data: {
        currency,
        unit_amount: breakdown.stripeProcessingCents,
        product_data: {
          name: 'Secure Card Processing Fee',
          description: 'Covers Stripe payment processing so your engineer receives 100% of their quoted fee.',
        },
      },
      quantity: 1,
    });
  }

  const automaticTaxEnabled = process.env.STRIPE_AUTOMATIC_TAX === 'true';

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: lineItems,
    customer_email: params.singerEmail || undefined,
    billing_address_collection: 'auto',
    ...(automaticTaxEnabled ? { automatic_tax: { enabled: true } } : {}),
    custom_text: {
      submit: {
        message:
          'Funds are held safely by ShowDrive until your recording is captured, mixed, and delivered to your Singer Profile. Full refund if copyright screening declines or event cancels.',
      },
    },
    metadata: {
      kind: 'recording_session',
      submissionId: params.submissionId,
      packageTier: breakdown.packageTier,
      format: breakdown.format,
      showDriveBaseCents: String(breakdown.showDriveBaseCents),
      hostEngineeringFeeCents: String(breakdown.hostEngineeringFeeCents),
      hostStripeAccountId: params.hostStripeAccountId,
    },
    payment_intent_data: {
      transfer_group: transferGroup,
      metadata: {
        kind: 'recording_session',
        submissionId: params.submissionId,
        hostEngineeringFeeCents: String(breakdown.hostEngineeringFeeCents),
        hostStripeAccountId: params.hostStripeAccountId,
      },
    },
    success_url: `${params.baseUrl}/?view=guest&session_payment=success&submission_id=${encodeURIComponent(
      params.submissionId
    )}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.baseUrl}/?view=guest&session_payment=cancelled&submission_id=${encodeURIComponent(
      params.submissionId
    )}`,
  });

  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }

  return {
    checkoutSessionId: session.id,
    url: session.url,
  };
}

export async function verifyRecordingSessionCheckout(
  checkoutSessionId: string,
  expectedSubmissionId: string
): Promise<{
  verified: boolean;
  paymentIntentId?: string;
  chargeId?: string;
  error?: string;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { verified: false, error: 'Stripe is not configured on the server.' };
  }
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(checkoutSessionId.trim())) {
    return { verified: false, error: 'Invalid Stripe Checkout session ID.' };
  }

  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId.trim(), {
    expand: ['payment_intent'],
  });

  if (session.metadata?.kind !== 'recording_session' || session.metadata?.submissionId !== expectedSubmissionId) {
    return { verified: false, error: 'Checkout session does not match this recording submission.' };
  }

  if (session.payment_status !== 'paid' && session.status !== 'complete') {
    return { verified: false, error: `Payment not completed yet (${session.payment_status}).` };
  }

  let paymentIntentId: string | undefined;
  let chargeId: string | undefined;
  if (session.payment_intent) {
    if (typeof session.payment_intent === 'string') {
      paymentIntentId = session.payment_intent;
    } else {
      paymentIntentId = session.payment_intent.id;
      const latest = session.payment_intent.latest_charge;
      if (typeof latest === 'string') {
        chargeId = latest;
      } else if (latest && typeof latest === 'object' && 'id' in latest) {
        chargeId = latest.id;
      }
    }
  }

  return {
    verified: true,
    paymentIntentId,
    chargeId,
  };
}

/**
 * Escrow Release: Transfer the host's exact Engineering Fee from ShowDrive's balance
 * to the verified host's Stripe Express account once the master link is delivered.
 */
export async function releaseHostEngineeringPayoutTransfer(params: {
  submissionId: string;
  hostStripeAccountId: string;
  amountCents: number;
  currency?: string;
  sourceChargeId?: string;
  bandName: string;
  songTitle: string;
}): Promise<{ transferId: string; amountCents: number }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }
  if (!params.hostStripeAccountId) {
    throw new Error('Host must complete Stripe Connect Express payout onboarding first.');
  }
  if (!Number.isFinite(params.amountCents) || params.amountCents < 50) {
    throw new Error('Host engineering fee must be at least $0.50 to transfer.');
  }

  const transfer = await stripe.transfers.create(
    {
      amount: Math.round(params.amountCents),
      currency: (params.currency || 'cad').toLowerCase(),
      destination: params.hostStripeAccountId,
      transfer_group: `SESSION_${params.submissionId}`,
      ...(params.sourceChargeId ? { source_transaction: params.sourceChargeId } : {}),
      description: `ShowDrive Engineering Payout — ${params.bandName}: "${params.songTitle}"`,
      metadata: {
        platform: 'showdrive',
        submissionId: params.submissionId,
        type: 'contractor_engineer_payout',
      },
    },
    {
      // Strict idempotency prevents duplicate transfers on retries
      idempotencyKey: `showdrive_engineer_payout_${params.submissionId}`,
    }
  );

  return {
    transferId: transfer.id,
    amountCents: transfer.amount,
  };
}

export async function refundHeldRecordingSessionPayment(params: {
  paymentIntentId: string;
  reason?: 'requested_by_customer' | 'duplicate' | 'fraudulent';
}): Promise<{ refundId: string; amountCents: number; status: string }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  const refund = await stripe.refunds.create({
    payment_intent: params.paymentIntentId,
    reason: params.reason || 'requested_by_customer',
  });

  return {
    refundId: refund.id,
    amountCents: refund.amount,
    status: refund.status || 'succeeded',
  };
}
