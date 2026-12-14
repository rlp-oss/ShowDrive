import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RoomState,
  SongRequest,
  SongStatus,
  User,
} from '../types';
import { CatalogSong, KARAOKE_CATALOG } from '../data/karaokeCatalog';
import {
  Mic2,
  Tv,
  Play,
  Pause,
  SkipForward,
  Volume2,
  VolumeX,
  ExternalLink,
  Flame,
  CheckCircle2,
  Plus,
  Trash2,
  Search,
  Music2,
  Video,
  Disc3,
  Sliders,
  X,
  User as UserIcon,
  Layers,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { soundEngine } from '../utils/audio';

export interface JustKaraokeOperationsScreenProps {
  roomState: RoomState;
  currentUser: User | null;
  onUpdateSongStatus: (songId: string, status: SongStatus) => void;
  onRemoveSong: (songId: string) => void;
  onUpvoteSong: (songId: string) => void;
  onSubmitSong: (song: {
    singerName: string;
    songTitle: string;
    artist?: string;
    genre?: string;
    era?: string;
    lyricsHook?: string;
    keyShift?: number;
    notes?: string;
  }) => void;
  onSetMicTalkover?: (active: boolean) => void;
  onSetMode: (mode: any) => void;
  onSwitchTab?: (tabId: string) => void;
  activeHostPreset?: string;
  onSelectRackPreset?: (preset: any) => void;
}

export const JustKaraokeOperationsScreen: React.FC<JustKaraokeOperationsScreenProps> = ({
  roomState,
  currentUser,
  onUpdateSongStatus,
  onRemoveSong,
  onUpvoteSong,
  onSubmitSong,
  onSetMicTalkover,
  onSetMode,
  onSwitchTab,
  activeHostPreset = 'karaoke',
  onSelectRackPreset,
}) => {
  const { currentSong, songQueue, roomCode, triviaState } = roomState;

  // Deck Audio & Fader State
  const [keyShift, setKeyShift] = useState<number>(currentSong?.keyShift || 0);
  const [isMicTalkoverActive, setIsMicTalkoverActive] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(currentSong?.status === 'playing');
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);

  // Search Bar & Filter State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'karaoke' | 'music' | 'video'>('all');
  const [selectedSingerForQueue, setSelectedSingerForQueue] = useState<string>('');
  const [selectedKeyShiftForQueue, setSelectedKeyShiftForQueue] = useState<number>(0);
  const [searchActionFeedback, setSearchActionFeedback] = useState<string | null>(null);

  // Quick Direct Add State
  const [quickSingerInput, setQuickSingerInput] = useState<string>('');
  const [quickSongInput, setQuickSongInput] = useState<string>('');

  // Sync isPlaying with currentSong
  useEffect(() => {
    setIsPlaying(currentSong?.status === 'playing');
    if (currentSong?.keyShift !== undefined) {
      setKeyShift(currentSong.keyShift);
    }
  }, [currentSong?.id, currentSong?.status, currentSong?.keyShift]);

  // Track playback timer
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTimeSec((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlaying]);

  const handleKeyShift = (delta: number) => {
    const nextKey = Math.max(-6, Math.min(6, keyShift + delta));
    setKeyShift(nextKey);
    soundEngine.play('ding');
  };

  const handleToggleMicTalkover = () => {
    const next = !isMicTalkoverActive;
    setIsMicTalkoverActive(next);
    if (onSetMicTalkover) {
      onSetMicTalkover(next);
    }
    soundEngine.play('scratch');
  };

  const handlePlayPause = () => {
    if (!currentSong) {
      handleNextSinger();
      return;
    }

    if (currentSong.status === 'playing') {
      onUpdateSongStatus(currentSong.id, 'paused');
      setIsPlaying(false);
    } else {
      onUpdateSongStatus(currentSong.id, 'playing');
      setIsPlaying(true);
    }
  };

  const handleStopCurrentSong = () => {
    if (currentSong) {
      onUpdateSongStatus(currentSong.id, 'completed');
      setCurrentTimeSec(0);
      setIsPlaying(false);
      soundEngine.play('cheer');
    }
  };

  const handleNextSinger = () => {
    const nextPending = songQueue.find((s) => s.status === 'pending');
    if (nextPending) {
      if (currentSong) {
        onUpdateSongStatus(currentSong.id, 'completed');
      }
      onUpdateSongStatus(nextPending.id, 'calling_singer');
      setCurrentTimeSec(0);
      soundEngine.play('ding');
    }
  };

  const handleDirectAddSinger = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSingerInput.trim() || !quickSongInput.trim()) return;

    onSubmitSong({
      singerName: quickSingerInput.trim(),
      songTitle: quickSongInput.trim(),
      genre: 'Karaoke Request',
      era: '2000s',
      notes: 'Host Cue Addition',
    });

    setQuickSingerInput('');
    setQuickSongInput('');
    soundEngine.play('ding');
  };

  const handlePopoutStage = () => {
    window.open(
      `${window.location.origin}?view=stage&popout=true`,
      'CrowdPilotStagePopout',
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,resizable=yes'
    );
  };

  // Search Results Filtering for Karaoke, Music, and Videos
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return KARAOKE_CATALOG.filter((item) => {
      // Category filter
      if (mediaFilter !== 'all' && item.trackType !== mediaFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, mediaFilter]);

  const handleQueueTrack = (track: CatalogSong, playNow = false) => {
    const singer = selectedSingerForQueue.trim() || 'Karaoke Performer';
    onSubmitSong({
      singerName: singer,
      songTitle: track.title,
      artist: track.artist,
      genre: track.genre,
      era: track.era,
      lyricsHook: track.lyricsHook,
      keyShift: selectedKeyShiftForQueue,
      notes: `Type: ${track.trackType.toUpperCase()} | Format: ${track.format.toUpperCase()}`,
    });

    soundEngine.play('ding');
    setSearchActionFeedback(`Queued "${track.title}" for ${singer}!`);
    setTimeout(() => setSearchActionFeedback(null), 3000);
  };

  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full flex flex-col space-y-2.5 max-h-[calc(100vh-5rem)]">
      {/* ========================================================================= */}
      {/* 5. PRESETS & QUICK PAGE JUMP DROP-DOWN MENU + STATUS STRIP */}
      {/* ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-1.5 shadow-md">
        <div className="flex items-center gap-2">
          <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Preset / Go to Page:</span>
          </label>
          <select
            value="karaoke"
            onChange={(e) => {
              const val = e.target.value;
              if (onSwitchTab) onSwitchTab(val);
            }}
            className="bg-neutral-950 border border-neutral-700 text-white font-extrabold text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-cyan-400 cursor-pointer shadow-inner"
          >
            <option value="karaoke">🎤 ShowDrive Karaoke Workstation (Current)</option>
            <option value="music_bingo">🎰 Singer Bingo Jackpot</option>
            <option value="dj_mixer">🎚️ DJ Dual-Deck Mixer</option>
            <option value="media">📁 Media Vault (Local &amp; Cloud Libraries)</option>
            <option value="speed_trap">⚡ Speed Trap Song Trivia</option>
            <option value="balloons">🎈 12 Virtual Balloons</option>
            <option value="trivia">🎯 Crowd Trivia Show</option>
            <option value="wheel">🎡 Fortune Prize Wheel</option>
            <option value="competition">🏆 Vocal Showcase Contest</option>
            <option value="streaming">📻 Streaming Playlist Hub</option>
            <option value="custom_fx">🥁 Sound FX Soundboard</option>
            <option value="webcam">📹 Host Webcam &amp; OBS</option>
            <option value="players">👥 Audience Roster</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-mono bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 text-emerald-400 font-bold">
            ✓ Fair Rotation Active
          </span>
          <span className="font-mono bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 text-fuchsia-300 font-bold">
            {songQueue.length} in Cue List
          </span>
          <button
            type="button"
            onClick={handlePopoutStage}
            className="px-2.5 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/50 text-cyan-300 font-bold flex items-center gap-1 transition cursor-pointer text-[11px]"
            title="Pop out Big Screen Projector view onto secondary monitor"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Launch External Big Screen</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAIN ZERO-SCROLL 3-COLUMN WORKSTATION (EFFICIENTLY PACKED, REDUCED FONTS) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
        {/* ======================================================================= */}
        {/* COLUMN 1 (4 COLS): 2. SEARCH BAR & RESULTS WINDOW FOR MUSIC, KARAOKE & VIDEOS */}
        {/* ======================================================================= */}
        <div className="lg:col-span-4 bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 flex flex-col shadow-xl space-y-2 h-[calc(100vh-140px)] min-h-[500px]">
          {/* SEARCH HEADER & CATEGORY SEPARATORS */}
          <div className="space-y-1.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <Search className="w-3 h-3 text-cyan-400" /> Search 257k Vault
              </span>
              {searchActionFeedback && (
                <span className="text-[10px] text-emerald-400 font-bold truncate animate-fadeIn">
                  {searchActionFeedback}
                </span>
              )}
            </div>

            {/* SEARCH INPUT */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-neutral-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, artist or genre..."
                className="w-full bg-neutral-950 border border-neutral-700 focus:border-cyan-400 rounded-lg pl-8 pr-7 py-1 text-xs text-white placeholder-neutral-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 text-neutral-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* SEPARATED CATEGORY BUTTONS (WITH ICONS) */}
            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {[
                { id: 'all', label: 'All', icon: '📁' },
                { id: 'karaoke', label: 'Karaoke', icon: '🎤' },
                { id: 'music', label: 'Music', icon: '🎵' },
                { id: 'video', label: 'Videos', icon: '🎬' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setMediaFilter(cat.id as any)}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 transition cursor-pointer border ${
                    mediaFilter === cat.id
                      ? 'bg-cyan-500 text-neutral-950 border-cyan-400 shadow-sm'
                      : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border-neutral-800'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>

            {/* SINGER TARGET & KEY PRESET FOR IMMEDIATE QUEUE */}
            <div className="grid grid-cols-12 gap-1.5 items-center pt-1 bg-neutral-950 p-1.5 rounded-lg border border-neutral-800">
              <div className="col-span-7 space-y-0.5">
                <span className="text-[9px] uppercase font-bold text-neutral-400 block">Queue For Singer:</span>
                <input
                  type="text"
                  value={selectedSingerForQueue}
                  onChange={(e) => setSelectedSingerForQueue(e.target.value)}
                  placeholder="Singer name..."
                  className="w-full bg-neutral-900 border border-neutral-700 rounded px-1.5 py-0.5 text-[11px] text-white focus:outline-none"
                />
              </div>
              <div className="col-span-5 space-y-0.5">
                <span className="text-[9px] uppercase font-bold text-neutral-400 block">Key:</span>
                <div className="flex items-center gap-1">
                  {[-1, 0, 1].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedKeyShiftForQueue(s)}
                      className={`flex-1 py-0.5 text-[10px] font-bold rounded border ${
                        selectedKeyShiftForQueue === s
                          ? 'bg-amber-500 text-neutral-950 border-amber-400'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                      }`}
                    >
                      {s > 0 ? `+${s}` : s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* SEARCH RESULTS LIST (SEPARATED WITH DISTINCT ICONS NEXT TO TITLE) */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1 divide-y divide-neutral-850">
            {searchResults.length === 0 ? (
              <div className="py-12 text-center text-neutral-500 text-xs">
                No matching tracks found in library.
              </div>
            ) : (
              searchResults.map((song) => {
                const isKaraoke = song.trackType === 'karaoke';
                const isVideo = song.trackType === 'video';
                const isMusic = song.trackType === 'music';

                return (
                  <div
                    key={song.id}
                    className="pt-1.5 pb-1 flex items-center justify-between gap-1.5 hover:bg-neutral-850 px-1.5 rounded-lg transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {/* ICON NEXT TO TITLE */}
                        <span
                          className={`text-xs p-1 rounded ${
                            isKaraoke
                              ? 'bg-fuchsia-950 text-fuchsia-300'
                              : isVideo
                              ? 'bg-amber-950 text-amber-300'
                              : 'bg-cyan-950 text-cyan-300'
                          }`}
                          title={isKaraoke ? 'Karaoke Track' : isVideo ? 'Music Video' : 'Strictly Audio'}
                        >
                          {isKaraoke ? '🎤' : isVideo ? '🎬' : '🎵'}
                        </span>

                        <span className="font-bold text-xs text-white truncate">
                          {song.title}
                        </span>
                      </div>
                      <div className="text-[10px] text-neutral-400 pl-6 flex items-center gap-1.5 truncate">
                        <span>{song.artist}</span>
                        <span className="text-neutral-600">•</span>
                        <span className="text-neutral-400 uppercase font-mono text-[9px] bg-neutral-950 px-1 rounded">
                          {song.format}
                        </span>
                        <span className="text-neutral-600">•</span>
                        <span className="text-amber-400/90 text-[10px]">{song.genre}</span>
                      </div>
                    </div>

                    {/* ACTIONS */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQueueTrack(song, false)}
                        className="py-1 px-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-[10px] transition cursor-pointer flex items-center gap-0.5"
                        title="Add to upcoming singer rotation"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Cue</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ======================================================================= */}
        {/* COLUMN 2 (4 COLS): 4. CUE LIST OF UPCOMING SINGERS */}
        {/* ======================================================================= */}
        <div className="lg:col-span-4 bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 flex flex-col shadow-xl space-y-2 h-[calc(100vh-140px)] min-h-[500px]">
          {/* NOW PERFORMING / LIVE SINGER CARD */}
          <div className="bg-neutral-950 border border-fuchsia-500/40 rounded-xl p-2 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between border-b border-neutral-850 pb-1">
              <div className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-red-500 animate-ping' : 'bg-amber-400'}`} />
                <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
                  {isPlaying ? '🔴 NOW SINGING' : currentSong ? '⏸ SINGER PAUSED' : 'WAITING FOR SINGER'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleMicTalkover}
                className={`py-0.5 px-2 rounded font-bold text-[10px] flex items-center gap-1 cursor-pointer border ${
                  isMicTalkoverActive
                    ? 'bg-amber-500 text-neutral-950 border-amber-400'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-700'
                }`}
              >
                {isMicTalkoverActive ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                <span>Talkover</span>
              </button>
            </div>

            {currentSong ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <span className="text-xs font-black text-amber-300 block truncate">
                      🎤 {currentSong.singerName}
                    </span>
                    <span className="text-[11px] font-bold text-white block truncate">
                      {currentSong.songTitle}
                    </span>
                    <span className="text-[10px] text-neutral-400 block truncate">
                      by {currentSong.artist}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs text-emerald-400 font-bold block">
                      {formatSec(currentTimeSec)}
                    </span>
                    <div className="flex items-center gap-0.5 mt-0.5">
                      <button
                        type="button"
                        onClick={() => handleKeyShift(-1)}
                        className="w-5 h-5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white text-[10px] font-bold"
                        title="Key down"
                      >
                        -
                      </button>
                      <span className="font-mono text-[10px] text-amber-300 font-bold px-1">
                        {keyShift > 0 ? `+${keyShift}` : keyShift}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleKeyShift(1)}
                        className="w-5 h-5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white text-[10px] font-bold"
                        title="Key up"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* PLAYBACK TRANSPORT BAR */}
                <div className="flex items-center gap-1 pt-1 border-t border-neutral-900">
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    className={`flex-1 py-1 rounded-lg text-[10px] font-black flex items-center justify-center gap-1 transition cursor-pointer ${
                      isPlaying
                        ? 'bg-amber-600 hover:bg-amber-500 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStopCurrentSong}
                    className="py-1 px-2.5 rounded-lg bg-neutral-850 hover:bg-neutral-800 text-neutral-300 text-[10px] font-bold"
                    title="Finish song and trigger cheer"
                  >
                    Finish
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSinger}
                    className="py-1 px-2.5 rounded-lg bg-neutral-850 hover:bg-neutral-800 text-cyan-300 text-[10px] font-bold"
                    title="Skip to next singer"
                  >
                    Next ❯
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-2 text-center text-neutral-500 text-xs">
                Stage is clear • Next singer ready in cue.
              </div>
            )}
          </div>

          {/* UPCOMING SINGER CUE LIST HEADER */}
          <div className="flex items-center justify-between shrink-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1">
              <Mic2 className="w-3 h-3 text-fuchsia-400" />
              <span>Rotation Cue List ({songQueue.length})</span>
            </span>
            <span className="text-[9px] font-bold text-neutral-500 uppercase">
              Drag / Fair Order
            </span>
          </div>

          {/* CUE LIST TABLE (COMPACT, REDUCED FONT, ZERO WASTED SPACE) */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1 divide-y divide-neutral-850">
            {songQueue.length === 0 ? (
              <div className="py-12 text-center text-neutral-500 text-xs">
                Cue is empty. Search tracks on left to add singers!
              </div>
            ) : (
              songQueue.map((song, idx) => {
                const isCalling = song.status === 'calling_singer';
                const isPaused = song.status === 'paused';

                return (
                  <div
                    key={song.id}
                    className="pt-1.5 pb-1 flex items-center justify-between gap-1.5 hover:bg-neutral-850 px-1.5 rounded-lg transition"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[10px] font-black text-neutral-500 w-4 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-black text-xs text-white truncate">
                            {song.singerName}
                          </span>
                          {isCalling && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40 animate-pulse">
                              ON DECK
                            </span>
                          )}
                          {isPaused && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-neutral-800 text-neutral-400">
                              PAUSED
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-neutral-400 truncate">
                          {song.songTitle} • <span className="text-neutral-500">{song.artist}</span>
                          {song.keyShift !== 0 && (
                            <span className="text-amber-400 font-bold font-mono ml-1">
                              ({song.keyShift > 0 ? `+${song.keyShift}` : song.keyShift})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* CUE ACTIONS */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateSongStatus(song.id, 'playing')}
                        className="py-0.5 px-2 rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold"
                        title="Play on stage now"
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSong(song.id)}
                        className="p-1 rounded bg-neutral-900 hover:bg-rose-950 text-neutral-500 hover:text-rose-300"
                        title="Remove from cue"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* QUICK DIRECT SINGER ADD ROW */}
          <form onSubmit={handleDirectAddSinger} className="shrink-0 pt-1.5 border-t border-neutral-850 flex items-center gap-1.5">
            <input
              type="text"
              value={quickSingerInput}
              onChange={(e) => setQuickSingerInput(e.target.value)}
              placeholder="Singer..."
              className="w-1/3 bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-[11px] text-white focus:outline-none"
            />
            <input
              type="text"
              value={quickSongInput}
              onChange={(e) => setQuickSongInput(e.target.value)}
              placeholder="Song title..."
              className="flex-1 bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-[11px] text-white focus:outline-none"
            />
            <button
              type="submit"
              className="py-1 px-2.5 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-[10px] cursor-pointer shrink-0"
            >
              + Add
            </button>
          </form>
        </div>

        {/* ======================================================================= */}
        {/* COLUMN 3 (4 COLS): 1. PREVIEW OF WHAT THE AUDIENCE SEES ON THE BIG SCREEN */}
        {/* ======================================================================= */}
        <div className="lg:col-span-4 bg-neutral-900 border-2 border-cyan-500/50 rounded-xl p-2.5 flex flex-col shadow-xl space-y-2 h-[calc(100vh-140px)] min-h-[500px]">
          {/* STAGE MONITOR HEADER */}
          <div className="flex items-center justify-between border-b border-neutral-850 pb-1.5 shrink-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
              <Tv className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-[10px] font-black uppercase tracking-wider text-white">
                Live Big Screen Stage Preview
              </span>
            </div>
            <button
              type="button"
              onClick={handlePopoutStage}
              className="py-0.5 px-2 rounded bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              title="Open lyrics screen in clean popout window for TV / Projector"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Popout</span>
            </button>
          </div>

          {/* SIMULATED STAGE PROJECTOR VIEWPORT */}
          <div className="flex-1 bg-black rounded-lg border border-neutral-800 flex flex-col justify-between p-3 relative overflow-hidden shadow-inner">
            {/* BACKGROUND ANIMATION EFFECT */}
            <div className="absolute inset-0 bg-gradient-to-tr from-fuchsia-950/20 via-neutral-950/60 to-cyan-950/20 pointer-events-none" />

            {/* TOP TICKER BAR ON BIG SCREEN */}
            <div className="relative z-10 flex items-center justify-between text-[10px] font-bold border-b border-neutral-800/60 pb-1">
              <span className="text-cyan-400 font-mono">STAGE ROOM #{roomCode}</span>
              <span className="text-amber-400 font-mono">
                {currentSong ? `KEY: ${currentSong.keyShift > 0 ? `+${currentSong.keyShift}` : currentSong.keyShift || 0}` : 'READY'}
              </span>
            </div>

            {/* CENTER STAGE LYRICS & SINGER CALLOUT */}
            <div className="relative z-10 my-auto text-center space-y-2 py-4">
              {currentSong ? (
                <>
                  <div className="inline-block px-3 py-1 rounded-full bg-fuchsia-600/30 border border-fuchsia-500/50 text-fuchsia-200 text-xs font-black animate-pulse">
                    🎤 ON STAGE: {currentSong.singerName.toUpperCase()}
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-white font-display tracking-tight leading-tight">
                    "{currentSong.songTitle}"
                  </h3>
                  <p className="text-xs text-neutral-300 font-bold">
                    as made famous by {currentSong.artist}
                  </p>

                  {/* SIMULATED CDG LYRIC HIGHLIGHT LINE */}
                  <div className="pt-2">
                    <p className="text-xs font-mono text-cyan-300 font-extrabold bg-cyan-950/60 py-1.5 px-3 rounded-lg border border-cyan-800/50 inline-block shadow-md">
                      ♪ {(currentSong as any).lyricsHook || currentSong.notes || 'Just a small town girl, livin’ in a lonely world...'} ♪
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-1.5 py-6">
                  <Disc3 className="w-10 h-10 text-neutral-700 mx-auto animate-spin" />
                  <p className="text-xs font-bold text-neutral-300">STAGE READY FOR SINGER</p>
                  <p className="text-[10px] text-neutral-500">Background filler music active on soundstage</p>
                </div>
              )}
            </div>

            {/* BOTTOM AUDIENCE TICKER ON BIG SCREEN */}
            <div className="relative z-10 pt-2 border-t border-neutral-850 flex items-center justify-between text-[10px] font-bold">
              <span className="text-neutral-400 truncate max-w-[200px]">
                UP NEXT: {songQueue[0] ? `${songQueue[0].singerName} • "${songQueue[0].songTitle}"` : 'Queue open for requests'}
              </span>
              <span className="text-emerald-400 shrink-0 font-mono">
                {currentSong ? formatSec(currentTimeSec) : '0:00'}
              </span>
            </div>
          </div>

          {/* AUDIO EQUALIZER / OUTPUT MONITOR STATUS */}
          <div className="shrink-0 bg-neutral-950 p-2 rounded-lg border border-neutral-850 flex items-center justify-between text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-400">TV Output:</span>
              <span className="font-mono text-emerald-400 font-bold">1080p 60fps CDG</span>
            </div>
            <div className="flex items-center gap-1 h-3">
              {[8, 14, 10, 16, 12, 18, 6, 15, 9].map((h, i) => (
                <span
                  key={i}
                  className="w-1 bg-gradient-to-t from-cyan-500 to-fuchsia-500 rounded-full"
                  style={{ height: `${isPlaying ? h : 2}px` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
