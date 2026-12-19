import { Pool, PoolConfig } from 'pg';
import type {
  MediaDatabase,
  MediaLibraryCategory,
  MediaTrack,
  Playlist,
  TrackFormat,
  MediaSourceType,
  HostSubscriptionStatus,
} from '../../types/index.js';

export interface EncryptedEnvelopeRecord {
  iv: string;
  authTag: string;
  data: string;
}

export interface StoredUserRow {
  id: string;
  emailHash: string;
  username: string;
  passwordHash: string;
  role: 'host' | 'player' | 'guest';
  encryptedProfile: EncryptedEnvelopeRecord;
  createdAt: number;
}

export interface TrackQueryOptions {
  databaseId?: string | null;
  libraryCode?: string | null;
  includeUnassigned?: boolean;
  folderPrefix?: string | null;
  format?: string | null;
  category?: string | null;
  query?: string;
  archived?: 'true' | 'false' | 'all';
  limit: number;
  offset: number;
}

export interface TrackQueryResult {
  tracks: MediaTrack[];
  totalMatched: number;
  totalCount: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  summary: {
    activeCount: number;
    archivedCount: number;
    formatCounts: {
      all: number;
      zip: number;
      'cdg+mp3': number;
      mp4: number;
      mp3: number;
      wav: number;
    };
    categoryCounts?: {
      all: number;
      karaoke: number;
      music: number;
      video: number;
    };
  };
}

let pool: Pool | null = null;
let pgReady = false;

function buildPoolConfig(connectionString: string, forceSsl?: boolean): PoolConfig {
  const lowerUrl = connectionString.toLowerCase();
  const explicitDisable =
    process.env.DATABASE_SSL === 'false' || lowerUrl.includes('sslmode=disable');
  const shouldUseSsl =
    !explicitDisable &&
    (forceSsl === true ||
      process.env.DATABASE_SSL === 'true' ||
      lowerUrl.includes('sslmode=require') ||
      lowerUrl.includes('sslmode=verify') ||
      lowerUrl.includes('db.canner.ca'));

  const config: PoolConfig = {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  if (shouldUseSsl) {
    config.ssl = {
      rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
    };
  }

  return config;
}

export function isPostgresEnabled(): boolean {
  return pgReady && pool !== null;
}

export function getDbHealthStatus(): { mode: 'postgres' | 'local-memory'; connected: boolean } {
  return {
    mode: pgReady ? 'postgres' : 'local-memory',
    connected: pgReady,
  };
}

async function createSchema(activePool: Pool): Promise<void> {
  await activePool.query(`
    CREATE TABLE IF NOT EXISTS cp_users (
      id TEXT PRIMARY KEY,
      email_hash TEXT UNIQUE NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      encrypted_profile JSONB NOT NULL,
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cp_media_databases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      folder_url TEXT NOT NULL,
      source TEXT NOT NULL,
      category TEXT,
      library_code TEXT,
      track_count INTEGER NOT NULL DEFAULT 0,
      last_synced BIGINT NOT NULL,
      format_counts JSONB NOT NULL DEFAULT '{"mp3":0,"cdg+mp3":0,"zip":0,"mp4":0,"wav":0}'::jsonb
    );

    ALTER TABLE cp_media_databases ADD COLUMN IF NOT EXISTS category TEXT;
    ALTER TABLE cp_media_databases ADD COLUMN IF NOT EXISTS library_code TEXT;
    CREATE INDEX IF NOT EXISTS idx_cp_dbs_library_code ON cp_media_databases (library_code);

    CREATE TABLE IF NOT EXISTS cp_media_tracks (
      id TEXT PRIMARY KEY,
      database_id TEXT NOT NULL REFERENCES cp_media_databases(id) ON DELETE CASCADE,
      path_key TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      format TEXT NOT NULL,
      category TEXT,
      folder_url TEXT NOT NULL,
      file_path TEXT NOT NULL,
      song_key TEXT,
      bpm INTEGER,
      genre TEXT NOT NULL DEFAULT 'General',
      era TEXT NOT NULL DEFAULT '2000s',
      duration_sec INTEGER NOT NULL DEFAULT 210,
      source TEXT NOT NULL DEFAULT 'local',
      disc_id TEXT,
      file_size_bytes BIGINT,
      stream_url TEXT,
      added_at BIGINT NOT NULL,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      archived_at BIGINT,
      UNIQUE (database_id, path_key)
    );

    ALTER TABLE cp_media_tracks ADD COLUMN IF NOT EXISTS category TEXT;
    ALTER TABLE cp_media_tracks ADD COLUMN IF NOT EXISTS stream_url TEXT;

    CREATE INDEX IF NOT EXISTS idx_cp_tracks_db_archived ON cp_media_tracks (database_id, is_archived);
    CREATE INDEX IF NOT EXISTS idx_cp_tracks_format ON cp_media_tracks (format);
    CREATE INDEX IF NOT EXISTS idx_cp_tracks_category ON cp_media_tracks (category);
    CREATE INDEX IF NOT EXISTS idx_cp_tracks_added_at ON cp_media_tracks (added_at DESC);

    CREATE TABLE IF NOT EXISTS cp_playlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      track_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at BIGINT NOT NULL,
      target_duration_min INTEGER,
      tags JSONB
    );

    CREATE TABLE IF NOT EXISTS cp_app_state (
      state_key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cp_subscriptions (
      user_id TEXT PRIMARY KEY,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      tier TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT FALSE,
      payload JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cp_subs_customer ON cp_subscriptions (stripe_customer_id);
  `);
}

export async function initPostgres(): Promise<boolean> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    console.log('[ShowDrive DB] DATABASE_URL not set — running in local memory/file mode.');
    return false;
  }

  const tryConnect = async (forceSsl?: boolean): Promise<Pool> => {
    const candidate = new Pool(buildPoolConfig(connectionString, forceSsl));
    candidate.on('error', (err) => {
      if (pgReady) {
        console.warn('[ShowDrive DB] Postgres pool connection notice:', err.message);
      }
    });
    try {
      await candidate.query('SELECT 1');
      return candidate;
    } catch (err) {
      await candidate.end().catch(() => {});
      throw err;
    }
  };

  try {
    try {
      pool = await tryConnect();
    } catch (firstErr) {
      // Retry once with TLS enabled (e.g., managed Postgres requiring SSL without sslmode in URL)
      const msg = firstErr instanceof Error ? firstErr.message : '';
      if (msg.toLowerCase().includes('ssl') || msg.toLowerCase().includes('pg_hba')) {
        pool = await tryConnect(true);
      } else {
        throw firstErr;
      }
    }

    await createSchema(pool);
    pgReady = true;
    console.log('[ShowDrive DB] Connected to PostgreSQL (Canner/managed persistence active).');
    return true;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isLoopbackRefused =
      /ECONNREFUSED/i.test(errMsg) && /(127\.0\.0\.1|localhost|::1)/i.test(`${connectionString} ${errMsg}`);
    if (isLoopbackRefused || process.env.NODE_ENV !== 'production') {
      console.log(`[ShowDrive DB] Local PostgreSQL not running (${errMsg}) — using local file/memory persistence.`);
    } else {
      console.warn('[ShowDrive DB] PostgreSQL unavailable, falling back to local mode:', errMsg);
    }
    if (pool) {
      await pool.end().catch(() => {});
      pool = null;
    }
    pgReady = false;
    return false;
  }
}

