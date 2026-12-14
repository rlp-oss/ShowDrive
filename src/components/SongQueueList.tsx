import React, { useState } from 'react';
import { SongRequest, SongStatus } from '../types';
import { Mic2, ThumbsUp, Play, CheckCircle2, Trash2, Music2, Zap, Search, User, Sliders, ChevronUp, ChevronDown, Plus, ArrowUpToLine } from 'lucide-react';
import { SmartAutoFillPanel } from './SmartAutoFillPanel';
import { socketClient } from '../services/socket';
import { KARAOKE_CATALOG, CatalogSong } from '../data/karaokeCatalog';

interface SongQueueListProps {
  currentSong: SongRequest | null;
  queue: SongRequest[];
  isHost?: boolean;
  currentPlayerId?: string;
  onUpvote?: (songId: string) => void;
  onUpdateStatus?: (songId: string, status: SongStatus) => void;
  onLoadToDeck?: (payload: { songId?: string; autoplay?: boolean }) => void;
  onReorderQueue?: (songId: string, direction: 'up' | 'down') => void;
  onRemoveSong?: (songId: string) => void;
  onOpenRequestModal?: () => void;
  onViewSingerProfile?: (singerId: string, singerName: string) => void;
  onSingerConfirmReady?: (songId: string) => void;
  onResumePausedSong?: (songId: string) => void;
  onSkipCallingSinger?: (songId: string) => void;
  onSubmitSong?: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
}

