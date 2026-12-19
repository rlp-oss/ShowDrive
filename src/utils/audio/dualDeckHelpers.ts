import type { DjAudioSource, DjDeckTrack } from '../../types';
import { readMigratedStorageItem } from '../core/brandMigration';

export const DUAL_DECK_STORAGE_KEY = 'showdrive_dj_dual_deck_v1';
export const DUAL_DECK_LEGACY_STORAGE_KEY = 'crowdpilot_dj_dual_deck_v1';
export const VDJ_OFFSETS_STORAGE_KEY = 'showdrive_vdj_offsets_v1';
export const VDJ_OFFSETS_LEGACY_STORAGE_KEY = 'crowdpilot_vdj_offsets_v1';

export function loadSavedVdjOffsets(): Record<string, number> {
  try {
    const raw = readMigratedStorageItem(
      typeof window !== 'undefined' ? window.localStorage : null,
      VDJ_OFFSETS_STORAGE_KEY,
      [VDJ_OFFSETS_LEGACY_STORAGE_KEY]
    );
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const STARTER_DJ_TRACKS: DjDeckTrack[] = [
  {
    id: 'dj_starter_1',
    title: 'Uptown Funk (Official Video)',
    artist: 'Mark Ronson ft. Bruno Mars',
    durationSec: 270,
    source: 'youtube',
    youtubeId: 'OPf0YbXqDm0',
    streamUrl: 'https://www.youtube.com/watch?v=OPf0YbXqDm0',
    thumbnailUrl: 'https://i.ytimg.com/vi/OPf0YbXqDm0/mqdefault.jpg',
    genre: 'Dance / Funk',
    bpm: 115,
    addedAt: 1,
  },
  {
    id: 'dj_starter_2',
    title: 'Blinding Lights (Official Audio)',
    artist: 'The Weeknd',
    durationSec: 202,
    source: 'youtube',
    youtubeId: 'fHI8X4OXluQ',
    streamUrl: 'https://www.youtube.com/watch?v=fHI8X4OXluQ',
    thumbnailUrl: 'https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg',
    genre: 'Synth-Pop',
    bpm: 171,
    addedAt: 2,
  },
  {
    id: 'dj_starter_3',
    title: 'September (Official HD Video)',
    artist: 'Earth, Wind & Fire',
    durationSec: 215,
    source: 'youtube',
    youtubeId: 'Gs069dndIYk',
    streamUrl: 'https://www.youtube.com/watch?v=Gs069dndIYk',
    thumbnailUrl: 'https://i.ytimg.com/vi/Gs069dndIYk/mqdefault.jpg',
    genre: 'Disco / Classic',
    bpm: 126,
    addedAt: 3,
  },
  {
    id: 'dj_starter_4',
    title: 'Levitating (Official Music Video)',
    artist: 'Dua Lipa',
    durationSec: 230,
    source: 'youtube',
    youtubeId: 'TUVcZfQe-Kw',
    streamUrl: 'https://www.youtube.com/watch?v=TUVcZfQe-Kw',
    thumbnailUrl: 'https://i.ytimg.com/vi/TUVcZfQe-Kw/mqdefault.jpg',
    genre: 'Nu-Disco / Pop',
    bpm: 103,
    addedAt: 4,
  },
];

export { formatDuration as formatClock } from '../core/formatters';

export function getSourceLabel(source: DjAudioSource): string {
  switch (source) {
    case 'local_file':
      return 'Local File';
    case 'youtube':
      return 'YouTube';
    case 'spotify':
      return 'Spotify';
    case 'amazon_music':
      return 'Amazon Music';
    case 'apple_music':
      return 'Apple Music';
    case 'soundcloud':
      return 'SoundCloud';
    default:
      return 'Audio';
  }
}

export function getSourceAccent(source: DjAudioSource): string {
  switch (source) {
    case 'local_file':
      return 'text-cyan-300 border-cyan-500/40 bg-cyan-950/50';
    case 'youtube':
      return 'text-rose-300 border-rose-500/40 bg-rose-950/50';
    case 'spotify':
      return 'text-emerald-300 border-emerald-500/40 bg-emerald-950/50';
    case 'amazon_music':
      return 'text-sky-300 border-sky-500/40 bg-sky-950/50';
    case 'apple_music':
      return 'text-pink-300 border-pink-500/40 bg-pink-950/50';
    case 'soundcloud':
      return 'text-orange-300 border-orange-500/40 bg-orange-950/50';
    default:
      return 'text-neutral-300 border-neutral-700 bg-neutral-900';
  }
}

export function isProgrammaticallyMixable(track: DjDeckTrack | null): boolean {
  if (!track) return false;
  if (track.source === 'youtube' && Boolean(track.youtubeId)) return true;
  if (track.source === 'local_file' && Boolean(track.localObjectUrl)) return true;
  return false;
}
