/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  RoomState,
  ClientConsoleView,
  User,
  SongStatus,
  TriviaTopic,
  EraTarget,
  SongRequest,
  SingerProfile,
  HostAnnouncement,
  CustomFX,
  SoundPadAssignment,
  VirtualHostConfig,
  WheelPrizeTier,
  CompetitionStatus,
  CompetitionPrize,
  MonthlyPrize,
  Venue,
  VenuePromotion,
  VenueSinger,
  VenueSong,
  HostSubscriptionTier,
  ComplianceModalTab,
  HostSubscriptionStatus,
  BalloonPrize,
  SpeedTrapQuestionType,
  SpeedTrapSong,
  HostWebcamConfig,
  LiveStreamBackdropMode,
  LiveStreamChatSource,
  LiveStreamMasterMode,
  LiveStreamStudioState,
  SoundEffectTrigger,
} from './types';
import { socketClient, TransportStatusSnapshot } from './services/socket';
import { signOutGoogleDrive } from './utils/googleDriveScanner';
import {
  checkStorageHealth,
  getCurrentUserSession,
  logoutSession,
} from './services/storageApi';
import { loadRoomStateSnapshot } from './utils/offlineResilienceDb';
import { Navbar } from './components/Navbar';
import { HostTrackLoadModal, PendingLibraryTrackLoad } from './components/HostTrackLoadModal';
import { TikTokLiveStageCanvas } from './components/TikTokLiveStageCanvas';
import { UniversalGainStageBar } from './components/UniversalGainStageBar';
import { StageDisplay } from './components/StageDisplay';
import { GuestMobileConsole } from './components/GuestMobileConsole';
import { AuthModal } from './components/AuthModal';
import { SingerProfileModal } from './components/SingerProfileModal';
import { VideoFxOverlay } from './components/VideoFxOverlay';
import { LandingPage } from './components/LandingPage';
import { SocialHub } from './components/SocialHub';
import { PromotionsReceiptModal } from './components/PromotionsReceiptModal';
import type { SettingsAdminTab } from './components/SettingsAdminModal';
import { VideoSettingsModal } from './components/VideoSettingsModal';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import {
  OutputFallbackTab,
  StageOutputRole,
  isValidFallbackTab,
  isValidStageOutputRole,
} from './utils/videoOutputRouter';
import { HostSidebarMenu } from './components/HostSidebarMenu';
import { RackPresetId, PRESET_RACKS } from './types/rack';
import { PanelLeftClose, PanelLeftOpen, Clock, Lock, ShieldCheck, Sparkles, Users, Radio, Tv2, Disc3, Zap, Gamepad2, Settings, Wifi, WifiOff, ClipboardCheck } from 'lucide-react';

// Code-split heavy host-only workspaces & admin modals so guests on spotty bar Wi-Fi download a minimal bundle
const HostConsole = lazy(() =>
  import('./components/HostConsole').then((m) => ({ default: m.HostConsole }))
);
const TikTokLiveHostStudio = lazy(() =>
  import('./components/TikTokLiveHostStudio').then((m) => ({ default: m.TikTokLiveHostStudio }))
);
const DjDualDeckStudio = lazy(() =>
  import('./components/DjDualDeckStudio').then((m) => ({ default: m.DjDualDeckStudio }))
);
const GameModeStudio = lazy(() =>
  import('./components/GameModeStudio').then((m) => ({ default: m.GameModeStudio }))
);
const BoothKioskStation = lazy(() =>
  import('./components/BoothKioskStation').then((m) => ({ default: m.BoothKioskStation }))
);
const VenueManagerModal = lazy(() =>
  import('./components/VenueManagerModal').then((m) => ({ default: m.VenueManagerModal }))
);
const AiSystemExpertModal = lazy(() =>
  import('./components/AiSystemExpertModal').then((m) => ({ default: m.AiSystemExpertModal }))
);
const SubscriptionModal = lazy(() =>
  import('./components/SubscriptionModal').then((m) => ({ default: m.SubscriptionModal }))
);
const LicensingGuideModal = lazy(() =>
  import('./components/LicensingGuideModal').then((m) => ({ default: m.LicensingGuideModal }))
);
const ComplianceModal = lazy(() =>
  import('./components/ComplianceModal').then((m) => ({ default: m.ComplianceModal }))
);
const SettingsAdminModal = lazy(() =>
  import('./components/SettingsAdminModal').then((m) => ({ default: m.SettingsAdminModal }))
);
const PreGigChecklistModal = lazy(() =>
  import('./components/PreGigChecklistModal').then((m) => ({ default: m.PreGigChecklistModal }))
);

function WorkspaceLoader({ label }: { label: string }) {
  return (
    <div className="w-full py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
      <div className="w-7 h-7 rounded-full border-2 border-neutral-800 border-t-cyan-400 animate-spin" />
      <span className="text-xs font-medium tracking-wide">Loading {label}…</span>
    </div>
  );
}
import { MUSIC_BINGO_THEMES } from './data/musicBingoCatalog';
import { DEFAULT_SINGER_BINGO_JACKPOT_STATE } from './data/singerBingoJackpotCatalog';
import { TRIVIA_DATABASE } from './data/triviaPacks';
import { INITIAL_SPEED_TRAP_SONGS } from './data/speedTrapSongs';
import { assetCache } from './services/assetCache';
import { useSeoMetadata } from './hooks/useSeoMetadata';
import {
  HOST_SUBSCRIPTION_PLANS,
  isMasterAdminEmail,
  buildMasterAdminSubscription,
} from './data/subscriptionPlans';

function formatPlanTimeRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Expired';
  const totalMinutes = Math.ceil(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days >= 1) return `${days}d ${hours}h left`;
  if (hours >= 1) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

