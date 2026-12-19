/**
 * Type definitions for ShowDrive Live
 */

export type UserRole = 'host' | 'player' | 'guest';

export type HostSubscriptionTier =
  | 'free_trial'
  | 'party_pass'
  | 'one_week'
  | 'creator_streamer'
  | 'pro_dj'
  | 'business_venue';

export interface HostPlanAccessLimits {
  durationLabel: string;
  durationHours: number;
  durationMs: number;
  autoRenews: boolean;
  isFreeTrial?: boolean;
  maxGuests: number | null;
  maxVenues: number | null; // Saved venue profiles (null = unlimited)
  maxConcurrentLiveRooms: number; // Simultaneous active live shows/hosts at the exact same time
  extraConcurrentRoomPriceCad?: number; // Add-on monthly CAD price per extra simultaneous live room/host seat
  maxYoutubeUrlImports?: number | null;
  maxYoutubeSearches?: number | null;
  maxAiTroubleshootMessages?: number | null;
  maxSongVideoRecordings?: number | null;
  maxAiTriviaGenerations?: number | null;
  maxAiCopyrightScans?: number | null;
  hostDeckAccess: boolean;
  youtubeSearch: boolean;
  multiVenue: boolean;
  competitions: boolean;
  customStageBranding: boolean;
  customAudioUploads: boolean;
  commercialVenueTicker: boolean;
  liveStreamingMode?: boolean;
}

export type TrialMeteredMetric =
  | 'songVideoRecordingsUsed'
  | 'youtubeUrlImportsUsed'
  | 'youtubeSearchesUsed'
  | 'aiTriviaGenerationsUsed'
  | 'aiCopyrightScansUsed'
  | 'aiTroubleshootCallsUsed';

export interface TrialUsageCounters {
  songVideoRecordingsUsed?: number;
  youtubeUrlImportsUsed: number;
  youtubeSearchesUsed: number;
  aiTriviaGenerationsUsed?: number;
  aiCopyrightScansUsed?: number;
  aiTroubleshootCallsUsed: number;
}

export interface TrialPayPerUsePack {
  metric: TrialMeteredMetric;
  label: string;
  shortLabel: string;
  freeTrialLimit: number;
  topUpQuantity: number;
  priceCents: number;
  priceStr: string;
  costReason: string;
}

export interface HostSubscriptionStatus {
  active: boolean;
  tier: HostSubscriptionTier | 'none';
  tierName: string;
  price: string;
  billingPeriod: string;
  expiresAt: number;
  startedAt: number;
  remainingMs?: number;
  isExpired?: boolean;
  accessLimits?: HostPlanAccessLimits;
  isTrial?: boolean;
  trialStartedAt?: number;
  trialEndsAt?: number;
  trialEverClaimed?: boolean;
  trialUsage?: TrialUsageCounters;
  trialPayPerUseCredits?: Partial<Record<TrialMeteredMetric, number>>;
  postTrialHalfOffEligible?: boolean;
  postTrialHalfOffRedeemed?: boolean;
  stripeEmail?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  youtubeSearchEnabled?: boolean;
  cancelledAt?: number;
  cancelAtPeriodEnd?: boolean;
  cancellationReason?: string;
  refundId?: string;
  refundedAt?: number;
  discountApplied?: boolean;
  discountPercent?: number;
  discountMonthsRemaining?: number;
  discountExpiresAt?: number;
  originalPrice?: string;
  winBackEligible?: boolean;
  freeMonthsEarned?: number;
  freeMonthsClaimed?: number;
  referralCode?: string;
}

// --- REFERRAL & REFERENCE REWARD SYSTEM TYPES ---
export type ReferralVerificationStatus =
  | 'pending_signup'
  | 'signed_up'
  | 'email_verified'
  | 'subscription_activated'
  | 'reward_granted';

export interface ReferralRecord {
  id: string;
  referrerUserId: string;
  referrerEmail: string;
  referralCode: string;
  referredEmail: string;
  referredName?: string;
  status: ReferralVerificationStatus;
  createdAt: number;
  signedUpAt?: number;
  emailVerifiedAt?: number;
  emailVerificationToken?: string;
  subscriptionActivatedAt?: number;
  subscriptionTier?: HostSubscriptionTier;
  rewardGrantedAt?: number;
  rewardFreeMonths: number;
  rewardClaimed: boolean;
  rewardClaimedAt?: number;
  notes?: string;
}

export interface ReferralProgramStats {
  referralCode: string;
  referralLink: string;
  totalInvited: number;
  totalSignedUp: number;
  totalEmailVerified: number;
  totalSubscriptionActivated: number;
  unclaimedFreeMonths: number;
  claimedFreeMonths: number;
  totalEarnedValueUsd: number;
  nextBillingExtensionDays: number;
  referrals: ReferralRecord[];
}

export interface WinBackTouch {
  stage: 1 | 2 | 3;
  dayOffset: number;
  subject: string;
  headline: string;
  bodySnippet: string;
  sentAt?: number;
  status: 'pending' | 'sent' | 'opened' | 'clicked';
}

export interface WinBackCampaign {
  id: string;
  userId: string;
  userEmail: string;
  reasons: string[];
  feedback?: string;
  originalTier: HostSubscriptionTier | 'none';
  discountPercent: number;
  discountMonths: number;
  discountedPrice: string;
  regularPrice: string;
  promoCode: string;
  status: 'active' | 'sent' | 'claimed' | 'expired';
  touches: WinBackTouch[];
  createdAt: number;
  lastTriggeredAt?: number;
  claimedAt?: number;
}

export interface SubscriptionPlan {
  id: HostSubscriptionTier;
  name: string;
  category: 'event' | 'creator' | 'pro' | 'business';
  tagline: string;
  price: string;
  priceNumeric: number;
  period: string;
  badge?: string;
  highlight?: boolean;
  targetAudience: string;
  description: string;
  simultaneousRoomsLabel?: string;
  features: string[];
  stripePriceId?: string;
}

export type ComplianceModalTab = 'terms' | 'privacy' | 'casl' | 'music_disclaimer' | 'trademarks' | 'rights' | 'cookies';

export interface HostAccessPermissions {
  isAssignedShowHost: boolean;
  canRunShow: boolean;
  canModifyLibraries: boolean;
  canModifyPlaylists: boolean;
  canManageVenues: boolean;
  canAccessAdminConsole: boolean;
  assignedVenue?: string;
  assignedVenues?: string[];
  venueHostCode?: string;
  rosterMemberId?: string;
}

