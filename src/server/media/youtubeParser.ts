import { StreamingPlaylistItem } from '../../types/index.js';

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,80}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export interface YouTubeParseResult {
  success: boolean;
  platform: 'youtube';
  playlistTitle?: string;
  sourceUrl: string;
  trackCount?: number;
  estimatedDurationMin?: number;
  tracks?: StreamingPlaylistItem[];
  filteredOutCount?: number;
  blockedAdultCount?: number;
  error?: string;
}

// ============================================================================
// STRICT CONTENT SAFETY & KARAOKE / MUSIC-ONLY MODERATION ENGINE
// Policy: Only family-safe Karaoke & Music videos allowed. Zero Pornography.
// ============================================================================

const ZERO_PORNOGRAPHY_POLICY_ERROR =
  'Blocked by ShowDrive Content Policy: Only family-safe karaoke and music videos are allowed. Pornography, nudity, and sexually explicit content are strictly prohibited.';

const MUSIC_ONLY_POLICY_ERROR =
  'Only karaoke and music videos can be uploaded. Non-music videos, age-restricted clips, and explicit content are automatically blocked.';

const EMBED_DISABLED_POLICY_ERROR =
  'This YouTube title restricts playback outside YouTube and cannot play inside the app window. It has been automatically excluded.';

const MAX_MUSIC_TRACK_DURATION_SEC = 15 * 60; // 15 minutes max for any karaoke/music track

// Blocked explicit/adult/pornographic terms (word-boundary matched on normalized text)
const EXPLICIT_ADULT_PATTERNS: RegExp[] = [
  /\b(porn|porno|pornography|pornstar|pornhub|xvideos|xnxx|xhamster|redtube|youporn|brazzers|bangbros|naughtyamerica|realitykings|spankbang|eporner|tube8|beeg|chaturbate|stripchat|myfreecams|livejasmin|cam4|bongacams|onlyfans|fansly|manyvids|clips4sale|rule34|hentai|ecchi|nsfw)\b/i,
  /\b(xxx|18\+|21\+|nsfl|adult\s*video|adult\s*film|adult\s*movie|sex\s*tape|sextape|sex\s*video|sex\s*scene|hardcore\s*sex|softcore|erotica|erotic\s*massage|nude\s*yoga|naked\s*yoga|naked\s*news)\b/i,
  /\b(blowjob|handjob|footjob|titjob|rimjob|creampie|gangbang|threesome|foursome|bukkake|cumshot|deepthroat|dildo|vibrator|masturbat\w*|orgasm|fisting|anal\s*sex|oral\s*sex|bdsm|bondage|fetish\s*video|dominatrix|cuckold|milf|dilf|stepmom\s*stuck|stepsis|incest|jav\s*uncensored|uncensored\s*jav)\b/i,
  /\b(nude|nudity|naked|topless|bottomless|striptease|strip\s*tease|strip\s*club|lap\s*dance|camgirl|cam\s*girl|cam\s*show|escort\s*service|prostitut\w*|shemale|femdom)\b/i,
  /\b(transparent\s*try[\s-]*on|see[\s-]*through\s*try[\s-]*on|sheer\s*try[\s-]*on|lingerie\s*try[\s-]*on|micro\s*bikini|thong\s*try[\s-]*on|nip\s*slip|wardrobe\s*malfunction\s*nude|boob\s*flash|pussy|cock\s*suck|penis|vagina|clitoris)\b/i,
];

// Clearly non-music video patterns (unless explicitly tagged karaoke/music)
const NON_MUSIC_PATTERNS: RegExp[] = [
  /\b(try[\s-]*on\s*haul|bikini\s*haul|lingerie\s*haul|clothing\s*haul|unboxing|mukbang|gameplay|playthrough|walkthrough|let'?s\s*play|speedrun|twitch\s*vod|full\s*podcast|podcast\s*episode|daily\s*vlog|morning\s*routine|grwm|get\s*ready\s*with\s*me|prank\s*gone\s*wrong|social\s*experiment|breaking\s*news|news\s*update|press\s*conference|full\s*movie|movie\s*recap|asmr\s*roleplay|asmr\s*ear\s*licking|coding\s*tutorial|excel\s*tutorial|makeup\s*tutorial|workout\s*routine|yoga\s*class)\b/i,
];

// Non-music YouTube categories (reject unless explicitly a verified karaoke/backing track)
const BLOCKED_YOUTUBE_CATEGORIES = new Set([
  'gaming',
  'news & politics',
  'sports',
  'autos & vehicles',
  'pets & animals',
  'science & technology',
  'howto & style',
  'travel & events',
  'nonprofits & activism',
  'education',
  'comedy',
  'film & animation',
  'people & blogs',
]);

// Strong positive signals that a video/channel is karaoke or music
const STRONG_KARAOKE_PATTERNS: RegExp[] = [
  /\b(karaoke|instrumental|backing\s*track|sing[\s-]*along|sing\s*king|karafun|sing2piano|sunfly|zoom\s*karaoke|stingray\s*karaoke|party\s*tyme|karaoke\s*version|lyric\s*video|with\s*lyrics|piano\s*karaoke|acoustic\s*karaoke|guitar\s*karaoke|no\s*vocals|minus\s*one|ccg\s*karaoke)\b/i,
];

const STRONG_MUSIC_PATTERNS: RegExp[] = [
  ...STRONG_KARAOKE_PATTERNS,
  /\b(official\s*music\s*video|official\s*video|official\s*audio|official\s*lyric|music\s*video|vevo|-\s*topic|records|recordings|music\s*group|remastered|acoustic\s*version|live\s*session|live\s*performance|unplugged|cover\s*by|vocal\s*cover|piano\s*cover|guitar\s*cover|drum\s*cover|remix|mashup|duet|medley|soundtrack|ost|theme\s*song|ft\.|feat\.|featuring|audio\s*only|clean\s*version|radio\s*edit|studio\s*version|mtv|billboard|symphony|orchestra|choir|band|singer|song|ballad|rock|pop|country|hip[\s-]*hop|r&b|jazz|blues|soul|reggae|disco|funk|gospel|folk|metal|indie|motown)\b/i,
];

function normalizeModerationText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[+]/g, '+')
    .toLowerCase();
}

export function containsExplicitAdultContent(...fields: Array<string | undefined | null>): boolean {
  const combined = fields
    .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    .join(' ');
  if (!combined) return false;

  const rawLower = combined.toLowerCase();
  const normalized = normalizeModerationText(combined);

  for (const pattern of EXPLICIT_ADULT_PATTERNS) {
    if (pattern.test(rawLower) || pattern.test(normalized)) {
      return true;
    }
  }
  return false;
}

export function hasStrongKaraokeSignal(...fields: Array<string | undefined | null>): boolean {
  const combined = fields.filter(Boolean).join(' ');
  return STRONG_KARAOKE_PATTERNS.some((re) => re.test(combined));
}

export function hasStrongMusicSignal(...fields: Array<string | undefined | null>): boolean {
  const combined = fields.filter(Boolean).join(' ');
  return STRONG_MUSIC_PATTERNS.some((re) => re.test(combined));
}

function hasNonMusicSignal(...fields: Array<string | undefined | null>): boolean {
  const combined = fields.filter(Boolean).join(' ');
  return NON_MUSIC_PATTERNS.some((re) => re.test(combined));
}

/**
 * Validates free-form song queue / custom request submissions and optional stream URLs
 * against the Zero-Pornography and Music/Karaoke-Only policy.
 */
