import React, { useState, useEffect, useMemo } from 'react';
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
  Volume2,
  VolumeX,
  ExternalLink,
  Plus,
  Trash2,
  Search,
  Disc3,
  X,
  UserPlus,
  QrCode,
  Sparkles,
  Award,
  Smartphone,
  RefreshCw,
  Copy,
  Check,
  Flame,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  GripVertical,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  LayoutGrid,
  Move,
  Layers,
  ArrowUpDown,
} from 'lucide-react';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';
import { NewSingerRegistrationModal } from './NewSingerRegistrationModal';
import { PendingLibraryTrackLoad } from './HostTrackLoadModal';
import { soundEngine } from '../utils/audio';

export interface CrowdPilotKaraokeScreenProps {
  roomState: RoomState;
  currentUser: User | null;
  onUpdateSongStatus: (songId: string, status: SongStatus) => void;
  onLoadToDeck?: (payload: {
    songId?: string;
    song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => void;
  onReorderQueue?: (songId: string, direction: 'up' | 'down') => void;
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
    streamUrl?: string;
    youtubeId?: string;
    thumbnailUrl?: string;
    durationSec?: number;
    source?: SongRequest['source'];
  }) => void;
  onSetMicTalkover?: (active: boolean) => void;
  onSetMode?: (mode: any) => void;
  onSwitchTab?: (tabId: string) => void;
  activeHostPreset?: string;
  onSelectRackPreset?: (preset: any) => void;
  onRequestLibraryTrackLoad?: (item: PendingLibraryTrackLoad) => void;
  autoJumpToDualDeck?: boolean;
  onToggleAutoJumpToDualDeck?: (next: boolean) => void;
  onJumpToDualDeckNow?: () => void;
}

type LeftPanelId = 'singer_search' | 'now_performing' | 'queue_list';

const DEFAULT_LEFT_PANELS: LeftPanelId[] = ['singer_search', 'now_performing', 'queue_list'];