export interface HostRosterMember {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  phoneLast4?: string;
  venueHostCode: string;
  qrActivationToken: string;
  assignedVenue?: string;
  assignedVenues: string[];
  authMethod: 'google_or_email' | 'qr_phone' | 'both';
  notes?: string;
  active: boolean;
  canRunShow: boolean;
  canModifyLibraries: boolean;
  canModifyPlaylists: boolean;
  canManageVenues: boolean;
  addedBy: string;
  activatedAt?: number;
  lastLoginAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type HostScheduleShowType = 'karaoke' | 'dj' | 'trivia' | 'mixed';
export type HostScheduleStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled';

export interface HostScheduleShift {
  id: string;
  hostRosterId?: string;
  hostUserId?: string;
  hostName: string;
  hostEmail?: string;
  hostPhone?: string;
  venueId?: string;
  venueName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  showType: HostScheduleShowType;
  status: HostScheduleStatus;
  notes?: string;
  hostNote?: string;
  confirmedAt?: number;
  confirmedBy?: string;
  replacementRequested?: boolean;
  replacementReason?: string;
  proposedReplacementHostName?: string;
  replacementRequestedAt?: number;
  replacedFromHostName?: string;
  replacedAt?: number;
  seriesId?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface User {
  id: string;
  username: string;
  email: string;
  phone?: string;
  venueHostCode?: string;
  rosterMemberId?: string;
  role: UserRole;
  avatar?: string;
  createdAt: number;
  updatedAt?: number;
  stats: {
    triviaWins: number;
    triviaScore: number;
    songsSung: number;
    cheersReceived: number;
  };
  subscription?: HostSubscriptionStatus;
  hostPermissions?: HostAccessPermissions;
  venuePoints?: number;
  monthlyBonusClaimedMonth?: string; // e.g. "2026-10"
  promotionsReceipts?: PromotionsReceipt[];
  termsAcceptedAt?: number;
  privacyAcceptedAt?: number;
  caslMarketingOptIn?: boolean;
  caslConsentUpdatedAt?: number;
}

export type SongStatus = 'pending' | 'calling_singer' | 'playing' | 'completed' | 'skipped' | 'paused';

export interface SongRequest {
  id: string;
  songTitle: string;
  artist: string;
  genre: string;
  era?: string;
  singerName: string;
  singerId?: string;
  keyShift: number; // e.g. -2, 0, +2
  notes?: string;
  upvotes: number;
  upvotedBy: string[]; // user IDs or session IDs
  status: SongStatus;
  requestedAt: number;
  playedAt?: number;
  readyConfirmed?: boolean;
  readyDeadline?: number; // timestamp when the countdown window expires
  pausedAt?: number; // timestamp when song was moved to paused
  pauseExpiresAt?: number; // timestamp when song will be discarded (10 min)
  calledAt?: number;
  streamUrl?: string;
  youtubeId?: string;
  spotifyUri?: string;
  thumbnailUrl?: string;
  durationSec?: number;
  source?: 'local' | 'local_file' | 'youtube' | 'spotify' | 'amazon_music' | 'apple_music' | 'soundcloud' | 'karafun' | 'gdrive';
}

export interface SmartAutoFillSuggestion {
  id: string;
  songTitle: string;
  artist: string;
  genre: string;
  era: string;
  energyScore: number; // 1 - 100
  danceFloorProbability: number; // e.g. 95%
  matchReason: string;
  vibeTag: string; // e.g. "Peak Jump", "Massive Singalong", "Groove Driver"
  recommendedKeyShift?: number;
  bpm?: number;
}

export interface SmartAutoFillAnalysis {
  currentEnergyScore: number; // 0 - 100
  crowdVibeSummary: string;
  topHistoricalGenres: string[];
  suggestions: SmartAutoFillSuggestion[];
  analyzedAt: number;
}

export type DjAudioSource =
  | 'local_file'
  | 'youtube'
  | 'spotify'
  | 'amazon_music'
  | 'apple_music'
  | 'soundcloud';

export interface StreamingPlaylistItem {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  source: DjAudioSource;
  streamUrl: string;
  embedUrl?: string;
  youtubeId?: string;
  spotifyUri?: string;
  thumbnailUrl?: string;
  genre: string;
  era?: string;
  key?: string;
  bpm?: number;
}

export interface DjDeckTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  source: DjAudioSource;
  streamUrl?: string;
  embedUrl?: string;
  youtubeId?: string;
  spotifyUri?: string;
  localObjectUrl?: string;
  localFileName?: string;
  isVideo?: boolean;
  thumbnailUrl?: string;
  genre?: string;
  bpm?: number;
  videoOffsetSec?: number;
  stemCatalogId?: string;
  stemCacheKey?: string;
  addedAt: number;
}

export interface VdjStageState {
  active: boolean;
  mode?: 'vdj' | 'karaoke';
  youtubeId: string | null;
  streamUrl?: string | null;
  title: string;
  artist: string;
  singerName?: string;
  keyShift?: number;
  channelLabel?: string;
  isPlaying: boolean;
  positionSec: number;
  videoOffsetSec?: number;
  updatedAt: number;
}

export interface DjEmergencyCueBookmark {
  trackId: string;
  playlistIndex: number;
  positionSec: number;
  deck: 'A' | 'B';
  title: string;
  artist: string;
  updatedAt: number;
}

export type TriviaTopic = 'music' | 'movies' | 'pop_trivia' | 'netflix_series' | 'tv_series' | 'eras';

export type EraTarget = 'all' | '70s_80s' | '90s_00s' | '2010s_2020s';

export interface TriviaQuestion {
  id: string;
  topic: TriviaTopic;
  customTopicLabel?: string;
  era: EraTarget;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  points: number;
  timeLimitSec: number;
  sourceType?: 'curated' | 'ai_generated';
  factSourceTitle?: string;
  factSourceUrl?: string;
}

export type TriviaStatus = 'idle' | 'round_active' | 'revealed' | 'round_ended';

export interface TriviaState {
  currentQuestion: TriviaQuestion | null;
  status: TriviaStatus;
  roundNumber: number;
  totalRounds: number;
  startedAt: number;
  endsAt: number;
  durationSec: number;
  answersCount: number;
  answersDistribution: number[]; // count of answers per option index
  activeTopicLabel?: string;
  activeDifficulty?: 'mixed' | 'easy' | 'medium' | 'hard';
  deckRemainingCount?: number;
  askedCount?: number;
}

export interface PlayerScore {
  playerId: string;
  username: string;
  score: number;
  streak: number;
  comboMultiplier?: number; // 1.0x, 1.5x, 2.0x, 2.5x, 3.0x max rapid streak combo
  consecutiveCorrect?: number;
  monthlyScore?: number; // month-to-date points accumulation
  lastAnswerIndex?: number;
  lastAnswerTimeMs?: number;
  isCorrect?: boolean;
  avatarSeed: string;
}

export interface SoundEffectTrigger {
  id: string;
  name: 'airhorn' | 'scratch' | 'cheer' | 'buzzer' | 'ding' | 'drumroll' | 'fanfare' | 'clock';
  label: string;
  timestamp: number;
}

export interface LiveReaction {
  id: string;
  emoji: string;
  sender: string;
  timestamp: number;
}

// --- MEDIA DATABASE, TRACKS & PLAYLIST TYPES ---
export type TrackFormat = 'mp3' | 'cdg+mp3' | 'zip' | 'mp4' | 'wav' | 'avi' | 'wmv' | 'm4a' | 'flac';
export type MediaSourceType = 'local' | 'gdrive' | 'youtube' | 'spotify' | 'karafun' | 'url';

export type LibraryRole = 'karaoke_master' | 'music_master' | 'music_video_master';

export interface LibraryFolderConfig {
  id: string;
  name: string;
  role: LibraryRole;
  rootPath: string; // e.g. "D:/Master_Karaoke/Collection_2026" or "D:/DJ_Music/Master_MP3s"
  monitoredFormats: TrackFormat[]; // ['mp4', 'cdg+mp3', 'avi', 'wmv', 'zip'] for Karaoke vs ['mp3', 'wav', 'm4a', 'flac'] for Music
  assignedPlayer: 'karaoke_player' | 'dj_mixer_deck' | 'ambient_filler';
  trackCount: number; // e.g. 257000+
  subfoldersCount: number;
  lastIndexedAt: number;
  subfolders: Array<{
    name: string;
    path: string;
    trackCount: number;
    genreOrVibe?: string;
  }>;
  strictPlayerIsolation: boolean; // Ensures karaoke files only go to karaoke deck & MP3s go to DJ deck
  isActive: boolean;
}

export interface AmbientFillerTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  fileName: string;
  subfolder?: string;
  bpm?: number;
  genre?: string;
  audioUrl?: string; // local file blob or procedural
}

export interface AmbientFillerPlaylist {
  id: string;
  name: string;
  description: string;
  genrePreset: 'lounge' | 'club_energy' | 'lofi' | 'funk_groove' | 'smooth_jazz' | 'acoustic';
  tempoBpm: number;
  energyVibe: 'chill_lounge' | 'upbeat_party' | 'smooth_jazz' | 'groove_funk' | 'late_night' | 'acoustic';
  volumePercent: number; // 0 - 100, default 65 (-6dB ducked)
  isShuffle: boolean;
  repeatMode: 'loop_playlist' | 'infinite_synth' | 'play_once';
  crossfadeDurationSec: number; // 1 to 8s
  isDefault: boolean;
  folderSourcePath?: string;
  tracks: AmbientFillerTrack[];
}

export interface SingerFinishTransitionRules {
  autoPlayFillerOnSingerFinish: boolean; // Autoplay filler music when singer completes
  selectedPlaylistId: string; // Active ambient filler playlist
  crossfadeDurationSec: number; // 1 to 8s crossfade into filler
  fillerVolumePercent: number; // default 65%
  playOutroStinger: boolean; // Play crowd applause / fanfare on singer finish
  outroStingerSound: 'cheer' | 'fanfare' | 'applause' | 'airhorn';
  intermissionDurationSec: number; // Dead air countdown timer: 10s, 15s, 30s, 45s, 60s, or 0 (manual)
  autoCueNextSinger: boolean; // Automatically cue next pending singer when intermission expires
  announceNextSinger: boolean; // Audible TTS Virtual Host announcement with singer name
  singerAnnouncementTemplate: string; // e.g. "Give it up for {previousSinger}! Next to the stage, let's welcome {nextSinger} singing {songTitle}!"
  duckFillerOnSingerCall: boolean; // Smoothly duck or fade filler music when next singer is called
}

export type CrossfadeCurve = 'equal_power' | 'linear' | 'exponential' | 'slow_cut';

export type FillerGenre = 'lofi' | 'lounge' | 'club_energy' | 'funk_groove';

export type TransitionPreviewPhase =
  | 'idle'
  | 'karaoke_outro'
  | 'crossfading'
  | 'filler_playing'
  | 'announcing'
  | 'singer_cued'
  | 'completed';

export interface TransitionPreviewConfig {
  outgoingTitle: string;
  outgoingSinger: string;
  nextSinger: string;
  nextTitle: string;
  fillerGenre: 'lounge' | 'club_energy' | 'lofi' | 'funk_groove';
  crossfadeDurationSec: number;
  curve: CrossfadeCurve;
  playOutroStinger: boolean;
  stingerSound: 'cheer' | 'applause' | 'fanfare' | 'airhorn';
  intermissionDurationSec: number;
  announcementTemplate: string;
  duckFillerOnCall: boolean;
  previewAuditionOnly?: boolean; // true = private host preview bus, false = master stage
}

export interface VolumeNormalizationSettings {
  enabled: boolean;
  targetLoudnessDb: number; // e.g. -14 dB (Broadcast/LUFS target)
  compressorLimiter: boolean;
  maxBoostDb: number; // Max boost (e.g. 6 dB) to avoid boosting noise floor
  maxCutDb: number; // Max attenuation (e.g. -12 dB) for very loud tracks
}

export interface VolumeNormalizationStatus {
  enabled: boolean;
  targetLoudnessDb: number;
  karaokeRmsDb: number;
  fillerRmsDb: number;
  karaokeGainOffsetDb: number;
  fillerGainOffsetDb: number;
  isLimiting: boolean;
  loudnessDeltaDb: number; // Difference between karaoke and filler (0 dB = perfectly matched)
  isMatched: boolean;
}