export function validateSongSubmissionSafety(input: {
  songTitle?: string;
  artist?: string;
  notes?: string;
  streamUrl?: string;
  youtubeId?: string;
}): { allowed: boolean; reason?: string } {
  if (containsExplicitAdultContent(input.songTitle, input.artist, input.notes, input.streamUrl)) {
    return { allowed: false, reason: ZERO_PORNOGRAPHY_POLICY_ERROR };
  }

  if (input.streamUrl && typeof input.streamUrl === 'string' && input.streamUrl.trim()) {
    try {
      const parsed = new URL(input.streamUrl.trim());
      const host = parsed.hostname.toLowerCase();
      const allowedHost = ALLOWED_YOUTUBE_HOSTS.has(host) || host === 'open.spotify.com';
      if (parsed.protocol !== 'https:' || !allowedHost) {
        return {
          allowed: false,
          reason: 'Only official HTTPS YouTube or Spotify music/karaoke links are permitted.',
        };
      }
    } catch {
      return {
        allowed: false,
        reason: 'Invalid stream URL format.',
      };
    }
  }

  if (input.youtubeId && !VIDEO_ID_RE.test(input.youtubeId.trim())) {
    return { allowed: false, reason: 'Invalid YouTube video ID.' };
  }

  return { allowed: true };
}

interface WatchPageSafetyMetadata {
  videoId: string;
  title: string;
  author: string;
  category: string;
  isFamilySafe: boolean;
  isAgeRestricted: boolean;
  isEmbeddable: boolean;
  durationSec: number;
  keywords: string[];
  shortDescription: string;
}

const EMBED_CACHE_TTL_MS = 30 * 60 * 1000;
const embeddabilityCache = new Map<string, { playable: boolean; checkedAt: number }>();

/**
 * Verifies whether a YouTube video can actually play inside an embedded iframe in the app window.
 * Rejects videos where the uploader or music label disabled embedding (Error 101 / 150),
 * private/deleted videos, and age-gated videos.
 */
