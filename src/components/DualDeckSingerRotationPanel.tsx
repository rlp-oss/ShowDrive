/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Mic2,
  Plus,
  UserPlus,
  Play,
  ChevronUp,
  ChevronDown,
  Trash2,
  CheckCircle2,
  Loader2,
  Music,
  Sparkles,
  Volume2,
  Search,
  Disc3,
} from 'lucide-react';
import { RoomState, SongRequest } from '../types';
import { NewSingerRegistrationModal } from './NewSingerRegistrationModal';

export type DualDeckWorkflowMode = 'dj' | 'karaoke' | 'both';

interface DualDeckSingerRotationPanelProps {
  roomState: RoomState;
  workflowMode: DualDeckWorkflowMode;
  deckASongId: string | null;
  deckBSongId: string | null;
  loadingSongId: string | null;
  onLoadSongToDeck: (deck: 'A' | 'B', song: SongRequest, autoplay?: boolean) => void;
  onFinishSongOnDeck: (deck: 'A' | 'B') => void;
  onSubmitSong?: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onReorderQueue?: (songId: string, direction: 'up' | 'down') => void;
  onRemoveSong?: (songId: string) => void;
  onSearchYouTubeKaraoke?: (query: string) => void;
}

export const DualDeckSingerRotationPanel: React.FC<DualDeckSingerRotationPanelProps> = ({
  roomState,
  workflowMode,
  deckASongId,
  deckBSongId,
  loadingSongId,
  onLoadSongToDeck,
  onFinishSongOnDeck,
  onSubmitSong,
  onReorderQueue,
  onRemoveSong,
  onSearchYouTubeKaraoke,
}) => {
  const [singerName, setSingerName] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [keyShift, setKeyShift] = useState<number>(0);
  const [queueSearch, setQueueSearch] = useState('');
  const [isNewSingerModalOpen, setIsNewSingerModalOpen] = useState(false);

  const pendingQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return roomState.songQueue
      .filter((s) => s.status === 'pending' || s.status === 'calling_singer' || s.status === 'paused')
      .filter((s) => {
        if (!q) return true;
        return (
          s.singerName.toLowerCase().includes(q) ||
          s.songTitle.toLowerCase().includes(q) ||
          (s.artist || '').toLowerCase().includes(q)
        );
      });
  }, [roomState.songQueue, queueSearch]);

  const activeSong = roomState.currentSong;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSinger = singerName.trim() || 'Guest Singer';
    const cleanTitle = songTitle.trim();
    if (!cleanTitle || !onSubmitSong) return;

    onSubmitSong({
      singerName: cleanSinger,
      songTitle: cleanTitle,
      artist: artistName.trim() || 'Karaoke Track',
      genre: 'Karaoke',
      keyShift,
      source: 'youtube',
    });

    setSongTitle('');
    setArtistName('');
    setKeyShift(0);
  };

  const handleLoadNextToA = () => {
    const next = pendingQueue[0];
    if (next) {
      onLoadSongToDeck('A', next, true);
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
      {/* LEFT: QUICK-ADD SINGER & STAGE CALLOUT */}
      <div className="lg:col-span-4 flex flex-col gap-1.5 min-h-0 overflow-y-auto pr-0.5">
        <form
          onSubmit={handleQuickAdd}
          className="rounded-lg bg-neutral-950 border border-neutral-800 p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1">
              <Mic2 className="w-3 h-3" />
              Quick Add Singer
            </span>
            <button
              type="button"
              onClick={() => setIsNewSingerModalOpen(true)}
              className="sd-brand-gold px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Register a new singer with QR pass & loyalty points"
            >
              <UserPlus className="w-3 h-3" />
              <span>+ New Singer</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={singerName}
              onChange={(e) => setSingerName(e.target.value)}
              placeholder="Singer Name..."
              className="px-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
            />
            <input
              type="text"
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder="Artist (optional)"
              className="px-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              placeholder="Song Title (auto-matches Karaoke lyrics)..."
              className="flex-1 min-w-0 px-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex items-center rounded-md bg-neutral-900 border border-neutral-800 px-1 py-0.5 text-[10px] font-mono shrink-0">
              <button
                type="button"
                onClick={() => setKeyShift((k) => Math.max(-6, k - 1))}
                className="px-1 text-neutral-400 hover:text-white cursor-pointer"
                title="Lower key by 1 semitone"
              >
                −
              </button>
              <span className="px-1 text-cyan-300 font-bold tabular-nums w-7 text-center">
                {keyShift > 0 ? `+${keyShift}` : keyShift}
              </span>
              <button
                type="button"
                onClick={() => setKeyShift((k) => Math.min(6, k + 1))}
                className="px-1 text-neutral-400 hover:text-white cursor-pointer"
                title="Raise key by 1 semitone"
              >
                +
              </button>
            </div>
            <button
              type="submit"
              disabled={!songTitle.trim() || !onSubmitSong}
              className="sd-brand-cyan-solid px-2.5 py-1 rounded-md text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>Cue</span>
            </button>
          </div>
        </form>

        {/* ACTIVE SINGER STATUS / QUICK STAGE ACTIONS */}
        <div className="rounded-lg bg-neutral-950 border border-cyan-500/30 p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
              On Stage Now
            </span>
            {activeSong && (
              <span className="text-[10px] font-mono font-bold text-cyan-300">
                Key {activeSong.keyShift > 0 ? `+${activeSong.keyShift}` : activeSong.keyShift}
              </span>
            )}
          </div>
          {activeSong ? (
            <>
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">{activeSong.singerName}</div>
                <div className="text-[11px] text-neutral-400 truncate">
                  {activeSong.songTitle} {activeSong.artist ? `· ${activeSong.artist}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onFinishSongOnDeck('A')}
                  className="sd-brand-gold-solid flex-1 py-1 px-2 rounded-md text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{workflowMode === 'both' ? 'Finish & Fade to Music' : 'Finish Song'}</span>
                </button>
                {pendingQueue[0] && (
                  <button
                    type="button"
                    onClick={handleLoadNextToA}
                    disabled={loadingSongId === pendingQueue[0].id}
                    className="sd-brand-cyan flex-1 py-1 px-2 rounded-md text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    <span>Next: {pendingQueue[0].singerName.slice(0, 10)}</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500">
                No singer active on Deck A.
              </span>
              {pendingQueue[0] && (
                <button
                  type="button"
                  onClick={handleLoadNextToA}
                  disabled={loadingSongId === pendingQueue[0].id}
                  className="sd-brand-cyan-solid px-2.5 py-1 rounded-md text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {loadingSongId === pendingQueue[0].id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Play className="w-3 h-3" />
                  )}
                  <span>Start #{1}: {pendingQueue[0].singerName.slice(0, 12)}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: LIVE SINGER ROTATION QUEUE (Scrolls internally) */}
      <div className="lg:col-span-8 flex flex-col min-h-0 overflow-hidden rounded-lg bg-neutral-950 border border-neutral-800 p-2 gap-1.5">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-cyan-400" />
              Singer Rotation ({pendingQueue.length})
            </span>
            <span className="text-[10px] text-neutral-500 hidden sm:inline">
              {workflowMode === 'karaoke'
                ? 'Load active singer on Deck A · Pre-cue next singer on Deck B'
                : 'Load singer on Deck A (Karaoke Stage) · Deck B runs Auto-DJ Music'}
            </span>
          </div>

          <div className="relative w-44 sm:w-56">
            <Search className="w-3 h-3 text-neutral-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder="Filter rotation..."
              className="w-full pl-6 pr-2 py-1 rounded-md bg-neutral-900 border border-neutral-800 text-[11px] text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
          {pendingQueue.length === 0 ? (
            <div className="h-full min-h-[84px] flex flex-col items-center justify-center text-center px-4 text-neutral-500 text-xs gap-1">
              <Sparkles className="w-4 h-4 text-cyan-400/70" />
              <span>
                Rotation queue is empty. Singers can scan the Stage TV QR code or add a singer on the left.
              </span>
            </div>
          ) : (
            pendingQueue.map((song, idx) => {
              const isOnA = deckASongId === song.id;
              const isOnB = deckBSongId === song.id;
              const isLoading = loadingSongId === song.id;

              return (
                <div
                  key={song.id}
                  className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition ${
                    isOnA
                      ? 'bg-cyan-950/35 border-cyan-500/45'
                      : isOnB
                        ? 'bg-amber-950/30 border-amber-400/45'
                        : 'bg-neutral-900/75 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-5 h-5 rounded bg-neutral-950 border border-neutral-800 text-[10px] font-mono font-black text-cyan-300 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-black text-white truncate">{song.singerName}</span>
                        <span className="text-[11px] text-neutral-300 truncate">— {song.songTitle}</span>
                        {song.artist && (
                          <span className="text-[10px] text-neutral-500 truncate hidden md:inline">
                            ({song.artist})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-neutral-500">
                        {song.keyShift !== 0 && (
                          <span className="font-mono text-cyan-300 font-bold">
                            Key {song.keyShift > 0 ? `+${song.keyShift}` : song.keyShift}
                          </span>
                        )}
                        {song.youtubeId && (
                          <span className="text-emerald-400 font-semibold">Karaoke Video Ready</span>
                        )}
                        {song.notes && <span className="truncate text-amber-300/80">Note: {song.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {onReorderQueue && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderQueue(song.id, 'up')}
                          className="p-1 rounded bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          title="Move up in rotation"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pendingQueue.length - 1}
                          onClick={() => onReorderQueue(song.id, 'down')}
                          className="p-1 rounded bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white disabled:opacity-25 cursor-pointer"
                          title="Move down in rotation"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </>
                    )}

                    {onSearchYouTubeKaraoke && !song.youtubeId && (
                      <button
                        type="button"
                        onClick={() => onSearchYouTubeKaraoke(`${song.songTitle} ${song.artist || ''} karaoke`)}
                        className="sd-brand-btn px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer hidden xl:inline-flex items-center gap-1"
                        title="Pick alternate Karaoke video on YouTube"
                      >
                        <Search className="w-2.5 h-2.5" />
                        <span>Pick YT</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => onLoadSongToDeck('A', song, true)}
                      className={`px-2 py-1 rounded text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                        isOnA ? 'sd-brand-cyan-solid' : 'sd-brand-cyan'
                      }`}
                      title="Load & start singer on Deck A (Karaoke Stage + Big Screen TV)"
                    >
                      {isLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>{isOnA ? 'Live A' : 'Load A'}</span>
                    </button>

                    {workflowMode === 'karaoke' && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => onLoadSongToDeck('B', song, false)}
                        className={`px-2 py-1 rounded text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                          isOnB ? 'sd-brand-gold-solid' : 'sd-brand-gold'
                        }`}
                        title="Pre-cue next singer on Deck B for instant zero-gap transition"
                      >
                        <Disc3 className="w-3 h-3" />
                        <span>{isOnB ? 'Cued B' : 'Cue B'}</span>
                      </button>
                    )}

                    {onRemoveSong && (
                      <button
                        type="button"
                        onClick={() => onRemoveSong(song.id)}
                        className="p-1 rounded bg-neutral-950 hover:bg-rose-950/70 border border-neutral-800 text-neutral-500 hover:text-rose-300 cursor-pointer"
                        title="Remove singer from rotation"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* NEW SINGER QR & POINTS REGISTRATION MODAL */}
      <NewSingerRegistrationModal
        isOpen={isNewSingerModalOpen}
        onClose={() => setIsNewSingerModalOpen(false)}
        roomCode={roomState.roomCode}
        initialSingerName={singerName}
        onSingerRegistered={(data) => {
          setSingerName(data.name);
        }}
      />
    </div>
  );
};
