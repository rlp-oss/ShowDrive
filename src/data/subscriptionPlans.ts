import { SubscriptionPlan } from '../types';

export const HOST_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'party_pass',
    name: 'Party Pass (One Night)',
    category: 'event',
    tagline: 'Single-event 24-hour host license for parties & one-off gigs',
    price: '$14.99',
    priceNumeric: 14.99,
    period: 'for 24 hours',
    targetAudience: 'House parties, birthday bashes, weddings, backyard soundstages',
    description: 'Instant 24-hour activation. Zero commitment, full access to the unified Dual-Deck DJ & karaoke booth, Beat Grid sync, and soundboard.',
    simultaneousRoomsLabel: '1 Live Room (24h)',
    features: [
      '1 active live show room for 24 hours (up to 150 connected guests)',
      'Unified Dual-Deck Booth (Load DJ Music, Karaoke, or Video on either deck)',
      'Glowing Beat Grid with Auto BPM Sync & Frequency Room Tuning',
      'Built-in YouTube Karaoke & Music Search + Playlist URL Import',
      'Live Karaoke Queue with QR phone signups & key-shift controls',
      '8 live DJ soundpads with synthesizer & mic talkover ducking',
    ],
    stripePriceId: 'price_party_pass_24h',
  },
  {
    id: 'one_week',
    name: 'One Week Pass',
    category: 'event',
    tagline: '7-day full host pass for festivals, vacations & retreats',
    price: '$29.99',
    priceNumeric: 29.99,
    period: 'for 7 days',
    targetAudience: 'Weekend festivals, week-long vacation rentals, pop-up events',
    description: 'Full 7-day access across multiple consecutive nights. Save unlimited venue presets and switch bars night-to-night with 1 active live room.',
    simultaneousRoomsLabel: '1 Live Room · Unlimited Saved Venues',
    features: [
      '1 live room at a time · Save unlimited venues across 7 continuous days',
      'Built-in YouTube Karaoke & Music Search + Playlist URL Import',
      'Custom MP4 video stinger & drop pop-up screen',
      'All features included in the Party Pass',
      'Up to 300 simultaneous connected guests & performers',
    ],
    stripePriceId: 'price_one_week_pass',
  },
  {
    id: 'creator_streamer',
    name: 'Home Party & Creator',
    category: 'creator',
    tagline: 'Built for home karaoke nights, basement DJ booths & recurring house parties',
    price: '$24.99',
    priceNumeric: 24.99,
    period: 'per month',
    badge: 'Popular for Home Hosts',
    targetAudience: 'Home karaoke hosts, basement DJs, recurring house parties & private clubs',
    description: 'Everything you need to host interactive karaoke nights and beat-matched DJ sets for friends and family.',
    simultaneousRoomsLabel: '1 Live Room · Unlimited Saved Venues',
    features: [
      '1 live room at a time · Unlimited saved venue profiles & room codes',
      'Unified Dual-Deck DJ & Karaoke Console (Any Deck Plays Any Track)',
      'Glowing Beat Grid, Auto BPM Sync, 5-Stem AI & Auto Room Tuning',
      'Built-in YouTube Karaoke Search, Local Vault Scanner & 8 Sound Pads',
      'Big Venue Stage Display with QR Join Code & Real-Time Singer Queue',
      'Walk-Up Booth Kiosk Station for offline or local Wi-Fi song requests',
    ],
    stripePriceId: 'price_creator_streamer_monthly',
  },
  {
    id: 'pro_dj',
    name: 'Pro DJ & Karaoke Host',
    category: 'pro',
    tagline: 'The industry-standard powerhouse for solo DJs & KJs working 1–7 bars a week',
    price: '$49.99',
    priceNumeric: 49.99,
    period: 'per month',
    badge: 'Most Popular',
    highlight: true,
    targetAudience: 'Professional working DJs, KJ entertainers, mobile entertainment pros',
    description: 'Work 6 different bars a week with zero extra venue fees — save unlimited venue profiles and run 1 active live show at a time on one flat plan.',
    simultaneousRoomsLabel: '1 Live Room · Unlimited Bars/Week',
    features: [
      'Unlimited saved bars & venues (work 6+ nights/week — 1 live room at a time)',
      'Unified Dual-Deck Booth, Glowing Beat Grid & Auto Room Tuning EQ',
      'Sunday Recording Suite & Mini-DAW (Included for KJs & DJs)',
      'Contractor Engineer Payouts (Set Your Own Fee + Stripe Express Direct Deposit & T2125 CSV)',
      'Multi-Input Jam Recording, Video Studio & Auto-Sync Phone Video Capture',
      '5-Stem Live & AI Stem Isolator + Hardware USB MIDI Controller Mapping',
      'Multi-Output Split-Screen Stage Displays & 8-Pad Soundboard',
    ],
    stripePriceId: 'price_pro_dj_monthly',
  },
  {
    id: 'business_venue',
    name: 'Commercial Business',
    category: 'business',
    tagline: 'Multi-room commercial license for bar groups, venues & DJ entertainment companies',
    price: '$149.00',
    priceNumeric: 149.0,
    period: 'per month',
    badge: '3 Simultaneous Rooms Included',
    targetAudience: 'Entertainment companies running multiple hosts at once, bar groups, lounges & live music venues',
    description: 'Built for multi-host companies & commercial venues running simultaneous shows on the same night. Includes 3 concurrent live rooms (+$25 CAD/mo per extra live room).',
    simultaneousRoomsLabel: '3 Simultaneous Live Rooms (+$25/mo each extra)',
    features: [
      '3 simultaneous live rooms / hosts included (+$25 CAD/mo per extra live room) · Unlimited saved venues',
      'Exclusive Commercial Game Show Suite & Points System (Singer Bingo, Trivia, Prize Wheel, Vocal Contest & Polls)',
      'Monthly Championship Prizes, Points Deals & Venue Promotions Receipts',
      'Sunday Recording Suite, Multi-Input Audio/Camera Patchbay & Live Band Capture',
      'Contractor Engineer Marketplace: Custom House Engineer Fees, Stripe Express Escrow & T2125 Exports',
      'Multi-room & multi-screen Stage Displays with Live Happy Hour Specials Ticker',
      'Built-in YouTube Karaoke Search, Staff Logins & Permanent Patron Rosters',
    ],
    stripePriceId: 'price_business_venue_monthly',
  },
];

