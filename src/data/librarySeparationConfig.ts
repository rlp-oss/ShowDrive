import {
  LibrarySeparationSettings,
  TrackFormat,
} from '../types';

export const DEFAULT_LIBRARY_SEPARATION_SETTINGS: LibrarySeparationSettings = {
  karaokeFolder: {
    id: 'lib_karaoke_master',
    name: 'Default Karaoke Folder',
    role: 'karaoke_master',
    rootPath: '',
    monitoredFormats: ['mp4', 'cdg+mp3', 'zip', 'avi', 'wmv'],
    assignedPlayer: 'karaoke_player',
    trackCount: 0,
    subfoldersCount: 0,
    lastIndexedAt: 0,
    strictPlayerIsolation: true,
    isActive: true,
    subfolders: [],
  },
  musicFolder: {
    id: 'lib_music_master',
    name: 'Default Music Folder',
    role: 'music_master',
    rootPath: '',
    monitoredFormats: ['mp3', 'wav', 'm4a', 'flac'],
    assignedPlayer: 'ambient_filler',
    trackCount: 0,
    subfoldersCount: 0,
    lastIndexedAt: 0,
    strictPlayerIsolation: true,
    isActive: true,
    subfolders: [],
  },
  videoFolder: {
    id: 'lib_music_video_master',
    name: 'Default Music Video Folder',
    role: 'music_video_master',
    rootPath: '',
    monitoredFormats: ['mp4', 'avi', 'wmv'],
    assignedPlayer: 'dj_mixer_deck',
    trackCount: 0,
    subfoldersCount: 0,
    lastIndexedAt: 0,
    strictPlayerIsolation: true,
    isActive: true,
    subfolders: [],
  },
  transitionRules: {
    autoPlayFillerOnSingerFinish: false,
    selectedPlaylistId: '',
    crossfadeDurationSec: 3,
    fillerVolumePercent: 65,
    playOutroStinger: false,
    outroStingerSound: 'cheer',
    intermissionDurationSec: 25,
    autoCueNextSinger: false,
    announceNextSinger: false,
    singerAnnouncementTemplate:
      "Give it up one more time for {previousSinger}! Next up to the stage, let's welcome {nextSinger} singing {songTitle}!",
    duckFillerOnSingerCall: true,
  },
  activeAmbientPlaylistId: '',
  ambientPlaylists: [],
  lastUpdated: Date.now(),
};

export interface InstantSearchResult {
  id: string;
  title: string;
  artist: string;
  format: TrackFormat;
  discId?: string;
  libraryRole: 'karaoke_master' | 'music_master';
  folderSubpath: string;
  durationStr: string;
  targetPlayer: string;
}

export const SAMPLE_INDEXED_TRACKS: InstantSearchResult[] = [];

export function instantQueryLibrary(
  query: string,
  filterRole: 'all' | 'karaoke_master' | 'music_master' = 'all',
  activeSettings: LibrarySeparationSettings = DEFAULT_LIBRARY_SEPARATION_SETTINGS
): { results: InstantSearchResult[]; searchDurationMs: number; totalIndexed: number } {
  const startTime = performance.now();
  const clean = query.trim().toLowerCase();

  const totalIndexed =
    (activeSettings.karaokeFolder?.trackCount || 0) +
    (activeSettings.musicFolder?.trackCount || 0);

  if (!clean) {
    const subset = SAMPLE_INDEXED_TRACKS.filter((t) => {
      if (filterRole === 'all') return true;
      return t.libraryRole === filterRole;
    });
    return {
      results: subset,
      searchDurationMs: Math.round((performance.now() - startTime) * 100) / 100,
      totalIndexed,
    };
  }

  const matches = SAMPLE_INDEXED_TRACKS.filter((item) => {
    if (filterRole !== 'all' && item.libraryRole !== filterRole) return false;
    const matchText = `${item.title} ${item.artist} ${item.discId || ''} ${item.format} ${item.folderSubpath}`.toLowerCase();
    return matchText.includes(clean);
  });

  const duration = Math.round((performance.now() - startTime) * 100) / 100;

  return {
    results: matches,
    searchDurationMs: Math.max(0.1, duration),
    totalIndexed,
  };
}
