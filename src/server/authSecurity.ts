import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';

// ============================================================================
// 1. STRONG SALTED PASSWORD HASHING (Node native scrypt + legacy bcrypt compat)
// ============================================================================
const SCRYPT_PREFIX = 'scrypt$';
const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };

export async function hashPasswordScrypt(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${SCRYPT_PREFIX}${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPasswordHash(plainPassword: string, storedHash: string): Promise<boolean> {
  if (!plainPassword || !storedHash) return false;
  if (storedHash.startsWith(SCRYPT_PREFIX)) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      const derivedKey = await new Promise<Buffer>((resolve, reject) => {
        crypto.scrypt(plainPassword, salt, expectedBuf.length, SCRYPT_OPTIONS, (err, key) => {
          if (err) reject(err);
          else resolve(key);
        });
      });
      if (derivedKey.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(derivedKey, expectedBuf);
    } catch {
      return false;
    }
  }
  // Backward-compatible verification for existing bcrypt hashes
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    return bcrypt.compare(plainPassword, storedHash);
  }
  return false;
}

export function needsPasswordRehash(storedHash: string): boolean {
  return Boolean(storedHash && !storedHash.startsWith(SCRYPT_PREFIX));
}

// ============================================================================
// 2. SAFE HTTP-ONLY COOKIE + BEARER HEADER SESSION HANDLING
// ============================================================================
export const SESSION_COOKIE_NAME = 'showdrive_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  const parts = cookieHeader.split(';');
  for (let i = 0; i < parts.length; i++) {
    const idx = parts[i].indexOf('=');
    if (idx <= 0) continue;
    const key = parts[i].slice(0, idx).trim();
    const val = parts[i].slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (forwardedProto.split(',')[0]?.trim() === 'https') return true;
  return process.env.NODE_ENV === 'production';
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const maxAgeSec = 30 * 24 * 60 * 60; // 30 days
  const attributes = secure
    ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
  res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${attributes}`);
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const attributes = secure
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  res.append('Set-Cookie', `${SESSION_COOKIE_NAME}=; ${attributes}`);
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw.length > 0) return true;

  const origin = String(req.headers.origin || '').trim();
  if (!origin) return false;

  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0]?.trim().toLowerCase();
  const host = forwardedHost || String(req.headers.host || '').trim().toLowerCase();
  if (!host) return false;

  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host;
  } catch {
    return false;
  }
}

/**
 * Extracts a JWT from Authorization: Bearer header first, falling back to the HttpOnly session cookie.
 * On state-changing methods authenticated via cookie only, verifies same-origin or X-Requested-With header.
 */
export function extractSessionTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token !== 'demo_guest_token') return token;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME]?.trim();
  if (!cookieToken || cookieToken === 'demo_guest_token') return null;

  const method = req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    if (!isSameOriginOrCustomHeader(req)) {
      return null;
    }
  }
  return cookieToken;
}

// ============================================================================
// 3. PER-IP & PER-ACCOUNT SLIDING-WINDOW RATE LIMITING
// ============================================================================
interface RateBucket {
  count: number;
  windowStart: number;
}

const ipRateBuckets = new Map<string, RateBucket>();
const accountRateBuckets = new Map<string, RateBucket>();

export function getClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).slice(0, 128);
}

export function checkSlidingRateLimit(
  bucketMap: Map<string, RateBucket>,
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const bucket = bucketMap.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    bucketMap.set(key, { count: 1, windowStart: now });
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - 1) };
  }
  if (bucket.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.windowStart + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec, remaining: 0 };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - bucket.count) };
}

export function checkIpBucket(
  req: Request,
  scope: string,
  limit: number,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const key = `${scope}:${getClientIp(req)}`;
  return checkSlidingRateLimit(ipRateBuckets, key, limit, windowMs);
}

export function checkAccountBucket(
  scope: string,
  accountIdentifier: string,
  limit = 8,
  windowMs = 5 * 60_000
): { allowed: boolean; retryAfterSec: number } {
  const normalized = accountIdentifier.trim().toLowerCase();
  if (!normalized) return { allowed: true, retryAfterSec: 0 };
  const hash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
  const key = `${scope}:${hash}`;
  return checkSlidingRateLimit(accountRateBuckets, key, limit, windowMs);
}

export function clearAccountBucket(scope: string, accountIdentifier: string): void {
  const normalized = accountIdentifier.trim().toLowerCase();
  if (!normalized) return;
  const hash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
  accountRateBuckets.delete(`${scope}:${hash}`);
}

// ============================================================================
// 4. SERVER-VERIFIED SLIDER / SLOT PUZZLE CHALLENGE ENGINE
// ============================================================================
export type PuzzlePieceId = 'vinyl' | 'mic' | 'fader' | 'wave';

const PUZZLE_PIECES: readonly PuzzlePieceId[] = ['vinyl', 'mic', 'fader', 'wave'] as const;
const PUZZLE_PIECE_LABELS: Record<PuzzlePieceId, string> = {
  vinyl: 'Vinyl Deck',
  mic: 'Stage Mic',
  fader: 'Mixer Fader',
  wave: 'Sound Wave',
};

const PUZZLE_TTL_MS = 10 * 60_000; // 10 minutes
const PUZZLE_MAX_ATTEMPTS = 4;
const PUZZLE_TOLERANCE_PERCENT = 4.5; // +/- 4.5% on 0..100 horizontal track
const PUZZLE_MIN_INTERACTION_MS = 160;
const PUZZLE_MAX_ACTIVE = 5000;

interface ServerPuzzleChallenge {
  id: string;
  ip: string;
  targetX: number; // integer 24..82 (never sent in JSON payload!)
  slotY: number; // integer 32..66
  pieceId: PuzzlePieceId;
  seed: number;
  attempts: number;
  maxAttempts: number;
  createdAt: number;
  expiresAt: number;
  verifiedAt: number | null;
  consumed: boolean;
}

const puzzleChallenges = new Map<string, ServerPuzzleChallenge>();

function sweepExpiredPuzzles(): void {
  const now = Date.now();
  for (const [id, item] of puzzleChallenges.entries()) {
    if (now > item.expiresAt || item.consumed) {
      puzzleChallenges.delete(id);
    }
  }
  if (puzzleChallenges.size > PUZZLE_MAX_ACTIVE) {
    const excess = puzzleChallenges.size - PUZZLE_MAX_ACTIVE;
    let removed = 0;
    for (const key of puzzleChallenges.keys()) {
      puzzleChallenges.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export interface IssuedPuzzleChallenge {
  challengeId: string;
  challengeToken: string;
  pieceId: PuzzlePieceId;
  pieceLabel: string;
  slotY: number;
  stageImageUrl: string;
  maxAttempts: number;
  expiresInSec: number;
}

export function createPuzzleChallenge(req: Request, jwtSecret: string): IssuedPuzzleChallenge {
  sweepExpiredPuzzles();

  const id = crypto.randomBytes(16).toString('hex');
  const targetX = crypto.randomInt(26, 83); // 26..82%
  const slotY = crypto.randomInt(34, 67); // 34..66%
  const pieceId = PUZZLE_PIECES[crypto.randomInt(0, PUZZLE_PIECES.length)];
  const seed = crypto.randomInt(1000, 999999);
  const now = Date.now();
  const expiresAt = now + PUZZLE_TTL_MS;

  const record: ServerPuzzleChallenge = {
    id,
    ip: getClientIp(req),
    targetX,
    slotY,
    pieceId,
    seed,
    attempts: 0,
    maxAttempts: PUZZLE_MAX_ATTEMPTS,
    createdAt: now,
    expiresAt,
    verifiedAt: null,
    consumed: false,
  };

  puzzleChallenges.set(id, record);

  // Sign only challenge ID & purpose — targetX stays strictly server-side
  const challengeToken = jwt.sign(
    { typ: 'puzzle_challenge', cid: id },
    jwtSecret,
    { expiresIn: Math.floor(PUZZLE_TTL_MS / 1000) }
  );

  return {
    challengeId: id,
    challengeToken,
    pieceId,
    pieceLabel: PUZZLE_PIECE_LABELS[pieceId],
    slotY,
    stageImageUrl: `/api/auth/puzzle/stage/${id}`,
    maxAttempts: PUZZLE_MAX_ATTEMPTS,
    expiresInSec: Math.floor(PUZZLE_TTL_MS / 1000),
  };
}

function renderPieceIconPath(pieceId: PuzzlePieceId, cx: number, cy: number): string {
  switch (pieceId) {
    case 'vinyl':
      return `<circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="#22d3ee" stroke-width="2" opacity="0.9"/>
              <circle cx="${cx}" cy="${cy}" r="4" fill="#22d3ee" opacity="0.85"/>`;
    case 'mic':
      return `<rect x="${cx - 4.5}" y="${cy - 11}" width="9" height="14" rx="4.5" fill="none" stroke="#e879f9" stroke-width="2" opacity="0.95"/>
              <path d="M${cx - 8} ${cy + 1} a8 8 0 0 0 16 0 M${cx} ${cy + 9} v4 M${cx - 5} ${cy + 13} h10" fill="none" stroke="#e879f9" stroke-width="2" stroke-linecap="round" opacity="0.9"/>`;
    case 'fader':
      return `<line x1="${cx - 7}" y1="${cy - 11}" x2="${cx - 7}" y2="${cy + 11}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
              <line x1="${cx + 7}" y1="${cy - 11}" x2="${cx + 7}" y2="${cy + 11}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
              <rect x="${cx - 11}" y="${cy - 4}" width="8" height="5" rx="1.5" fill="#22d3ee"/>
              <rect x="${cx + 3}" y="${cy + 2}" width="8" height="5" rx="1.5" fill="#e879f9"/>`;
    case 'wave':
      return `<path d="M${cx - 12} ${cy} h3 l2.5 -9 l4 18 l4 -14 l2.5 5 h4" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
  }
}

