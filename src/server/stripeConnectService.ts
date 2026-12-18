import type Stripe from 'stripe';
import { getStripeClient, isStripeConfigured } from './stripeService.js';
import type {
  EngineerMarketplaceConfig,
  EngineerPayoutAccountStatus,
  RecordingPackageTierId,
  RecordingSessionFormat,
  SessionPriceBreakdown,
  VenuePayoutAccountStatus,
} from '../types/index.js';

export const PLATFORM_MARKUP_PERCENT = 30; // Locked: Production Cost + 30% ShowDrive floor
export const DEFAULT_VENUE_LOCATION_FEE_PERCENT = 15; // Fair 15% house location share of overall shoot charge
export const MAX_VENUE_LOCATION_FEE_PERCENT = 35;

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
  venueLocationFeePercent: DEFAULT_VENUE_LOCATION_FEE_PERCENT,
  venueDisplayName: 'Hosting Venue',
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
  payoutReleaseMode: 'singer_release_or_deadline',
  paymentStructure: 'singer_choice',
  depositPercent: 50,
  balanceDeadlineHours: 72,
  liveForContracting: false,
  tickerPromoText: 'Get your song recorded & on video live tonight!',
  turnaroundDays: 5,
  customContractTerms: '',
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

export const DEFAULT_VENUE_ACCOUNT: VenuePayoutAccountStatus = {
  country: 'CA',
  onboardingComplete: false,
  chargesEnabled: false,
  payoutsEnabled: false,
  detailsSubmitted: false,
  venueDisplayName: 'Hosting Venue',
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
    venueLocationFeePercent: clamp(
      raw?.venueLocationFeePercent,
      DEFAULT_VENUE_LOCATION_FEE_PERCENT,
      0,
      MAX_VENUE_LOCATION_FEE_PERCENT
    ),
    venueDisplayName:
      typeof raw?.venueDisplayName === 'string' && raw.venueDisplayName.trim()
        ? raw.venueDisplayName.trim().slice(0, 120)
        : DEFAULT_ENGINEER_MARKETPLACE.venueDisplayName,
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
      raw?.payoutReleaseMode === 'manual_host_release'
        ? 'manual_host_release'
        : raw?.payoutReleaseMode === 'on_master_delivery'
        ? 'on_master_delivery'
        : 'singer_release_or_deadline',
    paymentStructure:
      raw?.paymentStructure === 'full_upfront'
        ? 'full_upfront'
        : raw?.paymentStructure === 'deposit_and_balance'
        ? 'deposit_and_balance'
        : 'singer_choice',
    depositPercent: clamp(raw?.depositPercent, DEFAULT_ENGINEER_MARKETPLACE.depositPercent, 20, 90),
    balanceDeadlineHours: clamp(
      raw?.balanceDeadlineHours,
      DEFAULT_ENGINEER_MARKETPLACE.balanceDeadlineHours,
      12,
      336 // 12h to 14 days
    ),
    liveForContracting:
      typeof raw?.liveForContracting === 'boolean'
        ? raw.liveForContracting
        : Boolean(DEFAULT_ENGINEER_MARKETPLACE.liveForContracting),
    tickerPromoText:
      typeof raw?.tickerPromoText === 'string' && raw.tickerPromoText.trim()
        ? raw.tickerPromoText.trim().slice(0, 180)
        : DEFAULT_ENGINEER_MARKETPLACE.tickerPromoText,
    turnaroundDays: clamp(
      raw?.turnaroundDays,
      DEFAULT_ENGINEER_MARKETPLACE.turnaroundDays ?? 5,
      1,
      30
    ),
    customContractTerms:
      typeof raw?.customContractTerms === 'string'
        ? raw.customContractTerms.trim().slice(0, 1200)
        : '',
    wentLiveAt:
      typeof raw?.wentLiveAt === 'number' && Number.isFinite(raw.wentLiveAt)
        ? raw.wentLiveAt
        : undefined,
  };
}

