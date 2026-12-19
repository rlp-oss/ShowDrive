import Stripe from 'stripe';
import type {
  HostPlanAccessLimits,
  HostSubscriptionStatus,
  HostSubscriptionTier,
  TrialMeteredMetric,
  TrialPayPerUsePack,
  User,
} from '../../types/index.js';

export interface ServerStripePlanDefinition {
  id: HostSubscriptionTier;
  name: string;
  priceStr: string;
  amountCents: number;
  currency: 'cad';
  mode: 'payment' | 'subscription';
  billingPeriod: string;
  durationLabel: string;
  durationHours: number;
  durationMs: number;
  envPriceKey: string;
  description: string;
  entitlements: {
    youtubeSearch: boolean;
    multiVenue: boolean;
    customStageBranding: boolean;
  };
  accessLimits: HostPlanAccessLimits;
}

export const FREE_PLAN_ACCESS_LIMITS: HostPlanAccessLimits = {
  durationLabel: 'No Active Host Pass',
  durationHours: 0,
  durationMs: 0,
  autoRenews: false,
  maxGuests: 0,
  maxVenues: 0,
  maxConcurrentLiveRooms: 0,
  hostDeckAccess: false,
  youtubeSearch: false,
  multiVenue: false,
  competitions: false,
  customStageBranding: false,
  customAudioUploads: false,
  commercialVenueTicker: false,
  liveStreamingMode: false,
};

const HOUR_MS = 1000 * 3600;
const DAY_MS = HOUR_MS * 24;

export const FREE_TRIAL_LIMITS = {
  durationDays: 14,
  maxSongVideoRecordings: 2,
  maxYoutubeUrlImports: 15,
  maxYoutubeSearches: 25,
  maxAiTriviaGenerations: 3,
  maxAiCopyrightScans: 3,
  maxAiTroubleshootMessages: 10,
  maxTracksPerTrialPlaylistImport: 10,
  maxSearchResultsPerTrialQuery: 6,
} as const;

export const TRIAL_PAY_PER_USE_PACKS: Record<TrialMeteredMetric, TrialPayPerUsePack> = {
  songVideoRecordingsUsed: {
    metric: 'songVideoRecordingsUsed',
    label: 'Song & Video Recording Exports',
    shortLabel: 'Song & Video Recordings',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxSongVideoRecordings,
    topUpQuantity: 2,
    priceCents: 499,
    priceStr: '$4.99',
    costReason: 'Covers audio/video master rendering & private hosting delivery beyond the 2 free trial exports',
  },
  youtubeUrlImportsUsed: {
    metric: 'youtubeUrlImportsUsed',
    label: 'YouTube URL & Playlist Imports',
    shortLabel: 'YouTube URL Imports',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxYoutubeUrlImports,
    topUpQuantity: 25,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers YouTube Data API metadata & playlist lookup costs',
  },
  youtubeSearchesUsed: {
    metric: 'youtubeSearchesUsed',
    label: 'YouTube Karaoke & Music Searches',
    shortLabel: 'YouTube Searches',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxYoutubeSearches,
    topUpQuantity: 50,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers YouTube Data API live search quota costs',
  },
  aiTriviaGenerationsUsed: {
    metric: 'aiTriviaGenerationsUsed',
    label: 'AI Fact-Checked Trivia Packs',
    shortLabel: 'AI Trivia Packs',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxAiTriviaGenerations,
    topUpQuantity: 10,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers Gemini AI + Search grounding generation costs (built-in trivia library remains free)',
  },
  aiCopyrightScansUsed: {
    metric: 'aiCopyrightScansUsed',
    label: 'AI Copyright Infringement Scans',
    shortLabel: 'AI Copyright Scans',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxAiCopyrightScans,
    topUpQuantity: 10,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers Gemini AI lyric & catalog infringement scan API costs',
  },
  aiTroubleshootCallsUsed: {
    metric: 'aiTroubleshootCallsUsed',
    label: 'AI Support Troubleshooter',
    shortLabel: 'AI Support Calls',
    freeTrialLimit: FREE_TRIAL_LIMITS.maxAiTroubleshootMessages,
    topUpQuantity: 25,
    priceCents: 199,
    priceStr: '$1.99',
    costReason: 'Covers Gemini AI live diagnostic API calls',
  },
};