const defaultRoomState: RoomState = {
  roomCode: 'DEFAULT',
  hostName: 'Default Host',
  activeMode: 'mixed',
  currentSong: null,
  songQueue: [],
  triviaState: {
    currentQuestion: TRIVIA_DATABASE[0],
    status: 'idle',
    roundNumber: 1,
    totalRounds: 5,
    startedAt: 0,
    endsAt: 0,
    durationSec: 15,
    answersCount: 0,
    answersDistribution: [0, 0, 0, 0],
  },
  leaderboard: [],
  connectedClientsCount: 1,
  recentReactions: [],
  activeAnnouncement: null,
  singerProfiles: {},
  activeVideoFx: null,
  customFxList: [],
  activePoll: null,
  songWishlist: [],
  socialPosts: [],
  autopilotConfig: {
    enabled: false,
    songsBeforeTrivia: 2,
    songsBeforeAd: 3,
    songsCompletedSinceTrivia: 0,
    songsCompletedSinceAd: 0,
    readyTimeoutSec: 60,
    pauseLimitMinutes: 10,
    backgroundMusicPlaying: false,
    backgroundGenre: 'lounge',
    activePlaylistName: 'Default Playlist',
    sidechainMicActive: false,
    talkoverDuckingActive: false,
    duckingAmountPercent: 80,
    fadeOutDurationSec: 4,
    statusMessage: 'Autopilot idle • Manual DJ control active',
    virtualHost: {
      enabled: false,
      voicePersona: 'hype_mc',
      voiceName: 'Puck',
      speakOnSingerCall: false,
      speakOnSongStart: false,
      speakOnSongEnd: false,
      speakOnTriviaStart: false,
      speakOnAdBreak: false,
      useLyriaStingers: false,
      lastAnnouncementText: 'Welcome to ShowDrive Live.',
    },
  },
  soundPads: [
    { id: 'pad_1', label: 'Air Horn', icon: '🎺', color: 'from-amber-500 to-orange-600', description: 'DJ Reggaeton Drop', soundType: 'synth', synthSoundId: 'airhorn', assignedAt: Date.now() },
    { id: 'pad_2', label: 'Scratch', icon: '💿', color: 'from-fuchsia-600 to-pink-600', description: 'Vinyl Rewind', soundType: 'synth', synthSoundId: 'scratch', assignedAt: Date.now() },
    { id: 'pad_3', label: 'Crowd Roar', icon: '👏', color: 'from-emerald-500 to-teal-600', description: 'Applause Swell', soundType: 'synth', synthSoundId: 'cheer', assignedAt: Date.now() },
    { id: 'pad_4', label: 'Wrong Buzz', icon: '❌', color: 'from-red-600 to-rose-700', description: 'Game Buzzer', soundType: 'synth', synthSoundId: 'buzzer', assignedAt: Date.now() },
    { id: 'pad_5', label: 'Correct Ding', icon: '✨', color: 'from-cyan-500 to-blue-600', description: 'Trivia Point', soundType: 'synth', synthSoundId: 'ding', assignedAt: Date.now() },
    { id: 'pad_6', label: 'Drumroll', icon: '🥁', color: 'from-purple-600 to-indigo-600', description: 'Suspense Build', soundType: 'synth', synthSoundId: 'drumroll', assignedAt: Date.now() },
    { id: 'pad_7', label: 'Fanfare', icon: '🏆', color: 'from-yellow-400 to-amber-600', description: 'Winner Anthem', soundType: 'synth', synthSoundId: 'fanfare', assignedAt: Date.now() },
    { id: 'pad_8', label: 'Urgent Tick', icon: '⏱️', color: 'from-violet-600 to-purple-800', description: 'Countdown Beat', soundType: 'synth', synthSoundId: 'clock', assignedAt: Date.now() },
  ],
  wheelGameState: {
    status: 'idle',
    roundNumber: 1,
    totalRounds: 5,
    currentPrize: {
      tierNumber: 1,
      name: 'Free Signature Shot / Craft Draft Ticket',
      valueEstimate: '$8 Value',
      badge: 'Tier 1 • Opening Spin',
      color: 'from-amber-500 to-yellow-600',
      icon: '🍹',
      description: 'Complimentary craft draft beer or signature house cocktail at the main bar',
    },
    prizeLadder: [
      {
        tierNumber: 1,
        name: 'Free Signature Shot / Craft Draft Ticket',
        valueEstimate: '$8 Value',
        badge: 'Tier 1 • Opening Spin',
        color: 'from-amber-500 to-yellow-600',
        icon: '🍹',
        description: 'Complimentary craft draft beer or signature house cocktail at the main bar',
      },
      {
        tierNumber: 2,
        name: 'Loaded Party Nachos & Priority Queue Pass',
        valueEstimate: '$18 Value',
        badge: 'Tier 2 • Silver Stage',
        color: 'from-slate-400 to-zinc-500',
        icon: '🍟',
        description: 'Fresh kitchen appetizer platter + jump up 1 slot in the active karaoke rotation',
      },
      {
        tierNumber: 3,
        name: 'ShowDrive Official VIP Performer Hoodie',
        valueEstimate: '$35 Value',
        badge: 'Tier 3 • Gold Performer',
        color: 'from-yellow-500 to-amber-600',
        icon: '👕',
        description: 'Limited-edition ShowDrive Live embroidered hoodie & VIP glow lanyard',
      },
      {
        tierNumber: 4,
        name: 'Guest DJ Booth Co-Host Session + $50 Bar Tab',
        valueEstimate: '$60 Value',
        badge: 'Tier 4 • Platinum Star',
        color: 'from-fuchsia-500 to-purple-600',
        icon: '🎛️',
        description: 'Drop custom sound FX from the DJ console + $50 venue food & drink credit',
      },
      {
        tierNumber: 5,
        name: '👑 GRAND FINALE TOP PRIZE: $100 CASH & VIP CHAMPAGNE',
        valueEstimate: '$150+ Top Prize',
        badge: 'Top Prize • Grand Finale',
        color: 'from-amber-400 via-rose-500 to-yellow-300',
        icon: '🏆',
        description: 'The ultimate tonight reward! $100 cold cash payout + chilled bottle of VIP champagne',
      },
    ],
    chosenSpinner: null,
    candidates: [],
    targetSliceIndex: 0,
    winningCandidate: null,
    rotationDegrees: 0,
    spinDurationMs: 7500,
    nightWinners: [],
    lastUpdated: Date.now(),
  },
  monthlyChampionship: {
    currentMonth: 'October 2026',
    endsAt: Date.now() + 1000 * 3600 * 24 * 4,
    rulesSummary: 'Monthly points accumulate from Trivia rapid speed answers, streak combos, and Karaoke Competition rankings. Top 3 overall performers at midnight on the last day of each month receive official venue cash payouts, VIP awards, and permanent entry in the ShowDrive Hall of Fame!',
    sponsorName: 'ShowDrive Arena & Soundstage',
    lastUpdated: Date.now(),
    prizes: [
      {
        rank: 1,
        title: '👑 1st Place Monthly Grand Champion',
        reward: '$250 Cash Payout + 1-Year VIP Lounge Pass + Custom Gold Trophy Plaque',
        valueEstimate: '$450 Total Value',
        badge: 'Hall of Fame Champion',
        color: 'from-amber-400 via-yellow-500 to-amber-600',
        icon: '🏆',
        description: 'Cold cash payment at the DJ booth + permanent engraved plaque in the venue Hall of Fame',
      },
      {
        rank: 2,
        title: '🥈 2nd Place Silver Medalist',
        reward: '$100 Venue Tab Credit + Official ShowDrive Embroidered Merch Pack',
        valueEstimate: '$180 Value',
        badge: 'Silver Headliner',
        color: 'from-slate-300 via-neutral-400 to-zinc-500',
        icon: '🥈',
        description: '$100 food & beverage tab valid any night + custom tournament hoodie',
      },
      {
        rank: 3,
        title: '🥉 3rd Place Bronze Star',
        reward: '$50 Venue Tab Credit + VIP Priority Queue Pass',
        valueEstimate: '$75 Value',
        badge: 'Bronze Performer',
        color: 'from-amber-700 via-amber-800 to-yellow-900',
        icon: '🥉',
        description: '$50 beverage tab + front-of-line skip pass for all karaoke nights next month',
      },
    ],
    monthlyLeaderboard: [],
    pastChampions: [],
  },
  karaokeCompetition: {
    id: 'contest_autumn_2026',
    title: '🎤 ShowDrive Live Vocal Showcase & Championship',
    status: 'idle',
    currentRoundIndex: 0,
    rounds: [
      {
        roundNumber: 1,
        name: 'Round 1: Open Auditions & Crowd Knockouts',
        vocalGenre: 'Pop & Dance Anthems',
        description: 'All 6 contestants perform 90-second showcases in the Pop & Dance genre. Top 4 advance based on 60% Judges + 40% Anonymous Crowd vote.',
        timeLimitSec: 90,
        advanceCount: 4,
        status: 'pending',
      },
      {
        roundNumber: 2,
        name: 'Round 2: Genre Showdown (Semi-Finals)',
        vocalGenre: '80s Rock & Power Ballads',
        description: '4 semi-finalists belt out classic rock power anthems. Top 2 advance to the Head-to-Head Finale.',
        timeLimitSec: 120,
        advanceCount: 2,
        status: 'pending',
      },
      {
        roundNumber: 3,
        name: 'Round 3: Grand Championship Finale',
        vocalGenre: 'R&B / Soul Anthems or Free Choice',
        description: 'Final 2 contestants perform full showstopper tracks. Crowd and Judges determine the Grand Vocal Champion of the night!',
        timeLimitSec: 180,
        advanceCount: 1,
        status: 'pending',
      },
    ],
    availableGenres: [
      'Pop & Dance Anthems',
      '80s Rock & Power Ballads',
      'R&B / Soul Anthems',
      'Country Classics',
      'Hip-Hop / Rap Flow',
      'Broadway & Showtunes',
      'Alternative & Indie Rock',
      'Open / Free Choice',
    ],
    contestants: [],
    currentPerformerId: null,
    judges: [
      { id: 'judge_1', judgeNumber: 1, name: 'Default Judge #1 (Open)', title: 'Head Judge', isAssigned: false },
      { id: 'judge_2', judgeNumber: 2, name: 'Default Judge #2 (Open)', title: 'Pitch & Harmonic Precision', isAssigned: false },
      { id: 'judge_3', judgeNumber: 3, name: 'Default Judge #3 (Open)', title: 'Showmanship & Crowd Energy', isAssigned: false },
      { id: 'judge_4', judgeNumber: 4, name: 'Default Judge #4 (Open)', title: 'Tone & Phrasing Style', isAssigned: false },
      { id: 'judge_5', judgeNumber: 5, name: 'Default Judge #5 (Open)', title: 'Song Choice & Originality', isAssigned: false },
    ],
    scoringWeight: {
      judgePercent: 60,
      crowdPercent: 40,
    },
    prizes: [
      { place: 1, title: '🏆 1st Place Grand Vocal Champion', reward: '$200 Cash Payout + Gold Micro Trophy + 1 Month VIP Queue Pass', valueEstimate: '$320 Value', icon: '🏆', color: 'from-amber-400 to-yellow-600' },
      { place: 2, title: '🥈 2nd Place Silver Vocalist', reward: '$80 Bar Tab + Official ShowDrive Merch Hoodie', valueEstimate: '$140 Value', icon: '🥈', color: 'from-slate-300 to-neutral-400' },
      { place: 3, title: '🥉 3rd Place Bronze Star', reward: '$40 Bar Tab + Free Cocktail Pitcher', valueEstimate: '$65 Value', icon: '🥉', color: 'from-amber-700 to-amber-900' },
      { place: 4, title: '👑 Crowd Favorite Award', reward: '$50 Venue Credit (Determined by Highest Audience Rating)', valueEstimate: '$50 Value', icon: '⭐', color: 'from-cyan-400 to-blue-500' },
    ],
    rules: {
      text: `# 🏆 SHOWDRIVE OFFICIAL VOCAL CHAMPIONSHIP RULES

1. **SCORING STRUCTURE (100-Point Scale):**
   - **60% Official Judges Score (Max 60 pts):** Up to 5 assigned judges evaluate pitch accuracy, vocal tone, stage presence, and song choice (1–10 rubric).
   - **40% Anonymous Crowd Poll (Max 40 pts):** All connected audience members rate 1–10 stars via their mobile consoles in real-time. Identities are strictly anonymous!

2. **TOURNAMENT ROUNDS & ADVANCEMENT:**
   - **Round 1 (Auditions):** Performers sing 90s showcases in the active vocal genre. Top 4 contestants advance.
   - **Round 2 (Semi-Finals):** 4 contestants showdown in genre-specific anthems. Top 2 advance.
   - **Round 3 (Championship Finale):** Head-to-head battle. Crowned winner receives 1st place cash payout!

3. **MONTHLY POINTS BONUS:**
   - Scores from tonight's competition feed directly into your **Monthly Championship Points**!

4. **VENUE CODE OF CONDUCT:**
   - All singers must be on deck when summoned by the DJ Host or Virtual MC. Have fun and bring the energy!`,
      lastGeneratedAt: Date.now(),
      sharedWithEntrants: true,
      version: 1,
    },
    lastUpdated: Date.now(),
  },
  balloonGameState: {
    id: 'balloon_game_active',
    status: 'idle',
    contestantId: null,
    contestantName: '',
    chosenBalloonId: null,
    tradedBalloonId: null,
    tradedBalloonPrize: null,
    currentPointOffer: 0,
    barterCount: 0,
    keepCount: 0,
    tradeCount: 0,
    maxBarters: 3,
    maxKeeps: 3,
    maxTrades: 1,
    finalPrize: null,
    finalPointsWon: null,
    acceptedOffer: false,
    crowdRevealedPrize: null,
    showAnswerKeyToHost: false,
    balloons: [
      { id: 'b_1', number: 1, colorId: 'red', colorName: 'Ruby Red', colorHex: '#EF4444', hexColor: '#EF4444', glowHex: '#EF444488', prizeName: 'Free House Cocktail / Craft Beer Ticket', prizeValueEstimate: '$10 Value', pointEquivalent: 200, points: 200, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_2', number: 2, colorId: 'blue', colorName: 'Electric Blue', colorHex: '#3B82F6', hexColor: '#3B82F6', glowHex: '#3B82F688', prizeName: 'Loaded Kitchen Appetizer Platter', prizeValueEstimate: '$18 Value', pointEquivalent: 350, points: 350, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_3', number: 3, colorId: 'gold', colorName: 'Sunburst Gold', colorHex: '#EAB308', hexColor: '#EAB308', glowHex: '#EAB30888', prizeName: '👑 $100 Venue Bar Tab & VIP Pass', prizeValueEstimate: '$120 Value', pointEquivalent: 2000, points: 2000, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_4', number: 4, colorId: 'green', colorName: 'Emerald Green', colorHex: '#10B981', hexColor: '#10B981', glowHex: '#10B98188', prizeName: 'VIP Priority Song Queue Pass', prizeValueEstimate: '$15 Value', pointEquivalent: 250, points: 250, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_5', number: 5, colorId: 'pink', colorName: 'Hot Pink', colorHex: '#EC4899', hexColor: '#EC4899', glowHex: '#EC489988', prizeName: 'ShowDrive Official Live Performer Hoodie', prizeValueEstimate: '$40 Value', pointEquivalent: 600, points: 600, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_6', number: 6, colorId: 'purple', colorName: 'Royal Purple', colorHex: '#8B5CF6', hexColor: '#8B5CF6', glowHex: '#8B5CF688', prizeName: 'Guest DJ Sound FX Booth Takeover', prizeValueEstimate: '$30 Value', pointEquivalent: 500, points: 500, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_7', number: 7, colorId: 'teal', colorName: 'Cyan Teal', colorHex: '#06B6D4', hexColor: '#06B6D4', glowHex: '#06B6D488', prizeName: '$25 Venue Food & Drink Voucher', prizeValueEstimate: '$25 Value', pointEquivalent: 400, points: 400, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_8', number: 8, colorId: 'orange', colorName: 'Sunset Orange', colorHex: '#F97316', hexColor: '#F97316', glowHex: '#F9731688', prizeName: 'Two Free Shot Glasses & Glow Lanyard', prizeValueEstimate: '$12 Value', pointEquivalent: 150, points: 150, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_9', number: 9, colorId: 'lime', colorName: 'Neon Lime', colorHex: '#84CC16', hexColor: '#84CC16', glowHex: '#84CC1688', prizeName: 'Reserved VIP Table & Champagne Bucket', prizeValueEstimate: '$75 Value', pointEquivalent: 1200, points: 1200, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_10', number: 10, colorId: 'silver', colorName: 'Pearl Silver', colorHex: '#CBD5E1', hexColor: '#CBD5E1', glowHex: '#CBD5E188', prizeName: 'Double Points Multiplier for Entire Month', prizeValueEstimate: '$50 Value', pointEquivalent: 800, points: 800, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_11', number: 11, colorId: 'magenta', colorName: 'Electric Magenta', colorHex: '#D946EF', hexColor: '#D946EF', glowHex: '#D946EF88', prizeName: '$50 Cold Cash DJ Handshake Payout', prizeValueEstimate: '$50 Cash', pointEquivalent: 1500, points: 1500, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
      { id: 'b_12', number: 12, colorId: 'amber', colorName: 'Amber Bronze', colorHex: '#D97706', hexColor: '#D97706', glowHex: '#D9770688', prizeName: 'Mystery Venue Prize Box & Signed Mic', prizeValueEstimate: '$45 Value', pointEquivalent: 700, points: 700, isRevealedToCrowd: false, isPopped: false, isChosen: false, isTraded: false },
    ],
    lastActionMessage: 'Game ready to start! Choose a contestant to select their lucky balloon!',
    actionHistory: [],
    lastUpdated: Date.now(),
  },
  speedTrapState: {
    id: 'speed_trap_active',
    status: 'idle',
    roundNumber: 1,
    totalRounds: 4,
    isFinalRound: false,
    currentSongIndex: 0,
    currentSong: INITIAL_SPEED_TRAP_SONGS[0],
    currentQuestionType: 'song_title',
    currentQuestionOptions: INITIAL_SPEED_TRAP_SONGS[0].songTitleOptions,
    correctAnswer: INITIAL_SPEED_TRAP_SONGS[0].songTitle,
    startedAt: 0,
    endsAt: 0,
    durationSec: 10,
    startingPoints: 5000,
    decayPerSecond: 500,
    submissions: [],
    teams: [],
    playerScores: {},
    songCatalog: INITIAL_SPEED_TRAP_SONGS,
    lastUpdated: Date.now(),
  },
  musicBingoState: {
    id: 'music_bingo_active',
    status: 'idle',
    roundNumber: 1,
    totalRounds: 5,
    currentTheme: MUSIC_BINGO_THEMES[0],
    availableThemes: MUSIC_BINGO_THEMES,
    calledSongs: [],
    currentSong: null,
    extraCardCostPoints: 200,
    cards: {},
    claims: [],
    roundWinners: [],
    lastUpdated: Date.now(),
  },
  singerBingoJackpotState: DEFAULT_SINGER_BINGO_JACKPOT_STATE,
  promotionsReceipts: [],
  hostWebcamConfig: {
    enabled: false,
    sourceType: 'usb_webcam',
    isMirrored: true,
    displayMode: 'pip_corner',
    pipPosition: 'bottom_right',
    pipSize: 'medium',
    opacity: 1.0,
    aspectRatio: '16:9',
    resolution: '720p',
    frameRate: 30,
    isObsDetected: false,
    activeFilter: 'none',
    audioMuted: true,
    broadcastToAudience: true,
    broadcastToGuests: true,
  },
};

export default function App() {
  const [isPopoutMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('popout') === 'true' || params.get('stage') === 'true';
    }
    return false;
  });

  const [popoutOutputConfig] = useState<{
    outputId?: string;
    outputRole: StageOutputRole;
    fallbackTab: OutputFallbackTab;
    outputLabel?: string;
    audioMuted?: boolean;
    showWebcam?: boolean;
    showTicker?: boolean;
  }>(() => {
    if (typeof window === 'undefined') {
      return { outputRole: 'mixed_auto', fallbackTab: 'standby' };
    }
    const params = new URLSearchParams(window.location.search);
    const rawRole = (params.get('outputRole') || '').toLowerCase();
    const outputRole: StageOutputRole = isValidStageOutputRole(rawRole) ? rawRole : 'mixed_auto';
    const rawFallback = (params.get('fallbackTab') || '').toLowerCase();
    const fallbackTab: OutputFallbackTab = isValidFallbackTab(rawFallback) ? rawFallback : 'standby';
    const outputId = params.get('outputId') || undefined;
    const outputLabel = params.get('outputName') || undefined;
    const muteParam = params.get('mute');
    const camParam = params.get('cam');
    const tickerParam = params.get('ticker');
    return {
      outputId,
      outputRole,
      fallbackTab,
      outputLabel,
      audioMuted: muteParam === '0' ? false : muteParam === '1' ? true : undefined,
      showWebcam: camParam === '0' ? false : camParam === '1' ? true : undefined,
      showTicker: tickerParam === '0' ? false : tickerParam === '1' ? true : undefined,
    };
  });

  const [tiktokStageConfig] = useState<{
    backdropOverride?: LiveStreamBackdropMode;
    audioEnabledOverride?: boolean;
  }>(() => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    const bgParam = (params.get('bg') || '').toLowerCase();
    let backdropOverride: LiveStreamBackdropMode | undefined;
    if (bgParam === 'transparent') backdropOverride = 'transparent';
    else if (bgParam === 'chroma-green' || bgParam === 'chroma_green') backdropOverride = 'chroma_green';
    else if (bgParam === 'chroma-blue' || bgParam === 'chroma_blue') backdropOverride = 'chroma_blue';
    else if (bgParam === 'studio' || bgParam === 'studio_dark') backdropOverride = 'studio_dark';

    const audioParam = params.get('audio');
    const audioEnabledOverride =
      audioParam === '1' || audioParam === 'true'
        ? true
        : audioParam === '0' || audioParam === 'false'
          ? false
          : undefined;

    return { backdropOverride, audioEnabledOverride };
  });

  const [pendingLibraryLoad, setPendingLibraryLoad] = useState<PendingLibraryTrackLoad | null>(null);

  const [currentView, setCurrentView] = useState<ClientConsoleView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlView = params.get('view');
      const isPopout = params.get('popout') === 'true' || params.get('stage') === 'true';
      if (urlView === 'tiktok-stage' || window.location.pathname === '/tiktok-stage') {
        return 'tiktok-stage';
      }
      if (urlView === 'stage' || isPopout || window.location.pathname === '/stage') {
        return 'stage';
      }
      if (urlView === 'kiosk' || window.location.pathname === '/kiosk') return 'kiosk';
      if (urlView === 'landing') return 'landing';
      if (urlView === 'guest') return 'guest';
      if (urlView === 'social') return 'social';
      if (urlView === 'host') return 'host';
    }
    return 'landing';
  });

  const [masterStreamMode, setMasterStreamMode] = useState<LiveStreamMasterMode>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_master_mode');
      if (saved === 'livestream' || saved === 'venue' || saved === 'dj' || saved === 'games') return saved;
    } catch {}
    return 'venue';
  });

  const [djFadeDurationMs, setDjFadeDurationMs] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('crowdpilot_dj_fade_ms'));
      if ([2000, 3500, 5000, 6000].includes(saved)) return saved;
    } catch {}
    return 3500;
  });

  const [autoFadeOnDjSwitch, setAutoFadeOnDjSwitch] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_auto_fade_dj');
      if (saved === 'false') return false;
    } catch {}
    return true;
  });

  const [roomState, setRoomState] = useState<RoomState>(defaultRoomState);
  const [settingsModalTab, setSettingsModalTab] = useState<SettingsAdminTab | null>(null);
  const [isVideoSettingsOpen, setIsVideoSettingsOpen] = useState(false);
  const [isPreGigChecklistOpen, setIsPreGigChecklistOpen] = useState(false);
  useSeoMetadata(currentView, roomState.roomCode);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (currentView !== 'tiktok-stage') return;
    const isTransparentBg =
      tiktokStageConfig.backdropOverride === 'transparent' ||
      (!tiktokStageConfig.backdropOverride && roomState.liveStreamStudio?.backdropMode === 'transparent');
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    if (isTransparentBg) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
    }
    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
    };
  }, [currentView, tiktokStageConfig.backdropOverride, roomState.liveStreamStudio?.backdropMode]);
  const [isConnected, setIsConnected] = useState(false);
  const [transportStatus, setTransportStatus] = useState<TransportStatusSnapshot>(() =>
    socketClient.getTransportStatus()
  );
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalRole, setAuthModalRole] = useState<'host' | 'player'>('player');
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [pendingAuthIntent, setPendingAuthIntent] = useState<'free_trial' | 'checkout' | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const openAuthModal = (
    role: 'host' | 'player' | 'guest' = 'player',
    mode: 'login' | 'signup' = 'login',
    intent: 'free_trial' | 'checkout' | null = null
  ) => {
    setAuthModalRole(role === 'host' ? 'host' : 'player');
    setAuthModalMode(mode);
    setPendingAuthIntent(intent);
    setIsAuthModalOpen(true);
  };

  // Singer Profile Modal state
  const [activeSingerProfile, setActiveSingerProfile] = useState<SingerProfile | null>(null);
  const [isSingerModalOpen, setIsSingerModalOpen] = useState(false);

  // Venue Manager & AI Expert Modal state
  const [isVenueModalOpen, setIsVenueModalOpen] = useState(false);
  const [isAiExpertModalOpen, setIsAiExpertModalOpen] = useState(false);
  const [hostConsoleTab, setHostConsoleTab] = useState<string>('karaoke');

  // Host Subscription & Licensing state (hydrated from server for authenticated user)
  const [currentSubscription, setCurrentSubscription] = useState<HostSubscriptionStatus>({
    active: false,
    tier: 'none',
    tierName: 'Free Tier',
    price: '$0',
    billingPeriod: 'free',
    expiresAt: 0,
    startedAt: 0,
    isTrial: false,
    youtubeSearchEnabled: false,
  });
  const [subscriptionLoaded, setSubscriptionLoaded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [checkoutBanner, setCheckoutBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [isLicensingModalOpen, setIsLicensingModalOpen] = useState(false);
  const [isPromotionsModalOpen, setIsPromotionsModalOpen] = useState(false);
  const [complianceModalTab, setComplianceModalTab] = useState<ComplianceModalTab | null>(null);

  // Persistent Host Sidebar & Preset State
  const [isHostSidebarVisible, setIsHostSidebarVisible] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_host_sidebar_visible');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true; // Default visible for instant access
  });

  const handleToggleHostSidebar = () => {
    setIsHostSidebarVisible((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('crowdpilot_host_sidebar_visible', String(next));
      } catch {}
      return next;
    });
  };

  const [activeHostPreset, setActiveHostPreset] = useState<RackPresetId>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_preset');
      if (saved && ['karaoke', 'karaoke_gameshow', 'dj', 'dj_gameshow', 'gameshow', 'custom'].includes(saved)) {
        return saved as RackPresetId;
      }
    } catch {}
    return 'karaoke';
  });

  // Host Console Audio & Game Modal States (connected with sidebar checkboxes)
  const [isAmbientModalOpen, setIsAmbientModalOpen] = useState(false);
  const [isAuditionModalOpen, setIsAuditionModalOpen] = useState(false);
  const [isMidiModalOpen, setIsMidiModalOpen] = useState(false);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [isWishlistModalOpen, setIsWishlistModalOpen] = useState(false);
  const [isMonthlyModalOpen, setIsMonthlyModalOpen] = useState(false);

  // Host trivia answer tracking
  const [hostAnswerIndex, setHostAnswerIndex] = useState<number | undefined>(undefined);
  const [lastQuestionId, setLastQuestionId] = useState<string | null>(null);

  // Guest Player state
  const [guestPlayerId, setGuestPlayerId] = useState<string>(() => {
    const saved = localStorage.getItem('pulsebeat_guest_id');
    if (saved) return saved;
    const generated = 'guest_' + Math.floor(Math.random() * 9000 + 1000);
    localStorage.setItem('pulsebeat_guest_id', generated);
    return generated;
  });

  const [guestUsername, setGuestUsername] = useState<string>(() => {
    const saved = localStorage.getItem('pulsebeat_guest_name');
    if (saved) return saved;
    return `Player #${guestPlayerId.slice(-4)}`;
  });

  // Reset answer when question changes
  if (roomState.triviaState.currentQuestion && roomState.triviaState.currentQuestion.id !== lastQuestionId) {
    setLastQuestionId(roomState.triviaState.currentQuestion.id);
    setHostAnswerIndex(undefined);
  }

  const currentUserRef = useRef<User | null>(null);
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Warm IndexedDB client asset cache & check backend storage engine health
  useEffect(() => {
    assetCache.warmClientAssetCache().catch(() => {});
    void checkStorageHealth();
  }, []);

  // Durable session restoration via backend JWT (/api/auth/me backed by Canner PostgreSQL / local store)
  useEffect(() => {
    let cancelled = false;

    const applyRestoredUser = (user: User) => {
      if (cancelled || isLoggingOutRef.current) return;
      currentUserRef.current = user;
      setCurrentUser(user);
      setGuestUsername(user.username);
      setGuestPlayerId(user.id);
      if (isMasterAdminEmail(user.email)) {
        setCurrentSubscription(buildMasterAdminSubscription(user.email));
        setSubscriptionLoaded(true);
      }
    };

    void getCurrentUserSession()
      .then((session) => {
        if (session?.user) {
          applyRestoredUser(session.user);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch Authenticated Host Subscription Status & Verify Stripe Checkout Return
  useEffect(() => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    const authHeaders: Record<string, string> =
      token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {};

    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');

    const cleanupCheckoutParams = () => {
      params.delete('checkout');
      params.delete('session_id');
      const nextQs = params.toString();
      const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    };

    if (checkoutState === 'success' && sessionId && authHeaders.Authorization) {
      fetch('/api/stripe/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ sessionId }),
      })
        .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
        .then(({ ok, body }) => {
          cleanupCheckoutParams();
          if (ok && body.subscription) {
            setCurrentSubscription(body.subscription);
            setSubscriptionLoaded(true);
            setCheckoutBanner({
              type: 'success',
              text: body.message || 'Stripe payment confirmed! Built-in YouTube Search is now unlocked.',
            });
          } else {
            setSubscriptionLoaded(true);
            setCheckoutBanner({
              type: 'error',
              text: body.error || 'Could not confirm Stripe checkout session yet. Refresh in a few seconds.',
            });
          }
        })
        .catch(() => {
          setSubscriptionLoaded(true);
          cleanupCheckoutParams();
        });
      return;
    }

    if (checkoutState === 'cancelled') {
      cleanupCheckoutParams();
      setCheckoutBanner({
        type: 'info',
        text: 'Stripe checkout was cancelled. No charge was made.',
      });
    }

    if (isMasterAdminEmail(currentUser?.email)) {
      setCurrentSubscription(buildMasterAdminSubscription(currentUser?.email));
      setSubscriptionLoaded(true);
      return;
    }

    fetch('/api/stripe/status', { headers: authHeaders })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.subscription) {
          setCurrentSubscription(data.subscription);
        }
      })
      .catch(() => {})
      .finally(() => {
        setSubscriptionLoaded(true);
      });
  }, [currentUser]);

  // Live plan duration clock: refreshes remaining time every 15s and locks Host Deck when expired
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const isMasterAdmin = isMasterAdminEmail(currentUser?.email);
  const remainingPlanMs =
    currentSubscription.active && currentSubscription.expiresAt > nowMs
      ? currentSubscription.expiresAt - nowMs
      : 0;
  const isAssignedShowHost = Boolean(
    currentUser?.hostPermissions?.isAssignedShowHost && currentUser.hostPermissions.canRunShow
  );
  const hasActiveHostPlan =
    isMasterAdmin ||
    isAssignedShowHost ||
    Boolean(
      currentSubscription.active &&
        currentSubscription.tier !== 'none' &&
        currentSubscription.expiresAt > nowMs
    );
  const isHostPlanExpired =
    !isMasterAdmin &&
    !isAssignedShowHost &&
    Boolean(
      currentSubscription.tier !== 'none' &&
        currentSubscription.expiresAt > 0 &&
        currentSubscription.expiresAt <= nowMs
    );

  useEffect(() => {
    if (!isHostPlanExpired || !currentUser) return;
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') return;
    fetch('/api/stripe/status', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.subscription) {
          setCurrentSubscription(data.subscription);
        }
      })
      .catch(() => {});
  }, [isHostPlanExpired, currentUser]);

  const handleActivatePass = async (tier: HostSubscriptionTier, isTrial?: boolean) => {
    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const endpoint = tier === 'free_trial' ? '/api/subscriptions/start-free-trial' : '/api/stripe/activate-pass';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ tier, isTrial }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.subscription) {
          setCurrentSubscription(data.subscription);
        }
      }
    } catch (err) {
      console.warn('Failed to activate host pass:', err);
    }
  };

  const handleApplyRetentionDiscount = (months: number = 3, discountPercent: number = 50) => {
    const discountedPrice = currentSubscription.tier === 'business_venue' ? '$74.50' : '$24.99';
    const now = Date.now();
    const durationMs = 1000 * 3600 * 24 * 30 * months;
    setCurrentSubscription((prev) => ({
      ...prev,
      active: true,
      price: discountedPrice,
      billingPeriod: `per month for ${months} months`,
      expiresAt: now + durationMs,
      discountApplied: true,
      discountPercent,
      discountMonthsRemaining: months,
      discountExpiresAt: now + durationMs,
      originalPrice: prev.price,
    }));
  };

  const handleClaimFreeMonth = (months: number, newExpiry?: number) => {
    const extensionMs = months * 1000 * 3600 * 24 * 30;
    setCurrentSubscription((prev) => {
      const now = Date.now();
      const base = prev.active && prev.expiresAt > now ? prev.expiresAt : now;
      const targetExpiry = newExpiry || (base + extensionMs);
      return {
        ...prev,
        active: true,
        tier: prev.tier === 'none' ? 'pro_dj' : prev.tier,
        tierName: prev.tier === 'none' ? 'Pro DJ (Referral Free Month)' : `${prev.tierName} (+${months} Free Month${months > 1 ? 's' : ''})`,
        price: '$0.00 (Referral Credit)',
        expiresAt: targetExpiry,
        freeMonthsClaimed: (prev.freeMonthsClaimed || 0) + months,
      };
    });
  };

  const handleUnsubscribe = (reasons: string[], feedback: string) => {
    setCurrentSubscription((prev) => ({
      ...prev,
      active: false,
      tier: 'none',
      tierName: 'Unsubscribed / Free Tier',
      price: '$0.00',
      cancelledAt: Date.now(),
      cancellationReason: reasons.join('; '),
    }));
  };

  const [hostQrActivationToken, setHostQrActivationToken] = useState<string | null>(null);

  // Check for Magic QR claim parameter: ?claim=CP-XXXX, referral code: ?ref=CODE, or Host QR Pass: ?hostActivate=TOKEN
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const hostActivate = urlParams.get('hostActivate');
    if (hostActivate && hostActivate.trim().length >= 16) {
      setHostQrActivationToken(hostActivate.trim());
      setAuthModalRole('host');
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      urlParams.delete('hostActivate');
      const nextQs = urlParams.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`);
    }
    const refCode = urlParams.get('ref');
    if (refCode) {
      localStorage.setItem('crowdpilot_referral_code', refCode.trim().toUpperCase());
    }
    const claimCode = urlParams.get('claim');
    if (claimCode) {
      fetch('/api/singers/claim-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: claimCode.trim().toUpperCase(),
          userId: guestPlayerId,
          guestName: guestUsername,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.profile) {
            localStorage.setItem('crowdpilot_linked_singer_code', data.profile.activationCode || claimCode.trim().toUpperCase());
            localStorage.setItem('pulsebeat_guest_name', data.profile.username);
            setGuestUsername(data.profile.username);
            setCurrentView('guest');
          }
        })
        .catch(console.error);
    }
  }, [guestPlayerId, guestUsername]);

  const handleSaveSingerProfiles = (updatedProfiles: Record<string, SingerProfile>) => {
    socketClient.send({
      type: 'MIGRATE_SINGER_PROFILES',
      payload: {
        records: Object.values(updatedProfiles).flatMap((p) =>
          p.performances.map((perf) => ({
            singerName: p.username,
            songTitle: perf.songTitle,
            artist: perf.artist,
            keyShift: perf.keyShift,
            location: perf.location || p.location,
            date: perf.performedAt,
          }))
        ),
        softwarePreset: 'compuhost',
        fallbackVenue: roomState.activeVenue?.name || 'Main Venue',
      },
    });
  };

  // Connect to WebSocket and subscribe to updates
  useEffect(() => {
    socketClient.syncLocalRoomState(roomState);
  }, [roomState]);

  useEffect(() => {
    // Hydrate cached offline RoomState snapshot immediately on boot so zero-WiFi launches retain queue & venue state
    void loadRoomStateSnapshot().then((snap) => {
      if (snap && !socketClient.isConnected) {
        setRoomState(snap);
      }
    });
  }, []);

  useEffect(() => {
    socketClient.connect('PULSE');

    const unsubscribeState = socketClient.onState((updatedState) => {
      setRoomState(updatedState);
      setIsConnected(socketClient.isConnected);

      if (updatedState.soundPads && updatedState.soundPads.length > 0) {
        assetCache.saveSoundPadMetadata(updatedState.soundPads).catch(() => {});
      }

      // Keep active singer profile in sync if open
      if (activeSingerProfile && updatedState.singerProfiles[activeSingerProfile.id]) {
        setActiveSingerProfile(updatedState.singerProfiles[activeSingerProfile.id]);
      }
    });

    const unsubscribeTransport = socketClient.onTransportStatus((status) => {
      setTransportStatus(status);
      setIsConnected(status.isConnected);
    });

    const activeId = currentUser?.id || guestPlayerId;
    const activeName = currentUser?.username || guestUsername;
    const activeRole = currentUser?.role || (currentView === 'host' ? 'host' : 'player');

    socketClient.send({
      type: 'JOIN_ROOM',
      payload: {
        roomCode: 'PULSE',
        playerId: activeId,
        username: activeName,
        role: activeRole,
      },
    });

    return () => {
      unsubscribeState();
      unsubscribeTransport();
    };
  }, [currentUser, guestPlayerId, guestUsername, currentView, activeSingerProfile]);

  const activateAccountFreeTrial = async (token: string, user: User) => {
    if (!token || token === 'demo_guest_token') {
      openAuthModal('host', 'signup', 'free_trial');
      return;
    }
    try {
      const res = await fetch('/api/subscriptions/start-free-trial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (res.ok && data.subscription) {
        if (data.user) {
          setCurrentUser(data.user);
        }
        setCurrentSubscription(data.subscription);
        setSubscriptionLoaded(true);
        setIsSubscriptionModalOpen(false);
        setCurrentView('host');
        setCheckoutBanner({
          type: 'success',
          text:
            data.message ||
            `Your 14-day free trial is now active on ${user.email}! Full Host Console unlocked — no credit card required.`,
        });
        return;
      }

      // If account already claimed trial or already has a paid plan, refresh status & inform cleanly
      const statusRes = await fetch('/api/stripe/status', {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);
      const statusData = statusRes && statusRes.ok ? await statusRes.json() : null;
      if (statusData?.subscription) {
        setCurrentSubscription(statusData.subscription);
        setSubscriptionLoaded(true);
      }

      setCurrentView('host');
      if (res.status === 409) {
        setCheckoutBanner({
          type: 'info',
          text:
            data.error ||
            'Your account has already used its 14-day free trial. You can still claim 50% off your first paid month on any monthly Host plan.',
        });
        if (!statusData?.isPaidActive) {
          setIsSubscriptionModalOpen(true);
        }
      } else if (res.status === 400) {
        setCheckoutBanner({
          type: 'success',
          text: data.error || 'Your Host plan is already active!',
        });
      } else {
        setCheckoutBanner({
          type: 'error',
          text: data.error || 'Could not start your 14-day free trial right now. Please try again from Host Plans.',
        });
      }
    } catch {
      setCheckoutBanner({
        type: 'error',
        text: 'Unable to reach the server to activate your 14-day free trial. Please try again.',
      });
    }
  };

  const handleStartHostTrialFlow = (mode: 'login' | 'signup' = 'signup') => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!currentUser || !token || token === 'demo_guest_token') {
      setIsSubscriptionModalOpen(false);
      openAuthModal('host', mode, 'free_trial');
      return;
    }
    if (hasActiveHostPlan) {
      setCurrentView('host');
      return;
    }
    if (currentSubscription.trialEverClaimed) {
      setIsSubscriptionModalOpen(true);
      return;
    }
    void activateAccountFreeTrial(token, currentUser);
  };

  const handleStartHostCheckoutFlow = (mode: 'login' | 'signup' = 'signup') => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!currentUser || !token || token === 'demo_guest_token') {
      setIsSubscriptionModalOpen(false);
      openAuthModal('host', mode, 'checkout');
      return;
    }
    setIsSubscriptionModalOpen(true);
  };

  const handleRequestHostAuthFromBilling = (
    mode: 'signup' | 'login',
    intent: 'free_trial' | 'checkout'
  ) => {
    setIsSubscriptionModalOpen(false);
    openAuthModal('host', mode, intent);
  };

  const handleAuthSuccess = (
    user: User,
    token: string,
    targetView?: 'host' | 'guest',
    selectedVenueName?: string
  ) => {
    const activeIntent = pendingAuthIntent;
    setPendingAuthIntent(null);
    setCurrentUser(user);
    setGuestUsername(user.username);
    setGuestPlayerId(user.id);
    setHostQrActivationToken(null);
    const isMaster = isMasterAdminEmail(user.email);
    const isAssigned = Boolean(user.hostPermissions?.isAssignedShowHost && user.hostPermissions.canRunShow);
    if (isMaster) {
      setCurrentSubscription(buildMasterAdminSubscription(user.email));
      setSubscriptionLoaded(true);
      setIsSubscriptionModalOpen(false);
    }
    const preferredVenueName = selectedVenueName || user.hostPermissions?.assignedVenue;
    if (preferredVenueName && roomState.venuesList && roomState.venuesList.length > 0) {
      const matchedVenue = roomState.venuesList.find(
        (v) => v.name.toLowerCase() === preferredVenueName.toLowerCase()
      );
      if (matchedVenue) {
        socketClient.send({ type: 'SELECT_VENUE', payload: { venueId: matchedVenue.id } });
      }
    }
    setIsAuthModalOpen(false);

    const authToken = token || localStorage.getItem('pulsebeat_token') || '';
    if (activeIntent === 'free_trial') {
      setCurrentView('host');
      if (!isMaster && !isAssigned) {
        void activateAccountFreeTrial(authToken, user);
      }
      return;
    }

    if (activeIntent === 'checkout') {
      setCurrentView('host');
      if (!isMaster && !isAssigned) {
        setIsSubscriptionModalOpen(true);
      }
      return;
    }

    if (targetView === 'guest') {
      setCurrentView('guest');
    } else if (targetView === 'host') {
      setCurrentView('host');
    } else if (user.role === 'host') {
      setCurrentView('host');
    } else {
      setCurrentView('guest');
    }
  };

  const handleLogout = async () => {
    isLoggingOutRef.current = true;
    localStorage.removeItem('pulsebeat_token');
    localStorage.removeItem('crowdpilot_auth_provider');
    currentUserRef.current = null;
    setPendingAuthIntent(null);
    setCurrentUser(null);
    setCurrentSubscription({
      active: false,
      tier: 'none',
      tierName: 'Free Tier',
      price: '$0',
      billingPeriod: 'free',
      expiresAt: 0,
      startedAt: 0,
      isTrial: false,
      youtubeSearchEnabled: false,
    });
    setCurrentView('landing');
    try {
      await Promise.allSettled([logoutSession(), signOutGoogleDrive()]);
    } finally {
      isLoggingOutRef.current = false;
    }
  };

  const handleSetGuestUsername = (name: string) => {
    setGuestUsername(name);
    localStorage.setItem('pulsebeat_guest_name', name);
    socketClient.send({
      type: 'JOIN_ROOM',
      payload: {
        roomCode: 'PULSE',
        playerId: currentUser?.id || guestPlayerId,
        username: name,
        role: 'player',
      },
    });
  };

  // --- SINGER PROFILE & BADGES ---
  const handleViewSingerProfile = (singerId: string, singerName: string) => {
    socketClient.send({
      type: 'RECORD_PROFILE_VISIT',
      payload: {
        singerId,
        visitorId: currentUser?.id || guestPlayerId,
      },
    });

    const profile = roomState.singerProfiles[singerId] || {
      id: singerId,
      username: singerName,
      visitsCount: 1,
      followersCount: 0,
      followers: [],
      avatarColor: 'from-fuchsia-600 to-amber-500',
      performances: [],
      badges: [
        { id: 'first_mic', name: 'First Mic', icon: '🎤', tier: 'bronze', description: 'Performed your first karaoke track' },
      ],
    };

    setActiveSingerProfile(profile);
    setIsSingerModalOpen(true);
  };

  const handleToggleFollowSinger = (singerId: string) => {
    socketClient.send({
      type: 'TOGGLE_FOLLOW_SINGER',
      payload: {
        singerId,
        followerId: currentUser?.id || guestPlayerId,
      },
    });
  };

  // --- HOST BROADCAST ANNOUNCEMENTS ---
  const handleSetAnnouncement = (text: string, category: HostAnnouncement['category']) => {
    socketClient.send({
      type: 'SET_ANNOUNCEMENT',
      payload: { text, category },
    });
  };

  const handleClearAnnouncement = () => {
    socketClient.send({
      type: 'CLEAR_ANNOUNCEMENT',
      payload: {},
    });
  };

  // --- CUSTOM FX & MP4 VIDEO DROPS ---
  const handleTriggerCustomFx = (fx: CustomFX) => {
    if (fx.type === 'video') {
      setRoomState((prev) => ({ ...prev, activeVideoFx: fx }));
    }
    socketClient.send({
      type: 'TRIGGER_CUSTOM_FX',
      payload: { fx },
    });
  };

  const handleDismissVideoFx = () => {
    setRoomState((prev) => ({ ...prev, activeVideoFx: null }));
    socketClient.send({
      type: 'DISMISS_VIDEO_FX',
      payload: {},
    });
  };

  const handleAddCustomFx = (fx: CustomFX) => {
    setRoomState((prev) => ({
      ...prev,
      customFxList: [...prev.customFxList, fx],
    }));
    socketClient.send({
      type: 'ADD_CUSTOM_FX',
      payload: { fx },
    });
  };

  const handleDeleteCustomFx = (fxId: string) => {
    setRoomState((prev) => ({
      ...prev,
      customFxList: prev.customFxList.filter((f) => f.id !== fxId),
    }));
    socketClient.send({
      type: 'DELETE_CUSTOM_FX',
      payload: { fxId },
    });
  };

  // --- REAL-TIME AUDIENCE POLL DISPATCHERS ---
  const handleStartPoll = (question: string, options: string[]) => {
    socketClient.send({
      type: 'START_POLL',
      payload: { question, options },
    });
  };

  const handleClosePoll = () => {
    socketClient.send({
      type: 'CLOSE_POLL',
      payload: {},
    });
  };

  const handleClearPoll = () => {
    socketClient.send({
      type: 'CLEAR_POLL',
      payload: {},
    });
  };

  const handleVotePoll = (optionIndex: number) => {
    socketClient.send({
      type: 'VOTE_POLL',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        optionIndex,
      },
    });
  };

  // --- SONG WISHLIST DISPATCHERS ---
  const handleWishlistSubmit = (item: {
    songTitle: string;
    artist: string;
    preferredFormat: 'karaoke' | 'music' | 'any';
    notes?: string;
  }) => {
    socketClient.send({
      type: 'SUBMIT_WISHLIST_REQUEST',
      payload: {
        ...item,
        requestedBy: currentUser?.username || guestUsername,
        requestedById: currentUser?.id || guestPlayerId,
        userRole: (currentUser?.role as any) || 'player',
      },
    });
  };

  const handleWishlistUpvote = (wishlistId: string) => {
    socketClient.send({
      type: 'UPVOTE_WISHLIST',
      payload: {
        wishlistId,
        playerId: currentUser?.id || guestPlayerId,
      },
    });
  };

  const handleTriggerAiWishlistSearch = (wishlistId: string) => {
    socketClient.send({
      type: 'TRIGGER_AI_WISHLIST_SEARCH',
      payload: { wishlistId },
    });
  };

  const handleAcquireWishlistTrack = (wishlistId: string) => {
    socketClient.send({
      type: 'ACQUIRE_WISHLIST_TRACK',
      payload: { wishlistId },
    });
  };

  // --- SOCIAL DISPATCHERS ---
  const handleSocialPost = (post: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    authorRole: 'dj_host' | 'karaoke_performer' | 'fan';
    authorAvatarColor: string;
    content: string;
    type: 'shoutout' | 'set_announcement' | 'performance_clip' | 'song_request_hype';
    songTag?: string;
  }) => {
    socketClient.send({
      type: 'SUBMIT_SOCIAL_POST',
      payload: post,
    });
  };

  const handleLikeSocialPost = (postId: string) => {
    socketClient.send({
      type: 'LIKE_SOCIAL_POST',
      payload: {
        postId,
        userId: currentUser?.id || guestPlayerId,
      },
    });
  };

  // --- AUTOPILOT ENGINE DISPATCHERS ---
  const handleSetAutopilotConfig = (config: Partial<RoomState['autopilotConfig']>) => {
    socketClient.send({
      type: 'SET_AUTOPILOT_CONFIG',
      payload: config,
    });
  };

  const handleSingerConfirmReady = (songId: string) => {
    socketClient.send({
      type: 'SINGER_CONFIRM_READY',
      payload: { songId, playerId: currentUser?.id || guestPlayerId },
    });
  };

  const handleResumePausedSong = (songId: string) => {
    socketClient.send({
      type: 'RESUME_PAUSED_SONG',
      payload: { songId },
    });
  };

  const handleSkipCallingSinger = (songId: string) => {
    socketClient.send({
      type: 'SKIP_CALLING_SINGER',
      payload: { songId },
    });
  };

  const handleSetMicTalkover = (active: boolean) => {
    socketClient.send({
      type: 'SET_MIC_TALKOVER',
      payload: { active },
    });
  };

  const handleAssignSoundPad = (padId: string, assignment: Partial<SoundPadAssignment>) => {
    socketClient.send({
      type: 'ASSIGN_SOUND_PAD',
      payload: { padId, assignment },
    });
  };

  const handleResetSoundPads = () => {
    socketClient.send({
      type: 'RESET_SOUND_PADS',
      payload: {},
    });
  };

  const handleUpdateVirtualHostConfig = (config: Partial<VirtualHostConfig>) => {
    socketClient.send({
      type: 'SET_VIRTUAL_HOST_CONFIG',
      payload: config,
    });
  };

  const handleTriggerVirtualHostCue = (cueType: string, customText?: string) => {
    socketClient.send({
      type: 'TRIGGER_VIRTUAL_HOST_CUE',
      payload: { cueType, customText },
    });
  };

  const handleStartWheelGame = (roundNumber?: number, isFinalRound?: boolean) => {
    const cleanRound = typeof roundNumber === 'number' ? roundNumber : undefined;
    const cleanFinal = typeof isFinalRound === 'boolean' ? isFinalRound : undefined;
    socketClient.send({
      type: 'START_WHEEL_GAME',
      payload: { roundNumber: cleanRound, isFinalRound: cleanFinal },
    });
  };

  const handleChooseWheelSpinner = (singerId?: string) => {
    socketClient.send({
      type: 'CHOOSE_WHEEL_SPINNER',
      payload: { singerId },
    });
  };

  const handleSpinWheel = (initiatedBy: string) => {
    socketClient.send({
      type: 'SPIN_WHEEL',
      payload: { initiatedBy },
    });
  };

  const handleResetWheelGame = (resetNightWinners?: boolean) => {
    socketClient.send({
      type: 'RESET_WHEEL_GAME',
      payload: { resetNightWinners },
    });
  };

  const handleUpdateWheelPrizes = (prizeLadder: WheelPrizeTier[]) => {
    socketClient.send({
      type: 'UPDATE_WHEEL_PRIZES',
      payload: { prizeLadder },
    });
  };

  // --- 12 VIRTUAL BALLOONS GAME HANDLERS ---
  const handleStartBalloonGame = (contestantId?: string, contestantName?: string) => {
    socketClient.send({
      type: 'START_BALLOON_GAME',
      payload: { contestantId, contestantName },
    });
  };

  const handleSelectBalloonContestant = (contestantId: string, contestantName: string) => {
    socketClient.send({
      type: 'SELECT_BALLOON_CONTESTANT',
      payload: { contestantId, contestantName },
    });
  };

  const handleChooseBalloon = (balloonId: string) => {
    socketClient.send({
      type: 'CHOOSE_BALLOON',
      payload: { balloonId },
    });
  };

  const handleOfferBalloonBarter = (points: number) => {
    socketClient.send({
      type: 'OFFER_BALLOON_BARTER',
      payload: { points },
    });
  };

  const handleAcceptBalloonBarter = () => {
    socketClient.send({
      type: 'ACCEPT_BALLOON_BARTER',
      payload: {},
    });
  };

  const handleKeepBalloon = () => {
    socketClient.send({
      type: 'KEEP_BALLOON',
      payload: {},
    });
  };

  const handleTradeBalloon = (newBalloonId: string) => {
    socketClient.send({
      type: 'TRADE_BALLOON',
      payload: { newBalloonId },
    });
  };

  const handleRevealFinalBalloon = () => {
    socketClient.send({
      type: 'REVEAL_FINAL_BALLOON',
      payload: {},
    });
  };

  const handleUpdateBalloonPrizes = (prizes: BalloonPrize[]) => {
    socketClient.send({
      type: 'UPDATE_BALLOON_PRIZES',
      payload: { prizes },
    });
  };

  const handleResetBalloonGame = () => {
    socketClient.send({
      type: 'RESET_BALLOON_GAME',
      payload: {},
    });
  };

  // --- SPEED TRAP GAME ENGINE DISPATCHERS ---
  const handleStartSpeedTrapRound = (roundNumber?: number, isFinalRound?: boolean, songId?: string) => {
    socketClient.send({
      type: 'START_SPEED_TRAP_ROUND',
      payload: { roundNumber, isFinalRound, songId },
    });
  };

  const handleStartSpeedTrapQuestion = (questionType: SpeedTrapQuestionType) => {
    socketClient.send({
      type: 'START_SPEED_TRAP_QUESTION',
      payload: { questionType },
    });
  };

  const handleSubmitSpeedTrapAnswer = (
    questionType: SpeedTrapQuestionType,
    selectedOption: string | number,
    timeElapsedMs: number
  ) => {
    socketClient.send({
      type: 'SUBMIT_SPEED_TRAP_ANSWER',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        username: currentUser?.username || guestUsername,
        questionType,
        selectedOption,
        timeElapsedMs,
      },
    });
  };

  const handleRevealSpeedTrapAnswer = () => {
    socketClient.send({
      type: 'REVEAL_SPEED_TRAP_ANSWER',
      payload: {},
    });
  };

  const handleNextSpeedTrapQuestion = () => {
    socketClient.send({
      type: 'NEXT_SPEED_TRAP_QUESTION',
      payload: {},
    });
  };

  const handleAdvanceSpeedTrapRound = (nextRoundNumber?: number, isFinalRound?: boolean) => {
    socketClient.send({
      type: 'ADVANCE_SPEED_TRAP_ROUND',
      payload: { nextRoundNumber, isFinalRound },
    });
  };

  const handleResetSpeedTrapGame = () => {
    socketClient.send({
      type: 'RESET_SPEED_TRAP_GAME',
      payload: {},
    });
  };

  const handleCreateSpeedTrapTeam = (teamName: string, tableNumber?: string) => {
    socketClient.send({
      type: 'CREATE_SPEED_TRAP_TEAM',
      payload: {
        creatorId: currentUser?.id || guestPlayerId,
        creatorName: currentUser?.username || guestUsername,
        username: currentUser?.username || guestUsername,
        teamName,
        tableNumber,
      },
    });
  };

  const handleJoinSpeedTrapTeam = (teamId: string) => {
    socketClient.send({
      type: 'JOIN_SPEED_TRAP_TEAM',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        username: currentUser?.username || guestUsername,
        teamId,
      },
    });
  };

  const handleLeaveSpeedTrapTeam = (teamId: string) => {
    socketClient.send({
      type: 'LEAVE_SPEED_TRAP_TEAM',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        teamId,
      },
    });
  };

  const handleAddSpeedTrapSong = (song: SpeedTrapSong) => {
    socketClient.send({
      type: 'ADD_SPEED_TRAP_SONG',
      payload: { song },
    });
  };

  // --- MUSIC BINGO & PROMOTIONS ACTIONS ---
  const handleStartBingoRound = (roundNumber?: number, themeId?: string) => {
    socketClient.send({
      type: 'START_BINGO_ROUND',
      payload: { roundNumber, themeId },
    });
  };

  const handleCallBingoSong = (songId: string, letter?: 'B' | 'I' | 'N' | 'G' | 'O') => {
    socketClient.send({
      type: 'CALL_BINGO_SONG',
      payload: { songId, letter },
    });
  };

  const handleGenerateBingoCard = (isExtraCard?: boolean) => {
    socketClient.send({
      type: 'GENERATE_BINGO_CARD',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        playerUsername: currentUser?.username || guestUsername,
        isExtraCard,
      },
    });
  };

  const handleDaubBingoCell = (cardId: string, cellId: string) => {
    socketClient.send({
      type: 'DAUB_BINGO_CELL',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        cardId,
        cellId,
      },
    });
  };

  const handleClaimBingo = (cardId: string) => {
    socketClient.send({
      type: 'CLAIM_BINGO',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        playerUsername: currentUser?.username || guestUsername,
        cardId,
      },
    });
  };

  const handleVerifyBingo = (claimId: string, approved: boolean, pointsAwarded?: number) => {
    socketClient.send({
      type: 'VERIFY_BINGO',
      payload: { claimId, approved, pointsAwarded },
    });
  };

  const handleAdvanceBingoRound = (nextThemeId?: string) => {
    socketClient.send({
      type: 'ADVANCE_BINGO_ROUND',
      payload: { nextThemeId },
    });
  };

  const handleResetBingoGame = () => {
    socketClient.send({
      type: 'RESET_BINGO_GAME',
      payload: {},
    });
  };

  const handleClaimMonthlyBonus = () => {
    socketClient.send({
      type: 'CLAIM_MONTHLY_BONUS_POINTS',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        username: currentUser?.username || guestUsername,
      },
    });
  };

  const handleRedeemDeal = (dealId: string, tableNumber?: string) => {
    socketClient.send({
      type: 'REDEEM_VENUE_POINTS_DEAL',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        username: currentUser?.username || guestUsername,
        dealId,
        tableNumber,
      },
    });
  };

  const handleMarkReceiptRedeemed = (receiptId: string) => {
    socketClient.send({
      type: 'MARK_RECEIPT_REDEEMED',
      payload: { receiptId },
    });
  };

  const handleClearReceipts = () => {
    socketClient.send({
      type: 'CLEAR_NIGHT_PROMOTIONS_RECEIPTS',
      payload: {},
    });
  };

  const handleQuickDjLogin = () => {
    openAuthModal('host', 'login');
  };

  const handleGuestEnter = (nickname: string) => {
    handleSetGuestUsername(nickname);
    setCurrentView('guest');
  };

  // --- ROOM ACTION DISPATCHERS ---
  const handleUpdateSongStatus = (songId: string, status: SongStatus) => {
    socketClient.send({
      type: 'UPDATE_SONG_STATUS',
      payload: { songId, status },
    });
  };

  const handleRemoveSong = (songId: string) => {
    socketClient.send({
      type: 'REMOVE_SONG',
      payload: { songId },
    });
  };

  const handleUpvoteSong = (songId: string) => {
    socketClient.send({
      type: 'UPVOTE_SONG',
      payload: {
        songId,
        playerId: currentUser?.id || guestPlayerId,
      },
    });
  };

  const handleSubmitSong = (
    song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>
  ) => {
    socketClient.send({
      type: 'SUBMIT_SONG',
      payload: {
        ...song,
        singerId: song.singerId || currentUser?.id || guestPlayerId,
      },
    });
  };

  const handleLoadToDeck = (payload: {
    songId?: string;
    song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => {
    socketClient.send({
      type: 'LOAD_TO_DECK',
      payload: payload.song
        ? {
            ...payload,
            song: {
              ...payload.song,
              singerId: payload.song.singerId || currentUser?.id || guestPlayerId,
            },
          }
        : payload,
    });
  };

  const handleReorderQueue = (songId: string, direction: 'up' | 'down') => {
    socketClient.send({
      type: 'REORDER_QUEUE',
      payload: { songId, direction },
    });
  };

  const handleStartTriviaQuestion = (topic?: TriviaTopic, era?: EraTarget, questionId?: string) => {
    const cleanTopic = typeof topic === 'string' ? topic : undefined;
    const cleanEra = typeof era === 'string' ? era : undefined;
    const cleanQuestionId = typeof questionId === 'string' ? questionId : undefined;
    setHostAnswerIndex(undefined);
    socketClient.send({
      type: 'START_TRIVIA',
      payload: { topic: cleanTopic, era: cleanEra, questionId: cleanQuestionId },
    });
  };

  const handleRevealTriviaAnswer = () => {
    socketClient.send({
      type: 'REVEAL_ANSWER',
      payload: {},
    });
  };

  const handleNextTriviaRound = () => {
    setHostAnswerIndex(undefined);
    socketClient.send({
      type: 'NEXT_ROUND',
      payload: {},
    });
  };

  const handleResetTrivia = () => {
    setHostAnswerIndex(undefined);
    socketClient.send({
      type: 'RESET_TRIVIA',
      payload: {},
    });
  };

  const handleSetMode = (mode: RoomState['activeMode']) => {
    socketClient.send({
      type: 'SET_MODE',
      payload: { mode },
    });
  };

  const handleSelectHostPreset = (presetId: RackPresetId) => {
    setActiveHostPreset(presetId);
    try {
      localStorage.setItem('crowdpilot_rack_preset', presetId);
    } catch {}

    if (presetId === 'karaoke') {
      handleSetMode('karaoke');
      setHostConsoleTab('karaoke');
    } else if (presetId === 'karaoke_gameshow') {
      handleSetMode('mixed');
      setHostConsoleTab('karaoke');
    } else if (presetId === 'dj') {
      handleSetMode('mixed');
      setHostConsoleTab('dj_mixer');
    } else if (presetId === 'dj_gameshow') {
      handleSetMode('speed_trap');
      setHostConsoleTab('dj_mixer');
    } else if (presetId === 'gameshow') {
      handleSetMode('trivia');
      setHostConsoleTab('trivia');
    }
  };

  // --- KARAOKE COMPETITION & MONTHLY PRIZES DISPATCHERS ---
  const handleSubmitCrowdRating = (contestantId: string, rating: number) => {
    socketClient.send({
      type: 'SUBMIT_CROWD_RATING',
      payload: {
        contestantId,
        rating,
        voterId: currentUser?.id || guestPlayerId,
      },
    });
  };

  const handleSubmitJudgeScore = (
    contestantId: string,
    judgeId: string,
    pitch: number,
    tone: number,
    stagePresence: number,
    songChoice: number,
    comments?: string
  ) => {
    socketClient.send({
      type: 'SUBMIT_JUDGE_SCORE',
      payload: {
        contestantId,
        judgeId,
        pitch,
        tone,
        stagePresence,
        songChoice,
        comments,
      },
    });
  };

  const handleAssignCompetitionJudge = (
    judgeNumber: number,
    userId?: string,
    username?: string,
    title?: string
  ) => {
    socketClient.send({
      type: 'ASSIGN_COMPETITION_JUDGE',
      payload: { judgeNumber, userId, username, title },
    });
  };

  const handleSetCompetitionPerformer = (contestantId: string | null) => {
    socketClient.send({
      type: 'SET_COMPETITION_PERFORMER',
      payload: { contestantId },
    });
  };

  const handleUpdateCompetitionStatus = (status: CompetitionStatus) => {
    socketClient.send({
      type: 'UPDATE_COMPETITION_STATUS',
      payload: { status },
    });
  };

  const handleAdvanceCompetitionRound = (roundIndex: number, advancedContestantIds: string[]) => {
    socketClient.send({
      type: 'ADVANCE_COMPETITION_ROUND',
      payload: { roundIndex, advancedContestantIds },
    });
  };

  const handleUpdateCompetitionPrizes = (prizes: CompetitionPrize[]) => {
    socketClient.send({
      type: 'UPDATE_COMPETITION_PRIZES',
      payload: { prizes },
    });
  };

  const handleUpdateCompetitionRules = (text: string, shareWithEntrants?: boolean) => {
    socketClient.send({
      type: 'UPDATE_COMPETITION_RULES',
      payload: { text, shareWithEntrants },
    });
  };

  const handleGenerateCompetitionRules = (style?: 'tournament' | 'lounge' | 'battle') => {
    socketClient.send({
      type: 'GENERATE_COMPETITION_RULES',
      payload: { style },
    });
  };

  const handleAddCompetitionContestant = (
    singerId: string,
    singerName: string,
    songTitle: string,
    artist: string,
    vocalGenre: string
  ) => {
    socketClient.send({
      type: 'ADD_COMPETITION_CONTESTANT',
      payload: { singerId, singerName, songTitle, artist, vocalGenre },
    });
  };

  const handleUpdateMonthlyPrizes = (prizes: MonthlyPrize[]) => {
    socketClient.send({
      type: 'UPDATE_MONTHLY_PRIZES',
      payload: { prizes },
    });
  };

  const handleResetMonthlySeason = () => {
    socketClient.send({
      type: 'RESET_MONTHLY_SEASON',
      payload: {},
    });
  };

  const handleSelectTriviaAnswer = (optionIndex: number, timeElapsedMs: number) => {
    if (!roomState.triviaState.currentQuestion) return;
    setHostAnswerIndex(optionIndex);
    socketClient.send({
      type: 'SUBMIT_ANSWER',
      payload: {
        playerId: currentUser?.id || guestPlayerId,
        username: currentUser?.username || guestUsername,
        questionId: roomState.triviaState.currentQuestion.id,
        optionIndex,
        timeElapsedMs,
      },
    });
  };

  const handleSendReaction = (emoji: string) => {
    socketClient.send({
      type: 'SEND_REACTION',
      payload: {
        emoji,
        sender: currentUser?.username || guestUsername,
      },
    });
  };

  // --- Multi-Venue Action Handlers ---
  const handleSelectVenue = (venueId: string) => {
    socketClient.send({
      type: 'SELECT_VENUE',
      payload: { venueId },
    });
  };

  const handleCreateVenue = (venueData: { name: string; code: string; address: string; city: string; themeColor: Venue['themeColor'] }) => {
    socketClient.send({
      type: 'CREATE_VENUE',
      payload: venueData,
    });
  };

  const handleUpdateVenue = (venueId: string, updates: Partial<Venue>) => {
    socketClient.send({
      type: 'UPDATE_VENUE',
      payload: { venueId, updates },
    });
  };

  const handleDeleteVenue = (venueId: string) => {
    socketClient.send({
      type: 'DELETE_VENUE',
      payload: { venueId },
    });
  };

  const handleAddVenuePromotion = (venueId: string, promo: Omit<VenuePromotion, 'id' | 'createdAt'>) => {
    socketClient.send({
      type: 'ADD_VENUE_PROMOTION',
      payload: { venueId, promotion: promo },
    });
  };

  const handleToggleVenuePromotion = (venueId: string, promoId: string, active: boolean) => {
    socketClient.send({
      type: 'TOGGLE_VENUE_PROMOTION',
      payload: { venueId, promotionId: promoId, active },
    });
  };

  const handleDeleteVenuePromotion = (venueId: string, promoId: string) => {
    socketClient.send({
      type: 'DELETE_VENUE_PROMOTION',
      payload: { venueId, promotionId: promoId },
    });
  };

  const handleAddVenueSong = (venueId: string, song: Omit<VenueSong, 'id'>) => {
    socketClient.send({
      type: 'ADD_VENUE_CATALOG_SONG',
      payload: { venueId, song },
    });
  };

  const handleRemoveVenueSong = (venueId: string, songId: string) => {
    socketClient.send({
      type: 'REMOVE_VENUE_CATALOG_SONG',
      payload: { venueId, songId },
    });
  };

  const handleAddVenueSinger = (venueId: string, singer: Omit<VenueSinger, 'id' | 'lastVisit'>) => {
    socketClient.send({
      type: 'ADD_VENUE_SINGER',
      payload: { venueId, singer },
    });
  };

  const handleUpdateHostWebcamConfig = (config: Partial<HostWebcamConfig>) => {
    socketClient.send({
      type: 'UPDATE_HOST_WEBCAM',
      payload: config,
    });
  };

  const handleAddSongToSingerProfile = (singerId: string, song: { songTitle: string; artist: string; keyShift?: number; genre?: string; location?: string }) => {
    socketClient.send({
      type: 'ADD_SONG_TO_SINGER_PROFILE',
      payload: { singerId, song },
    });
  };

  const handleRemoveSongFromSingerProfile = (singerId: string, performanceId: string) => {
    socketClient.send({
      type: 'REMOVE_SONG_FROM_SINGER_PROFILE',
      payload: { singerId, performanceId },
    });
  };

  const handleChangeDjFadeDurationMs = (ms: number) => {
    setDjFadeDurationMs(ms);
    try {
      localStorage.setItem('crowdpilot_dj_fade_ms', String(ms));
    } catch {}
  };

  const handleToggleAutoFadeOnDjSwitch = () => {
    setAutoFadeOnDjSwitch((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('crowdpilot_auto_fade_dj', String(next));
      } catch {}
      return next;
    });
  };

  const triggerEmergencyFadeToDj = (durationOverrideMs?: number) => {
    const durationMs = durationOverrideMs || djFadeDurationMs || 3500;
    // 1. Smoothly fade out active Karaoke audio & pause singer cleanly
    window.dispatchEvent(new CustomEvent('crowdpilot:karaoke-fade-out', { detail: { durationMs } }));
    // 2. Switch workspace to DJ Mode (Double Deck)
    setMasterStreamMode('dj');
    try {
      localStorage.setItem('crowdpilot_master_mode', 'dj');
    } catch {}
    socketClient.send({
      type: 'UPDATE_LIVE_STREAM_STUDIO',
      payload: { masterMode: 'dj' },
    });
    // 3. Smoothly fade in DJ playlist from its last saved cue position
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('crowdpilot:dj-emergency-fade-in', { detail: { durationMs } }));
    }, 60);
  };

  const handleSetMasterStreamMode = (mode: LiveStreamMasterMode) => {
    // If switching to DJ Mode while a karaoke song is actively playing and Auto-Fade is enabled,
    // smoothly fade out Karaoke and fade in the DJ playlist from its last saved cue position!
    if (
      mode === 'dj' &&
      masterStreamMode !== 'dj' &&
      autoFadeOnDjSwitch &&
      roomState.currentSong?.status === 'playing'
    ) {
      triggerEmergencyFadeToDj(djFadeDurationMs);
      return;
    }

    setMasterStreamMode(mode);
    try {
      localStorage.setItem('crowdpilot_master_mode', mode);
    } catch {}
    socketClient.send({
      type: 'UPDATE_LIVE_STREAM_STUDIO',
      payload: { masterMode: mode },
    });
  };

  const handleUpdateLiveStreamStudio = (patch: Partial<LiveStreamStudioState>) => {
    if (patch.masterMode) {
      setMasterStreamMode(patch.masterMode);
      try {
        localStorage.setItem('crowdpilot_master_mode', patch.masterMode);
      } catch {}
    }
    socketClient.send({
      type: 'UPDATE_LIVE_STREAM_STUDIO',
      payload: patch,
    });
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (token && token !== 'demo_guest_token') {
      fetch('/api/livestream/studio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      }).catch(() => {});
    }
  };

  const handleIncrementStreamGiftGoal = (delta: number, reset?: boolean) => {
    socketClient.send({
      type: 'INCREMENT_STREAM_GIFT_GOAL',
      payload: { delta, reset },
    });
  };

  const handleTriggerStreamShoutout = (payload: {
    viewerName: string;
    message: string;
    badge?: string;
    durationSec?: number;
  }) => {
    socketClient.send({
      type: 'TRIGGER_STREAM_SHOUTOUT',
      payload,
    });
  };

  const handleClearStreamShoutout = () => {
    socketClient.send({
      type: 'CLEAR_STREAM_SHOUTOUT',
      payload: {},
    });
  };

  const handleSendStreamChat = (payload: {
    senderName: string;
    senderHandle?: string;
    text: string;
    source?: LiveStreamChatSource;
    badge?: string;
  }) => {
    socketClient.send({
      type: 'SEND_STREAM_CHAT',
      payload: {
        id: 'chat_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36),
        ...payload,
      },
    });
  };

  const handleAcknowledgeStreamChat = (
    messageId: string,
    options?: { acknowledged?: boolean; pin?: boolean; triggerShoutout?: boolean }
  ) => {
    socketClient.send({
      type: 'ACKNOWLEDGE_STREAM_CHAT',
      payload: {
        messageId,
        ...options,
      },
    });
  };

  const handleDeleteStreamChat = (messageId: string) => {
    socketClient.send({
      type: 'DELETE_STREAM_CHAT',
      payload: { messageId },
    });
  };

  const handleClearStreamChat = () => {
    socketClient.send({
      type: 'CLEAR_STREAM_CHAT',
      payload: {},
    });
  };

  const handleTriggerSound = (sound: SoundEffectTrigger['name']) => {
    socketClient.send({
      type: 'TRIGGER_SOUND',
      payload: { sound },
    });
  };

  const handleUpdateVdjStage = (patch: Partial<NonNullable<RoomState['vdjStageState']>>) => {
    socketClient.send({
      type: 'UPDATE_VDJ_STAGE',
      payload: patch,
    });
  };

  // Allow hardware MIDI Emergency Fade & VDJ Toggle buttons to work even from Venue Karaoke mode
  useEffect(() => {
    const onMidiEmergencyFade = () => {
      triggerEmergencyFadeToDj(djFadeDurationMs);
    };
    const onMidiVdjToggle = () => {
      if (masterStreamMode !== 'dj') {
        handleSetMasterStreamMode('dj');
      }
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('crowdpilot:dj-toggle-vdj'));
      }, 80);
    };
    window.addEventListener('crowdpilot:midi-emergency-fade-dj', onMidiEmergencyFade);
    window.addEventListener('crowdpilot:midi-vdj-toggle', onMidiVdjToggle);
    return () => {
      window.removeEventListener('crowdpilot:midi-emergency-fade-dj', onMidiEmergencyFade);
      window.removeEventListener('crowdpilot:midi-vdj-toggle', onMidiVdjToggle);
    };
  });

  // Live Booth Keyboard Shortcuts (active in Host view when not typing in an input)
  useEffect(() => {
    if (currentView !== 'host') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape' && isPreGigChecklistOpen) {
        event.preventDefault();
        setIsPreGigChecklistOpen(false);
        return;
      }

      if (isEditable || event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
        event.preventDefault();
        setIsPreGigChecklistOpen((prev) => !prev);
      } else if (event.key === 'f' || event.key === 'F') {
        if (masterStreamMode !== 'dj' && roomState.currentSong) {
          event.preventDefault();
          triggerEmergencyFadeToDj(djFadeDurationMs);
        }
      } else if (event.key === 't' || event.key === 'T') {
        event.preventDefault();
        handleSetMicTalkover(!roomState.autopilotConfig?.talkoverDuckingActive);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const canAccessLiveStreamingMode =
    isMasterAdmin ||
    Boolean(
      hasActiveHostPlan &&
        (currentSubscription.accessLimits?.liveStreamingMode ??
          ['free_trial', 'creator_streamer', 'pro_dj', 'business_venue'].includes(currentSubscription.tier))
    );

  if (currentView === 'tiktok-stage') {
    const isTransparentBg =
      tiktokStageConfig.backdropOverride === 'transparent' ||
      (!tiktokStageConfig.backdropOverride && roomState.liveStreamStudio?.backdropMode === 'transparent');
    return (
      <div
        className={`w-screen h-screen overflow-hidden flex items-center justify-center ${
          isTransparentBg ? 'bg-transparent' : 'bg-black'
        }`}
      >
        <div className="h-full max-h-screen aspect-[9/16] w-auto max-w-full">
          <TikTokLiveStageCanvas
            roomState={roomState}
            isCleanOutput={true}
            showSafeZoneGuides={false}
            backdropOverride={tiktokStageConfig.backdropOverride}
            audioEnabledOverride={tiktokStageConfig.audioEnabledOverride}
          />
        </div>
      </div>
    );
  }

  if (currentView === 'kiosk') {
    const isStandaloneKiosk =
      typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).get('view') === 'kiosk' ||
        window.location.pathname === '/kiosk');
    return (
      <WorkspaceErrorBoundary moduleName="Booth Kiosk Station">
        <Suspense fallback={<WorkspaceLoader label="Booth Kiosk Station" />}>
          <BoothKioskStation
            roomState={roomState}
            isStandaloneWindow={isStandaloneKiosk}
            onExitKiosk={() => setCurrentView('host')}
          />
        </Suspense>
      </WorkspaceErrorBoundary>
    );
  }

  if (isPopoutMode) {
    const isVideoOverlayAllowed =
      popoutOutputConfig.outputRole === 'mixed_auto' ||
      popoutOutputConfig.outputRole === 'karaoke_video';
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans p-4">
        <WorkspaceErrorBoundary moduleName="Stage Display Output">
          <StageDisplay
            roomState={roomState}
            isPopoutWindow={true}
            outputId={popoutOutputConfig.outputId}
            outputRole={popoutOutputConfig.outputRole}
            outputFallbackTab={popoutOutputConfig.fallbackTab}
            outputLabel={popoutOutputConfig.outputLabel}
            outputAudioMuted={popoutOutputConfig.audioMuted}
            outputShowWebcam={popoutOutputConfig.showWebcam}
            outputShowTicker={popoutOutputConfig.showTicker}
          />
        </WorkspaceErrorBoundary>
        {isVideoOverlayAllowed && (
          <VideoFxOverlay
            fx={roomState.activeVideoFx}
            onDismiss={handleDismissVideoFx}
            isHost={false}
          />
        )}
      </div>
    );
  }

  if (currentView === 'landing') {
    return (
      <>
        <LandingPage
          onSelectView={setCurrentView}
          currentUser={currentUser}
          currentSubscription={currentSubscription}
          onOpenAuthModal={(role, mode) => openAuthModal(role || 'player', mode || 'login')}
          onAuthSuccess={handleAuthSuccess}
          onLogout={handleLogout}
          onGuestEnter={handleGuestEnter}
          onQuickDjLogin={handleQuickDjLogin}
          onOpenAiExpert={() => setIsAiExpertModalOpen(true)}
          onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
          onStartHostTrialAuth={handleStartHostTrialFlow}
          onStartHostCheckoutAuth={handleStartHostCheckoutFlow}
          onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
          onOpenComplianceModal={(tab) => setComplianceModalTab(tab || 'terms')}
        />
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => {
            setIsAuthModalOpen(false);
            setHostQrActivationToken(null);
            setPendingAuthIntent(null);
          }}
          onAuthSuccess={handleAuthSuccess}
          initialRole={authModalRole}
          initialMode={authModalMode}
          initialHostQrToken={hostQrActivationToken}
          authIntent={pendingAuthIntent}
          venuesList={roomState.venuesList || []}
        />
        <Suspense fallback={null}>
          {isSubscriptionModalOpen && (
            <SubscriptionModal
              isOpen={isSubscriptionModalOpen}
              onClose={() => setIsSubscriptionModalOpen(false)}
              currentSubscription={currentSubscription}
              currentUser={currentUser}
              onActivatePass={handleActivatePass}
              onSubscriptionUpdated={(sub) => setCurrentSubscription(sub)}
              onRequestHostAuth={handleRequestHostAuthFromBilling}
              onOpenLicensingGuide={() => {
                setIsSubscriptionModalOpen(false);
                setIsLicensingModalOpen(true);
              }}
            />
          )}
          {isLicensingModalOpen && (
            <LicensingGuideModal
              isOpen={isLicensingModalOpen}
              onClose={() => setIsLicensingModalOpen(false)}
            />
          )}
          {complianceModalTab !== null && (
            <ComplianceModal
              isOpen={complianceModalTab !== null}
              onClose={() => setComplianceModalTab(null)}
              initialTab={complianceModalTab || 'terms'}
              currentUser={currentUser}
              onUserUpdated={(updated) => setCurrentUser(updated)}
              onAccountDeleted={handleLogout}
            />
          )}
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-neutral-950 text-neutral-100">
      {/* Top Navigation */}
      <Navbar
        currentView={currentView}
        onChangeView={setCurrentView}
        isConnected={isConnected}
        currentUser={currentUser}
        activeVenue={roomState.activeVenue}
        currentSubscription={currentSubscription}
        isHostSidebarVisible={isHostSidebarVisible}
        onToggleHostSidebar={handleToggleHostSidebar}
        onOpenAuthModal={() => openAuthModal(currentView === 'host' ? 'host' : 'player', 'login')}
        onLogout={handleLogout}
        onOpenVenueManager={() => setIsVenueModalOpen(true)}
        onOpenSettings={(tab) => setSettingsModalTab(tab || 'profile')}
        onOpenAiExpert={() => setIsAiExpertModalOpen(true)}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
        onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
        onNavigateToHostTab={(tab) => {
          setCurrentView('host');
          setHostConsoleTab(tab);
        }}
        onQueueSong={(song) => {
          setPendingLibraryLoad({
            librarySource: 'Global Search',
            defaultAction: 'queue',
            song: {
              singerName: song.singerName || '',
              songTitle: song.songTitle,
              artist: song.artist || 'Karaoke Vault',
              keyShift: 0,
              genre: song.genre || 'Karaoke',
              era: song.era || '2000s',
              notes: song.notes || 'Loaded via Site-Wide Search',
            },
          });
          setCurrentView('host');
        }}
      />

      {/* Main Multi-Console Body */}
      <main className={`flex-1 w-full py-4 transition-all duration-200 ${
        currentView === 'host'
          ? 'max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-6'
          : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
      }`}>
        {checkoutBanner && (
          <div
            className={`mb-4 px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              checkoutBanner.type === 'success'
                ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                : checkoutBanner.type === 'error'
                  ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                  : 'bg-neutral-900 border-neutral-700 text-neutral-200'
            }`}
          >
            <span>{checkoutBanner.text}</span>
            <button
              type="button"
              onClick={() => setCheckoutBanner(null)}
              className="text-neutral-400 hover:text-white underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {currentView === 'host' && (
          <div className="w-full space-y-3">
            {hasActiveHostPlan ? (
              <>
                {/* HOST WORKSPACE BAR: PLAN STATUS & MASTER LIVE STREAMING MODE SWITCH */}
                <div
                  className={`px-4 py-2.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                    remainingPlanMs < 1000 * 3600 * 2
                      ? 'bg-amber-950/50 border-amber-500/40 text-amber-200'
                      : 'bg-neutral-900/90 border-neutral-800 text-neutral-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-black text-white whitespace-nowrap shrink-0">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      {currentSubscription.tierName}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-cyan-300 whitespace-nowrap shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatPlanTimeRemaining(remainingPlanMs)}
                    </span>
                    {currentSubscription.accessLimits && (
                      <span className="text-[11px] text-neutral-400 hidden xl:inline truncate">
                        · {currentSubscription.accessLimits.maxGuests ? `${currentSubscription.accessLimits.maxGuests} guests` : 'Unlimited guests'} ·{' '}
                        {currentSubscription.accessLimits.maxVenues ? `${currentSubscription.accessLimits.maxVenues} venue${currentSubscription.accessLimits.maxVenues > 1 ? 's' : ''}` : 'Unlimited venues'}
                      </span>
                    )}
                  </div>

                  {/* 4-WAY MASTER MODE SWITCH: LIVE KARAOKE VENUE | DJ MODE | GAME MODE | LIVE STREAM */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Master Workspace Mode Switch"
                      className="inline-flex flex-wrap items-center p-1 rounded-xl bg-neutral-950 border border-neutral-800 gap-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSetMasterStreamMode('venue')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                          masterStreamMode === 'venue'
                            ? 'bg-cyan-600 text-white shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Tv2 className="w-3.5 h-3.5" />
                        <span>Live Karaoke Venue</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetMasterStreamMode('dj')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                          masterStreamMode === 'dj'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Disc3 className="w-3.5 h-3.5" />
                        <span>DJ Mode (Double Deck)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetMasterStreamMode('games')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                          masterStreamMode === 'games'
                            ? 'bg-amber-500 text-neutral-950 font-black shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Gamepad2 className="w-3.5 h-3.5" />
                        <span>Game Mode (All Games)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetMasterStreamMode('livestream')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                          masterStreamMode === 'livestream'
                            ? 'bg-fuchsia-600 text-white shadow-sm'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Live Stream (9:16)</span>
                        {!canAccessLiveStreamingMode && (
                          <Lock className="w-3 h-3 text-amber-300" />
                        )}
                      </button>
                    </div>

                    {/* Emergency Karaoke -> DJ Smooth Auto-Fade Button */}
                    {masterStreamMode !== 'dj' && roomState.currentSong && (
                      <button
                        type="button"
                        onClick={() => triggerEmergencyFadeToDj(djFadeDurationMs)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-[11px] font-black flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                        title={`Fade out active karaoke song over ${(djFadeDurationMs / 1000).toFixed(1)}s and smoothly fade in DJ playlist from last saved cue`}
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Emergency Fade → DJ</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleToggleAutoFadeOnDjSwitch}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                        autoFadeOnDjSwitch
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                      title="Automatically crossfade Karaoke out and DJ playlist in when switching to DJ Mode during a song"
                    >
                      Auto-Fade: {autoFadeOnDjSwitch ? 'ON' : 'OFF'}
                    </button>

                    <UniversalGainStageBar />

                    <button
                      type="button"
                      onClick={() => setSettingsModalTab('offline')}
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                        transportStatus.isConnected
                          ? 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700 hover:text-white'
                          : 'bg-amber-500/15 border-amber-500/50 text-amber-200 hover:bg-amber-500/20'
                      }`}
                      title="Open Offline & Venue Network Resilience Settings"
                    >
                      {transportStatus.isConnected ? (
                        <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>
                        {transportStatus.mode === 'local_lan'
                          ? 'LAN Booth'
                          : transportStatus.mode === 'http_fallback'
                            ? 'HTTP Sync'
                            : transportStatus.isConnected
                              ? 'Offline Ready'
                              : transportStatus.simulateOffline
                                ? 'Dry-Run Offline'
                                : 'Offline Mode'}
                        {transportStatus.pendingOutboxCount > 0
                          ? ` (${transportStatus.pendingOutboxCount} queued)`
                          : ''}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsPreGigChecklistOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-cyan-500/40 text-neutral-300 hover:text-white text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                      title="60-Second Pre-Gig Booth Checklist & Live Keyboard Shortcuts (?)"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Gig Prep</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettingsModalTab('admin')}
                      className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                      title="Open Settings & Local Admin Console"
                    >
                      <Settings className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Admin &amp; Settings</span>
                    </button>
                  </div>
                </div>

                {/* KEEP-ALIVE WORKSPACES: All 4 modes remain mounted via CSS hidden so every screen preserves 100% of its local state across switches */}
                <div className={masterStreamMode === 'livestream' ? 'block' : 'hidden'}>
                  <WorkspaceErrorBoundary moduleName="Live Stream Studio">
                    <Suspense fallback={<WorkspaceLoader label="Live Stream Studio" />}>
                      <TikTokLiveHostStudio
                        roomState={roomState}
                        currentUser={currentUser}
                        currentSubscription={currentSubscription}
                        onUpdateStudio={handleUpdateLiveStreamStudio}
                        onIncrementGiftGoal={handleIncrementStreamGiftGoal}
                        onTriggerShoutout={handleTriggerStreamShoutout}
                        onClearShoutout={handleClearStreamShoutout}
                        onSubmitSong={handleSubmitSong}
                        onLoadToDeck={handleLoadToDeck}
                        onUpdateSongStatus={handleUpdateSongStatus}
                        onReorderQueue={handleReorderQueue}
                        onRemoveSong={handleRemoveSong}
                        onSetMicTalkover={handleSetMicTalkover}
                        onTriggerSound={handleTriggerSound}
                        onStartPoll={handleStartPoll}
                        onClosePoll={handleClosePoll}
                        onClearPoll={handleClearPoll}
                        onStartWheelGame={handleStartWheelGame}
                        onSpinWheel={handleSpinWheel}
                        onResetWheelGame={handleResetWheelGame}
                        onStartTriviaQuestion={handleStartTriviaQuestion}
                        onRevealTriviaAnswer={handleRevealTriviaAnswer}
                        onNextTriviaRound={handleNextTriviaRound}
                        onResetTrivia={handleResetTrivia}
                        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
                        onSendStreamChat={handleSendStreamChat}
                        onAcknowledgeStreamChat={handleAcknowledgeStreamChat}
                        onDeleteStreamChat={handleDeleteStreamChat}
                        onClearStreamChat={handleClearStreamChat}
                        onRequestLibraryTrackLoad={setPendingLibraryLoad}
                      />
                    </Suspense>
                  </WorkspaceErrorBoundary>
                </div>

                <div className={masterStreamMode === 'dj' ? 'block' : 'hidden'}>
                  <WorkspaceErrorBoundary moduleName="DJ Dual-Deck Studio">
                    <Suspense fallback={<WorkspaceLoader label="DJ Dual-Deck Studio" />}>
                      <DjDualDeckStudio
                        isActive={masterStreamMode === 'dj'}
                        roomState={roomState}
                        fadeDurationMs={djFadeDurationMs}
                        onChangeFadeDurationMs={handleChangeDjFadeDurationMs}
                        onSwitchMode={handleSetMasterStreamMode}
                        onTriggerSound={handleTriggerSound}
                        onSetMicTalkover={handleSetMicTalkover}
                        onUpdateVdjStage={handleUpdateVdjStage}
                        onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
                        onTriggerEmergencyFadeToDj={() => triggerEmergencyFadeToDj(djFadeDurationMs)}
                        onRequestLibraryTrackLoad={setPendingLibraryLoad}
                      />
                    </Suspense>
                  </WorkspaceErrorBoundary>
                </div>

                <div className={masterStreamMode === 'games' ? 'block' : 'hidden'}>
                  <WorkspaceErrorBoundary moduleName="Game Mode Studio">
                    <Suspense fallback={<WorkspaceLoader label="Game Mode Studio" />}>
                      <GameModeStudio
                        roomState={roomState}
                        currentUser={currentUser}
                        songQueue={roomState.songQueue}
                        currentSong={roomState.currentSong}
                        leaderboard={roomState.leaderboard}
                        triviaState={roomState.triviaState}
                        hostAnswerIndex={hostAnswerIndex}
                        activePoll={roomState.activePoll}
                        karaokeCompetition={roomState.karaokeCompetition}
                        onSetMode={handleSetMode}
                        onSwitchMasterMode={handleSetMasterStreamMode}
                        onTriggerSound={handleTriggerSound}
                        onSetMicTalkover={handleSetMicTalkover}
                        onSetAnnouncement={handleSetAnnouncement}
                        onClearAnnouncement={handleClearAnnouncement}
                        onOpenVenueManager={() => setIsVenueModalOpen(true)}
                        onOpenMonthlyPrizes={() => setIsMonthlyModalOpen(true)}
                        onOpenPromotionsModal={() => setIsPromotionsModalOpen(true)}
                        onStartTriviaQuestion={handleStartTriviaQuestion}
                        onRevealTriviaAnswer={handleRevealTriviaAnswer}
                        onNextTriviaRound={handleNextTriviaRound}
                        onResetTrivia={handleResetTrivia}
                        onSelectTriviaAnswer={handleSelectTriviaAnswer}
                        onStartBalloonGame={handleStartBalloonGame}
                        onSelectBalloonContestant={handleSelectBalloonContestant}
                        onChooseBalloon={handleChooseBalloon}
                        onOfferBalloonBarter={handleOfferBalloonBarter}
                        onAcceptBalloonBarter={handleAcceptBalloonBarter}
                        onKeepBalloon={handleKeepBalloon}
                        onTradeBalloon={handleTradeBalloon}
                        onRevealFinalBalloon={handleRevealFinalBalloon}
                        onUpdateBalloonPrizes={handleUpdateBalloonPrizes}
                        onResetBalloonGame={handleResetBalloonGame}
                        onStartSpeedTrapRound={handleStartSpeedTrapRound}
                        onStartSpeedTrapQuestion={handleStartSpeedTrapQuestion}
                        onRevealSpeedTrapAnswer={handleRevealSpeedTrapAnswer}
                        onNextSpeedTrapQuestion={handleNextSpeedTrapQuestion}
                        onAdvanceSpeedTrapRound={handleAdvanceSpeedTrapRound}
                        onResetSpeedTrapGame={handleResetSpeedTrapGame}
                        onAddSpeedTrapSong={handleAddSpeedTrapSong}
                        onStartWheelGame={handleStartWheelGame}
                        onChooseWheelSpinner={handleChooseWheelSpinner}
                        onSpinWheel={handleSpinWheel}
                        onResetWheelGame={handleResetWheelGame}
                        onUpdateWheelPrizes={handleUpdateWheelPrizes}
                        onSetCompetitionPerformer={handleSetCompetitionPerformer}
                        onUpdateCompetitionStatus={handleUpdateCompetitionStatus}
                        onAssignCompetitionJudge={handleAssignCompetitionJudge}
                        onAdvanceCompetitionRound={handleAdvanceCompetitionRound}
                        onUpdateCompetitionPrizes={handleUpdateCompetitionPrizes}
                        onUpdateCompetitionRules={handleUpdateCompetitionRules}
                        onGenerateCompetitionRules={handleGenerateCompetitionRules}
                        onAddCompetitionContestant={handleAddCompetitionContestant}
                        onStartPoll={handleStartPoll}
                        onClosePoll={handleClosePoll}
                        onClearPoll={handleClearPoll}
                      />
                    </Suspense>
                  </WorkspaceErrorBoundary>
                </div>

                <div className={masterStreamMode === 'venue' ? 'block' : 'hidden'}>
                  <WorkspaceErrorBoundary moduleName="Karaoke Console">
                    <Suspense fallback={<WorkspaceLoader label="Karaoke Console" />}>
                      <HostConsole
              initialTab={hostConsoleTab}
              activeRackPreset={activeHostPreset}
              onSelectRackPreset={handleSelectHostPreset}
              hideInternalSidebar={true}
              isAmbientModalOpen={isAmbientModalOpen}
              onSetAmbientModalOpen={setIsAmbientModalOpen}
              isAuditionModalOpen={isAuditionModalOpen}
              onSetAuditionModalOpen={setIsAuditionModalOpen}
              isMidiModalOpen={isMidiModalOpen}
              onSetMidiModalOpen={setIsMidiModalOpen}
              isRequestModalOpen={isRequestModalOpen}
              onSetRequestModalOpen={setIsRequestModalOpen}
              isWishlistModalOpen={isWishlistModalOpen}
              onSetWishlistModalOpen={setIsWishlistModalOpen}
              isMonthlyModalOpen={isMonthlyModalOpen}
              onSetMonthlyModalOpen={setIsMonthlyModalOpen}
              roomState={roomState}
              currentUser={currentUser}
              currentSubscription={currentSubscription}
              onOpenVenueManager={() => setIsVenueModalOpen(true)}
              onOpenAiExpert={() => setIsAiExpertModalOpen(true)}
              onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
              onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
              onUpdateSongStatus={handleUpdateSongStatus}
              onLoadToDeck={handleLoadToDeck}
              onReorderQueue={handleReorderQueue}
              onRemoveSong={handleRemoveSong}
              onUpvoteSong={handleUpvoteSong}
              onSubmitSong={handleSubmitSong}
              onRequestLibraryTrackLoad={setPendingLibraryLoad}
              onStartTriviaQuestion={handleStartTriviaQuestion}
              onRevealTriviaAnswer={handleRevealTriviaAnswer}
              onNextTriviaRound={handleNextTriviaRound}
              onResetTrivia={handleResetTrivia}
              onSetMode={handleSetMode}
              onSelectTriviaAnswer={handleSelectTriviaAnswer}
              hostAnswerIndex={hostAnswerIndex}
              onSetAnnouncement={handleSetAnnouncement}
              onClearAnnouncement={handleClearAnnouncement}
              onViewSingerProfile={handleViewSingerProfile}
              onTriggerCustomFx={handleTriggerCustomFx}
              onAddCustomFx={handleAddCustomFx}
              onDeleteCustomFx={handleDeleteCustomFx}
              onStartPoll={handleStartPoll}
              onClosePoll={handleClosePoll}
              onClearPoll={handleClearPoll}
              onUpvoteWishlist={handleWishlistUpvote}
              onTriggerAiWishlistSearch={handleTriggerAiWishlistSearch}
              onAcquireWishlistTrack={handleAcquireWishlistTrack}
              onSubmitWishlist={handleWishlistSubmit}
              onSetAutopilotConfig={handleSetAutopilotConfig}
              onSingerConfirmReady={handleSingerConfirmReady}
              onResumePausedSong={handleResumePausedSong}
              onSkipCallingSinger={handleSkipCallingSinger}
              onSetMicTalkover={handleSetMicTalkover}
              onAssignSoundPad={handleAssignSoundPad}
              onResetSoundPads={handleResetSoundPads}
              onUpdateVirtualHostConfig={handleUpdateVirtualHostConfig}
              onTriggerVirtualHostCue={handleTriggerVirtualHostCue}
              onStartWheelGame={handleStartWheelGame}
              onChooseWheelSpinner={handleChooseWheelSpinner}
              onSpinWheel={handleSpinWheel}
              onResetWheelGame={handleResetWheelGame}
              onUpdateWheelPrizes={handleUpdateWheelPrizes}
              onSetCompetitionPerformer={handleSetCompetitionPerformer}
              onUpdateCompetitionStatus={handleUpdateCompetitionStatus}
              onAssignCompetitionJudge={handleAssignCompetitionJudge}
              onAdvanceCompetitionRound={handleAdvanceCompetitionRound}
              onUpdateCompetitionPrizes={handleUpdateCompetitionPrizes}
              onUpdateCompetitionRules={handleUpdateCompetitionRules}
              onGenerateCompetitionRules={handleGenerateCompetitionRules}
              onAddCompetitionContestant={handleAddCompetitionContestant}
              onUpdateMonthlyPrizes={handleUpdateMonthlyPrizes}
              onResetMonthlySeason={handleResetMonthlySeason}
              onStartBalloonGame={handleStartBalloonGame}
              onSelectBalloonContestant={handleSelectBalloonContestant}
              onChooseBalloon={handleChooseBalloon}
              onOfferBalloonBarter={handleOfferBalloonBarter}
              onAcceptBalloonBarter={handleAcceptBalloonBarter}
              onKeepBalloon={handleKeepBalloon}
              onTradeBalloon={handleTradeBalloon}
              onRevealFinalBalloon={handleRevealFinalBalloon}
              onUpdateBalloonPrizes={handleUpdateBalloonPrizes}
              onResetBalloonGame={handleResetBalloonGame}
              onStartSpeedTrapRound={handleStartSpeedTrapRound}
              onStartSpeedTrapQuestion={handleStartSpeedTrapQuestion}
              onRevealSpeedTrapAnswer={handleRevealSpeedTrapAnswer}
              onNextSpeedTrapQuestion={handleNextSpeedTrapQuestion}
              onAdvanceSpeedTrapRound={handleAdvanceSpeedTrapRound}
              onResetSpeedTrapGame={handleResetSpeedTrapGame}
              onAddSpeedTrapSong={handleAddSpeedTrapSong}
              onStartBingoRound={handleStartBingoRound}
              onCallBingoSong={handleCallBingoSong}
              onVerifyBingo={handleVerifyBingo}
              onAdvanceBingoRound={handleAdvanceBingoRound}
              onResetBingoGame={handleResetBingoGame}
              onOpenPromotionsModal={() => setIsPromotionsModalOpen(true)}
              onSaveSingerProfiles={handleSaveSingerProfiles}
              onUpdateHostWebcamConfig={handleUpdateHostWebcamConfig}
              onUpdateVdjStage={handleUpdateVdjStage}
            />
                    </Suspense>
                  </WorkspaceErrorBoundary>
                </div>
              </>
            ) : subscriptionLoaded ? (
              /* HOST PLAN DURATION EXPIRED / ACTIVE PLAN REQUIRED LOCK SCREEN */
              <div className="max-w-3xl mx-auto my-8 bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-fuchsia-600/30 to-amber-500/30 border border-fuchsia-500/40 flex items-center justify-center text-fuchsia-300 shrink-0">
                    <Lock className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                      {isHostPlanExpired ? 'Plan Duration Expired' : 'Active Host License Required'}
                    </span>
                    <h2 className="text-xl sm:text-2xl font-black text-white">
                      {isHostPlanExpired
                        ? `Your ${currentSubscription.tierName} Access Window Has Ended`
                        : 'Unlock the ShowDrive Host Console'}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-400">
                      {isHostPlanExpired
                        ? `Access ended on ${new Date(currentSubscription.expiresAt).toLocaleString()}. Renew or choose a new pass below to restore full Host Deck, DJ Mixer, and YouTube Search access.`
                        : 'Each ShowDrive Host plan grants full Host Console access strictly for its selected duration (24 Hours, 7 Days, or Monthly). Audience members and singers always join 100% free.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {HOST_SUBSCRIPTION_PLANS.slice(0, 3).map((plan) => (
                    <div
                      key={plan.id}
                      className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1"
                    >
                      <div className="text-xs font-bold text-white">{plan.name}</div>
                      <div className="text-lg font-black text-fuchsia-400 font-mono">
                        {plan.price} <span className="text-[10px] font-sans text-neutral-400">{plan.period}</span>
                      </div>
                      <p className="text-[11px] text-neutral-500">{plan.tagline}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {!currentUser ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStartHostTrialFlow('signup')}
                        className="px-5 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-fuchsia-600/25 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Sign Up / Sign In to Start 2-Week Free Trial</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartHostTrialFlow('login')}
                        className="px-4 py-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition cursor-pointer"
                      >
                        Host Sign In
                      </button>
                    </>
                  ) : (
                    <>
                      {!currentSubscription.trialEverClaimed && !isHostPlanExpired && (
                        <button
                          type="button"
                          onClick={() => handleStartHostTrialFlow('signup')}
                          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-fuchsia-600/25 flex items-center gap-2 transition cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" />
                          <span>Start 14-Day Free Trial ($0)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsSubscriptionModalOpen(true)}
                        className={`px-5 py-3 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center gap-2 transition cursor-pointer ${
                          currentSubscription.trialEverClaimed || isHostPlanExpired
                            ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white shadow-lg shadow-fuchsia-600/25'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-white'
                        }`}
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>{isHostPlanExpired ? 'Renew / Choose Plan' : 'Choose a Host Plan'}</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setCurrentView('guest')}
                    className="px-4 py-3 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-neutral-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Free Singer &amp; Guest View</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center text-xs text-neutral-500">
                Checking active Host plan &amp; remaining access window...
              </div>
            )}
          </div>
        )}

        {currentView === 'stage' && (
          <WorkspaceErrorBoundary moduleName="Stage Display">
            <StageDisplay
              roomState={roomState}
              onTriggerReaction={handleSendReaction}
              onOpenVideoSettings={() => setIsVideoSettingsOpen(true)}
            />
          </WorkspaceErrorBoundary>
        )}

        {currentView === 'guest' && (
          <div className="space-y-3">
            {(!transportStatus.isConnected || transportStatus.pendingOutboxCount > 0) && (
              <div className="max-w-3xl mx-auto px-4 py-3 rounded-xl bg-neutral-900 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-amber-200">
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {!transportStatus.isConnected
                      ? 'Weak venue signal — your song requests and game answers are saved on your phone and will send automatically when signal returns.'
                      : 'Signal returned — syncing your queued song requests and answers now.'}
                  </span>
                </div>
                {transportStatus.pendingOutboxCount > 0 && (
                  <span className="font-mono tabular-nums text-amber-300 font-semibold whitespace-nowrap shrink-0">
                    {transportStatus.pendingOutboxCount} queued on device
                  </span>
                )}
              </div>
            )}
            <GuestMobileConsole
              roomState={roomState}
              currentUser={currentUser}
              guestPlayerId={currentUser?.id || guestPlayerId}
              guestUsername={currentUser?.username || guestUsername}
              onSetGuestUsername={handleSetGuestUsername}
              onSelectTriviaAnswer={handleSelectTriviaAnswer}
              onUpvoteSong={handleUpvoteSong}
              onSubmitSong={handleSubmitSong}
              onSendReaction={handleSendReaction}
              onViewSingerProfile={handleViewSingerProfile}
              onVotePoll={handleVotePoll}
              onSubmitWishlist={handleWishlistSubmit}
              onUpvoteWishlist={handleWishlistUpvote}
              onTriggerAiSearch={handleTriggerAiWishlistSearch}
              onSingerConfirmReady={handleSingerConfirmReady}
              onResumePausedSong={handleResumePausedSong}
              onSkipCallingSinger={handleSkipCallingSinger}
              onSpinWheel={handleSpinWheel}
              onSubmitCrowdRating={handleSubmitCrowdRating}
              onSubmitJudgeScore={handleSubmitJudgeScore}
              onSubmitSpeedTrapAnswer={handleSubmitSpeedTrapAnswer}
              onCreateSpeedTrapTeam={handleCreateSpeedTrapTeam}
              onJoinSpeedTrapTeam={handleJoinSpeedTrapTeam}
              onLeaveSpeedTrapTeam={handleLeaveSpeedTrapTeam}
              onChooseBalloon={handleChooseBalloon}
              onAcceptBalloonBarter={handleAcceptBalloonBarter}
              onKeepBalloon={handleKeepBalloon}
              onTradeBalloon={handleTradeBalloon}
              onGenerateBingoCard={handleGenerateBingoCard}
              onDaubBingoCell={handleDaubBingoCell}
              onClaimBingo={handleClaimBingo}
              onOpenPromotionsModal={() => setIsPromotionsModalOpen(true)}
              onSendStreamChat={handleSendStreamChat}
            />
          </div>
        )}

        {currentView === 'social' && (
          <SocialHub
            posts={roomState.socialPosts || []}
            currentUser={currentUser}
            currentUserId={currentUser?.id || guestPlayerId}
            currentUsername={currentUser?.username || guestUsername}
            onPostMessage={handleSocialPost}
            onLikePost={handleLikeSocialPost}
            onViewSingerProfile={handleViewSingerProfile}
          />
        )}
      </main>

      {/* VISUAL POP-UP SCREEN FOR MP4 VIDEO DROPS */}
      <VideoFxOverlay
        fx={roomState.activeVideoFx}
        onDismiss={handleDismissVideoFx}
        isHost={currentView === 'host'}
      />

      {/* Bottom Footer Information */}
      <footer className="border-t border-neutral-900 bg-neutral-950/70 py-4 text-xs text-neutral-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            <span>ShowDrive v3.2 • Dual-Deck DJ Mixer, Karaoke Stems, Video Drops &amp; Crowd Trivia</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-neutral-400">
            <span>🎬 MP4 Video Stinger Pop-ups</span>
            <span>🎵 Custom WAV &amp; MP3 Uploads</span>
            <span>🔒 AES-256-GCM Encrypted Storage</span>
          </div>
        </div>
      </footer>

      {/* Singer Profile & Badges Modal */}
      <SingerProfileModal
        isOpen={isSingerModalOpen}
        onClose={() => setIsSingerModalOpen(false)}
        profile={activeSingerProfile}
        currentUserId={currentUser?.id || guestPlayerId}
        onToggleFollow={handleToggleFollowSinger}
        onAddSongToSingerProfile={handleAddSongToSingerProfile}
        onRemoveSongFromSingerProfile={handleRemoveSongFromSingerProfile}
      />

      {/* Sign In / Sign Up Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setHostQrActivationToken(null);
          setPendingAuthIntent(null);
        }}
        onAuthSuccess={handleAuthSuccess}
        initialRole={authModalRole}
        initialMode={authModalMode}
        initialHostQrToken={hostQrActivationToken}
        authIntent={pendingAuthIntent}
        venuesList={roomState.venuesList || []}
      />

      {/* Multi-Venue Manager, AI Expert, Subscription, Licensing, Compliance, Settings & Pre-Gig Checklist (Lazy-Loaded) */}
      <Suspense fallback={null}>
        {isVenueModalOpen && (
          <VenueManagerModal
            isOpen={isVenueModalOpen}
            onClose={() => setIsVenueModalOpen(false)}
            venuesList={roomState.venuesList || []}
            activeVenue={roomState.activeVenue}
            activeVenueId={roomState.activeVenueId}
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onSelectVenue={handleSelectVenue}
            onCreateVenue={handleCreateVenue}
            onUpdateVenue={handleUpdateVenue}
            onDeleteVenue={handleDeleteVenue}
            onAddPromotion={handleAddVenuePromotion}
            onTogglePromotion={handleToggleVenuePromotion}
            onDeletePromotion={handleDeleteVenuePromotion}
            onAddSong={handleAddVenueSong}
            onRemoveSong={handleRemoveVenueSong}
            onAddSinger={handleAddVenueSinger}
            onBroadcastAnnouncement={(text, category) => handleSetAnnouncement(text, category)}
          />
        )}

        {isAiExpertModalOpen && (
          <AiSystemExpertModal
            isOpen={isAiExpertModalOpen}
            onClose={() => setIsAiExpertModalOpen(false)}
            roomState={roomState}
            onSelectVenue={handleSelectVenue}
            onCreateVenue={handleCreateVenue}
            onTriggerSound={(sound) => socketClient.send({ type: 'TRIGGER_SOUND', payload: { sound } })}
            onStartTrivia={(params) => handleStartTriviaQuestion(params?.topic as any, params?.era as any)}
            onStartWheelGame={(params) => handleStartWheelGame(params?.roundNumber)}
            onSpinWheel={() => handleSpinWheel('Host')}
            onSetAnnouncement={(text, category) => handleSetAnnouncement(text, category)}
            onSetAutopilot={(config) => handleSetAutopilotConfig(config as any)}
            onTriggerVirtualHostCue={(cueType) => handleTriggerVirtualHostCue(cueType)}
            onOpenTab={(tab) => {
              setIsAiExpertModalOpen(false);
              if (tab === 'venues' || tab === 'venue') {
                setIsVenueModalOpen(true);
                return;
              }
              let targetTab = 'overview';
              if (['media', 'library', 'vault', 'folders'].includes(tab)) targetTab = 'media';
              else if (['fx', 'soundboard', 'sfx', 'custom_fx'].includes(tab)) targetTab = 'custom_fx';
              else if (tab === 'migration') targetTab = 'migration';
              else if (tab === 'wishlist') targetTab = 'wishlist';
              else if (['games', 'competition'].includes(tab)) targetTab = 'competition';
              else if (['rack', 'rack_builder'].includes(tab)) targetTab = 'karaoke';
              else if (['trivia', 'wheel', 'speed_trap', 'balloons', 'music_bingo', 'webcam', 'dj_mixer', 'streaming', 'polls', 'players', 'monthly_prizes', 'karaoke'].includes(tab)) targetTab = tab;

              setHostConsoleTab(targetTab);
              setCurrentView('host');
            }}
          />
        )}

        {isSubscriptionModalOpen && (
          <SubscriptionModal
            isOpen={isSubscriptionModalOpen}
            onClose={() => setIsSubscriptionModalOpen(false)}
            currentUser={currentUser}
            currentSubscription={currentSubscription}
            onActivatePass={handleActivatePass}
            onSubscriptionUpdated={(sub) => setCurrentSubscription(sub)}
            onApplyDiscount={handleApplyRetentionDiscount}
            onUnsubscribe={handleUnsubscribe}
            onClaimFreeMonth={handleClaimFreeMonth}
            onRequestHostAuth={handleRequestHostAuthFromBilling}
            onOpenLicensingGuide={() => {
              setIsSubscriptionModalOpen(false);
              setIsLicensingModalOpen(true);
            }}
          />
        )}

        {isLicensingModalOpen && (
          <LicensingGuideModal
            isOpen={isLicensingModalOpen}
            onClose={() => setIsLicensingModalOpen(false)}
          />
        )}

        {complianceModalTab !== null && (
          <ComplianceModal
            isOpen={complianceModalTab !== null}
            onClose={() => setComplianceModalTab(null)}
            initialTab={complianceModalTab || 'terms'}
            currentUser={currentUser}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onAccountDeleted={handleLogout}
          />
        )}

        {settingsModalTab !== null && (
          <SettingsAdminModal
            isOpen={settingsModalTab !== null}
            initialTab={settingsModalTab || 'profile'}
            onClose={() => setSettingsModalTab(null)}
            currentUser={currentUser}
            currentSubscription={currentSubscription}
            roomState={roomState}
            activeVenue={roomState.activeVenue}
            currentView={currentView}
            masterStreamMode={masterStreamMode}
            activeHostPreset={activeHostPreset}
            isHostSidebarVisible={isHostSidebarVisible}
            autoFadeOnDjSwitch={autoFadeOnDjSwitch}
            djFadeDurationMs={djFadeDurationMs}
            onChangeView={setCurrentView}
            onChangeMasterMode={handleSetMasterStreamMode}
            onSelectHostPreset={handleSelectHostPreset}
            onToggleHostSidebar={handleToggleHostSidebar}
            onToggleAutoFade={handleToggleAutoFadeOnDjSwitch}
            onChangeDjFadeDurationMs={handleChangeDjFadeDurationMs}
            onSetStageMode={handleSetMode}
            onSetAnnouncement={handleSetAnnouncement}
            onClearAnnouncement={handleClearAnnouncement}
            onResetTrivia={handleResetTrivia}
            onUserUpdated={(updated) => setCurrentUser(updated)}
            onLogout={handleLogout}
            onOpenAuthModal={() => openAuthModal(currentView === 'host' ? 'host' : 'player', 'login')}
            onOpenVenueManager={() => setIsVenueModalOpen(true)}
            onOpenPromotionsModal={() => setIsPromotionsModalOpen(true)}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
            onOpenComplianceModal={(tab) => setComplianceModalTab(tab)}
            onOpenAiExpert={() => setIsAiExpertModalOpen(true)}
            onOpenAmbientModal={() => setIsAmbientModalOpen(true)}
            onOpenAuditionModal={() => setIsAuditionModalOpen(true)}
            onOpenMidiModal={() => setIsMidiModalOpen(true)}
            onOpenVideoSettings={() => setIsVideoSettingsOpen(true)}
            onNavigateHostTab={(tab) => setHostConsoleTab(tab)}
          />
        )}

        {isPreGigChecklistOpen && (
          <PreGigChecklistModal
            isOpen={isPreGigChecklistOpen}
            onClose={() => setIsPreGigChecklistOpen(false)}
            isConnected={transportStatus.isConnected}
            onOpenOfflineSettings={() => setSettingsModalTab('offline')}
            onOpenVideoSettings={() => setIsVideoSettingsOpen(true)}
            onOpenLicensingGuide={() => setIsLicensingModalOpen(true)}
            onSwitchToDjMode={() => handleSetMasterStreamMode('dj')}
          />
        )}
      </Suspense>

      {/* Venue Promotions, Monthly Bonus & Tax Audit Receipts Modal */}
      <PromotionsReceiptModal
        isOpen={isPromotionsModalOpen}
        onClose={() => setIsPromotionsModalOpen(false)}
        playerId={currentUser?.id || guestPlayerId}
        username={currentUser?.username || guestUsername}
        userRole={currentUser?.role || 'guest'}
        userPoints={
          currentUser?.stats?.triviaScore ||
          (roomState.leaderboard.find((p) => p.playerId === (currentUser?.id || guestPlayerId))?.score ?? 1000)
        }
        monthlyBonusClaimedMonth={currentUser?.monthlyBonusClaimedMonth}
        receipts={roomState.promotionsReceipts || []}
        onClaimMonthlyBonus={handleClaimMonthlyBonus}
        onRedeemDeal={handleRedeemDeal}
        onMarkReceiptRedeemed={handleMarkReceiptRedeemed}
        onClearReceipts={handleClearReceipts}
      />

      {/* Unified Host Library Track Load Popup (Singer Cue + New Singer + Existing Playlist + Add to Cue) */}
      <HostTrackLoadModal
        pendingLoad={pendingLibraryLoad}
        roomState={roomState}
        currentUser={currentUser}
        onClose={() => setPendingLibraryLoad(null)}
        onAddToCue={handleSubmitSong}
        onLoadToDeck={handleLoadToDeck}
      />

      {/* Multi-Output Video Settings & Split-Monitor Routing Modal */}
      <VideoSettingsModal
        isOpen={isVideoSettingsOpen}
        onClose={() => setIsVideoSettingsOpen(false)}
        roomCode={roomState.roomCode}
      />
    </div>
  );
}
