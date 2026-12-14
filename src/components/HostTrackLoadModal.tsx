import React, { useState, useEffect, useMemo } from 'react';
import { Playlist, RoomState, SongRequest, User } from '../types';
import { safeFetchJson } from '../utils/apiHelper';
import {
  X,
  Mic2,
  UserPlus,
  ListMusic,
  Plus,
  Check,
  Play,
  Disc,
  Music,
  Sliders,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export interface PendingLibraryTrackLoad {
  trackId?: string;
  song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
  librarySource?: string;
  defaultAction?: 'queue' | 'deck' | 'dj_deck_a' | 'dj_deck_b';
  formatLabel?: string;
  bpm?: number;
  musicalKey?: string;
  onLoadDjDeck?: () => void;
  djDeckLabel?: string;
}

interface HostTrackLoadModalProps {
  pendingLoad: PendingLibraryTrackLoad | null;
  roomState: RoomState;
  currentUser: User | null;
  onClose: () => void;
  onAddToCue: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onLoadToDeck: (payload: {
    song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => void;
}

const REGISTERED_SINGERS_KEY = 'SHOWDRIVE_REGISTERED_SINGERS';

function loadSavedRosterNames(): string[] {
  try {
    const raw = localStorage.getItem(REGISTERED_SINGERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item: any) => (typeof item === 'string' ? item : item?.name || item?.username))
      .filter((n: any): n is string => typeof n === 'string' && n.trim().length > 0);
  } catch {
    return [];
  }
}

function saveNewSingerToRoster(name: string): void {
  const clean = name.trim();
  if (!clean) return;
  try {
    const raw = localStorage.getItem(REGISTERED_SINGERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    const exists = list.some(
      (item: any) =>
        (typeof item === 'string' ? item : item?.name || '').toLowerCase() === clean.toLowerCase()
    );
    if (!exists) {
      list.unshift({
        id: `singer_${Date.now()}`,
        name: clean,
        createdAt: Date.now(),
        points: 0,
      });
      localStorage.setItem(REGISTERED_SINGERS_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore storage errors
  }
}

export const HostTrackLoadModal: React.FC<HostTrackLoadModalProps> = ({
  pendingLoad,
  roomState,
  currentUser,
  onClose,
  onAddToCue,
  onLoadToDeck,
}) => {
  const [selectedSinger, setSelectedSinger] = useState('');
  const [newSingerInput, setNewSingerInput] = useState('');
  const [localAddedSingers, setLocalAddedSingers] = useState<string[]>([]);
  const [keyShift, setKeyShift] = useState(0);
  const [cueNotes, setCueNotes] = useState('');

  // Playlist state
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('');
  const [addedPlaylistIds, setAddedPlaylistIds] = useState<string[]>([]);
  const [playlistBusy, setPlaylistBusy] = useState(false);
  const [playlistFeedback, setPlaylistFeedback] = useState<string | null>(null);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  // Inline create new playlist
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  // Build deduplicated singer roster from active room queue, profiles, venue, and saved local roster
  const singerRoster = useMemo(() => {
    const names = new Map<string, string>();
    const addName = (raw?: string | null) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (lower === 'dj vault selection' || lower === 'host queue' || lower === 'karaoke host') return;
      if (!names.has(lower)) names.set(lower, clean);
    };

    localAddedSingers.forEach(addName);
    if (roomState.currentSong?.singerName) addName(roomState.currentSong.singerName);
    (roomState.songQueue || []).forEach((s) => addName(s.singerName));
    Object.values(roomState.singerProfiles || {}).forEach((p) => addName(p.username));
    loadSavedRosterNames().forEach(addName);

    const hostLabel = currentUser?.username ? `${currentUser.username} (Host)` : 'DJ / Host';
    addName(hostLabel);

    return Array.from(names.values());
  }, [roomState, currentUser, localAddedSingers]);

  // Reset modal fields and fetch live playlists whenever a new library track is opened
  useEffect(() => {
    if (!pendingLoad) return;

    const incomingSinger = (pendingLoad.song.singerName || '').trim();
    const isGeneric =
      !incomingSinger ||
      ['dj vault selection', 'host queue', 'karaoke host', 'guest singer', 'stream host'].includes(
        incomingSinger.toLowerCase()
      );

    if (!isGeneric) {
      setSelectedSinger(incomingSinger);
    } else if (singerRoster.length > 0) {
      setSelectedSinger(singerRoster[0]);
    } else {
      setSelectedSinger(currentUser?.username || 'DJ / Host');
    }

    setNewSingerInput('');
    setKeyShift(pendingLoad.song.keyShift || 0);
    setCueNotes(pendingLoad.song.notes || '');
    setSelectedPlaylistId('');
    setAddedPlaylistIds([]);
    setPlaylistFeedback(null);
    setPlaylistError(null);
    setIsCreatingPlaylist(false);
    setNewPlaylistName('');

    let cancelled = false;
    setPlaylistsLoading(true);
    safeFetchJson<{ playlists?: Playlist[] }>('/api/playlists', undefined, { playlists: [] })
      .then((res) => {
        if (!cancelled) {
          const list = res.data?.playlists;
          setPlaylists(Array.isArray(list) ? list : []);
        }
      })
      .finally(() => {
        if (!cancelled) setPlaylistsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingLoad]);

  // Escape key closes modal
  useEffect(() => {
    if (!pendingLoad) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingLoad, onClose]);

  if (!pendingLoad) return null;

  const effectiveSingerName = newSingerInput.trim() || selectedSinger.trim() || currentUser?.username || 'DJ / Host';

  const handleAddNewSinger = () => {
    const clean = newSingerInput.trim();
    if (!clean) return;
    saveNewSingerToRoster(clean);
    setLocalAddedSingers((prev) => (prev.includes(clean) ? prev : [clean, ...prev]));
    setSelectedSinger(clean);
    setNewSingerInput('');
  };

  const addTrackToPlaylistById = async (playlistId: string): Promise<boolean> => {
    if (!playlistId) return false;
    setPlaylistBusy(true);
    setPlaylistError(null);
    try {
      const res = await fetch('/api/playlists/add-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playlistId,
          trackId: pendingLoad.trackId,
          track: {
            title: pendingLoad.song.songTitle,
            artist: pendingLoad.song.artist || 'Unknown Artist',
            genre: pendingLoad.song.genre || 'Karaoke',
            era: pendingLoad.song.era || '2000s',
            durationSec: pendingLoad.song.durationSec || 210,
            streamUrl: pendingLoad.song.streamUrl,
            source: pendingLoad.song.source || 'local',
            bpm: pendingLoad.bpm,
            key: pendingLoad.musicalKey,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not add track to playlist.');
      }

      const updatedPl = data.playlist as Playlist;
      setPlaylists((prev) => prev.map((p) => (p.id === updatedPl.id ? updatedPl : p)));
      setAddedPlaylistIds((prev) => (prev.includes(playlistId) ? prev : [...prev, playlistId]));
      setPlaylistFeedback(
        data.alreadyInPlaylist
          ? `"${pendingLoad.song.songTitle}" is already in "${updatedPl.name}".`
          : `Added to "${updatedPl.name}" (${updatedPl.trackIds.length} tracks).`
      );
      return true;
    } catch (err: unknown) {
      setPlaylistError(err instanceof Error ? err.message : 'Failed to add track to playlist.');
      return false;
    } finally {
      setPlaylistBusy(false);
    }
  };

  const handleCreateNewPlaylist = async () => {
    const clean = newPlaylistName.trim();
    if (!clean) return;
    setPlaylistBusy(true);
    setPlaylistError(null);
    try {
      const res = await fetch('/api/playlists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: clean,
          description: `Created from ${pendingLoad.librarySource || 'Host Library'}`,
          trackIds: [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.playlist) {
        throw new Error(data.error || 'Could not create playlist.');
      }
      const created = data.playlist as Playlist;
      setPlaylists((prev) => [created, ...prev]);
      setSelectedPlaylistId(created.id);
      setIsCreatingPlaylist(false);
      setNewPlaylistName('');
      // Immediately add the track into the brand-new playlist
      await addTrackToPlaylistById(created.id);
    } catch (err: unknown) {
      setPlaylistError(err instanceof Error ? err.message : 'Failed to create playlist.');
      setPlaylistBusy(false);
    }
  };

  const buildFinalSongPayload = (): Omit<
    SongRequest,
    'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'
  > => {
    if (newSingerInput.trim()) {
      saveNewSingerToRoster(newSingerInput.trim());
    }
    return {
      ...pendingLoad.song,
      singerName: effectiveSingerName,
      keyShift,
      notes: cueNotes.trim() || pendingLoad.song.notes,
    };
  };

  const maybeCommitSelectedPlaylist = async () => {
    if (selectedPlaylistId && !addedPlaylistIds.includes(selectedPlaylistId)) {
      await addTrackToPlaylistById(selectedPlaylistId);
    }
  };

  const handleConfirmAddToCue = async () => {
    await maybeCommitSelectedPlaylist();
    onAddToCue(buildFinalSongPayload());
    onClose();
  };

  const handleConfirmLoadNowOnDeck = async () => {
    await maybeCommitSelectedPlaylist();
    if (pendingLoad.onLoadDjDeck) {
      pendingLoad.onLoadDjDeck();
      onClose();
      return;
    }
    onLoadToDeck({
      song: buildFinalSongPayload(),
      autoplay: false,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-5 my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-fuchsia-600 to-cyan-500 flex items-center justify-center text-white shrink-0 shadow-lg shadow-fuchsia-900/30">
              <Mic2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white tracking-tight">Load Track to Cue</h3>
                {pendingLoad.librarySource && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-800 text-cyan-300 border border-neutral-700">
                    {pendingLoad.librarySource}
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400">
                Assign a singer, optionally add to a playlist, then add to the live cue.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Track Preview */}
        <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-bold text-sm text-white truncate">{pendingLoad.song.songTitle}</div>
            <div className="text-xs text-neutral-400 truncate flex items-center gap-1.5 mt-0.5">
              <Music className="w-3 h-3 text-fuchsia-400 shrink-0" />
              <span className="text-neutral-200 font-medium truncate">
                {pendingLoad.song.artist || 'Unknown Artist'}
              </span>
              {pendingLoad.song.genre && (
                <>
                  <span>•</span>
                  <span className="truncate">{pendingLoad.song.genre}</span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {pendingLoad.formatLabel && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold uppercase">
                {pendingLoad.formatLabel}
              </span>
            )}
            {pendingLoad.bpm && (
              <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-neutral-300 text-[10px] font-mono">
                {pendingLoad.bpm} BPM
              </span>
            )}
            {pendingLoad.musicalKey && (
              <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-cyan-300 text-[10px] font-mono">
                {pendingLoad.musicalKey}
              </span>
            )}
          </div>
        </div>

        {/* STEP 1: SINGER CUE — CHOOSE OR ADD NEW SINGER */}
        <div className="space-y-3 p-4 rounded-2xl bg-neutral-950/70 border border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-white flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>1. Add to Singer Cue — Choose or Add New Singer</span>
            </label>
            <span className="text-[11px] font-semibold text-fuchsia-300 truncate max-w-[160px]">
              Singer: {effectiveSingerName}
            </span>
          </div>

          {/* Existing Singer Dropdown */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-7">
              <select
                value={selectedSinger}
                onChange={(e) => {
                  setSelectedSinger(e.target.value);
                  setNewSingerInput('');
                }}
                className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              >
                {singerRoster.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* Key Shift */}
            <div className="sm:col-span-5 flex items-center justify-between bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-neutral-400 flex items-center gap-1">
                <Sliders className="w-3 h-3 text-cyan-400" /> Key
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setKeyShift((k) => Math.max(-6, k - 1))}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="text-xs font-mono font-bold text-cyan-300 w-7 text-center">
                  {keyShift > 0 ? `+${keyShift}` : keyShift}
                </span>
                <button
                  type="button"
                  onClick={() => setKeyShift((k) => Math.min(6, k + 1))}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Quick-Pick Recent Singers */}
          {singerRoster.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {singerRoster.slice(0, 6).map((name) => {
                const isActive = !newSingerInput.trim() && selectedSinger === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setSelectedSinger(name);
                      setNewSingerInput('');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      isActive
                        ? 'bg-fuchsia-600/25 border-fuchsia-500 text-fuchsia-200'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Add New Singer Input */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newSingerInput}
              onChange={(e) => setNewSingerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddNewSinger();
                }
              }}
              placeholder="Or type a new singer name..."
              className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-fuchsia-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
            />
            <button
              type="button"
              disabled={!newSingerInput.trim()}
              onClick={handleAddNewSinger}
              className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-fuchsia-600 text-white text-xs font-bold border border-neutral-700 hover:border-fuchsia-500 flex items-center gap-1 transition cursor-pointer disabled:opacity-40 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Singer</span>
            </button>
          </div>
        </div>

        {/* STEP 2: ADD TO EXISTING PLAYLIST (OPTIONAL) */}
        <div className="space-y-2.5 p-4 rounded-2xl bg-neutral-950/70 border border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-white flex items-center gap-1.5">
              <ListMusic className="w-3.5 h-3.5 text-cyan-400" />
              <span>2. Add to Existing Playlist</span>
              <span className="text-[10px] font-normal text-neutral-500">(optional)</span>
            </label>
            <button
              type="button"
              onClick={() => setIsCreatingPlaylist((v) => !v)}
              className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>{isCreatingPlaylist ? 'Cancel New' : '+ New Playlist'}</span>
            </button>
          </div>

          {isCreatingPlaylist ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleCreateNewPlaylist();
                  }
                }}
                placeholder="New playlist name (e.g. Friday Peak Karaoke)"
                className="flex-1 bg-neutral-900 border border-neutral-700 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
              />
              <button
                type="button"
                disabled={playlistBusy || !newPlaylistName.trim()}
                onClick={() => void handleCreateNewPlaylist()}
                className="py-2 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                {playlistBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Create &amp; Add</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <select
                value={selectedPlaylistId}
                onChange={(e) => {
                  setSelectedPlaylistId(e.target.value);
                  setPlaylistError(null);
                }}
                disabled={playlistsLoading}
                className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 disabled:opacity-60"
              >
                <option value="">
                  {playlistsLoading
                    ? 'Loading playlists...'
                    : playlists.length === 0
                    ? 'No playlists yet — click + New Playlist'
                    : 'Choose an existing playlist...'}
                </option>
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name} ({pl.trackIds.length} track{pl.trackIds.length === 1 ? '' : 's'})
                    {addedPlaylistIds.includes(pl.id) ? ' ✓' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!selectedPlaylistId || playlistBusy}
                onClick={() => void addTrackToPlaylistById(selectedPlaylistId)}
                className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-cyan-600 text-white text-xs font-bold border border-neutral-700 hover:border-cyan-500 flex items-center gap-1 transition cursor-pointer disabled:opacity-40 shrink-0"
              >
                {playlistBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : addedPlaylistIds.includes(selectedPlaylistId) ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{addedPlaylistIds.includes(selectedPlaylistId) ? 'Added' : 'Add to Playlist'}</span>
              </button>
            </div>
          )}

          {playlistFeedback && (
            <div className="text-[11px] text-emerald-300 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{playlistFeedback}</span>
            </div>
          )}

          {playlistError && (
            <div className="text-[11px] text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>{playlistError}</span>
            </div>
          )}
        </div>

        {/* Optional Note */}
        <div>
          <input
            type="text"
            value={cueNotes}
            onChange={(e) => setCueNotes(e.target.value)}
            placeholder="Optional host note (e.g. Duet, Birthday shoutout, Acoustic intro)..."
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-neutral-200 placeholder-neutral-500 outline-none"
          />
        </div>

        {/* STEP 3: ACTION FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold transition cursor-pointer"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={playlistBusy}
              onClick={() => void handleConfirmLoadNowOnDeck()}
              className="py-2.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-cyan-500/40 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {pendingLoad.onLoadDjDeck ? (
                <>
                  <Disc className="w-3.5 h-3.5" />
                  <span>{pendingLoad.djDeckLabel || 'Load to DJ Deck'}</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Load Next on Deck</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={playlistBusy}
              onClick={() => void handleConfirmAddToCue()}
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-cyan-600 hover:brightness-110 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-fuchsia-950/40 transition cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Cue</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