export async function isYouTubeVideoEmbeddable(videoId: string): Promise<boolean> {
  if (!VIDEO_ID_RE.test(videoId)) return false;

  const cached = embeddabilityCache.get(videoId);
  if (cached && Date.now() - cached.checkedAt < EMBED_CACHE_TTL_MS) {
    return cached.playable;
  }

  const record = (playable: boolean) => {
    if (embeddabilityCache.size > 2000) {
      const oldestKey = embeddabilityCache.keys().next().value;
      if (oldestKey) embeddabilityCache.delete(oldestKey);
    }
    embeddabilityCache.set(videoId, { playable, checkedAt: Date.now() });
    return playable;
  };

  try {
    // 1. Official YouTube oEmbed check: immediately returns 401/403/404 when embedding is disabled or video is private
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const oembedResp = await fetch(oembedUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(4500),
      headers: { Accept: 'application/json' },
    });
    if (!oembedResp.ok) {
      return record(false);
    }

    // 2. Embed player page check: catches VEVO/label Content-ID videos that return 200 on oEmbed
    // but show Error 101/150 ("Playback on other websites has been disabled by the video owner") inside iframes
    const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?hl=en`;
    const embedResp = await fetch(embedUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!embedResp.ok) {
      return record(false);
    }
    const embedHtml = await embedResp.text();
    const isBotGate = /confirm you.{0,4}re not a bot/i.test(embedHtml);
    if (!isBotGate) {
      if (
        /"playableInEmbed"\s*:\s*false/i.test(embedHtml) ||
        /"status"\s*:\s*"(?:UNPLAYABLE|ERROR)"/i.test(embedHtml) ||
        /playback on other websites has been disabled|this video is unavailable|video is private|watch on youtube/i.test(
          embedHtml
        )
      ) {
        return record(false);
      }
    }

    return record(true);
  } catch {
    // Network/timeout on embed verification: do not cache permanently, exclude unverified title
    return false;
  }
}

async function filterTracksByInAppEmbeddability(
  candidates: StreamingPlaylistItem[],
  maxResults: number
): Promise<{ playable: StreamingPlaylistItem[]; excludedCount: number }> {
  const playable: StreamingPlaylistItem[] = [];
  let excludedCount = 0;
  const CONCURRENCY = 6;

  for (let i = 0; i < candidates.length && playable.length < maxResults; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);
    const checks = await Promise.all(
      batch.map(async (item) => {
        if (!item.youtubeId) return { item, ok: false };
        const ok = await isYouTubeVideoEmbeddable(item.youtubeId);
        return { item, ok };
      })
    );
    for (const r of checks) {
      if (r.ok) {
        if (playable.length < maxResults) {
          playable.push(r.item);
        }
      } else {
        excludedCount += 1;
      }
    }
  }

  return { playable, excludedCount };
}

/**
 * Fetches YouTube's public watch page metadata for a video ID so we can verify:
 * 1) Family-safe / non-age-restricted status (zero adult/pornographic content)
 * 2) Official YouTube category === "Music" or verified Karaoke metadata
 * 3) Track duration within reasonable music/karaoke limits
 */
async function fetchWatchPageSafetyMetadata(videoId: string): Promise<WatchPageSafetyMetadata | null> {
  // 1. Prefer official YouTube Data API v3 when configured (never bot-throttled on cloud IPs)
  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  if (apiKey) {
    try {
      const apiUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      apiUrl.searchParams.set('part', 'snippet,contentDetails,status');
      apiUrl.searchParams.set('id', videoId);
      apiUrl.searchParams.set('key', apiKey);
      const apiResp = await fetch(apiUrl.toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      });
      if (apiResp.ok) {
        const json = (await apiResp.json()) as {
          items?: Array<{
            snippet?: {
              title?: string;
              channelTitle?: string;
              categoryId?: string;
              tags?: string[];
              description?: string;
            };
            contentDetails?: {
              duration?: string;
              contentRating?: { ytRating?: string };
            };
            status?: {
              embeddable?: boolean;
              privacyStatus?: string;
            };
          }>;
        };
        const item = json.items?.[0];
        if (item?.snippet) {
          const isAgeRestricted = item.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted';
          const isEmbeddable =
            item.status?.embeddable !== false &&
            (!item.status?.privacyStatus || item.status.privacyStatus === 'public' || item.status.privacyStatus === 'unlisted');
          const categoryId = String(item.snippet.categoryId || '');
          const category = categoryId === '10' ? 'Music' : categoryId ? `Category_${categoryId}` : '';
          const durationSec = item.contentDetails?.duration
            ? parseIso8601Duration(item.contentDetails.duration)
            : 210;
          return {
            videoId,
            title: sanitizeText(item.snippet.title || ''),
            author: sanitizeText(item.snippet.channelTitle || 'YouTube'),
            category,
            isFamilySafe: !isAgeRestricted,
            isAgeRestricted,
            isEmbeddable,
            durationSec,
            keywords: Array.isArray(item.snippet.tags) ? item.snippet.tags.slice(0, 30) : [],
            shortDescription: sanitizeText(item.snippet.description || '', 400),
          };
        }
      }
    } catch {
      // Fall through to public watch page / oEmbed
    }
  }

  // 2. Public YouTube watch page inspection
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`;
  const resp = await safeFetchYouTube(watchUrl);
  if (!resp.ok) return null;
  const html = await resp.text();

  const playerData = extractJsonObjectAfterMarker(html, [
    'var ytInitialPlayerResponse = ',
    'ytInitialPlayerResponse = ',
  ]);

  const playabilityStatus = String(playerData?.playabilityStatus?.status || '');
  const playabilityReason = String(playerData?.playabilityStatus?.reason || '');
  const isBotInterstitial =
    playabilityStatus === 'LOGIN_REQUIRED' && /not a bot|confirm you.{0,4}re not a bot/i.test(playabilityReason);
  if (isBotInterstitial) {
    // Cloud server IP hit YouTube's bot interstitial; fall back to oEmbed verification
    return null;
  }

  const isAgeRestricted =
    Boolean(playerData?.playabilityStatus?.desktopLegacyAgeGateReason) ||
    /confirm your age|age[\s-]*restricted|inappropriate for some users|sensitive content|adult content/i.test(
      playabilityReason
    );

  const vd = playerData?.videoDetails || {};
  const micro = playerData?.microformat?.playerMicroformatRenderer || {};

  const title = sanitizeText(
    vd.title ||
      decodeXmlEntities((html.match(/<meta\s+name="title"\s+content="([^"]+)"/i)?.[1] || '').trim())
  );
  const author = sanitizeText(vd.author || micro.ownerChannelName || 'YouTube');
  const category = sanitizeText(
    micro.category ||
      decodeXmlEntities((html.match(/<meta\s+itemprop="genre"\s+content="([^"]+)"/i)?.[1] || '').trim()),
    60
  );
  const isFamilySafe = micro.isFamilySafe !== false && !isAgeRestricted;
  const lenSec = Number.parseInt(String(vd.lengthSeconds || micro.lengthSeconds || ''), 10);
  const durationSec = Number.isFinite(lenSec) && lenSec > 0 ? lenSec : 210;
  const keywords = Array.isArray(vd.keywords)
    ? vd.keywords.filter((k: unknown): k is string => typeof k === 'string').slice(0, 30)
    : [];
  const shortDescription = sanitizeText(vd.shortDescription || '', 400);

  if (!title && !isAgeRestricted) return null;

  const isEmbeddable =
    playerData?.playabilityStatus?.playableInEmbed !== false &&
    playabilityStatus !== 'UNPLAYABLE' &&
    playabilityStatus !== 'ERROR' &&
    !/disabled by the video owner|playback on other websites/i.test(playabilityReason);

  return {
    videoId,
    title,
    author,
    category,
    isFamilySafe,
    isAgeRestricted,
    isEmbeddable,
    durationSec,
    keywords,
    shortDescription,
  };
}

function evaluateWatchMetadataPolicy(meta: WatchPageSafetyMetadata): {
  allowed: boolean;
  blockedAsAdult?: boolean;
  reason?: string;
} {
  if (!meta.isEmbeddable) {
    return {
      allowed: false,
      reason: EMBED_DISABLED_POLICY_ERROR,
    };
  }

  if (meta.isAgeRestricted || !meta.isFamilySafe) {
    return {
      allowed: false,
      blockedAsAdult: true,
      reason: ZERO_PORNOGRAPHY_POLICY_ERROR,
    };
  }

  const keywordText = meta.keywords.join(' ');
  if (containsExplicitAdultContent(meta.title, meta.author, keywordText, meta.shortDescription)) {
    return {
      allowed: false,
      blockedAsAdult: true,
      reason: ZERO_PORNOGRAPHY_POLICY_ERROR,
    };
  }

  if (meta.durationSec > MAX_MUSIC_TRACK_DURATION_SEC) {
    return {
      allowed: false,
      reason: 'Videos longer than 15 minutes are not allowed. Upload individual karaoke or music tracks only.',
    };
  }

  const categoryLower = meta.category.toLowerCase();
  const isOfficialMusicCategory = categoryLower === 'music';
  const isKaraoke = hasStrongKaraokeSignal(meta.title, meta.author, keywordText);
  const isMusic = hasStrongMusicSignal(meta.title, meta.author, keywordText);
  const looksNonMusic = hasNonMusicSignal(meta.title, meta.author);

  if (looksNonMusic && !isKaraoke && !isOfficialMusicCategory) {
    return { allowed: false, reason: MUSIC_ONLY_POLICY_ERROR };
  }

  if (isOfficialMusicCategory || isKaraoke) {
    return { allowed: true };
  }

  // If YouTube explicitly categorized it as a non-music category (e.g., Gaming, People & Blogs, Howto)
  // and it has NO karaoke tag, block it so only music & karaoke videos can be uploaded.
  if (categoryLower && BLOCKED_YOUTUBE_CATEGORIES.has(categoryLower)) {
    return { allowed: false, reason: MUSIC_ONLY_POLICY_ERROR };
  }

  // Fallback when YouTube omits category metadata: require strong music signal
  if (isMusic) {
    return { allowed: true };
  }

  return { allowed: false, reason: MUSIC_ONLY_POLICY_ERROR };
}

function evaluatePlaylistTrackQuickHeuristic(input: {
  rawTitle: string;
  channelName: string;
  playlistTitle: string;
  durationSec: number;
}): 'allow' | 'verify' | 'reject_adult' | 'reject_non_music' {
  if (containsExplicitAdultContent(input.rawTitle, input.channelName)) {
    return 'reject_adult';
  }
  if (input.durationSec > MAX_MUSIC_TRACK_DURATION_SEC) {
    return 'reject_non_music';
  }
  const isKaraoke = hasStrongKaraokeSignal(input.rawTitle, input.channelName);
  const looksNonMusic = hasNonMusicSignal(input.rawTitle, input.channelName);
  if (looksNonMusic && !isKaraoke) {
    return 'reject_non_music';
  }
  if (isKaraoke) {
    return 'allow';
  }
  // Common music channel & artist-title patterns still verify if ambiguous,
  // while clearly music-labelled items ("Artist - Song (Official Video)", VEVO, "- Topic") pass quickly.
  const isVerifiedMusicChannel =
    /\bvevo\b/i.test(input.channelName) ||
    /\s-\s*topic$/i.test(input.channelName) ||
    /\b(records|recordings|music)\b/i.test(input.channelName);
  const hasMusicTag = /\b(official\s*music\s*video|official\s*video|official\s*audio|lyric\s*video|with\s*lyrics|music\s*video|acoustic|remix|remastered|live\s*performance)\b/i.test(
    input.rawTitle
  );
  if (isVerifiedMusicChannel || hasMusicTag) {
    return 'allow';
  }
  return 'verify';
}

async function filterPlaylistTracksWithSafetyCheck(
  rawTracks: Array<{
    item: StreamingPlaylistItem;
    rawTitle: string;
    channelName: string;
  }>,
  playlistTitle: string
): Promise<{
  allowedTracks: StreamingPlaylistItem[];
  filteredOutCount: number;
  blockedAdultCount: number;
}> {
  const allowedTracks: StreamingPlaylistItem[] = [];
  const toVerify: Array<{ item: StreamingPlaylistItem; rawTitle: string; channelName: string }> = [];
  let filteredOutCount = 0;
  let blockedAdultCount = 0;

  for (const entry of rawTracks) {
    const decision = evaluatePlaylistTrackQuickHeuristic({
      rawTitle: entry.rawTitle,
      channelName: entry.channelName,
      playlistTitle,
      durationSec: entry.item.durationSec,
    });

    if (decision === 'reject_adult') {
      blockedAdultCount += 1;
      filteredOutCount += 1;
    } else if (decision === 'reject_non_music') {
      filteredOutCount += 1;
    } else if (decision === 'allow') {
      allowedTracks.push(entry.item);
    } else {
      toVerify.push(entry);
    }
  }

  // Verify ambiguous playlist tracks against YouTube watch metadata (category === Music & isFamilySafe)
  // Run in bounded concurrent batches (up to 15 checks so imports stay fast & safe)
  const MAX_LIVE_CHECKS = 15;
  const checkBatch = toVerify.slice(0, MAX_LIVE_CHECKS);
  const overflow = toVerify.slice(MAX_LIVE_CHECKS);

  const CONCURRENCY = 5;
  for (let i = 0; i < checkBatch.length; i += CONCURRENCY) {
    const slice = checkBatch.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map(async (entry) => {
        if (!entry.item.youtubeId) return { entry, allowed: false, blockedAsAdult: false };
        try {
          const meta = await fetchWatchPageSafetyMetadata(entry.item.youtubeId);
          if (!meta) {
            // Fallback when cloud IP hits YouTube bot interstitial: verify embeddable (non-age-restricted) via oEmbed
            // and require music/karaoke signal without non-music or adult content.
            const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
              `https://www.youtube.com/watch?v=${entry.item.youtubeId}`
            )}&format=json`;
            const oeResp = await safeFetchYouTube(oembedUrl);
            if (!oeResp.ok) return { entry, allowed: false, blockedAsAdult: false };
            const oeData = (await oeResp.json()) as { title?: string; author_name?: string };
            const oeTitle = sanitizeText(oeData.title || entry.rawTitle);
            const oeAuthor = sanitizeText(oeData.author_name || entry.channelName);
            if (containsExplicitAdultContent(oeTitle, oeAuthor)) {
              return { entry, allowed: false, blockedAsAdult: true };
            }
            if (hasNonMusicSignal(oeTitle, oeAuthor) && !hasStrongKaraokeSignal(oeTitle, oeAuthor)) {
              return { entry, allowed: false, blockedAsAdult: false };
            }
            const looksLikeMusicTrack =
              hasStrongMusicSignal(oeTitle, oeAuthor) ||
              (hasStrongMusicSignal(playlistTitle) && /\s[-–—]\s/.test(oeTitle));
            return { entry, allowed: looksLikeMusicTrack, blockedAsAdult: false };
          }
          const verdict = evaluateWatchMetadataPolicy(meta);
          return {
            entry: {
              ...entry,
              item: {
                ...entry.item,
                durationSec: meta.durationSec || entry.item.durationSec,
              },
            },
            allowed: verdict.allowed,
            blockedAsAdult: Boolean(verdict.blockedAsAdult),
          };
        } catch {
          return { entry, allowed: false, blockedAsAdult: false };
        }
      })
    );

    for (const r of results) {
      if (r.allowed) {
        allowedTracks.push(r.entry.item);
      } else {
        filteredOutCount += 1;
        if (r.blockedAsAdult) blockedAdultCount += 1;
      }
    }
  }

  // For remaining tracks beyond the live-check cap in huge playlists:
  // only allow if the playlist itself has a strong karaoke/music title AND the track has an "Artist - Song" or music pattern
  const playlistIsMusicThemed = hasStrongMusicSignal(playlistTitle);
  for (const entry of overflow) {
    if (
      playlistIsMusicThemed &&
      /\s[-–—]\s/.test(entry.rawTitle) &&
      !hasNonMusicSignal(entry.rawTitle, entry.channelName)
    ) {
      allowedTracks.push(entry.item);
    } else {
      filteredOutCount += 1;
    }
  }

  // Verify in-app embeddability so playlists never import YouTube videos that fail with Error 101/150
  const MAX_EMBED_VERIFIED = 40;
  const embedCheckResult = await filterTracksByInAppEmbeddability(
    allowedTracks.slice(0, MAX_EMBED_VERIFIED),
    MAX_EMBED_VERIFIED
  );
  filteredOutCount += embedCheckResult.excludedCount;

  return {
    allowedTracks: embedCheckResult.playable,
    filteredOutCount,
    blockedAdultCount,
  };
}

function sanitizeText(value: unknown, maxLen = 180): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function parseDurationText(text: string): number {
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 210;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1 && parts[0] > 0) return parts[0];
  return 210;
}

function parseArtistAndTitle(rawTitle: string, channelName?: string): { title: string; artist: string } {
  const cleaned = sanitizeText(rawTitle, 180);
  const fallbackChannel = sanitizeText(channelName || 'YouTube Karaoke', 80);

  // Strip common karaoke channel tails after "|" or "//"
  const mainPart = cleaned.split(/\s+\|\s+|\s+\/\/\s+/)[0].trim();

  // Split on " - " or " – " or " — "
  const dashMatch = mainPart.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (dashMatch) {
    const left = dashMatch[1].trim();
    const right = dashMatch[2].trim();

    // Detect Sing King / Karafun patterns: "Artist - Song (Karaoke Version)" vs "Song - Artist (Karaoke)"
    const rightHasKaraokeTag = /\((?:official\s+)?(?:karaoke|instrumental|lyrics|sing\s*king|backing)[^)]*\)/i.test(right)
      || /\[(?:karaoke|instrumental|lyrics)[^\]]*\]/i.test(right);

    if (rightHasKaraokeTag) {
      // Usually "Artist - Song (Karaoke Version)"
      return {
        artist: left,
        title: right,
      };
    }

    return {
      artist: left,
      title: right,
    };
  }

  return {
    title: mainPart || cleaned || 'Untitled YouTube Track',
    artist: fallbackChannel || 'YouTube Karaoke',
  };
}

/**
 * Validates that a user-supplied URL is strictly an HTTPS YouTube URL
 * and extracts validated playlistId and/or videoId.
 */
export function extractValidatedYouTubeIds(rawUrl: string): {
  valid: boolean;
  playlistId?: string;
  videoId?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please paste a YouTube playlist or video URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Paste a full https://youtube.com/... or https://youtu.be/... link.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTPS YouTube URLs are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  if (containsExplicitAdultContent(trimmed)) {
    return {
      valid: false,
      error: ZERO_PORNOGRAPHY_POLICY_ERROR,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'Only official YouTube links (youtube.com, music.youtube.com, youtu.be) are supported.',
    };
  }

  let playlistId: string | undefined;
  let videoId: string | undefined;

  const listParam = parsed.searchParams.get('list');
  if (listParam && PLAYLIST_ID_RE.test(listParam)) {
    playlistId = listParam;
  }

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    if (seg && VIDEO_ID_RE.test(seg)) {
      videoId = seg;
    }
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam && VIDEO_ID_RE.test(vParam)) {
      videoId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live') &&
        VIDEO_ID_RE.test(segments[1])
      ) {
        videoId = segments[1];
      }
    }
  }

  if (!playlistId && !videoId) {
    return {
      valid: false,
      error: 'Could not find a valid YouTube playlist ID (?list=...) or video ID (?v=...) in that URL.',
    };
  }

  return { valid: true, playlistId, videoId };
}

/**
 * Safely fetches from a canonical https://www.youtube.com/ URL only,
 * refusing redirects to non-YouTube origins.
 */
async function safeFetchYouTube(canonicalUrl: string): Promise<globalThis.Response> {
  let currentUrl = canonicalUrl;
  for (let hop = 0; hop < 3; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !ALLOWED_YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new Error('Blocked redirect outside YouTube allowlist');
    }

    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
        Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+678',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) return response;
      const nextUrl = new URL(loc, currentUrl).toString();
      currentUrl = nextUrl;
      continue;
    }

    return response;
  }

  throw new Error('Too many redirects while contacting YouTube');
}

/**
 * Extracts a balanced JSON object starting at the first `{` after a marker in HTML.
 */
function extractJsonObjectAfterMarker(html: string, markers: string[]): any | null {
  for (const marker of markers) {
    const markerIdx = html.indexOf(marker);
    if (markerIdx === -1) continue;

    const startIdx = html.indexOf('{', markerIdx + marker.length - 1);
    if (startIdx === -1) continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let endIdx = -1;

    for (let i = startIdx; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }

    if (endIdx > startIdx) {
      try {
        return JSON.parse(html.slice(startIdx, endIdx));
      } catch {
        // Try next marker
      }
    }
  }
  return null;
}

function readYouTubeText(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => (typeof r?.text === 'string' ? r.text : '')).join('');
  }
  return '';
}

interface RawExtractedTrack {
  videoId: string;
  rawTitle: string;
  channelName: string;
  durationSec: number;
}

function extractDurationFromLockup(lm: any): number {
  const overlays = lm?.contentImage?.thumbnailViewModel?.overlays;
  if (Array.isArray(overlays)) {
    for (const ov of overlays) {
      const badges = ov?.thumbnailBottomOverlayViewModel?.badges;
      if (Array.isArray(badges)) {
        for (const b of badges) {
          const text = b?.thumbnailBadgeViewModel?.text;
          if (typeof text === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(text.trim())) {
            return parseDurationText(text);
          }
        }
      }
    }
  }
  return 210;
}

function collectPlaylistTracks(node: any, out: RawExtractedTrack[], visited = new Set<any>()): void {
  if (!node || typeof node !== 'object' || out.length >= 100) return;
  if (visited.has(node)) return;
  visited.add(node);

  if (Array.isArray(node)) {
    for (const item of node) {
      collectPlaylistTracks(item, out, visited);
      if (out.length >= 100) return;
    }
    return;
  }

  // Modern YouTube playlist renderer (2025/2026 lockupViewModel)
  if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
    const lm = node.lockupViewModel;
    const vid = typeof lm.contentId === 'string' ? lm.contentId.trim() : '';
    const titleContent =
      lm?.metadata?.lockupMetadataViewModel?.title?.content ||
      readYouTubeText(lm?.metadata?.lockupMetadataViewModel?.title);
    const channelContent =
      lm?.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
        ?.metadataParts?.[0]?.text?.content || '';

    if (VIDEO_ID_RE.test(vid) && typeof titleContent === 'string' && titleContent.trim()) {
      out.push({
        videoId: vid,
        rawTitle: sanitizeText(titleContent),
        channelName: sanitizeText(channelContent),
        durationSec: extractDurationFromLockup(lm),
      });
      if (out.length >= 100) return;
    }
  }

  // Classic YouTube playlistVideoRenderer / playlistPanelVideoRenderer
  const legacy = node.playlistVideoRenderer || node.playlistPanelVideoRenderer;
  if (legacy && typeof legacy === 'object') {
    const vid = typeof legacy.videoId === 'string' ? legacy.videoId.trim() : '';
    const rawTitle = sanitizeText(readYouTubeText(legacy.title));
    if (VIDEO_ID_RE.test(vid) && rawTitle) {
      const channelName = sanitizeText(
        readYouTubeText(legacy.shortBylineText) || readYouTubeText(legacy.longBylineText)
      );
      let durationSec = 210;
      const lenSecNum = Number.parseInt(String(legacy.lengthSeconds || ''), 10);
      if (Number.isFinite(lenSecNum) && lenSecNum > 0) {
        durationSec = lenSecNum;
      } else {
        const lenText = readYouTubeText(legacy.lengthText);
        if (lenText) durationSec = parseDurationText(lenText);
      }
      out.push({ videoId: vid, rawTitle, channelName, durationSec });
      if (out.length >= 100) return;
    }
  }

  for (const key of Object.keys(node)) {
    if (key === 'lockupViewModel' || key === 'playlistVideoRenderer' || key === 'playlistPanelVideoRenderer') {
      continue;
    }
    collectPlaylistTracks(node[key], out, visited);
    if (out.length >= 100) return;
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

async function fetchPlaylistViaAtomFeed(
  playlistId: string
): Promise<{
  playlistTitle: string;
  rawTracks: Array<{ item: StreamingPlaylistItem; rawTitle: string; channelName: string }>;
} | null> {
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
  const resp = await safeFetchYouTube(feedUrl);
  if (!resp.ok) return null;
  const xml = await resp.text();
  if (!xml.includes('<entry>')) return null;

  const feedTitleMatch = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/);
  const playlistTitle = sanitizeText(decodeXmlEntities(feedTitleMatch?.[1] || '')) || `YouTube Playlist (${playlistId.slice(0, 12)})`;

  const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
  const seen = new Set<string>();
  const rawTracks: Array<{ item: StreamingPlaylistItem; rawTitle: string; channelName: string }> = [];
  let match: RegExpExecArray | null;

  while ((match = entryRe.exec(xml)) !== null && rawTracks.length < 100) {
    const block = match[1];
    const vidMatch = block.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const authorMatch = block.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/);

    const vid = vidMatch?.[1];
    if (!vid || seen.has(vid)) continue;
    const rawTitle = sanitizeText(decodeXmlEntities(titleMatch?.[1] || ''));
    if (!rawTitle || /^\[(private|deleted)\s+video\]$/i.test(rawTitle)) continue;

    const channel = sanitizeText(decodeXmlEntities(authorMatch?.[1] || 'YouTube'));
    const { title, artist } = parseArtistAndTitle(rawTitle, channel);
    seen.add(vid);
    rawTracks.push({
      rawTitle,
      channelName: channel,
      item: {
        id: `yt_${vid}_${rawTracks.length + 1}`,
        title,
        artist,
        durationSec: 210,
        source: 'youtube',
        streamUrl: `https://www.youtube.com/watch?v=${vid}`,
        youtubeId: vid,
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        genre: 'YouTube Karaoke',
        era: 'YouTube',
      },
    });
  }

  return rawTracks.length > 0 ? { playlistTitle, rawTracks } : null;
}

async function fetchSingleVideoVerified(videoId: string): Promise<{
  track: StreamingPlaylistItem | null;
  blockedReason?: string;
}> {
  // Always inspect the public YouTube watch page first so we can verify:
  // 1) isFamilySafe & not age-restricted (Zero Pornography)
  // 2) Official YouTube category === "Music" or verified Karaoke track
  // 3) Track duration within music/karaoke bounds
  const meta = await fetchWatchPageSafetyMetadata(videoId);
  if (meta) {
    const policy = evaluateWatchMetadataPolicy(meta);
    if (!policy.allowed) {
      return { track: null, blockedReason: policy.reason || MUSIC_ONLY_POLICY_ERROR };
    }

    const { title, artist } = parseArtistAndTitle(meta.title, meta.author);
    return {
      track: {
        id: `yt_${videoId}`,
        title,
        artist,
        durationSec: meta.durationSec,
        source: 'youtube',
        streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
        youtubeId: videoId,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        genre: meta.category === 'Music' ? 'YouTube Music' : 'YouTube Karaoke',
        era: 'YouTube',
      },
    };
  }

  // Fallback to oEmbed only if watch page fetch failed — still enforce strict music/karaoke + zero-adult check
  const canonicalOEmbed = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`
  )}&format=json`;

  const resp = await safeFetchYouTube(canonicalOEmbed);
  if (!resp.ok) return { track: null };

  const data = (await resp.json()) as {
    title?: string;
    author_name?: string;
  };

  const rawTitle = sanitizeText(data.title || '');
  const channel = sanitizeText(data.author_name || 'YouTube');
  if (!rawTitle) return { track: null };

  if (containsExplicitAdultContent(rawTitle, channel)) {
    return { track: null, blockedReason: ZERO_PORNOGRAPHY_POLICY_ERROR };
  }
  if (hasNonMusicSignal(rawTitle, channel) && !hasStrongKaraokeSignal(rawTitle, channel)) {
    return { track: null, blockedReason: MUSIC_ONLY_POLICY_ERROR };
  }
  if (!hasStrongMusicSignal(rawTitle, channel)) {
    return { track: null, blockedReason: MUSIC_ONLY_POLICY_ERROR };
  }

  const embedOk = await isYouTubeVideoEmbeddable(videoId);
  if (!embedOk) {
    return { track: null, blockedReason: EMBED_DISABLED_POLICY_ERROR };
  }

  const { title, artist } = parseArtistAndTitle(rawTitle, channel);
  return {
    track: {
      id: `yt_${videoId}`,
      title,
      artist,
      durationSec: 210,
      source: 'youtube',
      streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
      youtubeId: videoId,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      genre: 'YouTube Karaoke',
      era: 'YouTube',
    },
  };
}

export async function parseYouTubeUrl(rawUrl: string): Promise<YouTubeParseResult> {
  const cleanUrl = rawUrl.trim();
  const extracted = extractValidatedYouTubeIds(cleanUrl);
  if (!extracted.valid) {
    return {
      success: false,
      platform: 'youtube',
      sourceUrl: cleanUrl,
      error: extracted.error || 'Invalid YouTube URL.',
    };
  }

  const { playlistId, videoId } = extracted;

  // 1. Playlist fetch path (if ?list=... is present)
  if (playlistId) {
    try {
      const canonicalPlaylistUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`;
      const resp = await safeFetchYouTube(canonicalPlaylistUrl);

      if (resp.ok) {
        const html = await resp.text();
        const ytData = extractJsonObjectAfterMarker(html, [
          'var ytInitialData = ',
          'window["ytInitialData"] = ',
          'ytInitialData = ',
        ]);

        if (ytData) {
          const playlistTitle =
            sanitizeText(ytData?.metadata?.playlistMetadataRenderer?.title) ||
            sanitizeText(readYouTubeText(ytData?.header?.playlistHeaderRenderer?.title)) ||
            sanitizeText(ytData?.header?.pageHeaderRenderer?.pageTitle) ||
            sanitizeText(readYouTubeText(ytData?.header?.pageHeaderRenderer?.pageTitle)) ||
            `YouTube Playlist (${playlistId.slice(0, 12)})`;

          if (containsExplicitAdultContent(playlistTitle)) {
            return {
              success: false,
              platform: 'youtube',
              sourceUrl: cleanUrl,
              error: ZERO_PORNOGRAPHY_POLICY_ERROR,
            };
          }

          const extractedRaw: RawExtractedTrack[] = [];
          collectPlaylistTracks(ytData, extractedRaw);

          const seenIds = new Set<string>();
          const candidateTracks: Array<{
            item: StreamingPlaylistItem;
            rawTitle: string;
            channelName: string;
          }> = [];

          for (const item of extractedRaw) {
            if (seenIds.has(item.videoId)) continue;
            if (!item.rawTitle || /^\[(private|deleted)\s+video\]$/i.test(item.rawTitle)) continue;

            const { title, artist } = parseArtistAndTitle(item.rawTitle, item.channelName);
            seenIds.add(item.videoId);
            candidateTracks.push({
              rawTitle: item.rawTitle,
              channelName: item.channelName,
              item: {
                id: `yt_${item.videoId}_${candidateTracks.length + 1}`,
                title,
                artist,
                durationSec: item.durationSec,
                source: 'youtube',
                streamUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
                youtubeId: item.videoId,
                thumbnailUrl: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
                genre: 'YouTube Karaoke',
                era: 'YouTube',
              },
            });

            if (candidateTracks.length >= 100) break;
          }

          if (candidateTracks.length > 0) {
            const moderated = await filterPlaylistTracksWithSafetyCheck(candidateTracks, playlistTitle);
            if (moderated.allowedTracks.length === 0) {
              return {
                success: false,
                platform: 'youtube',
                sourceUrl: cleanUrl,
                filteredOutCount: moderated.filteredOutCount,
                blockedAdultCount: moderated.blockedAdultCount,
                error:
                  moderated.blockedAdultCount > 0 ? ZERO_PORNOGRAPHY_POLICY_ERROR : MUSIC_ONLY_POLICY_ERROR,
              };
            }

            return {
              success: true,
              platform: 'youtube',
              playlistTitle,
              sourceUrl: cleanUrl,
              trackCount: moderated.allowedTracks.length,
              estimatedDurationMin: Math.max(
                1,
                Math.round(moderated.allowedTracks.reduce((sum, t) => sum + t.durationSec, 0) / 60)
              ),
              tracks: moderated.allowedTracks,
              filteredOutCount: moderated.filteredOutCount,
              blockedAdultCount: moderated.blockedAdultCount,
            };
          }
        }
      }
    } catch (err) {
      console.error('[ShowDrive YouTube Parser] Playlist HTML fetch error:', err instanceof Error ? err.message : err);
    }

    // Fallback to official YouTube Atom XML feed for public playlists
    try {
      const feedResult = await fetchPlaylistViaAtomFeed(playlistId);
      if (feedResult && feedResult.rawTracks.length > 0) {
        if (containsExplicitAdultContent(feedResult.playlistTitle)) {
          return {
            success: false,
            platform: 'youtube',
            sourceUrl: cleanUrl,
            error: ZERO_PORNOGRAPHY_POLICY_ERROR,
          };
        }

        const moderated = await filterPlaylistTracksWithSafetyCheck(
          feedResult.rawTracks,
          feedResult.playlistTitle
        );
        if (moderated.allowedTracks.length === 0) {
          return {
            success: false,
            platform: 'youtube',
            sourceUrl: cleanUrl,
            filteredOutCount: moderated.filteredOutCount,
            blockedAdultCount: moderated.blockedAdultCount,
            error:
              moderated.blockedAdultCount > 0 ? ZERO_PORNOGRAPHY_POLICY_ERROR : MUSIC_ONLY_POLICY_ERROR,
          };
        }

        return {
          success: true,
          platform: 'youtube',
          playlistTitle: feedResult.playlistTitle,
          sourceUrl: cleanUrl,
          trackCount: moderated.allowedTracks.length,
          estimatedDurationMin: Math.max(
            1,
            Math.round(moderated.allowedTracks.reduce((sum, t) => sum + t.durationSec, 0) / 60)
          ),
          tracks: moderated.allowedTracks,
          filteredOutCount: moderated.filteredOutCount,
          blockedAdultCount: moderated.blockedAdultCount,
        };
      }
    } catch (err) {
      console.error('[ShowDrive YouTube Parser] Atom feed fallback error:', err instanceof Error ? err.message : err);
    }

    // If playlist had no accessible public items, check if URL also had a specific videoId
    if (!videoId) {
      return {
        success: false,
        platform: 'youtube',
        sourceUrl: cleanUrl,
        error:
          'Could not load tracks from that YouTube playlist. Make sure the playlist is Public or Unlisted (not Private or a personalized Mix) and try again.',
      };
    }
  }

  // 2. Single video fetch path with mandatory YouTube Music/Karaoke & Family-Safe verification
  if (videoId) {
    try {
      const singleResult = await fetchSingleVideoVerified(videoId);
      if (singleResult.blockedReason) {
        return {
          success: false,
          platform: 'youtube',
          sourceUrl: cleanUrl,
          error: singleResult.blockedReason,
        };
      }
      if (singleResult.track) {
        return {
          success: true,
          platform: 'youtube',
          playlistTitle: `${singleResult.track.artist} — ${singleResult.track.title}`,
          sourceUrl: cleanUrl,
          trackCount: 1,
          estimatedDurationMin: Math.max(1, Math.round(singleResult.track.durationSec / 60)),
          tracks: [singleResult.track],
        };
      }
    } catch (err) {
      console.error('[ShowDrive YouTube Parser] Video verification error:', err instanceof Error ? err.message : err);
    }

    return {
      success: false,
      platform: 'youtube',
      sourceUrl: cleanUrl,
      error: 'That YouTube video appears unavailable or private. Verify the link works in a browser and try again.',
    };
  }

  return {
    success: false,
    platform: 'youtube',
    sourceUrl: cleanUrl,
    error: 'No playable YouTube tracks were found at that URL.',
  };
}

// ============================================================================
// BUILT-IN YOUTUBE SEARCH ENGINE (PAID PLANS)
// Uses official YouTube Data API v3 when YOUTUBE_API_KEY is configured,
// with automatic SSRF-safe public YouTube search fallback.
// ============================================================================

export interface YouTubeSearchResult {
  success: boolean;
  engine: 'youtube_data_api_v3' | 'youtube_web';
  query: string;
  tracks: StreamingPlaylistItem[];
  error?: string;
}

function parseIso8601Duration(iso: string): number {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 210;
  const h = Number.parseInt(m[1] || '0', 10);
  const min = Number.parseInt(m[2] || '0', 10);
  const s = Number.parseInt(m[3] || '0', 10);
  const total = h * 3600 + min * 60 + s;
  return total > 0 ? total : 210;
}

function collectSearchVideos(node: any, out: RawExtractedTrack[], maxItems: number, visited = new Set<any>()): void {
  if (!node || typeof node !== 'object' || out.length >= maxItems) return;
  if (visited.has(node)) return;
  visited.add(node);

  if (Array.isArray(node)) {
    for (const item of node) {
      collectSearchVideos(item, out, maxItems, visited);
      if (out.length >= maxItems) return;
    }
    return;
  }

  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    const vr = node.videoRenderer;
    const vid = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
    const rawTitle = sanitizeText(readYouTubeText(vr.title));
    if (VIDEO_ID_RE.test(vid) && rawTitle) {
      const channelName = sanitizeText(
        readYouTubeText(vr.ownerText) || readYouTubeText(vr.shortBylineText) || readYouTubeText(vr.longBylineText)
      );
      const lenText = readYouTubeText(vr.lengthText);
      const durationSec = lenText ? parseDurationText(lenText) : 210;
      out.push({ videoId: vid, rawTitle, channelName, durationSec });
      if (out.length >= maxItems) return;
    }
  }

  for (const key of Object.keys(node)) {
    if (key === 'videoRenderer') continue;
    collectSearchVideos(node[key], out, maxItems, visited);
    if (out.length >= maxItems) return;
  }
}

const OFFICIAL_MV_REJECT_PATTERNS: RegExp[] = [
  /\b(karaoke|instrumental|sing[\s-]*along|backing\s*track|minus\s*one)\b/i,
  /\b(lyric\s*video|lyrics\s*video|with\s*lyrics|audio\s*only|official\s*audio|official\s*lyric|visualizer)\b/i,
  /\b(cover|acoustic\s*cover|piano\s*cover|guitar\s*cover|drum\s*cover|violin\s*cover|remix|bootleg|mashup|megamix)\b/i,
  /\b(kidz\s*bop|kids\s*bop|minipop|chipmunks?|8[\s-]*bit|lo[\s-]*fi\s*version|metal\s*version|rock\s*version)\b/i,
  /\b(fan\s*made|fan\s*video|fan\s*edit|amv|gmv|nightcore|slowed|sped\s*up|reverb|8d\s*audio|bass\s*boosted)\b/i,
  /\b(reaction|reacts\s*to|review|breakdown|behind\s*the\s*scenes|making\s*of|teaser|trailer|preview|snippet)\b/i,
  /\b(live\s*at|live\s*from|live\s*on|live\s*performance|concert|festival|tour\s*film|unplugged|tiny\s*desk|kexp|snl|grammy)\b/i,
  /\b(tutorial|lesson|how\s*to\s*play|choreography|dance\s*practice|dance\s*video|parody|spoof|tribute|ai\s*cover)\b/i,
  /\s-\s*topic$/i, // YouTube auto-generated static album-art audio tracks (not official music videos)
];

const OFFICIAL_MV_TITLE_SIGNAL =
  /\b(official\s*(hd\s*|4k\s*|remastered\s*)?music\s*video|official\s*(hd\s*|4k\s*|remastered\s*)?video|music\s*video)\b/i;

const OFFICIAL_MV_CHANNEL_SIGNAL =
  /\b(vevo|records|recordings|atlantic|republic|interscope|columbia|warner|universal|sony\s*music|capitol|def\s*jam|rca|elektra|parlophone|island\s*records|motown|epic\s*records|virgin\s*records|emi|big\s*machine|fueled\s*by\s*ramen|sub\s*pop|spinnin|monstercat|ultra\s*music|armada\s*music|hybe|smtown|jyp|yg\s*entertainment|rhino)\b/i;

const STOP_QUERY_WORDS = new Set([
  'official',
  'music',
  'video',
  'song',
  'audio',
  'hd',
  '4k',
  'feat',
  'ft',
  'the',
  'and',
  'with',
  'by',
]);

function normalizeAlphaNum(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function channelMatchesArtistOrQuery(channelName: string, rawTitle: string, searchQuery: string): boolean {
  const chNorm = normalizeAlphaNum(channelName).replace(/\b(official|music|vevo|tv|channel)\b/g, '').trim();
  if (chNorm.length < 3) return false;

  const queryNorm = normalizeAlphaNum(searchQuery);
  const titleNorm = normalizeAlphaNum(rawTitle);

  // Full channel name appears in search query or video title (e.g., channel "Mark Ronson" or "Bruno Mars" or "Dua Lipa")
  if (queryNorm.includes(chNorm) || titleNorm.includes(chNorm)) {
    return true;
  }

  // Significant tokens of the channel name match the search query (e.g. "MarkRonsonVEVO" -> "markronson")
  const chCompact = chNorm.replace(/\s+/g, '');
  const queryCompact = queryNorm.replace(/\s+/g, '');
  if (chCompact.length >= 4 && queryCompact.includes(chCompact)) {
    return true;
  }

  // Multi-word channel overlap with artist tokens in title/query
  const chWords = chNorm.split(' ').filter((w) => w.length >= 3 && !STOP_QUERY_WORDS.has(w));
  if (chWords.length > 0 && chWords.every((w) => queryNorm.includes(w) || titleNorm.includes(w))) {
    return true;
  }

  return false;
}

function scoreOfficialReleaseMusicVideo(rawTitle: string, channelName: string, searchQuery: string): number {
  const combined = `${rawTitle} ${channelName}`;
  for (const rejectRe of OFFICIAL_MV_REJECT_PATTERNS) {
    if (rejectRe.test(combined)) return -1;
  }

  const hasOfficialVideoTitle = OFFICIAL_MV_TITLE_SIGNAL.test(rawTitle);
  const isVevo = /\bvevo\b/i.test(channelName);
  const isLabelChannel = OFFICIAL_MV_CHANNEL_SIGNAL.test(channelName);
  const isArtistChannel = channelMatchesArtistOrQuery(channelName, rawTitle, searchQuery);

  // Strict Official Release enforcement:
  // Must BOTH have an official music video signal (or VEVO channel) AND come from the artist's own channel, VEVO, or a verified record label
  if (!hasOfficialVideoTitle && !isVevo) {
    return -1;
  }
  if (!isVevo && !isLabelChannel && !isArtistChannel) {
    return -1;
  }

  // Score how closely the video title matches the requested song tokens
  const queryTokens = normalizeAlphaNum(searchQuery)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP_QUERY_WORDS.has(w));
  const titleNorm = normalizeAlphaNum(rawTitle);
  const matchedTokens = queryTokens.filter((tok) => titleNorm.includes(tok) || normalizeAlphaNum(channelName).includes(tok));
  const tokenCoverage = queryTokens.length > 0 ? matchedTokens.length / queryTokens.length : 1;
  if (queryTokens.length >= 2 && tokenCoverage < 0.45) {
    return -1;
  }

  let score = Math.round(tokenCoverage * 100);
  if (isVevo) score += 90;
  if (isArtistChannel) score += 85;
  if (isLabelChannel) score += 60;
  if (hasOfficialVideoTitle) score += 45;
  if (/\bofficial\s*(hd\s*|4k\s*)?music\s*video\b/i.test(rawTitle)) score += 15;
  return score;
}

async function searchViaYouTubeDataApiV3(
  searchQuery: string,
  maxResults: number,
  apiKey: string,
  mode: 'karaoke' | 'music' | 'official_video' = 'karaoke'
): Promise<StreamingPlaylistItem[]> {
  const fetchCount = mode === 'official_video' ? Math.min(25, Math.max(15, maxResults * 3)) : maxResults;
  const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoEmbeddable', 'true');
  searchUrl.searchParams.set('videoCategoryId', '10'); // YouTube Official Music Category ONLY
  searchUrl.searchParams.set('safeSearch', 'strict'); // Zero Adult / Explicit Content
  searchUrl.searchParams.set('maxResults', String(fetchCount));
  searchUrl.searchParams.set('q', searchQuery);
  searchUrl.searchParams.set('key', apiKey);

  const resp = await fetch(searchUrl.toString(), {
    method: 'GET',
    signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/json' },
  });

  if (!resp.ok) {
    throw new Error(`YouTube Data API returned HTTP ${resp.status}`);
  }

  const data = (await resp.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
      };
    }>;
  };

  const items = Array.isArray(data.items) ? data.items : [];
  const videoIds = items
    .map((it) => it.id?.videoId || '')
    .filter((id) => VIDEO_ID_RE.test(id));

  if (videoIds.length === 0) return [];

  // Fetch exact durations, age-restriction contentRating, and embeddable status via videos.list
  const durationMap = new Map<string, number>();
  const blockedIds = new Set<string>();
  try {
    const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    detailsUrl.searchParams.set('part', 'contentDetails,status');
    detailsUrl.searchParams.set('id', videoIds.join(','));
    detailsUrl.searchParams.set('key', apiKey);

    const detResp = await fetch(detailsUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json' },
    });
    if (detResp.ok) {
      const detJson = (await detResp.json()) as {
        items?: Array<{
          id?: string;
          contentDetails?: { duration?: string; contentRating?: { ytRating?: string } };
          status?: { embeddable?: boolean; privacyStatus?: string };
        }>;
      };
      for (const item of detJson.items || []) {
        if (!item.id) continue;
        if (
          item.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted' ||
          item.status?.embeddable === false ||
          (item.status?.privacyStatus && item.status.privacyStatus !== 'public')
        ) {
          blockedIds.add(item.id);
        }
        if (item.contentDetails?.duration) {
          durationMap.set(item.id, parseIso8601Duration(item.contentDetails.duration));
        }
      }
    }
  } catch {
    // Keep default durations if details lookup fails
  }

  const seen = new Set<string>();
  const scoredTracks: Array<{ score: number; item: StreamingPlaylistItem }> = [];

  for (const it of items) {
    const vid = it.id?.videoId || '';
    if (!VIDEO_ID_RE.test(vid) || seen.has(vid) || blockedIds.has(vid)) continue;
    seen.add(vid);

    const rawTitle = sanitizeText(decodeXmlEntities(it.snippet?.title || 'YouTube Track'));
    const channel = sanitizeText(decodeXmlEntities(it.snippet?.channelTitle || 'YouTube'));
    if (containsExplicitAdultContent(rawTitle, channel)) continue;
    if (hasNonMusicSignal(rawTitle, channel) && !hasStrongKaraokeSignal(rawTitle, channel)) continue;

    const durationSec = durationMap.get(vid) || 210;
    if (durationSec > MAX_MUSIC_TRACK_DURATION_SEC) continue;

    let officialScore = 0;
    if (mode === 'official_video') {
      officialScore = scoreOfficialReleaseMusicVideo(rawTitle, channel, searchQuery);
      if (officialScore < 0) continue;
    }

    const { title, artist } = parseArtistAndTitle(rawTitle, channel);

    scoredTracks.push({
      score: officialScore,
      item: {
        id: `yt_search_${vid}`,
        title,
        artist,
        durationSec,
        source: 'youtube',
        streamUrl: `https://www.youtube.com/watch?v=${vid}`,
        youtubeId: vid,
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        genre:
          mode === 'official_video'
            ? `Official Music Video · ${channel}`
            : mode === 'music'
              ? 'YouTube Music'
              : 'YouTube Karaoke',
        era: mode === 'official_video' ? 'Official Release' : 'YouTube',
      },
    });
  }

  if (mode === 'official_video') {
    scoredTracks.sort((a, b) => b.score - a.score);
  }

  // Final in-app iframe embed verification so label-restricted titles never appear
  const verified = await filterTracksByInAppEmbeddability(
    scoredTracks.map((s) => s.item),
    maxResults
  );
  return verified.playable;
}