function calcStripeCardFeeCents(subtotalCents: number, passThrough: boolean): number {
  if (!passThrough || subtotalCents <= 0) return 0;
  return Math.max(0, Math.ceil((subtotalCents + 30) / (1 - 0.029)) - subtotalCents);
}

/**
 * Authoritative Server-Side Pricing Breakdown (3-Way Fair Split + 2-Tier Deposit Engine):
 * Production Cost + 30% Platform Margin + Host Custom Engineering Fee + House/Venue Location Share (% of overall subtotal)
 * + optional Stripe processing pass-through.
 * Guarantees ShowDrive is ALWAYS paid 100% of its Base (+30%) immediately on Payment #1 (Deposit),
 * while the Engineer's fee and Venue's house cut are protected in escrow and split cleanly to the cent.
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

  // House / Venue Location Share as a true percentage of the overall pre-Stripe shoot subtotal
  const venuePct =
    typeof config.venueLocationFeePercent === 'number' && Number.isFinite(config.venueLocationFeePercent)
      ? Math.max(0, Math.min(MAX_VENUE_LOCATION_FEE_PERCENT, Math.round(config.venueLocationFeePercent)))
      : DEFAULT_VENUE_LOCATION_FEE_PERCENT;
  const baseSubtotalCents = showDriveBaseCents + hostEngineeringFeeCents;
  const venueLocationFeeCents =
    venuePct > 0 ? Math.round((baseSubtotalCents * venuePct) / (100 - venuePct)) : 0;
  const venueDisplayName = (config.venueDisplayName || 'Hosting Venue').trim() || 'Hosting Venue';

  const subtotalCents = baseSubtotalCents + venueLocationFeeCents;

  // Full-upfront Stripe card processing (2.9% + $0.30 CAD)
  const stripeProcessingCents = calcStripeCardFeeCents(subtotalCents, config.includeStripeFeePassThrough);

  // 2-Stage Deposit + Balance split: deposit subtotal is ALWAYS >= showDriveBaseCents so ShowDrive is paid immediately
  const depositPercent = Math.max(20, Math.min(90, Math.round(config.depositPercent || 50)));
  const rawDepositSubtotal = Math.round(subtotalCents * (depositPercent / 100));
  const depositSubtotalCents = Math.min(subtotalCents, Math.max(showDriveBaseCents, rawDepositSubtotal));

  // Allocate deposit escrow pool above ShowDrive Base proportionally between Venue and Engineer
  const escrowDepositPoolCents = Math.max(0, depositSubtotalCents - showDriveBaseCents);
  const combinedStakeCents = hostEngineeringFeeCents + venueLocationFeeCents;
  const venueDepositShareCents =
    venueLocationFeeCents > 0 && combinedStakeCents > 0
      ? Math.min(
          venueLocationFeeCents,
          Math.round((escrowDepositPoolCents * venueLocationFeeCents) / combinedStakeCents)
        )
      : 0;
  const hostDepositShareCents = Math.max(0, escrowDepositPoolCents - venueDepositShareCents);
  const remainingBalanceSubtotalCents = Math.max(0, subtotalCents - depositSubtotalCents);

  const depositStripeFeeCents = calcStripeCardFeeCents(depositSubtotalCents, config.includeStripeFeePassThrough);
  const balanceStripeFeeCents = calcStripeCardFeeCents(
    remainingBalanceSubtotalCents,
    config.includeStripeFeePassThrough
  );

  return {
    packageTier,
    format,
    productionCostCents,
    platformMarginCents,
    showDriveBaseCents,
    hostEngineeringFeeCents,
    venueLocationFeePercentApplied: venuePct,
    venueLocationFeeCents,
    venueDepositShareCents,
    venueDisplayName,
    stripeProcessingCents,
    artistTotalCents: subtotalCents + stripeProcessingCents,
    depositPercentApplied: subtotalCents > 0 ? Math.round((depositSubtotalCents / subtotalCents) * 100) : 100,
    depositSubtotalCents,
    hostDepositShareCents,
    depositStripeFeeCents,
    depositDueCents: depositSubtotalCents + depositStripeFeeCents,
    remainingBalanceSubtotalCents,
    balanceStripeFeeCents,
    remainingBalanceDueCents: remainingBalanceSubtotalCents + balanceStripeFeeCents,
    currency,
  };
}

export function formatStripeConnectError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;

  if (/does not have the required permissions|connected_account_write|rk_(live|test)_/i.test(raw)) {
    return 'Your Stripe API key is a Restricted Key (rk_...) that is missing Stripe Connect permissions. In Stripe Dashboard → Developers → API keys, either switch STRIPE_SECRET_KEY to your Standard Secret Key (sk_live_...) OR edit your restricted key to enable Write access for Connect (Accounts, Account Links, Transfers) plus Checkout Sessions, PaymentIntents, Subscriptions, Refunds, Coupons, and Customer Portal.';
  }

  if (/You can only create new accounts if you've signed up for Connect/i.test(raw)) {
    return 'Stripe Connect is not activated on your Stripe account yet. Open Stripe Dashboard → Connect → Get started (select Platform/Marketplace with Express accounts), then retry connecting.';
  }

  return raw;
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

export async function createOrResumeVenueConnectExpressOnboarding(params: {
  existingAccountId?: string;
  venueEmail?: string;
  venueDisplayName?: string;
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
      email: params.venueEmail || undefined,
      capabilities: {
        transfers: { requested: true },
      },
      business_profile: {
        product_description: 'Live music & recording venue hosting ShowDrive live shoot nights (Venue Location Share).',
      },
      metadata: {
        platform: 'showdrive',
        role: 'venue_house_partner',
        venueDisplayName: (params.venueDisplayName || 'Hosting Venue').slice(0, 120),
      },
    });
    accountId = account.id;
  }

  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${params.baseUrl}/?view=host&connect_refresh=1&venue_connect=1`,
    return_url: `${params.baseUrl}/?view=host&connect_return=1&venue_connect=1`,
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
 * 2-Tier Separate Charges & Transfers Checkout:
 * - stage = 'full': Pays ShowDrive Base immediately + holds 100% of Host Engineering Fee until singer release/deadline.
 * - stage = 'deposit': Pays 100% of ShowDrive Base immediately + holds Host's Deposit Share until balance paid or deadline forfeiture.
 * - stage = 'balance': Pays remaining Host Engineering Fee -> unlocks master download + releases full host payout immediately.
 */
