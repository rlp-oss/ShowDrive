import { TrackFormat } from '../types';
import { readMigratedStorageItem } from '../utils/core/brandMigration';

export interface DjMusicTrack {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  key: string;
  genre: string;
  version: string;
  durationSec: number;
  durationStr: string;
  format: TrackFormat;
  folderPath: string;
  subfolder: string;
  fileName: string;
  year?: number;
  energyLevel?: 1 | 2 | 3 | 4 | 5;
  fileSizeBytes?: number;
}

export interface DjPlaylist {
  id: string;
  name: string;
  description: string;
  genreTag: string;
  createdAt: number;
  trackIds: string[];
  isDefault?: boolean;
}

export type SortField = 'artist' | 'title' | 'bpm' | 'genre' | 'version';
export type SortDirection = 'asc' | 'desc';

export const DEFAULT_ASSIGNED_MUSIC_FOLDER = '';

export function getAssignedMusicFolder(): string {
  try {
    const saved = localStorage.getItem('SHOWDRIVE_SAVED_MEDIA_FOLDERS');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.musicFolder && typeof parsed.musicFolder === 'string' && parsed.musicFolder.trim()) {
        return parsed.musicFolder.trim();
      }
    }
    const libSep = readMigratedStorageItem(
      typeof window !== 'undefined' ? window.localStorage : null,
      'showdrive_library_separation',
      ['crowdpilot_library_separation']
    );
    if (libSep) {
      const parsed = JSON.parse(libSep);
      if (parsed.musicFolder?.rootPath) return parsed.musicFolder.rootPath.trim();
    }
  } catch {}
  return DEFAULT_ASSIGNED_MUSIC_FOLDER;
}

export const INITIAL_DJ_MUSIC_TRACKS: DjMusicTrack[] = [];

export const INITIAL_DJ_PLAYLISTS: DjPlaylist[] = [];

export function loadDjPlaylists(): DjPlaylist[] {
  try {
    const saved = readMigratedStorageItem(
      typeof window !== 'undefined' ? window.localStorage : null,
      'showdrive_dj_playlists',
      ['crowdpilot_dj_playlists']
    );
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return INITIAL_DJ_PLAYLISTS;
}

export function saveDjPlaylists(playlists: DjPlaylist[]): void {
  try {
    localStorage.setItem('showdrive_dj_playlists', JSON.stringify(playlists));
  } catch {}
}

export function loadAllDjTracks(): DjMusicTrack[] {
  try {
    const saved = readMigratedStorageItem(
      typeof window !== 'undefined' ? window.localStorage : null,
      'showdrive_custom_music_tracks',
      ['crowdpilot_custom_music_tracks']
    );
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {}
  return INITIAL_DJ_MUSIC_TRACKS;
}

export function saveCustomDjTrack(track: DjMusicTrack): void {
  try {
    const existing = loadAllDjTracks();
    const updated = [track, ...existing.filter((t) => t.id !== track.id)];
    localStorage.setItem('showdrive_custom_music_tracks', JSON.stringify(updated.slice(0, 500)));
  } catch {}
}
