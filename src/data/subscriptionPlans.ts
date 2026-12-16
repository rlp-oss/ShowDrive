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
    description: 'Instant 24-hour activation. Zero commitment, full access to the unified Dual-Deck DJ & karaoke booth, Beat Grid sync, soundboard, and crowd games.',
    features: [
      'Unified Dual-Deck Booth (DJ, Karaoke, or Both + Game Shows)',
      'Glowing Beat Grid with Auto BPM Sync & Frequency Room Tuning',
      'Built-in YouTube Karaoke & Music Search + Playlist URL Import',
      'Fact-Checked Topic Game Show Engine & Singer Fortune Wheel',
      'Live Karaoke Queue with QR phone signups & key-shift controls',
      '8 live DJ soundpads with synthesizer & mic talkover ducking',
      'Up to 150 simultaneous connected guests & singers',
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
    description: 'Full 7-day access across multiple consecutive nights. Ideal for seasonal retreats, holiday weeks, and pop-up events.',
    features: [
      'Built-in YouTube Karaoke & Music Search + Playlist URL Import',
      'Fact-Checked Topic Game Show Engine across 7 continuous days',
      'Multi-Venue saving & quick switching presets',
      '3-Round Vocal Showcase, Music Bingo & Fortune Wheel',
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
    description: 'Everything you need to host interactive karaoke nights, beat-matched DJ sets, live jam recordings, and trivia games for friends and family.',
    features: [
      'Unified Dual-Deck DJ & Karaoke Console + Full Crowd Game Suite',
      'Glowing Beat Grid, Auto BPM Sync, 5-Stem AI & Auto Room Tuning',
      'Internal Mini-DAW & Multi-Input Jam Recording with Audio/Video FX',
      'Built-in YouTube Karaoke Search, Local Vault Scanner & 8 Sound Pads',
      'Big Venue Stage Display with QR Join Code & Real-Time Singer Queue',
      'Walk-Up Booth Kiosk Station for offline or local Wi-Fi song requests',
      'Unlimited party hours & self-serve cancel/troubleshooter support',
    ],
    stripePriceId: 'price_creator_streamer_monthly',
  },
  {
    id: 'pro_dj',
    name: 'Pro DJ & Karaoke Host',
    category: 'pro',
    tagline: 'The industry-standard powerhouse for mobile DJs & professional KJs',
    price: '$49.99',
    priceNumeric: 49.99,
    period: 'per month',
    badge: 'Most Popular',
    highlight: true,
    targetAudience: 'Professional working DJs, KJ entertainers, mobile entertainment pros',
    description: 'Designed for working entertainment professionals managing weekly residencies, Sunday original recording sessions, live band jams, and independent contractor engineer payouts.',
    features: [
      'Unified Dual-Deck Booth, Glowing Beat Grid & Auto Room Tuning EQ',
      'Contractor Engineer Payouts (Set Your Own Fee + Stripe Express Direct Deposit & T2125 CSV)',
      'Sunday Original Sessions + Copyright Scanner & sales@showdrive.ca Auto-Email',
      'Multi-Input Jam Mini-DAW, Video Studio & Auto-Sync Phone Video Capture',
      '5-Stem Live & AI Stem Isolator + Hardware USB MIDI Controller Mapping',
      'Multi-Output Split-Screen Stage Displays (Dedicated Karaoke + Games TVs)',
      '3-Round Vocal Championship, Music Bingo & 8-Pad Soundboard',
    ],
    stripePriceId: 'price_pro_dj_monthly',
  },
  {
    id: 'business_venue',
    name: 'Commercial Business',
    category: 'business',
    tagline: 'Enterprise commercial license for bars, lounges & live music venues',
    price: '$149.00',
    priceNumeric: 149.0,
    period: 'per month',
    badge: 'Venues & Hospitality',
    targetAudience: 'Bars, breweries, nightclubs, live music rooms, family entertainment centers, restaurants',
    description: 'Turnkey hospitality & venue recording solution. Monetize Sunday Original Sessions and full live band videos with escrow-protected Stripe Connect payouts while running daily shows.',
    features: [
      'Full Commercial Dual-Deck Booth, Auto Room Tuning & Game Show Suite',
      'Contractor Engineer Marketplace: Custom House Engineer Fees, Stripe Express Escrow & T2125 Exports',
      'Paid Sunday Original Sessions & Full Live Band Show Recording Studio (Time Limits + Tiered Pricing)',
      'Multi-Input Audio/Camera Patchbay, Hardware Output Buses & Cloud Link Delivery',
      'Multi-room & multi-screen Stage Displays with Live Happy Hour Specials Ticker',
      'Built-in YouTube Karaoke Search, Staff Logins & Permanent Patron Rosters',
      'Country-specific public performance licensing documentation & support',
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
