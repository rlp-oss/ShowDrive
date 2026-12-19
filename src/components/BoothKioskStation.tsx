import React, { useEffect, useMemo, useState } from 'react';
import type { RoomState } from '../types';
import {
  OfflineSongbookEntry,
  loadOfflineNetworkConfig,
  loadOfflineSongbook,
  rebuildOfflineSongbookFromVault,
  subscribeToOfflineNetworkConfig,
} from '../utils/storage/offlineResilienceDb';
import { socketClient, TransportStatusSnapshot } from '../services/socket';
import {
  Search,
  Mic2,
  Music,
  CheckCircle2,
  Lock,
  Delete,
  X,
  Plus,
  Minus,
  RotateCcw,
  Users,
  Wifi,
  WifiOff,
  HardDrive,
} from 'lucide-react';

interface BoothKioskStationProps {
  roomState: RoomState;
  isStandaloneWindow?: boolean;
  onExitKiosk?: () => void;
}

export const BoothKioskStation: React.FC<BoothKioskStationProps> = ({
  roomState,
  isStandaloneWindow = false,
  onExitKiosk,
}) => {
  const [config, setConfig] = useState(() => loadOfflineNetworkConfig());
  const [transport, setTransport] = useState<TransportStatusSnapshot>(() =>
    socketClient.getTransportStatus()
  );
  const [songbook, setSongbook] = useState<OfflineSongbookEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState<OfflineSongbookEntry | null>(null);
  const [customSongTitle, setCustomSongTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [singerName, setSingerName] = useState('');
  const [keyShift, setKeyShift] = useState(0);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Confirmation screen state
  const [confirmation, setConfirmation] = useState<{
    singerName: string;
    songTitle: string;
    artist: string;
    queuedOffline: boolean;
    queuePosition: number;
  } | null>(null);
  const [resetCountdown, setResetCountdown] = useState(10);

  // Host Unlock PIN modal state
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    const unsubCfg = subscribeToOfflineNetworkConfig(setConfig);
    const unsubTransport = socketClient.onTransportStatus(setTransport);
    return () => {
      unsubCfg();
      unsubTransport();
    };
  }, []);

  // Load cached offline songbook immediately, then refresh from local media vault index
  useEffect(() => {
    let active = true;
    void loadOfflineSongbook().then((cached) => {
      if (active) setSongbook(cached);
    });
    void rebuildOfflineSongbookFromVault(roomState).then((fresh) => {
      if (active && fresh.length > 0) setSongbook(fresh);
    });
    return () => {
      active = false;
    };
  }, [roomState.activeVenue?.id]);

  // Auto-reset confirmation timer so kiosk clears cleanly for the next walk-up guest
  useEffect(() => {
    if (!confirmation) return;
    setResetCountdown(config.kioskAutoResetSec || 10);
    const timer = window.setInterval(() => {
      setResetCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          resetKioskForm();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [confirmation, config.kioskAutoResetSec]);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return songbook.slice(0, 60);
    const terms = q.split(/\s+/).filter(Boolean);
    const matches: OfflineSongbookEntry[] = [];
    for (const song of songbook) {
      const hay = `${song.title} ${song.artist} ${song.genre || ''}`.toLowerCase();
      if (terms.every((t) => hay.includes(t))) {
        matches.push(song);
        if (matches.length >= 80) break;
      }
    }
    return matches;
  }, [songbook, searchQuery]);

  const resetKioskForm = () => {
    setConfirmation(null);
    setSelectedSong(null);
    setCustomSongTitle('');
    setCustomArtist('');
    setSingerName('');
    setKeyShift(0);
    setNotes('');
    setSearchQuery('');
    setFormError('');
  };

  const handleSelectSong = (entry: OfflineSongbookEntry) => {
    setSelectedSong(entry);
    setCustomSongTitle(entry.title);
    setCustomArtist(entry.artist);
    setFormError('');
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSinger = singerName.trim();
    const cleanTitle = (selectedSong?.title || customSongTitle).trim();
    const cleanArtist = (selectedSong?.artist || customArtist).trim() || 'Karaoke Track';

    if (!cleanSinger) {
      setFormError('Please enter your name or stage name.');
      return;
    }
    if (!cleanTitle) {
      setFormError('Pick a song from the songbook or type a song title.');
      return;
    }

    const kioskSingerId = `kiosk_${cleanSinger.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12)}_${Date.now().toString(36).slice(-4)}`;

    const result = socketClient.send(
      {
        type: 'SUBMIT_SONG',
        payload: {
          singerName: cleanSinger,
          singerId: kioskSingerId,
          songTitle: cleanTitle,
          artist: cleanArtist,
          genre: selectedSong?.genre || 'Karaoke',
          keyShift,
          notes: notes.trim() ? `[Booth Kiosk] ${notes.trim()}` : '[Booth Kiosk]',
        },
      },
      { sourceRole: 'kiosk' }
    );

    setConfirmation({
      singerName: cleanSinger,
      songTitle: cleanTitle,
      artist: cleanArtist,
      queuedOffline: result.queuedOffline,
      queuePosition: roomState.songQueue.length + 1,
    });
  };

  const handlePinDigit = (digit: string) => {
    setPinError('');
    setPinEntry((prev) => {
      const next = (prev + digit).slice(0, 6);
      if (next === config.kioskPin) {
        setIsPinModalOpen(false);
        setPinEntry('');
        if (onExitKiosk) {
          onExitKiosk();
        } else if (typeof window !== 'undefined') {
          window.location.href = '/?view=host';
        }
      } else if (next.length >= config.kioskPin.length) {
        setPinError('Incorrect host PIN. Try again.');
        return '';
      }
      return next;
    });
  };

  const connectionLabel = transport.isConnected
    ? transport.mode === 'local_lan'
      ? 'Local LAN Booth Sync'
      : transport.mode === 'http_fallback'
        ? 'Venue Sync Active (HTTP)'
        : 'Live Venue Sync'
    : 'Offline Booth Mode (Local Sync)';

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col">
      {/* Compact Kiosk Header (3-zone contract, <= 64px height) */}
      <header className="border-b border-neutral-800 bg-neutral-950/95 px-5 py-3.5 flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-fuchsia-600/15 border border-fuchsia-500/30 flex items-center justify-center shrink-0">
            <Mic2 className="w-5 h-5 text-fuchsia-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
              {roomState.activeVenue?.name || 'ShowDrive'} Walk-Up Songbook
            </h1>
            <div className="flex items-center gap-2 text-xs text-neutral-400">
              <span className="font-mono tabular-nums">Room #{roomState.roomCode}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                {transport.isConnected ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>{connectionLabel}</span>
              </span>
              {transport.pendingOutboxCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300 font-mono tabular-nums">
                    {transport.pendingOutboxCount} queued
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPinEntry('');
            setPinError('');
            setIsPinModalOpen(true);
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-800 bg-neutral-900 hover:bg-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
          title="Host PIN required to leave Kiosk Mode"
        >
          <Lock className="w-3.5 h-3.5 text-neutral-400" />
          <span>{isStandaloneWindow ? 'Host Unlock' : 'Exit Kiosk'}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6">
        {confirmation ? (
          /* Confirmation Screen with Auto-Reset Countdown */
          <div className="max-w-xl mx-auto my-8 sm:my-16 p-8 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                You&apos;re in the Rotation, {confirmation.singerName}!
              </h2>
              <p className="text-base text-neutral-300">
                <span className="font-semibold text-white">{confirmation.songTitle}</span>
                <span className="text-neutral-500"> · </span>
                <span>{confirmation.artist}</span>
              </p>
            </div>

            <div className="py-4 border-y border-neutral-800 flex items-center justify-center gap-6 text-sm text-neutral-300">
              <div>
                <div className="text-xs text-neutral-400">Estimated Queue Spot</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-amber-400">
                  #{confirmation.queuePosition}
                </div>
              </div>
              <div className="h-10 w-px bg-neutral-800" />
              <div>
                <div className="text-xs text-neutral-400">Delivery Status</div>
                <div className="text-sm font-semibold text-emerald-300 mt-1">
                  {confirmation.queuedOffline
                    ? 'Sent to Local Booth Queue'
                    : 'Confirmed on Stage Deck'}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={resetKioskForm}
                className="w-full min-h-[52px] px-6 py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold text-base flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Submit Another Request Now</span>
              </button>
              <p className="text-xs text-neutral-400 font-mono tabular-nums">
                Screen resets automatically for next singer in {resetCountdown}s
              </p>
            </div>
          </div>
        ) : (
          /* Two-Column Touch Songbook + Sign-Up Form */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (7 cols): Instant Offline Songbook Browser */}
            <section className="lg:col-span-7 rounded-2xl bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col">
              <div className="p-4 sm:p-5 border-b border-neutral-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-white">1. Search Venue Songbook</h2>
                  <span className="text-xs text-neutral-400 font-mono tabular-nums flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                    {songbook.length.toLocaleString()} cached songs
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-5 h-5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Type song title, artist, or genre..."
                    className="w-full min-h-[52px] pl-11 pr-11 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 focus:outline-none text-base text-white placeholder:text-neutral-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-neutral-800/80 max-h-[520px] overflow-y-auto">
                {filteredSongs.length > 0 ? (
                  filteredSongs.map((entry) => {
                    const isSelected = selectedSong?.id === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => handleSelectSong(entry)}
                        className={`w-full min-h-[60px] px-4 sm:px-5 py-3 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                          isSelected
                            ? 'bg-fuchsia-600/15 text-white'
                            : 'hover:bg-neutral-800/60 text-neutral-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-semibold text-white truncate">
                            {entry.title}
                          </div>
                          <div className="text-xs text-neutral-400 truncate mt-0.5">
                            {entry.artist}
                            {entry.genre ? ` · ${entry.genre}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 whitespace-nowrap ${
                            isSelected ? 'text-fuchsia-300' : 'text-neutral-400'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Select'}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-8 text-center space-y-3">
                    <Music className="w-8 h-8 text-neutral-600 mx-auto" />
                    <p className="text-sm text-neutral-300">
                      No exact match in cached songbook for &ldquo;{searchQuery}&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSong(null);
                        setCustomSongTitle(searchQuery.trim());
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      Use &ldquo;{searchQuery.trim()}&rdquo; as Custom Request
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Right Column (5 cols): Singer Sign-Up Form & Up-Next Summary */}
            <section className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleSubmitRequest}
                className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-4"
              >
                <h2 className="text-base font-semibold text-white">2. Enter Your Details</h2>

                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                    Your Name / Stage Name
                  </label>
                  <input
                    type="text"
                    value={singerName}
                    onChange={(e) => {
                      setSingerName(e.target.value);
                      setFormError('');
                    }}
                    placeholder="e.g. Jordan or Table 4"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 focus:outline-none text-base text-white placeholder:text-neutral-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                    Song Title
                  </label>
                  <input
                    type="text"
                    value={customSongTitle}
                    onChange={(e) => {
                      setSelectedSong(null);
                      setCustomSongTitle(e.target.value);
                      setFormError('');
                    }}
                    placeholder="Select from list or type any song..."
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 focus:outline-none text-base text-white placeholder:text-neutral-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                    Artist
                  </label>
                  <input
                    type="text"
                    value={customArtist}
                    onChange={(e) => {
                      setSelectedSong(null);
                      setCustomArtist(e.target.value);
                    }}
                    placeholder="Artist or band name"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 focus:outline-none text-base text-white placeholder:text-neutral-500"
                  />
                </div>

                {/* Key Shift & Optional Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                      Key Shift (Semitones)
                    </label>
                    <div className="flex items-center justify-between min-h-[48px] px-2 rounded-xl bg-neutral-950 border border-neutral-800">
                      <button
                        type="button"
                        onClick={() => setKeyShift((k) => Math.max(-4, k - 1))}
                        aria-label="Lower key"
                        className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-neutral-800 flex items-center justify-center text-neutral-300 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-mono tabular-nums text-sm font-bold text-white whitespace-nowrap px-1">
                        {keyShift > 0 ? `+${keyShift}` : keyShift === 0 ? 'Original' : keyShift}
                      </span>
                      <button
                        type="button"
                        onClick={() => setKeyShift((k) => Math.min(4, k + 1))}
                        aria-label="Raise key"
                        className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-neutral-800 flex items-center justify-center text-neutral-300 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-400 mb-1.5">
                      Duet / Shoutout (Optional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Birthday song"
                      className="w-full min-h-[48px] px-3.5 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 focus:outline-none text-sm text-white placeholder:text-neutral-500"
                    />
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-medium text-rose-400">{formError}</p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[54px] px-6 py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 active:scale-[0.99] text-white font-semibold text-base transition cursor-pointer"
                >
                  Add Me to the Karaoke Queue
                </button>
              </form>

              {/* Live Rotation Overview */}
              <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-semibold text-neutral-200 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-cyan-400" />
                    Live Stage Rotation
                  </span>
                  <span className="font-mono tabular-nums">
                    {roomState.songQueue.length} waiting
                  </span>
                </div>

                {roomState.currentSong && (
                  <div className="py-2.5 border-b border-neutral-800 text-sm">
                    <div className="text-xs text-fuchsia-400 font-medium">Now Singing</div>
                    <div className="font-semibold text-white truncate">
                      {roomState.currentSong.singerName} — {roomState.currentSong.songTitle}
                    </div>
                  </div>
                )}

                {roomState.songQueue.length > 0 ? (
                  <ol className="space-y-2 text-xs text-neutral-300">
                    {roomState.songQueue.slice(0, 4).map((item, idx) => (
                      <li key={item.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          <span className="font-mono tabular-nums text-neutral-500 mr-2">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-white">{item.singerName}</span>
                          <span className="text-neutral-500"> · </span>
                          <span>{item.songTitle}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-neutral-500">
                    Queue is open — be the next singer on stage!
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Host 4-Digit PIN Unlock Modal */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs p-6 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Host Unlock PIN</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Enter your {config.kioskPin.length}-digit booth PIN to exit Kiosk Mode
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                aria-label="Cancel PIN entry"
                className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-neutral-800 flex items-center justify-center text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-3 py-2">
              {Array.from({ length: config.kioskPin.length }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border ${
                    idx < pinEntry.length
                      ? 'bg-fuchsia-500 border-fuchsia-400'
                      : 'bg-neutral-950 border-neutral-700'
                  }`}
                />
              ))}
            </div>

            {pinError && <p className="text-xs text-center text-rose-400">{pinError}</p>}

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handlePinDigit(digit)}
                  className="min-h-[52px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-lg font-mono font-semibold text-white transition cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinEntry('');
                  setPinError('');
                }}
                className="min-h-[52px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-medium text-neutral-400 transition cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handlePinDigit('0')}
                className="min-h-[52px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-lg font-mono font-semibold text-white transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinEntry((prev) => prev.slice(0, -1))}
                aria-label="Backspace"
                className="min-h-[52px] rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-center text-neutral-300 transition cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
