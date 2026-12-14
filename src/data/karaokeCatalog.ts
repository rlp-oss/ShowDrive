export interface CatalogSong {
  id: string;
  title: string;
  artist: string;
  genre: string;
  era: string;
  difficulty?: 'Easy' | 'Medium' | 'Challenging';
  lyricsHook?: string;
  trackType: 'karaoke' | 'music' | 'video';
  format: 'cdg+mp3' | 'zip' | 'mp4' | 'mp3' | 'wav' | 'avi' | 'mov';
  bpm?: number;
}

export const KARAOKE_CATALOG: CatalogSong[] = [];