export function isValidTrialMeteredMetric(val: unknown): val is TrialMeteredMetric {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(TRIAL_PAY_PER_USE_PACKS, val);
}

export const STRIPE_PLAN_CATALOG: Record<HostSubscriptionTier, ServerStripePlanDefinition> = {
  free_trial: {
    id: 'free_trial',
    name: '14-Day Free Trial (Full Features)',
    priceStr: '$0.00',
    amountCents: 0,
    currency: 'cad',
    mode: 'payment',
    billingPeriod: 'for 14 days (then 50% off Month 1)',
    durationLabel: '14 Days (Free Trial — Zero-Cost Features Unlocked, API/Recording Metered)',
    durationHours: 24 * 14,
    durationMs: DAY_MS * 14,
    envPriceKey: 'STRIPE_PRICE_FREE_TRIAL',
    description:
      'Full 14-day ShowDrive trial: all free booth tools plus MIDI & VB-Cable DAW Bridge routing stay unlocked for 2 weeks. Metered API tools & Song/Video recording exports include free limits with pay-per-use top-ups or 50% off Month 1 when subscribing.',
    entitlements: {
      youtubeSearch: true,
      multiVenue: true,
      customStageBranding: true,
    },
    accessLimits: {
      durationLabel: '14 Days (Free Trial)',
      durationHours: 24 * 14,
      durationMs: DAY_MS * 14,
      autoRenews: false,
      isFreeTrial: true,
      maxGuests: null,
      maxVenues: null,
      maxConcurrentLiveRooms: 1,
      maxSongVideoRecordings: FREE_TRIAL_LIMITS.maxSongVideoRecordings,
      maxYoutubeUrlImports: FREE_TRIAL_LIMITS.maxYoutubeUrlImports,
      maxYoutubeSearches: FREE_TRIAL_LIMITS.maxYoutubeSearches,
      maxAiTriviaGenerations: FREE_TRIAL_LIMITS.maxAiTriviaGenerations,
      maxAiCopyrightScans: FREE_TRIAL_LIMITS.maxAiCopyrightScans,
      maxAiTroubleshootMessages: FREE_TRIAL_LIMITS.maxAiTroubleshootMessages,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: true,
      competitions: true,
      customStageBranding: true,
      customAudioUploads: true,
      commercialVenueTicker: true,
      liveStreamingMode: true,
    },
  },
  party_pass: {
    id: 'party_pass',
    name: 'Party Pass (One Night)',
    priceStr: '$14.99',
    amountCents: 1499,
    currency: 'cad',
    mode: 'payment',
    billingPeriod: 'for 24 hours',
    durationLabel: '24 Hours (One-Time Pass)',
    durationHours: 24,
    durationMs: DAY_MS,
    envPriceKey: 'STRIPE_PRICE_PARTY_PASS',
    description: '24-hour ShowDrive Host Deck license including built-in YouTube karaoke search (up to 150 guests).',
    entitlements: {
      youtubeSearch: true,
      multiVenue: false,
      customStageBranding: false,
    },
    accessLimits: {
      durationLabel: '24 Hours (One-Time Pass)',
      durationHours: 24,
      durationMs: DAY_MS,
      autoRenews: false,
      maxGuests: 150,
      maxVenues: 1,
      maxConcurrentLiveRooms: 1,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: false,
      competitions: false,
      customStageBranding: false,
      customAudioUploads: false,
      commercialVenueTicker: false,
      liveStreamingMode: false,
    },
  },
  one_week: {
    id: 'one_week',
    name: 'One Week Pass',
    priceStr: '$29.99',
    amountCents: 2999,
    currency: 'cad',
    mode: 'payment',
    billingPeriod: 'for 7 days',
    durationLabel: '7 Days (One-Time Pass)',
    durationHours: 24 * 7,
    durationMs: DAY_MS * 7,
    envPriceKey: 'STRIPE_PRICE_ONE_WEEK',
    description: '7-day ShowDrive Host Deck pass including built-in YouTube karaoke search, competitions & multi-venue presets (up to 300 guests).',
    entitlements: {
      youtubeSearch: true,
      multiVenue: true,
      customStageBranding: false,
    },
    accessLimits: {
      durationLabel: '7 Days (One-Time Pass)',
      durationHours: 24 * 7,
      durationMs: DAY_MS * 7,
      autoRenews: false,
      maxGuests: 300,
      maxVenues: null,
      maxConcurrentLiveRooms: 1,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: true,
      competitions: true,
      customStageBranding: false,
      customAudioUploads: true,
      commercialVenueTicker: false,
      liveStreamingMode: false,
    },
  },
  creator_streamer: {
    id: 'creator_streamer',
    name: 'Home Party & Creator',
    priceStr: '$24.99',
    amountCents: 2499,
    currency: 'cad',
    mode: 'subscription',
    billingPeriod: 'per month',
    durationLabel: '30 Days (Monthly Auto-Renewing)',
    durationHours: 24 * 30,
    durationMs: DAY_MS * 30,
    envPriceKey: 'STRIPE_PRICE_CREATOR',
    description: 'Monthly ShowDrive Home Party & Creator subscription with YouTube search, dual-deck DJ studio, and stage displays.',
    entitlements: {
      youtubeSearch: true,
      multiVenue: false,
      customStageBranding: false,
    },
    accessLimits: {
      durationLabel: '30 Days (Monthly Auto-Renewing)',
      durationHours: 24 * 30,
      durationMs: DAY_MS * 30,
      autoRenews: true,
      maxGuests: 500,
      maxVenues: null,
      maxConcurrentLiveRooms: 1,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: true,
      competitions: false,
      customStageBranding: false,
      customAudioUploads: true,
      commercialVenueTicker: false,
      liveStreamingMode: true,
    },
  },
  pro_dj: {
    id: 'pro_dj',
    name: 'Pro DJ & Karaoke Host',
    priceStr: '$49.99',
    amountCents: 4999,
    currency: 'cad',
    mode: 'subscription',
    billingPeriod: 'per month',
    durationLabel: '30 Days (Monthly Auto-Renewing)',
    durationHours: 24 * 30,
    durationMs: DAY_MS * 30,
    envPriceKey: 'STRIPE_PRICE_PRO_DJ',
    description: 'Monthly Pro DJ & Karaoke Host subscription with built-in YouTube search, multi-venue management, and competitions.',
    entitlements: {
      youtubeSearch: true,
      multiVenue: true,
      customStageBranding: true,
    },
    accessLimits: {
      durationLabel: '30 Days (Monthly Auto-Renewing)',
      durationHours: 24 * 30,
      durationMs: DAY_MS * 30,
      autoRenews: true,
      maxGuests: null,
      maxVenues: null,
      maxConcurrentLiveRooms: 1,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: true,
      competitions: true,
      customStageBranding: true,
      customAudioUploads: true,
      commercialVenueTicker: false,
      liveStreamingMode: true,
    },
  },
  business_venue: {
    id: 'business_venue',
    name: 'Commercial Business',
    priceStr: '$149.00',
    amountCents: 14900,
    currency: 'cad',
    mode: 'subscription',
    billingPeriod: 'per month',
    durationLabel: '30 Days (Monthly Auto-Renewing)',
    durationHours: 24 * 30,
    durationMs: DAY_MS * 30,
    envPriceKey: 'STRIPE_PRICE_BUSINESS',
    description: 'Monthly Commercial Business hospitality license with built-in YouTube search, multi-screen displays, and venue branding.',
    entitlements: {
      youtubeSearch: true,
      multiVenue: true,
      customStageBranding: true,
    },
    accessLimits: {
      durationLabel: '30 Days (Monthly Auto-Renewing)',
      durationHours: 24 * 30,
      durationMs: DAY_MS * 30,
      autoRenews: true,
      maxGuests: null,
      maxVenues: null,
      maxConcurrentLiveRooms: 3,
      extraConcurrentRoomPriceCad: 25,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: true,
      competitions: true,
      customStageBranding: true,
      customAudioUploads: true,
      commercialVenueTicker: true,
      liveStreamingMode: true,
    },
  },
};

