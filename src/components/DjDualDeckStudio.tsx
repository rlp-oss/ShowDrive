/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo, useDeferredValue } from 'react';
import {
  Disc3,
  Play,
  Pause,
  Square,
  Upload,
  FolderOpen,
  Link2,
  Search,
  Sliders,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Mic,
  Sparkles,
  Trash2,
  Bookmark,
  Music,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Repeat,
  Tv2,
  ListMusic,
  Plus,
  Film,
  ShieldCheck,
  Maximize2,
  Minimize2,
  X,
  RotateCcw,
  MonitorPlay,
  Info,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  HardDrive,
  Mic2,
  Gamepad2,
  Database,
  Users,
  Camera,
  ArrowRightLeft,
} from 'lucide-react';
import {
  DjAudioSource,
  DjDeckTrack,
  DjEmergencyCueBookmark,
  LiveStreamMasterMode,
  MidiControlAction,
  RoomState,
  SongRequest,
  SongStatus,
  SoundEffectTrigger,
  StreamingPlaylistItem,
  ConnectedMidiDevice,
  VdjStageState,
} from '../types';
import { midiControllerEngine } from '../utils/midiControllerEngine';
import { soundEngine } from '../utils/audio';
import { MidiControllerModal } from './MidiControllerModal';
import {
  isPersistentFolderSupported,
  pickAndPersistMusicFolder,
  getSavedMusicFolderInfo,
  restoreSavedMusicFolder,
  clearSavedMusicFolder,
  resolveLocalMediaFile,
  SavedFolderInfo,
  ScannedLocalMediaEntry,
  FolderScanProgress,
} from '../utils/localFolderStorage';
import {
  registerLocalMediaSource,
  findLocalMediaSource,
} from '../utils/sharedLocalMediaRegistry';
import {
  LOUDNESS_TARGETS,
  LoudnessTargetPreset,
  NormalizationPreferences,
  computeUniversalRoomScalar,
  computeUniversalStagedVolume,
  dbToLinearGain,
  estimateUniversalEraGenreTrimDb,
  getUniversalSourceGainProfile,
  getUniversalTrackNormalizationKey,
  loadNormalizationPrefs,
  loadSavedTrackTrims,
  saveTrackTrim,
  subscribeToNormalizationPrefs,
  subscribeToTrackTrims,
  updateNormalizationPrefs,
} from '../utils/volumeNormalizationEngine';
import {
  DeckStemsState,
  StemId,
  WebAudioStemMatrix,
  applyStemPreset,
  createDefaultDeckStems,
  createWebAudioStemMatrix,
  isFullMixUnity,
  toggleIsolateStem,
} from '../utils/stemSeparationEngine';
import {
  AiStemProgressState,
  cancelActiveAiStemSeparation,
  getCachedAiStems,
  separateTrackWithAiDemucs,
} from '../utils/aiStemSeparator';
import {
  SavedStemCatalogEntry,
  buildTrackStemKey,
  deleteStemCatalogEntry,
  listStemCatalogEntries,
  loadSeparatedStemsFromCatalog,
  saveSeparatedStemsToCatalog,
  subscribeToStemCatalog,
  updateStemCatalogMetadata,
} from '../utils/stemCatalogDb';
import { AiStemDeckPlayer } from '../utils/aiStemPlaybackEngine';
import { DeckStemMixer } from './DeckStemMixer';
import { StemVaultPanel } from './StemVaultPanel';
import { DualDeckSingerRotationPanel, DualDeckWorkflowMode } from './DualDeckSingerRotationPanel';
import { DeckBeatGridVisualizer, DeckVisualViewMode } from './DeckBeatGridVisualizer';
import { BeatMatchPhaseBar } from './BeatMatchPhaseBar';
import {
  CueLoopBeatPreset,
  DeckBeatGridState,
  ROOM_EQ_BANDS,
  RoomEqProfile,
  computePhaseMatchedSeekSec,
  computeSyncedPitchRate,
  createDefaultDeckBeatGrid,
  detectLocalAudioBpmAndGrid,
  loadRoomEqProfile,
} from '../utils/beatGridAndRoomEq';
import { Layers } from 'lucide-react';

export type ShowDriveWorkflowMode = DualDeckWorkflowMode;

interface DjDualDeckStudioProps {
  isActive: boolean;
  roomState: RoomState;
  fadeDurationMs: number;
  onChangeFadeDurationMs: (ms: number) => void;
  onSwitchMode: (mode: LiveStreamMasterMode) => void;
  onTriggerSound: (sound: SoundEffectTrigger['name']) => void;
  onSetMicTalkover: (enabled: boolean) => void;
  onUpdateVdjStage?: (patch: Partial<VdjStageState>) => void;
  onOpenLicensingGuide?: () => void;
  onTriggerEmergencyFadeToDj?: () => void;
  onRequestLibraryTrackLoad?: (item: import('./HostTrackLoadModal').PendingLibraryTrackLoad) => void;
  workflowMode?: ShowDriveWorkflowMode;
  onChangeWorkflowMode?: (mode: ShowDriveWorkflowMode) => void;
  includeGameShows?: boolean;
  onToggleIncludeGameShows?: (include: boolean) => void;
  onUpdateSongStatus?: (songId: string, status: SongStatus) => void;
  onSubmitSong?: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onReorderQueue?: (songId: string, direction: 'up' | 'down') => void;
  onRemoveSong?: (songId: string) => void;
  gameShowsSlot?: React.ReactNode;
  mediaLibrarySlot?: React.ReactNode;
  sundayStudioSlot?: React.ReactNode;
  externalTabRequest?: {
    tab: 'rotation' | 'queue' | 'stems_vault' | 'library' | 'url_import' | 'search' | 'sunday_studio' | 'games';
    expand?: boolean;
    nonce: number;
  } | null;
  onLaunchBigScreen?: () => void;
  onOpenHostCam?: () => void;
  onOpenAudience?: () => void;
}

interface DeckEqState {
  low: number; // -12 to +12 dB
  mid: number;
  high: number;
}

interface PersistedDjState {
  playlist: DjDeckTrack[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  deckAVolume: number;
  deckBVolume: number;
  deckAPitch: number;
  deckBPitch: number;
  deckAEq: DeckEqState;
  deckBEq: DeckEqState;
  deckACueSec: number;
  deckBCueSec: number;
  crossfader: number;
  masterVolume: number;
  autoAdvanceQueue: boolean;
  cueBookmark: DjEmergencyCueBookmark | null;
}

interface YTPlayerMinimal {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (arg: string | { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (arg: string | { videoId: string; startSeconds?: number }) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface WebAudioDeckNodes {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  inputTrimGain: GainNode;
  stemMatrix: WebAudioStemMatrix;
  aiStemPlayer: AiStemDeckPlayer;
  lowFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  highFilter: BiquadFilterNode;
  roomEqFilters: BiquadFilterNode[];
  analyser: AnalyserNode;
  limiter: DynamicsCompressorNode;
  gainNode: GainNode;
  timeDomainBuffer: Float32Array<ArrayBuffer>;
  smoothedRmsGainDb: number;
}

interface DeckGainTelemetry {
  rmsDbfs: number | null;
  autoRmsGainDb: number;
  limiterReductionDb: number;
}

const STORAGE_KEY = 'crowdpilot_dj_dual_deck_v1';
const VDJ_OFFSETS_STORAGE_KEY = 'crowdpilot_vdj_offsets_v1';

function loadSavedVdjOffsets(): Record<string, number> {
  try {
    const raw = localStorage.getItem(VDJ_OFFSETS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const STARTER_DJ_TRACKS: DjDeckTrack[] = [
  {
    id: 'dj_starter_1',
    title: 'Uptown Funk (Official Video)',
    artist: 'Mark Ronson ft. Bruno Mars',
    durationSec: 270,
    source: 'youtube',
    youtubeId: 'OPf0YbXqDm0',
    streamUrl: 'https://www.youtube.com/watch?v=OPf0YbXqDm0',
    thumbnailUrl: 'https://i.ytimg.com/vi/OPf0YbXqDm0/mqdefault.jpg',
    genre: 'Dance / Funk',
    bpm: 115,
    addedAt: 1,
  },
  {
    id: 'dj_starter_2',
    title: 'Blinding Lights (Official Audio)',
    artist: 'The Weeknd',
    durationSec: 202,
    source: 'youtube',
    youtubeId: 'fHI8X4OXluQ',
    streamUrl: 'https://www.youtube.com/watch?v=fHI8X4OXluQ',
    thumbnailUrl: 'https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg',
    genre: 'Synth-Pop',
    bpm: 171,
    addedAt: 2,
  },
  {
    id: 'dj_starter_3',
    title: 'September (Official HD Video)',
    artist: 'Earth, Wind & Fire',
    durationSec: 215,
    source: 'youtube',
    youtubeId: 'Gs069dndIYk',
    streamUrl: 'https://www.youtube.com/watch?v=Gs069dndIYk',
    thumbnailUrl: 'https://i.ytimg.com/vi/Gs069dndIYk/mqdefault.jpg',
    genre: 'Disco / Classic',
    bpm: 126,
    addedAt: 3,
  },
  {
    id: 'dj_starter_4',
    title: 'Levitating (Official Music Video)',
    artist: 'Dua Lipa',
    durationSec: 230,
    source: 'youtube',
    youtubeId: 'TUVcZfQe-Kw',
    streamUrl: 'https://www.youtube.com/watch?v=TUVcZfQe-Kw',
    thumbnailUrl: 'https://i.ytimg.com/vi/TUVcZfQe-Kw/mqdefault.jpg',
    genre: 'Nu-Disco / Pop',
    bpm: 103,
    addedAt: 4,
  },
];

let djYtApiPromise: Promise<void> | null = null;
function ensureYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (djYtApiPromise) return djYtApiPromise;

  djYtApiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') {
        try {
          prev();
        } catch {}
      }
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
    const poll = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        window.clearInterval(poll);
        resolve();
      }
    }, 200);
  });
  return djYtApiPromise;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function getSourceLabel(source: DjAudioSource): string {
  switch (source) {
    case 'local_file':
      return 'Local File';
    case 'youtube':
      return 'YouTube';
    case 'spotify':
      return 'Spotify';
    case 'amazon_music':
      return 'Amazon Music';
    case 'apple_music':
      return 'Apple Music';
    case 'soundcloud':
      return 'SoundCloud';
    default:
      return 'Audio';
  }
}

function getSourceAccent(source: DjAudioSource): string {
  switch (source) {
    case 'local_file':
      return 'text-cyan-300 border-cyan-500/40 bg-cyan-950/50';
    case 'youtube':
      return 'text-rose-300 border-rose-500/40 bg-rose-950/50';
    case 'spotify':
      return 'text-emerald-300 border-emerald-500/40 bg-emerald-950/50';
    case 'amazon_music':
      return 'text-sky-300 border-sky-500/40 bg-sky-950/50';
    case 'apple_music':
      return 'text-pink-300 border-pink-500/40 bg-pink-950/50';
    case 'soundcloud':
      return 'text-orange-300 border-orange-500/40 bg-orange-950/50';
    default:
      return 'text-neutral-300 border-neutral-700 bg-neutral-900';
  }
}

function isProgrammaticallyMixable(track: DjDeckTrack | null): boolean {
  if (!track) return false;
  if (track.source === 'youtube' && Boolean(track.youtubeId)) return true;
  if (track.source === 'local_file' && Boolean(track.localObjectUrl)) return true;
  return false;
}

function loadInitialPersistedState(): PersistedDjState {
  const defaults: PersistedDjState = {
    playlist: STARTER_DJ_TRACKS,
    deckATrackId: STARTER_DJ_TRACKS[0].id,
    deckBTrackId: STARTER_DJ_TRACKS[1].id,
    deckAVolume: 0.88,
    deckBVolume: 0.88,
    deckAPitch: 1.0,
    deckBPitch: 1.0,
    deckAEq: { low: 0, mid: 0, high: 0 },
    deckBEq: { low: 0, mid: 0, high: 0 },
    deckACueSec: 0,
    deckBCueSec: 0,
    crossfader: 0,
    masterVolume: 0.9,
    autoAdvanceQueue: true,
    cueBookmark: {
      trackId: STARTER_DJ_TRACKS[0].id,
      playlistIndex: 0,
      positionSec: 0,
      deck: 'A',
      title: STARTER_DJ_TRACKS[0].title,
      artist: STARTER_DJ_TRACKS[0].artist,
      updatedAt: Date.now(),
    },
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedDjState>;
    // Drop dead blob URLs from previous browser sessions while keeping metadata so host knows what was loaded
    const restoredPlaylist = Array.isArray(parsed.playlist) && parsed.playlist.length > 0
      ? parsed.playlist.map((t) =>
          t.source === 'local_file' ? { ...t, localObjectUrl: undefined } : t
        )
      : defaults.playlist;

    return {
      ...defaults,
      ...parsed,
      playlist: restoredPlaylist,
      deckAEq: parsed.deckAEq || defaults.deckAEq,
      deckBEq: parsed.deckBEq || defaults.deckBEq,
    };
  } catch {
    return defaults;
  }
}

export const DjDualDeckStudio: React.FC<DjDualDeckStudioProps> = ({
  isActive,
  roomState,
  fadeDurationMs,
  onChangeFadeDurationMs,
  onSwitchMode,
  onTriggerSound,
  onSetMicTalkover,
  onUpdateVdjStage,
  onOpenLicensingGuide,
  onTriggerEmergencyFadeToDj,
  onRequestLibraryTrackLoad,
  workflowMode = 'both',
  onChangeWorkflowMode,
  includeGameShows = true,
  onToggleIncludeGameShows,
  onUpdateSongStatus,
  onSubmitSong,
  onReorderQueue,
  onRemoveSong,
  gameShowsSlot,
  mediaLibrarySlot,
  sundayStudioSlot,
  externalTabRequest = null,
  onLaunchBigScreen,
  onOpenHostCam,
  onOpenAudience,
}) => {
  void onChangeWorkflowMode;
  void onToggleIncludeGameShows;
  const initialRef = useRef<PersistedDjState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialPersistedState();
  }
  const init = initialRef.current;

  // Playlist & Deck track state
  const [playlist, setPlaylist] = useState<DjDeckTrack[]>(init.playlist);
  const [deckATrack, setDeckATrack] = useState<DjDeckTrack | null>(
    () => init.playlist.find((t) => t.id === init.deckATrackId) || init.playlist[0] || null
  );
  const [deckBTrack, setDeckBTrack] = useState<DjDeckTrack | null>(
    () => init.playlist.find((t) => t.id === init.deckBTrackId) || init.playlist[1] || null
  );

  // Transport state
  const [deckAPlaying, setDeckAPlaying] = useState(false);
  const [deckBPlaying, setDeckBPlaying] = useState(false);
  const [deckATime, setDeckATime] = useState(0);
  const [deckBTime, setDeckBTime] = useState(0);
  const [deckADuration, setDeckADuration] = useState(deckATrack?.durationSec || 210);
  const [deckBDuration, setDeckBDuration] = useState(deckBTrack?.durationSec || 210);
  const [deckACueSec, setDeckACueSec] = useState(init.deckACueSec);
  const [deckBCueSec, setDeckBCueSec] = useState(init.deckBCueSec);

  // Mixer state
  const [deckAVolume, setDeckAVolume] = useState(init.deckAVolume);
  const [deckBVolume, setDeckBVolume] = useState(init.deckBVolume);
  const [deckAPitch, setDeckAPitch] = useState(init.deckAPitch);
  const [deckBPitch, setDeckBPitch] = useState(init.deckBPitch);
  const [deckAEq, setDeckAEq] = useState<DeckEqState>(init.deckAEq);
  const [deckBEq, setDeckBEq] = useState<DeckEqState>(init.deckBEq);
  const [deckAStems, setDeckAStems] = useState<DeckStemsState>(() => createDefaultDeckStems());
  const [deckBStems, setDeckBStems] = useState<DeckStemsState>(() => createDefaultDeckStems());
  const [stemsCollapsed, setStemsCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('showdrive_stems_collapsed');
    return saved !== 'false';
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('showdrive_stems_collapsed', String(stemsCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [stemsCollapsed]);
  const deckAStemsRef = useRef<DeckStemsState>(deckAStems);
  deckAStemsRef.current = deckAStems;
  const deckBStemsRef = useRef<DeckStemsState>(deckBStems);
  deckBStemsRef.current = deckBStems;
  const deckAPitchRef = useRef<number>(deckAPitch);
  deckAPitchRef.current = deckAPitch;
  const deckBPitchRef = useRef<number>(deckBPitch);
  deckBPitchRef.current = deckBPitch;
  const [deckAAiStemStatus, setDeckAAiStemStatus] = useState<AiStemProgressState>({
    phase: 'idle',
    progress: 0,
    message: '',
  });
  const [deckBAiStemStatus, setDeckBAiStemStatus] = useState<AiStemProgressState>({
    phase: 'idle',
    progress: 0,
    message: '',
  });
  const [deckAAiStemsActive, setDeckAAiStemsActive] = useState(false);
  const [deckBAiStemsActive, setDeckBAiStemsActive] = useState(false);

  // Beat Grid, Cue-Length Presets, Visual Mode (Beat Grid <-> Frequencies) & 5-Band Auto Room Tuning EQ
  const [deckABeatGrid, setDeckABeatGrid] = useState<DeckBeatGridState>(() =>
    createDefaultDeckBeatGrid(deckATrack?.bpm || 122)
  );
  const [deckBBeatGrid, setDeckBBeatGrid] = useState<DeckBeatGridState>(() =>
    createDefaultDeckBeatGrid(deckBTrack?.bpm || 124)
  );
  const deckABeatGridRef = useRef<DeckBeatGridState>(deckABeatGrid);
  deckABeatGridRef.current = deckABeatGrid;
  const deckBBeatGridRef = useRef<DeckBeatGridState>(deckBBeatGrid);
  deckBBeatGridRef.current = deckBBeatGrid;

  const [deckAPeaks, setDeckAPeaks] = useState<number[] | null>(null);
  const [deckBPeaks, setDeckBPeaks] = useState<number[] | null>(null);
  const bpmCacheRef = useRef<Map<string, { bpm: number; gridOffsetSec: number; peaks: number[] }>>(new Map());
  const tapTimesRef = useRef<{ A: number[]; B: number[] }>({ A: [], B: [] });

  const [visualViewMode, setVisualViewMode] = useState<DeckVisualViewMode>('beat_grid');
  const [roomEq, setRoomEq] = useState<RoomEqProfile>(() => loadRoomEqProfile());
  const roomEqRef = useRef<RoomEqProfile>(roomEq);
  roomEqRef.current = roomEq;
  const [isRoomTuneOpen, setIsRoomTuneOpen] = useState(false);

  const sharedAudioCtxRef = useRef<AudioContext | null>(null);
  const handleDeckTrackEndedRef = useRef<(deck: 'A' | 'B') => void>(() => {});
  const runAutoCrossfadeRef = useRef<(target: 0 | 1) => void>(() => {});
  const lastEndedGuardRef = useRef<{
    A: { trackId: string; at: number };
    B: { trackId: string; at: number };
  }>({
    A: { trackId: '', at: 0 },
    B: { trackId: '', at: 0 },
  });
  const pendingStemUploadDeckRef = useRef<'A' | 'B' | null>(null);
  const [crossfader, setCrossfader] = useState(init.crossfader); // 0 = A, 0.5 = Center, 1 = B
  const [masterVolume, setMasterVolume] = useState(init.masterVolume);
  const [isMasterMuted, setIsMasterMuted] = useState(false);
  const [micTalkover, setMicTalkover] = useState(false);
  const [autoAdvanceQueue, setAutoAdvanceQueue] = useState(init.autoAdvanceQueue);

  // Universal Room Gain-Staging state (synced live across DJ Dual-Deck, Karaoke Deck, Ambient Filler & Stage TVs)
  const [normPrefs, setNormPrefs] = useState<NormalizationPreferences>(() => loadNormalizationPrefs());
  const [trackTrims, setTrackTrims] = useState<Record<string, number>>(() => loadSavedTrackTrims());
  const [deckAGainTelemetry, setDeckAGainTelemetry] = useState<DeckGainTelemetry>({
    rmsDbfs: null,
    autoRmsGainDb: 0,
    limiterReductionDb: 0,
  });
  const [deckBGainTelemetry, setDeckBGainTelemetry] = useState<DeckGainTelemetry>({
    rmsDbfs: null,
    autoRmsGainDb: 0,
    limiterReductionDb: 0,
  });

  useEffect(() => {
    const unsubPrefs = subscribeToNormalizationPrefs((nextPrefs) => setNormPrefs(nextPrefs));
    const unsubTrims = subscribeToTrackTrims((nextTrims) => setTrackTrims(nextTrims));
    return () => {
      unsubPrefs();
      unsubTrims();
    };
  }, []);

  // Continuous Cue Bookmark for Emergency Karaoke <-> DJ Fade
  const [cueBookmark, setCueBookmark] = useState<DjEmergencyCueBookmark | null>(init.cueBookmark);
  const [fadeBanner, setFadeBanner] = useState<{ type: 'info' | 'success' | 'warn'; text: string } | null>(null);
  const [isAutoFading, setIsAutoFading] = useState(false);

  // Auto-dismiss transient studio notifications after 3 seconds
  useEffect(() => {
    if (!fadeBanner) return;
    const t = window.setTimeout(() => setFadeBanner(null), 3000);
    return () => window.clearTimeout(t);
  }, [fadeBanner]);

  // Unified Workflow (DJ / Karaoke / Both / Recording Studio) & Adaptive Bottom Dock state
  type DockTabId = 'rotation' | 'queue' | 'stems_vault' | 'library' | 'url_import' | 'search' | 'sunday_studio' | 'games';
  const [crateTab, setCrateTab] = useState<DockTabId>(() =>
    workflowMode === 'recording' ? 'sunday_studio' : workflowMode === 'dj' ? 'queue' : 'rotation'
  );
  const [dockExpanded, setDockExpanded] = useState(false);

  useEffect(() => {
    if (!externalTabRequest) return;
    if (externalTabRequest.tab === 'sunday_studio' && workflowMode !== 'recording') {
      onChangeWorkflowMode?.('recording');
    } else if (externalTabRequest.tab !== 'sunday_studio' && workflowMode === 'recording') {
      onChangeWorkflowMode?.('both');
    }
    setCrateTab(externalTabRequest.tab);
    if (typeof externalTabRequest.expand === 'boolean') {
      setDockExpanded(externalTabRequest.expand);
    }
  }, [externalTabRequest?.nonce]);
  const [autoFadeToMusicAfterKaraoke, setAutoFadeToMusicAfterKaraoke] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage.getItem('showdrive_auto_fade_to_deck_b');
    return raw === null ? true : raw === '1';
  });
  const autoFadeToMusicRef = useRef<boolean>(autoFadeToMusicAfterKaraoke);
  useEffect(() => {
    autoFadeToMusicRef.current = autoFadeToMusicAfterKaraoke;
    try {
      window.localStorage.setItem('showdrive_auto_fade_to_deck_b', autoFadeToMusicAfterKaraoke ? '1' : '0');
    } catch {}
  }, [autoFadeToMusicAfterKaraoke]);

  const workflowModeRef = useRef<ShowDriveWorkflowMode>(workflowMode);
  workflowModeRef.current = workflowMode;

  const [deckAKaraokeSong, setDeckAKaraokeSong] = useState<SongRequest | null>(null);
  const [deckBKaraokeSong, setDeckBKaraokeSong] = useState<SongRequest | null>(null);
  const deckAKaraokeSongRef = useRef<SongRequest | null>(deckAKaraokeSong);
  deckAKaraokeSongRef.current = deckAKaraokeSong;
  const deckBKaraokeSongRef = useRef<SongRequest | null>(deckBKaraokeSong);
  deckBKaraokeSongRef.current = deckBKaraokeSong;
  const [loadingKaraokeSongId, setLoadingKaraokeSongId] = useState<string | null>(null);

  // Keep bottom dock tab strictly scoped to the active booth workflow mode
  useEffect(() => {
    if (workflowMode === 'recording') {
      if (crateTab !== 'sunday_studio') {
        setCrateTab('sunday_studio');
      }
      return;
    }
    if (crateTab === 'sunday_studio') {
      setCrateTab(workflowMode === 'dj' ? 'queue' : 'rotation');
    } else if (workflowMode === 'dj' && crateTab === 'rotation') {
      setCrateTab('queue');
    } else if (workflowMode === 'karaoke' && (crateTab === 'queue' || crateTab === 'stems_vault')) {
      setCrateTab('rotation');
    } else if (!includeGameShows && crateTab === 'games') {
      setCrateTab(workflowMode === 'karaoke' ? 'rotation' : 'queue');
    }
  }, [workflowMode, includeGameShows, crateTab]);

