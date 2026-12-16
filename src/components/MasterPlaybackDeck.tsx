import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef, useCallback } from 'react';
import { SongRequest, SongStatus, VdjStageState } from '../types';
import { autopilotAudioEngine } from '../utils/audio';
import {
  Play,
  Pause,
  Square,
  SkipForward,
  CheckCircle2,
  Volume2,
  VolumeX,
  Minimize2,
  Maximize2,
  ExternalLink,
  AlertTriangle,
  Youtube,
  Disc3,
  ListMusic,
  Upload,
  SlidersHorizontal,
  Shield,
  RotateCcw,
  MonitorPlay,
  Search,
  Loader2,
} from 'lucide-react';
import {
  KaraokeWebAudioGainStager,
  LOUDNESS_TARGETS,
  LoudnessTargetPreset,
  NormalizationPreferences,
  computeStagedPlayerVolume,
  estimateEraGenreTrimDb,
  getSourceGainProfile,
  getTrackNormalizationKey,
  isDirectPlayableMediaUrl,
  loadNormalizationPrefs,
  loadSavedTrackTrims,
  saveNormalizationPrefs,
  saveTrackTrim,
  subscribeToNormalizationPrefs,
  subscribeToTrackTrims,
  updateNormalizationPrefs,
} from '../utils/volumeNormalizationEngine';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          width?: string | number;
          height?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number; target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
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

    // Safety poll in case the script already fired before callback attached
    const checkInterval = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        window.clearInterval(checkInterval);
        resolve();
      }
    }, 200);
  });

  return ytApiPromise;
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function resolveSongYouTubeId(song: SongRequest | null): string | null {
  if (!song) return null;
  if (song.youtubeId && YT_ID_RE.test(song.youtubeId)) {
    return song.youtubeId;
  }
  const candidate = song.streamUrl || song.notes || '';
  const match = candidate.match(
    /(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match && YT_ID_RE.test(match[1]) ? match[1] : null;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface MasterPlaybackDeckHandle {
  togglePlayPause: () => void;
  stopPlayback: () => void;
  finishAndNext: () => void;
  skipToNext: () => void;
}

interface MasterPlaybackDeckProps {
  currentSong: SongRequest | null;
  songQueue: SongRequest[];
  vdjStageState?: VdjStageState;
  onUpdateSongStatus: (songId: string, status: SongStatus) => void;
  onLoadToDeck: (payload: { songId?: string; autoplay?: boolean }) => void;
  onOpenStreamingTab: () => void;
  onUpdateVdjStage?: (patch: Partial<VdjStageState>) => void;
  autoJumpToDualDeck?: boolean;
  onToggleAutoJumpToDualDeck?: (next: boolean) => void;
  onAutoJumpToDualDeck?: () => void;
  djCueBookmark?: {
    title: string;
    artist: string;
    positionSec: number;
    deck: 'A' | 'B';
  } | null;
}

interface KaraokeVideoCandidate {
  youtubeId: string;
  title: string;
  artist?: string;
  channelLabel?: string;
}

export const MasterPlaybackDeck = forwardRef<MasterPlaybackDeckHandle, MasterPlaybackDeckProps>(
  (
    {
      currentSong,
      songQueue,
      vdjStageState,
      onUpdateSongStatus,
      onLoadToDeck,
      onOpenStreamingTab,
      onUpdateVdjStage,
      autoJumpToDualDeck = false,
      onToggleAutoJumpToDualDeck,
      onAutoJumpToDualDeck,
      djCueBookmark = null,
    },
    ref
  ) => {
    const autoJumpToDualDeckRef = useRef<boolean>(autoJumpToDualDeck);
    autoJumpToDualDeckRef.current = autoJumpToDualDeck;
    const onAutoJumpToDualDeckRef = useRef<(() => void) | undefined>(onAutoJumpToDualDeck);
    onAutoJumpToDualDeckRef.current = onAutoJumpToDualDeck;
    const lastAutoJumpSongKeyRef = useRef<string | null>(null);

    const notifyDualDeckFadeOutForKaraoke = useCallback(() => {
      try {
        window.dispatchEvent(
          new CustomEvent('crowdpilot:dj-fade-out-for-karaoke', { detail: { durationMs: 2500 } })
        );
      } catch {}
    }, []);

    const triggerAutoJumpAfterSongEnd = useCallback(
      (endedSongId?: string) => {
        if (!autoJumpToDualDeckRef.current || !onAutoJumpToDualDeckRef.current) return;
        const guardKey = `${endedSongId || 'deck'}::${Math.floor(Date.now() / 3000)}`;
        if (lastAutoJumpSongKeyRef.current === guardKey) return;
        lastAutoJumpSongKeyRef.current = guardKey;
        if (endedSongId) {
          onUpdateSongStatus(endedSongId, 'completed');
        }
        onAutoJumpToDualDeckRef.current();
      },
      [onUpdateSongStatus]
    );
    const [isCompact, setIsCompact] = useState(false);
    const [isPlayingLocal, setIsPlayingLocal] = useState(false);
    const [currentTimeSec, setCurrentTimeSec] = useState(0);
    const [durationSec, setDurationSec] = useState(0);
    const [volume, setVolumeState] = useState(85);
    const [isMuted, setIsMuted] = useState(false);
    const [embedError, setEmbedError] = useState<string | null>(null);
    const [hasEnded, setHasEnded] = useState(false);

    // Unified Stage Video Window broadcast state (ON by default so Karaoke plays in the exact same Big Screen video window as VDJ)
    const [sendKaraokeToStage, setSendKaraokeToStage] = useState(true);
    const sendKaraokeToStageRef = useRef(sendKaraokeToStage);
    sendKaraokeToStageRef.current = sendKaraokeToStage;
    const vdjStageModeRef = useRef(vdjStageState?.mode);
    vdjStageModeRef.current = vdjStageState?.mode;

    // Auto-resolved karaoke YouTube video state for catalog / text-only song requests
    const [matchedKaraokeVideoId, setMatchedKaraokeVideoId] = useState<string | null>(null);
    const [matchedKaraokeCandidates, setMatchedKaraokeCandidates] = useState<KaraokeVideoCandidate[]>([]);
    const [isSearchingKaraokeVideo, setIsSearchingKaraokeVideo] = useState(false);
    const [karaokeSearchNote, setKaraokeSearchNote] = useState<string | null>(null);
    const karaokeVideoCacheRef = useRef<Map<string, KaraokeVideoCandidate[]>>(new Map());

    // Volume Normalization & Gain-Staging state (persisted in localStorage)
    const [normPrefs, setNormPrefs] = useState<NormalizationPreferences>(() => loadNormalizationPrefs());
    const [trackTrims, setTrackTrims] = useState<Record<string, number>>(() => loadSavedTrackTrims());
    const [autoRmsGainDb, setAutoRmsGainDb] = useState(0);
    const [liveRmsDbfs, setLiveRmsDbfs] = useState<number | null>(null);
    const [limiterReductionDb, setLimiterReductionDb] = useState(0);
    const [showNormDetails, setShowNormDetails] = useState(false);

    const ytMountRef = useRef<HTMLDivElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const loadedVideoIdRef = useRef<string | null>(null);
    const localAudioRef = useRef<HTMLAudioElement | null>(null);
    const gainStagerRef = useRef<KaraokeWebAudioGainStager | null>(null);
    const fadeMultiplierRef = useRef<number>(1);
    const userRequestedPlayRef = useRef(false);
    const currentSongRef = useRef<SongRequest | null>(currentSong);
    currentSongRef.current = currentSong;

    const directSongYouTubeId = resolveSongYouTubeId(currentSong);
    const activeYouTubeId = directSongYouTubeId || matchedKaraokeVideoId;
    const activeYouTubeIdRef = useRef<string | null>(activeYouTubeId);
    activeYouTubeIdRef.current = activeYouTubeId;
    const activeDirectMediaUrl =
      !activeYouTubeId && isDirectPlayableMediaUrl(currentSong?.streamUrl)
        ? currentSong!.streamUrl!.trim()
        : null;
    const activeTrackNormKey = getTrackNormalizationKey(currentSong, activeYouTubeId);
    const currentTrackTrimDb = activeTrackNormKey ? trackTrims[activeTrackNormKey] || 0 : 0;

    const gainSnapshot = computeStagedPlayerVolume({
      masterVolume: volume,
      isMuted,
      prefs: normPrefs,
      song: currentSong,
      hasYoutubeId: Boolean(activeYouTubeId),
      trackTrimDb: currentTrackTrimDb,
      autoRmsGainDb,
      useWebAudioEngine: Boolean(activeDirectMediaUrl),
    });

    const gainSnapshotRef = useRef(gainSnapshot);
    gainSnapshotRef.current = gainSnapshot;
    const normPrefsRef = useRef(normPrefs);
    normPrefsRef.current = normPrefs;
    const currentTrackTrimDbRef = useRef(currentTrackTrimDb);
    currentTrackTrimDbRef.current = currentTrackTrimDb;
    const activeDirectMediaUrlRef = useRef(activeDirectMediaUrl);
    activeDirectMediaUrlRef.current = activeDirectMediaUrl;

    // Live sync with Universal Room Gain-Staging Bus (Host Workspace Bar, DJ Dual-Deck, Stage Displays)
    useEffect(() => {
      const unsubPrefs = subscribeToNormalizationPrefs((nextPrefs) => {
        setNormPrefs(nextPrefs);
      });
      const unsubTrims = subscribeToTrackTrims((nextTrims) => {
        setTrackTrims(nextTrims);
      });
      return () => {
        unsubPrefs();
        unsubTrims();
      };
    }, []);

    const nextQueuedSong = songQueue.find((s) => s.status !== 'completed' && s.status !== 'skipped') || null;
    const isPlaying = activeYouTubeId || activeDirectMediaUrl ? isPlayingLocal : currentSong?.status === 'playing';
    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;

    const pushKaraokeStageState = useCallback(
      (override?: {
        active?: boolean;
        isPlaying?: boolean;
        positionSec?: number;
        youtubeId?: string | null;
        streamUrl?: string | null;
      }) => {
        if (!onUpdateVdjStage) return;
        const song = currentSongRef.current;
        const ytId = override?.youtubeId !== undefined ? override.youtubeId : activeYouTubeIdRef.current;
        const directUrl = override?.streamUrl !== undefined ? override.streamUrl : activeDirectMediaUrlRef.current;
        const shouldBeActive =
          override?.active !== undefined
            ? override.active
            : sendKaraokeToStageRef.current && Boolean(song) && Boolean(ytId || directUrl);

        if (!shouldBeActive || !song || (!ytId && !directUrl)) {
          if (vdjStageModeRef.current === 'karaoke' || override?.active === false) {
            onUpdateVdjStage({ active: false, mode: 'karaoke', isPlaying: false });
          }
          return;
        }

        let pos = override?.positionSec;
        if (pos === undefined) {
          try {
            if (ytId && ytPlayerRef.current && ytReadyRef.current) {
              const t = ytPlayerRef.current.getCurrentTime();
              pos = Number.isFinite(t) ? Math.floor(t) : currentTimeSec;
            } else if (directUrl && localAudioRef.current) {
              const t = localAudioRef.current.currentTime;
              pos = Number.isFinite(t) ? Math.floor(t) : currentTimeSec;
            } else {
              pos = currentTimeSec;
            }
          } catch {
            pos = currentTimeSec;
          }
        }

        onUpdateVdjStage({
          active: true,
          mode: 'karaoke',
          youtubeId: ytId || null,
          streamUrl: !ytId ? directUrl || null : null,
          title: song.songTitle,
          artist: song.artist,
          singerName: song.singerName,
          keyShift: song.keyShift || 0,
          channelLabel: ytId ? 'Karaoke Lyric Video' : 'Local Karaoke Vault',
          isPlaying: override?.isPlaying !== undefined ? override.isPlaying : Boolean(isPlayingRef.current),
          positionSec: Math.max(0, Math.floor(pos || 0)),
          videoOffsetSec: 0,
        });
      },
      [onUpdateVdjStage, currentTimeSec]
    );

    const lookupKaraokeVideoForSong = useCallback(async (song: SongRequest) => {
      const cleanQuery = `${song.artist || ''} ${song.songTitle || ''}`
        .replace(/\(karaoke.*?\)|\[karaoke.*?\]/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanQuery.length < 2) return;

      const cacheKey = cleanQuery.toLowerCase();
      const cached = karaokeVideoCacheRef.current.get(cacheKey);
      if (cached && cached.length > 0) {
        setMatchedKaraokeCandidates(cached);
        setMatchedKaraokeVideoId(cached[0].youtubeId);
        setKaraokeSearchNote(null);
        return;
      }

      setIsSearchingKaraokeVideo(true);
      setKaraokeSearchNote(null);
      try {
        const token = localStorage.getItem('pulsebeat_token') || '';
        const headers: Record<string, string> =
          token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(cleanQuery)}&mode=karaoke&limit=5`,
          { headers }
        );
        const data = await res.json();
        const tracks = Array.isArray(data.tracks) ? data.tracks : [];
        const mapped: KaraokeVideoCandidate[] = tracks
          .filter((t: any) => typeof t?.youtubeId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(t.youtubeId))
          .map((t: any) => ({
            youtubeId: t.youtubeId,
            title: t.title || song.songTitle,
            artist: t.artist || song.artist,
            channelLabel: t.genre || t.channelTitle || 'Karaoke',
          }));

        if (mapped.length > 0) {
          karaokeVideoCacheRef.current.set(cacheKey, mapped);
          // Only apply if this song is still the active song on deck
          if (currentSongRef.current?.id === song.id) {
            setMatchedKaraokeCandidates(mapped);
            setMatchedKaraokeVideoId(mapped[0].youtubeId);
          }
        } else if (currentSongRef.current?.id === song.id) {
          setKaraokeSearchNote(
            res.ok
              ? 'No embeddable YouTube karaoke video found automatically. Paste a YouTube link or import a karaoke playlist.'
              : data.error || 'Sign in with a Host plan to auto-match YouTube karaoke videos.'
          );
        }
      } catch {
        if (currentSongRef.current?.id === song.id) {
          setKaraokeSearchNote('Could not search karaoke videos right now.');
        }
      } finally {
        setIsSearchingKaraokeVideo(false);
      }
    }, []);

    // Auto-resolve a YouTube Karaoke video when a text-only catalog or guest request loads without a youtubeId
    useEffect(() => {
      setMatchedKaraokeVideoId(null);
      setMatchedKaraokeCandidates([]);
      setKaraokeSearchNote(null);

      if (!currentSong) return;
      if (directSongYouTubeId) return;
      if (isDirectPlayableMediaUrl(currentSong.streamUrl)) return;

      void lookupKaraokeVideoForSong(currentSong);
    }, [currentSong?.id, directSongYouTubeId, lookupKaraokeVideoForSong]);

    // Sync Karaoke track to the unified Big Screen Stage Video Window whenever track or toggle changes
    useEffect(() => {
      if (!currentSong) {
        if (vdjStageModeRef.current === 'karaoke') {
          onUpdateVdjStage?.({ active: false, mode: 'karaoke', isPlaying: false });
        }
        return;
      }
      if (sendKaraokeToStage && (activeYouTubeId || activeDirectMediaUrl)) {
        pushKaraokeStageState({
          active: true,
          youtubeId: activeYouTubeId,
          streamUrl: activeDirectMediaUrl,
          isPlaying: currentSong.status === 'playing' || isPlayingLocal,
        });
      } else if (!sendKaraokeToStage && vdjStageModeRef.current === 'karaoke') {
        onUpdateVdjStage?.({ active: false, mode: 'karaoke', isPlaying: false });
      }
    }, [
      currentSong?.id,
      currentSong?.keyShift,
      activeYouTubeId,
      activeDirectMediaUrl,
      sendKaraokeToStage,
      onUpdateVdjStage,
    ]);

    // Periodic 5-second Stage Display position heartbeat while Karaoke is playing so newly opened Stage TVs sync immediately
    useEffect(() => {
      if (!sendKaraokeToStage || !currentSong || !isPlaying || (!activeYouTubeId && !activeDirectMediaUrl)) return;
      const timer = window.setInterval(() => {
        pushKaraokeStageState({ active: true, isPlaying: true });
      }, 5000);
      return () => window.clearInterval(timer);
    }, [sendKaraokeToStage, currentSong?.id, isPlaying, activeYouTubeId, activeDirectMediaUrl, pushKaraokeStageState]);

    const ensureGainStager = useCallback(() => {
      if (!localAudioRef.current) return null;
      if (!gainStagerRef.current) {
        gainStagerRef.current = new KaraokeWebAudioGainStager();
      }
      gainStagerRef.current.attach(localAudioRef.current);
      return gainStagerRef.current;
    }, []);

    const computeStaticWebAudioTrimDb = useCallback(() => {
      const song = currentSongRef.current;
      const prefs = normPrefsRef.current;
      if (!song || !prefs.enabled) return 0;
      const profile = getSourceGainProfile(song, false);
      const targetCfg = LOUDNESS_TARGETS[prefs.targetPreset] || LOUDNESS_TARGETS.standard_14;
      const eraTrim = estimateEraGenreTrimDb(song);
      return (
        profile.baselineTrimDb +
        eraTrim +
        targetCfg.headroomBoostDb +
        (prefs.roomTrimDb ?? 0) +
        currentTrackTrimDbRef.current
      );
    }, []);

    const applyStagedOutputVolume = useCallback(
      (fadeOverride?: number) => {
        const fade = fadeOverride !== undefined ? fadeOverride : fadeMultiplierRef.current;
        const snap = gainSnapshotRef.current;
        const effectiveYtVol = Math.max(0, Math.min(100, Math.round(snap.effectiveOutputPercent * fade)));

        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            if (isMutedRef.current || effectiveYtVol === 0) {
              ytPlayerRef.current.setVolume(0);
              if (isMutedRef.current) ytPlayerRef.current.mute();
            } else {
              ytPlayerRef.current.unMute();
              ytPlayerRef.current.setVolume(effectiveYtVol);
            }
          } catch {}
        }

        if (gainStagerRef.current && activeDirectMediaUrlRef.current) {
          gainStagerRef.current.setOutputParams({
            masterVolume: volumeRef.current,
            isMuted: isMutedRef.current,
            fadeMultiplier: fade,
            normalizationEnabled: normPrefsRef.current.enabled,
            limiterEnabled: normPrefsRef.current.limiterEnabled,
            staticTrimDb: computeStaticWebAudioTrimDb(),
          });
        } else if (localAudioRef.current) {
          localAudioRef.current.volume = isMutedRef.current
            ? 0
            : Math.max(0, Math.min(1, (snap.effectiveOutputPercent / 100) * fade));
        }
      },
      [computeStaticWebAudioTrimDb]
    );

    const handleToggleNormalization = useCallback(() => {
      const next = updateNormalizationPrefs({ enabled: !normPrefsRef.current.enabled });
      setNormPrefs(next);
    }, []);

    const handleChangeLoudnessTarget = useCallback((preset: LoudnessTargetPreset) => {
      const next = updateNormalizationPrefs({ targetPreset: preset });
      setNormPrefs(next);
    }, []);

    const handleToggleLimiter = useCallback(() => {
      const next = updateNormalizationPrefs({ limiterEnabled: !normPrefsRef.current.limiterEnabled });
      setNormPrefs(next);
    }, []);

    const handleChangeTrackTrim = useCallback(
      (nextTrimDb: number) => {
        if (!activeTrackNormKey) return;
        const updated = saveTrackTrim(activeTrackNormKey, nextTrimDb);
        setTrackTrims(updated);
      },
      [activeTrackNormKey]
    );

    // Sync local duration & reset auto-leveler when song changes — never auto-play on song switch unless explicitly clicked
    useEffect(() => {
      setEmbedError(null);
      setHasEnded(false);
      setCurrentTimeSec(0);
      setDurationSec(currentSong?.durationSec || 210);
      setAutoRmsGainDb(0);
      setLiveRmsDbfs(null);
      setLimiterReductionDb(0);
      gainStagerRef.current?.resetAutoLeveler();

      // Load or clear direct local/vault audio element
      if (localAudioRef.current) {
        if (activeDirectMediaUrl) {
          if (localAudioRef.current.src !== activeDirectMediaUrl) {
            localAudioRef.current.src = activeDirectMediaUrl;
            localAudioRef.current.currentTime = 0;
          }
          if (userRequestedPlayRef.current && currentSong?.status === 'playing') {
            ensureGainStager();
            localAudioRef.current.play().then(() => setIsPlayingLocal(true)).catch(() => setIsPlayingLocal(false));
          } else {
            localAudioRef.current.pause();
            setIsPlayingLocal(false);
          }
        } else {
          localAudioRef.current.pause();
          localAudioRef.current.removeAttribute('src');
          localAudioRef.current.load();
        }
      }

      if (!activeYouTubeId && !activeDirectMediaUrl) {
        setIsPlayingLocal(currentSong?.status === 'playing');
      }
    }, [currentSong?.id, activeYouTubeId, activeDirectMediaUrl, ensureGainStager]);

    // Keep staged output volume continuously synced when normalization settings, song, or master volume change
    useEffect(() => {
      applyStagedOutputVolume();
    }, [
      volume,
      isMuted,
      normPrefs.enabled,
      normPrefs.targetPreset,
      normPrefs.limiterEnabled,
      currentTrackTrimDb,
      currentSong?.id,
      activeYouTubeId,
      activeDirectMediaUrl,
      applyStagedOutputVolume,
    ]);

    // Real-time Web Audio RMS loudness metering & automatic gain-staging loop for local/direct audio
    useEffect(() => {
      if (!activeDirectMediaUrl || !isPlayingLocal) {
        if (!isPlayingLocal) {
          setLiveRmsDbfs(null);
          setLimiterReductionDb(0);
        }
        return;
      }

      const stager = ensureGainStager();
      if (!stager) return;

      const timer = window.setInterval(() => {
        const reading = stager.sampleAndAdjust({
          targetPreset: normPrefsRef.current.targetPreset,
          normalizationEnabled: normPrefsRef.current.enabled,
          staticTrimDb: computeStaticWebAudioTrimDb(),
        });
        setLiveRmsDbfs(reading.rmsDbfs);
        setAutoRmsGainDb(reading.autoRmsGainDb);
        setLimiterReductionDb(reading.limiterReductionDb);
      }, 150);

      return () => window.clearInterval(timer);
    }, [activeDirectMediaUrl, isPlayingLocal, ensureGainStager, computeStaticWebAudioTrimDb]);

    // Initialize or update YouTube IFrame Player (always starts cued/stopped unless user clicked Play)
    useEffect(() => {
      let cancelled = false;

      if (!activeYouTubeId) {
        userRequestedPlayRef.current = false;
        setIsPlayingLocal(false);
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {}
        }
        loadedVideoIdRef.current = null;
        return;
      }

      const shouldAutoplayNow = userRequestedPlayRef.current && currentSong?.status === 'playing';

      loadYouTubeIframeApi().then(() => {
        if (cancelled || !ytMountRef.current || !window.YT?.Player) return;

        // If player already exists and is ready, reuse it without tearing down the iframe
        if (ytPlayerRef.current && ytReadyRef.current) {
          if (loadedVideoIdRef.current !== activeYouTubeId) {
            loadedVideoIdRef.current = activeYouTubeId;
            setEmbedError(null);
            setHasEnded(false);
            try {
              if (shouldAutoplayNow) {
                ytPlayerRef.current.loadVideoById(activeYouTubeId);
              } else {
                ytPlayerRef.current.cueVideoById(activeYouTubeId);
                setIsPlayingLocal(false);
              }
            } catch {}
          }
          return;
        }

        // First-time YT.Player creation — always autoplay: 0 unless user explicitly requested Play
        if (!ytPlayerRef.current) {
          const targetEl = document.createElement('div');
          targetEl.style.width = '100%';
          targetEl.style.height = '100%';
          ytMountRef.current.innerHTML = '';
          ytMountRef.current.appendChild(targetEl);

          loadedVideoIdRef.current = activeYouTubeId;

          ytPlayerRef.current = new window.YT.Player(targetEl, {
            width: '100%',
            height: '100%',
            videoId: activeYouTubeId,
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
                ytReadyRef.current = true;
                try {
                  const stagedVol = gainSnapshotRef.current.effectiveOutputPercent;
                  ev.target.setVolume(stagedVol);
                  if (isMutedRef.current) ev.target.mute();
                  else ev.target.unMute();
                  const d = ev.target.getDuration();
                  if (Number.isFinite(d) && d > 0) setDurationSec(Math.floor(d));
                  if (userRequestedPlayRef.current && currentSongRef.current?.status === 'playing') {
                    ev.target.playVideo();
                  } else {
                    ev.target.pauseVideo();
                    setIsPlayingLocal(false);
                  }
                } catch {}
              },
              onStateChange: (ev) => {
                const YTState = window.YT?.PlayerState;
                if (!YTState) return;
                if (ev.data === YTState.PLAYING) {
                  userRequestedPlayRef.current = true;
                  setIsPlayingLocal(true);
                  setHasEnded(false);
                  setEmbedError(null);
                  notifyDualDeckFadeOutForKaraoke();
                  const d = ev.target.getDuration();
                  if (Number.isFinite(d) && d > 0) setDurationSec(Math.floor(d));
                  const pos = ev.target.getCurrentTime();
                  pushKaraokeStageState({
                    active: sendKaraokeToStageRef.current,
                    isPlaying: true,
                    positionSec: Number.isFinite(pos) ? Math.floor(pos) : 0,
                  });
                  const song = currentSongRef.current;
                  if (song && song.status !== 'playing') {
                    onUpdateSongStatus(song.id, 'playing');
                  }
                } else if (ev.data === YTState.PAUSED) {
                  userRequestedPlayRef.current = false;
                  setIsPlayingLocal(false);
                  const pos = ev.target.getCurrentTime();
                  pushKaraokeStageState({
                    active: sendKaraokeToStageRef.current,
                    isPlaying: false,
                    positionSec: Number.isFinite(pos) ? Math.floor(pos) : 0,
                  });
                  const song = currentSongRef.current;
                  if (song && song.status === 'playing') {
                    onUpdateSongStatus(song.id, 'paused');
                  }
                } else if (ev.data === YTState.ENDED) {
                  userRequestedPlayRef.current = false;
                  setIsPlayingLocal(false);
                  setHasEnded(true);
                  pushKaraokeStageState({
                    active: sendKaraokeToStageRef.current,
                    isPlaying: false,
                    positionSec: 0,
                  });
                  triggerAutoJumpAfterSongEnd(currentSongRef.current?.id);
                }
              },
              onError: (ev) => {
                setIsPlayingLocal(false);
                if (ev.data === 101 || ev.data === 150) {
                  setEmbedError(
                    'This YouTube video has embedding disabled by its owner. Pick an alternate karaoke video, open on YouTube, or skip.'
                  );
                } else if (ev.data === 100) {
                  setEmbedError('This YouTube video was removed or marked private.');
                } else {
                  setEmbedError(`YouTube playback error (code ${ev.data}). Try an alternate karaoke video or skipping.`);
                }
              },
            },
          });
        }
      });

      return () => {
        cancelled = true;
      };
    }, [activeYouTubeId]);

    // Sync server status -> YouTube player (supports Play triggered from Master Deck or Karaoke Screen)
    useEffect(() => {
      if (!activeYouTubeId || !ytPlayerRef.current || !ytReadyRef.current) return;
      if (loadedVideoIdRef.current !== activeYouTubeId) return;
      try {
        const playerState = ytPlayerRef.current.getPlayerState();
        const YTState = window.YT?.PlayerState;
        if (!YTState) return;
        if (
          currentSong?.status === 'playing' &&
          playerState !== YTState.PLAYING &&
          playerState !== YTState.BUFFERING
        ) {
          userRequestedPlayRef.current = true;
          ytPlayerRef.current.playVideo();
        } else if (currentSong?.status !== 'playing' && (playerState === YTState.PLAYING || playerState === YTState.BUFFERING)) {
          ytPlayerRef.current.pauseVideo();
          setIsPlayingLocal(false);
        }
      } catch {}
    }, [currentSong?.status, activeYouTubeId]);

    const fadeTimerRef = useRef<number | null>(null);
    const volumeRef = useRef<number>(volume);
    volumeRef.current = volume;
    const isMutedRef = useRef<boolean>(isMuted);
    isMutedRef.current = isMuted;

    const clearActiveFade = useCallback(() => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    }, []);

    // Cleanup YT.Player, Web Audio GainStager, and any active fade timer only on true unmount
    useEffect(() => {
      return () => {
        clearActiveFade();
        gainStagerRef.current?.dispose();
        gainStagerRef.current = null;
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.destroy();
          } catch {}
          ytPlayerRef.current = null;
          ytReadyRef.current = false;
        }
      };
    }, [clearActiveFade]);

    // Smooth Karaoke <-> DJ Emergency Auto-Fade bridge (respects active gain-staging!)
    useEffect(() => {
      const handleKaraokeFadeOut = (ev: Event) => {
        const custom = ev as CustomEvent<{ durationMs?: number }>;
        const durationMs = Math.max(500, Math.min(10000, Number(custom.detail?.durationMs) || 3500));
        const song = currentSongRef.current;

        clearActiveFade();

        // Also duck/fade any ambient autopilot engine if active
        if (autopilotAudioEngine.isPlaying()) {
          try {
            autopilotAudioEngine.stopBackgroundFiller();
          } catch {}
        }

        if (!song) return;

        const hasLiveYt = Boolean(ytPlayerRef.current && ytReadyRef.current && loadedVideoIdRef.current);
        const hasLiveLocal = Boolean(activeDirectMediaUrlRef.current && localAudioRef.current);

        if (hasLiveYt || hasLiveLocal) {
          const stepMs = 75;
          const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
          let step = 0;

          fadeTimerRef.current = window.setInterval(() => {
            step += 1;
            const progress = Math.min(1, step / totalSteps);
            // Smooth equal-power ease-out curve on top of staged gain
            const eased = Math.max(0, Math.cos((progress * Math.PI) / 2));
            fadeMultiplierRef.current = eased;
            applyStagedOutputVolume(eased);

            if (progress >= 1) {
              clearActiveFade();
              userRequestedPlayRef.current = false;
              setIsPlayingLocal(false);
              try {
                if (hasLiveYt) ytPlayerRef.current?.pauseVideo();
                if (hasLiveLocal) localAudioRef.current?.pause();
                fadeMultiplierRef.current = 1;
                applyStagedOutputVolume(1);
              } catch {}
              const latestSong = currentSongRef.current;
              if (latestSong && latestSong.status === 'playing') {
                onUpdateSongStatus(latestSong.id, 'paused');
              }
            }
          }, stepMs);
        } else {
          userRequestedPlayRef.current = false;
          setIsPlayingLocal(false);
          if (song.status === 'playing') {
            onUpdateSongStatus(song.id, 'paused');
          }
        }
      };

      const handleKaraokeFadeIn = (ev: Event) => {
        const custom = ev as CustomEvent<{ durationMs?: number }>;
        const durationMs = Math.max(500, Math.min(10000, Number(custom.detail?.durationMs) || 3500));
        const song = currentSongRef.current;
        if (!song) return;

        clearActiveFade();
        userRequestedPlayRef.current = true;

        const hasLiveYt = Boolean(ytPlayerRef.current && ytReadyRef.current && loadedVideoIdRef.current);
        const hasLiveLocal = Boolean(activeDirectMediaUrlRef.current && localAudioRef.current);

        if (hasLiveYt || hasLiveLocal) {
          fadeMultiplierRef.current = 0;
          applyStagedOutputVolume(0);
          try {
            if (hasLiveYt) {
              if (!isMutedRef.current) ytPlayerRef.current?.unMute();
              ytPlayerRef.current?.playVideo();
            }
            if (hasLiveLocal && localAudioRef.current) {
              ensureGainStager();
              localAudioRef.current.play().catch(() => {});
            }
            setIsPlayingLocal(true);
            setHasEnded(false);
          } catch {}
          onUpdateSongStatus(song.id, 'playing');

          const stepMs = 75;
          const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
          let step = 0;

          fadeTimerRef.current = window.setInterval(() => {
            step += 1;
            const progress = Math.min(1, step / totalSteps);
            const eased = Math.min(1, Math.sin((progress * Math.PI) / 2));
            fadeMultiplierRef.current = eased;
            applyStagedOutputVolume(eased);
            if (progress >= 1) {
              clearActiveFade();
              fadeMultiplierRef.current = 1;
              applyStagedOutputVolume(1);
            }
          }, stepMs);
        } else {
          setIsPlayingLocal(true);
          onUpdateSongStatus(song.id, 'playing');
        }
      };

      window.addEventListener('crowdpilot:karaoke-fade-out', handleKaraokeFadeOut);
      window.addEventListener('crowdpilot:karaoke-fade-in', handleKaraokeFadeIn);
      return () => {
        window.removeEventListener('crowdpilot:karaoke-fade-out', handleKaraokeFadeOut);
        window.removeEventListener('crowdpilot:karaoke-fade-in', handleKaraokeFadeIn);
      };
    }, [clearActiveFade, onUpdateSongStatus, applyStagedOutputVolume, ensureGainStager]);

    // Real-time progress polling (YouTube API, local direct media, or fallback clock)
    useEffect(() => {
      if (!currentSong) return;

      const interval = window.setInterval(() => {
        if (activeYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
          try {
            const t = ytPlayerRef.current.getCurrentTime();
            const d = ytPlayerRef.current.getDuration();
            if (Number.isFinite(t) && t >= 0) setCurrentTimeSec(Math.floor(t));
            if (Number.isFinite(d) && d > 0) setDurationSec(Math.floor(d));
          } catch {}
        } else if (activeDirectMediaUrl && localAudioRef.current) {
          const t = localAudioRef.current.currentTime;
          const d = localAudioRef.current.duration;
          if (Number.isFinite(t) && t >= 0) setCurrentTimeSec(Math.floor(t));
          if (Number.isFinite(d) && d > 0) setDurationSec(Math.floor(d));
        } else if (currentSong.status === 'playing') {
          setCurrentTimeSec((prev) => {
            const cap = durationSec || 210;
            return prev < cap ? prev + 1 : cap;
          });
        }
      }, activeYouTubeId || activeDirectMediaUrl ? 500 : 1000);

      return () => window.clearInterval(interval);
    }, [currentSong?.id, currentSong?.status, activeYouTubeId, activeDirectMediaUrl, durationSec]);

    const handleStopPlayback = useCallback(() => {
      userRequestedPlayRef.current = false;
      setIsPlayingLocal(false);
      setCurrentTimeSec(0);
      setHasEnded(false);

      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.stopVideo();
        } catch {}
      }

      if (localAudioRef.current) {
        localAudioRef.current.pause();
        localAudioRef.current.currentTime = 0;
      }

      if (autopilotAudioEngine.isPlaying()) {
        try {
          autopilotAudioEngine.stopBackgroundFiller();
        } catch {}
      }

      if (currentSong && currentSong.status === 'playing') {
        onUpdateSongStatus(currentSong.id, 'paused');
      }
      pushKaraokeStageState({ isPlaying: false, positionSec: 0 });
    }, [currentSong, onUpdateSongStatus, pushKaraokeStageState]);

    const handleTogglePlayPause = useCallback(() => {
      if (!currentSong) {
        if (nextQueuedSong) {
          userRequestedPlayRef.current = true;
          notifyDualDeckFadeOutForKaraoke();
          onLoadToDeck({ songId: nextQueuedSong.id, autoplay: true });
        }
        return;
      }

      const nextPlaying = !(activeYouTubeId || activeDirectMediaUrl ? isPlayingLocal : currentSong.status === 'playing');
      userRequestedPlayRef.current = nextPlaying;

      if (nextPlaying) {
        notifyDualDeckFadeOutForKaraoke();
      }

      if (nextPlaying && autopilotAudioEngine.isPlaying()) {
        try {
          autopilotAudioEngine.stopBackgroundFiller();
        } catch {}
      }

      if (activeYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
        try {
          if (nextPlaying) {
            applyStagedOutputVolume(1);
            ytPlayerRef.current.playVideo();
            setIsPlayingLocal(true);
            setHasEnded(false);
          } else {
            ytPlayerRef.current.pauseVideo();
            setIsPlayingLocal(false);
          }
        } catch {}
      } else if (activeDirectMediaUrl && localAudioRef.current) {
        if (nextPlaying) {
          if (localAudioRef.current.src !== activeDirectMediaUrl) {
            localAudioRef.current.src = activeDirectMediaUrl;
          }
          ensureGainStager();
          applyStagedOutputVolume(1);
          localAudioRef.current
            .play()
            .then(() => {
              setIsPlayingLocal(true);
              setHasEnded(false);
            })
            .catch(() => setIsPlayingLocal(false));
        } else {
          localAudioRef.current.pause();
          setIsPlayingLocal(false);
        }
      }

      onUpdateSongStatus(currentSong.id, nextPlaying ? 'playing' : 'paused');
      pushKaraokeStageState({
        active: sendKaraokeToStageRef.current,
        isPlaying: nextPlaying,
      });
    }, [
      currentSong,
      nextQueuedSong,
      activeYouTubeId,
      activeDirectMediaUrl,
      isPlayingLocal,
      notifyDualDeckFadeOutForKaraoke,
      onLoadToDeck,
      onUpdateSongStatus,
      applyStagedOutputVolume,
      ensureGainStager,
      pushKaraokeStageState,
    ]);

    const handleFinishAndNext = useCallback(() => {
      userRequestedPlayRef.current = false;
      const finishedSongId = currentSong?.id;
      if (currentSong) {
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {}
        }
        if (localAudioRef.current) {
          localAudioRef.current.pause();
          localAudioRef.current.currentTime = 0;
        }
        setIsPlayingLocal(false);
        setCurrentTimeSec(0);
        onUpdateSongStatus(currentSong.id, 'completed');
      }
      if (!nextQueuedSong && vdjStageModeRef.current === 'karaoke') {
        onUpdateVdjStage?.({ active: false, mode: 'karaoke', isPlaying: false });
      }
      if (autoJumpToDualDeckRef.current && onAutoJumpToDualDeckRef.current) {
        if (nextQueuedSong) {
          onLoadToDeck({ songId: nextQueuedSong.id, autoplay: false });
        }
        const guardKey = `${finishedSongId || 'deck'}::${Math.floor(Date.now() / 3000)}`;
        lastAutoJumpSongKeyRef.current = guardKey;
        onAutoJumpToDualDeckRef.current();
        return;
      }
      if (nextQueuedSong) {
        onLoadToDeck({ songId: nextQueuedSong.id, autoplay: false });
      }
    }, [currentSong, nextQueuedSong, onUpdateSongStatus, onLoadToDeck, onUpdateVdjStage]);

    const handleSkipToNext = useCallback(() => {
      userRequestedPlayRef.current = false;
      if (currentSong) {
        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {}
        }
        if (localAudioRef.current) {
          localAudioRef.current.pause();
          localAudioRef.current.currentTime = 0;
        }
        setIsPlayingLocal(false);
        setCurrentTimeSec(0);
        onUpdateSongStatus(currentSong.id, 'skipped');
      }
      if (!nextQueuedSong && vdjStageModeRef.current === 'karaoke') {
        onUpdateVdjStage?.({ active: false, mode: 'karaoke', isPlaying: false });
      }
      if (nextQueuedSong) {
        onLoadToDeck({ songId: nextQueuedSong.id, autoplay: false });
      }
    }, [currentSong, nextQueuedSong, onUpdateSongStatus, onLoadToDeck, onUpdateVdjStage]);

    useImperativeHandle(
      ref,
      () => ({
        togglePlayPause: handleTogglePlayPause,
        stopPlayback: handleStopPlayback,
        finishAndNext: handleFinishAndNext,
        skipToNext: handleSkipToNext,
      }),
      [handleTogglePlayPause, handleStopPlayback, handleFinishAndNext, handleSkipToNext]
    );

    const handleSeek = (seconds: number) => {
      setCurrentTimeSec(seconds);
      if (activeYouTubeId && ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.seekTo(seconds, true);
        } catch {}
      } else if (activeDirectMediaUrl && localAudioRef.current) {
        localAudioRef.current.currentTime = seconds;
      }
      pushKaraokeStageState({ positionSec: seconds });
    };

    const handleVolumeChange = (nextVol: number) => {
      setVolumeState(nextVol);
      const mutedNow = nextVol === 0;
      setIsMuted(mutedNow);
      volumeRef.current = nextVol;
      isMutedRef.current = mutedNow;
      const nextSnap = computeStagedPlayerVolume({
        masterVolume: nextVol,
        isMuted: mutedNow,
        prefs: normPrefsRef.current,
        song: currentSongRef.current,
        hasYoutubeId: Boolean(activeYouTubeId),
        trackTrimDb: currentTrackTrimDbRef.current,
        autoRmsGainDb,
        useWebAudioEngine: Boolean(activeDirectMediaUrlRef.current),
      });
      gainSnapshotRef.current = nextSnap;
      applyStagedOutputVolume();
    };

    const handleToggleMute = () => {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      isMutedRef.current = nextMuted;
      const nextSnap = computeStagedPlayerVolume({
        masterVolume: volumeRef.current || 85,
        isMuted: nextMuted,
        prefs: normPrefsRef.current,
        song: currentSongRef.current,
        hasYoutubeId: Boolean(activeYouTubeId),
        trackTrimDb: currentTrackTrimDbRef.current,
        autoRmsGainDb,
        useWebAudioEngine: Boolean(activeDirectMediaUrlRef.current),
      });
      gainSnapshotRef.current = nextSnap;
      applyStagedOutputVolume();
    };

    const sourceLabel = activeYouTubeId
      ? 'YouTube'
      : currentSong?.source === 'spotify'
      ? 'Spotify'
      : currentSong?.source === 'gdrive'
      ? 'Google Drive'
      : 'Local Vault';

    const statusLabel = !currentSong
      ? 'Deck Idle'
      : hasEnded
      ? 'Track Finished'
      : isPlaying
      ? 'Now Playing'
      : currentSong.status === 'calling_singer'
      ? 'Calling Singer'
      : 'Cued · Ready';

    const statusDotClass = !currentSong
      ? 'bg-neutral-500'
      : hasEnded
      ? 'bg-cyan-400'
      : isPlaying
      ? 'bg-emerald-400'
      : 'bg-amber-400';

    const targetConfig = LOUDNESS_TARGETS[normPrefs.targetPreset] || LOUDNESS_TARGETS.standard_14;
    const formattedTotalGain = `${gainSnapshot.totalGainDb > 0 ? '+' : ''}${gainSnapshot.totalGainDb.toFixed(1)} dB`;

    return (
      <section
        aria-label="Master Playback Deck"
        className="shrink-0 w-full bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden"
      >
        {/* Hidden HTML5 audio element for direct Local Vault / Google Drive files routed through Web Audio Gain-Staging */}
        <audio
          ref={localAudioRef}
          crossOrigin="anonymous"
          onEnded={() => {
            userRequestedPlayRef.current = false;
            setIsPlayingLocal(false);
            setHasEnded(true);
            triggerAutoJumpAfterSongEnd(currentSongRef.current?.id);
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDurationSec(Math.floor(d));
          }}
        />
        {/* Persistent layout container — never unmounts the YT player mount node */}
        <div
          className={
            isCompact
              ? 'px-3 py-1.5 flex flex-wrap items-center justify-between gap-2'
              : 'p-2.5 flex flex-col lg:flex-row items-stretch gap-3'
          }
        >
          {/* LEFT: Video Viewport (always mounted in DOM) */}
          <div
            className={
              isCompact
                ? 'flex items-center gap-2.5 min-w-0 flex-1'
                : 'w-full lg:w-[216px] xl:w-[244px] shrink-0 flex items-center'
            }
          >
            <div
              className={`relative bg-black border border-neutral-800 overflow-hidden shrink-0 ${
                isCompact ? 'w-20 aspect-video rounded-md' : 'w-full aspect-video rounded-lg'
              }`}
            >
              {/* YouTube IFrame API Host — stays mounted whenever a YouTube track is active */}
              <div
                ref={ytMountRef}
                className={`w-full h-full ${activeYouTubeId ? 'block' : 'hidden'}`}
              />

              {/* Non-YouTube Local Track Card or Idle State */}
              {!activeYouTubeId && (
                <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-neutral-950">
                  {currentSong ? (
                    <>
                      {isSearchingKaraokeVideo ? (
                        <Loader2 className={`${isCompact ? 'w-4 h-4' : 'w-6 h-6 mb-1'} text-fuchsia-400 animate-spin`} />
                      ) : (
                        <Disc3
                          className={`${isCompact ? 'w-4 h-4' : 'w-6 h-6 mb-1'} ${
                            isPlaying ? 'text-emerald-400 animate-spin' : 'text-neutral-500'
                          }`}
                        />
                      )}
                      {!isCompact && (
                        <>
                          <p className="text-[11px] font-semibold text-white truncate max-w-full">
                            {currentSong.songTitle}
                          </p>
                          <p className="text-[10px] text-neutral-400 truncate max-w-full">
                            {isSearchingKaraokeVideo
                              ? 'Matching lyric video...'
                              : `${currentSong.singerName} · ${sourceLabel}`}
                          </p>
                          {!isSearchingKaraokeVideo && !activeDirectMediaUrl && (
                            <button
                              type="button"
                              onClick={() => void lookupKaraokeVideoForSong(currentSong)}
                              className="mt-1.5 h-6 px-2 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[10px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                            >
                              <Search className="w-3 h-3" />
                              <span>Find Video</span>
                            </button>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <Youtube className={`${isCompact ? 'w-4 h-4' : 'w-6 h-6 mb-1'} text-neutral-600`} />
                      {!isCompact && (
                        <>
                          <p className="text-[11px] font-semibold text-neutral-300">Karaoke Deck Ready</p>
                          <div className="flex flex-wrap items-center justify-center gap-1 mt-1.5">
                            {nextQueuedSong && (
                              <button
                                type="button"
                                onClick={() => onLoadToDeck({ songId: nextQueuedSong.id, autoplay: false })}
                                className="h-6 px-2 rounded bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-[10px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer"
                              >
                                Load #1
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={onOpenStreamingTab}
                              className="h-6 px-2 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[10px] font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 transition cursor-pointer"
                            >
                              <Upload className="w-2.5 h-2.5" />
                              <span>Import YT</span>
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Compact Mode Inline Title & Metadata */}
            {isCompact && (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
                  <span className="font-semibold text-neutral-300 uppercase tracking-wider">{statusLabel}</span>
                  {currentSong && (
                    <>
                      <span>·</span>
                      <span className="font-mono tabular-nums text-neutral-300">
                        {formatClock(currentTimeSec)} / {formatClock(durationSec)}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-xs font-bold text-white truncate">
                  {currentSong ? `${currentSong.songTitle} — ${currentSong.singerName}` : 'Master Deck Idle'}
                </p>
              </div>
            )}
          </div>

          {/* RIGHT: Master Transport Controls & Track Info */}
          <div className={isCompact ? 'flex items-center gap-1.5 shrink-0' : 'flex-1 flex flex-col justify-between gap-1.5 min-w-0'}>
            {!isCompact && (
              <>
                {/* Row 1: Track Title, Status & Stage Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
                    <h2 className="text-sm font-bold text-white truncate">
                      {currentSong ? currentSong.songTitle : 'Ready for Next Track'}
                    </h2>
                    <span className="text-xs text-neutral-400 truncate hidden sm:inline">
                      {currentSong
                        ? `· ${currentSong.singerName} · ${currentSong.artist}`
                        : '· Load Next from Queue or Media Library'}
                    </span>
                    {currentSong?.keyShift ? (
                      <span className="font-mono text-[11px] tabular-nums text-amber-300 shrink-0">
                        Key {currentSong.keyShift > 0 ? `+${currentSong.keyShift}` : currentSong.keyShift}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {matchedKaraokeCandidates.length > 1 && (
                      <div className="hidden xl:flex items-center gap-1">
                        {matchedKaraokeCandidates.slice(0, 3).map((cand, idx) => (
                          <button
                            key={cand.youtubeId}
                            type="button"
                            onClick={() => {
                              setMatchedKaraokeVideoId(cand.youtubeId);
                              setEmbedError(null);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition cursor-pointer ${
                              activeYouTubeId === cand.youtubeId
                                ? 'bg-fuchsia-600/30 border-fuchsia-400 text-fuchsia-200'
                                : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                            }`}
                            title={cand.title}
                          >
                            Alt #{idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                    {onUpdateVdjStage && (
                      <button
                        type="button"
                        disabled={!currentSong || (!activeYouTubeId && !activeDirectMediaUrl)}
                        onClick={() => {
                          const next = !sendKaraokeToStage;
                          setSendKaraokeToStage(next);
                          sendKaraokeToStageRef.current = next;
                          if (next) {
                            pushKaraokeStageState({ active: true });
                          } else if (vdjStageModeRef.current === 'karaoke') {
                            onUpdateVdjStage({ active: false, mode: 'karaoke', isPlaying: false });
                          }
                        }}
                        className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40 ${
                          sendKaraokeToStage && vdjStageState?.active && vdjStageState?.mode === 'karaoke'
                            ? 'bg-fuchsia-600 border-fuchsia-400 text-white'
                            : 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-200'
                        }`}
                        title="Play Karaoke in the Big Screen Stage Video Window"
                      >
                        <MonitorPlay className="w-3 h-3" />
                        <span>
                          {sendKaraokeToStage && vdjStageState?.active && vdjStageState?.mode === 'karaoke'
                            ? 'On Big Screen'
                            : 'Big Screen'}
                        </span>
                      </button>
                    )}
                    {activeYouTubeId && (
                      <a
                        href={`https://www.youtube.com/watch?v=${activeYouTubeId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                        title="Open video directly on YouTube"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>YT</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsCompact(true)}
                      className="h-7 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                      title="Collapse Master Deck (music keeps playing)"
                    >
                      <Minimize2 className="w-3 h-3" />
                      <span>Mini</span>
                    </button>
                  </div>
                </div>

                {/* Inline Embed Error Banner (when YouTube blocks embedding) */}
                {embedError && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-950/50 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{embedError}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeYouTubeId && (
                        <a
                          href={`https://www.youtube.com/watch?v=${activeYouTubeId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-6 px-2 rounded bg-amber-500 text-neutral-950 font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>YouTube</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={handleSkipToNext}
                        className="h-6 px-2 rounded bg-neutral-800 hover:bg-neutral-700 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                )}

                {/* Row 2: Single-Line Scrubbable Timeline */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-neutral-400 w-10 shrink-0">
                    {formatClock(currentTimeSec)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, durationSec)}
                    value={Math.min(currentTimeSec, Math.max(1, durationSec))}
                    disabled={!currentSong}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Seek playback position"
                    className="flex-1 h-1.5 bg-neutral-800 rounded-lg accent-emerald-500 cursor-pointer disabled:opacity-40"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-neutral-400 w-10 text-right shrink-0">
                    {formatClock(durationSec)}
                  </span>
                </div>
              </>
            )}

            {/* Row 3: Authoritative Single Master Transport Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  disabled={!currentSong && !nextQueuedSong}
                  className={`h-8 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isPlaying
                      ? 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{currentSong ? 'Play' : 'Load & Play'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleStopPlayback}
                  disabled={!currentSong && !isPlaying}
                  className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Stop playback and reset to 0:00"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>

                <button
                  type="button"
                  onClick={handleFinishAndNext}
                  disabled={!currentSong}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    hasEnded
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-neutral-950 border-cyan-400 font-bold'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-white border-neutral-700'
                  }`}
                  title="Mark current song complete and load next in queue"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Finish &amp; Next</span>
                </button>

                <button
                  type="button"
                  onClick={handleSkipToNext}
                  disabled={!currentSong && !nextQueuedSong}
                  className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Skip current track and load next in queue"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip</span>
                </button>
              </div>

              {/* Volume Normalization Toggle, Master Volume & Compact Expand */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleNormalization}
                  aria-pressed={normPrefs.enabled}
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer ${
                    normPrefs.enabled
                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300 hover:bg-emerald-950'
                      : 'bg-neutral-800 border-neutral-700 text-neutral-400 hover:text-white'
                  }`}
                  title={
                    normPrefs.enabled
                      ? `Volume Normalization Active (${targetConfig.shortLabel}). Click to bypass.`
                      : 'Enable automatic gain-staging volume normalization across all karaoke sources'
                  }
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Norm: {normPrefs.enabled ? 'ON' : 'OFF'}</span>
                  {normPrefs.enabled && !isCompact && (
                    <span className="font-mono text-[10px] tabular-nums text-emerald-200/90 pl-1 border-l border-emerald-500/30">
                      {formattedTotalGain}
                    </span>
                  )}
                </button>

                {!isCompact && (
                  <button
                    type="button"
                    onClick={() => setShowNormDetails((v) => !v)}
                    className={`h-8 px-2 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                      showNormDetails
                        ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-300'
                        : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
                    }`}
                    title="Configure LUFS target, brickwall limiter, and per-track gain trim"
                  >
                    Gain Stage
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="h-8 w-8 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                  title={isMuted ? 'Unmute' : 'Mute'}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                {!isCompact && (
                  <>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      aria-label="Master Deck Volume"
                      className="w-20 h-1.5 bg-neutral-800 rounded-lg accent-cyan-400 cursor-pointer"
                    />
                    <span className="w-8 text-right text-[11px] font-mono tabular-nums text-neutral-400">
                      {isMuted ? 0 : volume}%
                    </span>
                  </>
                )}
                {isCompact && (
                  <button
                    type="button"
                    onClick={() => setIsCompact(false)}
                    className="h-8 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                    title="Expand Master Deck video view"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Expand</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 4: JUMP TO DUAL-DECK CHECKBOX & LIVE CUE HANDOFF STRIP */}
            {onToggleAutoJumpToDualDeck && !isCompact && (
              <div
                className={`rounded-lg border px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 transition ${
                  autoJumpToDualDeck
                    ? 'bg-emerald-950/50 border-emerald-500/50'
                    : 'bg-neutral-950/80 border-neutral-800'
                }`}
              >
                <label className="flex items-center gap-2 cursor-pointer select-none min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={autoJumpToDualDeck}
                    onChange={(e) => onToggleAutoJumpToDualDeck(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer shrink-0"
                  />
                  <span className="text-[11px] font-bold text-white whitespace-nowrap shrink-0">
                    Jump to Dual-Deck after song
                  </span>
                  <span className="text-[10px] text-neutral-400 truncate hidden md:inline">
                    ·{' '}
                    {autoJumpToDualDeck
                      ? djCueBookmark
                        ? `Resumes "${djCueBookmark.title}" on Deck ${djCueBookmark.deck} @ ${formatClock(djCueBookmark.positionSec)} (Auto-Play ON)`
                        : 'Fades back into Dual-Deck playlist (Auto-Play ON)'
                      : 'Auto-fades back to Dual-Deck playlist where it left off'}
                  </span>
                </label>

                {onAutoJumpToDualDeck && (
                  <button
                    type="button"
                    onClick={onAutoJumpToDualDeck}
                    className="h-6 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                    title="Fade out karaoke now and resume Dual-Deck DJ playlist from its saved cue position"
                  >
                    <Disc3 className="w-3 h-3" />
                    <span>Fade → Dual-Deck</span>
                  </button>
                )}
              </div>
            )}

            {/* Gain-Staging Telemetry & Controls Drawer (Opens on Demand via Gain Stage Button) */}
            {!isCompact && showNormDetails && (
              <div className="p-2.5 rounded-lg bg-neutral-950/90 border border-neutral-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-bold uppercase tracking-wider text-neutral-300">
                      Universal Gain Bus
                    </span>
                    <span className="text-neutral-600">·</span>
                    <span className="font-mono tabular-nums text-emerald-300">
                      {normPrefs.enabled
                        ? `Target ${targetConfig.shortLabel}${
                            normPrefs.roomTrimDb !== 0
                              ? ` (${normPrefs.roomTrimDb > 0 ? `+${normPrefs.roomTrimDb.toFixed(1)}` : normPrefs.roomTrimDb.toFixed(1)} dB Room)`
                              : ''
                          }`
                        : 'Bypassed (Unity 0.0 dB)'}
                    </span>
                    {normPrefs.enabled && currentSong && (
                      <>
                        <span className="text-neutral-600">·</span>
                        <span className="text-neutral-400 font-mono tabular-nums">
                          {gainSnapshot.sourceLabel} {formattedTotalGain} → Out {gainSnapshot.effectiveOutputPercent}%
                        </span>
                      </>
                    )}
                    {normPrefs.enabled && activeDirectMediaUrl && liveRmsDbfs !== null && (
                      <>
                        <span className="text-neutral-600">·</span>
                        <span className="text-cyan-300 font-mono tabular-nums">
                          RMS {liveRmsDbfs.toFixed(1)} dBFS
                        </span>
                      </>
                    )}
                  </div>

                  {/* Target Loudness Presets */}
                  <div className="flex items-center gap-1 shrink-0">
                    {(Object.keys(LOUDNESS_TARGETS) as LoudnessTargetPreset[]).map((presetKey) => {
                      const preset = LOUDNESS_TARGETS[presetKey];
                      const active = normPrefs.targetPreset === presetKey;
                      return (
                        <button
                          key={presetKey}
                          type="button"
                          disabled={!normPrefs.enabled}
                          onClick={() => handleChangeLoudnessTarget(presetKey)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : 'bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white'
                          }`}
                          title={preset.label}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Expanded Per-Track Trim, Limiter & Engine Breakdown */}
                {showNormDetails && (
                  <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center justify-between gap-3 text-[11px]">
                    {/* Per-Track Fine Trim (Persisted per song) */}
                    <div className="flex items-center gap-2">
                      <span className="text-neutral-400 font-semibold whitespace-nowrap">Track Trim:</span>
                      <input
                        type="range"
                        min={-6}
                        max={6}
                        step={0.5}
                        value={currentTrackTrimDb}
                        disabled={!normPrefs.enabled || !currentSong}
                        onChange={(e) => handleChangeTrackTrim(Number(e.target.value))}
                        aria-label="Per-track gain trim in decibels"
                        className="w-28 h-1.5 accent-emerald-400 cursor-pointer disabled:opacity-35"
                      />
                      <span className="font-mono tabular-nums text-white w-14 text-right">
                        {currentTrackTrimDb > 0 ? `+${currentTrackTrimDb.toFixed(1)}` : currentTrackTrimDb.toFixed(1)} dB
                      </span>
                      <button
                        type="button"
                        disabled={!normPrefs.enabled || !currentSong || currentTrackTrimDb === 0}
                        onClick={() => handleChangeTrackTrim(0)}
                        className="p-1 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer disabled:opacity-35"
                        title="Reset saved trim for this track to 0.0 dB"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Brickwall Limiter + Active Engine Info */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!normPrefs.enabled}
                        onClick={handleToggleLimiter}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                          normPrefs.limiterEnabled
                            ? 'bg-cyan-950/60 border-cyan-500/40 text-cyan-300'
                            : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                        }`}
                        title="Web Audio -2 dB brickwall dynamics limiter prevents peak clipping on direct local/vault audio files"
                      >
                        <Shield className="w-3 h-3" />
                        <span>
                          Peak Limiter: {normPrefs.limiterEnabled ? 'ON' : 'OFF'}
                          {limiterReductionDb < -0.5 ? ` (${limiterReductionDb.toFixed(1)} dB GR)` : ''}
                        </span>
                      </button>

                      <span className="text-[10px] text-neutral-500 font-mono">
                        {activeDirectMediaUrl
                          ? 'Web Audio Auto-RMS + Limiter'
                          : 'Source Profile + Saved Track Trim'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Up Next Strip (Expanded mode only) */}
            {!isCompact && (
              <div className="pt-2.5 border-t border-neutral-800 flex items-center justify-between gap-3 text-xs">
                {nextQueuedSong ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0 text-neutral-400">
                      <ListMusic className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="font-semibold text-neutral-300 shrink-0">Up Next:</span>
                      <span className="text-white font-medium truncate">
                        {nextQueuedSong.songTitle}
                      </span>
                      <span className="hidden sm:inline shrink-0">·</span>
                      <span className="hidden sm:inline truncate">
                        {nextQueuedSong.singerName} · {nextQueuedSong.artist}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLoadToDeck({ songId: nextQueuedSong.id, autoplay: false })}
                      className="h-8 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      Load Next
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-neutral-500">
                      Queue is empty · Add songs from Streaming Hub, Karaoke Search, or Media Vault.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenStreamingTab}
                      className="text-cyan-400 hover:text-cyan-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Import YouTube URL
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }
);

MasterPlaybackDeck.displayName = 'MasterPlaybackDeck';