let stripeClient: Stripe | null = null;
let cachedKey = '';

export function isStripeConfigured(): boolean {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  return key.startsWith('sk_live_') || key.startsWith('sk_test_') || key.startsWith('rk_live_') || key.startsWith('rk_test_');
}

export function isStripeWebhookConfigured(): boolean {
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  return secret.startsWith('whsec_');
}

export function getStripeClient(): Stripe | null {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!isStripeConfigured()) return null;
  if (!stripeClient || cachedKey !== key) {
    stripeClient = new Stripe(key);
    cachedKey = key;
  }
  return stripeClient;
}

export function resolveSafeAppBaseUrl(reqHost?: string, reqProto?: string): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to request host
    }
  }

  if (reqHost) {
    const cleanHost = reqHost.replace(/[^a-zA-Z0-9.:-]/g, '');
    const proto = reqProto === 'https' || (!cleanHost.startsWith('localhost') && !cleanHost.startsWith('127.0.0.1'))
      ? 'https'
      : 'http';
    if (cleanHost) {
      return `${proto}://${cleanHost}`;
    }
  }

  return 'https://showdrive.ca';
}

export function isValidTier(tierId: unknown): tierId is HostSubscriptionTier {
  return typeof tierId === 'string' && Object.prototype.hasOwnProperty.call(STRIPE_PLAN_CATALOG, tierId);
}