export async function closePostgres(): Promise<void> {
  if (pool) {
    const closing = pool;
    pool = null;
    pgReady = false;
    await closing.end().catch(() => {});
  }
}

// ============================================================================
// USERS PERSISTENCE
// ============================================================================
function mapUserRow(r: any): StoredUserRow {
  return {
    id: r.id,
    emailHash: r.email_hash,
    username: r.username,
    passwordHash: r.password_hash,
    role: r.role as 'host' | 'player' | 'guest',
    encryptedProfile: r.encrypted_profile as EncryptedEnvelopeRecord,
    createdAt: Number(r.created_at),
  };
}

export async function loadUsersFromPg(): Promise<StoredUserRow[]> {
  if (!isPostgresEnabled() || !pool) return [];
  const res = await pool.query(
    `SELECT id, email_hash, username, password_hash, role, encrypted_profile, created_at FROM cp_users`
  );
  return res.rows.map(mapUserRow);
}

export async function findUserByIdInPg(userId: string): Promise<StoredUserRow | null> {
  if (!isPostgresEnabled() || !pool || !userId) return null;
  const res = await pool.query(
    `SELECT id, email_hash, username, password_hash, role, encrypted_profile, created_at
     FROM cp_users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );
  return res.rows.length > 0 ? mapUserRow(res.rows[0]) : null;
}

export async function findUserByEmailHashInPg(emailHash: string): Promise<StoredUserRow | null> {
  if (!isPostgresEnabled() || !pool || !emailHash) return null;
  const res = await pool.query(
    `SELECT id, email_hash, username, password_hash, role, encrypted_profile, created_at
     FROM cp_users
     WHERE email_hash = $1
     LIMIT 1`,
    [emailHash]
  );
  return res.rows.length > 0 ? mapUserRow(res.rows[0]) : null;
}

export async function upsertUserToPg(user: StoredUserRow): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(
    `INSERT INTO cp_users (id, email_hash, username, password_hash, role, encrypted_profile, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     ON CONFLICT (email_hash) DO UPDATE SET
       username = EXCLUDED.username,
       password_hash = CASE
         WHEN EXCLUDED.password_hash IN ('GOOGLE_OAUTH_MANAGED', 'OAUTH_MANAGED')
              AND cp_users.password_hash NOT IN ('GOOGLE_OAUTH_MANAGED', 'OAUTH_MANAGED')
         THEN cp_users.password_hash
         ELSE EXCLUDED.password_hash
       END,
       role = EXCLUDED.role,
       encrypted_profile = EXCLUDED.encrypted_profile`,
    [
      user.id,
      user.emailHash,
      user.username,
      user.passwordHash,
      user.role,
      JSON.stringify(user.encryptedProfile),
      user.createdAt,
    ]
  );
}


// ============================================================================
// MEDIA DATABASES & 250k+ TRACKS (SQL-BACKED, LOW RAM)
// ============================================================================
function normalizeMediaCategory(val?: string | null): MediaLibraryCategory | undefined {
  if (val === 'karaoke' || val === 'music' || val === 'video') return val;
  return undefined;
}

function inferPgCategory(
  explicitCat: string | null | undefined,
  dbCat: string | null | undefined,
  dbName: string | null | undefined,
  folderUrl: string | null | undefined,
  filePath: string | null | undefined,
  format: string | null | undefined,
  genre: string | null | undefined
): MediaLibraryCategory {
  const direct = normalizeMediaCategory(explicitCat) || normalizeMediaCategory(dbCat);
  if (direct) return direct;

  const meta = `${dbName || ''} ${folderUrl || ''} ${filePath || ''}`.toLowerCase();
  if (/\(strictly music library\)|strictly music|\bdj music\b|\bmusic library\b/.test(meta)) return 'music';
  if (/\(music videos library\)|music videos?|\bvideo library\b/.test(meta)) return 'video';
  if (/\(karaoke library\)|\bkaraoke\b|\bcdg\b|\bkarafun\b/.test(meta)) return 'karaoke';

  const fmt = (format || '').toLowerCase();
  if (fmt === 'cdg+mp3' || fmt === 'zip' || /karaoke/i.test(genre || '')) return 'karaoke';
  if (fmt === 'mp4' || fmt === 'avi' || fmt === 'wmv') return 'video';
  return 'music';
}

const PG_EFFECTIVE_CATEGORY_EXPR = `COALESCE(
  NULLIF(t.category, ''),
  NULLIF(d.category, ''),
  CASE
    WHEN LOWER(COALESCE(d.name, '') || ' ' || COALESCE(t.folder_url, '') || ' ' || COALESCE(t.file_path, '')) ~ '\\(strictly music library\\)|strictly music|\\bdj music\\b|\\bmusic library\\b' THEN 'music'
    WHEN LOWER(COALESCE(d.name, '') || ' ' || COALESCE(t.folder_url, '') || ' ' || COALESCE(t.file_path, '')) ~ '\\(music videos library\\)|music videos?|\\bvideo library\\b' THEN 'video'
    WHEN LOWER(COALESCE(d.name, '') || ' ' || COALESCE(t.folder_url, '') || ' ' || COALESCE(t.file_path, '')) ~ '\\(karaoke library\\)|\\bkaraoke\\b|\\bcdg\\b|\\bkarafun\\b' THEN 'karaoke'
    WHEN t.format IN ('cdg+mp3', 'zip') OR LOWER(COALESCE(t.genre, '')) LIKE '%karaoke%' THEN 'karaoke'
    WHEN t.format IN ('mp4', 'avi', 'wmv') THEN 'video'
    ELSE 'music'
  END
)`;

function mapTrackRow(r: any): MediaTrack {
  const resolvedCategory = inferPgCategory(
    r.category,
    r.db_category,
    r.db_name,
    r.folder_url,
    r.file_path,
    r.format,
    r.genre
  );
  return {
    id: r.id,
    title: r.title,
    artist: r.artist,
    format: r.format as TrackFormat,
    category: resolvedCategory,
    folderUrl: r.folder_url,
    filePath: r.file_path,
    key: r.song_key || undefined,
    bpm: r.bpm !== null && r.bpm !== undefined ? Number(r.bpm) : undefined,
    genre: r.genre,
    era: r.era,
    durationSec: Number(r.duration_sec),
    source: r.source as MediaSourceType,
    databaseId: r.database_id,
    discId: r.disc_id || undefined,
    fileSizeBytes: r.file_size_bytes !== null && r.file_size_bytes !== undefined ? Number(r.file_size_bytes) : undefined,
    streamUrl: r.stream_url || undefined,
    addedAt: Number(r.added_at),
    isArchived: Boolean(r.is_archived),
    archivedAt: r.archived_at !== null && r.archived_at !== undefined ? Number(r.archived_at) : undefined,
  };
}

export async function loadDatabasesFromPg(): Promise<MediaDatabase[]> {
  if (!isPostgresEnabled() || !pool) return [];
  const res = await pool.query(
    `SELECT id, name, folder_url, source, category, library_code, track_count, last_synced, format_counts
     FROM cp_media_databases
     ORDER BY last_synced DESC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    folderUrl: r.folder_url,
    source: r.source as MediaSourceType,
    category: normalizeMediaCategory(r.category),
    libraryCode: r.library_code ? String(r.library_code) : undefined,
    trackCount: Number(r.track_count),
    lastSynced: Number(r.last_synced),
    formatCounts: (r.format_counts || { mp3: 0, 'cdg+mp3': 0, zip: 0, mp4: 0, wav: 0 }) as MediaDatabase['formatCounts'],
  }));
}