async function searchViaPublicYouTubeWeb(
  searchQuery: string,
  maxResults: number,
  mode: 'karaoke' | 'music' | 'official_video' = 'karaoke'
): Promise<StreamingPlaylistItem[]> {
  const canonicalSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}&hl=en`;
  const resp = await safeFetchYouTube(canonicalSearchUrl);
  if (!resp.ok) {
    throw new Error(`YouTube search returned HTTP ${resp.status}`);
  }

  const html = await resp.text();
  const ytData = extractJsonObjectAfterMarker(html, [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ]);

  if (!ytData) return [];

  const extractedRaw: RawExtractedTrack[] = [];
  collectSearchVideos(ytData, extractedRaw, Math.min(40, maxResults * 4));

  const seen = new Set<string>();
  const scoredTracks: Array<{ score: number; item: StreamingPlaylistItem }> = [];

  for (const item of extractedRaw) {
    if (seen.has(item.videoId)) continue;
    if (!item.rawTitle) continue;
    if (containsExplicitAdultContent(item.rawTitle, item.channelName)) continue;
    if (hasNonMusicSignal(item.rawTitle, item.channelName) && !hasStrongKaraokeSignal(item.rawTitle, item.channelName)) {
      continue;
    }
    if (item.durationSec > MAX_MUSIC_TRACK_DURATION_SEC) continue;

    let officialScore = 0;
    if (mode === 'official_video') {
      officialScore = scoreOfficialReleaseMusicVideo(item.rawTitle, item.channelName, searchQuery);
      if (officialScore < 0) continue;
    }

    seen.add(item.videoId);

    const { title, artist } = parseArtistAndTitle(item.rawTitle, item.channelName);
    scoredTracks.push({
      score: officialScore,
      item: {
        id: `yt_search_${item.videoId}`,
        title,
        artist,
        durationSec: item.durationSec,
        source: 'youtube',
        streamUrl: `https://www.youtube.com/watch?v=${item.videoId}`,
        youtubeId: item.videoId,
        thumbnailUrl: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
        genre:
          mode === 'official_video'
            ? `Official Music Video · ${item.channelName || 'Official Channel'}`
            : mode === 'music'
              ? 'YouTube Music'
              : 'YouTube Karaoke',
        era: mode === 'official_video' ? 'Official Release' : 'YouTube',
      },
    });
  }

  if (mode === 'official_video') {
    scoredTracks.sort((a, b) => b.score - a.score);
  }

  // Strictly drop any YouTube video that cannot play inside the app iframe window
  const verified = await filterTracksByInAppEmbeddability(
    scoredTracks.map((s) => s.item),
    maxResults
  );
  return verified.playable;
}