/**
 * Strictly enforces plan duration & expiration:
 * Access is active ONLY when a valid paid tier has an explicit future expiresAt timestamp.
 */
export function isSubscriptionActivePaid(sub: HostSubscriptionStatus | null | undefined): boolean {
  if (!sub || !sub.active) return false;
  if (!isValidTier(sub.tier)) return false;
  if (typeof sub.expiresAt !== 'number' || !Number.isFinite(sub.expiresAt) || sub.expiresAt <= Date.now()) {
    return false;
  }
  return true;
}

export function getSubscriptionAccessStatus(sub: HostSubscriptionStatus | null | undefined): {
  isPaidActive: boolean;
  isExpired: boolean;
  remainingMs: number;
  expiresAt: number;
  accessLimits: HostPlanAccessLimits;
} {
  const now = Date.now();
  const hasTier = Boolean(sub && isValidTier(sub.tier));
  const expiresAt = typeof sub?.expiresAt === 'number' && Number.isFinite(sub.expiresAt) ? sub.expiresAt : 0;
  const remainingMs = expiresAt > now ? expiresAt - now : 0;
  const isPaidActive = isSubscriptionActivePaid(sub);
  const isExpired = Boolean(hasTier && (!sub?.active || expiresAt <= now));

  const accessLimits: HostPlanAccessLimits =
    isPaidActive && sub && isValidTier(sub.tier)
      ? STRIPE_PLAN_CATALOG[sub.tier].accessLimits
      : FREE_PLAN_ACCESS_LIMITS;

  return {
    isPaidActive,
    isExpired,
    remainingMs,
    expiresAt,
    accessLimits,
  };
}

export function buildSubscriptionRecord(params: {
  tier: HostSubscriptionTier;
  email: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  isTrial?: boolean;
  expiresAtOverride?: number;
}): HostSubscriptionStatus {
  const plan = STRIPE_PLAN_CATALOG[params.tier];
  const now = Date.now();
  const expiresAt =
    typeof params.expiresAtOverride === 'number' && params.expiresAtOverride > now
      ? params.expiresAtOverride
      : now + plan.durationMs;

  return {
    active: true,
    tier: plan.id,
    tierName: plan.name,
    price: plan.priceStr,
    billingPeriod: plan.billingPeriod,
    startedAt: now,
    expiresAt,
    remainingMs: Math.max(0, expiresAt - now),
    isExpired: false,
    accessLimits: plan.accessLimits,
    isTrial: Boolean(params.isTrial),
    stripeEmail: params.email,
    stripeCustomerId: params.stripeCustomerId,
    stripeSubscriptionId: params.stripeSubscriptionId,
  };
}