export async function createRecordingSessionStripeCheckout(params: {
  submissionId: string;
  paymentStage: 'full' | 'deposit' | 'balance';
  bandName: string;
  songTitle: string;
  sessionDate: string;
  singerEmail: string;
  engineerDisplayName: string;
  hostStripeAccountId: string;
  breakdown: SessionPriceBreakdown;
  balanceDeadlineHours: number;
  baseUrl: string;
}): Promise<{ checkoutSessionId: string; url: string; amountChargedCents: number }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  const { breakdown, paymentStage } = params;
  const currency = breakdown.currency.toLowerCase();
  const tierLabel = PACKAGE_TIER_META[breakdown.packageTier].label;
  const formatLabel = breakdown.format === 'audio_video' ? 'Audio + Synced Video' : 'Board Audio Only';
  const transferGroup = `SESSION_${params.submissionId}`;

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  let amountChargedCents = 0;
  let submitMessage = '';

  const venueName = (breakdown.venueDisplayName || 'Hosting Venue').trim() || 'Hosting Venue';
  const venueFeeCents = breakdown.venueLocationFeeCents || 0;
  const venueDepositCents = breakdown.venueDepositShareCents || 0;
  const venuePct = breakdown.venueLocationFeePercentApplied || 0;

  if (paymentStage === 'deposit') {
    lineItems.push({
      price_data: {
        currency,
        unit_amount: breakdown.showDriveBaseCents,
        product_data: {
          name: `ShowDrive Studio Production Base (Paid Now) — ${tierLabel}`,
          description: `${formatLabel} • Paid immediately to ShowDrive for studio platform, copyright screening & hosting (${params.bandName} — "${params.songTitle}")`,
        },
      },
      quantity: 1,
    });
    if (venueDepositCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: venueDepositCents,
          product_data: {
            name: `Venue Location Deposit Share (${venuePct}% House Cut) — ${venueName}`,
            description: `Supports live shoot nights at ${venueName} for ${params.sessionDate}. Held in escrow until session completion.`,
          },
        },
        quantity: 1,
      });
    }
    if (breakdown.hostDepositShareCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: breakdown.hostDepositShareCents,
          product_data: {
            name: `Engineer Booking Deposit (Held in Escrow) — ${params.engineerDisplayName}`,
            description: `Held in escrow for ${params.sessionDate}. Remaining balance due within ${params.balanceDeadlineHours}h of master delivery to unlock download; unpaid balance forfeits deposit.`,
          },
        },
        quantity: 1,
      });
    }
    if (breakdown.depositStripeFeeCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: breakdown.depositStripeFeeCents,
          product_data: {
            name: 'Secure Card Processing Fee (Deposit)',
            description: 'Covers Stripe payment processing for this deposit transaction.',
          },
        },
        quantity: 1,
      });
    }
    amountChargedCents = breakdown.depositDueCents;
    submitMessage = `Deposit locks your shoot slot. ShowDrive's studio base is paid immediately; remaining balance ($${(
      breakdown.remainingBalanceDueCents / 100
    ).toFixed(2)} ${breakdown.currency}) is due within ${
      params.balanceDeadlineHours
    }h of master delivery to unlock your download, or the deposit is forfeited.`;
  } else if (paymentStage === 'balance') {
    if (breakdown.remainingBalanceSubtotalCents <= 0) {
      throw new Error('No remaining balance is due for this session.');
    }
    const venueRemainingCents = Math.max(0, venueFeeCents - venueDepositCents);
    const hostRemainingCents = Math.max(0, breakdown.remainingBalanceSubtotalCents - venueRemainingCents);

    if (venueRemainingCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: venueRemainingCents,
          product_data: {
            name: `Remaining Venue Location Share (${venuePct}% House Cut) — ${venueName}`,
            description: `Final house location share for hosting "${params.songTitle}" (${params.bandName}) at ${venueName}.`,
          },
        },
        quantity: 1,
      });
    }
    if (hostRemainingCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: hostRemainingCents,
          product_data: {
            name: `Final Engineering Balance & Master Unlock — ${params.engineerDisplayName}`,
            description: `Completes payment for "${params.songTitle}" (${params.bandName}), immediately unlocks your private download link, and releases full payout to your engineer.`,
          },
        },
        quantity: 1,
      });
    }
    if (breakdown.balanceStripeFeeCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: breakdown.balanceStripeFeeCents,
          product_data: {
            name: 'Secure Card Processing Fee (Final Balance)',
            description: 'Covers Stripe payment processing for your final balance payment.',
          },
        },
        quantity: 1,
      });
    }
    amountChargedCents = breakdown.remainingBalanceDueCents;
    submitMessage =
      'Completing this final balance immediately unlocks your full master recording download and releases the engineer fee and venue location share.';
  } else {
    lineItems.push({
      price_data: {
        currency,
        unit_amount: breakdown.showDriveBaseCents,
        product_data: {
          name: `ShowDrive Studio Production — ${tierLabel}`,
          description: `${formatLabel} • Paid immediately to ShowDrive for studio platform & copyright screening (${params.bandName} — "${params.songTitle}")`,
        },
      },
      quantity: 1,
    });
    if (venueFeeCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: venueFeeCents,
          product_data: {
            name: `Venue Location Share (${venuePct}% House Cut) — ${venueName}`,
            description: `Fair ${venuePct}% location share supporting live shoot nights at ${venueName} for ${params.sessionDate}.`,
          },
        },
        quantity: 1,
      });
    }
    lineItems.push({
      price_data: {
        currency,
        unit_amount: breakdown.hostEngineeringFeeCents,
        product_data: {
          name: `Live Engineering & Mix Fee (Held Until Release) — ${params.engineerDisplayName}`,
          description: `Held safely in escrow until you confirm delivery (or ${params.balanceDeadlineHours}h after master link delivery) for ${params.sessionDate}.`,
        },
      },
      quantity: 1,
    });
    if (breakdown.stripeProcessingCents > 0) {
      lineItems.push({
        price_data: {
          currency,
          unit_amount: breakdown.stripeProcessingCents,
          product_data: {
            name: 'Secure Card Processing Fee',
            description: 'Covers Stripe payment processing so your engineer and venue receive 100% of their quoted shares.',
          },
        },
        quantity: 1,
      });
    }
    amountChargedCents = breakdown.artistTotalCents;
    submitMessage = `ShowDrive's studio base is paid now; your engineer's fee${
      venueFeeCents > 0 ? ` and ${venueName}'s ${venuePct}% venue share are` : ' is'
    } held safely until you release payment upon delivery (or automatically after the ${
      params.balanceDeadlineHours
    }h review window).`;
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
        message: submitMessage.slice(0, 1200),
      },
    },
    metadata: {
      kind: 'recording_session',
      paymentStage,
      submissionId: params.submissionId,
      packageTier: breakdown.packageTier,
      format: breakdown.format,
      showDriveBaseCents: String(breakdown.showDriveBaseCents),
      venueLocationFeePercent: String(venuePct),
      venueLocationFeeCents: String(venueFeeCents),
      venueDepositShareCents: String(venueDepositCents),
      hostEngineeringFeeCents: String(breakdown.hostEngineeringFeeCents),
      hostDepositShareCents: String(breakdown.hostDepositShareCents),
      amountChargedCents: String(amountChargedCents),
      hostStripeAccountId: params.hostStripeAccountId,
    },
    payment_intent_data: {
      transfer_group: transferGroup,
      metadata: {
        kind: 'recording_session',
        paymentStage,
        submissionId: params.submissionId,
        venueLocationFeeCents: String(venueFeeCents),
        hostEngineeringFeeCents: String(breakdown.hostEngineeringFeeCents),
        hostStripeAccountId: params.hostStripeAccountId,
      },
    },
    success_url: `${params.baseUrl}/?view=guest&session_payment=success&stage=${encodeURIComponent(
      paymentStage
    )}&submission_id=${encodeURIComponent(params.submissionId)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.baseUrl}/?view=guest&session_payment=cancelled&stage=${encodeURIComponent(
      paymentStage
    )}&submission_id=${encodeURIComponent(params.submissionId)}`,
  });

  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }

  return {
    checkoutSessionId: session.id,
    url: session.url,
    amountChargedCents,
  };
}

export async function verifyRecordingSessionCheckout(
  checkoutSessionId: string,
  expectedSubmissionId: string
): Promise<{
  verified: boolean;
  paymentStage?: 'full' | 'deposit' | 'balance';
  amountTotalCents?: number;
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

  const rawStage = session.metadata?.paymentStage;
  const paymentStage: 'full' | 'deposit' | 'balance' =
    rawStage === 'deposit' ? 'deposit' : rawStage === 'balance' ? 'balance' : 'full';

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
    paymentStage,
    amountTotalCents: typeof session.amount_total === 'number' ? session.amount_total : undefined,
    paymentIntentId,
    chargeId,
  };
}

/**
 * Escrow Release / Forfeited Deposit Transfer:
 * Transfers either the full Host Engineering Fee (on completion/release) OR the Host's held Deposit Share
 * (if singer defaults past the payment deadline). Uses `transfer_group` (supports split deposit+balance charges)
 * and a strict per-submission idempotency key so a session can never be paid out twice.
 */
export async function releaseHostEngineeringPayoutTransfer(params: {
  submissionId: string;
  hostStripeAccountId: string;
  amountCents: number;
  currency?: string;
  sourceChargeId?: string;
  payoutReason?: 'full_release' | 'deposit_forfeit';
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
    throw new Error('Host payout amount must be at least $0.50 to transfer.');
  }

  const isForfeit = params.payoutReason === 'deposit_forfeit';
  const transfer = await stripe.transfers.create(
    {
      amount: Math.round(params.amountCents),
      currency: (params.currency || 'cad').toLowerCase(),
      destination: params.hostStripeAccountId,
      transfer_group: `SESSION_${params.submissionId}`,
      // Only attach source_transaction on single-charge payouts; split deposit+balance transfers draw from platform balance via transfer_group
      ...(params.sourceChargeId ? { source_transaction: params.sourceChargeId } : {}),
      description: isForfeit
        ? `ShowDrive Forfeited Deposit Payout — ${params.bandName}: "${params.songTitle}"`
        : `ShowDrive Engineering Payout — ${params.bandName}: "${params.songTitle}"`,
      metadata: {
        platform: 'showdrive',
        submissionId: params.submissionId,
        type: isForfeit ? 'contractor_deposit_forfeit_payout' : 'contractor_engineer_payout',
      },
    },
    {
      // Strict idempotency prevents duplicate transfers on retries or deadline sweeps
      idempotencyKey: `showdrive_engineer_payout_${params.submissionId}`,
    }
  );

  return {
    transferId: transfer.id,
    amountCents: transfer.amount,
  };
}

/**
 * Venue / House Location Share Transfer:
 * Sends the hosting venue's percentage cut straight to the venue's connected Stripe Express account
 * on the same `transfer_group`, with a dedicated per-submission idempotency key so it can never double-pay.
 */
export async function releaseVenueLocationPayoutTransfer(params: {
  submissionId: string;
  venueStripeAccountId: string;
  venueDisplayName: string;
  amountCents: number;
  currency?: string;
  sourceChargeId?: string;
  payoutReason?: 'full_release' | 'deposit_forfeit';
  bandName: string;
  songTitle: string;
}): Promise<{ transferId: string; amountCents: number }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }
  if (!params.venueStripeAccountId) {
    throw new Error('Venue has not connected a Stripe Express payout account yet.');
  }
  if (!Number.isFinite(params.amountCents) || params.amountCents < 50) {
    throw new Error('Venue payout amount must be at least $0.50 to transfer via Stripe.');
  }

  const isForfeit = params.payoutReason === 'deposit_forfeit';
  const transfer = await stripe.transfers.create(
    {
      amount: Math.round(params.amountCents),
      currency: (params.currency || 'cad').toLowerCase(),
      destination: params.venueStripeAccountId,
      transfer_group: `SESSION_${params.submissionId}`,
      ...(params.sourceChargeId ? { source_transaction: params.sourceChargeId } : {}),
      description: isForfeit
        ? `ShowDrive Venue Location Share (Forfeited Deposit) — ${params.venueDisplayName} · ${params.bandName}: "${params.songTitle}"`
        : `ShowDrive Venue Location Share — ${params.venueDisplayName} · ${params.bandName}: "${params.songTitle}"`,
      metadata: {
        platform: 'showdrive',
        submissionId: params.submissionId,
        venueDisplayName: params.venueDisplayName.slice(0, 120),
        type: isForfeit ? 'venue_deposit_forfeit_share' : 'venue_location_fee_share',
      },
    },
    {
      idempotencyKey: `showdrive_venue_payout_${params.submissionId}`,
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