  const [stemCatalogEntries, setStemCatalogEntries] = useState<SavedStemCatalogEntry[]>([]);
  const [autoSaveAiSplits, setAutoSaveAiSplits] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const raw = window.localStorage.getItem('showdrive_autosave_ai_stems');
    return raw === null ? true : raw === '1';
  });
  const autoSaveAiSplitsRef = useRef<boolean>(autoSaveAiSplits);
  useEffect(() => {
    autoSaveAiSplitsRef.current = autoSaveAiSplits;
    try {
      window.localStorage.setItem('showdrive_autosave_ai_stems', autoSaveAiSplits ? '1' : '0');
    } catch {}
  }, [autoSaveAiSplits]);
  const [savingStemsDeck, setSavingStemsDeck] = useState<'A' | 'B' | null>(null);
  const [loadingVaultKey, setLoadingVaultKey] = useState<string | null>(null);

  const stemCatalogByKey = useMemo(() => {
    const map = new Map<string, SavedStemCatalogEntry>();
    for (const entry of stemCatalogEntries) {
      map.set(entry.cacheKey, entry);
    }
    return map;
  }, [stemCatalogEntries]);
  const stemCatalogByKeyRef = useRef<Map<string, SavedStemCatalogEntry>>(stemCatalogByKey);
  stemCatalogByKeyRef.current = stemCatalogByKey;

  useEffect(() => {
    let active = true;
    const refresh = () => {
      listStemCatalogEntries().then((list) => {
        if (active) setStemCatalogEntries(list);
      });
    };
    refresh();
    const unsub = subscribeToStemCatalog(refresh);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const [urlInput, setUrlInput] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!importFeedback) return;
    const t = window.setTimeout(() => setImportFeedback(null), 3000);
    return () => window.clearTimeout(t);
  }, [importFeedback]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<StreamingPlaylistItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [matchingTrackId, setMatchingTrackId] = useState<string | null>(null);

  // Hardware MIDI state
  const [isMidiModalOpen, setIsMidiModalOpen] = useState(false);
  const [midiDevices, setMidiDevices] = useState<ConnectedMidiDevice[]>(() =>
    midiControllerEngine.getConnectedDevices()
  );

  // VDJ (Video DJ) Official Release Music Video Preview Screen state
  const [vdjOpen, setVdjOpen] = useState(false);
  const [vdjExpanded, setVdjExpanded] = useState(false);
  const [vdjBroadcastToStage, setVdjBroadcastToStage] = useState(false);
  const [vdjMuted, setVdjMuted] = useState(true); // Default muted so VDJ visuals don't clash with Deck A/B audio
  const [vdjVolume, setVdjVolume] = useState(0.85);
  const [vdjPlaying, setVdjPlaying] = useState(false);
  const [vdjCurrentTime, setVdjCurrentTime] = useState(0);
  const [vdjDuration, setVdjDuration] = useState(210);
  const [vdjSyncToActiveDeck, setVdjSyncToActiveDeck] = useState(true);
  const [vdjSourceDeck, setVdjSourceDeck] = useState<'A' | 'B' | 'manual'>('A');
  const [vdjActiveVideo, setVdjActiveVideo] = useState<StreamingPlaylistItem | null>(null);
  const [vdjCandidates, setVdjCandidates] = useState<StreamingPlaylistItem[]>([]);
  const [vdjLoading, setVdjLoading] = useState(false);
  const [vdjError, setVdjError] = useState<string | null>(null);
  const [vdjManualQuery, setVdjManualQuery] = useState('');
  const [vdjOffsets, setVdjOffsets] = useState<Record<string, number>>(() => loadSavedVdjOffsets());
  const vdjMountRef = useRef<HTMLDivElement | null>(null);
  const vdjPlayerRef = useRef<YTPlayerMinimal | null>(null);
  const vdjReadyRef = useRef(false);
  const vdjLoadedIdRef = useRef<string | null>(null);
  const vdjCacheRef = useRef<Map<string, StreamingPlaylistItem[]>>(new Map());
  const vdjLastSyncedTrackIdRef = useRef<string | null>(null);
  const vdjMutedRef = useRef(vdjMuted);
  vdjMutedRef.current = vdjMuted;
  const vdjVolumeRef = useRef(vdjVolume);
  vdjVolumeRef.current = vdjVolume;
  const vdjBroadcastRef = useRef(vdjBroadcastToStage);
  vdjBroadcastRef.current = vdjBroadcastToStage;
  const vdjActiveVideoRef = useRef(vdjActiveVideo);
  vdjActiveVideoRef.current = vdjActiveVideo;
  const vdjOffsetsRef = useRef(vdjOffsets);
  vdjOffsetsRef.current = vdjOffsets;
  const handleToggleTopVdjButtonRef = useRef<() => void>(() => {});

  // Persistent Local Music Folder (File System Access API + IndexedDB) state
  const [savedFolderInfo, setSavedFolderInfo] = useState<SavedFolderInfo | null>(null);
  const [mountedFolderName, setMountedFolderName] = useState<string | null>(null);
  const [isRestoringFolder, setIsRestoringFolder] = useState(false);
  const [folderScanProgress, setFolderScanProgress] = useState<FolderScanProgress | null>(null);
  const folderScanCancelRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const [showBoothGuide, setShowBoothGuide] = useState(false);

  // Lazy local media handles/files registry (supports 50,000+ local tracks with minimal RAM)
  const localMediaRegistryRef = useRef<Map<string, File | FileSystemFileHandle>>(new Map());
  const localNameRegistryRef = useRef<Map<string, File | FileSystemFileHandle>>(new Map());
  const deckABlobUrlRef = useRef<string | null>(null);
  const deckBBlobUrlRef = useRef<string | null>(null);
  const deckALoadTokenRef = useRef(0);
  const deckBLoadTokenRef = useRef(0);
  const [localRegistryVersion, setLocalRegistryVersion] = useState(0);

  // DJ Crate Search, Source Filter & Pagination (keeps 50,000+ track crate instant on older PCs)
  const CRATE_PAGE_SIZE = 100;
  const [crateSearchQuery, setCrateSearchQuery] = useState('');
  const deferredCrateSearchQuery = useDeferredValue(crateSearchQuery);
  const [crateSourceFilter, setCrateSourceFilter] = useState<'all' | 'local' | 'streaming'>('all');
  const [cratePage, setCratePage] = useState(1);

  // Cue precision, pending seek & visual confirmation state
  const pendingSeekARef = useRef<number | null>(null);
  const pendingSeekBRef = useRef<number | null>(null);
  const cuePreviewActiveRef = useRef<{ A: boolean; B: boolean }>({ A: false, B: false });
  const [cueSetFlash, setCueSetFlash] = useState<{ deck: 'A' | 'B'; sec: number } | null>(null);
  const cueSetFlashTimerRef = useRef<number | null>(null);

  // VDJ Live-Deck Safeguard alert (prevents hijacking an actively playing audio deck)
  const [vdjSafeguardNotice, setVdjSafeguardNotice] = useState<{
    message: string;
    idleDeck?: 'A' | 'B';
  } | null>(null);

  useEffect(() => {
    if (!vdjSafeguardNotice) return;
    const t = window.setTimeout(() => setVdjSafeguardNotice(null), 3000);
    return () => window.clearTimeout(t);
  }, [vdjSafeguardNotice]);

  const activeVdjOffsetKey =
    vdjActiveVideo?.youtubeId ||
    (vdjSourceDeck === 'A' ? deckATrack?.id : vdjSourceDeck === 'B' ? deckBTrack?.id : null) ||
    '';
  const currentVdjOffsetSec = activeVdjOffsetKey ? vdjOffsets[activeVdjOffsetKey] || 0 : 0;

  const updateCurrentVdjOffset = useCallback(
    (nextOffsetSec: number) => {
      if (!activeVdjOffsetKey) return;
      const clamped = Math.max(-30, Math.min(30, Math.round(nextOffsetSec)));
      setVdjOffsets((prev) => {
        const next = { ...prev, [activeVdjOffsetKey]: clamped };
        try {
          localStorage.setItem(VDJ_OFFSETS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      // Also reflect offset immediately if synced to a deck
      if (vdjSyncToActiveDeck && vdjPlayerRef.current && vdjReadyRef.current) {
        const deckTime =
          vdjSourceDeck === 'A'
            ? stateRef.current.deckATime
            : vdjSourceDeck === 'B'
              ? stateRef.current.deckBTime
              : stateRef.current.crossfader <= 0.5
                ? stateRef.current.deckATime
                : stateRef.current.deckBTime;
        const shifted = Math.max(0, Math.floor(deckTime + clamped));
        try {
          vdjPlayerRef.current.seekTo(shifted, true);
          setVdjCurrentTime(shifted);
          if (vdjBroadcastRef.current && vdjActiveVideoRef.current?.youtubeId && onUpdateVdjStage) {
            onUpdateVdjStage({
              active: true,
              mode: 'vdj',
              youtubeId: vdjActiveVideoRef.current.youtubeId,
              streamUrl: null,
              title: vdjActiveVideoRef.current.title,
              artist: vdjActiveVideoRef.current.artist,
              singerName: '',
              keyShift: 0,
              channelLabel: vdjActiveVideoRef.current.genre || '',
              isPlaying: vdjPlaying,
              positionSec: shifted,
              videoOffsetSec: clamped,
            });
          }
        } catch {}
      }
    },
    [activeVdjOffsetKey, vdjSyncToActiveDeck, vdjSourceDeck, vdjPlaying, onUpdateVdjStage]
  );

  const pushVdjStageState = useCallback(
    (override?: Partial<VdjStageState>) => {
      if (!onUpdateVdjStage) return;
      const video = vdjActiveVideoRef.current;
      const activeFlag = override?.active !== undefined ? override.active : vdjBroadcastRef.current && Boolean(video?.youtubeId);
      if (!activeFlag || !video?.youtubeId) {
        onUpdateVdjStage({ active: false, isPlaying: false });
        return;
      }
      let livePos = override?.positionSec;
      if (livePos === undefined) {
        try {
          const cur = vdjPlayerRef.current && vdjReadyRef.current ? vdjPlayerRef.current.getCurrentTime() : vdjCurrentTime;
          livePos = Number.isFinite(cur) ? Math.floor(cur) : vdjCurrentTime;
        } catch {
          livePos = vdjCurrentTime;
        }
      }
      const offsetVal = vdjOffsetsRef.current[video.youtubeId] || 0;
      onUpdateVdjStage({
        active: true,
        mode: 'vdj',
        youtubeId: video.youtubeId,
        streamUrl: null,
        title: video.title,
        artist: video.artist,
        singerName: '',
        keyShift: 0,
        channelLabel: video.genre || '',
        isPlaying: override?.isPlaying !== undefined ? override.isPlaying : vdjPlaying,
        positionSec: Math.max(0, Math.floor(livePos || 0)),
        videoOffsetSec: override?.videoOffsetSec !== undefined ? override.videoOffsetSec : offsetVal,
      });
    },
    [onUpdateVdjStage, vdjCurrentTime, vdjPlaying]
  );

  // Media element & player refs
  const audioARef = useRef<HTMLAudioElement | null>(null);
  const audioBRef = useRef<HTMLAudioElement | null>(null);
  const webAudioARef = useRef<WebAudioDeckNodes | null>(null);
  const webAudioBRef = useRef<WebAudioDeckNodes | null>(null);
  const ytMountARef = useRef<HTMLDivElement | null>(null);
  const ytMountBRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerARef = useRef<YTPlayerMinimal | null>(null);
  const ytPlayerBRef = useRef<YTPlayerMinimal | null>(null);
  const ytReadyARef = useRef(false);
  const ytReadyBRef = useRef(false);
  const ytLoadedIdARef = useRef<string | null>(null);
  const ytLoadedIdBRef = useRef<string | null>(null);
  const pendingStartARef = useRef<{ autoplay: boolean; startSec: number } | null>(null);
  const pendingStartBRef = useRef<{ autoplay: boolean; startSec: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fadeMultiplierARef = useRef(1);
  const fadeMultiplierBRef = useRef(1);
  const activeFadeIntervalRef = useRef<number | null>(null);
  const autoCrossfadeIntervalRef = useRef<number | null>(null);

  // Latest-value refs for event handlers & MIDI callbacks
  const stateRef = useRef({
    playlist,
    deckATrack,
    deckBTrack,
    deckAPlaying,
    deckBPlaying,
    deckATime,
    deckBTime,
    deckAVolume,
    deckBVolume,
    deckACueSec,
    deckBCueSec,
    crossfader,
    masterVolume,
    isMasterMuted,
    micTalkover,
    autoAdvanceQueue,
    cueBookmark,
    fadeDurationMs,
    isActive,
    normPrefs,
    trackTrims,
  });
  stateRef.current = {
    playlist,
    deckATrack,
    deckBTrack,
    deckAPlaying,
    deckBPlaying,
    deckATime,
    deckBTime,
    deckAVolume,
    deckBVolume,
    deckACueSec,
    deckBCueSec,
    crossfader,
    masterVolume,
    isMasterMuted,
    micTalkover,
    autoAdvanceQueue,
    cueBookmark,
    fadeDurationMs,
    isActive,
    normPrefs,
    trackTrims,
  };

  // Persist DJ studio state to localStorage (debounced slightly via effect)
  useEffect(() => {
    try {
      const payload: PersistedDjState = {
        playlist: playlist.slice(0, 120).map((t) =>
          t.source === 'local_file' ? { ...t, localObjectUrl: undefined } : t
        ),
        deckATrackId: deckATrack?.id || null,
        deckBTrackId: deckBTrack?.id || null,
        deckAVolume,
        deckBVolume,
        deckAPitch,
        deckBPitch,
        deckAEq,
        deckBEq,
        deckACueSec,
        deckBCueSec,
        crossfader,
        masterVolume,
        autoAdvanceQueue,
        cueBookmark,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }, [
    playlist,
    deckATrack?.id,
    deckBTrack?.id,
    deckAVolume,
    deckBVolume,
    deckAPitch,
    deckBPitch,
    deckAEq,
    deckBEq,
    deckACueSec,
    deckBCueSec,
    crossfader,
    masterVolume,
    autoAdvanceQueue,
    cueBookmark,
  ]);

  // Compute static gain-staging trim (dB) for a Web Audio local deck
  const computeDeckStaticTrimDb = useCallback(
    (track: DjDeckTrack | null, prefs: NormalizationPreferences, trims: Record<string, number>) => {
      if (!track || !prefs.enabled) return 0;
      const profile = getUniversalSourceGainProfile(track, false);
      const targetCfg = LOUDNESS_TARGETS[prefs.targetPreset] || LOUDNESS_TARGETS.standard_14;
      const eraTrim = estimateUniversalEraGenreTrimDb(track);
      const trackKey = getUniversalTrackNormalizationKey(track, track.youtubeId || null);
      const trackTrim = trackKey ? trims[trackKey] || 0 : 0;
      return profile.baselineTrimDb + eraTrim + targetCfg.headroomBoostDb + (prefs.roomTrimDb ?? 0) + trackTrim;
    },
    []
  );

  // Reset per-deck RMS auto-leveler when loaded track changes
  useEffect(() => {
    if (webAudioARef.current) webAudioARef.current.smoothedRmsGainDb = 0;
    setDeckAGainTelemetry({ rmsDbfs: null, autoRmsGainDb: 0, limiterReductionDb: 0 });
  }, [deckATrack?.id]);

  useEffect(() => {
    if (webAudioBRef.current) webAudioBRef.current.smoothedRmsGainDb = 0;
    setDeckBGainTelemetry({ rmsDbfs: null, autoRmsGainDb: 0, limiterReductionDb: 0 });
  }, [deckBTrack?.id]);

  // Compute equal-power crossfader gains for Deck A & Deck B
  const computeEffectiveGains = useCallback(() => {
    const s = stateRef.current;
    const master = s.isMasterMuted ? 0 : s.masterVolume;
    const talkDuck = s.micTalkover ? 0.2 : 1.0;
    const xfA = Math.cos((s.crossfader * Math.PI) / 2);
    const xfB = Math.sin((s.crossfader * Math.PI) / 2);
    const gainA = Math.max(0, Math.min(1, s.deckAVolume * xfA * master * talkDuck * fadeMultiplierARef.current));
    const gainB = Math.max(0, Math.min(1, s.deckBVolume * xfB * master * talkDuck * fadeMultiplierBRef.current));
    return { gainA, gainB };
  }, []);

  // Cancel any in-flight auto-crossfade or emergency fade interval so manual actions are never overridden
  const cancelAutoFades = useCallback((resetMultipliers: boolean = true) => {
    if (autoCrossfadeIntervalRef.current) {
      window.clearInterval(autoCrossfadeIntervalRef.current);
      autoCrossfadeIntervalRef.current = null;
    }
    if (resetMultipliers) {
      if (activeFadeIntervalRef.current) {
        window.clearInterval(activeFadeIntervalRef.current);
        activeFadeIntervalRef.current = null;
      }
      fadeMultiplierARef.current = 1;
      fadeMultiplierBRef.current = 1;
      setIsAutoFading(false);
    }
  }, []);

  // Ensure a deck starting playback is actually audible (un-cuts crossfader when opposite deck is idle,
  // restores zeroed channel fader, and clears stale fade multipliers)
  const ensureDeckAudibleOnPlay = useCallback(
    (deck: 'A' | 'B', opts?: { preserveFadeMultiplier?: boolean }) => {
      cancelAutoFades(!opts?.preserveFadeMultiplier);
      const s = stateRef.current;
      const otherPlaying = deck === 'A' ? s.deckBPlaying : s.deckAPlaying;

      if (!otherPlaying) {
        if (deck === 'A' && s.crossfader >= 0.85) {
          stateRef.current.crossfader = 0;
          setCrossfader(0);
        } else if (deck === 'B' && s.crossfader <= 0.15) {
          stateRef.current.crossfader = 1;
          setCrossfader(1);
        }
      }

      if (deck === 'A' && s.deckAVolume <= 0.01) {
        stateRef.current.deckAVolume = 0.88;
        setDeckAVolume(0.88);
      } else if (deck === 'B' && s.deckBVolume <= 0.01) {
        stateRef.current.deckBVolume = 0.88;
        setDeckBVolume(0.88);
      }
    },
    [cancelAutoFades]
  );

  // Apply real gains + Universal Gain Staging to HTML5 Web Audio nodes & YouTube Players
  const applyLiveAudioGains = useCallback(() => {
    const { gainA, gainB } = computeEffectiveGains();
    const s = stateRef.current;
    const prefs = s.normPrefs;
    const trims = s.trackTrims;
    const limiterOn = prefs.enabled && prefs.limiterEnabled;

    // Deck A Local / Web Audio
    if (webAudioARef.current) {
      if (audioARef.current) {
        audioARef.current.muted = false;
        audioARef.current.volume = 1;
      }
      const nodes = webAudioARef.current;
      if (nodes.ctx.state === 'suspended' && s.deckAPlaying) {
        nodes.ctx.resume().catch(() => {});
      }
      const now = nodes.ctx.currentTime;
      const staticTrimDb = computeDeckStaticTrimDb(s.deckATrack, prefs, trims);
      const totalTrimDb = prefs.enabled
        ? Math.max(-12, Math.min(12, staticTrimDb + nodes.smoothedRmsGainDb))
        : 0;
      const trimGainVal = prefs.enabled ? dbToLinearGain(totalTrimDb) : 1.0;
      nodes.inputTrimGain.gain.cancelScheduledValues(now);
      nodes.gainNode.gain.cancelScheduledValues(now);
      if (nodes.ctx.state !== 'running') {
        nodes.inputTrimGain.gain.setValueAtTime(trimGainVal, now);
        nodes.gainNode.gain.setValueAtTime(gainA, now);
      } else {
        nodes.inputTrimGain.gain.setTargetAtTime(trimGainVal, now, 0.04);
        nodes.gainNode.gain.setTargetAtTime(gainA, now, 0.02);
      }
      nodes.limiter.threshold.setValueAtTime(limiterOn ? -2.0 : 0, now);
      nodes.limiter.ratio.setValueAtTime(limiterOn ? 12 : 1, now);
    } else if (audioARef.current) {
      const keyA = getUniversalTrackNormalizationKey(s.deckATrack, null);
      const stagedA = computeUniversalStagedVolume({
        masterVolume: Math.round(gainA * 100),
        isMuted: s.isMasterMuted || gainA <= 0.001,
        prefs,
        track: s.deckATrack,
        hasYoutubeId: false,
        trackTrimDb: keyA ? trims[keyA] || 0 : 0,
        useWebAudioEngine: false,
      });
      audioARef.current.muted = s.isMasterMuted || gainA <= 0.001;
      audioARef.current.volume = Math.max(0, Math.min(1, stagedA.effectiveOutputPercent / 100));
    }

    // Deck B Local / Web Audio
    if (webAudioBRef.current) {
      if (audioBRef.current) {
        audioBRef.current.muted = false;
        audioBRef.current.volume = 1;
      }
      const nodes = webAudioBRef.current;
      if (nodes.ctx.state === 'suspended' && s.deckBPlaying) {
        nodes.ctx.resume().catch(() => {});
      }
      const now = nodes.ctx.currentTime;
      const staticTrimDb = computeDeckStaticTrimDb(s.deckBTrack, prefs, trims);
      const totalTrimDb = prefs.enabled
        ? Math.max(-12, Math.min(12, staticTrimDb + nodes.smoothedRmsGainDb))
        : 0;
      const trimGainVal = prefs.enabled ? dbToLinearGain(totalTrimDb) : 1.0;
      nodes.inputTrimGain.gain.cancelScheduledValues(now);
      nodes.gainNode.gain.cancelScheduledValues(now);
      if (nodes.ctx.state !== 'running') {
        nodes.inputTrimGain.gain.setValueAtTime(trimGainVal, now);
        nodes.gainNode.gain.setValueAtTime(gainB, now);
      } else {
        nodes.inputTrimGain.gain.setTargetAtTime(trimGainVal, now, 0.04);
        nodes.gainNode.gain.setTargetAtTime(gainB, now, 0.02);
      }
      nodes.limiter.threshold.setValueAtTime(limiterOn ? -2.0 : 0, now);
      nodes.limiter.ratio.setValueAtTime(limiterOn ? 12 : 1, now);
    } else if (audioBRef.current) {
      const keyB = getUniversalTrackNormalizationKey(s.deckBTrack, null);
      const stagedB = computeUniversalStagedVolume({
        masterVolume: Math.round(gainB * 100),
        isMuted: s.isMasterMuted || gainB <= 0.001,
        prefs,
        track: s.deckBTrack,
        hasYoutubeId: false,
        trackTrimDb: keyB ? trims[keyB] || 0 : 0,
        useWebAudioEngine: false,
      });
      audioBRef.current.muted = s.isMasterMuted || gainB <= 0.001;
      audioBRef.current.volume = Math.max(0, Math.min(1, stagedB.effectiveOutputPercent / 100));
    }

    // Deck A YouTube (only touch YT player when Deck A actually holds a YouTube track)
    if (s.deckATrack?.source === 'youtube' && ytPlayerARef.current && ytReadyARef.current) {
      try {
        const keyA = getUniversalTrackNormalizationKey(s.deckATrack, s.deckATrack?.youtubeId || null);
        const stagedYtA = computeUniversalStagedVolume({
          masterVolume: Math.round(gainA * 100),
          isMuted: s.isMasterMuted || gainA <= 0.001,
          prefs,
          track: s.deckATrack,
          hasYoutubeId: true,
          trackTrimDb: keyA ? trims[keyA] || 0 : 0,
          useWebAudioEngine: false,
        });
        if (s.isMasterMuted || stagedYtA.effectiveOutputPercent <= 0) {
          ytPlayerARef.current.setVolume(0);
          ytPlayerARef.current.mute?.();
        } else {
          ytPlayerARef.current.unMute?.();
          ytPlayerARef.current.setVolume(stagedYtA.effectiveOutputPercent);
        }
      } catch {}
    }

    // Deck B YouTube (only touch YT player when Deck B actually holds a YouTube track)
    if (s.deckBTrack?.source === 'youtube' && ytPlayerBRef.current && ytReadyBRef.current) {
      try {
        const keyB = getUniversalTrackNormalizationKey(s.deckBTrack, s.deckBTrack?.youtubeId || null);
        const stagedYtB = computeUniversalStagedVolume({
          masterVolume: Math.round(gainB * 100),
          isMuted: s.isMasterMuted || gainB <= 0.001,
          prefs,
          track: s.deckBTrack,
          hasYoutubeId: true,
          trackTrimDb: keyB ? trims[keyB] || 0 : 0,
          useWebAudioEngine: false,
        });
        if (s.isMasterMuted || stagedYtB.effectiveOutputPercent <= 0) {
          ytPlayerBRef.current.setVolume(0);
          ytPlayerBRef.current.mute?.();
        } else {
          ytPlayerBRef.current.unMute?.();
          ytPlayerBRef.current.setVolume(stagedYtB.effectiveOutputPercent);
        }
      } catch {}
    }
  }, [computeEffectiveGains, computeDeckStaticTrimDb]);

  // Keep gains synced whenever mixer sliders, tracks, or universal room gain settings change
  useEffect(() => {
    applyLiveAudioGains();
  }, [
    deckAVolume,
    deckBVolume,
    crossfader,
    masterVolume,
    isMasterMuted,
    micTalkover,
    normPrefs,
    trackTrims,
    deckATrack?.id,
    deckBTrack?.id,
    applyLiveAudioGains,
  ]);

  // Attach Web Audio Gain-Staging + 3-Band EQ + RMS Analyser + Brickwall Limiter graph to HTML5 <audio> on first play
  const ensureWebAudioGraph = useCallback((deck: 'A' | 'B') => {
    const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
    const nodesRef = deck === 'A' ? webAudioARef : webAudioBRef;
    const eq = deck === 'A' ? deckAEq : deckBEq;
    if (!audioEl) return;

    if (nodesRef.current) {
      audioEl.muted = false;
      audioEl.volume = 1;
      if (nodesRef.current.ctx.state === 'suspended') {
        nodesRef.current.ctx.resume().then(() => applyLiveAudioGains()).catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!sharedAudioCtxRef.current || sharedAudioCtxRef.current.state === 'closed') {
        sharedAudioCtxRef.current = new AudioCtx();
      }
      const ctx = sharedAudioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => applyLiveAudioGains()).catch(() => {});
      }
      audioEl.muted = false;
      audioEl.volume = 1;
      const source = ctx.createMediaElementSource(audioEl);

      const inputTrimGain = ctx.createGain();
      inputTrimGain.gain.value = 1.0;

      const stemMatrix = createWebAudioStemMatrix(ctx);
      stemMatrix.applyState(deck === 'A' ? deckAStemsRef.current : deckBStemsRef.current);

      const aiStemPlayer = new AiStemDeckPlayer(ctx, () => {
        handleDeckTrackEndedRef.current(deck);
      });
      aiStemPlayer.setPlaybackRate(deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current);

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowshelf';
      lowFilter.frequency.value = 180;
      lowFilter.gain.value = eq.low;

      const midFilter = ctx.createBiquadFilter();
      midFilter.type = 'peaking';
      midFilter.frequency.value = 1000;
      midFilter.Q.value = 1.0;
      midFilter.gain.value = eq.mid;

      const highFilter = ctx.createBiquadFilter();
      highFilter.type = 'highshelf';
      highFilter.frequency.value = 4500;
      highFilter.gain.value = eq.high;

      // 5-Band Auto Room Tuning Acoustic Correction EQ (63Hz, 160Hz, 500Hz, 2kHz, 8kHz)
      const activeRoomEq = roomEqRef.current;
      const roomEqFilters: BiquadFilterNode[] = ROOM_EQ_BANDS.map((spec, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = spec.type;
        f.frequency.value = spec.frequency;
        f.Q.value = spec.q;
        f.gain.value = activeRoomEq.enabled ? activeRoomEq.bandsDb[idx] : 0;
        return f;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.85;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.0;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;

      const gainNode = ctx.createGain();
      gainNode.gain.value = 0.85;

      // Both Live STFT Spectral Matrix (from <audio>) and Studio AI 5-Stem Player
      // feed cleanly into inputTrimGain -> 3-Band EQ -> 5-Band Room EQ -> RTA/RMS Analyser -> Limiter -> Fader -> Output
      source.connect(stemMatrix.input);
      stemMatrix.output.connect(inputTrimGain);
      aiStemPlayer.output.connect(inputTrimGain);
      inputTrimGain.connect(lowFilter);
      lowFilter.connect(midFilter);
      midFilter.connect(highFilter);
      let chainTail: AudioNode = highFilter;
      for (const rf of roomEqFilters) {
        chainTail.connect(rf);
        chainTail = rf;
      }
      chainTail.connect(analyser);
      analyser.connect(limiter);
      limiter.connect(gainNode);
      gainNode.connect(ctx.destination);

      nodesRef.current = {
        ctx,
        source,
        inputTrimGain,
        stemMatrix,
        aiStemPlayer,
        lowFilter,
        midFilter,
        highFilter,
        roomEqFilters,
        analyser,
        limiter,
        gainNode,
        timeDomainBuffer: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
        smoothedRmsGainDb: 0,
      };
      applyLiveAudioGains();
    } catch {
      // Fallback gracefully to direct HTMLAudioElement.volume
    }
  }, [deckAEq, deckBEq, deckAStems, deckBStems, deckAPitch, deckBPitch, applyLiveAudioGains]);

  // Apply live 5-Band Auto Room Tuning EQ updates cleanly to both Deck A & Deck B Web Audio chains
  useEffect(() => {
    const applyToNodes = (nodes: WebAudioDeckNodes | null) => {
      if (!nodes?.roomEqFilters) return;
      const now = nodes.ctx.currentTime;
      nodes.roomEqFilters.forEach((f, idx) => {
        const targetDb = roomEq.enabled ? roomEq.bandsDb[idx] ?? 0 : 0;
        f.gain.setTargetAtTime(targetDb, now, 0.03);
      });
    };
    applyToNodes(webAudioARef.current);
    applyToNodes(webAudioBRef.current);
  }, [roomEq]);

  // Real-time Web Audio RMS Auto-Leveling loop for Deck A & Deck B local tracks
  useEffect(() => {
    if (!normPrefs.enabled || (!deckAPlaying && !deckBPlaying)) return;

    const sampleDeckRms = (
      nodes: WebAudioDeckNodes | null,
      track: DjDeckTrack | null,
      isPlaying: boolean,
      setTelemetry: React.Dispatch<React.SetStateAction<DeckGainTelemetry>>
    ) => {
      if (!nodes || !track || track.source !== 'local_file' || !isPlaying) return;
      const s = stateRef.current;
      const targetCfg = LOUDNESS_TARGETS[s.normPrefs.targetPreset] || LOUDNESS_TARGETS.standard_14;

      nodes.analyser.getFloatTimeDomainData(nodes.timeDomainBuffer);
      let sumSquares = 0;
      for (let i = 0; i < nodes.timeDomainBuffer.length; i++) {
        const sample = nodes.timeDomainBuffer[i];
        sumSquares += sample * sample;
      }
      const rms = Math.sqrt(sumSquares / nodes.timeDomainBuffer.length);
      const rmsDbfs = rms > 1e-6 ? 20 * Math.log10(rms) : -90;

      // Ignore silent intros/breaks so noise floor is never boosted
      if (rmsDbfs > -48) {
        const errorDb = targetCfg.targetRmsDbfs - rmsDbfs;
        const clampedTargetAutoDb = Math.max(-6, Math.min(6, errorDb));
        const alpha = clampedTargetAutoDb < nodes.smoothedRmsGainDb ? 0.18 : 0.06;
        nodes.smoothedRmsGainDb += (clampedTargetAutoDb - nodes.smoothedRmsGainDb) * alpha;
      }

      const staticTrimDb = computeDeckStaticTrimDb(track, s.normPrefs, s.trackTrims);
      const totalTrimDb = Math.max(-12, Math.min(12, staticTrimDb + nodes.smoothedRmsGainDb));
      nodes.inputTrimGain.gain.setTargetAtTime(dbToLinearGain(totalTrimDb), nodes.ctx.currentTime, 0.08);

      const reductionDb = Number.isFinite(nodes.limiter.reduction) ? nodes.limiter.reduction : 0;
      setTelemetry({
        rmsDbfs: rmsDbfs > -80 ? Math.round(rmsDbfs * 10) / 10 : null,
        autoRmsGainDb: Math.round(nodes.smoothedRmsGainDb * 10) / 10,
        limiterReductionDb: Math.round(reductionDb * 10) / 10,
      });
    };

    const timer = window.setInterval(() => {
      const s = stateRef.current;
      if (!s.normPrefs.enabled) return;
      sampleDeckRms(webAudioARef.current, s.deckATrack, s.deckAPlaying, setDeckAGainTelemetry);
      sampleDeckRms(webAudioBRef.current, s.deckBTrack, s.deckBPlaying, setDeckBGainTelemetry);
    }, 220);

    return () => window.clearInterval(timer);
  }, [normPrefs.enabled, deckAPlaying, deckBPlaying, computeDeckStaticTrimDb]);

  // Apply 3-band EQ changes live
  useEffect(() => {
    if (webAudioARef.current) {
      const now = webAudioARef.current.ctx.currentTime;
      webAudioARef.current.lowFilter.gain.setTargetAtTime(deckAEq.low, now, 0.02);
      webAudioARef.current.midFilter.gain.setTargetAtTime(deckAEq.mid, now, 0.02);
      webAudioARef.current.highFilter.gain.setTargetAtTime(deckAEq.high, now, 0.02);
    }
  }, [deckAEq]);

  useEffect(() => {
    if (webAudioBRef.current) {
      const now = webAudioBRef.current.ctx.currentTime;
      webAudioBRef.current.lowFilter.gain.setTargetAtTime(deckBEq.low, now, 0.02);
      webAudioBRef.current.midFilter.gain.setTargetAtTime(deckBEq.mid, now, 0.02);
      webAudioBRef.current.highFilter.gain.setTargetAtTime(deckBEq.high, now, 0.02);
    }
  }, [deckBEq]);

  // Apply real-time 5-Stem Separation Matrix & Studio AI Stem Player updates for Deck A & Deck B
  useEffect(() => {
    if (webAudioARef.current) {
      webAudioARef.current.stemMatrix.applyState(deckAStems);
      if (webAudioARef.current.aiStemPlayer.hasStems()) {
        webAudioARef.current.aiStemPlayer.applyStemState(deckAStems);
      }
    }
  }, [deckAStems]);

  useEffect(() => {
    if (webAudioBRef.current) {
      webAudioBRef.current.stemMatrix.applyState(deckBStems);
      if (webAudioBRef.current.aiStemPlayer.hasStems()) {
        webAudioBRef.current.aiStemPlayer.applyStemState(deckBStems);
      }
    }
  }, [deckBStems]);

  // Apply pitch/playbackRate changes to both HTML5 audio elements and Studio AI Stem Players
  useEffect(() => {
    if (audioARef.current) audioARef.current.playbackRate = deckAPitch;
    if (webAudioARef.current?.aiStemPlayer.hasStems()) {
      webAudioARef.current.aiStemPlayer.setPlaybackRate(deckAPitch);
    }
  }, [deckAPitch]);

  useEffect(() => {
    if (audioBRef.current) audioBRef.current.playbackRate = deckBPitch;
    if (webAudioBRef.current?.aiStemPlayer.hasStems()) {
      webAudioBRef.current.aiStemPlayer.setPlaybackRate(deckBPitch);
    }
  }, [deckBPitch]);

  // Save current cue bookmark helper
  const recordCueBookmark = useCallback((deck: 'A' | 'B', track: DjDeckTrack, posSec: number) => {
    const list = stateRef.current.playlist;
    const idx = Math.max(0, list.findIndex((t) => t.id === track.id));
    const nextBookmark: DjEmergencyCueBookmark = {
      trackId: track.id,
      playlistIndex: idx,
      positionSec: Math.max(0, Math.floor(posSec)),
      deck,
      title: track.title,
      artist: track.artist,
      updatedAt: Date.now(),
    };
    stateRef.current.cueBookmark = nextBookmark;
    setCueBookmark(nextBookmark);
    try {
      window.dispatchEvent(new CustomEvent('crowdpilot:dj-cue-updated', { detail: nextBookmark }));
    } catch {}
  }, []);

  // Cleanly tear down a deck's YouTube IFrame player when switching that deck to a Local File
  // so a hidden starter YouTube video can never accidentally resume audio in the background.
  const destroyDeckYouTubePlayer = useCallback((deck: 'A' | 'B') => {
    const playerRef = deck === 'A' ? ytPlayerARef : ytPlayerBRef;
    const readyRef = deck === 'A' ? ytReadyARef : ytReadyBRef;
    const loadedRef = deck === 'A' ? ytLoadedIdARef : ytLoadedIdBRef;
    const pendingRef = deck === 'A' ? pendingStartARef : pendingStartBRef;
    const mountRef = deck === 'A' ? ytMountARef : ytMountBRef;

    pendingRef.current = null;
    readyRef.current = false;
    loadedRef.current = null;

    if (playerRef.current) {
      try {
        playerRef.current.stopVideo();
      } catch {}
      try {
        playerRef.current.destroy();
      } catch {}
      playerRef.current = null;
    }
    if (mountRef.current) {
      mountRef.current.innerHTML = '';
    }
  }, []);

  // Check whether a local track has an active blob URL, lazy folder handle, or saved 5-stem audio in the local Stem Vault
  const hasLocalMediaSource = useCallback((track: DjDeckTrack | null): boolean => {
    if (!track || track.source !== 'local_file') return false;
    if (track.localObjectUrl) return true;
    if (track.streamUrl && /^(https?:\/\/|\/api\/|blob:)/i.test(track.streamUrl)) return true;
    if (track.stemCatalogId) return true;
    const stemKey = buildTrackStemKey(track);
    if (getCachedAiStems(stemKey) || stemCatalogByKeyRef.current.has(stemKey)) return true;
    if (localMediaRegistryRef.current.has(track.id)) return true;
    if (track.localFileName && localNameRegistryRef.current.has(track.localFileName.toLowerCase())) {
      return true;
    }
    if (
      findLocalMediaSource({
        id: track.id,
        filePath: track.localFileName,
        title: track.title,
        artist: track.artist,
      })
    ) {
      return true;
    }
    return false;
  }, []);

  const isTrackPlayableOnDeck = useCallback(
    (track: DjDeckTrack | null): boolean => {
      if (!track) return false;
      if (track.source === 'youtube' && Boolean(track.youtubeId)) return true;
      if (track.source === 'local_file') {
        if (hasLocalMediaSource(track)) return true;
        if (track.streamUrl && /^(https?:\/\/|\/api\/|blob:)/i.test(track.streamUrl)) return true;
      }
      return false;
    },
    [hasLocalMediaSource]
  );

  // Lazily resolve a File or FileSystemFileHandle into an object URL only when loading onto Deck A or B
  const resolveLocalTrackBlobUrl = useCallback(async (deck: 'A' | 'B', track: DjDeckTrack): Promise<string | null> => {
    if (track.source !== 'local_file') return null;
    if (track.localObjectUrl) return track.localObjectUrl;

    const source =
      localMediaRegistryRef.current.get(track.id) ||
      (track.localFileName ? localNameRegistryRef.current.get(track.localFileName.toLowerCase()) : undefined) ||
      findLocalMediaSource({
        id: track.id,
        filePath: track.localFileName,
        title: track.title,
        artist: track.artist,
      });
    if (!source) {
      if (track.streamUrl && /^(https?:\/\/|\/api\/|blob:)/i.test(track.streamUrl)) {
        return track.streamUrl;
      }
      return null;
    }

    try {
      const file = await resolveLocalMediaFile(source);
      const blobUrl = URL.createObjectURL(file);
      const deckBlobRef = deck === 'A' ? deckABlobUrlRef : deckBBlobUrlRef;
      const otherBlobRef = deck === 'A' ? deckBBlobUrlRef : deckABlobUrlRef;
      const prevUrl = deckBlobRef.current;
      deckBlobRef.current = blobUrl;
      if (prevUrl && prevUrl !== blobUrl && prevUrl !== otherBlobRef.current) {
        try {
          URL.revokeObjectURL(prevUrl);
        } catch {}
      }
      return blobUrl;
    } catch {
      return null;
    }
  }, []);

  // Load track onto Deck A or B (stops & tears down opposite media engine on that deck cleanly)
  const loadTrackToDeck = useCallback(
    (
      deck: 'A' | 'B',
      track: DjDeckTrack,
      options?: { autoplay?: boolean; startSec?: number; preserveFadeMultiplier?: boolean }
    ) => {
      const autoplay = Boolean(options?.autoplay);
      const startSec = Math.max(0, Math.round((options?.startSec ?? 0) * 100) / 100);

      if (autoplay) {
        ensureDeckAudibleOnPlay(deck, { preserveFadeMultiplier: options?.preserveFadeMultiplier });
      }

      const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
      const pendingRef = deck === 'A' ? pendingStartARef : pendingStartBRef;
      const pendingSeekRef = deck === 'A' ? pendingSeekARef : pendingSeekBRef;
      const setTrack = deck === 'A' ? setDeckATrack : setDeckBTrack;
      const setPlaying = deck === 'A' ? setDeckAPlaying : setDeckBPlaying;
      const setTime = deck === 'A' ? setDeckATime : setDeckBTime;
      const setDuration = deck === 'A' ? setDeckADuration : setDeckBDuration;
      const setCueSec = deck === 'A' ? setDeckACueSec : setDeckBCueSec;
      const loadTokenRef = deck === 'A' ? deckALoadTokenRef : deckBLoadTokenRef;
      const prevTrack = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      const isNewTrack = prevTrack?.id !== track.id;

      loadTokenRef.current += 1;
      const myLoadToken = loadTokenRef.current;
      cuePreviewActiveRef.current[deck] = false;

      // Reset any active Studio AI stems from a previous track on this deck
      const existingNodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
      const trackStemKey = buildTrackStemKey(track);
      const cachedAiStems = track.source === 'local_file' ? getCachedAiStems(trackStemKey) : null;
      const savedVaultEntry =
        track.source === 'local_file' && !cachedAiStems
          ? stemCatalogByKeyRef.current.get(trackStemKey) || null
          : null;

      if (existingNodes && (!cachedAiStems || existingNodes.aiStemPlayer.getCacheKey() !== trackStemKey)) {
        existingNodes.aiStemPlayer.clearStems();
      }
      if (deck === 'A') {
        setDeckAAiStemsActive(Boolean(cachedAiStems));
        setDeckAAiStemStatus(
          cachedAiStems
            ? {
                phase: 'ready',
                progress: 1,
                backend: cachedAiStems.backend,
                message: `Studio AI Stems Ready (${cachedAiStems.backend.toUpperCase()})`,
              }
            : { phase: 'idle', progress: 0, message: '' }
        );
      } else {
        setDeckBAiStemsActive(Boolean(cachedAiStems));
        setDeckBAiStemStatus(
          cachedAiStems
            ? {
                phase: 'ready',
                progress: 1,
                backend: cachedAiStems.backend,
                message: `Studio AI Stems Ready (${cachedAiStems.backend.toUpperCase()})`,
              }
            : { phase: 'idle', progress: 0, message: '' }
        );
      }

      // Stop local audio if switching away from local file
      if (audioEl && track.source !== 'local_file') {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        pendingSeekRef.current = null;
      }

      // Completely destroy hidden YouTube player when switching away from YouTube
      // so background YouTube audio can never leak or cross over while playing MP3s
      if (track.source !== 'youtube') {
        destroyDeckYouTubePlayer(deck);
      }

      setTrack(track);
      if (deck === 'A') stateRef.current.deckATrack = track;
      else stateRef.current.deckBTrack = track;

      setTime(startSec);
      if (deck === 'A') stateRef.current.deckATime = startSec;
      else stateRef.current.deckBTime = startSec;

      if (isNewTrack) {
        setCueSec(startSec);
        if (deck === 'A') stateRef.current.deckACueSec = startSec;
        else stateRef.current.deckBCueSec = startSec;
      }

      setDuration(cachedAiStems ? Math.floor(cachedAiStems.duration) : track.durationSec || 210);
      setPlaying(autoplay && isTrackPlayableOnDeck(track));

      if (track.source === 'local_file' && audioEl) {
        const attachLocalUrl = (resolvedUrl: string, resolvedTrack: DjDeckTrack) => {
          if (loadTokenRef.current !== myLoadToken) return;
          setTrack(resolvedTrack);
          if (deck === 'A') stateRef.current.deckATrack = resolvedTrack;
          else stateRef.current.deckBTrack = resolvedTrack;

          const currentAudio = deck === 'A' ? audioARef.current : audioBRef.current;
          if (!currentAudio) return;

          currentAudio.pause();
          pendingSeekRef.current = startSec > 0 ? startSec : null;
          if (currentAudio.src !== resolvedUrl) {
            currentAudio.src = resolvedUrl;
            currentAudio.load();
          } else if (currentAudio.readyState >= 1) {
            currentAudio.currentTime = startSec;
            pendingSeekRef.current = null;
          }
          currentAudio.playbackRate = deck === 'A' ? deckAPitch : deckBPitch;

          // If this track already has cached Studio AI HTDemucs stems (e.g. via Clone -> B/A), attach them immediately!
          if (cachedAiStems) {
            ensureWebAudioGraph(deck);
            const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
            if (nodes) {
              const stemsNow = deck === 'A' ? deckAStemsRef.current : deckBStemsRef.current;
              const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
              nodes.aiStemPlayer.loadStems(cachedAiStems, stemsNow, startSec);
              nodes.aiStemPlayer.setPlaybackRate(pitchNow);
              if (autoplay) {
                if (nodes.ctx.state === 'suspended') {
                  nodes.ctx.resume().catch(() => {});
                }
                applyLiveAudioGains();
                nodes.aiStemPlayer.play(startSec);
                setPlaying(true);
              } else {
                setPlaying(false);
              }
              return;
            }
          }

          if (autoplay) {
            ensureWebAudioGraph(deck);
            const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
            if (nodes && nodes.ctx.state === 'suspended') {
              nodes.ctx.resume().catch(() => {});
            }
            applyLiveAudioGains();
            const markPlaying = (isNowPlaying: boolean) => {
              if (loadTokenRef.current !== myLoadToken) return;
              if (deck === 'A') stateRef.current.deckAPlaying = isNowPlaying;
              else stateRef.current.deckBPlaying = isNowPlaying;
              setPlaying(isNowPlaying);
            };
            const attemptPlay = (allowCanPlayRetry: boolean) => {
              if (loadTokenRef.current !== myLoadToken) return;
              if (nodes && nodes.ctx.state === 'suspended') {
                nodes.ctx.resume().catch(() => {});
              }
              currentAudio
                .play()
                .then(() => {
                  markPlaying(true);
                })
                .catch(() => {
                  if (loadTokenRef.current !== myLoadToken) return;
                  if (allowCanPlayRetry) {
                    const retryOnReady = () => {
                      if (loadTokenRef.current !== myLoadToken) return;
                      attemptPlay(false);
                    };
                    currentAudio.addEventListener('canplay', retryOnReady, { once: true });
                    window.setTimeout(() => {
                      if (loadTokenRef.current === myLoadToken && currentAudio.paused) {
                        attemptPlay(false);
                      }
                    }, 350);
                  } else {
                    markPlaying(false);
                  }
                });
            };
            attemptPlay(true);
          } else {
            if (deck === 'A') stateRef.current.deckAPlaying = false;
            else stateRef.current.deckBPlaying = false;
            setPlaying(false);
          }
        };

        if (cachedAiStems) {
          // Already in memory LRU cache — attach immediately even if original local blob isn't mounted
          ensureWebAudioGraph(deck);
          const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
          if (nodes) {
            const currentAudio = deck === 'A' ? audioARef.current : audioBRef.current;
            if (currentAudio) currentAudio.pause();
            const stemsNow = deck === 'A' ? deckAStemsRef.current : deckBStemsRef.current;
            const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
            nodes.aiStemPlayer.loadStems(cachedAiStems, stemsNow, startSec);
            nodes.aiStemPlayer.setPlaybackRate(pitchNow);
            setDuration(Math.floor(cachedAiStems.duration));
            if (autoplay) {
              if (nodes.ctx.state === 'suspended') {
                nodes.ctx.resume().catch(() => {});
              }
              applyLiveAudioGains();
              nodes.aiStemPlayer.play(startSec);
              setPlaying(true);
            } else {
              setPlaying(false);
            }
          }
        } else if (savedVaultEntry) {
          // Automatically recall saved 5-stem pack from local IndexedDB Stem Vault!
          ensureWebAudioGraph(deck);
          const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
          if (nodes) {
            if (deck === 'A') {
              setDeckAAiStemStatus({
                phase: 'decoding',
                progress: 0.45,
                message: `Loading saved stems ${savedVaultEntry.id} from Vault...`,
              });
            } else {
              setDeckBAiStemStatus({
                phase: 'decoding',
                progress: 0.45,
                message: `Loading saved stems ${savedVaultEntry.id} from Vault...`,
              });
            }
            void loadSeparatedStemsFromCatalog(savedVaultEntry.id, nodes.ctx).then((loaded) => {
              if (loadTokenRef.current !== myLoadToken) return;
              if (!loaded) {
                if (deck === 'A') setDeckAAiStemStatus({ phase: 'idle', progress: 0, message: '' });
                else setDeckBAiStemStatus({ phase: 'idle', progress: 0, message: '' });
                setPlaying(false);
                return;
              }
              const currentAudio = deck === 'A' ? audioARef.current : audioBRef.current;
              if (currentAudio) currentAudio.pause();
              const stemsNow = deck === 'A' ? deckAStemsRef.current : deckBStemsRef.current;
              const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
              nodes.aiStemPlayer.loadStems(loaded.stems, stemsNow, startSec);
              nodes.aiStemPlayer.setPlaybackRate(pitchNow);
              setDuration(Math.floor(loaded.stems.duration));
              if (deck === 'A') {
                setDeckAAiStemsActive(true);
                setDeckAAiStemStatus({
                  phase: 'ready',
                  progress: 1,
                  backend: loaded.stems.backend,
                  message: `Vault Stems Ready (${savedVaultEntry.id})`,
                });
              } else {
                setDeckBAiStemsActive(true);
                setDeckBAiStemStatus({
                  phase: 'ready',
                  progress: 1,
                  backend: loaded.stems.backend,
                  message: `Vault Stems Ready (${savedVaultEntry.id})`,
                });
              }
              if (autoplay) {
                if (nodes.ctx.state === 'suspended') {
                  nodes.ctx.resume().catch(() => {});
                }
                applyLiveAudioGains();
                nodes.aiStemPlayer.play(startSec);
                setPlaying(true);
              } else {
                setPlaying(false);
              }
            });
          }
        } else if (track.localObjectUrl) {
          attachLocalUrl(track.localObjectUrl, track);
        } else {
          void resolveLocalTrackBlobUrl(deck, track).then((blobUrl) => {
            if (loadTokenRef.current !== myLoadToken) return;
            if (!blobUrl) {
              if (deck === 'A') stateRef.current.deckAPlaying = false;
              else stateRef.current.deckBPlaying = false;
              setPlaying(false);
              setFadeBanner({
                type: 'warn',
                text: `Could not open "${track.localFileName || track.title}". Re-mount your music folder or re-select the file.`,
              });
              if (autoplay && stateRef.current.autoAdvanceQueue && stateRef.current.playlist.length > 1) {
                window.setTimeout(() => {
                  if (loadTokenRef.current === myLoadToken) {
                    handleDeckTrackEndedRef.current(deck);
                  }
                }, 200);
              }
              return;
            }
            attachLocalUrl(blobUrl, { ...track, localObjectUrl: blobUrl });
          });
        }
      } else if (track.source === 'youtube' && track.youtubeId) {
        pendingRef.current = { autoplay, startSec };
        const ytPlayer = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
        const ytReady = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
        if (ytPlayer && ytReady) {
          const loadedRef = deck === 'A' ? ytLoadedIdARef : ytLoadedIdBRef;
          try {
            if (loadedRef.current === track.youtubeId) {
              ytPlayer.seekTo(startSec, true);
              if (autoplay) ytPlayer.playVideo();
              else ytPlayer.pauseVideo();
            } else {
              loadedRef.current = track.youtubeId;
              if (autoplay) {
                ytPlayer.loadVideoById({ videoId: track.youtubeId, startSeconds: startSec });
              } else {
                ytPlayer.cueVideoById({ videoId: track.youtubeId, startSeconds: startSec });
              }
            }
            applyLiveAudioGains();
            if (autoplay) {
              window.setTimeout(() => applyLiveAudioGains(), 250);
            }
          } catch {}
        }
      }

      recordCueBookmark(deck, track, startSec);
    },
    [
      applyLiveAudioGains,
      deckAPitch,
      deckBPitch,
      destroyDeckYouTubePlayer,
      ensureDeckAudibleOnPlay,
      ensureWebAudioGraph,
      isTrackPlayableOnDeck,
      recordCueBookmark,
      resolveLocalTrackBlobUrl,
    ]
  );

  // Ref hook for hybrid Karaoke -> Auto-DJ Deck B handoff
  const handleFadeKaraokeToMusicRef = useRef<(markComplete?: boolean) => void>(() => {});

  // Auto-advance helper when a deck finishes a track (Workflow-aware: continuous multi-track AutoMix + zero deck conflicts)
  const handleDeckTrackEnded = useCallback(
    (deck: 'A' | 'B') => {
      const s = stateRef.current;
      const mode = workflowModeRef.current;
      const finishedTrack = deck === 'A' ? s.deckATrack : s.deckBTrack;
      const finishedId = finishedTrack?.id || '__none__';

      // Guard against duplicate ENDED events firing within 900ms for the exact same deck + track
      const now = Date.now();
      const prevGuard = lastEndedGuardRef.current[deck];
      if (prevGuard.trackId === finishedId && now - prevGuard.at < 900) {
        return;
      }
      lastEndedGuardRef.current[deck] = { trackId: finishedId, at: now };

      if (deck === 'A') {
        stateRef.current.deckAPlaying = false;
        setDeckAPlaying(false);
      } else {
        stateRef.current.deckBPlaying = false;
        setDeckBPlaying(false);
      }

      // 1. HYBRID MODE (Both): Only treat Deck A as Karaoke when an actual Karaoke Singer song is loaded on Deck A!
      // If Deck A is playing a DJ / AutoMix track (no active deckAKaraokeSong), allow continuous Auto-Advance below.
      if (mode === 'both' && deck === 'A' && Boolean(deckAKaraokeSongRef.current)) {
        const finishedSinger = deckAKaraokeSongRef.current || roomState.currentSong;
        if (finishedSinger && onUpdateSongStatus) {
          onUpdateSongStatus(finishedSinger.id, 'completed');
        }
        deckAKaraokeSongRef.current = null;
        setDeckAKaraokeSong(null);
        if (onUpdateVdjStage) {
          onUpdateVdjStage({ active: false, isPlaying: false, updatedAt: Date.now() });
        }
        // Automatically fade back into Auto-DJ Music on Deck B right where it left off!
        if (autoFadeToMusicRef.current) {
          handleFadeKaraokeToMusicRef.current(false);
        }
        return;
      }

      // 2. PURE KARAOKE MODE: Deck A & Deck B are Active / Pre-Cued Singer Decks
      if (mode === 'karaoke') {
        const finishedSinger = deck === 'A' ? deckAKaraokeSongRef.current : deckBKaraokeSongRef.current;
        if (finishedSinger && onUpdateSongStatus) {
          onUpdateSongStatus(finishedSinger.id, 'completed');
        }
        if (deck === 'A') {
          deckAKaraokeSongRef.current = null;
          setDeckAKaraokeSong(null);
        } else {
          deckBKaraokeSongRef.current = null;
          setDeckBKaraokeSong(null);
        }
        if (onUpdateVdjStage) {
          onUpdateVdjStage({ active: false, isPlaying: false, updatedAt: Date.now() });
        }
        return;
      }

      // 3. CONTINUOUS AUTO-ADVANCE (DJ Mode, AutoMix Playlist, or Hybrid Music Deck):
      if (!s.autoAdvanceQueue || s.playlist.length === 0) return;

      const findPlaylistIndex = (tr: DjDeckTrack | null): number => {
        if (!tr) return -1;
        const exact = s.playlist.findIndex((p) => p.id === tr.id);
        if (exact >= 0) return exact;
        if (tr.youtubeId) {
          const byYt = s.playlist.findIndex((p) => p.youtubeId === tr.youtubeId);
          if (byYt >= 0) return byYt;
        }
        if (tr.localFileName) {
          const byFile = s.playlist.findIndex((p) => p.localFileName === tr.localFileName);
          if (byFile >= 0) return byFile;
        }
        return -1;
      };

      const currentIdx = findPlaylistIndex(finishedTrack);
      const playlistLen = s.playlist.length;
      const maxSearch = Math.min(playlistLen, 500);

      let nextCandidate: DjDeckTrack | null = null;
      let nextIdx = -1;
      for (let offset = 1; offset <= maxSearch; offset += 1) {
        const idx = (currentIdx + offset + playlistLen) % playlistLen;
        const candidate = s.playlist[idx];
        if (candidate && isTrackPlayableOnDeck(candidate)) {
          nextCandidate = candidate;
          nextIdx = idx;
          break;
        }
      }

      if (!nextCandidate) return;

      // Dual-Deck Seamless Alternating AutoMix:
      // If the opposite deck already holds the next song (pre-cued & idle & not hosting a karaoke singer),
      // play it immediately, glide the crossfader to it, and pre-cue the FOLLOWING song on the finished deck!
      const otherDeck: 'A' | 'B' = deck === 'A' ? 'B' : 'A';
      const otherTrack = otherDeck === 'A' ? s.deckATrack : s.deckBTrack;
      const otherPlaying = otherDeck === 'A' ? s.deckAPlaying : s.deckBPlaying;
      const otherIsKaraoke =
        otherDeck === 'A' ? Boolean(deckAKaraokeSongRef.current) : Boolean(deckBKaraokeSongRef.current);

      const canAlternateToOtherDeck =
        playlistLen > 1 &&
        !otherIsKaraoke &&
        !otherPlaying &&
        Boolean(otherTrack && otherTrack.id === nextCandidate.id && isTrackPlayableOnDeck(otherTrack));

      if (canAlternateToOtherDeck && otherTrack) {
        // Start next song on opposite deck (using its already-resolved blob URL if present) and glide crossfader
        loadTrackToDeck(otherDeck, otherTrack, { autoplay: true, startSec: 0 });
        runAutoCrossfadeRef.current(otherDeck === 'A' ? 0 : 1);

        // Pre-cue the track AFTER nextCandidate on the deck that just finished so the cycle continues endlessly
        let afterNext: DjDeckTrack | null = null;
        for (let offset = 1; offset <= maxSearch; offset += 1) {
          const idx = (nextIdx + offset) % playlistLen;
          const cand = s.playlist[idx];
          if (cand && cand.id !== nextCandidate.id && isTrackPlayableOnDeck(cand)) {
            afterNext = cand;
            break;
          }
        }
        if (afterNext) {
          loadTrackToDeck(deck, afterNext, { autoplay: false, startSec: 0 });
        }

        setFadeBanner({
          type: 'success',
          text: `Auto-Play → Deck ${otherDeck}: "${nextCandidate.title}" (${nextIdx + 1}/${playlistLen})`,
        });
        return;
      }

      // Single-deck continuous advance (e.g., Hybrid Deck B while Deck A holds Karaoke, or un-cued opposite deck)
      loadTrackToDeck(deck, nextCandidate, { autoplay: true, startSec: 0 });
      if (deck === 'A' && s.crossfader > 0.85) {
        runAutoCrossfadeRef.current(0);
      } else if (deck === 'B' && s.crossfader < 0.15) {
        runAutoCrossfadeRef.current(1);
      }

      // If opposite deck is free (not playing & not karaoke), keep it pre-cued with the following track too
      if (playlistLen > 1 && !otherIsKaraoke && !otherPlaying) {
        for (let offset = 1; offset <= maxSearch; offset += 1) {
          const idx = (nextIdx + offset) % playlistLen;
          const cand = s.playlist[idx];
          if (cand && cand.id !== nextCandidate.id && isTrackPlayableOnDeck(cand)) {
            loadTrackToDeck(otherDeck, cand, { autoplay: false, startSec: 0 });
            break;
          }
        }
      }

      setFadeBanner({
        type: 'success',
        text: `Auto-Play → Deck ${deck}: "${nextCandidate.title}" (${nextIdx + 1}/${playlistLen})`,
      });
    },
    [isTrackPlayableOnDeck, loadTrackToDeck, onUpdateSongStatus, onUpdateVdjStage, roomState.currentSong]
  );

  useEffect(() => {
    handleDeckTrackEndedRef.current = handleDeckTrackEnded;
  }, [handleDeckTrackEnded]);

  // Run browser-side Meta HTDemucs v4 neural separation on the deck's loaded local track
  const handleRunAiStemSplit = useCallback(
    async (deck: 'A' | 'B') => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      if (!track || track.source !== 'local_file') return;

      const setStatus = deck === 'A' ? setDeckAAiStemStatus : setDeckBAiStemStatus;
      const setActive = deck === 'A' ? setDeckAAiStemsActive : setDeckBAiStemsActive;
      const setDuration = deck === 'A' ? setDeckADuration : setDeckBDuration;

      // Create / unlock shared AudioContext synchronously inside user click gesture BEFORE any await!
      ensureWebAudioGraph(deck);
      const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
      if (!nodes) {
        setStatus({
          phase: 'error',
          progress: 0,
          message: 'Web Audio unavailable.',
          error: 'Could not initialize Web Audio context.',
        });
        return;
      }

      let audioUrl = track.localObjectUrl;
      if (!audioUrl) {
        audioUrl = (await resolveLocalTrackBlobUrl(deck, track)) || undefined;
      }
      if (!audioUrl) {
        setStatus({
          phase: 'error',
          progress: 0,
          message: 'Audio file unavailable.',
          error: 'Could not read local audio file. Re-select it or reconnect your music folder.',
        });
        return;
      }

      const cacheKey = track.localFileName
        ? `${track.localFileName}::${track.durationSec || 0}`
        : track.id;

      try {
        const result = await separateTrackWithAiDemucs({
          cacheKey,
          audioUrl,
          audioCtx: nodes.ctx,
          onProgress: (prog) => setStatus(prog),
        });

        // Confirm the same track is still loaded on this deck before hot-swapping playback
        const currentTrackNow = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
        if (!currentTrackNow || currentTrackNow.id !== track.id) return;

        const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
        const wasPlaying = deck === 'A' ? stateRef.current.deckAPlaying : stateRef.current.deckBPlaying;
        const liveSec =
          audioEl && audioEl.readyState >= 1
            ? audioEl.currentTime
            : deck === 'A'
              ? stateRef.current.deckATime
              : stateRef.current.deckBTime;

        // Seamlessly pause raw <audio> and hand off to sample-locked 5-stem AI playback at the exact timestamp!
        if (audioEl) audioEl.pause();
        const stemsNow = deck === 'A' ? deckAStemsRef.current : deckBStemsRef.current;
        const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
        nodes.aiStemPlayer.loadStems(result, stemsNow, liveSec);
        nodes.aiStemPlayer.setPlaybackRate(pitchNow);
        setDuration(Math.floor(result.duration));
        setActive(true);

        if (wasPlaying) {
          if (nodes.ctx.state === 'suspended') {
            nodes.ctx.resume().catch(() => {});
          }
          applyLiveAudioGains();
          nodes.aiStemPlayer.play(liveSec);
        }

        // If the opposite deck holds the exact same track (cloned), auto-upgrade it to Studio AI stems too!
        const otherDeck: 'A' | 'B' = deck === 'A' ? 'B' : 'A';
        const otherTrack = otherDeck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
        if (otherTrack && otherTrack.source === 'local_file') {
          const otherKey = otherTrack.localFileName
            ? `${otherTrack.localFileName}::${otherTrack.durationSec || 0}`
            : otherTrack.id;
          if (otherKey === cacheKey) {
            ensureWebAudioGraph(otherDeck);
            const otherNodes = otherDeck === 'A' ? webAudioARef.current : webAudioBRef.current;
            const otherAudio = otherDeck === 'A' ? audioARef.current : audioBRef.current;
            const otherWasPlaying = otherDeck === 'A' ? stateRef.current.deckAPlaying : stateRef.current.deckBPlaying;
            const otherLiveSec =
              otherAudio && otherAudio.readyState >= 1
                ? otherAudio.currentTime
                : otherDeck === 'A'
                  ? stateRef.current.deckATime
                  : stateRef.current.deckBTime;
            if (otherNodes) {
              if (otherAudio) otherAudio.pause();
              otherNodes.aiStemPlayer.loadStems(
                result,
                otherDeck === 'A' ? deckAStemsRef.current : deckBStemsRef.current,
                otherLiveSec
              );
              otherNodes.aiStemPlayer.setPlaybackRate(
                otherDeck === 'A' ? deckAPitchRef.current : deckBPitchRef.current
              );
              if (otherDeck === 'A') {
                setDeckAAiStemsActive(true);
                setDeckAAiStemStatus({
                  phase: 'ready',
                  progress: 1,
                  backend: result.backend,
                  message: `Studio AI Stems Ready (${result.backend.toUpperCase()})`,
                });
              } else {
                setDeckBAiStemsActive(true);
                setDeckBAiStemStatus({
                  phase: 'ready',
                  progress: 1,
                  backend: result.backend,
                  message: `Studio AI Stems Ready (${result.backend.toUpperCase()})`,
                });
              }
              if (otherWasPlaying) {
                if (otherNodes.ctx.state === 'suspended') {
                  otherNodes.ctx.resume().catch(() => {});
                }
                applyLiveAudioGains();
                otherNodes.aiStemPlayer.play(otherLiveSec);
              }
            }
          }
        }

        // Auto-save newly separated stems into the searchable local Stem Vault when enabled
        if (autoSaveAiSplitsRef.current) {
          setSavingStemsDeck(deck);
          void saveSeparatedStemsToCatalog({
            stems: result,
            originalTrackId: track.id,
            originalFileName: track.localFileName,
            title: track.title,
            artist: track.artist,
            genre: track.genre,
            bpm: track.bpm,
          })
            .then((saved) => {
              setFadeBanner({
                type: 'success',
                text: `Cataloged 5 stems in Stem Vault as ${saved.id} (linked to "${track.title}").`,
              });
            })
            .catch(() => {})
            .finally(() => {
              setSavingStemsDeck((prev) => (prev === deck ? null : prev));
            });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI stem separation failed.';
        if (msg.toLowerCase().includes('cancel')) {
          setStatus({ phase: 'idle', progress: 0, message: '' });
        } else {
          setStatus({ phase: 'error', progress: 0, message: msg, error: msg });
        }
      }
    },
    [applyLiveAudioGains, deckAPitch, deckBPitch, deckAStems, deckBStems, ensureWebAudioGraph, resolveLocalTrackBlobUrl]
  );

  const handleCancelAiStemSplit = useCallback((deck: 'A' | 'B') => {
    cancelActiveAiStemSeparation();
    if (deck === 'A') {
      setDeckAAiStemStatus({ phase: 'idle', progress: 0, message: '' });
    } else {
      setDeckBAiStemStatus({ phase: 'idle', progress: 0, message: '' });
    }
  }, []);

  // Manual 1-click Save Stems to Vault from Deck A / Deck B
  const handleSaveDeckStemsToVault = useCallback(async (deck: 'A' | 'B') => {
    const track = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
    if (!track) return;
    const key = buildTrackStemKey(track);
    const cached = getCachedAiStems(key);
    if (!cached) {
      setFadeBanner({
        type: 'warn',
        text: 'Run AI Studio Split first to generate neural stems before saving to the Vault.',
      });
      return;
    }

    setSavingStemsDeck(deck);
    try {
      const saved = await saveSeparatedStemsToCatalog({
        stems: cached,
        originalTrackId: track.id,
        originalFileName: track.localFileName,
        title: track.title,
        artist: track.artist,
        genre: track.genre,
        bpm: track.bpm,
      });
      setFadeBanner({
        type: 'success',
        text: `Saved 5-stem pack ${saved.id} to Stem Vault (linked to "${track.title}").`,
      });
    } catch (err) {
      setFadeBanner({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Could not save stems to local storage.',
      });
    } finally {
      setSavingStemsDeck((prev) => (prev === deck ? null : prev));
    }
  }, []);

  // Load any saved stem pack (or isolated single stem / instrumental) from Stem Vault straight onto Deck A or B
  const handleLoadStemPackToDeck = useCallback(
    async (
      deck: 'A' | 'B',
      entry: SavedStemCatalogEntry,
      isolateStemId?: StemId | 'instrumental'
    ) => {
      const loadKey = `${entry.id}:${deck}:${isolateStemId || 'full'}`;
      setLoadingVaultKey(loadKey);

      // Unlock Web Audio synchronously inside user click gesture
      ensureWebAudioGraph(deck);
      const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
      if (!nodes) {
        setLoadingVaultKey(null);
        return;
      }

      try {
        const loaded = await loadSeparatedStemsFromCatalog(entry.id, nodes.ctx);
        if (!loaded) {
          setFadeBanner({
            type: 'warn',
            text: `Could not read saved stem audio for ${entry.id}.`,
          });
          return;
        }

        // Configure desired stem isolation BEFORE attaching stems
        let nextStemsState = createDefaultDeckStems();
        let modeBadge = 'Full 5-Stem Pack';
        if (isolateStemId === 'instrumental') {
          nextStemsState = applyStemPreset('instrumental');
          modeBadge = 'Instrumental (No Vocals)';
        } else if (isolateStemId) {
          nextStemsState = toggleIsolateStem(createDefaultDeckStems(), isolateStemId);
          const stemInfo = entry.stems.find((s) => s.stemId === isolateStemId);
          modeBadge = stemInfo ? `${stemInfo.label} (${stemInfo.stemRecordId})` : isolateStemId;
        }

        if (deck === 'A') {
          deckAStemsRef.current = nextStemsState;
          setDeckAStems(nextStemsState);
        } else {
          deckBStemsRef.current = nextStemsState;
          setDeckBStems(nextStemsState);
        }

        // Reuse the original track from crate if present, or synthesize a linked DjDeckTrack from the catalog record
        const matchingOriginal =
          stateRef.current.playlist.find(
            (t) => t.id === entry.originalTrackId || buildTrackStemKey(t) === entry.cacheKey
          ) || null;

        const linkedTrack: DjDeckTrack = matchingOriginal
          ? {
              ...matchingOriginal,
              stemCatalogId: entry.id,
              stemCacheKey: entry.cacheKey,
            }
          : {
              id: entry.originalTrackId,
              title: entry.title,
              artist: entry.artist,
              durationSec: entry.durationSec,
              source: 'local_file',
              localFileName: entry.originalFileName || `${entry.artist} - ${entry.title}`,
              genre: entry.genre,
              bpm: entry.bpm,
              stemCatalogId: entry.id,
              stemCacheKey: entry.cacheKey,
              addedAt: entry.createdAt,
            };

        loadTrackToDeck(deck, linkedTrack, { autoplay: true, startSec: 0 });
        setFadeBanner({
          type: 'success',
          text: `Loaded ${modeBadge} from "${entry.title}" onto Deck ${deck}.`,
        });
      } finally {
        setLoadingVaultKey(null);
      }
    },
    [ensureWebAudioGraph, loadTrackToDeck]
  );

  const handleUpdateStemVaultMetadata = useCallback(
    async (
      id: string,
      patch: Partial<Pick<SavedStemCatalogEntry, 'tags' | 'notes' | 'musicalKey' | 'bpm'>>
    ) => {
      await updateStemCatalogMetadata(id, patch);
    },
    []
  );

  const handleDeleteStemVaultEntry = useCallback(async (id: string) => {
    await deleteStemCatalogEntry(id);
    setFadeBanner({
      type: 'info',
      text: `Removed ${id} from Saved Stems Vault.`,
    });
  }, []);

  // Initialize YouTube Player for Deck A when Deck A holds a YouTube track
  useEffect(() => {
    const ytId = deckATrack?.source === 'youtube' ? deckATrack.youtubeId : null;
    if (!ytId) return;
    let cancelled = false;

    ensureYouTubeApi().then(() => {
      if (cancelled || !ytMountARef.current || !window.YT?.Player) return;
      if (ytPlayerARef.current && ytReadyARef.current) {
        const pending = pendingStartARef.current;
        if (ytLoadedIdARef.current !== ytId) {
          ytLoadedIdARef.current = ytId;
          try {
            if (pending?.autoplay) {
              ytPlayerARef.current.loadVideoById({ videoId: ytId, startSeconds: pending.startSec });
            } else {
              ytPlayerARef.current.cueVideoById({ videoId: ytId, startSeconds: pending?.startSec || 0 });
            }
          } catch {}
        }
        return;
      }

      if (!ytPlayerARef.current) {
        const el = document.createElement('div');
        el.style.width = '100%';
        el.style.height = '100%';
        ytMountARef.current.innerHTML = '';
        ytMountARef.current.appendChild(el);
        ytLoadedIdARef.current = ytId;

        ytPlayerARef.current = new window.YT.Player(el, {
          width: '100%',
          height: '100%',
          videoId: ytId,
          playerVars: {
            autoplay: 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (stateRef.current.deckATrack?.source !== 'youtube' || stateRef.current.deckATrack?.youtubeId !== ytId) {
                destroyDeckYouTubePlayer('A');
                return;
              }
              ytReadyARef.current = true;
              applyLiveAudioGains();
              const pending = pendingStartARef.current;
              try {
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckADuration(Math.floor(dur));
                if (pending) {
                  if (pending.startSec > 0) ev.target.seekTo(pending.startSec, true);
                  if (pending.autoplay) ev.target.playVideo();
                  pendingStartARef.current = null;
                }
              } catch {}
            },
            onStateChange: (ev) => {
              if (stateRef.current.deckATrack?.source !== 'youtube') {
                destroyDeckYouTubePlayer('A');
                return;
              }
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                stateRef.current.deckAPlaying = true;
                setDeckAPlaying(true);
                applyLiveAudioGains();
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckADuration(Math.floor(dur));
              } else if (ev.data === YTState.PAUSED) {
                stateRef.current.deckAPlaying = false;
                setDeckAPlaying(false);
              } else if (ev.data === YTState.ENDED) {
                handleDeckTrackEndedRef.current('A');
              }
            },
            onError: () => {
              if (stateRef.current.autoAdvanceQueue && stateRef.current.deckAPlaying && stateRef.current.playlist.length > 1) {
                setFadeBanner({
                  type: 'warn',
                  text: 'YouTube video unavailable for embed — skipping to next track...',
                });
                handleDeckTrackEndedRef.current('A');
              }
            },
          },
        }) as unknown as YTPlayerMinimal;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [deckATrack?.id, deckATrack?.source, deckATrack?.youtubeId, applyLiveAudioGains]);

  // Initialize YouTube Player for Deck B when Deck B holds a YouTube track
  useEffect(() => {
    const ytId = deckBTrack?.source === 'youtube' ? deckBTrack.youtubeId : null;
    if (!ytId) return;
    let cancelled = false;

    ensureYouTubeApi().then(() => {
      if (cancelled || !ytMountBRef.current || !window.YT?.Player) return;
      if (ytPlayerBRef.current && ytReadyBRef.current) {
        const pending = pendingStartBRef.current;
        if (ytLoadedIdBRef.current !== ytId) {
          ytLoadedIdBRef.current = ytId;
          try {
            if (pending?.autoplay) {
              ytPlayerBRef.current.loadVideoById({ videoId: ytId, startSeconds: pending.startSec });
            } else {
              ytPlayerBRef.current.cueVideoById({ videoId: ytId, startSeconds: pending?.startSec || 0 });
            }
          } catch {}
        }
        return;
      }

      if (!ytPlayerBRef.current) {
        const el = document.createElement('div');
        el.style.width = '100%';
        el.style.height = '100%';
        ytMountBRef.current.innerHTML = '';
        ytMountBRef.current.appendChild(el);
        ytLoadedIdBRef.current = ytId;

        ytPlayerBRef.current = new window.YT.Player(el, {
          width: '100%',
          height: '100%',
          videoId: ytId,
          playerVars: {
            autoplay: 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (stateRef.current.deckBTrack?.source !== 'youtube' || stateRef.current.deckBTrack?.youtubeId !== ytId) {
                destroyDeckYouTubePlayer('B');
                return;
              }
              ytReadyBRef.current = true;
              applyLiveAudioGains();
              const pending = pendingStartBRef.current;
              try {
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckBDuration(Math.floor(dur));
                if (pending) {
                  if (pending.startSec > 0) ev.target.seekTo(pending.startSec, true);
                  if (pending.autoplay) ev.target.playVideo();
                  pendingStartBRef.current = null;
                }
              } catch {}
            },
            onStateChange: (ev) => {
              if (stateRef.current.deckBTrack?.source !== 'youtube') {
                destroyDeckYouTubePlayer('B');
                return;
              }
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                stateRef.current.deckBPlaying = true;
                setDeckBPlaying(true);
                applyLiveAudioGains();
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckBDuration(Math.floor(dur));
              } else if (ev.data === YTState.PAUSED) {
                stateRef.current.deckBPlaying = false;
                setDeckBPlaying(false);
              } else if (ev.data === YTState.ENDED) {
                handleDeckTrackEndedRef.current('B');
              }
            },
            onError: () => {
              if (stateRef.current.autoAdvanceQueue && stateRef.current.deckBPlaying && stateRef.current.playlist.length > 1) {
                setFadeBanner({
                  type: 'warn',
                  text: 'YouTube video unavailable for embed — skipping to next track...',
                });
                handleDeckTrackEndedRef.current('B');
              }
            },
          },
        }) as unknown as YTPlayerMinimal;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [deckBTrack?.id, deckBTrack?.source, deckBTrack?.youtubeId, applyLiveAudioGains]);

  // Cleanup on true unmount only
  useEffect(() => {
    return () => {
      if (activeFadeIntervalRef.current) window.clearInterval(activeFadeIntervalRef.current);
      if (autoCrossfadeIntervalRef.current) window.clearInterval(autoCrossfadeIntervalRef.current);
      if (cueSetFlashTimerRef.current) window.clearTimeout(cueSetFlashTimerRef.current);
      try {
        ytPlayerARef.current?.destroy();
      } catch {}
      try {
        ytPlayerBRef.current?.destroy();
      } catch {}
      try {
        vdjPlayerRef.current?.destroy();
      } catch {}
      try {
        webAudioARef.current?.aiStemPlayer.dispose();
        webAudioARef.current?.stemMatrix.dispose?.();
      } catch {}
      try {
        webAudioBRef.current?.aiStemPlayer.dispose();
        webAudioBRef.current?.stemMatrix.dispose?.();
      } catch {}
      if (deckABlobUrlRef.current) {
        try {
          URL.revokeObjectURL(deckABlobUrlRef.current);
        } catch {}
      }
      if (deckBBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(deckBBlobUrlRef.current);
        } catch {}
      }
    };
  }, []);

  // Poll playhead clocks smoothly (150ms) & update DJ Cue Bookmark while playing
  useEffect(() => {
    let lastBookmarkTick = 0;
    const interval = window.setInterval(() => {
      const s = stateRef.current;
      const now = Date.now();
      const shouldBookmark = now - lastBookmarkTick >= 900;
      if (shouldBookmark) lastBookmarkTick = now;

      if (s.deckATrack?.source === 'youtube' && ytPlayerARef.current && ytReadyARef.current) {
        try {
          const t = ytPlayerARef.current.getCurrentTime();
          const d = ytPlayerARef.current.getDuration();
          const ytState = ytPlayerARef.current.getPlayerState?.();
          if (Number.isFinite(t) && t >= 0) {
            const rounded = Math.round(t * 10) / 10;
            setDeckATime(rounded);
            if (s.deckAPlaying && shouldBookmark) recordCueBookmark('A', s.deckATrack, rounded);
          }
          if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
          if (s.deckAPlaying && ytState === 0) {
            handleDeckTrackEndedRef.current('A');
          }
        } catch {}
      } else if (s.deckATrack?.source === 'local_file' && webAudioARef.current?.aiStemPlayer.hasStems()) {
        const ai = webAudioARef.current.aiStemPlayer;
        const t = ai.getCurrentTime();
        const d = ai.getDuration();
        if (Number.isFinite(t)) {
          const rounded = Math.round(t * 10) / 10;
          setDeckATime(rounded);
          if (s.deckAPlaying && shouldBookmark) recordCueBookmark('A', s.deckATrack, rounded);
        }
        if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
      } else if (s.deckATrack?.source === 'local_file' && audioARef.current) {
        const audio = audioARef.current;
        if (audio.readyState >= 1 && pendingSeekARef.current === null) {
          const t = audio.currentTime;
          const d = audio.duration;
          if (Number.isFinite(t)) {
            const rounded = Math.round(t * 10) / 10;
            setDeckATime(rounded);
            if (s.deckAPlaying && shouldBookmark) recordCueBookmark('A', s.deckATrack, rounded);
          }
          if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
          if (s.deckAPlaying && audio.ended) {
            handleDeckTrackEndedRef.current('A');
          }
        }
      }

      if (s.deckBTrack?.source === 'youtube' && ytPlayerBRef.current && ytReadyBRef.current) {
        try {
          const t = ytPlayerBRef.current.getCurrentTime();
          const d = ytPlayerBRef.current.getDuration();
          const ytState = ytPlayerBRef.current.getPlayerState?.();
          if (Number.isFinite(t) && t >= 0) {
            const rounded = Math.round(t * 10) / 10;
            setDeckBTime(rounded);
            if (s.deckBPlaying && shouldBookmark) recordCueBookmark('B', s.deckBTrack, rounded);
          }
          if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
          if (s.deckBPlaying && ytState === 0) {
            handleDeckTrackEndedRef.current('B');
          }
        } catch {}
      } else if (s.deckBTrack?.source === 'local_file' && webAudioBRef.current?.aiStemPlayer.hasStems()) {
        const ai = webAudioBRef.current.aiStemPlayer;
        const t = ai.getCurrentTime();
        const d = ai.getDuration();
        if (Number.isFinite(t)) {
          const rounded = Math.round(t * 10) / 10;
          setDeckBTime(rounded);
          if (s.deckBPlaying && shouldBookmark) recordCueBookmark('B', s.deckBTrack, rounded);
        }
        if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
      } else if (s.deckBTrack?.source === 'local_file' && audioBRef.current) {
        const audio = audioBRef.current;
        if (audio.readyState >= 1 && pendingSeekBRef.current === null) {
          const t = audio.currentTime;
          const d = audio.duration;
          if (Number.isFinite(t)) {
            const rounded = Math.round(t * 10) / 10;
            setDeckBTime(rounded);
            if (s.deckBPlaying && shouldBookmark) recordCueBookmark('B', s.deckBTrack, rounded);
          }
          if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
          if (s.deckBPlaying && audio.ended) {
            handleDeckTrackEndedRef.current('B');
          }
        }
      }
    }, 150);

    return () => window.clearInterval(interval);
  }, [recordCueBookmark]);

  // Read exact live deck timestamp directly from the active audio/YouTube element (never stale)
  const getLiveDeckTime = useCallback((deck: 'A' | 'B'): number => {
    const s = stateRef.current;
    const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
    const fallback = deck === 'A' ? s.deckATime : s.deckBTime;
    const pendingSeek = deck === 'A' ? pendingSeekARef.current : pendingSeekBRef.current;
    if (pendingSeek !== null) return pendingSeek;

    if (track?.source === 'local_file') {
      const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
      if (nodes?.aiStemPlayer.hasStems()) {
        const t = nodes.aiStemPlayer.getCurrentTime();
        if (Number.isFinite(t) && t >= 0) return Math.round(t * 100) / 100;
      }
      const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
      if (audioEl && audioEl.src && (audioEl.readyState >= 1 || audioEl.currentTime > 0)) {
        const t = audioEl.currentTime;
        if (Number.isFinite(t) && t >= 0) {
          return Math.round(t * 100) / 100;
        }
      }
      return Math.max(0, Number.isFinite(fallback) ? fallback : 0);
    }

    if (track?.source === 'youtube') {
      const yt = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
      const ready = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
      if (yt && ready) {
        try {
          const t = yt.getCurrentTime();
          if (Number.isFinite(t) && t >= 0) return Math.round(t * 100) / 100;
        } catch {}
      }
    }

    return Math.max(0, Number.isFinite(fallback) ? fallback : 0);
  }, []);

  // =========================================================================
  // LIVE DECK -> POP-OUT STAGE TV VIDEO BROADCASTER (YouTube + Local MP4/WebM + Karaoke)
  // =========================================================================
  const lastDeckStageKeyRef = useRef<string | null>(null);
  const syncActiveDeckToStageTvRef = useRef<(opts?: { forceDeck?: 'A' | 'B'; positionSec?: number; forcePush?: boolean }) => void>(() => {});

  const syncActiveDeckToStageTv = useCallback(
    (opts?: { forceDeck?: 'A' | 'B'; positionSec?: number; forcePush?: boolean }) => {
      if (!onUpdateVdjStage) return;
      // Do not overwrite when the dedicated VDJ Official Music Video Preview is explicitly broadcasting
      if (vdjBroadcastRef.current && vdjActiveVideoRef.current?.youtubeId) return;

      const s = stateRef.current;
      const getVideoSource = (d: 'A' | 'B') => {
        const tr = d === 'A' ? s.deckATrack : s.deckBTrack;
        if (!tr) return null;
        if (tr.source === 'youtube' && tr.youtubeId) {
          return {
            deck: d,
            track: tr,
            youtubeId: tr.youtubeId,
            streamUrl: null as string | null,
            isPlaying: d === 'A' ? s.deckAPlaying : s.deckBPlaying,
            karaokeSong: d === 'A' ? deckAKaraokeSongRef.current : deckBKaraokeSongRef.current,
          };
        }
        const isLocalVideo =
          tr.source === 'local_file' &&
          (Boolean(tr.isVideo) ||
            /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(tr.localFileName || tr.streamUrl || ''));
        if (isLocalVideo) {
          const directUrl =
            tr.localObjectUrl ||
            (tr.streamUrl && /^(https?:\/\/|\/api\/|blob:)/i.test(tr.streamUrl) ? tr.streamUrl : null);
          if (directUrl) {
            return {
              deck: d,
              track: tr,
              youtubeId: null as string | null,
              streamUrl: directUrl,
              isPlaying: d === 'A' ? s.deckAPlaying : s.deckBPlaying,
              karaokeSong: d === 'A' ? deckAKaraokeSongRef.current : deckBKaraokeSongRef.current,
            };
          }
        }
        return null;
      };

      const infoA = getVideoSource('A');
      const infoB = getVideoSource('B');
      const dominantDeck: 'A' | 'B' = s.crossfader <= 0.5 ? 'A' : 'B';

      let chosen: ReturnType<typeof getVideoSource> = null;
      if (opts?.forceDeck === 'A' && infoA) {
        chosen = infoA;
      } else if (opts?.forceDeck === 'B' && infoB) {
        chosen = infoB;
      } else if (infoA?.isPlaying && infoB?.isPlaying) {
        chosen = dominantDeck === 'A' ? infoA : infoB;
      } else if (infoA?.isPlaying) {
        chosen = infoA;
      } else if (infoB?.isPlaying) {
        chosen = infoB;
      } else if (dominantDeck === 'A' && infoA && (infoA.karaokeSong || lastDeckStageKeyRef.current?.startsWith(`A:${infoA.track.id}`))) {
        chosen = infoA;
      } else if (dominantDeck === 'B' && infoB && (infoB.karaokeSong || lastDeckStageKeyRef.current?.startsWith(`B:${infoB.track.id}`))) {
        chosen = infoB;
      } else if (infoA?.karaokeSong) {
        chosen = infoA;
      } else if (infoB?.karaokeSong) {
        chosen = infoB;
      }

      if (!chosen) {
        if (lastDeckStageKeyRef.current !== null) {
          lastDeckStageKeyRef.current = null;
          onUpdateVdjStage({
            active: false,
            isPlaying: false,
            youtubeId: null,
            streamUrl: null,
            updatedAt: Date.now(),
          });
        }
        return;
      }

      const isKaraoke =
        Boolean(chosen.karaokeSong) ||
        workflowModeRef.current === 'karaoke' ||
        /karaoke/i.test(chosen.track.genre || chosen.track.title || '');
      const livePos =
        opts?.positionSec !== undefined
          ? Math.max(0, Math.floor(opts.positionSec))
          : Math.max(0, Math.floor(getLiveDeckTime(chosen.deck)));

      const stateKey = `${chosen.deck}:${chosen.track.id}:${chosen.youtubeId || chosen.streamUrl}:${chosen.isPlaying ? '1' : '0'}:${isKaraoke ? 'k' : 'v'}`;
      if (!opts?.forcePush && opts?.positionSec === undefined && lastDeckStageKeyRef.current === stateKey) {
        return;
      }
      lastDeckStageKeyRef.current = stateKey;

      onUpdateVdjStage({
        active: true,
        mode: isKaraoke ? 'karaoke' : 'vdj',
        youtubeId: chosen.youtubeId,
        streamUrl: chosen.streamUrl,
        title: chosen.karaokeSong?.songTitle || chosen.track.title,
        artist: chosen.karaokeSong?.artist || chosen.track.artist || '',
        singerName: chosen.karaokeSong?.singerName || '',
        keyShift: chosen.karaokeSong?.keyShift || 0,
        channelLabel: chosen.track.genre || '',
        isPlaying: chosen.isPlaying,
        positionSec: livePos,
        updatedAt: Date.now(),
      });
    },
    [getLiveDeckTime, onUpdateVdjStage]
  );
  syncActiveDeckToStageTvRef.current = syncActiveDeckToStageTv;

  const dominantDeckSide: 'A' | 'B' = crossfader <= 0.5 ? 'A' : 'B';

  // Reactively sync Deck A/B video changes, play/pause, karaoke singer state, and crossfader side to Pop-Out Stage TV
  useEffect(() => {
    syncActiveDeckToStageTv();
  }, [
    deckATrack?.id,
    deckATrack?.youtubeId,
    deckATrack?.localObjectUrl,
    deckATrack?.streamUrl,
    deckATrack?.isVideo,
    deckBTrack?.id,
    deckBTrack?.youtubeId,
    deckBTrack?.localObjectUrl,
    deckBTrack?.streamUrl,
    deckBTrack?.isVideo,
    deckAPlaying,
    deckBPlaying,
    deckAKaraokeSong?.id,
    deckBKaraokeSong?.id,
    dominantDeckSide,
    workflowMode,
    syncActiveDeckToStageTv,
  ]);

  // 4-second live timestamp heartbeat while a deck video is playing so newly opened pop-outs lock immediately to the current second
  useEffect(() => {
    if (!deckAPlaying && !deckBPlaying) return;
    const heartbeat = window.setInterval(() => {
      syncActiveDeckToStageTvRef.current({ forcePush: true });
    }, 4000);
    return () => window.clearInterval(heartbeat);
  }, [deckAPlaying, deckBPlaying]);

  // Auto-detect real BPM, downbeat phase & waveform overview peaks whenever a local track loads
  useEffect(() => {
    const analyzeDeck = (
      deck: 'A' | 'B',
      track: DjDeckTrack | null,
      setGrid: React.Dispatch<React.SetStateAction<DeckBeatGridState>>,
      setPeaks: React.Dispatch<React.SetStateAction<number[] | null>>
    ) => {
      if (!track) {
        setPeaks(null);
        setGrid((prev) => ({ ...prev, loopActive: false, isAnalyzingBpm: false }));
        return;
      }

      const cached = bpmCacheRef.current.get(track.id);
      if (cached) {
        setPeaks(cached.peaks);
        setGrid((prev) => ({
          ...prev,
          baseBpm: cached.bpm,
          gridOffsetSec: cached.gridOffsetSec,
          bpmConfidence: 'detected',
          isAnalyzingBpm: false,
          loopActive: false,
        }));
        return;
      }

      // Reset loop & apply track metadata BPM if known while analyzing
      setGrid((prev) => ({
        ...prev,
        baseBpm: track.bpm && track.bpm >= 65 && track.bpm <= 190 ? track.bpm : prev.baseBpm,
        gridOffsetSec: 0,
        loopActive: false,
        bpmConfidence: track.bpm ? 'detected' : 'estimated',
        isAnalyzingBpm: Boolean(track.source === 'local_file' && track.localObjectUrl),
      }));
      setPeaks(null);

      if (track.source === 'local_file' && track.localObjectUrl) {
        let cancelled = false;
        void detectLocalAudioBpmAndGrid(track.localObjectUrl).then((res) => {
          if (cancelled) return;
          if (res) {
            bpmCacheRef.current.set(track.id, res);
            setPeaks(res.peaks);
            setGrid((prev) => ({
              ...prev,
              baseBpm: res.bpm,
              gridOffsetSec: res.gridOffsetSec,
              bpmConfidence: 'detected',
              isAnalyzingBpm: false,
            }));
          } else {
            setGrid((prev) => ({ ...prev, isAnalyzingBpm: false }));
          }
        });
        return () => {
          cancelled = true;
        };
      }
      return undefined;
    };

    const cleanA = analyzeDeck('A', deckATrack, setDeckABeatGrid, setDeckAPeaks);
    return cleanA;
  }, [deckATrack?.id, deckATrack?.localObjectUrl]);

  useEffect(() => {
    const track = deckBTrack;
    if (!track) {
      setDeckBPeaks(null);
      setDeckBBeatGrid((prev) => ({ ...prev, loopActive: false, isAnalyzingBpm: false }));
      return;
    }
    const cached = bpmCacheRef.current.get(track.id);
    if (cached) {
      setDeckBPeaks(cached.peaks);
      setDeckBBeatGrid((prev) => ({
        ...prev,
        baseBpm: cached.bpm,
        gridOffsetSec: cached.gridOffsetSec,
        bpmConfidence: 'detected',
        isAnalyzingBpm: false,
        loopActive: false,
      }));
      return;
    }
    setDeckBBeatGrid((prev) => ({
      ...prev,
      baseBpm: track.bpm && track.bpm >= 65 && track.bpm <= 190 ? track.bpm : prev.baseBpm,
      gridOffsetSec: 0,
      loopActive: false,
      bpmConfidence: track.bpm ? 'detected' : 'estimated',
      isAnalyzingBpm: Boolean(track.source === 'local_file' && track.localObjectUrl),
    }));
    setDeckBPeaks(null);

    if (track.source === 'local_file' && track.localObjectUrl) {
      let cancelled = false;
      void detectLocalAudioBpmAndGrid(track.localObjectUrl).then((res) => {
        if (cancelled) return;
        if (res) {
          bpmCacheRef.current.set(track.id, res);
          setDeckBPeaks(res.peaks);
          setDeckBBeatGrid((prev) => ({
            ...prev,
            baseBpm: res.bpm,
            gridOffsetSec: res.gridOffsetSec,
            bpmConfidence: 'detected',
            isAnalyzingBpm: false,
          }));
        } else {
          setDeckBBeatGrid((prev) => ({ ...prev, isAnalyzingBpm: false }));
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [deckBTrack?.id, deckBTrack?.localObjectUrl]);

  // Transport controls per deck
  const toggleDeckPlayPause = useCallback(
    (deck: 'A' | 'B', opts?: { preserveFadeMultiplier?: boolean }) => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      const isPlaying = deck === 'A' ? s.deckAPlaying : s.deckBPlaying;
      const setPlaying = deck === 'A' ? setDeckAPlaying : setDeckBPlaying;
      const pendingSeekRef = deck === 'A' ? pendingSeekARef : pendingSeekBRef;

      if (!track) return;

      if (!isPlaying) {
        ensureDeckAudibleOnPlay(deck, { preserveFadeMultiplier: opts?.preserveFadeMultiplier });
      }

      if (track.source === 'local_file') {
        const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
        const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;

        // If Studio AI HTDemucs stems are active on this deck, drive sample-locked 5-stem playback directly
        if (nodes?.aiStemPlayer.hasStems()) {
          if (audioEl) audioEl.pause();
          if (isPlaying) {
            cuePreviewActiveRef.current[deck] = false;
            nodes.aiStemPlayer.pause();
            if (deck === 'A') stateRef.current.deckAPlaying = false;
            else stateRef.current.deckBPlaying = false;
            setPlaying(false);
            recordCueBookmark(deck, track, nodes.aiStemPlayer.getCurrentTime());
          } else {
            if (nodes.ctx.state === 'suspended') {
              nodes.ctx.resume().then(() => applyLiveAudioGains()).catch(() => {});
            }
            if (deck === 'A') stateRef.current.deckAPlaying = true;
            else stateRef.current.deckBPlaying = true;
            applyLiveAudioGains();
            const desiredSec =
              pendingSeekRef.current ??
              (deck === 'A' ? stateRef.current.deckATime : stateRef.current.deckBTime);
            pendingSeekRef.current = null;
            nodes.aiStemPlayer.play(desiredSec);
            setPlaying(true);
          }
          return;
        }

        if (!audioEl) return;

        const playWithUrl = (url: string) => {
          const desiredSec = pendingSeekRef.current ?? (deck === 'A' ? stateRef.current.deckATime : stateRef.current.deckBTime);
          if (audioEl.src !== url) {
            pendingSeekRef.current = desiredSec > 0 ? desiredSec : null;
            audioEl.src = url;
            audioEl.load();
          } else if (pendingSeekRef.current !== null && audioEl.readyState >= 1) {
            audioEl.currentTime = pendingSeekRef.current;
            pendingSeekRef.current = null;
          }
          ensureWebAudioGraph(deck);
          const liveNodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
          if (liveNodes && liveNodes.ctx.state === 'suspended') {
            liveNodes.ctx.resume().then(() => applyLiveAudioGains()).catch(() => {});
          }
          if (deck === 'A') stateRef.current.deckAPlaying = true;
          else stateRef.current.deckBPlaying = true;
          applyLiveAudioGains();
          audioEl
            .play()
            .then(() => {
              if (deck === 'A') stateRef.current.deckAPlaying = true;
              else stateRef.current.deckBPlaying = true;
              setPlaying(true);
              applyLiveAudioGains();
            })
            .catch(() => {
              if (deck === 'A') stateRef.current.deckAPlaying = false;
              else stateRef.current.deckBPlaying = false;
              setPlaying(false);
            });
        };

        if (isPlaying) {
          cuePreviewActiveRef.current[deck] = false;
          audioEl.pause();
          if (deck === 'A') stateRef.current.deckAPlaying = false;
          else stateRef.current.deckBPlaying = false;
          setPlaying(false);
          recordCueBookmark(deck, track, audioEl.currentTime);
          return;
        }

        if (track.localObjectUrl) {
          playWithUrl(track.localObjectUrl);
        } else if (hasLocalMediaSource(track)) {
          void resolveLocalTrackBlobUrl(deck, track).then((blobUrl) => {
            if (!blobUrl) {
              setFadeBanner({
                type: 'warn',
                text: `Re-select "${track.localFileName || track.title}" or reconnect your mounted folder to play.`,
              });
              return;
            }
            const updatedTrack = { ...track, localObjectUrl: blobUrl };
            if (deck === 'A') {
              setDeckATrack(updatedTrack);
              stateRef.current.deckATrack = updatedTrack;
            } else {
              setDeckBTrack(updatedTrack);
              stateRef.current.deckBTrack = updatedTrack;
            }
            playWithUrl(blobUrl);
          });
        } else {
          setFadeBanner({
            type: 'warn',
            text: `Re-select "${track.localFileName || track.title}" via Add Local Files or Reconnect Saved Folder to play after a browser refresh.`,
          });
        }
        return;
      }

      if (track.source === 'youtube' && track.youtubeId) {
        const yt = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
        const ready = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
        if (!yt || !ready) return;
        try {
          if (isPlaying) {
            cuePreviewActiveRef.current[deck] = false;
            const cur = yt.getCurrentTime();
            yt.pauseVideo();
            if (deck === 'A') stateRef.current.deckAPlaying = false;
            else stateRef.current.deckBPlaying = false;
            setPlaying(false);
            recordCueBookmark(deck, track, cur);
          } else {
            if (deck === 'A') stateRef.current.deckAPlaying = true;
            else stateRef.current.deckBPlaying = true;
            applyLiveAudioGains();
            yt.playVideo();
            setPlaying(true);
            window.setTimeout(() => applyLiveAudioGains(), 250);
          }
        } catch {}
      }
    },
    [
      applyLiveAudioGains,
      ensureDeckAudibleOnPlay,
      ensureWebAudioGraph,
      hasLocalMediaSource,
      recordCueBookmark,
      resolveLocalTrackBlobUrl,
    ]
  );

  const seekDeck = useCallback(
    (deck: 'A' | 'B', sec: number) => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      if (!track) return;

      const target = Math.max(0, Math.round(sec * 100) / 100);
      const pendingSeekRef = deck === 'A' ? pendingSeekARef : pendingSeekBRef;

      if (deck === 'A') {
        stateRef.current.deckATime = target;
        setDeckATime(target);
      } else {
        stateRef.current.deckBTime = target;
        setDeckBTime(target);
      }

      if (track.source === 'local_file') {
        const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
        if (nodes?.aiStemPlayer.hasStems()) {
          nodes.aiStemPlayer.seek(target);
          pendingSeekRef.current = null;
        }
        const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
        if (audioEl) {
          if (track.localObjectUrl && audioEl.src !== track.localObjectUrl) {
            pendingSeekRef.current = nodes?.aiStemPlayer.hasStems() ? null : target;
            audioEl.src = track.localObjectUrl;
            audioEl.load();
          } else if (audioEl.readyState >= 1) {
            const clamped =
              Number.isFinite(audioEl.duration) && audioEl.duration > 0
                ? Math.min(target, Math.max(0, audioEl.duration - 0.05))
                : target;
            audioEl.currentTime = clamped;
            pendingSeekRef.current = null;
          } else if (!nodes?.aiStemPlayer.hasStems()) {
            pendingSeekRef.current = target;
          }
        }
      } else if (track.source === 'youtube') {
        const yt = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
        const ready = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
        if (yt && ready) {
          try {
            yt.seekTo(target, true);
          } catch {}
        }
      }
      recordCueBookmark(deck, track, target);
      syncActiveDeckToStageTvRef.current({ forceDeck: deck, positionSec: target, forcePush: true });
    },
    [recordCueBookmark]
  );

  // High-precision beat-locked loop monitor (wraps playback seamlessly at cue/loop out point)
  useEffect(() => {
    if (!((deckAPlaying && deckABeatGrid.loopActive) || (deckBPlaying && deckBBeatGrid.loopActive))) {
      return;
    }
    const timer = window.setInterval(() => {
      const checkDeckLoop = (deck: 'A' | 'B') => {
        const isPlay = deck === 'A' ? stateRef.current.deckAPlaying : stateRef.current.deckBPlaying;
        const grid = deck === 'A' ? deckABeatGridRef.current : deckBBeatGridRef.current;
        if (!isPlay || !grid.loopActive) return;
        const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
        const effBpm = Math.max(55, Math.min(220, grid.baseBpm * pitchNow));
        const loopDurSec = grid.cueLoopBeats * (60 / effBpm);
        const loopEndSec = grid.loopStartSec + loopDurSec;
        const liveT = getLiveDeckTime(deck);
        if (liveT >= loopEndSec - 0.025) {
          seekDeck(deck, grid.loopStartSec);
        }
      };
      checkDeckLoop('A');
      checkDeckLoop('B');
    }, 30);
    return () => window.clearInterval(timer);
  }, [deckAPlaying, deckBPlaying, deckABeatGrid.loopActive, deckBBeatGrid.loopActive, getLiveDeckTime, seekDeck]);

  const handleSelectCuePreset = useCallback((deck: 'A' | 'B', beats: CueLoopBeatPreset) => {
    const setGrid = deck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
    setGrid((prev) => ({ ...prev, cueLoopBeats: beats }));
  }, []);

  const handleToggleDeckLoop = useCallback(
    (deck: 'A' | 'B') => {
      const setGrid = deck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
      const curGrid = deck === 'A' ? deckABeatGridRef.current : deckBBeatGridRef.current;
      if (curGrid.loopActive) {
        setGrid((prev) => ({ ...prev, loopActive: false }));
      } else {
        const nowSec = getLiveDeckTime(deck);
        setGrid((prev) => ({ ...prev, loopActive: true, loopStartSec: nowSec }));
      }
    },
    [getLiveDeckTime]
  );

  const handleBeatJump = useCallback(
    (deck: 'A' | 'B', direction: -1 | 1) => {
      const grid = deck === 'A' ? deckABeatGridRef.current : deckBBeatGridRef.current;
      const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
      const effBpm = Math.max(55, Math.min(220, grid.baseBpm * pitchNow));
      const jumpSec = grid.cueLoopBeats * (60 / effBpm) * direction;
      const dur = deck === 'A' ? deckADuration : deckBDuration;
      const target = Math.max(0, Math.min(Math.max(1, dur), getLiveDeckTime(deck) + jumpSec));
      seekDeck(deck, target);
      if (grid.loopActive) {
        const setGrid = deck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
        setGrid((prev) => ({ ...prev, loopStartSec: target }));
      }
    },
    [deckADuration, deckBDuration, getLiveDeckTime, seekDeck]
  );

  const handleTapBpm = useCallback((deck: 'A' | 'B') => {
    const now = performance.now();
    const taps = tapTimesRef.current[deck];
    const recent = taps.length > 0 && now - taps[taps.length - 1] > 2200 ? [] : [...taps];
    recent.push(now);
    const trimmed = recent.slice(-6);
    tapTimesRef.current[deck] = trimmed;

    if (trimmed.length >= 2) {
      let totalInterval = 0;
      for (let i = 1; i < trimmed.length; i++) {
        totalInterval += trimmed[i] - trimmed[i - 1];
      }
      const avgMs = totalInterval / (trimmed.length - 1);
      if (avgMs > 250 && avgMs < 1100) {
        const pitchNow = deck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
        const tappedBaseBpm = Math.round((60000 / avgMs / Math.max(0.5, pitchNow)) * 10) / 10;
        const setGrid = deck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
        setGrid((prev) => ({
          ...prev,
          baseBpm: Math.max(65, Math.min(195, tappedBaseBpm)),
          bpmConfidence: 'tapped',
        }));
      }
    }
  }, []);

  const handleNudgeGridOffset = useCallback((deck: 'A' | 'B', deltaSec: number) => {
    const setGrid = deck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
    setGrid((prev) => ({
      ...prev,
      gridOffsetSec: Number((prev.gridOffsetSec + deltaSec).toFixed(3)),
    }));
  }, []);

  // Precise Auto-BPM Synchronization & Beat Phase Match between Deck A and Deck B
  const handleSyncDeckToOther = useCallback(
    (slaveDeck: 'A' | 'B') => {
      const masterDeck: 'A' | 'B' = slaveDeck === 'A' ? 'B' : 'A';
      const slaveGrid = slaveDeck === 'A' ? deckABeatGridRef.current : deckBBeatGridRef.current;
      const masterGrid = masterDeck === 'A' ? deckABeatGridRef.current : deckBBeatGridRef.current;
      const masterPitch = masterDeck === 'A' ? deckAPitchRef.current : deckBPitchRef.current;
      const masterEffBpm = masterGrid.baseBpm * masterPitch;

      const slaveTrack = slaveDeck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      const nextPitch = computeSyncedPitchRate(slaveGrid.baseBpm, masterEffBpm);

      if (slaveTrack?.source === 'local_file') {
        if (slaveDeck === 'A') setDeckAPitch(nextPitch);
        else setDeckBPitch(nextPitch);
      } else {
        // For streaming/YouTube tracks (fixed playbackRate = 1.0), align grid BPM so visual beat-match stays locked
        const setSlaveGrid = slaveDeck === 'A' ? setDeckABeatGrid : setDeckBBeatGrid;
        setSlaveGrid((prev) => ({
          ...prev,
          baseBpm: Math.round(masterEffBpm * 10) / 10,
        }));
      }

      // Snap beat phase cleanly onto the master deck when both are playable
      const slaveEffBpm = slaveTrack?.source === 'local_file' ? slaveGrid.baseBpm * nextPitch : masterEffBpm;
      const masterTime = getLiveDeckTime(masterDeck);
      const slaveTime = getLiveDeckTime(slaveDeck);
      if (isTrackPlayableOnDeck(slaveTrack) && (stateRef.current.deckAPlaying || stateRef.current.deckBPlaying)) {
        const alignedSec = computePhaseMatchedSeekSec(
          slaveTime,
          slaveEffBpm,
          slaveGrid.gridOffsetSec,
          masterTime,
          masterEffBpm,
          masterGrid.gridOffsetSec
        );
        if (Math.abs(alignedSec - slaveTime) > 0.015) {
          seekDeck(slaveDeck, alignedSec);
        }
      }

      setFadeBanner({
        type: 'success',
        text: `Deck ${slaveDeck} Auto-Synced to Deck ${masterDeck} (${masterEffBpm.toFixed(1)} BPM · Phase Aligned)`,
      });
    },
    [getLiveDeckTime, isTrackPlayableOnDeck, seekDeck]
  );

  const setDeckCueHere = useCallback(
    (deck: 'A' | 'B') => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      if (!track) return;

      const exactSec = getLiveDeckTime(deck);
      if (deck === 'A') {
        stateRef.current.deckACueSec = exactSec;
        setDeckACueSec(exactSec);
      } else {
        stateRef.current.deckBCueSec = exactSec;
        setDeckBCueSec(exactSec);
      }
      recordCueBookmark(deck, track, exactSec);

      setCueSetFlash({ deck, sec: exactSec });
      if (cueSetFlashTimerRef.current) window.clearTimeout(cueSetFlashTimerRef.current);
      cueSetFlashTimerRef.current = window.setTimeout(() => {
        setCueSetFlash(null);
      }, 1600);
    },
    [getLiveDeckTime, recordCueBookmark]
  );

  const pauseDeckImmediate = useCallback((deck: 'A' | 'B') => {
    const track = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
    if (deck === 'A') {
      stateRef.current.deckAPlaying = false;
      setDeckAPlaying(false);
    } else {
      stateRef.current.deckBPlaying = false;
      setDeckBPlaying(false);
    }
    if (track?.source === 'local_file') {
      const nodes = deck === 'A' ? webAudioARef.current : webAudioBRef.current;
      if (nodes?.aiStemPlayer.hasStems()) {
        nodes.aiStemPlayer.pause();
      }
      const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
      if (audioEl) audioEl.pause();
    } else if (track?.source === 'youtube') {
      const yt = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
      const ready = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
      if (yt && ready) {
        try {
          yt.pauseVideo();
        } catch {}
      }
    }
  }, []);

  // Standard DJ CUE trigger (used by MIDI & keyboard): pauses if playing & jumps straight to saved Cue Point
  const triggerDeckCue = useCallback(
    (deck: 'A' | 'B') => {
      const cue = deck === 'A' ? stateRef.current.deckACueSec : stateRef.current.deckBCueSec;
      const isPlaying = deck === 'A' ? stateRef.current.deckAPlaying : stateRef.current.deckBPlaying;
      cuePreviewActiveRef.current[deck] = false;
      if (isPlaying) {
        pauseDeckImmediate(deck);
      }
      seekDeck(deck, cue);
    },
    [pauseDeckImmediate, seekDeck]
  );

  // Mouse/Touch Press-and-Hold CUE button behavior for DJs without a hardware controller:
  // - While playing: stops and returns cleanly to the saved Cue Point.
  // - While paused away from Cue: jumps cleanly to the saved Cue Point.
  // - While paused AT the Cue Point: plays from Cue while held, and snaps back to Cue on release!
  const handleCuePressDown = useCallback(
    (deck: 'A' | 'B') => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      if (!track || !isTrackPlayableOnDeck(track)) return;

      const cue = deck === 'A' ? s.deckACueSec : s.deckBCueSec;
      const isPlaying = deck === 'A' ? s.deckAPlaying : s.deckBPlaying;
      const liveTime = getLiveDeckTime(deck);

      if (isPlaying) {
        cuePreviewActiveRef.current[deck] = false;
        pauseDeckImmediate(deck);
        seekDeck(deck, cue);
        return;
      }

      if (Math.abs(liveTime - cue) <= 0.45) {
        cuePreviewActiveRef.current[deck] = true;
        seekDeck(deck, cue);
        toggleDeckPlayPause(deck);
      } else {
        cuePreviewActiveRef.current[deck] = false;
        seekDeck(deck, cue);
      }
    },
    [getLiveDeckTime, isTrackPlayableOnDeck, pauseDeckImmediate, seekDeck, toggleDeckPlayPause]
  );

  const handleCuePressUp = useCallback(
    (deck: 'A' | 'B') => {
      if (!cuePreviewActiveRef.current[deck]) return;
      cuePreviewActiveRef.current[deck] = false;
      const cue = deck === 'A' ? stateRef.current.deckACueSec : stateRef.current.deckBCueSec;
      pauseDeckImmediate(deck);
      seekDeck(deck, cue);
    },
    [pauseDeckImmediate, seekDeck]
  );

  const stopDeck = useCallback(
    (deck: 'A' | 'B') => {
      const track = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      cuePreviewActiveRef.current[deck] = false;
      if (deck === 'A') {
        pendingSeekARef.current = null;
        stateRef.current.deckAPlaying = false;
        stateRef.current.deckATime = 0;
        setDeckAPlaying(false);
        setDeckATime(0);
        if (webAudioARef.current?.aiStemPlayer.hasStems()) {
          webAudioARef.current.aiStemPlayer.pause();
          webAudioARef.current.aiStemPlayer.seek(0);
        }
        if (audioARef.current) {
          audioARef.current.pause();
          if (audioARef.current.readyState >= 1) audioARef.current.currentTime = 0;
        }
        if (track?.source === 'youtube' && ytPlayerARef.current && ytReadyARef.current) {
          try {
            ytPlayerARef.current.pauseVideo();
            ytPlayerARef.current.seekTo(0, true);
          } catch {}
        }
      } else {
        pendingSeekBRef.current = null;
        stateRef.current.deckBPlaying = false;
        stateRef.current.deckBTime = 0;
        setDeckBPlaying(false);
        setDeckBTime(0);
        if (webAudioBRef.current?.aiStemPlayer.hasStems()) {
          webAudioBRef.current.aiStemPlayer.pause();
          webAudioBRef.current.aiStemPlayer.seek(0);
        }
        if (audioBRef.current) {
          audioBRef.current.pause();
          if (audioBRef.current.readyState >= 1) audioBRef.current.currentTime = 0;
        }
        if (track?.source === 'youtube' && ytPlayerBRef.current && ytReadyBRef.current) {
          try {
            ytPlayerBRef.current.pauseVideo();
            ytPlayerBRef.current.seekTo(0, true);
          } catch {}
        }
      }
      if (track) recordCueBookmark(deck, track, 0);
    },
    [recordCueBookmark]
  );

  // Smooth Auto-Crossfade between Deck A and Deck B
  const runAutoCrossfade = useCallback((target: 0 | 1) => {
    if (autoCrossfadeIntervalRef.current) {
      window.clearInterval(autoCrossfadeIntervalRef.current);
      autoCrossfadeIntervalRef.current = null;
    }
    const startVal = stateRef.current.crossfader;
    const dur = stateRef.current.fadeDurationMs;
    const stepMs = 50;
    const totalSteps = Math.max(1, Math.round(dur / stepMs));
    let step = 0;

    autoCrossfadeIntervalRef.current = window.setInterval(() => {
      step += 1;
      const p = Math.min(1, step / totalSteps);
      const next = Number((startVal + (target - startVal) * p).toFixed(3));
      stateRef.current.crossfader = next;
      setCrossfader(next);
      if (p >= 1 && autoCrossfadeIntervalRef.current) {
        window.clearInterval(autoCrossfadeIntervalRef.current);
        autoCrossfadeIntervalRef.current = null;
      }
    }, stepMs);
  }, []);
  runAutoCrossfadeRef.current = runAutoCrossfade;

  // =========================================================================
  // KARAOKE -> DUAL-DECK AUTO-FADE IN (RESUME EXACT SAVED CUE & AUTO-PLAY)
  // =========================================================================
  useEffect(() => {
    const handleEmergencyDjFadeIn = (ev: Event) => {
      const custom = ev as CustomEvent<{ durationMs?: number; ensureAutoPlay?: boolean }>;
      const s = stateRef.current;
      const durationMs = Math.max(500, Math.min(10000, Number(custom.detail?.durationMs) || s.fadeDurationMs || 3500));

      if (activeFadeIntervalRef.current) {
        window.clearInterval(activeFadeIntervalRef.current);
        activeFadeIntervalRef.current = null;
      }

      // Ensure Auto-Play (auto-advance assigned playlist) is ON when resuming from Karaoke
      if (custom.detail?.ensureAutoPlay !== false) {
        stateRef.current.autoAdvanceQueue = true;
        setAutoAdvanceQueue(true);
      }

      // 1. Resolve which track & timestamp to resume from
      const bookmark = s.cueBookmark;
      let targetDeck: 'A' | 'B' = bookmark?.deck || 'A';
      let targetTrack: DjDeckTrack | null = null;
      let resumeSec = bookmark?.positionSec || 0;

      if (bookmark) {
        targetTrack =
          s.playlist.find((t) => t.id === bookmark.trackId) ||
          (s.deckATrack?.id === bookmark.trackId ? s.deckATrack : null) ||
          (s.deckBTrack?.id === bookmark.trackId ? s.deckBTrack : null) ||
          s.playlist[bookmark.playlistIndex] ||
          null;
      }

      if (!targetTrack || !isTrackPlayableOnDeck(targetTrack)) {
        // Fallback to active deck track if mixable, or first mixable track in assigned playlist
        if (isTrackPlayableOnDeck(s.deckATrack)) {
          targetTrack = s.deckATrack;
        } else if (isTrackPlayableOnDeck(s.deckBTrack)) {
          targetTrack = s.deckBTrack;
        } else {
          targetTrack = s.playlist.find((t) => isTrackPlayableOnDeck(t)) || null;
        }
        resumeSec = 0;
        targetDeck = 'A';
      }

      if (!targetTrack) {
        setFadeBanner({
          type: 'warn',
          text: 'Switched to Dual-Deck DJ, but no playable Local or YouTube track is assigned in your playlist yet. Add tracks below.',
        });
        return;
      }

      // Pause the opposite deck immediately so only the resumed playlist track plays
      const otherDeck: 'A' | 'B' = targetDeck === 'A' ? 'B' : 'A';
      pauseDeckImmediate(otherDeck);

      // 2. Focus crossfader onto target deck & start fade multiplier at 0
      const targetXf = targetDeck === 'A' ? 0 : 1;
      setIsAutoFading(true);
      stateRef.current.crossfader = targetXf;
      setCrossfader(targetXf);
      if (targetDeck === 'A') {
        fadeMultiplierARef.current = 0;
        fadeMultiplierBRef.current = 1;
      } else {
        fadeMultiplierBRef.current = 0;
        fadeMultiplierARef.current = 1;
      }

      // 3. Load/seek track to saved cue position and start playing silently at 0%
      const loadedOnTarget = targetDeck === 'A' ? s.deckATrack : s.deckBTrack;
      if (loadedOnTarget?.id === targetTrack.id) {
        seekDeck(targetDeck, resumeSec);
        const currentlyPlaying = targetDeck === 'A' ? stateRef.current.deckAPlaying : stateRef.current.deckBPlaying;
        if (!currentlyPlaying) {
          toggleDeckPlayPause(targetDeck, { preserveFadeMultiplier: true });
        }
      } else {
        loadTrackToDeck(targetDeck, targetTrack, {
          autoplay: true,
          startSec: resumeSec,
          preserveFadeMultiplier: true,
        });
      }
      applyLiveAudioGains();

      setFadeBanner({
        type: 'success',
        text: `Dual-Deck Auto-Play Resumed: "${targetTrack.title}" on Deck ${targetDeck} from ${formatClock(resumeSec)} (${(durationMs / 1000).toFixed(1)}s fade)`,
      });

      // 4. Ramp target deck fade multiplier from 0 -> 1 smoothly
      const stepMs = 75;
      const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
      let step = 0;

      activeFadeIntervalRef.current = window.setInterval(() => {
        step += 1;
        const progress = Math.min(1, step / totalSteps);
        const eased = Math.sin((progress * Math.PI) / 2);
        if (targetDeck === 'A') fadeMultiplierARef.current = eased;
        else fadeMultiplierBRef.current = eased;
        applyLiveAudioGains();

        if (progress >= 1) {
          if (activeFadeIntervalRef.current) {
            window.clearInterval(activeFadeIntervalRef.current);
            activeFadeIntervalRef.current = null;
          }
          fadeMultiplierARef.current = 1;
          fadeMultiplierBRef.current = 1;
          applyLiveAudioGains();
          setIsAutoFading(false);
        }
      }, stepMs);
    };

    const handleDjFadeOutForKaraoke = (ev: Event) => {
      const custom = ev as CustomEvent<{ durationMs?: number }>;
      const s = stateRef.current;
      const isAnyPlaying = s.deckAPlaying || s.deckBPlaying;
      if (!isAnyPlaying) return;

      const durationMs = Math.max(400, Math.min(8000, Number(custom.detail?.durationMs) || s.fadeDurationMs || 2500));
      if (activeFadeIntervalRef.current) {
        window.clearInterval(activeFadeIntervalRef.current);
        activeFadeIntervalRef.current = null;
      }

      // Bookmark exact live playback position before fading out so returning resumes at the exact second
      const activeDeck: 'A' | 'B' = s.deckAPlaying ? 'A' : 'B';
      const activeTrack = activeDeck === 'A' ? s.deckATrack : s.deckBTrack;
      if (activeTrack) {
        const exactPos = getLiveDeckTime(activeDeck);
        recordCueBookmark(activeDeck, activeTrack, exactPos);
      }

      setIsAutoFading(true);
      const stepMs = 75;
      const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
      let step = 0;

      activeFadeIntervalRef.current = window.setInterval(() => {
        step += 1;
        const progress = Math.min(1, step / totalSteps);
        const eased = Math.cos((progress * Math.PI) / 2);
        fadeMultiplierARef.current = eased;
        fadeMultiplierBRef.current = eased;
        applyLiveAudioGains();

        if (progress >= 1) {
          if (activeFadeIntervalRef.current) {
            window.clearInterval(activeFadeIntervalRef.current);
            activeFadeIntervalRef.current = null;
          }
          // Bookmark final position right before pausing cleanly
          const latest = stateRef.current;
          const finalDeck: 'A' | 'B' | null = latest.deckAPlaying ? 'A' : latest.deckBPlaying ? 'B' : null;
          if (finalDeck) {
            const finalTrack = finalDeck === 'A' ? latest.deckATrack : latest.deckBTrack;
            if (finalTrack) {
              recordCueBookmark(finalDeck, finalTrack, getLiveDeckTime(finalDeck));
            }
          }
          pauseDeckImmediate('A');
          pauseDeckImmediate('B');
          fadeMultiplierARef.current = 1;
          fadeMultiplierBRef.current = 1;
          applyLiveAudioGains();
          setIsAutoFading(false);
        }
      }, stepMs);
    };

    window.addEventListener('crowdpilot:dj-emergency-fade-in', handleEmergencyDjFadeIn);
    window.addEventListener('crowdpilot:dj-fade-out-for-karaoke', handleDjFadeOutForKaraoke);
    return () => {
      window.removeEventListener('crowdpilot:dj-emergency-fade-in', handleEmergencyDjFadeIn);
      window.removeEventListener('crowdpilot:dj-fade-out-for-karaoke', handleDjFadeOutForKaraoke);
    };
  }, [applyLiveAudioGains, getLiveDeckTime, isTrackPlayableOnDeck, loadTrackToDeck, pauseDeckImmediate, recordCueBookmark, seekDeck, toggleDeckPlayPause]);

  // =========================================================================
  // UNIFIED HYBRID HANDOFF: KARAOKE (DECK A) <-> AUTO-DJ MUSIC (DECK B)
  // =========================================================================
  const handleFadeKaraokeToMusicB = useCallback(
    (markComplete: boolean = true) => {
      const s = stateRef.current;
      const durationMs = Math.max(600, Math.min(8000, s.fadeDurationMs || 3500));

      if (markComplete) {
        const activeSinger = deckAKaraokeSongRef.current || roomState.currentSong;
        if (activeSinger && onUpdateSongStatus) {
          onUpdateSongStatus(activeSinger.id, 'completed');
        }
        setDeckAKaraokeSong(null);
      }

      if (onUpdateVdjStage) {
        onUpdateVdjStage({ active: false, isPlaying: false, updatedAt: Date.now() });
      }

      // Ensure Auto-Advance stays ON for Deck B's assigned house playlist
      stateRef.current.autoAdvanceQueue = true;
      setAutoAdvanceQueue(true);

      // Resolve Deck B track & exact saved cue bookmark
      const bookmark = s.cueBookmark?.deck === 'B' ? s.cueBookmark : null;
      let targetTrack: DjDeckTrack | null = isTrackPlayableOnDeck(s.deckBTrack) ? s.deckBTrack : null;
      let resumeSec = 0;

      if (bookmark) {
        const bmTrack =
          (s.deckBTrack?.id === bookmark.trackId ? s.deckBTrack : null) ||
          s.playlist.find((t) => t.id === bookmark.trackId) ||
          null;
        if (bmTrack && isTrackPlayableOnDeck(bmTrack)) {
          targetTrack = bmTrack;
          resumeSec = bookmark.positionSec || 0;
        }
      } else if (targetTrack) {
        resumeSec = getLiveDeckTime('B');
      }

      if (!targetTrack) {
        targetTrack = s.playlist.find((t) => isTrackPlayableOnDeck(t)) || null;
        resumeSec = 0;
      }

      if (!targetTrack) {
        pauseDeckImmediate('A');
        setFadeBanner({
          type: 'warn',
          text: 'Karaoke ended. Add a Local or YouTube track to the DJ Crate so Deck B can auto-fade into music.',
        });
        return;
      }

      // Start or resume Deck B at exact saved position, then smoothly glide Crossfader A -> B
      if (s.deckBTrack?.id === targetTrack.id) {
        if (resumeSec > 0) seekDeck('B', resumeSec);
        if (!stateRef.current.deckBPlaying) {
          toggleDeckPlayPause('B');
        }
      } else {
        loadTrackToDeck('B', targetTrack, { autoplay: true, startSec: resumeSec });
      }

      runAutoCrossfade(1);
      setFadeBanner({
        type: 'success',
        text: `Fading to Auto-DJ Music on Deck B: "${targetTrack.title}" from ${formatClock(resumeSec)}`,
      });

      // Pause Deck A cleanly once the crossfade completes
      window.setTimeout(() => {
        if (stateRef.current.crossfader >= 0.92) {
          pauseDeckImmediate('A');
        }
      }, durationMs + 150);
    },
    [
      getLiveDeckTime,
      isTrackPlayableOnDeck,
      loadTrackToDeck,
      onUpdateSongStatus,
      onUpdateVdjStage,
      pauseDeckImmediate,
      roomState.currentSong,
      runAutoCrossfade,
      seekDeck,
      toggleDeckPlayPause,
    ]
  );

  useEffect(() => {
    handleFadeKaraokeToMusicRef.current = handleFadeKaraokeToMusicB;
  }, [handleFadeKaraokeToMusicB]);

  const handleFadeMusicBToKaraokeA = useCallback(() => {
    const s = stateRef.current;
    const durationMs = Math.max(600, Math.min(8000, s.fadeDurationMs || 3500));

    // Bookmark Deck B's exact live second before fading out so returning picks up seamlessly
    if (s.deckBTrack) {
      const exactBPos = getLiveDeckTime('B');
      recordCueBookmark('B', s.deckBTrack, exactBPos);
    }

    if (s.deckATrack && isTrackPlayableOnDeck(s.deckATrack) && !s.deckAPlaying) {
      toggleDeckPlayPause('A');
    }

    runAutoCrossfade(0);

    // Broadcast Karaoke Deck A video to Stage TV if it's a YouTube karaoke track
    if (s.deckATrack?.source === 'youtube' && s.deckATrack.youtubeId && onUpdateVdjStage) {
      const singer = deckAKaraokeSongRef.current || roomState.currentSong;
      onUpdateVdjStage({
        active: true,
        mode: 'karaoke',
        youtubeId: s.deckATrack.youtubeId,
        title: singer?.songTitle || s.deckATrack.title,
        artist: singer?.artist || s.deckATrack.artist,
        singerName: singer?.singerName || 'Singer',
        keyShift: singer?.keyShift || 0,
        isPlaying: true,
        positionSec: getLiveDeckTime('A'),
        updatedAt: Date.now(),
      });
    }

    setFadeBanner({
      type: 'info',
      text: 'Fading to Karaoke Stage (Deck A) — Deck B music position bookmarked.',
    });

    window.setTimeout(() => {
      if (stateRef.current.crossfader <= 0.08) {
        const latestB = stateRef.current.deckBTrack;
        if (latestB) {
          recordCueBookmark('B', latestB, getLiveDeckTime('B'));
        }
        pauseDeckImmediate('B');
      }
    }, durationMs + 150);
  }, [
    getLiveDeckTime,
    isTrackPlayableOnDeck,
    onUpdateVdjStage,
    pauseDeckImmediate,
    recordCueBookmark,
    roomState.currentSong,
    runAutoCrossfade,
    toggleDeckPlayPause,
  ]);

  // Load any Singer Rotation Karaoke song onto Deck A (or pre-cue on Deck B in Karaoke mode)
  const handleLoadKaraokeSongToDeck = useCallback(
    async (deck: 'A' | 'B', song: SongRequest, autoplay: boolean = true) => {
      setLoadingKaraokeSongId(song.id);
      try {
        let resolvedYoutubeId = song.youtubeId || '';
        let resolvedThumb = song.thumbnailUrl;
        let resolvedDuration = song.durationSec || 210;

        // Extract YouTube ID from streamUrl if present
        if (!resolvedYoutubeId && song.streamUrl) {
          const match = song.streamUrl.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
          if (match?.[1]) resolvedYoutubeId = match[1];
        }

        // Auto-resolve Karaoke lyric track via YouTube Search if not already attached
        if (!resolvedYoutubeId && song.source !== 'local' && song.source !== 'local_file') {
          const token = localStorage.getItem('pulsebeat_token') || '';
          const headers: Record<string, string> =
            token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {};
          const q = `${song.songTitle} ${song.artist || ''} karaoke lyrics`.trim();
          const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&mode=karaoke&limit=3`, {
            headers,
          });
          if (res.ok) {
            const data = await res.json();
            const list: StreamingPlaylistItem[] = Array.isArray(data.tracks)
              ? data.tracks
              : Array.isArray(data.results)
                ? data.results
                : [];
            const best = list.find((item) => Boolean(item.youtubeId));
            if (best?.youtubeId) {
              resolvedYoutubeId = best.youtubeId;
              resolvedThumb = best.thumbnailUrl || resolvedThumb;
              resolvedDuration = best.durationSec || resolvedDuration;
            }
          }
        }

        const isLocal = Boolean(song.streamUrl && (song.streamUrl.startsWith('blob:') || song.source === 'local_file'));
        const track: DjDeckTrack = {
          id: `karaoke_${song.id}_${Date.now().toString(36)}`,
          title: `${song.songTitle} (${song.singerName})`,
          artist: song.artist || 'Karaoke Stage',
          durationSec: resolvedDuration,
          source: isLocal ? 'local_file' : 'youtube',
          youtubeId: resolvedYoutubeId || undefined,
          localObjectUrl: isLocal ? song.streamUrl : undefined,
          streamUrl: song.streamUrl || (resolvedYoutubeId ? `https://www.youtube.com/watch?v=${resolvedYoutubeId}` : undefined),
          thumbnailUrl: resolvedThumb,
          genre: song.genre || 'Karaoke',
          addedAt: Date.now(),
        };

        if (!track.youtubeId && !track.localObjectUrl) {
          setFadeBanner({
            type: 'warn',
            text: `Could not auto-find a karaoke video for "${song.songTitle}". Use YouTube Search below to pick one manually.`,
          });
          setCrateTab('search');
          setSearchQuery(`${song.songTitle} ${song.artist || ''} karaoke`.trim());
          return;
        }

        // In Hybrid mode, bookmark Deck B's exact spot and smoothly fade B -> A when starting a singer on Deck A
        const s = stateRef.current;
        if (deck === 'A' && autoplay && workflowModeRef.current === 'both' && s.deckBPlaying && s.deckBTrack) {
          recordCueBookmark('B', s.deckBTrack, getLiveDeckTime('B'));
        }

        if (deck === 'A') setDeckAKaraokeSong(song);
        else setDeckBKaraokeSong(song);

        loadTrackToDeck(deck, track, { autoplay, startSec: 0 });

        if (onUpdateSongStatus) {
          onUpdateSongStatus(song.id, deck === 'A' && autoplay ? 'playing' : 'calling_singer');
        }

        if (deck === 'A' && autoplay) {
          runAutoCrossfade(0);
          if (workflowModeRef.current === 'both' && s.deckBPlaying) {
            const dur = Math.max(600, Math.min(8000, s.fadeDurationMs || 3500));
            window.setTimeout(() => {
              if (stateRef.current.crossfader <= 0.08) {
                if (stateRef.current.deckBTrack) {
                  recordCueBookmark('B', stateRef.current.deckBTrack, getLiveDeckTime('B'));
                }
                pauseDeckImmediate('B');
              }
            }, dur + 150);
          }

          if (onUpdateVdjStage && (resolvedYoutubeId || track.localObjectUrl || track.streamUrl)) {
            onUpdateVdjStage({
              active: true,
              mode: 'karaoke',
              youtubeId: resolvedYoutubeId || null,
              streamUrl: resolvedYoutubeId ? null : track.localObjectUrl || track.streamUrl || null,
              title: song.songTitle,
              artist: song.artist || '',
              singerName: song.singerName,
              keyShift: song.keyShift || 0,
              isPlaying: true,
              positionSec: 0,
              updatedAt: Date.now(),
            });
          }
        }

        setFadeBanner({
          type: 'success',
          text: `${deck === 'A' ? 'Live on Karaoke Deck A' : 'Pre-cued on Deck B'}: ${song.singerName} — "${song.songTitle}"`,
        });
      } finally {
        setLoadingKaraokeSongId(null);
      }
    },
    [
      getLiveDeckTime,
      loadTrackToDeck,
      onUpdateSongStatus,
      onUpdateVdjStage,
      pauseDeckImmediate,
      recordCueBookmark,
      runAutoCrossfade,
    ]
  );

  // Listen for direct deck loads, crate additions, and AutoMix playlists from Top Search & Media Library
  useEffect(() => {
    const handleDirectDeckLoad = (ev: Event) => {
      const custom = ev as CustomEvent<{
        deck?: 'A' | 'B';
        track?: DjDeckTrack;
        autoplay?: boolean;
      }>;
      const track = custom.detail?.track;
      if (!track) return;
      const targetDeck: 'A' | 'B' = custom.detail?.deck || 'A';
      const shouldAutoplay = Boolean(custom.detail?.autoplay);

      // Unlock both Web Audio graphs on user click so seamless handoffs never suspend
      ensureWebAudioGraph('A');
      ensureWebAudioGraph('B');

      if (targetDeck === 'A') {
        deckAKaraokeSongRef.current = null;
        setDeckAKaraokeSong(null);
      }

      setPlaylist((prev) => {
        const next = prev.some((p) => p.id === track.id) ? prev : [track, ...prev];
        stateRef.current.playlist = next;
        return next;
      });

      if (shouldAutoplay) {
        cancelAutoFades(true);
        const targetXf = targetDeck === 'A' ? 0 : 1;
        stateRef.current.crossfader = targetXf;
        setCrossfader(targetXf);
      }

      loadTrackToDeck(targetDeck, track, { autoplay: shouldAutoplay, startSec: 0 });
      setFadeBanner({
        type: 'success',
        text: `${shouldAutoplay ? 'Playing' : 'Loaded'} "${track.title}" on Deck ${targetDeck}`,
      });
    };
    window.addEventListener('showdrive:load-deck', handleDirectDeckLoad);

    const handleAddToCrate = (ev: Event) => {
      const custom = ev as CustomEvent<{ track?: DjDeckTrack }>;
      const track = custom.detail?.track;
      if (!track) return;
      setPlaylist((prev) => {
        if (prev.some((p) => p.id === track.id)) return prev;
        const next = [...prev, track];
        stateRef.current.playlist = next;
        return next;
      });
      setFadeBanner({
        type: 'success',
        text: `Added "${track.title}" to DJ Crate / AutoMix queue`,
      });
    };
    window.addEventListener('showdrive:add-to-crate', handleAddToCrate);

    const handleLoadAutoMixPlaylist = (ev: Event) => {
      (window as unknown as { __showdrivePendingAutoMix?: unknown }).__showdrivePendingAutoMix = undefined;
      const custom = ev as CustomEvent<{
        name?: string;
        tracks?: Array<{
          id: string;
          title: string;
          artist: string;
          durationSec?: number;
          format?: string;
          source?: string;
          streamUrl?: string;
          youtubeId?: string;
          spotifyUri?: string;
          filePath?: string;
          genre?: string;
          bpm?: number;
          addedAt?: number;
        }>;
        autoplay?: boolean;
      }>;
      const incoming = custom.detail?.tracks;
      if (!Array.isArray(incoming) || incoming.length === 0) return;

      const djTracks: DjDeckTrack[] = incoming.map((t) => {
        const isVideo = t.format === 'mp4' || t.format === 'avi' || t.format === 'wmv';
        const rawUrl = t.streamUrl || '';
        const ytMatch = rawUrl.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
        const resolvedYoutubeId = t.youtubeId || ytMatch?.[1];
        const isLocalBlob = rawUrl.startsWith('blob:');
        const mappedSource: DjDeckTrack['source'] =
          t.source === 'youtube' || resolvedYoutubeId
            ? 'youtube'
            : t.source === 'spotify' || t.spotifyUri
            ? 'spotify'
            : 'local_file';
        return {
          id: t.id,
          title: t.title,
          artist: t.artist,
          durationSec: t.durationSec || 210,
          source: mappedSource,
          streamUrl: rawUrl || undefined,
          youtubeId: resolvedYoutubeId,
          spotifyUri: t.spotifyUri,
          localObjectUrl: isLocalBlob ? rawUrl : undefined,
          localFileName: t.filePath || `${t.artist} - ${t.title}`,
          isVideo,
          genre: t.genre,
          bpm: t.bpm,
          addedAt: t.addedAt || Date.now(),
        };
      });

      const shouldAutoplay = custom.detail?.autoplay !== false;

      // Unlock BOTH Deck A and Deck B Web Audio graphs synchronously inside the user click gesture!
      ensureWebAudioGraph('A');
      ensureWebAudioGraph('B');

      // Sync stateRef immediately so auto-advance always sees the full playlist & flag
      stateRef.current.playlist = djTracks;
      stateRef.current.autoAdvanceQueue = true;
      setPlaylist(djTracks);
      setAutoAdvanceQueue(true);

      const firstPlayableIdx = djTracks.findIndex((tr) => isTrackPlayableOnDeck(tr));
      const startIdx = firstPlayableIdx >= 0 ? firstPlayableIdx : 0;
      const firstTrack = djTracks[startIdx];

      // Find the next playable track after startIdx to pre-cue on the opposite deck
      let secondTrack: DjDeckTrack | null = null;
      for (let offset = 1; offset < djTracks.length; offset += 1) {
        const cand = djTracks[(startIdx + offset) % djTracks.length];
        if (cand && cand.id !== firstTrack.id && isTrackPlayableOnDeck(cand)) {
          secondTrack = cand;
          break;
        }
      }

      // If Hybrid Mode has an active Karaoke singer staged on Deck A, keep Deck A untouched for Karaoke
      // and run continuous AutoMix on Deck B so the host can fade back to Karaoke at any time.
      const keepKaraokeOnDeckA =
        workflowModeRef.current === 'both' && Boolean(deckAKaraokeSongRef.current);

      if (keepKaraokeOnDeckA) {
        loadTrackToDeck('B', firstTrack, { autoplay: shouldAutoplay, startSec: 0 });
        if (shouldAutoplay) {
          if (stateRef.current.deckAPlaying) {
            runAutoCrossfadeRef.current(1);
          } else {
            cancelAutoFades(true);
            stateRef.current.crossfader = 1;
            setCrossfader(1);
          }
        }
        setFadeBanner({
          type: 'success',
          text: `AutoMix playing on Deck B: "${custom.detail?.name || 'AutoMix Playlist'}" (${djTracks.length} tracks · Karaoke staged on A)`,
        });
        return;
      }

      // Explicitly mark Deck A as DJ/AutoMix (not Karaoke singer) so Hybrid Mode never halts Auto-Play
      deckAKaraokeSongRef.current = null;
      setDeckAKaraokeSong(null);

      if (shouldAutoplay) {
        cancelAutoFades(true);
        stateRef.current.crossfader = 0;
        setCrossfader(0);
      }

      loadTrackToDeck('A', firstTrack, { autoplay: shouldAutoplay, startSec: 0 });
      if (secondTrack) {
        loadTrackToDeck('B', secondTrack, { autoplay: false, startSec: 0 });
      }
      setFadeBanner({
        type: 'success',
        text: `AutoMix playing: "${custom.detail?.name || 'AutoMix Playlist'}" (${djTracks.length} tracks · Auto-Advance ON)`,
      });
    };

    window.addEventListener('showdrive:load-automix-playlist', handleLoadAutoMixPlaylist);

    // Consume any pending 1-click playlist launched right before Host Deck mounted
    const win = window as unknown as { __showdrivePendingAutoMix?: unknown };
    if (win.__showdrivePendingAutoMix) {
      const pending = win.__showdrivePendingAutoMix;
      win.__showdrivePendingAutoMix = undefined;
      handleLoadAutoMixPlaylist(new CustomEvent('showdrive:load-automix-playlist', { detail: pending }));
    }

    return () => {
      window.removeEventListener('showdrive:load-deck', handleDirectDeckLoad);
      window.removeEventListener('showdrive:add-to-crate', handleAddToCrate);
      window.removeEventListener('showdrive:load-automix-playlist', handleLoadAutoMixPlaylist);
    };
  }, [cancelAutoFades, ensureWebAudioGraph, isTrackPlayableOnDeck, loadTrackToDeck]);

  // =========================================================================
  // HARDWARE WEB MIDI CONTROLLER BINDING (ACTIVE WHEN DJ STUDIO IS VISIBLE)
  // =========================================================================
  const handleDjMidiAction = useCallback(
    (action: MidiControlAction, value: number) => {
      switch (action) {
        case 'crossfader':
          setCrossfader(Math.max(0, Math.min(1, value)));
          break;
        case 'deck_a_volume':
          setDeckAVolume(Math.max(0, Math.min(1, value)));
          break;
        case 'deck_b_volume':
          setDeckBVolume(Math.max(0, Math.min(1, value)));
          break;
        case 'master_volume':
          setMasterVolume(Math.max(0, Math.min(1, value)));
          break;
        case 'deck_a_play_pause':
          if (value > 0) toggleDeckPlayPause('A');
          break;
        case 'deck_b_play_pause':
          if (value > 0) toggleDeckPlayPause('B');
          break;
        case 'cue_deck_a':
          if (value > 0) triggerDeckCue('A');
          break;
        case 'cue_deck_b':
          if (value > 0) triggerDeckCue('B');
          break;
        case 'mic_talkover_duck':
          if (value > 0) {
            setMicTalkover((prev) => {
              const next = !prev;
              onSetMicTalkover(next);
              return next;
            });
          }
          break;
        case 'pad_1_airhorn':
          if (value > 0) { soundEngine.playSfx('airhorn'); onTriggerSound('airhorn'); }
          break;
        case 'pad_2_scratch':
          if (value > 0) { soundEngine.playSfx('scratch'); onTriggerSound('scratch'); }
          break;
        case 'pad_3_cheer':
          if (value > 0) { soundEngine.playSfx('cheer'); onTriggerSound('cheer'); }
          break;
        case 'pad_4_buzzer':
          if (value > 0) { soundEngine.playSfx('buzzer'); onTriggerSound('buzzer'); }
          break;
        case 'pad_5_ding':
          if (value > 0) { soundEngine.playSfx('ding'); onTriggerSound('ding'); }
          break;
        case 'pad_6_drumroll':
          if (value > 0) { soundEngine.playSfx('drumroll'); onTriggerSound('drumroll'); }
          break;
        case 'pad_7_fanfare':
          if (value > 0) { soundEngine.playSfx('fanfare'); onTriggerSound('fanfare'); }
          break;
        case 'pad_8_clock':
          if (value > 0) { soundEngine.playSfx('clock'); onTriggerSound('clock'); }
          break;
        case 'deck_a_eq_high':
          setDeckAEq((prev) => ({ ...prev, high: Math.round((value - 0.5) * 24) }));
          break;
        case 'deck_a_eq_mid':
          setDeckAEq((prev) => ({ ...prev, mid: Math.round((value - 0.5) * 24) }));
          break;
        case 'deck_a_eq_low':
          setDeckAEq((prev) => ({ ...prev, low: Math.round((value - 0.5) * 24) }));
          break;
        case 'deck_b_eq_high':
          setDeckBEq((prev) => ({ ...prev, high: Math.round((value - 0.5) * 24) }));
          break;
        case 'deck_b_eq_mid':
          setDeckBEq((prev) => ({ ...prev, mid: Math.round((value - 0.5) * 24) }));
          break;
        case 'deck_b_eq_low':
          setDeckBEq((prev) => ({ ...prev, low: Math.round((value - 0.5) * 24) }));
          break;
        case 'emergency_fade_dj':
          if (value > 0 && onTriggerEmergencyFadeToDj) {
            onTriggerEmergencyFadeToDj();
          }
          break;
        case 'vdj_toggle':
          if (value > 0) {
            handleToggleTopVdjButtonRef.current();
          }
          break;
        default:
          break;
      }
    },
    [onSetMicTalkover, onTriggerSound, onTriggerEmergencyFadeToDj, toggleDeckPlayPause, triggerDeckCue]
  );

  useEffect(() => {
    const onGlobalToggleVdj = () => handleToggleTopVdjButtonRef.current();
    window.addEventListener('crowdpilot:dj-toggle-vdj', onGlobalToggleVdj);
    return () => window.removeEventListener('crowdpilot:dj-toggle-vdj', onGlobalToggleVdj);
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const unsub = midiControllerEngine.onAction((action, val) => {
      handleDjMidiAction(action, val);
    });
    const poll = window.setInterval(() => {
      setMidiDevices(midiControllerEngine.getConnectedDevices());
    }, 3000);
    return () => {
      unsub();
      window.clearInterval(poll);
    };
  }, [isActive, handleDjMidiAction]);

  // =========================================================================
  // LOCAL FILE & PERSISTENT FOLDER LIBRARY IMPORTER (50,000+ Tracks, Lazy RAM)
  // =========================================================================
  const mergeLocalItemsIntoCrate = useCallback(
    (
      items: Array<{
        name: string;
        relativePath?: string;
        isVideo: boolean;
        source: File | FileSystemFileHandle;
      }>,
      sourceLabel?: string,
      targetDeck?: 'A' | 'B',
      wasCancelled?: boolean
    ) => {
      if (items.length === 0) return;
      const baseTs = Date.now();
      const idPrefix = `local_${baseTs.toString(36)}`;
      const newTracks: DjDeckTrack[] = new Array(items.length);

      for (let idx = 0; idx < items.length; idx += 1) {
        const item = items[idx];
        const id = `${idPrefix}_${idx}`;
        const cleanName = item.name.replace(/\.[^/.]+$/, '');
        const sepIdx = cleanName.indexOf(' - ');
        const artist = sepIdx > 0 ? cleanName.slice(0, sepIdx).trim() : sourceLabel || 'Local Library';
        const title = sepIdx > 0 ? cleanName.slice(sepIdx + 3).trim() : cleanName;

        // Register lightweight handle/File reference ONLY — no eager URL.createObjectURL() for 50k tracks!
        localMediaRegistryRef.current.set(id, item.source);
        localNameRegistryRef.current.set(item.name.toLowerCase(), item.source);
        if (item.relativePath) {
          localNameRegistryRef.current.set(item.relativePath.toLowerCase(), item.source);
        }
        registerLocalMediaSource({ id, name: item.name, relativePath: item.relativePath }, item.source);

        const folderHint =
          item.relativePath && item.relativePath.includes('/')
            ? item.relativePath.slice(0, item.relativePath.lastIndexOf('/'))
            : sourceLabel || 'Local Audio';

        newTracks[idx] = {
          id,
          title,
          artist,
          durationSec: 0,
          source: 'local_file',
          localFileName: item.name,
          isVideo: item.isVideo,
          genre: sourceLabel ? `${sourceLabel} · ${folderHint}` : folderHint,
          addedAt: baseTs + idx,
        };
      }

      setLocalRegistryVersion((v) => v + 1);
      setCratePage(1);

      // Deduplicate against existing crate entries by lowercase filename in O(N)
      setPlaylist((prev) => {
        const existingNames = new Set<string>();
        for (let i = 0; i < prev.length; i += 1) {
          const t = prev[i];
          if (t.source === 'local_file' && t.localFileName) {
            existingNames.add(t.localFileName.toLowerCase());
          }
        }
        const brandNew: DjDeckTrack[] = [];
        const seenIncoming = new Set<string>();
        for (let i = 0; i < newTracks.length; i += 1) {
          const t = newTracks[i];
          const key = (t.localFileName || t.id).toLowerCase();
          if (!existingNames.has(key) && !seenIncoming.has(key)) {
            seenIncoming.add(key);
            brandNew.push(t);
          }
        }
        if (brandNew.length === 0) return prev;
        return [...brandNew, ...prev];
      });

      // If Deck A or Deck B was waiting for a reconnect after refresh, lazily restore its active blob URL
      const curA = stateRef.current.deckATrack;
      if (curA?.source === 'local_file' && !curA.localObjectUrl && curA.localFileName) {
        if (localNameRegistryRef.current.has(curA.localFileName.toLowerCase())) {
          void resolveLocalTrackBlobUrl('A', curA).then((blobUrl) => {
            if (!blobUrl) return;
            setDeckATrack((prev) => (prev?.id === curA.id ? { ...prev, localObjectUrl: blobUrl } : prev));
          });
        }
      }
      const curB = stateRef.current.deckBTrack;
      if (curB?.source === 'local_file' && !curB.localObjectUrl && curB.localFileName) {
        if (localNameRegistryRef.current.has(curB.localFileName.toLowerCase())) {
          void resolveLocalTrackBlobUrl('B', curB).then((blobUrl) => {
            if (!blobUrl) return;
            setDeckBTrack((prev) => (prev?.id === curB.id ? { ...prev, localObjectUrl: blobUrl } : prev));
          });
        }
      }

      if (targetDeck && newTracks[0]) {
        loadTrackToDeck(targetDeck, newTracks[0], { autoplay: false, startSec: 0 });
        if (targetDeck === 'A') setDeckAStems(createDefaultDeckStems());
        else setDeckBStems(createDefaultDeckStems());
        setImportFeedback({
          type: 'success',
          text: `Loaded "${newTracks[0].title}" directly onto Deck ${targetDeck} with 5-Stem Isolation & 3-Band EQ ready.`,
        });
        return;
      }

      const countStr = items.length.toLocaleString();
      setImportFeedback({
        type: 'success',
        text: sourceLabel
          ? `${wasCancelled ? 'Stopped scan early & mounted' : 'Mounted'} "${sourceLabel}" (${countStr} local track${items.length > 1 ? 's' : ''}) — on-demand low-RAM loading active.`
          : `Loaded ${countStr} local file${items.length > 1 ? 's' : ''} with 5-Stem Isolation, 3-band EQ & MIDI support.`,
      });

      if (!stateRef.current.deckAPlaying && !stateRef.current.deckATrack && newTracks[0]) {
        loadTrackToDeck('A', newTracks[0], { autoplay: false, startSec: 0 });
      }
    },
    [loadTrackToDeck, resolveLocalTrackBlobUrl]
  );

  const mergeLocalFilesIntoCrate = useCallback(
    (accepted: File[], sourceLabel?: string, targetDeck?: 'A' | 'B') => {
      if (accepted.length === 0) return;
      const items = accepted.map((file) => ({
        name: file.name,
        relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
        isVideo: file.type.startsWith('video/') || /\.(mp4|webm|avi|wmv|mkv)$/i.test(file.name),
        source: file,
      }));
      mergeLocalItemsIntoCrate(items, sourceLabel, targetDeck);
    },
    [mergeLocalItemsIntoCrate]
  );

  const mergeLocalEntriesIntoCrate = useCallback(
    (entries: ScannedLocalMediaEntry[], sourceLabel?: string, wasCancelled?: boolean) => {
      if (entries.length === 0) return;
      const items = entries.map((entry) => ({
        name: entry.name,
        relativePath: entry.relativePath,
        isVideo: entry.isVideo,
        source: entry.handle,
      }));
      mergeLocalItemsIntoCrate(items, sourceLabel, undefined, wasCancelled);
    },
    [mergeLocalItemsIntoCrate]
  );

  const handleCloneDeckForStemRemix = useCallback(
    (sourceDeck: 'A' | 'B') => {
      const sourceTrack = sourceDeck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      if (!sourceTrack || sourceTrack.source !== 'local_file' || !hasLocalMediaSource(sourceTrack)) return;
      const targetDeck: 'A' | 'B' = sourceDeck === 'A' ? 'B' : 'A';
      // Ensure target deck shares the same unlocked AudioContext & blob reference safely without revoking sourceDeck's URL
      ensureWebAudioGraph(sourceDeck);
      ensureWebAudioGraph(targetDeck);
      if (sourceTrack.localObjectUrl) {
        if (targetDeck === 'A') deckABlobUrlRef.current = sourceTrack.localObjectUrl;
        else deckBBlobUrlRef.current = sourceTrack.localObjectUrl;
      }
      const startSec = getLiveDeckTime(sourceDeck);
      loadTrackToDeck(targetDeck, sourceTrack, { autoplay: false, startSec });
      if (targetDeck === 'A') setDeckAStems(createDefaultDeckStems());
      else setDeckBStems(createDefaultDeckStems());
      setImportFeedback({
        type: 'success',
        text: `Cloned "${sourceTrack.title}" to Deck ${targetDeck} — use Stem Mashup presets or isolate Vocals on one deck and Beat on the other.`,
      });
    },
    [ensureWebAudioGraph, getLiveDeckTime, hasLocalMediaSource, loadTrackToDeck]
  );

  const handleLocalFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) {
      pendingStemUploadDeckRef.current = null;
      return;
    }
    const targetDeck = pendingStemUploadDeckRef.current || undefined;
    pendingStemUploadDeckRef.current = null;
    const accepted = Array.from(files).filter(
      (f) =>
        f.type.startsWith('audio/') ||
        f.type.startsWith('video/') ||
        /\.(mp3|wav|flac|m4a|ogg|aac|mp4|webm|opus|wma|aiff|aif)$/i.test(f.name)
    );
    if (accepted.length === 0) {
      setImportFeedback({ type: 'error', text: 'No audio or video files detected in selection.' });
      return;
    }
    mergeLocalFilesIntoCrate(accepted, undefined, targetDeck);
  };

  const handleMountPersistentFolder = async () => {
    if (!isPersistentFolderSupported()) {
      folderInputRef.current?.click();
      return;
    }
    folderScanCancelRef.current = { cancelled: false };
    setIsRestoringFolder(true);
    setFolderScanProgress({ scannedFiles: 0, foldersScanned: 0, currentFolder: 'Opening folder picker...' });
    try {
      const picked = await pickAndPersistMusicFolder({
        signal: folderScanCancelRef.current,
        onProgress: (p) => setFolderScanProgress(p),
      });
      if (!picked) return;
      setSavedFolderInfo({ name: picked.folderName, savedAt: Date.now() });
      setMountedFolderName(picked.folderName);
      if (picked.entries.length === 0) {
        setImportFeedback({
          type: 'info',
          text: `Folder "${picked.folderName}" mounted, but no MP3/WAV/FLAC/M4A/MP4 audio files were found inside.`,
        });
      } else {
        mergeLocalEntriesIntoCrate(picked.entries, picked.folderName, picked.cancelled);
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setImportFeedback({
          type: 'error',
          text: 'Could not mount folder via File System Access API. Using standard folder upload fallback.',
        });
        folderInputRef.current?.click();
      }
    } finally {
      setIsRestoringFolder(false);
      setFolderScanProgress(null);
    }
  };

  const handleReconnectSavedFolder = async () => {
    folderScanCancelRef.current = { cancelled: false };
    setIsRestoringFolder(true);
    setFolderScanProgress({
      scannedFiles: 0,
      foldersScanned: 0,
      currentFolder: savedFolderInfo?.name || 'Saved Music Folder',
    });
    try {
      const res = await restoreSavedMusicFolder(true, {
        signal: folderScanCancelRef.current,
        onProgress: (p) => setFolderScanProgress(p),
      });
      if (res.status === 'restored') {
        setMountedFolderName(res.folderName || savedFolderInfo?.name || 'Local Music Folder');
        mergeLocalEntriesIntoCrate(res.entries, res.folderName, res.cancelled);
      } else if (res.status === 'needs_permission') {
        setImportFeedback({
          type: 'info',
          text: 'Permission prompt was dismissed. Click Reconnect Folder again to restore local playback.',
        });
      }
    } finally {
      setIsRestoringFolder(false);
      setFolderScanProgress(null);
    }
  };

  const handleForgetSavedFolder = async () => {
    await clearSavedMusicFolder();
    setSavedFolderInfo(null);
    setMountedFolderName(null);
  };

  // On mount, detect previously mounted local music folder & auto-restore if permission is already granted
  useEffect(() => {
    let cancelled = false;
    if (!isPersistentFolderSupported()) return;
    getSavedMusicFolderInfo().then(async (info) => {
      if (cancelled || !info) return;
      setSavedFolderInfo(info);
      const silent = await restoreSavedMusicFolder(false, {
        onProgress: (p) => {
          if (!cancelled) setFolderScanProgress(p);
        },
      });
      if (!cancelled) setFolderScanProgress(null);
      if (!cancelled && silent.status === 'restored' && silent.entries.length > 0) {
        setMountedFolderName(silent.folderName || info.name);
        mergeLocalEntriesIntoCrate(silent.entries, silent.folderName || info.name, silent.cancelled);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mergeLocalEntriesIntoCrate]);

  // =========================================================================
  // MULTI-PLATFORM URL IMPORTER (YouTube, YT Music, Spotify, Amazon, Apple, SoundCloud)
  // =========================================================================
  const handleImportStreamingUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setIsImportingUrl(true);
    setImportFeedback(null);

    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const res = await fetch('/api/streaming/parse-playlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setImportFeedback({
          type: 'error',
          text: data.error || 'Could not parse that link. Make sure you are signed in with a Host plan.',
        });
        return;
      }

      const incoming: StreamingPlaylistItem[] = Array.isArray(data.tracks) ? data.tracks : [];
      if (incoming.length === 0) {
        setImportFeedback({ type: 'error', text: 'No playable tracks were returned from that URL.' });
        return;
      }

      const mapped: DjDeckTrack[] = incoming.map((item, idx) => ({
        id: item.id || `imp_${Date.now().toString(36)}_${idx}`,
        title: item.title,
        artist: item.artist,
        durationSec: item.durationSec || 210,
        source: item.source,
        streamUrl: item.streamUrl,
        embedUrl: item.embedUrl || data.embedUrl,
        youtubeId: item.youtubeId,
        spotifyUri: item.spotifyUri,
        thumbnailUrl: item.thumbnailUrl,
        genre: item.genre || 'Streaming',
        bpm: item.bpm,
        addedAt: Date.now() + idx,
      }));

      setPlaylist((prev) => [...mapped, ...prev]);
      setUrlInput('');
      setCrateTab('queue');
      setImportFeedback({
        type: data.requiresSubscribedBrowserSession ? 'info' : 'success',
        text:
          data.playbackNote ||
          `Imported ${mapped.length} track${mapped.length > 1 ? 's' : ''} from ${data.playlistTitle || data.platform}.`,
      });
    } catch {
      setImportFeedback({ type: 'error', text: 'Network error while parsing streaming URL.' });
    } finally {
      setIsImportingUrl(false);
    }
  };

  // =========================================================================
  // BUILT-IN YOUTUBE MUSIC SEARCH, MATCH ON YOUTUBE & VDJ OFFICIAL VIDEO ENGINE
  // =========================================================================
  const getAuthHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('pulsebeat_token') || '';
    return token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {};
  };

  const handleMusicSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&mode=music`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      const tracks: StreamingPlaylistItem[] = Array.isArray(data.tracks)
        ? data.tracks
        : Array.isArray(data.results)
          ? data.results
          : [];
      if (res.ok && tracks.length > 0) {
        setSearchResults(tracks);
      } else {
        setSearchResults([]);
        if (data.error) setImportFeedback({ type: 'error', text: data.error });
      }
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleMatchTrackOnYouTube = async (track: DjDeckTrack, loadOntoDeck?: 'A' | 'B') => {
    setMatchingTrackId(track.id);
    try {
      const q = `${track.title} ${track.artist}`.replace(/(Spotify|Amazon Music|Apple Music|Playlist|Single)/gi, '').trim();
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}&mode=music&limit=5`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      const list: StreamingPlaylistItem[] = Array.isArray(data.tracks)
        ? data.tracks
        : Array.isArray(data.results)
          ? data.results
          : [];
      const best = list[0];
      if (!best || !best.youtubeId) {
        setImportFeedback({
          type: 'error',
          text: data.error || `No playable YouTube Music match found for "${track.title}".`,
        });
        return;
      }

      const matched: DjDeckTrack = {
        ...track,
        id: `ytmatch_${best.youtubeId}_${Date.now().toString(36)}`,
        title: best.title || track.title,
        artist: best.artist || track.artist,
        source: 'youtube',
        youtubeId: best.youtubeId,
        streamUrl: best.streamUrl,
        thumbnailUrl: best.thumbnailUrl || track.thumbnailUrl,
        durationSec: best.durationSec || track.durationSec || 210,
      };

      setPlaylist((prev) => [matched, ...prev]);
      if (loadOntoDeck) {
        loadTrackToDeck(loadOntoDeck, matched, { autoplay: false, startSec: 0 });
      }
      setImportFeedback({
        type: 'success',
        text: `Matched "${matched.title}" on YouTube for full crossfader, MIDI & Emergency Auto-Fade support.`,
      });
    } catch {
      setImportFeedback({ type: 'error', text: 'YouTube match lookup failed.' });
    } finally {
      setMatchingTrackId(null);
    }
  };

  const searchOfficialMusicVideosForQuery = useCallback(
    async (rawQuery: string, sourceDeck: 'A' | 'B' | 'manual', autoStartSec = 0) => {
      const cleaned = rawQuery
        .replace(/\(official.*?\)|\[official.*?\]|\(audio.*?\)|\(lyric.*?\)/gi, '')
        .replace(/(Local Library|Spotify Playlist|Spotify Single|Amazon Music|Apple Music|SoundCloud)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (cleaned.length < 2) {
        setVdjError('Enter an artist and song title to find its Official Release Music Video.');
        return;
      }

      setVdjOpen(true);
      setVdjSourceDeck(sourceDeck);
      setVdjError(null);

      const cacheKey = cleaned.toLowerCase();
      const cached = vdjCacheRef.current.get(cacheKey);
      if (cached && cached.length > 0) {
        setVdjCandidates(cached);
        setVdjActiveVideo(cached[0]);
        if (vdjPlayerRef.current && vdjReadyRef.current && cached[0].youtubeId) {
          try {
            vdjLoadedIdRef.current = cached[0].youtubeId;
            vdjPlayerRef.current.loadVideoById({ videoId: cached[0].youtubeId, startSeconds: autoStartSec });
          } catch {}
        }
        return;
      }

      setVdjLoading(true);
      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(cleaned)}&mode=official_video&limit=6`,
          { headers: getAuthHeaders() }
        );
        const data = await res.json();
        const tracks: StreamingPlaylistItem[] = Array.isArray(data.tracks) ? data.tracks : [];

        if (!res.ok) {
          setVdjError(data.error || 'Official music video lookup failed.');
          setVdjCandidates([]);
          return;
        }

        if (tracks.length === 0) {
          setVdjError(
            `No verified Official Release Music Video found for "${cleaned}". Fan edits, lyric videos, covers, and audio-only uploads are strictly filtered out.`
          );
          setVdjCandidates([]);
          return;
        }

        vdjCacheRef.current.set(cacheKey, tracks);
        setVdjCandidates(tracks);
        setVdjActiveVideo(tracks[0]);
      } catch {
        setVdjError('Network error while searching for Official Release Music Video.');
      } finally {
        setVdjLoading(false);
      }
    },
    []
  );

  const handleLaunchVdjForTrack = useCallback(
    (track: DjDeckTrack | null, deckHint: 'A' | 'B' | 'manual', options?: { bypassLiveGuard?: boolean }) => {
      // Live-Deck Safeguard: never hijack or cross over a deck that is currently playing!
      if (!options?.bypassLiveGuard) {
        const s = stateRef.current;
        if (deckHint === 'A' && s.deckAPlaying) {
          setVdjSafeguardNotice({
            message: s.deckBPlaying
              ? 'Deck A and Deck B are both playing right now. Pause one deck before preloading VDJ so live playback is never interrupted.'
              : 'Deck A is currently playing — use Deck B to preload VDJ so you do not interrupt or cross over live playback.',
            idleDeck: s.deckBPlaying ? undefined : 'B',
          });
          return;
        }
        if (deckHint === 'B' && s.deckBPlaying) {
          setVdjSafeguardNotice({
            message: s.deckAPlaying
              ? 'Deck A and Deck B are both playing right now. Pause one deck before preloading VDJ so live playback is never interrupted.'
              : 'Deck B is currently playing — use Deck A to preload VDJ so you do not interrupt or cross over live playback.',
            idleDeck: s.deckAPlaying ? undefined : 'A',
          });
          return;
        }
      }

      setVdjSafeguardNotice(null);

      if (!track) {
        setVdjOpen(true);
        setVdjError('Load a song onto Deck A or B, or search below for an Official Release Music Video.');
        return;
      }
      const query = `${track.artist} ${track.title}`.trim();
      const startSec =
        deckHint === 'A' ? stateRef.current.deckATime : deckHint === 'B' ? stateRef.current.deckBTime : 0;
      vdjLastSyncedTrackIdRef.current = track.id;
      searchOfficialMusicVideosForQuery(query, deckHint, startSec);
    },
    [searchOfficialMusicVideosForQuery]
  );

  const destroyVdjPlayer = useCallback(() => {
    if (vdjPlayerRef.current) {
      try {
        vdjPlayerRef.current.destroy();
      } catch {}
      vdjPlayerRef.current = null;
    }
    vdjReadyRef.current = false;
    vdjLoadedIdRef.current = null;
    setVdjPlaying(false);
  }, []);

  const handleToggleTopVdjButton = () => {
    if (vdjOpen) {
      destroyVdjPlayer();
      setVdjOpen(false);
      setVdjSafeguardNotice(null);
      if (vdjBroadcastRef.current) {
        setVdjBroadcastToStage(false);
        onUpdateVdjStage?.({ active: false, isPlaying: false });
      }
      return;
    }

    // Live-Deck Safeguard: if a song is currently playing on a deck, warn the DJ to preload VDJ on the other (idle) deck
    if (deckAPlaying && deckBPlaying) {
      setVdjSafeguardNotice({
        message: 'Both Deck A and Deck B are currently playing. Pause a deck first before launching VDJ to avoid audio/video crossover.',
      });
      return;
    }
    if (deckAPlaying) {
      setVdjSafeguardNotice({
        message: 'Deck A is currently playing — use Deck B to preload VDJ so live audio is not interrupted.',
        idleDeck: 'B',
      });
      return;
    }
    if (deckBPlaying) {
      setVdjSafeguardNotice({
        message: 'Deck B is currently playing — use Deck A to preload VDJ so live audio is not interrupted.',
        idleDeck: 'A',
      });
      return;
    }

    setVdjSafeguardNotice(null);
    const targetDeck: 'A' | 'B' = crossfader <= 0.5 ? 'A' : 'B';
    const targetTrack = targetDeck === 'A' ? deckATrack : deckBTrack;
    if (targetTrack) {
      handleLaunchVdjForTrack(targetTrack, targetDeck);
    } else {
      setVdjOpen(true);
    }
  };
  handleToggleTopVdjButtonRef.current = handleToggleTopVdjButton;

  // Tear down VDJ player cleanly whenever the VDJ preview panel closes
  useEffect(() => {
    if (!vdjOpen) {
      destroyVdjPlayer();
    }
  }, [vdjOpen, destroyVdjPlayer]);

  // Mount & update VDJ Official Music Video YouTube IFrame Player
  useEffect(() => {
    if (!vdjOpen) return;
    const ytId = vdjActiveVideo?.youtubeId;
    if (!ytId) return;
    let cancelled = false;

    setVdjError(null);
    setVdjCurrentTime(0);
    setVdjDuration(vdjActiveVideo?.durationSec || 210);

    ensureYouTubeApi().then(() => {
      if (cancelled || !vdjMountRef.current || !window.YT?.Player) return;
      if (vdjPlayerRef.current && vdjReadyRef.current) {
        if (vdjLoadedIdRef.current !== ytId) {
          vdjLoadedIdRef.current = ytId;
          try {
            const rawStartSec =
              vdjSyncToActiveDeck && vdjSourceDeck === 'A'
                ? stateRef.current.deckATime
                : vdjSyncToActiveDeck && vdjSourceDeck === 'B'
                  ? stateRef.current.deckBTime
                  : 0;
            const offsetSec = vdjOffsetsRef.current[ytId] || 0;
            const startSec = Math.max(0, Math.floor(rawStartSec + offsetSec));
            vdjPlayerRef.current.loadVideoById({ videoId: ytId, startSeconds: startSec });
            if (vdjMutedRef.current) vdjPlayerRef.current.mute();
            else {
              vdjPlayerRef.current.unMute();
              const roomScalar = computeUniversalRoomScalar(stateRef.current.normPrefs, 'youtube').linear;
              const effVol = Math.max(
                0,
                Math.min(
                  100,
                  Math.round(
                    vdjVolumeRef.current *
                      stateRef.current.masterVolume *
                      (stateRef.current.micTalkover ? 20 : 100) *
                      roomScalar
                  )
                )
              );
              vdjPlayerRef.current.setVolume(effVol);
            }
            if (vdjBroadcastRef.current && onUpdateVdjStage && vdjActiveVideoRef.current) {
              onUpdateVdjStage({
                active: true,
                mode: 'vdj',
                youtubeId: ytId,
                streamUrl: null,
                title: vdjActiveVideoRef.current.title,
                artist: vdjActiveVideoRef.current.artist,
                singerName: '',
                keyShift: 0,
                channelLabel: vdjActiveVideoRef.current.genre || '',
                isPlaying: true,
                positionSec: startSec,
                videoOffsetSec: offsetSec,
              });
            }
          } catch {}
        }
        return;
      }

      if (!vdjPlayerRef.current) {
        const el = document.createElement('div');
        el.style.width = '100%';
        el.style.height = '100%';
        vdjMountRef.current.innerHTML = '';
        vdjMountRef.current.appendChild(el);
        vdjLoadedIdRef.current = ytId;

        vdjPlayerRef.current = new window.YT.Player(el, {
          width: '100%',
          height: '100%',
          videoId: ytId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              vdjReadyRef.current = true;
              try {
                if (vdjMutedRef.current) ev.target.mute();
                else {
                  ev.target.unMute();
                  const roomScalar = computeUniversalRoomScalar(stateRef.current.normPrefs, 'youtube').linear;
                  const effVol = Math.max(
                    0,
                    Math.min(
                      100,
                      Math.round(
                        vdjVolumeRef.current *
                          stateRef.current.masterVolume *
                          (stateRef.current.micTalkover ? 20 : 100) *
                          roomScalar
                      )
                    )
                  );
                  ev.target.setVolume(effVol);
                }
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setVdjDuration(Math.floor(dur));
                const rawStartSec =
                  vdjSyncToActiveDeck && vdjSourceDeck === 'A'
                    ? stateRef.current.deckATime
                    : vdjSyncToActiveDeck && vdjSourceDeck === 'B'
                      ? stateRef.current.deckBTime
                      : 0;
                const offsetSec = vdjOffsetsRef.current[ytId] || 0;
                const startSec = Math.max(0, Math.floor(rawStartSec + offsetSec));
                if (startSec > 1) ev.target.seekTo(startSec, true);
                ev.target.playVideo();
              } catch {}
            },
            onStateChange: (ev) => {
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                setVdjPlaying(true);
                setVdjError(null);
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setVdjDuration(Math.floor(dur));
                if (vdjBroadcastRef.current && onUpdateVdjStage && vdjActiveVideoRef.current?.youtubeId) {
                  const pos = ev.target.getCurrentTime?.() ?? 0;
                  onUpdateVdjStage({
                    active: true,
                    mode: 'vdj',
                    youtubeId: vdjActiveVideoRef.current.youtubeId,
                    streamUrl: null,
                    title: vdjActiveVideoRef.current.title,
                    artist: vdjActiveVideoRef.current.artist,
                    singerName: '',
                    keyShift: 0,
                    channelLabel: vdjActiveVideoRef.current.genre || '',
                    isPlaying: true,
                    positionSec: Number.isFinite(pos) ? Math.floor(pos) : 0,
                    videoOffsetSec: vdjOffsetsRef.current[vdjActiveVideoRef.current.youtubeId] || 0,
                  });
                }
              } else if (ev.data === YTState.PAUSED || ev.data === YTState.ENDED) {
                setVdjPlaying(false);
                if (vdjBroadcastRef.current && onUpdateVdjStage && vdjActiveVideoRef.current?.youtubeId) {
                  const pos = ev.target.getCurrentTime?.() ?? 0;
                  onUpdateVdjStage({
                    active: true,
                    mode: 'vdj',
                    youtubeId: vdjActiveVideoRef.current.youtubeId,
                    streamUrl: null,
                    title: vdjActiveVideoRef.current.title,
                    artist: vdjActiveVideoRef.current.artist,
                    singerName: '',
                    keyShift: 0,
                    channelLabel: vdjActiveVideoRef.current.genre || '',
                    isPlaying: false,
                    positionSec: Number.isFinite(pos) ? Math.floor(pos) : 0,
                    videoOffsetSec: vdjOffsetsRef.current[vdjActiveVideoRef.current.youtubeId] || 0,
                  });
                }
              }
            },
            onError: (ev) => {
              setVdjPlaying(false);
              if (ev.data === 101 || ev.data === 150) {
                setVdjError(
                  'This official music video restricts third-party playback embedding. Select another verified release on the right or open it on YouTube.'
                );
              } else if (ev.data === 100) {
                setVdjError('This YouTube video is unavailable or private. Choose another official match.');
              } else {
                setVdjError(`YouTube VDJ playback error (code ${ev.data}).`);
              }
            },
          },
        }) as unknown as YTPlayerMinimal;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [vdjOpen, vdjActiveVideo?.youtubeId, vdjActiveVideo?.durationSec, vdjSourceDeck, vdjSyncToActiveDeck]);

  // Poll VDJ preview video playhead time every 500ms while open
  useEffect(() => {
    if (!vdjOpen) return;
    const poll = window.setInterval(() => {
      if (vdjPlayerRef.current && vdjReadyRef.current) {
        try {
          const t = vdjPlayerRef.current.getCurrentTime();
          const d = vdjPlayerRef.current.getDuration();
          if (Number.isFinite(t) && t >= 0) setVdjCurrentTime(Math.floor(t));
          if (Number.isFinite(d) && d > 0) setVdjDuration(Math.floor(d));
        } catch {}
      }
    }, 500);
    return () => window.clearInterval(poll);
  }, [vdjOpen]);

  // Apply VDJ mute / independent VDJ volume + master volume + Universal Room Gain live
  useEffect(() => {
    if (!vdjPlayerRef.current || !vdjReadyRef.current) return;
    try {
      if (vdjMuted || isMasterMuted) {
        vdjPlayerRef.current.mute();
      } else {
        vdjPlayerRef.current.unMute();
        const roomScalar = computeUniversalRoomScalar(normPrefs, 'youtube').linear;
        const effVol = Math.max(
          0,
          Math.min(100, Math.round(vdjVolume * masterVolume * (micTalkover ? 20 : 100) * roomScalar))
        );
        vdjPlayerRef.current.setVolume(effVol);
      }
    } catch {}
  }, [vdjMuted, vdjVolume, masterVolume, isMasterMuted, micTalkover, normPrefs]);

  // VDJ Granular Media Controls (Play/Pause, Seek, Nudge, Resync to Deck + Stage Sync)
  const handleVdjTogglePlayPause = useCallback(() => {
    if (!vdjPlayerRef.current || !vdjReadyRef.current) return;
    try {
      const cur = vdjPlayerRef.current.getCurrentTime();
      const safePos = Number.isFinite(cur) ? Math.floor(cur) : vdjCurrentTime;
      if (vdjPlaying) {
        vdjPlayerRef.current.pauseVideo();
        setVdjPlaying(false);
        if (vdjBroadcastRef.current) pushVdjStageState({ isPlaying: false, positionSec: safePos });
      } else {
        vdjPlayerRef.current.playVideo();
        setVdjPlaying(true);
        if (vdjBroadcastRef.current) pushVdjStageState({ isPlaying: true, positionSec: safePos });
      }
    } catch {}
  }, [vdjPlaying, vdjCurrentTime, pushVdjStageState]);

  const handleVdjSeek = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.min(Math.max(1, vdjDuration), Math.floor(sec)));
    setVdjCurrentTime(clamped);
    if (vdjPlayerRef.current && vdjReadyRef.current) {
      try {
        vdjPlayerRef.current.seekTo(clamped, true);
      } catch {}
    }
    if (vdjBroadcastRef.current) {
      pushVdjStageState({ positionSec: clamped });
    }
  }, [vdjDuration, pushVdjStageState]);

  const handleVdjNudge = useCallback((deltaSec: number) => {
    const current =
      vdjPlayerRef.current && vdjReadyRef.current
        ? (() => {
            try {
              const t = vdjPlayerRef.current.getCurrentTime();
              return Number.isFinite(t) ? t : vdjCurrentTime;
            } catch {
              return vdjCurrentTime;
            }
          })()
        : vdjCurrentTime;
    handleVdjSeek(current + deltaSec);
  }, [vdjCurrentTime, handleVdjSeek]);

  const handleVdjResyncToDeck = useCallback(() => {
    const deckTime =
      vdjSourceDeck === 'A'
        ? stateRef.current.deckATime
        : vdjSourceDeck === 'B'
          ? stateRef.current.deckBTime
          : stateRef.current.crossfader <= 0.5
            ? stateRef.current.deckATime
            : stateRef.current.deckBTime;
    const offsetSec = activeVdjOffsetKey ? vdjOffsetsRef.current[activeVdjOffsetKey] || 0 : 0;
    handleVdjSeek(Math.max(0, deckTime + offsetSec));
  }, [vdjSourceDeck, activeVdjOffsetKey, handleVdjSeek]);

  const handleToggleVdjBroadcastToStage = useCallback(() => {
    const next = !vdjBroadcastToStage;
    setVdjBroadcastToStage(next);
    vdjBroadcastRef.current = next;
    if (next) {
      pushVdjStageState({ active: true });
    } else {
      onUpdateVdjStage?.({ active: false, isPlaying: false });
    }
  }, [vdjBroadcastToStage, pushVdjStageState, onUpdateVdjStage]);

  // Auto-sync VDJ preview screen ONLY when bound deck's track changes (never jump across to another deck unprompted)
  useEffect(() => {
    if (!vdjOpen || !vdjSyncToActiveDeck || vdjSourceDeck === 'manual') return;
    const boundTrack = vdjSourceDeck === 'A' ? deckATrack : deckBTrack;
    const boundPlaying = vdjSourceDeck === 'A' ? deckAPlaying : deckBPlaying;
    if (boundTrack && !boundPlaying && vdjLastSyncedTrackIdRef.current !== boundTrack.id) {
      handleLaunchVdjForTrack(boundTrack, vdjSourceDeck, { bypassLiveGuard: true });
    }
  }, [vdjOpen, vdjSyncToActiveDeck, vdjSourceDeck, deckAPlaying, deckBPlaying, deckATrack, deckBTrack, handleLaunchVdjForTrack]);

  // Sync VDJ play/pause with bound deck when vdjSyncToActiveDeck is active
  useEffect(() => {
    if (!vdjOpen || !vdjSyncToActiveDeck || vdjSourceDeck === 'manual') return;
    if (!vdjPlayerRef.current || !vdjReadyRef.current) return;
    const boundPlaying = vdjSourceDeck === 'A' ? deckAPlaying : deckBPlaying;
    try {
      if (boundPlaying) {
        vdjPlayerRef.current.playVideo();
        setVdjPlaying(true);
      } else {
        vdjPlayerRef.current.pauseVideo();
        setVdjPlaying(false);
      }
    } catch {}
  }, [vdjOpen, vdjSyncToActiveDeck, vdjSourceDeck, deckAPlaying, deckBPlaying]);

  const handleAddSearchResultToCrate = (item: StreamingPlaylistItem, targetDeck?: 'A' | 'B') => {
    const track: DjDeckTrack = {
      id: item.id || `yt_${item.youtubeId}_${Date.now().toString(36)}`,
      title: item.title,
      artist: item.artist,
      durationSec: item.durationSec || 210,
      source: 'youtube',
      youtubeId: item.youtubeId,
      streamUrl: item.streamUrl,
      thumbnailUrl: item.thumbnailUrl,
      genre: item.genre || 'YouTube Music',
      addedAt: Date.now(),
    };
    setPlaylist((prev) => (prev.some((p) => p.youtubeId && p.youtubeId === track.youtubeId) ? prev : [track, ...prev]));
    if (targetDeck) {
      loadTrackToDeck(targetDeck, track, { autoplay: false, startSec: 0 });
    }
  };

  // Reset pagination to page 1 when search query or source filter changes
  useEffect(() => {
    setCratePage(1);
  }, [deferredCrateSearchQuery, crateSourceFilter]);

  const localCrateCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < playlist.length; i += 1) {
      if (playlist[i].source === 'local_file') count += 1;
    }
    return count;
  }, [playlist]);

  const filteredCrateTracks = useMemo(() => {
    const q = deferredCrateSearchQuery.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    if (tokens.length === 0 && crateSourceFilter === 'all') {
      return playlist;
    }
    const out: DjDeckTrack[] = [];
    for (let i = 0; i < playlist.length; i += 1) {
      const t = playlist[i];
      if (crateSourceFilter === 'local' && t.source !== 'local_file') continue;
      if (crateSourceFilter === 'streaming' && t.source === 'local_file') continue;
      if (tokens.length > 0) {
        const hay = `${t.title} ${t.artist} ${t.localFileName || ''} ${t.genre || ''}`.toLowerCase();
        let matchedAll = true;
        for (let k = 0; k < tokens.length; k += 1) {
          if (!hay.includes(tokens[k])) {
            matchedAll = false;
            break;
          }
        }
        if (!matchedAll) continue;
      }
      out.push(t);
    }
    return out;
  }, [playlist, deferredCrateSearchQuery, crateSourceFilter]);

  const totalCratePages = Math.max(1, Math.ceil(filteredCrateTracks.length / CRATE_PAGE_SIZE));
  const safeCratePage = Math.min(cratePage, totalCratePages);
  const crateStartIndex = (safeCratePage - 1) * CRATE_PAGE_SIZE;
  const paginatedCrateTracks = useMemo(
    () => filteredCrateTracks.slice(crateStartIndex, crateStartIndex + CRATE_PAGE_SIZE),
    [filteredCrateTracks, crateStartIndex, CRATE_PAGE_SIZE]
  );

  // Reference localRegistryVersion so deck playability refreshes immediately after folder reconnect
  void localRegistryVersion;

  const renderDeckPanel = (deck: 'A' | 'B') => {
    const isA = deck === 'A';
    const track = isA ? deckATrack : deckBTrack;
    const isPlaying = isA ? deckAPlaying : deckBPlaying;
    const curTime = isA ? deckATime : deckBTime;
    const duration = isA ? deckADuration : deckBDuration;
    const cueSec = isA ? deckACueSec : deckBCueSec;
    const pitch = isA ? deckAPitch : deckBPitch;
    const setPitch = isA ? setDeckAPitch : setDeckBPitch;
    const eq = isA ? deckAEq : deckBEq;
    const setEq = isA ? setDeckAEq : setDeckBEq;
    const ytMountRef = isA ? ytMountARef : ytMountBRef;
    const accentBorder = isA ? 'border-cyan-500/40' : 'border-amber-400/40';
    const accentText = isA ? 'text-cyan-400' : 'text-amber-300';
    const isEmbedOnly = Boolean(track && track.embedUrl && track.source !== 'youtube' && track.source !== 'local_file');
    const isMissingLocalBlob = Boolean(track && track.source === 'local_file' && !hasLocalMediaSource(track));
    const canControlDeck = isTrackPlayableOnDeck(track);
    const pct = duration > 0 ? Math.min(100, Math.max(0, (curTime / duration) * 100)) : 0;
    const cuePct = duration > 0 ? Math.min(100, Math.max(0, (cueSec / duration) * 100)) : 0;
    const isCueJustSet = cueSetFlash?.deck === deck;
    const isMutedByCrossfader = isPlaying && (isA ? crossfader >= 0.98 : crossfader <= 0.02);
    const deckTelemetry = isA ? deckAGainTelemetry : deckBGainTelemetry;
    const deckTrackNormKey = getUniversalTrackNormalizationKey(track, track?.youtubeId || null);
    const deckTrackTrimDb = deckTrackNormKey ? trackTrims[deckTrackNormKey] || 0 : 0;
    const isLocalWebAudioTrack = track?.source === 'local_file';
    const deckGainSnap = computeUniversalStagedVolume({
      masterVolume: 100,
      isMuted: isMasterMuted,
      prefs: normPrefs,
      track,
      hasYoutubeId: Boolean(track?.youtubeId && track.source === 'youtube'),
      trackTrimDb: deckTrackTrimDb,
      autoRmsGainDb: isLocalWebAudioTrack ? deckTelemetry.autoRmsGainDb : 0,
      useWebAudioEngine: isLocalWebAudioTrack,
    });
    const formattedDeckGain =
      deckGainSnap.totalGainDb > 0
        ? `+${deckGainSnap.totalGainDb.toFixed(1)} dB`
        : `${deckGainSnap.totalGainDb.toFixed(1)} dB`;

    return (
      <div className={`rounded-xl bg-neutral-900/90 border ${accentBorder} p-2.5 flex flex-col gap-1.5 h-full`}>
        {/* Deck Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                isA ? 'bg-cyan-950/60 border-cyan-500/45' : 'bg-amber-950/60 border-amber-400/45'
              }`}
            >
              <Disc3 className={`w-4 h-4 ${accentText} ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`text-[11px] font-black uppercase tracking-wider shrink-0 ${accentText}`}>
                  Deck {deck}
                </span>
                {(isA ? deckAKaraokeSong : deckBKaraokeSong) && (
                  <span className="px-1.5 py-0 rounded border border-cyan-500/45 bg-cyan-950/60 text-cyan-200 text-[9px] font-black truncate max-w-[130px]">
                    🎤 {(isA ? deckAKaraokeSong : deckBKaraokeSong)?.singerName}
                  </span>
                )}
                {track && (
                  <span className={`px-1 py-0 rounded border text-[9px] font-bold shrink-0 ${getSourceAccent(track.source)}`}>
                    {getSourceLabel(track.source)}
                  </span>
                )}
                {isMutedByCrossfader && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelAutoFades(true);
                      const nextXf = isA ? 0 : 1;
                      stateRef.current.crossfader = nextXf;
                      setCrossfader(nextXf);
                    }}
                    className="px-1.5 py-0 rounded border border-amber-500/60 bg-amber-950/80 hover:bg-amber-900/80 text-amber-200 text-[9px] font-bold shrink-0 cursor-pointer"
                    title={`Crossfader is on Deck ${isA ? 'B' : 'A'} — click to move crossfader to Deck ${deck}`}
                  >
                    XF on {isA ? 'B' : 'A'} · Fix
                  </button>
                )}
                {isPlaying && (isA ? deckAVolume <= 0.02 : deckBVolume <= 0.02) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isA) {
                        stateRef.current.deckAVolume = 0.88;
                        setDeckAVolume(0.88);
                      } else {
                        stateRef.current.deckBVolume = 0.88;
                        setDeckBVolume(0.88);
                      }
                    }}
                    className="px-1.5 py-0 rounded border border-rose-500/60 bg-rose-950/80 hover:bg-rose-900/80 text-rose-200 text-[9px] font-bold shrink-0 cursor-pointer"
                    title={`Channel ${deck} volume is 0% — click to restore to 88%`}
                  >
                    CH {deck} 0% · Fix
                  </button>
                )}
                {cueBookmark?.deck === deck && cueBookmark?.trackId === track?.id && (
                  <span className="text-[9px] font-mono text-amber-300 flex items-center gap-0.5 shrink-0">
                    <Bookmark className="w-2.5 h-2.5" /> {formatClock(cueSec)}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <h3 className="text-xs font-bold text-white truncate">
                  {track ? track.title : `Deck ${deck} Ready — Load Any Song, Karaoke, or Video`}
                </h3>
                {track?.artist && (
                  <span className="text-[10px] text-neutral-400 truncate hidden sm:inline">
                    · {track.artist}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!track}
              onClick={() => handleLaunchVdjForTrack(track, deck)}
              className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-35 whitespace-nowrap shrink-0 ${
                isPlaying ? 'sd-brand-gold' : 'sd-brand-btn'
              }`}
              title={
                isPlaying
                  ? `Deck ${deck} is live — use Deck ${isA ? 'B' : 'A'} to preload VDJ`
                  : 'Play Official Release Music Video on VDJ Preview Screen'
              }
            >
              <Film className={`w-3 h-3 ${isPlaying ? 'text-amber-300' : 'text-cyan-300'}`} />
              <span>VDJ</span>
            </button>
            <div className="text-right font-mono tabular-nums shrink-0 leading-tight">
              <span className="text-xs font-bold text-white">{formatClock(curTime)}</span>
              <span className="text-[10px] text-neutral-500"> / {formatClock(duration)}</span>
            </div>
          </div>
        </div>

        {/* YouTube / Official Platform Embed Video Frame (compact when active; hidden for local/empty so Beat Grid takes center stage) */}
        <div
          className={`relative rounded-lg overflow-hidden bg-neutral-950 border border-neutral-800 shrink-0 ${
            track?.source === 'youtube' || isEmbedOnly ? 'h-[62px] xl:h-[68px] flex items-center justify-center' : 'hidden'
          }`}
        >
          {/* Always keep YT mount div in DOM so YT.Player stays alive across track switches */}
          <div
            ref={ytMountRef}
            className={`w-full h-full ${track?.source === 'youtube' ? 'block' : 'hidden'}`}
          />

          {isEmbedOnly && track?.embedUrl && (
            <iframe
              key={track.id}
              src={track.embedUrl}
              title={`Deck ${deck} ${track.title}`}
              className="w-full h-full border-0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          )}
        </div>

        {/* Missing Local File Reconnect Notice */}
        {track?.source === 'local_file' && isMissingLocalBlob && (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-950/50 border border-amber-500/40 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-amber-200 truncate">
              Browser refreshed — re-select local file to restore playback.
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="sd-brand-cyan-solid px-2 py-0.5 rounded text-[10px] font-black cursor-pointer shrink-0"
            >
              Reload
            </button>
          </div>
        )}

        {/* GLOWING PULSING BEAT GRID / LIVE FREQUENCY SPECTRUM + CUE-LENGTH PRESETS */}
        <DeckBeatGridVisualizer
          deck={deck}
          viewMode={visualViewMode}
          onChangeViewMode={setVisualViewMode}
          isPlaying={isPlaying}
          canControl={canControlDeck}
          getLiveTime={() => getLiveDeckTime(deck)}
          durationSec={duration}
          cueSec={cueSec}
          pitchRate={pitch}
          beatGrid={isA ? deckABeatGrid : deckBBeatGrid}
          waveformPeaks={isA ? deckAPeaks : deckBPeaks}
          analyserNode={(isA ? webAudioARef.current : webAudioBRef.current)?.analyser || null}
          roomEq={roomEq}
          onSelectCuePreset={(beats) => handleSelectCuePreset(deck, beats)}
          onToggleLoop={() => handleToggleDeckLoop(deck)}
          onBeatJump={(dir) => handleBeatJump(deck, dir)}
          onTapBpm={() => handleTapBpm(deck)}
          onNudgeGridOffset={(delta) => handleNudgeGridOffset(deck, delta)}
          onSeekToSec={(sec) => seekDeck(deck, sec)}
          onOpenRoomTuning={() => setIsRoomTuneOpen(true)}
        />

        {/* DRM / Official Embed Helper Strip */}
        {isEmbedOnly && track && (
          <div className="px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-neutral-400">
              Playing via official {getSourceLabel(track.source)} embed (uses your browser subscription).
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={matchingTrackId === track.id}
                onClick={() => handleMatchTrackOnYouTube(track, deck)}
                className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                {matchingTrackId === track.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>Match YouTube for Crossfader</span>
              </button>
              {track.streamUrl && (
                <a
                  href={track.streamUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open</span>
                </a>
              )}
            </div>
          </div>
        )}

        {/* Scrub Bar + Transport Controls (for Local Files & YouTube) */}
        <div className="space-y-1">
          <div className="relative pt-0.5">
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              value={Math.min(curTime, Math.max(1, duration))}
              disabled={!canControlDeck}
              onChange={(e) => seekDeck(deck, Number(e.target.value))}
              aria-label={`Deck ${deck} seek position`}
              className={`w-full h-1.5 rounded-lg cursor-pointer disabled:opacity-40 ${
                isA ? 'accent-cyan-400' : 'accent-amber-400'
              }`}
            />
            {canControlDeck && cueSec > 0 && duration > 0 && (
              <div
                className="pointer-events-none absolute top-0 w-1.5 h-1.5 -translate-x-1/2 rounded-full bg-amber-400"
                style={{ left: `${cuePct}%` }}
                title={`Cue Point @ ${formatClock(cueSec)}`}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canControlDeck}
                onClick={() => toggleDeckPlayPause(deck)}
                className={`sd-chrome-btn ${
                  isPlaying ? 'sd-chrome-pause' : 'sd-chrome-play'
                } px-3 py-1 rounded-lg text-[11px] font-black tracking-wide flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0`}
              >
                {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                disabled={!canControlDeck}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleCuePressDown(deck);
                }}
                onPointerUp={() => handleCuePressUp(deck)}
                onPointerLeave={() => handleCuePressUp(deck)}
                onPointerCancel={() => handleCuePressUp(deck)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerDeckCue(deck);
                  }
                }}
                className="sd-chrome-btn sd-chrome-cue px-2 py-1 rounded-lg text-[11px] font-black tracking-wide cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 select-none tabular-nums"
                title={`Jump to Cue (${formatClock(cueSec)}) — when paused at cue, hold CUE to preview`}
              >
                {cueSec > 0 ? `CUE ${formatClock(cueSec)}` : 'CUE'}
              </button>

              <button
                type="button"
                disabled={!canControlDeck}
                onClick={() => setDeckCueHere(deck)}
                className={`sd-chrome-btn ${
                  isCueJustSet ? 'sd-chrome-play' : ''
                } px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0`}
                title="Set Cue Point at Current Position (works while paused or playing)"
              >
                {isCueJustSet ? `Set ${formatClock(cueSetFlash.sec)}` : 'Set Cue'}
              </button>

              <button
                type="button"
                disabled={!canControlDeck}
                onClick={() => stopDeck(deck)}
                className="sd-chrome-btn sd-chrome-stop p-1.5 rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                title="Stop & Reset Deck"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            </div>

            {/* Pitch / Tempo Slider (Local Audio) */}
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-400">
              <span>Tempo</span>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.005}
                value={pitch}
                disabled={track?.source !== 'local_file'}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="w-16 accent-neutral-400 disabled:opacity-35"
              />
              <button
                type="button"
                disabled={track?.source !== 'local_file'}
                onClick={() => setPitch(1.0)}
                className="text-[10px] text-neutral-300 hover:text-white cursor-pointer disabled:opacity-35 tabular-nums w-10 text-right"
                title="Click to reset pitch to 0%"
              >
                {((pitch - 1) * 100 >= 0 ? '+' : '') + ((pitch - 1) * 100).toFixed(1)}%
              </button>
            </div>
          </div>
        </div>

        {/* 3-Band EQ Strip (Active on Local Files via Web Audio BiquadFilters) */}
        <div className="pt-1 border-t border-neutral-800/80 grid grid-cols-3 gap-1.5">
          {(['high', 'mid', 'low'] as const).map((band) => (
            <div key={band} className="bg-neutral-950/70 rounded-lg px-2 py-1 border border-neutral-800/80">
              <div className="flex items-center justify-between text-[9.5px] font-mono uppercase">
                <span className="text-neutral-400">{band}</span>
                <button
                  type="button"
                  onClick={() => setEq((prev) => ({ ...prev, [band]: 0 }))}
                  className="text-neutral-300 hover:text-white tabular-nums cursor-pointer"
                  title="Reset EQ band to 0 dB"
                >
                  {eq[band] > 0 ? `+${eq[band]}` : eq[band]}dB
                </button>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={eq[band]}
                disabled={track?.source !== 'local_file'}
                onChange={(e) => setEq((prev) => ({ ...prev, [band]: Number(e.target.value) }))}
                className={`w-full h-1 mt-0.5 disabled:opacity-35 ${isA ? 'accent-cyan-400' : 'accent-amber-400'}`}
              />
            </div>
          ))}
        </div>

        {/* 5-Stem Real-Time Spectral STFT + Studio AI (HTDemucs v4) Isolator (Collapsible) */}
        <DeckStemMixer
          compact={true}
          isCollapsed={stemsCollapsed}
          onToggleCollapsed={() => setStemsCollapsed((v) => !v)}
          deck={deck}
          stems={isA ? deckAStems : deckBStems}
          onChangeStems={isA ? setDeckAStems : setDeckBStems}
          isLocalWebAudioTrack={Boolean(isLocalWebAudioTrack && !isMissingLocalBlob)}
          hasTrackLoaded={Boolean(track)}
          aiStemStatus={isA ? deckAAiStemStatus : deckBAiStemStatus}
          isAiStemsActive={isA ? deckAAiStemsActive : deckBAiStemsActive}
          savedCatalogEntry={track ? stemCatalogByKey.get(buildTrackStemKey(track)) || null : null}
          isSavingStems={savingStemsDeck === deck}
          onRunAiStemSplit={() => handleRunAiStemSplit(deck)}
          onCancelAiStemSplit={() => handleCancelAiStemSplit(deck)}
          onSaveStemsToVault={() => handleSaveDeckStemsToVault(deck)}
          onOpenStemVault={() => setCrateTab('stems_vault')}
          onLoadLocalForStems={() => {
            pendingStemUploadDeckRef.current = deck;
            fileInputRef.current?.click();
          }}
          onCloneToOppositeDeck={() => handleCloneDeckForStemRemix(deck)}
        />

        {/* Per-Deck Universal Gain-Staging & Track Trim Strip (Single Compact Row) */}
        <div className="bg-neutral-950/80 rounded-lg px-2 py-1 border border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
          <div className="flex items-center gap-1.5 min-w-0">
            <SlidersHorizontal
              className={`w-3 h-3 shrink-0 ${normPrefs.enabled ? 'text-emerald-400' : 'text-neutral-500'}`}
            />
            <span className="font-bold uppercase tracking-wider text-neutral-400 whitespace-nowrap">Gain</span>
            <span
              className={`tabular-nums font-bold whitespace-nowrap ${
                normPrefs.enabled ? 'text-emerald-300' : 'text-neutral-500'
              }`}
            >
              {normPrefs.enabled && track ? formattedDeckGain : 'Bypass'}
            </span>
            {normPrefs.enabled && isLocalWebAudioTrack && deckTelemetry.rmsDbfs !== null && (
              <span className="text-cyan-300 tabular-nums hidden 2xl:inline">
                RMS {deckTelemetry.rmsDbfs.toFixed(1)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-1 max-w-[210px] min-w-[130px]">
            <span className="text-neutral-500 uppercase whitespace-nowrap">Trim</span>
            <input
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={deckTrackTrimDb}
              disabled={!normPrefs.enabled || !track || !deckTrackNormKey}
              onChange={(e) => {
                if (!deckTrackNormKey) return;
                const updated = saveTrackTrim(deckTrackNormKey, Number(e.target.value));
                setTrackTrims(updated);
              }}
              aria-label={`Deck ${deck} per-track gain trim`}
              className="flex-1 h-1 accent-emerald-400 cursor-pointer disabled:opacity-35"
            />
            <span className="text-neutral-200 tabular-nums w-11 text-right">
              {deckTrackTrimDb > 0 ? `+${deckTrackTrimDb.toFixed(1)}` : deckTrackTrimDb.toFixed(1)}dB
            </span>
            <button
              type="button"
              disabled={!normPrefs.enabled || !deckTrackNormKey || deckTrackTrimDb === 0}
              onClick={() => {
                if (!deckTrackNormKey) return;
                const updated = saveTrackTrim(deckTrackNormKey, 0);
                setTrackTrims(updated);
              }}
              className="p-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer disabled:opacity-30"
              title="Reset saved trim for this track to 0.0 dB"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col gap-1.5 lg:h-full lg:overflow-hidden">
      {/* Hidden native HTML5 Audio elements for Deck A & Deck B local file playback */}
      <audio
        ref={audioARef}
        crossOrigin="anonymous"
        preload="metadata"
        onEnded={() => handleDeckTrackEnded('A')}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const d = el.duration;
          if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
          if (pendingSeekARef.current !== null) {
            const target =
              Number.isFinite(d) && d > 0
                ? Math.min(pendingSeekARef.current, Math.max(0, d - 0.05))
                : pendingSeekARef.current;
            pendingSeekARef.current = null;
            el.currentTime = Math.max(0, target);
            stateRef.current.deckATime = el.currentTime;
            setDeckATime(Math.round(el.currentTime * 10) / 10);
          }
        }}
      />
      <audio
        ref={audioBRef}
        crossOrigin="anonymous"
        preload="metadata"
        onEnded={() => handleDeckTrackEnded('B')}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          const d = el.duration;
          if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
          if (pendingSeekBRef.current !== null) {
            const target =
              Number.isFinite(d) && d > 0
                ? Math.min(pendingSeekBRef.current, Math.max(0, d - 0.05))
                : pendingSeekBRef.current;
            pendingSeekBRef.current = null;
            el.currentTime = Math.max(0, target);
            stateRef.current.deckBTime = el.currentTime;
            setDeckBTime(Math.round(el.currentTime * 10) / 10);
          }
        }}
      />

      {/* Hidden Local File & Folder Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,video/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.mp4,.webm"
        className="hidden"
        onChange={(e) => {
          handleLocalFilesSelected(e.target.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          handleLocalFilesSelected(e.target.files);
          e.currentTarget.value = '';
        }}
      />

      {/* TOP STUDIO CONTROL BAR (Mode-Scoped Controls Only) */}
      <div className="shrink-0 rounded-xl bg-neutral-900/90 border border-neutral-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <Disc3 className={`w-4 h-4 shrink-0 ${workflowMode === 'recording' ? 'text-rose-400' : 'text-cyan-400'}`} />
            <h2 className="text-xs font-black text-white tracking-tight whitespace-nowrap">
              {workflowMode === 'recording'
                ? 'Integrated Recording Studio & Mini-DAW'
                : workflowMode === 'dj'
                  ? 'Dual-Deck DJ Booth'
                  : workflowMode === 'karaoke'
                    ? 'Dual-Deck Karaoke Stage'
                    : 'Unified DJ + Karaoke Console'}
            </h2>
          </div>

          {cueBookmark && workflowMode !== 'recording' && (
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px]">
              <Bookmark className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="text-neutral-400">Saved Cue (Deck {cueBookmark.deck}):</span>
              <span className="text-white font-semibold max-w-[160px] truncate">{cueBookmark.title}</span>
              <span className="font-mono text-amber-300 tabular-nums">{formatClock(cueBookmark.positionSec)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Hybrid Karaoke <-> Auto-DJ Deck B Instant Crossfade Buttons (Only in Both mode) */}
          {workflowMode === 'both' && (
            <>
              <button
                type="button"
                disabled={isAutoFading}
                onClick={() => handleFadeMusicBToKaraokeA()}
                className="sd-brand-cyan-solid px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Bookmark Deck B music position and smoothly fade to Karaoke Stage (Deck A)"
              >
                <Mic2 className="w-3 h-3" />
                <span>Fade → Karaoke (A)</span>
              </button>
              <button
                type="button"
                disabled={isAutoFading}
                onClick={() => handleFadeKaraokeToMusicB(true)}
                className="sd-brand-gold-solid px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Smoothly fade back to Auto-DJ Music on Deck B right where it left off"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>Fade → Music (B)</span>
              </button>
            </>
          )}

          {/* Quick Return to Live Show Booth when in Recording Studio */}
          {workflowMode === 'recording' && onChangeWorkflowMode && (
            <button
              type="button"
              onClick={() => onChangeWorkflowMode('both')}
              className="sd-brand-cyan px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Exit Recording Studio and return to live DJ + Karaoke decks"
            >
              <ArrowRightLeft className="w-3 h-3" />
              <span>Return to Live Booth</span>
            </button>
          )}

          {/* Launch Big Screen Stage TV */}
          {onLaunchBigScreen && (
            <button
              type="button"
              onClick={onLaunchBigScreen}
              className="sd-brand-cyan px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Open Big Screen TV / Stage Display window"
            >
              <Tv2 className="w-3 h-3" />
              <span>Stage TV</span>
            </button>
          )}

          {/* VDJ Official Music Video Preview Toggle Button (Hidden in Recording Studio) */}
          {workflowMode !== 'recording' && (
            <button
              type="button"
              onClick={handleToggleTopVdjButton}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                vdjOpen ? 'sd-brand-active' : 'sd-brand-btn'
              }`}
              title="Open VDJ Official Music Video Preview Screen (Official Releases Only)"
            >
              <Film className="w-3 h-3" />
              <span>{vdjOpen ? 'VDJ Active' : 'VDJ Video'}</span>
            </button>
          )}

          {/* Hardware MIDI Controller Button (DJ & Both modes only) */}
          {(workflowMode === 'dj' || workflowMode === 'both') && (
            <button
              type="button"
              onClick={() => setIsMidiModalOpen(true)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                midiDevices.length > 0 ? 'sd-brand-cyan' : 'sd-brand-btn'
              }`}
            >
              <Sliders className="w-3 h-3 text-cyan-300" />
              <span>
                {midiDevices.length > 0 ? `MIDI: ${midiDevices[0].name.slice(0, 14)}` : 'MIDI'}
              </span>
            </button>
          )}

          {/* Mic Talkover (Live Show modes only) */}
          {workflowMode !== 'recording' && (
            <button
              type="button"
              onClick={() => {
                const next = !micTalkover;
                setMicTalkover(next);
                onSetMicTalkover(next);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                micTalkover ? 'sd-brand-gold-solid' : 'sd-brand-btn'
              }`}
            >
              <Mic className="w-3 h-3" />
              <span>{micTalkover ? 'Talkover -80%' : 'Talkover'}</span>
            </button>
          )}

          {/* Host Cam & Audience Quick Utilities */}
          {onOpenHostCam && (
            <button
              type="button"
              onClick={onOpenHostCam}
              className="sd-brand-btn px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Open Host Camera & OBS Overlay Controls"
            >
              <Camera className="w-3 h-3 text-cyan-300" />
              <span className="hidden xl:inline">Cam</span>
            </button>
          )}
          {onOpenAudience && workflowMode !== 'recording' && (
            <button
              type="button"
              onClick={onOpenAudience}
              className="sd-brand-btn px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="View Connected Audience & Singer Roster"
            >
              <Users className="w-3 h-3 text-amber-300" />
              <span className="hidden xl:inline">
                Crowd ({roomState.leaderboard?.length || 0})
              </span>
            </button>
          )}

          {/* Booth Setup, Licensing & Hardware Guide Toggle */}
          <button
            type="button"
            onClick={() => setShowBoothGuide((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              showBoothGuide ? 'sd-brand-gold' : 'sd-brand-btn'
            }`}
            title="Licensing, streaming DRM, hardware MIDI, and pre-show soundcheck guide"
          >
            <Info className="w-3 h-3 text-amber-300" />
            <span className="hidden 2xl:inline">Guide</span>
          </button>
        </div>
      </div>

      {/* VDJ LIVE-DECK SAFEGUARD BANNER (Prevents accidental VDJ crossover on an actively playing deck) */}
      {vdjSafeguardNotice && (
        <div className="rounded-2xl bg-amber-950/60 border border-amber-500/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-100 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold">{vdjSafeguardNotice.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {vdjSafeguardNotice.idleDeck && (
              <button
                type="button"
                onClick={() => {
                  const idle = vdjSafeguardNotice.idleDeck!;
                  const idleTrack = idle === 'A' ? deckATrack : deckBTrack;
                  setVdjSafeguardNotice(null);
                  if (idleTrack) {
                    handleLaunchVdjForTrack(idleTrack, idle);
                  } else {
                    setVdjSourceDeck(idle);
                    setVdjOpen(true);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Preload VDJ on Deck {vdjSafeguardNotice.idleDeck}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setVdjSafeguardNotice(null)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 text-amber-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE HOST BOOTH LICENSING, DRM & HARDWARE COMPATIBILITY NOTICE (Docked Overlay so decks stay viewport-locked) */}
      {showBoothGuide && (
        <div className="fixed inset-x-4 bottom-4 z-40 max-w-5xl mx-auto rounded-2xl bg-neutral-950/95 backdrop-blur-md border border-amber-500/45 p-4 space-y-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-200">
                Host Booth Licensing, Streaming DRM &amp; Hardware Readiness
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {onOpenLicensingGuide && (
                <button
                  type="button"
                  onClick={onOpenLicensingGuide}
                  className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Open Full Licensing Guide
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowBoothGuide(false)}
                className="p-1 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                title="Close Booth Guide"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-[11px] leading-relaxed">
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
              <div className="font-bold text-amber-300">Commercial PRO Licensing</div>
              <p className="text-neutral-300">
                Personal Spotify, Amazon, Apple, and YouTube accounts are personal-use. Commercial venues require active PRO blanket licenses (ASCAP/BMI/SESAC/GMR/SOCAN/PRS) and commercially cleared DJ pools or B2B music services.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
              <div className="font-bold text-cyan-300">Streaming DRM Mixing Limits</div>
              <p className="text-neutral-300">
                Spotify, Amazon Music, and Apple Music play via official browser embeds (no raw audio EQ or auto-crossfade). Use Local Files or YouTube / YT Music — or click <strong className="text-white">Match YT</strong> — for full 3-band EQ, MIDI crossfader, and Emergency Auto-Fade.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
              <div className="font-bold text-violet-300">VDJ Video &amp; YouTube Premium</div>
              <p className="text-neutral-300">
                Sign into <strong className="text-white">YouTube Premium</strong> to avoid live pre-roll ads. Some record labels block third-party embeds (Error 101/150); pick an alternate official match or keep a local backup folder mounted.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
              <div className="font-bold text-emerald-300">Chrome/Edge MIDI &amp; Soundcheck</div>
              <p className="text-neutral-300">
                Web MIDI controllers &amp; Persistent Folders require desktop <strong className="text-white">Chrome, Edge, or Opera</strong> (not Safari/iOS). Press Play once on a DJ deck during soundcheck to unlock browser autoplay for Emergency Fade.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* VDJ OFFICIAL RELEASE MUSIC VIDEO PREVIEW SCREEN (Docked Floating Drawer — preserves 100vh VirtualDJ deck fit) */}
      {vdjOpen && (
        <div
          className={`fixed bottom-3 right-3 z-40 rounded-2xl bg-neutral-950/95 backdrop-blur-md border border-violet-500/50 p-3.5 space-y-2.5 shadow-2xl max-h-[82vh] overflow-y-auto ${
            vdjExpanded ? 'w-[min(96vw,1060px)]' : 'w-[min(94vw,760px)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-1.5 text-violet-300 font-black text-xs uppercase tracking-wider">
                <Film className="w-4 h-4" />
                <span>VDJ Preview Screen</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                <ShieldCheck className="w-3 h-3" />
                Official Release Music Videos Only
              </span>
              {vdjActiveVideo && (
                <span className="text-xs text-white font-semibold truncate max-w-[320px]">
                  {vdjActiveVideo.title} — <span className="text-neutral-400">{vdjActiveVideo.artist}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onUpdateVdjStage && (
                <button
                  type="button"
                  disabled={!vdjActiveVideo?.youtubeId}
                  onClick={handleToggleVdjBroadcastToStage}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-black flex items-center gap-1.5 cursor-pointer transition disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    vdjBroadcastToStage
                      ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm shadow-emerald-500/30'
                      : 'bg-neutral-950 border-neutral-700 text-neutral-200 hover:border-emerald-500/50'
                  }`}
                  title="Broadcast this Official Release Music Video live to the Stage TV / Pop-Out Display"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                  <span>{vdjBroadcastToStage ? 'Live on Big Screen' : 'Send to Big Screen'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setVdjSyncToActiveDeck((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  vdjSyncToActiveDeck
                    ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                Auto-Sync Deck: {vdjSyncToActiveDeck ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => setVdjMuted((m) => !m)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
                  vdjMuted
                    ? 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:text-white'
                    : 'bg-violet-600 border-violet-400 text-white'
                }`}
                title="Keep muted when Deck A/B audio is playing to avoid echo, or unmute to play VDJ video audio directly"
              >
                {vdjMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{vdjMuted ? 'Visuals Only (Muted)' : 'VDJ Audio Live'}</span>
              </button>

              <button
                type="button"
                onClick={() => setVdjExpanded((e) => !e)}
                className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-300 hover:text-white cursor-pointer"
                title={vdjExpanded ? 'Compact Preview' : 'Expand VDJ Preview'}
              >
                {vdjExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={handleToggleTopVdjButton}
                className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                title="Close VDJ Preview Screen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* 16:9 Official Music Video Preview Monitor */}
            <div className={vdjExpanded ? 'lg:col-span-9' : 'lg:col-span-7'}>
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-neutral-800 flex items-center justify-center">
                <div
                  ref={vdjMountRef}
                  className={`w-full h-full ${vdjActiveVideo?.youtubeId ? 'block' : 'hidden'}`}
                />
                {vdjLoading && (
                  <div className="absolute inset-0 bg-neutral-950/85 flex flex-col items-center justify-center gap-2 text-xs text-violet-200">
                    <Loader2 className="w-6 h-6 animate-spin text-violet-400" />
                    <span>Verifying Official Release Music Video on YouTube...</span>
                  </div>
                )}
                {!vdjLoading && !vdjActiveVideo && (
                  <div className="px-6 text-center space-y-1.5 text-xs text-neutral-400">
                    <Film className="w-7 h-7 text-violet-400 mx-auto" />
                    <p className="font-semibold text-neutral-200">
                      Click VDJ on Deck A, Deck B, or any song in your crate to play its Official Music Video.
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Fan uploads, lyric videos, karaoke tracks, covers, and audio-only streams are strictly excluded.
                    </p>
                  </div>
                )}
              </div>

              {/* VDJ GRANULAR MEDIA TRANSPORT BAR (Play/Pause, Seek, -10s/+10s Nudge, Mute & Volume) */}
              <div className="mt-2.5 p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-violet-300 tabular-nums w-10 text-right shrink-0">
                    {formatClock(vdjCurrentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, vdjDuration)}
                    value={Math.min(vdjCurrentTime, Math.max(1, vdjDuration))}
                    disabled={!vdjActiveVideo?.youtubeId}
                    onChange={(e) => handleVdjSeek(Number(e.target.value))}
                    aria-label="VDJ video seek position"
                    className="flex-1 h-1.5 rounded-lg accent-violet-500 cursor-pointer disabled:opacity-40"
                  />
                  <span className="text-[11px] font-mono text-neutral-500 tabular-nums w-10 shrink-0">
                    {formatClock(vdjDuration)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!vdjActiveVideo?.youtubeId}
                      onClick={handleVdjTogglePlayPause}
                      className={`sd-chrome-btn ${
                        vdjPlaying ? 'sd-chrome-pause' : 'sd-chrome-play'
                      } px-3.5 py-1.5 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black tracking-wide flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0`}
                    >
                      {vdjPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      <span>{vdjPlaying ? 'Pause' : 'Play'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!vdjActiveVideo?.youtubeId}
                      onClick={() => handleVdjNudge(-10)}
                      className="px-2 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-[11px] font-mono font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                      title="Rewind video 10 seconds"
                    >
                      -10s
                    </button>

                    <button
                      type="button"
                      disabled={!vdjActiveVideo?.youtubeId}
                      onClick={() => handleVdjNudge(10)}
                      className="px-2 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-[11px] font-mono font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                      title="Skip video forward 10 seconds (great for skipping long cinematic intros)"
                    >
                      +10s
                    </button>

                    <button
                      type="button"
                      disabled={!vdjActiveVideo?.youtubeId}
                      onClick={() => handleVdjSeek(0)}
                      className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white cursor-pointer disabled:opacity-40"
                      title="Restart music video from 0:00"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={!vdjActiveVideo?.youtubeId}
                      onClick={handleVdjResyncToDeck}
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                      title="Snap VDJ video playhead to active Deck A/B timestamp"
                    >
                      Sync to Deck
                    </button>
                  </div>

                  {/* Mute Toggle + Independent VDJ Volume Slider */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVdjMuted((m) => !m)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 ${
                        vdjMuted
                          ? 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                          : 'bg-violet-600/25 border-violet-500/50 text-violet-200'
                      }`}
                    >
                      {vdjMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{vdjMuted ? 'Muted' : 'Unmuted'}</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={vdjVolume}
                      disabled={vdjMuted}
                      onChange={(e) => setVdjVolume(Number(e.target.value))}
                      aria-label="VDJ video volume"
                      className="w-20 h-1.5 accent-violet-500 cursor-pointer disabled:opacity-35"
                    />
                    <span className="text-[10px] font-mono text-neutral-400 tabular-nums w-8 text-right">
                      {vdjMuted ? '0%' : `${Math.round(vdjVolume * 100)}%`}
                    </span>
                  </div>
                </div>

                {/* Per-Track Video Intro Offset (-30s to +30s) saved in localStorage */}
                <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-neutral-400">
                    <span className="font-semibold text-neutral-300">Video Intro Offset</span>
                    <span className="text-[10px] text-neutral-500 hidden sm:inline">
                      (Aligns long cinematic music video intros with audio deck)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      step={1}
                      value={currentVdjOffsetSec}
                      disabled={!activeVdjOffsetKey}
                      onChange={(e) => updateCurrentVdjOffset(Number(e.target.value))}
                      aria-label="VDJ video intro offset in seconds"
                      className="w-28 h-1.5 accent-cyan-400 cursor-pointer disabled:opacity-35"
                    />
                    <span className="font-mono text-xs font-bold text-cyan-300 tabular-nums w-10 text-right">
                      {currentVdjOffsetSec > 0 ? `+${currentVdjOffsetSec}s` : `${currentVdjOffsetSec}s`}
                    </span>
                    <button
                      type="button"
                      disabled={!activeVdjOffsetKey || currentVdjOffsetSec === 0}
                      onClick={() => updateCurrentVdjOffset(0)}
                      className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-mono text-neutral-300 cursor-pointer disabled:opacity-35"
                      title="Reset video offset for this track to 0s"
                    >
                      0s
                    </button>
                  </div>
                </div>
              </div>

              {vdjError && (
                <div className="mt-2 px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{vdjError}</span>
                </div>
              )}
            </div>

            {/* Right Column: Official Video Search + Verified Official Release Matches */}
            <div className={`${vdjExpanded ? 'lg:col-span-3' : 'lg:col-span-5'} space-y-3`}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  searchOfficialMusicVideosForQuery(vdjManualQuery, 'manual', 0);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={vdjManualQuery}
                  onChange={(e) => setVdjManualQuery(e.target.value)}
                  placeholder="Search Official Release Music Video..."
                  className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  disabled={vdjLoading || !vdjManualQuery.trim()}
                  className="sd-brand-active px-3 py-2 rounded-xl disabled:opacity-50 text-xs font-black cursor-pointer whitespace-nowrap shrink-0"
                >
                  Find MV
                </button>
              </form>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!deckATrack}
                  onClick={() => handleLaunchVdjForTrack(deckATrack, 'A')}
                  className="sd-brand-cyan flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Load Deck A Video
                </button>
                <button
                  type="button"
                  disabled={!deckBTrack}
                  onClick={() => handleLaunchVdjForTrack(deckBTrack, 'B')}
                  className="sd-brand-gold flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Load Deck B Video
                </button>
              </div>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                  Verified Official Release Matches ({vdjCandidates.length})
                </div>
                {vdjCandidates.length === 0 ? (
                  <p className="text-[11px] text-neutral-500 py-2">
                    Official VEVO and artist-label music video releases for the active track appear here.
                  </p>
                ) : (
                  vdjCandidates.map((cand) => {
                    const isSelected = vdjActiveVideo?.youtubeId === cand.youtubeId;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setVdjActiveVideo(cand)}
                        className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-violet-950/60 border-violet-500 text-white'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                        }`}
                      >
                        {cand.thumbnailUrl && (
                          <img
                            src={cand.thumbnailUrl}
                            alt={cand.title}
                            className="w-14 h-9 rounded-md object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">{cand.title}</div>
                          <div className="text-[10px] text-neutral-400 truncate">
                            {cand.genre || cand.artist}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AUTO-DISMISSING FLOATING STATUS TOAST (3s, zero layout shift) */}
      {fadeBanner && (
        <div
          className={`fixed bottom-4 right-4 z-50 max-w-md px-3.5 py-2 rounded-xl border text-xs shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 ${
            fadeBanner.type === 'success'
              ? 'bg-neutral-950/95 border-emerald-500/50 text-emerald-200'
              : fadeBanner.type === 'warn'
                ? 'bg-neutral-950/95 border-amber-500/50 text-amber-200'
                : 'bg-neutral-950/95 border-cyan-500/50 text-cyan-200'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {fadeBanner.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">{fadeBanner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFadeBanner(null)}
            className="text-neutral-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* COMPACT LIVE TRANSPORT BAR (shown only when Bottom Dock is Expanded in Live Show modes) */}
      {dockExpanded && workflowMode !== 'recording' && (
        <div className="shrink-0 rounded-xl bg-neutral-900/95 border border-neutral-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-black uppercase text-cyan-400">Deck A</span>
            <button
              type="button"
              disabled={!isTrackPlayableOnDeck(deckATrack)}
              onClick={() => toggleDeckPlayPause('A')}
              className={`sd-chrome-btn ${deckAPlaying ? 'sd-chrome-pause' : 'sd-chrome-play'} px-2 py-0.5 rounded text-[10px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-40`}
            >
              {deckAPlaying ? <Pause className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5 fill-current" />}
              <span>{deckAPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <span className="text-[11px] text-white font-semibold truncate max-w-[180px]">
              {deckATrack ? deckATrack.title : 'Empty'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-cyan-400">A</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={crossfader}
              onChange={(e) => {
                cancelAutoFades(false);
                const val = Number(e.target.value);
                stateRef.current.crossfader = val;
                setCrossfader(val);
              }}
              className="w-24 h-1.5 accent-white"
              aria-label="Compact Crossfader"
            />
            <span className="text-[10px] font-black text-amber-300">B</span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-black uppercase text-amber-300">Deck B</span>
            <button
              type="button"
              disabled={!isTrackPlayableOnDeck(deckBTrack)}
              onClick={() => toggleDeckPlayPause('B')}
              className={`sd-chrome-btn ${deckBPlaying ? 'sd-chrome-pause' : 'sd-chrome-play'} px-2 py-0.5 rounded text-[10px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-40`}
            >
              {deckBPlaying ? <Pause className="w-2.5 h-2.5 fill-current" /> : <Play className="w-2.5 h-2.5 fill-current" />}
              <span>{deckBPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <span className="text-[11px] text-white font-semibold truncate max-w-[180px]">
              {deckBTrack ? deckBTrack.title : 'Empty'}
            </span>
          </div>
        </div>
      )}

      {/* MASTER VISUAL BEAT-MATCH PHASE BAR + AUTO-BPM SYNC + ROOM TUNING (DJ & Both modes only) */}
      {!dockExpanded && (workflowMode === 'dj' || workflowMode === 'both') && (
        <BeatMatchPhaseBar
          deckAPlaying={deckAPlaying}
          deckBPlaying={deckBPlaying}
          getLiveTimeA={() => getLiveDeckTime('A')}
          getLiveTimeB={() => getLiveDeckTime('B')}
          deckAPitch={deckAPitch}
          deckBPitch={deckBPitch}
          beatGridA={deckABeatGrid}
          beatGridB={deckBBeatGrid}
          visualViewMode={visualViewMode}
          onChangeVisualViewMode={setVisualViewMode}
          onSyncDeckToOther={handleSyncDeckToOther}
          roomEq={roomEq}
          onChangeRoomEq={setRoomEq}
          isRoomTuneOpen={isRoomTuneOpen}
          onSetRoomTuneOpen={setIsRoomTuneOpen}
        />
      )}

      {/* MAIN DUAL-DECK + CENTER 2-CHANNEL MIXER WORKSPACE (kept mounted via CSS hidden when dock expanded or in Recording Studio so audio never breaks) */}
      <div className={dockExpanded || workflowMode === 'recording' ? 'hidden' : 'shrink-0 grid grid-cols-1 xl:grid-cols-12 gap-2 items-stretch'}>
        {/* DECK A */}
        <div className="xl:col-span-5">{renderDeckPanel('A')}</div>

        {/* CENTER 2-CHANNEL DJ MIXER */}
        <div className="xl:col-span-2 rounded-xl bg-neutral-900/90 border border-neutral-800 p-2.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-neutral-300">2-Ch Mixer</span>
            <button
              type="button"
              onClick={() => setIsMasterMuted((m) => !m)}
              className={`p-1 rounded-lg border cursor-pointer transition ${
                isMasterMuted
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:text-white'
              }`}
              title={isMasterMuted ? 'Unmute Master' : 'Mute Master'}
            >
              {isMasterMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
            </button>
          </div>

          {/* Master Volume */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-neutral-400">MASTER</span>
              <span className="text-white font-bold tabular-nums">{Math.round(masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="w-full h-1.5 accent-emerald-500"
            />
          </div>

          {/* Universal Room Gain-Staging Bus (Synced Across Karaoke, DJ & Stage) */}
          <div className="p-1.5 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1 whitespace-nowrap">
                <SlidersHorizontal
                  className={`w-2.5 h-2.5 ${normPrefs.enabled ? 'text-emerald-400' : 'text-neutral-500'}`}
                />
                <span>Room Gain</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = updateNormalizationPrefs({ enabled: !normPrefs.enabled });
                  setNormPrefs(next);
                }}
                className={`px-1.5 py-0 rounded text-[9px] font-mono font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  normPrefs.enabled
                    ? 'sd-brand-cyan-solid'
                    : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
                }`}
                title="Toggle Universal Room Gain-Staging across all players"
              >
                {normPrefs.enabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(LOUDNESS_TARGETS) as LoudnessTargetPreset[]).map((presetKey) => {
                const preset = LOUDNESS_TARGETS[presetKey];
                const active = normPrefs.targetPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    disabled={!normPrefs.enabled}
                    onClick={() => {
                      const next = updateNormalizationPrefs({ targetPreset: presetKey });
                      setNormPrefs(next);
                    }}
                    className={`py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      active
                        ? 'sd-brand-cyan-solid'
                        : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                    title={preset.label}
                  >
                    {preset.targetLufs}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 text-[9px] font-mono">
              <span className="text-neutral-500">TRIM</span>
              <input
                type="range"
                min={-6}
                max={6}
                step={0.5}
                value={normPrefs.roomTrimDb}
                disabled={!normPrefs.enabled}
                onChange={(e) => {
                  const next = updateNormalizationPrefs({ roomTrimDb: Number(e.target.value) });
                  setNormPrefs(next);
                }}
                aria-label="Universal room trim decibels"
                className="flex-1 h-1 accent-emerald-400 cursor-pointer disabled:opacity-35"
              />
              <button
                type="button"
                disabled={!normPrefs.enabled || normPrefs.roomTrimDb === 0}
                onClick={() => {
                  const next = updateNormalizationPrefs({ roomTrimDb: 0 });
                  setNormPrefs(next);
                }}
                className="text-neutral-200 hover:text-white tabular-nums cursor-pointer disabled:opacity-60 w-8 text-right"
                title="Click to reset Universal Room Trim to 0.0 dB"
              >
                {normPrefs.roomTrimDb > 0
                  ? `+${normPrefs.roomTrimDb.toFixed(1)}`
                  : normPrefs.roomTrimDb.toFixed(1)}
              </button>
            </div>

            <button
              type="button"
              disabled={!normPrefs.enabled}
              onClick={() => {
                const next = updateNormalizationPrefs({ limiterEnabled: !normPrefs.limiterEnabled });
                setNormPrefs(next);
              }}
              className={`w-full py-0.5 px-1.5 rounded border text-[9.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-40 whitespace-nowrap ${
                normPrefs.limiterEnabled
                  ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
              }`}
              title="Web Audio -2 dB brickwall peak limiter across Deck A, Deck B & Karaoke Vault"
            >
              <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
              <span>Limiter: {normPrefs.limiterEnabled ? '-2 dB' : 'OFF'}</span>
            </button>
          </div>

          {/* Channel A & B Faders */}
          <div className="grid grid-cols-2 gap-1.5">
            <div className="p-1.5 rounded-lg bg-neutral-950 border border-cyan-500/30 flex flex-col items-center gap-1">
              <div className="w-full flex items-center justify-between text-[9px] font-mono">
                <span className="font-black text-cyan-400">CH A</span>
                <span className="text-cyan-300 tabular-nums">{Math.round(deckAVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={deckAVolume}
                onChange={(e) => setDeckAVolume(Number(e.target.value))}
                className="w-full h-1 accent-cyan-500"
                aria-label="Deck A Channel Volume"
              />
            </div>

            <div className="p-1.5 rounded-lg bg-neutral-950 border border-amber-400/35 flex flex-col items-center gap-1">
              <div className="w-full flex items-center justify-between text-[9px] font-mono">
                <span className="font-black text-amber-300">CH B</span>
                <span className="text-amber-200 tabular-nums">{Math.round(deckBVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={deckBVolume}
                onChange={(e) => setDeckBVolume(Number(e.target.value))}
                className="w-full h-1 accent-amber-400"
                aria-label="Deck B Channel Volume"
              />
            </div>
          </div>

          {/* Crossfader + Auto-Fade Buttons */}
          <div className="p-2 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-black uppercase">
              <span className="text-cyan-400">A</span>
              <span className="text-neutral-400">Crossfader</span>
              <span className="text-amber-300">B</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={crossfader}
              onChange={(e) => {
                cancelAutoFades(false);
                const val = Number(e.target.value);
                stateRef.current.crossfader = val;
                setCrossfader(val);
              }}
              className="w-full h-1.5 accent-white"
              aria-label="DJ Crossfader"
            />
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => runAutoCrossfade(0)}
                className="sd-brand-cyan py-0.5 rounded text-[9.5px] font-bold cursor-pointer"
              >
                Fade A
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelAutoFades(false);
                  stateRef.current.crossfader = 0.5;
                  setCrossfader(0.5);
                }}
                className="sd-brand-btn py-0.5 rounded text-[9.5px] font-bold cursor-pointer"
              >
                50/50
              </button>
              <button
                type="button"
                onClick={() => runAutoCrossfade(1)}
                className="sd-brand-gold py-0.5 rounded text-[9.5px] font-bold cursor-pointer"
              >
                Fade B
              </button>
            </div>
          </div>

          {/* Emergency Fade Duration, Continuous Auto-DJ & Stem Mashup */}
          <div className="space-y-1 pt-1 border-t border-neutral-800/80">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-neutral-400 font-semibold">Fade</span>
              <div className="flex items-center gap-0.5">
                {[2000, 3500, 5000].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onChangeFadeDurationMs(ms)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer ${
                      fadeDurationMs === ms
                        ? 'sd-brand-cyan-solid'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {(ms / 1000).toFixed(ms === 3500 ? 1 : 0)}s
                  </button>
                ))}
              </div>
            </div>

            {/* Continuous DJ Auto-Advance (DJ & Both modes only) */}
            {(workflowMode === 'dj' || workflowMode === 'both') && (
              <button
                type="button"
                onClick={() => setAutoAdvanceQueue((v) => !v)}
                className={`w-full py-1 px-2 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  autoAdvanceQueue
                    ? 'sd-brand-cyan'
                    : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <Repeat className="w-3 h-3" />
                <span>Auto-Advance: {autoAdvanceQueue ? 'ON' : 'OFF'}</span>
              </button>
            )}

            {/* Hybrid Mode Auto-Fade Back to Music (Deck B) Checkbox */}
            {workflowMode === 'both' && (
              <label
                className={`w-full py-1 px-2 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 cursor-pointer select-none transition ${
                  autoFadeToMusicAfterKaraoke
                    ? 'bg-amber-950/40 border-amber-400/45 text-amber-200'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
                title="When a Karaoke song finishes on Deck A, automatically crossfade back into Auto-DJ Music on Deck B right where it left off"
              >
                <input
                  type="checkbox"
                  checked={autoFadeToMusicAfterKaraoke}
                  onChange={(e) => setAutoFadeToMusicAfterKaraoke(e.target.checked)}
                  className="w-3 h-3 accent-amber-400 rounded cursor-pointer shrink-0"
                />
                <span className="truncate">Auto-Fade → Music B</span>
              </label>
            )}

            {/* Cross-Deck Live Stem Mashup Controls (DJ & Both modes only) */}
            {(workflowMode === 'dj' || workflowMode === 'both') && (
              <div className="pt-1 border-t border-neutral-800/80 space-y-1">
                <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-neutral-400">
                  <span className="flex items-center gap-1">
                    <Layers className="w-2.5 h-2.5 text-cyan-400" />
                    Mashup
                  </span>
                  {(!isFullMixUnity(deckAStems) || !isFullMixUnity(deckBStems)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeckAStems(createDefaultDeckStems());
                        setDeckBStems(createDefaultDeckStems());
                      }}
                      className="text-[9px] font-mono text-amber-300 hover:text-amber-200 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDeckAStems(applyStemPreset('acapella'));
                      setDeckBStems(applyStemPreset('drums_bass'));
                      setCrossfader(0.5);
                    }}
                    className="sd-brand-cyan py-1 px-1 rounded text-[9.5px] font-semibold cursor-pointer whitespace-nowrap"
                    title="Isolate Vocals on Deck A + Drums & Bass on Deck B and center crossfader"
                  >
                    A Vox×B
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeckBStems(applyStemPreset('acapella'));
                      setDeckAStems(applyStemPreset('drums_bass'));
                      setCrossfader(0.5);
                    }}
                    className="sd-brand-gold py-1 px-1 rounded text-[9.5px] font-semibold cursor-pointer whitespace-nowrap"
                    title="Isolate Vocals on Deck B + Drums & Bass on Deck A and center crossfader"
                  >
                    B Vox×A
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DECK B */}
        <div className="xl:col-span-5">{renderDeckPanel('B')}</div>
      </div>

      {/* ADAPTIVE BOTTOM DOCK / RECORDING STUDIO WORKSPACE */}
      <div className="flex-1 min-h-[180px] flex flex-col overflow-hidden rounded-xl bg-neutral-900/90 border border-neutral-800 p-2.5 gap-1.5">
        {workflowMode !== 'recording' && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-950 border border-neutral-800 overflow-x-auto max-w-full">
              {workflowMode !== 'dj' && (
                <button
                  type="button"
                  onClick={() => setCrateTab('rotation')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    crateTab === 'rotation' ? 'sd-brand-cyan-solid' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Mic2 className="w-3.5 h-3.5" />
                  <span>
                    Singer Rotation (
                    {roomState.songQueue.filter((s) => s.status === 'pending' || s.status === 'calling_singer').length})
                  </span>
                </button>
              )}
              {workflowMode !== 'karaoke' && (
                <button
                  type="button"
                  onClick={() => setCrateTab('queue')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    crateTab === 'queue' ? 'sd-brand-cyan-solid' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  <span>DJ Crate ({playlist.length.toLocaleString()})</span>
                </button>
              )}
              {includeGameShows && gameShowsSlot && (
                <button
                  type="button"
                  onClick={() => setCrateTab('games')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    crateTab === 'games' ? 'sd-brand-gold-solid' : 'text-amber-300/90 hover:text-amber-200'
                  }`}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>Game Shows &amp; Points</span>
                </button>
              )}
              {mediaLibrarySlot && (
                <button
                  type="button"
                  onClick={() => setCrateTab('library')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    crateTab === 'library' ? 'sd-brand-active' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Media Library</span>
                </button>
              )}
              {workflowMode !== 'karaoke' && (
                <button
                  type="button"
                  onClick={() => setCrateTab('stems_vault')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    crateTab === 'stems_vault' ? 'sd-brand-active' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Saved Stems ({stemCatalogEntries.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCrateTab('url_import')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  crateTab === 'url_import' ? 'sd-brand-gold-solid' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Import URL</span>
              </button>
              <button
                type="button"
                onClick={() => setCrateTab('search')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  crateTab === 'search' ? 'sd-brand-active' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>YouTube Search</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sd-brand-cyan-solid px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>Add Files</span>
              </button>
              <button
                type="button"
                disabled={isRestoringFolder}
                onClick={handleMountPersistentFolder}
                className="sd-brand-btn px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                title={
                  isPersistentFolderSupported()
                    ? 'Mount a local music folder with persistent 1-click reconnect across page refreshes (Chrome/Edge)'
                    : 'Load all audio files from a local folder'
                }
              >
                {isRestoringFolder ? (
                  <Loader2 className="w-3 h-3 animate-spin text-cyan-300" />
                ) : (
                  <FolderOpen className="w-3 h-3 text-amber-300" />
                )}
                <span>{mountedFolderName ? `Mounted: ${mountedFolderName.slice(0, 12)}` : 'Mount Folder'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDockExpanded((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  dockExpanded ? 'sd-brand-gold' : 'sd-brand-btn'
                }`}
                title={dockExpanded ? 'Restore split Dual-Deck + Bottom Dock view' : 'Expand Bottom Dock full-height while keeping live deck transport bar above'}
              >
                {dockExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                <span className="hidden sm:inline">{dockExpanded ? 'Split View' : 'Expand'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 1-Click Persistent Local Folder Reconnect Banner (appears after F5 refresh until reconnected) */}
        {workflowMode !== 'recording' && savedFolderInfo && !mountedFolderName && (
          <div className="px-3.5 py-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-cyan-200 min-w-0">
              <HardDrive className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="truncate">
                Saved local music folder <strong className="text-white">"{savedFolderInfo.name}"</strong> is ready to reconnect after refresh.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isRestoringFolder}
                onClick={handleReconnectSavedFolder}
                className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isRestoringFolder ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>Reconnect Saved Folder</span>
              </button>
              <button
                type="button"
                onClick={handleForgetSavedFolder}
                className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white text-[11px] cursor-pointer whitespace-nowrap shrink-0"
              >
                Forget
              </button>
            </div>
          </div>
        )}

        {/* Live Folder Scan Progress Banner (keeps 50,000+ track mounts responsive on older PCs) */}
        {folderScanProgress && (
          <div className="px-3.5 py-2.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-cyan-100">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
              <span className="truncate">
                Scanning <strong className="text-white">{folderScanProgress.currentFolder}</strong> —{' '}
                <strong className="text-cyan-300 tabular-nums">
                  {folderScanProgress.scannedFiles.toLocaleString()}
                </strong>{' '}
                tracks found ({folderScanProgress.foldersScanned.toLocaleString()} folders)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                folderScanCancelRef.current.cancelled = true;
              }}
              className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/30 text-cyan-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Stop &amp; Keep Found
            </button>
          </div>
        )}

        {/* Feedback Banner */}
        {importFeedback && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              importFeedback.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : importFeedback.type === 'error'
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                  : 'bg-cyan-950/50 border-cyan-500/40 text-cyan-200'
            }`}
          >
            <span>{importFeedback.text}</span>
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              className="underline text-neutral-300 hover:text-white cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: URL / PLAYLIST IMPORTER */}
        {workflowMode !== 'recording' && crateTab === 'url_import' && (
          <form onSubmit={handleImportStreamingUrl} className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste YouTube, YouTube Music, Spotify, Amazon Music, Apple Music, or SoundCloud single/playlist URL..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isImportingUrl || !urlInput.trim()}
                className="sd-brand-gold-solid px-4 py-1.5 rounded-lg disabled:opacity-50 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isImportingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Load into DJ Crate</span>
              </button>
            </div>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              <strong className="text-neutral-200">Full Web Audio &amp; Crossfader Mixing:</strong> Local audio/video files and YouTube / YouTube Music links support programmatic MIDI faders, crossfading, and exact-timestamp Emergency Auto-Fade.{' '}
              <strong className="text-neutral-200">Spotify, Amazon Music &amp; Apple Music:</strong> Play through their official embedded web players using your active browser subscription (browser DRM restricts raw audio crossfading; click <em>Match YouTube</em> on any track for full mixer control).
            </p>
          </form>
        )}

        {/* TAB 2: YOUTUBE MUSIC SEARCH */}
        {workflowMode !== 'recording' && crateTab === 'search' && (
          <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
            <form onSubmit={handleMusicSearch} className="shrink-0 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any song, artist, remix, or dance floor hit on YouTube Music..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                className="sd-brand-active px-4 py-1.5 rounded-lg disabled:opacity-50 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                <span>Search</span>
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-1.5 overflow-y-auto pr-1 content-start">
                {searchResults.map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded-lg bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          className="w-8 h-8 rounded object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded bg-neutral-900 flex items-center justify-center shrink-0">
                          <Music className="w-3.5 h-3.5 text-neutral-500" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.title}</div>
                        <div className="text-[10px] text-neutral-400 truncate">{item.artist}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item, 'A')}
                        className="sd-brand-cyan px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        Deck A
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item, 'B')}
                        className="sd-brand-gold px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        Deck B
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item)}
                        className="sd-brand-btn px-2 py-1 rounded text-[10px] font-bold cursor-pointer"
                      >
                        + Crate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: SAVED STEMS VAULT (Searchable On-Device Catalog Linked to Original Tracks) */}
        {workflowMode !== 'recording' && crateTab === 'stems_vault' && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            <StemVaultPanel
              entries={stemCatalogEntries}
              loadingEntryKey={loadingVaultKey}
              autoSaveAiSplits={autoSaveAiSplits}
              onToggleAutoSave={setAutoSaveAiSplits}
              onLoadStemPackToDeck={handleLoadStemPackToDeck}
              onUpdateEntryMetadata={handleUpdateStemVaultMetadata}
              onDeleteEntry={handleDeleteStemVaultEntry}
              deckAActiveCacheKey={deckATrack ? buildTrackStemKey(deckATrack) : null}
              deckBActiveCacheKey={deckBTrack ? buildTrackStemKey(deckBTrack) : null}
            />
          </div>
        )}

        {/* TAB 3: DJ PLAYLIST QUEUE / CRATE LIST (Paginated & Instant-Searchable for 50,000+ Tracks) */}
        {workflowMode !== 'recording' && crateTab === 'queue' && (
          <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
            {/* Search & Filter Toolbar */}
            {playlist.length > 0 && (
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={crateSearchQuery}
                    onChange={(e) => setCrateSearchQuery(e.target.value)}
                    placeholder={`Search ${playlist.length.toLocaleString()} crate tracks by title, artist, filename, or folder...`}
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 focus:border-cyan-500 text-xs text-white placeholder-neutral-500 focus:outline-none"
                  />
                  {crateSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCrateSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setCrateSourceFilter('all')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition whitespace-nowrap ${
                      crateSourceFilter === 'all' ? 'bg-cyan-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    All ({playlist.length.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrateSourceFilter('local')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition whitespace-nowrap ${
                      crateSourceFilter === 'local' ? 'bg-cyan-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Local ({localCrateCount.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrateSourceFilter('streaming')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition whitespace-nowrap ${
                      crateSourceFilter === 'streaming' ? 'bg-cyan-600 text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Online ({(playlist.length - localCrateCount).toLocaleString()})
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
              {playlist.length === 0 ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  Your DJ crate is empty. Add local audio files, paste a Spotify / Amazon / YouTube playlist URL, or search YouTube Music.
                </div>
              ) : paginatedCrateTracks.length === 0 ? (
                <div className="py-6 text-center text-xs text-neutral-500">
                  No tracks matched &ldquo;{crateSearchQuery}&rdquo;. Try another artist, title, or folder name.
                </div>
              ) : (
                paginatedCrateTracks.map((track, pageIdx) => {
                  const absoluteIdx = crateStartIndex + pageIdx;
                  const isOnA = deckATrack?.id === track.id;
                  const isOnB = deckBTrack?.id === track.id;
                  const isBookmarked = cueBookmark?.trackId === track.id;
                  const needsMatch = track.source !== 'youtube' && track.source !== 'local_file';

                  return (
                    <div
                      key={track.id}
                      className={`px-2.5 py-1.5 rounded-lg border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition ${
                        isBookmarked
                          ? 'bg-amber-950/20 border-amber-500/40'
                          : 'bg-neutral-950/80 border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="text-[11px] font-mono text-neutral-500 min-w-[2.5rem] text-right tabular-nums shrink-0">
                          {(absoluteIdx + 1).toLocaleString()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white truncate">{track.title}</span>
                            <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold shrink-0 ${getSourceAccent(track.source)}`}>
                              {getSourceLabel(track.source)}
                            </span>
                            {(() => {
                              const linkedStemPack = stemCatalogByKey.get(buildTrackStemKey(track));
                              return linkedStemPack ? (
                                <button
                                  type="button"
                                  onClick={() => setCrateTab('stems_vault')}
                                  className="px-1.5 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-300 font-mono text-[9px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                                  title={`Saved 5-Stem Pack ${linkedStemPack.id} linked to this track. Click to open Saved Stems Vault.`}
                                >
                                  <Layers className="w-2.5 h-2.5" />
                                  <span>{linkedStemPack.id}</span>
                                </button>
                              ) : null;
                            })()}
                            {isBookmarked && cueBookmark && (
                              <span className="text-[10px] font-mono text-amber-300 shrink-0 tabular-nums">
                                Cue {formatClock(cueBookmark.positionSec)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate">
                            {track.artist}
                            {track.bpm ? ` · ${track.bpm} BPM` : ''}
                            {track.durationSec ? ` · ${formatClock(track.durationSec)}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLaunchVdjForTrack(track, 'manual')}
                          className="sd-brand-btn px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          title="Play Official Release Music Video in VDJ Preview Screen"
                        >
                          <Film className="w-3 h-3 text-cyan-300" />
                          <span>VDJ</span>
                        </button>
                        {needsMatch && (
                          <button
                            type="button"
                            disabled={matchingTrackId === track.id}
                            onClick={() => handleMatchTrackOnYouTube(track)}
                            className="sd-brand-cyan px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            title="Find YouTube Music version for full crossfader & MIDI mixing"
                          >
                            {matchingTrackId === track.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3" />
                            )}
                            <span>Match YT</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (onRequestLibraryTrackLoad) {
                              onRequestLibraryTrackLoad({
                                trackId: track.id,
                                librarySource: 'DJ Crate',
                                defaultAction: 'dj_deck_a',
                                formatLabel: track.source,
                                bpm: track.bpm,
                                djDeckLabel: 'Load to Deck A',
                                onLoadDjDeck: () => loadTrackToDeck('A', track, { autoplay: false, startSec: 0 }),
                                song: {
                                  singerName: '',
                                  songTitle: track.title,
                                  artist: track.artist,
                                  genre: track.genre || 'DJ Mix',
                                  era: 'DJ Crate',
                                  keyShift: 0,
                                  streamUrl: track.streamUrl,
                                  youtubeId: track.youtubeId,
                                  thumbnailUrl: track.thumbnailUrl,
                                  durationSec: track.durationSec,
                                  source: track.source === 'youtube' ? 'youtube' : 'local',
                                },
                              });
                            } else {
                              loadTrackToDeck('A', track, { autoplay: false, startSec: 0 });
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer whitespace-nowrap shrink-0 ${
                            isOnA ? 'sd-brand-cyan-solid' : 'sd-brand-cyan'
                          }`}
                        >
                          {isOnA ? 'On A' : 'Load A'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onRequestLibraryTrackLoad) {
                              onRequestLibraryTrackLoad({
                                trackId: track.id,
                                librarySource: 'DJ Crate',
                                defaultAction: 'dj_deck_b',
                                formatLabel: track.source,
                                bpm: track.bpm,
                                djDeckLabel: 'Load to Deck B',
                                onLoadDjDeck: () => loadTrackToDeck('B', track, { autoplay: false, startSec: 0 }),
                                song: {
                                  singerName: '',
                                  songTitle: track.title,
                                  artist: track.artist,
                                  genre: track.genre || 'DJ Mix',
                                  era: 'DJ Crate',
                                  keyShift: 0,
                                  streamUrl: track.streamUrl,
                                  youtubeId: track.youtubeId,
                                  thumbnailUrl: track.thumbnailUrl,
                                  durationSec: track.durationSec,
                                  source: track.source === 'youtube' ? 'youtube' : 'local',
                                },
                              });
                            } else {
                              loadTrackToDeck('B', track, { autoplay: false, startSec: 0 });
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer whitespace-nowrap shrink-0 ${
                            isOnB ? 'sd-brand-gold-solid' : 'sd-brand-gold'
                          }`}
                        >
                          {isOnB ? 'On B' : 'Load B'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlaylist((prev) => prev.filter((p) => p.id !== track.id))}
                          className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/70 text-neutral-500 hover:text-rose-300 cursor-pointer"
                          title="Remove from DJ Crate"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pagination Footer (always lightweight even with 50,000+ tracks) */}
            {filteredCrateTracks.length > CRATE_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80 text-[11px] text-neutral-400">
                <span className="font-mono tabular-nums">
                  Showing {(crateStartIndex + 1).toLocaleString()}–
                  {Math.min(crateStartIndex + CRATE_PAGE_SIZE, filteredCrateTracks.length).toLocaleString()} of{' '}
                  <strong className="text-white">{filteredCrateTracks.length.toLocaleString()}</strong> tracks
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCratePage <= 1}
                    onClick={() => setCratePage(1)}
                    className="px-2 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 disabled:opacity-35 cursor-pointer"
                  >
                    First
                  </button>
                  <button
                    type="button"
                    disabled={safeCratePage <= 1}
                    onClick={() => setCratePage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 flex items-center gap-0.5 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 font-mono text-neutral-200 tabular-nums">
                    Page {safeCratePage.toLocaleString()} / {totalCratePages.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    disabled={safeCratePage >= totalCratePages}
                    onClick={() => setCratePage((p) => Math.min(totalCratePages, p + 1))}
                    className="px-2 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 flex items-center gap-0.5 disabled:opacity-35 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safeCratePage >= totalCratePages}
                    onClick={() => setCratePage(totalCratePages)}
                    className="px-2 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 disabled:opacity-35 cursor-pointer"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        {/* TAB: KARAOKE SINGER ROTATION (Karaoke & Both modes only) */}
        {crateTab === 'rotation' && (workflowMode === 'karaoke' || workflowMode === 'both') && (
          <DualDeckSingerRotationPanel
            roomState={roomState}
            workflowMode={workflowMode}
            deckASongId={deckAKaraokeSong?.id || null}
            deckBSongId={deckBKaraokeSong?.id || null}
            loadingSongId={loadingKaraokeSongId}
            onLoadSongToDeck={handleLoadKaraokeSongToDeck}
            onFinishSongOnDeck={(deck) => {
              if (workflowMode === 'both' && deck === 'A') {
                handleFadeKaraokeToMusicB(true);
              } else {
                const finished = deck === 'A' ? deckAKaraokeSongRef.current : deckBKaraokeSongRef.current;
                if (finished && onUpdateSongStatus) {
                  onUpdateSongStatus(finished.id, 'completed');
                }
                if (deck === 'A') setDeckAKaraokeSong(null);
                else setDeckBKaraokeSong(null);
                stopDeck(deck);
                if (onUpdateVdjStage) {
                  onUpdateVdjStage({ active: false, isPlaying: false, updatedAt: Date.now() });
                }
              }
            }}
            onSubmitSong={onSubmitSong}
            onReorderQueue={onReorderQueue}
            onRemoveSong={onRemoveSong}
            onSearchYouTubeKaraoke={(query) => {
              setSearchQuery(query);
              setCrateTab('search');
            }}
          />
        )}

        {/* TAB: FULL MEDIA LIBRARY (Live Show modes only) */}
        {mediaLibrarySlot && (
          <div
            className={
              workflowMode !== 'recording' && crateTab === 'library'
                ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
                : 'hidden'
            }
          >
            {mediaLibrarySlot}
          </div>
        )}

        {/* INTEGRATED RECORDING STUDIO & MINI-DAW (Shown ONLY in Recording Studio mode — hidden during live DJ/Karaoke shows) */}
        {sundayStudioSlot && (
          <div className={workflowMode === 'recording' ? 'flex-1 min-h-0 overflow-hidden' : 'hidden'}>
            {sundayStudioSlot}
          </div>
        )}

        {/* TAB: GAME SHOWS (Live Show modes only when Include Game Shows is checked) */}
        {includeGameShows && gameShowsSlot && (
          <div
            className={
              workflowMode !== 'recording' && crateTab === 'games'
                ? 'flex-1 min-h-0 overflow-y-auto pr-0.5'
                : 'hidden'
            }
          >
            {gameShowsSlot}
          </div>
        )}
      </div>

      {/* Hardware MIDI Controller Modal (Mounted directly inside DJ Studio so it displays above DJ decks) */}
      <MidiControllerModal
        isOpen={isMidiModalOpen}
        onClose={() => {
          setIsMidiModalOpen(false);
          setMidiDevices(midiControllerEngine.getConnectedDevices());
        }}
        onExecuteMidiAction={handleDjMidiAction}
      />
    </div>
  );
};