export const SongQueueList: React.FC<SongQueueListProps> = ({
  currentSong,
  queue,
  isHost = false,
  currentPlayerId = '',
  onUpvote,
  onUpdateStatus,
  onLoadToDeck,
  onReorderQueue,
  onRemoveSong,
  onOpenRequestModal,
  onViewSingerProfile,
  onSingerConfirmReady,
  onResumePausedSong,
  onSkipCallingSinger,
  onSubmitSong,
}) => {
  const [isAutoFillOpen, setIsAutoFillOpen] = useState(false);
  const isCalling = currentSong?.status === 'calling_singer';
  const callingSecondsLeft = currentSong?.readyDeadline
    ? Math.max(0, Math.ceil((currentSong.readyDeadline - Date.now()) / 1000))
    : 60;

  // ShowDrive Karaoke Workstation Quick Search & Key Shift State
  const [quickSingerName, setQuickSingerName] = useState('');
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState<CatalogSong | null>(null);
  const [quickKeyShift, setQuickKeyShift] = useState(0);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [quickFeedbackMsg, setQuickFeedbackMsg] = useState<string | null>(null);

  const catalogMatches = KARAOKE_CATALOG.filter(
    (s) =>
      s.title.toLowerCase().includes(quickSearchQuery.toLowerCase()) ||
      s.artist.toLowerCase().includes(quickSearchQuery.toLowerCase()) ||
      s.genre.toLowerCase().includes(quickSearchQuery.toLowerCase())
  );

  const handleQuickQueueSong = () => {
    if (!onSubmitSong) return;
    const singer = quickSingerName.trim() || 'Default Singer';
    let title = '';
    let artist = '';
    let genre = 'Pop';
    let era = '2000s';

    if (selectedSong) {
      title = selectedSong.title;
      artist = selectedSong.artist;
      genre = selectedSong.genre;
      era = selectedSong.era;
    } else if (quickSearchQuery.trim()) {
      const parts = quickSearchQuery.split(' - ');
      if (parts.length >= 2) {
        title = parts[0].trim();
        artist = parts[1].trim();
      } else {
        title = quickSearchQuery.trim();
        artist = 'Default Artist';
      }
    } else {
      return;
    }

    onSubmitSong({
      songTitle: title,
      artist: artist,
      genre: genre,
      era: era,
      singerName: singer,
      keyShift: quickKeyShift,
      notes: quickKeyShift !== 0 ? `Key Shift: ${quickKeyShift > 0 ? '+' : ''}${quickKeyShift}` : undefined,
    });

    setQuickFeedbackMsg(`Queued "${title}" for ${singer}!`);
    setTimeout(() => setQuickFeedbackMsg(null), 3000);
    setQuickSearchQuery('');
    setSelectedSong(null);
    setIsDropdownOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* SHOWDRIVE KARAOKE WORKSTATION CONTROLS (Zero-scroll, instant search, pitch shift, rotation queue) */}
      {isHost && onSubmitSong && (
        <div className="bg-gradient-to-r from-neutral-900 via-neutral-925 to-neutral-900 border-2 border-fuchsia-500/40 rounded-2xl p-3.5 shadow-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-lg bg-fuchsia-500/20 text-fuchsia-300 font-mono text-[10px] font-black uppercase tracking-wider border border-fuchsia-500/30">
                SHOWDRIVE KARAOKE WORKSTATION
              </span>
              <span className="text-xs font-bold text-white">Instant Rotation &amp; Key Controller</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <span className="bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 text-emerald-400 font-bold">
                ✓ Fair Rotation Engine Active
              </span>
              <button
                type="button"
                onClick={() => {
                  window.open(
                    `${window.location.origin}?view=stage&popout=true`,
                    'CrowdPilotStagePopout',
                    'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,resizable=yes'
                  );
                }}
                className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-semibold transition cursor-pointer flex items-center gap-1"
                title="Pop out lyrics to secondary TV / Projector with zero desktop clutter"
              >
                <span>📺 Launch TV / Big Screen</span>
              </button>
            </div>
          </div>

          {/* Quick Input Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            {/* Singer Name */}
            <div className="md:col-span-3 space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <User className="w-3 h-3 text-fuchsia-400" /> Singer Name
              </label>
              <input
                type="text"
                value={quickSingerName}
                onChange={(e) => setQuickSingerName(e.target.value)}
                placeholder="Default Singer"
                className="w-full bg-neutral-950 border border-neutral-700 focus:border-fuchsia-500 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>

            {/* Song Search / Selection */}
            <div className="md:col-span-4 space-y-1 relative">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <Search className="w-3 h-3 text-cyan-400" /> Search Karaoke Library
              </label>
              <input
                type="text"
                value={quickSearchQuery}
                onChange={(e) => {
                  setQuickSearchQuery(e.target.value);
                  setIsDropdownOpen(true);
                }}
                onFocus={() => setIsDropdownOpen(true)}
                placeholder="Type title or artist..."
                className="w-full bg-neutral-950 border border-neutral-700 focus:border-cyan-500 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none"
              />

              {/* Instant Search Results Dropdown */}
              {isDropdownOpen && quickSearchQuery.trim().length > 0 && (
                <div className="absolute left-0 top-full mt-1 w-full bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl z-50 max-h-56 overflow-y-auto p-1 divide-y divide-neutral-900">
                  {catalogMatches.length === 0 ? (
                    <div className="p-2 text-[11px] text-neutral-400 text-center">
                      No exact match • Can queue as custom track
                    </div>
                  ) : (
                    catalogMatches.slice(0, 8).map((song) => (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => {
                          setSelectedSong(song);
                          setQuickSearchQuery(`${song.title} - ${song.artist}`);
                          setIsDropdownOpen(false);
                        }}
                        className="w-full text-left p-2 rounded-lg hover:bg-neutral-800 transition flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-white">{song.title}</div>
                          <div className="text-[11px] text-neutral-400">{song.artist} • <span className="text-amber-400">{song.genre}</span></div>
                        </div>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-300 uppercase">
                          {song.format}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Key / Pitch Shift Controller (-2 to +2) */}
            <div className="md:col-span-3 space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center justify-between">
                <span className="flex items-center gap-1"><Sliders className="w-3 h-3 text-amber-400" /> Key / Pitch Shift</span>
                <span className="font-mono text-amber-300 font-bold">{quickKeyShift === 0 ? 'Original' : quickKeyShift > 0 ? `+${quickKeyShift} Semi` : `${quickKeyShift} Semi`}</span>
              </label>
              <div className="flex items-center gap-1">
                {[-2, -1, 0, 1, 2].map((shift) => (
                  <button
                    key={shift}
                    type="button"
                    onClick={() => setQuickKeyShift(shift)}
                    className={`flex-1 py-1 text-[11px] font-bold rounded-lg transition cursor-pointer border ${
                      quickKeyShift === shift
                        ? 'bg-amber-500 text-neutral-950 border-amber-400 shadow-sm'
                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:bg-neutral-800'
                    }`}
                  >
                    {shift > 0 ? `+${shift}` : shift}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Add Button */}
            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleQuickQueueSong}
                className="w-full py-1.5 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs shadow-lg shadow-fuchsia-950/50 flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Queue Song</span>
              </button>
            </div>
          </div>

          {/* Quick Patron History Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1 text-[11px]">
            <span className="text-neutral-500 text-[10px] font-bold uppercase shrink-0">Active Singers:</span>
            {Array.from(new Set(queue.map((q) => q.singerName).filter(Boolean))).length === 0 ? (
              <span className="text-neutral-500 italic text-[11px]">No singers queued yet</span>
            ) : (
              Array.from(new Set(queue.map((q) => q.singerName).filter(Boolean))).slice(0, 8).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setQuickSingerName(name)}
                  className="px-2 py-0.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white shrink-0 transition cursor-pointer"
                >
                  {name}
                </button>
              ))
            )}
            {quickFeedbackMsg && (
              <span className="text-emerald-400 font-bold ml-auto shrink-0 animate-fadeIn">
                ✓ {quickFeedbackMsg}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Header bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center text-pink-400">
            <Mic2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white font-display">Live Karaoke &amp; Song Queue</h2>
            <p className="text-xs text-neutral-400">Real-time crowd requests • Autopilot Singer Check-in</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isHost && (
            <button
              onClick={() => setIsAutoFillOpen(true)}
              className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-neutral-950 font-black text-xs shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title="AI Smart Auto-Fill: Predicts the next 3 tracks based on energy and crowd preferences"
            >
              <Zap className="w-3.5 h-3.5 fill-current" /> AI Auto-Fill
            </button>
          )}

          {onOpenRequestModal && (
            <button
              onClick={onOpenRequestModal}
              className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white text-xs font-semibold shadow-lg shadow-fuchsia-600/20 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <Music2 className="w-3.5 h-3.5" /> Request a Song
            </button>
          )}
        </div>
      </div>

      {/* AI Smart Auto-Fill Modal */}
      <SmartAutoFillPanel
        isOpen={isAutoFillOpen}
        onClose={() => setIsAutoFillOpen(false)}
        onApplyTracks={(tracks) => {
          socketClient.send({
            type: 'APPLY_SMART_AUTOFILL',
            payload: { tracks },
          });
        }}
        currentSongTitle={currentSong?.songTitle}
        queueCount={queue.length}
      />

      {/* NOW SINGING OR CALLING SINGER HERO CARD (Shown in Guest View; Host uses Master Deck at top) */}
      {!isHost && (currentSong ? (
        <div
          className={`relative overflow-hidden rounded-2xl border p-4 md:p-5 shadow-2xl transition ${
            isCalling
              ? 'bg-gradient-to-br from-amber-950/90 via-neutral-900 to-fuchsia-950/70 border-amber-500/60 shadow-amber-500/20 animate-pulse'
              : 'bg-gradient-to-br from-fuchsia-950/80 via-neutral-900 to-amber-950/50 border-fuchsia-500/40'
          }`}
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-fuchsia-500/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
            <div className="flex items-start gap-3.5">
              <div className="relative">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg text-white font-bold text-lg ${
                    isCalling
                      ? 'bg-gradient-to-tr from-amber-500 to-orange-600 shadow-amber-500/40'
                      : 'bg-gradient-to-tr from-fuchsia-600 to-amber-500 shadow-fuchsia-500/30'
                  }`}
                >
                  <Mic2 className="w-6 h-6 animate-pulse" />
                </div>
                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isCalling ? 'bg-amber-400' : 'bg-red-400'}`}></span>
                  <span className={`relative inline-flex rounded-full h-3 w-3 ${isCalling ? 'bg-amber-500' : 'bg-red-500'}`}></span>
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  {isCalling ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold tracking-wider uppercase text-amber-300 animate-bounce">
                      📢 CALLING SINGER • {callingSecondsLeft}s TO CONFIRM
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-[10px] font-bold tracking-wider uppercase text-red-400 animate-pulse">
                      ON STAGE NOW
                    </span>
                  )}
                  {currentSong.keyShift !== 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-[10px] text-neutral-300 border border-neutral-700">
                      Key: {currentSong.keyShift > 0 ? `+${currentSong.keyShift}` : currentSong.keyShift}
                    </span>
                  )}
                  {currentSong.era && (
                    <span className="px-2 py-0.5 rounded-md bg-neutral-800 text-[10px] text-amber-300 border border-amber-500/20">
                      {currentSong.era}
                    </span>
                  )}
                </div>

                <h3 className="text-lg md:text-xl font-extrabold text-white font-display tracking-tight">
                  {currentSong.songTitle}
                </h3>
                <p className="text-sm text-neutral-300 font-medium">by {currentSong.artist}</p>

                <div className="mt-2 flex items-center gap-2 text-xs text-fuchsia-300 flex-wrap">
                  {onViewSingerProfile ? (
                    <button
                      onClick={() => onViewSingerProfile(currentSong.singerId || 'guest', currentSong.singerName)}
                      className="font-semibold text-fuchsia-400 hover:text-fuchsia-300 underline cursor-pointer"
                    >
                      Singer: {currentSong.singerName} 🎖️
                    </button>
                  ) : (
                    <span className="font-semibold">Singer: {currentSong.singerName}</span>
                  )}
                  {currentSong.notes && (
                    <span className="text-neutral-400 italic text-[11px]">“{currentSong.notes}”</span>
                  )}
                  {isCalling && (
                    <span className="text-amber-400 font-medium text-[11px] bg-amber-950/60 px-2 py-0.5 rounded border border-amber-500/30">
                      Auto-pauses to bottom if no confirmation in {callingSecondsLeft}s
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Calling / Active Stage Controls */}
            <div className="flex items-center gap-2 self-end md:self-center shrink-0 flex-wrap">
              {isCalling ? (
                <>
                  {(isHost || currentSong.singerId === currentPlayerId) && onSingerConfirmReady && (
                    <button
                      onClick={() => onSingerConfirmReady(currentSong.id)}
                      className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-500/30 transition active:scale-95 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {currentSong.singerId === currentPlayerId ? "I'm Ready! (Start)" : "Confirm Singer Ready"}
                    </button>
                  )}
                  {onSkipCallingSinger && (
                    <button
                      onClick={() => onSkipCallingSinger(currentSong.id)}
                      className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-xs font-semibold border border-amber-500/30 transition cursor-pointer"
                      title="Move unconfirmed singer to bottom of queue"
                    >
                      Pause to Bottom
                    </button>
                  )}
                </>
              ) : (
                isHost && onUpdateStatus && (
                  <>
                    <button
                      onClick={() => onUpdateStatus(currentSong.id, 'completed')}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-emerald-600/30 transition cursor-pointer"
                      title="Mark performance finished & trigger applause"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Finish &amp; Cheer
                    </button>
                    <button
                      onClick={() => onUpdateStatus(currentSong.id, 'skipped')}
                      className="py-2 px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs border border-neutral-700 transition cursor-pointer"
                      title="Skip to next"
                    >
                      Skip
                    </button>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-neutral-900/60 border border-dashed border-neutral-800 text-center text-neutral-400">
          <Mic2 className="w-6 h-6 mx-auto mb-1 text-neutral-600" />
          <p className="text-xs">No active performer on stage right now • Background filler music playing.</p>
          {queue.length > 0 && (
            <p className="text-[11px] text-fuchsia-400 mt-1">Autopilot is queuing next performer!</p>
          )}
        </div>
      ))}

      {/* UPCOMING QUEUE LIST */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Up Next in Queue ({queue.length})
          </h4>
          <span className="text-[11px] text-neutral-500">Sorted by live votes &amp; active status</span>
        </div>

        {queue.length === 0 ? (
          <div className="py-8 text-center text-neutral-500">
            <Music2 className="w-8 h-8 mx-auto mb-2 opacity-40 text-fuchsia-400" />
            <p className="text-sm font-medium text-neutral-400">The song queue is empty!</p>
            <p className="text-xs text-neutral-600 mt-1">Be the first to request your favorite track.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {queue.map((song, index) => {
              const hasUpvoted = song.upvotedBy.includes(currentPlayerId);
              const isPaused = song.status === 'paused';
              const pausedMinutesRemaining = song.pauseExpiresAt
                ? Math.max(0, Math.ceil((song.pauseExpiresAt - Date.now()) / 60000))
                : 10;

              return (
                <div
                  key={song.id}
                  className={`group flex items-center justify-between gap-3 p-3 rounded-xl border transition ${
                    isPaused
                      ? 'bg-amber-950/30 border-amber-500/30'
                      : 'bg-neutral-950/70 border-neutral-800/80 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center font-mono font-bold text-sm text-neutral-500">
                      #{index + 1}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-white truncate">{song.songTitle}</span>
                        {isPaused ? (
                          <span className="text-[10px] px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full font-bold">
                            ⏸️ PAUSED (10m Expiry in {pausedMinutesRemaining}m)
                          </span>
                        ) : null}
                        {song.keyShift !== 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 bg-neutral-800 text-neutral-400 rounded">
                            {song.keyShift > 0 ? `+${song.keyShift}` : song.keyShift}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 truncate">
                        <span className="text-neutral-300">{song.artist}</span>
                        <span>•</span>
                        {onViewSingerProfile ? (
                          <button
                            onClick={() => onViewSingerProfile(song.singerId || 'guest', song.singerName)}
                            className="text-fuchsia-400 hover:text-fuchsia-300 underline cursor-pointer truncate"
                          >
                            Singer: {song.singerName}
                          </button>
                        ) : (
                          <span className="text-fuchsia-400 truncate">Singer: {song.singerName}</span>
                        )}
                        {song.genre && (
                          <>
                            <span>•</span>
                            <span className="text-neutral-500 text-[11px]">{song.genre}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions & Upvote */}
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Resume paused song */}
                    {isPaused && onResumePausedSong && (
                      <button
                        onClick={() => onResumePausedSong(song.id)}
                        className="py-1 px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        title="Resume request to top of queue"
                      >
                        <Play className="w-3 h-3 fill-current" /> Resume
                      </button>
                    )}

                    {/* Upvote Button */}
                    {!isPaused && onUpvote && (
                      <button
                        onClick={() => onUpvote(song.id)}
                        className={`py-1.5 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 ${
                          hasUpvoted
                            ? 'bg-fuchsia-500/20 border-fuchsia-500 text-fuchsia-300'
                            : 'bg-neutral-800/80 border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-700'
                        }`}
                        title="Upvote song to bump it up the queue"
                      >
                        <ThumbsUp className={`w-3.5 h-3.5 ${hasUpvoted ? 'fill-current text-fuchsia-400' : ''}`} />
                        <span>{song.upvotes}</span>
                      </button>
                    )}

                    {/* Host Controls (No duplicate Play buttons — Load Next cues into Master Deck) */}
                    {isHost && (
                      <div className="flex items-center gap-1">
                        {onReorderQueue && (
                          <>
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => onReorderQueue(song.id, 'up')}
                              className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white transition cursor-pointer"
                              title="Move up in queue"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === queue.length - 1}
                              onClick={() => onReorderQueue(song.id, 'down')}
                              className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white transition cursor-pointer"
                              title="Move down in queue"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onLoadToDeck
                              ? onLoadToDeck({ songId: song.id, autoplay: false })
                              : onUpdateStatus?.(song.id, 'paused')
                          }
                          className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                          title="Cue onto the Master Deck"
                        >
                          <ArrowUpToLine className="w-3.5 h-3.5" />
                          <span>Load Next</span>
                        </button>
                        {onRemoveSong && (
                          <button
                            type="button"
                            onClick={() => onRemoveSong(song.id)}
                            className="p-1.5 rounded-lg hover:bg-neutral-800 text-neutral-500 hover:text-red-400 transition cursor-pointer"
                            title="Remove from queue"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