export async function upsertDatabaseToPg(db: MediaDatabase): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(
    `INSERT INTO cp_media_databases (id, name, folder_url, source, category, library_code, track_count, last_synced, format_counts)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       folder_url = EXCLUDED.folder_url,
       source = EXCLUDED.source,
       category = COALESCE(EXCLUDED.category, cp_media_databases.category),
       library_code = EXCLUDED.library_code,
       track_count = EXCLUDED.track_count,
       last_synced = EXCLUDED.last_synced,
       format_counts = EXCLUDED.format_counts`,
    [
      db.id,
      db.name,
      db.folderUrl,
      db.source,
      db.category ?? null,
      db.libraryCode ?? null,
      db.trackCount,
      db.lastSynced,
      JSON.stringify(db.formatCounts),
    ]
  );
}

export async function deleteDatabasesFromPg(
  databaseIds: string[],
  deleteTracks = true
): Promise<{ deletedDatabases: number; deletedTracks: number }> {
  if (!isPostgresEnabled() || !pool || databaseIds.length === 0) {
    return { deletedDatabases: 0, deletedTracks: 0 };
  }
  const uniqueIds = Array.from(new Set(databaseIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { deletedDatabases: 0, deletedTracks: 0 };

  let deletedTracks = 0;
  if (deleteTracks) {
    const trRes = await pool.query(
      `DELETE FROM cp_media_tracks WHERE database_id = ANY($1::text[])`,
      [uniqueIds]
    );
    deletedTracks = trRes.rowCount ?? 0;
  }

  const dbRes = await pool.query(
    `DELETE FROM cp_media_databases WHERE id = ANY($1::text[])`,
    [uniqueIds]
  );

  return {
    deletedDatabases: dbRes.rowCount ?? 0,
    deletedTracks,
  };
}

export async function countTracksInPg(): Promise<number> {
  if (!isPostgresEnabled() || !pool) return 0;
  const res = await pool.query(`SELECT COUNT(*)::int AS cnt FROM cp_media_tracks`);
  return res.rows[0]?.cnt ?? 0;
}

export async function bulkInsertTracksToPg(
  databaseId: string,
  tracks: Array<MediaTrack & { pathKey: string }>
): Promise<{ addedCount: number; skippedDuplicates: number; updatedDb: MediaDatabase | null }> {
  if (!isPostgresEnabled() || !pool) {
    return { addedCount: 0, skippedDuplicates: 0, updatedDb: null };
  }

  let addedCount = 0;
  const BATCH_SIZE = 500;

  for (let offset = 0; offset < tracks.length; offset += BATCH_SIZE) {
    const batch = tracks.slice(offset, offset + BATCH_SIZE);
    const values: any[] = [];
    const placeholders: string[] = [];

    for (let i = 0; i < batch.length; i++) {
      const t = batch[i];
      const base = i * 21;
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16}, $${base + 17}, $${base + 18}, $${base + 19}, $${base + 20}, $${base + 21})`
      );
      values.push(
        t.id,
        databaseId,
        t.pathKey,
        t.title,
        t.artist,
        t.format,
        t.category ?? null,
        t.folderUrl,
        t.filePath,
        t.key ?? null,
        t.bpm ?? null,
        t.genre || 'General',
        t.era || '2000s',
        t.durationSec || 210,
        t.source || 'local',
        t.discId ?? null,
        t.fileSizeBytes !== undefined && Number.isFinite(t.fileSizeBytes) ? Math.floor(t.fileSizeBytes) : null,
        t.streamUrl ?? null,
        t.addedAt || Date.now(),
        Boolean(t.isArchived),
        t.archivedAt ?? null
      );
    }

    const insertRes = await pool.query(
      `INSERT INTO cp_media_tracks (
         id, database_id, path_key, title, artist, format, category, folder_url, file_path,
         song_key, bpm, genre, era, duration_sec, source, disc_id, file_size_bytes, stream_url,
         added_at, is_archived, archived_at
       )
       VALUES ${placeholders.join(', ')}
       ON CONFLICT (database_id, path_key) DO UPDATE SET
         stream_url = COALESCE(EXCLUDED.stream_url, cp_media_tracks.stream_url),
         file_size_bytes = COALESCE(EXCLUDED.file_size_bytes, cp_media_tracks.file_size_bytes)`,
      values
    );
    addedCount += insertRes.rowCount || 0;
  }

  // Recompute exact database counts in SQL
  const statsRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE format = 'mp3')::int AS mp3,
       COUNT(*) FILTER (WHERE format = 'cdg+mp3')::int AS cdg_mp3,
       COUNT(*) FILTER (WHERE format = 'zip')::int AS zip,
       COUNT(*) FILTER (WHERE format = 'mp4')::int AS mp4,
       COUNT(*) FILTER (WHERE format = 'wav')::int AS wav
     FROM cp_media_tracks
     WHERE database_id = $1`,
    [databaseId]
  );

  const row = statsRes.rows[0];
  const formatCounts = {
    mp3: row?.mp3 ?? 0,
    'cdg+mp3': row?.cdg_mp3 ?? 0,
    zip: row?.zip ?? 0,
    mp4: row?.mp4 ?? 0,
    wav: row?.wav ?? 0,
  };
  const now = Date.now();

  const dbUpdateRes = await pool.query(
    `UPDATE cp_media_databases
     SET track_count = $1, format_counts = $2::jsonb, last_synced = $3
     WHERE id = $4
     RETURNING id, name, folder_url, source, category, library_code, track_count, last_synced, format_counts`,
    [row?.total ?? 0, JSON.stringify(formatCounts), now, databaseId]
  );

  const d = dbUpdateRes.rows[0];
  const updatedDb: MediaDatabase | null = d
    ? {
        id: d.id,
        name: d.name,
        folderUrl: d.folder_url,
        source: d.source as MediaSourceType,
        category: normalizeMediaCategory(d.category),
        libraryCode: d.library_code ? String(d.library_code) : undefined,
        trackCount: Number(d.track_count),
        lastSynced: Number(d.last_synced),
        formatCounts: d.format_counts,
      }
    : null;

  return {
    addedCount,
    skippedDuplicates: Math.max(0, tracks.length - addedCount),
    updatedDb,
  };
}

export async function queryTracksFromPg(opts: TrackQueryOptions): Promise<TrackQueryResult> {
  if (!isPostgresEnabled() || !pool) {
    return {
      tracks: [],
      totalMatched: 0,
      totalCount: 0,
      offset: opts.offset,
      limit: opts.limit,
      hasMore: false,
      summary: {
        activeCount: 0,
        archivedCount: 0,
        formatCounts: { all: 0, zip: 0, 'cdg+mp3': 0, mp4: 0, mp3: 0, wav: 0 },
        categoryCounts: { all: 0, karaoke: 0, music: 0, video: 0 },
      },
    };
  }

  const dbFilter = opts.databaseId && opts.databaseId !== 'all' ? opts.databaseId : null;
  const libraryCodeFilter =
    typeof opts.libraryCode === 'string' && opts.libraryCode.trim()
      ? opts.libraryCode
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 24)
      : null;
  const includeUnassigned = Boolean(opts.includeUnassigned);
  const archivedMode = opts.archived || 'false';
  const fmtFilter = opts.format && opts.format !== 'all' ? opts.format : null;
  const catFilter = normalizeMediaCategory(opts.category) || null;
  const searchQuery = opts.query ? opts.query.trim() : '';

  // 1. Summary counts scoped to active library code + selected database (and active/archived tab)
  const summaryParams: any[] = [];
  const summaryWhereParts: string[] = [];
  if (dbFilter) {
    summaryParams.push(dbFilter);
    summaryWhereParts.push(`t.database_id = $${summaryParams.length}`);
  }
  if (libraryCodeFilter) {
    summaryParams.push(libraryCodeFilter);
    const p = `$${summaryParams.length}`;
    summaryWhereParts.push(
      includeUnassigned
        ? `(d.library_code = ${p} OR d.library_code IS NULL OR d.library_code = '')`
        : `d.library_code = ${p}`
    );
  }
  const dbClause = summaryWhereParts.length > 0 ? `WHERE ${summaryWhereParts.join(' AND ')}` : '';

  const tabCondition =
    archivedMode === 'all'
      ? 'TRUE'
      : archivedMode === 'true'
      ? 't.is_archived = TRUE'
      : 't.is_archived = FALSE';

  const summaryRes = await pool.query(
    `SELECT
       COUNT(*)::int AS total_count,
       COUNT(*) FILTER (WHERE t.is_archived = FALSE)::int AS active_count,
       COUNT(*) FILTER (WHERE t.is_archived = TRUE)::int AS archived_count,
       COUNT(*) FILTER (WHERE ${tabCondition})::int AS tab_all,
       COUNT(*) FILTER (WHERE ${tabCondition} AND t.format = 'zip')::int AS tab_zip,
       COUNT(*) FILTER (WHERE ${tabCondition} AND t.format = 'cdg+mp3')::int AS tab_cdg,
       COUNT(*) FILTER (WHERE ${tabCondition} AND t.format = 'mp4')::int AS tab_mp4,
       COUNT(*) FILTER (WHERE ${tabCondition} AND t.format = 'mp3')::int AS tab_mp3,
       COUNT(*) FILTER (WHERE ${tabCondition} AND t.format = 'wav')::int AS tab_wav,
       COUNT(*) FILTER (WHERE ${tabCondition} AND (${PG_EFFECTIVE_CATEGORY_EXPR}) = 'karaoke')::int AS cat_karaoke,
       COUNT(*) FILTER (WHERE ${tabCondition} AND (${PG_EFFECTIVE_CATEGORY_EXPR}) = 'music')::int AS cat_music,
       COUNT(*) FILTER (WHERE ${tabCondition} AND (${PG_EFFECTIVE_CATEGORY_EXPR}) = 'video')::int AS cat_video
     FROM cp_media_tracks t
     LEFT JOIN cp_media_databases d ON d.id = t.database_id
     ${dbClause}`,
    summaryParams
  );

  const s = summaryRes.rows[0] || {};

  // 2. Build parameterized WHERE clause for filtered results
  const whereParts: string[] = [];
  const whereParams: any[] = [];

  if (dbFilter) {
    whereParams.push(dbFilter);
    whereParts.push(`t.database_id = $${whereParams.length}`);
  }
  if (libraryCodeFilter) {
    whereParams.push(libraryCodeFilter);
    const p = `$${whereParams.length}`;
    whereParts.push(
      includeUnassigned
        ? `(d.library_code = ${p} OR d.library_code IS NULL OR d.library_code = '')`
        : `d.library_code = ${p}`
    );
  }
  const normalizedFolderPrefix = opts.folderPrefix
    ? opts.folderPrefix.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : '';
  if (normalizedFolderPrefix) {
    if (normalizedFolderPrefix === '__root__') {
      whereParts.push(`POSITION('/' IN TRIM(LEADING '/' FROM REPLACE(t.file_path, E'\\\\', '/'))) = 0`);
    } else {
      const escapedPrefix = normalizedFolderPrefix.replace(/[%_\\]/g, '\\$&');
      whereParams.push(`${escapedPrefix}/%`);
      whereParts.push(
        `TRIM(LEADING '/' FROM REPLACE(t.file_path, E'\\\\', '/')) ILIKE $${whereParams.length} ESCAPE '\\'`
      );
    }
  }
  if (archivedMode === 'true') {
    whereParts.push(`t.is_archived = TRUE`);
  } else if (archivedMode !== 'all') {
    whereParts.push(`t.is_archived = FALSE`);
  }
  if (catFilter) {
    whereParams.push(catFilter);
    whereParts.push(`(${PG_EFFECTIVE_CATEGORY_EXPR}) = $${whereParams.length}`);
  }
  if (fmtFilter) {
    if (fmtFilter === 'karaoke_all') {
      whereParts.push(`(t.format IN ('cdg+mp3', 'zip') OR (${PG_EFFECTIVE_CATEGORY_EXPR}) = 'karaoke')`);
    } else {
      whereParams.push(fmtFilter);
      whereParts.push(`t.format = $${whereParams.length}`);
    }
  }
  if (searchQuery) {
    whereParams.push(`%${searchQuery}%`);
    const p = `$${whereParams.length}`;
    whereParts.push(
      `(t.title ILIKE ${p} OR t.artist ILIKE ${p} OR t.genre ILIKE ${p} OR COALESCE(t.disc_id, '') ILIKE ${p} OR t.file_path ILIKE ${p} OR COALESCE(t.song_key, '') ILIKE ${p})`
    );
  }

  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total_matched
     FROM cp_media_tracks t
     LEFT JOIN cp_media_databases d ON d.id = t.database_id
     ${whereSql}`,
    whereParams
  );
  const totalMatched = countRes.rows[0]?.total_matched ?? 0;

  const pageParams = [...whereParams, opts.limit, opts.offset];
  const rowsRes = await pool.query(
    `SELECT t.*, d.category AS db_category, d.name AS db_name
     FROM cp_media_tracks t
     LEFT JOIN cp_media_databases d ON d.id = t.database_id
     ${whereSql}
     ORDER BY t.added_at DESC, t.id ASC
     LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
    pageParams
  );

  const tracks = rowsRes.rows.map(mapTrackRow);

  return {
    tracks,
    totalMatched,
    totalCount: s.total_count ?? 0,
    offset: opts.offset,
    limit: opts.limit,
    hasMore: opts.offset + tracks.length < totalMatched,
    summary: {
      activeCount: s.active_count ?? 0,
      archivedCount: s.archived_count ?? 0,
      formatCounts: {
        all: s.tab_all ?? 0,
        zip: s.tab_zip ?? 0,
        'cdg+mp3': s.tab_cdg ?? 0,
        mp4: s.tab_mp4 ?? 0,
        mp3: s.tab_mp3 ?? 0,
        wav: s.tab_wav ?? 0,
      },
      categoryCounts: {
        all: s.tab_all ?? 0,
        karaoke: s.cat_karaoke ?? 0,
        music: s.cat_music ?? 0,
        video: s.cat_video ?? 0,
      },
    },
  };
}