export const GUEST_FREE_PLAN = {
  name: 'Free Fan & Singer Pass',
  price: '$0',
  period: 'Always Free',
  tagline: '100% Free for all audience members, karaoke singers & trivia players',
  description: 'Guests never pay. Simply scan the venue QR code or enter the room code to join, import your karaoke playlist, sing, and compete!',
  features: [
    '100% Free forever — no payment or credit card required',
    'Import your own YouTube karaoke playlist into your personal Singer Song List',
    'Submit original WAV songs & book escrow-protected Sunday live recordings with transparent engineer rates',
    'Auto-Sync Phone Video Recorder that pairs stage video with clean ShowDrive board audio',
    'Compete in live Fact-Checked Topic Trivia battles, Fortune Wheel & venue polls',
    'Anonymous 1–10 star crowd rating for karaoke vocal competitions',
    'Earn permanent singer badges, download links, and monthly leaderboard points',
  ],
};

export const MASTER_ADMIN_EMAIL = 'codygermain032@gmail.com';
export const MASTER_ADMIN_EMAILS = [
  'codygermain032@gmail.com',
  'admin@showdrive.ca',
] as const;

export function isMasterAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return (MASTER_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export function buildMasterAdminSubscription(email?: string | null): import('../types').HostSubscriptionStatus {
  const now = Date.now();
  return {
    active: true,
    tier: 'business_venue',
    tierName: 'Master Admin (Full Lifetime Access)',
    price: 'Master Admin',
    billingPeriod: 'lifetime',
    startedAt: now,
    expiresAt: now + 100 * 365 * 24 * 3600 * 1000,
    isTrial: false,
    stripeEmail: email || MASTER_ADMIN_EMAIL,
    youtubeSearchEnabled: true,
  };
}

/**
 * Metered features that incur cloud recording/hosting or external API costs during the 14-day Free Trial.
 * Free / zero-API-cost booth features remain completely unlocked for the full 14-day trial.
 * When any metered trial limit is reached, ONLY that metered feature locks — users may pay for cost-of-use,
 * subscribe (50% off Month 1), or leave that part locked while continuing to use all free booth features.
 */
export const TRIAL_PAY_PER_USE_PACKS: Record<
  import('../types').TrialMeteredMetric,
  import('../types').TrialPayPerUsePack
> = {
  songVideoRecordingsUsed: {
    metric: 'songVideoRecordingsUsed',
    label: 'Song & Video Recording Exports',
    shortLabel: 'Song & Video Recordings',
    freeTrialLimit: 2,
    topUpQuantity: 2,
    priceCents: 499,
    priceStr: '$4.99',
    costReason: 'Covers audio/video master rendering & private hosting delivery beyond the 2 free trial exports',
  },
  youtubeUrlImportsUsed: {
    metric: 'youtubeUrlImportsUsed',
    label: 'YouTube URL & Playlist Imports',
    shortLabel: 'YouTube URL Imports',
    freeTrialLimit: 15,
    topUpQuantity: 25,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers YouTube Data API metadata & playlist lookup costs',
  },
  youtubeSearchesUsed: {
    metric: 'youtubeSearchesUsed',
    label: 'YouTube Karaoke & Music Searches',
    shortLabel: 'YouTube Searches',
    freeTrialLimit: 25,
    topUpQuantity: 50,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers YouTube Data API live search quota costs',
  },
  aiTriviaGenerationsUsed: {
    metric: 'aiTriviaGenerationsUsed',
    label: 'AI Fact-Checked Trivia Packs',
    shortLabel: 'AI Trivia Packs',
    freeTrialLimit: 3,
    topUpQuantity: 10,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers Gemini AI + Search grounding generation costs (built-in trivia library remains free)',
  },
  aiCopyrightScansUsed: {
    metric: 'aiCopyrightScansUsed',
    label: 'AI Copyright Infringement Scans',
    shortLabel: 'AI Copyright Scans',
    freeTrialLimit: 3,
    topUpQuantity: 10,
    priceCents: 299,
    priceStr: '$2.99',
    costReason: 'Covers Gemini AI lyric & catalog infringement scan API costs',
  },
  aiTroubleshootCallsUsed: {
    metric: 'aiTroubleshootCallsUsed',
    label: 'AI Support Troubleshooter',
    shortLabel: 'AI Support Calls',
    freeTrialLimit: 10,
    topUpQuantity: 25,
    priceCents: 199,
    priceStr: '$1.99',
    costReason: 'Covers Gemini AI live diagnostic API calls',
  },
};

/**
 * Interactive Crowd Game Shows & Points System are included in Commercial Business subscriptions,
 * Master Admin accounts, and the 14-Day Free Trial (free built-in games unlocked; AI Trivia packs metered).
 */
export function hasCommercialGameShowsAccess(
  subscription?: import('../types').HostSubscriptionStatus | null,
  userEmail?: string | null
): boolean {
  if (isMasterAdminEmail(userEmail)) return true;
  if (!subscription || !subscription.active || subscription.isExpired) return false;
  return subscription.tier === 'business_venue' || subscription.tier === 'free_trial';
}

/**
 * Sunday Recording Suite, External DAW Bridge & Mini-DAW are available to Pro DJ & Karaoke Hosts,
 * Commercial Business subscriptions, Master Admin accounts, and the 14-Day Free Trial
 * (live MIDI/VB-Cable routing is unlocked for 14 days; finished Song & Video exports are metered).
 */
export function hasSundayRecordingAccess(
  subscription?: import('../types').HostSubscriptionStatus | null,
  userEmail?: string | null
): boolean {
  if (isMasterAdminEmail(userEmail)) return true;
  if (!subscription || !subscription.active || subscription.isExpired) return false;
  return (
    subscription.tier === 'pro_dj' ||
    subscription.tier === 'business_venue' ||
    subscription.tier === 'free_trial'
  );
}

/**
 * External DAW Bridge & Local Virtual Audio/MIDI Driver Suite (loopMIDI, VB-Cable, BlackHole)
 * is included automatically in the 14-Day Free Trial as well as Pro DJ & Commercial plans.
 */
export function hasDawBridgeAccess(
  subscription?: import('../types').HostSubscriptionStatus | null,
  userEmail?: string | null
): boolean {
  return hasSundayRecordingAccess(subscription, userEmail);
}

export const PLATFORM_COMPLIANCE = {
  homeWebsite: 'https://showdrive.ca',
  adminEmail: 'admin@showdrive.ca',
  contactEmail: 'contact@showdrive.ca',
  privacyOfficerEmail: 'privacy@showdrive.ca',
  salesEmail: 'sales@showdrive.ca',
  stripeRecipientEmail: 'sales@showdrive.ca',
  publisher: 'ShowDrive',
  jurisdiction: 'Canada (PIPEDA · CASL · Quebec Law 25 · Canadian Copyright Act)',
  currency: 'CAD',
  version: 'ShowDrive v3.5',
  year: 2026,
};