/**
 * Generates a server-side SVG backdrop with the target puzzle slot baked into the visual stage.
 * Zero user input is interpolated; all coordinates come exclusively from server-side challenge state.
 */
export function renderPuzzleStageSvg(challengeId: string): string | null {
  if (!/^[a-f0-9]{32}$/.test(challengeId)) return null;
  const challenge = puzzleChallenges.get(challengeId);
  if (!challenge || Date.now() > challenge.expiresAt || challenge.consumed) return null;

  const width = 360;
  const height = 104;
  // Track inset matches the draggable slider piece range [22px .. width-22px]
  const padX = 22;
  const usableWidth = width - padX * 2;
  const slotCx = Math.round(padX + (challenge.targetX / 100) * usableWidth);
  const slotCy = Math.round((challenge.slotY / 100) * height);

  // Deterministic booth equalizer bars as decorative stage background
  const bars: string[] = [];
  let rng = challenge.seed;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };
  const barCount = 34;
  for (let i = 0; i < barCount; i++) {
    const bx = 12 + i * 10;
    const bh = Math.round(14 + nextRand() * 58);
    const by = height - bh - 6;
    const hue = i % 3 === 0 ? '#a21caf' : i % 3 === 1 ? '#0891b2' : '#4338ca';
    bars.push(
      `<rect x="${bx}" y="${by}" width="5" height="${bh}" rx="2.5" fill="${hue}" opacity="${(0.16 + nextRand() * 0.22).toFixed(2)}"/>`
    );
  }

  // Subtle decorative horizontal guide line passing through slotCy
  const slotHalf = 19;
  const slotX = slotCx - slotHalf;
  const slotY = slotCy - slotHalf;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#09090b"/>
      <stop offset="55%" stop-color="#141122"/>
      <stop offset="100%" stop-color="#091520"/>
    </linearGradient>
    <linearGradient id="slotStroke" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#22d3ee"/>
      <stop offset="100%" stop-color="#e879f9"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="12" fill="url(#bg)"/>
  ${bars.join('')}
  <line x1="14" y1="${slotCy}" x2="${width - 14}" y2="${slotCy}" stroke="#ffffff" stroke-opacity="0.08" stroke-dasharray="4 4"/>
  <!-- Target cutout slot -->
  <rect x="${slotX}" y="${slotY}" width="38" height="38" rx="10" fill="#050507" fill-opacity="0.86" stroke="url(#slotStroke)" stroke-width="2" stroke-dasharray="5 3"/>
  <circle cx="${slotCx}" cy="${slotCy}" r="23" fill="none" stroke="#22d3ee" stroke-opacity="0.22" stroke-width="1"/>
  ${renderPieceIconPath(challenge.pieceId, slotCx, slotCy)}