export async function setTrackArchivedInPg(trackId: string, archived: boolean): Promise<MediaTrack | null> {
  if (!isPostgresEnabled() || !pool) return null;
  const archivedAt = archived ? Date.now() : null;
  const res = await pool.query(
    `UPDATE cp_media_tracks
     SET is_archived = $1, archived_at = $2
     WHERE id = $3
     RETURNING *`,
    [archived, archivedAt, trackId]
  );
  return res.rows[0] ? mapTrackRow(res.rows[0]) : null;
}

export async function sampleTracksFromPg(
  era?: string,
  format?: string,
  limit = 10
): Promise<MediaTrack[]> {
  if (!isPostgresEnabled() || !pool) return [];
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const whereParts: string[] = ['is_archived = FALSE'];
  const params: any[] = [];

  if (era && era !== 'all') {
    params.push(era);
    whereParts.push(`era = $${params.length}`);
  }
  if (format && format !== 'all') {
    params.push(format);
    whereParts.push(`format = $${params.length}`);
  }

  params.push(safeLimit);
  let res = await pool.query(
    `SELECT * FROM cp_media_tracks
     WHERE ${whereParts.join(' AND ')}
     ORDER BY RANDOM()
     LIMIT $${params.length}`,
    params
  );

  if (res.rows.length === 0 && whereParts.length > 1) {
    res = await pool.query(
      `SELECT * FROM cp_media_tracks
       WHERE is_archived = FALSE
       ORDER BY RANDOM()
       LIMIT $1`,
      [safeLimit]
    );
  }

  return res.rows.map(mapTrackRow);
}