const POST_TRIAL_COUPON_ID = 'SHOWDRIVE_TRIAL_50_FIRST_MONTH';

async function getOrCreatePostTrialHalfOffCoupon(stripe: Stripe): Promise<string> {
  try {
    const existing = await stripe.coupons.retrieve(POST_TRIAL_COUPON_ID);
    if (existing && existing.valid) {
      return existing.id;
    }
  } catch {
    // Coupon does not exist yet — create it once
  }

  const created = await stripe.coupons.create({
    id: POST_TRIAL_COUPON_ID,
    name: 'ShowDrive Post-Trial 50% Off First Month',
    percent_off: 50,
    duration: 'once',
  });
  return created.id;
}

export async function createRealStripeCheckoutSession(params: {
  tierId: HostSubscriptionTier;
  user: Pick<User, 'id' | 'email' | 'username'>;
  existingCustomerId?: string;
  baseUrl: string;
  firstMonthHalfOff?: boolean;
}): Promise<{ sessionId: string; url: string; discountApplied: boolean }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  if (params.tierId === 'free_trial') {
    throw new Error('Use the 14-day Free Trial activation button — no credit card required.');
  }

  const plan = STRIPE_PLAN_CATALOG[params.tierId];
  const configuredPriceId = (process.env[plan.envPriceKey] || '').trim();
  const applyHalfOff = Boolean(params.firstMonthHalfOff && plan.mode === 'subscription');

  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId.startsWith('price_')
    ? {
        price: configuredPriceId,
        quantity: 1,
      }
    : {
        price_data: {
          currency: plan.currency,
          unit_amount: plan.amountCents,
          product_data: {
            name: `ShowDrive — ${plan.name}`,
            description: plan.description,
          },
          ...(plan.mode === 'subscription' ? { recurring: { interval: 'month' as const } } : {}),
        },
        quantity: 1,
      };

  const automaticTaxEnabled = process.env.STRIPE_AUTOMATIC_TAX === 'true';
  const couponId = applyHalfOff ? await getOrCreatePostTrialHalfOffCoupon(stripe) : undefined;

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: plan.mode,
    line_items: [lineItem],
    client_reference_id: params.user.id,
    ...(couponId ? { discounts: [{ coupon: couponId }] } : { allow_promotion_codes: true }),
    billing_address_collection: 'auto',
    ...(automaticTaxEnabled ? { automatic_tax: { enabled: true } } : {}),
    custom_text: {
      submit: {
        message: applyHalfOff
          ? `50% off your first month applied automatically! Regular rate (${plan.priceStr}/mo CAD) resumes in month 2. Cancel anytime via Manage Billing or reach out via Privacy Contact in-app.`
          : plan.mode === 'subscription'
            ? 'All prices in CAD. Applicable Canadian taxes (GST/HST/QST/PST) apply where required. Monthly plans renew automatically and may be cancelled anytime via Manage Billing.'
            : 'One-time non-renewing pass in CAD. Applicable Canadian taxes (GST/HST/QST/PST) apply where required.',
      },
    },
    metadata: {
      userId: params.user.id,
      userEmail: params.user.email,
      tierId: plan.id,
      postTrialHalfOff: applyHalfOff ? 'true' : 'false',
    },
    ...(plan.mode === 'subscription'
      ? {
          subscription_data: {
            metadata: {
              userId: params.user.id,
              tierId: plan.id,
              postTrialHalfOff: applyHalfOff ? 'true' : 'false',
            },
          },
        }
      : {
          customer_creation: params.existingCustomerId ? undefined : 'always',
        }),
    ...(params.existingCustomerId
      ? { customer: params.existingCustomerId }
      : { customer_email: params.user.email }),
    success_url: `${params.baseUrl}/?view=host&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.baseUrl}/?view=host&checkout=cancelled`,
  };

  const session = await stripe.checkout.sessions.create(sessionParams);
  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }

  return {
    sessionId: session.id,
    url: session.url,
    discountApplied: applyHalfOff,
  };
}