export function isYouTubeDataApiConfigured(): boolean {
  return Boolean((process.env.YOUTUBE_API_KEY || '').trim());
}

export async function searchYouTubeVideos(
  rawQuery: string,
  opts?: { mode?: 'karaoke' | 'music' | 'official_video'; maxResults?: number }
): Promise<YouTubeSearchResult> {
  const cleanQuery = sanitizeText(rawQuery, 120);
  if (cleanQuery.length < 2) {
    return {
      success: false,
      engine: isYouTubeDataApiConfigured() ? 'youtube_data_api_v3' : 'youtube_web',
      query: cleanQuery,
      tracks: [],
      error: 'Enter at least 2 characters to search YouTube.',
    };
  }

  if (containsExplicitAdultContent(cleanQuery)) {
    return {
      success: false,
      engine: isYouTubeDataApiConfigured() ? 'youtube_data_api_v3' : 'youtube_web',
      query: cleanQuery,
      tracks: [],
      error: ZERO_PORNOGRAPHY_POLICY_ERROR,
    };
  }

  const mode: 'karaoke' | 'music' | 'official_video' =
    opts?.mode === 'official_video' ? 'official_video' : opts?.mode === 'music' ? 'music' : 'karaoke';
  const maxResults = Math.max(1, Math.min(20, Math.floor(opts?.maxResults || 12)));
  const alreadyHasKaraokeWord = /\b(karaoke|instrumental|lyrics)\b/i.test(cleanQuery);
  const alreadyHasMusicWord = /\b(karaoke|instrumental|lyrics|music|song|official\s*video|official\s*audio)\b/i.test(
    cleanQuery
  );
  const alreadyHasOfficialVideoWord = /\bofficial\s*(music\s*)?video\b/i.test(cleanQuery);

  const effectiveQuery =
    mode === 'official_video'
      ? alreadyHasOfficialVideoWord
        ? cleanQuery
        : `${cleanQuery} official music video`
      : mode === 'karaoke' && !alreadyHasKaraokeWord
        ? `${cleanQuery} karaoke`
        : mode === 'music' && !alreadyHasMusicWord
          ? `${cleanQuery} official music`
          : cleanQuery;

  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  if (apiKey) {
    try {
      const tracks = await searchViaYouTubeDataApiV3(effectiveQuery, maxResults, apiKey, mode);
      return {
        success: true,
        engine: 'youtube_data_api_v3',
        query: cleanQuery,
        tracks,
      };
    } catch (err) {
      console.error(
        '[ShowDrive YouTube Search] Data API v3 error, falling back to public search:',
        err instanceof Error ? err.message : err
      );
    }
  }

  try {
    const tracks = await searchViaPublicYouTubeWeb(effectiveQuery, maxResults, mode);
    return {
      success: true,
      engine: 'youtube_web',
      query: cleanQuery,
      tracks,
    };
  } catch (err) {
    console.error('[ShowDrive YouTube Search] Public search error:', err instanceof Error ? err.message : err);
    return {
      success: false,
      engine: 'youtube_web',
      query: cleanQuery,
      tracks: [],
      error: 'Unable to reach YouTube search right now. Try again in a moment.',
    };
  }
}