// ============================================================================
// PLAYLISTS PERSISTENCE
// ============================================================================
export async function loadPlaylistsFromPg(): Promise<Playlist[]> {
  if (!isPostgresEnabled() || !pool) return [];
  const res = await pool.query(
    `SELECT id, name, description, track_ids, created_at, target_duration_min, tags
     FROM cp_playlists
     ORDER BY created_at DESC`
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    trackIds: Array.isArray(r.track_ids) ? r.track_ids : [],
    createdAt: Number(r.created_at),
    targetDurationMin: r.target_duration_min !== null && r.target_duration_min !== undefined ? Number(r.target_duration_min) : undefined,
    tags: Array.isArray(r.tags) ? r.tags : undefined,
  }));
}

export async function getFolderDirCountsFromPg(
  archivedMode: 'true' | 'false' | 'all' = 'false',
  libraryCode?: string | null,
  includeUnassigned = false
): Promise<Array<{ databaseId: string; dirPath: string; trackCount: number }>> {
  if (!isPostgresEnabled() || !pool) return [];
  const whereParts: string[] = [];
  const params: any[] = [];

  if (archivedMode === 'true') {
    whereParts.push('t.is_archived = TRUE');
  } else if (archivedMode !== 'all') {
    whereParts.push('t.is_archived = FALSE');
  }

  const normalizedLib =
    typeof libraryCode === 'string' && libraryCode.trim()
      ? libraryCode
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 24)
      : '';
  if (normalizedLib) {
    params.push(normalizedLib);
    const p = `$${params.length}`;
    whereParts.push(
      includeUnassigned
        ? `(d.library_code = ${p} OR d.library_code IS NULL OR d.library_code = '')`
        : `d.library_code = ${p}`
    );
  }

  const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const res = await pool.query(
    `SELECT
       t.database_id,
       CASE
         WHEN POSITION('/' IN TRIM(LEADING '/' FROM REPLACE(t.file_path, E'\\\\', '/'))) > 0
           THEN REGEXP_REPLACE(TRIM(LEADING '/' FROM REPLACE(t.file_path, E'\\\\', '/')), '/[^/]+$', '')
         ELSE ''
       END AS dir_path,
       COUNT(*)::int AS track_count
     FROM cp_media_tracks t
     LEFT JOIN cp_media_databases d ON d.id = t.database_id
     ${whereClause}
     GROUP BY t.database_id, dir_path`,
    params
  );
  return res.rows.map((r) => ({
    databaseId: String(r.database_id),
    dirPath: String(r.dir_path || ''),
    trackCount: Number(r.track_count) || 0,
  }));
}

