import { StreamingPlaylistItem } from '../../types/index.js';
import { containsExplicitAdultContent, parseYouTubeUrl } from './youtubeParser.js';

export type MultiPlatformSource =
  | 'youtube'
  | 'spotify'
  | 'amazon_music'
  | 'apple_music'
  | 'soundcloud';

export interface MultiPlatformParseResult {
  success: boolean;
  platform: MultiPlatformSource;
  playlistTitle?: string;
  sourceUrl: string;
  embedUrl?: string;
  isPlaylist?: boolean;
  requiresSubscribedBrowserSession?: boolean;
  playbackNote?: string;
  trackCount?: number;
  estimatedDurationMin?: number;
  tracks?: StreamingPlaylistItem[];
  filteredOutCount?: number;
  blockedAdultCount?: number;
  error?: string;
}

const SPOTIFY_HOSTS = new Set(['open.spotify.com', 'play.spotify.com']);
const AMAZON_MUSIC_HOSTS = new Set([
  'music.amazon.com',
  'music.amazon.ca',
  'music.amazon.co.uk',
  'music.amazon.de',
  'music.amazon.fr',
  'music.amazon.it',
  'music.amazon.es',
  'music.amazon.com.au',
  'music.amazon.co.jp',
]);
const APPLE_MUSIC_HOSTS = new Set(['music.apple.com']);
const SOUNDCLOUD_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

function normalizeInputUrl(raw: string): string {
  const trimmed = raw.trim();
  // Support spotify:track:xxx / spotify:playlist:xxx / spotify:album:xxx URIs
  const spotifyUriMatch = trimmed.match(/^spotify:(track|playlist|album):([A-Za-z0-9]+)$/i);
  if (spotifyUriMatch) {
    return `https://open.spotify.com/${spotifyUriMatch[1].toLowerCase()}/${spotifyUriMatch[2]}`;
  }
  return trimmed;
}

async function fetchJsonSafe(url: string, timeoutMs = 6000): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ShowDrive-DJ-Console/3.5',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOpenGraphTitleSafe(url: string, timeoutMs = 6000): Promise<{ title?: string; image?: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; ShowDriveDJ/3.5)',
      },
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 120_000);
    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1] ||
      html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
    const ogImage =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];

    const decodeEntities = (s: string) =>
      s
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();

    return {
      title: ogTitle ? decodeEntities(ogTitle) : undefined,
      image: ogImage ? decodeEntities(ogImage) : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function splitArtistTitle(rawTitle: string, fallbackArtist: string): { title: string; artist: string } {
  const cleaned = rawTitle
    .replace(/\s*\|\s*(Spotify|Amazon Music|Apple Music|SoundCloud).*$/i, '')
    .replace(/\s*-\s*(song and lyrics by|playlist by|Album by)\s*/i, ' - ')
    .trim();
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < cleaned.length - 3) {
    return {
      title: cleaned.slice(0, dashIdx).trim(),
      artist: cleaned.slice(dashIdx + 3).trim(),
    };
  }
  const byMatch = cleaned.match(/^(.+?)\s+by\s+(.+)$/i);
  if (byMatch) {
    return { title: byMatch[1].trim(), artist: byMatch[2].trim() };
  }
  return { title: cleaned || 'Imported Track', artist: fallbackArtist };
}

