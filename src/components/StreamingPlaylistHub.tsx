import React, { useState, useEffect } from 'react';
import {
  StreamingPlaylistItem,
  SongRequest,
  SongStatus,
  RoomState,
  HostSubscriptionStatus,
} from '../types';
import { StreamingPlaybackControls } from '../hooks/useStreamingPlayback';
import {
  Youtube,
  Headphones,
  ListPlus,
  Search,
  Check,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Plus,
  ArrowUpToLine,
  Sparkles,
  Radio,
  Lock,
  CreditCard,
} from 'lucide-react';

import { PendingLibraryTrackLoad } from './HostTrackLoadModal';

interface StreamingPlaylistHubProps {
  playback: StreamingPlaybackControls;
  roomState: RoomState;
  currentSubscription?: HostSubscriptionStatus;
  onOpenSubscriptionModal?: () => void;
  onQueueSong?: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onLoadToDeck?: (payload: {
    songId?: string;
    song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => void;
  onUpdateSongStatus?: (songId: string, status: SongStatus) => void;
  onClose?: () => void;
  embeddedMode?: boolean;
  onRequestLibraryTrackLoad?: (item: PendingLibraryTrackLoad) => void;
}

const QUICK_PRESETS: Array<{
  title: string;
  sourceLabel: string;
  platform: 'youtube';
  url: string;
  desc: string;
}> = [];

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
}

export const StreamingPlaylistHub: React.FC<StreamingPlaylistHubProps> = ({
  roomState,
  currentSubscription,
  onOpenSubscriptionModal,
  onQueueSong,
  onLoadToDeck,
  embeddedMode = false,
  onRequestLibraryTrackLoad,
}) => {
  const [inputUrl, setInputUrl] = useState('');
  const [detectedPlatform, setDetectedPlatform] = useState<'youtube' | 'spotify' | 'auto'>('auto');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedPlaylistTitle, setParsedPlaylistTitle] = useState<string | null>(null);
  const [parsedTracks, setParsedTracks] = useState<StreamingPlaylistItem[]>([]);
  const [selectedTrackIds, setSelectedTrackIds] = useState<Set<string>>(new Set());
  const [filterSearch, setFilterSearch] = useState('');
  const [singerNameOverride, setSingerNameOverride] = useState('Default Host');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [activeTab, setActiveTab] = useState<'search' | 'import' | 'presets'>('search');

  // Built-in YouTube Search state (Paid Plans)
  const [ytSearchQuery, setYtSearchQuery] = useState('');
  const [ytSearchMode, setYtSearchMode] = useState<'karaoke' | 'music'>('karaoke');
  const [isSearchingYt, setIsSearchingYt] = useState(false);
  const [ytSearchError, setYtSearchError] = useState<string | null>(null);
  const [ytRequiresUpgrade, setYtRequiresUpgrade] = useState(false);
  const [ytSearchResults, setYtSearchResults] = useState<StreamingPlaylistItem[]>([]);
  const [ytSearchEngine, setYtSearchEngine] = useState<string | null>(null);

  const hasPaidYouTubeSearch = Boolean(
    currentSubscription?.active &&
      currentSubscription.tier !== 'none' &&
      (!currentSubscription.expiresAt || currentSubscription.expiresAt > Date.now())
  );