export async function getTracksByIdsFromPg(trackIds: string[]): Promise<MediaTrack[]> {
  if (!isPostgresEnabled() || !pool || trackIds.length === 0) return [];
  const res = await pool.query(
    `SELECT * FROM cp_media_tracks WHERE id = ANY($1::text[])`,
    [trackIds]
  );
  const byId = new Map<string, MediaTrack>();
  for (const row of res.rows) {
    const mapped = mapTrackRow(row);
    byId.set(mapped.id, mapped);
  }
  return trackIds.map((id) => byId.get(id)).filter((t): t is MediaTrack => Boolean(t));
}

export async function deletePlaylistFromPg(playlistId: string): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(`DELETE FROM cp_playlists WHERE id = $1`, [playlistId]);
}

export async function upsertPlaylistToPg(playlist: Playlist): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(
    `INSERT INTO cp_playlists (id, name, description, track_ids, created_at, target_duration_min, tags)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       track_ids = EXCLUDED.track_ids,
       target_duration_min = EXCLUDED.target_duration_min,
       tags = EXCLUDED.tags`,
    [
      playlist.id,
      playlist.name,
      playlist.description || '',
      JSON.stringify(playlist.trackIds || []),
      playlist.createdAt,
      playlist.targetDurationMin ?? null,
      playlist.tags ? JSON.stringify(playlist.tags) : null,
    ]
  );
}