export const CrowdPilotKaraokeScreen: React.FC<CrowdPilotKaraokeScreenProps> = ({
  roomState,
  currentUser,
  onUpdateSongStatus,
  onLoadToDeck,
  onReorderQueue,
  onRemoveSong,
  onUpvoteSong,
  onSubmitSong,
  onSetMicTalkover,
  onSetMode,
  onSwitchTab,
  activeHostPreset = 'karaoke',
  onSelectRackPreset,
  onRequestLibraryTrackLoad,
  autoJumpToDualDeck = false,
  onToggleAutoJumpToDualDeck,
  onJumpToDualDeckNow,
}) => {
  const { currentSong, songQueue, roomCode } = roomState;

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

  // + New Singer Registration Modal State
  const [isNewSingerModalOpen, setIsNewSingerModalOpen] = useState<boolean>(false);
  const [registeredSingerNotice, setRegisteredSingerNotice] = useState<string | null>(null);

  // Direct Singer Cue Input
  const [quickSingerInput, setQuickSingerInput] = useState<string>('');
  const [quickSongInput, setQuickSongInput] = useState<string>('');

  // Drag and Drop Panels Order State
  const [leftPanels, setLeftPanels] = useState<LeftPanelId[]>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_karaoke_left_panels');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_LEFT_PANELS;
  });

  // Panel Visibility State (Show / Hide to maximize viewing space)
  const [panelVisibility, setPanelVisibility] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_karaoke_panel_visibility');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      singer_search: true,
      now_performing: true,
      queue_list: true,
    };
  });

  // Auto-format / Maximize Panel state
  const [maximizedPanel, setMaximizedPanel] = useState<string | null>(null);
  const [draggedPanelId, setDraggedPanelId] = useState<string | null>(null);

  // Patron Roster initialized from real saved singers
  const [patronList, setPatronList] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('SHOWDRIVE_REGISTERED_SINGERS') || '[]');
      const names = saved.map((s: any) => s.name).filter(Boolean);
      return Array.from(new Set(names));
    } catch {
      return [];
    }
  });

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

  // Listen for site-wide search song selections from Navbar
  useEffect(() => {
    const handleSiteSongSelected = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.query || customEvent.detail?.song?.title) {
        const title = customEvent.detail.query || customEvent.detail.song.title;
        setSearchQuery(title);
        setSearchActionFeedback(`Selected "${title}" from Site-Wide Search`);
        setTimeout(() => setSearchActionFeedback(null), 4000);
      }
    };

    window.addEventListener('crowdpilot:select-karaoke-song', handleSiteSongSelected);
    return () => window.removeEventListener('crowdpilot:select-karaoke-song', handleSiteSongSelected);
  }, []);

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
      notes: 'Host Direct Cue',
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

  const handleQueueTrack = (track: CatalogSong) => {
    const singer = selectedSingerForQueue.trim() || 'Karaoke Singer';
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        librarySource: 'Karaoke Catalog',
        defaultAction: 'queue',
        formatLabel: track.format,
        bpm: track.bpm,
        song: {
          singerName: singer,
          songTitle: track.title,
          artist: track.artist,
          genre: track.genre,
          era: track.era,
          keyShift: selectedKeyShiftForQueue,
          notes: `Type: ${track.trackType.toUpperCase()} | Format: ${track.format.toUpperCase()}`,
          source: 'local',
        },
      });
      return;
    }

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

  // PANEL REORDER & SHOW/HIDE CONTROLS
  const togglePanelVisibility = (panelId: string) => {
    setPanelVisibility((prev) => {
      const next = { ...prev, [panelId]: !prev[panelId] };
      try {
        localStorage.setItem('crowdpilot_karaoke_panel_visibility', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const showAllPanels = () => {
    const next = {
      singer_search: true,
      now_performing: true,
      queue_list: true,
    };
    setPanelVisibility(next);
    setMaximizedPanel(null);
    try {
      localStorage.setItem('crowdpilot_karaoke_panel_visibility', JSON.stringify(next));
    } catch {}
  };

  const toggleMaximizePanel = (panelId: string) => {
    setMaximizedPanel((prev) => (prev === panelId ? null : panelId));
  };

  const moveLeftPanel = (panelId: LeftPanelId, direction: 'up' | 'down') => {
    setLeftPanels((prev) => {
      const idx = prev.indexOf(panelId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = temp;
      try {
        localStorage.setItem('crowdpilot_karaoke_left_panels', JSON.stringify(copy));
      } catch {}
      return copy;
    });
  };

  const handleDragStart = (panelId: string) => {
    setDraggedPanelId(panelId);
  };

  const handleDropOnLeft = (targetId: LeftPanelId) => {
    if (!draggedPanelId || draggedPanelId === targetId) return;
    setLeftPanels((prev) => {
      if (!prev.includes(draggedPanelId as LeftPanelId)) return prev;
      const filtered = prev.filter((p) => p !== draggedPanelId);
      const targetIdx = filtered.indexOf(targetId);
      filtered.splice(targetIdx, 0, draggedPanelId as LeftPanelId);
      try {
        localStorage.setItem('crowdpilot_karaoke_left_panels', JSON.stringify(filtered));
      } catch {}
      return filtered;
    });
    setDraggedPanelId(null);
  };

  const resetLayout = () => {
    setLeftPanels(DEFAULT_LEFT_PANELS);
    setMaximizedPanel(null);
    showAllPanels();
    try {
      localStorage.removeItem('crowdpilot_karaoke_left_panels');
      localStorage.removeItem('crowdpilot_karaoke_right_panels');
      localStorage.removeItem('crowdpilot_karaoke_panel_visibility');
    } catch {}
  };

  // =========================================================================
  // MODULAR PANEL RENDERERS
  // =========================================================================

  // 1. SINGER SEARCH & REGISTRATION PANEL
  const renderSingerSearchPanel = () => {
    const isVisible = panelVisibility.singer_search !== false;
    const isMax = maximizedPanel === 'singer_search';

    if (!isVisible) {
      return (
        <div
          key="singer_search"
          className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-neutral-400 hover:text-white transition"
        >
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-fuchsia-400">🎤 Singer Search (Hidden)</span>
            <span className="text-[9px] text-neutral-500">Active: {selectedSingerForQueue}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => moveLeftPanel('singer_search', 'up')}
              className="p-1 hover:text-white"
              title="Move Up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('singer_search', 'down')}
              className="p-1 hover:text-white"
              title="Move Down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => togglePanelVisibility('singer_search')}
              className="p-1 px-2 rounded bg-neutral-900 hover:bg-neutral-800 text-fuchsia-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-neutral-800"
              title="Show Singer Search Panel"
            >
              <Eye className="w-3 h-3" />
              <span>Show</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key="singer_search"
        draggable
        onDragStart={() => handleDragStart('singer_search')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDropOnLeft('singer_search')}
        className={`bg-neutral-950 p-2.5 rounded-xl border border-neutral-800 space-y-1.5 transition-all shadow-md relative ${
          isMax ? 'flex-1 min-h-[300px]' : 'shrink-0'
        } ${draggedPanelId === 'singer_search' ? 'opacity-50 ring-2 ring-fuchsia-400' : ''}`}
      >
        {/* PANEL HEADER WITH DRAG HANDLE, REORDER, MAXIMIZE, AND SHOW/HIDE BUTTONS */}
        <div className="flex items-center justify-between border-b border-neutral-850 pb-1.5">
          <div className="flex items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing" title="Drag to reorder panel">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300 flex items-center gap-1 truncate">
              <Mic2 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" /> Singer Search &amp; Registration
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Reorder Buttons */}
            <button
              type="button"
              onClick={() => moveLeftPanel('singer_search', 'up')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('singer_search', 'down')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>

            {/* Maximize / Auto-Format to Window */}
            <button
              type="button"
              onClick={() => toggleMaximizePanel('singer_search')}
              className={`p-1 rounded text-neutral-400 hover:text-cyan-300 transition ${
                isMax ? 'bg-cyan-500/20 text-cyan-300' : ''
              }`}
              title={isMax ? 'Compact View' : 'Auto Format / Maximize Panel'}
            >
              {isMax ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>

            {/* Show / Hide Button to Increase Viewing Space */}
            <button
              type="button"
              onClick={() => togglePanelVisibility('singer_search')}
              className="p-1 rounded text-neutral-400 hover:text-amber-400 transition"
              title="Hide panel to increase viewing space"
            >
              <EyeOff className="w-3 h-3" />
            </button>

            {/* + NEW SINGER BUTTON */}
            <button
              type="button"
              onClick={() => setIsNewSingerModalOpen(true)}
              className="py-1 px-2.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white font-black text-[10px] shadow-md flex items-center gap-1 transition cursor-pointer active:scale-95 ml-1"
              title="Register new patron, generate unique code, and show QR code"
            >
              <UserPlus className="w-3 h-3" />
              <span>+ New Singer</span>
            </button>
          </div>
        </div>

        {/* SINGER SEARCH / QUICK-SELECT INPUT */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={selectedSingerForQueue}
            onChange={(e) => setSelectedSingerForQueue(e.target.value)}
            placeholder="Default Singer (enter name)..."
            className="flex-1 bg-neutral-900 border border-neutral-700 focus:border-fuchsia-500 rounded-lg px-2.5 py-1 text-xs text-white placeholder-neutral-500 focus:outline-none"
          />
          <div className="flex items-center gap-0.5 shrink-0">
            <span className="text-[9px] text-neutral-400 font-bold uppercase mr-1">Key:</span>
            {[-1, 0, 1].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSelectedKeyShiftForQueue(s)}
                className={`w-6 py-0.5 text-[10px] font-bold rounded border ${
                  selectedKeyShiftForQueue === s
                    ? 'bg-amber-500 text-neutral-950 border-amber-400'
                    : 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800'
                }`}
              >
                {s > 0 ? `+${s}` : s}
              </button>
            ))}
          </div>
        </div>

        {/* SINGER ROSTER QUICK-FILL PILLS */}
        <div className="flex items-center gap-1 overflow-x-auto pt-0.5 text-[10px]">
          <span className="text-neutral-500 font-bold uppercase text-[9px] shrink-0">Patrons:</span>
          <button
            type="button"
            onClick={() => setIsNewSingerModalOpen(true)}
            className="px-2 py-0.5 rounded border border-fuchsia-500/50 bg-fuchsia-500/10 text-fuchsia-300 font-bold hover:bg-fuchsia-500/20 text-[10px] shrink-0 transition flex items-center gap-1 cursor-pointer"
            title="Register New Singer"
          >
            <Plus className="w-2.5 h-2.5" />
            <span>+ New Singer</span>
          </button>
          {patronList.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedSingerForQueue(name)}
              className={`px-1.5 py-0.5 rounded border text-[10px] shrink-0 transition cursor-pointer ${
                selectedSingerForQueue === name
                  ? 'bg-fuchsia-950 text-fuchsia-300 border-fuchsia-500/60 font-bold'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    );
  };

  // 2. NOW PERFORMING STAGE HERO CARD
  const renderNowPerformingPanel = () => {
    const isVisible = panelVisibility.now_performing !== false;
    const isMax = maximizedPanel === 'now_performing';

    if (!isVisible) {
      return (
        <div
          key="now_performing"
          className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-neutral-400 hover:text-white transition"
        >
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-red-500 animate-ping' : 'bg-neutral-600'}`} />
            <span className="text-[10px] font-bold text-amber-400">
              Stage Deck: {currentSong ? `${currentSong.singerName} - ${currentSong.songTitle}` : 'Waiting'} (Hidden)
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => moveLeftPanel('now_performing', 'up')}
              className="p-1 hover:text-white"
              title="Move Up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('now_performing', 'down')}
              className="p-1 hover:text-white"
              title="Move Down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => togglePanelVisibility('now_performing')}
              className="p-1 px-2 rounded bg-neutral-900 hover:bg-neutral-800 text-amber-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-neutral-800"
              title="Show Stage Deck Panel"
            >
              <Eye className="w-3 h-3" />
              <span>Show</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key="now_performing"
        draggable
        onDragStart={() => handleDragStart('now_performing')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDropOnLeft('now_performing')}
        className={`bg-neutral-950 border border-fuchsia-500/40 rounded-xl p-2 shrink-0 space-y-1.5 transition-all shadow-md relative ${
          isMax ? 'flex-1 min-h-[280px]' : ''
        } ${draggedPanelId === 'now_performing' ? 'opacity-50 ring-2 ring-fuchsia-400' : ''}`}
      >
        <div className="flex items-center justify-between border-b border-neutral-850 pb-1">
          <div className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing" title="Drag to reorder panel">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span className={`w-2 h-2 rounded-full ${isPlaying ? 'bg-red-500 animate-ping' : 'bg-amber-400'}`} />
            <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
              {isPlaying ? '🔴 NOW SINGING' : currentSong ? '⏸ SINGER PAUSED' : 'WAITING FOR SINGER'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => moveLeftPanel('now_performing', 'up')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('now_performing', 'down')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => toggleMaximizePanel('now_performing')}
              className={`p-1 rounded text-neutral-400 hover:text-cyan-300 transition ${
                isMax ? 'bg-cyan-500/20 text-cyan-300' : ''
              }`}
              title={isMax ? 'Compact View' : 'Auto Format / Maximize Panel'}
            >
              {isMax ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={() => togglePanelVisibility('now_performing')}
              className="p-1 rounded text-neutral-400 hover:text-amber-400 transition"
              title="Hide panel to increase viewing space"
            >
              <EyeOff className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={handleToggleMicTalkover}
              className={`py-0.5 px-2 rounded font-bold text-[10px] flex items-center gap-1 cursor-pointer border ml-1 ${
                isMicTalkoverActive
                  ? 'bg-amber-500 text-neutral-950 border-amber-400'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-700'
              }`}
            >
              {isMicTalkoverActive ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
              <span>Talkover</span>
            </button>
          </div>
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
                    className="w-5 h-5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white text-[10px] font-bold cursor-pointer"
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
                    className="w-5 h-5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white text-[10px] font-bold cursor-pointer"
                    title="Key up"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* MASTER DECK SYNC FOOTER (Single playback transport lives in Master Deck above) */}
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-900">
              <span className="text-[11px] text-neutral-400 truncate">
                {isPlaying ? 'Playing on Master Deck above' : 'Cued · Press Play in Master Deck above'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleStopCurrentSong}
                  className="py-1 px-2.5 rounded-lg bg-neutral-850 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  title="Finish song and trigger cheer"
                >
                  Finish
                </button>
                <button
                  type="button"
                  onClick={handleNextSinger}
                  className="py-1 px-2.5 rounded-lg bg-neutral-850 hover:bg-neutral-800 text-cyan-300 border border-neutral-800 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  title="Advance to next singer"
                >
                  Next Singer
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-2 text-center text-neutral-500 text-xs">
            Stage is clear · Click Load Next on any queued song to cue it on the Master Deck.
          </div>
        )}
      </div>
    );
  };

  // 3. ROTATION CUE LIST PANEL
  const renderQueueListPanel = () => {
    const isVisible = panelVisibility.queue_list !== false;
    const isMax = maximizedPanel === 'queue_list';

    if (!isVisible) {
      return (
        <div
          key="queue_list"
          className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between text-neutral-400 hover:text-white transition"
        >
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-fuchsia-300">📋 Rotation Cue List ({songQueue.length} Singers - Hidden)</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => moveLeftPanel('queue_list', 'up')}
              className="p-1 hover:text-white"
              title="Move Up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('queue_list', 'down')}
              className="p-1 hover:text-white"
              title="Move Down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => togglePanelVisibility('queue_list')}
              className="p-1 px-2 rounded bg-neutral-900 hover:bg-neutral-800 text-fuchsia-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer border border-neutral-800"
              title="Show Cue List Panel"
            >
              <Eye className="w-3 h-3" />
              <span>Show</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key="queue_list"
        draggable
        onDragStart={() => handleDragStart('queue_list')}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDropOnLeft('queue_list')}
        className={`bg-neutral-950 border border-neutral-800 rounded-xl p-2 flex flex-col shadow-md transition-all relative flex-1 min-h-0 overflow-hidden ${
          draggedPanelId === 'queue_list' ? 'opacity-50 ring-2 ring-fuchsia-400' : ''
        }`}
      >
        <div className="flex items-center justify-between border-b border-neutral-850 pb-1 shrink-0">
          <div className="flex items-center gap-1.5 cursor-grab active:cursor-grabbing" title="Drag to reorder panel">
            <GripVertical className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1">
              <Mic2 className="w-3 h-3 text-fuchsia-400" />
              <span>Rotation Cue List ({songQueue.length})</span>
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[9px] font-bold text-emerald-400 font-mono hidden sm:inline mr-1">
              Fair Turn Order
            </span>
            <button
              type="button"
              onClick={() => moveLeftPanel('queue_list', 'up')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel up"
            >
              <ChevronUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => moveLeftPanel('queue_list', 'down')}
              className="p-0.5 text-neutral-500 hover:text-white transition"
              title="Move panel down"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => toggleMaximizePanel('queue_list')}
              className={`p-1 rounded text-neutral-400 hover:text-cyan-300 transition ${
                isMax ? 'bg-cyan-500/20 text-cyan-300' : ''
              }`}
              title={isMax ? 'Compact View' : 'Auto Format / Maximize Panel'}
            >
              {isMax ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => togglePanelVisibility('queue_list')}
              className="p-1 rounded text-neutral-400 hover:text-amber-400 transition"
              title="Hide panel to increase viewing space"
            >
              <EyeOff className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* LIST */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-1 divide-y divide-neutral-850 pt-1">
          {songQueue.length === 0 ? (
            <div className="py-12 text-center text-neutral-500 text-xs">
              Cue is empty. Search tracks on the right to add singers!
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

                  <div className="flex items-center gap-1 shrink-0">
                    {onReorderQueue && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderQueue(song.id, 'up')}
                          className="p-1 rounded bg-neutral-900 hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === songQueue.length - 1}
                          onClick={() => onReorderQueue(song.id, 'down')}
                          className="p-1 rounded bg-neutral-900 hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onLoadToDeck
                          ? onLoadToDeck({ songId: song.id, autoplay: false })
                          : onUpdateSongStatus(song.id, 'paused')
                      }
                      className="py-1 px-2 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      title="Cue onto Master Deck"
                    >
                      Load Next
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSong(song.id)}
                      className="p-1 rounded bg-neutral-900 hover:bg-rose-950 text-neutral-500 hover:text-rose-300 cursor-pointer"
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

        {/* DIRECT SINGER CUE FORM */}
        <form onSubmit={handleDirectAddSinger} className="shrink-0 pt-1.5 border-t border-neutral-850 flex items-center gap-1.5">
          <input
            type="text"
            value={quickSingerInput}
            onChange={(e) => setQuickSingerInput(e.target.value)}
            placeholder="Singer..."
            className="w-1/3 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-[11px] text-white focus:outline-none"
          />
          <input
            type="text"
            value={quickSongInput}
            onChange={(e) => setQuickSongInput(e.target.value)}
            placeholder="Song title..."
            className="flex-1 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-[11px] text-white focus:outline-none"
          />
          <button
            type="submit"
            className="py-1 px-2.5 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-[10px] cursor-pointer shrink-0"
          >
            + Cue
          </button>
        </form>
      </div>
    );
  };



  return (
    <div className="w-full flex-1 min-h-0 flex flex-col gap-1.5 lg:overflow-hidden">
      {/* ========================================================================= */}
      {/* TOP STRIP: PRESETS / PAGE DROPDOWN + WORKSPACE LAYOUT & NAVIGATION BAR */}
      {/* ========================================================================= */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 py-1 shadow-md">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-400">
            ShowDrive Karaoke
          </span>
          <span className="text-neutral-600">•</span>
          <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Presets / Page Jump:
          </label>
          <select
            value="karaoke"
            onChange={(e) => {
              const val = e.target.value;
              if (onSwitchTab) onSwitchTab(val);
            }}
            className="bg-neutral-950 border border-neutral-700 text-white font-extrabold text-xs rounded-lg px-2.5 py-1 focus:outline-none focus:border-cyan-400 cursor-pointer shadow-inner"
          >
            <option value="karaoke">🎤 ShowDrive Karaoke (Current)</option>
            <option value="games">🎮 Games Hub (All 5 Games)</option>
            <option value="dual_deck">🎛️ DJ Mode (Double Deck)</option>
            <option value="media">📁 Media Vault (Library &amp; 3 Folders)</option>
            <option value="streaming">📺 Streaming Playlist Hub</option>
            <option value="webcam">📹 Host Cam &amp; OBS</option>
            <option value="players">👥 Audience Roster &amp; Profiles</option>
          </select>
        </div>

        {/* WORKSPACE JUMP NAVIGATION PILLS */}
        <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
          {onToggleAutoJumpToDualDeck && (
            <label
              className={`px-2 py-0.5 rounded border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer select-none transition ${
                autoJumpToDualDeck
                  ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                  : 'border-neutral-700 bg-neutral-950 text-neutral-300 hover:text-white'
              }`}
              title="Automatically fade back into the Dual-Deck DJ playlist where it left off when a karaoke song finishes"
            >
              <input
                type="checkbox"
                checked={autoJumpToDualDeck}
                onChange={(e) => onToggleAutoJumpToDualDeck(e.target.checked)}
                className="w-3 h-3 accent-emerald-500 cursor-pointer"
              />
              <span>Jump to Dual-Deck</span>
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setPanelVisibility((prev) => ({ ...prev, queue_list: true }));
              setMaximizedPanel('queue_list');
            }}
            className="px-2 py-0.5 rounded border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 text-fuchsia-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
            title="Jump to Rotation Cue List"
          >
            <span>🎤 Cue List ({songQueue.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onSwitchTab) onSwitchTab('media');
            }}
            className="px-2 py-0.5 rounded border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 text-cyan-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
            title="Jump to Unified Media Library Dock below"
          >
            <span>🔍 Media Library</span>
          </button>

          <button
            type="button"
            onClick={showAllPanels}
            className="px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 font-bold text-[10px] flex items-center gap-1 cursor-pointer"
            title="Show all hidden panels"
          >
            <Eye className="w-3 h-3" />
            <span>Show All</span>
          </button>

          <button
            type="button"
            onClick={resetLayout}
            className="px-2 py-0.5 rounded border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 text-neutral-400 hover:text-white text-[10px] flex items-center gap-1 cursor-pointer"
            title="Reset panels to default order"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Layout</span>
          </button>

          <button
            type="button"
            onClick={handlePopoutStage}
            className="px-2.5 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/50 text-cyan-300 font-bold flex items-center gap-1 transition cursor-pointer text-[11px] ml-1"
            title="Pop out audience display onto external TV or projector"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Launch Big Screen</span>
          </button>
        </div>
      </div>

      {registeredSingerNotice && (
        <div className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs px-3 py-1.5 rounded-xl flex items-center justify-between animate-fadeIn">
          <span>{registeredSingerNotice}</span>
          <button onClick={() => setRegisteredSingerNotice(null)} className="text-emerald-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MAIN MODULAR WORKSTATION: VIEWPORT-FIT PANELS WITH INTERNAL SCROLLING */}
      {/* ========================================================================= */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch lg:overflow-hidden">
        {/* LEFT COLUMN (5 COLS): SINGER SEARCH & NOW PERFORMING */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-xl p-2 flex flex-col gap-1.5 min-h-0 lg:overflow-y-auto">
          {leftPanels
            .filter((panelId) => panelId !== 'queue_list')
            .map((panelId) => {
              if (panelId === 'singer_search') return renderSingerSearchPanel();
              if (panelId === 'now_performing') return renderNowPerformingPanel();
              return null;
            })}
        </div>

        {/* RIGHT COLUMN (7 COLS): LIVE ROTATION CUE LIST */}
        <div className="lg:col-span-7 bg-neutral-900 border border-neutral-800 rounded-xl p-2 flex flex-col min-h-0 lg:overflow-hidden">
          {renderQueueListPanel()}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* + NEW SINGER REGISTRATION MODAL WITH QR CODE GENERATOR & POINTS LINKAGE */}
      {/* ========================================================================= */}
      {isNewSingerModalOpen && (
        <NewSingerRegistrationModal
          isOpen={isNewSingerModalOpen}
          onClose={() => setIsNewSingerModalOpen(false)}
          roomCode={roomCode}
          initialSingerName={quickSingerInput.trim()}
          onSingerRegistered={({ name, code, points }) => {
            setSelectedSingerForQueue(name);
            setPatronList((prev) => Array.from(new Set([name, ...prev])));
            setRegisteredSingerNotice(
              `✓ Account for ${name} linked with unique code ${code} (${points.toLocaleString()} pts in Point-Tracking System)!`
            );
            setTimeout(() => setRegisteredSingerNotice(null), 6000);
            soundEngine.play('fanfare');
          }}
          onNavigateModal={(modalId) => {
            if (modalId === 'request_song' && onSwitchTab) {
              onSwitchTab('karaoke');
            }
          }}
        />
      )}
    </div>
  );
};
