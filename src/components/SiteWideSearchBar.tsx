import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { CatalogSong, KARAOKE_CATALOG } from '../data/karaokeCatalog';
import { DjMusicTrack, loadAllDjTracks } from '../data/djMusicLibrary';
import { DjDeckTrack, MediaTrack, Playlist, Venue } from '../types';
import { soundEngine } from '../utils/audio/audio';
import { idbGetAllPlaylists, readCachedPlaylistTracks } from '../utils/storage/localMediaVaultDb';
import {
  LIBRARY_CODE_CHANGED_EVENT,
  buildLibraryScopeQueryParams,
  resolveActiveLibraryScope,
} from '../utils/storage/libraryCode';
import { formatPositiveDuration } from '../utils/core/formatters';
import {
  Search,
  X,
  Mic2,
  Music,
  Video,
  SlidersHorizontal,
  Sparkles,
  Play,
  Plus,
  Youtube,
  Loader2,
  FolderOpen,
  ListPlus,
  ListMusic,
  ChevronDown,
  Lock,
} from 'lucide-react';
import { TrackStatusPills } from './TrackStatusPill';

export interface UnifiedSearchResult {
  id: string;
  source: 'media_vault' | 'karaoke_vault' | 'music_folder';
  title: string;
  artist: string;
  genre: string;
  format: string;
  trackType: 'karaoke' | 'music' | 'video';
  bpm?: number;
  key?: string;
  version?: string;
  era?: string;
  lyricsHook?: string;
  subfolder?: string;
  durationSec?: number;
  durationStr?: string;
  streamUrl?: string;
  youtubeId?: string;
  thumbnailUrl?: string;
  filePath?: string;
  originalTrack: MediaTrack | CatalogSong | DjMusicTrack;
}

interface YouTubeSearchItem {
  id: string;
  youtubeId: string;
  title: string;
  artist: string;
  durationSec?: number;
  thumbnailUrl?: string;
  streamUrl?: string;
}

export interface SiteWideQueuePayload {
  singerName?: string;
  songTitle: string;
  artist?: string;
  genre?: string;
  era?: string;
  notes?: string;
  youtubeId?: string;
  streamUrl?: string;
  thumbnailUrl?: string;
  durationSec?: number;
  source?: 'youtube' | 'local_file' | 'local';
}

interface SiteWideSearchBarProps {
  activeVenue?: Venue | null;
  onNavigateToView?: (view: 'host' | 'stage' | 'guest' | 'social') => void;
  onNavigateToHostTab?: (tab: 'karaoke' | 'dj' | 'games' | 'library' | 'media' | 'sunday_studio') => void;
  onQueueSong?: (song: SiteWideQueuePayload) => void;
  onOpenAuthModal?: () => void;
  onOpenSubscriptionModal?: () => void;
  className?: string;
}