// ============================================================================
// APP STATE SNAPSHOTS (SINGER PROFILES, POINTS, LEADERBOARD, WISHLIST)
// ============================================================================
export async function loadAppSnapshotFromPg<T>(stateKey: string): Promise<T | null> {
  if (!isPostgresEnabled() || !pool) return null;
  const res = await pool.query(`SELECT payload FROM cp_app_state WHERE state_key = $1`, [stateKey]);
  return res.rows[0] ? (res.rows[0].payload as T) : null;
}

export async function saveAppSnapshotToPg(stateKey: string, payload: unknown): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(
    `INSERT INTO cp_app_state (state_key, payload, updated_at)
     VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (state_key) DO UPDATE SET
       payload = EXCLUDED.payload,
       updated_at = EXCLUDED.updated_at`,
    [stateKey, JSON.stringify(payload), Date.now()]
  );
}

// ============================================================================
// STRIPE SUBSCRIPTIONS PERSISTENCE
// ============================================================================
export async function loadSubscriptionsFromPg(): Promise<Array<{ userId: string; subscription: HostSubscriptionStatus }>> {
  if (!isPostgresEnabled() || !pool) return [];
  const res = await pool.query(`SELECT user_id, payload FROM cp_subscriptions`);
  return res.rows.map((r) => ({
    userId: String(r.user_id),
    subscription: r.payload as HostSubscriptionStatus,
  }));
}