export async function verifyStripeCheckoutSessionForUser(
  sessionId: string,
  expectedUserId: string
): Promise<{
  verified: boolean;
  subscription?: HostSubscriptionStatus;
  error?: string;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { verified: false, error: 'Stripe is not configured on the server.' };
  }

  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId.trim())) {
    return { verified: false, error: 'Invalid Stripe Checkout session ID.' };
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId.trim(), {
    expand: ['subscription'],
  });

  const sessionUserId = session.metadata?.userId || session.client_reference_id;
  if (sessionUserId !== expectedUserId) {
    return { verified: false, error: 'This checkout session belongs to a different account.' };
  }

  const isPaid =
    session.payment_status === 'paid' ||
    session.payment_status === 'no_payment_required' ||
    session.status === 'complete';

  if (!isPaid) {
    return { verified: false, error: `Payment is not completed yet (status: ${session.payment_status}).` };
  }

  const rawTier = session.metadata?.tierId;
  const tier: HostSubscriptionTier = isValidTier(rawTier) ? rawTier : 'pro_dj';

  const customerId =
    typeof session.customer === 'string'
      ? session.customer
      : session.customer?.id || undefined;

  let stripeSubId: string | undefined;
  let expiresAtOverride: number | undefined;

  if (session.subscription) {
    if (typeof session.subscription === 'string') {
      stripeSubId = session.subscription;
    } else {
      stripeSubId = session.subscription.id;
      const itemPeriodEnd = session.subscription.items?.data?.[0]?.current_period_end;
      if (typeof itemPeriodEnd === 'number' && itemPeriodEnd > 0) {
        expiresAtOverride = itemPeriodEnd * 1000;
      }
    }
  }

  const customerEmail = session.customer_details?.email || session.customer_email || session.metadata?.userEmail || '';

  const sub = buildSubscriptionRecord({
    tier,
    email: customerEmail,
    stripeCustomerId: customerId,
    stripeSubscriptionId: stripeSubId,
    isTrial: false,
    expiresAtOverride,
  });

  if (session.metadata?.postTrialHalfOff === 'true') {
    const plan = STRIPE_PLAN_CATALOG[tier];
    const halfOffCents = Math.round(plan.amountCents / 2);
    sub.discountApplied = true;
    sub.discountPercent = 50;
    sub.discountMonthsRemaining = 1;
    sub.originalPrice = plan.priceStr;
    sub.price = `$${(halfOffCents / 100).toFixed(2)}`;
    sub.postTrialHalfOffEligible = false;
    sub.postTrialHalfOffRedeemed = true;
    sub.trialEverClaimed = true;
  }

  return { verified: true, subscription: sub };
}

export async function createStripeBillingPortalSession(
  stripeCustomerId: string,
  baseUrl: string
): Promise<string> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  const portal = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: `${baseUrl}/?view=host`,
  });

  return portal.url;
}

export function verifyStripeWebhookSignature(rawBody: Buffer, signatureHeader: string): Stripe.Event {
  const stripe = getStripeClient();
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!stripe || !webhookSecret) {
    throw new Error('Stripe webhook signing secret is not configured.');
  }
  return stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret);
}

export async function cancelStripeSubscriptionNow(stripeSubscriptionId?: string): Promise<void> {
  if (!stripeSubscriptionId) return;
  const stripe = getStripeClient();
  if (!stripe) return;
  try {
    await stripe.subscriptions.cancel(stripeSubscriptionId);
  } catch (err) {
    console.warn('[Stripe] Could not cancel subscription:', err instanceof Error ? err.message : err);
  }
}