  const handleYouTubeSearch = async (e?: React.FormEvent, customQuery?: string) => {
    if (e) e.preventDefault();
    const q = (customQuery ?? ytSearchQuery).trim();
    if (q.length < 2) {
      setYtSearchError('Type at least 2 characters (artist or song title).');
      return;
    }

    setIsSearchingYt(true);
    setYtSearchError(null);
    setYtRequiresUpgrade(false);
    setStatusMessage(null);

    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(q)}&mode=${ytSearchMode}&limit=12`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      const data = await res.json();

      if (res.status === 402 || data.requiresUpgrade) {
        setYtRequiresUpgrade(true);
        setYtSearchError(data.error || 'Built-in YouTube Search requires an active paid Host plan.');
        setYtSearchResults([]);
        return;
      }

      if (res.status === 401 || data.requiresAuth) {
        setYtSearchError(data.error || 'Sign in to your Host account to use built-in YouTube Search.');
        setYtSearchResults([]);
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'YouTube search failed.');
      }

      setYtSearchResults(Array.isArray(data.tracks) ? data.tracks : []);
      setYtSearchEngine(data.engine || null);
      if (!data.tracks || data.tracks.length === 0) {
        setYtSearchError('No matching YouTube videos found. Try a broader artist or song title.');
      }
    } catch (err: unknown) {
      setYtSearchError(err instanceof Error ? err.message : 'Unable to search YouTube right now.');
    } finally {
      setIsSearchingYt(false);
    }
  };

  useEffect(() => {
    const lower = inputUrl.toLowerCase();
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
      setDetectedPlatform('youtube');
    } else if (lower.includes('spotify.com') || lower.includes('spotify:')) {
      setDetectedPlatform('spotify');
    } else {
      setDetectedPlatform('auto');
    }
  }, [inputUrl]);

  const toSongPayload = (
    track: StreamingPlaylistItem
  ): Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'> => ({
    songTitle: track.title,
    artist: track.artist,
    genre: track.genre || 'YouTube Karaoke',
    era: track.era || 'YouTube',
    singerName: singerNameOverride.trim() || 'Karaoke Host',
    keyShift: 0,
    streamUrl: track.streamUrl,
    youtubeId: track.youtubeId,
    spotifyUri: track.spotifyUri,
    thumbnailUrl: track.thumbnailUrl,
    durationSec: track.durationSec,
    source: track.source,
  });

  const handleParseUrl = async (urlToParse?: string, platformOverride?: 'youtube' | 'spotify') => {
    const targetUrl = (urlToParse || inputUrl).trim();
    if (!targetUrl) {
      setParseError('Paste a public YouTube playlist or video URL first.');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setStatusMessage(null);

    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token && token !== 'demo_guest_token') {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/streaming/parse-playlist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          url: targetUrl,
          platform: platformOverride || (detectedPlatform !== 'auto' ? detectedPlatform : undefined),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 402 && onOpenSubscriptionModal) {
          setParseError(data.error || 'Your Host plan has expired or is inactive. Upgrade to continue.');
          return;
        }
        throw new Error(data.error || 'Could not load tracks from that URL.');
      }

      const tracks: StreamingPlaylistItem[] = Array.isArray(data.tracks) ? data.tracks : [];
      setParsedPlaylistTitle(data.playlistTitle || 'YouTube Playlist');
      setParsedTracks(tracks);
      setSelectedTrackIds(new Set(tracks.map((t) => t.id)));
      setActiveTab('import');
      if (data.filteredOutCount > 0) {
        setStatusMessage(
          `Loaded ${tracks.length} verified karaoke/music track${tracks.length === 1 ? '' : 's'} (${data.filteredOutCount} non-music or restricted item${data.filteredOutCount === 1 ? '' : 's'} filtered out).`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error resolving playlist.';
      setParseError(msg);
    } finally {
      setIsParsing(false);
    }
  };

  const toggleSelectTrack = (trackId: string) => {
    setSelectedTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const selectAllTracks = () => setSelectedTrackIds(new Set(parsedTracks.map((t) => t.id)));
  const deselectAllTracks = () => setSelectedTrackIds(new Set());

  const handleQueueSelected = async () => {
    const tracksToImport = parsedTracks.filter((t) => selectedTrackIds.has(t.id));
    if (tracksToImport.length === 0) {
      setParseError('Select at least one track to add to the queue.');
      return;
    }

    setIsImporting(true);
    setParseError(null);
    setStatusMessage(null);

    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token && token !== 'demo_guest_token') {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/streaming/populate-queue', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          tracks: tracksToImport,
          destination: 'queue',
          singerName: singerNameOverride.trim() || 'Karaoke Host',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 401 || res.status === 402 || res.status === 422) {
          setParseError(data.error || 'Action blocked by plan access or content safety policy.');
          return;
        }
        throw new Error(data.error || 'Failed to add selected tracks to queue.');
      }
      setStatusMessage(`Added ${data.addedCount} tracks to the Live Queue. Click Load Next or Play in the Master Deck above.`);
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : 'Failed to queue tracks.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleLoadTrackToMasterDeck = (track: StreamingPlaylistItem) => {
    const payload = toSongPayload(track);
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        song: payload,
        librarySource: 'YouTube & Streaming',
        defaultAction: 'deck',
        formatLabel: (payload.source || 'youtube').toUpperCase(),
      });
      return;
    }
    if (onLoadToDeck) {
      onLoadToDeck({ song: payload, autoplay: false });
      setStatusMessage(`Loaded "${track.title}" onto the Master Deck above — hit Play whenever ready.`);
    } else if (onQueueSong) {
      onQueueSong(payload);
      setStatusMessage(`Added "${track.title}" to queue.`);
    }
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleQueueSingleTrack = (track: StreamingPlaylistItem) => {
    const payload = toSongPayload(track);
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        song: payload,
        librarySource: 'YouTube & Streaming',
        defaultAction: 'queue',
        formatLabel: (payload.source || 'youtube').toUpperCase(),
      });
      return;
    }
    if (!onQueueSong) return;
    onQueueSong(payload);
    setStatusMessage(`Added "${track.title}" to Live Queue.`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const filteredTracks = parsedTracks.filter((t) => {
    if (!filterSearch.trim()) return true;
    const q = filterSearch.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className={`bg-neutral-900 border border-neutral-800 rounded-2xl p-5 text-white space-y-5 ${
        embeddedMode ? 'w-full' : 'max-w-5xl mx-auto'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-center shrink-0">
            <Youtube className="w-5 h-5 text-rose-500" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              YouTube Search &amp; Playlist Importer
            </h2>
            <p className="text-xs text-neutral-400">
              Search YouTube directly on paid plans or paste any public playlist URL · Cue straight to the Master Deck
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'search'
                ? 'bg-neutral-800 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            <span>YouTube Search</span>
            {!hasPaidYouTubeSearch && <Lock className="w-3 h-3 text-amber-400" />}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              activeTab === 'import'
                ? 'bg-neutral-800 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <ListPlus className="w-3.5 h-3.5" />
            <span>Import URL</span>
          </button>
        </div>
      </div>

      {/* TAB 0: BUILT-IN YOUTUBE SEARCH (PAID PLANS) */}
      {activeTab === 'search' && (
        <div className="space-y-4">
          {!hasPaidYouTubeSearch || ytRequiresUpgrade ? (
            <div className="p-6 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Paid Host Plan Feature</span>
                </div>
                <h3 className="text-lg font-bold text-white">
                  Built-In YouTube Karaoke &amp; Music Search
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Search any song or karaoke track directly inside ShowDrive and cue it straight onto your Master Deck in one click. Included with every paid Host plan starting at $14.99 CAD (Party Pass, One Week Pass, Creator, Pro DJ, and Commercial Business).
                </p>
                <p className="text-[11px] text-neutral-500">
                  You can paste any public, embeddable YouTube playlist or video URL under <strong className="text-neutral-300">Import URL</strong> anytime. Non-embeddable YouTube videos are automatically filtered out.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                {onOpenSubscriptionModal && (
                  <button
                    type="button"
                    onClick={onOpenSubscriptionModal}
                    className="px-5 py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap transition cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Unlock with Host Plan</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleYouTubeSearch} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="yt-builtin-search" className="text-xs font-semibold text-neutral-300">
                    Search YouTube Karaoke &amp; Music Tracks
                  </label>
                  <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-lg border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setYtSearchMode('karaoke')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                        ytSearchMode === 'karaoke'
                          ? 'bg-neutral-800 text-white'
                          : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      Karaoke Tracks
                    </button>
                    <button
                      type="button"
                      onClick={() => setYtSearchMode('music')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                        ytSearchMode === 'music'
                          ? 'bg-neutral-800 text-white'
                          : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      Music Videos
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="yt-builtin-search"
                      type="text"
                      value={ytSearchQuery}
                      onChange={(e) => setYtSearchQuery(e.target.value)}
                      placeholder={
                        ytSearchMode === 'karaoke'
                          ? 'Search artist or karaoke song (only in-app playable videos shown)...'
                          : 'Search YouTube music videos (only in-app playable videos shown)...'
                      }
                      className="w-full h-10 bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <input
                    type="text"
                    value={singerNameOverride}
                    onChange={(e) => setSingerNameOverride(e.target.value)}
                    placeholder="Singer name..."
                    aria-label="Singer name for queued YouTube tracks"
                    className="h-10 sm:w-40 bg-neutral-950 border border-neutral-800 rounded-xl px-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                  />

                  <button
                    type="submit"
                    disabled={isSearchingYt || ytSearchQuery.trim().length < 2}
                    className="h-10 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-neutral-950 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    {isSearchingYt ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Searching...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Search YouTube</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {ytSearchError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{ytSearchError}</span>
                </div>
              )}

              {statusMessage && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {ytSearchResults.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span>
                      Showing <strong className="text-white">{ytSearchResults.length}</strong> results · Plan:{' '}
                      <span className="text-emerald-400">{currentSubscription?.tierName}</span>
                    </span>
                    {ytSearchEngine && (
                      <span className="text-[11px] text-neutral-500">
                        {ytSearchEngine === 'youtube_data_api_v3' ? 'YouTube Data API v3' : 'Direct YouTube Search'}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-neutral-800/80 border border-neutral-800 rounded-xl bg-neutral-950 overflow-hidden">
                    {ytSearchResults.map((track) => (
                      <div
                        key={track.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-900/60 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={track.thumbnailUrl}
                            alt={track.title}
                            referrerPolicy="no-referrer"
                            className="w-16 h-10 rounded-lg object-cover border border-neutral-800 shrink-0 bg-neutral-900"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{track.title}</p>
                            <p className="text-[11px] text-neutral-400 truncate">
                              {track.artist} · <span className="font-mono tabular-nums">{formatDuration(track.durationSec)}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleLoadTrackToMasterDeck(track)}
                            className="h-8 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                          >
                            <ArrowUpToLine className="w-3.5 h-3.5" />
                            <span>Load Next</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQueueSingleTrack(track)}
                            className="h-8 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Queue</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                !isSearchingYt && (
                  <div className="p-5 rounded-xl bg-neutral-950 border border-neutral-800/80 text-center space-y-2">
                    <p className="text-xs text-neutral-300 font-medium">
                      Type any song title or artist above to search YouTube directly from your Host Console.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {['Queen Bohemian Rhapsody', 'Journey Dont Stop Believin', 'Whitney Houston I Wanna Dance', 'Chris Stapleton Tennessee Whiskey'].map(
                        (sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => {
                              setYtSearchQuery(sample);
                              handleYouTubeSearch(undefined, sample);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[11px] text-neutral-300 transition cursor-pointer"
                          >
                            {sample}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: IMPORT URL */}
      {activeTab === 'import' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <label htmlFor="yt-playlist-url" className="text-xs font-semibold text-neutral-300 block">
              YouTube Playlist or Video URL
            </label>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                  {detectedPlatform === 'youtube' ? (
                    <Youtube className="w-4 h-4 text-rose-500" />
                  ) : detectedPlatform === 'spotify' ? (
                    <Headphones className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Radio className="w-4 h-4 text-neutral-500" />
                  )}
                </div>
                <input
                  id="yt-playlist-url"
                  type="url"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=... or https://youtu.be/..."
                  className="w-full h-10 bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 font-mono"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleParseUrl();
                    }
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => handleParseUrl()}
                disabled={isParsing || !inputUrl.trim()}
                className="h-10 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-neutral-950 text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Fetching Tracks...</span>
                  </>
                ) : (
                  <>
                    <ListPlus className="w-4 h-4" />
                    <span>Load Playlist</span>
                  </>
                )}
              </button>
            </div>

            {parseError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{parseError}</span>
              </div>
            )}

            {statusMessage && (
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>

          {/* Loading Skeleton */}
          {isParsing && (
            <div className="space-y-2 pt-2">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-xl bg-neutral-950 border border-neutral-800 animate-pulse"
                />
              ))}
            </div>
          )}

          {/* Parsed Track List */}
          {!isParsing && parsedTracks.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    {parsedPlaylistTitle || 'Loaded Playlist'}
                  </h3>
                  <p className="text-xs text-neutral-400 font-mono tabular-nums mt-0.5">
                    {selectedTrackIds.size} of {parsedTracks.length} selected ·{' '}
                    {Math.max(1, Math.round(parsedTracks.reduce((a, b) => a + b.durationSec, 0) / 60))} min total
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllTracks}
                    className="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-neutral-700">·</span>
                  <button
                    type="button"
                    onClick={deselectAllTracks}
                    className="text-xs text-neutral-400 hover:text-white font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={filterSearch}
                      onChange={(e) => setFilterSearch(e.target.value)}
                      placeholder="Filter tracks..."
                      className="h-8 bg-neutral-950 border border-neutral-800 rounded-lg pl-8 pr-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 w-40"
                    />
                  </div>
                </div>
              </div>

              {/* Batch Action Strip */}
              <div className="flex flex-wrap items-end justify-between gap-3 bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="stream-singer-name" className="text-[11px] font-semibold text-neutral-400 block mb-1">
                    Assign Singer / Label for Queued Tracks
                  </label>
                  <input
                    id="stream-singer-name"
                    type="text"
                    value={singerNameOverride}
                    onChange={(e) => setSingerNameOverride(e.target.value)}
                    placeholder="e.g. Karaoke Host"
                    className="w-full max-w-xs h-9 bg-neutral-900 border border-neutral-800 rounded-lg px-3 text-xs text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleQueueSelected}
                  disabled={isImporting || selectedTrackIds.size === 0}
                  className="h-9 px-4 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Adding to Queue...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Queue Selected ({selectedTrackIds.size})</span>
                    </>
                  )}
                </button>
              </div>

              {/* Track Rows — ONLY Load Next and + Queue */}
              <div className="divide-y divide-neutral-800/80 border border-neutral-800 rounded-xl bg-neutral-950 max-h-[460px] overflow-y-auto">
                {filteredTracks.map((track, idx) => {
                  const isSelected = selectedTrackIds.has(track.id);
                  const isLoadedOnMaster =
                    roomState.currentSong?.youtubeId &&
                    track.youtubeId &&
                    roomState.currentSong.youtubeId === track.youtubeId;

                  return (
                    <div
                      key={track.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-3 transition ${
                        isLoadedOnMaster ? 'bg-neutral-900' : 'hover:bg-neutral-900/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectTrack(track.id)}
                          aria-label={`Select ${track.title}`}
                          className="w-4 h-4 rounded border-neutral-700 accent-cyan-500 cursor-pointer shrink-0"
                        />

                        <span className="w-6 text-right text-xs font-mono tabular-nums text-neutral-500 shrink-0">
                          {idx + 1}
                        </span>

                        {track.thumbnailUrl ? (
                          <img
                            src={track.thumbnailUrl}
                            alt=""
                            loading="lazy"
                            className="w-12 h-8 rounded object-cover bg-neutral-900 border border-neutral-800 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-8 rounded bg-neutral-900 border border-neutral-800 flex items-center justify-center shrink-0">
                            <Youtube className="w-4 h-4 text-rose-500" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold text-white truncate">
                              {track.title}
                            </span>
                            {isLoadedOnMaster && (
                              <span className="text-[11px] font-semibold text-emerald-400 shrink-0">
                                · On Master Deck
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400 truncate mt-0.5 font-mono tabular-nums">
                            <span className="font-sans text-neutral-300">{track.artist}</span>
                            {' · '}
                            <span className="font-sans">{track.source === 'youtube' ? 'YouTube' : 'Spotify'}</span>
                            {' · '}
                            <span>{formatDuration(track.durationSec)}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadTrackToMasterDeck(track)}
                          className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                          title="Cue directly onto Master Deck above"
                        >
                          <ArrowUpToLine className="w-3.5 h-3.5" />
                          <span>Load Next</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQueueSingleTrack(track)}
                          className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                          title="Add to end of Live Queue"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Queue</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clean Empty State */}
          {!isParsing && parsedTracks.length === 0 && !parseError && (
            <div className="py-10 px-4 text-center border border-dashed border-neutral-800 rounded-xl bg-neutral-950/60">
              <Youtube className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-neutral-200">
                Paste any public YouTube playlist or video link above
              </p>
              <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
                Supports public YouTube playlists and videos that allow in-app playback. Blocked or embed-restricted titles are automatically excluded.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REAL SING KING PRESETS */}
      {activeTab === 'presets' && (
        <div className="space-y-3">
          <p className="text-xs text-neutral-400">
            Load real public Sing King Karaoke YouTube playlists in one click:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {QUICK_PRESETS.map((preset) => (
              <div
                key={preset.url}
                className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-[11px] font-semibold text-rose-400">{preset.sourceLabel}</p>
                  <h4 className="font-bold text-sm text-white mt-1">{preset.title}</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">{preset.desc}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setInputUrl(preset.url);
                    handleParseUrl(preset.url, preset.platform);
                  }}
                  disabled={isParsing}
                  className="h-9 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Load Real Playlist</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