export async function upsertSubscriptionToPg(userId: string, sub: HostSubscriptionStatus): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(
    `INSERT INTO cp_subscriptions (
       user_id, stripe_customer_id, stripe_subscription_id, tier, active, payload, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     ON CONFLICT (user_id) DO UPDATE SET
       stripe_customer_id = EXCLUDED.stripe_customer_id,
       stripe_subscription_id = EXCLUDED.stripe_subscription_id,
       tier = EXCLUDED.tier,
       active = EXCLUDED.active,
       payload = EXCLUDED.payload,
       updated_at = EXCLUDED.updated_at`,
    [
      userId,
      sub.stripeCustomerId ?? null,
      sub.stripeSubscriptionId ?? null,
      sub.tier,
      Boolean(sub.active),
      JSON.stringify(sub),
      Date.now(),
    ]
  );
}

export async function findSubscriptionUserByCustomerIdInPg(
  stripeCustomerId: string
): Promise<{ userId: string; subscription: HostSubscriptionStatus } | null> {
  if (!isPostgresEnabled() || !pool) return null;
  const res = await pool.query(
    `SELECT user_id, payload FROM cp_subscriptions WHERE stripe_customer_id = $1 LIMIT 1`,
    [stripeCustomerId]
  );
  if (!res.rows[0]) return null;
  return {
    userId: String(res.rows[0].user_id),
    subscription: res.rows[0].payload as HostSubscriptionStatus,
  };
}

export async function deleteUserFromPg(userId: string): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(`DELETE FROM cp_users WHERE id = $1`, [userId]);
}

export async function deleteSubscriptionFromPg(userId: string): Promise<void> {
  if (!isPostgresEnabled() || !pool) return;
  await pool.query(`DELETE FROM cp_subscriptions WHERE user_id = $1`, [userId]);
}