export async function parseMultiPlatformMusicUrl(
  rawUrl: string,
  platformHint?: string
): Promise<MultiPlatformParseResult> {
  const normalized = normalizeInputUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      success: false,
      platform: 'youtube',
      sourceUrl: rawUrl,
      error:
        'Invalid URL. Paste a valid YouTube, YouTube Music, Spotify, Amazon Music, Apple Music, or SoundCloud single or playlist link.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      success: false,
      platform: 'youtube',
      sourceUrl: rawUrl,
      error: 'Only http:// and https:// music links are supported.',
    };
  }

  const host = parsed.hostname.toLowerCase();

  // 1. YouTube & YouTube Music (full server-side single & playlist track extraction + strict safety filter)
  if (YOUTUBE_HOSTS.has(host) || platformHint === 'youtube') {
    const ytRes = await parseYouTubeUrl(normalized);
    return {
      ...ytRes,
      platform: 'youtube',
      isPlaylist: Boolean((ytRes.tracks?.length || 0) > 1),
    };
  }

  // 2. Spotify (Single track, Playlist, or Album via real Spotify oEmbed + official Spotify Embed Player)
  if (SPOTIFY_HOSTS.has(host) || platformHint === 'spotify') {
    const pathMatch = parsed.pathname.match(/^\/(?:intl-[a-z-]+\/)?(track|playlist|album)\/([A-Za-z0-9]+)/i);
    if (!pathMatch) {
      return {
        success: false,
        platform: 'spotify',
        sourceUrl: rawUrl,
        error:
          'Paste a direct Spotify track, playlist, or album link (e.g. https://open.spotify.com/playlist/... or /track/...).',
      };
    }

    const kind = pathMatch[1].toLowerCase() as 'track' | 'playlist' | 'album';
    const spotifyId = pathMatch[2];
    const canonicalUrl = `https://open.spotify.com/${kind}/${spotifyId}`;
    const embedUrl = `https://open.spotify.com/embed/${kind}/${spotifyId}?utm_source=generator&theme=0`;

    const oembed = await fetchJsonSafe(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`
    );
    const rawTitle =
      typeof oembed?.title === 'string' && oembed.title.trim()
        ? oembed.title.trim()
        : `Spotify ${kind === 'track' ? 'Single' : kind === 'playlist' ? 'Playlist' : 'Album'} (${spotifyId.slice(0, 8)})`;
    const thumbnailUrl = typeof oembed?.thumbnail_url === 'string' ? oembed.thumbnail_url : undefined;

    if (containsExplicitAdultContent(rawTitle) || containsExplicitAdultContent(canonicalUrl)) {
      return {
        success: false,
        platform: 'spotify',
        sourceUrl: canonicalUrl,
        blockedAdultCount: 1,
        error: 'Blocked by ShowDrive Content Policy: Only family-safe music and karaoke links are allowed.',
      };
    }

    const { title, artist } = splitArtistTitle(rawTitle, kind === 'playlist' ? 'Spotify Playlist' : 'Spotify');
    const item: StreamingPlaylistItem = {
      id: `sp_${spotifyId}_${Date.now().toString(36)}`,
      title,
      artist,
      durationSec: kind === 'track' ? 210 : 1800,
      source: 'spotify',
      spotifyUri: `spotify:${kind}:${spotifyId}`,
      streamUrl: canonicalUrl,
      embedUrl,
      thumbnailUrl,
      genre: kind === 'playlist' ? 'Spotify Playlist' : 'Spotify Single',
    };

    return {
      success: true,
      platform: 'spotify',
      playlistTitle: rawTitle,
      sourceUrl: canonicalUrl,
      embedUrl,
      isPlaylist: kind !== 'track',
      requiresSubscribedBrowserSession: true,
      playbackNote:
        'Loaded via official Spotify Web Embed. Sign into your Spotify Premium account in this browser for full-track playback, or click "Match YouTube" for hardware MIDI crossfader & EQ control.',
      trackCount: 1,
      estimatedDurationMin: Math.round(item.durationSec / 60),
      tracks: [item],
    };
  }

  // 3. Amazon Music (Singles, Playlists, Albums via official Amazon Music Embed)
  if (AMAZON_MUSIC_HOSTS.has(host) || platformHint === 'amazon_music') {
    const idMatch =
      parsed.pathname.match(/\/(playlists|albums|tracks|user-playlists)\/([A-Za-z0-9._-]+)/i) ||
      parsed.searchParams.get('trackAsin');
    const kindRaw = Array.isArray(idMatch) ? idMatch[1].toLowerCase() : 'tracks';
    const amazonId = Array.isArray(idMatch)
      ? idMatch[2]
      : typeof idMatch === 'string'
        ? idMatch
        : '';

    const og = await fetchOpenGraphTitleSafe(normalized);
    const rawTitle =
      og?.title ||
      `Amazon Music ${kindRaw.includes('playlist') ? 'Playlist' : kindRaw === 'albums' ? 'Album' : 'Track'}`;

    if (containsExplicitAdultContent(rawTitle) || containsExplicitAdultContent(normalized)) {
      return {
        success: false,
        platform: 'amazon_music',
        sourceUrl: normalized,
        blockedAdultCount: 1,
        error: 'Blocked by ShowDrive Content Policy: Only family-safe music and karaoke links are allowed.',
      };
    }

    const embedUrl = amazonId
      ? `https://${host}/embed/${encodeURIComponent(amazonId)}/?id=showdrive&marketplaceId=ATVPDKIKX0DER&musicTerritory=US`
      : normalized;

    const { title, artist } = splitArtistTitle(
      rawTitle,
      kindRaw.includes('playlist') ? 'Amazon Music Playlist' : 'Amazon Music'
    );
    const isPlaylist = kindRaw.includes('playlist') || kindRaw === 'albums';
    const item: StreamingPlaylistItem = {
      id: `amz_${(amazonId || Date.now().toString(36)).slice(0, 14)}_${Date.now().toString(36)}`,
      title,
      artist,
      durationSec: isPlaylist ? 1800 : 210,
      source: 'amazon_music',
      streamUrl: normalized,
      embedUrl,
      thumbnailUrl: og?.image,
      genre: isPlaylist ? 'Amazon Music Playlist' : 'Amazon Music Single',
    };

    return {
      success: true,
      platform: 'amazon_music',
      playlistTitle: rawTitle,
      sourceUrl: normalized,
      embedUrl,
      isPlaylist,
      requiresSubscribedBrowserSession: true,
      playbackNote:
        'Loaded via official Amazon Music Embed. Use your active Amazon Music subscription in this browser, or click "Match YouTube" to mix with full Web Audio EQ & MIDI crossfader.',
      trackCount: 1,
      estimatedDurationMin: Math.round(item.durationSec / 60),
      tracks: [item],
    };
  }

  // 4. Apple Music (Singles, Albums, Playlists via official embed.music.apple.com)
  if (APPLE_MUSIC_HOSTS.has(host) || platformHint === 'apple_music') {
    const og = await fetchOpenGraphTitleSafe(normalized);
    const rawTitle = og?.title || 'Apple Music Track / Playlist';
    if (containsExplicitAdultContent(rawTitle) || containsExplicitAdultContent(normalized)) {
      return {
        success: false,
        platform: 'apple_music',
        sourceUrl: normalized,
        blockedAdultCount: 1,
        error: 'Blocked by ShowDrive Content Policy: Only family-safe music links are allowed.',
      };
    }

    const embedUrl = normalized.replace(/^https?:\/\/music\.apple\.com/i, 'https://embed.music.apple.com');
    const isPlaylist = parsed.pathname.includes('/playlist/') || (parsed.pathname.includes('/album/') && !parsed.searchParams.has('i'));
    const { title, artist } = splitArtistTitle(rawTitle, 'Apple Music');
    const item: StreamingPlaylistItem = {
      id: `apl_${Date.now().toString(36)}`,
      title,
      artist,
      durationSec: isPlaylist ? 1800 : 210,
      source: 'apple_music',
      streamUrl: normalized,
      embedUrl,
      thumbnailUrl: og?.image,
      genre: isPlaylist ? 'Apple Music Playlist' : 'Apple Music Single',
    };

    return {
      success: true,
      platform: 'apple_music',
      playlistTitle: rawTitle,
      sourceUrl: normalized,
      embedUrl,
      isPlaylist,
      requiresSubscribedBrowserSession: true,
      playbackNote:
        'Loaded via official Apple Music Embed. Sign into Apple Music in this browser for full playback, or click "Match YouTube" for full MIDI crossfader & EQ control.',
      trackCount: 1,
      estimatedDurationMin: Math.round(item.durationSec / 60),
      tracks: [item],
    };
  }

  // 5. SoundCloud (Singles & Sets via SoundCloud oEmbed)
  if (SOUNDCLOUD_HOSTS.has(host) || platformHint === 'soundcloud') {
    const oembed = await fetchJsonSafe(
      `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(normalized)}`
    );
    const rawTitle =
      typeof oembed?.title === 'string' && oembed.title.trim() ? oembed.title.trim() : 'SoundCloud Track / Set';
    const thumbnailUrl = typeof oembed?.thumbnail_url === 'string' ? oembed.thumbnail_url : undefined;

    if (containsExplicitAdultContent(rawTitle) || containsExplicitAdultContent(normalized)) {
      return {
        success: false,
        platform: 'soundcloud',
        sourceUrl: normalized,
        blockedAdultCount: 1,
        error: 'Blocked by ShowDrive Content Policy: Only family-safe music links are allowed.',
      };
    }

    const embedUrl = `https://w.soundcloud.com/player/?url=${encodeURIComponent(
      normalized
    )}&color=%23d946ef&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`;
    const isPlaylist = parsed.pathname.includes('/sets/');
    const { title, artist } = splitArtistTitle(rawTitle, 'SoundCloud');
    const item: StreamingPlaylistItem = {
      id: `sc_${Date.now().toString(36)}`,
      title,
      artist,
      durationSec: isPlaylist ? 1800 : 210,
      source: 'soundcloud',
      streamUrl: normalized,
      embedUrl,
      thumbnailUrl,
      genre: isPlaylist ? 'SoundCloud Playlist' : 'SoundCloud Track',
    };

    return {
      success: true,
      platform: 'soundcloud',
      playlistTitle: rawTitle,
      sourceUrl: normalized,
      embedUrl,
      isPlaylist,
      playbackNote: 'Loaded via SoundCloud Player Embed.',
      trackCount: 1,
      estimatedDurationMin: Math.round(item.durationSec / 60),
      tracks: [item],
    };
  }

  return {
    success: false,
    platform: 'youtube',
    sourceUrl: rawUrl,
    error:
      'Supported links: YouTube, YouTube Music, Spotify, Amazon Music, Apple Music, or SoundCloud (singles or playlists).',
  };
}