export interface TransitionPreviewStatus {
  isActive: boolean;
  phase: TransitionPreviewPhase;
  elapsedSec: number;
  totalDurationSec: number;
  karaokeVolume: number; // 0 to 1
  fillerVolume: number; // 0 to 1
  crossfadeProgress: number; // 0 to 1
  announcementText: string;
  statusMessage: string;
  normalizationStatus?: VolumeNormalizationStatus;
}

export interface LibrarySeparationSettings {
  karaokeFolder: LibraryFolderConfig;
  musicFolder: LibraryFolderConfig;
  videoFolder?: LibraryFolderConfig;
  transitionRules: SingerFinishTransitionRules;
  ambientPlaylists: AmbientFillerPlaylist[];
  activeAmbientPlaylistId: string;
  lastUpdated: number;
}

export type MediaLibraryCategory = 'karaoke' | 'music' | 'video';

export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  format: TrackFormat;
  category?: MediaLibraryCategory;
  folderUrl: string;
  filePath: string;
  key?: string;
  bpm?: number;
  genre: string;
  era?: string;
  durationSec: number;
  source: MediaSourceType;
  databaseId: string;
  fileSizeBytes?: number;
  discId?: string;
  streamUrl?: string;
  youtubeId?: string;
  spotifyUri?: string;
  addedAt: number;
  isArchived?: boolean;
  archivedAt?: number;
  libraryRole?: LibraryRole;
}

export interface MediaDatabase {
  id: string;
  name: string;
  folderUrl: string;
  source: MediaSourceType;
  category?: MediaLibraryCategory;
  trackCount: number;
  lastSynced: number;
  formatCounts: {
    mp3: number;
    'cdg+mp3': number;
    zip: number;
    mp4: number;
    wav: number;
    avi?: number;
    wmv?: number;
    m4a?: number;
    flac?: number;
  };
  libraryRole?: LibraryRole;
  libraryCode?: string;
}

export interface MediaFolderNode {
  name: string;
  path: string;
  trackCount: number;
  directTrackCount: number;
  children: MediaFolderNode[];
}