</svg>`;
}

export interface PuzzleVerifyResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  verificationToken?: string;
  attemptsRemaining?: number;
  expired?: boolean;
}

export function verifyPuzzleChallenge(
  req: Request,
  jwtSecret: string,
  payload: {
    challengeToken?: unknown;
    positionX?: unknown;
    pieceId?: unknown;
    dragDurationMs?: unknown;
  }
): PuzzleVerifyResult {
  const challengeToken = typeof payload.challengeToken === 'string' ? payload.challengeToken.trim() : '';
  const positionX = typeof payload.positionX === 'number' ? payload.positionX : Number(payload.positionX);
  const pieceId = typeof payload.pieceId === 'string' ? payload.pieceId.trim() : '';
  const dragDurationMs =
    typeof payload.dragDurationMs === 'number' ? payload.dragDurationMs : Number(payload.dragDurationMs);

  if (!challengeToken || !Number.isFinite(positionX) || positionX < 0 || positionX > 100) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid puzzle submission. Please drag the piece into the slot and try again.',
    };
  }

  let decoded: { typ?: string; cid?: string };
  try {
    decoded = jwt.verify(challengeToken, jwtSecret) as { typ?: string; cid?: string };
  } catch {
    return {
      ok: false,
      statusCode: 400,
      error: 'Puzzle challenge expired. Requesting a fresh puzzle.',
      expired: true,
    };
  }

  if (decoded.typ !== 'puzzle_challenge' || !decoded.cid) {
    return { ok: false, statusCode: 400, error: 'Invalid puzzle challenge token.' };
  }

  const challenge = puzzleChallenges.get(decoded.cid);
  const now = Date.now();
  if (!challenge || now > challenge.expiresAt || challenge.consumed) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Puzzle challenge expired or already used. Please solve a new puzzle.',
      expired: true,
    };
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    puzzleChallenges.delete(challenge.id);
    return {
      ok: false,
      statusCode: 429,
      error: 'Too many incorrect puzzle attempts. Please refresh the puzzle and try again.',
      attemptsRemaining: 0,
      expired: true,
    };
  }

  challenge.attempts += 1;
  const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);

  // Enforce human interaction timing and piece/position match
  const elapsedSinceIssue = now - challenge.createdAt;
  const validTiming =
    elapsedSinceIssue >= PUZZLE_MIN_INTERACTION_MS &&
    (!Number.isFinite(dragDurationMs) || dragDurationMs >= 80);
  const pieceMatches = pieceId === challenge.pieceId;
  const delta = Math.abs(positionX - challenge.targetX);
  const positionMatches = delta <= PUZZLE_TOLERANCE_PERCENT;

  if (!validTiming || !pieceMatches || !positionMatches) {
    if (remaining === 0) {
      puzzleChallenges.delete(challenge.id);
      return {
        ok: false,
        statusCode: 429,
        error: 'Puzzle attempt limit reached. Loading a new puzzle challenge.',
        attemptsRemaining: 0,
        expired: true,
      };
    }
    return {
      ok: false,
      statusCode: 400,
      error: `Not quite aligned — slide the piece into the matching slot (${remaining} ${remaining === 1 ? 'try' : 'tries'} left).`,
      attemptsRemaining: remaining,
    };
  }

  challenge.verifiedAt = now;
  challenge.expiresAt = now + PUZZLE_TTL_MS;
  const verificationToken = jwt.sign(
    {
      typ: 'puzzle_verified',
      cid: challenge.id,
      ip: getClientIp(req),
    },
    jwtSecret,
    { expiresIn: Math.floor(PUZZLE_TTL_MS / 1000) }
  );

  return {
    ok: true,
    statusCode: 200,
    verificationToken,
    attemptsRemaining: remaining,
  };
}

/**
 * Single-use server-side verification gate required on sign-in, sign-up, and host-code login.
 * Atomically marks the verified challenge as consumed to prevent replay attacks.
 */
export function consumeVerifiedPuzzleToken(
  req: Request,
  jwtSecret: string,
  verificationToken: unknown
): { ok: boolean; statusCode: number; error?: string } {
  const token = typeof verificationToken === 'string' ? verificationToken.trim() : '';
  if (!token) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Please complete the slider puzzle verification before continuing.',
    };
  }

  let decoded: { typ?: string; cid?: string; ip?: string };
  try {
    decoded = jwt.verify(token, jwtSecret) as { typ?: string; cid?: string; ip?: string };
  } catch {
    return {
      ok: false,
      statusCode: 400,
      error: 'Puzzle verification expired. Please complete the slider puzzle again.',
    };
  }

  if (decoded.typ !== 'puzzle_verified' || !decoded.cid) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid puzzle verification token. Please complete the puzzle again.',
    };
  }

  const challenge = puzzleChallenges.get(decoded.cid);
  const now = Date.now();
  if (!challenge || !challenge.verifiedAt || challenge.consumed || now > challenge.expiresAt) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Puzzle verification was already used or expired. Please solve a fresh puzzle.',
    };
  }

  // Bind to requesting IP when available
  const reqIp = getClientIp(req);
  if (challenge.ip && reqIp && challenge.ip !== reqIp) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Puzzle verification session mismatch. Please solve the puzzle again.',
    };
  }

  // Mark consumed so token cannot be replayed
  challenge.consumed = true;
  puzzleChallenges.delete(challenge.id);
  return { ok: true, statusCode: 200 };
}

// Periodic cleanup of expired rate-limit buckets & puzzle challenges
setInterval(() => {
  const now = Date.now();
  sweepExpiredPuzzles();
  for (const [k, b] of ipRateBuckets.entries()) {
    if (now - b.windowStart > 10 * 60_000) ipRateBuckets.delete(k);
  }
  for (const [k, b] of accountRateBuckets.entries()) {
    if (now - b.windowStart > 15 * 60_000) accountRateBuckets.delete(k);
  }
}, 2 * 60_000).unref();
