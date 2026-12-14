import React, { useState, useMemo } from 'react';
import type { SingerSavedSong, SongRequest } from '../types';
import {
  Youtube,
  Link2,
  Plus,
  Search,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Music2,
  ListMusic,
  Mic2,
  ShieldCheck,
} from 'lucide-react';

interface SingerYouTubeSongbookProps {
  singerId: string;
  singerName: string;
  savedSongs: SingerSavedSong[];
  onSavedSongsChange: (songs: SingerSavedSong[]) => void;
  onRequestSong: (
    song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>
  ) => void;
  compact?: boolean;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const SingerYouTubeSongbook: React.FC<SingerYouTubeSongbookProps> = ({
  singerId,
  singerName,
  savedSongs,
  onSavedSongsChange,
  onRequestSong,
  compact = false,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>('all');
  const [defaultKeyShift, setDefaultKeyShift] = useState<number>(0);
  const [requestedIds, setRequestedIds] = useState<Record<string, boolean>>({});
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const playlists = useMemo(() => {
    const names = new Set<string>();
    savedSongs.forEach((s) => {
      if (s.playlistTitle) names.add(s.playlistTitle);
    });
    return Array.from(names);
  }, [savedSongs]);

  const filteredSongs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return savedSongs.filter((song) => {
      if (selectedPlaylist !== 'all' && song.playlistTitle !== selectedPlaylist) {
        return false;
      }
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        (song.playlistTitle || '').toLowerCase().includes(q)
      );
    });
  }, [savedSongs, searchTerm, selectedPlaylist]);

  const getAuthHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const token = localStorage.getItem('pulsebeat_token');
      if (token && token !== 'demo_guest_token') {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {}
    return headers;
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setImportMessage({ type: 'error', text: 'Paste a public YouTube playlist or video URL first.' });
      return;
    }

    setIsImporting(true);
    setImportMessage(null);

    try {
      const res = await fetch('/api/singer/my-songs/import-youtube', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          url: trimmed,
          singerId,
          singerName,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not import that YouTube link.');
      }

      if (Array.isArray(data.savedSongs)) {
        onSavedSongsChange(data.savedSongs);
      }

      const dupText =
        data.skippedDuplicates > 0 ? ` (${data.skippedDuplicates} already in your list)` : '';
      const filteredText =
        data.filteredOutCount > 0
          ? ` · ${data.filteredOutCount} non-music or restricted item${data.filteredOutCount === 1 ? '' : 's'} filtered out`
          : '';
      setImportMessage({
        type: 'success',
        text:
          data.addedCount > 0
            ? `Added ${data.addedCount} song${data.addedCount === 1 ? '' : 's'} from "${data.playlistTitle}"${dupText}${filteredText}.`
            : `All verified karaoke/music songs from "${data.playlistTitle}" are already in your list${filteredText}.`,
      });
      setUrlInput('');
      setSelectedPlaylist('all');
    } catch (err) {
      setImportMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to import playlist right now.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleRemoveSong = async (songId: string) => {
    const next = savedSongs.filter((s) => s.id !== songId);
    onSavedSongsChange(next);
    try {
      await fetch(`/api/singer/my-songs/${encodeURIComponent(songId)}?singerId=${encodeURIComponent(singerId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        body: JSON.stringify({ singerId }),
      });
    } catch {}
  };

  const handleClearAll = async () => {
    onSavedSongsChange([]);
    setConfirmClearAll(false);
    setSelectedPlaylist('all');
    try {
      await fetch(`/api/singer/my-songs/all?singerId=${encodeURIComponent(singerId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        body: JSON.stringify({ singerId }),
      });
    } catch {}
  };

  const handleQueueSong = (song: SingerSavedSong) => {
    const keyShift = typeof song.keyShift === 'number' && song.keyShift !== 0 ? song.keyShift : defaultKeyShift;
    onRequestSong({
      songTitle: song.title,
      artist: song.artist,
      genre: 'YouTube Karaoke',
      era: 'YouTube',
      singerName: singerName.trim() || 'Singer',
      singerId,
      keyShift,
      youtubeId: song.youtubeId,
      streamUrl: song.streamUrl,
      thumbnailUrl: song.thumbnailUrl,
      durationSec: song.durationSec,
      source: 'youtube',
      notes: song.playlistTitle ? `From Singer Playlist: ${song.playlistTitle}` : 'From Singer YouTube List',
    });

    setRequestedIds((prev) => ({ ...prev, [song.id]: true }));
    setTimeout(() => {
      setRequestedIds((prev) => {
        const copy = { ...prev };
        delete copy[song.id];
        return copy;
      });
    }, 2200);
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
            <Youtube className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5 flex-wrap">
              <span>My YouTube Song List</span>
              <span className="px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-300 text-[10px] font-mono font-bold">
                {savedSongs.length} {savedSongs.length === 1 ? 'song' : 'songs'}
              </span>
            </h3>
            <p className="text-[11px] text-neutral-400 leading-snug">
              Paste your public YouTube karaoke playlist or video URL to populate your personal songbook and request tracks in one tap.
            </p>
          </div>
        </div>
      </div>

      {/* URL Upload / Import Form */}
      <form onSubmit={handleImportUrl} className="space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Link2 className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste YouTube playlist or video URL (https://youtube.com/playlist?list=...)"
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-red-500 rounded-2xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-neutral-500 outline-none transition"
            />
          </div>
          <button
            type="submit"
            disabled={isImporting || !urlInput.trim()}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-red-600 to-fuchsia-600 hover:from-red-500 hover:to-fuchsia-500 disabled:opacity-45 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 shadow-md shadow-red-600/20"
          >
            {isImporting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Importing...</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Import Playlist</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[10px] text-neutral-500">
          Supports public or unlisted YouTube playlists (<span className="font-mono text-neutral-400">youtube.com/playlist?list=...</span>), YouTube Music playlists, and single karaoke links (<span className="font-mono text-neutral-400">youtu.be/...</span>).
        </p>
        <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90 bg-emerald-950/30 border border-emerald-500/25 rounded-xl px-2.5 py-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>
            <strong>Music &amp; Karaoke Videos Only:</strong> Family-safe verification is enforced automatically. Pornography, explicit adult content, age-restricted clips, and non-music videos are strictly blocked.
          </span>
        </div>
      </form>

      {/* Status Notice */}
      {importMessage && (
        <div
          className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
            importMessage.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          {importMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
          )}
          <span>{importMessage.text}</span>
        </div>
      )}

      {/* Saved Songbook Controls & List */}
      {savedSongs.length > 0 ? (
        <div className="space-y-3 pt-1">
          {/* Search + Key Shift */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="relative sm:col-span-7">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search your saved songs..."
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-neutral-500 outline-none"
              />
            </div>

            <div className="sm:col-span-5 flex items-center justify-between gap-1.5 bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5">
              <span className="text-[10px] font-bold text-neutral-400 whitespace-nowrap">Key:</span>
              <div className="flex items-center gap-0.5">
                {[-2, -1, 0, 1, 2].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setDefaultKeyShift(step)}
                    className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold transition cursor-pointer ${
                      defaultKeyShift === step
                        ? 'bg-fuchsia-600 text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {step > 0 ? `+${step}` : step}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Playlist Filter Chips (if multiple imported playlists) */}
          {playlists.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedPlaylist('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition cursor-pointer ${
                  selectedPlaylist === 'all'
                    ? 'bg-fuchsia-600 text-white'
                    : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                All ({savedSongs.length})
              </button>
              {playlists.map((pl) => (
                <button
                  key={pl}
                  type="button"
                  onClick={() => setSelectedPlaylist(pl)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition cursor-pointer max-w-[180px] truncate ${
                    selectedPlaylist === pl
                      ? 'bg-fuchsia-600 text-white'
                      : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  {pl}
                </button>
              ))}
            </div>
          )}

          {/* Song List */}
          <div className={`${compact ? 'max-h-60' : 'max-h-[420px]'} overflow-y-auto space-y-2 pr-0.5`}>
            {filteredSongs.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No songs in your list match &ldquo;{searchTerm}&rdquo;.
              </div>
            ) : (
              filteredSongs.map((song) => {
                const isQueued = Boolean(requestedIds[song.id]);
                const dur = formatDuration(song.durationSec);
                return (
                  <div
                    key={song.id}
                    className="p-2.5 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 flex items-center gap-2.5 transition"
                  >
                    {song.thumbnailUrl ? (
                      <img
                        src={song.thumbnailUrl}
                        alt={song.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-9 rounded-lg object-cover border border-neutral-800 shrink-0 bg-neutral-900"
                      />
                    ) : (
                      <div className="w-12 h-9 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500 shrink-0">
                        <Music2 className="w-4 h-4" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-white truncate">{song.title}</p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {song.artist}
                        {dur ? ` · ${dur}` : ''}
                      </p>
                      {song.playlistTitle && (
                        <p className="text-[10px] text-neutral-500 truncate flex items-center gap-1">
                          <ListMusic className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{song.playlistTitle}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQueueSong(song)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer active:scale-95 ${
                          isQueued
                            ? 'bg-emerald-600 text-white'
                            : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                        }`}
                      >
                        {isQueued ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Queued!</span>
                          </>
                        ) : (
                          <>
                            <Mic2 className="w-3.5 h-3.5" />
                            <span>Sing</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveSong(song.id)}
                        title="Remove from my song list"
                        aria-label={`Remove ${song.title}`}
                        className="p-1.5 rounded-xl bg-neutral-900 hover:bg-rose-950/60 border border-neutral-800 hover:border-rose-700/50 text-neutral-500 hover:text-rose-300 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Clear List Footer */}
          <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-500">
            <span>Tap &ldquo;Sing&rdquo; to send the exact YouTube track to the Host Deck queue.</span>
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-neutral-400 hover:text-rose-300 font-semibold cursor-pointer whitespace-nowrap ml-2"
              >
                Clear List
              </button>
            ) : (
              <div className="flex items-center gap-2 ml-2">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer whitespace-nowrap"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-neutral-950/80 border border-dashed border-neutral-800 text-center space-y-1.5">
          <ListMusic className="w-6 h-6 mx-auto text-neutral-600" />
          <p className="text-xs font-bold text-neutral-300">Your personal song list is empty</p>
          <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
            Copy any public YouTube karaoke playlist link from the YouTube app and paste it above to load all your go-to songs in seconds.
          </p>
        </div>
      )}
    </div>
  );
};