export interface MediaDatabaseFolderTree {
  databaseId: string;
  name: string;
  source: MediaSourceType;
  folderUrl: string;
  libraryCode?: string;
  totalTracks: number;
  rootDirectTrackCount: number;
  children: MediaFolderNode[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  tracks?: MediaTrack[];
  createdAt: number;
  updatedAt?: number;
  targetDurationMin?: number;
  tags?: string[];
  sortMode?: string;
}

// --- SINGER HISTORY, VISITS & BADGES ---
export interface SingerBadge {
  id: string;
  name: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  description: string;
  unlockedAt?: number;
}

export interface SingerPerformance {
  id: string;
  songTitle: string;
  artist: string;
  keyShift: number;
  performedAt: number;
  upvotes: number;
  genre?: string;
  location?: string; // Venue or city where this track was performed
  notes?: string;
  rating?: number;
}

export interface SingerSavedSong {
  id: string;
  title: string;
  artist: string;
  youtubeId: string;
  streamUrl: string;
  thumbnailUrl?: string;
  durationSec?: number;
  playlistTitle?: string;
  playlistUrl?: string;
  keyShift?: number;
  addedAt: number;
}

export interface SingerProfile {
  id: string;
  username: string;
  visitsCount: number;
  followersCount: number;
  followers: string[]; // playerIds of followers
  performances: SingerPerformance[];
  savedSongs?: SingerSavedSong[];
  badges: SingerBadge[];
  avatarColor: string;
  location?: string; // Primary venue or favorite location (e.g. "Rusty Anchor Bar")
  venueHistory?: string[]; // All locations this singer has performed at
  email?: string;
  phone?: string;
  notes?: string;
  importedFrom?: 'compuhost' | 'karafun' | 'songbookdb' | 'karma' | 'openkj' | 'virtualdj' | 'csv_custom' | 'custom_csv' | 'json';
  importedAt?: number;
  activationCode?: string; // 6-digit unique claim code e.g. "CP-8492"
  claimQrUrl?: string; // Direct magic URL e.g. "https://showdrive.ca?claim=CP-8492"
  claimed?: boolean;
  claimedAt?: number;
  claimedByUserId?: string;
  emailOtp?: string;
  emailOtpExpiresAt?: number;
}

// --- SINGER & CUSTOMER DATA MIGRATION ---
export type MigrationSoftwarePreset =
  | 'auto'
  | 'compuhost'
  | 'karafun'
  | 'songbookdb'
  | 'karma'
  | 'openkj'
  | 'virtualdj'
  | 'custom_csv'
  | 'csv_custom'
  | 'json';

export interface ParsedSingerMigrationRecord {
  singerName: string;
  songTitle: string;
  artist?: string;
  location?: string;
  keyShift?: number;
  performedAt?: number;
  notes?: string;
  contact?: string;
  genre?: string;
  rating?: number;
}

export interface SingerMigrationSummary {
  totalRecords: number;
  uniqueSingers: number;
  uniqueLocations: string[];
  singersList: {
    username: string;
    location: string;
    songCount: number;
    sampleSongs: string[];
    activationCode?: string;
    claimQrUrl?: string;
  }[];
}

// --- HOST BROADCAST MESSAGING & SPECIALS ---
export interface HostAnnouncement {
  id: string;
  text: string;
  category: 'specials' | 'general' | 'karaoke' | 'trivia';
  active: boolean;
  timestamp: number;
}

// --- CUSTOM FX & MP4 VIDEO DROPS ---
export interface CustomFX {
  id: string;
  name: string;
  type: 'audio' | 'video';
  mediaUrl: string;
  format: 'mp3' | 'wav' | 'mp4';
  durationSec?: number;
  icon: string;
  addedBy: string;
  timestamp: number;
}

// --- SOUNDBOARD PADS & LYRIA AI SFX ASSIGNMENT ---
export interface SoundPadAssignment {
  id: string; // e.g. 'pad_1' through 'pad_8'
  label: string;
  icon: string;
  color: string;
  description: string;
  soundType: 'synth' | 'lyria' | 'custom';
  synthSoundId?: 'airhorn' | 'scratch' | 'cheer' | 'buzzer' | 'ding' | 'drumroll' | 'fanfare' | 'clock';
  audioUrl?: string; // base64 or audio data URL generated by Lyria or uploaded
  modelUsed?: 'lyria-3-clip-preview' | 'lyria-3-pro-preview';
  prompt?: string;
  durationSec?: number;
  assignedAt: number;
}

// --- REAL-TIME AUDIENCE POLLS ---
export interface LivePoll {
  id: string;
  question: string;
  options: string[];
  votes: number[]; // vote counts for each option index
  totalVotes: number;
  voters: Record<string, number>; // playerId -> optionIndex
  status: 'active' | 'closed';
  createdAt: number;
  closedAt?: number;
}

// --- SONG WISHLIST & 3-MONTH AI SEARCH AGENT ---
export interface AiSearchCheck {
  timestamp: number;
  source: string; // e.g. 'Karaoke Cloud Library', 'YouTube Karaoke Index', 'Drive Stems Vault'
  matchFound: boolean;
  matchTitle?: string;
  matchFormat?: 'cdg+mp3' | 'zip' | 'mp4' | 'mp3' | 'wav';
  statusNote: string;
  confidence: number; // 0 - 100
  downloadUrl?: string;
}

export interface SongWishlistRequest {
  id: string;
  songTitle: string;
  artist: string;
  preferredFormat: 'karaoke' | 'music' | 'any';
  notes?: string;
  requestedBy: string;
  requestedById: string;
  userRole: 'host' | 'player' | 'guest';
  requestedAt: number;
  status: 'pending' | 'searching' | 'available' | 'acquired';
  aiSearchHistory: AiSearchCheck[];
  lastSearchAt?: number;
  nextScheduledSearchAt: number; // runs once every 2 weeks
  expiresAt: number; // 3 months duration
  searchScheduleNote: string; // "Searching every 2 weeks for 3 months"
  upvotes: number;
  upvotedBy: string[];
  acquiredTrackId?: string;
}

// --- SOCIAL PAGE: CONNECTING DJS/HOSTS & FANS/PERFORMERS ---
export interface SocialProfile {
  id: string;
  name: string;
  handle: string;
  role: 'dj_host' | 'karaoke_performer' | 'fan';
  bio: string;
  avatarColor: string;
  verified?: boolean;
  location?: string;
  genres: string[];
  followersCount: number;
  followingCount: number;
  followers: string[]; // user IDs
  badges?: string[];
  topSongs?: string[];
  upcomingEvents?: string[];
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorRole: 'dj_host' | 'karaoke_performer' | 'fan';
  authorAvatarColor: string;
  content: string;
  timestamp: number;
  likes: number;
  likedBy: string[];
  type: 'shoutout' | 'set_announcement' | 'performance_clip' | 'song_request_hype';
  songTag?: string;
  badgeAwarded?: string;
}

// --- AUTOPILOT ENGINE & ROTATION INTERSTITIALS ---
export type BackgroundFillerGenre = 'lofi' | 'lounge' | 'club_energy' | 'funk_groove';

// --- VIRTUAL HOST & AUDIBLE ANNOUNCEMENTS ENGINE ---
export interface VirtualHostConfig {
  enabled: boolean;
  voicePersona: 'hype_mc' | 'smooth_lounge' | 'radio_dj' | 'rock_announcer';
  voiceName: string; // 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr'
  speakOnSingerCall: boolean; // announce when calling a singer to mic
  speakOnSongStart: boolean; // announce when song starts
  speakOnSongEnd: boolean; // hype reaction when song completes
  speakOnTriviaStart: boolean; // announce trivia battle round
  speakOnAdBreak: boolean; // announce venue specials
  useLyriaStingers: boolean; // play Lyria musical stings alongside host announcements
  lastAnnouncementAudioUrl?: string;
  lastAnnouncementText?: string;
  lastAnnouncedAt?: number;
}

export interface AutopilotConfig {
  enabled: boolean;
  songsBeforeTrivia: number; // e.g. 1, 2, 3, 5, 0 (disabled)
  songsBeforeAd: number; // e.g. 2, 4, 6, 0 (disabled)
  songsCompletedSinceTrivia: number;
  songsCompletedSinceAd: number;
  readyTimeoutSec: number; // default 60s
  pauseLimitMinutes: number; // default 10 minutes
  backgroundMusicPlaying: boolean;
  backgroundGenre: BackgroundFillerGenre;
  activePlaylistName: string;
  sidechainMicActive: boolean;
  talkoverDuckingActive: boolean;
  duckingAmountPercent: number; // default 80% (0-100)
  fadeOutDurationSec: number; // selectable fade out range from 8 seconds to 1 second
  statusMessage: string;
  virtualHost: VirtualHostConfig;
}

// --- SINGER FORTUNE WHEEL GAME TYPES ---
export interface WheelPrizeTier {
  tierNumber: number; // 1 to 5
  name: string;
  valueEstimate: string;
  badge: string; // e.g. "Bronze", "Silver", "Gold", "Platinum", "Grand Finale"
  color: string;
  icon: string;
  description: string;
}

export interface WheelWinner {
  id: string;
  roundNumber: number;
  singerId: string;
  singerName: string;
  prizeTier: number;
  prizeName: string;
  prizeValue: string;
  prizeIcon: string;
  wonAt: number;
}

export interface WheelCandidate {
  singerId: string;
  singerName: string;
  avatarColor?: string;
  songTitle?: string;
  hasWonTonight: boolean;
}

export type WheelGameStatus = 'idle' | 'selecting_spinner' | 'waiting_for_spin' | 'spinning' | 'landed' | 'winner_declared';

export interface WheelGameState {
  status: WheelGameStatus;
  roundNumber: number; // current round (1 to totalRounds)
  totalRounds: number;
  currentPrize: WheelPrizeTier;
  prizeLadder: WheelPrizeTier[];
  chosenSpinner: {
    singerId: string;
    singerName: string;
    chosenAt: number;
  } | null;
  candidates: WheelCandidate[];
  targetSliceIndex: number;
  winningCandidate: WheelCandidate | null;
  rotationDegrees: number;
  spinDurationMs: number;
  startedSpinAt?: number;
  nightWinners: WheelWinner[];
  isFinalRound?: boolean; // When true, wheel contains all previous round winners and is spun by the Host
  finalGrandChampion?: WheelWinner | null;
  lastUpdated: number;
}

// --- MONTHLY CHAMPIONSHIP & PRIZE SYSTEM ---
export interface MonthlyPrize {
  rank: number; // 1, 2, 3
  title: string;
  reward: string;
  valueEstimate: string;
  badge: string;
  color: string;
  icon: string;
  description: string;
}

export interface MonthlyPlayerEntry {
  userId: string;
  username: string;
  avatarSeed: string;
  role: UserRole;
  monthlyPoints: number;
  triviaWins: number;
  contestsWon: number;
  rank: number;
  isLeader: boolean;
  streakHigh: number;
}

export interface PastMonthlyChampion {
  month: string;
  winnerName: string;
  winnerId: string;
  totalPoints: number;
  prizeAwarded: string;
  badge: string;
}

export interface MonthlyChampionshipState {
  currentMonth: string;
  endsAt: number;
  prizes: MonthlyPrize[];
  monthlyLeaderboard: MonthlyPlayerEntry[];
  pastChampions: PastMonthlyChampion[];
  rulesSummary: string;
  sponsorName?: string;
  lastUpdated: number;
}

// --- KARAOKE COMPETITION ENGINE TYPES ---
export interface CompetitionJudge {
  id: string; // 'judge_1'..'judge_5'
  judgeNumber: number; // 1 to 5
  name: string;
  title: string;
  assignedUserId?: string; // Player ID of assigned signed-in user or client
  assignedUsername?: string;
  isAssigned: boolean;
  avatar?: string;
}

export interface CompetitionRound {
  roundNumber: number;
  name: string;
  vocalGenre: string;
  description: string;
  timeLimitSec: number;
  advanceCount: number;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface ContestantJudgeScore {
  pitch: number; // 1-10
  tone: number; // 1-10
  stagePresence: number; // 1-10
  songChoice: number; // 1-10
  average: number; // 1-10
  comments?: string;
  submittedAt: number;
}

export interface ContestantEntry {
  id: string;
  singerId: string;
  singerName: string;
  avatarSeed: string;
  songTitle: string;
  artist: string;
  vocalGenre: string;
  roundNumber: number;
  status: 'registered' | 'on_deck' | 'performing' | 'judged' | 'advanced' | 'eliminated' | 'champion';
  crowdRatings: Record<string, number>; // anonymous voterId -> rating (1-10)
  crowdScoreAverage: number; // 1.0 - 10.0
  crowdVotesCount: number;
  judgeScores: Record<string, ContestantJudgeScore>; // judgeId -> score
  judgeScoreAverage: number; // 1.0 - 10.0
  finalCombinedScore: number; // 0 - 100 scaled (e.g. 60% Judge + 40% Crowd)
  stageNotes?: string;
}

export interface CompetitionPrize {
  place: number;
  title: string;
  reward: string;
  valueEstimate: string;
  icon: string;
  color: string;
}

export interface CompetitionRules {
  text: string;
  lastGeneratedAt: number;
  sharedWithEntrants: boolean;
  version: number;
}

export type CompetitionStatus = 'idle' | 'round_active' | 'performer_live' | 'judging_open' | 'round_recap' | 'completed';

export interface KaraokeCompetition {
  id: string;
  title: string;
  status: CompetitionStatus;
  currentRoundIndex: number;
  rounds: CompetitionRound[];
  availableGenres: string[];
  contestants: ContestantEntry[];
  currentPerformerId: string | null;
  judges: CompetitionJudge[]; // Up to 5 judges
  scoringWeight: {
    judgePercent: number; // default 60
    crowdPercent: number; // default 40
  };
  prizes: CompetitionPrize[];
  rules: CompetitionRules;
  lastUpdated: number;
}

// --- VENUE MANAGEMENT, DEDICATED SONGS, SINGERS & PROMOTIONS ---
export interface VenuePromotion {
  id: string;
  title: string;
  description: string;
  category: 'drinks' | 'food' | 'vip' | 'event' | 'specials';
  discountCode?: string;
  badgeTag: string; // e.g. "Happy Hour", "Performer Perk", "VIP Night"
  active: boolean;
  createdAt: number;
}

export interface VenueSinger {
  id: string;
  username: string;
  avatarColor?: string;
  visitCount: number;
  topGenre?: string;
  favoriteSongs: string[];
  badge: string;
  lastVisit: number;
}

export interface VenueSong {
  id: string;
  title: string;
  artist: string;
  genre: string;
  isHouseFavorite?: boolean;
  popularityScore?: number;
}

export interface Venue {
  id: string;
  name: string;
  code: string; // Room code e.g. "PULSE", "NEON", "ROOF"
  libraryCode?: string; // Isolated Library Code (e.g. "LIB-PUB2" or computer code "PC-4K9M")
  address: string;
  city?: string;
  themeColor: 'purple' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'indigo';
  ownerId: string;
  ownerName: string;
  songList: SongRequest[]; // Active queue dedicated to this venue
  catalogTracks: VenueSong[]; // Dedicated catalog tracks / favorites for this venue
  singerList: VenueSinger[]; // Dedicated regular singers at this venue
  promotions: VenuePromotion[]; // Dedicated specials/promotions for this venue
  createdAt: number;
  updatedAt: number;
}

// --- MUSIC BINGO GAME ENGINE & PROMOTIONS AUDIT TYPES ---
export interface MusicBingoTrack {
  id: string;
  title: string;
  artist: string;
  releaseYear: number;
  genre: string;
  audioHint?: string;
}

export interface MusicBingoGenreTheme {
  id: string;
  name: string;
  eraLabel: string;
  description: string;
  icon: string;
  color: string;
  tracks: MusicBingoTrack[];
}

export interface MusicBingoCell {
  id: string;
  row: number; // 0 to 4
  col: number; // 0 to 4
  letter: 'B' | 'I' | 'N' | 'G' | 'O';
  songId?: string;
  title: string;
  artist: string;
  isFreeSpace: boolean;
  isDaubed: boolean;
  daubedAt?: number;
}

export interface MusicBingoCard {
  id: string;
  playerId: string;
  playerUsername: string;
  roundNumber: number;
  cardIndex: number; // 0 = Free card, 1+ = Extra purchased cards
  themeId: string;
  themeName: string;
  cells: MusicBingoCell[]; // 25 cells (5x5)
  isWinner: boolean;
  winningPattern?: 'line' | 'four_corners' | 'x_pattern' | 'blackout';
  claimedAt?: number;
  verifiedAt?: number;
  costPoints: number; // 0 for free, 200 for extra
}

export interface MusicBingoCalledSong {
  songId: string;
  title: string;
  artist: string;
  letter: 'B' | 'I' | 'N' | 'G' | 'O';
  roundNumber: number;
  calledAt: number;
  audioHint?: string;
  callNumber: number;
}

export interface MusicBingoClaim {
  id: string;
  cardId: string;
  playerId: string;
  playerUsername: string;
  roundNumber: number;
  pattern: 'line' | 'four_corners' | 'x_pattern' | 'blackout';
  claimedAt: number;
  verified: boolean;
  verifiedAt?: number;
  pointsAwarded: number;
}

export type MusicBingoStatus = 'idle' | 'round_active' | 'song_calling' | 'winner_declared' | 'round_recap';

export interface MusicBingoGameState {
  id: string;
  status: MusicBingoStatus;
  roundNumber: number;
  totalRounds: number;
  currentTheme: MusicBingoGenreTheme;
  availableThemes: MusicBingoGenreTheme[];
  calledSongs: MusicBingoCalledSong[];
  currentSong: MusicBingoCalledSong | null;
  extraCardCostPoints: number; // 200 pts default
  cards: Record<string, MusicBingoCard[]>; // Keyed by playerId -> array of cards
  claims: MusicBingoClaim[];
  roundWinners: MusicBingoClaim[];
  lastUpdated: number;
}

// --- SINGO BINGO (LONG-RUNNING PROGRESSIVE KARAOKE JACKPOT BINGO) ---
export interface SingoBingoCell {
  id: string;
  row: number; // 0 to 4
  col: number; // 0 to 4
  letter: 'B' | 'I' | 'N' | 'G' | 'O' | 'S';
  title: string;
  artist: string;
  genre?: string;
  era?: string;
  isFreeSpace: boolean;
  isBlotted: boolean;
  blottedAt?: number;
  blottedBySinger?: string;
  blottedBySongTitle?: string;
}

export interface SingoBingoWinner {
  id: string;
  singerName: string;
  winningSongTitle: string;
  winningSongArtist: string;
  wonAt: number;
  pattern: 'line' | 'four_corners' | 'x_pattern' | 'blackout';
  jackpotAmount: number;
  poolCurrency: string;
  monthName: string;
  venueName?: string;
}

export interface SingoBingoPoolConfig {
  seedAmount: number; // Starting seed e.g. $100
  nightlyContribution: number; // Amount added each karaoke night e.g. $25
  currentPoolAmount: number; // Total progressive jackpot pool e.g. $375
  nightsAccumulated: number; // Number of karaoke sessions that added to pool e.g. 11
  poolCurrency: string; // '$' | 'USD' | 'Venue Gift Card'
  targetPattern: 'any_line' | 'horizontal_only' | 'four_corners' | 'x_pattern' | 'blackout';
}

export interface SingoBingoRecentBlot {
  cellId: string;
  letter: 'S' | 'I' | 'N' | 'G' | 'O' | 'B';
  songTitle: string;
  artist: string;
  singerName: string;
  timestamp: number;
}

export interface SingoBingoGameState {
  id: string;
  status: 'active' | 'jackpot_won' | 'paused';
  monthLabel: string; // e.g. "November 2026 Monthly Jackpot"
  seasonNumber: number;
  pool: SingoBingoPoolConfig;
  grid: SingoBingoCell[]; // 25 cells (5x5)
  totalSecretSongs: number; // 24 secret tracks + 1 center free space
  blottedCount: number;
  recentBlots: SingoBingoRecentBlot[];
  lastWinner: SingoBingoWinner | null;
  history: SingoBingoWinner[];
  lastUpdated: number;
}

// Aliases for Singer Bingo Jackpot
export type SingerBingoJackpotCell = SingoBingoCell;
export type SingerBingoJackpotWinner = SingoBingoWinner;
export type SingerBingoJackpotPoolConfig = SingoBingoPoolConfig;
export type SingerBingoJackpotRecentBlot = SingoBingoRecentBlot;
export type SingerBingoJackpotGameState = SingoBingoGameState;

// --- PROMOTIONS, VENUE DEALS & TAX AUDIT RECEIPTS ---
export interface VenueDeal {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  discountType: 'percentage' | 'fixed_dollar' | 'free_item' | 'game_pass';
  discountValue: string; // e.g. "10% Off Food", "$20 Bar Voucher", "Free Craft Beer"
  estimatedDollarValue: number;
  category: 'food' | 'drinks' | 'vip' | 'game';
  icon: string;
  badge: string;
}

export interface PromotionsReceipt {
  id: string; // e.g. "REC-2026-10-8921"
  timestamp: number;
  dateString: string;
  memberId: string;
  memberName: string;
  dealId: string;
  dealTitle: string;
  discountDescription: string;
  pointsSpent: number;
  estimatedDollarValue: number;
  venueId: string;
  venueName: string;
  tableNumber?: string;
  verificationHash: string;
  status: 'verified_active' | 'redeemed_at_register';
  redeemedAt?: number;
}

// --- HOST WEBCAM & MULTI-SOURCE VIDEO BROADCAST ENGINE ---
export type WebcamSourceType = 'usb_webcam' | 'obs_virtual_cam' | 'url_stream';
export type WebcamDisplayMode = 'pip_corner' | 'side_by_side' | 'full_stage_background' | 'host_only_confidence';
export type WebcamPipPosition = 'bottom_right' | 'top_right' | 'bottom_left' | 'top_left';
export type WebcamPipSize = 'small' | 'medium' | 'large';
export type WebcamStageFilter = 'none' | 'stage_glow' | 'vintage' | 'cyberpunk' | 'monochrome' | 'warm_venue';

export interface HostWebcamConfig {
  enabled: boolean;
  sourceType: WebcamSourceType;
  deviceId?: string; // USB Camera or OBS device ID
  deviceName?: string; // e.g. "OBS Virtual Camera", "Logitech Brio 4K", "Integrated Camera"
  streamUrl?: string; // e.g. "https://...", "http://192.168.1.120:8080/video", "rtsp://...", or YouTube/Twitch live embed
  isMirrored: boolean; // horizontally mirror selfie angle
  displayMode: WebcamDisplayMode;
  pipPosition: WebcamPipPosition;
  pipSize: WebcamPipSize;
  opacity: number; // 0.1 to 1.0 (default 1.0)
  aspectRatio: '16:9' | '4:3' | '1:1';
  resolution: '1080p' | '720p' | '480p';
  frameRate: 30 | 60;
  isObsDetected: boolean;
  activeFilter: WebcamStageFilter;
  audioMuted: boolean;
  broadcastToAudience: boolean; // Show on Big Screen Audience Display
  broadcastToGuests: boolean; // Stream to Mobile Guest consoles
  lastSnapshotUrl?: string;
  updatedAt?: number;
}

export type LiveStreamMasterMode = 'venue' | 'dj' | 'games';
export type LiveStreamBackdropMode = 'studio_dark' | 'transparent' | 'chroma_green' | 'chroma_blue';
export type LiveStreamAudioRouting = 'host_studio' | 'obs_stage';

export interface LiveStreamGiftGoal {
  enabled: boolean;
  title: string;
  giftLabel: string;
  currentCount: number;
  targetCount: number;
  rewardText: string;
}

export interface LiveStreamShoutout {
  id: string;
  viewerName: string;
  message: string;
  badge: string;
  createdAt: number;
  expiresAt: number;
}

export interface LiveStreamTicker {
  enabled: boolean;
  text: string;
  speed: 'slow' | 'normal' | 'fast';
}

export type LiveStreamChatSource = 'viewer' | 'tiktok' | 'host' | 'gift';

export interface LiveStreamChatMessage {
  id: string;
  senderName: string;
  senderHandle?: string;
  text: string;
  source: LiveStreamChatSource;
  badge?: string;
  createdAt: number;
  acknowledged?: boolean;
  acknowledgedAt?: number;
  pinned?: boolean;
}

export interface LiveStreamOverlayFlags {
  showNowPlaying: boolean;
  showUpNext: boolean;
  showQrJoin: boolean;
  showGiftGoal: boolean;
  showActiveGame: boolean;
  showStreamHeader: boolean;
  showLiveChat?: boolean;
}

export interface LiveStreamStudioState {
  masterMode: LiveStreamMasterMode;
  streamTitle: string;
  hostHandle: string;
  backdropMode: LiveStreamBackdropMode;
  audioRouting: LiveStreamAudioRouting;
  giftGoal: LiveStreamGiftGoal;
  activeShoutout: LiveStreamShoutout | null;
  ticker: LiveStreamTicker;
  overlays: LiveStreamOverlayFlags;
  chatMessages?: LiveStreamChatMessage[];
  updatedAt: number;
}

export interface RoomState {
  roomCode: string;
  hostName: string;
  activeMode: 'mixed' | 'karaoke' | 'trivia' | 'competition' | 'music_bingo' | 'singo_bingo';
  currentSong: SongRequest | null;
  songQueue: SongRequest[];
  triviaState: TriviaState;
  leaderboard: PlayerScore[];
  connectedClientsCount: number;
  recentReactions: LiveReaction[];
  activeAnnouncement: HostAnnouncement | null;
  singerProfiles: Record<string, SingerProfile>;
  activeVideoFx: CustomFX | null;
  customFxList: CustomFX[];
  activePoll: LivePoll | null;
  songWishlist: SongWishlistRequest[];
  socialPosts: SocialPost[];
  autopilotConfig: AutopilotConfig;
  soundPads: SoundPadAssignment[];
  wheelGameState: WheelGameState;
  monthlyChampionship: MonthlyChampionshipState;
  karaokeCompetition: KaraokeCompetition;
  musicBingoState?: MusicBingoGameState;
  singoBingoState?: SingoBingoGameState;
  singerBingoJackpotState?: SingerBingoJackpotGameState;
  promotionsReceipts?: PromotionsReceipt[];
  activeVenueId?: string;
  activeVenue?: Venue;
  venuesList?: Venue[];
  hostWebcamConfig?: HostWebcamConfig;
  venueTimeOffsetMs?: number;
  playedGamesToday?: string[];
  liveStreamStudio?: LiveStreamStudioState;
  vdjStageState?: VdjStageState;
  liveEngineerOffer?: EngineerLiveOfferBroadcast | null;
}

export type ClientConsoleView = 'landing' | 'host' | 'stage' | 'guest' | 'social' | 'kiosk';

// WebSocket message payloads
export type WsMessage =
  | { type: 'ROOM_STATE'; payload: RoomState }
  | { type: 'JOIN_ROOM'; payload: { roomCode: string; username: string; role: UserRole; playerId: string } }
  | { type: 'SUBMIT_SONG'; payload: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'> }
  | { type: 'UPDATE_SONG_STATUS'; payload: { songId: string; status: SongStatus } }
  | { type: 'LOAD_TO_DECK'; payload: { songId?: string; song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>; autoplay?: boolean } }
  | { type: 'REORDER_QUEUE'; payload: { songId: string; direction: 'up' | 'down' } }
  | { type: 'UPVOTE_SONG'; payload: { songId: string; playerId: string } }
  | { type: 'REMOVE_SONG'; payload: { songId: string } }
  | {
      type: 'START_TRIVIA';
      payload: {
        topic?: TriviaTopic;
        era?: EraTarget;
        questionId?: string;
        customTopic?: string;
        difficulty?: 'mixed' | 'easy' | 'medium' | 'hard';
      };
    }
  | { type: 'CLEAR_TRIVIA_DECK'; payload?: Record<string, never> }
  | { type: 'SUBMIT_ANSWER'; payload: { playerId: string; username: string; questionId: string; optionIndex: number; timeElapsedMs: number } }
  | { type: 'REVEAL_ANSWER'; payload: {} }
  | { type: 'NEXT_ROUND'; payload: {} }
  | { type: 'RESET_TRIVIA'; payload: {} }
  | { type: 'TRIGGER_SOUND'; payload: { sound: SoundEffectTrigger['name'] } }
  | { type: 'TRIGGER_SOUND_PAD'; payload: { padId: string; audioUrl?: string; label?: string; synthSoundId?: SoundEffectTrigger['name']; sound?: SoundEffectTrigger['name'] } }
  | { type: 'ASSIGN_SOUND_PAD'; payload: { padId: string; assignment: Partial<SoundPadAssignment> } }
  | { type: 'RESET_SOUND_PADS'; payload: {} }
  | { type: 'SEND_REACTION'; payload: { emoji: string; sender: string } }
  | { type: 'SET_MODE'; payload: { mode: RoomState['activeMode'] } }
  | { type: 'UPDATE_LIVE_STREAM_STUDIO'; payload: Partial<LiveStreamStudioState> }
  | { type: 'INCREMENT_STREAM_GIFT_GOAL'; payload: { delta: number; reset?: boolean } }
  | { type: 'TRIGGER_STREAM_SHOUTOUT'; payload: { viewerName: string; message: string; badge?: string; durationSec?: number } }
  | { type: 'CLEAR_STREAM_SHOUTOUT'; payload: {} }
  | {
      type: 'SEND_STREAM_CHAT';
      payload: {
        id?: string;
        senderName: string;
        senderHandle?: string;
        text: string;
        source?: LiveStreamChatSource;
        badge?: string;
      };
    }
  | {
      type: 'ACKNOWLEDGE_STREAM_CHAT';
      payload: {
        messageId: string;
        acknowledged?: boolean;
        pin?: boolean;
        triggerShoutout?: boolean;
      };
    }
  | { type: 'DELETE_STREAM_CHAT'; payload: { messageId: string } }
  | { type: 'CLEAR_STREAM_CHAT'; payload: {} }
  | { type: 'UPDATE_VDJ_STAGE'; payload: Partial<VdjStageState> }
  | { type: 'SET_ANNOUNCEMENT'; payload: { text: string; category: HostAnnouncement['category'] } }
  | { type: 'CLEAR_ANNOUNCEMENT'; payload: {} }
  | { type: 'RECORD_PROFILE_VISIT'; payload: { singerId: string; visitorId: string } }
  | { type: 'TOGGLE_FOLLOW_SINGER'; payload: { singerId: string; followerId: string } }
  | { type: 'TRIGGER_CUSTOM_FX'; payload: { fx: CustomFX } }
  | { type: 'DISMISS_VIDEO_FX'; payload: {} }
  | { type: 'ADD_CUSTOM_FX'; payload: { fx: CustomFX } }
  | { type: 'DELETE_CUSTOM_FX'; payload: { fxId: string } }
  | { type: 'START_POLL'; payload: { question: string; options: string[] } }
  | { type: 'VOTE_POLL'; payload: { playerId: string; optionIndex: number } }
  | { type: 'CLOSE_POLL'; payload: {} }
  | { type: 'CLEAR_POLL'; payload: {} }
  | { type: 'SUBMIT_WISHLIST_REQUEST'; payload: { songTitle: string; artist: string; preferredFormat: 'karaoke' | 'music' | 'any'; notes?: string; requestedBy: string; requestedById: string; userRole: 'host' | 'player' | 'guest' } }
  | { type: 'UPVOTE_WISHLIST'; payload: { wishlistId: string; playerId: string } }
  | { type: 'TRIGGER_AI_WISHLIST_SEARCH'; payload: { wishlistId: string } }
  | { type: 'ACQUIRE_WISHLIST_TRACK'; payload: { wishlistId: string } }
  | { type: 'SUBMIT_SOCIAL_POST'; payload: { authorId: string; authorName: string; authorHandle: string; authorRole: 'dj_host' | 'karaoke_performer' | 'fan'; authorAvatarColor: string; content: string; type: SocialPost['type']; songTag?: string } }
  | { type: 'LIKE_SOCIAL_POST'; payload: { postId: string; userId: string } }
  | { type: 'SET_AUTOPILOT_CONFIG'; payload: Partial<AutopilotConfig> }
  | { type: 'SINGER_CONFIRM_READY'; payload: { songId: string; playerId?: string } }
  | { type: 'RESUME_PAUSED_SONG'; payload: { songId: string } }
  | { type: 'SKIP_CALLING_SINGER'; payload: { songId: string } }
  | { type: 'SET_MIC_TALKOVER'; payload: { active: boolean } }
  | { type: 'VIRTUAL_HOST_SPEAK'; payload: { text: string; audioUrl?: string; cueType: string; timestamp: number } }
  | { type: 'SET_VIRTUAL_HOST_CONFIG'; payload: Partial<VirtualHostConfig> }
  | { type: 'TRIGGER_VIRTUAL_HOST_CUE'; payload: { cueType: string; customText?: string } }
  | { type: 'START_WHEEL_GAME'; payload: { roundNumber?: number; isFinalRound?: boolean } }
  | { type: 'CHOOSE_WHEEL_SPINNER'; payload: { singerId?: string } }
  | { type: 'SPIN_WHEEL'; payload: { initiatedBy: string } }
  | { type: 'RESET_WHEEL_GAME'; payload: { resetNightWinners?: boolean } }
  | { type: 'UPDATE_WHEEL_PRIZES'; payload: { prizeLadder: WheelPrizeTier[] } }
  | { type: 'SUBMIT_CROWD_RATING'; payload: { contestantId: string; rating: number; voterId: string } }
  | { type: 'SUBMIT_JUDGE_SCORE'; payload: { contestantId: string; judgeId: string; pitch: number; tone: number; stagePresence: number; songChoice: number; comments?: string } }
  | { type: 'ASSIGN_COMPETITION_JUDGE'; payload: { judgeNumber: number; userId?: string; username?: string; title?: string } }
  | { type: 'SET_COMPETITION_PERFORMER'; payload: { contestantId: string | null } }
  | { type: 'UPDATE_COMPETITION_STATUS'; payload: { status: CompetitionStatus } }
  | { type: 'ADVANCE_COMPETITION_ROUND'; payload: { roundIndex: number; advancedContestantIds: string[] } }
  | { type: 'UPDATE_COMPETITION_PRIZES'; payload: { prizes: CompetitionPrize[] } }
  | { type: 'UPDATE_COMPETITION_RULES'; payload: { text: string; shareWithEntrants?: boolean } }
  | { type: 'GENERATE_COMPETITION_RULES'; payload: { style?: 'tournament' | 'lounge' | 'battle' } }
  | { type: 'ADD_COMPETITION_CONTESTANT'; payload: { singerId: string; singerName: string; songTitle: string; artist: string; vocalGenre: string } }
  | { type: 'UPDATE_MONTHLY_PRIZES'; payload: { prizes: MonthlyPrize[] } }
  | { type: 'RESET_MONTHLY_SEASON'; payload: {} }
  | { type: 'CREATE_VENUE'; payload: { name: string; code: string; libraryCode?: string; address?: string; city?: string; themeColor?: Venue['themeColor']; ownerId?: string; ownerName?: string } }
  | { type: 'SELECT_VENUE'; payload: { venueId: string } }
  | { type: 'UPDATE_VENUE'; payload: { venueId: string; updates: Partial<Venue> } }
  | { type: 'DELETE_VENUE'; payload: { venueId: string } }
  | { type: 'ADD_VENUE_PROMOTION'; payload: { venueId: string; promotion: Omit<VenuePromotion, 'id' | 'createdAt'> } }
  | { type: 'TOGGLE_VENUE_PROMOTION'; payload: { venueId: string; promotionId: string; active: boolean } }
  | { type: 'DELETE_VENUE_PROMOTION'; payload: { venueId: string; promotionId: string } }
  | { type: 'ADD_VENUE_CATALOG_SONG'; payload: { venueId: string; song: Omit<VenueSong, 'id'> } }
  | { type: 'REMOVE_VENUE_CATALOG_SONG'; payload: { venueId: string; songId: string } }
  | { type: 'ADD_VENUE_SINGER'; payload: { venueId: string; singer: Omit<VenueSinger, 'id' | 'lastVisit'> } }
  | { type: 'START_BINGO_ROUND'; payload: { roundNumber?: number; themeId?: string } }
  | { type: 'CALL_BINGO_SONG'; payload: { songId: string; letter?: 'B' | 'I' | 'N' | 'G' | 'O' } }
  | { type: 'GENERATE_BINGO_CARD'; payload: { playerId: string; playerUsername: string; isExtraCard?: boolean } }
  | { type: 'DAUB_BINGO_CELL'; payload: { playerId: string; cardId: string; cellId: string } }
  | { type: 'CLAIM_BINGO'; payload: { playerId: string; playerUsername: string; cardId: string; pattern?: string } }
  | { type: 'VERIFY_BINGO'; payload: { claimId: string; approved: boolean; pointsAwarded?: number } }
  | { type: 'RESET_BINGO_GAME'; payload: {} }
  | { type: 'ADVANCE_BINGO_ROUND'; payload: { nextThemeId?: string } }
  | { type: 'UPDATE_SINGER_BINGO_JACKPOT'; payload: Partial<SingoBingoGameState> }
  | { type: 'ANNOUNCE_SINGER_BINGO_JACKPOT_WINNER'; payload: { winnerName: string; amountWon?: string; patternName?: string; songTitle?: string; amount?: number } }
  | { type: 'CLAIM_MONTHLY_BONUS_POINTS'; payload: { playerId: string; username: string } }
  | { type: 'REDEEM_VENUE_POINTS_DEAL'; payload: { playerId: string; username: string; dealId: string; tableNumber?: string } }
  | { type: 'MARK_RECEIPT_REDEEMED'; payload: { receiptId: string } }
  | { type: 'CLEAR_NIGHT_PROMOTIONS_RECEIPTS'; payload: {} }
  | { type: 'MIGRATE_SINGER_PROFILES'; payload: { rawText?: string; softwarePreset?: MigrationSoftwarePreset; fallbackVenue?: string; records?: any[]; mergeStrategy?: 'merge' | 'replace' | 'skip_existing' } }
  | { type: 'CLAIM_SINGER_PROFILE'; payload: { code?: string; otp?: string; userId?: string; guestName?: string } }
  | { type: 'UPDATE_HOST_WEBCAM'; payload: Partial<HostWebcamConfig> }
  | { type: 'SET_VENUE_TIME_OFFSET'; payload: { offsetMs: number } }
  | { type: 'RECORD_PLAYED_GAME'; payload: { gameId: string } }
  | { type: 'RESET_PLAYED_GAMES'; payload: {} }
  | { type: 'ADD_SONG_TO_SINGER_PROFILE'; payload: { singerId: string; song: { songTitle: string; artist: string; keyShift?: number; genre?: string; location?: string } } }
  | { type: 'REMOVE_SONG_FROM_SINGER_PROFILE'; payload: { singerId: string; performanceId: string } }
  | { type: 'APPLY_SMART_AUTOFILL'; payload: { tracks: Array<{ songTitle: string; artist: string; genre: string; era?: string; recommendedKeyShift?: number; notes?: string }> } }
  | { type: 'PING'; payload: {} }
  | { type: 'PONG'; payload: {} };

// --- HARDWARE MIDI CONTROLLER INTEGRATION ---
export type MidiControllerPresetId =
  | 'pioneer_ddj_flx4'
  | 'pioneer_ddj_400'
  | 'numark_mixtrack_pro_fx'
  | 'hercules_inpulse_300'
  | 'denon_mc4000'
  | 'generic_learn';

export type MidiControlAction =
  | 'crossfader'
  | 'deck_a_play_pause'
  | 'deck_b_play_pause'
  | 'deck_a_volume'
  | 'deck_b_volume'
  | 'master_volume'
  | 'mic_talkover_duck'
  | 'cue_deck_a'
  | 'cue_deck_b'
  | 'pad_1_airhorn'
  | 'pad_2_scratch'
  | 'pad_3_cheer'
  | 'pad_4_buzzer'
  | 'pad_5_ding'
  | 'pad_6_drumroll'
  | 'pad_7_fanfare'
  | 'pad_8_clock'
  | 'next_singer_call'
  | 'key_shift_up'
  | 'key_shift_down'
  | 'key_shift_reset'
  | 'spin_wheel'
  | 'start_trivia'
  | 'virtual_host_announcement'
  | 'deck_a_eq_high'
  | 'deck_a_eq_mid'
  | 'deck_a_eq_low'
  | 'deck_b_eq_high'
  | 'deck_b_eq_mid'
  | 'deck_b_eq_low'
  | 'emergency_fade_dj'
  | 'vdj_toggle';

export interface MidiMappingRule {
  action: MidiControlAction;
  name: string;
  category: 'deck' | 'pads' | 'audio' | 'games' | 'karaoke';
  statusByte: number; // e.g. 144 for noteOn, 176 for controlChange
  data1: number; // note or CC number
  channel?: number; // 0-15
  isContinuous?: boolean; // faders / knobs (0-127) vs momentary buttons
  description: string;
}

export interface MidiControllerPreset {
  id: MidiControllerPresetId;
  name: string;
  brand: string;
  imageIcon: string;
  description: string;
  mappings: MidiMappingRule[];
}

export interface ConnectedMidiDevice {
  id: string;
  name: string;
  manufacturer?: string;
  state: 'connected' | 'disconnected';
  connection: 'open' | 'closed' | 'pending';
}

// --- MULTIMEDIA STREAM DECK POWERHOUSE TYPES ---
export type StreamDeckPageId =
  | 'cues'
  | 'soundboard'
  | 'games'
  | 'visual_fx'
  | 'specials'
  | 'midi_bridge';

export interface StreamDeckKeyDefinition {
  id: string;
  page: StreamDeckPageId;
  label: string;
  subLabel?: string;
  icon: string;
  color: string;
  activeGlowColor?: string;
  hotkey?: string;
  midiAction?: MidiControlAction;
  badge?: string;
  isActive?: boolean;
  actionType:
    | 'TRIGGER_SOUND'
    | 'TRIGGER_FX'
    | 'PLAY_PAUSE'
    | 'MIC_DUCK'
    | 'NEXT_SINGER'
    | 'SKIP_SONG'
    | 'START_TRIVIA'
    | 'SPIN_WHEEL'
    | 'START_BINGO'
    | 'ANNOUNCEMENT'
    | 'VIRTUAL_HOST_CUE'
    | 'TOGGLE_WEBCAM'
    | 'OPEN_WEBCAM'
    | 'PAGE_SWITCH';
  payload?: any;
}

// --- SUNDAY ORIGINAL SONG RECORDING SESSION & INTERNAL MINI-DAW TYPES ---
export type RecordingSessionFormat = 'audio_only' | 'audio_video';

export type RecordingSubmissionStatus =
  | 'pending_review'
  | 'approved'
  | 'denied'
  | 'changes_requested'
  | 'recorded'
  | 'delivered';

export type CopyrightScanVerdict = 'clear' | 'infringement_detected' | 'needs_manual_review';

export interface CopyrightScanSource {
  title?: string;
  url: string;
}

export interface CopyrightScanReport {
  verdict: CopyrightScanVerdict;
  confidence: number; // 0-100
  summary: string;
  matchedTrackTitle?: string;
  matchedRightsHolder?: string;
  flags: string[];
  sources: CopyrightScanSource[];
  scannedAt: number;
  model: string;
  autoDecisionApplied?: 'approved' | 'denied' | 'none';
}

export interface RecordingEventSchedule {
  eventStartTime: string; // HH:mm (24h, e.g. "19:00")
  eventDurationMinutes: number; // e.g. 180 (3 hours)
  slotDurationMinutes: number; // e.g. 10 mins on stage
  breakBetweenSetsMinutes: number; // e.g. 8 mins changeover/DJ break between sets
  maxSlots: number; // adjustable slot cap (auto-suggested from math, editable by host)
  recommendedMaxSlots: number;
}

export type RecordingPackageTierId = 'single_song' | 'jam_set' | 'half_show' | 'full_show';

export type PaymentStructureMode = 'full_upfront' | 'deposit_and_balance' | 'singer_choice';

export type SessionPaymentStatus =
  | 'unpaid'
  | 'checkout_pending'
  | 'deposit_paid_held'
  | 'balance_checkout_pending'
  | 'paid_held'
  | 'payout_released'
  | 'deposit_forfeited'
  | 'refunded';

export interface EngineerPayoutAccountStatus {
  stripeAccountId?: string;
  country: string;
  onboardingComplete: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  contractorAgreementAcceptedAt?: number;
  engineerDisplayName: string;
  engineerBio: string;
  gstHstNumber?: string;
  lastSyncedAt?: number;
}

export interface VenuePayoutAccountStatus {
  stripeAccountId?: string;
  country: string;
  onboardingComplete: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  venueDisplayName: string;
  venueContactEmail?: string;
  lastSyncedAt?: number;
}

export interface EngineerTierAmountsCents {
  single_song: number;
  jam_set: number;
  half_show: number;
  full_show: number;
}

export interface EngineerMarketplaceConfig {
  enabled: boolean;
  platformMarkupPercent: number; // Locked at 30% over production cost
  /** Percentage of the overall shoot charge (0–35%) automatically allocated to the hosting venue/bar */
  venueLocationFeePercent?: number;
  /** Display name of the hosting venue/bar receiving the house location share */
  venueDisplayName?: string;
  productionCostCents: EngineerTierAmountsCents;
  hostEngineeringFeeCents: EngineerTierAmountsCents;
  videoAddonProductionCents: number;
  hostVideoEngineeringFeeCents: number;
  includeStripeFeePassThrough: boolean;
  payoutReleaseMode: 'on_master_delivery' | 'singer_release_or_deadline' | 'manual_host_release';
  paymentStructure: PaymentStructureMode;
  depositPercent: number; // 20–90%, server enforces floor >= ShowDrive Base
  balanceDeadlineHours: number; // Hours after master delivery before unpaid deposit forfeits or full payment auto-releases
  /** When true, this engineer's live custom rates appear as a scrolling offer banner + pricing sheet in the Singer App */
  liveForContracting?: boolean;
  /** Custom scrolling promo line shown at the top of the Singer App when liveForContracting is true */
  tickerPromoText?: string;
  /** Turnaround commitment in days for delivering finished audio/video masters */
  turnaroundDays?: number;
  /** Optional custom studio clauses added to the two-party Recording Services Agreement */
  customContractTerms?: string;
  wentLiveAt?: number;
}

export interface EngineerLiveOfferBroadcast {
  live: boolean;
  engineerId?: string;
  engineerDisplayName: string;
  engineerBio: string;
  venueDisplayName?: string;
  venueLocationFeePercent?: number;
  currency: string;
  startingAudioPriceCents: number;
  startingAudioVideoPriceCents: number;
  tickerMessage: string;
  turnaroundDays: number;
  customContractTerms?: string;
  depositPercent: number;
  balanceDeadlineHours: number;
  updatedAt: number;
}

export interface ServiceContractAgreement {
  agreementVersion: string;
  agreementHash: string;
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
  packageLabel: string;
  format: RecordingSessionFormat;
  agreedTotalCents: number;
  depositCents: number;
  balanceCents: number;
  currency: string;
  turnaroundDays: number;
  customEngineerTerms?: string;
  clauses: string[];
  performerSignedName: string;
  performerSignedAt: number;
  engineerCountersignedName?: string;
  engineerCountersignedAt?: number;
  status: 'awaiting_engineer_countersign' | 'fully_executed';
}

export interface SessionPriceBreakdown {
  packageTier: RecordingPackageTierId;
  format: RecordingSessionFormat;
  productionCostCents: number;
  platformMarginCents: number; // 30% of productionCostCents
  showDriveBaseCents: number; // productionCostCents + platformMarginCents (paid immediately on Stage 1)
  hostEngineeringFeeCents: number; // 100% of host's set engineering fee
  venueLocationFeePercentApplied: number; // 0–35% of overall pre-Stripe shoot subtotal
  venueLocationFeeCents: number; // House / venue location share
  venueDepositShareCents: number; // Venue's proportional share held in deposit escrow
  venueDisplayName?: string;
  stripeProcessingCents: number;
  artistTotalCents: number;
  // 2-stage Deposit + Balance fields
  depositPercentApplied: number;
  depositSubtotalCents: number; // showDriveBaseCents + venueDepositShareCents + hostDepositShareCents
  hostDepositShareCents: number; // Held in escrow for host from deposit
  depositStripeFeeCents: number;
  depositDueCents: number; // What singer pays in Stage 1 Deposit Checkout
  remainingBalanceSubtotalCents: number; // Remaining host + venue share
  balanceStripeFeeCents: number;
  remainingBalanceDueCents: number; // What singer pays in Stage 2 Balance Checkout to unlock master
  currency: string;
}

export interface RecordingSessionPricing {
  oneShotFeeCents: number; // Default 2000 ($20.00)
  retakeFeeCents: number; // Default 1000 (+$10.00 for Take 2)
  extraTakeFeeCents: number; // Default 3000 ($30.00 per take for Take 3+)
  videoAddonFeeCents: number; // Default 1500 (+$15.00 optional phone video sync)
  // Legacy aliases kept for backwards compatibility
  audioOnlyFeeCents: number;
  audioVideoFeeCents: number;
  currency: string;
  venueInstructions: string;
  autoScanOnSubmit: boolean;
  autoApproveOnClear: boolean;
  autoDenyOnInfringement: boolean;
  schedule: RecordingEventSchedule;
  engineerMarketplace: EngineerMarketplaceConfig;
  engineerAccount?: {
    payoutsEnabled: boolean;
    engineerDisplayName: string;
    engineerBio: string;
  };
  venueAccount?: {
    payoutsEnabled: boolean;
    venueDisplayName: string;
  };
}

export interface EventSlotSummary {
  sessionDate: string;
  maxSlots: number;
  recommendedMaxSlots: number;
  bookedCount: number;
  remainingSlots: number;
  slots: Array<{
    slotIndex: number;
    timeLabel: string;
    bookedBySubmissionId?: string;
    bookedByBand?: string;
    bookedBySong?: string;
  }>;
}

export interface SundayRecordingMessageLog {
  id: string;
  sentAt: number;
  fromAddress: string;
  subject: string;
  body: string;
  deliveryMode: 'smtp' | 'logged_unconfigured' | 'failed';
}

export interface SundayRecordingSubmission {
  id: string;
  singerId: string;
  singerName: string;
  singerEmail: string;
  bandName: string;
  songTitle: string;
  sessionDate: string; // YYYY-MM-DD (Sunday date)
  sundayTimeSlot?: string; // e.g., "7:30 PM"
  format: RecordingSessionFormat;
  packageTier?: RecordingPackageTierId;
  priceBreakdown?: SessionPriceBreakdown;
  paymentStatus?: SessionPaymentStatus;
  selectedPaymentPlan?: 'full' | 'deposit';
  depositTermsAcceptedAt?: number;
  depositPaidCents?: number;
  depositPaidAt?: number;
  depositCheckoutSessionId?: string;
  depositPaymentIntentId?: string;
  depositChargeId?: string;
  balanceDueCents?: number;
  balancePaidCents?: number;
  balancePaidAt?: number;
  balanceCheckoutSessionId?: string;
  balancePaymentIntentId?: string;
  balanceChargeId?: string;
  balanceDeadlineAt?: number;
  singerReleasedAt?: number;
  depositForfeitedAt?: number;
  masterDownloadLocked?: boolean;
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  stripeChargeId?: string;
  paidAt?: number;
  stripeTransferId?: string;
  hostPayoutCents?: number;
  hostPayoutReleasedAt?: number;
  payoutError?: string;
  venuePayoutCents?: number;
  venuePayoutStatus?: 'none' | 'held' | 'owed_to_venue' | 'transferred_stripe' | 'settled_manually';
  venueStripeTransferId?: string;
  venuePayoutSettledAt?: number;
  venuePayoutNote?: string;
  venuePayoutError?: string;
  refundId?: string;
  refundedAt?: number;
  feeCents: number; // Base starting fee (One-Shot + optional Video add-on)
  takesUsed: number; // 1 = One-Shot ($20), 2 = +$10 retake ($30), 3+ = +$30 each additional take
  totalBilledCents: number; // Live computed total across takes + optional video add-on
  currency: string;
  lyrics: string;
  proofOfOwnershipText: string;
  ownershipRegistrationId?: string;
  singerOptInConfirmed: boolean;
  singerOptInTimestamp: number;
  ownershipAttestationConfirmed: boolean;
  serviceAgreement?: ServiceContractAgreement;
  status: RecordingSubmissionStatus;
  checkInCode?: string;
  hostNote?: string;
  copyrightScan?: CopyrightScanReport;
  hasWavFile: boolean;
  wavOriginalName?: string;
  wavSizeBytes?: number;
  hasProofFile: boolean;
  proofOriginalName?: string;
  hasPhoneVideo: boolean;
  phoneVideoOriginalName?: string;
  phoneVideoUploadedAt?: number;
  phoneVideoStartedAtMs?: number;
  dawTakeStartedAtMs?: number;
  autoSyncOffsetMs?: number;
  hasMasterRecording: boolean;
  masterOriginalName?: string;
  masterMimeType?: string;
  masterSizeBytes?: number;
  masterRenderedAt?: number;
  masterExpiresAt?: number;
  externalMasterLink?: string;
  videoMasterApprovedByHost?: boolean;
  videoMasterApprovedAt?: number;
  downloadToken?: string;
  downloadUrl?: string;
  messages: SundayRecordingMessageLog[];
  createdAt: number;
  updatedAt: number;
}


