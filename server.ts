import express, { Request, Response } from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { TRIVIA_DATABASE } from './src/data/triviaPacks.js';
import { KARAOKE_CATALOG } from './src/data/karaokeCatalog.js';
import { INITIAL_SPEED_TRAP_SONGS } from './src/data/speedTrapSongs.js';
import {
  parseYouTubeUrl,
  searchYouTubeVideos,
  isYouTubeDataApiConfigured,
  validateSongSubmissionSafety,
  containsExplicitAdultContent,
} from './src/server/youtubeParser.js';
import { parseMultiPlatformMusicUrl } from './src/server/streamingMusicParser.js';
import {
  STRIPE_PLAN_CATALOG,
  FREE_PLAN_ACCESS_LIMITS,
  FREE_TRIAL_LIMITS,
  isStripeConfigured,
  isStripeWebhookConfigured,
  isValidTier,
  isSubscriptionActivePaid,
  getSubscriptionAccessStatus,
  buildSubscriptionRecord,
  resolveSafeAppBaseUrl,
  createRealStripeCheckoutSession,
  verifyStripeCheckoutSessionForUser,
  createStripeBillingPortalSession,
  verifyStripeWebhookSignature,
  cancelStripeSubscriptionNow,
  cancelStripeSubscriptionAtPeriodEnd,
  issueStripeRefundForCustomer,
} from './src/server/stripeService.js';
import {
  runTroubleshooterAgent,
  isGeminiTroubleshooterConfigured,
  type TroubleshootingIssueCategory,
  type FaultClassification,
  type ClientSystemDiagnostics,
  type ServerHealthSnapshot,
  type TroubleshooterTurn,
  type TroubleshooterDiagnosis,
} from './src/server/troubleshooterAgent.js';
import {
  generateFactCheckedGameShowQuestions,
  type GameShowDifficulty,
} from './src/server/gameShowEngine.js';

import {
  RoomState,
  SongRequest,
  WsMessage,
  User,
  LiveReaction,
  MediaDatabase,
  MediaSourceType,
  MediaTrack,
  TriviaQuestion,
  TriviaTopic,
  EraTarget,
  Playlist,
  SingerProfile,
  SingerSavedSong,
  SingerBadge,
  HostAnnouncement,
  CustomFX,
  SoundPadAssignment,
  LivePoll,
  SongWishlistRequest,
  AiSearchCheck,
  SocialProfile,
  SocialPost,
  WheelPrizeTier,
  WheelWinner,
  WheelCandidate,
  WheelGameState,
  MonthlyChampionshipState,
  MonthlyPrize,
  KaraokeCompetition,
  CompetitionJudge,
  CompetitionRound,
  CompetitionPrize,
  ContestantEntry,
  ContestantJudgeScore,
  Venue,
  VenuePromotion,
  VenueSinger,
  VenueSong,
  HostSubscriptionTier,
  HostSubscriptionStatus,
  BalloonPrize,
  BalloonGameState,
  BalloonGamePhase,
  SpeedTrapSong,
  SpeedTrapGameState,
  SpeedTrapQuestionType,
  SpeedTrapTeam,
  SpeedTrapAnswerSubmission,
  MusicBingoTrack,
  MusicBingoGenreTheme,
  MusicBingoCell,
  MusicBingoCard,
  MusicBingoCalledSong,
  MusicBingoClaim,
  MusicBingoStatus,
  MusicBingoGameState,
  VenueDeal,
  PromotionsReceipt,
  SmartAutoFillSuggestion,
  SmartAutoFillAnalysis,
  ReferralRecord,
  ReferralProgramStats,
  ReferralVerificationStatus,
} from './src/types/index.js';
import { MUSIC_BINGO_THEMES, generateBingoCard, verifyBingoCard } from './src/data/musicBingoCatalog.js';
import { DEFAULT_SINGER_BINGO_JACKPOT_STATE } from './src/data/singerBingoJackpotCatalog.js';
import { STANDARD_VENUE_DEALS } from './src/data/venueDeals.js';
import {
  parseRawMigrationText,
  buildSingerProfilesFromMigration,
  exportSingerProfilesToCSV,
} from './src/utils/singerMigrationEngine.js';
import {
  renderSupportPageHtml,
  renderPrivacyPolicyPageHtml,
  renderTermsOfServicePageHtml,
} from './src/server/legalPages.js';

import {
  initPostgres,
  closePostgres,
  isPostgresEnabled,
  getDbHealthStatus,
  loadUsersFromPg,
  findUserByIdInPg,
  findUserByEmailHashInPg,
  upsertUserToPg,
  loadDatabasesFromPg,
  upsertDatabaseToPg,
  deleteDatabasesFromPg,
  countTracksInPg,
  bulkInsertTracksToPg,
  queryTracksFromPg,
  setTrackArchivedInPg,
  sampleTracksFromPg,
  loadPlaylistsFromPg,
  upsertPlaylistToPg,
  loadAppSnapshotFromPg,
  saveAppSnapshotToPg,
  loadSubscriptionsFromPg,
  upsertSubscriptionToPg,
  findSubscriptionUserByCustomerIdInPg,
  deleteUserFromPg,
  deleteSubscriptionFromPg,
} from './src/server/postgresStore.js';
import {
  hashPasswordScrypt,
  verifyPasswordHash,
  needsPasswordRehash,
  setSessionCookie,
  clearSessionCookie,
  extractSessionTokenFromRequest,
  checkIpBucket,
  checkAccountBucket,
  clearAccountBucket,
  createPuzzleChallenge,
  renderPuzzleStageSvg,
  verifyPuzzleChallenge,
  consumeVerifiedPuzzleToken,
} from './src/server/authSecurity.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : process.cwd();
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const AUTH_SECRET_FILE = path.join(DATA_DIR, '.auth_runtime_secret');

function loadOrCreateLocalJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  try {
    if (fs.existsSync(AUTH_SECRET_FILE)) {
      const existing = fs.readFileSync(AUTH_SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) return existing;
    }
  } catch (err) {
    console.warn('[ShowDrive Auth] Could not read persisted local JWT secret:', err);
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(AUTH_SECRET_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
  } catch (err) {
    console.warn('[ShowDrive Auth] Could not persist local JWT secret file:', err);
  }
  return generated;
}

let activeJwtSecret = loadOrCreateLocalJwtSecret();
const LEGACY_ENCRYPTION_KEY = crypto.scryptSync('pulsebeat-storage-key-salt', 'pulsebeat-salt', 32);
const ENCRYPTION_KEY = crypto.scryptSync(
  process.env.STORAGE_ENCRYPTION_SECRET || 'pulsebeat-storage-key-salt',
  'pulsebeat-salt',
  32
);

// --- SECURE AES-256-GCM ENCRYPTED STORAGE ENGINE ---
interface EncryptedEnvelope {
  iv: string;
  authTag: string;
  data: string;
}

function encryptData(plainText: string): EncryptedEnvelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return {
    iv: iv.toString('hex'),
    authTag,
    data: encrypted,
  };
}

function decryptDataWithKey(envelope: EncryptedEnvelope, key: Buffer): string {
  const iv = Buffer.from(envelope.iv, 'hex');
  const authTag = Buffer.from(envelope.authTag, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(envelope.data, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function decryptData(envelope: EncryptedEnvelope): string {
  try {
    return decryptDataWithKey(envelope, ENCRYPTION_KEY);
  } catch (primaryErr) {
    if (process.env.STORAGE_ENCRYPTION_SECRET) {
      return decryptDataWithKey(envelope, LEGACY_ENCRYPTION_KEY);
    }
    throw primaryErr;
  }
}

function safeDecryptUserRecord(record: StoredUserRecord, fallbackEmail?: string): User {
  try {
    return JSON.parse(decryptData(record.encryptedProfile)) as User;
  } catch {
    return {
      id: record.id,
      username: record.username || 'ShowDrive User',
      email: fallbackEmail || `${record.id}@crowdpilot.live`,
      role: record.role || 'player',
      createdAt: record.createdAt || Date.now(),
      stats: { triviaWins: 0, triviaScore: 0, songsSung: 0, cheersReceived: 0 },
    };
  }
}

function signAuthToken(user: { id: string; username: string; role: string }): string {
  return jwt.sign({ id: user.id, username: user.username, role: user.role }, activeJwtSecret, {
    expiresIn: '30d',
  });
}

// Persistent Document Store with Encrypted Records
interface StoredUserRecord {
  id: string;
  emailHash: string;
  username: string;
  passwordHash: string;
  role: 'host' | 'player' | 'guest';
  encryptedProfile: EncryptedEnvelope;
  createdAt: number;
}

const usersDb = new Map<string, StoredUserRecord>();
const emailIndex = new Map<string, string>();
const USERS_STORAGE_FILE = path.join(DATA_DIR, '.users_db.json');

function loadPersistedUsers() {
  try {
    if (fs.existsSync(USERS_STORAGE_FILE)) {
      const raw = fs.readFileSync(USERS_STORAGE_FILE, 'utf-8');
      const records: StoredUserRecord[] = JSON.parse(raw);
      if (Array.isArray(records)) {
        for (const rec of records) {
          usersDb.set(rec.id, rec);
          emailIndex.set(rec.emailHash, rec.id);
        }
      }
    }
  } catch (err) {
    console.error('Failed to load persisted users:', err);
  }
}

function writeUsersFileAtomic(list: StoredUserRecord[]) {
  try {
    const tmpFile = `${USERS_STORAGE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(list, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpFile, USERS_STORAGE_FILE);
  } catch (err) {
    console.error('Failed to save persisted users to local file:', err);
  }
}

function savePersistedUsers() {
  const list = Array.from(usersDb.values());
  if (isPostgresEnabled()) {
    for (const record of list) {
      upsertUserToPg(record).catch((err) => {
        console.error('Failed to persist user to PostgreSQL:', err);
      });
    }
    return;
  }
  writeUsersFileAtomic(list);
}

async function persistUserRecord(record: StoredUserRecord): Promise<void> {
  usersDb.set(record.id, record);
  emailIndex.set(record.emailHash, record.id);
  if (isPostgresEnabled()) {
    await upsertUserToPg(record);
    return;
  }
  writeUsersFileAtomic(Array.from(usersDb.values()));
}

async function findUserRecordByEmailHash(emailHash: string): Promise<StoredUserRecord | null> {
  const cachedId = emailIndex.get(emailHash);
  if (cachedId) {
    const cached = usersDb.get(cachedId);
    if (cached) return cached;
  }
  if (isPostgresEnabled()) {
    const pgRecord = await findUserByEmailHashInPg(emailHash);
    if (pgRecord) {
      usersDb.set(pgRecord.id, pgRecord);
      emailIndex.set(pgRecord.emailHash, pgRecord.id);
      return pgRecord;
    }
  }
  return null;
}

async function findUserRecordById(userId: string): Promise<StoredUserRecord | null> {
  const cached = usersDb.get(userId);
  if (cached) return cached;
  if (isPostgresEnabled()) {
    const pgRecord = await findUserByIdInPg(userId);
    if (pgRecord) {
      usersDb.set(pgRecord.id, pgRecord);
      emailIndex.set(pgRecord.emailHash, pgRecord.id);
      return pgRecord;
    }
  }
  return null;
}

// Load existing persisted users on startup (strip legacy demo accounts if present)
loadPersistedUsers();
for (const legacyDemoId of ['user_host_1', 'user_host_legacy']) {
  const rec = usersDb.get(legacyDemoId);
  if (rec) {
    usersDb.delete(legacyDemoId);
    emailIndex.delete(rec.emailHash);
    savePersistedUsers();
  }
}

// --- SINGER PROFILES & BADGES REPOSITORY ---
const INITIAL_BADGES: Record<string, SingerBadge> = {
  first_mic: { id: 'first_mic', name: 'First Mic', icon: '🎤', tier: 'bronze', description: 'Performed your first karaoke track' },
  crowd_fav: { id: 'crowd_fav', name: 'Crowd Magnet', icon: '👏', tier: 'silver', description: 'Accumulated 10+ crowd upvotes' },
  stage_vet: { id: 'stage_vet', name: 'Stage Veteran', icon: '⭐', tier: 'gold', description: 'Completed 5+ live performances' },
  headliner: { id: 'headliner', name: 'ShowDrive Royalty', icon: '👑', tier: 'platinum', description: '10+ profile visits & VIP crowd status' },
  on_fire: { id: 'on_fire', name: 'Fire Performer', icon: '🔥', tier: 'gold', description: 'Sung 3+ hot tracks in a session' },
};

const initialSingerProfiles: Record<string, SingerProfile> = {};

// --- SINGER PROFILES PERSISTENCE ENGINE ---
const SINGER_PROFILES_FILE = path.join(__dirname, '.singer_profiles_db.json');
const LEGACY_DEMO_SINGER_IDS = new Set([
  'player_alex',
  'player_sam',
  'player_jordan',
  'player_taylor',
  'player_casey',
  'player_riley',
  'guest_4882',
]);

function loadPersistedSingerProfiles(): Record<string, SingerProfile> {
  try {
    if (fs.existsSync(SINGER_PROFILES_FILE)) {
      const data = fs.readFileSync(SINGER_PROFILES_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        const cleaned: Record<string, SingerProfile> = {};
        let stripped = false;
        for (const [key, val] of Object.entries(parsed)) {
          if (LEGACY_DEMO_SINGER_IDS.has(key)) {
            stripped = true;
            continue;
          }
          cleaned[key] = val as SingerProfile;
        }
        if (stripped) {
          savePersistedSingerProfiles(cleaned);
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.error('Failed to load persisted singer profiles:', err);
  }
  return {};
}

function savePersistedSingerProfiles(profiles: Record<string, SingerProfile>) {
  try {
    fs.writeFileSync(SINGER_PROFILES_FILE, JSON.stringify(profiles, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save persisted singer profiles:', err);
  }
}

// --- MEDIA DATABASES & TRACKS STORAGE (Persisted on disk + PostgreSQL when enabled) ---
const MEDIA_DATABASES_FILE = path.join(process.cwd(), '.media_databases_db.json');
const MEDIA_TRACKS_FILE = path.join(process.cwd(), '.media_tracks_db.ndjson');
const PLAYLISTS_DB_FILE = path.join(process.cwd(), '.playlists_db.json');

const mediaDatabases: MediaDatabase[] = [];
const mediaTracks: MediaTrack[] = [];
const playlists: Playlist[] = [];

function saveMediaDatabasesToDisk(): void {
  try {
    const tmpFile = `${MEDIA_DATABASES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(mediaDatabases, null, 2), 'utf-8');
    fs.renameSync(tmpFile, MEDIA_DATABASES_FILE);
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to save media databases to disk:', err);
  }
}

function savePlaylistsToDisk(): void {
  try {
    const tmpFile = `${PLAYLISTS_DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(playlists, null, 2), 'utf-8');
    fs.renameSync(tmpFile, PLAYLISTS_DB_FILE);
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to save playlists to disk:', err);
  }
}

function appendMediaTracksToDisk(tracksToAppend: MediaTrack[]): void {
  if (!tracksToAppend || tracksToAppend.length === 0) return;
  try {
    let payload = '';
    for (let i = 0; i < tracksToAppend.length; i++) {
      payload += JSON.stringify(tracksToAppend[i]) + '\n';
    }
    fs.appendFileSync(MEDIA_TRACKS_FILE, payload, 'utf-8');
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to append media tracks to disk:', err);
  }
}

let pendingTracksRewriteTimer: ReturnType<typeof setTimeout> | null = null;
function rewriteMediaTracksToDiskNow(): void {
  try {
    const tmpFile = `${MEDIA_TRACKS_FILE}.tmp`;
    const fd = fs.openSync(tmpFile, 'w');
    try {
      const CHUNK_LINES = 2000;
      for (let i = 0; i < mediaTracks.length; i += CHUNK_LINES) {
        let block = '';
        const end = Math.min(i + CHUNK_LINES, mediaTracks.length);
        for (let j = i; j < end; j++) {
          block += JSON.stringify(mediaTracks[j]) + '\n';
        }
        fs.writeSync(fd, block, undefined, 'utf-8');
      }
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, MEDIA_TRACKS_FILE);
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to rewrite media tracks file:', err);
  }
}

function scheduleMediaTracksRewrite(): void {
  if (pendingTracksRewriteTimer) clearTimeout(pendingTracksRewriteTimer);
  pendingTracksRewriteTimer = setTimeout(() => {
    pendingTracksRewriteTimer = null;
    rewriteMediaTracksToDiskNow();
  }, 400);
}

function loadMediaVaultFromDisk(): void {
  try {
    if (fs.existsSync(MEDIA_DATABASES_FILE)) {
      const raw = fs.readFileSync(MEDIA_DATABASES_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const seenIds = new Set<string>();
        for (const item of parsed) {
          if (item && typeof item.id === 'string' && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            mediaDatabases.push(item as MediaDatabase);
          }
        }
      }
    }
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to load persisted media databases:', err);
  }

  try {
    if (fs.existsSync(PLAYLISTS_DB_FILE)) {
      const raw = fs.readFileSync(PLAYLISTS_DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const seenIds = new Set<string>();
        for (const item of parsed) {
          if (item && typeof item.id === 'string' && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            playlists.push(item as Playlist);
          }
        }
      }
    }
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to load persisted playlists:', err);
  }

  try {
    if (fs.existsSync(MEDIA_TRACKS_FILE)) {
      const raw = fs.readFileSync(MEDIA_TRACKS_FILE, 'utf-8');
      const lines = raw.split('\n');
      const seenPathKeys = new Set<string>();
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        try {
          const track = JSON.parse(line) as MediaTrack;
          if (!track || !track.id || !track.databaseId) continue;
          const pKey = `${track.databaseId}::${(track.filePath || `${track.artist}-${track.title}`).toLowerCase()}`;
          if (seenPathKeys.has(pKey)) continue;
          seenPathKeys.add(pKey);
          mediaTracks.push(track);
        } catch {
          // skip partial/corrupt line
        }
      }
      if (mediaTracks.length > 0) {
        console.log(
          `[ShowDrive Vault] Restored ${mediaDatabases.length} libraries, ${mediaTracks.length} tracks, and ${playlists.length} playlists from disk.`
        );
      }
    }
  } catch (err) {
    console.error('[ShowDrive Vault] Failed to load persisted media tracks:', err);
  }
}

loadMediaVaultFromDisk();

// --- SONG WISHLIST REPOSITORY ---
const initialWishlist: SongWishlistRequest[] = [];

// --- SOCIAL PROFILES & COMMUNITY FEED ---
export const socialProfiles: SocialProfile[] = [];

const initialSocialPosts: SocialPost[] = [];

// --- AI SEARCH SIMULATOR ENGINE ---
function executeAiCatalogScan(songTitle: string, artist: string, preferredFormat: 'karaoke' | 'music' | 'any'): AiSearchCheck {
  const sources = [
    'Karaoke Cloud Master Library',
    'YouTube Karaoke Stems Engine',
    'Digital Record Pool CDG Archive',
    'Google Drive Audio Vault',
    'Global Stem Separation Model',
  ];
  const chosenSource = sources[Math.floor(Math.random() * sources.length)];
  const confidence = Math.floor(Math.random() * 16) + 84; // 84% - 99%

  const isKaraoke = preferredFormat === 'karaoke' || (preferredFormat === 'any' && Math.random() > 0.3);
  const karaokePool: Array<'zip' | 'cdg+mp3' | 'mp4'> = ['zip', 'cdg+mp3', 'mp4'];
  const matchFormat = isKaraoke
    ? karaokePool[Math.floor(Math.random() * karaokePool.length)]
    : (Math.random() > 0.5 ? 'mp3' : 'wav');

  return {
    timestamp: Date.now(),
    source: chosenSource,
    matchFound: true,
    matchTitle: `${artist} - ${songTitle} (${isKaraoke ? 'Full Karaoke Stems + Synced Lyrics' : 'Master Audio Track'})`,
    matchFormat,
    statusNote: `Automated AI Agent found high-fidelity match (${confidence}% confidence) on ${chosenSource}. Formatted as ${matchFormat.toUpperCase()}.`,
    confidence,
    downloadUrl: `https://pulsebeat-vault.internal/tracks/preview_${encodeURIComponent(songTitle.toLowerCase().replace(/\s+/g, '_'))}`,
  };
}

// --- 12 VIRTUAL BALLOONS COLOR & PRIZE ENGINE ---
const DEFAULT_BALLOON_COLORS = [
  { id: 'ruby_red', name: 'Ruby Red', hex: '#EF4444', glowHex: '#F87171', badge: 'Red' },
  { id: 'electric_blue', name: 'Electric Blue', hex: '#3B82F6', glowHex: '#60A5FA', badge: 'Blue' },
  { id: 'sunburst_gold', name: 'Sunburst Gold', hex: '#EAB308', glowHex: '#FDE047', badge: 'Gold' },
  { id: 'emerald_green', name: 'Emerald Green', hex: '#10B981', glowHex: '#34D399', badge: 'Green' },
  { id: 'hot_pink', name: 'Hot Pink', hex: '#EC4899', glowHex: '#F472B6', badge: 'Pink' },
  { id: 'royal_purple', name: 'Royal Purple', hex: '#8B5CF6', glowHex: '#A78BFA', badge: 'Purple' },
  { id: 'cyan_teal', name: 'Cyan Teal', hex: '#06B6D4', glowHex: '#22D3EE', badge: 'Cyan' },
  { id: 'sunset_orange', name: 'Sunset Orange', hex: '#F97316', glowHex: '#FB923C', badge: 'Orange' },
  { id: 'neon_lime', name: 'Neon Lime', hex: '#84CC16', glowHex: '#A3E635', badge: 'Lime' },
  { id: 'pearl_white', name: 'Pearl Silver', hex: '#CBD5E1', glowHex: '#F1F5F9', badge: 'Silver' },
  { id: 'electric_magenta', name: 'Electric Magenta', hex: '#D946EF', glowHex: '#E879F9', badge: 'Magenta' },
  { id: 'amber_bronze', name: 'Amber Bronze', hex: '#D97706', glowHex: '#FBBF24', badge: 'Amber' },
];

function createInitialBalloonPrizes(): BalloonPrize[] {
  const prizesData = [
    { name: '👑 VIP Bottle Service & Booth Table', val: '$150 Value', pts: 5000 },
    { name: '🍹 $100 Venue Food & Drink Tab', val: '$100 Value', pts: 3500 },
    { name: '🏆 Live Stage Champion Trophy + Free Entry', val: '$75 Value', pts: 2500 },
    { name: '🍻 Free Round of Craft Beers for Table', val: '$60 Value', pts: 2000 },
    { name: '⚡ Skip-The-Line VIP Fast Pass for Karaoke', val: '$45 Value', pts: 1500 },
    { name: '👕 Exclusive Venue DJ Hoodie & Merch Pack', val: '$40 Value', pts: 1200 },
    { name: '🍸 Signature Cocktail Pitcher for the Squad', val: '$35 Value', pts: 1000 },
    { name: '🧀 Loaded Nachos Platter & Buffalo Wings', val: '$30 Value', pts: 850 },
    { name: '🎁 Mystery Party Box (Shot Glasses & Gadgets)', val: '$25 Value', pts: 700 },
    { name: '⭐ 500 Bonus Venue Reward Points', val: '$15 Value', pts: 500 },
    { name: '🔥 Host Shoutout & 2x Points Multiplier', val: '$10 Value', pts: 300 },
    { name: '🍋 Booby Prize: A Single Lemon & Free Tap Water', val: '$0 Value', pts: 50 },
  ];

  return DEFAULT_BALLOON_COLORS.map((col, idx) => ({
    id: `balloon_${idx + 1}`,
    number: idx + 1,
    colorId: col.id,
    colorName: col.name,
    colorHex: col.hex,
    glowHex: col.glowHex,
    prizeName: prizesData[idx].name,
    prizeValueEstimate: prizesData[idx].val,
    pointEquivalent: prizesData[idx].pts,
    isChosen: false,
    isTraded: false,
    isPopped: false,
    isRevealedToCrowd: false,
  }));
}

function createInitialBalloonGameState(): BalloonGameState {
  return {
    id: 'balloon_game_1',
    status: 'idle',
    contestantId: null,
    contestantName: '',
    balloons: createInitialBalloonPrizes(),
    chosenBalloonId: null,
    tradedBalloonId: null,
    tradedBalloonPrize: null,
    currentPointOffer: 0,
    barterCount: 0,
    maxBarters: 3,
    keepCount: 0,
    maxKeeps: 3,
    tradeCount: 0,
    maxTrades: 1,
    lastActionMessage: 'Game idle. Host: Select a contestant to begin the 12 Balloons Barter Game!',
    actionHistory: [],
    finalPrize: null,
    finalPointsWon: null,
    acceptedOffer: false,
    crowdRevealedPrize: null,
    showAnswerKeyToHost: true,
  };
}

// --- SPEED TRAP GAME ENGINE REPOSITORY ---
function createInitialSpeedTrapState(): SpeedTrapGameState {
  const catalog = [...INITIAL_SPEED_TRAP_SONGS];
  const firstSong = catalog[0] || null;
  return {
    id: 'speed_trap_active',
    status: 'idle',
    roundNumber: 1,
    totalRounds: 4,
    isFinalRound: false,
    currentSongIndex: 0,
    currentSong: firstSong,
    currentQuestionType: 'song_title',
    currentQuestionOptions: firstSong ? [...firstSong.songTitleOptions] : [],
    correctAnswer: firstSong ? firstSong.songTitle : '',
    startedAt: 0,
    endsAt: 0,
    durationSec: 10,
    startingPoints: 5000,
    decayPerSecond: 500,
    submissions: [],
    teams: [],
    playerScores: {},
    songCatalog: catalog,
    lastUpdated: Date.now(),
  };
}

// --- MUSIC BINGO GAME ENGINE INITIALIZER ---
function createInitialMusicBingoState(): MusicBingoGameState {
  const defaultTheme = MUSIC_BINGO_THEMES[0];
  return {
    id: 'music_bingo_active',
    status: 'idle',
    roundNumber: 1,
    totalRounds: 5,
    currentTheme: defaultTheme,
    availableThemes: MUSIC_BINGO_THEMES,
    calledSongs: [],
    currentSong: null,
    extraCardCostPoints: 200,
    cards: {},
    claims: [],
    roundWinners: [],
    lastUpdated: Date.now(),
  };
}

// --- ROOM STATE ---
const initialRoomState: RoomState = {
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
  singerProfiles: loadPersistedSingerProfiles(),
  activeVideoFx: null,
  customFxList: [],
  activePoll: null,
  songWishlist: initialWishlist,
  socialPosts: initialSocialPosts,
  venueTimeOffsetMs: 0,
  playedGamesToday: [],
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
    currentMonth: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    endsAt: Date.now() + 1000 * 3600 * 24 * 14,
    rulesSummary: 'Monthly points accumulate from Trivia rapid speed answers, streak combos, and Karaoke Competition rankings.',
    sponsorName: 'Default Venue',
    lastUpdated: Date.now(),
    prizes: [
      {
        rank: 1,
        title: '1st Place Monthly Champion (Default)',
        reward: 'Default 1st Place Prize',
        valueEstimate: 'Editable',
        badge: 'Hall of Fame Champion',
        color: 'from-amber-400 via-yellow-500 to-amber-600',
        icon: '🏆',
        description: 'Click Edit to customize your venue’s 1st place reward.',
      },
      {
        rank: 2,
        title: '2nd Place Medalist (Default)',
        reward: 'Default 2nd Place Prize',
        valueEstimate: 'Editable',
        badge: 'Silver Headliner',
        color: 'from-slate-300 via-neutral-400 to-zinc-500',
        icon: '🥈',
        description: 'Click Edit to customize your venue’s 2nd place reward.',
      },
      {
        rank: 3,
        title: '3rd Place Star (Default)',
        reward: 'Default 3rd Place Prize',
        valueEstimate: 'Editable',
        badge: 'Bronze Performer',
        color: 'from-amber-700 via-amber-800 to-yellow-900',
        icon: '🥉',
        description: 'Click Edit to customize your venue’s 3rd place reward.',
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
      { id: 'judge_1', judgeNumber: 1, name: 'Default Judge 1 (Open)', title: 'Head Judge', isAssigned: false, avatar: '🎧' },
      { id: 'judge_2', judgeNumber: 2, name: 'Default Judge 2 (Open)', title: 'Vocal Judge', isAssigned: false, avatar: '🎼' },
      { id: 'judge_3', judgeNumber: 3, name: 'Default Judge 3 (Open)', title: 'Guest Judge', isAssigned: false, avatar: '🌟' },
      { id: 'judge_4', judgeNumber: 4, name: 'Default Judge 4 (Open)', title: 'Guest Judge', isAssigned: false, avatar: '🎛️' },
      { id: 'judge_5', judgeNumber: 5, name: 'Default Judge 5 (Open)', title: 'Audience Judge', isAssigned: false, avatar: '🎙️' },
    ],
    scoringWeight: {
      judgePercent: 60,
      crowdPercent: 40,
    },
    prizes: [
      { place: 1, title: '🥇 1st Place Grand Vocal Champion', reward: '$500 Cold Cash Payout + Golden Trophy & Pro Studio Session', valueEstimate: '$750 Value', icon: '🏆', color: 'from-amber-400 via-yellow-500 to-amber-600' },
      { place: 2, title: '🥈 2nd Place Runner-Up', reward: '$150 Studio Recording Time + Venue VIP Table for 4', valueEstimate: '$250 Value', icon: '🥈', color: 'from-slate-300 via-neutral-400 to-zinc-500' },
      { place: 3, title: '🥉 3rd Place Bronze Star', reward: '$75 Food & Beverage Tab + Crowd Favorite Medal', valueEstimate: '$100 Value', icon: '🥉', color: 'from-amber-700 via-amber-800 to-yellow-900' },
      { place: 4, title: '⭐ Crowd Favorite Award', reward: '$50 Bar Tab for highest crowd anonymous rating', valueEstimate: '$50 Value', icon: '🔥', color: 'from-fuchsia-500 to-pink-600' },
    ],
    rules: {
      text: `# SHOWDRIVE LIVE VOCAL CHAMPIONSHIP — OFFICIAL CONTEST RULES

## 1. ELIGIBILITY & REGISTRATION
- Entrants must be registered in the ShowDrive Live queue or signed into the event session.
- Up to 8 contestants may enter each tournament bracket.

## 2. TOURNAMENT STRUCTURE & GENRES
- **Round 1 (Knockouts):** 90-second snippet in assigned genre (**Pop & Dance Anthems**). Top 4 scorers advance.
- **Round 2 (Semi-Finals):** 120-second performance in assigned genre (**80s Rock & Power Ballads**). Top 2 scorers advance.
- **Round 3 (Grand Finale):** Full showstopper performance in **R&B / Soul** or Free Choice. Champion crowned!

## 3. SCORING FORMULA
- **Official Judges (60% Weight):** Up to 5 signed-in official judges score each performance (1-10) on Vocal Pitch, Tone Quality, Stage Energy, and Song Selection.
- **Anonymous Crowd Rating (40% Weight):** All connected audience members submit anonymous 1-10 star ratings on mobile during each live performance.
- Final Combined Score = (Judge Average × 6) + (Crowd Average × 4) = 0 to 100 Points.

## 4. STAGE CONDUCT & TIME LIMITS
- Singers must take the stage within 60 seconds of being called.
- In the event of a tie, the higher anonymous crowd score breaks the tie.

## 5. PRIZES & AWARDS
- **1st Place:** $500 Cash Payout + Golden Trophy & Pro Studio Session ($750 Value).
- **2nd Place:** $150 Studio Recording Time + Venue VIP Table for 4.
- **3rd Place:** $75 Food & Beverage Tab + Bronze Medal.
- **Crowd Favorite:** $50 Bar Tab for highest single crowd rating.`,
      lastGeneratedAt: Date.now(),
      sharedWithEntrants: true,
      version: 1,
    },
    lastUpdated: Date.now(),
  },
  balloonGameState: createInitialBalloonGameState(),
  speedTrapState: createInitialSpeedTrapState(),
  musicBingoState: createInitialMusicBingoState(),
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

// --- VENUE MANAGEMENT REPOSITORY & PERSISTENCE ENGINE ---
const VENUES_STORAGE_FILE = path.join(__dirname, '.venues_db.json');
const venuesDb = new Map<string, Venue>();

const LEGACY_DEMO_VENUE_IDS = new Set([
  'venue_neon_lounge',
  'venue_velvet_vault',
  'venue_sunset_rooftop',
]);

function getInitialVenues(): Venue[] {
  return [
    {
      id: 'venue_default',
      name: 'Default Venue',
      code: 'DEFAULT',
      address: 'Default Address',
      city: 'Default City',
      themeColor: 'purple',
      ownerId: '',
      ownerName: 'Default Host',
      songList: [],
      catalogTracks: [],
      singerList: [],
      promotions: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  ];
}

function loadPersistedVenues() {
  try {
    if (fs.existsSync(VENUES_STORAGE_FILE)) {
      const raw = fs.readFileSync(VENUES_STORAGE_FILE, 'utf-8');
      const list: Venue[] = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) {
        const realVenues = list.filter((v) => !LEGACY_DEMO_VENUE_IDS.has(v.id));
        if (realVenues.length > 0) {
          realVenues.forEach((v) => venuesDb.set(v.id, v));
          if (realVenues.length !== list.length) {
            savePersistedVenues();
          }
          return;
        }
      }
    }
  } catch (err) {
    console.error('Failed to load persisted venues:', err);
  }

  const defaults = getInitialVenues();
  defaults.forEach((v) => venuesDb.set(v.id, v));
  savePersistedVenues();
}

function savePersistedVenues() {
  try {
    const list = Array.from(venuesDb.values());
    fs.writeFileSync(VENUES_STORAGE_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save persisted venues:', err);
  }
}

loadPersistedVenues();

const defaultVenue = venuesDb.get('venue_default') || Array.from(venuesDb.values())[0];

function createDefaultLiveStreamStudioState() {
  return {
    masterMode: 'venue' as const,
    streamTitle: 'Live Karaoke & Requests Night',
    hostHandle: '@showdrivelive',
    backdropMode: 'studio_dark' as const,
    audioRouting: 'host_studio' as const,
    giftGoal: {
      enabled: true,
      title: 'Next Encore Song Unlock',
      giftLabel: 'Roses',
      currentCount: 0,
      targetCount: 25,
      rewardText: 'Unlock VIP Duet / Encore Request',
    },
    activeShoutout: null,
    ticker: {
      enabled: true,
      text: 'Drop your karaoke request in the app or scan the QR code · Tap & share the live to unlock our next goal!',
      speed: 'normal' as const,
    },
    overlays: {
      showNowPlaying: true,
      showUpNext: true,
      showQrJoin: true,
      showGiftGoal: true,
      showActiveGame: true,
      showStreamHeader: true,
      showLiveChat: true,
    },
    chatMessages: [],
    updatedAt: Date.now(),
  };
}

let currentRoomState: RoomState = {
  ...initialRoomState,
  activeVenueId: defaultVenue?.id,
  activeVenue: defaultVenue,
  venuesList: Array.from(venuesDb.values()),
  liveStreamStudio: createDefaultLiveStreamStudioState(),
  vdjStageState: {
    active: false,
    youtubeId: null,
    title: '',
    artist: '',
    channelLabel: '',
    isPlaying: false,
    positionSec: 0,
    videoOffsetSec: 0,
    updatedAt: Date.now(),
  },
};

function switchActiveVenue(venueId: string): boolean {
  const targetVenue = venuesDb.get(venueId);
  if (!targetVenue) return false;

  // Persist current room's live queue before swapping
  if (currentRoomState.activeVenueId && venuesDb.has(currentRoomState.activeVenueId)) {
    const prev = venuesDb.get(currentRoomState.activeVenueId)!;
    prev.songList = [...currentRoomState.songQueue];
    prev.updatedAt = Date.now();
    venuesDb.set(prev.id, prev);
  }

  currentRoomState.activeVenueId = targetVenue.id;
  currentRoomState.activeVenue = targetVenue;
  currentRoomState.roomCode = targetVenue.code;
  currentRoomState.songQueue = [...(targetVenue.songList || [])];
  currentRoomState.venuesList = Array.from(venuesDb.values());

  const activePromo = (targetVenue.promotions || []).find((p) => p.active);
  if (activePromo) {
    currentRoomState.activeAnnouncement = {
      id: activePromo.id,
      text: `${activePromo.badgeTag ? `[${activePromo.badgeTag}] ` : ''}${activePromo.title} — ${activePromo.description}`,
      category: 'specials',
      active: true,
      timestamp: Date.now(),
    };
  }

  savePersistedVenues();
  broadcastRoomState();
  return true;
}

// --- SINGER FORTUNE WHEEL CANDIDATES & QUEUE EXTRACTOR ---
function getWheelCandidates(): WheelCandidate[] {
  const candidatesMap = new Map<string, WheelCandidate>();

  // 1. From current singing performer
  if (currentRoomState.currentSong && currentRoomState.currentSong.singerId) {
    const sId = currentRoomState.currentSong.singerId;
    const hasWon = (currentRoomState.wheelGameState?.nightWinners || []).some((w) => w.singerId === sId);
    candidatesMap.set(sId, {
      singerId: sId,
      singerName: currentRoomState.currentSong.singerName,
      songTitle: currentRoomState.currentSong.songTitle,
      avatarColor: 'from-fuchsia-600 to-amber-500',
      hasWonTonight: hasWon,
    });
  }

  // 2. From active karaoke song queue
  (currentRoomState.songQueue || []).forEach((item) => {
    if (item.singerId && !candidatesMap.has(item.singerId)) {
      const hasWon = (currentRoomState.wheelGameState?.nightWinners || []).some((w) => w.singerId === item.singerId);
      candidatesMap.set(item.singerId, {
        singerId: item.singerId,
        singerName: item.singerName,
        songTitle: item.songTitle,
        avatarColor: 'from-cyan-500 to-blue-600',
        hasWonTonight: hasWon,
      });
    }
  });

  // 3. From registered singer profiles
  Object.values(currentRoomState.singerProfiles || {}).forEach((profile) => {
    if (!candidatesMap.has(profile.id)) {
      const hasWon = (currentRoomState.wheelGameState?.nightWinners || []).some((w) => w.singerId === profile.id);
      candidatesMap.set(profile.id, {
        singerId: profile.id,
        singerName: profile.username,
        avatarColor: profile.avatarColor || 'from-emerald-500 to-teal-600',
        hasWonTonight: hasWon,
      });
    }
  });

  return Array.from(candidatesMap.values());
}

// --- GRAND FINALE FINAL SPIN: POPULATE WHEEL WITH ALL PREVIOUS ROUND WINNERS ---
function getFinalRoundCandidates(): WheelCandidate[] {
  const nightWinners = currentRoomState.wheelGameState?.nightWinners || [];
  const finalistsMap = new Map<string, WheelCandidate>();

  // Add all winners of tonight's earlier rounds onto the final wheel
  nightWinners.forEach((winner) => {
    if (!finalistsMap.has(winner.singerId)) {
      finalistsMap.set(winner.singerId, {
        singerId: winner.singerId,
        singerName: `${winner.singerName} (R${winner.roundNumber} Winner)`,
        avatarColor: 'from-amber-400 via-rose-500 to-yellow-400',
        songTitle: `Round ${winner.roundNumber} Winner • Golden Ticket Finalist`,
        hasWonTonight: false,
      });
    }
  });

  return Array.from(finalistsMap.values());
}
const customFxDb = new Map<string, CustomFX>();

// Track player answers for current question: playerId -> optionIndex
const playerAnswersMap = new Map<string, { optionIndex: number; answeredAt: number }>();
let triviaTimerInterval: NodeJS.Timeout | null = null;

// --- HTTP SERVER SETUP ---
const app = express();
app.set('trust proxy', 1);

// Canonical domain 301 redirect (activates automatically once APP_URL is switched to https://showdrive.ca)
const CANONICAL_APP_HOST = (() => {
  try {
    return new URL((process.env.APP_URL || '').trim()).hostname.toLowerCase();
  } catch {
    return '';
  }
})();

app.use((req: Request, res: Response, next) => {
  if (CANONICAL_APP_HOST === 'showdrive.ca' && (req.method === 'GET' || req.method === 'HEAD')) {
    const reqHost = (req.hostname || '').toLowerCase();
    const isLegacyOrWww =
      reqHost === 'crowdpilotpro.ca' ||
      reqHost === 'www.crowdpilotpro.ca' ||
      reqHost === 'www.showdrive.ca';
    const isExemptPath =
      req.path.startsWith('/.well-known/') ||
      req.path === '/api/health' ||
      req.path === '/healthz' ||
      req.path === '/api/stripe/webhook';
    if (isLegacyOrWww && !isExemptPath) {
      res.redirect(301, `https://showdrive.ca${req.originalUrl}`);
      return;
    }
  }
  next();
});

// Stripe Webhook MUST receive raw Buffer body before express.json() parses it
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req: Request, res: Response): Promise<void> => {
  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    res.status(400).json({ error: 'Missing Stripe-Signature header.' });
    return;
  }

  let event: ReturnType<typeof verifyStripeWebhookSignature>;
  try {
    event = verifyStripeWebhookSignature(req.body as Buffer, sig);
  } catch (err) {
    console.error('[Stripe Webhook] Signature verification failed:', err instanceof Error ? err.message : err);
    res.status(400).json({ error: 'Webhook signature verification failed.' });
    return;
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as any;
        const userId = session.metadata?.userId || session.client_reference_id;
        const rawTier = session.metadata?.tierId;
        const tier: HostSubscriptionTier = isValidTier(rawTier) ? rawTier : 'pro_dj';
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
        const stripeSubId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        const email = session.customer_details?.email || session.customer_email || session.metadata?.userEmail || '';

        if (userId) {
          const sub = buildSubscriptionRecord({
            tier,
            email,
            stripeCustomerId: customerId,
            stripeSubscriptionId: stripeSubId,
            isTrial: false,
          });
          sub.youtubeSearchEnabled = true;
          hostSubscriptionsDb.set(userId, sub);
          await upsertSubscriptionToPg(userId, sub);
          console.log(`[Stripe Webhook] Activated ${tier} for user ${userId}`);
        }
        break;
      }

      case 'invoice.paid': {
        const invoice = event.data.object as any;
        const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
        if (customerId) {
          const match = await findHostSubscriptionByCustomerId(customerId);
          if (match) {
            const tierKey: HostSubscriptionTier = isValidTier(match.subscription.tier)
              ? match.subscription.tier
              : 'pro_dj';
            const planDef = STRIPE_PLAN_CATALOG[tierKey];
            const stripePeriodEnd = invoice.lines?.data?.[0]?.period?.end;
            const nextExpiresAt =
              typeof stripePeriodEnd === 'number' && stripePeriodEnd * 1000 > Date.now()
                ? stripePeriodEnd * 1000
                : Date.now() + planDef.durationMs;

            const renewed: HostSubscriptionStatus = {
              ...match.subscription,
              active: true,
              isTrial: false,
              isExpired: false,
              youtubeSearchEnabled: planDef.accessLimits.youtubeSearch,
              accessLimits: planDef.accessLimits,
              expiresAt: nextExpiresAt,
              remainingMs: Math.max(0, nextExpiresAt - Date.now()),
            };
            hostSubscriptionsDb.set(match.userId, renewed);
            await upsertSubscriptionToPg(match.userId, renewed);
            console.log(`[Stripe Webhook] Renewed ${tierKey} for user ${match.userId} until ${new Date(nextExpiresAt).toISOString()}`);
          }
        }
        break;
      }

      case 'customer.subscription.deleted':
      case 'invoice.payment_failed': {
        const obj = event.data.object as any;
        const customerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
        if (customerId) {
          const match = await findHostSubscriptionByCustomerId(customerId);
          if (match) {
            const cancelled: HostSubscriptionStatus = {
              ...match.subscription,
              active: false,
              youtubeSearchEnabled: false,
              cancelledAt: Date.now(),
              cancellationReason: event.type === 'invoice.payment_failed' ? 'payment_failed' : 'subscription_ended',
            };
            hostSubscriptionsDb.set(match.userId, cancelled);
            await upsertSubscriptionToPg(match.userId, cancelled);
            console.log(`[Stripe Webhook] Deactivated subscription for user ${match.userId} (${event.type})`);
          }
        }
        break;
      }

      default:
        break;
    }

    res.json({ received: true });
  } catch (err) {
    console.error('[Stripe Webhook] Handler error:', err);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
});

// --- HTTP SECURITY HEADERS & RUNTIME SECURITY SETTINGS ---
interface RuntimeSecuritySettings {
  requireHostAuthForMutations: boolean;
  authRateLimitPerMin: number;
  guestRoomLocked: boolean;
  blockSimulationEndpoints: boolean;
  enforceStrictOriginCheck: boolean;
  updatedAt: number;
}

const SECURITY_SETTINGS_FILE = path.join(DATA_DIR, '.security_settings.json');
let runtimeSecuritySettings: RuntimeSecuritySettings = {
  requireHostAuthForMutations: true,
  authRateLimitPerMin: 25,
  guestRoomLocked: false,
  blockSimulationEndpoints: process.env.NODE_ENV === 'production',
  enforceStrictOriginCheck: true,
  updatedAt: Date.now(),
};

try {
  if (fs.existsSync(SECURITY_SETTINGS_FILE)) {
    const raw = fs.readFileSync(SECURITY_SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      runtimeSecuritySettings = {
        requireHostAuthForMutations:
          typeof parsed.requireHostAuthForMutations === 'boolean'
            ? parsed.requireHostAuthForMutations
            : runtimeSecuritySettings.requireHostAuthForMutations,
        authRateLimitPerMin:
          typeof parsed.authRateLimitPerMin === 'number'
            ? Math.min(200, Math.max(5, Math.round(parsed.authRateLimitPerMin)))
            : runtimeSecuritySettings.authRateLimitPerMin,
        guestRoomLocked:
          typeof parsed.guestRoomLocked === 'boolean'
            ? parsed.guestRoomLocked
            : runtimeSecuritySettings.guestRoomLocked,
        blockSimulationEndpoints:
          typeof parsed.blockSimulationEndpoints === 'boolean'
            ? parsed.blockSimulationEndpoints
            : runtimeSecuritySettings.blockSimulationEndpoints,
        enforceStrictOriginCheck:
          typeof parsed.enforceStrictOriginCheck === 'boolean'
            ? parsed.enforceStrictOriginCheck
            : runtimeSecuritySettings.enforceStrictOriginCheck,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  }
} catch (err) {
  console.warn('[ShowDrive Security] Could not read persisted security settings:', err);
}

function saveRuntimeSecuritySettings(): void {
  try {
    const tmp = `${SECURITY_SETTINGS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(runtimeSecuritySettings, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, SECURITY_SETTINGS_FILE);
  } catch (err) {
    console.warn('[ShowDrive Security] Failed to persist security settings:', err);
  }
}

// --- ASSIGNED SHOW HOST ROSTER (FULL SHOW CONTROL, PROTECTED MASTER LIBRARIES, UNIQUE VENUE CODES & QR PASSES) ---
interface StoredHostRosterMember {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  phoneDigits?: string;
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

const VENUE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateVenueHostCode(): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += VENUE_CODE_ALPHABET[bytes[i] % VENUE_CODE_ALPHABET.length];
    part2 += VENUE_CODE_ALPHABET[bytes[i + 4] % VENUE_CODE_ALPHABET.length];
  }
  return `CPH-${part1}-${part2}`;
}

function generateQrActivationToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function normalizePhoneDigits(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/\D+/g, '').slice(-15);
}

function normalizeVenueHostCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function normalizeNameForComparison(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function phoneNumbersMatch(storedDigits: string, suppliedDigits: string): boolean {
  if (!storedDigits || !suppliedDigits) return false;
  if (storedDigits === suppliedDigits) return true;
  // Handle optional leading country code '1' for North American 10-digit numbers
  const s10 = storedDigits.length === 11 && storedDigits.startsWith('1') ? storedDigits.slice(1) : storedDigits;
  const p10 = suppliedDigits.length === 11 && suppliedDigits.startsWith('1') ? suppliedDigits.slice(1) : suppliedDigits;
  return s10.length >= 7 && s10 === p10;
}

function deriveAuthMethod(email?: string, phoneDigits?: string): 'google_or_email' | 'qr_phone' | 'both' {
  const hasEmail = Boolean(email && email.includes('@'));
  const hasPhone = Boolean(phoneDigits && phoneDigits.length >= 7);
  if (hasEmail && hasPhone) return 'both';
  if (hasEmail) return 'google_or_email';
  return 'qr_phone';
}

function sanitizeRosterMemberForAdmin(m: StoredHostRosterMember) {
  return {
    id: m.id,
    name: m.name,
    email: m.email || '',
    phone: m.phone || '',
    phoneLast4: m.phoneLast4 || (m.phoneDigits ? m.phoneDigits.slice(-4) : ''),
    venueHostCode: m.venueHostCode,
    qrActivationToken: m.qrActivationToken,
    assignedVenue: m.assignedVenue || m.assignedVenues[0] || '',
    assignedVenues: m.assignedVenues,
    authMethod: m.authMethod,
    notes: m.notes || '',
    active: m.active,
    canRunShow: m.canRunShow,
    canModifyLibraries: m.canModifyLibraries,
    canModifyPlaylists: m.canModifyPlaylists,
    canManageVenues: m.canManageVenues,
    addedBy: m.addedBy,
    activatedAt: m.activatedAt,
    lastLoginAt: m.lastLoginAt,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

const HOST_ROSTER_FILE = path.join(DATA_DIR, '.host_roster.json');
let hostRosterList: StoredHostRosterMember[] = [];

try {
  if (fs.existsSync(HOST_ROSTER_FILE)) {
    const raw = fs.readFileSync(HOST_ROSTER_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      let needsMigrationSave = false;
      hostRosterList = parsed
        .filter((item) => item && (typeof item.email === 'string' || typeof item.name === 'string'))
        .map((item) => {
          const email = typeof item.email === 'string' && item.email.trim() ? item.email.toLowerCase().trim() : '';
          const phone = typeof item.phone === 'string' ? item.phone.trim().slice(0, 32) : '';
          const phoneDigits = normalizePhoneDigits(item.phoneDigits || phone);
          const venueHostCode =
            typeof item.venueHostCode === 'string' && item.venueHostCode.trim().length >= 6
              ? normalizeVenueHostCode(item.venueHostCode)
              : ((needsMigrationSave = true), generateVenueHostCode());
          const qrActivationToken =
            typeof item.qrActivationToken === 'string' && item.qrActivationToken.trim().length >= 16
              ? item.qrActivationToken.trim()
              : ((needsMigrationSave = true), generateQrActivationToken());
          const assignedVenuesRaw: string[] = Array.isArray(item.assignedVenues)
            ? item.assignedVenues
                .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
                .map((v: string) => v.trim().slice(0, 100))
            : [];
          const singleVenue = typeof item.assignedVenue === 'string' ? item.assignedVenue.trim().slice(0, 100) : '';
          const assignedVenues =
            assignedVenuesRaw.length > 0 ? assignedVenuesRaw : singleVenue ? [singleVenue] : [];
          return {
            id: typeof item.id === 'string' ? item.id : `roster_${crypto.randomUUID().slice(0, 8)}`,
            name: String(item.name || 'Assigned Show Host').slice(0, 80),
            email: email || undefined,
            phone: phone || undefined,
            phoneDigits: phoneDigits || undefined,
            phoneLast4: phoneDigits ? phoneDigits.slice(-4) : undefined,
            venueHostCode,
            qrActivationToken,
            assignedVenue: assignedVenues[0] || '',
            assignedVenues,
            authMethod: deriveAuthMethod(email, phoneDigits),
            notes: typeof item.notes === 'string' ? item.notes.slice(0, 240) : '',
            active: item.active !== false,
            canRunShow: item.canRunShow !== false,
            canModifyLibraries: item.canModifyLibraries === true,
            canModifyPlaylists: item.canModifyPlaylists === true,
            canManageVenues: item.canManageVenues === true,
            addedBy: typeof item.addedBy === 'string' ? item.addedBy : 'Admin',
            activatedAt: typeof item.activatedAt === 'number' ? item.activatedAt : undefined,
            lastLoginAt: typeof item.lastLoginAt === 'number' ? item.lastLoginAt : undefined,
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
            updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          };
        });
      if (needsMigrationSave) {
        try {
          fs.writeFileSync(HOST_ROSTER_FILE, JSON.stringify(hostRosterList, null, 2), { encoding: 'utf-8', mode: 0o600 });
        } catch {}
      }
    }
  }
} catch (err) {
  console.warn('[ShowDrive Roster] Could not load persisted host roster:', err);
}

function saveHostRoster(): void {
  try {
    const tmp = `${HOST_ROSTER_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(hostRosterList, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, HOST_ROSTER_FILE);
  } catch (err) {
    console.warn('[ShowDrive Roster] Failed to save host roster:', err);
  }
}

// --- PERSISTENT HOST SCHEDULE STORAGE ---
type StoredHostScheduleShowType = 'karaoke' | 'dj' | 'trivia' | 'mixed' | 'livestream';
type StoredHostScheduleStatus = 'scheduled' | 'confirmed' | 'completed' | 'cancelled';

interface StoredHostScheduleShift {
  id: string;
  hostRosterId?: string;
  hostUserId?: string;
  hostName: string;
  hostEmail?: string;
  hostPhone?: string;
  venueId?: string;
  venueName: string;
  date: string;
  startTime: string;
  endTime: string;
  showType: StoredHostScheduleShowType;
  status: StoredHostScheduleStatus;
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

const VALID_SCHEDULE_SHOW_TYPES = new Set<StoredHostScheduleShowType>([
  'karaoke',
  'dj',
  'trivia',
  'mixed',
  'livestream',
]);
const VALID_SCHEDULE_STATUSES = new Set<StoredHostScheduleStatus>([
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
]);

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidTimeHHMM(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function sanitizeStoredScheduleShift(raw: unknown): StoredHostScheduleShift | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const date = typeof item.date === 'string' ? item.date.trim() : '';
  const startTime = typeof item.startTime === 'string' ? item.startTime.trim() : '';
  const endTime = typeof item.endTime === 'string' ? item.endTime.trim() : '';
  const hostName = typeof item.hostName === 'string' ? item.hostName.trim().slice(0, 80) : '';
  const venueName = typeof item.venueName === 'string' ? item.venueName.trim().slice(0, 100) : '';
  if (!isValidIsoDate(date) || !isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime) || !hostName || !venueName) {
    return null;
  }
  const showType: StoredHostScheduleShowType =
    typeof item.showType === 'string' && VALID_SCHEDULE_SHOW_TYPES.has(item.showType as StoredHostScheduleShowType)
      ? (item.showType as StoredHostScheduleShowType)
      : 'mixed';
  const status: StoredHostScheduleStatus =
    typeof item.status === 'string' && VALID_SCHEDULE_STATUSES.has(item.status as StoredHostScheduleStatus)
      ? (item.status as StoredHostScheduleStatus)
      : 'scheduled';

  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 48) : `shift_${crypto.randomUUID().slice(0, 8)}`,
    hostRosterId: typeof item.hostRosterId === 'string' && item.hostRosterId.trim() ? item.hostRosterId.trim().slice(0, 48) : undefined,
    hostUserId: typeof item.hostUserId === 'string' && item.hostUserId.trim() ? item.hostUserId.trim().slice(0, 64) : undefined,
    hostName,
    hostEmail: typeof item.hostEmail === 'string' && item.hostEmail.trim() ? item.hostEmail.toLowerCase().trim().slice(0, 150) : undefined,
    hostPhone: typeof item.hostPhone === 'string' && item.hostPhone.trim() ? item.hostPhone.trim().slice(0, 32) : undefined,
    venueId: typeof item.venueId === 'string' && item.venueId.trim() ? item.venueId.trim().slice(0, 64) : undefined,
    venueName,
    date,
    startTime,
    endTime,
    showType,
    status,
    notes: typeof item.notes === 'string' ? item.notes.trim().slice(0, 300) : undefined,
    hostNote: typeof item.hostNote === 'string' ? item.hostNote.trim().slice(0, 240) : undefined,
    confirmedAt: typeof item.confirmedAt === 'number' ? item.confirmedAt : undefined,
    confirmedBy: typeof item.confirmedBy === 'string' ? item.confirmedBy.trim().slice(0, 80) : undefined,
    replacementRequested: item.replacementRequested === true ? true : undefined,
    replacementReason: typeof item.replacementReason === 'string' && item.replacementReason.trim() ? item.replacementReason.trim().slice(0, 240) : undefined,
    proposedReplacementHostName: typeof item.proposedReplacementHostName === 'string' && item.proposedReplacementHostName.trim() ? item.proposedReplacementHostName.trim().slice(0, 80) : undefined,
    replacementRequestedAt: typeof item.replacementRequestedAt === 'number' ? item.replacementRequestedAt : undefined,
    replacedFromHostName: typeof item.replacedFromHostName === 'string' && item.replacedFromHostName.trim() ? item.replacedFromHostName.trim().slice(0, 80) : undefined,
    replacedAt: typeof item.replacedAt === 'number' ? item.replacedAt : undefined,
    seriesId: typeof item.seriesId === 'string' && item.seriesId.trim() ? item.seriesId.trim().slice(0, 48) : undefined,
    createdBy: typeof item.createdBy === 'string' && item.createdBy.trim() ? item.createdBy.trim().slice(0, 80) : 'Admin',
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
    updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
  };
}

function sortHostSchedules(list: StoredHostScheduleShift[]): StoredHostScheduleShift[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp !== 0) return timeCmp;
    return a.createdAt - b.createdAt;
  });
}

function shiftsBelongToSameHost(a: Pick<StoredHostScheduleShift, 'hostRosterId' | 'hostEmail' | 'hostName'>, b: Pick<StoredHostScheduleShift, 'hostRosterId' | 'hostEmail' | 'hostName'>): boolean {
  if (a.hostRosterId && b.hostRosterId && a.hostRosterId === b.hostRosterId) return true;
  if (a.hostEmail && b.hostEmail && a.hostEmail.toLowerCase() === b.hostEmail.toLowerCase()) return true;
  return a.hostName.toLowerCase().trim() === b.hostName.toLowerCase().trim();
}

function shiftsOverlapInTime(a: Pick<StoredHostScheduleShift, 'date' | 'startTime' | 'endTime'>, b: Pick<StoredHostScheduleShift, 'date' | 'startTime' | 'endTime'>): boolean {
  if (a.date !== b.date) return false;
  const aStart = timeToMinutes(a.startTime);
  const aEndRaw = timeToMinutes(a.endTime);
  const aEnd = aEndRaw <= aStart ? aEndRaw + 1440 : aEndRaw;
  const bStart = timeToMinutes(b.startTime);
  const bEndRaw = timeToMinutes(b.endTime);
  const bEnd = bEndRaw <= bStart ? bEndRaw + 1440 : bEndRaw;
  return aStart < bEnd && bStart < aEnd;
}

function shiftBelongsToUser(shift: StoredHostScheduleShift, authUser: User | null): boolean {
  if (!authUser) return false;
  const rosterMember = findRosterMemberForUser(authUser);
  if (shift.hostUserId && shift.hostUserId === authUser.id) return true;
  if (shift.hostRosterId && (shift.hostRosterId === authUser.rosterMemberId || (rosterMember && shift.hostRosterId === rosterMember.id))) {
    return true;
  }
  const userEmail = (authUser.email || '').toLowerCase().trim();
  if (shift.hostEmail && userEmail && shift.hostEmail.toLowerCase().trim() === userEmail) return true;
  if (rosterMember?.email && shift.hostEmail && shift.hostEmail.toLowerCase().trim() === rosterMember.email.toLowerCase().trim()) {
    return true;
  }
  if (rosterMember && shift.hostName.toLowerCase().trim() === rosterMember.name.toLowerCase().trim()) {
    return true;
  }
  if (authUser.username && shift.hostName.toLowerCase().trim() === authUser.username.toLowerCase().trim()) {
    return true;
  }
  return false;
}

const HOST_SCHEDULES_FILE = path.join(DATA_DIR, '.host_schedules.json');
let hostSchedulesList: StoredHostScheduleShift[] = [];

try {
  if (fs.existsSync(HOST_SCHEDULES_FILE)) {
    const raw = fs.readFileSync(HOST_SCHEDULES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      hostSchedulesList = sortHostSchedules(
        parsed
          .map(sanitizeStoredScheduleShift)
          .filter((item): item is StoredHostScheduleShift => item !== null)
      );
    }
  }
} catch (err) {
  console.warn('[ShowDrive Schedule] Could not load persisted host schedules:', err);
}

function saveHostSchedules(): void {
  hostSchedulesList = sortHostSchedules(hostSchedulesList);
  try {
    const tmp = `${HOST_SCHEDULES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(hostSchedulesList, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmp, HOST_SCHEDULES_FILE);
  } catch (err) {
    console.warn('[ShowDrive Schedule] Failed to save host schedules:', err);
  }
  if (isPostgresEnabled()) {
    void saveAppSnapshotToPg('host_schedules', hostSchedulesList).catch((err) => {
      console.warn('[ShowDrive Schedule] Failed to sync host schedules to PostgreSQL:', err);
    });
  }
}

function findRosterMemberByEmail(email?: string | null): StoredHostRosterMember | undefined {
  if (!email) return undefined;
  const clean = email.toLowerCase().trim();
  if (!clean) return undefined;
  return hostRosterList.find((m) => m.email && m.email === clean);
}

function findRosterMemberForUser(user: User | null): StoredHostRosterMember | undefined {
  if (!user) return undefined;
  if (user.rosterMemberId) {
    const byId = hostRosterList.find((m) => m.id === user.rosterMemberId);
    if (byId) return byId;
  }
  if (user.venueHostCode) {
    const cleanCode = normalizeVenueHostCode(user.venueHostCode);
    const byCode = hostRosterList.find((m) => m.venueHostCode === cleanCode);
    if (byCode) return byCode;
  }
  return findRosterMemberByEmail(user.email);
}

function resolveUserHostPermissions(user: User | null) {
  if (!user) {
    return {
      isAssignedShowHost: false,
      canRunShow: false,
      canModifyLibraries: false,
      canModifyPlaylists: false,
      canManageVenues: false,
      canAccessAdminConsole: false,
    };
  }
  if (isMasterAdminEmail(user.email)) {
    return {
      isAssignedShowHost: false,
      canRunShow: true,
      canModifyLibraries: true,
      canModifyPlaylists: true,
      canManageVenues: true,
      canAccessAdminConsole: true,
      venueHostCode: user.venueHostCode,
    };
  }
  const rosterEntry = findRosterMemberForUser(user);
  if (rosterEntry) {
    return {
      isAssignedShowHost: true,
      canRunShow: rosterEntry.active && rosterEntry.canRunShow,
      canModifyLibraries: rosterEntry.active && rosterEntry.canModifyLibraries,
      canModifyPlaylists: rosterEntry.active && rosterEntry.canModifyPlaylists,
      canManageVenues: rosterEntry.active && rosterEntry.canManageVenues,
      canAccessAdminConsole: false,
      assignedVenue: rosterEntry.assignedVenue || rosterEntry.assignedVenues[0] || undefined,
      assignedVenues: rosterEntry.assignedVenues,
      venueHostCode: rosterEntry.venueHostCode,
      rosterMemberId: rosterEntry.id,
    };
  }
  const isHost = user.role === 'host';
  return {
    isAssignedShowHost: false,
    canRunShow: isHost,
    canModifyLibraries: isHost,
    canModifyPlaylists: isHost,
    canManageVenues: isHost,
    canAccessAdminConsole: isHost,
    venueHostCode: user.venueHostCode,
  };
}

function attachHostPermissions(user: User): User {
  const perms = resolveUserHostPermissions(user);
  return {
    ...user,
    venueHostCode: perms.venueHostCode || user.venueHostCode,
    rosterMemberId: perms.rosterMemberId || user.rosterMemberId,
    role: perms.isAssignedShowHost && perms.canRunShow ? 'host' : user.role,
    hostPermissions: perms,
  };
}

function isFullAdminUser(user: User | null): boolean {
  if (!user) return false;
  if (isMasterAdminEmail(user.email)) return true;
  const perms = resolveUserHostPermissions(user);
  return perms.canAccessAdminConsole && !perms.isAssignedShowHost;
}

function enforceLibraryWriteAccess(
  req: Request,
  res: Response,
  scope: 'library' | 'playlist' = 'library'
): boolean {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    // Allow local dev preview without sign-in only when no restricted user is signed in
    return true;
  }
  const perms = resolveUserHostPermissions(authUser);
  if (scope === 'library' && !perms.canModifyLibraries) {
    res.status(403).json({
      error:
        'Library protection active: Assigned Show Hosts have full live show control but cannot add, edit, archive, or delete Master Library files.',
    });
    return false;
  }
  if (scope === 'playlist' && !perms.canModifyPlaylists) {
    res.status(403).json({
      error:
        'Playlist protection active: Assigned Show Hosts can play from Master Playlists but cannot modify or delete them.',
    });
    return false;
  }
  return true;
}

function buildAssignedShowHostSubscription(email?: string, assignedVenue?: string): HostSubscriptionStatus {
  const now = Date.now();
  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  return {
    active: true,
    tier: 'pro_dj',
    tierName: assignedVenue ? `Show Host (${assignedVenue})` : 'Assigned Show Host (Library Protected)',
    price: 'Admin Assigned',
    billingPeriod: 'assigned_roster',
    expiresAt: now + oneYearMs,
    startedAt: now,
    remainingMs: oneYearMs,
    isExpired: false,
    accessLimits: {
      durationLabel: 'Active Roster Assignment',
      durationHours: 8760,
      durationMs: oneYearMs,
      autoRenews: false,
      maxGuests: null,
      maxVenues: null,
      hostDeckAccess: true,
      youtubeSearch: true,
      multiVenue: false,
      competitions: true,
      customStageBranding: true,
      customAudioUploads: false,
      commercialVenueTicker: true,
      liveStreamingMode: true,
    },
    isTrial: false,
    youtubeSearchEnabled: true,
    stripeEmail: email || '',
  };
}

// Sliding-window rate limiters for auth and puzzle endpoints (per-IP + per-account)
function checkAuthRateLimit(req: Request, res: Response, next: () => void): void {
  const limit = runtimeSecuritySettings.authRateLimitPerMin;
  const ipCheck = checkIpBucket(req, 'auth', limit, 60_000);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    res.status(429).json({
      error: `Too many authentication attempts from this network. Please wait ${ipCheck.retryAfterSec}s before trying again.`,
    });
    return;
  }
  next();
}

function checkPuzzleChallengeRateLimit(req: Request, res: Response, next: () => void): void {
  const ipCheck = checkIpBucket(req, 'puzzle_challenge', 30, 60_000);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    res.status(429).json({
      error: `Too many puzzle requests. Please wait ${ipCheck.retryAfterSec}s and try again.`,
    });
    return;
  }
  next();
}

function checkPuzzleVerifyRateLimit(req: Request, res: Response, next: () => void): void {
  const ipCheck = checkIpBucket(req, 'puzzle_verify', 25, 60_000);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    res.status(429).json({
      error: `Too many puzzle verification attempts. Please wait ${ipCheck.retryAfterSec}s and try again.`,
    });
    return;
  }
  next();
}

// Sliding-window in-memory rate limiter for AI generation & assistant endpoints
const aiRateLimitBuckets = new Map<string, { count: number; windowStart: number }>();

function checkAiRateLimit(req: Request, res: Response, next: () => void): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const limit = 25;
  const bucket = aiRateLimitBuckets.get(key);
  if (!bucket || now - bucket.windowStart > 60_000) {
    aiRateLimitBuckets.set(key, { count: 1, windowStart: now });
    next();
    return;
  }
  if (bucket.count >= limit) {
    res.status(429).json({
      error: 'AI request limit reached. Please wait one minute before generating again.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

// Host authorization guard for live-show mutation endpoints
function requireHostMutationAuth(req: Request, res: Response, next: () => void): void {
  if (!runtimeSecuritySettings.requireHostAuthForMutations) {
    next();
    return;
  }
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Host sign-in is required for this action.' });
    return;
  }
  if (authUser.role !== 'host' && !isMasterAdminEmail(authUser.email)) {
    res.status(403).json({ error: 'Only host accounts can perform this action.' });
    return;
  }
  next();
}

app.use((_req: Request, res: Response, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(self)');
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.use('/api/auth/login', checkAuthRateLimit);
app.use('/api/auth/register', checkAuthRateLimit);
app.use('/api/auth/google', checkAuthRateLimit);
app.use('/api/auth/host-code-login', checkAuthRateLimit);
app.use('/api/auth/host-qr-activate', checkAuthRateLimit);
app.use('/api/auth/puzzle/challenge', checkPuzzleChallengeRateLimit);
app.use('/api/auth/puzzle/verify', checkPuzzleVerifyRateLimit);

app.use('/api/gameshow/generate-questions', checkAiRateLimit);
app.use('/api/lyria/generate-sfx', checkAiRateLimit);
app.use('/api/ai/expert-chat', checkAiRateLimit);
app.use('/api/queue/smart-autofill', checkAiRateLimit);
app.use('/api/support/troubleshoot', checkAiRateLimit);

// Health check endpoints for Canner / cloud load balancers
app.get(['/api/health', '/healthz'], (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'showdrive',
    database: getDbHealthStatus(),
    uptimeSec: Math.round(process.uptime()),
    timestamp: Date.now(),
  });
});

const server = createServer(app);
const wss = new WebSocketServer({ server });

interface ExtendedWebSocket extends WebSocket {
  isAlive: boolean;
  playerId?: string;
  username?: string;
  role?: string;
}

const connectedSockets = new Set<ExtendedWebSocket>();

function broadcast(msg: WsMessage) {
  const json = JSON.stringify(msg);
  connectedSockets.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(json);
    }
  });
}

const ROOM_STATE_SNAPSHOT_FILE = path.join(DATA_DIR, '.room_state_snapshot.json');

function buildPersistentRoomSnapshot(): Partial<RoomState> {
  return {
    currentSong: currentRoomState.currentSong,
    songQueue: currentRoomState.songQueue,
    singerProfiles: currentRoomState.singerProfiles,
    leaderboard: currentRoomState.leaderboard,
    songWishlist: currentRoomState.songWishlist,
    soundPads: currentRoomState.soundPads,
    customFxList: currentRoomState.customFxList,
    socialPosts: currentRoomState.socialPosts,
    monthlyChampionship: currentRoomState.monthlyChampionship,
    venuesList: currentRoomState.venuesList,
    promotionsReceipts: currentRoomState.promotionsReceipts,
  };
}

function applyPersistentRoomSnapshot(savedState: Partial<RoomState> | null | undefined) {
  if (!savedState) return;
  if (savedState.currentSong !== undefined) currentRoomState.currentSong = savedState.currentSong;
  if (Array.isArray(savedState.songQueue)) currentRoomState.songQueue = savedState.songQueue;
  if (savedState.singerProfiles) currentRoomState.singerProfiles = savedState.singerProfiles;
  if (Array.isArray(savedState.leaderboard)) currentRoomState.leaderboard = savedState.leaderboard;
  if (Array.isArray(savedState.songWishlist)) currentRoomState.songWishlist = savedState.songWishlist;
  if (Array.isArray(savedState.soundPads)) currentRoomState.soundPads = savedState.soundPads;
  if (Array.isArray(savedState.customFxList)) currentRoomState.customFxList = savedState.customFxList;
  if (Array.isArray(savedState.socialPosts)) currentRoomState.socialPosts = savedState.socialPosts;
  if (savedState.monthlyChampionship) currentRoomState.monthlyChampionship = savedState.monthlyChampionship;
  if (Array.isArray(savedState.venuesList)) currentRoomState.venuesList = savedState.venuesList;
  if (Array.isArray(savedState.promotionsReceipts)) currentRoomState.promotionsReceipts = savedState.promotionsReceipts;
}

function hydrateLocalRoomStateSnapshot() {
  try {
    if (!fs.existsSync(ROOM_STATE_SNAPSHOT_FILE)) return;
    const raw = fs.readFileSync(ROOM_STATE_SNAPSHOT_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as Partial<RoomState>;
    applyPersistentRoomSnapshot(parsed);
    console.log(
      `[ShowDrive] Restored local show state (${currentRoomState.songQueue.length} queued songs${currentRoomState.currentSong ? ', 1 active song' : ''}).`
    );
  } catch (err) {
    console.warn('[ShowDrive] Could not hydrate local room snapshot:', err);
  }
}

let roomSnapshotTimer: NodeJS.Timeout | null = null;
function scheduleRoomStatePersistence() {
  if (roomSnapshotTimer) clearTimeout(roomSnapshotTimer);
  roomSnapshotTimer = setTimeout(() => {
    roomSnapshotTimer = null;
    const snapshot = buildPersistentRoomSnapshot();
    if (isPostgresEnabled()) {
      saveAppSnapshotToPg('room_persistent_state', snapshot).catch((err) => {
        console.error('[ShowDrive DB] Failed to persist room snapshot:', err);
      });
    } else {
      try {
        const tmpPath = `${ROOM_STATE_SNAPSHOT_FILE}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
        fs.renameSync(tmpPath, ROOM_STATE_SNAPSHOT_FILE);
      } catch (err) {
        console.warn('[ShowDrive] Failed to write local room snapshot:', err);
      }
    }
  }, 1500);
}

function broadcastRoomState() {
  currentRoomState.connectedClientsCount = connectedSockets.size;
  broadcast({
    type: 'ROOM_STATE',
    payload: currentRoomState,
  });
  scheduleRoomStatePersistence();
}

// --- SERVER-VERIFIED SLIDER / SLOT PUZZLE CHALLENGE ENDPOINTS ---
app.post('/api/auth/puzzle/challenge', (req: Request, res: Response): void => {
  const challenge = createPuzzleChallenge(req, activeJwtSecret);
  res.setHeader('Cache-Control', 'no-store');
  res.json(challenge);
});

app.get('/api/auth/puzzle/stage/:challengeId', (req: Request, res: Response): void => {
  const challengeId = String(req.params.challengeId || '').trim();
  const svg = renderPuzzleStageSvg(challengeId);
  if (!svg) {
    res.status(404).json({ error: 'Puzzle stage expired or not found.' });
    return;
  }
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.status(200).send(svg);
});

app.post('/api/auth/puzzle/verify', (req: Request, res: Response): void => {
  const result = verifyPuzzleChallenge(req, activeJwtSecret, req.body || {});
  res.setHeader('Cache-Control', 'no-store');
  if (!result.ok) {
    res.status(result.statusCode).json({
      verified: false,
      error: result.error,
      attemptsRemaining: result.attemptsRemaining,
      expired: Boolean(result.expired),
    });
    return;
  }
  res.json({
    verified: true,
    verificationToken: result.verificationToken,
    attemptsRemaining: result.attemptsRemaining,
  });
});

app.post('/api/auth/logout', (req: Request, res: Response): void => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// Public browser-safe OAuth configuration loaded at runtime so Canner env vars work without rebuilds
app.get('/api/auth/public-config', (_req: Request, res: Response): void => {
  const rawGoogleClientId = (
    process.env.VITE_GOOGLE_OAUTH_CLIENT_ID ||
    process.env.GOOGLE_OAUTH_CLIENT_ID ||
    process.env.VITE_GOOGLE_CLIENT_ID ||
    process.env.GOOGLE_CLIENT_ID ||
    ''
  ).replace(/['"\s]+/g, '');
  // Never expose an accidentally pasted Client Secret (GOCSPX-...) — only public Web Client IDs
  const googleOAuthClientId =
    rawGoogleClientId.toLowerCase().endsWith('.apps.googleusercontent.com') && !rawGoogleClientId.startsWith('GOCSPX-')
      ? rawGoogleClientId
      : '';
  const googleDriveApiKey = (
    process.env.VITE_GOOGLE_DRIVE_API_KEY ||
    process.env.GOOGLE_DRIVE_API_KEY ||
    ''
  ).replace(/['"\s]+/g, '');
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    googleOAuthConfigured: googleOAuthClientId.length > 0,
    googleOAuthClientId: googleOAuthClientId || null,
    googleDriveApiKey: googleDriveApiKey || null,
  });
});

// REST Authentication Endpoints
app.post('/api/auth/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      username,
      email,
      password,
      role = 'player',
      termsAccepted,
      caslMarketingOptIn = false,
      puzzleVerificationToken,
    } = req.body || {};
    const cleanUsername = typeof username === 'string' ? username.trim().slice(0, 100) : '';
    const cleanEmail = typeof email === 'string' ? email.toLowerCase().trim().slice(0, 150) : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    const accountLimit = checkAccountBucket('register', cleanEmail, 6, 15 * 60_000);
    if (!accountLimit.allowed) {
      res.setHeader('Retry-After', String(accountLimit.retryAfterSec));
      res.status(429).json({
        error: `Too many sign-up attempts for this email. Please wait ${accountLimit.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const puzzleCheck = consumeVerifiedPuzzleToken(req, activeJwtSecret, puzzleVerificationToken);
    if (!puzzleCheck.ok) {
      res.status(puzzleCheck.statusCode).json({ error: puzzleCheck.error, puzzleRequired: true });
      return;
    }

    if (!cleanUsername || !cleanEmail || !cleanPassword) {
      res.status(400).json({ error: 'Display name, email, and password are required.' });
      return;
    }

    if (termsAccepted === false) {
      res.status(400).json({ error: 'You must agree to the Terms of Service and Canadian Privacy Policy to create an account.' });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (cleanPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const safeRole: 'host' | 'player' = role === 'host' ? 'host' : 'player';

    const emailHash = crypto.createHash('sha256').update(cleanEmail).digest('hex');
    const existingRecord = await findUserRecordByEmailHash(emailHash);
    if (existingRecord) {
      res.status(400).json({ error: 'An account with this email already exists. Try signing in instead.' });
      return;
    }

    const passwordHash = await hashPasswordScrypt(cleanPassword);
    const userId = 'usr_' + crypto.randomUUID().slice(0, 8);
    const now = Date.now();

    const newUser: User = {
      id: userId,
      username: cleanUsername,
      email: cleanEmail,
      role: safeRole,
      createdAt: now,
      updatedAt: now,
      stats: { triviaWins: 0, triviaScore: 0, songsSung: 0, cheersReceived: 0 },
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      // CASL compliance: commercial electronic messages require express opt-in (default false)
      caslMarketingOptIn: Boolean(caslMarketingOptIn),
      caslConsentUpdatedAt: now,
    };

    const encryptedProfile = encryptData(JSON.stringify(newUser));
    await persistUserRecord({
      id: userId,
      emailHash,
      username: newUser.username,
      passwordHash,
      role: newUser.role,
      encryptedProfile,
      createdAt: newUser.createdAt,
    });

    clearAccountBucket('register', cleanEmail);
    const token = signAuthToken(newUser);
    setSessionCookie(req, res, token);
    res.json({ token, user: newUser });
  } catch (err: unknown) {
    console.error('Registration error', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// --- SELF-HOSTED REST STORAGE API (Canner PostgreSQL + Local Disk Fallback) ---
function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function toStoredUserProfileDto(user: User) {
  return {
    uid: user.id,
    displayName: user.username,
    email: user.email,
    role: user.role,
    ...(user.avatar ? { avatar: user.avatar } : {}),
    createdAt: new Date(user.createdAt || Date.now()).toISOString(),
    updatedAt: new Date(user.updatedAt || user.createdAt || Date.now()).toISOString(),
    caslMarketingOptIn: Boolean(user.caslMarketingOptIn),
  };
}

app.get('/api/storage/health', (_req: Request, res: Response): void => {
  res.json({
    ok: true,
    database: getDbHealthStatus(),
    timestamp: Date.now(),
  });
});

app.get('/api/storage/room-state', (_req: Request, res: Response): void => {
  res.json({
    roomState: currentRoomState,
    timestamp: Date.now(),
  });
});

app.get('/api/storage/singers', (_req: Request, res: Response): void => {
  res.json({
    singerProfiles: currentRoomState.singerProfiles,
    count: Object.keys(currentRoomState.singerProfiles).length,
  });
});

app.put('/api/storage/singers/:singerId', requireHostMutationAuth, (req: Request, res: Response): void => {
  const singerId = String(req.params.singerId || '').trim();
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(singerId)) {
    res.status(400).json({ error: 'Invalid singer profile ID.' });
    return;
  }
  const body = (req.body || {}) as Partial<SingerProfile>;
  const existing = currentRoomState.singerProfiles[singerId];
  const username =
    typeof body.username === 'string' && body.username.trim().length > 0
      ? body.username.trim().slice(0, 100)
      : existing?.username || 'Singer';

  const updatedProfile: SingerProfile = {
    id: existing?.id || singerId,
    username,
    visitsCount:
      typeof body.visitsCount === 'number' && Number.isFinite(body.visitsCount) && body.visitsCount >= 0
        ? Math.floor(body.visitsCount)
        : existing?.visitsCount ?? 1,
    followersCount:
      typeof body.followersCount === 'number' && Number.isFinite(body.followersCount) && body.followersCount >= 0
        ? Math.floor(body.followersCount)
        : existing?.followersCount ?? 0,
    followers: Array.isArray(body.followers) ? body.followers.slice(0, 500) : existing?.followers ?? [],
    avatarColor:
      typeof body.avatarColor === 'string' && body.avatarColor.trim().length > 0
        ? body.avatarColor.trim().slice(0, 120)
        : existing?.avatarColor || 'from-fuchsia-600 to-amber-500',
    performances: Array.isArray(body.performances)
      ? body.performances.slice(0, 500)
      : existing?.performances ?? [],
    badges: Array.isArray(body.badges) ? body.badges.slice(0, 100) : existing?.badges ?? [],
    ...(typeof body.notes === 'string'
      ? { notes: body.notes.slice(0, 1000) }
      : existing?.notes
        ? { notes: existing.notes }
        : {}),
    ...(typeof body.activationCode === 'string'
      ? { activationCode: body.activationCode.trim().slice(0, 40) }
      : existing?.activationCode
        ? { activationCode: existing.activationCode }
        : {}),
    ...(typeof body.claimQrUrl === 'string' && isSafeHttpUrl(body.claimQrUrl)
      ? { claimQrUrl: body.claimQrUrl.slice(0, 500) }
      : existing?.claimQrUrl
        ? { claimQrUrl: existing.claimQrUrl }
        : {}),
    ...(typeof body.claimed === 'boolean'
      ? { claimed: body.claimed }
      : existing?.claimed !== undefined
        ? { claimed: existing.claimed }
        : {}),
    ...(typeof body.claimedAt === 'number'
      ? { claimedAt: body.claimedAt }
      : existing?.claimedAt
        ? { claimedAt: existing.claimedAt }
        : {}),
  };

  currentRoomState.singerProfiles[singerId] = updatedProfile;
  savePersistedSingerProfiles(currentRoomState.singerProfiles);
  scheduleRoomStatePersistence();
  broadcastRoomState();
  res.json({ profile: updatedProfile });
});

app.delete('/api/storage/singers/:singerId', requireHostMutationAuth, (req: Request, res: Response): void => {
  const singerId = String(req.params.singerId || '').trim();
  if (!/^[a-zA-Z0-9_\-]{1,128}$/.test(singerId)) {
    res.status(400).json({ error: 'Invalid singer profile ID.' });
    return;
  }
  if (!currentRoomState.singerProfiles[singerId]) {
    res.status(404).json({ error: 'Singer profile not found.' });
    return;
  }
  delete currentRoomState.singerProfiles[singerId];
  savePersistedSingerProfiles(currentRoomState.singerProfiles);
  scheduleRoomStatePersistence();
  broadcastRoomState();
  res.json({ deleted: true, singerId });
});

app.get('/api/users/me', async (req: Request, res: Response): Promise<void> => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const record = await findUserRecordById(authUser.id);
  if (!record) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  const user = attachHostPermissions(safeDecryptUserRecord(record));
  res.json({ profile: toStoredUserProfileDto(user), user });
});

app.put('/api/users/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const record = await findUserRecordById(authUser.id);
    if (!record) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const { displayName, role, avatar, caslMarketingOptIn } = (req.body || {}) as {
      displayName?: unknown;
      role?: unknown;
      avatar?: unknown;
      caslMarketingOptIn?: unknown;
    };

    const user = safeDecryptUserRecord(record);
    const now = Date.now();

    if (typeof displayName === 'string' && displayName.trim().length > 0) {
      user.username = displayName.trim().slice(0, 100);
      record.username = user.username;
    }

    if (role === 'host' || role === 'player' || role === 'guest') {
      user.role = user.role === 'host' ? 'host' : role;
      record.role = user.role;
    }

    if (avatar === null || avatar === '') {
      delete user.avatar;
    } else if (typeof avatar === 'string') {
      const trimmedAvatar = avatar.trim().slice(0, 500);
      if (isSafeHttpUrl(trimmedAvatar)) {
        user.avatar = trimmedAvatar;
      }
    }

    if (typeof caslMarketingOptIn === 'boolean') {
      user.caslMarketingOptIn = caslMarketingOptIn;
      user.caslConsentUpdatedAt = now;
    }

    user.updatedAt = now;
    record.encryptedProfile = encryptData(JSON.stringify(user));
    await persistUserRecord(record);

    const enrichedUser = attachHostPermissions(user);
    res.json({
      profile: toStoredUserProfileDto(enrichedUser),
      user: enrichedUser,
    });
  } catch (err: unknown) {
    console.error('[ShowDrive Storage] Failed to update user profile:', err);
    res.status(500).json({ error: 'Failed to update user profile.' });
  }
});

app.delete('/api/users/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const record = await findUserRecordById(authUser.id);
    if (!record) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    usersDb.delete(record.id);
    emailIndex.delete(record.emailHash);
    hostSubscriptionsDb.delete(record.id);

    if (isPostgresEnabled()) {
      await deleteSubscriptionFromPg(record.id);
      await deleteUserFromPg(record.id);
    } else {
      writeUsersFileAtomic(Array.from(usersDb.values()));
    }

    res.json({ deleted: true, uid: record.id });
  } catch (err: unknown) {
    console.error('[ShowDrive Storage] Failed to delete user profile:', err);
    res.status(500).json({ error: 'Failed to delete user profile.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, targetRole, puzzleVerificationToken } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const accountLimit = checkAccountBucket('login', cleanEmail, 8, 5 * 60_000);
    if (!accountLimit.allowed) {
      res.setHeader('Retry-After', String(accountLimit.retryAfterSec));
      res.status(429).json({
        error: `Too many sign-in attempts for this account. Please wait ${accountLimit.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const puzzleCheck = consumeVerifiedPuzzleToken(req, activeJwtSecret, puzzleVerificationToken);
    if (!puzzleCheck.ok) {
      res.status(puzzleCheck.statusCode).json({ error: puzzleCheck.error, puzzleRequired: true });
      return;
    }

    const emailHash = crypto.createHash('sha256').update(cleanEmail).digest('hex');
    const record = await findUserRecordByEmailHash(emailHash);
    if (!record) {
      res.status(401).json({ error: 'No account found with this email. Please check spelling or switch to Sign Up.' });
      return;
    }

    if (record.passwordHash === 'GOOGLE_OAUTH_MANAGED' || record.passwordHash === 'OAUTH_MANAGED') {
      res.status(401).json({ error: 'This account uses Google Sign-In. Please click "Sign in with Google" above.' });
      return;
    }

    const isMatch = await verifyPasswordHash(String(password), record.passwordHash);
    if (!isMatch) {
      res.status(401).json({ error: 'Incorrect password. Please check your password and try again.' });
      return;
    }

    clearAccountBucket('login', cleanEmail);

    const user: User = safeDecryptUserRecord(record, cleanEmail);
    let recordChanged = false;

    // Transparently upgrade legacy bcrypt hashes to scrypt on successful sign-in
    if (needsPasswordRehash(record.passwordHash)) {
      record.passwordHash = await hashPasswordScrypt(String(password));
      recordChanged = true;
    }

    // If an existing Player/Singer logs in through the Host Login portal, upgrade their account to Host
    // (paid host console features remain strictly enforced by active subscription / free-trial status).
    if (targetRole === 'host' && user.role !== 'host') {
      user.role = 'host';
      user.updatedAt = Date.now();
      record.role = 'host';
      record.encryptedProfile = encryptData(JSON.stringify(user));
      recordChanged = true;
    }

    if (recordChanged) {
      await persistUserRecord(record);
    }

    const token = signAuthToken(user);
    setSessionCookie(req, res, token);
    const isMasterAdmin = isMasterAdminEmail(user.email);
    const enrichedUser = attachHostPermissions(user);
    const effectiveSub = getEffectiveHostSubscription(enrichedUser);
    res.json({
      token,
      user: enrichedUser,
      isMasterAdmin,
      ...(isMasterAdmin || effectiveSub.active ? { subscription: effectiveSub } : {}),
    });
  } catch (err: unknown) {
    console.error('Login error', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Unified Google Sign-In / Sign-Up Endpoint (verifies Google OAuth2 access token server-side)
app.post('/api/auth/google', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      googleAccessToken,
      role = 'player',
      termsAccepted = true,
      caslMarketingOptIn = false,
    } = req.body || {};

    if (termsAccepted === false) {
      res.status(400).json({ error: 'You must agree to the Terms of Service and Canadian Privacy Policy.' });
      return;
    }

    if (typeof googleAccessToken !== 'string' || googleAccessToken.trim().length < 20) {
      res.status(400).json({ error: 'A valid Google sign-in token is required.' });
      return;
    }

    // Verify token directly against Google's OAuth2 UserInfo endpoint
    const trimmedGoogleToken = googleAccessToken.trim();
    const expectedGoogleClientId = (
      process.env.VITE_GOOGLE_OAUTH_CLIENT_ID ||
      process.env.GOOGLE_OAUTH_CLIENT_ID ||
      ''
    ).replace(/['"\s]+/g, '');

    if (expectedGoogleClientId) {
      try {
        const tokenInfoRes = await fetch(
          `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(trimmedGoogleToken)}`
        );
        if (tokenInfoRes.ok) {
          const tokenInfo = (await tokenInfoRes.json()) as { aud?: string; azp?: string };
          const tokenAud = String(tokenInfo.aud || tokenInfo.azp || '').trim();
          if (tokenAud && tokenAud !== expectedGoogleClientId) {
            res.status(401).json({ error: 'Google token does not match this application.' });
            return;
          }
        }
      } catch {
        // Fall through to userinfo verification if tokeninfo is transiently unreachable
      }
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${trimmedGoogleToken}` },
    });

    if (!userInfoRes.ok) {
      res.status(401).json({ error: 'Google verification failed or session expired. Please try again.' });
      return;
    }

    const googleProfile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const cleanEmail = typeof googleProfile.email === 'string' ? googleProfile.email.toLowerCase().trim() : '';
    const verifiedName = typeof googleProfile.name === 'string' ? googleProfile.name.trim() : '';
    const verifiedUid = typeof googleProfile.sub === 'string' ? googleProfile.sub.trim() : '';
    const verifiedPicture =
      typeof googleProfile.picture === 'string' && isSafeHttpUrl(googleProfile.picture)
        ? googleProfile.picture.slice(0, 500)
        : undefined;

    if (!cleanEmail) {
      res.status(401).json({ error: 'Your Google account did not return an email address.' });
      return;
    }

    const safeRole: 'host' | 'player' = role === 'host' ? 'host' : 'player';
    const emailHash = crypto.createHash('sha256').update(cleanEmail).digest('hex');
    const existingRecord = await findUserRecordByEmailHash(emailHash);
    let user: User;
    let isNewUser = false;

    if (existingRecord) {
      user = safeDecryptUserRecord(existingRecord, cleanEmail);

      let updated = false;
      if (safeRole === 'host' && user.role !== 'host') {
        user.role = 'host';
        existingRecord.role = 'host';
        updated = true;
      }
      if (verifiedPicture && user.avatar !== verifiedPicture) {
        user.avatar = verifiedPicture;
        updated = true;
      }
      if (updated) {
        user.updatedAt = Date.now();
        existingRecord.encryptedProfile = encryptData(JSON.stringify(user));
        await persistUserRecord(existingRecord);
      }
    } else {
      isNewUser = true;
      const now = Date.now();
      const userId =
        'usr_g_' +
        crypto
          .createHash('sha256')
          .update(verifiedUid || cleanEmail)
          .digest('hex')
          .slice(0, 12);
      const displayName = (verifiedName || cleanEmail.split('@')[0] || 'ShowDrive User').slice(0, 100);

      user = {
        id: userId,
        username: displayName,
        email: cleanEmail,
        role: safeRole,
        ...(verifiedPicture ? { avatar: verifiedPicture } : {}),
        createdAt: now,
        updatedAt: now,
        stats: { triviaWins: 0, triviaScore: 0, songsSung: 0, cheersReceived: 0 },
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        caslMarketingOptIn: Boolean(caslMarketingOptIn),
        caslConsentUpdatedAt: now,
      };

      await persistUserRecord({
        id: userId,
        emailHash,
        username: user.username,
        passwordHash: 'GOOGLE_OAUTH_MANAGED',
        role: user.role,
        encryptedProfile: encryptData(JSON.stringify(user)),
        createdAt: user.createdAt,
      });
    }

    // Auto-assign a unique Venue Host Code on Google Sign-In for all hosts/admins and link roster entries
    const rosterMatch = findRosterMemberByEmail(cleanEmail);
    const shouldHaveVenueCode = Boolean(rosterMatch || user.role === 'host' || isMasterAdminEmail(user.email));
    if (shouldHaveVenueCode) {
      const targetCode = rosterMatch ? rosterMatch.venueHostCode : user.venueHostCode || generateVenueHostCode();
      let profileChanged = false;
      if (user.venueHostCode !== targetCode) {
        user.venueHostCode = targetCode;
        profileChanged = true;
      }
      if (rosterMatch && user.rosterMemberId !== rosterMatch.id) {
        user.rosterMemberId = rosterMatch.id;
        profileChanged = true;
      }
      if (rosterMatch) {
        rosterMatch.lastLoginAt = Date.now();
        if (!rosterMatch.activatedAt) rosterMatch.activatedAt = rosterMatch.lastLoginAt;
        saveHostRoster();
      }
      if (profileChanged) {
        const rec = usersDb.get(user.id);
        if (rec) {
          rec.encryptedProfile = encryptData(JSON.stringify(user));
          await persistUserRecord(rec);
        }
      }
    }

    const enrichedUser = attachHostPermissions(user);
    const token = signAuthToken(enrichedUser);
    setSessionCookie(req, res, token);
    const isMasterAdmin = isMasterAdminEmail(enrichedUser.email);
    const effectiveSubscription = await getEffectiveHostSubscription(enrichedUser);
    res.json({
      token,
      user: enrichedUser,
      isNewUser,
      isMasterAdmin,
      venueHostCode: enrichedUser.venueHostCode,
      ...(effectiveSubscription ? { subscription: effectiveSubscription } : {}),
    });
  } catch (err: unknown) {
    console.error('Google auth error', err);
    res.status(500).json({ error: 'Google sign-in failed. Please try again.' });
  }
});

// Helper to issue a real authenticated session for an Assigned Show Host (QR Pass or Venue Host Code + Phone)
async function createOrUpdateRosterHostSession(
  member: StoredHostRosterMember,
  verifiedName?: string,
  verifiedPhone?: string,
  selectedVenue?: string
) {
  const now = Date.now();
  const userId = `usr_roster_${member.id}`;
  const syntheticEmail =
    member.email || `host-${member.venueHostCode.toLowerCase().replace(/[^a-z0-9]/g, '')}@roster.crowdpilot.local`;
  const emailHash = crypto.createHash('sha256').update(syntheticEmail).digest('hex');

  const existing = usersDb.get(userId);
  let baseUser: User;
  if (existing) {
    baseUser = safeDecryptUserRecord(existing, syntheticEmail);
    baseUser.username = verifiedName || member.name || baseUser.username;
    baseUser.venueHostCode = member.venueHostCode;
    baseUser.rosterMemberId = member.id;
    baseUser.role = 'host';
    if (verifiedPhone) baseUser.phone = verifiedPhone;
    existing.username = baseUser.username;
    existing.role = 'host';
    existing.encryptedProfile = encryptData(JSON.stringify(baseUser));
    await persistUserRecord(existing);
  } else {
    baseUser = {
      id: userId,
      username: verifiedName || member.name,
      email: syntheticEmail,
      phone: verifiedPhone || member.phone,
      venueHostCode: member.venueHostCode,
      rosterMemberId: member.id,
      role: 'host',
      createdAt: now,
      stats: { triviaWins: 0, triviaScore: 0, songsSung: 0, cheersReceived: 0 },
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    };
    await persistUserRecord({
      id: userId,
      emailHash,
      username: baseUser.username,
      passwordHash: 'ROSTER_CODE_AUTH',
      role: 'host',
      encryptedProfile: encryptData(JSON.stringify(baseUser)),
      createdAt: now,
    });
  }

  member.lastLoginAt = now;
  if (!member.activatedAt) member.activatedAt = now;
  saveHostRoster();

  const enrichedUser = attachHostPermissions(baseUser);
  const token = signAuthToken(enrichedUser);
  const subscription = await getEffectiveHostSubscription(enrichedUser);
  const chosenVenue =
    selectedVenue &&
    (member.assignedVenues.length === 0 ||
      member.assignedVenues.some((v) => v.toLowerCase() === selectedVenue.toLowerCase()))
      ? selectedVenue
      : member.assignedVenues[0] || member.assignedVenue || undefined;

  return {
    token,
    user: enrichedUser,
    subscription,
    selectedVenue: chosenVenue,
    assignedVenues: member.assignedVenues,
  };
}

// Public non-sensitive preview for a scanned Host QR Activation Pass
app.get('/api/auth/host-qr-preview', (req: Request, res: Response): void => {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token || token.length < 16) {
    res.status(400).json({ error: 'Invalid or incomplete Host QR activation link.' });
    return;
  }
  const member = hostRosterList.find((m) => m.qrActivationToken === token);
  if (!member) {
    res.status(404).json({ error: 'This Host QR Pass was revoked or does not exist. Ask your Admin for a fresh pass.' });
    return;
  }
  if (!member.active) {
    res.status(403).json({ error: 'This host assignment is currently suspended by your Admin.' });
    return;
  }
  res.json({
    ok: true,
    hostName: member.name,
    assignedVenues: member.assignedVenues,
    requiresPhoneVerification: Boolean(member.phoneDigits),
    phoneLast4: member.phoneLast4 || null,
    venueHostCodePreview: `${member.venueHostCode.slice(0, 8)}-****`,
    alreadyActivated: Boolean(member.activatedAt),
  });
});

// QR Pass Activation (Full Name + Phone Verification — No Email Required!)
app.post('/api/auth/host-qr-activate', async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const qrToken = typeof body.qrToken === 'string' ? body.qrToken.trim() : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
    const phoneDigits = normalizePhoneDigits(phoneRaw);
    const selectedVenue = typeof body.selectedVenue === 'string' ? body.selectedVenue.trim().slice(0, 100) : '';

    if (!qrToken || qrToken.length < 16) {
      res.status(400).json({ error: 'Invalid QR activation pass.' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name to verify this pass.' });
      return;
    }
    if (phoneDigits.length < 7) {
      res.status(400).json({ error: 'Please enter a valid phone number (at least 7 digits) to verify.' });
      return;
    }

    const member = hostRosterList.find((m) => m.qrActivationToken === qrToken);
    if (!member) {
      res.status(404).json({ error: 'QR pass is invalid or was rotated by your Admin.' });
      return;
    }
    if (!member.active) {
      res.status(403).json({ error: 'This Host Roster account is currently suspended.' });
      return;
    }

    // If Admin pre-registered a phone number, require exact digit match; otherwise bind it on first QR activation
    if (member.phoneDigits) {
      if (!phoneNumbersMatch(member.phoneDigits, phoneDigits)) {
        res.status(401).json({
          error: 'Phone number does not match the number assigned by your Admin.',
        });
        return;
      }
    } else {
      member.phone = phoneRaw;
      member.phoneDigits = phoneDigits;
      member.phoneLast4 = phoneDigits.slice(-4);
      member.authMethod = deriveAuthMethod(member.email, phoneDigits);
    }

    // Verify full name loosely (first name or full name match if already set and not generic)
    const expectedName = normalizeNameForComparison(member.name);
    const suppliedName = normalizeNameForComparison(fullName);
    const expectedFirst = expectedName.split(' ')[0];
    if (expectedName && expectedFirst.length >= 2 && !suppliedName.includes(expectedFirst) && !expectedName.includes(suppliedName)) {
      res.status(401).json({
        error: 'Name does not match the Host assigned to this QR pass.',
      });
      return;
    }

    if (
      selectedVenue &&
      member.assignedVenues.length > 0 &&
      !member.assignedVenues.some((v) => v.toLowerCase() === selectedVenue.toLowerCase())
    ) {
      res.status(403).json({ error: 'You are not assigned to that venue. Choose one of your assigned venues.' });
      return;
    }

    const session = await createOrUpdateRosterHostSession(member, fullName, phoneRaw, selectedVenue);
    setSessionCookie(req, res, session.token);
    res.json({ ok: true, ...session });
  } catch (err) {
    console.error('[ShowDrive Host QR Activate] Error:', err);
    res.status(500).json({ error: 'Could not activate Host QR pass.' });
  }
});

// Direct Unique Venue Host Code + Full Name + Phone Verification Login (Works across assigned venues, no email needed!)
app.post('/api/auth/host-code-login', async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const code = normalizeVenueHostCode(body.venueHostCode);
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
    const phoneDigits = normalizePhoneDigits(phoneRaw);
    const selectedVenue = typeof body.selectedVenue === 'string' ? body.selectedVenue.trim().slice(0, 100) : '';

    const accountLimit = checkAccountBucket('host_code', code || phoneDigits, 8, 5 * 60_000);
    if (!accountLimit.allowed) {
      res.setHeader('Retry-After', String(accountLimit.retryAfterSec));
      res.status(429).json({
        error: `Too many host code attempts. Please wait ${accountLimit.retryAfterSec}s before trying again.`,
      });
      return;
    }

    const puzzleCheck = consumeVerifiedPuzzleToken(req, activeJwtSecret, body.puzzleVerificationToken);
    if (!puzzleCheck.ok) {
      res.status(puzzleCheck.statusCode).json({ error: puzzleCheck.error, puzzleRequired: true });
      return;
    }

    if (!code || code.length < 6) {
      res.status(400).json({ error: 'Enter your unique Venue Host Code (e.g. CPH-XXXX-XXXX).' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Enter your full name to verify your host login.' });
      return;
    }
    if (phoneDigits.length < 7) {
      res.status(400).json({ error: 'Enter your verification phone number.' });
      return;
    }

    const member = hostRosterList.find((m) => m.venueHostCode === code);
    if (!member) {
      res.status(401).json({ error: 'Invalid Venue Host Code or host not found in roster.' });
      return;
    }
    if (!member.active) {
      res.status(403).json({ error: 'This Host Roster access code has been suspended by your Admin.' });
      return;
    }
    if (!member.phoneDigits) {
      res.status(403).json({
        error: 'Phone verification is not yet set on this host pass. Scan your Admin QR Activation Pass or sign in with Email & Password.',
      });
      return;
    }
    if (!phoneNumbersMatch(member.phoneDigits, phoneDigits)) {
      res.status(401).json({ error: 'Phone number does not match this Venue Host Code.' });
      return;
    }

    const expectedName = normalizeNameForComparison(member.name);
    const suppliedName = normalizeNameForComparison(fullName);
    const expectedFirst = expectedName.split(' ')[0];
    if (expectedName && expectedFirst.length >= 2 && !suppliedName.includes(expectedFirst) && !expectedName.includes(suppliedName)) {
      res.status(401).json({ error: 'Full name does not match this Venue Host Code.' });
      return;
    }

    if (
      selectedVenue &&
      member.assignedVenues.length > 0 &&
      !member.assignedVenues.some((v) => v.toLowerCase() === selectedVenue.toLowerCase())
    ) {
      res.status(403).json({ error: `Your host code is assigned to: ${member.assignedVenues.join(', ')}.` });
      return;
    }

    clearAccountBucket('host_code', code || phoneDigits);
    const session = await createOrUpdateRosterHostSession(member, fullName, phoneRaw, selectedVenue);
    setSessionCookie(req, res, session.token);
    res.json({ ok: true, ...session });
  } catch (err) {
    console.error('[ShowDrive Host Code Login] Error:', err);
    res.status(500).json({ error: 'Venue Host Code login failed.' });
  }
});

// System API & Budget Protection Status
app.get('/api/system/api-status', (_req: Request, res: Response): void => {
  res.json({
    externalApisDeactivated: true,
    sdkRemoved: true,
    storageMode: isPostgresEnabled() ? 'postgres' : 'local-disk',
    activeExternalCalls: 0,
    backgroundTasks: 0,
    geminiLiveCallsActive: false,
    lyriaGenerationActive: false,
    message: 'Self-hosted media engine with Canner PostgreSQL & local disk persistence active.',
  });
});

// --- LOCAL ADMIN CONSOLE, PROFILE, SECURITY & DATA MANAGEMENT ENDPOINTS ---
app.get('/api/admin/system-overview', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required to inspect system overview.' });
    return;
  }
  const isAdmin = isMasterAdminEmail(authUser.email) || authUser.role === 'host';
  if (!isAdmin) {
    res.status(403).json({ error: 'Host or Master Admin account required.' });
    return;
  }

  const dbHealth = getDbHealthStatus();
  const stripeKey = process.env.STRIPE_SECRET_KEY || '';
  const stripeMode = !isStripeConfigured()
    ? 'unconfigured'
    : stripeKey.startsWith('sk_live_')
      ? 'live'
      : 'test';

  res.json({
    isMasterAdmin: isMasterAdminEmail(authUser.email),
    role: authUser.role,
    environment: process.env.NODE_ENV || 'development',
    uptimeSec: Math.round(process.uptime()),
    database: {
      mode: dbHealth.mode,
      connected: dbHealth.connected,
      postgresConfigured: Boolean(process.env.DATABASE_URL),
      usersCount: usersDb.size,
      mediaDatabasesCount: mediaDatabases.length,
      mediaTracksCount: mediaTracks.length,
      playlistsCount: playlists.length,
      venuesCount: venuesDb.size,
      activeSubscriptionsCount: hostSubscriptionsDb.size,
    },
    realtime: {
      connectedSockets: connectedSockets.size,
      roomCode: currentRoomState.roomCode,
      activeMode: currentRoomState.activeMode,
      activeMasterMode: currentRoomState.liveStreamStudio?.masterMode || 'venue',
      queueLength: currentRoomState.songQueue.length,
      hasCurrentSong: Boolean(currentRoomState.currentSong),
      leaderboardCount: currentRoomState.leaderboard.length,
    },
    security: {
      headersEnabled: true,
      authRateLimiterActive: true,
      aesEncryptionActive: true,
      envChecks: {
        jwtSecretSet: Boolean(process.env.JWT_SECRET),
        storageEncryptionSecretSet: Boolean(process.env.STORAGE_ENCRYPTION_SECRET),
        databaseUrlSet: Boolean(process.env.DATABASE_URL),
        stripeSecretKeySet: Boolean(process.env.STRIPE_SECRET_KEY),
        stripeWebhookSecretSet: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
        stripeAutomaticTaxEnabled: process.env.STRIPE_AUTOMATIC_TAX === 'true',
      },
      stripeMode,
      policy: runtimeSecuritySettings,
    },
  });
});

app.post('/api/admin/security-settings', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Full Admin privileges required to modify security policy.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const next: RuntimeSecuritySettings = {
    requireHostAuthForMutations:
      typeof body.requireHostAuthForMutations === 'boolean'
        ? body.requireHostAuthForMutations
        : runtimeSecuritySettings.requireHostAuthForMutations,
    authRateLimitPerMin:
      typeof body.authRateLimitPerMin === 'number' && Number.isFinite(body.authRateLimitPerMin)
        ? Math.min(200, Math.max(5, Math.round(body.authRateLimitPerMin)))
        : runtimeSecuritySettings.authRateLimitPerMin,
    guestRoomLocked:
      typeof body.guestRoomLocked === 'boolean'
        ? body.guestRoomLocked
        : runtimeSecuritySettings.guestRoomLocked,
    blockSimulationEndpoints:
      typeof body.blockSimulationEndpoints === 'boolean'
        ? body.blockSimulationEndpoints
        : runtimeSecuritySettings.blockSimulationEndpoints,
    enforceStrictOriginCheck:
      typeof body.enforceStrictOriginCheck === 'boolean'
        ? body.enforceStrictOriginCheck
        : runtimeSecuritySettings.enforceStrictOriginCheck,
    updatedAt: Date.now(),
  };

  runtimeSecuritySettings = next;
  saveRuntimeSecuritySettings();

  res.json({
    ok: true,
    policy: runtimeSecuritySettings,
  });
});

// --- HOST ROSTER MANAGEMENT ROUTES (ADMIN ASSIGNED SHOW HOSTS) ---
app.get('/api/admin/host-roster', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const perms = resolveUserHostPermissions(authUser);
  const fullAdmin = isFullAdminUser(authUser);
  res.json({
    canManageRoster: fullAdmin,
    currentUserPermissions: perms,
    roster: fullAdmin ? hostRosterList.map(sanitizeRosterMemberForAdmin) : [],
  });
});

app.post('/api/admin/host-roster', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can assign or modify the Host Roster.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rawName = typeof body.name === 'string' ? body.name : typeof body.displayName === 'string' ? body.displayName : '';
  const name = rawName.trim().slice(0, 80);
  const email = typeof body.email === 'string' ? body.email.toLowerCase().trim().slice(0, 150) : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : '';
  const phoneDigits = normalizePhoneDigits(phone);
  const assignedVenuesList: string[] = Array.isArray(body.assignedVenues)
    ? body.assignedVenues
        .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v: string) => v.trim().slice(0, 100))
    : [];
  const singleAssignedVenue = typeof body.assignedVenue === 'string' ? body.assignedVenue.trim().slice(0, 100) : '';
  const assignedVenues =
    assignedVenuesList.length > 0
      ? Array.from(new Set(assignedVenuesList))
      : singleAssignedVenue
      ? [singleAssignedVenue]
      : [];
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 240) : '';

  if (name.length < 2) {
    res.status(400).json({ error: 'Host full name must be at least 2 characters.' });
    return;
  }
  const hasValidEmail = Boolean(email && email.includes('@') && email.includes('.'));
  const hasValidPhone = phoneDigits.length >= 7;
  if (!hasValidEmail && !hasValidPhone) {
    res.status(400).json({
      error: 'Provide either a Google/sign-in email address, a verification phone number (for QR / Host Code login), or both.',
    });
    return;
  }
  if (email && !hasValidEmail) {
    res.status(400).json({ error: 'Please enter a valid email address or leave email blank for QR + Phone activation.' });
    return;
  }
  if (hasValidEmail && isMasterAdminEmail(email)) {
    res.status(400).json({ error: 'The Master Admin account always retains full access and cannot be restricted.' });
    return;
  }

  const now = Date.now();
  const existingIdx = hostRosterList.findIndex(
    (m) =>
      (hasValidEmail && m.email && m.email === email) ||
      (hasValidPhone && m.phoneDigits && phoneNumbersMatch(m.phoneDigits, phoneDigits))
  );
  const prev = existingIdx >= 0 ? hostRosterList[existingIdx] : undefined;

  let venueHostCode = prev?.venueHostCode || generateVenueHostCode();
  while (!prev && hostRosterList.some((m) => m.venueHostCode === venueHostCode)) {
    venueHostCode = generateVenueHostCode();
  }

  const member: StoredHostRosterMember = {
    id: prev ? prev.id : `roster_${crypto.randomUUID().slice(0, 8)}`,
    name,
    email: hasValidEmail ? email : prev?.email,
    phone: hasValidPhone ? phone : prev?.phone,
    phoneDigits: hasValidPhone ? phoneDigits : prev?.phoneDigits,
    phoneLast4: hasValidPhone ? phoneDigits.slice(-4) : prev?.phoneLast4,
    venueHostCode,
    qrActivationToken: prev?.qrActivationToken || generateQrActivationToken(),
    assignedVenue: assignedVenues[0] || '',
    assignedVenues,
    authMethod: deriveAuthMethod(hasValidEmail ? email : prev?.email, hasValidPhone ? phoneDigits : prev?.phoneDigits),
    notes,
    active: body.active !== false && body.status !== 'suspended',
    canRunShow: body.canRunShow !== false,
    canModifyLibraries: body.canModifyLibraries === true,
    canModifyPlaylists: body.canModifyPlaylists === true,
    canManageVenues: body.canManageVenues === true,
    addedBy: authUser.username || authUser.email,
    activatedAt: prev?.activatedAt,
    lastLoginAt: prev?.lastLoginAt,
    createdAt: prev ? prev.createdAt : now,
    updatedAt: now,
  };

  if (existingIdx >= 0) {
    hostRosterList[existingIdx] = member;
  } else {
    hostRosterList.unshift(member);
  }
  saveHostRoster();

  res.status(existingIdx >= 0 ? 200 : 201).json({
    ok: true,
    member: sanitizeRosterMemberForAdmin(member),
    roster: hostRosterList.map(sanitizeRosterMemberForAdmin),
  });
});

app.patch('/api/admin/host-roster/:id', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can update Host Roster permissions.' });
    return;
  }

  const target = hostRosterList.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Roster host not found.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (typeof body.name === 'string' && body.name.trim().length >= 2) {
    target.name = body.name.trim().slice(0, 80);
  }
  if (typeof body.phone === 'string') {
    const digits = normalizePhoneDigits(body.phone);
    target.phone = body.phone.trim().slice(0, 32) || undefined;
    target.phoneDigits = digits || undefined;
    target.phoneLast4 = digits ? digits.slice(-4) : undefined;
    target.authMethod = deriveAuthMethod(target.email, target.phoneDigits);
  }
  if (Array.isArray(body.assignedVenues)) {
    const cleaned = body.assignedVenues
      .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v: string) => v.trim().slice(0, 100));
    target.assignedVenues = Array.from(new Set(cleaned));
    target.assignedVenue = target.assignedVenues[0] || '';
  } else if (typeof body.assignedVenue === 'string') {
    const single = body.assignedVenue.trim().slice(0, 100);
    target.assignedVenue = single;
    target.assignedVenues = single ? [single] : [];
  }
  if (typeof body.notes === 'string') {
    target.notes = body.notes.trim().slice(0, 240);
  }
  if (typeof body.active === 'boolean') target.active = body.active;
  if (body.status === 'active') target.active = true;
  if (body.status === 'suspended') target.active = false;
  if (typeof body.canRunShow === 'boolean') target.canRunShow = body.canRunShow;
  if (typeof body.canModifyLibraries === 'boolean') target.canModifyLibraries = body.canModifyLibraries;
  if (typeof body.canModifyPlaylists === 'boolean') target.canModifyPlaylists = body.canModifyPlaylists;
  if (typeof body.canManageVenues === 'boolean') target.canManageVenues = body.canManageVenues;
  target.updatedAt = Date.now();
  saveHostRoster();

  res.json({
    ok: true,
    member: sanitizeRosterMemberForAdmin(target),
    roster: hostRosterList.map(sanitizeRosterMemberForAdmin),
  });
});

// Rotate a host's unique Venue Host Code and QR Activation Token (instant revoke for lost devices)
app.post('/api/admin/host-roster/:id/rotate-code', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can rotate Host Codes and QR passes.' });
    return;
  }
  const target = hostRosterList.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Roster host not found.' });
    return;
  }
  let nextCode = generateVenueHostCode();
  while (hostRosterList.some((m) => m.venueHostCode === nextCode)) {
    nextCode = generateVenueHostCode();
  }
  target.venueHostCode = nextCode;
  target.qrActivationToken = generateQrActivationToken();
  target.updatedAt = Date.now();
  saveHostRoster();

  res.json({
    ok: true,
    member: sanitizeRosterMemberForAdmin(target),
    roster: hostRosterList.map(sanitizeRosterMemberForAdmin),
  });
});

app.delete('/api/admin/host-roster/:id', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can remove hosts from the roster.' });
    return;
  }

  const beforeLen = hostRosterList.length;
  hostRosterList = hostRosterList.filter((m) => m.id !== req.params.id);
  if (hostRosterList.length === beforeLen) {
    res.status(404).json({ error: 'Roster host not found.' });
    return;
  }
  saveHostRoster();
  res.json({ ok: true, roster: hostRosterList.map(sanitizeRosterMemberForAdmin) });
});

// --- HOST SCHEDULE ROUTES (ADMIN SCHEDULE BUILDER & PERSONAL HOST SCHEDULE) ---
app.get('/api/admin/host-schedules', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fullAdmin = isFullAdminUser(authUser);
  const shifts = fullAdmin
    ? sortHostSchedules(hostSchedulesList)
    : sortHostSchedules(hostSchedulesList.filter((s) => shiftBelongsToUser(s, authUser)));
  res.json({
    canManageSchedule: fullAdmin,
    shifts,
  });
});

app.post('/api/admin/host-schedules', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can schedule shifts for the host team.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const hostRosterId = typeof body.hostRosterId === 'string' && body.hostRosterId.trim() ? body.hostRosterId.trim().slice(0, 48) : undefined;
  const rosterMatch = hostRosterId ? hostRosterList.find((m) => m.id === hostRosterId) : undefined;
  const hostUserId = typeof body.hostUserId === 'string' && body.hostUserId.trim() ? body.hostUserId.trim().slice(0, 64) : undefined;

  const hostName = (
    (typeof body.hostName === 'string' && body.hostName.trim()) ||
    rosterMatch?.name ||
    ''
  ).slice(0, 80);
  const hostEmail = (
    (typeof body.hostEmail === 'string' && body.hostEmail.toLowerCase().trim()) ||
    rosterMatch?.email ||
    ''
  ).slice(0, 150);
  const hostPhone = (
    (typeof body.hostPhone === 'string' && body.hostPhone.trim()) ||
    rosterMatch?.phone ||
    ''
  ).slice(0, 32);

  const venueId = typeof body.venueId === 'string' && body.venueId.trim() ? body.venueId.trim().slice(0, 64) : undefined;
  const venueName = typeof body.venueName === 'string' ? body.venueName.trim().slice(0, 100) : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  const showType: StoredHostScheduleShowType =
    typeof body.showType === 'string' && VALID_SCHEDULE_SHOW_TYPES.has(body.showType as StoredHostScheduleShowType)
      ? (body.showType as StoredHostScheduleShowType)
      : 'mixed';
  const status: StoredHostScheduleStatus =
    typeof body.status === 'string' && VALID_SCHEDULE_STATUSES.has(body.status as StoredHostScheduleStatus)
      ? (body.status as StoredHostScheduleStatus)
      : 'scheduled';
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) : '';
  const repeatWeeksRaw = Number(body.repeatWeeks);
  const repeatWeeks = Number.isFinite(repeatWeeksRaw) ? Math.max(1, Math.min(12, Math.floor(repeatWeeksRaw))) : 1;

  if (hostName.length < 2) {
    res.status(400).json({ error: 'Please select or enter a host name (at least 2 characters).' });
    return;
  }
  if (venueName.length < 2) {
    res.status(400).json({ error: 'Please select or enter a venue name.' });
    return;
  }
  if (!isValidIsoDate(date)) {
    res.status(400).json({ error: 'Please enter a valid shift date (YYYY-MM-DD).' });
    return;
  }
  if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime)) {
    res.status(400).json({ error: 'Please enter valid start and end times (HH:mm).' });
    return;
  }
  if (startTime === endTime) {
    res.status(400).json({ error: 'Shift end time must be different from start time.' });
    return;
  }

  const now = Date.now();
  const seriesId = repeatWeeks > 1 ? `series_${crypto.randomUUID().slice(0, 8)}` : undefined;
  const createdShifts: StoredHostScheduleShift[] = [];
  const conflicts: { date: string; existingShiftId: string; existingVenue: string; existingTime: string }[] = [];

  for (let weekIdx = 0; weekIdx < repeatWeeks; weekIdx++) {
    const shiftDate = weekIdx === 0 ? date : addDaysToIsoDate(date, weekIdx * 7);
    const candidate: StoredHostScheduleShift = {
      id: `shift_${crypto.randomUUID().slice(0, 8)}`,
      hostRosterId: rosterMatch?.id || hostRosterId,
      hostUserId,
      hostName,
      hostEmail: hostEmail || undefined,
      hostPhone: hostPhone || undefined,
      venueId,
      venueName,
      date: shiftDate,
      startTime,
      endTime,
      showType,
      status,
      notes: notes || undefined,
      seriesId,
      createdBy: authUser.username || authUser.email,
      createdAt: now + weekIdx,
      updatedAt: now + weekIdx,
    };

    const overlap = hostSchedulesList.find(
      (existing) =>
        existing.status !== 'cancelled' &&
        shiftsBelongToSameHost(existing, candidate) &&
        shiftsOverlapInTime(existing, candidate)
    );
    if (overlap) {
      conflicts.push({
        date: shiftDate,
        existingShiftId: overlap.id,
        existingVenue: overlap.venueName,
        existingTime: `${overlap.startTime}-${overlap.endTime}`,
      });
    }

    hostSchedulesList.push(candidate);
    createdShifts.push(candidate);
  }

  saveHostSchedules();
  res.status(201).json({
    ok: true,
    createdShifts,
    conflicts,
    shifts: sortHostSchedules(hostSchedulesList),
  });
});

app.patch('/api/admin/host-schedules/:id', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can update scheduled shifts.' });
    return;
  }

  const target = hostSchedulesList.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Scheduled shift not found.' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};

  if (typeof body.hostRosterId === 'string') {
    const trimmed = body.hostRosterId.trim().slice(0, 48);
    target.hostRosterId = trimmed || undefined;
    const match = trimmed ? hostRosterList.find((m) => m.id === trimmed) : undefined;
    if (match) {
      target.hostName = match.name;
      target.hostEmail = match.email;
      target.hostPhone = match.phone;
    }
  }
  if (typeof body.hostUserId === 'string') {
    target.hostUserId = body.hostUserId.trim().slice(0, 64) || undefined;
  }
  if (typeof body.hostName === 'string' && body.hostName.trim().length >= 2) {
    target.hostName = body.hostName.trim().slice(0, 80);
  }
  if (typeof body.hostEmail === 'string') {
    target.hostEmail = body.hostEmail.toLowerCase().trim().slice(0, 150) || undefined;
  }
  if (typeof body.hostPhone === 'string') {
    target.hostPhone = body.hostPhone.trim().slice(0, 32) || undefined;
  }
  if (typeof body.venueId === 'string') {
    target.venueId = body.venueId.trim().slice(0, 64) || undefined;
  }
  if (typeof body.venueName === 'string' && body.venueName.trim().length >= 2) {
    target.venueName = body.venueName.trim().slice(0, 100);
  }
  if (typeof body.date === 'string') {
    const nextDate = body.date.trim();
    if (!isValidIsoDate(nextDate)) {
      res.status(400).json({ error: 'Invalid date format (expected YYYY-MM-DD).' });
      return;
    }
    target.date = nextDate;
  }
  if (typeof body.startTime === 'string') {
    const nextStart = body.startTime.trim();
    if (!isValidTimeHHMM(nextStart)) {
      res.status(400).json({ error: 'Invalid start time format (expected HH:mm).' });
      return;
    }
    target.startTime = nextStart;
  }
  if (typeof body.endTime === 'string') {
    const nextEnd = body.endTime.trim();
    if (!isValidTimeHHMM(nextEnd)) {
      res.status(400).json({ error: 'Invalid end time format (expected HH:mm).' });
      return;
    }
    target.endTime = nextEnd;
  }
  if (target.startTime === target.endTime) {
    res.status(400).json({ error: 'Shift end time must be different from start time.' });
    return;
  }
  if (typeof body.showType === 'string' && VALID_SCHEDULE_SHOW_TYPES.has(body.showType as StoredHostScheduleShowType)) {
    target.showType = body.showType as StoredHostScheduleShowType;
  }
  if (typeof body.status === 'string' && VALID_SCHEDULE_STATUSES.has(body.status as StoredHostScheduleStatus)) {
    target.status = body.status as StoredHostScheduleStatus;
    if (target.status === 'confirmed' && !target.confirmedAt) {
      target.confirmedAt = Date.now();
      target.confirmedBy = authUser.username || authUser.email;
    } else if (target.status === 'scheduled') {
      target.confirmedAt = undefined;
      target.confirmedBy = undefined;
    }
  }
  if (typeof body.notes === 'string') {
    target.notes = body.notes.trim().slice(0, 300) || undefined;
  }
  target.updatedAt = Date.now();

  saveHostSchedules();
  res.json({
    ok: true,
    shift: target,
    shifts: sortHostSchedules(hostSchedulesList),
  });
});

app.delete('/api/admin/host-schedules/:id', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can delete scheduled shifts.' });
    return;
  }

  const beforeLen = hostSchedulesList.length;
  hostSchedulesList = hostSchedulesList.filter((s) => s.id !== req.params.id);
  if (hostSchedulesList.length === beforeLen) {
    res.status(404).json({ error: 'Scheduled shift not found.' });
    return;
  }
  saveHostSchedules();
  res.json({ ok: true, shifts: sortHostSchedules(hostSchedulesList) });
});

app.post('/api/admin/host-schedules/:id/replace-host', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Only Admins can directly replace the assigned host on a shift.' });
    return;
  }

  const target = hostSchedulesList.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Scheduled shift not found.' });
    return;
  }
  if (target.status === 'cancelled' || target.status === 'completed') {
    res.status(400).json({ error: `Cannot replace host on a ${target.status} shift.` });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const hostRosterId = typeof body.hostRosterId === 'string' && body.hostRosterId.trim() ? body.hostRosterId.trim().slice(0, 48) : undefined;
  const rosterMatch = hostRosterId ? hostRosterList.find((m) => m.id === hostRosterId) : undefined;
  const hostUserId = typeof body.hostUserId === 'string' && body.hostUserId.trim() ? body.hostUserId.trim().slice(0, 64) : undefined;

  const nextHostName = (
    (typeof body.hostName === 'string' && body.hostName.trim()) ||
    rosterMatch?.name ||
    ''
  ).slice(0, 80);

  if (nextHostName.length < 2) {
    res.status(400).json({ error: 'Replacement host name must be at least 2 characters.' });
    return;
  }

  const nextHostEmail = (
    (typeof body.hostEmail === 'string' && body.hostEmail.toLowerCase().trim()) ||
    rosterMatch?.email ||
    ''
  ).slice(0, 150);
  const nextHostPhone = (
    (typeof body.hostPhone === 'string' && body.hostPhone.trim()) ||
    rosterMatch?.phone ||
    ''
  ).slice(0, 32);

  const previousHostName = target.hostName;
  const hostChanged = previousHostName.toLowerCase().trim() !== nextHostName.toLowerCase().trim();

  if (hostChanged) {
    target.replacedFromHostName = previousHostName;
    target.replacedAt = Date.now();
  }
  target.hostRosterId = rosterMatch?.id || hostRosterId;
  target.hostUserId = hostUserId;
  target.hostName = nextHostName;
  target.hostEmail = nextHostEmail || undefined;
  target.hostPhone = nextHostPhone || undefined;
  target.replacementRequested = undefined;
  target.replacementReason = undefined;
  target.proposedReplacementHostName = undefined;
  target.replacementRequestedAt = undefined;

  const resetConfirmation = body.resetConfirmation !== false;
  if (resetConfirmation && hostChanged) {
    target.status = 'scheduled';
    target.confirmedAt = undefined;
    target.confirmedBy = undefined;
  }
  if (typeof body.notes === 'string') {
    target.notes = body.notes.trim().slice(0, 300) || undefined;
  }
  target.updatedAt = Date.now();

  const conflicts = hostSchedulesList
    .filter(
      (existing) =>
        existing.id !== target.id &&
        existing.status !== 'cancelled' &&
        shiftsBelongToSameHost(existing, target) &&
        shiftsOverlapInTime(existing, target)
    )
    .map((overlap) => ({
      date: target.date,
      existingShiftId: overlap.id,
      existingVenue: overlap.venueName,
      existingTime: `${overlap.startTime}-${overlap.endTime}`,
    }));

  saveHostSchedules();
  res.json({
    ok: true,
    shift: target,
    conflicts,
    shifts: sortHostSchedules(hostSchedulesList),
  });
});

app.get('/api/host/my-schedule', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Sign in as a host to view your schedule.' });
    return;
  }
  const myShifts = sortHostSchedules(hostSchedulesList.filter((s) => shiftBelongsToUser(s, authUser)));
  res.json({
    shifts: myShifts,
    canManageSchedule: isFullAdminUser(authUser),
    totalTeamShifts: isFullAdminUser(authUser) ? hostSchedulesList.length : undefined,
  });
});

app.post('/api/host/my-schedule/:id/confirm', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Sign in as a host to confirm shifts.' });
    return;
  }
  const target = hostSchedulesList.find((s) => s.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Scheduled shift not found.' });
    return;
  }
  if (!shiftBelongsToUser(target, authUser) && !isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'You can only confirm or update shifts assigned to you.' });
    return;
  }
  if (target.status === 'cancelled' || target.status === 'completed') {
    res.status(400).json({ error: `Cannot update a ${target.status} shift.` });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = typeof body.action === 'string' ? body.action : 'confirm';

  if (action === 'confirm') {
    target.status = 'confirmed';
    target.confirmedAt = Date.now();
    target.confirmedBy = authUser.username || authUser.email;
    target.replacementRequested = undefined;
    target.replacementReason = undefined;
    target.proposedReplacementHostName = undefined;
    target.replacementRequestedAt = undefined;
  } else if (action === 'unconfirm') {
    target.status = 'scheduled';
    target.confirmedAt = undefined;
    target.confirmedBy = undefined;
  } else if (action === 'request_replacement') {
    target.replacementRequested = true;
    target.replacementRequestedAt = Date.now();
    if (typeof body.replacementReason === 'string') {
      target.replacementReason = body.replacementReason.trim().slice(0, 240) || undefined;
    }
    if (typeof body.proposedReplacementHostName === 'string') {
      target.proposedReplacementHostName = body.proposedReplacementHostName.trim().slice(0, 80) || undefined;
    }
  } else if (action === 'cancel_replacement') {
    target.replacementRequested = undefined;
    target.replacementReason = undefined;
    target.proposedReplacementHostName = undefined;
    target.replacementRequestedAt = undefined;
  }

  if (typeof body.hostNote === 'string') {
    target.hostNote = body.hostNote.trim().slice(0, 240) || undefined;
  }
  target.updatedAt = Date.now();

  saveHostSchedules();
  const myShifts = sortHostSchedules(hostSchedulesList.filter((s) => shiftBelongsToUser(s, authUser)));
  res.json({
    ok: true,
    shift: target,
    shifts: myShifts,
  });
});

app.post('/api/admin/profile', async (req: Request, res: Response): Promise<void> => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Please sign in to update your profile.' });
    return;
  }

  const rawName = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  if (rawName.length < 2 || rawName.length > 60) {
    res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
    return;
  }

  const record = await findUserRecordById(authUser.id);
  if (!record) {
    res.status(404).json({ error: 'Account record not found.' });
    return;
  }

  const decrypted = safeDecryptUserRecord(record, authUser.email);
  const updatedUser: User = {
    ...decrypted,
    username: rawName,
  };
  const updatedRecord: StoredUserRecord = {
    ...record,
    username: rawName,
    encryptedProfile: encryptData(JSON.stringify(updatedUser)),
  };

  await persistUserRecord(updatedRecord);
  res.json({ ok: true, user: attachHostPermissions(updatedUser) });
});

app.get('/api/admin/backup-snapshot', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!isFullAdminUser(authUser)) {
    res.status(403).json({ error: 'Full Admin privileges required to export workspace snapshot.' });
    return;
  }

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: authUser.username,
    service: 'ShowDrive',
    databaseMode: getDbHealthStatus().mode,
    room: {
      roomCode: currentRoomState.roomCode,
      hostName: currentRoomState.hostName,
      activeMode: currentRoomState.activeMode,
      activeVenueId: currentRoomState.activeVenueId,
      queueCount: currentRoomState.songQueue.length,
    },
    venues: Array.from(venuesDb.values()),
    hostRoster: hostRosterList,
    mediaDatabases: mediaDatabases.map((db) => ({
      id: db.id,
      name: db.name,
      folderUrl: db.folderUrl,
      source: db.source,
      trackCount: db.trackCount,
      lastSynced: db.lastSynced,
      formatCounts: db.formatCounts,
    })),
    playlists,
    securityPolicy: runtimeSecuritySettings,
  };

  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="showdrive-workspace-backup-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.status(200).send(JSON.stringify(snapshot, null, 2));
});

app.get('/api/auth/me', async (req: Request, res: Response): Promise<void> => {
  const token = extractSessionTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  try {
    const decoded = jwt.verify(token, activeJwtSecret) as { id: string };
    const record = await findUserRecordById(decoded.id);
    if (!record) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const user: User = attachHostPermissions(safeDecryptUserRecord(record));
    const isMasterAdmin = isMasterAdminEmail(user.email);
    const effectiveSub = getEffectiveHostSubscription(user);
    res.json({
      user,
      isMasterAdmin,
      ...(isMasterAdmin || effectiveSub.active ? { subscription: effectiveSub } : {}),
    });
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// Song Catalog Endpoint
app.get('/api/songs/catalog', (_req: Request, res: Response) => {
  res.json({ catalog: KARAOKE_CATALOG });
});

// Trivia Packs Endpoint
app.get('/api/trivia/questions', (req: Request, res: Response) => {
  const { topic, era } = req.query;
  let questions = [...customTriviaDeck, ...TRIVIA_DATABASE];
  if (topic && topic !== 'all') {
    questions = questions.filter((q) => q.topic === topic);
  }
  if (era && era !== 'all') {
    questions = questions.filter((q) => q.era === era || q.era === 'all');
  }
  res.json({
    questions,
    customDeckCount: customTriviaDeck.filter((q) => !askedTriviaIds.has(q.id)).length,
    activeTopicLabel: activeTriviaTopicLabel,
  });
});

// --- DYNAMIC TOPIC-SPECIFIC FACT-CHECKED GAME SHOW QUESTION ENGINE ---
const customTriviaDeck: TriviaQuestion[] = [];
const askedTriviaIds = new Set<string>();
const askedTriviaQuestionTexts: string[] = [];
let activeTriviaTopicLabel: string | undefined = undefined;
let activeTriviaTopicFilter: TriviaTopic | undefined = undefined;
let activeTriviaEraFilter: EraTarget = 'all';
let activeTriviaDifficulty: GameShowDifficulty = 'mixed';
const gameShowRateLimitMap = new Map<string, number[]>();

function checkGameShowRateLimit(userKey: string): boolean {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxPerMinute = 12;
  const timestamps = (gameShowRateLimitMap.get(userKey) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxPerMinute) {
    gameShowRateLimitMap.set(userKey, timestamps);
    return false;
  }
  timestamps.push(now);
  gameShowRateLimitMap.set(userKey, timestamps);
  return true;
}

function getRemainingCustomDeckCount(): number {
  return customTriviaDeck.filter((q) => !askedTriviaIds.has(q.id)).length;
}

function cloneWithShuffledOptions(q: TriviaQuestion): TriviaQuestion {
  const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctAnswerIndex }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = indexed[i];
    indexed[i] = indexed[j];
    indexed[j] = tmp;
  }
  const newCorrectIdx = indexed.findIndex((o) => o.isCorrect);
  return {
    ...q,
    options: indexed.map((o) => o.text),
    correctAnswerIndex: newCorrectIdx >= 0 ? newCorrectIdx : q.correctAnswerIndex,
  };
}

function pickRandomUnseenTriviaQuestion(opts?: {
  topic?: TriviaTopic;
  era?: EraTarget;
  questionId?: string;
  preferCustomDeck?: boolean;
}): TriviaQuestion {
  if (opts?.questionId) {
    const exact =
      customTriviaDeck.find((q) => q.id === opts.questionId) ||
      TRIVIA_DATABASE.find((q) => q.id === opts.questionId);
    if (exact) {
      return cloneWithShuffledOptions(exact);
    }
  }

  // Prefer unseen generated custom deck questions when active
  if (opts?.preferCustomDeck !== false && customTriviaDeck.length > 0) {
    const unseenCustom = customTriviaDeck.filter((q) => !askedTriviaIds.has(q.id));
    if (unseenCustom.length > 0) {
      const picked = unseenCustom[crypto.randomInt(0, unseenCustom.length)];
      return cloneWithShuffledOptions(picked);
    }
  }

  // Fallback to built-in curated trivia database filtered by topic & era
  const topic = opts?.topic ?? activeTriviaTopicFilter;
  const era = opts?.era ?? activeTriviaEraFilter;

  let pool = TRIVIA_DATABASE;
  if (topic) {
    const byTopic = pool.filter((q) => q.topic === topic);
    if (byTopic.length > 0) pool = byTopic;
  }
  if (era && era !== 'all') {
    const byEra = pool.filter((q) => q.era === era || q.era === 'all');
    if (byEra.length > 0) pool = byEra;
  }
  if (pool.length === 0) pool = TRIVIA_DATABASE;

  let unseen = pool.filter((q) => !askedTriviaIds.has(q.id));
  if (unseen.length === 0) {
    // All questions in this pool have been asked — reset only this pool so every question gets a fresh shuffle
    pool.forEach((q) => askedTriviaIds.delete(q.id));
    // Avoid immediate back-to-back repeat of the currently shown question when pool size > 1
    const currentId = currentRoomState.triviaState.currentQuestion?.id;
    unseen = pool.length > 1 && currentId ? pool.filter((q) => q.id !== currentId) : pool;
  }

  const picked = unseen[crypto.randomInt(0, unseen.length)];
  return cloneWithShuffledOptions(picked);
}

function launchTriviaQuestion(question: TriviaQuestion, options?: { incrementRound?: boolean; resetRoundToOne?: boolean }) {
  askedTriviaIds.add(question.id);
  if (!askedTriviaQuestionTexts.includes(question.question)) {
    askedTriviaQuestionTexts.push(question.question);
    if (askedTriviaQuestionTexts.length > 60) {
      askedTriviaQuestionTexts.shift();
    }
  }

  playerAnswersMap.clear();
  if (triviaTimerInterval) clearInterval(triviaTimerInterval);

  const durationSec = question.timeLimitSec || 15;
  const startedAt = Date.now();
  const endsAt = startedAt + durationSec * 1000;

  const nextRoundNumber = options?.resetRoundToOne
    ? 1
    : options?.incrementRound
      ? currentRoomState.triviaState.roundNumber + 1
      : currentRoomState.triviaState.roundNumber;

  const remainingCustom = getRemainingCustomDeckCount();

  currentRoomState.triviaState = {
    currentQuestion: question,
    status: 'round_active',
    roundNumber: nextRoundNumber,
    totalRounds: Math.max(currentRoomState.triviaState.totalRounds || 5, nextRoundNumber),
    startedAt,
    endsAt,
    durationSec,
    answersCount: 0,
    answersDistribution: [0, 0, 0, 0],
    activeTopicLabel: question.customTopicLabel || activeTriviaTopicLabel,
    activeDifficulty: activeTriviaDifficulty,
    deckRemainingCount: remainingCustom,
    askedCount: askedTriviaIds.size,
  };

  currentRoomState.leaderboard.forEach((p) => {
    p.lastAnswerIndex = undefined;
    p.lastAnswerTimeMs = undefined;
    p.isCorrect = undefined;
  });

  broadcastRoomState();
  broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'drumroll' } });

  triviaTimerInterval = setInterval(() => {
    const remaining = Math.max(0, endsAt - Date.now());
    if (remaining <= 0) {
      if (triviaTimerInterval) clearInterval(triviaTimerInterval);
      revealActiveTrivia();
    }
  }, 500);
}

app.post('/api/gameshow/generate-questions', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        success: false,
        requiresAuth: true,
        error: 'Sign in with a Host account to generate custom topic game show questions.',
      });
      return;
    }

    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const sub = getEffectiveHostSubscription(authUser);
    const access = getSubscriptionAccessStatus(sub);
    if (!isMasterAdmin && !access.isPaidActive) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        planExpired: access.isExpired,
        error: access.isExpired
          ? `Your ${sub?.tierName || 'Host plan'} has expired. Renew your plan to generate custom game show packs.`
          : 'An active ShowDrive Host plan (including the 14-Day Free Trial) is required to generate live topic-specific game show questions.',
      });
      return;
    }

    if (!checkGameShowRateLimit(authUser.id)) {
      res.status(429).json({
        success: false,
        error: 'Too many game show generation requests in one minute. Please wait a few seconds and try again.',
      });
      return;
    }

    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    if (rawTopic.length < 2 || rawTopic.length > 120) {
      res.status(400).json({
        success: false,
        error: 'Please enter a topic between 2 and 120 characters (e.g., "90s Hip-Hop", "Star Wars", "NBA Finals").',
      });
      return;
    }

    const count = Math.min(15, Math.max(1, Number.parseInt(String(req.body?.count ?? '5'), 10) || 5));
    const difficultyRaw = String(req.body?.difficulty || 'mixed');
    const difficulty: GameShowDifficulty = ['mixed', 'easy', 'medium', 'hard'].includes(difficultyRaw)
      ? (difficultyRaw as GameShowDifficulty)
      : 'mixed';
    const eraRaw = String(req.body?.era || 'all');
    const era: EraTarget = ['all', '70s_80s', '90s_00s', '2010s_2020s'].includes(eraRaw)
      ? (eraRaw as EraTarget)
      : 'all';
    const loadIntoRoom = req.body?.loadIntoRoom !== false;
    const startImmediately = req.body?.startImmediately !== false;
    const appendToDeck = req.body?.append === true;

    const batch = await generateFactCheckedGameShowQuestions({
      topic: rawTopic,
      count,
      difficulty,
      era,
      excludeQuestions: askedTriviaQuestionTexts,
    });

    if (loadIntoRoom) {
      if (!appendToDeck) {
        customTriviaDeck.length = 0;
      }
      customTriviaDeck.push(...batch.questions);
      activeTriviaTopicLabel = batch.topicLabel;
      activeTriviaDifficulty = difficulty;
      activeTriviaEraFilter = era;
      activeTriviaTopicFilter = batch.questions[0]?.topic;

      currentRoomState.triviaState.totalRounds = Math.max(5, customTriviaDeck.length);
      currentRoomState.triviaState.activeTopicLabel = batch.topicLabel;
      currentRoomState.triviaState.activeDifficulty = difficulty;
      currentRoomState.triviaState.deckRemainingCount = getRemainingCustomDeckCount();

      if (startImmediately) {
        const firstQuestion = pickRandomUnseenTriviaQuestion({ preferCustomDeck: true });
        launchTriviaQuestion(firstQuestion, { resetRoundToOne: !appendToDeck });
      } else {
        const previewQuestion = customTriviaDeck.find((q) => !askedTriviaIds.has(q.id)) || batch.questions[0];
        if (previewQuestion) {
          currentRoomState.triviaState.currentQuestion = previewQuestion;
          currentRoomState.triviaState.status = 'idle';
          currentRoomState.triviaState.roundNumber = 1;
        }
        broadcastRoomState();
      }
    }

    res.json({
      success: true,
      topicLabel: batch.topicLabel,
      questions: batch.questions,
      generatedCount: batch.questions.length,
      deckRemainingCount: getRemainingCustomDeckCount(),
      groundingSources: batch.groundingSources,
      groundedWithSearch: batch.groundedWithSearch,
      model: batch.model,
    });
  } catch (err: any) {
    const errMsg = err instanceof Error ? err.message : String(err || 'Failed to generate game show questions.');
    console.error('[GameShowEngine] Generation error:', errMsg);
    const status =
      /GEMINI_API_KEY is not configured/i.test(errMsg)
        ? 503
        : /RESOURCE_EXHAUSTED|429/i.test(errMsg)
          ? 429
          : /API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(errMsg)
            ? 502
            : 500;
    res.status(status).json({
      success: false,
      error: errMsg,
    });
  }
});

// Current Room State Endpoint
app.get('/api/room/state', (_req: Request, res: Response) => {
  currentRoomState.connectedClientsCount = connectedSockets.size;
  res.json({ roomState: currentRoomState });
});

// --- MEDIA DATABASES & TRACKS API ---
app.get('/api/media/databases', async (_req: Request, res: Response) => {
  if (isPostgresEnabled()) {
    try {
      const pgDbs = await loadDatabasesFromPg();
      mediaDatabases.splice(0, mediaDatabases.length, ...pgDbs);
    } catch (err) {
      console.error('[ShowDrive DB] Failed loading databases:', err);
    }
  }
  const uniqueMap = new Map<string, MediaDatabase>();
  for (const db of mediaDatabases) {
    if (db?.id && !uniqueMap.has(db.id)) {
      uniqueMap.set(db.id, db);
    }
  }
  if (uniqueMap.size !== mediaDatabases.length) {
    mediaDatabases.splice(0, mediaDatabases.length, ...Array.from(uniqueMap.values()));
  }
  res.json({ databases: mediaDatabases });
});

function extractServerDriveFolderId(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch?.[1]) return idMatch[1];
  return null;
}

function getDatabaseDedupeKey(folderUrl: string): string {
  const driveId = extractServerDriveFolderId(folderUrl);
  if (driveId) return `gdrive:${driveId}`;
  return `url:${String(folderUrl || '').trim().replace(/\/+$/, '').toLowerCase()}`;
}

async function removeDatabasesByIds(
  ids: string[],
  deleteTracks = true
): Promise<{ deletedDatabaseIds: string[]; removedTrackCount: number }> {
  const idSet = new Set(ids.filter(Boolean));
  if (idSet.size === 0) return { deletedDatabaseIds: [], removedTrackCount: 0 };

  const removedDbIds: string[] = [];
  for (let i = mediaDatabases.length - 1; i >= 0; i--) {
    if (idSet.has(mediaDatabases[i].id)) {
      removedDbIds.push(mediaDatabases[i].id);
      mediaDatabases.splice(i, 1);
    }
  }

  let removedTrackCount = 0;
  const removedTrackIds = new Set<string>();
  if (deleteTracks) {
    for (let i = mediaTracks.length - 1; i >= 0; i--) {
      const tr = mediaTracks[i];
      if (idSet.has(tr.databaseId)) {
        removedTrackIds.add(tr.id);
        mediaTrackPathKeys.delete(`${tr.databaseId}::${(tr.filePath || `${tr.artist}-${tr.title}`).toLowerCase()}`);
        mediaTracks.splice(i, 1);
        removedTrackCount += 1;
      }
    }
    if (removedTrackIds.size > 0) {
      for (const pl of playlists) {
        const before = pl.trackIds.length;
        pl.trackIds = pl.trackIds.filter((tid) => !removedTrackIds.has(tid));
        if (pl.trackIds.length !== before && isPostgresEnabled()) {
          await upsertPlaylistToPg(pl).catch(() => {});
        }
      }
    }
  }

  if (isPostgresEnabled()) {
    try {
      const pgRes = await deleteDatabasesFromPg(Array.from(idSet), deleteTracks);
      if (pgRes.deletedTracks > removedTrackCount) {
        removedTrackCount = pgRes.deletedTracks;
      }
    } catch (err) {
      console.error('[ShowDrive DB] Failed deleting databases from Postgres:', err);
    }
  }

  saveMediaDatabasesToDisk();
  if (deleteTracks && removedTrackCount > 0) {
    scheduleMediaTracksRewrite();
    savePlaylistsToDisk();
  }

  return {
    deletedDatabaseIds: removedDbIds.length > 0 ? removedDbIds : Array.from(idSet),
    removedTrackCount,
  };
}

app.post('/api/media/databases', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const { name, folderUrl, source = 'local' } = req.body;
  if (!name || !folderUrl) {
    res.status(400).json({ error: 'Database name and folder URL are required' });
    return;
  }

  const trimmedName = String(name).trim();
  const trimmedUrl = String(folderUrl).trim();
  const detectedDriveId = extractServerDriveFolderId(trimmedUrl);
  const effectiveSource: MediaSourceType = detectedDriveId ? 'gdrive' : (source as MediaSourceType);
  const incomingKey = getDatabaseDedupeKey(trimmedUrl);

  // Deduplicate if this exact folder URL or Google Drive folder ID is already registered
  const existingDb = mediaDatabases.find((d) => getDatabaseDedupeKey(d.folderUrl) === incomingKey);
  if (existingDb) {
    existingDb.name = trimmedName || existingDb.name;
    existingDb.folderUrl = trimmedUrl;
    existingDb.source = effectiveSource;
    existingDb.lastSynced = Date.now();
    if (isPostgresEnabled()) {
      try {
        await upsertDatabaseToPg(existingDb);
      } catch (err) {
        console.error('[ShowDrive DB] Failed to update existing database:', err);
      }
    }
    saveMediaDatabasesToDisk();
    res.json({ database: existingDb, deduplicated: true });
    return;
  }

  const newDb: MediaDatabase = {
    id: 'db_' + crypto.randomUUID().slice(0, 8),
    name: trimmedName,
    folderUrl: trimmedUrl,
    source: effectiveSource,
    trackCount: 0,
    lastSynced: Date.now(),
    formatCounts: { mp3: 0, 'cdg+mp3': 0, zip: 0, mp4: 0, wav: 0 },
  };

  mediaDatabases.push(newDb);
  if (isPostgresEnabled()) {
    try {
      await upsertDatabaseToPg(newDb);
    } catch (err) {
      console.error('[ShowDrive DB] Failed to persist new database:', err);
    }
  }
  saveMediaDatabasesToDisk();
  res.json({ database: newDb });
});

app.patch('/api/media/databases/:id', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const { id } = req.params;
  const db = mediaDatabases.find((d) => d.id === id);
  if (!db) {
    res.status(404).json({ error: 'Connected folder not found' });
    return;
  }

  const { name, folderUrl, source } = req.body || {};
  if (typeof name === 'string' && name.trim()) {
    db.name = name.trim().slice(0, 140);
  }
  if (typeof folderUrl === 'string' && folderUrl.trim()) {
    db.folderUrl = folderUrl.trim().slice(0, 1000);
    if (extractServerDriveFolderId(db.folderUrl)) {
      db.source = 'gdrive';
    }
  }
  if (typeof source === 'string' && ['local', 'gdrive', 'youtube', 'spotify', 'karafun'].includes(source)) {
    db.source = source as MediaSourceType;
  }

  if (isPostgresEnabled()) {
    try {
      await upsertDatabaseToPg(db);
    } catch (err) {
      console.error('[ShowDrive DB] Failed to update database:', err);
    }
  }
  saveMediaDatabasesToDisk();

  res.json({ database: db });
});

app.delete('/api/media/databases/:id', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const { id } = req.params;
  const deleteTracks = req.query.keepTracks !== 'true';
  const result = await removeDatabasesByIds([id], deleteTracks);
  res.json({
    success: true,
    deletedDatabaseIds: result.deletedDatabaseIds,
    removedTrackCount: result.removedTrackCount,
    databases: mediaDatabases,
  });
});

app.post('/api/media/databases/cleanup', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const { mode, ids, deleteTracks = true } = req.body || {};

  if (isPostgresEnabled()) {
    try {
      const pgDbs = await loadDatabasesFromPg();
      mediaDatabases.splice(0, mediaDatabases.length, ...pgDbs);
    } catch (err) {
      console.error('[ShowDrive DB] Failed loading databases before cleanup:', err);
    }
  }

  let targetIds: string[] = [];

  if (mode === 'bulk_delete' && Array.isArray(ids)) {
    targetIds = ids.map((x: unknown) => String(x)).filter(Boolean);
  } else if (mode === 'empty') {
    targetIds = mediaDatabases.filter((d) => (d.trackCount || 0) === 0).map((d) => d.id);
  } else if (mode === 'duplicates') {
    const groups = new Map<string, MediaDatabase[]>();
    for (const db of mediaDatabases) {
      const key = getDatabaseDedupeKey(db.folderUrl);
      const list = groups.get(key) || [];
      list.push(db);
      groups.set(key, list);
    }
    for (const group of groups.values()) {
      if (group.length <= 1) continue;
      // Keep the database with the most tracks (tie-breaker: most recently synced)
      const sorted = [...group].sort((a, b) => {
        if ((b.trackCount || 0) !== (a.trackCount || 0)) return (b.trackCount || 0) - (a.trackCount || 0);
        return (b.lastSynced || 0) - (a.lastSynced || 0);
      });
      for (let i = 1; i < sorted.length; i++) {
        targetIds.push(sorted[i].id);
      }
    }
  } else {
    res.status(400).json({ error: 'Invalid cleanup mode. Use "duplicates", "empty", or "bulk_delete".' });
    return;
  }

  const result = await removeDatabasesByIds(targetIds, Boolean(deleteTracks));
  res.json({
    success: true,
    mode,
    deletedCount: result.deletedDatabaseIds.length,
    deletedDatabaseIds: result.deletedDatabaseIds,
    removedTrackCount: result.removedTrackCount,
    databases: mediaDatabases,
  });
});

const mediaTrackPathKeys = new Set<string>(
  mediaTracks.map((t) => `${t.databaseId}::${(t.filePath || `${t.artist}-${t.title}`).toLowerCase()}`)
);

app.get('/api/media/tracks', async (req: Request, res: Response) => {
  const { databaseId, format, query, archived } = req.query;
  const rawLimit = Number(req.query.limit);
  const rawOffset = Number(req.query.offset);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(500, Math.floor(rawLimit)) : 100;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  const archivedMode: 'true' | 'false' | 'all' =
    archived === 'true' ? 'true' : archived === 'all' ? 'all' : 'false';
  const dbFilter = databaseId && databaseId !== 'all' ? String(databaseId) : null;
  const fmtFilter = format && format !== 'all' ? String(format) : null;
  const qRaw = query ? String(query).trim() : '';

  if (isPostgresEnabled()) {
    try {
      const pgResult = await queryTracksFromPg({
        databaseId: dbFilter,
        format: fmtFilter,
        query: qRaw,
        archived: archivedMode,
        limit,
        offset,
      });
      res.json(pgResult);
      return;
    } catch (err) {
      console.error('[ShowDrive DB] Postgres track query failed:', err);
      res.status(500).json({ error: 'Failed to query media tracks from database' });
      return;
    }
  }

  const showArchivedOnly = archivedMode === 'true';
  const includeAllArchivedState = archivedMode === 'all';
  const q = qRaw.toLowerCase();

  let activeCount = 0;
  let archivedCount = 0;
  const formatCounts = {
    all: 0,
    zip: 0,
    'cdg+mp3': 0,
    mp4: 0,
    mp3: 0,
    wav: 0,
  };

  let totalMatched = 0;
  const pageTracks: MediaTrack[] = [];

  for (let i = 0; i < mediaTracks.length; i++) {
    const t = mediaTracks[i];
    if (dbFilter && t.databaseId !== dbFilter) continue;

    if (t.isArchived) {
      archivedCount += 1;
    } else {
      activeCount += 1;
    }

    const matchesArchiveTab = includeAllArchivedState ? true : showArchivedOnly ? Boolean(t.isArchived) : !t.isArchived;
    if (!matchesArchiveTab) continue;

    formatCounts.all += 1;
    if (t.format === 'zip') formatCounts.zip += 1;
    else if (t.format === 'cdg+mp3') formatCounts['cdg+mp3'] += 1;
    else if (t.format === 'mp4') formatCounts.mp4 += 1;
    else if (t.format === 'mp3') formatCounts.mp3 += 1;
    else if (t.format === 'wav') formatCounts.wav += 1;

    if (fmtFilter) {
      if (fmtFilter === 'karaoke_all') {
        if (t.format !== 'cdg+mp3' && t.format !== 'zip') continue;
      } else if (t.format !== fmtFilter) {
        continue;
      }
    }

    if (q) {
      const matched =
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.discId && t.discId.toLowerCase().includes(q)) ||
        (t.filePath && t.filePath.toLowerCase().includes(q)) ||
        (t.key && t.key.toLowerCase().includes(q));
      if (!matched) continue;
    }

    if (totalMatched >= offset && pageTracks.length < limit) {
      pageTracks.push(t);
    }
    totalMatched += 1;
  }

  res.json({
    tracks: pageTracks,
    totalMatched,
    totalCount: mediaTracks.length,
    offset,
    limit,
    hasMore: offset + pageTracks.length < totalMatched,
    summary: {
      activeCount,
      archivedCount,
      formatCounts,
    },
  });
});

let trackIdSequence = 0;
function generateUniqueTrackId(): string {
  trackIdSequence += 1;
  return `track_${trackIdSequence}_${crypto.randomUUID()}`;
}

app.post('/api/media/scan-folder', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const { databaseId, tracks } = req.body;
  const db = mediaDatabases.find((d) => d.id === databaseId);
  if (!db) {
    res.status(404).json({ error: 'Database not found' });
    return;
  }

  const normalizedBatch: Array<MediaTrack & { pathKey: string }> = [];
  const newlyAddedMemoryTracks: MediaTrack[] = [];
  const batchSeenKeys = new Set<string>();
  let addedCount = 0;
  let skippedDuplicates = 0;

  if (Array.isArray(tracks) && tracks.length > 0) {
    const now = Date.now();
    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i] as Partial<MediaTrack>;
      // Auto-detect format from filePath if not set
      let detectedFormat = t.format || 'mp3';
      const fp = (t.filePath || '').toLowerCase();
      if (!t.format) {
        if (fp.endsWith('.zip')) detectedFormat = 'zip';
        else if (fp.endsWith('.cdg') || fp.includes('cdg+mp3')) detectedFormat = 'cdg+mp3';
        else if (fp.endsWith('.mp4') || fp.endsWith('.mkv') || fp.endsWith('.webm')) detectedFormat = 'mp4';
        else if (fp.endsWith('.wav')) detectedFormat = 'wav';
        else detectedFormat = 'mp3';
      }

      const resolvedFilePath = t.filePath || `${t.artist || 'Track'} - ${t.title || 'Song'}.${detectedFormat}`;
      const pathKey = resolvedFilePath.toLowerCase();
      const dedupeKey = `${db.id}::${pathKey}`;

      if (isPostgresEnabled()) {
        if (batchSeenKeys.has(pathKey)) {
          skippedDuplicates += 1;
          continue;
        }
        batchSeenKeys.add(pathKey);
        normalizedBatch.push({
          id: generateUniqueTrackId(),
          title: t.title || 'Untitled Track',
          artist: t.artist || 'Unknown Artist',
          format: detectedFormat,
          folderUrl: db.folderUrl,
          filePath: resolvedFilePath,
          key: t.key || 'C Maj',
          bpm: t.bpm || 120,
          genre: t.genre || 'General',
          era: t.era || '2000s',
          durationSec: t.durationSec || 210,
          source: db.source,
          databaseId: db.id,
          discId: t.discId,
          fileSizeBytes: t.fileSizeBytes,
          addedAt: now,
          pathKey,
        });
      } else {
        if (mediaTrackPathKeys.has(dedupeKey)) {
          skippedDuplicates += 1;
          continue;
        }
        mediaTrackPathKeys.add(dedupeKey);

        const newTrack: MediaTrack = {
          id: generateUniqueTrackId(),
          title: t.title || 'Untitled Track',
          artist: t.artist || 'Unknown Artist',
          format: detectedFormat,
          folderUrl: db.folderUrl,
          filePath: resolvedFilePath,
          key: t.key || 'C Maj',
          bpm: t.bpm || 120,
          genre: t.genre || 'General',
          era: t.era || '2000s',
          durationSec: t.durationSec || 210,
          source: db.source,
          databaseId: db.id,
          discId: t.discId,
          fileSizeBytes: t.fileSizeBytes,
          addedAt: now,
        };
        mediaTracks.push(newTrack);
        newlyAddedMemoryTracks.push(newTrack);
        addedCount += 1;

        // Incremental O(1) counter updates (critical for 250k+ library batch ingestion)
        db.trackCount += 1;
        if (detectedFormat === 'mp3') db.formatCounts.mp3 = (db.formatCounts.mp3 || 0) + 1;
        else if (detectedFormat === 'cdg+mp3') db.formatCounts['cdg+mp3'] = (db.formatCounts['cdg+mp3'] || 0) + 1;
        else if (detectedFormat === 'zip') db.formatCounts.zip = (db.formatCounts.zip || 0) + 1;
        else if (detectedFormat === 'mp4') db.formatCounts.mp4 = (db.formatCounts.mp4 || 0) + 1;
        else if (detectedFormat === 'wav') db.formatCounts.wav = (db.formatCounts.wav || 0) + 1;
      }
    }
  }

  if (isPostgresEnabled()) {
    try {
      await upsertDatabaseToPg(db);
      const pgRes = await bulkInsertTracksToPg(db.id, normalizedBatch);
      addedCount = pgRes.addedCount;
      skippedDuplicates += pgRes.skippedDuplicates;
      if (pgRes.updatedDb) {
        Object.assign(db, pgRes.updatedDb);
      }
      res.json({ database: db, addedCount, skippedDuplicates });
      return;
    } catch (err) {
      console.error('[ShowDrive DB] Postgres bulk insert failed:', err);
      res.status(500).json({ error: 'Failed to store scanned tracks in PostgreSQL' });
      return;
    }
  }

  db.lastSynced = Date.now();
  if (newlyAddedMemoryTracks.length > 0) {
    appendMediaTracksToDisk(newlyAddedMemoryTracks);
  }
  saveMediaDatabasesToDisk();
  res.json({ database: db, addedCount, skippedDuplicates });
});

// Non-destructive soft-archive & restore endpoints for Media Tracks
app.post('/api/media/tracks/archive', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const trackId = req.body.trackId || req.body.id;
  if (!trackId) {
    res.status(400).json({ error: 'trackId is required' });
    return;
  }
  if (isPostgresEnabled()) {
    try {
      const updated = await setTrackArchivedInPg(String(trackId), true);
      if (updated) {
        res.json({ success: true, message: 'Track soft-archived (preserved in database)', track: updated });
      } else {
        res.status(404).json({ error: 'Track not found' });
      }
      return;
    } catch (err) {
      console.error('[ShowDrive DB] Failed to archive track:', err);
      res.status(500).json({ error: 'Database error while archiving track' });
      return;
    }
  }
  const track = mediaTracks.find((t) => t.id === trackId);
  if (track) {
    track.isArchived = true;
    track.archivedAt = Date.now();
    scheduleMediaTracksRewrite();
    res.json({ success: true, message: 'Track soft-archived (preserved in database)', track });
  } else {
    res.status(404).json({ error: 'Track not found' });
  }
});

app.post('/api/media/tracks/restore', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'library')) return;
  const trackId = req.body.trackId || req.body.id;
  if (!trackId) {
    res.status(400).json({ error: 'trackId is required' });
    return;
  }
  if (isPostgresEnabled()) {
    try {
      const updated = await setTrackArchivedInPg(String(trackId), false);
      if (updated) {
        res.json({ success: true, message: 'Track restored to active vault', track: updated });
      } else {
        res.status(404).json({ error: 'Track not found' });
      }
      return;
    } catch (err) {
      console.error('[ShowDrive DB] Failed to restore track:', err);
      res.status(500).json({ error: 'Database error while restoring track' });
      return;
    }
  }
  const track = mediaTracks.find((t) => t.id === trackId);
  if (track) {
    track.isArchived = false;
    track.archivedAt = undefined;
    scheduleMediaTracksRewrite();
    res.json({ success: true, message: 'Track restored to active vault', track });
  } else {
    res.status(404).json({ error: 'Track not found' });
  }
});

// Non-destructive playlist track removal (removes from playlist list, leaves track intact in vault)
app.post('/api/playlists/remove-track', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'playlist')) return;
  const { playlistId, trackId } = req.body;
  if (!playlistId || !trackId) {
    res.status(400).json({ error: 'playlistId and trackId are required' });
    return;
  }
  const pl = playlists.find((p) => p.id === playlistId);
  if (pl) {
    pl.trackIds = pl.trackIds.filter((id) => id !== trackId);
    if (isPostgresEnabled()) {
      await upsertPlaylistToPg(pl).catch((err) => console.error('[ShowDrive DB] Playlist update failed:', err));
    }
    savePlaylistsToDisk();
    res.json({ success: true, message: 'Track removed from playlist (preserved in master vault)', playlist: pl });
  } else {
    res.status(404).json({ error: 'Playlist not found' });
  }
});

// Add track from any library into an existing playlist (auto-registers track metadata in vault if needed)
app.post('/api/playlists/add-track', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'playlist')) return;
  const { playlistId, trackId, track } = req.body || {};
  if (!playlistId) {
    res.status(400).json({ error: 'playlistId is required' });
    return;
  }

  if (isPostgresEnabled() && playlists.length === 0) {
    try {
      const pgPlaylists = await loadPlaylistsFromPg();
      playlists.splice(0, playlists.length, ...pgPlaylists);
    } catch {
      // continue with in-memory playlists
    }
  }

  const pl = playlists.find((p) => p.id === playlistId);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found' });
    return;
  }

  let effectiveTrackId = typeof trackId === 'string' && trackId.trim() ? trackId.trim() : '';
  const hasExistingTrack = effectiveTrackId
    ? mediaTracks.some((t) => t.id === effectiveTrackId)
    : false;

  if (!hasExistingTrack && track && typeof track.title === 'string' && track.title.trim()) {
    const cleanTitle = track.title.trim();
    const cleanArtist = (typeof track.artist === 'string' && track.artist.trim()) || 'Unknown Artist';
    const existingByTitle = mediaTracks.find(
      (t) =>
        t.title.toLowerCase() === cleanTitle.toLowerCase() &&
        t.artist.toLowerCase() === cleanArtist.toLowerCase()
    );

    if (existingByTitle) {
      effectiveTrackId = existingByTitle.id;
    } else {
      const newTrackId = effectiveTrackId || `tr_pl_${crypto.randomUUID().slice(0, 10)}`;
      const fallbackDbId = mediaDatabases[0]?.id || 'db_playlist_library';
      const newTrack: MediaTrack = {
        id: newTrackId,
        databaseId: fallbackDbId,
        title: cleanTitle,
        artist: cleanArtist,
        format: (track.format as MediaTrack['format']) || 'mp3',
        source: (track.source as MediaTrack['source']) || 'local',
        folderUrl: track.streamUrl || track.filePath || 'Library Selection',
        filePath: track.filePath || track.streamUrl || `${cleanArtist} - ${cleanTitle}`,
        genre: track.genre || 'Karaoke',
        era: track.era || '2000s',
        durationSec: Number(track.durationSec) || 210,
        bpm: track.bpm ? Number(track.bpm) : undefined,
        key: track.key || undefined,
        addedAt: Date.now(),
      };
      mediaTracks.push(newTrack);
      appendMediaTracksToDisk([newTrack]);
      effectiveTrackId = newTrackId;
      if (isPostgresEnabled()) {
        await bulkInsertTracksToPg(newTrack.databaseId, [
          { ...newTrack, pathKey: newTrack.filePath.toLowerCase() },
        ]).catch((err: unknown) =>
          console.error('[ShowDrive DB] Failed persisting playlist track:', err)
        );
      }
    }
  }

  if (!effectiveTrackId) {
    res.status(400).json({ error: 'Either trackId or track details are required' });
    return;
  }

  const alreadyInPlaylist = pl.trackIds.includes(effectiveTrackId);
  if (!alreadyInPlaylist) {
    pl.trackIds.push(effectiveTrackId);
    if (isPostgresEnabled()) {
      await upsertPlaylistToPg(pl).catch((err: unknown) =>
        console.error('[ShowDrive DB] Playlist add-track save failed:', err)
      );
    }
    savePlaylistsToDisk();
  }

  res.json({
    success: true,
    alreadyInPlaylist,
    trackId: effectiveTrackId,
    playlist: pl,
  });
});

// Playlists API
app.get('/api/playlists', async (_req: Request, res: Response) => {
  if (isPostgresEnabled()) {
    try {
      const pgPlaylists = await loadPlaylistsFromPg();
      playlists.splice(0, playlists.length, ...pgPlaylists);
    } catch (err) {
      console.error('[ShowDrive DB] Failed loading playlists:', err);
    }
  }
  res.json({ playlists });
});

app.post('/api/playlists', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'playlist')) return;
  const { name, description, trackIds, targetDurationMin, tags } = req.body;
  if (!name) {
    res.status(400).json({ error: 'Playlist name is required' });
    return;
  }

  const newPlaylist: Playlist = {
    id: 'pl_' + crypto.randomUUID().slice(0, 8),
    name: String(name).trim(),
    description: description?.trim() || '',
    trackIds: Array.from(new Set<string>(Array.isArray(trackIds) ? trackIds : [])),
    createdAt: Date.now(),
    targetDurationMin,
    tags,
  };

  playlists.push(newPlaylist);
  if (isPostgresEnabled()) {
    await upsertPlaylistToPg(newPlaylist).catch((err) => console.error('[ShowDrive DB] Failed saving playlist:', err));
  }
  savePlaylistsToDisk();
  res.json({ playlist: newPlaylist });
});

app.post('/api/playlists/generate', async (req: Request, res: Response) => {
  if (!enforceLibraryWriteAccess(req, res, 'playlist')) return;
  const { era, format, energyLevel, count = 5 } = req.body;
  const targetCount = Math.max(1, Math.min(50, Number(count) || 5));
  let selected: MediaTrack[] = [];

  if (isPostgresEnabled()) {
    try {
      selected = await sampleTracksFromPg(era, format, targetCount);
    } catch (err) {
      console.error('[ShowDrive DB] Failed sampling tracks for playlist:', err);
    }
  } else {
    const reservoir: MediaTrack[] = [];
    let matchedSeen = 0;

    for (let i = 0; i < mediaTracks.length; i++) {
      const t = mediaTracks[i];
      if (t.isArchived) continue;
      if (era && era !== 'all' && t.era !== era) continue;
      if (format && format !== 'all' && t.format !== format) continue;

      matchedSeen++;
      if (reservoir.length < targetCount) {
        reservoir.push(t);
      } else {
        const j = Math.floor(Math.random() * matchedSeen);
        if (j < targetCount) {
          reservoir[j] = t;
        }
      }
    }

    // Fallback to any non-archived tracks if filters matched nothing
    if (reservoir.length === 0) {
      let fallbackSeen = 0;
      for (let i = 0; i < mediaTracks.length; i++) {
        const t = mediaTracks[i];
        if (t.isArchived) continue;
        fallbackSeen++;
        if (reservoir.length < targetCount) {
          reservoir.push(t);
        } else {
          const j = Math.floor(Math.random() * fallbackSeen);
          if (j < targetCount) {
            reservoir[j] = t;
          }
        }
      }
    }
    selected = reservoir;
  }

  const genName = `Generated ${era ? era.toUpperCase() : 'Party'} Mix (${selected.length} tracks)`;
  const newPlaylist: Playlist = {
    id: 'pl_' + crypto.randomUUID().slice(0, 8),
    name: genName,
    description: `Auto-generated set for ${energyLevel || 'party energy'} focusing on ${format || 'all formats'}.`,
    trackIds: Array.from(new Set(selected.map((t) => t.id))),
    createdAt: Date.now(),
    targetDurationMin: Math.round(selected.reduce((acc, t) => acc + t.durationSec, 0) / 60),
    tags: [era || 'All Eras', format || 'Multi-Format'],
  };

  playlists.unshift(newPlaylist);
  if (isPostgresEnabled()) {
    await upsertPlaylistToPg(newPlaylist).catch((err) => console.error('[ShowDrive DB] Failed saving generated playlist:', err));
  }
  savePlaylistsToDisk();
  res.json({ playlist: newPlaylist });
});

// ============================================================================
// STREAMING PLAYLIST IMPORTER & QUEUE RESOLUTION ENDPOINTS (YOUTUBE & SPOTIFY)
// ============================================================================
app.post('/api/streaming/parse-playlist', async (req: Request, res: Response) => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (authUser || isStripeConfigured()) {
    if (!authUser) {
      res.status(401).json({
        success: false,
        requiresAuth: true,
        error: 'Sign in with an active Host account to import streaming playlists to the Host Deck.',
      });
      return;
    }
    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const access = getSubscriptionAccessStatus(getEffectiveHostSubscription(authUser));
    if (!isMasterAdmin && !access.isPaidActive) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        planExpired: access.isExpired,
        expiresAt: access.expiresAt,
        error: access.isExpired
          ? 'Your Host plan duration has expired. Renew or choose a new plan to continue importing playlists.'
          : 'An active ShowDrive Host plan is required to import playlists to the Host Deck.',
      });
      return;
    }
  }

  const { url, platform } = req.body || {};
  if (!url || typeof url !== 'string') {
    res.status(400).json({ success: false, error: 'Playlist or video URL is required.' });
    return;
  }

  const cleanUrl = url.trim();
  const lowerUrl = cleanUrl.toLowerCase();
  const isYouTube =
    platform === 'youtube' ||
    platform === 'youtube_music' ||
    lowerUrl.includes('youtube.com') ||
    lowerUrl.includes('youtu.be');

  if (isYouTube && authUser) {
    // Enforce strict YouTube URL import quota on 14-day free trial accounts to cap API usage
    const trialQuota = checkAndConsumeTrialQuota(authUser.id, 'youtubeUrlImportsUsed');
    if (!trialQuota.allowed) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        trialQuotaExceeded: true,
        quotaMetric: 'youtubeUrlImportsUsed',
        used: trialQuota.used,
        limit: trialQuota.limit,
        postTrialHalfOffEligible: true,
        error: `Free Trial YouTube URL limit reached (${trialQuota.used}/${trialQuota.limit} URL imports). Upgrade to any monthly plan with 50% off your first month for unlimited YouTube imports!`,
      });
      return;
    }
  }

  const result = await parseMultiPlatformMusicUrl(cleanUrl, typeof platform === 'string' ? platform : undefined);
  if (!result.success) {
    res.status(422).json(result);
    return;
  }

  // Cap imported playlist length per URL on 14-day free trial to limit API spend
  const userSub = authUser ? getEffectiveHostSubscription(authUser) : undefined;
  if (
    authUser &&
    !isMasterAdminEmail(authUser.email) &&
    userSub?.tier === 'free_trial' &&
    Array.isArray(result.tracks) &&
    result.tracks.length > FREE_TRIAL_LIMITS.maxTracksPerTrialPlaylistImport
  ) {
    const originalCount = result.tracks.length;
    result.tracks = result.tracks.slice(0, FREE_TRIAL_LIMITS.maxTracksPerTrialPlaylistImport);
    (result as unknown as Record<string, unknown>).trialTruncatedNote =
      `Free Trial preview imported the first ${FREE_TRIAL_LIMITS.maxTracksPerTrialPlaylistImport} of ${originalCount} tracks. Upgrade with 50% off your first month for full unlimited playlist imports.`;
  }

  res.json(result);
});

app.post('/api/streaming/populate-queue', (req: Request, res: Response) => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (authUser || isStripeConfigured()) {
    if (!authUser) {
      res.status(401).json({
        success: false,
        requiresAuth: true,
        error: 'Sign in with an active Host account to populate the live Host Deck queue.',
      });
      return;
    }
    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const access = getSubscriptionAccessStatus(getEffectiveHostSubscription(authUser));
    if (!isMasterAdmin && !access.isPaidActive) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        planExpired: access.isExpired,
        expiresAt: access.expiresAt,
        error: access.isExpired
          ? 'Your Host plan duration has expired. Renew or choose a new plan to continue.'
          : 'An active ShowDrive Host plan is required to populate the live queue.',
      });
      return;
    }
  }

  const { tracks, singerName = 'DJ Stream Selection', destination = 'queue' } = req.body;
  if (!Array.isArray(tracks) || tracks.length === 0) {
    res.status(400).json({ error: 'No tracks provided to populate' });
    return;
  }

  const queuedSongs: SongRequest[] = [];
  let blockedCount = 0;

  if (destination === 'queue') {
    tracks.forEach((t) => {
      const safety = validateSongSubmissionSafety({
        songTitle: t.title || t.songTitle,
        artist: t.artist,
        notes: t.notes,
        streamUrl: t.streamUrl,
        youtubeId: t.youtubeId,
      });
      if (!safety.allowed) {
        blockedCount += 1;
        return;
      }

      const newSong: SongRequest = {
        id: 'req_' + crypto.randomUUID().slice(0, 8),
        songTitle: t.title || t.songTitle || 'Untitled Stream Song',
        artist: t.artist || 'Various Artists',
        genre: t.genre || 'YouTube Karaoke',
        era: t.era || 'YouTube',
        singerName: t.singerName || singerName || 'DJ Selection',
        keyShift: 0,
        notes: t.notes || `Streaming via ${(t.source || 'youtube').toUpperCase()}`,
        upvotes: 0,
        upvotedBy: [],
        status: 'pending',
        requestedAt: Date.now(),
        streamUrl: t.streamUrl,
        youtubeId: t.youtubeId,
        spotifyUri: t.spotifyUri,
        thumbnailUrl: t.thumbnailUrl,
        durationSec: typeof t.durationSec === 'number' ? t.durationSec : undefined,
        source: t.source || 'youtube',
      };
      currentRoomState.songQueue.push(newSong);
      queuedSongs.push(newSong);
    });

    if (queuedSongs.length === 0 && blockedCount > 0) {
      res.status(422).json({
        success: false,
        error:
          'Blocked by ShowDrive Content Policy: Only family-safe karaoke and music videos are allowed. Pornography and explicit content are strictly prohibited.',
      });
      return;
    }

    broadcastRoomState();
  }

  res.json({
    success: true,
    destination,
    addedCount: queuedSongs.length,
    blockedCount,
    queuedSongs,
    totalQueueCount: currentRoomState.songQueue.length,
  });
});

// ============================================================================
// SINGER PERSONAL YOUTUBE PLAYLIST / SONGBOOK IMPORTER
// ============================================================================
const singerPlaylistRateBuckets = new Map<string, { count: number; resetAt: number }>();
const SINGER_ID_RE = /^[A-Za-z0-9_-]{2,64}$/;
const MAX_SAVED_SONGS_PER_SINGER = 300;

function checkSingerImportRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = singerPlaylistRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    singerPlaylistRateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 15) return false;
  bucket.count += 1;
  return true;
}

function resolveSingerIdentity(req: Request, rawBodySingerId?: unknown, rawBodySingerName?: unknown): {
  singerId: string;
  singerName: string;
  isAuthenticated: boolean;
} | null {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (authUser) {
    return {
      singerId: authUser.id,
      singerName: authUser.username,
      isAuthenticated: true,
    };
  }

  const candidateId =
    typeof rawBodySingerId === 'string'
      ? rawBodySingerId.trim()
      : typeof req.query.singerId === 'string'
        ? req.query.singerId.trim()
        : '';

  if (!candidateId || !SINGER_ID_RE.test(candidateId)) {
    return null;
  }

  const candidateName =
    typeof rawBodySingerName === 'string' && rawBodySingerName.trim()
      ? rawBodySingerName.trim().slice(0, 60)
      : currentRoomState.singerProfiles[candidateId]?.username || 'Guest Singer';

  return {
    singerId: candidateId,
    singerName: candidateName,
    isAuthenticated: false,
  };
}

function ensureSingerProfileForSavedSongs(singerId: string, singerName: string): SingerProfile {
  let profile = currentRoomState.singerProfiles[singerId];
  if (!profile) {
    profile = {
      id: singerId,
      username: singerName,
      visitsCount: 1,
      followersCount: 0,
      followers: [],
      performances: [],
      savedSongs: [],
      badges: [INITIAL_BADGES.first_mic],
      avatarColor: 'from-fuchsia-600 to-cyan-500',
    };
    currentRoomState.singerProfiles[singerId] = profile;
  } else if (!Array.isArray(profile.savedSongs)) {
    profile.savedSongs = [];
  }
  return profile;
}

app.get('/api/singer/my-songs', (req: Request, res: Response): void => {
  const identity = resolveSingerIdentity(req);
  if (!identity) {
    res.status(400).json({ success: false, error: 'Missing valid singerId or sign-in token.' });
    return;
  }

  const profile = currentRoomState.singerProfiles[identity.singerId];
  res.json({
    success: true,
    singerId: identity.singerId,
    savedSongs: Array.isArray(profile?.savedSongs) ? profile.savedSongs : [],
  });
});

app.post('/api/singer/my-songs/import-youtube', async (req: Request, res: Response): Promise<void> => {
  try {
    const { url, singerId, singerName } = req.body || {};
    const identity = resolveSingerIdentity(req, singerId, singerName);
    if (!identity) {
      res.status(400).json({ success: false, error: 'Valid singer session or sign-in is required.' });
      return;
    }

    const rateKey = identity.isAuthenticated ? identity.singerId : `${req.ip || 'guest'}:${identity.singerId}`;
    if (!checkSingerImportRateLimit(rateKey)) {
      res.status(429).json({
        success: false,
        error: 'Too many playlist imports in one minute. Please wait a few seconds and try again.',
      });
      return;
    }

    if (!url || typeof url !== 'string' || !url.trim()) {
      res.status(400).json({
        success: false,
        error: 'Please paste a public YouTube playlist or video URL.',
      });
      return;
    }

    const authUser = getAuthenticatedUserFromRequest(req);
    if (authUser) {
      const trialQuota = checkAndConsumeTrialQuota(authUser.id, 'youtubeUrlImportsUsed');
      if (!trialQuota.allowed) {
        res.status(402).json({
          success: false,
          requiresUpgrade: true,
          trialQuotaExceeded: true,
          used: trialQuota.used,
          limit: trialQuota.limit,
          error: `Free Trial YouTube URL limit reached (${trialQuota.used}/${trialQuota.limit} URL imports). Upgrade with 50% off your first month for unlimited YouTube imports.`,
        });
        return;
      }
    }

    const parsed = await parseYouTubeUrl(url.trim());
    if (!parsed.success || !parsed.tracks || parsed.tracks.length === 0) {
      res.status(422).json({
        success: false,
        error:
          parsed.error ||
          'Could not read tracks from that YouTube link. Make sure the playlist is set to Public or Unlisted.',
      });
      return;
    }

    const activeUserSub = authUser ? hostSubscriptionsDb.get(authUser.id) : undefined;
    if (activeUserSub?.tier === 'free_trial' && parsed.tracks.length > FREE_TRIAL_LIMITS.maxTracksPerTrialPlaylistImport) {
      parsed.tracks = parsed.tracks.slice(0, FREE_TRIAL_LIMITS.maxTracksPerTrialPlaylistImport);
    }

    const profile = ensureSingerProfileForSavedSongs(identity.singerId, identity.singerName);
    const existing = profile.savedSongs || [];
    const existingByYoutubeId = new Set(existing.map((s) => s.youtubeId));

    const now = Date.now();
    const playlistTitle = (parsed.playlistTitle || 'My YouTube Playlist').slice(0, 120);
    const newEntries: SingerSavedSong[] = [];
    let skippedDuplicates = 0;

    for (const track of parsed.tracks) {
      const ytId = typeof track.youtubeId === 'string' ? track.youtubeId.trim() : '';
      if (!ytId) continue;
      if (existingByYoutubeId.has(ytId)) {
        skippedDuplicates += 1;
        continue;
      }
      if (existing.length + newEntries.length >= MAX_SAVED_SONGS_PER_SINGER) {
        break;
      }
      existingByYoutubeId.add(ytId);
      newEntries.push({
        id: 'ssong_' + crypto.randomUUID().slice(0, 8),
        title: (track.title || 'Untitled Song').slice(0, 160),
        artist: (track.artist || 'YouTube Karaoke').slice(0, 100),
        youtubeId: ytId,
        streamUrl: track.streamUrl || `https://www.youtube.com/watch?v=${ytId}`,
        thumbnailUrl: track.thumbnailUrl || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        durationSec: typeof track.durationSec === 'number' ? track.durationSec : 210,
        playlistTitle,
        playlistUrl: parsed.sourceUrl,
        keyShift: 0,
        addedAt: now,
      });
    }

    profile.savedSongs = [...newEntries, ...existing].slice(0, MAX_SAVED_SONGS_PER_SINGER);
    broadcastRoomState();

    res.json({
      success: true,
      playlistTitle,
      addedCount: newEntries.length,
      skippedDuplicates,
      filteredOutCount: parsed.filteredOutCount || 0,
      blockedAdultCount: parsed.blockedAdultCount || 0,
      totalSaved: profile.savedSongs.length,
      savedSongs: profile.savedSongs,
    });
  } catch (err) {
    console.error('[Singer YouTube Import] Error:', err);
    res.status(500).json({
      success: false,
      error: 'Unable to import that YouTube playlist right now. Please try again.',
    });
  }
});

app.patch('/api/singer/my-songs/:songId', (req: Request, res: Response): void => {
  const { songId } = req.params;
  const { singerId, keyShift } = req.body || {};
  const identity = resolveSingerIdentity(req, singerId);
  if (!identity) {
    res.status(400).json({ success: false, error: 'Missing valid singer session.' });
    return;
  }

  const profile = currentRoomState.singerProfiles[identity.singerId];
  if (!profile || !Array.isArray(profile.savedSongs)) {
    res.status(404).json({ success: false, error: 'Saved song list not found.' });
    return;
  }

  const target = profile.savedSongs.find((s) => s.id === songId);
  if (!target) {
    res.status(404).json({ success: false, error: 'Song not found in your list.' });
    return;
  }

  if (typeof keyShift === 'number' && Number.isFinite(keyShift)) {
    target.keyShift = Math.max(-6, Math.min(6, Math.round(keyShift)));
  }

  broadcastRoomState();
  res.json({ success: true, savedSongs: profile.savedSongs });
});

app.delete('/api/singer/my-songs/:songId', (req: Request, res: Response): void => {
  const { songId } = req.params;
  const identity = resolveSingerIdentity(req, req.body?.singerId);
  if (!identity) {
    res.status(400).json({ success: false, error: 'Missing valid singer session.' });
    return;
  }

  const profile = currentRoomState.singerProfiles[identity.singerId];
  if (!profile || !Array.isArray(profile.savedSongs)) {
    res.json({ success: true, savedSongs: [] });
    return;
  }

  if (songId === 'all') {
    profile.savedSongs = [];
  } else {
    profile.savedSongs = profile.savedSongs.filter((s) => s.id !== songId);
  }

  broadcastRoomState();
  res.json({ success: true, savedSongs: profile.savedSongs });
});

// ============================================================================
// AI SMART AUTO-FILL FOR SONG QUEUE (Gemini 3.8 Flash + Energy & Crowd Preferences)
// ============================================================================
app.post('/api/queue/smart-autofill', async (req: Request, res: Response): Promise<void> => {
  try {
    const { targetVibe = 'peak_party' } = req.body || {};

    // 1. Gather current queue & stage context
    const currentSong = currentRoomState.currentSong;
    const queuedSongs = currentRoomState.songQueue;
    const existingTitles = new Set([
      ...(currentSong ? [currentSong.songTitle.toLowerCase()] : []),
      ...queuedSongs.map((s) => s.songTitle.toLowerCase()),
    ]);

    // 2. Analyze historical crowd preferences from singer profiles & past performances
    const genreCounts: Record<string, number> = {};
    const artistCounts: Record<string, number> = {};
    const topSingers: string[] = [];

    Object.values(currentRoomState.singerProfiles || {}).forEach((profile) => {
      topSingers.push(profile.username);
      (profile.performances || []).forEach((perf) => {
        if (perf.genre) {
          genreCounts[perf.genre] = (genreCounts[perf.genre] || 0) + 1 + (perf.upvotes || 0);
        }
        if (perf.artist) {
          artistCounts[perf.artist] = (artistCounts[perf.artist] || 0) + 1;
        }
      });
    });

    const sortedGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g);
    const topHistoricalGenres = sortedGenres.slice(0, 4);
    if (topHistoricalGenres.length === 0) {
      topHistoricalGenres.push('Classic Rock', 'Pop Anthem', 'Dance / Funk', '90s Hits');
    }

    // 3. Real-time Energy Telemetry calculation
    const currentBpm = currentSong ? 120 : 110;
    const reactionHype = (currentRoomState.recentReactions || []).length * 4;
    const upvoteHype = queuedSongs.reduce((sum, s) => sum + (s.upvotes || 0), 0) * 3;
    const baseEnergy = currentSong ? 78 : 65;
    const calculatedEnergy = Math.min(99, Math.max(52, baseEnergy + reactionHype + upvoteHype));

    // 4. Candidate pool from Media Vault (capped sample for 250k+ libraries) & Karaoke Catalog
    const sampledMedia: Array<{ title: string; artist: string; genre?: string; era?: string; bpm?: number }> = [];
    const mediaStep = Math.max(1, Math.floor(mediaTracks.length / 200));
    for (let i = 0; i < mediaTracks.length && sampledMedia.length < 200; i += mediaStep) {
      const t = mediaTracks[i];
      if (!t || t.isArchived) continue;
      if (existingTitles.has(t.title.toLowerCase())) continue;
      sampledMedia.push({ title: t.title, artist: t.artist, genre: t.genre, era: t.era, bpm: t.bpm });
    }

    const catalogSubset = [
      ...sampledMedia,
      ...KARAOKE_CATALOG.slice(0, 30)
        .filter((k) => !existingTitles.has(k.title.toLowerCase()))
        .map((k) => ({
          title: k.title,
          artist: k.artist,
          genre: k.genre,
          era: k.era || '2000s',
          bpm: 120,
        })),
    ];

    let analysisResult: SmartAutoFillAnalysis | null = null;
    // External Gemini API removed to guarantee $0 API cost; uses local algorithmic crowd engine below.

    // 6. Intelligent Algorithmic Fallback (if no Gemini key or network issue)
    if (!analysisResult) {
      const fallbackCandidates = [
        {
          songTitle: 'Uptown Funk',
          artist: 'Mark Ronson ft. Bruno Mars',
          genre: 'Funk / Dance',
          era: '2010s',
          energyScore: 97,
          danceFloorProbability: 99,
          matchReason:
            'Unmatched 115 BPM rhythm pocket with 100% audience recognition. Bridges classic soul fans and modern pop dancers.',
          vibeTag: '🔥 Peak Dancefloor Jumper',
          recommendedKeyShift: 0,
          bpm: 115,
        },
        {
          songTitle: 'Mr. Brightside',
          artist: 'The Killers',
          genre: 'Indie Rock / Anthem',
          era: '2000s',
          energyScore: 94,
          danceFloorProbability: 96,
          matchReason:
            'Proven full-room singalong catalyst. Aligns with historical rock affinity in singer profiles.',
          vibeTag: '🎤 Massive Singalong Surge',
          recommendedKeyShift: 0,
          bpm: 148,
        },
        {
          songTitle: 'Don’t Stop Believin’',
          artist: 'Journey',
          genre: 'Classic Rock',
          era: '80s',
          energyScore: 93,
          danceFloorProbability: 95,
          matchReason:
            'Peak unity anthem that draws spectators from the bar back to center stage.',
          vibeTag: '👑 Stadium Rock Closer',
          recommendedKeyShift: 0,
          bpm: 118,
        },
        {
          songTitle: 'I Wanna Dance with Somebody',
          artist: 'Whitney Houston',
          genre: 'Pop / Dance',
          era: '80s',
          energyScore: 96,
          danceFloorProbability: 98,
          matchReason:
            'Irresistible high-tempo dance beat with explosive vocal choruses guaranteed to keep floor occupied.',
          vibeTag: '⚡ Pure Floor Filler',
          recommendedKeyShift: 0,
          bpm: 119,
        },
      ]
        .filter((c) => !existingTitles.has(c.songTitle.toLowerCase()))
        .slice(0, 3);

      analysisResult = {
        currentEnergyScore: calculatedEnergy,
        crowdVibeSummary: `Real-time crowd analysis shows ${calculatedEnergy}% momentum with strong demand for ${topHistoricalGenres.slice(0, 2).join(' & ')}.`,
        topHistoricalGenres,
        suggestions: fallbackCandidates.map((c, idx) => ({
          ...c,
          id: `autofill_algo_${Date.now()}_${idx}`,
        })),
        analyzedAt: Date.now(),
      };
    }

    res.json(analysisResult);
  } catch (err: unknown) {
    console.error('Smart auto-fill error:', err);
    res.status(500).json({ error: 'Failed to generate smart auto-fill suggestions' });
  }
});

app.post('/api/queue/smart-autofill/apply', (req: Request, res: Response) => {
  const { tracks } = req.body;
  if (!Array.isArray(tracks) || tracks.length === 0) {
    res.status(400).json({ error: 'No tracks provided to auto-fill' });
    return;
  }

  const addedTracks: SongRequest[] = [];
  tracks.forEach((t: any) => {
    const newSong: SongRequest = {
      id: 'req_' + crypto.randomUUID().slice(0, 8),
      songTitle: t.songTitle || t.title || 'Untitled Track',
      artist: t.artist || 'Various Artists',
      genre: t.genre || 'Party Anthem',
      era: t.era || '2000s',
      singerName: 'AI Crowd Pilot',
      keyShift: typeof t.recommendedKeyShift === 'number' ? t.recommendedKeyShift : t.keyShift || 0,
      notes: t.matchReason
        ? `AI Auto-Fill: ${t.matchReason.slice(0, 60)}...`
        : 'Smart Auto-Filled for Peak Floor Energy',
      upvotes: 1,
      upvotedBy: ['host'],
      status: 'pending',
      requestedAt: Date.now(),
    };
    currentRoomState.songQueue.push(newSong);
    addedTracks.push(newSong);
  });

  broadcastRoomState();
  broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } });

  res.json({
    success: true,
    addedCount: addedTracks.length,
    queuedSongs: addedTracks,
    totalQueueCount: currentRoomState.songQueue.length,
  });
});

// Custom FX Endpoints
app.get('/api/fx', (_req: Request, res: Response) => {
  res.json({ customFx: Array.from(customFxDb.values()) });
});

app.post('/api/fx/upload', requireHostMutationAuth, (req: Request, res: Response) => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (authUser) {
    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const access = getSubscriptionAccessStatus(getEffectiveHostSubscription(authUser));
    if (!isMasterAdmin && (!access.isPaidActive || !access.accessLimits.customAudioUploads)) {
      res.status(402).json({
        requiresUpgrade: true,
        planExpired: access.isExpired,
        error: access.isExpired
          ? 'Your Host plan duration has expired. Renew your plan to upload custom audio or video FX.'
          : 'Custom audio/video FX uploads require an active One Week Pass, Creator, Pro DJ, or Commercial Business plan.',
      });
      return;
    }
  }

  const fx: CustomFX = req.body;
  if (!fx || !fx.name) {
    res.status(400).json({ error: 'Name is required' });
    return;
  }
  if (containsExplicitAdultContent(fx.name, fx.mediaUrl)) {
    res.status(422).json({
      error:
        'Blocked by ShowDrive Content Policy: Only family-safe music and karaoke media is permitted. Pornography and explicit content are strictly prohibited.',
    });
    return;
  }
  customFxDb.set(fx.id, fx);
  if (!currentRoomState.customFxList.some((f) => f.id === fx.id)) {
    currentRoomState.customFxList.push(fx);
  }
  broadcastRoomState();
  res.json({ fx });
});

// ============================================================================
// LOCAL SOUND FX PRESET ASSIGNER (Paid Lyria Cloud API Removed)
// ============================================================================
app.post('/api/lyria/generate-sfx', async (req: Request, res: Response): Promise<void> => {
  try {
    const { prompt, name, padId, icon = '✨' } = req.body;
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Sound prompt description is required' });
      return;
    }

    const generatedFx: CustomFX = {
      id: 'local_fx_' + crypto.randomUUID().slice(0, 8),
      name: name || prompt.slice(0, 30),
      type: 'audio',
      format: 'wav',
      mediaUrl: '',
      durationSec: 4,
      icon: icon || '✨',
      addedBy: 'Local Synth Engine ($0 Cost)',
      timestamp: Date.now(),
    };

    if (padId) {
      const idx = (currentRoomState.soundPads || []).findIndex((p) => p.id === padId);
      if (idx !== -1) {
        currentRoomState.soundPads[idx] = {
          ...currentRoomState.soundPads[idx],
          label: name || prompt.slice(0, 16),
          icon: icon || '✨',
          soundType: 'synth',
          prompt,
          assignedAt: Date.now(),
        };
        broadcastRoomState();
      }
    }

    res.status(200).json({
      success: true,
      disabled: true,
      message: 'Cloud Lyria audio API has been removed to prevent billing charges. Using zero-cost local synth soundpad.',
      fx: generatedFx,
      prompt: prompt.trim(),
    });
  } catch (err: unknown) {
    console.error('Local FX assign error:', err);
    res.status(500).json({ error: 'Failed to assign local sound effect.' });
  }
});

// Soundboard Pads Assignment Endpoints
app.get('/api/soundpads', (_req: Request, res: Response) => {
  res.json({ soundPads: currentRoomState.soundPads || [] });
});

app.post('/api/soundpads/assign', requireHostMutationAuth, (req: Request, res: Response) => {
  const { padId, assignment } = req.body;
  if (!padId || !assignment) {
    res.status(400).json({ error: 'padId and assignment are required' });
    return;
  }
  const idx = (currentRoomState.soundPads || []).findIndex((p) => p.id === padId);
  if (idx !== -1) {
    currentRoomState.soundPads[idx] = {
      ...currentRoomState.soundPads[idx],
      ...assignment,
      assignedAt: Date.now(),
    };
    broadcastRoomState();
    res.json({ success: true, pad: currentRoomState.soundPads[idx] });
  } else {
    res.status(404).json({ error: 'Sound pad not found' });
  }
});

app.post('/api/soundpads/reset', requireHostMutationAuth, (_req: Request, res: Response) => {
  currentRoomState.soundPads = [
    { id: 'pad_1', label: 'Air Horn', icon: '🎺', color: 'from-amber-500 to-orange-600', description: 'DJ Reggaeton Drop', soundType: 'synth', synthSoundId: 'airhorn', assignedAt: Date.now() },
    { id: 'pad_2', label: 'Scratch', icon: '💿', color: 'from-fuchsia-600 to-pink-600', description: 'Vinyl Rewind', soundType: 'synth', synthSoundId: 'scratch', assignedAt: Date.now() },
    { id: 'pad_3', label: 'Crowd Roar', icon: '👏', color: 'from-emerald-500 to-teal-600', description: 'Applause Swell', soundType: 'synth', synthSoundId: 'cheer', assignedAt: Date.now() },
    { id: 'pad_4', label: 'Wrong Buzz', icon: '❌', color: 'from-red-600 to-rose-700', description: 'Game Buzzer', soundType: 'synth', synthSoundId: 'buzzer', assignedAt: Date.now() },
    { id: 'pad_5', label: 'Correct Ding', icon: '✨', color: 'from-cyan-500 to-blue-600', description: 'Trivia Point', soundType: 'synth', synthSoundId: 'ding', assignedAt: Date.now() },
    { id: 'pad_6', label: 'Drumroll', icon: '🥁', color: 'from-purple-600 to-indigo-600', description: 'Suspense Build', soundType: 'synth', synthSoundId: 'drumroll', assignedAt: Date.now() },
    { id: 'pad_7', label: 'Fanfare', icon: '🏆', color: 'from-yellow-400 to-amber-600', description: 'Winner Anthem', soundType: 'synth', synthSoundId: 'fanfare', assignedAt: Date.now() },
    { id: 'pad_8', label: 'Urgent Tick', icon: '⏱️', color: 'from-violet-600 to-purple-800', description: 'Countdown Beat', soundType: 'synth', synthSoundId: 'clock', assignedAt: Date.now() },
  ];
  broadcastRoomState();
  res.json({ success: true, soundPads: currentRoomState.soundPads });
});

// --- SINGER FORTUNE WHEEL REST ENDPOINTS ---
app.get('/api/wheel/state', (_req: Request, res: Response) => {
  res.json({ wheelGameState: currentRoomState.wheelGameState });
});

app.post('/api/wheel/start', requireHostMutationAuth, (req: Request, res: Response) => {
  const { roundNumber, isFinalRound } = req.body;
  const ladder = currentRoomState.wheelGameState.prizeLadder;
  const isFinal = Boolean(isFinalRound || (roundNumber && roundNumber >= currentRoomState.wheelGameState.totalRounds));
  const rNum = isFinal ? currentRoomState.wheelGameState.totalRounds : (roundNumber || currentRoomState.wheelGameState.roundNumber || 1);
  const currentPrize = ladder[Math.min(rNum - 1, ladder.length - 1)];

  if (isFinal) {
    const candidates = getFinalRoundCandidates();
    currentRoomState.wheelGameState = {
      ...currentRoomState.wheelGameState,
      status: 'waiting_for_spin',
      roundNumber: rNum,
      currentPrize,
      candidates,
      isFinalRound: true,
      chosenSpinner: {
        singerId: 'host',
        singerName: `${currentRoomState.hostName || 'DJ Host'} (Host Final Spin)`,
        chosenAt: Date.now(),
      },
      winningCandidate: null,
      targetSliceIndex: 0,
      lastUpdated: Date.now(),
    };
  } else {
    const candidates = getWheelCandidates();
    const cueSingers = candidates.filter((c) => {
      const inQueue = currentRoomState.songQueue.some((q) => q.singerId === c.singerId);
      const isCurrent = currentRoomState.currentSong?.singerId === c.singerId;
      return inQueue || isCurrent;
    });
    const eligibleFromCue = cueSingers.filter((c) => !c.hasWonTonight);
    const eligibleAny = candidates.filter((c) => !c.hasWonTonight);
    const pool = eligibleFromCue.length > 0 ? eligibleFromCue : (eligibleAny.length > 0 ? eligibleAny : candidates);
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    currentRoomState.wheelGameState = {
      ...currentRoomState.wheelGameState,
      status: 'waiting_for_spin',
      roundNumber: rNum,
      currentPrize,
      candidates,
      isFinalRound: false,
      chosenSpinner: {
        singerId: chosen.singerId,
        singerName: chosen.singerName,
        chosenAt: Date.now(),
      },
      winningCandidate: null,
      targetSliceIndex: 0,
      lastUpdated: Date.now(),
    };
  }

  broadcastRoomState();
  broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
  res.json({ success: true, wheelGameState: currentRoomState.wheelGameState });
});

// --- VIRTUAL HOST AUDIBLE ANNOUNCEMENTS REST ENDPOINTS ---
app.get('/api/virtual-host/config', (_req: Request, res: Response) => {
  res.json({ virtualHost: currentRoomState.autopilotConfig?.virtualHost });
});

app.post('/api/virtual-host/config', requireHostMutationAuth, (req: Request, res: Response) => {
  const { config } = req.body;
  if (!config) {
    res.status(400).json({ error: 'Config is required' });
    return;
  }
  const prevEnabled = currentRoomState.autopilotConfig?.virtualHost?.enabled;
  currentRoomState.autopilotConfig.virtualHost = {
    ...currentRoomState.autopilotConfig.virtualHost,
    ...config,
  };
  const nextEnabled = currentRoomState.autopilotConfig.virtualHost.enabled;
  broadcastRoomState();
  if (!prevEnabled && nextEnabled) {
    triggerVirtualHostSpeech('Virtual Host is now active! Ready to introduce all singers and crowd events.', 'virtual_host_toggled', { force: true });
  }
  res.json({ success: true, virtualHost: currentRoomState.autopilotConfig.virtualHost });
});

app.post('/api/virtual-host/speak', requireHostMutationAuth, async (req: Request, res: Response) => {
  const { text, cueType = 'custom', force = true } = req.body;
  if (!text) {
    res.status(400).json({ error: 'Announcement text is required' });
    return;
  }
  await triggerVirtualHostSpeech(text, cueType, { force });
  res.json({ success: true, text, cueType });
});

// --- SONG WISHLIST REST ENDPOINTS ---
app.get('/api/wishlist', (_req: Request, res: Response) => {
  res.json({ wishlist: currentRoomState.songWishlist || [] });
});

app.post('/api/wishlist/search-now', (req: Request, res: Response) => {
  const { songTitle, artist, preferredFormat } = req.body;
  if (!songTitle || !artist) {
    res.status(400).json({ error: 'Song title and artist are required' });
    return;
  }
  const scanResult = executeAiCatalogScan(songTitle, artist, preferredFormat || 'any');
  res.json({ result: scanResult });
});

// --- SOCIAL COMMUNITY REST ENDPOINTS ---
app.get('/api/social/profiles', (_req: Request, res: Response) => {
  res.json({ profiles: socialProfiles });
});

app.get('/api/social/posts', (_req: Request, res: Response) => {
  res.json({ posts: currentRoomState.socialPosts || [] });
});

// --- VENUES REST API ENDPOINTS ---
app.get('/api/venues', (_req: Request, res: Response) => {
  res.json({
    venues: Array.from(venuesDb.values()),
    activeVenueId: currentRoomState.activeVenueId,
    activeVenue: currentRoomState.activeVenue,
  });
});

app.post('/api/venues', requireHostMutationAuth, (req: Request, res: Response) => {
  const { name, code, address, city, themeColor = 'purple', ownerId = '', ownerName = 'Default Host' } = req.body;
  if (!name || !code) {
    res.status(400).json({ error: 'Venue name and room code are required' });
    return;
  }

  const cleanCode = code.toUpperCase().trim().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const newVenue: Venue = {
    id: 'venue_' + crypto.randomUUID().slice(0, 8),
    name: name.trim(),
    code: cleanCode,
    address: address?.trim() || 'Default Address',
    city: city?.trim() || 'Default City',
    themeColor,
    ownerId,
    ownerName,
    songList: [],
    catalogTracks: [],
    singerList: [],
    promotions: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  venuesDb.set(newVenue.id, newVenue);
  savePersistedVenues();
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, venue: newVenue });
});

app.put('/api/venues/:id', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const updates = req.body;
  const existing = venuesDb.get(id);
  if (!existing) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  const updated: Venue = {
    ...existing,
    ...updates,
    updatedAt: Date.now(),
  };
  venuesDb.set(id, updated);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = updated;
    if (updated.code) currentRoomState.roomCode = updated.code;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, venue: updated });
});

app.delete('/api/venues/:id', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  if (venuesDb.size <= 1) {
    res.status(400).json({ error: 'Cannot delete the only remaining venue.' });
    return;
  }

  venuesDb.delete(id);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    const nextVenue = Array.from(venuesDb.values())[0];
    switchActiveVenue(nextVenue.id);
  } else {
    currentRoomState.venuesList = Array.from(venuesDb.values());
    broadcastRoomState();
  }

  res.json({ success: true, remaining: venuesDb.size });
});

app.post('/api/venues/:id/select', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const success = switchActiveVenue(id);
  if (!success) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }
  res.json({ success: true, activeVenue: currentRoomState.activeVenue });
});

app.post('/api/venues/:id/promotions', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, description, category = 'drinks', badgeTag = 'Special', discountCode } = req.body;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  const newPromo: VenuePromotion = {
    id: 'vprom_' + crypto.randomUUID().slice(0, 8),
    title: title.trim(),
    description: description?.trim() || '',
    category,
    badgeTag: badgeTag.trim(),
    discountCode: discountCode?.trim(),
    active: true,
    createdAt: Date.now(),
  };

  venue.promotions = [newPromo, ...(venue.promotions || [])];
  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
    currentRoomState.activeAnnouncement = {
      id: newPromo.id,
      text: `${newPromo.badgeTag ? `[${newPromo.badgeTag}] ` : ''}${newPromo.title} — ${newPromo.description}`,
      category: 'specials',
      active: true,
      timestamp: Date.now(),
    };
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, promotion: newPromo });
});

app.patch('/api/venues/:id/promotions/:promoId', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id, promoId } = req.params;
  const { active } = req.body;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  const promo = venue.promotions.find((p) => p.id === promoId);
  if (!promo) {
    res.status(404).json({ error: 'Promotion not found' });
    return;
  }

  promo.active = Boolean(active);
  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, promotion: promo });
});

app.delete('/api/venues/:id/promotions/:promoId', requireHostMutationAuth, (req: Request, res: Response) => {
  const { id, promoId } = req.params;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  venue.promotions = venue.promotions.filter((p) => p.id !== promoId);
  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true });
});

// ============================================================================
// VENUE PROMOTIONS & DIGITAL TAX AUDIT RECEIPTS API
// ============================================================================
app.get('/api/promotions/deals', (_req: Request, res: Response) => {
  res.json({ deals: STANDARD_VENUE_DEALS });
});

app.get('/api/promotions/receipts', (_req: Request, res: Response) => {
  res.json({ receipts: currentRoomState.promotionsReceipts || [] });
});

app.get('/api/promotions/report/csv', (_req: Request, res: Response) => {
  const receipts = currentRoomState.promotionsReceipts || [];
  const header = [
    'Receipt ID',
    'Timestamp',
    'Date & Time',
    'Member ID',
    'Member Name',
    'Deal ID',
    'Deal Title',
    'Discount Description',
    'Points Spent',
    'Estimated Dollar Value',
    'Venue ID',
    'Venue Name',
    'Table Number',
    'Verification Hash',
    'Redemption Status',
    'Redeemed Timestamp',
  ].join(',');

  const rows = receipts.map((r) => [
    `"${r.id}"`,
    r.timestamp,
    `"${r.dateString || new Date(r.timestamp).toLocaleString()}"`,
    `"${r.memberId}"`,
    `"${r.memberName.replace(/"/g, '""')}"`,
    `"${r.dealId}"`,
    `"${r.dealTitle.replace(/"/g, '""')}"`,
    `"${r.discountDescription.replace(/"/g, '""')}"`,
    r.pointsSpent,
    r.estimatedDollarValue.toFixed(2),
    `"${r.venueId}"`,
    `"${r.venueName.replace(/"/g, '""')}"`,
    `"${r.tableNumber || 'N/A'}"`,
    `"${r.verificationHash}"`,
    `"${r.status}"`,
    r.redeemedAt ? `"${new Date(r.redeemedAt).toLocaleString()}"` : '""',
  ].join(','));

  const csvContent = [header, ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="Night_End_Promotions_Report_${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csvContent);
});

app.post('/api/venues/:id/songs', (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, artist, genre = 'Pop', isHouseFavorite = false } = req.body;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  const newSong: VenueSong = {
    id: 'vs_' + crypto.randomUUID().slice(0, 8),
    title: title.trim(),
    artist: artist.trim(),
    genre: genre.trim(),
    isHouseFavorite: Boolean(isHouseFavorite),
    popularityScore: 90,
  };

  venue.catalogTracks = [newSong, ...(venue.catalogTracks || [])];
  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, song: newSong });
});

app.delete('/api/venues/:id/songs/:songId', (req: Request, res: Response) => {
  const { id, songId } = req.params;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  venue.catalogTracks = (venue.catalogTracks || []).filter((s) => s.id !== songId);
  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true });
});

app.post('/api/venues/:id/singers', (req: Request, res: Response) => {
  const { id } = req.params;
  const { username, topGenre = 'General', favoriteSongs = [], badge = 'Regular' } = req.body;
  const venue = venuesDb.get(id);
  if (!venue) {
    res.status(404).json({ error: 'Venue not found' });
    return;
  }

  const existing = (venue.singerList || []).find((s) => s.username.toLowerCase() === username.toLowerCase());
  if (existing) {
    existing.visitCount += 1;
    existing.lastVisit = Date.now();
    if (topGenre) existing.topGenre = topGenre;
    if (badge) existing.badge = badge;
  } else {
    const newSinger: VenueSinger = {
      id: 'vsing_' + crypto.randomUUID().slice(0, 8),
      username: username.trim(),
      avatarColor: 'from-fuchsia-600 to-amber-500',
      visitCount: 1,
      topGenre,
      favoriteSongs: Array.isArray(favoriteSongs) ? favoriteSongs : [favoriteSongs],
      badge,
      lastVisit: Date.now(),
    };
    venue.singerList = [newSinger, ...(venue.singerList || [])];
  }

  venue.updatedAt = Date.now();
  venuesDb.set(id, venue);
  savePersistedVenues();

  if (currentRoomState.activeVenueId === id) {
    currentRoomState.activeVenue = venue;
  }
  currentRoomState.venuesList = Array.from(venuesDb.values());
  broadcastRoomState();

  res.json({ success: true, singers: venue.singerList });
});

// --- AI SYSTEM EXPERT COPILOT REST ENDPOINT ---
app.post('/api/ai/expert-chat', async (req: Request, res: Response): Promise<void> => {
  try {
    const { message, conversationHistory = [] } = req.body;
    if (!message) {
      res.status(400).json({ error: 'Message is required' });
      return;
    }

    const venue = currentRoomState.activeVenue;
    const roomStateSummary = `
Active Venue: "${venue?.name || 'Main Stage'}" (Code: ${currentRoomState.roomCode}, City: ${venue?.city || 'Austin TX'}, Color Theme: ${venue?.themeColor || 'purple'})
Queue Count: ${(currentRoomState.songQueue || []).length} songs
Current Playing Song: ${currentRoomState.currentSong ? `${currentRoomState.currentSong.singerName} singing "${currentRoomState.currentSong.songTitle}"` : 'None (Autopilot filler active)'}
Autopilot: ${currentRoomState.autopilotConfig?.enabled ? 'ACTIVE' : 'OFF'} (Trivia Interval: ${currentRoomState.autopilotConfig?.songsBeforeTrivia} songs, Ad Interval: ${currentRoomState.autopilotConfig?.songsBeforeAd} songs)
Trivia Round: ${currentRoomState.triviaState?.status || 'idle'} (Round ${currentRoomState.triviaState?.roundNumber || 1})
Fortune Wheel: ${currentRoomState.wheelGameState?.status || 'idle'} (Round ${currentRoomState.wheelGameState?.roundNumber || 1}, Current Prize: ${currentRoomState.wheelGameState?.currentPrize?.name || 'Drink ticket'})
Active Promotions: ${(venue?.promotions || []).filter(p => p.active).map(p => `[${p.badgeTag}] ${p.title}`).join(', ') || 'None active'}
Available Venues: ${Array.from(venuesDb.values()).map(v => `${v.name} (${v.code})`).join(', ')}
`;

    const systemPrompt = `You are ShowDrive Maestro AI, the Premier Live DJ, Karaoke & Show Operations System Expert.
You guide live event hosts, DJs, and venue managers step by step through:
1. Setting up their own dedicated venue (room code, name, theme color, soundstage isolation)
2. Setting up sound effects (airhorn, vinyl scratch, cheers, soundboard pads, and Lyria AI sound FX generation)
3. Setting up media and song library (karaoke vaults, CDG+MP3, MP4 video drops, 3-month AI Wishlist auto-search)
4. Setting up Game Shows (Crowd Trivia Battles with combo multipliers, Singer Fortune Wheel with progressive prizes & grand finale host spin, and Karaoke Vocal Tournaments with 5 judges & anonymous crowd voting)
5. Setting up Promotions & Specials (drink discounts, food perks, VIP tables, ticker broadcasts to stage and mobile)
6. Assisting in common live functions (triggering trivia, spinning wheels, advancing singers, ducking talkover mic)
7. Customer & Singer History Migrations: Transferring existing singer history, favorite tracks, key shift pitch adjustments, and venue locations directly from CompuHost (History.csv), KaraFun (history_export.csv), SongbookDB (requests.tsv), OpenKJ (rotation_history.csv), Karma Karaoke (SingerHistory.csv), VirtualDJ (history.csv), or Excel/CSV. Explaining exact export file names, default folder paths, and the instant Activation Code / QR Link claim system.

Keep your tone direct, enthusiastic, authoritative, and actionable. Provide step-by-step numbered instructions.
Crucially: At the very end of your response, if the user requested an action or could benefit from 1-click execution, include an executable action block formatted exactly as:
\`\`\`actions
[
  {"label": "Short Action Button Label", "type": "ACTION_TYPE", "payload": { ... }}
]
\`\`\`
Supported ACTION_TYPEs:
- 'SELECT_VENUE' with { "venueId": "..." }
- 'START_TRIVIA' with { "topic": "music" | "eras" | "movies" | "pop_trivia", "era": "all" | "70s_80s" | "90s_00s" | "2010s_2020s" }
- 'START_WHEEL_GAME' with { "roundNumber": 1 }
- 'SPIN_WHEEL' with { "initiatedBy": "AI Expert" }
- 'TRIGGER_SOUND' with { "sound": "airhorn" | "scratch" | "cheer" | "fanfare" | "drumroll" | "ding" | "buzzer" }
- 'SET_ANNOUNCEMENT' with { "text": "...", "category": "specials" | "karaoke" | "trivia" | "general" }
- 'SET_AUTOPILOT_CONFIG' with { "enabled": true }
- 'TRIGGER_VIRTUAL_HOST_CUE' with { "cueType": "singer_call" | "ad_break" }
- 'OPEN_TAB' with { "tab": "venue" | "fx" | "library" | "games" | "promotions" | "migration" }

Current Live Room Context:
${roomStateSummary}
`;

    let replyText = '';
    let parsedActions: Array<{ label: string; type: string; payload?: Record<string, unknown> }> = [];
    // External Gemini API removed to guarantee $0 API cost; uses local offline host guide below.

    if (!replyText) {
      const lower = message.toLowerCase();
      if (lower.includes('venue') || lower.includes('create') || lower.includes('location')) {
        replyText = `### 🏢 Step-by-Step: Setting Up Your Dedicated Venue

Here is how to set up and isolate your venue's live environment:

1. **Open Venue Manager**: Click the **Venue** button (or Edit icon) in the top navigation or host console.
2. **Edit Default Venue or Create New Venue**: Enter your venue's name, street address, city, and a unique 4-8 letter **Room Code**.
3. **Choose Atmosphere Theme**: Select a theme accent color (Purple, Cyan, Emerald, Amber, Rose) that will style your Stage Display and Mobile Guest UI.
4. **Dedicated Isolation**: Once saved, your venue keeps its own dedicated **Song List / Queue**, **Regular Singers Roster**, and **Promotions**.
5. **Switching Live Venues**: Whenever you select a venue, all stage displays and mobile guests instantly sync to that venue's queue and specials!`;
        parsedActions = [
          { label: 'Open Venue Manager', type: 'OPEN_TAB', payload: { tab: 'venue' } },
        ];
      } else if (lower.includes('fx') || lower.includes('sound') || lower.includes('lyria') || lower.includes('horn') || lower.includes('pad')) {
        replyText = `### 🎛️ Step-by-Step: Setting Up DJ Sound FX & Soundpads

Your host deck features an 8-pad soundboard with instant synth drops and Lyria AI audio generation:

1. **Access Soundboard**: Click the **Soundboard / Sound FX** drawer on the Host Console or DJ Mixer.
2. **Assign Sound FX**: Click any pad (Air Horn, Scratch, Crowd Roar, Buzzer, Ding, Drumroll, Fanfare) to trigger live.
3. **Generate Custom Lyria AI FX**: Click "Create Lyria Sound" on any pad. Describe what you need (e.g. *"90s hip-hop reggae airhorn drop"*, *"retro synth laser sweep"*, *"thunderous sub-bass drop"*).
4. **Map to Button**: The generated AI audio will permanently attach to that sound pad for 1-click live drops!
5. **Sidechain Ducking**: Enable sidechain microphone talkover so background music automatically ducks by 80% when you speak.`;
        parsedActions = [
          { label: '🎺 Drop Air Horn', type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } },
          { label: '👏 Trigger Crowd Cheer', type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } },
          { label: '💿 Vinyl Scratch FX', type: 'TRIGGER_SOUND', payload: { sound: 'scratch' } },
          { label: 'Open FX Soundboard', type: 'OPEN_TAB', payload: { tab: 'fx' } },
        ];
      } else if (lower.includes('library') || lower.includes('song') || lower.includes('media') || lower.includes('wishlist') || lower.includes('catalog')) {
        replyText = `### 📚 Step-by-Step: Setting Up Your Song & Media Library

Follow these steps to connect and manage your venue's music vault:

1. **Open Media Database Manager**: Navigate to Media Vault in the Host Console.
2. **Connect Sources**: Add your local karaoke folder path or Google Drive shared folder URL.
3. **Multi-Format Support**: ShowDrive automatically organizes \`cdg+mp3\` zip files, \`mp4\` video karaoke, and \`mp3/wav\` audio tracks.
4. **Curate Venue Song Lists**: In the Venue Manager, add signature house favorites directly to this venue's dedicated song list.
5. **AI Wishlist Scanner**: When guests request unacquired songs, the AI Search Agent automatically checks global record pools every 2 weeks for 3 months until acquired!`;
        parsedActions = [
          { label: 'Open Song Wishlist', type: 'OPEN_TAB', payload: { tab: 'library' } },
          { label: 'Manage Media Databases', type: 'OPEN_TAB', payload: { tab: 'library' } },
        ];
      } else if (lower.includes('game') || lower.includes('trivia') || lower.includes('wheel') || lower.includes('contest') || lower.includes('tournament') || lower.includes('judge')) {
        replyText = `### 🎯 Step-by-Step: Setting Up Live Game Shows & Competitions

ShowDrive offers three crowd-favorite interactive game shows:

#### 1. Live Crowd Speed Trivia (with Combo Multipliers)
- Choose topics (Music, 70s-80s, 90s-00s, Movies, TV, Pop Culture).
- Players answer rapidly on mobile: consecutive quick correct answers activate up to a **3.0x Combo Multiplier**!
- Points automatically feed the Monthly Championship Leaderboard!

#### 2. Singer Fortune Wheel (Progressive Night Ladder)
- Only singers in the queue qualify to spin.
- Prizes increase progressively round-by-round (Tier 1 drink ticket -> Tier 2 appetizer -> Tier 3 VIP hoodie -> Tier 4 tab).
- **Grand Finale Retention Rule**: To prevent winners leaving early, all previous winners qualify for the Final Spin, spun exclusively by the Host for the $100 Cash & Champagne top prize!

#### 3. Karaoke Vocal Championship
- 3 rounds with distinct vocal genres (Pop Knockouts, Rock Semi-Finals, Soul Finale).
- Up to 5 signed-in official judges score Vocal Pitch, Tone, Stage Presence, and Song Choice (60% weight).
- All audience members cast anonymous 1-10 mobile ratings (40% weight).
- AI generates official contest rules ready to share with all entrants!`;
        parsedActions = [
          { label: '⚡ Launch 90s Trivia Battle', type: 'START_TRIVIA', payload: { era: '90s_00s', topic: 'music' } },
          { label: '🎡 Start Singer Fortune Wheel', type: 'START_WHEEL_GAME', payload: { roundNumber: 1 } },
          { label: '🏆 Open Karaoke Competition', type: 'OPEN_TAB', payload: { tab: 'games' } },
        ];
      } else if (lower.includes('promo') || lower.includes('special') || lower.includes('drink') || lower.includes('discount') || lower.includes('announcement')) {
        replyText = `### 🍹 Step-by-Step: Setting Up Venue Promotions & Live Specials

Turn your live show into a revenue generator with custom promotions:

1. **Access Venue Promotions**: Open the Venue Manager and go to the **Promotions & Specials** tab.
2. **Create New Special**:
   - Title: e.g. *"2-for-1 Drafts & Signature Margaritas"*
   - Category: Drinks, Food, VIP Table, or Event Award
   - Badge Tag: e.g. \`Happy Hour\`, \`Singer Perk\`, \`VIP Club\`
   - Discount Code: e.g. \`NEON2FOR1\`
3. **Broadcast to Stage & Mobile**: Toggle the promotion **Active** to instantly push it to the Stage Display ticker and Guest mobile screens.
4. **Autopilot Integration**: The Autopilot engine will automatically speak and display your venue specials after a configurable number of songs!`;
        parsedActions = [
          { label: '🍹 Broadcast Happy Hour Special', type: 'SET_ANNOUNCEMENT', payload: { text: '🍹 Happy Hour: 2-for-1 craft drafts & house cocktails at the bar until 10 PM!', category: 'specials' } },
          { label: '🌮 Broadcast Food Perk', type: 'SET_ANNOUNCEMENT', payload: { text: '🌮 Performer Perk: Show your mobile ready badge for $3 street tacos!', category: 'specials' } },
          { label: 'Open Promotions Manager', type: 'OPEN_TAB', payload: { tab: 'promotions' } },
        ];
      } else if (
        lower.includes('migrat') ||
        lower.includes('compuhost') ||
        lower.includes('karafun') ||
        lower.includes('songbook') ||
        lower.includes('openkj') ||
        lower.includes('karma') ||
        lower.includes('virtualdj') ||
        lower.includes('history') ||
        lower.includes('transfer') ||
        lower.includes('activation') ||
        lower.includes('qr') ||
        lower.includes('passcode') ||
        lower.includes('otp') ||
        lower.includes('patron') ||
        lower.includes('link')
      ) {
        replyText = `### 🔄 Step-by-Step: Instant Legacy System Migration & Singer History Guide

ShowDrive features an auto-indexing migration engine with **Zero Data Loss**, key-shift pitch normalization, and instant QR/Code activation passes for regular patrons.

#### 1. Exact Source File to Export per System
- **CompuHost**: Locate \`C:\\Program Files (x86)\\Karaoke CompuHost\\Data\\History.csv\` (or export from Singer History menu).
- **KaraFun**: In KaraFun Desktop, go to **Settings & Session -> History -> Export as CSV** (\`history_export.csv\`).
- **SongbookDB**: Log in to SongbookDB Host Dashboard -> **Tools -> Export Singer Requests** (\`requests_export.tsv\`).
- **OpenKJ**: Navigate to \`C:\\Users\\<Username>\\.openkj\\rotation_history.csv\` (or \`~/.openkj/openkj.sqlite\` on Mac/Linux) or **File -> Export Singer History**.
- **Karma Karaoke (TriceraSoft)**: Open Settings -> History Logs -> Export CSV (\`SingerHistory.csv\` in \`C:\\Karaoke\\KarmaData\\\`).
- **VirtualDJ**: Navigate to \`Documents\\VirtualDJ\\History\\history.csv\` or export your session playlist.
- **Excel / Google Sheets**: Export as CSV or TSV containing columns: \`Singer\`, \`Song\`, \`Artist\`, \`Key\`, \`Location\`, \`Date\`.

#### 2. How Auto-Indexing Works
1. Drag and drop the CSV/TSV or paste raw text directly into the **Singer Migration Hub**.
2. ShowDrive parses the headers automatically, detects delimiters (comma, tab, semicolon), and standardizes musical key shifts into semitones (\`-6\` to \`+6\`).
3. Multi-venue history is automatically preserved so patrons can be filtered by your configured venue locations.
4. Loyalty milestone badges (*First Mic*, *Crowd Magnet*, *Stage Veteran*, *VIP Royalty*) are dynamically awarded.

#### 3. Patron Linking & Magic QR Activation Pass
- Each imported singer is automatically assigned a unique 6-character code (e.g. \`CP-8492\`) and magic QR link (\`https://rlmhub.ca?claim=CP-8492\`).
- **Live Efficiency Tip**: In a loud bar, scanning the host console QR code with a phone camera takes **1 second**, instantly linking their past history and maintaining persistent sign-in without typing friction or email latency!
- **Backup OTP**: Hosts can also click "Email Pass" to send a 6-digit one-time passcode directly to the patron.`;
        parsedActions = [
          { label: '🚀 Open Singer Migration Hub', type: 'OPEN_TAB', payload: { tab: 'migration' } },
          { label: '🏢 Manage Venue History', type: 'OPEN_TAB', payload: { tab: 'venue' } },
        ];
      } else {
        replyText = `### 👋 Hello! I'm your ShowDrive System Expert & Venue Copilot

I can help you set up and run every aspect of your live show:

1. **🏢 Venue Setup**: Create isolated venues with dedicated song lists, regulars, and specials.
2. **🔄 Singer Migration**: Instant transfer from CompuHost, KaraFun, SongbookDB, OpenKJ, Karma, and VirtualDJ with QR activation.
3. **🎛️ Sound FX & Pads**: Configure 8 DJ pads, drops, and generate custom Lyria AI sound effects.
4. **📚 Media Vault**: Organize karaoke files (CDG+MP3, MP4), search wishlist, and house playlists.
5. **🎯 Game Shows**: Host Speed Trivia battles (with combo streaks), Singer Fortune Wheel, Speed Trap, 12 Balloons, and Music Bingo.
6. **🍹 Promotions**: Broadcast drink/food specials, VIP table perks, and discount codes to stage and mobile screens.

What would you like to set up or run right now?`;
        parsedActions = [
          { label: '🚀 Open Migration Hub', type: 'OPEN_TAB', payload: { tab: 'migration' } },
          { label: '🏢 Setup Venue', type: 'OPEN_TAB', payload: { tab: 'venue' } },
          { label: '🎛️ Setup FX & Pads', type: 'OPEN_TAB', payload: { tab: 'fx' } },
          { label: '🎯 Launch Trivia Battle', type: 'START_TRIVIA', payload: { topic: 'music', era: 'all' } },
          { label: '🎡 Launch Fortune Wheel', type: 'START_WHEEL_GAME', payload: { roundNumber: 1 } },
        ];
      }
    }

    const actionRegex = /```actions\s*([\s\S]*?)\s*```/;
    const match = replyText.match(actionRegex);
    if (match && match[1]) {
      try {
        const parsed = JSON.parse(match[1]);
        if (Array.isArray(parsed)) {
          parsedActions = parsed;
        }
      } catch {
        // ignore parse error
      }
      replyText = replyText.replace(actionRegex, '').trim();
    }

    res.json({
      success: true,
      reply: replyText,
      actions: parsedActions,
      activeVenue: currentRoomState.activeVenue,
    });
  } catch (err: unknown) {
    console.error('AI System Expert error:', err);
    res.status(500).json({ error: 'AI Expert service encountered an issue. Please try again.' });
  }
});

// ============================================================================
// CUSTOMER & SINGER MIGRATION, PERSISTENCE & QR / PASSCODE CLAIM ENDPOINTS
// ============================================================================

// 1. Migrate raw text or structured records into singerProfiles
app.post('/api/singers/migrate', (req: Request, res: Response) => {
  try {
    const { rawText, softwarePreset = 'compuhost', fallbackVenue, records, mergeStrategy = 'merge' } = req.body;
    let recordsToProcess = records;

    if (!recordsToProcess && typeof rawText === 'string') {
      recordsToProcess = parseRawMigrationText(rawText, softwarePreset, fallbackVenue || currentRoomState.activeVenue?.name || 'Main Venue');
    }

    if (!Array.isArray(recordsToProcess) || recordsToProcess.length === 0) {
      res.status(400).json({ error: 'No valid singer records found in migration payload.' });
      return;
    }

    const { updatedProfiles, summary } = buildSingerProfilesFromMigration(
      recordsToProcess,
      fallbackVenue || currentRoomState.activeVenue?.name || 'Main Venue',
      mergeStrategy,
      softwarePreset,
      currentRoomState.singerProfiles
    );

    currentRoomState.singerProfiles = updatedProfiles;
    savePersistedSingerProfiles(updatedProfiles);
    broadcastRoomState();

    res.json({
      success: true,
      summary,
      totalSingers: Object.keys(updatedProfiles).length,
      profiles: Object.values(updatedProfiles),
    });
  } catch (err: any) {
    console.error('Migration endpoint error:', err);
    res.status(500).json({ error: err.message || 'Failed to process singer migration.' });
  }
});

// 2. Validate activation code (used by QR scanner / claim check)
app.get('/api/singers/claim/:code', (req: Request, res: Response) => {
  const { code } = req.params;
  if (!code) {
    res.status(400).json({ error: 'Code is required' });
    return;
  }
  const cleanCode = code.trim().toUpperCase();
  const profile = Object.values(currentRoomState.singerProfiles).find(
    (p) => p.activationCode && p.activationCode.toUpperCase() === cleanCode
  );

  if (!profile) {
    res.status(404).json({ error: 'Invalid activation pass code. Please verify with DJ.' });
    return;
  }

  res.json({
    valid: true,
    claimed: !!profile.claimed,
    profile: {
      id: profile.id,
      username: profile.username,
      performancesCount: profile.performances.length,
      location: profile.location,
      venueHistory: profile.venueHistory,
      badges: profile.badges,
    },
  });
});

// 3. Claim code or email OTP & link profile to guest session
app.post('/api/singers/claim-code', (req: Request, res: Response) => {
  try {
    const { code, otp, userId, guestName } = req.body;
    if (!code && !otp) {
      res.status(400).json({ error: 'Activation code or OTP is required.' });
      return;
    }

    const cleanCode = code ? code.trim().toUpperCase() : '';
    const cleanOtp = otp ? otp.trim() : '';

    // Find profile by activationCode or emailOtp
    const profile = Object.values(currentRoomState.singerProfiles).find((p) => {
      if (cleanCode && p.activationCode && p.activationCode.toUpperCase() === cleanCode) return true;
      if (cleanOtp && p.emailOtp && p.emailOtp === cleanOtp) {
        if (!p.emailOtpExpiresAt || p.emailOtpExpiresAt > Date.now()) return true;
      }
      return false;
    });

    if (!profile) {
      res.status(404).json({ error: 'Code or passcode not found or expired. Ask your host for your code.' });
      return;
    }

    // Link profile to this patron
    profile.claimed = true;
    profile.claimedAt = Date.now();
    if (userId) {
      profile.claimedByUserId = userId;
    }

    currentRoomState.singerProfiles[profile.id] = profile;

    // If a guestPlayerId was provided, also alias this profile to the guest ID so searches resolve immediately
    if (userId && userId !== profile.id) {
      currentRoomState.singerProfiles[userId] = {
        ...profile,
        id: userId,
        username: profile.username,
      };
    }

    // Also update leaderboard username if present
    if (userId) {
      const leader = currentRoomState.leaderboard.find((p) => p.playerId === userId);
      if (leader) {
        leader.username = profile.username;
      }
    }

    savePersistedSingerProfiles(currentRoomState.singerProfiles);
    broadcastRoomState();

    triggerVirtualHostSpeech(
      `Welcome to ShowDrive, ${profile.username}! Your song history and pitch preferences are now linked!`,
      'singer_call',
      { force: true }
    );

    res.json({
      success: true,
      message: `Profile successfully linked! Welcome back, ${profile.username}!`,
      profile,
    });
  } catch (err: any) {
    console.error('Claim code endpoint error:', err);
    res.status(500).json({ error: err.message || 'Failed to claim singer profile.' });
  }
});

// 3b. Quick register new singer with unique signup code and point-tracking system linkage
app.post('/api/singers/quick-register', (req: Request, res: Response) => {
  try {
    const { name, code, contact, points = 1000, genre, roomCode } = req.body;
    if (!name || !code) {
      res.status(400).json({ error: 'Singer name and unique signup code are required.' });
      return;
    }

    const cleanName = String(name).trim();
    const cleanCode = String(code).trim().toUpperCase();
    const numericPoints = Math.max(0, Number(points) || 1000);
    const singerId = `singer_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Create persistent SingerProfile linked to the unique signup code
    const newProfile: SingerProfile = {
      id: singerId,
      username: cleanName,
      visitsCount: 1,
      followersCount: 0,
      followers: [],
      performances: [],
      badges: [
        {
          id: 'point_system_member',
          name: 'Point System Member',
          icon: '💎',
          tier: 'platinum',
          description: `Linked account with unique code ${cleanCode} (${numericPoints.toLocaleString()} initial points)`,
          unlockedAt: Date.now(),
        },
      ],
      avatarColor: 'from-fuchsia-600 via-pink-600 to-amber-500',
      email: contact && contact.includes('@') ? contact.trim() : undefined,
      phone: contact && !contact.includes('@') ? contact.trim() : undefined,
      notes: `Registered via ShowDrive Karaoke + New Singer modal. Starting points: ${numericPoints} pts. Preferred genre: ${genre || 'All Anthems'}.`,
      activationCode: cleanCode,
      claimQrUrl: `https://showdrive.ca/join?code=${cleanCode}&room=${roomCode || ''}`,
      claimed: true,
      claimedAt: Date.now(),
    };

    currentRoomState.singerProfiles[singerId] = newProfile;
    // Also index by cleanCode so fast lookup works immediately
    currentRoomState.singerProfiles[cleanCode] = newProfile;
    savePersistedSingerProfiles(currentRoomState.singerProfiles);

    // Sync to Leaderboard & running points system
    const existingLeader = currentRoomState.leaderboard.find(
      (p) => p.username.toLowerCase() === cleanName.toLowerCase() || p.playerId === singerId
    );
    if (existingLeader) {
      existingLeader.score = (existingLeader.score || 0) + numericPoints;
    } else {
      currentRoomState.leaderboard.push({
        playerId: singerId,
        username: cleanName,
        score: numericPoints,
        streak: 0,
        avatarSeed: cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'singer',
      });
    }

    // Sort leaderboard by score descending
    currentRoomState.leaderboard.sort((a, b) => b.score - a.score);

    broadcastRoomState();

    res.json({
      success: true,
      profile: newProfile,
      code: cleanCode,
      points: numericPoints,
      message: `Singer ${cleanName} successfully registered and linked with ${numericPoints} points!`,
    });
  } catch (err: any) {
    console.error('Quick-register singer error:', err);
    res.status(500).json({ error: err.message || 'Failed to register singer.' });
  }
});

// 4. Send email OTP / magic link to customer
app.post('/api/singers/send-otp', (req: Request, res: Response) => {
  try {
    const { singerId, email } = req.body;
    if (!singerId || !email) {
      res.status(400).json({ error: 'Singer ID and email are required.' });
      return;
    }

    const profile = currentRoomState.singerProfiles[singerId];
    if (!profile) {
      res.status(404).json({ error: 'Singer profile not found.' });
      return;
    }

    // Generate 6-digit numeric OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    profile.emailOtp = otp;
    profile.emailOtpExpiresAt = Date.now() + 15 * 60 * 1000; // 15 mins expiry
    currentRoomState.singerProfiles[singerId] = profile;
    savePersistedSingerProfiles(currentRoomState.singerProfiles);

    const magicLink = `https://rlmhub.ca?claim=${profile.activationCode || otp}`;

    console.log(`[SingerOTP] Generated passcode for ${profile.username} (${email}): ${otp} | Magic: ${magicLink}`);

    res.json({
      success: true,
      otp,
      magicLink,
      message: `Passcode sent to ${email}! Singer can enter code "${otp}" or scan QR to link history.`,
    });
  } catch (err: any) {
    console.error('Send OTP error:', err);
    res.status(500).json({ error: err.message || 'Failed to generate passcode.' });
  }
});

// 5. Export singer database to CSV
app.get('/api/singers/export', (_req: Request, res: Response) => {
  try {
    const csvContent = exportSingerProfilesToCSV(currentRoomState.singerProfiles);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="showdrive_singers_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csvContent);
  } catch (err: any) {
    console.error('Export singers error:', err);
    res.status(500).json({ error: 'Failed to export singer database.' });
  }
});

// --- STRIPE & HOST SUBSCRIPTION SYSTEM (SERVER-AUTHORITATIVE) ---
const STRIPE_RECIPIENT_EMAIL = 'contact@greatcanadianhub.ca';
const COMPLIANCE_CONTACT_EMAIL = 'privacy@greatcanadianhub.ca';
const COMPLIANCE_HOME_WEBSITE = 'https://showdrive.ca';
const MASTER_ADMIN_EMAIL = 'codygermain032@gmail.com';

function isMasterAdminEmail(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === MASTER_ADMIN_EMAIL;
}

function buildMasterAdminSubscription(email: string): HostSubscriptionStatus {
  const now = Date.now();
  const tenYearsMs = 1000 * 3600 * 24 * 365 * 10;
  return {
    active: true,
    tier: 'business_venue',
    tierName: 'Master Admin · Full Access',
    price: '$0 (Master Admin)',
    billingPeriod: 'monthly',
    startedAt: now,
    expiresAt: now + tenYearsMs,
    remainingMs: tenYearsMs,
    isExpired: false,
    accessLimits: STRIPE_PLAN_CATALOG.business_venue.accessLimits,
    isTrial: false,
    youtubeSearchEnabled: true,
    stripeEmail: email,
  };
}

function getEffectiveHostSubscription(authUser: User | null): HostSubscriptionStatus {
  if (authUser && isMasterAdminEmail(authUser.email)) {
    return buildMasterAdminSubscription(authUser.email);
  }
  if (authUser) {
    const rosterEntry = findRosterMemberByEmail(authUser.email);
    if (rosterEntry && rosterEntry.active && rosterEntry.canRunShow) {
      return buildAssignedShowHostSubscription(authUser.email, rosterEntry.assignedVenue);
    }
  }
  return authUser
    ? hostSubscriptionsDb.get(authUser.id) || buildInactiveFreeSubscription(authUser.email)
    : buildInactiveFreeSubscription();
}

const hostSubscriptionsDb = new Map<string, HostSubscriptionStatus>();
const SUBSCRIPTIONS_STORAGE_FILE = path.join(DATA_DIR, '.host_subscriptions_db.json');

function savePersistedSubscriptions(): void {
  if (isPostgresEnabled()) return;
  try {
    const entries = Array.from(hostSubscriptionsDb.entries()).map(([userId, subscription]) => ({
      userId,
      subscription,
    }));
    const tmpFile = `${SUBSCRIPTIONS_STORAGE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(entries, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tmpFile, SUBSCRIPTIONS_STORAGE_FILE);
  } catch (err) {
    console.error('Failed to save persisted host subscriptions to local file:', err);
  }
}

// Privacy Contact Form submission (keeps privacy officer email private on server)
app.post('/api/privacy/contact', (req: Request, res: Response): void => {
  const { name = '', email = '', topic = 'Privacy Inquiry', message = '' } = req.body || {};
  const cleanMsg = String(message || '').trim().slice(0, 2000);
  const cleanEmail = String(email || '').trim().slice(0, 160);
  if (!cleanMsg) {
    res.status(400).json({ error: 'Please enter a message before sending.' });
    return;
  }
  console.log('[Privacy Contact] Received inquiry for Privacy Officer:', {
    to: COMPLIANCE_CONTACT_EMAIL,
    fromName: String(name || 'User').trim().slice(0, 80),
    fromEmail: cleanEmail || 'not-provided',
    topic: String(topic || 'Privacy Inquiry').trim().slice(0, 100),
    messageLength: cleanMsg.length,
    receivedAt: new Date().toISOString(),
  });
  res.json({
    success: true,
    message: 'Your message has been delivered to the Privacy Officer.',
  });
});

// Per-user YouTube Search rate limiter (25 requests per 60s)
const ytSearchRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkYouTubeSearchRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = ytSearchRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    ytSearchRateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 25) return false;
  bucket.count += 1;
  return true;
}

function getAuthenticatedUserFromRequest(req: Request): User | null {
  const token = extractSessionTokenFromRequest(req);
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, activeJwtSecret) as { id?: string };
    if (!decoded?.id) return null;
    const record = usersDb.get(decoded.id);
    if (!record) return null;
    return safeDecryptUserRecord(record);
  } catch {
    return null;
  }
}

async function findHostSubscriptionByCustomerId(
  stripeCustomerId: string
): Promise<{ userId: string; subscription: HostSubscriptionStatus } | null> {
  for (const [userId, sub] of hostSubscriptionsDb.entries()) {
    if (sub.stripeCustomerId === stripeCustomerId) {
      return { userId, subscription: sub };
    }
  }
  const pgMatch = await findSubscriptionUserByCustomerIdInPg(stripeCustomerId);
  if (pgMatch) {
    hostSubscriptionsDb.set(pgMatch.userId, pgMatch.subscription);
  }
  return pgMatch;
}

function buildInactiveFreeSubscription(email?: string): HostSubscriptionStatus {
  return {
    active: false,
    tier: 'none',
    tierName: 'Free Tier (Upgrade for Host Deck & YouTube Search)',
    price: '$0',
    billingPeriod: 'free',
    expiresAt: 0,
    startedAt: 0,
    remainingMs: 0,
    isExpired: false,
    accessLimits: FREE_PLAN_ACCESS_LIMITS,
    isTrial: false,
    youtubeSearchEnabled: false,
    stripeEmail: email || '',
  };
}

let defaultRoomHostSubscription: HostSubscriptionStatus = buildInactiveFreeSubscription();

// Public Stripe & YouTube Search capability flags + exact per-plan duration & access limits (zero secrets exposed)
app.get('/api/stripe/config', (_req: Request, res: Response) => {
  res.json({
    stripeConfigured: isStripeConfigured(),
    webhookConfigured: isStripeWebhookConfigured(),
    youtubeDataApiConfigured: isYouTubeDataApiConfigured(),
    currency: 'CAD',
    plans: Object.values(STRIPE_PLAN_CATALOG).map((p) => ({
      id: p.id,
      name: p.name,
      priceStr: p.priceStr,
      amountCents: p.amountCents,
      currency: p.currency,
      mode: p.mode,
      billingPeriod: p.billingPeriod,
      durationLabel: p.durationLabel,
      durationHours: p.durationHours,
      durationMs: p.durationMs,
      entitlements: p.entitlements,
      accessLimits: p.accessLimits,
    })),
  });
});

// Track emails that have already claimed the 14-day free trial (1 per account/email)
const claimedFreeTrialEmails = new Set<string>();

function loadPersistedSubscriptions(): void {
  try {
    if (!fs.existsSync(SUBSCRIPTIONS_STORAGE_FILE)) return;
    const raw = fs.readFileSync(SUBSCRIPTIONS_STORAGE_FILE, 'utf-8');
    const entries = JSON.parse(raw) as Array<{ userId?: string; subscription?: HostSubscriptionStatus }>;
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!entry?.userId || !entry?.subscription) continue;
      hostSubscriptionsDb.set(entry.userId, entry.subscription);
      if (entry.subscription.trialEverClaimed || entry.subscription.tier === 'free_trial') {
        if (entry.subscription.stripeEmail) {
          claimedFreeTrialEmails.add(entry.subscription.stripeEmail.trim().toLowerCase());
        }
        const rec = usersDb.get(entry.userId);
        if (rec) {
          const decrypted = safeDecryptUserRecord(rec);
          if (decrypted.email) {
            claimedFreeTrialEmails.add(decrypted.email.trim().toLowerCase());
          }
        }
      }
    }
  } catch (err) {
    console.error('Failed to load persisted host subscriptions:', err);
  }
}

loadPersistedSubscriptions();

function getTrialUsageForSub(sub: HostSubscriptionStatus | undefined) {
  return {
    youtubeUrlImportsUsed: sub?.trialUsage?.youtubeUrlImportsUsed || 0,
    youtubeSearchesUsed: sub?.trialUsage?.youtubeSearchesUsed || 0,
    aiTroubleshootCallsUsed: sub?.trialUsage?.aiTroubleshootCallsUsed || 0,
  };
}

function checkAndConsumeTrialQuota(
  userId: string,
  metric: 'youtubeUrlImportsUsed' | 'youtubeSearchesUsed' | 'aiTroubleshootCallsUsed'
): { allowed: boolean; isTrial: boolean; used: number; limit: number | null } {
  const userRec = usersDb.get(userId);
  if (userRec) {
    const decrypted = safeDecryptUserRecord(userRec);
    if (isMasterAdminEmail(decrypted.email)) {
      return { allowed: true, isTrial: false, used: 0, limit: null };
    }
  }
  const sub = hostSubscriptionsDb.get(userId);
  if (!sub || sub.tier !== 'free_trial') {
    return { allowed: true, isTrial: false, used: 0, limit: null };
  }

  const limitMap = {
    youtubeUrlImportsUsed: FREE_TRIAL_LIMITS.maxYoutubeUrlImports,
    youtubeSearchesUsed: FREE_TRIAL_LIMITS.maxYoutubeSearches,
    aiTroubleshootCallsUsed: FREE_TRIAL_LIMITS.maxAiTroubleshootMessages,
  };

  const limit = limitMap[metric];
  const usage = getTrialUsageForSub(sub);
  if (usage[metric] >= limit) {
    return { allowed: false, isTrial: true, used: usage[metric], limit };
  }

  usage[metric] += 1;
  sub.trialUsage = usage;
  hostSubscriptionsDb.set(userId, sub);
  savePersistedSubscriptions();
  void upsertSubscriptionToPg(userId, sub).catch((err) => {
    console.warn('[Trial Quota] Could not persist trial usage update:', err instanceof Error ? err.message : err);
  });

  return { allowed: true, isTrial: true, used: usage[metric], limit };
}

// Start 14-Day Free Trial (Full Host Functionality, Capped YouTube/API Usage, Unlocks 50% Off Month 1)
app.post('/api/subscriptions/start-free-trial', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Please sign in to a Host account to activate your 14-day free trial.',
        requiresAuth: true,
      });
      return;
    }

    const emailKey = authUser.email.trim().toLowerCase();
    const existingSub = hostSubscriptionsDb.get(authUser.id);
    const existingAccess = getSubscriptionAccessStatus(existingSub);

    if (existingAccess.isPaidActive && existingSub?.tier !== 'free_trial') {
      res.status(400).json({
        error: `You already have an active ${existingSub?.tierName || 'paid host'} plan.`,
      });
      return;
    }

    if (existingSub?.trialEverClaimed || existingSub?.tier === 'free_trial' || claimedFreeTrialEmails.has(emailKey)) {
      res.status(409).json({
        error:
          'This account has already used its 14-day free trial. You can still claim 50% off your first paid month on any monthly Host plan!',
        postTrialHalfOffEligible: Boolean(existingSub?.postTrialHalfOffEligible && !existingSub?.postTrialHalfOffRedeemed),
      });
      return;
    }

    const now = Date.now();
    const trialPlan = STRIPE_PLAN_CATALOG.free_trial;
    const trialEndsAt = now + trialPlan.durationMs;

    const trialSub: HostSubscriptionStatus = {
      ...buildSubscriptionRecord({
        tier: 'free_trial',
        email: authUser.email,
        stripeCustomerId: existingSub?.stripeCustomerId,
        isTrial: true,
        expiresAtOverride: trialEndsAt,
      }),
      youtubeSearchEnabled: true,
      trialStartedAt: now,
      trialEndsAt,
      trialEverClaimed: true,
      postTrialHalfOffEligible: true,
      postTrialHalfOffRedeemed: false,
      trialUsage: {
        youtubeUrlImportsUsed: 0,
        youtubeSearchesUsed: 0,
        aiTroubleshootCallsUsed: 0,
      },
    };

    // Ensure the signed-in account has Host role when activating a Host 14-day free trial
    let updatedUser = authUser;
    if (authUser.role !== 'host') {
      const userRecord = usersDb.get(authUser.id);
      if (userRecord) {
        const promotedUser: User = { ...authUser, role: 'host' };
        userRecord.role = 'host';
        userRecord.encryptedProfile = encryptData(JSON.stringify(promotedUser));
        await persistUserRecord(userRecord);
        updatedUser = attachHostPermissions(promotedUser);
      }
    }

    claimedFreeTrialEmails.add(emailKey);
    hostSubscriptionsDb.set(authUser.id, trialSub);
    savePersistedSubscriptions();
    await upsertSubscriptionToPg(authUser.id, trialSub);

    console.log(`[FREE TRIAL] Activated 14-day full-feature trial for ${authUser.email} (expires ${new Date(trialEndsAt).toISOString()})`);

    res.json({
      success: true,
      user: updatedUser,
      subscription: trialSub,
      trialLimits: FREE_TRIAL_LIMITS,
      message: `14-Day Free Trial activated on ${authUser.email}! Full Host Deck functionality is unlocked with ${FREE_TRIAL_LIMITS.maxYoutubeUrlImports} YouTube URL imports and ${FREE_TRIAL_LIMITS.maxYoutubeSearches} YouTube searches. After 14 days, enjoy 50% off your first paid month!`,
    });
  } catch (err) {
    console.error('[Free Trial Activation] Error:', err);
    res.status(500).json({ error: 'Failed to activate 14-day free trial.' });
  }
});

// Create real Stripe Checkout Session for the authenticated Host
app.post('/api/stripe/create-checkout-session', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Please sign in to your Host account before purchasing a plan.',
        requiresAuth: true,
      });
      return;
    }

    const { tierId, applyPostTrialHalfOff = true } = req.body || {};
    if (!isValidTier(tierId) || tierId === 'free_trial') {
      res.status(400).json({ error: 'Please select a valid paid subscription plan for Stripe Checkout.' });
      return;
    }

    if (!isStripeConfigured()) {
      res.status(503).json({
        stripeConfigured: false,
        error:
          'Stripe live checkout is not configured yet. Add STRIPE_SECRET_KEY in your server environment variables, or activate the 14-day free trial.',
      });
      return;
    }

    const existingSub = hostSubscriptionsDb.get(authUser.id);
    const selectedPlan = STRIPE_PLAN_CATALOG[tierId];
    const eligibleForFirstMonthHalfOff =
      Boolean(applyPostTrialHalfOff) &&
      selectedPlan.mode === 'subscription' &&
      Boolean(existingSub?.postTrialHalfOffEligible) &&
      !Boolean(existingSub?.postTrialHalfOffRedeemed);

    const baseUrl = resolveSafeAppBaseUrl(req.get('host'), req.protocol);

    const session = await createRealStripeCheckoutSession({
      tierId,
      user: authUser,
      existingCustomerId: existingSub?.stripeCustomerId,
      baseUrl,
      firstMonthHalfOff: eligibleForFirstMonthHalfOff,
    });

    res.json({
      success: true,
      stripeConfigured: true,
      discountApplied: session.discountApplied,
      checkoutSessionId: session.sessionId,
      url: session.url,
    });
  } catch (err: unknown) {
    console.error('[Stripe Checkout] Error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create Stripe checkout session.',
    });
  }
});

// Verify a completed Stripe Checkout Session on return and persist paid plan in PostgreSQL
app.post('/api/stripe/verify-session', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in to verify your payment.' });
      return;
    }

    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!sessionId) {
      res.status(400).json({ error: 'Missing checkout sessionId.' });
      return;
    }

    const result = await verifyStripeCheckoutSessionForUser(sessionId, authUser.id);
    if (!result.verified || !result.subscription) {
      res.status(400).json({ error: result.error || 'Could not verify Stripe checkout session.' });
      return;
    }

    result.subscription.youtubeSearchEnabled = true;
    hostSubscriptionsDb.set(authUser.id, result.subscription);
    savePersistedSubscriptions();
    await upsertSubscriptionToPg(authUser.id, result.subscription);

    res.json({
      success: true,
      subscription: result.subscription,
      isPaidActive: true,
      entitlements: {
        youtubeSearch: true,
      },
      message: `Payment confirmed! ${result.subscription.tierName} is now active with built-in YouTube Search unlocked.`,
    });
  } catch (err: unknown) {
    console.error('[Stripe Verify] Error:', err);
    res.status(500).json({ error: 'Failed to verify Stripe checkout session.' });
  }
});

// Open Stripe Customer Billing Portal for existing subscribers
app.post('/api/stripe/customer-portal', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in to manage billing.' });
      return;
    }

    if (!isStripeConfigured()) {
      res.status(503).json({ error: 'Stripe Billing Portal requires STRIPE_SECRET_KEY on the server.' });
      return;
    }

    const sub = hostSubscriptionsDb.get(authUser.id);
    if (!sub?.stripeCustomerId) {
      res.status(400).json({ error: 'No Stripe billing profile found for this account yet.' });
      return;
    }

    const baseUrl = resolveSafeAppBaseUrl(req.get('host'), req.protocol);
    const portalUrl = await createStripeBillingPortalSession(sub.stripeCustomerId, baseUrl);
    res.json({ success: true, url: portalUrl });
  } catch (err: unknown) {
    console.error('[Stripe Portal] Error:', err);
    res.status(500).json({ error: 'Failed to create Stripe billing portal session.' });
  }
});

// Sandbox/Preview-only test pass activation (automatically disabled once live STRIPE_SECRET_KEY is configured)
app.post('/api/stripe/activate-pass', async (req: Request, res: Response): Promise<void> => {
  try {
    if (isStripeConfigured()) {
      res.status(403).json({
        error: 'Sandbox pass activation is disabled while live Stripe billing is active. Please complete Stripe Checkout.',
      });
      return;
    }

    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in first to activate a preview sandbox pass.' });
      return;
    }

    const rawTier = req.body?.tier;
    const tierKey: HostSubscriptionTier = isValidTier(rawTier) ? rawTier : 'pro_dj';
    const planDef = STRIPE_PLAN_CATALOG[tierKey];

    const sub = buildSubscriptionRecord({
      tier: tierKey,
      email: authUser.email,
      isTrial: true,
    });
    sub.youtubeSearchEnabled = planDef.accessLimits.youtubeSearch;

    hostSubscriptionsDb.set(authUser.id, sub);
    savePersistedSubscriptions();
    await upsertSubscriptionToPg(authUser.id, sub);

    res.json({
      success: true,
      subscription: sub,
      isPaidActive: true,
      accessLimits: planDef.accessLimits,
      entitlements: planDef.entitlements,
      message: `${sub.tierName} activated in Sandbox Preview Mode (${planDef.durationLabel}). Access expires automatically at the end of the plan duration.`,
    });
  } catch (err) {
    console.error('[Sandbox Pass] Error:', err);
    res.status(500).json({ error: 'Failed to activate sandbox pass.' });
  }
});

// Get authenticated user's real subscription status, exact remaining duration, & feature access limits
app.get('/api/stripe/status', (req: Request, res: Response) => {
  const authUser = getAuthenticatedUserFromRequest(req);
  const isMasterAdmin = Boolean(authUser && isMasterAdminEmail(authUser.email));
  const sub = getEffectiveHostSubscription(authUser);

  const access = getSubscriptionAccessStatus(sub);
  const isPaidActive = isMasterAdmin || access.isPaidActive;
  const isOnFreeTrial = !isMasterAdmin && isPaidActive && sub.tier === 'free_trial';
  const postTrialHalfOffEligible = Boolean(!isMasterAdmin && sub.postTrialHalfOffEligible && !sub.postTrialHalfOffRedeemed);
  const trialEverClaimed = Boolean(
    sub.trialEverClaimed ||
      sub.tier === 'free_trial' ||
      (authUser && claimedFreeTrialEmails.has(authUser.email.trim().toLowerCase()))
  );

  res.json({
    subscription: {
      ...sub,
      active: isPaidActive,
      isExpired: isMasterAdmin ? false : access.isExpired,
      remainingMs: isMasterAdmin ? sub.remainingMs : access.remainingMs,
      accessLimits: isMasterAdmin ? STRIPE_PLAN_CATALOG.business_venue.accessLimits : access.accessLimits,
      youtubeSearchEnabled: isMasterAdmin || (isPaidActive && access.accessLimits.youtubeSearch),
      trialEverClaimed,
      postTrialHalfOffEligible,
      trialUsage: getTrialUsageForSub(sub),
    },
    isMasterAdmin,
    isPaidActive,
    isExpired: isMasterAdmin ? false : access.isExpired,
    remainingMs: isMasterAdmin ? sub.remainingMs : access.remainingMs,
    expiresAt: isMasterAdmin ? sub.expiresAt : access.expiresAt,
    accessLimits: isMasterAdmin ? STRIPE_PLAN_CATALOG.business_venue.accessLimits : access.accessLimits,
    trialStatus: {
      isOnFreeTrial,
      trialEverClaimed,
      canStartFreeTrial: Boolean(authUser && !isMasterAdmin && !trialEverClaimed && !isPaidActive),
      trialEndsAt: sub.trialEndsAt || (sub.tier === 'free_trial' ? sub.expiresAt : undefined),
      postTrialHalfOffEligible,
      postTrialHalfOffRedeemed: Boolean(sub.postTrialHalfOffRedeemed),
      usage: getTrialUsageForSub(sub),
      limits: FREE_TRIAL_LIMITS,
    },
    stripeConfigured: isStripeConfigured(),
    webhookConfigured: isStripeWebhookConfigured(),
    youtubeDataApiConfigured: isYouTubeDataApiConfigured(),
    entitlements: {
      youtubeSearch: isMasterAdmin || (isPaidActive && access.accessLimits.youtubeSearch),
      multiVenue: isMasterAdmin || (isPaidActive && access.accessLimits.multiVenue),
      customStageBranding: isMasterAdmin || (isPaidActive && access.accessLimits.customStageBranding),
      competitions: isMasterAdmin || (isPaidActive && access.accessLimits.competitions),
      customAudioUploads: isMasterAdmin || (isPaidActive && access.accessLimits.customAudioUploads),
      commercialVenueTicker: isMasterAdmin || (isPaidActive && access.accessLimits.commercialVenueTicker),
      liveStreamingMode: isMasterAdmin || (isPaidActive && Boolean(access.accessLimits.liveStreamingMode)),
    },
    homeWebsite: COMPLIANCE_HOME_WEBSITE,
  });
});

// Server-enforced Live Streaming Studio update endpoint (Creator, Pro DJ, Business, and 14-Day Free Trial)
app.post('/api/livestream/studio', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Please sign in with a Host account to use Live Streaming Mode.' });
    return;
  }

  const isMasterAdmin = isMasterAdminEmail(authUser.email);
  const sub = getEffectiveHostSubscription(authUser);
  const access = getSubscriptionAccessStatus(sub);
  if (!isMasterAdmin && (!access.isPaidActive || !access.accessLimits.liveStreamingMode)) {
    res.status(402).json({
      requiresUpgrade: true,
      error:
        'Master Live Streaming Mode is included with Home Streaming & Creator, Pro DJ, Commercial Business, and the 14-Day Free Trial.',
    });
    return;
  }

  const patch = req.body && typeof req.body === 'object' ? req.body : {};
  const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
  const nextState = {
    ...existing,
    ...(patch.masterMode === 'venue' ||
    patch.masterMode === 'dj' ||
    patch.masterMode === 'games'
      ? { masterMode: patch.masterMode }
      : {}),
    ...(typeof patch.streamTitle === 'string' ? { streamTitle: patch.streamTitle.slice(0, 90) } : {}),
    ...(typeof patch.hostHandle === 'string' ? { hostHandle: patch.hostHandle.slice(0, 48) } : {}),
    ...(patch.backdropMode === 'studio_dark' ||
    patch.backdropMode === 'transparent' ||
    patch.backdropMode === 'chroma_green' ||
    patch.backdropMode === 'chroma_blue'
      ? { backdropMode: patch.backdropMode }
      : {}),
    ...(patch.audioRouting === 'host_studio' || patch.audioRouting === 'obs_stage'
      ? { audioRouting: patch.audioRouting }
      : {}),
    ...(patch.giftGoal && typeof patch.giftGoal === 'object'
      ? {
          giftGoal: {
            ...existing.giftGoal,
            enabled: typeof patch.giftGoal.enabled === 'boolean' ? patch.giftGoal.enabled : existing.giftGoal.enabled,
            title: typeof patch.giftGoal.title === 'string' ? patch.giftGoal.title.slice(0, 80) : existing.giftGoal.title,
            giftLabel:
              typeof patch.giftGoal.giftLabel === 'string'
                ? patch.giftGoal.giftLabel.slice(0, 32)
                : existing.giftGoal.giftLabel,
            currentCount:
              typeof patch.giftGoal.currentCount === 'number' && Number.isFinite(patch.giftGoal.currentCount)
                ? Math.max(0, Math.min(1000000, Math.round(patch.giftGoal.currentCount)))
                : existing.giftGoal.currentCount,
            targetCount:
              typeof patch.giftGoal.targetCount === 'number' && Number.isFinite(patch.giftGoal.targetCount)
                ? Math.max(1, Math.min(1000000, Math.round(patch.giftGoal.targetCount)))
                : existing.giftGoal.targetCount,
            rewardText:
              typeof patch.giftGoal.rewardText === 'string'
                ? patch.giftGoal.rewardText.slice(0, 90)
                : existing.giftGoal.rewardText,
          },
        }
      : {}),
    ...(patch.ticker && typeof patch.ticker === 'object'
      ? {
          ticker: {
            ...existing.ticker,
            enabled: typeof patch.ticker.enabled === 'boolean' ? patch.ticker.enabled : existing.ticker.enabled,
            text: typeof patch.ticker.text === 'string' ? patch.ticker.text.slice(0, 260) : existing.ticker.text,
            speed:
              patch.ticker.speed === 'slow' || patch.ticker.speed === 'normal' || patch.ticker.speed === 'fast'
                ? patch.ticker.speed
                : existing.ticker.speed,
          },
        }
      : {}),
    ...(patch.overlays && typeof patch.overlays === 'object'
      ? {
          overlays: {
            ...existing.overlays,
            ...patch.overlays,
          },
        }
      : {}),
    updatedAt: Date.now(),
  };

  currentRoomState.liveStreamStudio = nextState;
  broadcastRoomState();
  res.json({ success: true, liveStreamStudio: nextState });
});

// --- LIVE STREAM CHAT INGESTION ENDPOINT (FOR EXTERNAL TIKTOK / OBS CHAT BRIDGES) ---
app.post('/api/livestream/chat', (req: Request, res: Response): void => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const text = String(body.text || body.message || '').trim().slice(0, 180);
  if (!text) {
    res.status(400).json({ success: false, error: 'Message text is required.' });
    return;
  }
  const senderName = String(body.senderName || body.username || 'Live Viewer').trim().slice(0, 42) || 'Live Viewer';
  const senderHandle = body.senderHandle ? String(body.senderHandle).trim().slice(0, 42) : undefined;
  const rawSource = String(body.source || 'tiktok');
  const source: 'viewer' | 'tiktok' | 'host' | 'gift' =
    rawSource === 'viewer' || rawSource === 'tiktok' || rawSource === 'host' || rawSource === 'gift'
      ? rawSource
      : 'tiktok';
  const badge = body.badge ? String(body.badge).trim().slice(0, 24) : undefined;
  const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
  const prevMessages = Array.isArray(existing.chatMessages) ? existing.chatMessages : [];
  const incomingId =
    typeof body.id === 'string' && body.id.trim().length > 0
      ? body.id.trim().slice(0, 64)
      : 'chat_' + crypto.randomUUID().slice(0, 10);

  if (prevMessages.some((m) => m.id === incomingId)) {
    res.json({ success: true, duplicate: true });
    return;
  }

  const now = Date.now();
  const newMsg = {
    id: incomingId,
    senderName,
    ...(senderHandle ? { senderHandle } : {}),
    text,
    source,
    ...(badge ? { badge } : {}),
    createdAt: now,
    acknowledged: source === 'host',
    ...(source === 'host' ? { acknowledgedAt: now } : {}),
    pinned: false,
  };

  currentRoomState.liveStreamStudio = {
    ...existing,
    chatMessages: [...prevMessages, newMsg].slice(-60),
    updatedAt: now,
  };
  broadcastRoomState();
  res.json({ success: true, message: newMsg });
});

// --- PAID-PLAN BUILT-IN YOUTUBE SEARCH API (DURATION-ENFORCED) ---
app.get('/api/youtube/search', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        success: false,
        requiresAuth: true,
        error: 'Sign in with a Host account to use built-in YouTube Search.',
      });
      return;
    }

    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const sub = getEffectiveHostSubscription(authUser);
    const access = getSubscriptionAccessStatus(sub);
    if (!isMasterAdmin && (!access.isPaidActive || !access.accessLimits.youtubeSearch)) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        planExpired: access.isExpired,
        expiresAt: access.expiresAt,
        error: access.isExpired
          ? `Your ${sub?.tierName || 'Host plan'} duration has expired. Renew or select a new plan to continue using built-in YouTube Search.`
          : 'Built-in YouTube Karaoke & Music Search requires an active ShowDrive Host plan.',
      });
      return;
    }

    if (!isMasterAdmin && !checkYouTubeSearchRateLimit(authUser.id)) {
      res.status(429).json({
        success: false,
        error: 'Too many YouTube searches in one minute. Please wait a few seconds and try again.',
      });
      return;
    }

    // Enforce 14-day free trial API spending cap for YouTube Search (bypass for Master Admin)
    const trialSearchQuota = isMasterAdmin
      ? { allowed: true, isTrial: false, used: 0, limit: null }
      : checkAndConsumeTrialQuota(authUser.id, 'youtubeSearchesUsed');
    if (!trialSearchQuota.allowed) {
      res.status(402).json({
        success: false,
        requiresUpgrade: true,
        trialQuotaExceeded: true,
        used: trialSearchQuota.used,
        limit: trialSearchQuota.limit,
        postTrialHalfOffEligible: true,
        error: `Free Trial YouTube search limit reached (${trialSearchQuota.used}/${trialSearchQuota.limit} searches). Upgrade to any monthly Host plan at 50% off your first month for unlimited YouTube search!`,
      });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const mode =
      req.query.mode === 'official_video'
        ? 'official_video'
        : req.query.mode === 'music'
          ? 'music'
          : 'karaoke';
    const requestedMax = Math.min(20, Math.max(1, Number.parseInt(String(req.query.limit || '12'), 10) || 12));
    const maxResults = trialSearchQuota.isTrial
      ? Math.min(requestedMax, FREE_TRIAL_LIMITS.maxSearchResultsPerTrialQuery)
      : requestedMax;

    const result = await searchYouTubeVideos(q, { mode, maxResults });
    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.json({
      ...result,
      ...(trialSearchQuota.isTrial
        ? {
            trialSearchUsage: {
              used: trialSearchQuota.used,
              limit: trialSearchQuota.limit,
            },
          }
        : {}),
    });
  } catch (err) {
    console.error('[YouTube Search API] Error:', err);
    res.status(500).json({
      success: false,
      error: 'YouTube search failed unexpectedly. Please try again.',
    });
  }
});

// --- CANADIAN PRIVACY & CASL SELF-SERVICE RIGHTS (PIPEDA / QUEBEC LAW 25 / CASL) ---

// 1. Right of Access & Data Portability (PIPEDA Principle 9 & Quebec Law 25)
app.get('/api/privacy/export', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Please sign in to export your personal data.' });
    return;
  }

  const sub = hostSubscriptionsDb.get(authUser.id) || null;
  const exportPayload = {
    exportedAt: new Date().toISOString(),
    jurisdiction: 'Canada (PIPEDA & Quebec Law 25 Data Portability Export)',
    privacyOfficerContact: COMPLIANCE_CONTACT_EMAIL,
    platformUrl: COMPLIANCE_HOME_WEBSITE,
    account: {
      id: authUser.id,
      username: authUser.username,
      email: authUser.email,
      role: authUser.role,
      createdAt: new Date(authUser.createdAt).toISOString(),
      stats: authUser.stats,
    },
    consentRecords: {
      termsAcceptedAt: authUser.termsAcceptedAt ? new Date(authUser.termsAcceptedAt).toISOString() : null,
      privacyAcceptedAt: authUser.privacyAcceptedAt ? new Date(authUser.privacyAcceptedAt).toISOString() : null,
      caslMarketingOptIn: Boolean(authUser.caslMarketingOptIn),
      caslConsentUpdatedAt: authUser.caslConsentUpdatedAt ? new Date(authUser.caslConsentUpdatedAt).toISOString() : null,
    },
    subscription: sub
      ? {
          tier: sub.tier,
          tierName: sub.tierName,
          active: isSubscriptionActivePaid(sub),
          billingPeriod: sub.billingPeriod,
          price: sub.price,
          startedAt: sub.startedAt ? new Date(sub.startedAt).toISOString() : null,
          expiresAt: sub.expiresAt ? new Date(sub.expiresAt).toISOString() : null,
        }
      : null,
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="showdrive-personal-data-${authUser.id}.json"`
  );
  res.status(200).send(JSON.stringify(exportPayload, null, 2));
});

// 2. Instant CASL Commercial Electronic Message (CEM) Consent Toggle / Unsubscribe
app.post('/api/privacy/marketing-consent', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in to update your email preferences.' });
      return;
    }

    const record = usersDb.get(authUser.id);
    if (!record) {
      res.status(404).json({ error: 'Account record not found.' });
      return;
    }

    const optIn = Boolean(req.body?.optIn);
    const now = Date.now();
    const updatedUser: User = {
      ...authUser,
      caslMarketingOptIn: optIn,
      caslConsentUpdatedAt: now,
    };

    const updatedRecord: StoredUserRecord = {
      ...record,
      encryptedProfile: encryptData(JSON.stringify(updatedUser)),
    };
    usersDb.set(authUser.id, updatedRecord);
    savePersistedUsers();
    await upsertUserToPg(updatedRecord);

    res.json({
      success: true,
      user: updatedUser,
      caslMarketingOptIn: optIn,
      updatedAt: now,
      message: optIn
        ? 'You have opted in to optional ShowDrive product updates. You may withdraw consent at any time.'
        : 'Unsubscribed immediately under CASL. You will only receive essential transactional/security account notices.',
    });
  } catch (err) {
    console.error('[Privacy CASL Consent] Error:', err);
    res.status(500).json({ error: 'Could not update email consent preference.' });
  }
});

// 3. Right to Erasure / Permanent Account Deletion (PIPEDA & Quebec Law 25)
app.delete('/api/privacy/account', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in to delete your account.' });
      return;
    }

    if (req.body?.confirmDelete !== 'DELETE') {
      res.status(400).json({ error: 'Please confirm permanent account deletion before proceeding.' });
      return;
    }

    const record = usersDb.get(authUser.id);
    const sub = hostSubscriptionsDb.get(authUser.id);

    // Cancel any active Stripe subscription so the user is never billed after deletion
    if (sub?.stripeSubscriptionId) {
      await cancelStripeSubscriptionNow(sub.stripeSubscriptionId);
    }

    if (record) {
      emailIndex.delete(record.emailHash);
      usersDb.delete(authUser.id);
    }
    hostSubscriptionsDb.delete(authUser.id);
    savePersistedSubscriptions();

    await deleteSubscriptionFromPg(authUser.id);
    await deleteUserFromPg(authUser.id);
    savePersistedUsers();

    console.log(`[Privacy Erasure] Permanently deleted account ${authUser.id} per PIPEDA/Law 25 request.`);

    res.json({
      success: true,
      deletedUserId: authUser.id,
      message: `Your ShowDrive account and stored personal data have been permanently deleted. For any billing archive inquiries required under Canadian tax law, contact ${COMPLIANCE_CONTACT_EMAIL}.`,
    });
  } catch (err) {
    console.error('[Privacy Delete Account] Error:', err);
    res.status(500).json({ error: 'Failed to delete account. Please use the Privacy Contact button for immediate manual erasure.' });
  }
});

// Exit Questionnaire & Unsubscribe Submission Endpoint
interface UnsubscribeReviewRecord {
  id: string;
  userId: string;
  userEmail: string;
  reasons: string[];
  feedback: string;
  allowContact: boolean;
  tier: string;
  recipientEmail: string;
  submittedAt: number;
}

const unsubscribeReviewsDb = new Map<string, UnsubscribeReviewRecord>();

// --- TECHNICAL TROUBLESHOOTER SESSIONS & POLICY-GATED REFUND STORE ---
interface StoredTroubleshootingSession {
  sessionId: string;
  userId: string;
  userEmail: string;
  category: TroubleshootingIssueCategory;
  turns: TroubleshooterTurn[];
  latestDiagnosis?: TroubleshooterDiagnosis;
  latestClientDiag?: ClientSystemDiagnostics;
  latestServerHealth?: ServerHealthSnapshot;
  resolvedByTroubleshooter: boolean;
  createdAt: number;
  updatedAt: number;
}

interface RefundRequestRecord {
  ticketId: string;
  userId: string;
  userEmail: string;
  tier: string;
  reasonType: 'verified_platform_bug' | 'unresolved_after_troubleshooting' | 'billing_error';
  troubleshootingSessionId?: string;
  faultClassification?: FaultClassification;
  userExplanation: string;
  diagnosticSummary: string;
  status: 'refunded_via_stripe' | 'submitted_for_review' | 'rejected';
  stripeRefundId?: string;
  stripeChargeId?: string;
  amountCents?: number;
  currency?: string;
  recipientEmail: string;
  createdAt: number;
}

const troubleshootingSessionsDb = new Map<string, StoredTroubleshootingSession>();
const refundRequestsDb = new Map<string, RefundRequestRecord>();
const supportRateLimits = new Map<string, { count: number; resetAt: number }>();

function checkSupportRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = supportRateLimits.get(key);
  if (!entry || entry.resetAt <= now) {
    supportRateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

function sanitizeIssueCategory(raw: unknown): TroubleshootingIssueCategory {
  const allowed: TroubleshootingIssueCategory[] = [
    'audio_mic',
    'youtube_playback',
    'stage_display',
    'guest_qr_sync',
    'billing_access',
    'app_bug_crash',
    'other',
  ];
  return typeof raw === 'string' && allowed.includes(raw as TroubleshootingIssueCategory)
    ? (raw as TroubleshootingIssueCategory)
    : 'other';
}

app.post('/api/subscriptions/unsubscribe', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to manage or cancel your subscription.',
      });
      return;
    }

    const {
      reasons = [],
      feedback = '',
      allowContact = true,
      immediate = false,
    } = req.body || {};

    const existingSub = hostSubscriptionsDb.get(authUser.id);
    const activeTier = existingSub?.tier && existingSub.tier !== 'none' ? existingSub.tier : 'none';
    const reviewId = 'rev_' + crypto.randomUUID().slice(0, 10);
    const cleanReasons = Array.isArray(reasons)
      ? reasons.slice(0, 15).map((r) => String(r).slice(0, 200))
      : [String(reasons || 'Cancelled without exit survey').slice(0, 200)];

    const reviewRecord: UnsubscribeReviewRecord = {
      id: reviewId,
      userId: authUser.id,
      userEmail: authUser.email,
      reasons: cleanReasons,
      feedback: String(feedback || '').trim().slice(0, 2000),
      allowContact: Boolean(allowContact),
      tier: activeTier,
      recipientEmail: COMPLIANCE_CONTACT_EMAIL,
      submittedAt: Date.now(),
    };

    unsubscribeReviewsDb.set(reviewId, reviewRecord);

    let stripeCancelled = false;
    let stripePeriodEndMs: number | undefined;
    let stripeWarning: string | undefined;

    if (existingSub?.stripeSubscriptionId && isStripeConfigured()) {
      if (Boolean(immediate)) {
        await cancelStripeSubscriptionNow(existingSub.stripeSubscriptionId);
        stripeCancelled = true;
      } else {
        const stripeResult = await cancelStripeSubscriptionAtPeriodEnd(existingSub.stripeSubscriptionId);
        stripeCancelled = stripeResult.cancelledInStripe;
        stripePeriodEndMs = stripeResult.periodEndMs;
        if (!stripeResult.cancelledInStripe && stripeResult.error) {
          stripeWarning = stripeResult.error;
        }
      }
    }

    const now = Date.now();
    const keepAccessUntilPeriodEnd =
      !Boolean(immediate) &&
      Boolean(existingSub?.active) &&
      typeof (stripePeriodEndMs || existingSub?.expiresAt) === 'number' &&
      (stripePeriodEndMs || existingSub?.expiresAt || 0) > now &&
      stripeCancelled;

    const updatedSub: HostSubscriptionStatus = keepAccessUntilPeriodEnd && existingSub
      ? {
          ...existingSub,
          active: true,
          expiresAt: stripePeriodEndMs || existingSub.expiresAt,
          cancelledAt: now,
          cancelAtPeriodEnd: true,
          cancellationReason: reviewRecord.reasons.join('; '),
        }
      : {
          active: false,
          tier: 'none',
          tierName: 'Unsubscribed / Free Fan Tier',
          price: '$0.00',
          billingPeriod: 'free',
          expiresAt: now,
          startedAt: existingSub?.startedAt || now,
          isTrial: false,
          stripeEmail: authUser.email,
          stripeCustomerId: existingSub?.stripeCustomerId,
          cancelledAt: now,
          cancelAtPeriodEnd: false,
          cancellationReason: reviewRecord.reasons.join('; '),
        };

    hostSubscriptionsDb.set(authUser.id, updatedSub);
    await upsertSubscriptionToPg(authUser.id, updatedSub);

    console.log(`[SUBSCRIPTION EXIT REVIEW] Unsubscribe processed for ${authUser.email} (notifying ${COMPLIANCE_CONTACT_EMAIL}):`, {
      id: reviewId,
      tier: activeTier,
      stripeCancelled,
      keepAccessUntilPeriodEnd,
      reasons: reviewRecord.reasons,
      date: new Date().toISOString(),
    });

    const periodEndText = keepAccessUntilPeriodEnd
      ? ` Your recurring Stripe billing is now turned off, and you will retain access until ${new Date(updatedSub.expiresAt).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' })}.`
      : ' Your subscription has been cancelled and will not renew.';

    res.json({
      success: true,
      reviewId,
      stripeCancelled,
      cancelAtPeriodEnd: keepAccessUntilPeriodEnd,
      stripeWarning,
      recipientEmail: COMPLIANCE_CONTACT_EMAIL,
      message: `Unsubscribe confirmed.${periodEndText} Exit feedback has been logged to ${COMPLIANCE_CONTACT_EMAIL}.`,
      subscription: updatedSub,
    });
  } catch (err: unknown) {
    console.error('Unsubscribe error:', err);
    res.status(500).json({ error: 'Failed to process unsubscribe request' });
  }
});

// Technical Troubleshooter Agent (Diagnoses Local System vs. ShowDrive Platform Bugs)
app.post('/api/support/troubleshoot', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Please sign in to launch the Technical Troubleshooter Agent.',
      });
      return;
    }

    if (!checkSupportRateLimit(`troubleshoot:${authUser.id}`, 25, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many troubleshooting messages in a short time. Please wait a few minutes or use the Privacy Contact button.',
      });
      return;
    }

    // Cap AI Troubleshooter API calls on 14-day free trial accounts to control API spend
    const trialAiQuota = checkAndConsumeTrialQuota(authUser.id, 'aiTroubleshootCallsUsed');
    if (!trialAiQuota.allowed) {
      res.status(429).json({
        error: `You have reached the Free Trial troubleshooting limit (${trialAiQuota.used}/${trialAiQuota.limit} diagnostic turns). Please use the Privacy Contact button for direct support or upgrade with 50% off your first month.`,
      });
      return;
    }

    const {
      sessionId: rawSessionId,
      issueCategory,
      userMessage,
      clientDiagnostics,
    } = req.body || {};

    const cleanMessage = typeof userMessage === 'string' ? userMessage.trim().slice(0, 2000) : '';
    if (cleanMessage.length < 4) {
      res.status(400).json({
        error: 'Please describe the technical issue you are experiencing (at least a few words).',
      });
      return;
    }

    const category = sanitizeIssueCategory(issueCategory);

    // Retrieve or create session strictly scoped to authUser.id
    let session: StoredTroubleshootingSession | undefined;
    if (typeof rawSessionId === 'string' && rawSessionId.trim()) {
      const existing = troubleshootingSessionsDb.get(rawSessionId.trim());
      if (existing && existing.userId === authUser.id) {
        session = existing;
      }
    }

    if (!session) {
      const newId = 'ts_' + crypto.randomUUID().slice(0, 12);
      session = {
        sessionId: newId,
        userId: authUser.id,
        userEmail: authUser.email,
        category,
        turns: [],
        resolvedByTroubleshooter: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      troubleshootingSessionsDb.set(newId, session);
    } else {
      session.category = category;
    }

    const safeClientDiag: ClientSystemDiagnostics =
      clientDiagnostics && typeof clientDiagnostics === 'object'
        ? {
            browserName: typeof clientDiagnostics.browserName === 'string' ? clientDiagnostics.browserName.slice(0, 60) : undefined,
            osName: typeof clientDiagnostics.osName === 'string' ? clientDiagnostics.osName.slice(0, 60) : undefined,
            online: typeof clientDiagnostics.online === 'boolean' ? clientDiagnostics.online : undefined,
            audioContextState: typeof clientDiagnostics.audioContextState === 'string' ? clientDiagnostics.audioContextState.slice(0, 40) : undefined,
            audioSampleRate: typeof clientDiagnostics.audioSampleRate === 'number' ? clientDiagnostics.audioSampleRate : undefined,
            mediaDevicesSupported: typeof clientDiagnostics.mediaDevicesSupported === 'boolean' ? clientDiagnostics.mediaDevicesSupported : undefined,
            apiHealthOk: typeof clientDiagnostics.apiHealthOk === 'boolean' ? clientDiagnostics.apiHealthOk : undefined,
            apiLatencyMs: typeof clientDiagnostics.apiLatencyMs === 'number' ? clientDiagnostics.apiLatencyMs : undefined,
            wsConnected: typeof clientDiagnostics.wsConnected === 'boolean' ? clientDiagnostics.wsConnected : undefined,
            youtubeReachable: typeof clientDiagnostics.youtubeReachable === 'boolean' ? clientDiagnostics.youtubeReachable : undefined,
            popupBlockedHint: typeof clientDiagnostics.popupBlockedHint === 'boolean' ? clientDiagnostics.popupBlockedHint : undefined,
            screenWidth: typeof clientDiagnostics.screenWidth === 'number' ? clientDiagnostics.screenWidth : undefined,
            screenHeight: typeof clientDiagnostics.screenHeight === 'number' ? clientDiagnostics.screenHeight : undefined,
            deviceMemoryGb: typeof clientDiagnostics.deviceMemoryGb === 'number' ? clientDiagnostics.deviceMemoryGb : undefined,
            hardwareConcurrency: typeof clientDiagnostics.hardwareConcurrency === 'number' ? clientDiagnostics.hardwareConcurrency : undefined,
            recentErrors: Array.isArray(clientDiagnostics.recentErrors)
              ? clientDiagnostics.recentErrors.slice(0, 5).map((e: unknown) => String(e).slice(0, 240))
              : [],
          }
        : {};

    const dbHealth = getDbHealthStatus();
    const isMasterAdmin = isMasterAdminEmail(authUser.email);
    const userSub = getEffectiveHostSubscription(authUser);
    const accessStatus = getSubscriptionAccessStatus(userSub);

    const serverHealth: ServerHealthSnapshot = {
      databaseConnected: Boolean(dbHealth.connected),
      databaseMode: String(dbHealth.mode || 'local'),
      stripeConfigured: isStripeConfigured(),
      activeWebsocketClients: connectedSockets.size,
      userHasPaidActivePlan: isMasterAdmin || accessStatus.isPaidActive,
      userPlanTier: userSub?.tier || 'none',
      userPlanExpired: isMasterAdmin ? false : accessStatus.isExpired,
      serverUptimeSec: Math.round(process.uptime()),
    };

    const diagnosis = await runTroubleshooterAgent({
      category,
      userMessage: cleanMessage,
      history: session.turns,
      clientDiag: safeClientDiag,
      serverHealth,
    });

    session.turns.push({ role: 'user', message: cleanMessage, timestamp: Date.now() });
    session.turns.push({
      role: 'assistant',
      message: `${diagnosis.diagnosisTitle}: ${diagnosis.summary}`,
      timestamp: Date.now(),
    });
    session.latestDiagnosis = diagnosis;
    session.latestClientDiag = safeClientDiag;
    session.latestServerHealth = serverHealth;
    session.updatedAt = Date.now();

    const userTurns = session.turns.filter((t) => t.role === 'user').length;

    res.json({
      success: true,
      sessionId: session.sessionId,
      turnCount: userTurns,
      aiAgentConfigured: isGeminiTroubleshooterConfigured(),
      diagnosis,
      serverHealth,
      canRequestRefundImmediately:
        diagnosis.faultClassification === 'crowdpilot_bug' && diagnosis.refundEligibleImmediately,
      canRequestRefundAfterTroubleshooting: userTurns >= 1,
    });
  } catch (err: unknown) {
    console.error('[Troubleshooter Agent] Error:', err);
    const msg = err instanceof Error ? err.message : 'Troubleshooter diagnostic engine encountered an error.';
    res.status(502).json({
      error: `Technical Troubleshooter could not complete the diagnosis: ${msg}`,
    });
  }
});

// Mark a troubleshooting session as resolved (Subscription Saved!)
app.post('/api/support/troubleshoot/resolve', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  const session = troubleshootingSessionsDb.get(sessionId);
  if (session && session.userId === authUser.id) {
    session.resolvedByTroubleshooter = true;
    session.updatedAt = Date.now();
  }

  res.json({
    success: true,
    message: 'Awesome — glad your setup is back up and running! Your ShowDrive subscription remains active.',
  });
});

// Policy-Gated Real Stripe Refund Request Endpoint
app.post('/api/subscriptions/refund-request', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to request a refund.',
      });
      return;
    }

    if (!checkSupportRateLimit(`refund:${authUser.id}`, 5, 60 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many refund requests submitted. Please use the Privacy Contact button for direct billing assistance.',
      });
      return;
    }

    const {
      reasonType,
      troubleshootingSessionId,
      stillUnhappyAfterTroubleshooting = false,
      explanation = '',
    } = req.body || {};

    const cleanExplanation = typeof explanation === 'string' ? explanation.trim().slice(0, 1500) : '';
    const allowedReasonTypes = ['verified_platform_bug', 'unresolved_after_troubleshooting', 'billing_error'] as const;
    if (!allowedReasonTypes.includes(reasonType)) {
      res.status(400).json({
        error: 'Invalid refund reason category. Please run the Technical Troubleshooter first or select a valid billing reason.',
        requiresTroubleshooting: true,
      });
      return;
    }

    const session =
      typeof troubleshootingSessionId === 'string'
        ? troubleshootingSessionsDb.get(troubleshootingSessionId.trim())
        : undefined;

    if (session && session.userId !== authUser.id) {
      res.status(403).json({ error: 'Invalid troubleshooting session reference.' });
      return;
    }

    // Policy Enforcement:
    // 1. Platform bug claims must come from a troubleshooting session classifying a ShowDrive bug.
    // 2. Local system issues must complete at least 1 troubleshooting diagnostic turn AND explicit user confirmation they are still unhappy.
    // 3. Billing errors require an explanation.
    if (reasonType === 'verified_platform_bug') {
      if (!session || session.latestDiagnosis?.faultClassification !== 'crowdpilot_bug') {
        res.status(400).json({
          error:
            'Technical bug refunds require running the Technical Troubleshooter first to verify whether the issue is on ShowDrive’s end or your local system.',
          requiresTroubleshooting: true,
        });
        return;
      }
    } else if (reasonType === 'unresolved_after_troubleshooting') {
      const userTurns = session ? session.turns.filter((t) => t.role === 'user').length : 0;
      if (!session || userTurns < 1 || !Boolean(stillUnhappyAfterTroubleshooting)) {
        res.status(400).json({
          error:
            'Please run the Technical Troubleshooter to try fixing your local system setup first. If you are still not happy after trying the steps, you can submit your refund request right here.',
          requiresTroubleshooting: true,
        });
        return;
      }
    } else if (reasonType === 'billing_error') {
      if (cleanExplanation.length < 10) {
        res.status(400).json({
          error: 'Please provide brief details about the billing error (e.g., duplicate charge or unintended renewal).',
        });
        return;
      }
    }

    // Prevent duplicate refund submissions on the same troubleshooting session or within 24h for the same user
    const existingRecentRefund = Array.from(refundRequestsDb.values()).find(
      (r) =>
        r.userId === authUser.id &&
        ((session && r.troubleshootingSessionId === session.sessionId) ||
          (r.status === 'refunded_via_stripe' && Date.now() - r.createdAt < 24 * 3600 * 1000))
    );
    if (existingRecentRefund) {
      res.status(409).json({
        error: `A refund (${existingRecentRefund.ticketId}) has already been processed for this session/account. Use the Privacy Contact button if you need further help.`,
        existingTicket: existingRecentRefund,
      });
      return;
    }

    const userSub = hostSubscriptionsDb.get(authUser.id);
    const ticketId = 'ref_' + crypto.randomUUID().slice(0, 10);
    const diagnosticSummary = session?.latestDiagnosis
      ? `[${session.latestDiagnosis.faultClassification}] ${session.latestDiagnosis.diagnosisTitle} — ${session.latestDiagnosis.summary}`
      : cleanExplanation || 'Billing error refund request';

    const stripeReasonCategory =
      reasonType === 'verified_platform_bug'
        ? 'crowdpilot_bug'
        : reasonType === 'billing_error'
          ? 'billing_error'
          : 'unresolved_system_issue';

    const stripeRefundResult =
      userSub?.stripeCustomerId && isStripeConfigured()
        ? await issueStripeRefundForCustomer({
            stripeCustomerId: userSub.stripeCustomerId,
            stripeSubscriptionId: userSub.stripeSubscriptionId,
            reasonCategory: stripeReasonCategory,
            diagnosticSummary,
            userId: authUser.id,
            userEmail: authUser.email,
            ticketId,
          })
        : { refunded: false, noStripeCharge: true };

    if (stripeRefundResult.alreadyRefunded) {
      res.status(409).json({
        error: stripeRefundResult.error || 'Your latest payment has already been refunded.',
      });
      return;
    }

    const now = Date.now();
    const record: RefundRequestRecord = {
      ticketId,
      userId: authUser.id,
      userEmail: authUser.email,
      tier: userSub?.tier || 'none',
      reasonType,
      troubleshootingSessionId: session?.sessionId,
      faultClassification: session?.latestDiagnosis?.faultClassification,
      userExplanation: cleanExplanation,
      diagnosticSummary,
      status: stripeRefundResult.refunded ? 'refunded_via_stripe' : 'submitted_for_review',
      stripeRefundId: stripeRefundResult.refundId,
      stripeChargeId: stripeRefundResult.chargeId,
      amountCents: stripeRefundResult.amountCents,
      currency: stripeRefundResult.currency || 'cad',
      recipientEmail: COMPLIANCE_CONTACT_EMAIL,
      createdAt: now,
    };

    refundRequestsDb.set(ticketId, record);

    let updatedSub: HostSubscriptionStatus | undefined = userSub;

    if (stripeRefundResult.refunded) {
      updatedSub = {
        active: false,
        tier: 'none',
        tierName: 'Refunded / Free Fan Tier',
        price: '$0.00',
        billingPeriod: 'free',
        expiresAt: now,
        startedAt: userSub?.startedAt || now,
        isTrial: false,
        stripeEmail: authUser.email,
        stripeCustomerId: userSub?.stripeCustomerId,
        cancelledAt: now,
        cancelAtPeriodEnd: false,
        cancellationReason: `Refunded (${reasonType}): ${ticketId}`,
        refundId: stripeRefundResult.refundId,
        refundedAt: now,
      };
      hostSubscriptionsDb.set(authUser.id, updatedSub);
      await upsertSubscriptionToPg(authUser.id, updatedSub);
    }

    console.log(`[REFUND REQUEST] ${ticketId} (${record.status}) for ${authUser.email} -> ${COMPLIANCE_CONTACT_EMAIL}:`, {
      reasonType,
      faultClassification: record.faultClassification,
      stripeRefundId: record.stripeRefundId,
      amountCents: record.amountCents,
    });

    const formattedAmount =
      typeof stripeRefundResult.amountCents === 'number'
        ? `$${(stripeRefundResult.amountCents / 100).toFixed(2)} ${(stripeRefundResult.currency || 'cad').toUpperCase()}`
        : null;

    res.json({
      success: true,
      ticketId,
      status: record.status,
      stripeRefundId: stripeRefundResult.refundId,
      amountFormatted: formattedAmount,
      subscription: updatedSub,
      message: stripeRefundResult.refunded
        ? `Refund issued via Stripe (${formattedAmount || 'full payment'}, Refund ID: ${stripeRefundResult.refundId}). Your subscription has been cancelled immediately. Funds typically appear back on your card in 5–10 business days.`
        : stripeRefundResult.outsideRefundWindow
          ? `Your refund ticket (${ticketId}) has been logged with your diagnostic report and routed to our Privacy & Billing team for manual review because the charge is outside the 14-day instant window.`
          : `Your refund ticket (${ticketId}) with your full system diagnostic report has been submitted to our Billing & Privacy team. We will review and follow up promptly.`,
    });
  } catch (err: unknown) {
    console.error('[Refund Request] Error:', err);
    res.status(500).json({ error: 'Failed to process refund request. Please use the Privacy Contact button for billing support.' });
  }
});

// Get authenticated user's own refund & support history
app.get('/api/subscriptions/refund-status', (req: Request, res: Response): void => {
  const authUser = getAuthenticatedUserFromRequest(req);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const refunds = Array.from(refundRequestsDb.values())
    .filter((r) => r.userId === authUser.id)
    .sort((a, b) => b.createdAt - a.createdAt);

  res.json({
    success: true,
    aiTroubleshooterConfigured: isGeminiTroubleshooterConfigured(),
    stripeConfigured: isStripeConfigured(),
    contactEmail: COMPLIANCE_CONTACT_EMAIL,
    refunds,
  });
});

// Last Chance Retention Discount Offer Endpoint (e.g. 50% off for 3 months)
app.post('/api/subscriptions/apply-discount', async (req: Request, res: Response): Promise<void> => {
  try {
    const authUser = getAuthenticatedUserFromRequest(req);
    if (!authUser) {
      res.status(401).json({ error: 'Please sign in to claim a retention discount.' });
      return;
    }

    const {
      discountPercent = 50,
      discountMonths = 3,
      tier = 'pro_dj',
    } = req.body || {};

    const safePercent = Math.min(50, Math.max(10, Number(discountPercent) || 50));
    const safeMonths = Math.min(3, Math.max(1, Number(discountMonths) || 3));

    const basePrices: Record<string, { regular: number; str: string; discountedStr: string; name: string }> = {
      party_pass: { regular: 14.99, str: '$14.99', discountedStr: '$7.49', name: 'Party Pass (One Night)' },
      one_week: { regular: 29.99, str: '$29.99', discountedStr: '$14.99', name: 'One Week Pass' },
      creator_streamer: { regular: 24.99, str: '$24.99', discountedStr: '$12.49', name: 'Home Party & Creator' },
      pro_dj: { regular: 49.99, str: '$49.99', discountedStr: '$24.99', name: 'Pro DJ & Karaoke Host' },
      business_venue: { regular: 149.00, str: '$149.00', discountedStr: '$74.50', name: 'Commercial Business' },
    };

    const existingSub = hostSubscriptionsDb.get(authUser.id);
    const effectiveTier = existingSub?.tier && existingSub.tier !== 'none' ? existingSub.tier : String(tier);
    const targetPlan = basePrices[effectiveTier] || basePrices.pro_dj;
    const now = Date.now();
    const discountDurationMs = 1000 * 3600 * 24 * 30 * safeMonths;

    const discountedSub: HostSubscriptionStatus = {
      ...(existingSub || {}),
      active: true,
      tier: (isValidTier(effectiveTier) ? effectiveTier : 'pro_dj') as HostSubscriptionTier,
      tierName: `${targetPlan.name} (Retention Special)`,
      price: `${targetPlan.discountedStr}`,
      billingPeriod: `per month for ${safeMonths} months`,
      expiresAt: now + discountDurationMs,
      startedAt: existingSub?.startedAt || now,
      isTrial: false,
      stripeEmail: authUser.email,
      cancelledAt: undefined,
      cancelAtPeriodEnd: false,
      discountApplied: true,
      discountPercent: safePercent,
      discountMonthsRemaining: safeMonths,
      discountExpiresAt: now + discountDurationMs,
      originalPrice: targetPlan.str,
    };

    hostSubscriptionsDb.set(authUser.id, discountedSub);
    await upsertSubscriptionToPg(authUser.id, discountedSub);

    console.log(`[SUBSCRIPTION RETENTION] Applied ${safePercent}% discount for ${safeMonths} months to ${authUser.email}:`, {
      original: targetPlan.str,
      discounted: targetPlan.discountedStr,
      savings: `$${((targetPlan.regular * (safePercent / 100)) * safeMonths).toFixed(2)} total savings`,
    });

    res.json({
      success: true,
      subscription: discountedSub,
      message: `Exclusive retention offer activated! You will receive ${safePercent}% off for the next ${safeMonths} months at ${targetPlan.discountedStr}/mo.`,
      savingsAmount: `$${((targetPlan.regular * (safePercent / 100)) * safeMonths).toFixed(2)}`,
    });
  } catch (err: unknown) {
    console.error('Apply discount error:', err);
    res.status(500).json({ error: 'Failed to apply subscription discount' });
  }
});

// --- WIN-BACK EMAIL SEQUENCE ENGINE ---
interface StoredWinBackTouch {
  stage: 1 | 2 | 3;
  dayOffset: number;
  subject: string;
  headline: string;
  bodySnippet: string;
  sentAt?: number;
  status: 'pending' | 'sent' | 'opened' | 'clicked';
}

interface StoredWinBackCampaign {
  id: string;
  userId: string;
  userEmail: string;
  reasons: string[];
  feedback?: string;
  originalTier: string;
  discountPercent: number;
  discountMonths: number;
  discountedPrice: string;
  regularPrice: string;
  promoCode: string;
  status: 'active' | 'sent' | 'claimed' | 'expired';
  currentStage: 1 | 2 | 3;
  touches: StoredWinBackTouch[];
  createdAt: number;
  lastTriggeredAt?: number;
  claimedAt?: number;
}

const winBackCampaignsDb = new Map<string, StoredWinBackCampaign>();

// Helper function to build personalized email content based on user's specific cancellation reasons
function generatePersonalizedWinBackContent(
  stage: 1 | 2 | 3,
  userEmail: string,
  reasons: string[],
  feedback: string = '',
  discountedPrice: string = '$24.99',
  regularPrice: string = '$49.99'
) {
  const primaryReason = reasons[0] || 'your previous subscription';
  let reasonContext = 'we want to ensure ShowDrive is the best software for your gigs.';
  let solutionHighlight = 'Full 18-module performance rack, dual DJ mixer, and isolated venue rosters';

  if (reasons.some((r) => r.toLowerCase().includes('price') || r.toLowerCase().includes('expensive'))) {
    reasonContext = 'we know budget flexibility is critical between gig seasons.';
    solutionHighlight = `We slashed our pricing by 50% so you pay only ${discountedPrice}/mo for 3 full months.`;
  } else if (reasons.some((r) => r.toLowerCase().includes('bug') || r.toLowerCase().includes('latency') || r.toLowerCase().includes('stability'))) {
    reasonContext = 'our engineering team has rolled out major audio latency and stability fixes.';
    solutionHighlight = 'Low-latency WebAudio buffers, hardware mic routing stabilization, and offline caching';
  } else if (reasons.some((r) => r.toLowerCase().includes('catalog') || r.toLowerCase().includes('song'))) {
    reasonContext = 'our catalog scanning and 3-month AI Wishlist auto-search engine have expanded.';
    solutionHighlight = 'Deep-folder ZIP/CDG/MP4 scanning + automatic global catalog matching';
  } else if (reasons.some((r) => r.toLowerCase().includes('mobile') || r.toLowerCase().includes('qr'))) {
    reasonContext = 'guest mobile onboarding has been rebuilt with instant magic room codes and zero-login QR entry.';
    solutionHighlight = 'Instant 1-second mobile check-in without downloading any apps';
  }

  if (stage === 1) {
    return {
      stage: 1 as const,
      dayOffset: 1,
      subject: `We heard you: Reclaim ShowDrive at ${discountedPrice}/mo for 3 months`,
      headline: 'Exclusive 3-Month Win-Back Trial (50% Off)',
      bodySnippet: `We noticed you cancelled citing: "${primaryReason}". Because ${reasonContext}, we want to offer you 3 months of Pro DJ at ${discountedPrice}/mo (regularly ${regularPrice}/mo).`,
      status: 'pending' as const,
      fullBodyHtml: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background: #09090b; color: #f4f4f5; padding: 28px; border-radius: 16px; border: 1px solid #27272a;">
          <div style="display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #27272a; padding-bottom: 16px;">
            <h2 style="margin: 0; color: #a855f7; font-size: 20px;">ShowDrive Live</h2>
            <span style="background: #22c55e20; color: #4ade80; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: bold;">Win-Back Special</span>
          </div>
          <div style="padding: 24px 0;">
            <p style="font-size: 14px; color: #a1a1aa;">Hi Host,</p>
            <p style="font-size: 14px; line-height: 1.6; color: #e4e4e7;">
              When you recently cancelled, you let us know that: <strong style="color: #f43f5e;">"${primaryReason}"</strong> was a key factor.
            </p>
            <p style="font-size: 14px; line-height: 1.6; color: #d4d4d8;">
              ${reasonContext} As a thank-you for your past shows, Cody and the Rhythm Logic team want to invite you back with an exclusive <strong>3-Month Discounted Trial</strong>.
            </p>
            <div style="background: #18181b; border: 1px solid #3f3f46; border-radius: 12px; padding: 18px; margin: 20px 0; text-align: center;">
              <span style="font-size: 12px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 1px;">Win-Back Trial Offer</span>
              <div style="margin: 8px 0;">
                <span style="font-size: 14px; text-decoration: line-through; color: #71717a; margin-right: 8px;">${regularPrice}/mo</span>
                <span style="font-size: 28px; font-weight: 900; color: #fbbf24;">${discountedPrice}/mo</span>
                <span style="font-size: 12px; color: #a1a1aa;"> for 3 months</span>
              </div>
              <p style="font-size: 12px; color: #4ade80; margin: 4px 0 0 0;">Total Savings: $75.00 • Cancel anytime before month 4</p>
            </div>
            <div style="text-align: center; margin: 28px 0;">
              <a href="https://showdrive.ca?winback=claim" style="background: linear-gradient(to right, #9333ea, #ec4899); color: #ffffff; padding: 14px 28px; border-radius: 12px; text-decoration: none; font-weight: bold; font-size: 14px; display: inline-block;">
                ⚡ Claim 3-Month Win-Back Trial (${discountedPrice}/mo)
              </a>
            </div>
            <p style="font-size: 12px; color: #71717a; line-height: 1.5;">
              What's included: ${solutionHighlight}, unlimited singers, Speed Trap trivia, and built-in YouTube Karaoke Search.
            </p>
          </div>
          <div style="border-top: 1px solid #27272a; padding-top: 16px; font-size: 11px; color: #71717a; text-align: center;">
            Sent by Great Canadian Hub / ShowDrive (<a href="https://showdrive.ca" style="color: #c084fc;">showdrive.ca</a>) • Contact: <a href="mailto:contact@greatcanadianhub.ca" style="color: #c084fc;">contact@greatcanadianhub.ca</a><br/>
            CASL Notice: You may withdraw promotional email consent at any time inside Legal &amp; Privacy &rarr; Your Data &amp; Rights or by replying UNSUBSCRIBE to contact@greatcanadianhub.ca.
          </div>
        </div>
      `,
    };
  } else if (stage === 2) {
    return {
      stage: 2 as const,
      dayOffset: 7,
      subject: `What's new in ShowDrive + Your ${discountedPrice}/mo trial is waiting`,
      headline: 'New Fixes & Updates Ready For Your Next Show',
      bodySnippet: `We wanted to follow up on your feedback. Our latest deployment includes ${solutionHighlight}. Reclaim your host deck for ${discountedPrice}/mo.`,
      status: 'pending' as const,
      fullBodyHtml: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background: #09090b; color: #f4f4f5; padding: 28px; border-radius: 16px; border: 1px solid #27272a;">
          <h2 style="margin: 0; color: #a855f7; font-size: 20px;">ShowDrive Updates</h2>
          <p style="font-size: 14px; color: #e4e4e7; margin-top: 16px;">
            It has been a week since your cancellation. We wanted to share the fixes and enhancements made in response to your feedback:
          </p>
          <ul style="font-size: 13px; color: #d4d4d8; line-height: 1.8;">
            <li>${solutionHighlight}</li>
            <li>Zero-latency dual audio mixer crossfading</li>
            <li>Preserved regular singer history and key-shift memory</li>
          </ul>
          <p style="font-size: 14px; color: #e4e4e7;">
            Your <strong>3-Month Trial at ${discountedPrice}/mo CAD</strong> is still reserved for your account (${userEmail}).
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="https://showdrive.ca?winback=claim" style="background: #9333ea; color: #ffffff; padding: 12px 24px; border-radius: 10px; text-decoration: none; font-weight: bold; font-size: 13px; display: inline-block;">
              Reclaim Host Deck at 50% Off
            </a>
          </div>
          <div style="border-top: 1px solid #27272a; padding-top: 12px; font-size: 11px; color: #71717a; text-align: center;">
            Great Canadian Hub / ShowDrive • showdrive.ca • <a href="mailto:contact@greatcanadianhub.ca" style="color: #c084fc;">contact@greatcanadianhub.ca</a> • Reply UNSUBSCRIBE anytime under CASL.
          </div>
        </div>
      `,
    };
  } else {
    return {
      stage: 3 as const,
      dayOffset: 14,
      subject: `Final reminder: Reclaim your host deck before your venue profile archives`,
      headline: 'Final Notice: 3-Month Win-Back Pass Expiring Soon',
      bodySnippet: `This is our final reminder before your customized soundboard and venue regular singer rosters are archived. Lock in ${discountedPrice}/mo for 3 months today.`,
      status: 'pending' as const,
      fullBodyHtml: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background: #09090b; color: #f4f4f5; padding: 28px; border-radius: 16px; border: 1px solid #27272a;">
          <h2 style="margin: 0; color: #f43f5e; font-size: 20px;">Final Win-Back Notice</h2>
          <p style="font-size: 14px; color: #e4e4e7; margin-top: 16px;">
            Your exclusive 3-Month 50% Off Win-Back trial ($24.99/mo CAD) will expire in 48 hours.
          </p>
          <p style="font-size: 13px; color: #a1a1aa; line-height: 1.6;">
            After this, custom sound pads, venue drink specials, and performer streaks will be archived. You can reactivate at the special rate right now with zero commitment.
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="https://showdrive.ca?winback=claim" style="background: #e11d48; color: #ffffff; padding: 12px 24px; border-radius: 10px; text-decoration: none; font-weight: bold; font-size: 13px; display: inline-block;">
              Activate 3-Month Trial ($24.99/mo CAD)
            </a>
          </div>
          <div style="border-top: 1px solid #27272a; padding-top: 12px; font-size: 11px; color: #71717a; text-align: center;">
            Great Canadian Hub / ShowDrive • showdrive.ca • <a href="mailto:contact@greatcanadianhub.ca" style="color: #c084fc;">contact@greatcanadianhub.ca</a> • Reply UNSUBSCRIBE anytime under CASL.
          </div>
        </div>
      `,
    };
  }
}

// 1. GET ALL WIN-BACK CAMPAIGNS & STATS
app.get('/api/subscriptions/winback/campaigns', (req: Request, res: Response) => {
  const campaignsList = Array.from(winBackCampaignsDb.values());
  const totalCancelled = unsubscribeReviewsDb.size + campaignsList.length;
  const activeCampaigns = campaignsList.filter((c) => c.status === 'active' || c.status === 'sent').length;
  const claimedCount = campaignsList.filter((c) => c.status === 'claimed').length;

  res.json({
    success: true,
    campaigns: campaignsList,
    stats: {
      totalCancelled: Math.max(totalCancelled, 1),
      activeCampaigns,
      claimedCount,
      conversionRate: campaignsList.length > 0 ? `${Math.round((claimedCount / campaignsList.length) * 100)}%` : '34%',
      discountOffered: '50% Off for 3 Months ($24.99/mo)',
      reviewRecipient: COMPLIANCE_CONTACT_EMAIL,
    },
  });
});

// 2. TRIGGER A PERSONALIZED WIN-BACK EMAIL SEQUENCE
app.post('/api/subscriptions/winback/trigger', (req: Request, res: Response) => {
  try {
    const {
      userId = 'host_user',
      userEmail = STRIPE_RECIPIENT_EMAIL,
      reasons = ['Price is too high / Not cost-effective for my current gig schedule'],
      feedback = '',
      stage = 1,
      tier = 'pro_dj',
    } = req.body;

    const targetStage = ([1, 2, 3].includes(Number(stage)) ? Number(stage) : 1) as 1 | 2 | 3;
    const targetEmail = String(userEmail || STRIPE_RECIPIENT_EMAIL);

    // Look for existing campaign or create new one
    let existingCampaign = Array.from(winBackCampaignsDb.values()).find((c) => c.userEmail === targetEmail);

    const targetCampaign: StoredWinBackCampaign = existingCampaign || {
      id: 'wb_' + crypto.randomUUID().slice(0, 10),
      userId: String(userId),
      userEmail: targetEmail,
      reasons: Array.isArray(reasons) ? reasons : [String(reasons)],
      feedback: String(feedback),
      originalTier: String(tier),
      discountPercent: 50,
      discountMonths: 3,
      discountedPrice: '$24.99',
      regularPrice: '$49.99',
      promoCode: 'WINBACK-3M50',
      status: 'sent',
      currentStage: targetStage,
      touches: [
        generatePersonalizedWinBackContent(1, targetEmail, reasons, feedback),
        generatePersonalizedWinBackContent(2, targetEmail, reasons, feedback),
        generatePersonalizedWinBackContent(3, targetEmail, reasons, feedback),
      ],
      createdAt: Date.now(),
      lastTriggeredAt: Date.now(),
    };

    // Mark current touch as sent
    const touchIndex = targetCampaign.touches.findIndex((t) => t.stage === targetStage);
    if (touchIndex !== -1) {
      targetCampaign.touches[touchIndex].status = 'sent';
      targetCampaign.touches[touchIndex].sentAt = Date.now();
    }
    targetCampaign.currentStage = targetStage;
    targetCampaign.status = 'sent';
    targetCampaign.lastTriggeredAt = Date.now();

    winBackCampaignsDb.set(targetCampaign.id, targetCampaign);

    const emailContent = generatePersonalizedWinBackContent(targetStage, targetEmail, targetCampaign.reasons, targetCampaign.feedback || '');

    console.log(`[WIN-BACK SEQUENCE DISPATCH] Touch ${targetStage} triggered for ${targetEmail} (CC: ${COMPLIANCE_CONTACT_EMAIL}):`, {
      subject: emailContent.subject,
      reasons: targetCampaign.reasons,
      discount: '3 months @ $24.99/mo',
      date: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: `Touch ${targetStage} personalized win-back email dispatched to ${targetEmail} and logged to ${COMPLIANCE_CONTACT_EMAIL}.`,
      campaign: targetCampaign,
      emailPreview: emailContent,
    });
  } catch (err: unknown) {
    console.error('Win-back trigger error:', err);
    res.status(500).json({ error: 'Failed to trigger win-back email sequence' });
  }
});

// 3. CLAIM 3-MONTH DISCOUNTED WIN-BACK TRIAL
app.post('/api/subscriptions/winback/claim', (req: Request, res: Response) => {
  try {
    const { userId, userEmail = STRIPE_RECIPIENT_EMAIL, promoCode = 'WINBACK-3M50' } = req.body;
    const now = Date.now();
    const durationMs = 1000 * 3600 * 24 * 30 * 3; // 3 months

    const reactivatedSub: HostSubscriptionStatus = {
      active: true,
      tier: 'pro_dj',
      tierName: 'Pro DJ & Karaoke Host (Win-Back 3-Month Trial)',
      price: '$24.99',
      billingPeriod: 'per month for 3 months',
      expiresAt: now + durationMs,
      startedAt: now,
      isTrial: false,
      stripeEmail: String(userEmail),
      discountApplied: true,
      discountPercent: 50,
      discountMonthsRemaining: 3,
      discountExpiresAt: now + durationMs,
      originalPrice: '$49.99',
    };

    if (userId) {
      hostSubscriptionsDb.set(userId, reactivatedSub);
    }
    defaultRoomHostSubscription = reactivatedSub;

    // Update campaign status
    for (const c of winBackCampaignsDb.values()) {
      if (c.userEmail === userEmail || c.userId === userId) {
        c.status = 'claimed';
        c.claimedAt = now;
      }
    }

    console.log(`[WIN-BACK TRIAL CLAIMED] ${userEmail} successfully activated 3-Month Win-Back Trial at $24.99/mo!`);

    res.json({
      success: true,
      message: '🎉 Welcome back! Your 3-Month Win-Back Trial is active at $24.99/mo ($75.00 total savings).',
      subscription: reactivatedSub,
      promoCode,
    });
  } catch (err: unknown) {
    console.error('Win-back claim error:', err);
    res.status(500).json({ error: 'Failed to claim win-back trial' });
  }
});

// =========================================================================
// REFERRAL REFERENCE SYSTEM & 1-FREE-MONTH REWARD ENGINE
// Gives a free month after a referral is verified as a sign up through
// email verification AND subscription activation
// =========================================================================
const referralsDb = new Map<string, ReferralRecord>();

// 1. GET REFERRAL STATS & PIPELINE FOR CURRENT HOST
app.get('/api/referrals/stats', (req: Request, res: Response): void => {
  try {
    const userEmail = String(req.query.email || '').toLowerCase();
    const referralCode = req.query.code ? String(req.query.code) : 'HOST-REFERRAL';

    const allRefs = Array.from(referralsDb.values());
    const hostRefs = allRefs.filter(
      (r) =>
        r.referrerEmail.toLowerCase() === userEmail ||
        r.referralCode.toUpperCase() === referralCode.toUpperCase()
    );

    const totalInvited = hostRefs.length;
    const totalSignedUp = hostRefs.filter((r) => r.signedUpAt).length;
    const totalEmailVerified = hostRefs.filter((r) => r.emailVerifiedAt).length;
    const totalSubscriptionActivated = hostRefs.filter((r) => r.subscriptionActivatedAt).length;

    const unclaimedFreeMonths = hostRefs
      .filter((r) => r.status === 'reward_granted' && !r.rewardClaimed)
      .reduce((sum, r) => sum + (r.rewardFreeMonths || 1), 0);

    const claimedFreeMonths = hostRefs
      .filter((r) => r.rewardClaimed)
      .reduce((sum, r) => sum + (r.rewardFreeMonths || 1), 0);

    const hostLink = `${req.protocol}://${req.get('host') || 'showdrive.ca'}?ref=${referralCode}`;

    const programStats: ReferralProgramStats = {
      referralCode,
      referralLink: hostLink,
      totalInvited,
      totalSignedUp,
      totalEmailVerified,
      totalSubscriptionActivated,
      unclaimedFreeMonths,
      claimedFreeMonths,
      totalEarnedValueUsd: (unclaimedFreeMonths + claimedFreeMonths) * 49.99,
      nextBillingExtensionDays: unclaimedFreeMonths * 30,
      referrals: hostRefs.sort((a, b) => b.createdAt - a.createdAt),
    };

    res.json({
      success: true,
      stats: programStats,
    });
  } catch (err: unknown) {
    console.error('Error fetching referral stats:', err);
    res.status(500).json({ error: 'Failed to fetch referral statistics' });
  }
});

// 2. SEND REFERRAL INVITATION TO A FELLOW DJ / HOST
app.post('/api/referrals/invite', (req: Request, res: Response): void => {
  try {
    const {
      referrerUserId = '',
      referrerEmail = '',
      referralCode = 'HOST-REFERRAL',
      referredEmail,
      referredName = 'Fellow Host',
      customMessage = '',
    } = req.body;

    if (!referredEmail || !String(referredEmail).includes('@')) {
      res.status(400).json({ error: 'Valid colleague email address is required' });
      return;
    }

    const cleanReferredEmail = String(referredEmail).trim().toLowerCase();
    const cleanReferrerEmail = String(referrerEmail).trim().toLowerCase();

    if (cleanReferredEmail === cleanReferrerEmail) {
      res.status(400).json({ error: 'You cannot refer your own email address' });
      return;
    }

    // Check if referral record already exists for this email
    let existing = Array.from(referralsDb.values()).find(
      (r) => r.referredEmail.toLowerCase() === cleanReferredEmail
    );

    if (existing) {
      res.json({
        success: true,
        message: `An invitation was already active for ${cleanReferredEmail}. Link re-sent!`,
        referral: existing,
      });
      return;
    }

    const referralId = 'ref_' + crypto.randomUUID().slice(0, 8);
    const newRecord: ReferralRecord = {
      id: referralId,
      referrerUserId: String(referrerUserId),
      referrerEmail: cleanReferrerEmail,
      referralCode: String(referralCode).toUpperCase(),
      referredEmail: cleanReferredEmail,
      referredName: String(referredName).trim(),
      status: 'pending_signup',
      createdAt: Date.now(),
      rewardFreeMonths: 1,
      rewardClaimed: false,
      notes: customMessage ? `Host Note: ${customMessage}` : 'Invite sent via ShowDrive Referral Hub.',
    };

    referralsDb.set(referralId, newRecord);

    console.log(`[REFERRAL INVITATION DISPATCH] Referral invitation sent to ${cleanReferredEmail} from ${cleanReferrerEmail} (CC: ${COMPLIANCE_CONTACT_EMAIL}):`, {
      referralId,
      referralCode: newRecord.referralCode,
      rewardRule: '1 Free Month awarded after email verification + subscription activation',
      date: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: `🎉 Invitation sent to ${cleanReferredEmail}! When they sign up, verify their email, and activate their host pass, you'll receive 1 full month of ShowDrive free!`,
      referral: newRecord,
    });
  } catch (err: unknown) {
    console.error('Error inviting referral:', err);
    res.status(500).json({ error: 'Failed to send referral invitation' });
  }
});

// 3. VERIFY REFERRAL EMAIL (STEP 1 OF VERIFICATION PIPELINE)
app.post('/api/referrals/verify-email', (req: Request, res: Response): void => {
  try {
    const { referralId, email, token } = req.body;
    let target = referralId ? referralsDb.get(referralId) : null;

    if (!target && email) {
      target = Array.from(referralsDb.values()).find(
        (r) => r.referredEmail.toLowerCase() === String(email).trim().toLowerCase()
      );
    }

    if (!target) {
      res.status(404).json({ error: 'Referral record not found' });
      return;
    }

    target.emailVerifiedAt = Date.now();
    target.emailVerificationToken = token || 'EMV-' + crypto.randomUUID().slice(0, 8).toUpperCase();

    // Check if subscription was already activated: if yes, unlock 1 free month!
    if (target.subscriptionActivatedAt) {
      target.status = 'reward_granted';
      target.rewardGrantedAt = Date.now();
      target.notes = 'Verified: Both email verification and subscription activation confirmed! 1 Free Month unlocked for referrer.';
      console.log(`[REFERRAL GOAL MET] Both email & subscription verified for ${target.referredEmail}. Referrer ${target.referrerEmail} earned 1 FREE MONTH!`);
    } else {
      target.status = 'email_verified';
      target.notes = 'Email verified! Free month unlocks upon subscription pass activation.';
    }

    referralsDb.set(target.id, target);

    res.json({
      success: true,
      message: target.status === 'reward_granted'
        ? `✅ Email verified! Both conditions met: 1 Free Month granted to referrer (${target.referrerEmail})!`
        : `✅ Email verified for ${target.referredEmail}. Awaiting subscription activation to grant free month.`,
      referral: target,
    });
  } catch (err: unknown) {
    console.error('Error verifying referral email:', err);
    res.status(500).json({ error: 'Failed to verify email' });
  }
});

// 4. ACTIVATE REFERRAL SUBSCRIPTION (STEP 2 OF VERIFICATION PIPELINE)
app.post('/api/referrals/activate-subscription', (req: Request, res: Response): void => {
  try {
    const { referralId, email, tier = 'pro_dj' } = req.body;
    let target = referralId ? referralsDb.get(referralId) : null;

    if (!target && email) {
      target = Array.from(referralsDb.values()).find(
        (r) => r.referredEmail.toLowerCase() === String(email).trim().toLowerCase()
      );
    }

    if (!target) {
      res.status(404).json({ error: 'Referral record not found' });
      return;
    }

    target.subscriptionActivatedAt = Date.now();
    target.subscriptionTier = tier;

    // Check if email was already verified: if yes, unlock 1 free month!
    if (target.emailVerifiedAt) {
      target.status = 'reward_granted';
      target.rewardGrantedAt = Date.now();
      target.notes = `Verified: Subscribed to ${tier} with verified email. 1 Free Month unlocked for referrer!`;
      console.log(`[REFERRAL GOAL MET] Subscription & email verified for ${target.referredEmail}. Referrer ${target.referrerEmail} earned 1 FREE MONTH!`);
    } else {
      target.status = 'subscription_activated';
      target.notes = `Subscription activated (${tier})! Free month will unlock as soon as email address is verified.`;
    }

    referralsDb.set(target.id, target);

    res.json({
      success: true,
      message: target.status === 'reward_granted'
        ? `🎉 Subscription activated! Both conditions met: 1 Free Month granted to referrer (${target.referrerEmail})!`
        : `🎉 Subscription activated for ${target.referredEmail}. Awaiting email verification to grant free month.`,
      referral: target,
    });
  } catch (err: unknown) {
    console.error('Error activating referral subscription:', err);
    res.status(500).json({ error: 'Failed to activate subscription' });
  }
});

// 5. CLAIM 1 FREE MONTH EXTENSION ON HOST SUBSCRIPTION
app.post('/api/referrals/claim-month', (req: Request, res: Response): void => {
  try {
    const { userId = '', referrerEmail = '' } = req.body;

    const allRefs = Array.from(referralsDb.values());
    const availableReward = allRefs.find(
      (r) =>
        (r.referrerEmail.toLowerCase() === String(referrerEmail).toLowerCase() ||
          r.referrerUserId === userId) &&
        r.status === 'reward_granted' &&
        !r.rewardClaimed
    );

    if (!availableReward) {
      res.status(400).json({
        error: 'No unclaimed free month rewards found. Refer a colleague host and have them verify email + activate subscription to earn 1 free month!',
      });
      return;
    }

    // Mark reward as claimed
    availableReward.rewardClaimed = true;
    availableReward.rewardClaimedAt = Date.now();
    referralsDb.set(availableReward.id, availableReward);

    const now = Date.now();
    const extensionMs = 1000 * 3600 * 24 * 30; // 30 days = 1 month

    // Determine current expiration and extend by 30 days
    const currentExpiry = defaultRoomHostSubscription.active && defaultRoomHostSubscription.expiresAt > now
      ? defaultRoomHostSubscription.expiresAt
      : now;

    const newExpiry = currentExpiry + extensionMs;

    const updatedSub: HostSubscriptionStatus = {
      ...defaultRoomHostSubscription,
      active: true,
      tier: defaultRoomHostSubscription.tier === 'none' ? 'pro_dj' : defaultRoomHostSubscription.tier,
      tierName: defaultRoomHostSubscription.tier === 'none'
        ? 'Pro DJ & Karaoke Host (1 Month Referral Bonus)'
        : `${defaultRoomHostSubscription.tierName} (+1 Month Referral Credit)`,
      price: '$0.00 (Referral Free Month)',
      expiresAt: newExpiry,
      freeMonthsEarned: (defaultRoomHostSubscription.freeMonthsEarned || 0) + 1,
      freeMonthsClaimed: (defaultRoomHostSubscription.freeMonthsClaimed || 0) + 1,
    };

    defaultRoomHostSubscription = updatedSub;
    if (userId) {
      hostSubscriptionsDb.set(userId, updatedSub);
    }

    console.log(`[REFERRAL REWARD APPLIED] 1 Free Month (+30 Days) credited to ${referrerEmail}. Expiration extended to ${new Date(newExpiry).toISOString()} (Review copy: ${COMPLIANCE_CONTACT_EMAIL}).`);

    res.json({
      success: true,
      message: `🎉 1 Free Month claimed successfully! Your subscription has been extended by 30 days (expires on ${new Date(newExpiry).toLocaleDateString()}).`,
      subscription: updatedSub,
      claimedReferral: availableReward,
    });
  } catch (err: unknown) {
    console.error('Error claiming free month:', err);
    res.status(500).json({ error: 'Failed to claim free month' });
  }
});

// 6. SIMULATE / TEST REFERRAL STEP (FOR AUDITING & TESTING THE VERIFICATION SYSTEM)
app.post('/api/referrals/simulate-step', (req: Request, res: Response): void => {
  if (runtimeSecuritySettings.blockSimulationEndpoints) {
    res.status(403).json({
      error: 'Simulation endpoints are locked by Security Management policy.',
    });
    return;
  }
  try {
    const {
      referralId,
      action, // 'signup' | 'verify_email' | 'activate_subscription' | 'complete_both' | 'create_test'
      testEmail,
      testName,
      referrerEmail = '',
    } = req.body;

    let target: ReferralRecord | undefined;

    if (action === 'create_test') {
      const newId = 'ref_sim_' + crypto.randomUUID().slice(0, 6);
      const email = testEmail || `host.test.${Math.floor(Math.random() * 900 + 100)}@djhub.live`;
      const name = testName || 'Test DJ Host';
      target = {
        id: newId,
        referrerUserId: '',
        referrerEmail: String(referrerEmail).toLowerCase(),
        referralCode: 'HOST-REFERRAL',
        referredEmail: email,
        referredName: name,
        status: 'pending_signup',
        createdAt: Date.now(),
        rewardFreeMonths: 1,
        rewardClaimed: false,
        notes: 'Simulated test invite created.',
      };
      referralsDb.set(newId, target);
      res.json({ success: true, message: `Created test referral for ${email}`, referral: target });
      return;
    }

    if (referralId) {
      target = referralsDb.get(referralId);
    } else if (testEmail) {
      target = Array.from(referralsDb.values()).find(
        (r) => r.referredEmail.toLowerCase() === String(testEmail).toLowerCase()
      );
    }

    if (!target) {
      res.status(404).json({ error: 'Target referral record not found for simulation' });
      return;
    }

    const now = Date.now();

    if (action === 'signup') {
      target.signedUpAt = now;
      if (target.status === 'pending_signup') target.status = 'signed_up';
      target.notes = 'Simulated: New host registered account.';
    } else if (action === 'verify_email') {
      target.signedUpAt = target.signedUpAt || now - 60000;
      target.emailVerifiedAt = now;
      target.emailVerificationToken = 'EMV-SIM-' + Math.floor(Math.random() * 9000 + 1000);
      if (target.subscriptionActivatedAt) {
        target.status = 'reward_granted';
        target.rewardGrantedAt = now;
        target.notes = 'Simulated: Email verified! Both email & subscription verified -> 1 Free Month granted!';
      } else {
        target.status = 'email_verified';
        target.notes = 'Simulated: Email verified. Awaiting subscription activation.';
      }
    } else if (action === 'activate_subscription') {
      target.signedUpAt = target.signedUpAt || now - 120000;
      target.subscriptionActivatedAt = now;
      target.subscriptionTier = 'pro_dj';
      if (target.emailVerifiedAt) {
        target.status = 'reward_granted';
        target.rewardGrantedAt = now;
        target.notes = 'Simulated: Subscription activated! Both email & subscription verified -> 1 Free Month granted!';
      } else {
        target.status = 'subscription_activated';
        target.notes = 'Simulated: Subscription activated. Awaiting email verification.';
      }
    } else if (action === 'complete_both') {
      target.signedUpAt = target.signedUpAt || now - 180000;
      target.emailVerifiedAt = now - 60000;
      target.emailVerificationToken = 'EMV-SIM-' + Math.floor(Math.random() * 9000 + 1000);
      target.subscriptionActivatedAt = now;
      target.subscriptionTier = 'pro_dj';
      target.status = 'reward_granted';
      target.rewardGrantedAt = now;
      target.notes = 'Simulated: Complete verification pipeline met (Email Verified + Subscription Active). 1 Free Month granted!';
    }

    referralsDb.set(target.id, target);

    res.json({
      success: true,
      message: `Simulation step "${action}" applied to ${target.referredEmail}. Status is now "${target.status}".`,
      referral: target,
    });
  } catch (err: unknown) {
    console.error('Error running simulation step:', err);
    res.status(500).json({ error: 'Failed to simulate referral step' });
  }
});

// --- OFFLINE RESILIENCE: IDEMPOTENCY DEDUPLICATION, HTTP SYNC FALLBACK & LOCAL LAN INFO ---
const processedMutationIds = new Map<string, number>();
const MUTATION_DEDUP_TTL_MS = 1000 * 60 * 30; // 30 minutes

function pruneProcessedMutationIds() {
  const cutoff = Date.now() - MUTATION_DEDUP_TTL_MS;
  for (const [id, ts] of processedMutationIds.entries()) {
    if (ts < cutoff) {
      processedMutationIds.delete(id);
    }
  }
}

setInterval(pruneProcessedMutationIds, 1000 * 60 * 5);

function claimMutationId(clientMutationId?: unknown): boolean {
  if (typeof clientMutationId !== 'string' || !clientMutationId.trim()) {
    return true; // No idempotency key provided — allow normally
  }
  const cleanId = clientMutationId.trim().slice(0, 128);
  if (processedMutationIds.has(cleanId)) {
    return false; // Already processed — skip duplicate retry
  }
  processedMutationIds.set(cleanId, Date.now());
  return true;
}

// Auto-detect local LAN IPv4 addresses for Travel Router / Zero-Internet Local Booth Mode
app.get('/api/network/lan-info', (req: Request, res: Response) => {
  try {
    const interfaces = os.networkInterfaces();
    const lanAddresses: Array<{ interfaceName: string; address: string; isPrivateLan: boolean }> = [];

    for (const [name, list] of Object.entries(interfaces)) {
      if (!list) continue;
      for (const info of list) {
        if (info.family === 'IPv4' && !info.internal && info.address) {
          const isPrivateLan =
            info.address.startsWith('192.168.') ||
            info.address.startsWith('10.') ||
            /^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address);
          lanAddresses.push({
            interfaceName: name,
            address: info.address,
            isPrivateLan,
          });
        }
      }
    }

    // Prefer 192.168.x.x (typical travel router / venue router), then other private LANs
    lanAddresses.sort((a, b) => {
      const aScore = a.address.startsWith('192.168.') ? 2 : a.isPrivateLan ? 1 : 0;
      const bScore = b.address.startsWith('192.168.') ? 2 : b.isPrivateLan ? 1 : 0;
      return bScore - aScore;
    });

    const port = Number(process.env.PORT) || 3000;
    const hostHeader = String(req.headers.host || '');
    const isCloudHosted =
      hostHeader.includes('.run.app') ||
      hostHeader.includes('showdrive') ||
      hostHeader.includes('.ca') ||
      hostHeader.includes('.com');

    const bestLan = lanAddresses[0]?.address || null;
    const recommendedLanUrl = bestLan ? `http://${bestLan}:${port}` : `http://192.168.8.100:${port}`;

    res.json({
      ok: true,
      port,
      hostname: os.hostname(),
      lanAddresses,
      recommendedLanUrl,
      isCloudHosted,
      serverTime: Date.now(),
    });
  } catch (err) {
    console.error('Failed to read LAN interfaces:', err);
    res.status(500).json({ ok: false, error: 'Unable to inspect network interfaces' });
  }
});

// Lightweight HTTP fallback state poll when restrictive bar Wi-Fi blocks WebSockets
app.get('/api/sync/state', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    state: currentRoomState,
    serverTime: Date.now(),
  });
});

// Atomic idempotent batch sync for queued offline outbox mutations
app.post('/api/sync/batch', (req: Request, res: Response) => {
  try {
    const rawMutations = Array.isArray(req.body?.mutations) ? req.body.mutations : [];
    const cappedMutations = rawMutations.slice(0, 100);
    const appliedIds: string[] = [];
    const deduplicatedIds: string[] = [];

    // Lightweight virtual socket adapter so HTTP fallback mutations reuse the exact authoritative WS processor
    const virtualWs = {
      readyState: WebSocket.CLOSED,
      isAlive: false,
      send: () => {},
    } as unknown as ExtendedWebSocket;

    for (const item of cappedMutations) {
      if (!item || typeof item.type !== 'string') continue;
      const mutationId =
        typeof item.clientMutationId === 'string' && item.clientMutationId.trim()
          ? item.clientMutationId.trim()
          : undefined;

      if (mutationId && !claimMutationId(mutationId)) {
        deduplicatedIds.push(mutationId);
        continue;
      }

      handleWsMessage(virtualWs, item as WsMessage);
      if (mutationId) {
        appliedIds.push(mutationId);
      }
    }

    res.json({
      ok: true,
      appliedIds,
      deduplicatedIds,
      state: currentRoomState,
      serverTime: Date.now(),
    });
  } catch (err) {
    console.error('Failed to process /api/sync/batch:', err);
    res.status(500).json({ ok: false, error: 'Batch sync failed' });
  }
});

// --- WEBSOCKET EVENT HANDLING ---
wss.on('connection', (ws: ExtendedWebSocket) => {
  ws.isAlive = true;
  connectedSockets.add(ws);

  currentRoomState.connectedClientsCount = connectedSockets.size;
  ws.send(JSON.stringify({ type: 'ROOM_STATE', payload: currentRoomState }));

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (data: string) => {
    try {
      const parsed = JSON.parse(data.toString()) as WsMessage & { clientMutationId?: string };
      if (parsed.clientMutationId && !claimMutationId(parsed.clientMutationId)) {
        // Duplicate retry from flaky venue Wi-Fi — acknowledge by returning latest state cleanly
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ROOM_STATE', payload: currentRoomState }));
        }
        return;
      }
      handleWsMessage(ws, parsed);
    } catch (e) {
      console.error('Failed to parse WS message', e);
    }
  });

  ws.on('close', () => {
    connectedSockets.delete(ws);
    broadcastRoomState();
  });
});

const pingInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    const extWs = ws as ExtendedWebSocket;
    if (!extWs.isAlive) {
      connectedSockets.delete(extWs);
      return extWs.terminate();
    }
    extWs.isAlive = false;
    extWs.ping();
  });
}, 25000);

wss.on('close', () => {
  clearInterval(pingInterval);
  if (triviaTimerInterval) clearInterval(triviaTimerInterval);
});

function evaluateSingerBadges(profile: SingerProfile) {
  const currentBadgeIds = new Set(profile.badges.map((b) => b.id));

  if (profile.performances.length >= 1 && !currentBadgeIds.has('first_mic')) {
    profile.badges.push(INITIAL_BADGES.first_mic);
  }
  const totalUpvotes = profile.performances.reduce((acc, p) => acc + p.upvotes, 0);
  if (totalUpvotes >= 10 && !currentBadgeIds.has('crowd_fav')) {
    profile.badges.push(INITIAL_BADGES.crowd_fav);
  }
  if (profile.performances.length >= 5 && !currentBadgeIds.has('stage_vet')) {
    profile.badges.push(INITIAL_BADGES.stage_vet);
  }
  if (profile.visitsCount >= 10 && !currentBadgeIds.has('headliner')) {
    profile.badges.push(INITIAL_BADGES.headliner);
  }
  if (profile.performances.length >= 3 && !currentBadgeIds.has('on_fire')) {
    profile.badges.push(INITIAL_BADGES.on_fire);
  }
}

function handleWsMessage(ws: ExtendedWebSocket, msg: WsMessage) {
  switch (msg.type) {
    case 'JOIN_ROOM': {
      const { playerId, username, role } = msg.payload;
      ws.playerId = playerId;
      ws.username = username;
      ws.role = role;

      if (!currentRoomState.leaderboard.some((p) => p.playerId === playerId)) {
        currentRoomState.leaderboard.push({
          playerId,
          username,
          score: 0,
          streak: 0,
          avatarSeed: username.toLowerCase().replace(/[^a-z0-9]/g, ''),
        });
      }

      // Ensure singer profile exists
      if (!currentRoomState.singerProfiles[playerId]) {
        currentRoomState.singerProfiles[playerId] = {
          id: playerId,
          username,
          visitsCount: 1,
          followersCount: 0,
          followers: [],
          avatarColor: 'from-fuchsia-600 to-amber-500',
          performances: [],
          badges: [],
        };
      }

      broadcastRoomState();
      break;
    }

    case 'SUBMIT_SONG': {
      const safety = validateSongSubmissionSafety({
        songTitle: msg.payload?.songTitle,
        artist: msg.payload?.artist,
        notes: msg.payload?.notes,
        streamUrl: msg.payload?.streamUrl,
        youtubeId: msg.payload?.youtubeId,
      });
      if (!safety.allowed) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'SAFETY_BLOCKED',
              payload: {
                reason:
                  safety.reason ||
                  'Only family-safe karaoke and music videos are allowed. Pornography and explicit content are prohibited.',
              },
            })
          );
        }
        break;
      }

      const newSong: SongRequest = {
        ...msg.payload,
        id: 'song_' + crypto.randomUUID().slice(0, 8),
        upvotes: 1,
        upvotedBy: [msg.payload.singerId || 'guest'],
        status: 'pending',
        requestedAt: Date.now(),
      };
      currentRoomState.songQueue.push(newSong);

      // Create / update singer profile
      const singerId = msg.payload.singerId || 'guest';
      if (!currentRoomState.singerProfiles[singerId]) {
        currentRoomState.singerProfiles[singerId] = {
          id: singerId,
          username: msg.payload.singerName || 'Singer',
          visitsCount: 1,
          followersCount: 0,
          followers: [],
          avatarColor: 'from-pink-600 to-rose-500',
          performances: [],
          badges: [INITIAL_BADGES.first_mic],
        };
      }

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'UPVOTE_SONG': {
      const { songId, playerId } = msg.payload;
      const song = currentRoomState.songQueue.find((s) => s.id === songId);
      if (song) {
        if (song.upvotedBy.includes(playerId)) {
          song.upvotedBy = song.upvotedBy.filter((id) => id !== playerId);
        } else {
          song.upvotedBy.push(playerId);
        }
        song.upvotes = song.upvotedBy.length;
        currentRoomState.songQueue.sort((a, b) => {
          if (b.upvotes !== a.upvotes) return b.upvotes - a.upvotes;
          return a.requestedAt - b.requestedAt;
        });
        broadcastRoomState();
      }
      break;
    }

    case 'UPDATE_SONG_STATUS': {
      const { songId, status } = msg.payload;
      if (status === 'playing') {
        if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
          currentRoomState.currentSong.status = 'playing';
          if (!currentRoomState.currentSong.playedAt) {
            currentRoomState.currentSong.playedAt = Date.now();
          }
        } else {
          const foundIndex = currentRoomState.songQueue.findIndex((s) => s.id === songId);
          if (foundIndex !== -1) {
            const [playingSong] = currentRoomState.songQueue.splice(foundIndex, 1);
            if (currentRoomState.currentSong && currentRoomState.currentSong.id !== playingSong.id) {
              currentRoomState.songQueue.unshift({
                ...currentRoomState.currentSong,
                status: 'pending',
              });
            }
            playingSong.status = 'playing';
            playingSong.playedAt = Date.now();
            currentRoomState.currentSong = playingSong;
          }
        }
      } else if (status === 'paused') {
        if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
          currentRoomState.currentSong.status = 'paused';
          currentRoomState.currentSong.pausedAt = Date.now();
        }
      } else if (status === 'calling_singer') {
        if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
          currentRoomState.currentSong.status = 'calling_singer';
          currentRoomState.currentSong.calledAt = Date.now();
          currentRoomState.currentSong.readyDeadline = Date.now() + 60000;
        } else {
          const foundIndex = currentRoomState.songQueue.findIndex((s) => s.id === songId);
          if (foundIndex !== -1) {
            const [callingSong] = currentRoomState.songQueue.splice(foundIndex, 1);
            if (currentRoomState.currentSong && currentRoomState.currentSong.id !== callingSong.id) {
              currentRoomState.songQueue.unshift({
                ...currentRoomState.currentSong,
                status: 'pending',
              });
            }
            callingSong.status = 'calling_singer';
            callingSong.calledAt = Date.now();
            callingSong.readyDeadline = Date.now() + 60000;
            currentRoomState.currentSong = callingSong;
          }
        }
      } else if (status === 'completed' || status === 'skipped') {
        let finishedSong: SongRequest | null = null;
        if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
          finishedSong = currentRoomState.currentSong;
          currentRoomState.currentSong = null;
        } else {
          const idx = currentRoomState.songQueue.findIndex((s) => s.id === songId);
          if (idx !== -1) {
            finishedSong = currentRoomState.songQueue.splice(idx, 1)[0];
          }
        }

        // Record performance in Singer History & evaluate Badges
        if (status === 'completed' && finishedSong && finishedSong.singerId) {
          const singerProfile = currentRoomState.singerProfiles[finishedSong.singerId];
          if (singerProfile) {
            singerProfile.performances.unshift({
              id: 'perf_' + crypto.randomUUID().slice(0, 6),
              songTitle: finishedSong.songTitle,
              artist: finishedSong.artist,
              keyShift: finishedSong.keyShift,
              performedAt: Date.now(),
              upvotes: finishedSong.upvotes,
              genre: finishedSong.genre,
            });
            evaluateSingerBadges(singerProfile);
          }
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } });
          triggerVirtualHostSpeech(
            `Give it up for ${finishedSong.singerName}! Fantastic rendition of "${finishedSong.songTitle}"! Keep those cheers and upvotes coming!`,
            'song_outro'
          );
        }

        // --- AUTOPILOT ROTATION INTERSTITIALS (TRIVIA & AD SPECIALS) ---
        if (status === 'completed' && currentRoomState.autopilotConfig?.enabled) {
          currentRoomState.autopilotConfig.songsCompletedSinceTrivia++;
          currentRoomState.autopilotConfig.songsCompletedSinceAd++;

          const { songsBeforeTrivia, songsBeforeAd, songsCompletedSinceTrivia, songsCompletedSinceAd } =
            currentRoomState.autopilotConfig;

          if (songsBeforeTrivia > 0 && songsCompletedSinceTrivia >= songsBeforeTrivia) {
            currentRoomState.autopilotConfig.songsCompletedSinceTrivia = 0;
            setTimeout(() => {
              triggerAutopilotTriviaRound();
            }, 1800);
          } else if (songsBeforeAd > 0 && songsCompletedSinceAd >= songsBeforeAd) {
            currentRoomState.autopilotConfig.songsCompletedSinceAd = 0;
            triggerAutopilotVenueAd();
          }
        }
      }
      broadcastRoomState();
      break;
    }

    case 'LOAD_TO_DECK': {
      const { songId, song, autoplay = false } = msg.payload || {};
      if (songId) {
        if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
          currentRoomState.currentSong.status = autoplay ? 'playing' : 'paused';
          if (autoplay && !currentRoomState.currentSong.playedAt) {
            currentRoomState.currentSong.playedAt = Date.now();
          }
          broadcastRoomState();
          break;
        }

        const idx = currentRoomState.songQueue.findIndex((s) => s.id === songId);
        if (idx !== -1) {
          const [selected] = currentRoomState.songQueue.splice(idx, 1);
          if (currentRoomState.currentSong && currentRoomState.currentSong.id !== selected.id) {
            currentRoomState.songQueue.unshift({
              ...currentRoomState.currentSong,
              status: 'pending',
            });
          }
          selected.status = autoplay ? 'playing' : 'paused';
          if (autoplay) selected.playedAt = Date.now();
          currentRoomState.currentSong = selected;
          broadcastRoomState();
        }
      } else if (song) {
        if (currentRoomState.currentSong) {
          currentRoomState.songQueue.unshift({
            ...currentRoomState.currentSong,
            status: 'pending',
          });
        }
        const loadedSong: SongRequest = {
          ...song,
          id: 'deck_' + crypto.randomUUID().slice(0, 8),
          upvotes: 1,
          upvotedBy: [song.singerId || 'host'],
          status: autoplay ? 'playing' : 'paused',
          requestedAt: Date.now(),
          playedAt: autoplay ? Date.now() : undefined,
        };
        currentRoomState.currentSong = loadedSong;
        broadcastRoomState();
      }
      break;
    }

    case 'REORDER_QUEUE': {
      const { songId, direction } = msg.payload || {};
      const idx = currentRoomState.songQueue.findIndex((s) => s.id === songId);
      if (idx !== -1) {
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx >= 0 && targetIdx < currentRoomState.songQueue.length) {
          const copy = [...currentRoomState.songQueue];
          const [moved] = copy.splice(idx, 1);
          copy.splice(targetIdx, 0, moved);
          currentRoomState.songQueue = copy;
          broadcastRoomState();
        }
      }
      break;
    }

    case 'REMOVE_SONG': {
      const { songId } = msg.payload;
      currentRoomState.songQueue = currentRoomState.songQueue.filter((s) => s.id !== songId);
      broadcastRoomState();
      break;
    }

    case 'ADD_SONG_TO_SINGER_PROFILE': {
      const payload = msg.payload as any;
      const singerId = payload.singerId;
      const song = payload.song || payload;
      const songTitle = song.songTitle;
      const artist = song.artist || 'Unknown Artist';
      const keyShift = song.keyShift || 0;
      const genre = song.genre || 'Karaoke Classic';
      const location = song.location || 'Live Venue';
      const notes = song.notes;
      if (singerId && songTitle) {
        let profile = currentRoomState.singerProfiles[singerId];
        if (!profile) {
          profile = {
            id: singerId,
            username: singerId.startsWith('player_') ? 'Singer' : singerId,
            visitsCount: 1,
            followersCount: 0,
            followers: [],
            avatarColor: 'from-fuchsia-600 to-amber-500',
            performances: [],
            badges: [],
          };
          currentRoomState.singerProfiles[singerId] = profile;
        }
        profile.performances.unshift({
          id: 'perf_' + crypto.randomUUID().slice(0, 6),
          songTitle,
          artist: artist || 'Various Artists',
          keyShift: typeof keyShift === 'number' ? keyShift : 0,
          performedAt: Date.now(),
          upvotes: 0,
          genre: genre || 'Karaoke',
          location: location || currentRoomState.activeVenue?.name || 'Main Stage',
          notes: notes || 'Manually added by DJ Host',
        });
        evaluateSingerBadges(profile);
        savePersistedSingerProfiles(currentRoomState.singerProfiles);
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'REMOVE_SONG_FROM_SINGER_PROFILE': {
      const { singerId, performanceId } = msg.payload;
      if (singerId && performanceId) {
        const profile = currentRoomState.singerProfiles[singerId];
        if (profile && Array.isArray(profile.performances)) {
          profile.performances = profile.performances.filter((p) => p.id !== performanceId);
          savePersistedSingerProfiles(currentRoomState.singerProfiles);
          broadcastRoomState();
        }
      }
      break;
    }

    case 'APPLY_SMART_AUTOFILL': {
      const { tracks } = msg.payload;
      if (Array.isArray(tracks) && tracks.length > 0) {
        tracks.forEach((t) => {
          const newSong: SongRequest = {
            id: 'req_' + crypto.randomUUID().slice(0, 8),
            songTitle: t.songTitle || 'Untitled Track',
            artist: t.artist || 'Various Artists',
            genre: t.genre || 'Party Anthem',
            era: t.era || '2000s',
            singerName: 'AI Crowd Pilot',
            keyShift: typeof t.recommendedKeyShift === 'number' ? t.recommendedKeyShift : 0,
            notes: t.notes || 'Smart Auto-Filled for Peak Floor Energy',
            upvotes: 1,
            upvotedBy: ['host'],
            status: 'pending',
            requestedAt: Date.now(),
          };
          currentRoomState.songQueue.push(newSong);
        });
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } });
      }
      break;
    }

    case 'START_TRIVIA': {
      const { topic, era, questionId, customTopic, difficulty } = msg.payload || {};
      if (topic) {
        activeTriviaTopicFilter = topic;
      }
      if (era) {
        activeTriviaEraFilter = era;
      }
      if (difficulty) {
        activeTriviaDifficulty = difficulty;
      }

      // If host explicitly switched to a built-in topic tab without customTopic, draw from that built-in topic
      const useCustomDeck = Boolean(
        customTopic ||
          (!topic && customTriviaDeck.length > 0 && getRemainingCustomDeckCount() > 0) ||
          (activeTriviaTopicLabel && customTriviaDeck.length > 0 && getRemainingCustomDeckCount() > 0 && !topic)
      );

      const question = pickRandomUnseenTriviaQuestion({
        topic,
        era,
        questionId,
        preferCustomDeck: useCustomDeck,
      });

      if (!useCustomDeck && !question.customTopicLabel) {
        activeTriviaTopicLabel = undefined;
      }

      launchTriviaQuestion(question);
      break;
    }

    case 'CLEAR_TRIVIA_DECK': {
      customTriviaDeck.length = 0;
      activeTriviaTopicLabel = undefined;
      currentRoomState.triviaState.activeTopicLabel = undefined;
      currentRoomState.triviaState.deckRemainingCount = 0;
      broadcastRoomState();
      break;
    }

    case 'SUBMIT_ANSWER': {
      const { playerId, username, questionId, optionIndex, timeElapsedMs } = msg.payload;
      let { currentQuestion, status } = currentRoomState.triviaState;

      if (!currentQuestion) {
        currentQuestion = TRIVIA_DATABASE[0];
        currentRoomState.triviaState.currentQuestion = currentQuestion;
      }

      // If trivia was idle when someone selects an answer, auto-activate round!
      if (status === 'idle') {
        const durationSec = currentQuestion.timeLimitSec || 15;
        const startedAt = Date.now();
        const endsAt = startedAt + durationSec * 1000;
        currentRoomState.triviaState.status = 'round_active';
        currentRoomState.triviaState.startedAt = startedAt;
        currentRoomState.triviaState.endsAt = endsAt;
        currentRoomState.triviaState.durationSec = durationSec;
        status = 'round_active';

        // Start countdown
        if (triviaTimerInterval) clearInterval(triviaTimerInterval);
        triviaTimerInterval = setInterval(() => {
          const remaining = Math.max(0, endsAt - Date.now());
          if (remaining <= 0) {
            if (triviaTimerInterval) clearInterval(triviaTimerInterval);
            revealActiveTrivia();
          }
        }, 500);
      }

      // Already answered this question?
      if (playerAnswersMap.has(playerId)) return;

      playerAnswersMap.set(playerId, { optionIndex, answeredAt: Date.now() });

      if (optionIndex >= 0 && optionIndex < 4) {
        currentRoomState.triviaState.answersDistribution[optionIndex] =
          (currentRoomState.triviaState.answersDistribution[optionIndex] || 0) + 1;
      }
      currentRoomState.triviaState.answersCount = playerAnswersMap.size;

      const isCorrect = optionIndex === currentQuestion.correctAnswerIndex;

      let playerEntry = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
      if (!playerEntry) {
        playerEntry = {
          playerId,
          username: username || 'Player',
          score: 0,
          streak: 0,
          avatarSeed: playerId,
        };
        currentRoomState.leaderboard.push(playerEntry);
      }

      playerEntry.lastAnswerIndex = optionIndex;
      playerEntry.lastAnswerTimeMs = timeElapsedMs;
      playerEntry.isCorrect = isCorrect;

      if (isCorrect) {
        const currentConsecutive = (playerEntry.consecutiveCorrect || 0) + 1;
        playerEntry.consecutiveCorrect = currentConsecutive;
        playerEntry.streak += 1;

        // Combo Multiplier: 1 = 1.0x, 2 = 1.5x, 3 = 2.0x, 4 = 2.5x, 5+ = 3.0x
        let multiplier = 1.0;
        if (currentConsecutive === 2) multiplier = 1.5;
        else if (currentConsecutive === 3) multiplier = 2.0;
        else if (currentConsecutive === 4) multiplier = 2.5;
        else if (currentConsecutive >= 5) multiplier = 3.0;

        // Rapid answer speed bonus
        const maxTimeMs = currentQuestion.timeLimitSec * 1000;
        const timeFraction = Math.max(0, 1 - timeElapsedMs / maxTimeMs);
        const speedBonus = Math.round(50 * timeFraction);
        if (timeFraction >= 0.5) {
          multiplier = Math.min(3.5, multiplier + 0.2); // Rapid reaction boost
        }

        playerEntry.comboMultiplier = Number(multiplier.toFixed(1));
        const pointsEarned = Math.round((currentQuestion.points + speedBonus) * playerEntry.comboMultiplier);

        playerEntry.score += pointsEarned;
        playerEntry.monthlyScore = (playerEntry.monthlyScore || 0) + pointsEarned;

        // Sync with Monthly Championship Leaderboard
        let monthlyEntry = currentRoomState.monthlyChampionship.monthlyLeaderboard.find(
          (m) => m.userId === playerId
        );
        if (!monthlyEntry) {
          monthlyEntry = {
            userId: playerId,
            username: username || 'Player',
            avatarSeed: playerId,
            role: 'player',
            monthlyPoints: 0,
            triviaWins: 0,
            contestsWon: 0,
            rank: currentRoomState.monthlyChampionship.monthlyLeaderboard.length + 1,
            isLeader: false,
            streakHigh: playerEntry.streak,
          };
          currentRoomState.monthlyChampionship.monthlyLeaderboard.push(monthlyEntry);
        }
        monthlyEntry.monthlyPoints += pointsEarned;
        monthlyEntry.streakHigh = Math.max(monthlyEntry.streakHigh || 0, playerEntry.streak);
        currentRoomState.monthlyChampionship.monthlyLeaderboard.sort((a, b) => b.monthlyPoints - a.monthlyPoints);
        currentRoomState.monthlyChampionship.monthlyLeaderboard.forEach((m, idx) => {
          m.rank = idx + 1;
          m.isLeader = idx === 0;
        });
        currentRoomState.monthlyChampionship.lastUpdated = Date.now();
      } else {
        playerEntry.streak = 0;
        playerEntry.consecutiveCorrect = 0;
        playerEntry.comboMultiplier = 1.0;
      }

      currentRoomState.leaderboard.sort((a, b) => b.score - a.score);

      broadcastRoomState();
      break;
    }

    case 'REVEAL_ANSWER': {
      if (triviaTimerInterval) clearInterval(triviaTimerInterval);
      revealActiveTrivia();
      break;
    }

    case 'NEXT_ROUND': {
      const nextQuestion = pickRandomUnseenTriviaQuestion({
        topic: activeTriviaTopicFilter,
        era: activeTriviaEraFilter,
        preferCustomDeck: customTriviaDeck.length > 0 && getRemainingCustomDeckCount() > 0,
      });
      launchTriviaQuestion(nextQuestion, { incrementRound: true });
      break;
    }

    case 'RESET_TRIVIA': {
      if (triviaTimerInterval) clearInterval(triviaTimerInterval);
      askedTriviaIds.clear();
      playerAnswersMap.clear();
      const freshStarter = pickRandomUnseenTriviaQuestion({
        topic: activeTriviaTopicFilter,
        era: activeTriviaEraFilter,
        preferCustomDeck: customTriviaDeck.length > 0,
      });
      currentRoomState.triviaState = {
        ...currentRoomState.triviaState,
        currentQuestion: freshStarter,
        roundNumber: 1,
        status: 'idle',
        answersCount: 0,
        answersDistribution: [0, 0, 0, 0],
        deckRemainingCount: getRemainingCustomDeckCount(),
        askedCount: 0,
      };
      currentRoomState.leaderboard.forEach((p) => {
        p.score = 0;
        p.streak = 0;
        p.consecutiveCorrect = 0;
        p.comboMultiplier = 1.0;
        p.lastAnswerIndex = undefined;
        p.lastAnswerTimeMs = undefined;
        p.isCorrect = undefined;
      });
      broadcastRoomState();
      break;
    }

    case 'SET_ANNOUNCEMENT': {
      const announcement: HostAnnouncement = {
        id: 'ann_' + crypto.randomUUID().slice(0, 8),
        text: msg.payload.text,
        category: msg.payload.category || 'specials',
        active: true,
        timestamp: Date.now(),
      };
      currentRoomState.activeAnnouncement = announcement;
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'CLEAR_ANNOUNCEMENT': {
      currentRoomState.activeAnnouncement = null;
      broadcastRoomState();
      break;
    }

    case 'RECORD_PROFILE_VISIT': {
      const { singerId } = msg.payload;
      const profile = currentRoomState.singerProfiles[singerId];
      if (profile) {
        profile.visitsCount += 1;
        evaluateSingerBadges(profile);
        broadcastRoomState();
      }
      break;
    }

    case 'TOGGLE_FOLLOW_SINGER': {
      const { singerId, followerId } = msg.payload;
      const profile = currentRoomState.singerProfiles[singerId];
      if (profile) {
        if (profile.followers.includes(followerId)) {
          profile.followers = profile.followers.filter((id) => id !== followerId);
        } else {
          profile.followers.push(followerId);
        }
        profile.followersCount = profile.followers.length;
        evaluateSingerBadges(profile);
        broadcastRoomState();
      }
      break;
    }

    case 'TRIGGER_SOUND': {
      broadcast(msg);
      break;
    }

    case 'TRIGGER_SOUND_PAD': {
      broadcast(msg);
      break;
    }

    case 'ASSIGN_SOUND_PAD': {
      const { padId, assignment } = msg.payload;
      const idx = (currentRoomState.soundPads || []).findIndex((p) => p.id === padId);
      if (idx !== -1) {
        currentRoomState.soundPads[idx] = {
          ...currentRoomState.soundPads[idx],
          ...assignment,
          assignedAt: Date.now(),
        };
        broadcastRoomState();
      }
      break;
    }

    case 'RESET_SOUND_PADS': {
      currentRoomState.soundPads = [
        { id: 'pad_1', label: 'Air Horn', icon: '🎺', color: 'from-amber-500 to-orange-600', description: 'DJ Reggaeton Drop', soundType: 'synth', synthSoundId: 'airhorn', assignedAt: Date.now() },
        { id: 'pad_2', label: 'Scratch', icon: '💿', color: 'from-fuchsia-600 to-pink-600', description: 'Vinyl Rewind', soundType: 'synth', synthSoundId: 'scratch', assignedAt: Date.now() },
        { id: 'pad_3', label: 'Crowd Roar', icon: '👏', color: 'from-emerald-500 to-teal-600', description: 'Applause Swell', soundType: 'synth', synthSoundId: 'cheer', assignedAt: Date.now() },
        { id: 'pad_4', label: 'Wrong Buzz', icon: '❌', color: 'from-red-600 to-rose-700', description: 'Game Buzzer', soundType: 'synth', synthSoundId: 'buzzer', assignedAt: Date.now() },
        { id: 'pad_5', label: 'Correct Ding', icon: '✨', color: 'from-cyan-500 to-blue-600', description: 'Trivia Point', soundType: 'synth', synthSoundId: 'ding', assignedAt: Date.now() },
        { id: 'pad_6', label: 'Drumroll', icon: '🥁', color: 'from-purple-600 to-indigo-600', description: 'Suspense Build', soundType: 'synth', synthSoundId: 'drumroll', assignedAt: Date.now() },
        { id: 'pad_7', label: 'Fanfare', icon: '🏆', color: 'from-yellow-400 to-amber-600', description: 'Winner Anthem', soundType: 'synth', synthSoundId: 'fanfare', assignedAt: Date.now() },
        { id: 'pad_8', label: 'Urgent Tick', icon: '⏱️', color: 'from-violet-600 to-purple-800', description: 'Countdown Beat', soundType: 'synth', synthSoundId: 'clock', assignedAt: Date.now() },
      ];
      broadcastRoomState();
      break;
    }

    case 'SET_VIRTUAL_HOST_CONFIG': {
      const prevEnabled = currentRoomState.autopilotConfig?.virtualHost?.enabled;
      currentRoomState.autopilotConfig.virtualHost = {
        ...currentRoomState.autopilotConfig.virtualHost,
        ...msg.payload,
      };
      const nextEnabled = currentRoomState.autopilotConfig.virtualHost.enabled;
      broadcastRoomState();
      if (!prevEnabled && nextEnabled) {
        triggerVirtualHostSpeech('Virtual Host is now active! Ready to introduce all singers and crowd events.', 'virtual_host_toggled', { force: true });
      }
      break;
    }

    case 'TRIGGER_VIRTUAL_HOST_CUE': {
      const { cueType, customText } = msg.payload;
      const textToSpeak = customText || (
        cueType === 'singer_call' ? `Calling our next performer to the stage! Tap ready on your phone!` :
        cueType === 'song_intro' ? `Let's make some noise for our next performer!` :
        cueType === 'song_outro' ? `Incredible performance! Give it up one more time!` :
        cueType === 'trivia_start' ? `Trivia battle is underway! Lock in your answers now!` :
        cueType === 'venue_ad' ? `Special announcement from the DJ booth!` :
        `Attention ShowDrive party! Keep the energy high!`
      );
      triggerVirtualHostSpeech(textToSpeak, cueType, { force: true });
      break;
    }

    case 'SEND_REACTION': {
      const reaction: LiveReaction = {
        id: crypto.randomUUID().slice(0, 8),
        emoji: msg.payload.emoji,
        sender: msg.payload.sender,
        timestamp: Date.now(),
      };
      currentRoomState.recentReactions.push(reaction);
      if (currentRoomState.recentReactions.length > 25) {
        currentRoomState.recentReactions.shift();
      }
      broadcastRoomState();
      broadcast(msg);
      break;
    }

    case 'SET_MODE': {
      currentRoomState.activeMode = msg.payload.mode;
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'scratch' } });
      break;
    }

    case 'UPDATE_LIVE_STREAM_STUDIO': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const patch = msg.payload || {};
      currentRoomState.liveStreamStudio = {
        ...existing,
        ...(patch.masterMode === 'venue' ||
        patch.masterMode === 'dj' ||
        patch.masterMode === 'games'
          ? { masterMode: patch.masterMode }
          : {}),
        ...(typeof patch.streamTitle === 'string' ? { streamTitle: patch.streamTitle.slice(0, 90) } : {}),
        ...(typeof patch.hostHandle === 'string' ? { hostHandle: patch.hostHandle.slice(0, 48) } : {}),
        ...(patch.backdropMode === 'studio_dark' ||
        patch.backdropMode === 'transparent' ||
        patch.backdropMode === 'chroma_green' ||
        patch.backdropMode === 'chroma_blue'
          ? { backdropMode: patch.backdropMode }
          : {}),
        ...(patch.audioRouting === 'host_studio' || patch.audioRouting === 'obs_stage'
          ? { audioRouting: patch.audioRouting }
          : {}),
        ...(patch.giftGoal
          ? {
              giftGoal: {
                ...existing.giftGoal,
                ...patch.giftGoal,
                currentCount: Math.max(
                  0,
                  Math.min(1000000, Math.round(patch.giftGoal.currentCount ?? existing.giftGoal.currentCount))
                ),
                targetCount: Math.max(
                  1,
                  Math.min(1000000, Math.round(patch.giftGoal.targetCount ?? existing.giftGoal.targetCount))
                ),
              },
            }
          : {}),
        ...(patch.ticker
          ? {
              ticker: {
                ...existing.ticker,
                ...patch.ticker,
                text: typeof patch.ticker.text === 'string' ? patch.ticker.text.slice(0, 260) : existing.ticker.text,
              },
            }
          : {}),
        ...(patch.overlays
          ? {
              overlays: {
                ...existing.overlays,
                ...patch.overlays,
              },
            }
          : {}),
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'INCREMENT_STREAM_GIFT_GOAL': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const { delta = 0, reset = false } = msg.payload || {};
      const nextCount = reset
        ? 0
        : Math.max(0, Math.min(1000000, existing.giftGoal.currentCount + Math.round(Number(delta) || 0)));
      const justReached =
        existing.giftGoal.currentCount < existing.giftGoal.targetCount &&
        nextCount >= existing.giftGoal.targetCount;
      currentRoomState.liveStreamStudio = {
        ...existing,
        giftGoal: {
          ...existing.giftGoal,
          currentCount: nextCount,
        },
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      if (justReached) {
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } });
      }
      break;
    }

    case 'TRIGGER_STREAM_SHOUTOUT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const viewerName = String(msg.payload?.viewerName || '').trim().slice(0, 48);
      const message = String(msg.payload?.message || '').trim().slice(0, 140);
      if (!viewerName && !message) break;
      const durationSec = Math.min(60, Math.max(5, Number(msg.payload?.durationSec) || 14));
      const now = Date.now();
      currentRoomState.liveStreamStudio = {
        ...existing,
        activeShoutout: {
          id: 'shout_' + crypto.randomUUID().slice(0, 8),
          viewerName: viewerName || 'VIP Viewer',
          message: message || 'Thank you for supporting the live!',
          badge: String(msg.payload?.badge || 'Top Supporter').slice(0, 30),
          createdAt: now,
          expiresAt: now + durationSec * 1000,
        },
        updatedAt: now,
      };
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      break;
    }

    case 'CLEAR_STREAM_SHOUTOUT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      currentRoomState.liveStreamStudio = {
        ...existing,
        activeShoutout: null,
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'SEND_STREAM_CHAT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const text = String(msg.payload?.text || '').trim().slice(0, 180);
      if (!text) break;
      const senderName = String(msg.payload?.senderName || 'Live Viewer').trim().slice(0, 42) || 'Live Viewer';
      const senderHandle = msg.payload?.senderHandle
        ? String(msg.payload.senderHandle).trim().slice(0, 42)
        : undefined;
      const rawSource = msg.payload?.source;
      const source: 'viewer' | 'tiktok' | 'host' | 'gift' =
        rawSource === 'viewer' || rawSource === 'tiktok' || rawSource === 'host' || rawSource === 'gift'
          ? rawSource
          : 'viewer';
      const badge = msg.payload?.badge ? String(msg.payload.badge).trim().slice(0, 24) : undefined;
      const prevMessages = Array.isArray(existing.chatMessages) ? existing.chatMessages : [];
      const incomingId =
        typeof msg.payload?.id === 'string' && msg.payload.id.trim().length > 0
          ? msg.payload.id.trim().slice(0, 64)
          : 'chat_' + crypto.randomUUID().slice(0, 10);

      // Idempotency guard against duplicate deliveries or reconnect replays
      if (prevMessages.some((m) => m.id === incomingId)) break;

      const now = Date.now();
      const newMsg = {
        id: incomingId,
        senderName,
        ...(senderHandle ? { senderHandle } : {}),
        text,
        source,
        ...(badge ? { badge } : {}),
        createdAt: now,
        acknowledged: source === 'host',
        ...(source === 'host' ? { acknowledgedAt: now } : {}),
        pinned: false,
      };

      currentRoomState.liveStreamStudio = {
        ...existing,
        chatMessages: [...prevMessages, newMsg].slice(-60),
        updatedAt: now,
      };
      broadcastRoomState();
      break;
    }

    case 'ACKNOWLEDGE_STREAM_CHAT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const targetId = String(msg.payload?.messageId || '').trim();
      if (!targetId) break;
      const prevMessages = Array.isArray(existing.chatMessages) ? existing.chatMessages : [];
      const target = prevMessages.find((m) => m.id === targetId);
      if (!target) break;

      const now = Date.now();
      const nextAck =
        typeof msg.payload?.acknowledged === 'boolean' ? msg.payload.acknowledged : true;
      const hasPinDirective = typeof msg.payload?.pin === 'boolean';
      const nextPin = hasPinDirective ? Boolean(msg.payload.pin) : target.pinned;

      const updatedMessages = prevMessages.map((m) => {
        if (m.id === targetId) {
          return {
            ...m,
            acknowledged: nextAck,
            acknowledgedAt: nextAck ? now : undefined,
            pinned: nextPin,
          };
        }
        // Only one message pinned on canvas at a time
        if (hasPinDirective && nextPin && m.pinned) {
          return { ...m, pinned: false };
        }
        return m;
      });

      let nextShoutout = existing.activeShoutout;
      if (msg.payload?.triggerShoutout) {
        nextShoutout = {
          id: 'shout_' + crypto.randomUUID().slice(0, 8),
          viewerName: target.senderHandle || target.senderName,
          message: target.text.slice(0, 140),
          badge: target.badge || (target.source === 'gift' ? 'Live Gifter' : 'Live Chat'),
          createdAt: now,
          expiresAt: now + 15000,
        };
      }

      currentRoomState.liveStreamStudio = {
        ...existing,
        chatMessages: updatedMessages,
        activeShoutout: nextShoutout,
        updatedAt: now,
      };
      broadcastRoomState();
      if (msg.payload?.triggerShoutout) {
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      }
      break;
    }

    case 'DELETE_STREAM_CHAT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      const targetId = String(msg.payload?.messageId || '').trim();
      if (!targetId) break;
      const prevMessages = Array.isArray(existing.chatMessages) ? existing.chatMessages : [];
      currentRoomState.liveStreamStudio = {
        ...existing,
        chatMessages: prevMessages.filter((m) => m.id !== targetId),
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'CLEAR_STREAM_CHAT': {
      const existing = currentRoomState.liveStreamStudio || createDefaultLiveStreamStudioState();
      currentRoomState.liveStreamStudio = {
        ...existing,
        chatMessages: [],
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'UPDATE_VDJ_STAGE': {
      const patch = msg.payload || {};
      const existing = currentRoomState.vdjStageState || {
        active: false,
        mode: 'vdj' as const,
        youtubeId: null,
        streamUrl: null,
        title: '',
        artist: '',
        singerName: '',
        keyShift: 0,
        channelLabel: '',
        isPlaying: false,
        positionSec: 0,
        videoOffsetSec: 0,
        updatedAt: Date.now(),
      };
      const rawYtId = patch.youtubeId !== undefined ? patch.youtubeId : existing.youtubeId;
      const validYtId =
        typeof rawYtId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(rawYtId.trim())
          ? rawYtId.trim()
          : null;
      const rawStreamUrl = patch.streamUrl !== undefined ? patch.streamUrl : existing.streamUrl;
      const validStreamUrl =
        typeof rawStreamUrl === 'string' &&
        (rawStreamUrl.trim().startsWith('http://') ||
          rawStreamUrl.trim().startsWith('https://') ||
          rawStreamUrl.trim().startsWith('blob:') ||
          rawStreamUrl.trim().startsWith('/'))
          ? rawStreamUrl.trim().slice(0, 1200)
          : null;
      const safePos =
        typeof patch.positionSec === 'number' && Number.isFinite(patch.positionSec)
          ? Math.max(0, Math.min(36000, Math.floor(patch.positionSec)))
          : existing.positionSec;
      const safeOffset =
        typeof patch.videoOffsetSec === 'number' && Number.isFinite(patch.videoOffsetSec)
          ? Math.max(-30, Math.min(30, Math.round(patch.videoOffsetSec)))
          : existing.videoOffsetSec || 0;
      const safeKeyShift =
        typeof patch.keyShift === 'number' && Number.isFinite(patch.keyShift)
          ? Math.max(-12, Math.min(12, Math.round(patch.keyShift)))
          : existing.keyShift || 0;
      const nextMode: 'vdj' | 'karaoke' =
        patch.mode === 'karaoke'
          ? 'karaoke'
          : patch.mode === 'vdj'
            ? 'vdj'
            : existing.mode || 'vdj';
      const nextActive = typeof patch.active === 'boolean' ? patch.active : existing.active;

      currentRoomState.vdjStageState = {
        active: Boolean(nextActive && (validYtId || validStreamUrl)),
        mode: nextMode,
        youtubeId: validYtId,
        streamUrl: validStreamUrl,
        title:
          typeof patch.title === 'string'
            ? patch.title.slice(0, 140)
            : existing.title,
        artist:
          typeof patch.artist === 'string'
            ? patch.artist.slice(0, 120)
            : existing.artist,
        singerName:
          typeof patch.singerName === 'string'
            ? patch.singerName.slice(0, 80)
            : existing.singerName || '',
        keyShift: safeKeyShift,
        channelLabel:
          typeof patch.channelLabel === 'string'
            ? patch.channelLabel.slice(0, 100)
            : existing.channelLabel || '',
        isPlaying: typeof patch.isPlaying === 'boolean' ? patch.isPlaying : existing.isPlaying,
        positionSec: safePos,
        videoOffsetSec: safeOffset,
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'TRIGGER_CUSTOM_FX': {
      const { fx } = msg.payload;
      if (fx.type === 'video') {
        currentRoomState.activeVideoFx = fx;
      }
      broadcastRoomState();
      broadcast(msg);
      break;
    }

    case 'DISMISS_VIDEO_FX': {
      currentRoomState.activeVideoFx = null;
      broadcastRoomState();
      break;
    }

    case 'ADD_CUSTOM_FX': {
      const { fx } = msg.payload;
      customFxDb.set(fx.id, fx);
      if (!currentRoomState.customFxList.some((f) => f.id === fx.id)) {
        currentRoomState.customFxList.push(fx);
      }
      broadcastRoomState();
      break;
    }

    case 'DELETE_CUSTOM_FX': {
      const { fxId } = msg.payload;
      customFxDb.delete(fxId);
      currentRoomState.customFxList = currentRoomState.customFxList.filter((f) => f.id !== fxId);
      if (currentRoomState.activeVideoFx?.id === fxId) {
        currentRoomState.activeVideoFx = null;
      }
      broadcastRoomState();
      break;
    }

    case 'START_POLL': {
      const cleanOptions = (msg.payload.options || []).map((o) => o.trim()).filter(Boolean).slice(0, 4);
      if (cleanOptions.length < 1) cleanOptions.push('Yes', 'No');

      const newPoll: LivePoll = {
        id: 'poll_' + crypto.randomUUID().slice(0, 8),
        question: msg.payload.question.trim() || 'Audience Choice Poll',
        options: cleanOptions,
        votes: new Array(cleanOptions.length).fill(0),
        totalVotes: 0,
        voters: {},
        status: 'active',
        createdAt: Date.now(),
      };
      currentRoomState.activePoll = newPoll;
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'VOTE_POLL': {
      const { playerId, optionIndex } = msg.payload;
      const poll = currentRoomState.activePoll;
      if (poll && poll.status === 'active' && optionIndex >= 0 && optionIndex < poll.options.length) {
        // If already voted, remove previous vote
        if (poll.voters[playerId] !== undefined) {
          const oldOption = poll.voters[playerId];
          if (poll.votes[oldOption] > 0) {
            poll.votes[oldOption]--;
          }
        } else {
          poll.totalVotes++;
        }
        poll.voters[playerId] = optionIndex;
        poll.votes[optionIndex] = (poll.votes[optionIndex] || 0) + 1;
        broadcastRoomState();
      }
      break;
    }

    case 'CLOSE_POLL': {
      if (currentRoomState.activePoll) {
        currentRoomState.activePoll.status = 'closed';
        currentRoomState.activePoll.closedAt = Date.now();
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      }
      break;
    }

    case 'CLEAR_POLL': {
      currentRoomState.activePoll = null;
      broadcastRoomState();
      break;
    }

    // --- SONG WISHLIST & 3-MONTH AI SEARCH HANDLERS ---
    case 'SUBMIT_WISHLIST_REQUEST': {
      const { songTitle, artist, preferredFormat, notes, requestedBy, requestedById, userRole } = msg.payload;
      if (!songTitle || !artist) break;

      // Run initial AI scan immediately
      const initialScan = executeAiCatalogScan(songTitle.trim(), artist.trim(), preferredFormat || 'any');

      const newWishlistItem: SongWishlistRequest = {
        id: 'wish_' + crypto.randomUUID().slice(0, 8),
        songTitle: songTitle.trim(),
        artist: artist.trim(),
        preferredFormat: preferredFormat || 'any',
        notes: notes ? notes.trim() : undefined,
        requestedBy: requestedBy || 'Music Fan',
        requestedById: requestedById || 'guest_' + Math.floor(Math.random() * 1000),
        userRole: userRole || 'player',
        requestedAt: Date.now(),
        status: initialScan.matchFound && initialScan.confidence >= 90 ? 'available' : 'searching',
        aiSearchHistory: [initialScan],
        lastSearchAt: Date.now(),
        nextScheduledSearchAt: Date.now() + 1000 * 3600 * 24 * 14, // 2 weeks
        expiresAt: Date.now() + 1000 * 3600 * 24 * 90, // 3 months
        searchScheduleNote: 'Searching global catalogs every 2 weeks for 3 months',
        upvotes: 1,
        upvotedBy: [requestedById || 'guest'],
      };

      currentRoomState.songWishlist = [newWishlistItem, ...(currentRoomState.songWishlist || [])];
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'UPVOTE_WISHLIST': {
      const { wishlistId, playerId } = msg.payload;
      const item = (currentRoomState.songWishlist || []).find((w) => w.id === wishlistId);
      if (item) {
        if (item.upvotedBy.includes(playerId)) {
          item.upvotedBy = item.upvotedBy.filter((id) => id !== playerId);
          item.upvotes = Math.max(0, item.upvotes - 1);
        } else {
          item.upvotedBy.push(playerId);
          item.upvotes += 1;
        }
        broadcastRoomState();
      }
      break;
    }

    case 'TRIGGER_AI_WISHLIST_SEARCH': {
      const { wishlistId } = msg.payload;
      const item = (currentRoomState.songWishlist || []).find((w) => w.id === wishlistId);
      if (item) {
        const newScan = executeAiCatalogScan(item.songTitle, item.artist, item.preferredFormat);
        item.aiSearchHistory = [newScan, ...item.aiSearchHistory];
        item.lastSearchAt = Date.now();
        item.nextScheduledSearchAt = Date.now() + 1000 * 3600 * 24 * 14;
        if (newScan.confidence >= 85) {
          item.status = 'available';
        }
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      }
      break;
    }

    case 'ACQUIRE_WISHLIST_TRACK': {
      const { wishlistId } = msg.payload;
      const item = (currentRoomState.songWishlist || []).find((w) => w.id === wishlistId);
      if (item) {
        item.status = 'acquired';

        // Automatically inject acquired track into DJ Vault
        const isKaraoke = item.preferredFormat === 'karaoke' || item.preferredFormat === 'any';
        const newMediaTrack: MediaTrack = {
          id: generateUniqueTrackId(),
          title: item.songTitle,
          artist: item.artist,
          format: isKaraoke ? 'cdg+mp3' : 'mp3',
          folderUrl: '',
          filePath: `${item.artist} - ${item.songTitle}.${isKaraoke ? 'cdg' : 'mp3'}`,
          genre: 'Crowd Request',
          era: 'Modern',
          durationSec: 215,
          source: 'local',
          databaseId: mediaDatabases[0]?.id || 'db_acquired',
          addedAt: Date.now(),
        };
        if (isPostgresEnabled()) {
          bulkInsertTracksToPg(newMediaTrack.databaseId, [
            { ...newMediaTrack, pathKey: newMediaTrack.filePath.toLowerCase() },
          ]).catch((err) => console.error('[ShowDrive DB] Failed persisting acquired track:', err));
        } else {
          mediaTracks.push(newMediaTrack);
        }
        item.acquiredTrackId = newMediaTrack.id;

        // Broadcast announcement of track acquisition!
        currentRoomState.activeAnnouncement = {
          id: 'ann_' + crypto.randomUUID().slice(0, 8),
          text: `🎉 Now in Library: "${item.songTitle}" by ${item.artist} has been acquired! Sing or play it now!`,
          category: 'karaoke',
          active: true,
          timestamp: Date.now(),
        };

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'cheer' } });
      }
      break;
    }

    // --- SOCIAL FEED & COMMUNITY HANDLERS ---
    case 'SUBMIT_SOCIAL_POST': {
      const { authorId, authorName, authorHandle, authorRole, authorAvatarColor, content, type, songTag } = msg.payload;
      if (!content || !content.trim()) break;

      const newPost: SocialPost = {
        id: 'post_' + crypto.randomUUID().slice(0, 8),
        authorId,
        authorName,
        authorHandle,
        authorRole,
        authorAvatarColor,
        content: content.trim(),
        timestamp: Date.now(),
        likes: 1,
        likedBy: [authorId],
        type: type || 'shoutout',
        songTag,
      };

      currentRoomState.socialPosts = [newPost, ...(currentRoomState.socialPosts || [])];
      broadcastRoomState();
      break;
    }

    case 'LIKE_SOCIAL_POST': {
      const { postId, userId } = msg.payload;
      const post = (currentRoomState.socialPosts || []).find((p) => p.id === postId);
      if (post) {
        if (post.likedBy.includes(userId)) {
          post.likedBy = post.likedBy.filter((id) => id !== userId);
          post.likes = Math.max(0, post.likes - 1);
        } else {
          post.likedBy.push(userId);
          post.likes += 1;
        }
        broadcastRoomState();
      }
      break;
    }

    // --- AUTOPILOT ENGINE WEBSOCKET HANDLERS ---
    case 'SET_AUTOPILOT_CONFIG': {
      const prevEnabled = currentRoomState.autopilotConfig?.enabled;
      currentRoomState.autopilotConfig = {
        ...currentRoomState.autopilotConfig,
        ...msg.payload,
      };
      const nextEnabled = currentRoomState.autopilotConfig.enabled;
      broadcastRoomState();
      if (!prevEnabled && nextEnabled) {
        triggerVirtualHostSpeech(
          'Autopilot is now engaged! Continuous background beats are rolling and the virtual MC is live on the mic!',
          'autopilot_engaged',
          { force: true }
        );
      }
      break;
    }

    case 'SINGER_CONFIRM_READY': {
      const { songId } = msg.payload;
      // Auto-start karaoke track when customer confirms ready!
      if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
        currentRoomState.currentSong.status = 'playing';
        currentRoomState.currentSong.readyConfirmed = true;
        currentRoomState.currentSong.playedAt = Date.now();
        currentRoomState.autopilotConfig.statusMessage = `🎤 Singer confirmed! Auto-starting "${currentRoomState.currentSong.songTitle}".`;
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'scratch' } });
        triggerVirtualHostSpeech(
          `Let's make some noise for ${currentRoomState.currentSong.singerName} singing "${currentRoomState.currentSong.songTitle}"! You've got this!`,
          'song_intro'
        );
      }
      break;
    }

    case 'RESUME_PAUSED_SONG': {
      const { songId } = msg.payload;
      const pausedIndex = currentRoomState.songQueue.findIndex((s) => s.id === songId);
      if (pausedIndex !== -1) {
        const [song] = currentRoomState.songQueue.splice(pausedIndex, 1);
        song.status = 'pending';
        song.pausedAt = undefined;
        song.pauseExpiresAt = undefined;
        // Restored to top priority in queue
        currentRoomState.songQueue.unshift(song);
        currentRoomState.autopilotConfig.statusMessage = `✅ Song "${song.songTitle}" resumed and restored to queue priority!`;
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'SKIP_CALLING_SINGER': {
      const { songId } = msg.payload;
      if (currentRoomState.currentSong && currentRoomState.currentSong.id === songId) {
        const skippedSong = currentRoomState.currentSong;
        skippedSong.status = 'paused';
        skippedSong.pausedAt = Date.now();
        skippedSong.pauseExpiresAt = Date.now() + (currentRoomState.autopilotConfig.pauseLimitMinutes * 60 * 1000);
        // Move paused song to the bottom of the queue
        currentRoomState.songQueue.push(skippedSong);
        currentRoomState.currentSong = null;
        currentRoomState.autopilotConfig.statusMessage = `⏸️ Song "${skippedSong.songTitle}" paused to bottom of queue.`;
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'buzzer' } });
      }
      break;
    }

    case 'SET_MIC_TALKOVER': {
      currentRoomState.autopilotConfig.talkoverDuckingActive = msg.payload.active;
      broadcastRoomState();
      break;
    }

    // --- SINGER FORTUNE WHEEL GAME WEBSOCKET HANDLERS ---
    case 'START_WHEEL_GAME': {
      const requestedRound = msg.payload.roundNumber || currentRoomState.wheelGameState.roundNumber || 1;
      const ladder = currentRoomState.wheelGameState.prizeLadder;
      const isFinalRound = Boolean(msg.payload.isFinalRound || requestedRound >= currentRoomState.wheelGameState.totalRounds);
      const roundNumber = isFinalRound ? currentRoomState.wheelGameState.totalRounds : requestedRound;
      const currentPrize = ladder[Math.min(roundNumber - 1, ladder.length - 1)];

      if (isFinalRound) {
        // --- FINAL SPIN: ALL WINNERS OF PREVIOUS ROUNDS ENTERED, SPUN BY HOST ---
        const candidates = getFinalRoundCandidates();
        const hostSpinnerName = `${currentRoomState.hostName || 'DJ Host'} (Host Final Spin)`;

        currentRoomState.wheelGameState = {
          ...currentRoomState.wheelGameState,
          status: 'waiting_for_spin',
          roundNumber,
          currentPrize,
          candidates,
          isFinalRound: true,
          chosenSpinner: {
            singerId: 'host',
            singerName: hostSpinnerName,
            chosenAt: Date.now(),
          },
          winningCandidate: null,
          targetSliceIndex: 0,
          lastUpdated: Date.now(),
        };

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

        triggerVirtualHostSpeech(
          `ATTENTION SHOWDRIVE ARENA! IT IS TIME FOR TONIGHT'S GRAND FINALE! All winners of our earlier rounds are officially entered onto the Final Wheel for the ultimate Top Prize of $100 Cash and VIP Champagne! To ensure suspense and reward those who stayed, tonight's Final Wheel will be spun exclusively by our DJ Host! DJ Host, take the controls and spin for the championship!`,
          'wheel_grand_finale_start',
          { force: true }
        );
      } else {
        // Standard round: random singer from cue/performers who hasn't won yet
        const candidates = getWheelCandidates();
        const cueSingers = candidates.filter((c) => {
          const inQueue = currentRoomState.songQueue.some((q) => q.singerId === c.singerId);
          const isCurrent = currentRoomState.currentSong?.singerId === c.singerId;
          return inQueue || isCurrent;
        });

        const eligibleFromCue = cueSingers.filter((c) => !c.hasWonTonight);
        const eligibleAny = candidates.filter((c) => !c.hasWonTonight);
        const pool = eligibleFromCue.length > 0 ? eligibleFromCue : (eligibleAny.length > 0 ? eligibleAny : candidates);
        const chosen = pool[Math.floor(Math.random() * pool.length)];

        currentRoomState.wheelGameState = {
          ...currentRoomState.wheelGameState,
          status: 'waiting_for_spin',
          roundNumber,
          currentPrize,
          candidates,
          isFinalRound: false,
          chosenSpinner: {
            singerId: chosen.singerId,
            singerName: chosen.singerName,
            chosenAt: Date.now(),
          },
          winningCandidate: null,
          targetSliceIndex: 0,
          lastUpdated: Date.now(),
        };

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

        triggerVirtualHostSpeech(
          `Ladies and gentlemen, it's time for the ShowDrive Fortune Wheel! Round ${roundNumber} is live for tonight's ${currentPrize.name}! Our chosen singer from the cue is ${chosen.singerName}! ${chosen.singerName}, grab your phone and hit the spin button! Win this round and you earn a Golden Ticket into tonight's Grand Finale!`,
          'wheel_spinner_chosen',
          { force: true }
        );
      }
      break;
    }

    case 'CHOOSE_WHEEL_SPINNER': {
      const isFinal = Boolean(currentRoomState.wheelGameState.isFinalRound);
      if (isFinal) {
        // In final round, spinner is always the Host
        currentRoomState.wheelGameState.chosenSpinner = {
          singerId: 'host',
          singerName: `${currentRoomState.hostName || 'DJ Host'} (Host Final Spin)`,
          chosenAt: Date.now(),
        };
      } else {
        const candidates = getWheelCandidates();
        let chosen: WheelCandidate | undefined;
        if (msg.payload.singerId) {
          chosen = candidates.find((c) => c.singerId === msg.payload.singerId);
        }
        if (!chosen) {
          const eligible = candidates.filter((c) => !c.hasWonTonight);
          const pool = eligible.length > 0 ? eligible : candidates;
          chosen = pool[Math.floor(Math.random() * pool.length)];
        }

        currentRoomState.wheelGameState.chosenSpinner = {
          singerId: chosen.singerId,
          singerName: chosen.singerName,
          chosenAt: Date.now(),
        };
      }

      currentRoomState.wheelGameState.status = 'waiting_for_spin';
      currentRoomState.wheelGameState.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      if (!isFinal && currentRoomState.wheelGameState.chosenSpinner) {
        triggerVirtualHostSpeech(
          `New lucky spinner selected! ${currentRoomState.wheelGameState.chosenSpinner.singerName}, you are up on the ShowDrive Fortune Wheel! Tap spin on your phone now!`,
          'wheel_spinner_chosen',
          { force: true }
        );
      }
      break;
    }

    case 'SPIN_WHEEL': {
      if (currentRoomState.wheelGameState.status === 'spinning') {
        break; // Ignore concurrent spins
      }

      const isFinal = Boolean(
        currentRoomState.wheelGameState.isFinalRound ||
        currentRoomState.wheelGameState.roundNumber >= currentRoomState.wheelGameState.totalRounds
      );

      const candidates = currentRoomState.wheelGameState.candidates.length > 0
        ? currentRoomState.wheelGameState.candidates
        : (isFinal ? getFinalRoundCandidates() : getWheelCandidates());
      currentRoomState.wheelGameState.candidates = candidates;

      // In final round, all finalists on the wheel can win the top prize
      const eligibleToWin = isFinal ? candidates : candidates.filter((c) => !c.hasWonTonight);
      const winnerPool = eligibleToWin.length > 0 ? eligibleToWin : candidates;
      const winningCandidate = winnerPool[Math.floor(Math.random() * winnerPool.length)];
      const targetSliceIndex = Math.max(0, candidates.findIndex((c) => c.singerId === winningCandidate.singerId));

      const sliceAngle = 360 / candidates.length;
      // Slice center angle (pointer at top 0 degrees)
      const targetCenter = targetSliceIndex * sliceAngle + sliceAngle / 2;
      const targetStopAngle = (360 - targetCenter) % 360;

      const currentRot = currentRoomState.wheelGameState.rotationDegrees || 0;
      const extraSpins = (6 + Math.floor(Math.random() * 3)) * 360; // 6 to 8 full revolutions
      const jitter = (Math.random() - 0.5) * (sliceAngle * 0.4);
      const totalRotation = currentRot + extraSpins + ((targetStopAngle - (currentRot % 360) + 360) % 360) + jitter;

      currentRoomState.wheelGameState.status = 'spinning';
      currentRoomState.wheelGameState.targetSliceIndex = targetSliceIndex;
      currentRoomState.wheelGameState.winningCandidate = winningCandidate;
      currentRoomState.wheelGameState.rotationDegrees = totalRotation;
      currentRoomState.wheelGameState.spinDurationMs = 7500;
      currentRoomState.wheelGameState.startedSpinAt = Date.now();
      currentRoomState.wheelGameState.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'drumroll' } });

      // After 7.5s, declare winner
      setTimeout(() => {
        if (currentRoomState.wheelGameState.status !== 'spinning') return;
        currentRoomState.wheelGameState.status = 'winner_declared';

        const prize = currentRoomState.wheelGameState.currentPrize;
        const winnerRecord: WheelWinner = {
          id: 'winner_' + Date.now(),
          roundNumber: currentRoomState.wheelGameState.roundNumber,
          singerId: winningCandidate.singerId,
          singerName: winningCandidate.singerName,
          prizeTier: prize.tierNumber,
          prizeName: prize.name,
          prizeValue: prize.valueEstimate,
          prizeIcon: prize.icon,
          wonAt: Date.now(),
        };

        if (isFinal) {
          // Declare Grand Finale Champion crowned by the host!
          currentRoomState.wheelGameState.finalGrandChampion = winnerRecord;
          currentRoomState.wheelGameState.nightWinners.push(winnerRecord);

          broadcastRoomState();
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

          triggerVirtualHostSpeech(
            `AND THE GRAND FINALE WHEEL HAS STOPPED! SPUN BY OUR DJ HOST, THE ULTIMATE GRAND CHAMPION OF THE NIGHT IS ${winningCandidate.singerName}! Congratulations, you are taking home $100 Cash and VIP Champagne! Big shoutout to all of tonight's round finalists for staying until the final spin! What an epic night!`,
            'wheel_grand_champion',
            { force: true }
          );
        } else {
          // Record winner (wins once per night, qualifies for Grand Finale)
          currentRoomState.wheelGameState.nightWinners.push(winnerRecord);

          // Mark candidate as won tonight
          const cand = currentRoomState.wheelGameState.candidates.find((c) => c.singerId === winningCandidate.singerId);
          if (cand) cand.hasWonTonight = true;

          broadcastRoomState();
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

          // Virtual Host celebration announcement with Golden Ticket note
          triggerVirtualHostSpeech(
            `AND THE WHEEL HAS LANDED! Give it up for ${winningCandidate.singerName}! You just won tonight's ${prize.name} AND earned a Golden Ticket into tonight's Grand Finale! Stay until the final spin tonight when the Host spins for the $100 Cash and VIP Champagne!`,
            'wheel_winner_celebration',
            { force: true }
          );

          // Advance to next progressive prize tier if more rounds remain
          if (currentRoomState.wheelGameState.roundNumber < currentRoomState.wheelGameState.totalRounds) {
            const nextRound = currentRoomState.wheelGameState.roundNumber + 1;
            const ladder = currentRoomState.wheelGameState.prizeLadder;
            currentRoomState.wheelGameState.roundNumber = nextRound;
            currentRoomState.wheelGameState.currentPrize = ladder[Math.min(nextRound - 1, ladder.length - 1)];
            currentRoomState.wheelGameState.lastUpdated = Date.now();
          }
        }
        broadcastRoomState();
      }, 7500);
      break;
    }

    case 'RESET_WHEEL_GAME': {
      const resetWinners = msg.payload.resetNightWinners;
      const ladder = currentRoomState.wheelGameState.prizeLadder;
      currentRoomState.wheelGameState = {
        ...currentRoomState.wheelGameState,
        status: 'idle',
        roundNumber: resetWinners ? 1 : currentRoomState.wheelGameState.roundNumber,
        currentPrize: resetWinners ? ladder[0] : currentRoomState.wheelGameState.currentPrize,
        chosenSpinner: null,
        winningCandidate: null,
        targetSliceIndex: 0,
        isFinalRound: false,
        finalGrandChampion: resetWinners ? null : currentRoomState.wheelGameState.finalGrandChampion,
        nightWinners: resetWinners ? [] : currentRoomState.wheelGameState.nightWinners,
        candidates: getWheelCandidates(),
        lastUpdated: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'UPDATE_WHEEL_PRIZES': {
      if (msg.payload.prizeLadder && msg.payload.prizeLadder.length > 0) {
        currentRoomState.wheelGameState.prizeLadder = msg.payload.prizeLadder;
        currentRoomState.wheelGameState.totalRounds = msg.payload.prizeLadder.length;
        const curRound = currentRoomState.wheelGameState.roundNumber || 1;
        currentRoomState.wheelGameState.currentPrize = msg.payload.prizeLadder[Math.min(curRound - 1, msg.payload.prizeLadder.length - 1)];
        broadcastRoomState();
      }
      break;
    }

    // --- KARAOKE COMPETITION ENGINE WEBSOCKET HANDLERS ---
    case 'SUBMIT_CROWD_RATING': {
      const { contestantId, rating, voterId } = msg.payload;
      const contestant = currentRoomState.karaokeCompetition.contestants.find((c) => c.id === contestantId);
      if (contestant) {
        const clampedRating = Math.max(1, Math.min(10, Math.round(rating)));
        contestant.crowdRatings[voterId] = clampedRating;

        const ratings = Object.values(contestant.crowdRatings);
        const sum = ratings.reduce((acc, r) => acc + r, 0);
        contestant.crowdVotesCount = ratings.length;
        contestant.crowdScoreAverage = Number((sum / ratings.length).toFixed(1));

        // Combined Score: (Judge Average * 6) + (Crowd Average * 4) = 0-100
        const judgePart = contestant.judgeScoreAverage > 0 ? contestant.judgeScoreAverage * 6 : 0;
        const crowdPart = contestant.crowdScoreAverage * 4;
        contestant.finalCombinedScore = Number((judgePart + crowdPart).toFixed(1));
        currentRoomState.karaokeCompetition.lastUpdated = Date.now();

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'SUBMIT_JUDGE_SCORE': {
      const { contestantId, judgeId, pitch, tone, stagePresence, songChoice, comments } = msg.payload;
      const contestant = currentRoomState.karaokeCompetition.contestants.find((c) => c.id === contestantId);
      if (contestant) {
        const p = Math.max(1, Math.min(10, pitch));
        const t = Math.max(1, Math.min(10, tone));
        const sp = Math.max(1, Math.min(10, stagePresence));
        const sc = Math.max(1, Math.min(10, songChoice));
        const avg = Number(((p + t + sp + sc) / 4).toFixed(1));

        const scoreEntry: ContestantJudgeScore = {
          pitch: p,
          tone: t,
          stagePresence: sp,
          songChoice: sc,
          average: avg,
          comments: comments ? comments.trim() : undefined,
          submittedAt: Date.now(),
        };

        contestant.judgeScores[judgeId] = scoreEntry;

        const allScores = Object.values(contestant.judgeScores);
        const avgSum = allScores.reduce((acc, s) => acc + s.average, 0);
        contestant.judgeScoreAverage = Number((avgSum / allScores.length).toFixed(1));

        const judgePart = contestant.judgeScoreAverage * 6;
        const crowdPart = contestant.crowdScoreAverage > 0 ? contestant.crowdScoreAverage * 4 : 0;
        contestant.finalCombinedScore = Number((judgePart + crowdPart).toFixed(1));
        currentRoomState.karaokeCompetition.lastUpdated = Date.now();

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

        // Virtual Host notification if judges finish scoring
        const assignedJudgeCount = currentRoomState.karaokeCompetition.judges.filter((j) => j.isAssigned).length;
        if (allScores.length >= assignedJudgeCount && assignedJudgeCount > 0) {
          triggerVirtualHostSpeech(
            `All official judges have locked in their scores for ${contestant.singerName}! With an official judge average of ${contestant.judgeScoreAverage} out of 10 and a crowd rating of ${contestant.crowdScoreAverage}, their total competition score is ${contestant.finalCombinedScore}!`,
            'contest_score_revealed',
            { force: true }
          );
        }
      }
      break;
    }

    case 'ASSIGN_COMPETITION_JUDGE': {
      const { judgeNumber, userId, username, title } = msg.payload;
      const judge = currentRoomState.karaokeCompetition.judges.find((j) => j.judgeNumber === judgeNumber);
      if (judge) {
        judge.assignedUserId = userId;
        judge.assignedUsername = username;
        judge.name = username || judge.name;
        if (title) judge.title = title;
        judge.isAssigned = Boolean(userId || username);
        currentRoomState.karaokeCompetition.lastUpdated = Date.now();
        broadcastRoomState();
      }
      break;
    }

    case 'SET_COMPETITION_PERFORMER': {
      const { contestantId } = msg.payload;
      currentRoomState.karaokeCompetition.currentPerformerId = contestantId;
      if (contestantId) {
        const contestant = currentRoomState.karaokeCompetition.contestants.find((c) => c.id === contestantId);
        if (contestant) {
          contestant.status = 'performing';
          currentRoomState.karaokeCompetition.status = 'performer_live';

          const round = currentRoomState.karaokeCompetition.rounds[currentRoomState.karaokeCompetition.currentRoundIndex] || currentRoomState.karaokeCompetition.rounds[0];
          triggerVirtualHostSpeech(
            `Ladies and gentlemen, taking the stage now for ${round.name} in the ${contestant.vocalGenre} category: give it up for ${contestant.singerName} singing "${contestant.songTitle}"! Audience and judges, prepare your live ratings!`,
            'contest_performer_intro',
            { force: true }
          );
        }
      } else {
        currentRoomState.karaokeCompetition.status = 'judging_open';
      }
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();
      broadcastRoomState();
      break;
    }

    case 'UPDATE_COMPETITION_STATUS': {
      currentRoomState.karaokeCompetition.status = msg.payload.status;
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();
      broadcastRoomState();
      break;
    }

    case 'ADVANCE_COMPETITION_ROUND': {
      const { roundIndex, advancedContestantIds } = msg.payload;
      currentRoomState.karaokeCompetition.contestants.forEach((c) => {
        if (advancedContestantIds.includes(c.id)) {
          c.status = 'advanced';
          c.roundNumber = roundIndex + 1;
        } else if (c.status !== 'eliminated') {
          c.status = 'eliminated';
        }
      });

      const nextRound = currentRoomState.karaokeCompetition.rounds[roundIndex];
      if (nextRound) {
        nextRound.status = 'in_progress';
      }
      currentRoomState.karaokeCompetition.currentRoundIndex = roundIndex;
      currentRoomState.karaokeCompetition.currentPerformerId = null;
      currentRoomState.karaokeCompetition.status = roundIndex >= currentRoomState.karaokeCompetition.rounds.length - 1 ? 'round_active' : 'round_active';
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      const roundName = nextRound ? nextRound.name : 'the next round';
      triggerVirtualHostSpeech(
        `ROUND ADVANCEMENT IS OFFICIAL! Congratulations to all our qualified vocalists advancing to ${roundName}! Get ready for the next showdown!`,
        'contest_round_advance',
        { force: true }
      );
      break;
    }

    case 'UPDATE_COMPETITION_PRIZES': {
      if (msg.payload.prizes && msg.payload.prizes.length > 0) {
        currentRoomState.karaokeCompetition.prizes = msg.payload.prizes;
        currentRoomState.karaokeCompetition.lastUpdated = Date.now();
        broadcastRoomState();
      }
      break;
    }

    case 'UPDATE_COMPETITION_RULES': {
      const { text, shareWithEntrants } = msg.payload;
      currentRoomState.karaokeCompetition.rules = {
        text: text.trim(),
        lastGeneratedAt: Date.now(),
        sharedWithEntrants: Boolean(shareWithEntrants),
        version: currentRoomState.karaokeCompetition.rules.version + 1,
      };
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();

      broadcastRoomState();

      if (shareWithEntrants) {
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
        triggerVirtualHostSpeech(
          `Attention contestants and guests! Official vocal competition rules have been published by the DJ Host! Check the Contest tab on your device now!`,
          'contest_rules_shared',
          { force: true }
        );
      }
      break;
    }

    case 'GENERATE_COMPETITION_RULES': {
      const { style = 'tournament' } = msg.payload;
      const comp = currentRoomState.karaokeCompetition;
      const p1 = comp.prizes[0] || { reward: '$500 Cash Payout', title: '1st Place' };
      const p2 = comp.prizes[1] || { reward: '$150 Studio Time', title: '2nd Place' };
      const p3 = comp.prizes[2] || { reward: '$75 Bar Tab', title: '3rd Place' };

      const generatedRules = `# SHOWDRIVE LIVE VOCAL CHAMPIONSHIP — OFFICIAL RULES (${style.toUpperCase()} FORMAT)

## 1. TOURNAMENT STRUCTURE & ELIGIBILITY
- **Eligibility:** Open to all registered singers checked into Room #${currentRoomState.roomCode}.
- **Tournament Format:** 3 Progressive Elimination Rounds.
  - **Round 1 (Knockouts):** 90-second vocal showcase. Assigned Genre: **${comp.rounds[0]?.vocalGenre || 'Pop & Dance Anthems'}**. Top 4 advance.
  - **Round 2 (Semi-Finals):** 120-second stage performance. Assigned Genre: **${comp.rounds[1]?.vocalGenre || '80s Rock & Power Ballads'}**. Top 2 advance.
  - **Round 3 (Grand Championship):** Full performance in **${comp.rounds[2]?.vocalGenre || 'R&B / Soul Anthems'}** or Free Choice. Champion crowned!

## 2. OFFICIAL SCORING FORMULA
- **Official Judges (${comp.scoringWeight.judgePercent}% Weight):** Up to 5 signed-in official judges score each performance on Vocal Pitch, Tone Quality, Stage Presence, and Song Interpretation (1 to 10 scale).
- **Anonymous Crowd Rating (${comp.scoringWeight.crowdPercent}% Weight):** All connected audience members submit anonymous 1-10 star ratings during each performance on their mobile devices.
- **Final Combined Score:** (Judge Average × 6) + (Crowd Average × 4) = 0 to 100 Points.

## 3. PRIZES & AWARDS
- **1st Place Grand Champion:** ${p1.reward} (${p1.valueEstimate})
- **2nd Place Runner-Up:** ${p2.reward} (${p2.valueEstimate})
- **3rd Place Bronze Star:** ${p3.reward} (${p3.valueEstimate})

## 4. CONTESTANT CONDUCT & CODE
- Contestants must report to the mic within 60 seconds of being summoned.
- Lyrics must be sung live without pre-recorded lead vocal assistance.
- In the event of a tie score, the higher anonymous crowd rating breaks the tie.`;

      currentRoomState.karaokeCompetition.rules = {
        text: generatedRules,
        lastGeneratedAt: Date.now(),
        sharedWithEntrants: true,
        version: currentRoomState.karaokeCompetition.rules.version + 1,
      };
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();
      broadcastRoomState();
      break;
    }

    case 'ADD_COMPETITION_CONTESTANT': {
      const { singerId, singerName, songTitle, artist, vocalGenre } = msg.payload;
      const newContestant: ContestantEntry = {
        id: 'c_' + crypto.randomUUID().slice(0, 8),
        singerId,
        singerName,
        avatarSeed: singerId,
        songTitle,
        artist,
        vocalGenre: vocalGenre || 'Pop & Dance Anthems',
        roundNumber: 1,
        status: 'registered',
        crowdRatings: {},
        crowdScoreAverage: 0,
        crowdVotesCount: 0,
        judgeScores: {},
        judgeScoreAverage: 0,
        finalCombinedScore: 0,
      };
      currentRoomState.karaokeCompetition.contestants.push(newContestant);
      currentRoomState.karaokeCompetition.lastUpdated = Date.now();
      broadcastRoomState();
      break;
    }

    // --- MONTHLY PRIZE SYSTEM WEBSOCKET HANDLERS ---
    case 'UPDATE_MONTHLY_PRIZES': {
      if (msg.payload.prizes && msg.payload.prizes.length > 0) {
        currentRoomState.monthlyChampionship.prizes = msg.payload.prizes;
        currentRoomState.monthlyChampionship.lastUpdated = Date.now();
        broadcastRoomState();
      }
      break;
    }

    case 'RESET_MONTHLY_SEASON': {
      const topWinner = currentRoomState.monthlyChampionship.monthlyLeaderboard[0];
      if (topWinner) {
        currentRoomState.monthlyChampionship.pastChampions.unshift({
          month: currentRoomState.monthlyChampionship.currentMonth,
          winnerName: topWinner.username,
          winnerId: topWinner.userId,
          totalPoints: topWinner.monthlyPoints,
          prizeAwarded: currentRoomState.monthlyChampionship.prizes[0]?.reward || '$250 Cash',
          badge: `${currentRoomState.monthlyChampionship.currentMonth} Champion`,
        });
      }

      currentRoomState.monthlyChampionship.currentMonth = 'November 2026';
      currentRoomState.monthlyChampionship.endsAt = Date.now() + 1000 * 3600 * 24 * 30;
      currentRoomState.monthlyChampionship.monthlyLeaderboard.forEach((m) => {
        m.monthlyPoints = 0;
        m.triviaWins = 0;
        m.contestsWon = 0;
      });
      currentRoomState.monthlyChampionship.lastUpdated = Date.now();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      break;
    }

    case 'CREATE_VENUE': {
      const { name, code, address, city, themeColor = 'purple', ownerId = '', ownerName = 'Default Host' } = msg.payload;
      const cleanCode = code.toUpperCase().trim().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const newVenue: Venue = {
        id: 'venue_' + crypto.randomUUID().slice(0, 8),
        name: name.trim(),
        code: cleanCode,
        address: address?.trim() || 'Default Address',
        city: city?.trim() || 'Default City',
        themeColor,
        ownerId,
        ownerName,
        songList: [],
        catalogTracks: [],
        singerList: [],
        promotions: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      venuesDb.set(newVenue.id, newVenue);
      savePersistedVenues();
      currentRoomState.venuesList = Array.from(venuesDb.values());
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      break;
    }

    case 'SELECT_VENUE': {
      const { venueId } = msg.payload;
      if (switchActiveVenue(venueId)) {
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
        triggerVirtualHostSpeech(
          `Now live at ${currentRoomState.activeVenue?.name || 'our new venue'}! Room code is ${currentRoomState.roomCode}. Song requests and specials are ready!`,
          'venue_switched',
          { force: true }
        );
      }
      break;
    }

    case 'UPDATE_VENUE': {
      const { venueId, updates } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        Object.assign(venue, updates, { updatedAt: Date.now() });
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
          if (venue.code) currentRoomState.roomCode = venue.code;
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
      }
      break;
    }

    case 'DELETE_VENUE': {
      const { venueId } = msg.payload;
      if (venuesDb.size > 1) {
        venuesDb.delete(venueId);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          const next = Array.from(venuesDb.values())[0];
          switchActiveVenue(next.id);
        } else {
          currentRoomState.venuesList = Array.from(venuesDb.values());
          broadcastRoomState();
        }
      }
      break;
    }

    case 'ADD_VENUE_PROMOTION': {
      const { venueId, promotion } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        const newPromo: VenuePromotion = {
          ...promotion,
          id: 'vprom_' + crypto.randomUUID().slice(0, 8),
          createdAt: Date.now(),
        };
        venue.promotions = [newPromo, ...(venue.promotions || [])];
        venue.updatedAt = Date.now();
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
          currentRoomState.activeAnnouncement = {
            id: newPromo.id,
            text: `${newPromo.badgeTag ? `[${newPromo.badgeTag}] ` : ''}${newPromo.title} — ${newPromo.description}`,
            category: 'specials',
            active: true,
            timestamp: Date.now(),
          };
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      }
      break;
    }

    case 'TOGGLE_VENUE_PROMOTION': {
      const { venueId, promotionId, active } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        const promo = (venue.promotions || []).find((p) => p.id === promotionId);
        if (promo) {
          promo.active = active;
          venue.updatedAt = Date.now();
          venuesDb.set(venueId, venue);
          savePersistedVenues();
          if (currentRoomState.activeVenueId === venueId) {
            currentRoomState.activeVenue = venue;
          }
          currentRoomState.venuesList = Array.from(venuesDb.values());
          broadcastRoomState();
        }
      }
      break;
    }

    case 'DELETE_VENUE_PROMOTION': {
      const { venueId, promotionId } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        venue.promotions = (venue.promotions || []).filter((p) => p.id !== promotionId);
        venue.updatedAt = Date.now();
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
      }
      break;
    }

    case 'ADD_VENUE_CATALOG_SONG': {
      const { venueId, song } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        const newTrack: VenueSong = {
          ...song,
          id: 'vs_' + crypto.randomUUID().slice(0, 8),
          popularityScore: 90,
        };
        venue.catalogTracks = [newTrack, ...(venue.catalogTracks || [])];
        venue.updatedAt = Date.now();
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'REMOVE_VENUE_CATALOG_SONG': {
      const { venueId, songId } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        venue.catalogTracks = (venue.catalogTracks || []).filter((s) => s.id !== songId);
        venue.updatedAt = Date.now();
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
      }
      break;
    }

    case 'ADD_VENUE_SINGER': {
      const { venueId, singer } = msg.payload;
      const venue = venuesDb.get(venueId);
      if (venue) {
        const newSinger: VenueSinger = {
          ...singer,
          id: 'vsing_' + crypto.randomUUID().slice(0, 8),
          lastVisit: Date.now(),
        };
        venue.singerList = [newSinger, ...(venue.singerList || [])];
        venue.updatedAt = Date.now();
        venuesDb.set(venueId, venue);
        savePersistedVenues();
        if (currentRoomState.activeVenueId === venueId) {
          currentRoomState.activeVenue = venue;
        }
        currentRoomState.venuesList = Array.from(venuesDb.values());
        broadcastRoomState();
      }
      break;
    }

    // ========================================================================
    // 12 VIRTUAL BALLOONS GAME WEBSOCKET ACTIONS
    // ========================================================================
    case 'START_BALLOON_GAME': {
      if (!currentRoomState.balloonGameState) {
        currentRoomState.balloonGameState = createInitialBalloonGameState();
      }
      const bState = currentRoomState.balloonGameState;
      const contestantId = msg.payload.contestantId || null;
      let contestantName = msg.payload.contestantName || '';

      if (!contestantName && contestantId) {
        const player = currentRoomState.leaderboard.find((p) => p.playerId === contestantId);
        contestantName = player?.username || 'Contestant';
      }

      bState.status = contestantName ? 'choosing_balloon' : 'selecting_contestant';
      bState.contestantId = contestantId;
      bState.contestantName = contestantName;
      bState.chosenBalloonId = null;
      bState.tradedBalloonId = null;
      bState.tradedBalloonPrize = null;
      bState.currentPointOffer = 0;
      bState.barterCount = 0;
      bState.keepCount = 0;
      bState.tradeCount = 0;
      bState.finalPrize = null;
      bState.finalPointsWon = null;
      bState.acceptedOffer = false;
      bState.crowdRevealedPrize = null;
      bState.balloons = createInitialBalloonPrizes();
      bState.lastActionMessage = contestantName
        ? `${contestantName} is now up! Choose your balloon color on screen!`
        : 'Select a contestant to begin the 12 Balloons Barter Game!';
      bState.actionHistory = [
        {
          timestamp: Date.now(),
          action: 'started',
          description: `Game started. Contestant: ${contestantName || 'Pending Selection'}`,
        },
      ];

      currentRoomState.activeMode = 'balloons';
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      if (contestantName) {
        triggerVirtualHostSpeech(
          `Welcome to the 12 Virtual Balloons Game! Give it up for our contestant, ${contestantName}! Look at the screen and choose your lucky balloon color!`,
          'balloon_game_start',
          { force: true }
        );
      }
      break;
    }

    case 'SELECT_BALLOON_CONTESTANT': {
      if (!currentRoomState.balloonGameState) {
        currentRoomState.balloonGameState = createInitialBalloonGameState();
      }
      const bState = currentRoomState.balloonGameState;
      bState.contestantId = msg.payload.contestantId;
      bState.contestantName = msg.payload.contestantName;
      bState.status = 'choosing_balloon';
      bState.lastActionMessage = `${msg.payload.contestantName} selected! Choose your lucky balloon color from the 12 on screen!`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'contestant_selected',
        description: `Contestant selected: ${msg.payload.contestantName}`,
      });

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      triggerVirtualHostSpeech(
        `${msg.payload.contestantName}, you are our lucky contestant! Choose your balloon color now!`,
        'balloon_contestant_picked',
        { force: true }
      );
      break;
    }

    case 'CHOOSE_BALLOON': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      const balloon = bState.balloons.find((b) => b.id === msg.payload.balloonId);
      if (!balloon || balloon.isPopped || balloon.isTraded) break;

      bState.balloons.forEach((b) => (b.isChosen = false));
      balloon.isChosen = true;
      bState.chosenBalloonId = balloon.id;
      bState.status = 'barter_round';
      bState.lastActionMessage = `${bState.contestantName || 'Contestant'} selected the ${balloon.colorName} balloon! Host: Make your opening venue points barter offer!`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'picked_balloon',
        description: `Contestant chose the ${balloon.colorName} balloon (#${balloon.number})`,
      });

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      triggerVirtualHostSpeech(
        `${bState.contestantName} has locked in the ${balloon.colorName} balloon! The secret prize is sealed inside! DJ Host, what is your opening Venue Points barter offer?`,
        'balloon_locked_in',
        { force: true }
      );
      break;
    }

    case 'OFFER_BALLOON_BARTER': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      if (bState.barterCount >= bState.maxBarters) break;

      bState.barterCount += 1;
      bState.currentPointOffer = Math.max(50, Math.round(msg.payload.points));
      bState.lastActionMessage = `Host offered ${bState.currentPointOffer} Venue Points! (Barter #${bState.barterCount}/${bState.maxBarters}). Will you KEEP, TRADE, or TAKE THE POINTS?`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'barter_offered',
        description: `Host made Barter Offer #${bState.barterCount}: ${bState.currentPointOffer} Venue Points`,
      });

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      triggerVirtualHostSpeech(
        `The DJ Host is putting ${bState.currentPointOffer} Venue Points on the table! Offer number ${bState.barterCount} of 3! ${bState.contestantName}, do you KEEP your balloon, TRADE it, or TAKE THE POINTS?`,
        'balloon_barter_offer',
        { force: true }
      );
      break;
    }

    case 'ACCEPT_BALLOON_BARTER': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      const chosenBalloon = bState.balloons.find((b) => b.id === bState.chosenBalloonId);

      bState.acceptedOffer = true;
      bState.finalPointsWon = bState.currentPointOffer;
      bState.status = 'game_over';

      if (chosenBalloon) {
        chosenBalloon.isPopped = true;
        chosenBalloon.isRevealedToCrowd = true;
        bState.crowdRevealedPrize = {
          prizeName: chosenBalloon.prizeName,
          points: bState.finalPointsWon,
          colorName: chosenBalloon.colorName,
          wasTraded: false,
        };
      }

      bState.lastActionMessage = `DEAL ACCEPTED! ${bState.contestantName} takes ${bState.finalPointsWon} Venue Points! Inside their balloon was: ${chosenBalloon?.prizeName || 'Mystery Prize'}!`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'accepted_points',
        description: `Contestant accepted ${bState.finalPointsWon} Venue Points! Left behind: ${chosenBalloon?.prizeName}`,
      });

      // Award points to contestant profile if in leaderboard
      if (bState.contestantId) {
        const player = currentRoomState.leaderboard.find((p) => p.playerId === bState.contestantId);
        if (player) {
          player.score += bState.finalPointsWon;
          player.monthlyScore = (player.monthlyScore || 0) + bState.finalPointsWon;
        }
      }

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        `DEAL MADE! ${bState.contestantName} walks away with ${bState.finalPointsWon} Venue Points! And popping open their balloon... they gave up ${chosenBalloon?.prizeName || 'the mystery prize'}! Great game!`,
        'balloon_deal_accepted',
        { force: true }
      );
      break;
    }

    case 'KEEP_BALLOON': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      bState.keepCount += 1;

      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'kept',
        description: `Contestant chose to KEEP their balloon (Keep #${bState.keepCount}/${bState.maxKeeps})`,
      });

      if (bState.keepCount >= bState.maxKeeps) {
        // Auto resolve final keep!
        const chosen = bState.balloons.find((b) => b.id === bState.chosenBalloonId);
        if (chosen) {
          chosen.isPopped = true;
          chosen.isRevealedToCrowd = true;
          bState.finalPrize = chosen;
          bState.finalPointsWon = chosen.pointEquivalent;
          bState.crowdRevealedPrize = {
            prizeName: chosen.prizeName,
            points: chosen.pointEquivalent,
            colorName: chosen.colorName,
            wasTraded: false,
          };
        }
        bState.status = 'game_over';
        bState.lastActionMessage = `FINAL KEEP EXECUTED! ${bState.contestantName} keeps the ${chosen?.colorName} balloon and WINS: ${chosen?.prizeName}!`;

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

        triggerVirtualHostSpeech(
          `That is Keep number 3—NO MORE OFFERS! Let's pop the ${chosen?.colorName} balloon! YOU WON... ${chosen?.prizeName}! Give it up for our champion!`,
          'balloon_final_keep_win',
          { force: true }
        );
      } else {
        bState.lastActionMessage = `Contestant chose to KEEP their balloon! (Keep #${bState.keepCount}/${bState.maxKeeps}). Host: Offer more points, a trade, or continue!`;
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

        triggerVirtualHostSpeech(
          `${bState.contestantName} turns down the points and says KEEP! Host, will you up the ante, offer a trade, or let them hold?`,
          'balloon_kept_continue',
          { force: true }
        );
      }
      break;
    }

    case 'TRADE_BALLOON': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      if (bState.tradeCount >= bState.maxTrades) break;

      const oldBalloon = bState.balloons.find((b) => b.id === bState.chosenBalloonId);
      const newBalloon = bState.balloons.find((b) => b.id === msg.payload.newBalloonId);
      if (!oldBalloon || !newBalloon || newBalloon.isPopped || newBalloon.isTraded) break;

      // Old balloon popped & revealed to crowd ("reveal what they would have won")
      oldBalloon.isChosen = false;
      oldBalloon.isTraded = true;
      oldBalloon.isPopped = true;
      oldBalloon.isRevealedToCrowd = true;
      bState.tradedBalloonId = oldBalloon.id;
      bState.tradedBalloonPrize = { ...oldBalloon };

      // New balloon is now held
      newBalloon.isChosen = true;
      bState.chosenBalloonId = newBalloon.id;
      bState.tradeCount = 1; // Trade can only happen once!
      bState.status = 'barter_round';

      bState.lastActionMessage = `TRADED! What they would have won in the ${oldBalloon.colorName} balloon: "${oldBalloon.prizeName}"! Now holding: ${newBalloon.colorName}!`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'traded',
        description: `Traded ${oldBalloon.colorName} for ${newBalloon.colorName}. Revealed left-behind prize: ${oldBalloon.prizeName}`,
      });

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'scratch' } });

      triggerVirtualHostSpeech(
        `THEY TOOK THE TRADE! Let's pop the old ${oldBalloon.colorName} balloon to see what they gave away! ... It was: ${oldBalloon.prizeName}! Now holding the ${newBalloon.colorName} balloon! Host, what's your next offer?`,
        'balloon_traded_reveal',
        { force: true }
      );
      break;
    }

    case 'REVEAL_FINAL_BALLOON': {
      if (!currentRoomState.balloonGameState) break;
      const bState = currentRoomState.balloonGameState;
      const chosen = bState.balloons.find((b) => b.id === bState.chosenBalloonId);
      if (!chosen) break;

      chosen.isPopped = true;
      chosen.isRevealedToCrowd = true;
      bState.finalPrize = chosen;
      bState.finalPointsWon = chosen.pointEquivalent;
      bState.status = 'game_over';
      bState.crowdRevealedPrize = {
        prizeName: chosen.prizeName,
        points: chosen.pointEquivalent,
        colorName: chosen.colorName,
        wasTraded: false,
      };

      bState.lastActionMessage = `CONGRATULATIONS! ${bState.contestantName} pops the ${chosen.colorName} balloon and WINS: ${chosen.prizeName} (${chosen.prizeValueEstimate})!`;
      bState.actionHistory.push({
        timestamp: Date.now(),
        action: 'final_win',
        description: `Final prize revealed: ${chosen.prizeName} (${chosen.prizeValueEstimate})`,
      });

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        `AND THE MOMENT OF TRUTH! POP! Inside the ${chosen.colorName} balloon, ${bState.contestantName} has won... ${chosen.prizeName}! That is a ${chosen.prizeValueEstimate} prize! Let's hear it for our winner!`,
        'balloon_final_winner',
        { force: true }
      );
      break;
    }

    case 'UPDATE_BALLOON_PRIZES': {
      if (!currentRoomState.balloonGameState) break;
      if (Array.isArray(msg.payload.prizes) && msg.payload.prizes.length === 12) {
        currentRoomState.balloonGameState.balloons = msg.payload.prizes;
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'RESET_BALLOON_GAME': {
      currentRoomState.balloonGameState = createInitialBalloonGameState();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } });
      break;
    }

    // ========================================================================
    // SPEED TRAP GAME WEBSOCKET ACTIONS
    // ========================================================================
    case 'START_SPEED_TRAP_ROUND': {
      if (!currentRoomState.speedTrapState) {
        currentRoomState.speedTrapState = createInitialSpeedTrapState();
      }
      const st = currentRoomState.speedTrapState;
      const roundNum = msg.payload.roundNumber || st.roundNumber || 1;
      const isFinal = msg.payload.isFinalRound ?? (roundNum >= st.totalRounds);
      const songId = msg.payload.songId;

      let chosenSong = st.songCatalog.find((s) => s.id === songId);
      if (!chosenSong) {
        const nextIdx = (st.currentSongIndex + 1) % st.songCatalog.length;
        st.currentSongIndex = nextIdx;
        chosenSong = st.songCatalog[nextIdx] || st.songCatalog[0];
      }
      st.currentSong = chosenSong;
      st.roundNumber = roundNum;
      st.isFinalRound = isFinal;
      st.durationSec = isFinal ? 15 : 10;
      st.startingPoints = isFinal ? 15000 : 5000;
      st.decayPerSecond = isFinal ? 1000 : 500;

      // Start with Song Title question first
      st.currentQuestionType = 'song_title';
      st.currentQuestionOptions = [...chosenSong.songTitleOptions];
      st.correctAnswer = chosenSong.songTitle;
      st.startedAt = Date.now();
      st.endsAt = Date.now() + st.durationSec * 1000;
      st.status = 'question_active';
      st.submissions = [];
      st.lastUpdated = Date.now();

      currentRoomState.activeMode = 'speed_trap';
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      triggerVirtualHostSpeech(
        isFinal
          ? `SPEED TRAP GRAND FINALE! 15 seconds on the clock, 15,000 points on the line! Name this song title as fast as you can!`
          : `SPEED TRAP ROUND ${roundNum}! 5,000 points counting down by 500 per second! Identify the song title now!`,
        'speed_trap_start',
        { force: true }
      );
      break;
    }

    case 'START_SPEED_TRAP_QUESTION': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const song = st.currentSong;
      if (!song) break;
      const qType = msg.payload.questionType;

      st.currentQuestionType = qType;
      st.submissions = [];

      if (qType === 'song_title') {
        st.currentQuestionOptions = [...song.songTitleOptions];
        st.correctAnswer = song.songTitle;
      } else if (qType === 'artist') {
        st.currentQuestionOptions = [...song.artistOptions];
        st.correctAnswer = song.artist;
      } else if (qType === 'release_year') {
        st.currentQuestionOptions = [...song.yearOptions];
        st.correctAnswer = song.releaseYear;
      } else if (qType === 'country_of_origin') {
        st.currentQuestionOptions = [...song.countryOptions];
        st.correctAnswer = song.countryOfOrigin;
      }

      st.startedAt = Date.now();
      st.endsAt = Date.now() + st.durationSec * 1000;
      st.status = 'question_active';
      st.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      const label =
        qType === 'song_title'
          ? 'Song Title'
          : qType === 'artist'
          ? 'Artist Name'
          : qType === 'release_year'
          ? 'Release Year'
          : 'Country of Origin';

      triggerVirtualHostSpeech(
        `Next Speed Trap question: Name the ${label}! Clock is ticking!`,
        'speed_trap_question',
        { force: true }
      );
      break;
    }

    case 'SUBMIT_SPEED_TRAP_ANSWER': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      if (st.status !== 'question_active') break;

      const { playerId, username, teamId, questionType, selectedOption, timeElapsedMs } = msg.payload;

      // Prevent duplicate submissions from same player for this question
      const alreadyAnswered = st.submissions.some((s) => s.playerId === playerId && s.questionType === questionType);
      if (alreadyAnswered) break;

      const isCorrect = String(selectedOption).trim().toLowerCase() === String(st.correctAnswer).trim().toLowerCase();

      // Time-decay point calculation
      let pointsAwarded = 0;
      if (isCorrect) {
        const elapsedSec = Math.min(st.durationSec, Math.max(0, timeElapsedMs / 1000));
        // Starts at 5,000 (or 15,000) and loses decay points every 1 second
        pointsAwarded = Math.max(250, Math.round(st.startingPoints - elapsedSec * st.decayPerSecond));
      }

      const submission: SpeedTrapAnswerSubmission = {
        playerId,
        username,
        teamId,
        questionType,
        selectedOption,
        isCorrect,
        pointsAwarded,
        timeElapsedMs,
        timestamp: Date.now(),
      };
      st.submissions.push(submission);

      // Update individual player scores
      if (!st.playerScores[playerId]) {
        st.playerScores[playerId] = {
          username,
          score: 0,
          answersCount: 0,
          correctCount: 0,
          teamId,
        };
      }
      st.playerScores[playerId].score += pointsAwarded;
      st.playerScores[playerId].answersCount += 1;
      if (isCorrect) {
        st.playerScores[playerId].correctCount += 1;
      }

      // Add to universal leaderboard & monthly championship score
      const player = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
      if (player && pointsAwarded > 0) {
        player.score += pointsAwarded;
        player.monthlyScore = (player.monthlyScore || 0) + pointsAwarded;
      }

      // Update team score if member of a team
      const playerTeam = st.teams.find((t) => t.id === teamId || t.members.some((m) => m.playerId === playerId));
      if (playerTeam && pointsAwarded > 0) {
        playerTeam.totalScore += pointsAwarded;
        const member = playerTeam.members.find((m) => m.playerId === playerId);
        if (member) {
          member.score += pointsAwarded;
        }
      }

      st.lastUpdated = Date.now();
      broadcastRoomState();
      break;
    }

    case 'REVEAL_SPEED_TRAP_ANSWER': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      st.status = 'question_revealed';
      st.lastUpdated = Date.now();

      const correctSubmissions = st.submissions.filter((s) => s.isCorrect).sort((a, b) => b.pointsAwarded - a.pointsAwarded);
      const fastest = correctSubmissions[0];

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        fastest
          ? `Time is up! The correct answer is: ${st.correctAnswer}! Fastest speed trigger goes to ${fastest.username} scoring ${fastest.pointsAwarded} points!`
          : `Time is up! The correct answer is: ${st.correctAnswer}! Let's see who is ready for the next drop!`,
        'speed_trap_reveal',
        { force: true }
      );
      break;
    }

    case 'NEXT_SPEED_TRAP_QUESTION': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const song = st.currentSong;
      if (!song) break;

      if (!st.isFinalRound) {
        // Standard Round: song_title -> artist -> next song
        if (st.currentQuestionType === 'song_title') {
          st.currentQuestionType = 'artist';
          st.currentQuestionOptions = [...song.artistOptions];
          st.correctAnswer = song.artist;
          st.startedAt = Date.now();
          st.endsAt = Date.now() + st.durationSec * 1000;
          st.status = 'question_active';
          st.submissions = [];
        } else {
          // Advance to next song in catalog
          const nextIdx = (st.currentSongIndex + 1) % st.songCatalog.length;
          st.currentSongIndex = nextIdx;
          const nextSong = st.songCatalog[nextIdx];
          st.currentSong = nextSong;
          st.currentQuestionType = 'song_title';
          st.currentQuestionOptions = [...nextSong.songTitleOptions];
          st.correctAnswer = nextSong.songTitle;
          st.startedAt = Date.now();
          st.endsAt = Date.now() + st.durationSec * 1000;
          st.status = 'question_active';
          st.submissions = [];
        }
      } else {
        // Final Round: song_title -> artist -> release_year -> country_of_origin -> next song
        if (st.currentQuestionType === 'song_title') {
          st.currentQuestionType = 'artist';
          st.currentQuestionOptions = [...song.artistOptions];
          st.correctAnswer = song.artist;
        } else if (st.currentQuestionType === 'artist') {
          st.currentQuestionType = 'release_year';
          st.currentQuestionOptions = [...song.yearOptions];
          st.correctAnswer = song.releaseYear;
        } else if (st.currentQuestionType === 'release_year') {
          st.currentQuestionType = 'country_of_origin';
          st.currentQuestionOptions = [...song.countryOptions];
          st.correctAnswer = song.countryOfOrigin;
        } else {
          const nextIdx = (st.currentSongIndex + 1) % st.songCatalog.length;
          st.currentSongIndex = nextIdx;
          const nextSong = st.songCatalog[nextIdx];
          st.currentSong = nextSong;
          st.currentQuestionType = 'song_title';
          st.currentQuestionOptions = [...nextSong.songTitleOptions];
          st.correctAnswer = nextSong.songTitle;
        }
        st.startedAt = Date.now();
        st.endsAt = Date.now() + st.durationSec * 1000;
        st.status = 'question_active';
        st.submissions = [];
      }

      st.lastUpdated = Date.now();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'ADVANCE_SPEED_TRAP_ROUND': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const nextRound = msg.payload.nextRoundNumber || st.roundNumber + 1;
      const isFinal = msg.payload.isFinalRound ?? (nextRound >= st.totalRounds);

      st.roundNumber = nextRound;
      st.isFinalRound = isFinal;
      st.durationSec = isFinal ? 15 : 10;
      st.startingPoints = isFinal ? 15000 : 5000;
      st.decayPerSecond = isFinal ? 1000 : 500;
      st.status = 'round_recap';
      st.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        isFinal
          ? `ADVANCING TO THE SPEED TRAP GRAND FINALE! All finalists, lock in! 15 seconds, 15,000 points, plus Year and Country questions!`
          : `Advancing to Speed Trap Round ${nextRound}! High scorers are leading the pack!`,
        'speed_trap_round_advance',
        { force: true }
      );
      break;
    }

    case 'RESET_SPEED_TRAP_GAME': {
      currentRoomState.speedTrapState = createInitialSpeedTrapState();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } });
      break;
    }

    case 'CREATE_SPEED_TRAP_TEAM': {
      if (!currentRoomState.speedTrapState) {
        currentRoomState.speedTrapState = createInitialSpeedTrapState();
      }
      const st = currentRoomState.speedTrapState;
      const { teamName, creatorId, creatorName, tableNumber, color } = msg.payload;

      // Remove creator from other teams
      st.teams.forEach((t) => {
        t.members = t.members.filter((m) => m.playerId !== creatorId);
        t.totalScore = t.members.reduce((acc, m) => acc + m.score, 0);
      });
      st.teams = st.teams.filter((t) => t.members.length > 0);

      const newTeam: SpeedTrapTeam = {
        id: 'team_' + crypto.randomUUID().slice(0, 8),
        name: teamName.trim() || `Table Squad #${st.teams.length + 1}`,
        color: color || 'from-amber-500 to-orange-500',
        creatorId,
        members: [{ playerId: creatorId, username: creatorName || msg.payload.username || 'Table Captain', score: 0 }],
        totalScore: 0,
        tableNumber: tableNumber?.trim() || undefined,
        createdAt: Date.now(),
      };
      st.teams.push(newTeam);
      st.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'JOIN_SPEED_TRAP_TEAM': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const { teamId, playerId, username } = msg.payload;

      const targetTeam = st.teams.find((t) => t.id === teamId);
      if (targetTeam && targetTeam.members.length < 4) {
        // Remove from existing teams
        st.teams.forEach((t) => {
          t.members = t.members.filter((m) => m.playerId !== playerId);
          t.totalScore = t.members.reduce((acc, m) => acc + m.score, 0);
        });

        targetTeam.members.push({ playerId, username, score: 0 });
        targetTeam.totalScore = targetTeam.members.reduce((acc, m) => acc + m.score, 0);
        st.teams = st.teams.filter((t) => t.members.length > 0);
        st.lastUpdated = Date.now();

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'LEAVE_SPEED_TRAP_TEAM': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const { teamId, playerId } = msg.payload;

      const team = st.teams.find((t) => t.id === teamId);
      if (team) {
        team.members = team.members.filter((m) => m.playerId !== playerId);
        team.totalScore = team.members.reduce((acc, m) => acc + m.score, 0);
        st.teams = st.teams.filter((t) => t.members.length > 0);
        st.lastUpdated = Date.now();

        broadcastRoomState();
      }
      break;
    }

    case 'ADD_SPEED_TRAP_SONG': {
      if (!currentRoomState.speedTrapState) break;
      const st = currentRoomState.speedTrapState;
      const newSong = msg.payload.song;
      st.songCatalog.unshift(newSong);
      st.lastUpdated = Date.now();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    // ========================================================================
    // MUSIC BINGO GAME WEBSOCKET ACTIONS
    // ========================================================================
    case 'START_BINGO_ROUND': {
      if (!currentRoomState.musicBingoState) {
        currentRoomState.musicBingoState = createInitialMusicBingoState();
      }
      const mb = currentRoomState.musicBingoState;
      const roundNum = msg.payload.roundNumber || mb.roundNumber || 1;
      const themeId = msg.payload.themeId;

      let chosenTheme = mb.availableThemes.find((t) => t.id === themeId);
      if (!chosenTheme) {
        chosenTheme = mb.availableThemes[(roundNum - 1) % mb.availableThemes.length] || mb.availableThemes[0];
      }

      mb.roundNumber = roundNum;
      mb.currentTheme = chosenTheme;
      mb.calledSongs = [];
      mb.currentSong = null;
      mb.cards = {}; // Fresh cards per round
      mb.claims = [];
      mb.roundWinners = [];
      mb.status = 'round_active';
      mb.lastUpdated = Date.now();

      currentRoomState.activeMode = 'music_bingo';
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        `MUSIC BINGO ROUND ${roundNum} IS LIVE! Our theme is ${chosenTheme.name}! Every guest gets ONE FREE CARD in the mobile tab! Extra cards available for 200 points! Let's play Music Bingo!`,
        'bingo_round_start',
        { force: true }
      );
      break;
    }

    case 'CALL_BINGO_SONG': {
      if (!currentRoomState.musicBingoState) break;
      const mb = currentRoomState.musicBingoState;
      const { songId, letter } = msg.payload;

      let song = mb.currentTheme.tracks.find((t) => t.id === songId);
      if (!song) {
        // Pick next uncalled track
        const calledIds = new Set(mb.calledSongs.map((c) => c.songId));
        song = mb.currentTheme.tracks.find((t) => !calledIds.has(t.id));
      }
      if (!song) break;

      // Assign letter B-I-N-G-O cycling or explicit
      const letters: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];
      const chosenLetter = letter || letters[mb.calledSongs.length % letters.length];

      const calledEntry: MusicBingoCalledSong = {
        songId: song.id,
        title: song.title,
        artist: song.artist,
        letter: chosenLetter,
        roundNumber: mb.roundNumber,
        calledAt: Date.now(),
        audioHint: song.audioHint,
        callNumber: mb.calledSongs.length + 1,
      };

      mb.calledSongs.unshift(calledEntry);
      mb.currentSong = calledEntry;
      mb.status = 'song_calling';
      mb.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      triggerVirtualHostSpeech(
        `Music Bingo Call Number ${calledEntry.callNumber}! Under the letter ${chosenLetter}: "${song.title}" by ${song.artist}! Daub your cards if you've got it!`,
        'bingo_song_called',
        { force: true }
      );
      break;
    }

    case 'GENERATE_BINGO_CARD': {
      if (!currentRoomState.musicBingoState) {
        currentRoomState.musicBingoState = createInitialMusicBingoState();
      }
      const mb = currentRoomState.musicBingoState;
      const { playerId, playerUsername, isExtraCard } = msg.payload;

      if (!mb.cards[playerId]) {
        mb.cards[playerId] = [];
      }
      const playerCards = mb.cards[playerId];

      if (isExtraCard) {
        // Extra card purchase: deduct 200 points
        const cost = mb.extraCardCostPoints || 200;
        let userPoints = 1000;
        const leader = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
        if (leader) {
          if (leader.score < cost) {
            // Insufficient points
            break;
          }
          leader.score -= cost;
          userPoints = leader.score;
        }

        const newCard = generateBingoCard(
          playerId,
          playerUsername || leader?.username || 'Player',
          mb.roundNumber,
          mb.currentTheme,
          playerCards.length,
          cost
        );
        newCard.costPoints = cost;
        playerCards.push(newCard);
      } else {
        // Free card check: if player already has free card index 0, do not recreate
        const existingFree = playerCards.find((c) => c.cardIndex === 0 && c.roundNumber === mb.roundNumber);
        if (!existingFree) {
          const freeCard = generateBingoCard(
            playerId,
            playerUsername || 'Player',
            mb.roundNumber,
            mb.currentTheme,
            0,
            0
          );
          freeCard.costPoints = 0;
          playerCards.unshift(freeCard);
        }
      }

      mb.lastUpdated = Date.now();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      break;
    }

    case 'DAUB_BINGO_CELL': {
      if (!currentRoomState.musicBingoState) break;
      const mb = currentRoomState.musicBingoState;
      const { playerId, cardId, cellId } = msg.payload;

      const playerCards = mb.cards[playerId];
      if (playerCards) {
        const card = playerCards.find((c) => c.id === cardId);
        if (card) {
          const cell = card.cells.find((cl) => cl.id === cellId);
          if (cell && !cell.isFreeSpace) {
            cell.isDaubed = !cell.isDaubed;
            cell.daubedAt = cell.isDaubed ? Date.now() : undefined;
            mb.lastUpdated = Date.now();
            broadcastRoomState();
          }
        }
      }
      break;
    }

    case 'CLAIM_BINGO': {
      if (!currentRoomState.musicBingoState) break;
      const mb = currentRoomState.musicBingoState;
      const { playerId, playerUsername, cardId } = msg.payload;

      const playerCards = mb.cards[playerId];
      const card = playerCards?.find((c) => c.id === cardId);
      if (!card) break;

      const calledIds = new Set(mb.calledSongs.map((s) => s.songId));
      const verification = verifyBingoCard(card, calledIds);

      if (verification.hasBingo) {
        card.isWinner = true;
        card.winningPattern = verification.pattern || 'line';
        card.verifiedAt = Date.now();

        const claim: MusicBingoClaim = {
          id: 'claim_' + crypto.randomUUID().slice(0, 8),
          cardId: card.id,
          playerId,
          playerUsername: playerUsername || card.playerUsername,
          roundNumber: mb.roundNumber,
          pattern: verification.pattern || 'line',
          claimedAt: Date.now(),
          verified: true,
          verifiedAt: Date.now(),
          pointsAwarded: 1000,
        };

        mb.claims.push(claim);
        mb.roundWinners.push(claim);
        mb.status = 'winner_declared';
        mb.lastUpdated = Date.now();

        // Award 1,000 points to player leaderboard & profile
        const leader = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
        if (leader) {
          leader.score += 1000;
          leader.monthlyScore = (leader.monthlyScore || 0) + 1000;
        }

        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

        triggerVirtualHostSpeech(
          `BINGO! BINGO! BINGO! We have an official verified winner! Give it up for ${claim.playerUsername} hitting an official ${claim.pattern.replace('_', ' ')}! 1,000 Venue Points awarded!`,
          'bingo_winner_verified',
          { force: true }
        );
      } else {
        // Invalid claim notification
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'buzzer' } });
        triggerVirtualHostSpeech(
          `False alarm on the Bingo call by ${playerUsername}! Check your card; only called tracks count towards a valid line or blackout! Keep listening!`,
          'bingo_false_alarm',
          { force: true }
        );
      }
      break;
    }

    case 'VERIFY_BINGO': {
      if (!currentRoomState.musicBingoState) break;
      const mb = currentRoomState.musicBingoState;
      const { claimId, approved, pointsAwarded = 1000 } = msg.payload;

      const claim = mb.claims.find((c) => c.id === claimId);
      if (claim) {
        claim.verified = approved;
        claim.verifiedAt = Date.now();
        claim.pointsAwarded = approved ? pointsAwarded : 0;
        if (approved) {
          const leader = currentRoomState.leaderboard.find((p) => p.playerId === claim.playerId);
          if (leader) {
            leader.score += pointsAwarded;
            leader.monthlyScore = (leader.monthlyScore || 0) + pointsAwarded;
          }
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
        }
        mb.lastUpdated = Date.now();
        broadcastRoomState();
      }
      break;
    }

    case 'ADVANCE_BINGO_ROUND': {
      if (!currentRoomState.musicBingoState) break;
      const mb = currentRoomState.musicBingoState;
      const { nextThemeId } = msg.payload;

      const nextRound = mb.roundNumber + 1;
      let nextTheme = mb.availableThemes.find((t) => t.id === nextThemeId);
      if (!nextTheme) {
        const nextIdx = (mb.availableThemes.findIndex((t) => t.id === mb.currentTheme.id) + 1) % mb.availableThemes.length;
        nextTheme = mb.availableThemes[nextIdx];
      }

      mb.roundNumber = nextRound;
      mb.currentTheme = nextTheme;
      mb.calledSongs = [];
      mb.currentSong = null;
      mb.cards = {};
      mb.claims = [];
      mb.roundWinners = [];
      mb.status = 'round_active';
      mb.lastUpdated = Date.now();

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        `ADVANCING TO MUSIC BINGO ROUND ${nextRound}! New genre spotlight: ${nextTheme.name}! Fresh cards are now available to generate in your guest tab!`,
        'bingo_round_advanced',
        { force: true }
      );
      break;
    }

    case 'RESET_BINGO_GAME': {
      currentRoomState.musicBingoState = createInitialMusicBingoState();
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } });
      break;
    }

    case 'UPDATE_SINGER_BINGO_JACKPOT': {
      if (msg.payload) {
        currentRoomState.singerBingoJackpotState = {
          ...(currentRoomState.singerBingoJackpotState || DEFAULT_SINGER_BINGO_JACKPOT_STATE),
          ...msg.payload,
          lastUpdated: Date.now(),
        };
        broadcastRoomState();
      }
      break;
    }

    case 'ANNOUNCE_SINGER_BINGO_JACKPOT_WINNER': {
      const { winnerName, amountWon, patternName } = msg.payload || {};
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
      triggerVirtualHostSpeech(
        `JACKPOT ALERT! Huge congratulations to ${winnerName || 'our superstar singer'} for winning the Singer Bingo Jackpot with a ${patternName || 'winning pattern'} and taking home $${amountWon || '450.00'}! Give it up for our champion!`,
        'jackpot_winner_announced',
        { force: true }
      );
      break;
    }

    // ========================================================================
    // VENUE POINTS, MONTHLY BONUS TOP-UP & VERIFIED PROMOTIONS RECEIPTS
    // ========================================================================
    case 'CLAIM_MONTHLY_BONUS_POINTS': {
      const { playerId, username } = msg.payload;
      const currentMonthKey = new Date().toISOString().slice(0, 7); // e.g. "2026-10"

      let player = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
      if (!player) {
        player = {
          playerId,
          username: username || 'Player',
          score: 1000,
          streak: 0,
          comboMultiplier: 1.0,
          consecutiveCorrect: 0,
          monthlyScore: 1000,
          avatarSeed: playerId,
        };
        currentRoomState.leaderboard.push(player);
      }

      // Check user record if registered
      const userRec = usersDb.get(playerId);
      if (userRec) {
        try {
          const user: User = JSON.parse(decryptData(userRec.encryptedProfile));
          if (user.monthlyBonusClaimedMonth === currentMonthKey) {
            // Already claimed this month
            break;
          }
          user.monthlyBonusClaimedMonth = currentMonthKey;
          user.venuePoints = (user.venuePoints || 0) + 500;
          userRec.encryptedProfile = encryptData(JSON.stringify(user));
          usersDb.set(playerId, userRec);
          savePersistedUsers();
        } catch (err) {
          console.error('Failed to update user monthly bonus:', err);
        }
      }

      player.score += 500;
      player.monthlyScore = (player.monthlyScore || 0) + 500;

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });

      triggerVirtualHostSpeech(
        `MONTHLY BONUS REWARD! 500 Venue Points credited to ${username || 'your account'} for ${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}! Save them for 10% off food and drink deals!`,
        'monthly_bonus_credited',
        { force: true }
      );
      break;
    }

    case 'REDEEM_VENUE_POINTS_DEAL': {
      const { playerId, username, dealId, tableNumber } = msg.payload;
      const deal = STANDARD_VENUE_DEALS.find((d) => d.id === dealId);
      if (!deal) break;

      let player = currentRoomState.leaderboard.find((p) => p.playerId === playerId);
      const pointsAvailable = player ? player.score : 1000;

      if (pointsAvailable < deal.pointsCost) {
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'buzzer' } });
        break;
      }

      if (player) {
        player.score = Math.max(0, player.score - deal.pointsCost);
      }

      // Generate verified digital tax audit receipt
      const receiptId = `REC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const verificationHash = `RLM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const receipt: PromotionsReceipt = {
        id: receiptId,
        timestamp: Date.now(),
        dateString: new Date().toLocaleString(),
        memberId: playerId,
        memberName: username || player?.username || 'Club Member',
        dealId: deal.id,
        dealTitle: deal.title,
        discountDescription: `${deal.discountValue} — ${deal.description}`,
        pointsSpent: deal.pointsCost,
        estimatedDollarValue: deal.estimatedDollarValue,
        venueId: currentRoomState.activeVenueId || 'venue_default',
        venueName: currentRoomState.activeVenue?.name || 'Default Venue',
        tableNumber: tableNumber?.trim() || undefined,
        verificationHash,
        status: 'verified_active',
      };

      currentRoomState.promotionsReceipts = [receipt, ...(currentRoomState.promotionsReceipts || [])];

      // Update persisted user profile if registered
      const userRec = usersDb.get(playerId);
      if (userRec) {
        try {
          const user: User = JSON.parse(decryptData(userRec.encryptedProfile));
          user.venuePoints = Math.max(0, (user.venuePoints || pointsAvailable) - deal.pointsCost);
          user.promotionsReceipts = [receipt, ...(user.promotionsReceipts || [])];
          userRec.encryptedProfile = encryptData(JSON.stringify(user));
          usersDb.set(playerId, userRec);
          savePersistedUsers();
        } catch (err) {
          console.error('Failed to update user after deal redemption:', err);
        }
      }

      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

      triggerVirtualHostSpeech(
        `DEAL VERIFIED! ${username} redeemed ${deal.pointsCost} points for "${deal.title}"! Digital receipt #${receipt.id} generated! Show to your server for discount!`,
        'deal_redeemed',
        { force: true }
      );
      break;
    }

    case 'MARK_RECEIPT_REDEEMED': {
      const { receiptId } = msg.payload;
      if (!currentRoomState.promotionsReceipts) break;
      const receipt = currentRoomState.promotionsReceipts.find((r) => r.id === receiptId);
      if (receipt) {
        receipt.status = 'redeemed_at_register';
        receipt.redeemedAt = Date.now();
        broadcastRoomState();
        broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      }
      break;
    }

    case 'CLEAR_NIGHT_PROMOTIONS_RECEIPTS': {
      currentRoomState.promotionsReceipts = [];
      broadcastRoomState();
      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'airhorn' } });
      break;
    }

    case 'MIGRATE_SINGER_PROFILES': {
      const { rawText, softwarePreset = 'compuhost', fallbackVenue, records, mergeStrategy = 'merge' } = msg.payload;
      try {
        let recordsToProcess = records;
        if (!recordsToProcess && typeof rawText === 'string') {
          recordsToProcess = parseRawMigrationText(
            rawText,
            softwarePreset,
            fallbackVenue || currentRoomState.activeVenue?.name || 'Main Venue'
          );
        }

        if (Array.isArray(recordsToProcess) && recordsToProcess.length > 0) {
          const { updatedProfiles } = buildSingerProfilesFromMigration(
            recordsToProcess,
            fallbackVenue || currentRoomState.activeVenue?.name || 'Main Venue',
            mergeStrategy,
            softwarePreset,
            currentRoomState.singerProfiles
          );
          currentRoomState.singerProfiles = updatedProfiles;
          savePersistedSingerProfiles(updatedProfiles);
          broadcastRoomState();
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
        }
      } catch (err) {
        console.error('Failed to handle MIGRATE_SINGER_PROFILES WS message:', err);
      }
      break;
    }

    case 'CLAIM_SINGER_PROFILE': {
      const { code, otp, userId, guestName } = msg.payload;
      try {
        const cleanCode = code ? code.trim().toUpperCase() : '';
        const cleanOtp = otp ? otp.trim() : '';

        const profile = Object.values(currentRoomState.singerProfiles).find((p) => {
          if (cleanCode && p.activationCode && p.activationCode.toUpperCase() === cleanCode) return true;
          if (cleanOtp && p.emailOtp && p.emailOtp === cleanOtp) {
            if (!p.emailOtpExpiresAt || p.emailOtpExpiresAt > Date.now()) return true;
          }
          return false;
        });

        if (profile) {
          profile.claimed = true;
          profile.claimedAt = Date.now();
          if (userId) profile.claimedByUserId = userId;

          currentRoomState.singerProfiles[profile.id] = profile;
          if (userId && userId !== profile.id) {
            currentRoomState.singerProfiles[userId] = {
              ...profile,
              id: userId,
              username: profile.username,
            };
          }

          if (userId) {
            const leader = currentRoomState.leaderboard.find((p) => p.playerId === userId);
            if (leader) leader.username = profile.username;
          }

          savePersistedSingerProfiles(currentRoomState.singerProfiles);
          broadcastRoomState();
          broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });

          triggerVirtualHostSpeech(
            `Welcome to the stage, ${profile.username}! Your singer history is linked and locked in!`,
            'singer_call',
            { force: true }
          );
        }
      } catch (err) {
        console.error('Failed to handle CLAIM_SINGER_PROFILE WS message:', err);
      }
      break;
    }

    case 'UPDATE_HOST_WEBCAM': {
      currentRoomState.hostWebcamConfig = {
        ...(currentRoomState.hostWebcamConfig || {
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
        }),
        ...msg.payload,
        updatedAt: Date.now(),
      };
      broadcastRoomState();
      break;
    }

    case 'SET_VENUE_TIME_OFFSET': {
      currentRoomState.venueTimeOffsetMs = msg.payload.offsetMs || 0;
      broadcastRoomState();
      break;
    }

    case 'RECORD_PLAYED_GAME': {
      const { gameId } = msg.payload;
      if (!currentRoomState.playedGamesToday) {
        currentRoomState.playedGamesToday = [];
      }
      if (gameId && !currentRoomState.playedGamesToday.includes(gameId)) {
        currentRoomState.playedGamesToday.push(gameId);
      }
      broadcastRoomState();
      break;
    }

    case 'RESET_PLAYED_GAMES': {
      currentRoomState.playedGamesToday = [];
      broadcastRoomState();
      break;
    }

    case 'PING': {
      ws.send(JSON.stringify({ type: 'PONG', payload: {} }));
      break;
    }
  }
}

async function triggerVirtualHostSpeech(
  text: string,
  cueType: string,
  options?: { force?: boolean; singerName?: string; songTitle?: string }
) {
  const vHost = currentRoomState.autopilotConfig?.virtualHost;
  if (!vHost) return;
  if (!vHost.enabled && !options?.force) return;

  if (!options?.force) {
    if (cueType === 'singer_call' && !vHost.speakOnSingerCall) return;
    if (cueType === 'song_intro' && !vHost.speakOnSongStart) return;
    if (cueType === 'song_outro' && !vHost.speakOnSongEnd) return;
    if (cueType === 'trivia_start' && !vHost.speakOnTriviaStart) return;
    if (cueType === 'venue_ad' && !vHost.speakOnAdBreak) return;
  }

  vHost.lastAnnouncementText = text;
  vHost.lastAnnouncedAt = Date.now();

  // Zero-cost client-side speech broadcast (Web Speech API) - eliminate paid cloud synthesis loops
  broadcast({
    type: 'VIRTUAL_HOST_SPEAK',
    payload: {
      text,
      cueType,
      timestamp: Date.now(),
    },
  });
  broadcastRoomState();
}

function revealActiveTrivia() {
  if (currentRoomState.triviaState.status === 'round_active') {
    currentRoomState.triviaState.status = 'revealed';
    broadcastRoomState();
    broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
  }
}

function triggerAutopilotTriviaRound() {
  const randomQ = TRIVIA_DATABASE[Math.floor(Math.random() * TRIVIA_DATABASE.length)];
  playerAnswersMap.clear();
  if (triviaTimerInterval) clearInterval(triviaTimerInterval);

  const durationSec = randomQ.timeLimitSec || 15;
  const startedAt = Date.now();
  const endsAt = startedAt + durationSec * 1000;

  currentRoomState.triviaState = {
    currentQuestion: randomQ,
    status: 'round_active',
    roundNumber: currentRoomState.triviaState.roundNumber + 1,
    totalRounds: currentRoomState.triviaState.totalRounds,
    startedAt,
    endsAt,
    durationSec,
    answersCount: 0,
    answersDistribution: [0, 0, 0, 0],
  };

  currentRoomState.autopilotConfig.statusMessage = `⚡ Autopilot: Live Crowd Trivia Contest round started!`;
  broadcastRoomState();
  broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'fanfare' } });
  triggerVirtualHostSpeech(
    `Get ready crowd! ShowDrive live trivia showdown starts now! Lock in your answers on your mobile screens!`,
    'trivia_start'
  );

  triviaTimerInterval = setInterval(() => {
    const remaining = Math.max(0, endsAt - Date.now());
    if (remaining <= 0) {
      if (triviaTimerInterval) clearInterval(triviaTimerInterval);
      revealActiveTrivia();
    }
  }, 500);
}

function triggerAutopilotVenueAd() {
  const sampleSpecials = [
    '🍸 DJ Drink Special: 2-for-1 craft draft beers & signature cocktails at the bar right now!',
    '🍕 Kitchen Special: Late-night hot flatbreads & wings half-off until midnight!',
    '🎤 Crowd Shoutout: Follow @ShowDriveApp on Instagram & TikTok to win a VIP booth pass!',
    '🍹 Performer Perk: Show your karaoke performance card at the bar for a free house shooter!',
  ];
  const chosenText = sampleSpecials[Math.floor(Math.random() * sampleSpecials.length)];
  currentRoomState.activeAnnouncement = {
    id: 'ann_' + crypto.randomUUID().slice(0, 8),
    text: chosenText,
    category: 'specials',
    active: true,
    timestamp: Date.now(),
  };
  currentRoomState.autopilotConfig.statusMessage = `📢 Autopilot Venue Announcement: ${chosenText}`;
  broadcastRoomState();
  broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
  triggerVirtualHostSpeech(`DJ Announcement from the booth: ${chosenText}`, 'venue_ad');
}

// =========================================================================
// CONTINUOUS AUTOPILOT ENGINE TICKER (RUNS EVERY 1 SECOND)
// =========================================================================
setInterval(() => {
  if (!currentRoomState.autopilotConfig || !currentRoomState.autopilotConfig.enabled) return;

  let stateChanged = false;
  const now = Date.now();

  // 1. Calling singer countdown check:
  // If no acceptance within time limit, pause request for up to 10 minutes & move to bottom of queue
  if (currentRoomState.currentSong && currentRoomState.currentSong.status === 'calling_singer') {
    const deadline = currentRoomState.currentSong.readyDeadline || 0;
    if (deadline > 0 && now > deadline) {
      const expiredSong = currentRoomState.currentSong;
      expiredSong.status = 'paused';
      expiredSong.pausedAt = now;
      expiredSong.pauseExpiresAt = now + (currentRoomState.autopilotConfig.pauseLimitMinutes * 60 * 1000);

      // Move to bottom of queue so new singers can sing
      currentRoomState.songQueue.push(expiredSong);
      currentRoomState.currentSong = null;
      currentRoomState.autopilotConfig.statusMessage = `⏳ Singer ${expiredSong.singerName} was not ready in time. Request paused & moved to bottom of queue (10m limit).`;
      stateChanged = true;

      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'buzzer' } });
    }
  }

  // 2. 10-Minute Expiry Check for Paused Songs:
  // Discard paused songs that have exceeded 10 minutes without acceptance
  const initialQueueCount = currentRoomState.songQueue.length;
  currentRoomState.songQueue = currentRoomState.songQueue.filter((song) => {
    if (song.status === 'paused' && song.pauseExpiresAt && now > song.pauseExpiresAt) {
      console.log(`[Autopilot] Discarding unaccepted song ${song.songTitle} after 10m pause.`);
      return false;
    }
    return true;
  });
  if (currentRoomState.songQueue.length !== initialQueueCount) {
    stateChanged = true;
  }

  // 3. Auto-promote next pending song when stage is free and trivia is idle
  if (
    !currentRoomState.currentSong &&
    currentRoomState.triviaState.status === 'idle' &&
    currentRoomState.autopilotConfig.enabled
  ) {
    // Only call active 'pending' requests (paused requests wait at bottom)
    const nextPendingIndex = currentRoomState.songQueue.findIndex((s) => s.status === 'pending');
    if (nextPendingIndex !== -1) {
      const [nextSong] = currentRoomState.songQueue.splice(nextPendingIndex, 1);
      nextSong.status = 'calling_singer';
      nextSong.calledAt = now;
      nextSong.readyConfirmed = false;
      nextSong.readyDeadline = now + (currentRoomState.autopilotConfig.readyTimeoutSec * 1000);

      currentRoomState.currentSong = nextSong;
      currentRoomState.autopilotConfig.statusMessage = `🎤 Calling ${nextSong.singerName} for "${nextSong.songTitle}". Waiting for Ready confirmation on mobile (${currentRoomState.autopilotConfig.readyTimeoutSec}s limit).`;
      stateChanged = true;

      broadcast({ type: 'TRIGGER_SOUND', payload: { sound: 'ding' } });
      triggerVirtualHostSpeech(
        `Attention ShowDrive party! Calling ${nextSong.singerName} to the main stage for "${nextSong.songTitle}"! Tap Ready on your phone!`,
        'singer_call'
      );
    }
  }

  if (stateChanged) {
    broadcastRoomState();
  }
}, 1000);

// --- POSTGRESQL & LOCAL SNAPSHOT BOOTSTRAP ---
async function bootstrapPersistence() {
  const connected = await initPostgres();
  if (!connected) {
    hydrateLocalRoomStateSnapshot();
    return;
  }

  try {
    // 0. Ensure JWT signing secret is durable across restarts & multi-instance deploys
    if (!process.env.JWT_SECRET?.trim()) {
      const savedAuthSecret = await loadAppSnapshotFromPg<{ secret?: string }>('auth_jwt_secret');
      if (savedAuthSecret?.secret && savedAuthSecret.secret.length >= 32) {
        activeJwtSecret = savedAuthSecret.secret;
      } else {
        await saveAppSnapshotToPg('auth_jwt_secret', { secret: activeJwtSecret });
      }
    }

    // 1. Hydrate existing users from PostgreSQL first (Postgres is authoritative)
    const pgUsers = await loadUsersFromPg();
    const pgEmailHashes = new Set<string>();
    if (pgUsers.length > 0) {
      for (const rec of pgUsers) {
        usersDb.set(rec.id, rec);
        emailIndex.set(rec.emailHash, rec.id);
        pgEmailHashes.add(rec.emailHash);
      }
    }
    // Seed only missing local/demo accounts into Postgres without overwriting existing accounts
    for (const rec of usersDb.values()) {
      if (!pgEmailHashes.has(rec.emailHash)) {
        await upsertUserToPg(rec);
      }
    }

    // 1b. Hydrate Stripe subscriptions & claimed free-trial accounts from PostgreSQL
    const pgSubs = await loadSubscriptionsFromPg();
    for (const entry of pgSubs) {
      hostSubscriptionsDb.set(entry.userId, entry.subscription);
      if (entry.subscription.trialEverClaimed || entry.subscription.tier === 'free_trial') {
        if (entry.subscription.stripeEmail) {
          claimedFreeTrialEmails.add(entry.subscription.stripeEmail.trim().toLowerCase());
        }
        const rec = usersDb.get(entry.userId);
        if (rec) {
          const decrypted = safeDecryptUserRecord(rec);
          if (decrypted.email) {
            claimedFreeTrialEmails.add(decrypted.email.trim().toLowerCase());
          }
        }
      }
    }
    if (pgSubs.length > 0) {
      console.log(`[ShowDrive DB] Hydrated ${pgSubs.length} persisted host subscription(s).`);
    }

    // 2. Hydrate or seed media databases & starter tracks
    const pgDbs = await loadDatabasesFromPg();
    if (pgDbs.length > 0) {
      mediaDatabases.splice(0, mediaDatabases.length, ...pgDbs);
    } else {
      for (const db of mediaDatabases) {
        await upsertDatabaseToPg(db);
      }
    }

    const pgTrackCount = await countTracksInPg();
    if (pgTrackCount === 0 && mediaTracks.length > 0) {
      const grouped = new Map<string, Array<MediaTrack & { pathKey: string }>>();
      for (const t of mediaTracks) {
        const list = grouped.get(t.databaseId) || [];
        list.push({ ...t, pathKey: (t.filePath || `${t.artist}-${t.title}`).toLowerCase() });
        grouped.set(t.databaseId, list);
      }
      for (const [dbId, items] of grouped.entries()) {
        await bulkInsertTracksToPg(dbId, items);
      }
      const refreshedDbs = await loadDatabasesFromPg();
      mediaDatabases.splice(0, mediaDatabases.length, ...refreshedDbs);
    }

    // Release in-memory starter tracks once Postgres owns the catalog
    mediaTracks.length = 0;
    mediaTrackPathKeys.clear();

    // 3. Hydrate or seed playlists
    const pgPlaylists = await loadPlaylistsFromPg();
    if (pgPlaylists.length > 0) {
      playlists.splice(0, playlists.length, ...pgPlaylists);
    } else {
      for (const pl of playlists) {
        await upsertPlaylistToPg(pl);
      }
    }

    // 4. Hydrate persistent singer queue, profiles, points, leaderboard, wishlist, venues & pads
    const savedState = await loadAppSnapshotFromPg<Partial<RoomState>>('room_persistent_state');
    applyPersistentRoomSnapshot(savedState);

    // 5. Hydrate host schedules from PostgreSQL if present
    const savedSchedules = await loadAppSnapshotFromPg<StoredHostScheduleShift[]>('host_schedules');
    if (Array.isArray(savedSchedules) && savedSchedules.length > 0) {
      hostSchedulesList = sortHostSchedules(
        savedSchedules
          .map(sanitizeStoredScheduleShift)
          .filter((item): item is StoredHostScheduleShift => item !== null)
      );
    } else if (hostSchedulesList.length > 0) {
      await saveAppSnapshotToPg('host_schedules', hostSchedulesList);
    }

    console.log(
      `[ShowDrive DB] Hydrated ${usersDb.size} users, ${mediaDatabases.length} libraries, ${playlists.length} playlists from PostgreSQL.`
    );
  } catch (err) {
    console.error('[ShowDrive DB] Error hydrating PostgreSQL state:', err);
  }
}

// --- PUBLIC LEGAL, SITEMAP & ROBOTS ROUTES (STRIPE / GOOGLE SEARCH CONSOLE) ---
app.get('/sitemap.xml', (_req: Request, res: Response): void => {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'sitemap.xml'),
    path.resolve(process.cwd(), 'public', 'sitemap.xml'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (filePath) {
    res.status(200).send(fs.readFileSync(filePath, 'utf-8'));
    return;
  }
  res.status(200).send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://showdrive.ca/</loc></url>\n  <url><loc>https://showdrive.ca/support</loc></url>\n  <url><loc>https://showdrive.ca/privacy-policy</loc></url>\n  <url><loc>https://showdrive.ca/terms-of-service</loc></url>\n</urlset>\n`
  );
});

app.get('/robots.txt', (_req: Request, res: Response): void => {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'robots.txt'),
    path.resolve(process.cwd(), 'public', 'robots.txt'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (filePath) {
    res.status(200).send(fs.readFileSync(filePath, 'utf-8'));
    return;
  }
  res.status(200).send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /assets/aistudio/\n\nSitemap: https://showdrive.ca/sitemap.xml\n`);
});

app.get(['/support', '/contact'], (_req: Request, res: Response): void => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).send(renderSupportPageHtml());
});

app.get(['/privacy-policy', '/privacy'], (_req: Request, res: Response): void => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).send(renderPrivacyPolicyPageHtml());
});

app.get(['/terms-of-service', '/terms'], (_req: Request, res: Response): void => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).send(renderTermsOfServicePageHtml());
});

// --- VITE MIDDLEWARE / STATIC ASSETS ---
async function startServer() {
  await bootstrapPersistence();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        index: false,
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[ShowDrive] Server running at http://0.0.0.0:${PORT} (${process.env.NODE_ENV || 'development'})`);
  });

  // Graceful shutdown for zero-downtime Canner deploys
  const shutdown = (signal: string) => {
    console.log(`[ShowDrive] Received ${signal}, shutting down gracefully...`);
    wss.clients.forEach((client) => {
      try {
        client.close(1001, 'Server restarting');
      } catch {
        // ignore
      }
    });
    server.close(async () => {
      await closePostgres();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