export async function cancelStripeSubscriptionAtPeriodEnd(stripeSubscriptionId?: string): Promise<{
  cancelledInStripe: boolean;
  periodEndMs?: number;
  alreadyCancelled?: boolean;
  error?: string;
}> {
  if (!stripeSubscriptionId) {
    return { cancelledInStripe: false };
  }
  const stripe = getStripeClient();
  if (!stripe) {
    return { cancelledInStripe: false, error: 'Stripe is not configured on the server.' };
  }
  try {
    const existing = await stripe.subscriptions.retrieve(stripeSubscriptionId);
    if (existing.status === 'canceled') {
      return { cancelledInStripe: true, alreadyCancelled: true };
    }
    const updated = await stripe.subscriptions.update(stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
    const itemPeriodEnd = updated.items?.data?.[0]?.current_period_end;
    const periodEndMs = typeof itemPeriodEnd === 'number' && itemPeriodEnd > 0 ? itemPeriodEnd * 1000 : undefined;
    return {
      cancelledInStripe: true,
      periodEndMs,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update Stripe subscription.';
    console.warn('[Stripe] Could not set cancel_at_period_end:', msg);
    return { cancelledInStripe: false, error: msg };
  }
}

export interface StripeRefundExecutionResult {
  refunded: boolean;
  alreadyRefunded?: boolean;
  noStripeCharge?: boolean;
  outsideRefundWindow?: boolean;
  refundId?: string;
  chargeId?: string;
  amountCents?: number;
  currency?: string;
  status?: string;
  error?: string;
}

export async function issueStripeRefundForCustomer(params: {
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  reasonCategory: 'crowdpilot_bug' | 'unresolved_system_issue' | 'billing_error';
  diagnosticSummary: string;
  userId: string;
  userEmail: string;
  ticketId: string;
  refundWindowDays?: number;
}): Promise<StripeRefundExecutionResult> {
  const stripe = getStripeClient();
  if (!stripe || !params.stripeCustomerId) {
    return {
      refunded: false,
      noStripeCharge: true,
    };
  }

  const windowDays = params.refundWindowDays ?? 14;
  const cutoffEpochSec = Math.floor((Date.now() - windowDays * 24 * 3600 * 1000) / 1000);

  try {
    const charges = await stripe.charges.list({
      customer: params.stripeCustomerId,
      limit: 10,
    });

    const succeededCharges = charges.data.filter(
      (c) => c.paid && c.status === 'succeeded' && c.amount > 0
    );

    if (succeededCharges.length === 0) {
      return { refunded: false, noStripeCharge: true };
    }

    const latestCharge = succeededCharges[0];
    if (latestCharge.refunded || latestCharge.amount_refunded >= latestCharge.amount) {
      return {
        refunded: false,
        alreadyRefunded: true,
        chargeId: latestCharge.id,
        error: 'Your most recent Stripe payment has already been refunded.',
      };
    }

    if (latestCharge.created < cutoffEpochSec) {
      return {
        refunded: false,
        outsideRefundWindow: true,
        chargeId: latestCharge.id,
        amountCents: latestCharge.amount,
        currency: latestCharge.currency,
        error: `Your latest payment is older than the ${windowDays}-day instant refund window. A support ticket has been created for manual review.`,
      };
    }

    const refundableAmount = Math.max(0, latestCharge.amount - latestCharge.amount_refunded);
    if (refundableAmount <= 0) {
      return {
        refunded: false,
        alreadyRefunded: true,
        chargeId: latestCharge.id,
        error: 'No refundable balance remains on your latest charge.',
      };
    }

    const refund = await stripe.refunds.create(
      {
        charge: latestCharge.id,
        amount: refundableAmount,
        reason: 'requested_by_customer',
        metadata: {
          ticketId: params.ticketId,
          userId: params.userId,
          userEmail: params.userEmail.slice(0, 200),
          reasonCategory: params.reasonCategory,
          summary: params.diagnosticSummary.slice(0, 450),
        },
      },
      {
        idempotencyKey: `showdrive_refund_${params.ticketId}_${latestCharge.id}`,
      }
    );

    if (params.stripeSubscriptionId) {
      await cancelStripeSubscriptionNow(params.stripeSubscriptionId);
    }

    return {
      refunded: true,
      refundId: refund.id,
      chargeId: latestCharge.id,
      amountCents: refund.amount,
      currency: refund.currency || 'cad',
      status: refund.status || 'succeeded',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe refund request failed.';
    console.error('[Stripe Refund] Error issuing refund:', msg);
    return {
      refunded: false,
      error: msg,
    };
  }
}

export async function createTrialPayPerUseCheckoutSession(params: {
  metric: TrialMeteredMetric;
  user: Pick<User, 'id' | 'email' | 'username'>;
  existingCustomerId?: string;
  baseUrl: string;
}): Promise<{ sessionId: string; url: string; pack: TrialPayPerUsePack }> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error('Stripe is not configured on the server.');
  }

  const pack = TRIAL_PAY_PER_USE_PACKS[params.metric];
  const automaticTaxEnabled = process.env.STRIPE_AUTOMATIC_TAX === 'true';

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: 'cad',
          unit_amount: pack.priceCents,
          product_data: {
            name: `ShowDrive Pay-Per-Use — +${pack.topUpQuantity} ${pack.shortLabel}`,
            description: `${pack.costReason}. One-time cost-of-use top-up during your 14-day trial (no recurring commitment).`,
          },
        },
        quantity: 1,
      },
    ],
    client_reference_id: params.user.id,
    billing_address_collection: 'auto',
    ...(automaticTaxEnabled ? { automatic_tax: { enabled: true } } : {}),
    ...(params.existingCustomerId
      ? { customer: params.existingCustomerId }
      : { customer_email: params.user.email }),
    metadata: {
      kind: 'trial_usage_topup',
      userId: params.user.id,
      userEmail: params.user.email,
      metric: pack.metric,
      topUpQuantity: String(pack.topUpQuantity),
    },
    success_url: `${params.baseUrl}/?view=host&pay_per_use=success&metric=${encodeURIComponent(pack.metric)}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${params.baseUrl}/?view=host&pay_per_use=cancelled`,
  });

  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }

  return {
    sessionId: session.id,
    url: session.url,
    pack,
  };
}

