/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import {
  DjAudioSource,
  DjDeckTrack,
  DjEmergencyCueBookmark,
  LiveStreamMasterMode,
  MidiControlAction,
  RoomState,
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
  SavedFolderInfo,
} from '../utils/localFolderStorage';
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
  WebAudioStemMatrix,
  applyStemPreset,
  createDefaultDeckStems,
  createWebAudioStemMatrix,
  isFullMixUnity,
} from '../utils/stemSeparationEngine';
import { DeckStemMixer } from './DeckStemMixer';
import { Layers } from 'lucide-react';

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
  lowFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  highFilter: BiquadFilterNode;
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
}) => {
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

  // Crate / Import / Search UI state
  const [crateTab, setCrateTab] = useState<'queue' | 'url_import' | 'search'>('queue');
  const [urlInput, setUrlInput] = useState('');
  const [isImportingUrl, setIsImportingUrl] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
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
  const [showBoothGuide, setShowBoothGuide] = useState(false);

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

  // Apply real gains + Universal Gain Staging to HTML5 Web Audio nodes & YouTube Players
  const applyLiveAudioGains = useCallback(() => {
    const { gainA, gainB } = computeEffectiveGains();
    const s = stateRef.current;
    const prefs = s.normPrefs;
    const trims = s.trackTrims;
    const limiterOn = prefs.enabled && prefs.limiterEnabled;

    // Deck A Local / Web Audio
    if (webAudioARef.current) {
      const nodes = webAudioARef.current;
      const now = nodes.ctx.currentTime;
      const staticTrimDb = computeDeckStaticTrimDb(s.deckATrack, prefs, trims);
      const totalTrimDb = prefs.enabled
        ? Math.max(-12, Math.min(12, staticTrimDb + nodes.smoothedRmsGainDb))
        : 0;
      nodes.inputTrimGain.gain.setTargetAtTime(prefs.enabled ? dbToLinearGain(totalTrimDb) : 1.0, now, 0.04);
      nodes.limiter.threshold.setValueAtTime(limiterOn ? -2.0 : 0, now);
      nodes.limiter.ratio.setValueAtTime(limiterOn ? 12 : 1, now);
      nodes.gainNode.gain.setTargetAtTime(gainA, now, 0.02);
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
      audioARef.current.volume = Math.max(0, Math.min(1, stagedA.effectiveOutputPercent / 100));
    }

    // Deck B Local / Web Audio
    if (webAudioBRef.current) {
      const nodes = webAudioBRef.current;
      const now = nodes.ctx.currentTime;
      const staticTrimDb = computeDeckStaticTrimDb(s.deckBTrack, prefs, trims);
      const totalTrimDb = prefs.enabled
        ? Math.max(-12, Math.min(12, staticTrimDb + nodes.smoothedRmsGainDb))
        : 0;
      nodes.inputTrimGain.gain.setTargetAtTime(prefs.enabled ? dbToLinearGain(totalTrimDb) : 1.0, now, 0.04);
      nodes.limiter.threshold.setValueAtTime(limiterOn ? -2.0 : 0, now);
      nodes.limiter.ratio.setValueAtTime(limiterOn ? 12 : 1, now);
      nodes.gainNode.gain.setTargetAtTime(gainB, now, 0.02);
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
      audioBRef.current.volume = Math.max(0, Math.min(1, stagedB.effectiveOutputPercent / 100));
    }

    // Deck A YouTube
    if (ytPlayerARef.current && ytReadyARef.current) {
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
        ytPlayerARef.current.setVolume(stagedYtA.effectiveOutputPercent);
      } catch {}
    }

    // Deck B YouTube
    if (ytPlayerBRef.current && ytReadyBRef.current) {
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
        ytPlayerBRef.current.setVolume(stagedYtB.effectiveOutputPercent);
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
      if (nodesRef.current.ctx.state === 'suspended') {
        nodesRef.current.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioEl);

      const inputTrimGain = ctx.createGain();
      inputTrimGain.gain.value = 1.0;

      const stemMatrix = createWebAudioStemMatrix(ctx);
      stemMatrix.applyState(deck === 'A' ? deckAStems : deckBStems);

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

      source.connect(inputTrimGain);
      inputTrimGain.connect(stemMatrix.input);
      stemMatrix.output.connect(lowFilter);
      lowFilter.connect(midFilter);
      midFilter.connect(highFilter);
      highFilter.connect(analyser);
      analyser.connect(limiter);
      limiter.connect(gainNode);
      gainNode.connect(ctx.destination);

      nodesRef.current = {
        ctx,
        source,
        inputTrimGain,
        stemMatrix,
        lowFilter,
        midFilter,
        highFilter,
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
  }, [deckAEq, deckBEq, deckAStems, deckBStems, applyLiveAudioGains]);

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

  // Apply real-time 5-Stem Separation Matrix updates for Deck A & Deck B
  useEffect(() => {
    if (webAudioARef.current) {
      webAudioARef.current.stemMatrix.applyState(deckAStems);
    }
  }, [deckAStems]);

  useEffect(() => {
    if (webAudioBRef.current) {
      webAudioBRef.current.stemMatrix.applyState(deckBStems);
    }
  }, [deckBStems]);

  // Apply pitch/playbackRate changes to HTML5 audio elements
  useEffect(() => {
    if (audioARef.current) audioARef.current.playbackRate = deckAPitch;
  }, [deckAPitch]);

  useEffect(() => {
    if (audioBRef.current) audioBRef.current.playbackRate = deckBPitch;
  }, [deckBPitch]);

  // Save current cue bookmark helper
  const recordCueBookmark = useCallback((deck: 'A' | 'B', track: DjDeckTrack, posSec: number) => {
    const list = stateRef.current.playlist;
    const idx = Math.max(0, list.findIndex((t) => t.id === track.id));
    setCueBookmark({
      trackId: track.id,
      playlistIndex: idx,
      positionSec: Math.max(0, Math.floor(posSec)),
      deck,
      title: track.title,
      artist: track.artist,
      updatedAt: Date.now(),
    });
  }, []);

  // Load track onto Deck A or B (stops opposite media engine on that deck cleanly)
  const loadTrackToDeck = useCallback(
    (deck: 'A' | 'B', track: DjDeckTrack, options?: { autoplay?: boolean; startSec?: number }) => {
      const autoplay = Boolean(options?.autoplay);
      const startSec = Math.max(0, Math.floor(options?.startSec ?? 0));

      const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
      const ytPlayer = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
      const ytReady = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
      const pendingRef = deck === 'A' ? pendingStartARef : pendingStartBRef;
      const setTrack = deck === 'A' ? setDeckATrack : setDeckBTrack;
      const setPlaying = deck === 'A' ? setDeckAPlaying : setDeckBPlaying;
      const setTime = deck === 'A' ? setDeckATime : setDeckBTime;
      const setDuration = deck === 'A' ? setDeckADuration : setDeckBDuration;

      // Stop local audio if switching away from local file
      if (audioEl && track.source !== 'local_file') {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      }
      // Pause YT if switching away from YouTube
      if (ytPlayer && ytReady && track.source !== 'youtube') {
        try {
          ytPlayer.pauseVideo();
        } catch {}
      }

      setTrack(track);
      setTime(startSec);
      setDuration(track.durationSec || 210);
      setPlaying(autoplay && isProgrammaticallyMixable(track));

      if (track.source === 'local_file' && track.localObjectUrl && audioEl) {
        audioEl.src = track.localObjectUrl;
        audioEl.currentTime = startSec;
        audioEl.playbackRate = deck === 'A' ? deckAPitch : deckBPitch;
        if (autoplay) {
          ensureWebAudioGraph(deck);
          applyLiveAudioGains();
          audioEl.play().catch(() => setPlaying(false));
        }
      } else if (track.source === 'youtube' && track.youtubeId) {
        pendingRef.current = { autoplay, startSec };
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
          } catch {}
        }
      }

      recordCueBookmark(deck, track, startSec);
    },
    [applyLiveAudioGains, deckAPitch, deckBPitch, ensureWebAudioGraph, recordCueBookmark]
  );

  // Auto-advance helper when a deck finishes a track
  const handleDeckTrackEnded = useCallback(
    (deck: 'A' | 'B') => {
      const s = stateRef.current;
      if (deck === 'A') setDeckAPlaying(false);
      else setDeckBPlaying(false);

      if (!s.autoAdvanceQueue || s.playlist.length === 0) return;
      const finishedTrack = deck === 'A' ? s.deckATrack : s.deckBTrack;
      const currentIdx = finishedTrack ? s.playlist.findIndex((t) => t.id === finishedTrack.id) : -1;
      // Find next programmatically playable track
      for (let offset = 1; offset <= s.playlist.length; offset += 1) {
        const candidate = s.playlist[(currentIdx + offset) % s.playlist.length];
        if (candidate && isProgrammaticallyMixable(candidate)) {
          loadTrackToDeck(deck, candidate, { autoplay: true, startSec: 0 });
          return;
        }
      }
    },
    [loadTrackToDeck]
  );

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
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                setDeckAPlaying(true);
                applyLiveAudioGains();
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckADuration(Math.floor(dur));
              } else if (ev.data === YTState.PAUSED) {
                setDeckAPlaying(false);
              } else if (ev.data === YTState.ENDED) {
                handleDeckTrackEnded('A');
              }
            },
          },
        }) as unknown as YTPlayerMinimal;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [deckATrack?.id, deckATrack?.source, deckATrack?.youtubeId, applyLiveAudioGains, handleDeckTrackEnded]);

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
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                setDeckBPlaying(true);
                applyLiveAudioGains();
                const dur = ev.target.getDuration();
                if (Number.isFinite(dur) && dur > 0) setDeckBDuration(Math.floor(dur));
              } else if (ev.data === YTState.PAUSED) {
                setDeckBPlaying(false);
              } else if (ev.data === YTState.ENDED) {
                handleDeckTrackEnded('B');
              }
            },
          },
        }) as unknown as YTPlayerMinimal;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [deckBTrack?.id, deckBTrack?.source, deckBTrack?.youtubeId, applyLiveAudioGains, handleDeckTrackEnded]);

  // Cleanup on true unmount only
  useEffect(() => {
    return () => {
      if (activeFadeIntervalRef.current) window.clearInterval(activeFadeIntervalRef.current);
      if (autoCrossfadeIntervalRef.current) window.clearInterval(autoCrossfadeIntervalRef.current);
      try {
        ytPlayerARef.current?.destroy();
      } catch {}
      try {
        ytPlayerBRef.current?.destroy();
      } catch {}
      try {
        vdjPlayerRef.current?.destroy();
      } catch {}
    };
  }, []);

  // Poll playhead clocks & continuously update DJ Cue Bookmark while playing
  useEffect(() => {
    const interval = window.setInterval(() => {
      const s = stateRef.current;

      if (s.deckATrack?.source === 'youtube' && ytPlayerARef.current && ytReadyARef.current) {
        try {
          const t = ytPlayerARef.current.getCurrentTime();
          const d = ytPlayerARef.current.getDuration();
          if (Number.isFinite(t) && t >= 0) {
            setDeckATime(Math.floor(t));
            if (s.deckAPlaying) recordCueBookmark('A', s.deckATrack, t);
          }
          if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
        } catch {}
      } else if (s.deckATrack?.source === 'local_file' && audioARef.current) {
        const t = audioARef.current.currentTime;
        const d = audioARef.current.duration;
        if (Number.isFinite(t)) {
          setDeckATime(Math.floor(t));
          if (s.deckAPlaying) recordCueBookmark('A', s.deckATrack, t);
        }
        if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
      }

      if (s.deckBTrack?.source === 'youtube' && ytPlayerBRef.current && ytReadyBRef.current) {
        try {
          const t = ytPlayerBRef.current.getCurrentTime();
          const d = ytPlayerBRef.current.getDuration();
          if (Number.isFinite(t) && t >= 0) {
            setDeckBTime(Math.floor(t));
            if (s.deckBPlaying) recordCueBookmark('B', s.deckBTrack, t);
          }
          if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
        } catch {}
      } else if (s.deckBTrack?.source === 'local_file' && audioBRef.current) {
        const t = audioBRef.current.currentTime;
        const d = audioBRef.current.duration;
        if (Number.isFinite(t)) {
          setDeckBTime(Math.floor(t));
          if (s.deckBPlaying) recordCueBookmark('B', s.deckBTrack, t);
        }
        if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [recordCueBookmark]);

  // Transport controls per deck
  const toggleDeckPlayPause = useCallback(
    (deck: 'A' | 'B') => {
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      const isPlaying = deck === 'A' ? s.deckAPlaying : s.deckBPlaying;
      const setPlaying = deck === 'A' ? setDeckAPlaying : setDeckBPlaying;

      if (!track) return;
      if (track.source === 'local_file') {
        const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
        if (!audioEl || !track.localObjectUrl) {
          setFadeBanner({
            type: 'warn',
            text: `Re-select "${track.localFileName || track.title}" via Load Local Files to play after a browser refresh.`,
          });
          return;
        }
        if (isPlaying) {
          audioEl.pause();
          setPlaying(false);
          recordCueBookmark(deck, track, audioEl.currentTime);
        } else {
          if (audioEl.src !== track.localObjectUrl) {
            audioEl.src = track.localObjectUrl;
          }
          ensureWebAudioGraph(deck);
          applyLiveAudioGains();
          audioEl.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        }
        return;
      }

      if (track.source === 'youtube' && track.youtubeId) {
        const yt = deck === 'A' ? ytPlayerARef.current : ytPlayerBRef.current;
        const ready = deck === 'A' ? ytReadyARef.current : ytReadyBRef.current;
        if (!yt || !ready) return;
        try {
          if (isPlaying) {
            const cur = yt.getCurrentTime();
            yt.pauseVideo();
            setPlaying(false);
            recordCueBookmark(deck, track, cur);
          } else {
            applyLiveAudioGains();
            yt.playVideo();
            setPlaying(true);
          }
        } catch {}
      }
    },
    [applyLiveAudioGains, ensureWebAudioGraph, recordCueBookmark]
  );

  const seekDeck = useCallback(
    (deck: 'A' | 'B', sec: number) => {
      const target = Math.max(0, Math.floor(sec));
      const s = stateRef.current;
      const track = deck === 'A' ? s.deckATrack : s.deckBTrack;
      if (!track) return;
      if (deck === 'A') setDeckATime(target);
      else setDeckBTime(target);

      if (track.source === 'local_file') {
        const audioEl = deck === 'A' ? audioARef.current : audioBRef.current;
        if (audioEl) audioEl.currentTime = target;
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
    },
    [recordCueBookmark]
  );

  const triggerDeckCue = useCallback(
    (deck: 'A' | 'B') => {
      const cue = deck === 'A' ? stateRef.current.deckACueSec : stateRef.current.deckBCueSec;
      seekDeck(deck, cue);
    },
    [seekDeck]
  );

  const setDeckCueHere = useCallback((deck: 'A' | 'B') => {
    if (deck === 'A') setDeckACueSec(stateRef.current.deckATime);
    else setDeckBCueSec(stateRef.current.deckBTime);
  }, []);

  const stopDeck = useCallback(
    (deck: 'A' | 'B') => {
      const track = deck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      if (deck === 'A') {
        setDeckAPlaying(false);
        setDeckATime(0);
        if (audioARef.current) {
          audioARef.current.pause();
          audioARef.current.currentTime = 0;
        }
        if (ytPlayerARef.current && ytReadyARef.current) {
          try {
            ytPlayerARef.current.pauseVideo();
            ytPlayerARef.current.seekTo(0, true);
          } catch {}
        }
      } else {
        setDeckBPlaying(false);
        setDeckBTime(0);
        if (audioBRef.current) {
          audioBRef.current.pause();
          audioBRef.current.currentTime = 0;
        }
        if (ytPlayerBRef.current && ytReadyBRef.current) {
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
      const next = startVal + (target - startVal) * p;
      setCrossfader(Number(next.toFixed(3)));
      if (p >= 1 && autoCrossfadeIntervalRef.current) {
        window.clearInterval(autoCrossfadeIntervalRef.current);
        autoCrossfadeIntervalRef.current = null;
      }
    }, stepMs);
  }, []);

  // =========================================================================
  // EMERGENCY KARAOKE -> DJ AUTO-FADE IN (RESUME EXACT SAVED CUE POSITION)
  // =========================================================================
  useEffect(() => {
    const handleEmergencyDjFadeIn = (ev: Event) => {
      const custom = ev as CustomEvent<{ durationMs?: number }>;
      const s = stateRef.current;
      const durationMs = Math.max(500, Math.min(10000, Number(custom.detail?.durationMs) || s.fadeDurationMs || 3500));

      if (activeFadeIntervalRef.current) {
        window.clearInterval(activeFadeIntervalRef.current);
        activeFadeIntervalRef.current = null;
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

      if (!targetTrack || !isProgrammaticallyMixable(targetTrack)) {
        // Fallback to active deck track if mixable, or first mixable track in playlist
        const candidates = [s.deckATrack, s.deckBTrack, ...s.playlist];
        targetTrack = candidates.find((t) => isProgrammaticallyMixable(t || null)) || null;
        resumeSec = 0;
        targetDeck = 'A';
      }

      if (!targetTrack) {
        setFadeBanner({
          type: 'warn',
          text: 'Emergency switch complete, but no playable Local or YouTube DJ track is loaded. Add a file or YouTube playlist below.',
        });
        return;
      }

      // 2. Focus crossfader onto target deck & start fade multiplier at 0
      setIsAutoFading(true);
      setCrossfader(targetDeck === 'A' ? 0 : 1);
      if (targetDeck === 'A') {
        fadeMultiplierARef.current = 0;
      } else {
        fadeMultiplierBRef.current = 0;
      }

      // 3. Load/seek track to saved cue position and start playing silently at 0%
      const loadedOnTarget = targetDeck === 'A' ? s.deckATrack : s.deckBTrack;
      if (loadedOnTarget?.id === targetTrack.id) {
        seekDeck(targetDeck, resumeSec);
        // Start playback if not already playing
        const currentlyPlaying = targetDeck === 'A' ? s.deckAPlaying : s.deckBPlaying;
        if (!currentlyPlaying) {
          toggleDeckPlayPause(targetDeck);
        }
      } else {
        loadTrackToDeck(targetDeck, targetTrack, { autoplay: true, startSec: resumeSec });
      }
      applyLiveAudioGains();

      setFadeBanner({
        type: 'success',
        text: `Emergency Fade-In: Resuming "${targetTrack.title}" on Deck ${targetDeck} from ${formatClock(resumeSec)} (${(durationMs / 1000).toFixed(1)}s fade)`,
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

    window.addEventListener('crowdpilot:dj-emergency-fade-in', handleEmergencyDjFadeIn);
    return () => window.removeEventListener('crowdpilot:dj-emergency-fade-in', handleEmergencyDjFadeIn);
  }, [applyLiveAudioGains, loadTrackToDeck, seekDeck, toggleDeckPlayPause]);

  // =========================================================================
  // FADE BACK TO KARAOKE (FADE OUT DJ DECK, BOOKMARK EXACT CUE, RESUME STAGE)
  // =========================================================================
  const handleFadeBackToKaraoke = useCallback(() => {
    const s = stateRef.current;
    const durationMs = s.fadeDurationMs || 3500;
    if (activeFadeIntervalRef.current) {
      window.clearInterval(activeFadeIntervalRef.current);
      activeFadeIntervalRef.current = null;
    }

    // Bookmark the currently active DJ deck's exact playback timestamp before fading out
    const activeDeck: 'A' | 'B' | null = s.deckAPlaying ? 'A' : s.deckBPlaying ? 'B' : null;
    if (activeDeck === 'A' && s.deckATrack) {
      const exactPos =
        s.deckATrack.source === 'local_file' && audioARef.current
          ? audioARef.current.currentTime
          : s.deckATrack.source === 'youtube' && ytPlayerARef.current && ytReadyARef.current
            ? ytPlayerARef.current.getCurrentTime()
            : s.deckATime;
      recordCueBookmark('A', s.deckATrack, exactPos);
    } else if (activeDeck === 'B' && s.deckBTrack) {
      const exactPos =
        s.deckBTrack.source === 'local_file' && audioBRef.current
          ? audioBRef.current.currentTime
          : s.deckBTrack.source === 'youtube' && ytPlayerBRef.current && ytReadyBRef.current
            ? ytPlayerBRef.current.getCurrentTime()
            : s.deckBTime;
      recordCueBookmark('B', s.deckBTrack, exactPos);
    }

    setIsAutoFading(true);
    // Switch workspace back to Venue Karaoke & kick off Karaoke fade-in simultaneously
    onSwitchMode('venue');
    window.dispatchEvent(new CustomEvent('crowdpilot:karaoke-fade-in', { detail: { durationMs } }));

    // Smoothly fade out active DJ decks over durationMs, then pause and restore fade multipliers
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
        // Pause both DJ decks cleanly at their exact position
        if (stateRef.current.deckAPlaying) toggleDeckPlayPause('A');
        if (stateRef.current.deckBPlaying) toggleDeckPlayPause('B');
        fadeMultiplierARef.current = 1;
        fadeMultiplierBRef.current = 1;
        applyLiveAudioGains();
        setIsAutoFading(false);
      }
    }, stepMs);
  }, [applyLiveAudioGains, onSwitchMode, recordCueBookmark, toggleDeckPlayPause]);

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
          if (value > 0) { soundEngine.play('airhorn'); onTriggerSound('airhorn'); }
          break;
        case 'pad_2_scratch':
          if (value > 0) { soundEngine.play('scratch'); onTriggerSound('scratch'); }
          break;
        case 'pad_3_cheer':
          if (value > 0) { soundEngine.play('cheer'); onTriggerSound('cheer'); }
          break;
        case 'pad_4_buzzer':
          if (value > 0) { soundEngine.play('buzzer'); onTriggerSound('buzzer'); }
          break;
        case 'pad_5_ding':
          if (value > 0) { soundEngine.play('ding'); onTriggerSound('ding'); }
          break;
        case 'pad_6_drumroll':
          if (value > 0) { soundEngine.play('drumroll'); onTriggerSound('drumroll'); }
          break;
        case 'pad_7_fanfare':
          if (value > 0) { soundEngine.play('fanfare'); onTriggerSound('fanfare'); }
          break;
        case 'pad_8_clock':
          if (value > 0) { soundEngine.play('clock'); onTriggerSound('clock'); }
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
  // LOCAL FILE & PERSISTENT FOLDER LIBRARY IMPORTER (File System Access + IDB)
  // =========================================================================
  const mergeLocalFilesIntoCrate = useCallback(
    (accepted: File[], sourceLabel?: string, targetDeck?: 'A' | 'B') => {
      if (accepted.length === 0) return;
      const byFileName = new Map<string, string>();
      const newTracks: DjDeckTrack[] = [];

      accepted.forEach((file, idx) => {
        const blobUrl = URL.createObjectURL(file);
        byFileName.set(file.name.toLowerCase(), blobUrl);
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const parts = cleanName.split(' - ');
        const artist = parts.length >= 2 ? parts[0].trim() : sourceLabel || 'Local Library';
        const title = parts.length >= 2 ? parts.slice(1).join(' - ').trim() : cleanName;
        newTracks.push({
          id: `local_${Date.now().toString(36)}_${idx}`,
          title,
          artist,
          durationSec: 210,
          source: 'local_file',
          localObjectUrl: blobUrl,
          localFileName: file.name,
          isVideo: file.type.startsWith('video/'),
          genre: sourceLabel ? `Folder: ${sourceLabel}` : 'Local Audio',
          addedAt: Date.now() + idx,
        });
      });

      // Re-link any existing persisted local tracks whose blob URL expired on refresh,
      // and append only genuinely new files so the crate stays deduplicated
      setPlaylist((prev) => {
        const existingNames = new Set<string>();
        const relinked = prev.map((t) => {
          if (t.source === 'local_file' && t.localFileName) {
            const key = t.localFileName.toLowerCase();
            existingNames.add(key);
            const freshUrl = byFileName.get(key);
            if (freshUrl) return { ...t, localObjectUrl: freshUrl };
          }
          return t;
        });
        const brandNew = newTracks.filter(
          (t) => !t.localFileName || !existingNames.has(t.localFileName.toLowerCase())
        );
        return [...brandNew, ...relinked];
      });

      // Also re-link Deck A / Deck B if they were holding a local file from before refresh
      setDeckATrack((prev) => {
        if (prev?.source === 'local_file' && prev.localFileName) {
          const fresh = byFileName.get(prev.localFileName.toLowerCase());
          if (fresh) return { ...prev, localObjectUrl: fresh };
        }
        return prev;
      });
      setDeckBTrack((prev) => {
        if (prev?.source === 'local_file' && prev.localFileName) {
          const fresh = byFileName.get(prev.localFileName.toLowerCase());
          if (fresh) return { ...prev, localObjectUrl: fresh };
        }
        return prev;
      });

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

      setImportFeedback({
        type: 'success',
        text: sourceLabel
          ? `Mounted "${sourceLabel}" (${accepted.length} local track${accepted.length > 1 ? 's' : ''}) with 5-Stem Isolation, 3-band EQ & MIDI support.`
          : `Loaded ${accepted.length} local file${accepted.length > 1 ? 's' : ''} with 5-Stem Isolation, 3-band EQ & MIDI support.`,
      });

      if (!stateRef.current.deckAPlaying && !stateRef.current.deckATrack && newTracks[0]) {
        loadTrackToDeck('A', newTracks[0], { autoplay: false, startSec: 0 });
      }
    },
    [loadTrackToDeck]
  );

  const handleCloneDeckForStemRemix = useCallback(
    (sourceDeck: 'A' | 'B') => {
      const sourceTrack = sourceDeck === 'A' ? stateRef.current.deckATrack : stateRef.current.deckBTrack;
      if (!sourceTrack || sourceTrack.source !== 'local_file' || !sourceTrack.localObjectUrl) return;
      const targetDeck: 'A' | 'B' = sourceDeck === 'A' ? 'B' : 'A';
      const startSec = sourceDeck === 'A' ? deckATime : deckBTime;
      loadTrackToDeck(targetDeck, sourceTrack, { autoplay: false, startSec: Math.floor(startSec) });
      if (targetDeck === 'A') setDeckAStems(createDefaultDeckStems());
      else setDeckBStems(createDefaultDeckStems());
      setImportFeedback({
        type: 'success',
        text: `Cloned "${sourceTrack.title}" to Deck ${targetDeck} — use Stem Mashup presets or isolate Vocals on one deck and Beat on the other.`,
      });
    },
    [deckATime, deckBTime, loadTrackToDeck]
  );

  const handleLocalFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) {
      pendingStemUploadDeckRef.current = null;
      return;
    }
    const targetDeck = pendingStemUploadDeckRef.current || undefined;
    pendingStemUploadDeckRef.current = null;
    const accepted = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || f.type.startsWith('video/') || /\.(mp3|wav|flac|m4a|ogg|aac|mp4|webm)$/i.test(f.name)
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
    setIsRestoringFolder(true);
    try {
      const picked = await pickAndPersistMusicFolder();
      if (!picked) return;
      setSavedFolderInfo({ name: picked.folderName, savedAt: Date.now() });
      setMountedFolderName(picked.folderName);
      if (picked.files.length === 0) {
        setImportFeedback({
          type: 'info',
          text: `Folder "${picked.folderName}" mounted, but no MP3/WAV/FLAC/M4A/MP4 audio files were found inside.`,
        });
      } else {
        mergeLocalFilesIntoCrate(
          picked.files.map((item) => item.file),
          picked.folderName
        );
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
    }
  };

  const handleReconnectSavedFolder = async () => {
    setIsRestoringFolder(true);
    try {
      const res = await restoreSavedMusicFolder(true);
      if (res.status === 'restored') {
        setMountedFolderName(res.folderName || savedFolderInfo?.name || 'Local Music Folder');
        mergeLocalFilesIntoCrate(
          res.files.map((item) => item.file),
          res.folderName
        );
      } else if (res.status === 'needs_permission') {
        setImportFeedback({
          type: 'info',
          text: 'Permission prompt was dismissed. Click Reconnect Folder again to restore local playback.',
        });
      }
    } finally {
      setIsRestoringFolder(false);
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
      const silent = await restoreSavedMusicFolder(false);
      if (!cancelled && silent.status === 'restored' && silent.files.length > 0) {
        setMountedFolderName(silent.folderName || info.name);
        mergeLocalFilesIntoCrate(
          silent.files.map((item) => item.file),
          silent.folderName || info.name
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mergeLocalFilesIntoCrate]);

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
    (track: DjDeckTrack | null, deckHint: 'A' | 'B' | 'manual') => {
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
      if (vdjBroadcastRef.current) {
        setVdjBroadcastToStage(false);
        onUpdateVdjStage?.({ active: false, isPlaying: false });
      }
      return;
    }

    // Pick whichever deck is currently playing or dominant on crossfader
    const targetDeck: 'A' | 'B' =
      deckAPlaying && !deckBPlaying
        ? 'A'
        : deckBPlaying && !deckAPlaying
          ? 'B'
          : crossfader <= 0.5
            ? 'A'
            : 'B';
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

  // Auto-sync VDJ preview screen when active deck changes track or play/pause state
  useEffect(() => {
    if (!vdjOpen || !vdjSyncToActiveDeck) return;
    const dominantDeck: 'A' | 'B' =
      deckAPlaying && !deckBPlaying
        ? 'A'
        : deckBPlaying && !deckAPlaying
          ? 'B'
          : crossfader <= 0.5
            ? 'A'
            : 'B';
    const track = dominantDeck === 'A' ? deckATrack : deckBTrack;
    if (track && vdjLastSyncedTrackIdRef.current !== track.id) {
      handleLaunchVdjForTrack(track, dominantDeck);
    }
  }, [vdjOpen, vdjSyncToActiveDeck, deckAPlaying, deckBPlaying, crossfader, deckATrack, deckBTrack, handleLaunchVdjForTrack]);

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
    const accentBorder = isA ? 'border-cyan-500/35' : 'border-fuchsia-500/35';
    const accentText = isA ? 'text-cyan-400' : 'text-fuchsia-400';
    const accentBg = isA ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-fuchsia-600 hover:bg-fuchsia-500';
    const isEmbedOnly = Boolean(track && track.embedUrl && track.source !== 'youtube' && track.source !== 'local_file');
    const isMissingLocalBlob = Boolean(track && track.source === 'local_file' && !track.localObjectUrl);
    const pct = duration > 0 ? Math.min(100, (curTime / duration) * 100) : 0;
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
      <div className={`rounded-2xl bg-neutral-900/90 border ${accentBorder} p-4 flex flex-col gap-3`}>
        {/* Deck Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                isA ? 'bg-cyan-950/60 border-cyan-500/40' : 'bg-fuchsia-950/60 border-fuchsia-500/40'
              }`}
            >
              <Disc3 className={`w-5 h-5 ${accentText} ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-black uppercase tracking-wider ${accentText}`}>Deck {deck}</span>
                {track && (
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getSourceAccent(track.source)}`}>
                    {getSourceLabel(track.source)}
                  </span>
                )}
                {cueBookmark?.deck === deck && cueBookmark?.trackId === track?.id && (
                  <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1">
                    <Bookmark className="w-3 h-3" /> Cue Saved
                  </span>
                )}
              </div>
              <h3 className="text-sm font-bold text-white truncate">
                {track ? track.title : 'Empty Deck — Load from Crate'}
              </h3>
              <p className="text-[11px] text-neutral-400 truncate">
                {track ? track.artist : 'Local file, YouTube, Spotify, Amazon Music, Apple Music'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!track}
              onClick={() => handleLaunchVdjForTrack(track, deck)}
              className="px-2.5 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-500/40 text-violet-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition cursor-pointer disabled:opacity-35 whitespace-nowrap shrink-0"
              title="Play Official Release Music Video on VDJ Preview Screen"
            >
              <Film className="w-3 h-3 text-violet-300" />
              <span>VDJ</span>
            </button>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-sm font-bold text-white">{formatClock(curTime)}</div>
              <div className="text-[10px] text-neutral-500">/ {formatClock(duration)}</div>
            </div>
          </div>
        </div>

        {/* Media Viewport (YouTube Player, Official Platform Embed, or Local Waveform Deck) */}
        <div className="relative rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800 h-[180px] flex items-center justify-center">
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

          {track?.source === 'local_file' && (
            <div className="w-full h-full p-4 flex flex-col justify-between bg-gradient-to-br from-neutral-950 via-neutral-900 to-neutral-950">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span className="truncate font-mono">{track.localFileName || track.title}</span>
                <span className="text-cyan-300 font-bold shrink-0 ml-2">5-Stem Matrix · 3-Band EQ</span>
              </div>
              {isMissingLocalBlob ? (
                <div className="text-center space-y-2">
                  <p className="text-xs text-amber-300 font-semibold">
                    Browser refreshed — re-select this local file to restore playback.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Reload Local File
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Clean Progress Visual */}
                  <div className="w-full h-12 rounded-lg bg-neutral-950/90 border border-neutral-800 relative overflow-hidden flex items-center px-2 gap-1">
                    {Array.from({ length: 36 }).map((_, idx) => {
                      const barPct = ((idx + 1) / 36) * 100;
                      const active = barPct <= pct;
                      const height = 22 + ((idx * 17 + (isA ? 7 : 13)) % 68);
                      return (
                        <div
                          key={idx}
                          className={`flex-1 rounded-sm transition-colors ${
                            active
                              ? isA
                                ? 'bg-cyan-400'
                                : 'bg-fuchsia-400'
                              : 'bg-neutral-800'
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 tabular-nums">
                    <span>CUE: {formatClock(cueSec)}</span>
                    <span>TEMPO: {((pitch - 1) * 100 >= 0 ? '+' : '') + ((pitch - 1) * 100).toFixed(1)}%</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {!track && (
            <div className="text-center px-4 text-neutral-500 text-xs">
              Select a track from the DJ Crate below or drop local audio files to load Deck {deck}.
            </div>
          )}
        </div>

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
        <div className="space-y-2">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            value={Math.min(curTime, Math.max(1, duration))}
            disabled={!isProgrammaticallyMixable(track)}
            onChange={(e) => seekDeck(deck, Number(e.target.value))}
            aria-label={`Deck ${deck} seek position`}
            className={`w-full h-1.5 rounded-lg cursor-pointer disabled:opacity-40 ${
              isA ? 'accent-cyan-500' : 'accent-fuchsia-500'
            }`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!isProgrammaticallyMixable(track)}
                onClick={() => toggleDeckPlayPause(deck)}
                className={`px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${accentBg}`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                disabled={!isProgrammaticallyMixable(track)}
                onClick={() => triggerDeckCue(deck)}
                className="px-2.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-black tracking-wide transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                title={`Jump to Cue (${formatClock(cueSec)})`}
              >
                CUE
              </button>

              <button
                type="button"
                disabled={!isProgrammaticallyMixable(track)}
                onClick={() => setDeckCueHere(deck)}
                className="px-2.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                title="Set Cue Point at Current Position"
              >
                Set Cue
              </button>

              <button
                type="button"
                disabled={!isProgrammaticallyMixable(track)}
                onClick={() => stopDeck(deck)}
                className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 transition cursor-pointer disabled:opacity-40"
                title="Stop & Reset Deck"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Pitch / Tempo Slider (Local Audio) */}
            <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400">
              <span>Tempo</span>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.005}
                value={pitch}
                disabled={track?.source !== 'local_file'}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="w-20 accent-neutral-400 disabled:opacity-35"
              />
              <button
                type="button"
                disabled={track?.source !== 'local_file'}
                onClick={() => setPitch(1.0)}
                className="text-[10px] text-neutral-300 hover:text-white cursor-pointer disabled:opacity-35 tabular-nums w-11 text-right"
                title="Click to reset pitch to 0%"
              >
                {((pitch - 1) * 100 >= 0 ? '+' : '') + ((pitch - 1) * 100).toFixed(1)}%
              </button>
            </div>
          </div>
        </div>

        {/* 3-Band EQ Strip (Active on Local Files via Web Audio BiquadFilters) */}
        <div className="pt-2 border-t border-neutral-800/80 grid grid-cols-3 gap-2">
          {(['high', 'mid', 'low'] as const).map((band) => (
            <div key={band} className="bg-neutral-950/70 rounded-xl px-2.5 py-1.5 border border-neutral-800/80">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase">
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
                className={`w-full h-1 mt-1 disabled:opacity-35 ${isA ? 'accent-cyan-500' : 'accent-fuchsia-500'}`}
              />
            </div>
          ))}
        </div>

        {/* 5-Stem Real-Time Remix Isolator (Vocals, Bass, Drums, Guitars, Keyboards) */}
        <DeckStemMixer
          deck={deck}
          stems={isA ? deckAStems : deckBStems}
          onChangeStems={isA ? setDeckAStems : setDeckBStems}
          isLocalWebAudioTrack={Boolean(isLocalWebAudioTrack && !isMissingLocalBlob)}
          hasTrackLoaded={Boolean(track)}
          onLoadLocalForStems={() => {
            pendingStemUploadDeckRef.current = deck;
            fileInputRef.current?.click();
          }}
          onCloneToOppositeDeck={() => handleCloneDeckForStemRemix(deck)}
        />

        {/* Per-Deck Universal Gain-Staging & Track Trim Strip */}
        <div className="bg-neutral-950/80 rounded-xl px-2.5 py-2 border border-neutral-800/80 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <div className="flex items-center gap-1.5 min-w-0">
              <SlidersHorizontal
                className={`w-3 h-3 shrink-0 ${normPrefs.enabled ? 'text-emerald-400' : 'text-neutral-500'}`}
              />
              <span className="font-bold uppercase tracking-wider text-neutral-300 whitespace-nowrap">
                Gain Stage
              </span>
              <span
                className={`tabular-nums font-bold whitespace-nowrap ${
                  normPrefs.enabled ? 'text-emerald-300' : 'text-neutral-500'
                }`}
              >
                {normPrefs.enabled && track ? formattedDeckGain : 'Bypass'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-neutral-400 tabular-nums shrink-0">
              {normPrefs.enabled && isLocalWebAudioTrack && deckTelemetry.rmsDbfs !== null ? (
                <>
                  <span className="text-cyan-300">RMS {deckTelemetry.rmsDbfs.toFixed(1)}</span>
                  {deckTelemetry.limiterReductionDb < -0.5 && (
                    <span className="text-amber-300">{deckTelemetry.limiterReductionDb.toFixed(1)} GR</span>
                  )}
                </>
              ) : (
                <span className="text-neutral-500">
                  {normPrefs.enabled
                    ? isLocalWebAudioTrack
                      ? 'Auto-RMS Ready'
                      : `${deckGainSnap.sourceLabel} Profile`
                    : 'Unity'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono">
            <span className="text-neutral-400 uppercase whitespace-nowrap">Track Trim</span>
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
            <span className="text-neutral-200 tabular-nums w-12 text-right">
              {deckTrackTrimDb > 0 ? `+${deckTrackTrimDb.toFixed(1)}` : deckTrackTrimDb.toFixed(1)} dB
            </span>
            <button
              type="button"
              disabled={!normPrefs.enabled || !deckTrackNormKey || deckTrackTrimDb === 0}
              onClick={() => {
                if (!deckTrackNormKey) return;
                const updated = saveTrackTrim(deckTrackNormKey, 0);
                setTrackTrims(updated);
              }}
              className="p-1 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer disabled:opacity-30"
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
    <div className="w-full space-y-4">
      {/* Hidden native HTML5 Audio elements for Deck A & Deck B local file playback */}
      <audio
        ref={audioARef}
        crossOrigin="anonymous"
        onEnded={() => handleDeckTrackEnded('A')}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDeckADuration(Math.floor(d));
        }}
      />
      <audio
        ref={audioBRef}
        crossOrigin="anonymous"
        onEnded={() => handleDeckTrackEnded('B')}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDeckBDuration(Math.floor(d));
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
        // @ts-expect-error non-standard folder upload attribute supported in Chrome/Edge/Safari
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          handleLocalFilesSelected(e.target.files);
          e.currentTarget.value = '';
        }}
      />

      {/* TOP STUDIO CONTROL BAR */}
      <div className="rounded-2xl bg-neutral-900/90 border border-neutral-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <Disc3 className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-black text-white tracking-tight">Double-Deck DJ Booth</h2>
              <p className="text-[11px] text-neutral-400">
                Local Library + YouTube / Spotify / Amazon / Apple + Hardware MIDI
              </p>
            </div>
          </div>

          {cueBookmark && (
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px]">
              <Bookmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-neutral-400">Saved Cue:</span>
              <span className="text-white font-semibold max-w-[180px] truncate">{cueBookmark.title}</span>
              <span className="font-mono text-amber-300 tabular-nums">{formatClock(cueBookmark.positionSec)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* VDJ Official Music Video Preview Toggle Button */}
          <button
            type="button"
            onClick={handleToggleTopVdjButton}
            className={`px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              vdjOpen
                ? 'bg-violet-600 text-white border-violet-400 shadow-sm shadow-violet-500/30'
                : 'bg-violet-950/50 border-violet-500/40 text-violet-200 hover:bg-violet-900/60'
            }`}
            title="Open VDJ Official Music Video Preview Screen (Official Releases Only)"
          >
            <Film className="w-3.5 h-3.5" />
            <span>{vdjOpen ? 'VDJ Active' : 'VDJ Video'}</span>
          </button>

          {/* Hardware MIDI Controller Button */}
          <button
            type="button"
            onClick={() => setIsMidiModalOpen(true)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              midiDevices.length > 0
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950'
                : 'bg-neutral-950 border-neutral-700 text-neutral-200 hover:border-cyan-500/50'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {midiDevices.length > 0 ? `MIDI: ${midiDevices[0].name.slice(0, 18)}` : 'Connect MIDI Controller'}
            </span>
          </button>

          {/* Mic Talkover */}
          <button
            type="button"
            onClick={() => {
              const next = !micTalkover;
              setMicTalkover(next);
              onSetMicTalkover(next);
            }}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              micTalkover
                ? 'bg-amber-500 text-neutral-950 border-amber-400'
                : 'bg-neutral-950 border-neutral-700 text-neutral-200 hover:text-white'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{micTalkover ? 'Talkover -80%' : 'Mic Talkover'}</span>
          </button>

          {/* Booth Setup, Licensing & Hardware Guide Toggle */}
          <button
            type="button"
            onClick={() => setShowBoothGuide((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              showBoothGuide
                ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
            title="Licensing, streaming DRM, hardware MIDI, and pre-show soundcheck guide"
          >
            <Info className="w-3.5 h-3.5 text-amber-400" />
            <span>Booth Guide</span>
          </button>

          {/* Fade Back to Karaoke Stage */}
          {roomState.currentSong && (
            <button
              type="button"
              disabled={isAutoFading}
              onClick={handleFadeBackToKaraoke}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Fade out DJ deck, save exact cue timestamp, and smoothly fade Karaoke stage back in"
            >
              <Tv2 className="w-3.5 h-3.5" />
              <span>Fade Back to Karaoke</span>
            </button>
          )}
        </div>
      </div>

      {/* COLLAPSIBLE HOST BOOTH LICENSING, DRM & HARDWARE COMPATIBILITY NOTICE */}
      {showBoothGuide && (
        <div className="rounded-2xl bg-neutral-900/95 border border-amber-500/35 p-4 space-y-3">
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

      {/* VDJ OFFICIAL RELEASE MUSIC VIDEO PREVIEW SCREEN */}
      {vdjOpen && (
        <div className="rounded-2xl bg-neutral-900/95 border border-violet-500/40 p-4 space-y-3">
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
                      className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {vdjPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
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
                  className="px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Find MV
                </button>
              </form>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!deckATrack}
                  onClick={() => handleLaunchVdjForTrack(deckATrack, 'A')}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Load Deck A Video
                </button>
                <button
                  type="button"
                  disabled={!deckBTrack}
                  onClick={() => handleLaunchVdjForTrack(deckBTrack, 'B')}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-fuchsia-950/60 hover:bg-fuchsia-900/70 border border-fuchsia-500/40 text-fuchsia-300 text-[11px] font-bold cursor-pointer disabled:opacity-40 whitespace-nowrap"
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

      {/* EMERGENCY FADE STATUS BANNER */}
      {fadeBanner && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            fadeBanner.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : fadeBanner.type === 'warn'
                ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                : 'bg-cyan-950/50 border-cyan-500/40 text-cyan-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {fadeBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{fadeBanner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFadeBanner(null)}
            className="text-neutral-300 hover:text-white underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN DUAL-DECK + CENTER 2-CHANNEL MIXER WORKSPACE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* DECK A */}
        <div className="xl:col-span-5">{renderDeckPanel('A')}</div>

        {/* CENTER 2-CHANNEL DJ MIXER */}
        <div className="xl:col-span-2 rounded-2xl bg-neutral-900/90 border border-neutral-800 p-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-neutral-300">2-Ch Mixer</span>
            <button
              type="button"
              onClick={() => setIsMasterMuted((m) => !m)}
              className={`p-1.5 rounded-lg border cursor-pointer transition ${
                isMasterMuted
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:text-white'
              }`}
              title={isMasterMuted ? 'Unmute Master' : 'Mute Master'}
            >
              {isMasterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Master Volume */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono">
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
              className="w-full accent-emerald-500"
            />
          </div>

          {/* Universal Room Gain-Staging Bus (Synced Across Karaoke, DJ, Ambient & Stage) */}
          <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1 whitespace-nowrap">
                <SlidersHorizontal
                  className={`w-3 h-3 ${normPrefs.enabled ? 'text-emerald-400' : 'text-neutral-500'}`}
                />
                <span>Room Gain</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = updateNormalizationPrefs({ enabled: !normPrefs.enabled });
                  setNormPrefs(next);
                }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  normPrefs.enabled
                    ? 'bg-emerald-600 text-white'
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
                    className={`py-1 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                    title={preset.label}
                  >
                    {preset.targetLufs}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-neutral-400">TRIM</span>
                <button
                  type="button"
                  disabled={!normPrefs.enabled || normPrefs.roomTrimDb === 0}
                  onClick={() => {
                    const next = updateNormalizationPrefs({ roomTrimDb: 0 });
                    setNormPrefs(next);
                  }}
                  className="text-neutral-200 hover:text-white tabular-nums cursor-pointer disabled:opacity-60"
                  title="Click to reset Universal Room Trim to 0.0 dB"
                >
                  {normPrefs.roomTrimDb > 0
                    ? `+${normPrefs.roomTrimDb.toFixed(1)}`
                    : normPrefs.roomTrimDb.toFixed(1)}{' '}
                  dB
                </button>
              </div>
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
                className="w-full h-1 accent-emerald-400 cursor-pointer disabled:opacity-35"
              />
            </div>

            <button
              type="button"
              disabled={!normPrefs.enabled}
              onClick={() => {
                const next = updateNormalizationPrefs({ limiterEnabled: !normPrefs.limiterEnabled });
                setNormPrefs(next);
              }}
              className={`w-full py-1 px-2 rounded-lg border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-40 whitespace-nowrap ${
                normPrefs.limiterEnabled
                  ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
              }`}
              title="Web Audio -2 dB brickwall peak limiter across Deck A, Deck B, Karaoke Vault & Ambient Filler"
            >
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>Limiter: {normPrefs.limiterEnabled ? '-2 dB ON' : 'OFF'}</span>
            </button>
          </div>

          {/* Channel A & B Faders */}
          <div className="grid grid-cols-2 gap-3 py-1">
            <div className="p-2.5 rounded-xl bg-neutral-950 border border-cyan-500/30 flex flex-col items-center gap-2">
              <span className="text-[10px] font-black text-cyan-400 uppercase">CH A</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={deckAVolume}
                onChange={(e) => setDeckAVolume(Number(e.target.value))}
                className="w-full accent-cyan-500"
                aria-label="Deck A Channel Volume"
              />
              <span className="text-[11px] font-mono text-cyan-300 tabular-nums">
                {Math.round(deckAVolume * 100)}%
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-950 border border-fuchsia-500/30 flex flex-col items-center gap-2">
              <span className="text-[10px] font-black text-fuchsia-400 uppercase">CH B</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={deckBVolume}
                onChange={(e) => setDeckBVolume(Number(e.target.value))}
                className="w-full accent-fuchsia-500"
                aria-label="Deck B Channel Volume"
              />
              <span className="text-[11px] font-mono text-fuchsia-300 tabular-nums">
                {Math.round(deckBVolume * 100)}%
              </span>
            </div>
          </div>

          {/* Crossfader + Auto-Fade Buttons */}
          <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-black uppercase">
              <span className="text-cyan-400">Deck A</span>
              <span className="text-neutral-400">Crossfader</span>
              <span className="text-fuchsia-400">Deck B</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={crossfader}
              onChange={(e) => setCrossfader(Number(e.target.value))}
              className="w-full accent-white"
              aria-label="DJ Crossfader"
            />
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => runAutoCrossfade(0)}
                className="py-1 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold cursor-pointer"
              >
                Fade A
              </button>
              <button
                type="button"
                onClick={() => setCrossfader(0.5)}
                className="py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold cursor-pointer"
              >
                50/50
              </button>
              <button
                type="button"
                onClick={() => runAutoCrossfade(1)}
                className="py-1 rounded-lg bg-fuchsia-950/70 hover:bg-fuchsia-900/80 border border-fuchsia-500/40 text-fuchsia-300 text-[10px] font-bold cursor-pointer"
              >
                Fade B
              </button>
            </div>
          </div>

          {/* Emergency Fade Duration & Continuous Auto-DJ */}
          <div className="space-y-2 pt-1 border-t border-neutral-800/80">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-neutral-400 font-semibold">Fade Time</span>
              <div className="flex items-center gap-1">
                {[2000, 3500, 5000].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onChangeFadeDurationMs(ms)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                      fadeDurationMs === ms
                        ? 'bg-cyan-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {(ms / 1000).toFixed(ms === 3500 ? 1 : 0)}s
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAutoAdvanceQueue((v) => !v)}
              className={`w-full py-1.5 px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                autoAdvanceQueue
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Auto-Advance: {autoAdvanceQueue ? 'ON' : 'OFF'}</span>
            </button>

            {/* Cross-Deck Live Stem Mashup Controls */}
            <div className="pt-2 border-t border-neutral-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3 text-cyan-400" />
                  Stem Mashup
                </span>
                {(!isFullMixUnity(deckAStems) || !isFullMixUnity(deckBStems)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeckAStems(createDefaultDeckStems());
                      setDeckBStems(createDefaultDeckStems());
                    }}
                    className="text-[10px] font-mono text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    Reset Both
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
                  className="py-1.5 px-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-500/40 text-[10px] font-semibold text-neutral-200 transition cursor-pointer whitespace-nowrap"
                  title="Isolate Vocals on Deck A + Drums & Bass on Deck B and center crossfader"
                >
                  A Vox × B Beat
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeckBStems(applyStemPreset('acapella'));
                    setDeckAStems(applyStemPreset('drums_bass'));
                    setCrossfader(0.5);
                  }}
                  className="py-1.5 px-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-fuchsia-500/40 text-[10px] font-semibold text-neutral-200 transition cursor-pointer whitespace-nowrap"
                  title="Isolate Vocals on Deck B + Drums & Bass on Deck A and center crossfader"
                >
                  B Vox × A Beat
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* DECK B */}
        <div className="xl:col-span-5">{renderDeckPanel('B')}</div>
      </div>

      {/* DJ CRATE: LOCAL LIBRARY, MULTI-PLATFORM URL IMPORTER & YOUTUBE MUSIC SEARCH */}
      <div className="rounded-2xl bg-neutral-900/90 border border-neutral-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-950 border border-neutral-800">
            <button
              type="button"
              onClick={() => setCrateTab('queue')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                crateTab === 'queue' ? 'bg-cyan-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <ListMusic className="w-3.5 h-3.5" />
              <span>DJ Playlist Crate ({playlist.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCrateTab('url_import')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                crateTab === 'url_import' ? 'bg-fuchsia-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Import URL / Playlist</span>
            </button>
            <button
              type="button"
              onClick={() => setCrateTab('search')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                crateTab === 'search' ? 'bg-rose-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>YouTube Music Search</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Add Local Files</span>
            </button>
            <button
              type="button"
              disabled={isRestoringFolder}
              onClick={handleMountPersistentFolder}
              className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              title={
                isPersistentFolderSupported()
                  ? 'Mount a local music folder with persistent 1-click reconnect across page refreshes (Chrome/Edge)'
                  : 'Load all audio files from a local folder'
              }
            >
              {isRestoringFolder ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span>{mountedFolderName ? `Mounted: ${mountedFolderName.slice(0, 16)}` : 'Mount Music Folder'}</span>
            </button>
          </div>
        </div>

        {/* 1-Click Persistent Local Folder Reconnect Banner (appears after F5 refresh until reconnected) */}
        {savedFolderInfo && !mountedFolderName && (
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
        {crateTab === 'url_import' && (
          <form onSubmit={handleImportStreamingUrl} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste YouTube, YouTube Music, Spotify, Amazon Music, Apple Music, or SoundCloud single/playlist URL..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-neutral-700 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={isImportingUrl || !urlInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isImportingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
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
        {crateTab === 'search' && (
          <div className="space-y-3">
            <form onSubmit={handleMusicSearch} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any song, artist, remix, or dance floor hit on YouTube Music..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-neutral-700 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>Search</span>
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {searchResults.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-neutral-900 flex items-center justify-center shrink-0">
                          <Music className="w-4 h-4 text-neutral-500" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-neutral-400 truncate">{item.artist}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item, 'A')}
                        className="px-2 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/40 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold cursor-pointer"
                      >
                        Deck A
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item, 'B')}
                        className="px-2 py-1 rounded-lg bg-fuchsia-600/20 hover:bg-fuchsia-600/40 border border-fuchsia-500/40 text-fuchsia-300 text-[10px] font-bold cursor-pointer"
                      >
                        Deck B
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddSearchResultToCrate(item)}
                        className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[10px] font-bold cursor-pointer"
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

        {/* TAB 3: DJ PLAYLIST QUEUE / CRATE LIST */}
        {crateTab === 'queue' && (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {playlist.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                Your DJ crate is empty. Add local audio files, paste a Spotify / Amazon / YouTube playlist URL, or search YouTube Music.
              </div>
            ) : (
              playlist.map((track, idx) => {
                const isOnA = deckATrack?.id === track.id;
                const isOnB = deckBTrack?.id === track.id;
                const isBookmarked = cueBookmark?.trackId === track.id;
                const needsMatch = track.source !== 'youtube' && track.source !== 'local_file';

                return (
                  <div
                    key={track.id}
                    className={`p-2.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition ${
                      isBookmarked
                        ? 'bg-amber-950/20 border-amber-500/40'
                        : 'bg-neutral-950/80 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="text-[11px] font-mono text-neutral-500 w-5 text-right tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white truncate">{track.title}</span>
                          <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold shrink-0 ${getSourceAccent(track.source)}`}>
                            {getSourceLabel(track.source)}
                          </span>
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
                        className="px-2 py-1 rounded-lg bg-violet-950/60 hover:bg-violet-900/70 border border-violet-500/40 text-violet-200 text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        title="Play Official Release Music Video in VDJ Preview Screen"
                      >
                        <Film className="w-3 h-3" />
                        <span>VDJ</span>
                      </button>
                      {needsMatch && (
                        <button
                          type="button"
                          disabled={matchingTrackId === track.id}
                          onClick={() => handleMatchTrackOnYouTube(track)}
                          className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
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
                          isOnA
                            ? 'bg-cyan-600 text-white'
                            : 'bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-300'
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
                          isOnB
                            ? 'bg-fuchsia-600 text-white'
                            : 'bg-fuchsia-950/60 hover:bg-fuchsia-900/70 border border-fuchsia-500/40 text-fuchsia-300'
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
        )}
      </div>

      {/* Compact Persistent Licensing & Compatibility Strip */}
      <div className="rounded-xl bg-neutral-950/90 border border-neutral-800/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Commercial venues require active PRO music licenses; consumer streaming accounts are personal-use. Web MIDI &amp; Persistent Folders require desktop Chrome/Edge.
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowBoothGuide((v) => !v)}
            className="text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{showBoothGuide ? 'Hide Details' : 'Booth Guide'}</span>
            {showBoothGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {onOpenLicensingGuide && (
            <button
              type="button"
              onClick={onOpenLicensingGuide}
              className="text-cyan-400 hover:text-cyan-300 font-bold underline cursor-pointer whitespace-nowrap"
            >
              Licensing Guide
            </button>
          )}
        </div>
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