function getAuthHeaders(): Record<string, string> {
  try {
    const token = localStorage.getItem('pulsebeat_token') || '';
    return token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

const formatDuration = (sec?: number): string => formatPositiveDuration(sec, '3:30');

function extractYouTubeId(url?: string): string | undefined {
  if (!url) return undefined;
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m?.[1];
}

export const SiteWideSearchBar: React.FC<SiteWideSearchBarProps> = ({
  activeVenue,
  onNavigateToView,
  onNavigateToHostTab,
  onQueueSong,
  onOpenAuthModal,
  onOpenSubscriptionModal,
  className = '',
}) => {
  // Active Library Code scope (isolates top Quick-Search per Venue or Computer Library Code)
  const [libraryCodeTick, setLibraryCodeTick] = useState(0);
  useEffect(() => {
    const onChanged = () => setLibraryCodeTick((t) => t + 1);
    window.addEventListener(LIBRARY_CODE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(LIBRARY_CODE_CHANGED_EVENT, onChanged);
  }, []);
  const activeLibraryScope = useMemo(
    () => resolveActiveLibraryScope(activeVenue),
    [activeVenue?.id, activeVenue?.code, activeVenue?.name, activeVenue?.libraryCode, libraryCodeTick]
  );

  // --- UNIFIED QUICK-SEARCH MODE ('local' | 'youtube') ---
  const [searchSource, setSearchSource] = useState<'local' | 'youtube'>('local');

  // --- LIBRARY / VAULT SEARCH STATE ---
  const [isLibOpen, setIsLibOpen] = useState(false);
  const [libQuery, setLibQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'library' | 'karaoke' | 'music' | 'video'>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [vaultMatches, setVaultMatches] = useState<MediaTrack[]>([]);
  const [vaultTotalCount, setVaultTotalCount] = useState<number>(0);
  const [isVaultLoading, setIsVaultLoading] = useState(false);

  // --- YOUTUBE SEARCH STATE ---
  const [isYtOpen, setIsYtOpen] = useState(false);
  const [ytQuery, setYtQuery] = useState('');
  const [ytMode, setYtMode] = useState<'music' | 'karaoke'>('music');
  const [ytResults, setYtResults] = useState<YouTubeSearchItem[]>([]);
  const [isYtSearching, setIsYtSearching] = useState(false);
  const [ytError, setYtError] = useState<{
    message: string;
    requiresAuth?: boolean;
    requiresUpgrade?: boolean;
  } | null>(null);
  const [ytHasSearched, setYtHasSearched] = useState(false);

  // --- SAVED PLAYLISTS 1-CLICK AUTOPLAY DROPDOWN STATE ---
  const [isPlaylistsOpen, setIsPlaylistsOpen] = useState(false);
  const [savedPlaylists, setSavedPlaylists] = useState<Playlist[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [launchingPlaylistId, setLaunchingPlaylistId] = useState<string | null>(null);
  const [activeAutoMixPlaylist, setActiveAutoMixPlaylist] = useState<{ id: string; name: string } | null>(null);

  // Shared brief toast feedback
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const playlistsContainerRef = useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setActionFeedback(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setActionFeedback(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Build local catalog index (Karaoke Catalog + DJ Folder demo index)
  const localCatalogIndex: UnifiedSearchResult[] = useMemo(() => {
    const list: UnifiedSearchResult[] = [];
    KARAOKE_CATALOG.forEach((item) => {
      list.push({
        id: `vault_${item.id}`,
        source: 'karaoke_vault',
        title: item.title,
        artist: item.artist,
        genre: item.genre,
        format: item.format,
        trackType: item.trackType,
        bpm: item.bpm,
        era: item.era,
        lyricsHook: item.lyricsHook,
        durationSec: item.trackType === 'karaoke' ? 225 : 210,
        durationStr: item.trackType === 'karaoke' ? '3:45' : '3:30',
        originalTrack: item,
      });
    });

    const djTracks = loadAllDjTracks();
    djTracks.forEach((dj) => {
      list.push({
        id: `music_${dj.id}`,
        source: 'music_folder',
        title: dj.title,
        artist: dj.artist,
        genre: dj.genre,
        format: dj.format,
        trackType: 'music',
        bpm: dj.bpm,
        key: dj.key,
        version: dj.version,
        subfolder: dj.subfolder,
        durationStr: dj.durationStr,
        originalTrack: dj,
      });
    });

    return list;
  }, []);

  // Clear previous venue's cached search results whenever the active Library Code changes
  useEffect(() => {
    setVaultMatches([]);
    setVaultTotalCount(0);
  }, [activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned]);

  // Query real indexed Media Vault (/api/media/tracks) scoped to the active Library Code
  useEffect(() => {
    if (!isLibOpen && !libQuery.trim()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsVaultLoading(true);
      try {
        const params = buildLibraryScopeQueryParams(activeLibraryScope, new URLSearchParams());
        params.set('limit', '50');
        params.set('offset', '0');
        params.set('archived', 'false');
        if (activeFilter === 'karaoke' || activeFilter === 'music' || activeFilter === 'video') {
          params.set('category', activeFilter);
        }
        if (libQuery.trim()) params.set('query', libQuery.trim());
        const res = await fetch(`/api/media/tracks?${params.toString()}`, {
          headers: getAuthHeaders(),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (Array.isArray(data?.tracks)) {
          setVaultMatches(data.tracks);
        }
        if (typeof data?.totalCount === 'number') {
          setVaultTotalCount(data.totalCount);
        }
      } catch {
        // Offline or network hiccup — local catalog still works
      } finally {
        if (!cancelled) setIsVaultLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLibOpen, libQuery, activeFilter, activeLibraryScope.libraryCode, activeLibraryScope.includeUnassigned]);

  // Load saved playlists from server API + IndexedDB offline mirror
  const refreshSavedPlaylists = useCallback(async () => {
    setIsLoadingPlaylists(true);
    try {
      const [serverList, idbList] = await Promise.all([
        fetch('/api/playlists', { headers: getAuthHeaders() })
          .then((r) => (r.ok ? r.json() : { playlists: [] }))
          .then((d) => (Array.isArray(d?.playlists) ? (d.playlists as Playlist[]) : []))
          .catch(() => [] as Playlist[]),
        idbGetAllPlaylists().catch(() => [] as Playlist[]),
      ]);

      const mergedMap = new Map<string, Playlist>();
      for (const pl of [...serverList, ...idbList]) {
        if (!pl?.id) continue;
        const existing = mergedMap.get(pl.id);
        if (!existing) {
          mergedMap.set(pl.id, pl);
        } else if ((!existing.tracks || existing.tracks.length === 0) && pl.tracks && pl.tracks.length > 0) {
          mergedMap.set(pl.id, { ...existing, tracks: pl.tracks });
        }
      }
      setSavedPlaylists(Array.from(mergedMap.values()));
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, []);

  useEffect(() => {
    void refreshSavedPlaylists();
    const handlePlaylistsChanged = () => {
      void refreshSavedPlaylists();
    };
    const handleKaraokeFadeOut = () => {
      setActiveAutoMixPlaylist(null);
    };
    window.addEventListener('showdrive:playlists-changed', handlePlaylistsChanged);
    window.addEventListener('crowdpilot:dj-fade-out-for-karaoke', handleKaraokeFadeOut);
    return () => {
      window.removeEventListener('showdrive:playlists-changed', handlePlaylistsChanged);
      window.removeEventListener('crowdpilot:dj-fade-out-for-karaoke', handleKaraokeFadeOut);
    };
  }, [refreshSavedPlaylists]);

  // Global keyboard shortcut: Ctrl/Cmd+K or "/" focuses unified Quick-Search; Escape closes all popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) ||
        (e.key === '/' &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA')
      ) {
        e.preventDefault();
        setIsPlaylistsOpen(false);
        if (searchSource === 'local') {
          setIsYtOpen(false);
          setIsLibOpen(true);
        } else {
          setIsLibOpen(false);
          setIsYtOpen(true);
        }
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === 'Escape' && (isLibOpen || isYtOpen || isPlaylistsOpen)) {
        setIsLibOpen(false);
        setIsYtOpen(false);
        setIsPlaylistsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLibOpen, isYtOpen, isPlaylistsOpen, searchSource]);

  // Click outside to close Quick-Search or Saved Playlists popovers
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if ((isLibOpen || isYtOpen) && searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setIsLibOpen(false);
        setIsYtOpen(false);
      }
      if (isPlaylistsOpen && playlistsContainerRef.current && !playlistsContainerRef.current.contains(target)) {
        setIsPlaylistsOpen(false);
      }
    };
    if (isLibOpen || isYtOpen || isPlaylistsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isLibOpen, isYtOpen, isPlaylistsOpen]);

  // One-click autoplay any saved playlist straight onto the DJ decks until faded back to karaoke
  const handlePlaySavedPlaylist = useCallback(
    async (playlist: Playlist) => {
      setLaunchingPlaylistId(playlist.id);
      soundEngine.play('scratch');
      try {
        let resolved: MediaTrack[] = [];
        if (Array.isArray(playlist.trackIds) && playlist.trackIds.length > 0) {
          try {
            const res = await fetch('/api/media/tracks/resolve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
              body: JSON.stringify({ trackIds: playlist.trackIds }),
            });
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data?.tracks) && data.tracks.length > 0) {
                resolved = data.tracks;
              }
            }
          } catch {
            // Offline fallback handled below
          }
        }

        const cachedSnapshot = readCachedPlaylistTracks(playlist.id);
        const embeddedSnapshot = Array.isArray(playlist.tracks) ? playlist.tracks : [];
        const fallbackPool = new Map<string, MediaTrack>();
        [...embeddedSnapshot, ...cachedSnapshot].forEach((t) => {
          if (t?.id && !fallbackPool.has(t.id)) fallbackPool.set(t.id, t);
        });

        if (resolved.length < (playlist.trackIds?.length || 0)) {
          const resolvedById = new Map(resolved.map((t) => [t.id, t]));
          const merged: MediaTrack[] = [];
          const seen = new Set<string>();
          for (const id of playlist.trackIds || []) {
            const match = resolvedById.get(id) || fallbackPool.get(id);
            if (match && !seen.has(match.id)) {
              seen.add(match.id);
              merged.push(match);
            }
          }
          if (merged.length > resolved.length) {
            resolved = merged;
          }
        }

        if (resolved.length === 0) {
          resolved = embeddedSnapshot.length > 0 ? embeddedSnapshot : cachedSnapshot;
        }

        if (resolved.length === 0) {
          showToast(`"${playlist.name}" has no playable tracks saved yet.`);
          return;
        }

        const detail = {
          name: playlist.name,
          tracks: resolved,
          autoplay: true,
        };

        // Store pending fallback in case Host Deck needs to mount after switching view
        (window as unknown as { __showdrivePendingAutoMix?: typeof detail }).__showdrivePendingAutoMix = detail;
        if (onNavigateToView) onNavigateToView('host');
        window.dispatchEvent(new CustomEvent('showdrive:load-automix-playlist', { detail }));
        setActiveAutoMixPlaylist({ id: playlist.id, name: playlist.name });
        setIsPlaylistsOpen(false);
        showToast(`Auto-playing "${playlist.name}" (${resolved.length} tracks)`);
      } finally {
        setLaunchingPlaylistId(null);
      }
    },
    [onNavigateToView, showToast]
  );

  // Combine Real Media Vault results (first!) + Local Catalog matches
  const filteredResults = useMemo(() => {
    const cleanQuery = libQuery.trim().toLowerCase();
    const tokens = cleanQuery.split(/\s+/).filter(Boolean);

    const mappedVault: UnifiedSearchResult[] = vaultMatches.map((t) => {
      const ytId = extractYouTubeId(t.streamUrl);
      const explicitCat =
        t.category === 'karaoke' || t.category === 'music' || t.category === 'video' ? t.category : null;
      const metaHint = `${t.folderUrl || ''} ${t.filePath || ''} ${t.genre || ''}`.toLowerCase();
      const isVid = t.format === 'mp4' || t.format === 'avi' || t.format === 'wmv';
      const isKar =
        t.format === 'cdg+mp3' ||
        t.format === 'zip' ||
        /karaoke|cdg|karafun/.test(metaHint);
      const resolvedTrackType: 'karaoke' | 'music' | 'video' =
        explicitCat ||
        (/strictly music|\bdj music\b/.test(metaHint)
          ? 'music'
          : /music videos?/.test(metaHint)
            ? 'video'
            : isKar
              ? 'karaoke'
              : isVid
                ? 'video'
                : 'music');
      return {
        id: `media_${t.id}`,
        source: 'media_vault',
        title: t.title,
        artist: t.artist || 'Unknown Artist',
        genre:
          t.genre ||
          (resolvedTrackType === 'karaoke' ? 'Karaoke' : resolvedTrackType === 'video' ? 'Music Video' : 'Music'),
        format: t.format || 'mp3',
        trackType: resolvedTrackType,
        bpm: t.bpm,
        subfolder: t.filePath,
        filePath: t.filePath,
        durationSec: t.durationSec || 210,
        durationStr: formatDuration(t.durationSec),
        streamUrl: t.streamUrl,
        youtubeId: ytId,
        originalTrack: t,
      };
    });

    const matchesFilter = (item: UnifiedSearchResult) => {
      if (activeFilter === 'library') return item.source === 'media_vault';
      if (activeFilter === 'karaoke') return item.trackType === 'karaoke';
      if (activeFilter === 'music') return item.trackType === 'music';
      if (activeFilter === 'video') return item.trackType === 'video';
      return true;
    };

    const filteredVault = mappedVault.filter(matchesFilter);

    const filteredLocal = localCatalogIndex.filter((item) => {
      if (!matchesFilter(item)) return false;
      if (tokens.length === 0) return true;
      const haystack = `${item.title} ${item.artist} ${item.genre} ${item.format} ${item.subfolder || ''} ${item.lyricsHook || ''} ${item.bpm || ''}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });

    // Deduplicate by title+artist keeping user's real media_vault tracks first
    const seen = new Set<string>();
    const combined: UnifiedSearchResult[] = [];
    for (const item of [...filteredVault, ...filteredLocal]) {
      const key = `${item.title.toLowerCase()}::${item.artist.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
      if (combined.length >= 28) break;
    }
    return combined;
  }, [vaultMatches, localCatalogIndex, libQuery, activeFilter]);

  // Convert a UnifiedSearchResult into a DjDeckTrack for direct Dual-Deck loading
  const toDjDeckTrack = useCallback((result: UnifiedSearchResult): DjDeckTrack => {
    const rawUrl = result.streamUrl || '';
    const ytId = result.youtubeId || extractYouTubeId(rawUrl);
    const isBlob = rawUrl.startsWith('blob:');
    return {
      id: result.source === 'media_vault' ? (result.originalTrack as MediaTrack).id : result.id,
      title: result.title,
      artist: result.artist || 'Library Track',
      durationSec: result.durationSec || 210,
      source: ytId ? 'youtube' : 'local_file',
      youtubeId: ytId,
      streamUrl: rawUrl || undefined,
      localObjectUrl: isBlob ? rawUrl : undefined,
      localFileName: result.filePath || result.subfolder || `${result.artist} - ${result.title}`,
      thumbnailUrl: result.thumbnailUrl,
      isVideo: result.trackType === 'video',
      genre: result.genre,
      bpm: result.bpm,
      addedAt: Date.now(),
    };
  }, []);

  // Load any Library result directly to Deck A or B (and switch to Host Console)
  const handleLoadResultToDeck = useCallback(
    (result: UnifiedSearchResult, deck: 'A' | 'B', autoplay: boolean) => {
      soundEngine.play('scratch');
      const djTrack = toDjDeckTrack(result);
      window.dispatchEvent(
        new CustomEvent('showdrive:load-deck', {
          detail: { deck, track: djTrack, autoplay },
        })
      );
      if (onNavigateToView) onNavigateToView('host');
      showToast(`${autoplay ? 'Playing' : 'Loaded'} "${result.title}" on Deck ${deck}`);
      setIsLibOpen(false);
    },
    [onNavigateToView, showToast, toDjDeckTrack]
  );

  // Add Library result directly to DJ Crate / AutoMix queue
  const handleAddResultToCrate = useCallback(
    (result: UnifiedSearchResult) => {
      soundEngine.play('ding');
      const djTrack = toDjDeckTrack(result);
      window.dispatchEvent(
        new CustomEvent('showdrive:add-to-crate', {
          detail: { track: djTrack },
        })
      );
      showToast(`Added "${result.title}" to DJ Crate / AutoMix`);
    },
    [showToast, toDjDeckTrack]
  );

  // Queue Library result into Karaoke Singer Rotation
  const handleQueueLibraryResult = useCallback(
    (result: UnifiedSearchResult) => {
      soundEngine.play('cheer');
      if (onQueueSong) {
        onQueueSong({
          singerName: '',
          songTitle: result.title,
          artist: result.artist,
          genre: result.genre,
          era: result.era || '2000s',
          notes: `Queued from Top Library Search (${result.format.toUpperCase()})`,
          youtubeId: result.youtubeId,
          streamUrl: result.streamUrl,
          thumbnailUrl: result.thumbnailUrl,
          durationSec: result.durationSec,
          source: result.youtubeId ? 'youtube' : result.source === 'media_vault' ? 'local_file' : 'local',
        });
      }
      if (onNavigateToView) onNavigateToView('host');
      showToast(`Queued "${result.title}" to Singer Rotation`);
      setIsLibOpen(false);
    },
    [onNavigateToView, onQueueSong, showToast]
  );

  const handleOpenInMediaLibrary = useCallback(() => {
    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('library');
    setIsLibOpen(false);
  }, [onNavigateToHostTab, onNavigateToView]);

  const handleLibKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredResults.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : Math.max(0, filteredResults.length - 1)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredResults[selectedIndex];
      if (target) {
        if (target.source === 'karaoke_vault' && target.trackType === 'karaoke') {
          handleQueueLibraryResult(target);
        } else {
          handleLoadResultToDeck(target, 'A', true);
        }
      }
    }
  };

  // --- YOUTUBE SEARCH HANDLER ---
  const runYouTubeSearch = useCallback(
    async (queryText: string, mode: 'music' | 'karaoke') => {
      const q = queryText.trim();
      if (!q) return;
      setIsYtOpen(true);
      setIsLibOpen(false);
      setIsYtSearching(true);
      setYtError(null);
      setYtHasSearched(true);

      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(q)}&mode=${mode}&limit=12`,
          { headers: getAuthHeaders() }
        );
        const data = await res.json().catch(() => ({}));
        const rawList = Array.isArray(data?.tracks)
          ? data.tracks
          : Array.isArray(data?.results)
            ? data.results
            : [];

        if (!res.ok) {
          setYtResults([]);
          setYtError({
            message: data?.error || 'YouTube search is currently unavailable.',
            requiresAuth: Boolean(data?.requiresAuth || res.status === 401),
            requiresUpgrade: Boolean(data?.requiresUpgrade || res.status === 402),
          });
          return;
        }

        const mapped: YouTubeSearchItem[] = rawList
          .map((item: Record<string, unknown>, idx: number) => {
            const ytId =
              (typeof item.youtubeId === 'string' && item.youtubeId) ||
              (typeof item.videoId === 'string' && item.videoId) ||
              extractYouTubeId(typeof item.streamUrl === 'string' ? item.streamUrl : undefined) ||
              '';
            if (!ytId) return null;
            return {
              id: (typeof item.id === 'string' && item.id) || `yt_${ytId}_${idx}`,
              youtubeId: ytId,
              title: String(item.title || 'YouTube Video'),
              artist: String(item.artist || item.channelTitle || 'YouTube'),
              durationSec: typeof item.durationSec === 'number' ? item.durationSec : 210,
              thumbnailUrl:
                typeof item.thumbnailUrl === 'string'
                  ? item.thumbnailUrl
                  : `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`,
              streamUrl:
                typeof item.streamUrl === 'string'
                  ? item.streamUrl
                  : `https://www.youtube.com/watch?v=${ytId}`,
            };
          })
          .filter(Boolean) as YouTubeSearchItem[];

        setYtResults(mapped);
        if (mapped.length === 0) {
          setYtError({ message: `No YouTube ${mode} videos found for "${q}".` });
        }
      } catch {
        setYtResults([]);
        setYtError({ message: 'Could not reach YouTube search. Check your connection and try again.' });
      } finally {
        setIsYtSearching(false);
      }
    },
    []
  );

  const handleYouTubeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runYouTubeSearch(ytQuery, ytMode);
  };

  // Allow booth controls (e.g., Singer Rotation manual fallback) to route straight into the single top Quick-Search bar
  useEffect(() => {
    const handleExternalQuickSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        source?: 'local' | 'youtube';
        mode?: 'music' | 'karaoke';
        query?: string;
        autoSearch?: boolean;
      }>).detail;
      if (!detail) return;
      const nextSource = detail.source === 'youtube' ? 'youtube' : 'local';
      const nextQuery = (detail.query || '').trim();
      setSearchSource(nextSource);
      setIsPlaylistsOpen(false);
      if (nextSource === 'youtube') {
        const nextMode = detail.mode || 'karaoke';
        setYtMode(nextMode);
        setYtQuery(nextQuery);
        setIsLibOpen(false);
        setIsYtOpen(true);
        if (detail.autoSearch && nextQuery) {
          void runYouTubeSearch(nextQuery, nextMode);
        }
      } else {
        setLibQuery(nextQuery);
        setIsYtOpen(false);
        setIsLibOpen(true);
      }
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    };
    window.addEventListener('showdrive:quick-search', handleExternalQuickSearch);
    return () => window.removeEventListener('showdrive:quick-search', handleExternalQuickSearch);
  }, [runYouTubeSearch]);

  const toYouTubeDjTrack = (item: YouTubeSearchItem): DjDeckTrack => ({
    id: `yt_${item.youtubeId}`,
    title: item.title,
    artist: item.artist,
    durationSec: item.durationSec || 210,
    source: 'youtube',
    youtubeId: item.youtubeId,
    streamUrl: item.streamUrl || `https://www.youtube.com/watch?v=${item.youtubeId}`,
    thumbnailUrl: item.thumbnailUrl,
    genre: ytMode === 'karaoke' ? 'Karaoke' : 'YouTube Music',
    addedAt: Date.now(),
  });

  const handleLoadYouTubeToDeck = (item: YouTubeSearchItem, deck: 'A' | 'B', autoplay: boolean) => {
    soundEngine.play('scratch');
    window.dispatchEvent(
      new CustomEvent('showdrive:load-deck', {
        detail: { deck, track: toYouTubeDjTrack(item), autoplay },
      })
    );
    if (onNavigateToView) onNavigateToView('host');
    showToast(`${autoplay ? 'Playing' : 'Loaded'} "${item.title}" on Deck ${deck}`);
    setIsYtOpen(false);
  };

  const handleAddYouTubeToCrate = (item: YouTubeSearchItem) => {
    soundEngine.play('ding');
    window.dispatchEvent(
      new CustomEvent('showdrive:add-to-crate', {
        detail: { track: toYouTubeDjTrack(item) },
      })
    );
    showToast(`Added "${item.title}" to DJ Crate / AutoMix`);
  };

  const handleQueueYouTube = (item: YouTubeSearchItem) => {
    soundEngine.play('cheer');
    if (onQueueSong) {
      onQueueSong({
        singerName: '',
        songTitle: item.title,
        artist: item.artist,
        genre: ytMode === 'karaoke' ? 'Karaoke' : 'Music',
        notes: 'Queued from Top YouTube Search',
        youtubeId: item.youtubeId,
        streamUrl: item.streamUrl || `https://www.youtube.com/watch?v=${item.youtubeId}`,
        thumbnailUrl: item.thumbnailUrl,
        durationSec: item.durationSec || 210,
        source: 'youtube',
      });
    }
    if (onNavigateToView) onNavigateToView('host');
    showToast(`Queued "${item.title}" to Singer Rotation`);
    setIsYtOpen(false);
  };

  return (
    <div className={`relative flex items-center gap-2 w-full ${className}`}>
      {/* Floating feedback toast */}
      {actionFeedback && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl bg-neutral-900 border border-cyan-500/50 text-xs font-semibold text-white shadow-2xl flex items-center gap-2 pointer-events-none">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* 1. UNIFIED PERSISTENT QUICK-SEARCH BAR WITH LOCAL | YOUTUBE TOGGLE */}
      <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-3xl">
        <form
          onSubmit={(e) => {
            if (searchSource === 'youtube') {
              handleYouTubeSubmit(e);
            } else {
              e.preventDefault();
              setIsLibOpen(true);
            }
          }}
          onClick={() => {
            setIsPlaylistsOpen(false);
            if (searchSource === 'local') {
              setIsYtOpen(false);
              setIsLibOpen(true);
            } else if (ytHasSearched || ytResults.length > 0 || ytError) {
              setIsLibOpen(false);
              setIsYtOpen(true);
            }
            searchInputRef.current?.focus();
          }}
          className={`flex items-center gap-1.5 bg-neutral-900/90 hover:bg-neutral-900 border rounded-xl p-1 pl-1.5 transition w-full ${
            searchSource === 'youtube' && isYtOpen
              ? 'border-rose-500 ring-2 ring-rose-500/20'
              : searchSource === 'local' && isLibOpen
                ? 'border-cyan-500 ring-2 ring-cyan-500/20'
                : 'border-neutral-800 hover:border-neutral-700'
          }`}
        >
          {/* Crisp Local | YouTube Segmented Toggle */}
          <div
            className="flex items-center p-0.5 rounded-lg bg-neutral-950 border border-neutral-800 shrink-0"
            onClick={(e) => e.stopPropagation()}
            role="tablist"
            aria-label="Quick-Search Source"
          >
            <button
              type="button"
              role="tab"
              aria-selected={searchSource === 'local'}
              onClick={() => {
                setSearchSource('local');
                setIsYtOpen(false);
                setIsPlaylistsOpen(false);
                if (!libQuery && ytQuery) setLibQuery(ytQuery);
                setIsLibOpen(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 20);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                searchSource === 'local'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
              title="Search indexed Local Drives, Folders & Catalog"
            >
              <FolderOpen className="w-3 h-3 shrink-0" />
              <span>Local</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={searchSource === 'youtube'}
              onClick={() => {
                setSearchSource('youtube');
                setIsLibOpen(false);
                setIsPlaylistsOpen(false);
                const seed = ytQuery || libQuery;
                if (!ytQuery && libQuery) setYtQuery(libQuery);
                if (seed.trim() && !ytHasSearched) {
                  void runYouTubeSearch(seed, ytMode);
                } else if (ytHasSearched || ytResults.length > 0 || ytError) {
                  setIsYtOpen(true);
                }
                window.setTimeout(() => searchInputRef.current?.focus(), 20);
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                searchSource === 'youtube'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
              title="Quick-search YouTube Music & Karaoke for instant deck or queue cueing"
            >
              <Youtube className="w-3 h-3 shrink-0" />
              <span>YouTube</span>
            </button>
          </div>

          {searchSource === 'local' ? (
            <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0 ml-1" />
          ) : (
            <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0 ml-1" />
          )}

          <input
            ref={searchInputRef}
            type="text"
            value={searchSource === 'local' ? libQuery : ytQuery}
            onChange={(e) => {
              const val = e.target.value;
              setIsPlaylistsOpen(false);
              if (searchSource === 'local') {
                setLibQuery(val);
                setIsYtOpen(false);
                setIsLibOpen(true);
                setSelectedIndex(0);
              } else {
                setYtQuery(val);
              }
            }}
            onFocus={() => {
              setIsPlaylistsOpen(false);
              if (searchSource === 'local') {
                setIsYtOpen(false);
                setIsLibOpen(true);
              } else if (ytHasSearched || ytResults.length > 0 || ytError) {
                setIsLibOpen(false);
                setIsYtOpen(true);
              }
            }}
            onKeyDown={searchSource === 'local' ? handleLibKeyDown : undefined}
            placeholder={
              searchSource === 'local'
                ? 'Quick-search local library & folders...'
                : `Quick-search YouTube ${ytMode === 'karaoke' ? 'Karaoke' : 'Music'}...`
            }
            aria-label={
              searchSource === 'local'
                ? 'Quick-search local library and folders'
                : 'Quick-search YouTube'
            }
            className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none min-w-0"
          />

          {searchSource === 'local' ? (
            <>
              {isVaultLoading ? (
                <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0 mr-1" />
              ) : libQuery ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLibQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear quick-search"
                  className="text-neutral-500 hover:text-white p-1 rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 mr-1 text-[10px] font-mono text-neutral-500 bg-neutral-950 border border-neutral-800 rounded shrink-0">
                  ⌘K
                </kbd>
              )}
            </>
          ) : (
            <>
              {ytQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setYtQuery('');
                    setYtResults([]);
                    setYtError(null);
                    setYtHasSearched(false);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear YouTube search"
                  className="text-neutral-500 hover:text-white p-0.5 rounded cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextMode = ytMode === 'music' ? 'karaoke' : 'music';
                  setYtMode(nextMode);
                  if (ytQuery.trim()) {
                    void runYouTubeSearch(ytQuery, nextMode);
                  }
                }}
                className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md bg-neutral-950 border border-neutral-800 text-[10px] font-semibold text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                title="Switch YouTube Quick-Search between Music and Karaoke"
              >
                {ytMode === 'karaoke' ? 'Karaoke' : 'Music'}
              </button>
              <button
                type="submit"
                disabled={isYtSearching || !ytQuery.trim()}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition"
              >
                {isYtSearching ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Search className="w-3 h-3" />
                )}
                <span className="hidden sm:inline">Search</span>
              </button>
            </>
          )}
        </form>

        {/* LOCAL QUICK-SEARCH RESULTS DROPDOWN */}
        {searchSource === 'local' && isLibOpen && (
          <div className="absolute left-0 mt-2 w-[92vw] sm:w-[600px] max-w-[95vw] bg-neutral-950/98 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col">
            {/* Filter Header */}
            <div className="bg-neutral-900/90 border-b border-neutral-800 px-3 py-2 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] text-neutral-400 gap-2">
                <div className="flex items-center gap-1.5 font-semibold tabular-nums flex-wrap">
                  <span className="text-white">{filteredResults.length} results</span>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[10px]">
                    LIB: {activeLibraryScope.libraryCode}
                  </span>
                  {vaultTotalCount > 0 && (
                    <span className="text-neutral-500">
                      · {vaultTotalCount.toLocaleString()} indexed
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleOpenInMediaLibrary}
                  className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Open Library &amp; Bulk Import</span>
                </button>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'library', label: 'My Library' },
                    { id: 'music', label: 'Music' },
                    { id: 'karaoke', label: 'Karaoke' },
                    { id: 'video', label: 'Video' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setSelectedIndex(0);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] transition whitespace-nowrap cursor-pointer ${
                      activeFilter === tab.id
                        ? 'bg-cyan-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Results List */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-neutral-900 p-1">
              {filteredResults.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2.5">
                  <Search className="w-6 h-6 text-neutral-500 mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-neutral-200">
                      {isVaultLoading ? 'Searching your library...' : 'No matching tracks in your library'}
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Try another title or artist, or switch to YouTube mode.
                    </p>
                  </div>
                  {libQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const q = libQuery.trim();
                        const mode = activeFilter === 'karaoke' ? 'karaoke' : 'music';
                        setSearchSource('youtube');
                        setYtMode(mode);
                        setYtQuery(q);
                        void runYouTubeSearch(q, mode);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer transition"
                    >
                      <Youtube className="w-3.5 h-3.5" />
                      <span>Search YouTube for "{libQuery.trim()}"</span>
                    </button>
                  )}
                </div>
              ) : (
                filteredResults.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  const isMyLib = item.source === 'media_vault';
                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`p-2 rounded-xl transition flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-neutral-900 border border-cyan-500/30'
                          : 'hover:bg-neutral-900/60 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isMyLib
                              ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/30'
                              : item.trackType === 'karaoke'
                                ? 'bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-500/30'
                                : 'bg-neutral-900 text-neutral-300 border border-neutral-800'
                          }`}
                        >
                          {item.trackType === 'karaoke' ? (
                            <Mic2 className="w-3.5 h-3.5" />
                          ) : item.trackType === 'video' ? (
                            <Video className="w-3.5 h-3.5" />
                          ) : (
                            <Music className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold text-white truncate">{item.title}</span>
                            <TrackStatusPills
                              title={item.title}
                              filePath={item.filePath}
                              subfolder={item.subfolder}
                              source={item.source}
                              genre={item.genre}
                              youtubeId={item.youtubeId}
                              isLocalFile={isMyLib}
                            />
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate flex items-center gap-1.5">
                            <span className="text-neutral-300">{item.artist}</span>
                            <span>·</span>
                            <span className="uppercase font-mono text-[10px]">{item.format}</span>
                            {item.bpm && (
                              <>
                                <span>·</span>
                                <span className="font-mono tabular-nums text-amber-300">{item.bpm} BPM</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLoadResultToDeck(item, 'A', true);
                          }}
                          className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Load & Play on Deck A"
                        >
                          <Play className="w-3 h-3" />
                          <span>Deck A</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLoadResultToDeck(item, 'B', false);
                          }}
                          className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-amber-600 text-amber-300 hover:text-white border border-neutral-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Cue on Deck B"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Deck B</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddResultToCrate(item);
                          }}
                          className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Add to DJ Crate / AutoMix"
                        >
                          <ListPlus className="w-3 h-3" />
                          <span className="hidden sm:inline">Crate</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQueueLibraryResult(item);
                          }}
                          className="px-2 py-1 rounded-lg bg-fuchsia-950/70 hover:bg-fuchsia-600 text-fuchsia-300 hover:text-white border border-fuchsia-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Add to Karaoke Queue"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Queue</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="bg-neutral-900 border-t border-neutral-800 px-3 py-1.5 flex items-center justify-between text-[10px] text-neutral-500">
              <span>↑↓ Navigate · Enter Play Deck A · Esc Close</span>
              <span>Switch to YouTube above for instant streaming cue</span>
            </div>
          </div>
        )}

        {/* YOUTUBE QUICK-SEARCH RESULTS DROPDOWN */}
        {searchSource === 'youtube' && isYtOpen && (
          <div className="absolute left-0 mt-2 w-[92vw] sm:w-[600px] max-w-[95vw] bg-neutral-950/98 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col">
            <div className="bg-neutral-900/90 border-b border-neutral-800 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Youtube className="w-4 h-4 text-rose-500 shrink-0" />
                <span>YouTube Quick-Search</span>
                {ytResults.length > 0 && (
                  <span className="text-[11px] text-neutral-400 tabular-nums">({ytResults.length})</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {(['music', 'karaoke'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setYtMode(m);
                      if (ytQuery.trim()) void runYouTubeSearch(ytQuery, m);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer capitalize ${
                      ytMode === m
                        ? 'bg-rose-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsYtOpen(false)}
                  aria-label="Close YouTube search"
                  className="ml-1 p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="max-h-[400px] overflow-y-auto divide-y divide-neutral-900 p-1">
              {isYtSearching ? (
                <div className="py-10 text-center text-xs text-neutral-400 flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 text-rose-400 animate-spin" />
                  <span>Searching YouTube {ytMode}...</span>
                </div>
              ) : ytError ? (
                <div className="py-8 px-4 text-center space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-rose-400">
                    {ytError.requiresAuth || ytError.requiresUpgrade ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <Youtube className="w-5 h-5" />
                    )}
                  </div>
                  <p className="text-xs text-neutral-200 max-w-sm mx-auto">{ytError.message}</p>
                  <div className="flex items-center justify-center gap-2">
                    {ytError.requiresAuth && onOpenAuthModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsYtOpen(false);
                          onOpenAuthModal();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Sign In
                      </button>
                    )}
                    {ytError.requiresUpgrade && onOpenSubscriptionModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsYtOpen(false);
                          onOpenSubscriptionModal();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-semibold cursor-pointer"
                      >
                        View Host Plans
                      </button>
                    )}
                  </div>
                </div>
              ) : ytResults.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-neutral-400">
                  Type a song or artist above and press Enter to search YouTube.
                </div>
              ) : (
                ytResults.map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded-xl hover:bg-neutral-900/70 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="w-12 h-8 rounded object-cover bg-neutral-900 shrink-0"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-neutral-400 truncate flex items-center gap-1.5">
                          <span className="truncate">{item.artist}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[10px]">
                            {formatDuration(item.durationSec)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleLoadYouTubeToDeck(item, 'A', true)}
                        className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Play immediately on Deck A"
                      >
                        <Play className="w-3 h-3" />
                        <span>Deck A</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadYouTubeToDeck(item, 'B', false)}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-amber-600 text-amber-300 hover:text-white border border-neutral-700 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        title="Cue on Deck B"
                      >
                        Deck B
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddYouTubeToCrate(item)}
                        className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Add to DJ Crate / AutoMix"
                      >
                        <ListPlus className="w-3 h-3" />
                        <span className="hidden sm:inline">Crate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQueueYouTube(item)}
                        className="px-2 py-1 rounded-lg bg-fuchsia-950/70 hover:bg-fuchsia-600 text-fuchsia-300 hover:text-white border border-fuchsia-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title="Add to Karaoke Queue"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Queue</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. ONE-CLICK SAVED PLAYLISTS AUTOPLAY DROPDOWN */}
      <div ref={playlistsContainerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            const next = !isPlaylistsOpen;
            setIsPlaylistsOpen(next);
            if (next) {
              setIsLibOpen(false);
              setIsYtOpen(false);
              void refreshSavedPlaylists();
            }
          }}
          aria-expanded={isPlaylistsOpen}
          aria-haspopup="menu"
          title="One-click autoplay any saved playlist on the DJ decks until faded back to karaoke"
          className={`flex items-center gap-1.5 bg-neutral-900/90 hover:bg-neutral-900 border rounded-xl px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
            isPlaylistsOpen
              ? 'border-amber-400 ring-2 ring-amber-400/20 text-white'
              : activeAutoMixPlaylist
                ? 'border-emerald-500/50 text-white hover:border-emerald-400'
                : 'border-neutral-800 hover:border-neutral-700 text-neutral-200 hover:text-white'
          }`}
        >
          {launchingPlaylistId ? (
            <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
          ) : (
            <ListMusic className={`w-3.5 h-3.5 shrink-0 ${activeAutoMixPlaylist ? 'text-emerald-400' : 'text-amber-400'}`} />
          )}
          <span className="hidden md:inline max-w-[130px] truncate">
            {activeAutoMixPlaylist ? activeAutoMixPlaylist.name : 'Playlists'}
          </span>
          {savedPlaylists.length > 0 && !activeAutoMixPlaylist && (
            <span className="text-[10px] font-mono tabular-nums px-1.5 py-0 rounded bg-neutral-950 border border-neutral-800 text-amber-300">
              {savedPlaylists.length}
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-neutral-400 shrink-0 transition-transform ${isPlaylistsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {isPlaylistsOpen && (
          <div className="absolute right-0 mt-2 w-[310px] sm:w-[360px] max-w-[92vw] bg-neutral-950/98 backdrop-blur-xl border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col">
            <div className="bg-neutral-900/90 border-b border-neutral-800 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white min-w-0">
                <ListMusic className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Saved Playlists</span>
                {isLoadingPlaylists && <Loader2 className="w-3 h-3 text-neutral-400 animate-spin shrink-0" />}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPlaylistsOpen(false);
                  if (onNavigateToView) onNavigateToView('host');
                  if (onNavigateToHostTab) onNavigateToHostTab('library');
                }}
                className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Manage</span>
              </button>
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-neutral-900 p-1.5">
              {savedPlaylists.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-2.5">
                  <ListMusic className="w-6 h-6 text-neutral-500 mx-auto" />
                  <div>
                    <p className="text-xs font-semibold text-neutral-200">No saved playlists yet</p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Build and save an AutoMix playlist in your Media Library, then click it here anytime to autoplay.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaylistsOpen(false);
                      if (onNavigateToView) onNavigateToView('host');
                      if (onNavigateToHostTab) onNavigateToHostTab('library');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open Media Library</span>
                  </button>
                </div>
              ) : (
                savedPlaylists.map((pl) => {
                  const trackCount = pl.trackIds?.length || pl.tracks?.length || 0;
                  const isLaunching = launchingPlaylistId === pl.id;
                  const isActive = activeAutoMixPlaylist?.id === pl.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      disabled={Boolean(launchingPlaylistId)}
                      onClick={() => void handlePlaySavedPlaylist(pl)}
                      className={`w-full text-left p-2 rounded-xl transition flex items-center justify-between gap-2.5 cursor-pointer group disabled:opacity-60 ${
                        isActive
                          ? 'bg-emerald-950/50 border border-emerald-500/40'
                          : 'hover:bg-neutral-900 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition ${
                            isActive
                              ? 'bg-emerald-600 border-emerald-400 text-white'
                              : 'bg-neutral-900 border-neutral-800 text-amber-400 group-hover:bg-amber-500 group-hover:border-amber-400 group-hover:text-neutral-950'
                          }`}
                        >
                          {isLaunching ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">{pl.name}</div>
                          <div className="text-[11px] text-neutral-400 flex items-center gap-1.5 truncate">
                            <span className="tabular-nums">
                              {trackCount} {trackCount === 1 ? 'track' : 'tracks'}
                            </span>
                            {pl.targetDurationMin ? (
                              <>
                                <span>·</span>
                                <span className="tabular-nums">{pl.targetDurationMin}m</span>
                              </>
                            ) : null}
                            {isActive && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-400 font-semibold">Auto-playing</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition ${
                          isActive
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-neutral-900 text-neutral-400 border border-neutral-800 group-hover:bg-cyan-600 group-hover:border-cyan-500 group-hover:text-white'
                        }`}
                      >
                        {isLaunching ? 'Loading...' : isActive ? 'Restart' : 'Autoplay'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="bg-neutral-900 border-t border-neutral-800 px-3 py-1.5 text-[10px] text-neutral-500">
              Click any playlist to start AutoMix continuously until faded to karaoke
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