export async function verifyTrialPayPerUseCheckoutSession(
  sessionId: string,
  expectedUserId: string
): Promise<{
  verified: boolean;
  metric?: TrialMeteredMetric;
  quantity?: number;
  sessionId?: string;
  error?: string;
}> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { verified: false, error: 'Stripe is not configured on the server.' };
  }

  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId.trim())) {
    return { verified: false, error: 'Invalid Stripe Checkout session ID.' };
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId.trim());
  if (session.metadata?.kind !== 'trial_usage_topup') {
    return { verified: false, error: 'This checkout session is not a pay-per-use credit pack.' };
  }

  const sessionUserId = session.metadata?.userId || session.client_reference_id;
  if (sessionUserId !== expectedUserId) {
    return { verified: false, error: 'This checkout session belongs to a different account.' };
  }

  const isPaid =
    session.payment_status === 'paid' ||
    session.payment_status === 'no_payment_required' ||
    session.status === 'complete';

  if (!isPaid) {
    return { verified: false, error: `Payment is not completed yet (status: ${session.payment_status}).` };
  }

  const rawMetric = session.metadata?.metric;
  if (!isValidTrialMeteredMetric(rawMetric)) {
    return { verified: false, error: 'Invalid usage metric on checkout session.' };
  }

  const pack = TRIAL_PAY_PER_USE_PACKS[rawMetric];
  const quantity = Math.max(1, Number.parseInt(String(session.metadata?.topUpQuantity || pack.topUpQuantity), 10) || pack.topUpQuantity);

  return {
    verified: true,
    metric: rawMetric,
    quantity,
    sessionId: session.id,
  };
}


