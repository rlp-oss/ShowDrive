import React, { useEffect, useState, useRef } from 'react';
import { RoomState, LiveReaction } from '../types';
import { Mic2, Trophy, Flame, Maximize2, Minimize2, Radio, QrCode, Users, BarChart3, Sparkles, Volume2, VolumeX, Film, ShieldCheck, Crown, Award, Star, Gift, Coins, Lock, Repeat, CheckCircle2, Zap, Clock, Music, Globe, Calendar, FastForward, Check, X, Camera, Video, ExternalLink, Monitor, MonitorPlay, Tv2 } from 'lucide-react';
import { socketClient } from '../services/socket';
import { SingerWheel } from './SingerWheel';
import { MonthlyPrizeModal } from './MonthlyPrizeModal';
import { TriviaStandingsOverlay } from './TriviaStandingsOverlay';
import { webcamEngine, WEBCAM_STAGE_FILTERS } from '../utils/webcamEngine';
import {
  OUTPUT_ROLE_GROUPS,
  OutputFallbackTab,
  STAGE_OUTPUT_ROLES,
  StageOutputRole,
  getOutputRoleMeta,
  loadVideoOutputConfig,
  subscribeToVideoOutputConfig,
} from '../utils/videoOutputRouter';
import {
  OfflineNetworkConfig,
  buildWifiQrPayload,
  loadOfflineNetworkConfig,
  resolveLocalGuestJoinUrl,
  saveOfflineNetworkConfig,
  subscribeToOfflineNetworkConfig,
} from '../utils/offlineResilienceDb';
import {
  NormalizationPreferences,
  computeUniversalRoomScalar,
  loadNormalizationPrefs,
  subscribeToNormalizationPrefs,
} from '../utils/volumeNormalizationEngine';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';

let stageYtApiPromise: Promise<void> | null = null;
function ensureStageYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if ((window as any).YT && (window as any).YT.Player) return Promise.resolve();
  if (stageYtApiPromise) return stageYtApiPromise;
  stageYtApiPromise = new Promise<void>((resolve) => {
    const prev = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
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
      if ((window as any).YT && (window as any).YT.Player) {
        window.clearInterval(poll);
        resolve();
      }
    }, 200);
  });
  return stageYtApiPromise;
}

interface StageDisplayProps {
  roomState: RoomState;
  onTriggerReaction?: (emoji: string) => void;
  isPopoutWindow?: boolean;
  outputId?: string;
  outputRole?: StageOutputRole;
  outputFallbackTab?: OutputFallbackTab;
  outputLabel?: string;
  outputAudioMuted?: boolean;
  outputShowWebcam?: boolean;
  outputShowTicker?: boolean;
  onOpenVideoSettings?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const StageDisplay: React.FC<StageDisplayProps> = ({
  roomState,
  isPopoutWindow = false,
  outputId,
  outputRole: initialOutputRole = 'mixed_auto',
  outputFallbackTab: initialFallbackTab = 'standby',
  outputLabel: initialOutputLabel,
  outputAudioMuted,
  outputShowWebcam,
  outputShowTicker,
  onOpenVideoSettings,
}) => {
  const { roomCode, activeMode, currentSong, songQueue, triviaState, leaderboard, recentReactions, activePoll, karaokeCompetition, monthlyChampionship } =
    roomState;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localReactions, setLocalReactions] = useState<LiveReaction[]>([]);
  const [virtualHostSpeech, setVirtualHostSpeech] = useState<{ text: string; cueType?: string } | null>(null);
  const [isMonthlyModalOpen, setIsMonthlyModalOpen] = useState(false);
  const [liveNow, setLiveNow] = useState(Date.now());
  const [screensList, setScreensList] = useState<any[]>([]);
  const [showDisplaySelector, setShowDisplaySelector] = useState(false);
  const [effectiveRole, setEffectiveRole] = useState<StageOutputRole>(initialOutputRole);
  const [effectiveFallbackTab, setEffectiveFallbackTab] = useState<OutputFallbackTab>(initialFallbackTab);
  const [effectiveLabel, setEffectiveLabel] = useState<string>(initialOutputLabel || '');
  const [effectiveShowWebcam, setEffectiveShowWebcam] = useState<boolean>(outputShowWebcam !== false);
  const [effectiveShowTicker, setEffectiveShowTicker] = useState<boolean>(outputShowTicker !== false);
  const [offlineConfig, setOfflineConfig] = useState<OfflineNetworkConfig>(() =>
    loadOfflineNetworkConfig()
  );
  const [normPrefs, setNormPrefs] = useState<NormalizationPreferences>(() =>
    loadNormalizationPrefs()
  );
  const normPrefsRef = useRef(normPrefs);
  normPrefsRef.current = normPrefs;
  const stageCamVideoRef = useRef<HTMLVideoElement>(null);
  const webcamCfg = roomState.hostWebcamConfig;

  useEffect(() => {
    return subscribeToOfflineNetworkConfig(setOfflineConfig);
  }, []);

  useEffect(() => {
    return subscribeToNormalizationPrefs(setNormPrefs);
  }, []);

  // Live hot-swap output assignment when Video Settings Modal updates this outputId
  useEffect(() => {
    if (!outputId) return;
    const applySlotFromConfig = (cfg: ReturnType<typeof loadVideoOutputConfig>) => {
      const slot = cfg.outputs.find((o) => o.id === outputId);
      if (!slot) return;
      setEffectiveRole(slot.role);
      setEffectiveFallbackTab(slot.fallbackTab || 'standby');
      setEffectiveLabel(slot.name);
      setEffectiveShowWebcam(slot.showWebcamOverlay);
      setEffectiveShowTicker(slot.showAnnouncementTicker);
      setStageVdjMuted(slot.audioMuted);
    };
    applySlotFromConfig(loadVideoOutputConfig());
    return subscribeToVideoOutputConfig(applySlotFromConfig);
  }, [outputId]);

  const roleMeta = getOutputRoleMeta(effectiveRole);
  const allowVideoFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'karaoke_video';
  const allowBingoFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_music_bingo';
  const allowSpeedTrapFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_speed_trap';
  const allowBalloonsFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_balloons';
  const allowWheelFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_wheel';
  const allowPollFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_polls';
  const allowTriviaFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'games_only' || effectiveRole === 'tab_trivia';
  const allowCompetitionFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'karaoke_video' || effectiveRole === 'tab_competition';
  const allowKaraokeCardFeed = effectiveRole === 'mixed_auto' || effectiveRole === 'karaoke_video';
  const isAnyGameTabRole =
    effectiveRole === 'games_only' ||
    effectiveRole === 'tab_trivia' ||
    effectiveRole === 'tab_speed_trap' ||
    effectiveRole === 'tab_music_bingo' ||
    effectiveRole === 'tab_balloons' ||
    effectiveRole === 'tab_wheel' ||
    effectiveRole === 'tab_polls';

  // Helper to extract an 11-char YouTube ID from a Karaoke SongRequest
  const extractSongYouTubeId = (song: RoomState['currentSong']): string | null => {
    if (!song) return null;
    if (song.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(song.youtubeId.trim())) {
      return song.youtubeId.trim();
    }
    const raw = song.streamUrl?.trim() || '';
    if (!raw) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      const url = new URL(raw);
      if (url.hostname.includes('youtu.be')) {
        const id = url.pathname.replace(/^\//, '').split('/')[0];
        if (/^[A-Za-z0-9_-]{11}$/.test(id)) return id;
      }
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    } catch {}
    return null;
  };

  const isPlayableDirectVideoUrl = (url?: string | null): boolean => {
    if (!url) return false;
    const trimmed = url.trim().toLowerCase();
    if (!trimmed) return false;
    if (trimmed.startsWith('blob:')) return true;
    return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(trimmed);
  };

  // Unified Big Screen Stage Video Player state (handles BOTH VDJ Official Music Videos AND Karaoke Videos in the exact same window)
  const vdjStage = roomState.vdjStageState;
  const fallbackKaraokeYtId = extractSongYouTubeId(currentSong);
  const fallbackKaraokeDirectVideo =
    !fallbackKaraokeYtId && isPlayableDirectVideoUrl(currentSong?.streamUrl)
      ? currentSong!.streamUrl!.trim()
      : null;

  const hasExplicitStageVideo = Boolean(vdjStage?.active && (vdjStage?.youtubeId || vdjStage?.streamUrl));
  const hasFallbackKaraokeVideo = Boolean(!hasExplicitStageVideo && currentSong && (fallbackKaraokeYtId || fallbackKaraokeDirectVideo));

  const unifiedStageVideo = hasExplicitStageVideo && vdjStage
    ? {
        active: true,
        mode: (vdjStage.mode === 'karaoke' ? 'karaoke' : 'vdj') as 'vdj' | 'karaoke',
        youtubeId: vdjStage.youtubeId || null,
        streamUrl: vdjStage.streamUrl || null,
        title: vdjStage.title || (vdjStage.mode === 'karaoke' ? currentSong?.songTitle || 'Karaoke Track' : 'Official Music Video'),
        artist: vdjStage.artist || (vdjStage.mode === 'karaoke' ? currentSong?.artist || '' : ''),
        singerName: vdjStage.singerName || (vdjStage.mode === 'karaoke' ? currentSong?.singerName || '' : ''),
        keyShift: vdjStage.keyShift ?? (vdjStage.mode === 'karaoke' ? currentSong?.keyShift || 0 : 0),
        channelLabel: vdjStage.channelLabel || '',
        isPlaying: vdjStage.isPlaying,
        positionSec: vdjStage.positionSec || 0,
        updatedAt: vdjStage.updatedAt || Date.now(),
      }
    : hasFallbackKaraokeVideo && currentSong
      ? {
          active: true,
          mode: 'karaoke' as const,
          youtubeId: fallbackKaraokeYtId,
          streamUrl: fallbackKaraokeDirectVideo,
          title: currentSong.songTitle,
          artist: currentSong.artist,
          singerName: currentSong.singerName,
          keyShift: currentSong.keyShift || 0,
          channelLabel: '',
          isPlaying: currentSong.status === 'playing',
          positionSec: 0,
          updatedAt: Date.now(),
        }
      : null;

  const isStageVideoActive = Boolean(
    allowVideoFeed && unifiedStageVideo?.active && (unifiedStageVideo.youtubeId || unifiedStageVideo.streamUrl)
  );
  const isStageVideoDirectFile = Boolean(isStageVideoActive && !unifiedStageVideo?.youtubeId && unifiedStageVideo?.streamUrl);
  const [stageVdjMuted, setStageVdjMuted] = useState(outputAudioMuted !== false); // Muted by default on TV to prevent echo with DJ booth PA
  const stageVdjMountRef = useRef<HTMLDivElement | null>(null);
  const stageVdjPlayerRef = useRef<any>(null);
  const stageVdjReadyRef = useRef(false);
  const stageVdjLoadedIdRef = useRef<string | null>(null);
  const stageDirectVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageVdjMutedRef = useRef(stageVdjMuted);
  stageVdjMutedRef.current = stageVdjMuted;

  useEffect(() => {
    const ytId = isStageVideoActive && unifiedStageVideo?.active ? unifiedStageVideo.youtubeId : null;
    if (!ytId) {
      if (stageVdjPlayerRef.current) {
        try {
          stageVdjPlayerRef.current.destroy();
        } catch {}
        stageVdjPlayerRef.current = null;
      }
      stageVdjReadyRef.current = false;
      stageVdjLoadedIdRef.current = null;
      return;
    }

    let cancelled = false;
    const isPlayingNow = Boolean(unifiedStageVideo?.isPlaying);
    const elapsedSinceUpdate = isPlayingNow
      ? Math.max(0, (Date.now() - (unifiedStageVideo?.updatedAt || Date.now())) / 1000)
      : 0;
    const targetSec = Math.max(0, Math.floor((unifiedStageVideo?.positionSec || 0) + elapsedSinceUpdate));

    ensureStageYouTubeApi().then(() => {
      if (cancelled || !stageVdjMountRef.current || !(window as any).YT?.Player) return;

      if (stageVdjPlayerRef.current && stageVdjReadyRef.current) {
        try {
          if (stageVdjLoadedIdRef.current !== ytId) {
            stageVdjLoadedIdRef.current = ytId;
            stageVdjPlayerRef.current.loadVideoById({ videoId: ytId, startSeconds: targetSec });
          } else {
            const cur = stageVdjPlayerRef.current.getCurrentTime?.() ?? 0;
            if (Math.abs(cur - targetSec) > 2.5) {
              stageVdjPlayerRef.current.seekTo(targetSec, true);
            }
          }
          if (stageVdjMutedRef.current) stageVdjPlayerRef.current.mute();
          else {
            stageVdjPlayerRef.current.unMute();
            stageVdjPlayerRef.current.setVolume(
              computeUniversalRoomScalar(normPrefsRef.current, 'youtube').outputPercent
            );
          }
          if (isPlayingNow) stageVdjPlayerRef.current.playVideo();
          else stageVdjPlayerRef.current.pauseVideo();
        } catch {}
        return;
      }

      if (!stageVdjPlayerRef.current) {
        const el = document.createElement('div');
        el.style.width = '100%';
        el.style.height = '100%';
        stageVdjMountRef.current.innerHTML = '';
        stageVdjMountRef.current.appendChild(el);
        stageVdjLoadedIdRef.current = ytId;

        stageVdjPlayerRef.current = new (window as any).YT.Player(el, {
          width: '100%',
          height: '100%',
          videoId: ytId,
          playerVars: {
            autoplay: isPlayingNow ? 1 : 0,
            controls: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev: any) => {
              stageVdjReadyRef.current = true;
              try {
                if (stageVdjMutedRef.current) ev.target.mute();
                else {
                  ev.target.unMute();
                  ev.target.setVolume(
                    computeUniversalRoomScalar(normPrefsRef.current, 'youtube').outputPercent
                  );
                }
                if (targetSec > 1) ev.target.seekTo(targetSec, true);
                if (isPlayingNow) ev.target.playVideo();
                else ev.target.pauseVideo();
              } catch {}
            },
          },
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    isStageVideoActive,
    unifiedStageVideo?.active,
    unifiedStageVideo?.youtubeId,
    unifiedStageVideo?.isPlaying,
    unifiedStageVideo?.positionSec,
    unifiedStageVideo?.updatedAt,
  ]);

  // Sync direct MP4/WebM karaoke or music video streams when playing non-YouTube video files
  useEffect(() => {
    const vid = stageDirectVideoRef.current;
    if (!vid || !isStageVideoDirectFile || !unifiedStageVideo?.streamUrl) return;
    if (vid.src !== unifiedStageVideo.streamUrl) {
      vid.src = unifiedStageVideo.streamUrl;
    }
    vid.muted = stageVdjMuted;
    vid.volume = Math.max(
      0,
      Math.min(1, computeUniversalRoomScalar(normPrefsRef.current, 'stage_video').linear)
    );
    const elapsedSinceUpdate = unifiedStageVideo.isPlaying
      ? Math.max(0, (Date.now() - (unifiedStageVideo.updatedAt || Date.now())) / 1000)
      : 0;
    const targetSec = Math.max(0, Math.floor((unifiedStageVideo.positionSec || 0) + elapsedSinceUpdate));
    if (Math.abs((vid.currentTime || 0) - targetSec) > 2.5) {
      try {
        vid.currentTime = targetSec;
      } catch {}
    }
    if (unifiedStageVideo.isPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [
    isStageVideoDirectFile,
    unifiedStageVideo?.streamUrl,
    unifiedStageVideo?.isPlaying,
    unifiedStageVideo?.positionSec,
    unifiedStageVideo?.updatedAt,
    stageVdjMuted,
    normPrefs,
  ]);

  useEffect(() => {
    if (stageDirectVideoRef.current) {
      stageDirectVideoRef.current.muted = stageVdjMuted;
      stageDirectVideoRef.current.volume = Math.max(
        0,
        Math.min(1, computeUniversalRoomScalar(normPrefs, 'stage_video').linear)
      );
    }
    if (!stageVdjPlayerRef.current || !stageVdjReadyRef.current) return;
    try {
      if (stageVdjMuted) {
        stageVdjPlayerRef.current.mute();
      } else {
        stageVdjPlayerRef.current.unMute();
        stageVdjPlayerRef.current.setVolume(
          computeUniversalRoomScalar(normPrefs, 'youtube').outputPercent
        );
      }
    } catch {}
  }, [stageVdjMuted, normPrefs]);

  useEffect(() => {
    return () => {
      try {
        stageVdjPlayerRef.current?.destroy();
      } catch {}
    };
  }, []);

  const handleOpenScreenDetails = async () => {
    if (onOpenVideoSettings) {
      onOpenVideoSettings();
      return;
    }
    if (typeof window !== 'undefined' && 'getScreenDetails' in window) {
      try {
        const screenDetails = await (window as any).getScreenDetails();
        setScreensList(screenDetails.screens || []);
        setShowDisplaySelector(true);
      } catch {
        handlePopoutWindow();
      }
    } else {
      handlePopoutWindow();
    }
  };

  const handlePopoutWindow = (targetScreen?: any) => {
    const popoutUrl = `${window.location.origin}?view=stage&popout=true`;
    let features = 'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no,resizable=yes';

    if (targetScreen) {
      features = `left=${targetScreen.left},top=${targetScreen.top},width=${targetScreen.width},height=${targetScreen.height},menubar=no,toolbar=no,location=no,status=no,resizable=yes`;
    }

    const popoutWin = window.open(popoutUrl, 'CrowdPilotStagePopout', features);
    if (popoutWin) {
      popoutWin.focus();
    }
    setShowDisplaySelector(false);
  };

  // Sync stage video element with active stream
  useEffect(() => {
    let cancelled = false;
    const shouldMountWebcam =
      effectiveRole === 'stage_cam' ||
      (effectiveShowWebcam && webcamCfg?.enabled && webcamCfg?.broadcastToAudience);
    if (shouldMountWebcam && webcamCfg?.enabled) {
      if (webcamCfg.sourceType !== 'url_stream') {
        const active = webcamEngine.getActiveStream();
        if (active && stageCamVideoRef.current) {
          stageCamVideoRef.current.srcObject = active;
          stageCamVideoRef.current.play().catch(() => {});
        } else if (webcamCfg.deviceId) {
          webcamEngine
            .startCameraStream({
              deviceId: webcamCfg.deviceId,
              resolution: webcamCfg.resolution,
              frameRate: webcamCfg.frameRate,
              audioMuted: true,
            })
            .then((s) => {
              if (!cancelled && stageCamVideoRef.current) {
                stageCamVideoRef.current.srcObject = s;
                stageCamVideoRef.current.play().catch(() => {});
              }
            })
            .catch(console.warn);
        }
      }
    }
    return () => {
      cancelled = true;
    };
  }, [
    effectiveRole,
    effectiveShowWebcam,
    webcamCfg?.enabled,
    webcamCfg?.broadcastToAudience,
    webcamCfg?.sourceType,
    webcamCfg?.deviceId,
  ]);

  // Real-time ticker for Speed Trap countdown & point decay
  useEffect(() => {
    if (roomState.speedTrapState?.status === 'question_active') {
      const interval = setInterval(() => {
        setLiveNow(Date.now());
      }, 100);
      return () => clearInterval(interval);
    }
  }, [roomState.speedTrapState?.status]);

  // Subscribe to Virtual Host audible announcements
  useEffect(() => {
    const unsubscribe = socketClient.onVirtualHostSpeak((payload) => {
      setVirtualHostSpeech({ text: payload.text, cueType: payload.cueType });
      const timer = setTimeout(() => {
        setVirtualHostSpeech((curr) => (curr?.text === payload.text ? null : curr));
      }, 7000);
      return () => clearTimeout(timer);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Update floating reaction bubbles
  useEffect(() => {
    if (recentReactions && recentReactions.length > 0) {
      setLocalReactions(recentReactions.slice(-8));
    }
  }, [recentReactions]);

  // Fire celebratory confetti when trivia answer is revealed, poll closes, wheel winner declared, or Speed Trap revealed/ends
  useEffect(() => {
    if (
      triviaState.status === 'revealed' ||
      (activePoll && activePoll.status === 'closed') ||
      roomState.wheelGameState?.status === 'winner_declared' ||
      roomState.balloonGameState?.status === 'game_over' ||
      roomState.speedTrapState?.status === 'question_revealed' ||
      roomState.speedTrapState?.status === 'game_over' ||
      roomState.musicBingoState?.status === 'winner_declared'
    ) {
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.5 },
        colors: ['#f59e0b', '#d946ef', '#10b981', '#06b6d4', '#e11d48'],
      });
    }
  }, [
    triviaState.status,
    activePoll?.status,
    roomState.wheelGameState?.status,
    roomState.balloonGameState?.status,
    roomState.speedTrapState?.status,
    roomState.musicBingoState?.status,
  ]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const sortedLeaderboard = [...leaderboard].sort((a, b) => b.score - a.score);

  const remainingSec =
    triviaState.status === 'round_active'
      ? Math.max(0, Math.ceil((triviaState.endsAt - Date.now()) / 1000))
      : triviaState.durationSec;

  return (
    <div className="relative min-h-[calc(100vh-140px)] w-full bg-neutral-950 rounded-3xl border border-neutral-800 p-6 md:p-10 flex flex-col justify-between overflow-hidden shadow-2xl">
      {/* Background Animated Atmosphere Glow */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-fuchsia-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

      {/* FULL STAGE WEBCAM LIVE BACKGROUND (when full_stage_background mode enabled) */}
      {effectiveRole !== 'stage_cam' &&
        effectiveShowWebcam &&
        webcamCfg?.enabled &&
        webcamCfg?.broadcastToAudience &&
        webcamCfg.displayMode === 'full_stage_background' && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 opacity-30 transition-opacity duration-700">
          {webcamCfg.sourceType === 'url_stream' && webcamCfg.streamUrl ? (
            <video
              src={webcamCfg.streamUrl}
              autoPlay
              playsInline
              muted
              loop
              className="w-full h-full object-cover"
              style={{
                filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
              }}
            />
          ) : (
            <video
              ref={stageCamVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
              style={{
                filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/60 to-transparent" />
        </div>
      )}

      {/* FLOATING CORNER PICTURE-IN-PICTURE (PiP) STAGE CAM */}
      {effectiveRole !== 'stage_cam' &&
        effectiveShowWebcam &&
        webcamCfg?.enabled &&
        webcamCfg?.broadcastToAudience &&
        webcamCfg.displayMode === 'pip_corner' && (
        <div
          className={`absolute z-30 transition-all duration-300 shadow-2xl rounded-2xl overflow-hidden border-2 border-fuchsia-500/70 bg-neutral-950 ${
            webcamCfg.pipPosition === 'top_left'
              ? 'top-24 left-8'
              : webcamCfg.pipPosition === 'top_right'
              ? 'top-24 right-8'
              : webcamCfg.pipPosition === 'bottom_left'
              ? 'bottom-24 left-8'
              : 'bottom-24 right-8'
          } ${
            webcamCfg.pipSize === 'small'
              ? 'w-60 h-36'
              : webcamCfg.pipSize === 'large'
              ? 'w-96 h-56'
              : 'w-80 h-48'
          }`}
        >
          {webcamCfg.sourceType === 'url_stream' && webcamCfg.streamUrl ? (
            <video
              src={webcamCfg.streamUrl}
              autoPlay
              playsInline
              muted={webcamCfg.audioMuted}
              loop
              className="w-full h-full object-cover"
              style={{
                filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
              }}
            />
          ) : (
            <video
              ref={stageCamVideoRef}
              autoPlay
              playsInline
              muted={webcamCfg.audioMuted}
              className="w-full h-full object-cover"
              style={{
                filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
              }}
            />
          )}

          {/* PiP Overlay Badges */}
          <div className="absolute top-2 left-2 flex items-center gap-1.5 pointer-events-none">
            <span className="px-2 py-0.5 rounded-full bg-rose-600/90 text-white font-mono text-[9px] font-black tracking-wider flex items-center gap-1 shadow-md">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              <span>LIVE CAM</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-neutral-900/80 text-cyan-300 font-mono text-[9px] font-bold border border-neutral-700/80 backdrop-blur-sm">
              {webcamCfg.sourceType === 'obs_virtual_cam'
                ? 'OBS STAGE'
                : webcamCfg.sourceType === 'url_stream'
                ? 'IP CAM'
                : 'STAGE CAM'}
            </span>
          </div>

          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
            <span className="px-2 py-0.5 rounded-md bg-neutral-950/80 text-amber-300 text-[9px] font-bold border border-neutral-800">
              {roomState.activeVenue?.name || 'Main Stage'}
            </span>
            {!webcamCfg.audioMuted && (
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9px] font-bold flex items-center gap-1">
                <Volume2 className="w-2.5 h-2.5" /> MIC
              </span>
            )}
          </div>
        </div>
      )}

      {/* Floating Reaction Emojis Canvas */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {localReactions.map((r, i) => (
          <div
            key={r.id + i}
            className="absolute bottom-10 animate-floatUp text-4xl select-none"
            style={{
              left: `${15 + (i * 12) % 75}%`,
              animationDuration: '3s',
            }}
          >
            {r.emoji}
          </div>
        ))}
      </div>

      {/* HOST BROADCAST SPECIALS / ANNOUNCEMENT TICKER */}
      {effectiveShowTicker && roomState.activeAnnouncement && (
        <div className="z-20 mb-4 p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-neutral-900 to-amber-500/20 border border-amber-500/50 shadow-lg flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-2.5 py-1 rounded-xl bg-amber-500 text-black text-xs font-black uppercase tracking-wider shrink-0 animate-pulse">
              {roomState.activeAnnouncement.category === 'specials' ? '🍸 VENUE SPECIAL' : '📢 HOST ALERT'}
            </span>
            <span className="text-sm md:text-base font-extrabold text-amber-200 truncate">
              {roomState.activeAnnouncement.text}
            </span>
          </div>
          <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest hidden sm:inline shrink-0">
            LIVE TICKER
          </span>
        </div>
      )}

      {/* VIRTUAL HOST AUDIBLE ANNOUNCEMENT BANNER */}
      {virtualHostSpeech && (
        <div className="z-30 mb-4 p-4 rounded-2xl bg-gradient-to-r from-purple-950 via-neutral-900 to-fuchsia-950 border-2 border-purple-500/70 shadow-2xl shadow-purple-900/60 flex items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-fuchsia-500 flex items-center justify-center text-white shrink-0 shadow-lg shadow-purple-500/40">
              <Mic2 className="w-5 h-5 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-300 border border-purple-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-purple-300 animate-spin" />
                  Virtual Host MC
                </span>
                <span className="flex items-center gap-0.5">
                  <span className="w-1 h-2 bg-purple-400 rounded-full animate-pulse" />
                  <span className="w-1 h-3.5 bg-fuchsia-400 rounded-full animate-pulse delay-75" />
                  <span className="w-1 h-2 bg-pink-400 rounded-full animate-pulse delay-150" />
                  <span className="w-1 h-4 bg-purple-300 rounded-full animate-pulse delay-100" />
                </span>
              </div>
              <p className="text-sm md:text-base font-extrabold text-white leading-snug drop-shadow truncate sm:whitespace-normal">
                "{virtualHostSpeech.text}"
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-purple-500/20 text-purple-300 text-[10px] font-mono uppercase tracking-wider hidden sm:block shrink-0">
            DYNAMIC TALKOVER DUCKED
          </span>
        </div>
      )}

      {/* STAGE HEADER BAR */}
      <div className="flex items-center justify-between z-10 pb-6 border-b border-neutral-800/80">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center shadow-lg shadow-fuchsia-500/30 text-white shrink-0">
            <Radio className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight font-display">
                {roomState.activeVenue?.name || 'STAGE BROADCAST'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-xs font-bold uppercase tracking-wider animate-pulse flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> LIVE
              </span>
              {(effectiveRole !== 'mixed_auto' || effectiveLabel) && (
                <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${roleMeta.badgeClass}`}>
                  {effectiveLabel ? `${effectiveLabel} · ` : ''}
                  {roleMeta.shortLabel}
                </span>
              )}
              {roomState.activeVenue && (
                <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  📍 {roomState.activeVenue.city || 'ARENA'}
                </span>
              )}
              {roomState.autopilotConfig?.enabled && (
                <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-ping" />
                  AUTOPILOT ENGAGED
                </span>
              )}
              {roomState.autopilotConfig?.virtualHost?.enabled && (
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-purple-400" />
                  VIRTUAL MC ({roomState.autopilotConfig.virtualHost.voicePersona.replace('_', ' ').toUpperCase()})
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-neutral-400">
              Host: <span className="text-fuchsia-400 font-semibold">{roomState.hostName}</span> • Mode:{' '}
              <span className="uppercase text-amber-400 font-bold">
                {effectiveRole === 'mixed_auto' ? activeMode : roleMeta.shortLabel}
              </span>
              {roomState.activeVenue?.address && (
                <span className="text-neutral-500"> • {roomState.activeVenue.address}</span>
              )}
            </p>
          </div>
        </div>

        {/* Room Connect Code, Venue Clock & Fullscreen */}
        <div className="flex items-center gap-3">
          {/* Quick Inline Assignable Tab Dropdown on Dedicated Output Windows */}
          {isPopoutWindow && (
            <select
              value={effectiveRole}
              onChange={(e) => setEffectiveRole(e.target.value as StageOutputRole)}
              className="hidden md:block bg-neutral-900 border border-neutral-700 hover:border-cyan-500/60 rounded-xl px-2.5 py-2 text-xs font-bold text-neutral-200 outline-none cursor-pointer max-w-[230px]"
              title="Switch which tab or feed is assigned to this monitor"
            >
              {OUTPUT_ROLE_GROUPS.map((groupName) => (
                <optgroup key={groupName} label={groupName}>
                  {STAGE_OUTPUT_ROLES.filter((r) => r.group === groupName && r.id !== 'tiktok_916').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.shortLabel}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}

          {/* Venue Time Clock Badge */}
          <div className="hidden sm:flex items-center gap-2 bg-neutral-900 border border-amber-500/40 px-3.5 py-2 rounded-2xl">
            <Clock className="w-5 h-5 text-amber-400" />
            <div className="text-left">
              <span className="block text-[10px] uppercase font-bold text-neutral-400">Venue Time</span>
              <span className="text-sm md:text-base font-mono font-extrabold text-amber-300">
                {new Date(Date.now() + (roomState.venueTimeOffsetMs || 0)).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 px-3.5 py-2 rounded-2xl">
            <QrCode className="w-5 h-5 text-fuchsia-400" />
            <div className="text-left">
              <span className="block text-[10px] uppercase font-bold text-neutral-400">Join On Phone</span>
              <span className="text-sm md:text-base font-mono font-extrabold text-amber-400 tracking-wider">
                ROOM #{roomCode}
              </span>
            </div>
          </div>

          {/* POP OUT / VIDEO OUTPUTS BUTTON */}
          {!isPopoutWindow && (
            <button
              onClick={handleOpenScreenDetails}
              className="py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-neutral-950 font-black text-xs shadow-lg shadow-amber-500/30 flex items-center gap-1.5 transition active:scale-95 cursor-pointer shrink-0"
              title="Open Multi-Output Video Settings to launch Karaoke & Games on separate monitors"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden md:inline">{onOpenVideoSettings ? 'Video Outputs' : 'Pop Out Screen'}</span>
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            className="p-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white transition cursor-pointer"
            title="Toggle Stage Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* MULTI-DISPLAY OUTPUT SELECTOR MODAL */}
      {showDisplaySelector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-neutral-900 border-2 border-amber-500/60 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 relative">
            <button
              onClick={() => setShowDisplaySelector(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-black text-2xl border border-amber-500/40">
                <Monitor className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-black text-white font-display">
                  Stage Display Output Manager
                </h3>
                <p className="text-xs text-neutral-400">
                  Select a physical display monitor, projector, or TV output to launch the borderless stage screen.
                </p>
              </div>
            </div>

            {screensList.length > 0 ? (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 block">
                  Detected Hardware Monitors ({screensList.length}):
                </span>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {screensList.map((sc, idx) => (
                    <div
                      key={sc.id || idx}
                      onClick={() => handlePopoutWindow(sc)}
                      className="p-3.5 rounded-2xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-500/60 flex items-center justify-between gap-3 transition cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-700 flex items-center justify-center text-amber-400 font-black text-sm group-hover:bg-amber-500 group-hover:text-black transition">
                          #{idx + 1}
                        </div>
                        <div>
                          <span className="text-xs font-bold text-white block">
                            {sc.label || `Display Monitor #${idx + 1}`} {sc.isPrimary ? '(Primary Laptop)' : '(External Display)'}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-400 block">
                            {sc.width}x{sc.height} px • {sc.isInternal ? 'Built-in Display' : 'HDMI / DisplayPort Output'}
                          </span>
                        </div>
                      </div>

                      <button className="py-1.5 px-3 rounded-xl bg-amber-500 group-hover:bg-amber-400 text-neutral-950 font-black text-xs transition">
                        Launch Here ↗
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3 text-center">
                <p className="text-xs text-neutral-300">
                  Click below to open the Stage Display in a standalone popout window. You can drag and position it on any secondary monitor, projector, or TV screen!
                </p>
                <button
                  onClick={() => handlePopoutWindow()}
                  className="py-3 px-6 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-neutral-950 font-black text-xs shadow-xl flex items-center gap-2 mx-auto transition cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" /> Open Popout Window Now
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
              <span>💡 Tip: Press F11 on target screen for full screen</span>
              <button
                onClick={() => setShowDisplaySelector(false)}
                className="py-1.5 px-3 rounded-xl bg-neutral-800 text-neutral-300 hover:text-white transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE MAIN BODY: DYNAMIC MODE DISPLAY (MULTI-OUTPUT ROLE AWARE) */}
      <div className="my-auto py-8 z-10">
        {/* DEDICATED STAGE CAM OUTPUT MODE */}
        {effectiveRole === 'stage_cam' ? (
          <div className="max-w-7xl mx-auto space-y-4 animate-fadeIn">
            <div className="relative w-full aspect-video rounded-3xl overflow-hidden bg-black border-2 border-rose-500/50 shadow-2xl flex items-center justify-center">
              {webcamCfg?.enabled ? (
                webcamCfg.sourceType === 'url_stream' && webcamCfg.streamUrl ? (
                  <video
                    src={webcamCfg.streamUrl}
                    autoPlay
                    playsInline
                    muted={stageVdjMuted}
                    loop
                    className="w-full h-full object-cover"
                    style={{
                      filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                      transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
                    }}
                  />
                ) : (
                  <video
                    ref={stageCamVideoRef}
                    autoPlay
                    playsInline
                    muted={stageVdjMuted}
                    className="w-full h-full object-cover"
                    style={{
                      filter: WEBCAM_STAGE_FILTERS[webcamCfg.activeFilter]?.css || 'none',
                      transform: webcamCfg.isMirrored ? 'scaleX(-1)' : 'none',
                    }}
                  />
                )
              ) : (
                <div className="text-center p-8 space-y-3">
                  <Camera className="w-12 h-12 text-rose-400 mx-auto" />
                  <h3 className="text-2xl font-black text-white font-display">STAGE CAM STANDBY</h3>
                  <p className="text-sm text-neutral-400 max-w-md mx-auto">
                    Enable your USB webcam, OBS Virtual Camera, or IP Stream from the Host Deck Stage Cam monitor to feed this display live.
                  </p>
                </div>
              )}

              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
                <span className="px-3.5 py-1.5 rounded-xl bg-neutral-950/85 border border-rose-500/40 text-rose-300 text-xs font-black uppercase tracking-wider">
                  LIVE STAGE CAM · {roomState.activeVenue?.name || 'Main Stage'}
                </span>
                <span className="px-3.5 py-1.5 rounded-xl bg-neutral-950/85 border border-neutral-700 text-cyan-300 font-mono text-sm font-black tracking-widest">
                  ROOM #{roomCode}
                </span>
              </div>
            </div>
          </div>
        ) : effectiveRole === 'queue_leaderboard' ? (
          /* DEDICATED SINGER QUEUE & LEADERBOARD BOARD */
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
            <div className="lg:col-span-7 p-6 rounded-3xl bg-neutral-900/90 border border-fuchsia-500/35 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-fuchsia-600/20 border border-fuchsia-500/40 text-fuchsia-300 flex items-center justify-center">
                    <Mic2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-black text-white font-display">KARAOKE ROTATION</h2>
                    <p className="text-xs text-neutral-400">Scan QR or enter Room #{roomCode} to request your song</p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300 font-mono text-xs font-bold">
                  {songQueue.length} In Queue
                </span>
              </div>

              {currentSong ? (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-fuchsia-950/70 via-neutral-950 to-amber-950/40 border border-fuchsia-500/50 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">NOW SINGING</span>
                    <div className="text-xl md:text-2xl font-black text-white truncate">{currentSong.songTitle}</div>
                    <div className="text-sm text-neutral-300 truncate">{currentSong.artist}</div>
                  </div>
                  <div className="px-4 py-2 rounded-xl bg-neutral-950 border border-fuchsia-500/40 text-right shrink-0">
                    <span className="text-[10px] uppercase text-neutral-400 block">Performer</span>
                    <span className="text-base font-black text-fuchsia-300">{currentSong.singerName}</span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-neutral-950 border border-dashed border-neutral-800 text-center text-sm text-neutral-400">
                  Stage open — submit your song from your phone!
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-neutral-400">Up Next Singers</div>
                {songQueue.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">No songs queued yet — be the first up!</p>
                ) : (
                  <div className="space-y-2">
                    {songQueue.slice(0, 8).map((song, idx) => (
                      <div
                        key={song.id}
                        className="px-4 py-3 rounded-2xl bg-neutral-950/90 border border-neutral-800 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-neutral-900 border border-neutral-700 text-cyan-300 font-mono text-xs font-black flex items-center justify-center shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">{song.songTitle}</div>
                            <div className="text-xs text-neutral-400 truncate">{song.artist}</div>
                          </div>
                        </div>
                        <span className="px-3 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-bold text-fuchsia-300 shrink-0">
                          {song.singerName}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 p-6 rounded-3xl bg-neutral-900/90 border border-amber-500/35 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-black text-white font-display">TONIGHT&apos;S LEADERS</h2>
                    <p className="text-xs text-neutral-400">Trivia, Bingo, Speed Trap &amp; Stage Points</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {sortedLeaderboard.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-8 text-center">
                    Join Room #{roomCode} to start earning venue points!
                  </p>
                ) : (
                  sortedLeaderboard.slice(0, 10).map((player, idx) => (
                    <div
                      key={player.playerId}
                      className="px-4 py-2.5 rounded-2xl bg-neutral-950/90 border border-neutral-800 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-black'
                              : idx === 1
                                ? 'bg-neutral-300 text-black'
                                : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-neutral-900 text-neutral-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-sm font-bold text-white truncate">{player.username}</span>
                      </div>
                      <span className="font-mono text-sm font-black text-amber-400 shrink-0">
                        {player.score.toLocaleString()} pts
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : effectiveRole === 'tab_leaderboard' ? (
          /* DEDICATED VENUE LEADERBOARD & STANDINGS TAB */
          <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
            <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-950/50 via-neutral-900 to-fuchsia-950/35 border border-amber-500/40 shadow-2xl flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl md:text-3xl font-black text-white font-display tracking-tight">
                    TONIGHT&apos;S VENUE LEADERBOARD
                  </h2>
                  <p className="text-xs md:text-sm text-neutral-300">
                    Live rankings across Crowd Trivia, Speed Trap, Singer Bingo, 12 Balloons &amp; Stage Points
                  </p>
                </div>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-neutral-950 border border-neutral-800 text-right">
                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Join &amp; Compete</span>
                <span className="text-lg font-mono font-black text-cyan-300 tracking-widest">ROOM #{roomCode}</span>
              </div>
            </div>

            {sortedLeaderboard.length === 0 ? (
              <div className="p-10 rounded-3xl bg-neutral-900/75 border border-neutral-800 text-center text-neutral-400">
                No scores posted yet tonight — join Room #{roomCode} on your phone to claim the #1 spot!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {sortedLeaderboard.slice(0, 12).map((player, idx) => (
                  <div
                    key={player.playerId}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                      idx === 0
                        ? 'bg-gradient-to-r from-amber-500/20 via-neutral-900 to-neutral-900 border-amber-400/60 shadow-lg'
                        : 'bg-neutral-900/90 border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl text-sm font-black flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-black'
                            : idx === 1
                              ? 'bg-neutral-300 text-black'
                              : idx === 2
                                ? 'bg-amber-700 text-white'
                                : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-base font-black text-white truncate">{player.username}</div>
                        {player.streak > 1 && (
                          <div className="text-[11px] text-orange-400 font-bold flex items-center gap-1">
                            <Flame className="w-3 h-3 fill-current" />
                            <span>{player.streak}x Hot Streak</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-xl font-black text-amber-400 shrink-0">
                      {player.score.toLocaleString()} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : /* UNIFIED BIG SCREEN VIDEO WINDOW (BOTH VDJ OFFICIAL MUSIC VIDEOS & LIVE KARAOKE) */
        isStageVideoActive && unifiedStageVideo ? (
          <div className="max-w-7xl mx-auto space-y-4 animate-fadeIn">
            <div
              className={`relative w-full aspect-video rounded-3xl overflow-hidden bg-black border-2 shadow-2xl ${
                unifiedStageVideo.mode === 'karaoke'
                  ? 'border-fuchsia-500/60 shadow-fuchsia-950/50'
                  : 'border-violet-500/50 shadow-violet-950/50'
              }`}
            >
              {isStageVideoDirectFile ? (
                <video
                  ref={stageDirectVideoRef}
                  className="w-full h-full object-contain bg-black"
                  playsInline
                  muted={stageVdjMuted}
                />
              ) : (
                <div ref={stageVdjMountRef} className="w-full h-full" />
              )}

              {/* Top-Right TV Audio Mute/Unmute Toggle */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStageVdjMuted((m) => !m)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 backdrop-blur-md cursor-pointer transition whitespace-nowrap shrink-0 ${
                    stageVdjMuted
                      ? 'bg-neutral-950/80 border-neutral-700 text-neutral-200 hover:text-white'
                      : unifiedStageVideo.mode === 'karaoke'
                        ? 'bg-fuchsia-600/90 border-fuchsia-400 text-white'
                        : 'bg-violet-600/90 border-violet-400 text-white'
                  }`}
                  title="Stage TV defaults to muted so it never echoes with DJ booth audio. Click to enable TV speakers."
                >
                  {stageVdjMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{stageVdjMuted ? 'TV Audio Muted' : 'TV Audio Live'}</span>
                </button>
              </div>

              {/* Subtle Lower-Third Now Playing Bar (Mode-Aware: Karaoke vs VDJ Music Video) */}
              <div className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-6 pt-10 pb-5 flex flex-wrap items-end justify-between gap-4 pointer-events-none">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {unifiedStageVideo.mode === 'karaoke' ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-fuchsia-600/90 text-white text-[10px] font-black uppercase tracking-wider">
                          <Mic2 className="w-3 h-3" />
                          Karaoke Live Stage
                        </span>
                        {unifiedStageVideo.singerName && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-cyan-950/85 border border-cyan-500/40 text-cyan-200 text-[10px] font-bold">
                            Performer: {unifiedStageVideo.singerName}
                          </span>
                        )}
                        {Boolean(unifiedStageVideo.keyShift) && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono font-bold">
                            Key {unifiedStageVideo.keyShift! > 0 ? `+${unifiedStageVideo.keyShift}` : unifiedStageVideo.keyShift}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-violet-600/85 text-white text-[10px] font-black uppercase tracking-wider">
                          <Film className="w-3 h-3" />
                          VDJ Live Stage
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          Official Release Video
                        </span>
                      </>
                    )}
                    {!unifiedStageVideo.isPlaying && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold uppercase">
                        Paused
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight truncate">
                    {unifiedStageVideo.title}
                  </h2>
                  <p className="text-sm md:text-base font-semibold text-neutral-300 truncate">
                    {unifiedStageVideo.artist}
                    {unifiedStageVideo.channelLabel ? ` · ${unifiedStageVideo.channelLabel}` : ''}
                  </p>
                </div>

                <div className="px-4 py-2 rounded-2xl bg-neutral-950/85 border border-neutral-700/80 text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                    Join Room / Request Songs
                  </span>
                  <span className="text-lg font-mono font-black text-cyan-300 tracking-widest">
                    #{roomCode}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Up-Next Karaoke Queue Strip beneath the Unified Stage Video Window */}
            {unifiedStageVideo.mode === 'karaoke' && songQueue.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-300">
                <span className="uppercase font-black text-fuchsia-400 tracking-wider">Up Next:</span>
                {songQueue.slice(0, 3).map((song, i) => (
                  <span
                    key={song.id}
                    className="px-3 py-1 rounded-xl bg-neutral-900/90 border border-neutral-800 text-neutral-200 font-semibold"
                  >
                    #{i + 1} {song.songTitle} ({song.singerName})
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : allowBingoFeed && roomState.musicBingoState && (roomState.musicBingoState.status !== 'idle' || activeMode === 'music_bingo' || effectiveRole === 'tab_music_bingo') ? (
          <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
            {(() => {
              const mb = roomState.musicBingoState!;
              const currentSong = mb.currentSong;
              const bingoLetters: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];

              return (
                <div className="space-y-6">
                  {/* Top Header Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-3xl bg-neutral-900/95 border-2 border-pink-500/40 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-pink-500 via-rose-500 to-purple-600 flex items-center justify-center text-white font-black shadow-lg shadow-pink-500/30 text-3xl">
                        🎶
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-2xl md:text-3xl font-black text-white font-display tracking-tight">
                            SINGER BINGO JACKPOT LIVE
                          </h2>
                          <span className="px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-pink-500/20 text-pink-300 border border-pink-500/40">
                            Round {mb.roundNumber} • {mb.currentTheme?.name}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          Everyone gets 1 FREE Card in Room #{roomCode} • Extra Cards 200 Pts • 1,000 Pts BINGO Prize
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="px-4 py-2 rounded-2xl bg-neutral-950 border border-neutral-800 text-center">
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                          Tracks Called
                        </span>
                        <span className="text-xl md:text-2xl font-mono font-black text-pink-400">
                          {mb.calledSongs.length} / {mb.currentTheme?.tracks?.length || 0}
                        </span>
                      </div>
                      <div className="px-4 py-2 rounded-2xl bg-neutral-950 border border-neutral-800 text-center">
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                          Winners Tonight
                        </span>
                        <span className="text-xl md:text-2xl font-mono font-black text-amber-400">
                          {mb.roundWinners.length}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* SPOTLIGHT: CURRENT CALLED SONG */}
                  {currentSong ? (
                    <div className="p-8 rounded-3xl bg-gradient-to-r from-pink-950/80 via-purple-950/70 to-neutral-950 border-2 border-pink-500/60 shadow-2xl text-center space-y-4 relative overflow-hidden">
                      <div className="inline-flex items-center gap-3 px-5 py-2 rounded-full bg-neutral-950 border border-pink-500/40 text-xs font-black uppercase tracking-wider text-pink-300">
                        <span className="w-2.5 h-2.5 rounded-full bg-pink-400 animate-ping" />
                        <span>NOW PLAYING ON STAGE (CALL #{currentSong.callNumber})</span>
                      </div>

                      <div className="flex flex-col md:flex-row items-center justify-center gap-6">
                        <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-pink-500 to-purple-600 flex flex-col items-center justify-center text-white font-black shadow-2xl shadow-pink-900/60 shrink-0">
                          <span className="text-xs uppercase tracking-widest text-pink-200">LETTER</span>
                          <span className="text-4xl leading-none">{currentSong.letter}</span>
                        </div>

                        <div className="text-center md:text-left space-y-1">
                          <h1 className="text-3xl md:text-5xl font-black text-white font-display tracking-tight leading-tight">
                            {currentSong.title}
                          </h1>
                          <p className="text-xl md:text-2xl font-extrabold text-pink-300">
                            {currentSong.artist}
                          </p>
                          {currentSong.audioHint && (
                            <p className="text-xs md:text-sm text-neutral-300 italic pt-1">
                              💡 Acoustic Clue: "{currentSong.audioHint}"
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 rounded-3xl bg-neutral-900/60 border border-dashed border-neutral-800 text-center text-neutral-400 space-y-2">
                      <p className="text-xl font-bold text-white">Singer Bingo Jackpot Round {mb.roundNumber} is Ready</p>
                      <p className="text-sm">
                        Guests: Open the guest tab on your phone to generate your free 5x5 card! The host is getting the first track ready!
                      </p>
                    </div>
                  )}

                  {/* WINNER ALERT BANNER IF BINGO IS HIT */}
                  {mb.roundWinners.length > 0 && (
                    <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/20 via-pink-500/20 to-purple-500/20 border-2 border-amber-400 shadow-2xl flex flex-wrap items-center justify-between gap-4 animate-bounce">
                      <div className="flex items-center gap-4">
                        <span className="text-4xl">👑</span>
                        <div>
                          <span className="text-xs font-black uppercase tracking-wider text-amber-300 block">
                            OFFICIAL SINGER BINGO JACKPOT WINNER!
                          </span>
                          <h3 className="text-xl md:text-2xl font-black text-white">
                            {mb.roundWinners[0].playerUsername} hit a verified{' '}
                            <span className="text-amber-400 uppercase">
                              {mb.roundWinners[0].pattern.replace('_', ' ')}
                            </span>
                            !
                          </h3>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-2xl font-black text-amber-300 block font-mono">
                          +{mb.roundWinners[0].pointsAwarded || 1000} PTS
                        </span>
                        <span className="text-xs text-neutral-300">Venue Points Won</span>
                      </div>
                    </div>
                  )}

                  {/* 5-COLUMN B-I-N-G-O CALLED SONGS BOARD */}
                  <div className="p-5 rounded-3xl bg-neutral-900/80 border border-neutral-800 shadow-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-neutral-400">
                        Live Called Tracks Matrix ({mb.calledSongs.length} Tracks)
                      </span>
                      <span className="text-xs text-pink-400 font-bold">
                        Scan your mobile card to daub matching tracks
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-3">
                      {bingoLetters.map((colLetter) => {
                        const colSongs = mb.calledSongs.filter((c) => c.letter === colLetter);
                        return (
                          <div
                            key={colLetter}
                            className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 flex flex-col"
                          >
                            <div className="text-center pb-2 border-b border-neutral-800 font-black text-2xl text-pink-400 font-display">
                              {colLetter}
                              <span className="text-[10px] font-sans font-normal text-neutral-500 block">
                                {colSongs.length} called
                              </span>
                            </div>

                            <div className="mt-2.5 space-y-2 max-h-52 overflow-y-auto pr-1">
                              {colSongs.length === 0 ? (
                                <span className="text-xs text-neutral-600 block text-center py-4">None</span>
                              ) : (
                                colSongs.map((c) => (
                                  <div
                                    key={c.songId}
                                    className="p-2 rounded-xl bg-neutral-900/90 border border-neutral-800 text-left"
                                  >
                                    <div className="text-xs font-bold text-white truncate" title={c.title}>
                                      {c.title}
                                    </div>
                                    <div className="text-[10px] text-pink-300 truncate" title={c.artist}>
                                      {c.artist}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : allowSpeedTrapFeed && roomState.speedTrapState && (roomState.speedTrapState.status !== 'idle' || activeMode === 'speed_trap' || effectiveRole === 'tab_speed_trap') ? (
          <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
            {/* SPEED TRAP HEADER & DECAYING POINT POOL TICKER */}
            {(() => {
              const st = roomState.speedTrapState!;
              const elapsedMs = Math.max(0, liveNow - st.startedAt);
              const elapsedSec = elapsedMs / 1000;
              const currentPointPool =
                st.status === 'question_active'
                  ? Math.max(250, Math.round(st.startingPoints - elapsedSec * st.decayPerSecond))
                  : st.startingPoints;
              const remainingSeconds =
                st.status === 'question_active'
                  ? Math.max(0, Math.ceil((st.endsAt - liveNow) / 1000))
                  : st.durationSec;
              const progressPercent =
                st.status === 'question_active'
                  ? Math.min(100, Math.max(0, ((st.endsAt - liveNow) / (st.durationSec * 1000)) * 100))
                  : 100;

              const fastestBuzzer = st.submissions
                .filter((s) => s.isCorrect && s.questionType === st.currentQuestionType)
                .sort((a, b) => a.timeElapsedMs - b.timeElapsedMs)[0];

              const currentQuestionSubmissions = st.submissions.filter(
                (s) => s.questionType === st.currentQuestionType
              );

              return (
                <div className="space-y-6">
                  {/* Top Bar: Title & Game Mode Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-5 rounded-3xl bg-neutral-900/95 border-2 border-amber-500/30 shadow-2xl backdrop-blur-md">
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-yellow-400 flex items-center justify-center text-neutral-950 font-black shadow-lg shadow-amber-500/20 text-3xl">
                        ⚡
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-2xl md:text-3xl font-black text-white font-display tracking-tight">
                            SPEED TRAP
                          </h2>
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border flex items-center gap-1.5 ${
                              st.isFinalRound
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 animate-pulse'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                            }`}
                          >
                            <Flame className="w-3.5 h-3.5" />
                            {st.isFinalRound ? '🔥 GRAND FINALE (15S / 15,000 PTS)' : `ROUND ${st.roundNumber} OF ${st.totalRounds}`}
                          </span>
                        </div>
                        <p className="text-xs md:text-sm text-neutral-400 flex items-center gap-2">
                          <span>Name That Tune • Real-Time Decaying Point Pool</span>
                          <span className="text-neutral-600">•</span>
                          <span className="text-amber-400 font-semibold font-mono">
                            -{st.decayPerSecond} pts/sec
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Live Decaying Point Pool Radar Display */}
                    <div className="flex items-center gap-4">
                      <div className="px-5 py-3 rounded-2xl bg-neutral-950 border border-amber-500/40 text-right shadow-inner">
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                          Live Point Pool
                        </span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl md:text-3xl font-mono font-black text-amber-400 tracking-tight">
                            {currentPointPool.toLocaleString()}
                          </span>
                          <span className="text-xs font-bold text-amber-500/80">PTS</span>
                        </div>
                      </div>

                      <div className="px-4 py-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-center min-w-[90px]">
                        <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                          Clock
                        </span>
                        <span
                          className={`text-2xl md:text-3xl font-mono font-black ${
                            remainingSeconds <= 3 ? 'text-red-400 animate-ping' : 'text-cyan-400'
                          }`}
                        >
                          {remainingSeconds}s
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Progress Countdown Bar */}
                  {st.status === 'question_active' && (
                    <div className="w-full bg-neutral-900 h-2.5 rounded-full overflow-hidden border border-neutral-800">
                      <div
                        className={`h-full transition-all duration-100 ease-linear ${
                          remainingSeconds <= 3
                            ? 'bg-gradient-to-r from-red-600 to-rose-500 animate-pulse'
                            : 'bg-gradient-to-r from-amber-500 via-rose-500 to-yellow-400'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  )}

                  {/* QUESTION BANNER & CATEGORY */}
                  <div className="p-8 rounded-3xl bg-neutral-900/90 border border-neutral-800 shadow-2xl text-center space-y-3 relative overflow-hidden">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-neutral-950 border border-neutral-700 text-xs font-black uppercase tracking-wider text-amber-300">
                      {st.currentQuestionType === 'song_title' && (
                        <>
                          <Music className="w-4 h-4 text-cyan-400" />
                          <span>Question 1: Track Song Title</span>
                        </>
                      )}
                      {st.currentQuestionType === 'artist' && (
                        <>
                          <Mic2 className="w-4 h-4 text-fuchsia-400" />
                          <span>Question 2: Performing Artist / Band</span>
                        </>
                      )}
                      {st.currentQuestionType === 'release_year' && (
                        <>
                          <Calendar className="w-4 h-4 text-emerald-400" />
                          <span>Final Round Question: Year of Release</span>
                        </>
                      )}
                      {st.currentQuestionType === 'country_of_origin' && (
                        <>
                          <Globe className="w-4 h-4 text-blue-400" />
                          <span>Final Round Question: Origin Country</span>
                        </>
                      )}
                    </div>

                    <h1 className="text-2xl md:text-4xl font-black text-white font-display leading-tight">
                      {st.currentQuestionType === 'song_title' && 'Name That Song Title!'}
                      {st.currentQuestionType === 'artist' && 'Who is the Artist or Band?'}
                      {st.currentQuestionType === 'release_year' && 'What Year was this Hit Released?'}
                      {st.currentQuestionType === 'country_of_origin' && 'What Country Did this Band Originate From?'}
                    </h1>

                    {st.currentSong?.audioHint && (
                      <div className="pt-2 flex items-center justify-center gap-2 text-xs text-neutral-400">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                        <span>Acoustic Clue:</span>
                        <span className="text-neutral-200 italic font-medium">
                          "{st.currentSong.audioHint}"
                        </span>
                        <span className="px-2 py-0.5 rounded bg-neutral-800 text-[10px] font-mono text-cyan-300">
                          {st.currentSong.genre}
                        </span>
                      </div>
                    )}

                    {/* Fastest Responders Live Callout */}
                    {fastestBuzzer && (
                      <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold animate-fadeIn">
                        <Zap className="w-3.5 h-3.5 text-emerald-400 fill-current" />
                        <span>Fastest Buzzer:</span>
                        <strong className="text-white">{fastestBuzzer.username}</strong>
                        <span className="font-mono text-emerald-200">
                          ({(fastestBuzzer.timeElapsedMs / 1000).toFixed(2)}s • +{fastestBuzzer.pointsAwarded} pts)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 4 GIANT MULTIPLE CHOICE CROWD CARDS */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {st.currentQuestionOptions.map((opt, idx) => {
                      const letter = OPTION_LETTERS[idx];
                      const isCorrect = String(opt) === String(st.correctAnswer);
                      const isRevealed = st.status === 'question_revealed' || st.status === 'round_recap' || st.status === 'game_over';

                      // Count how many players locked in this option
                      const lockedCount = currentQuestionSubmissions.filter(
                        (s) => String(s.selectedOption) === String(opt)
                      ).length;

                      return (
                        <div
                          key={idx}
                          className={`relative overflow-hidden p-6 rounded-3xl border-2 transition-all flex items-center justify-between gap-4 shadow-xl ${
                            isRevealed
                              ? isCorrect
                                ? 'bg-gradient-to-r from-emerald-950/80 via-emerald-900/60 to-emerald-950/80 border-emerald-400 text-white shadow-emerald-500/20 scale-[1.02] ring-2 ring-emerald-400/50'
                                : 'bg-neutral-900/40 border-neutral-800 text-neutral-500 opacity-60'
                              : 'bg-neutral-900/90 border-neutral-800 text-white hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <span
                              className={`w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-black shrink-0 transition ${
                                isRevealed && isCorrect
                                  ? 'bg-emerald-500 text-neutral-950 shadow-lg shadow-emerald-500/30'
                                  : 'bg-neutral-800 border border-neutral-700 text-white'
                              }`}
                            >
                              {isRevealed && isCorrect ? <Check className="w-6 h-6 stroke-[3]" /> : letter}
                            </span>
                            <div className="min-w-0">
                              <span
                                className={`text-xl md:text-2xl font-bold truncate block ${
                                  isRevealed && isCorrect ? 'text-emerald-200' : 'text-white'
                                }`}
                              >
                                {opt}
                              </span>
                              {isRevealed && isCorrect && (
                                <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider block">
                                  ✓ Verified Correct Answer
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Crowd Submissions Counter Badge */}
                          <div className="flex flex-col items-end shrink-0">
                            <span className="text-xs font-mono font-black text-amber-400 bg-neutral-950 px-3 py-1.5 rounded-xl border border-neutral-800">
                              {lockedCount} {lockedCount === 1 ? 'Vote' : 'Votes'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* BOTTOM ARENA FOOTER: TABLE TEAMS & TOP PLAYERS PODIUM */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
                    {/* TABLE TEAMS LIVE PODIUM (Combining up to 4 players) */}
                    <div className="lg:col-span-7 bg-neutral-900/90 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-cyan-400" />
                          <h3 className="text-sm font-black uppercase tracking-wider text-white">
                            Table Teams Leaderboard (Combined Scores)
                          </h3>
                        </div>
                        <span className="text-[10px] font-mono uppercase bg-neutral-950 px-2.5 py-1 rounded-lg border border-neutral-800 text-neutral-400">
                          Up to 4 Players / Team
                        </span>
                      </div>

                      {st.teams && st.teams.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[...st.teams]
                            .sort((a, b) => b.totalScore - a.totalScore)
                            .slice(0, 4)
                            .map((team, idx) => (
                              <div
                                key={team.id}
                                className={`p-3.5 rounded-2xl border transition-all ${
                                  idx === 0
                                    ? 'bg-amber-500/10 border-amber-500/40 shadow-md'
                                    : 'bg-neutral-950 border-neutral-800'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                                        idx === 0 ? 'bg-amber-400 text-black' : 'bg-neutral-800 text-white'
                                      }`}
                                    >
                                      #{idx + 1}
                                    </span>
                                    <span className="font-bold text-sm text-white truncate">
                                      {team.name}
                                    </span>
                                  </div>
                                  <span className="font-mono font-black text-amber-400 text-sm shrink-0">
                                    {team.totalScore.toLocaleString()} pts
                                  </span>
                                </div>
                                <div className="mt-2 text-[10px] text-neutral-400 flex items-center justify-between">
                                  <span>{team.members.length} / 4 Members</span>
                                  {team.tableNumber && <span>Table #{team.tableNumber}</span>}
                                </div>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <p className="text-xs text-neutral-500 italic py-2">
                          No table teams registered yet. Form a team on your phone to compete together!
                        </p>
                      )}
                    </div>

                    {/* TOP INDIVIDUAL CONTENDERS */}
                    <div className="lg:col-span-5 bg-neutral-900/90 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-400" />
                          <h3 className="text-sm font-black uppercase tracking-wider text-white">
                            Speed Contenders
                          </h3>
                        </div>
                        <span className="text-[10px] font-mono text-amber-400">
                          {Object.keys(st.playerScores || {}).length} Players Active
                        </span>
                      </div>

                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {Object.entries(st.playerScores || {})
                          .map(([id, p]) => ({ id, ...p }))
                          .sort((a, b) => b.score - a.score)
                          .slice(0, 5)
                          .map((player, idx) => (
                            <div
                              key={player.id}
                              className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono font-bold text-neutral-400 w-5">
                                  #{idx + 1}
                                </span>
                                <span className="font-semibold text-white truncate">
                                  {player.username}
                                </span>
                              </div>
                              <span className="font-mono font-black text-amber-300">
                                {player.score.toLocaleString()} pts
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : allowBalloonsFeed && roomState.balloonGameState && (roomState.balloonGameState.status !== 'idle' || activeMode === 'balloons' || effectiveRole === 'tab_balloons') ? (
          <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
            {/* STAGE HEADER & CONTESTANT SPOTLIGHT */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-3xl bg-neutral-900/90 border border-neutral-800 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-red-500 via-pink-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-pink-500/30 text-2xl animate-pulse">
                  🎈
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl md:text-2xl font-black text-white font-display">
                      12 VIRTUAL BALLOONS GAME
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40 text-[10px] font-black uppercase tracking-wider animate-pulse">
                      VENUE POINTS BARTER
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400">
                    Contestant: <strong className="text-amber-400">{roomState.balloonGameState.contestantName || 'Selecting Contestant...'}</strong>
                    {roomState.balloonGameState.chosenBalloonId && (
                      <span> • Locked In: <strong className="text-pink-400">{roomState.balloonGameState.balloons.find(b => b.id === roomState.balloonGameState?.chosenBalloonId)?.colorName} Balloon</strong></span>
                    )}
                  </p>
                </div>
              </div>

              {/* GAME LIMITS TRACKER */}
              <div className="flex items-center gap-2">
                <div className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Barter Offers</span>
                  <span className={`text-xs font-mono font-black ${roomState.balloonGameState.barterCount >= 3 ? 'text-red-400' : 'text-amber-400'}`}>
                    {roomState.balloonGameState.barterCount} / {roomState.balloonGameState.maxBarters}
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Keeps</span>
                  <span className={`text-xs font-mono font-black ${roomState.balloonGameState.keepCount >= 3 ? 'text-red-400' : 'text-cyan-400'}`}>
                    {roomState.balloonGameState.keepCount} / {roomState.balloonGameState.maxKeeps}
                  </span>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-center">
                  <span className="text-[9px] uppercase font-bold text-neutral-500 block">Trade</span>
                  <span className={`text-xs font-mono font-black ${roomState.balloonGameState.tradeCount >= 1 ? 'text-neutral-500' : 'text-emerald-400'}`}>
                    {roomState.balloonGameState.tradeCount >= 1 ? 'USED (1/1)' : 'READY (0/1)'}
                  </span>
                </div>
              </div>
            </div>

            {/* LIVE BARTER OFFER DISPLAY */}
            {roomState.balloonGameState.status !== 'game_over' && roomState.balloonGameState.currentPointOffer > 0 && (
              <div className="relative overflow-hidden p-6 rounded-3xl bg-gradient-to-r from-amber-950/80 via-neutral-900 to-amber-950/80 border-2 border-amber-500/70 shadow-2xl text-center space-y-2">
                <span className="text-xs font-black uppercase tracking-widest text-amber-400 flex items-center justify-center gap-2">
                  <Coins className="w-4 h-4 animate-bounce" /> CURRENT HOST VENUE POINTS BARTER OFFER
                </span>
                <div className="text-4xl md:text-6xl font-black font-mono text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400 drop-shadow-lg">
                  {roomState.balloonGameState.currentPointOffer.toLocaleString()} PTS
                </div>
                <p className="text-sm font-bold text-amber-200">
                  {roomState.balloonGameState.lastActionMessage || 'Will you KEEP your balloon, TRADE it, or TAKE THE DEAL?'}
                </p>
              </div>
            )}

            {/* TRADED BALLOON REVEAL BANNER (If a trade took place) */}
            {roomState.balloonGameState.tradedBalloonPrize && (
              <div className="p-4 rounded-3xl bg-rose-950/70 border-2 border-rose-500/60 shadow-xl flex items-center justify-between gap-4 animate-fadeIn">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">💥</span>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-300 block">
                      TRADED AWAY &amp; REVEALED TO THE CROWD!
                    </span>
                    <h3 className="text-base md:text-lg font-black text-white">
                      Left Behind in the {roomState.balloonGameState.tradedBalloonPrize.colorName} Balloon:{' '}
                      <span className="text-rose-400 underline">{roomState.balloonGameState.tradedBalloonPrize.prizeName}</span>
                    </h3>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-xl bg-rose-500/20 text-rose-300 font-mono text-xs font-bold border border-rose-500/30 shrink-0">
                  {(roomState.balloonGameState.tradedBalloonPrize.pointEquivalent || roomState.balloonGameState.tradedBalloonPrize.points || 0).toLocaleString()} Points Value
                </span>
              </div>
            )}

            {/* FINAL WINNER CELEBRATION OVERLAY */}
            {roomState.balloonGameState.status === 'game_over' && (
              <div className="relative overflow-hidden p-8 rounded-3xl bg-gradient-to-b from-amber-900/90 via-neutral-900 to-fuchsia-950/80 border-2 border-amber-400 shadow-[0_0_80px_rgba(251,191,36,0.4)] text-center space-y-4 animate-fadeIn">
                <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-400 to-yellow-500 mx-auto flex items-center justify-center text-black text-3xl shadow-xl shadow-amber-500/40 animate-bounce">
                  🏆
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                    GAME OVER • FINAL RESULTS
                  </span>
                  <h2 className="text-3xl md:text-5xl font-black text-white font-display">
                    {roomState.balloonGameState.acceptedOffer
                      ? `${roomState.balloonGameState.contestantName} TOOK THE DEAL!`
                      : `${roomState.balloonGameState.contestantName} KEPT UNTIL THE END!`}
                  </h2>
                </div>

                <div className="inline-block p-4 rounded-2xl bg-black/60 border border-amber-400/40">
                  <span className="text-xs uppercase font-bold text-neutral-400 block mb-1">Prize Awarded</span>
                  <span className="text-2xl md:text-4xl font-mono font-black text-amber-300">
                    {roomState.balloonGameState.acceptedOffer
                      ? `${roomState.balloonGameState.finalPointsWon?.toLocaleString()} VENUE POINTS`
                      : roomState.balloonGameState.finalPrize?.prizeName || `${roomState.balloonGameState.finalPointsWon?.toLocaleString()} PTS`}
                  </span>
                </div>

                {roomState.balloonGameState.crowdRevealedPrize && roomState.balloonGameState.acceptedOffer && (
                  <p className="text-xs md:text-sm text-neutral-300">
                    Inside their {roomState.balloonGameState.crowdRevealedPrize.colorName} balloon was:{' '}
                    <strong className="text-amber-400">{roomState.balloonGameState.crowdRevealedPrize.prizeName}</strong>
                  </p>
                )}
              </div>
            )}

            {/* 12 VIRTUAL BALLOONS STAGE DISPLAY GRID (Strict Crowd Privacy - Hidden Sealed Prizes) */}
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 md:gap-4 pt-2">
              {roomState.balloonGameState.balloons.map((balloon) => {
                const isChosen = balloon.id === roomState.balloonGameState?.chosenBalloonId;
                const isTraded = balloon.isTraded && balloon.isRevealedToCrowd;
                const isFinalRevealed = balloon.isRevealedToCrowd && roomState.balloonGameState?.status === 'game_over';

                return (
                  <div
                    key={balloon.id}
                    className={`relative flex flex-col items-center justify-center p-3 rounded-3xl transition-all duration-300 ${
                      isChosen
                        ? 'bg-neutral-900 border-2 border-amber-400 shadow-[0_0_35px_rgba(251,191,36,0.5)] scale-105 z-10'
                        : isTraded
                        ? 'bg-neutral-950/80 border border-rose-500/40 opacity-75'
                        : 'bg-neutral-900/60 border border-neutral-800'
                    }`}
                  >
                    {/* Chosen Spotlight Badge */}
                    {isChosen && (
                      <span className="absolute -top-3 px-2 py-0.5 rounded-full bg-amber-400 text-black text-[9px] font-black uppercase tracking-wider shadow-md animate-pulse">
                        ⭐ YOUR PICK
                      </span>
                    )}

                    {/* Balloon 3D Sphere Element */}
                    <div className="relative mt-2 mb-1">
                      <div
                        className={`w-16 h-20 md:w-20 md:h-24 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] shadow-xl flex flex-col items-center justify-center transition-all ${
                          isChosen ? 'animate-bounce' : ''
                        } ${balloon.isPopped ? 'opacity-40 scale-90' : ''}`}
                        style={{
                          backgroundColor: balloon.colorHex || balloon.hexColor || '#EF4444',
                          boxShadow: `0 10px 25px -5px ${(balloon.colorHex || balloon.hexColor || '#EF4444')}66, inset -4px -6px 12px rgba(0,0,0,0.45), inset 4px 6px 12px rgba(255,255,255,0.4)`,
                        }}
                      >
                        {/* Shine reflection */}
                        <div className="absolute top-2 left-2.5 w-2.5 h-6 bg-white/40 rounded-full blur-[0.5px] -rotate-12 pointer-events-none" />

                        {/* Balloon Number */}
                        <span className="text-xl md:text-2xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] font-mono">
                          {balloon.number}
                        </span>
                      </div>

                      {/* Knot & String */}
                      <div
                        className="w-2.5 h-1.5 mx-auto rounded-b -mt-0.5"
                        style={{ backgroundColor: balloon.colorHex || balloon.hexColor || '#EF4444' }}
                      />
                      <div className="w-0.5 h-4 bg-neutral-600 mx-auto" />
                    </div>

                    {/* Color Label */}
                    <span className="text-[11px] font-black text-white text-center mt-1">
                      {balloon.colorName}
                    </span>

                    {/* STATUS OR REVEALED PRIZE (CROWD PRIVACY SAFE) */}
                    <div className="mt-1 text-center w-full">
                      {isTraded ? (
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-bold text-rose-400 block uppercase">Traded Away:</span>
                          <span className="text-[10px] font-bold text-white truncate block">
                            {balloon.prizeName}
                          </span>
                        </div>
                      ) : isFinalRevealed ? (
                        <div className="space-y-0.5">
                          <span className="text-[9px] font-bold text-amber-400 block uppercase">Final Prize:</span>
                          <span className="text-[10px] font-black text-amber-200 truncate block">
                            {balloon.prizeName}
                          </span>
                        </div>
                      ) : isChosen ? (
                        <span className="text-[10px] font-bold text-amber-300 block">
                          Locked In
                        </span>
                      ) : (
                        <span className="text-[9px] font-semibold text-neutral-500 flex items-center justify-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Sealed
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : allowWheelFeed && roomState.wheelGameState && (roomState.wheelGameState.status !== 'idle' || effectiveRole === 'tab_wheel') ? (
          <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn text-center">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-2 animate-pulse border ${
                roomState.wheelGameState.isFinalRound
                  ? 'bg-amber-400 text-black border-amber-300 shadow-lg shadow-amber-500/30'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/50'
              }`}>
                <Sparkles className="w-4 h-4" />
                {roomState.wheelGameState.isFinalRound
                  ? '👑 GRAND FINALE • ALL ROUND WINNERS ON WHEEL • SPUN BY DJ HOST'
                  : '🎡 SINGER FORTUNE WHEEL • LIVE BROADCAST'}
              </span>
              <span className="text-xs font-mono text-purple-300 font-bold bg-neutral-900 px-3 py-1 rounded-xl border border-neutral-800">
                {roomState.wheelGameState.isFinalRound
                  ? 'TOP PRIZE: $100 CASH & VIP CHAMPAGNE'
                  : '1 WIN PER PERSON TONIGHT'}
              </span>
            </div>

            {roomState.wheelGameState.isFinalRound && (
              <div className="px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/20 border border-amber-500/40 text-xs text-amber-200">
                ⭐ <strong>Finalists Alert:</strong> All tonight's earlier round winners are entered into this spin. Winners must remain in the venue to claim the Top Prize!
              </div>
            )}

            <div className={`rounded-3xl p-6 flex flex-col items-center transition-all ${
              roomState.wheelGameState.isFinalRound
                ? 'bg-neutral-900/90 border-2 border-yellow-400 shadow-[0_0_80px_rgba(250,204,21,0.35)]'
                : 'bg-neutral-900/80 border-2 border-amber-500/50 shadow-[0_0_60px_rgba(245,158,11,0.25)]'
            }`}>
              <SingerWheel
                wheelState={roomState.wheelGameState}
                size="lg"
                showPrizeBanner={true}
              />
            </div>
          </div>
        ) : allowPollFeed && activePoll ? (
          <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className={`px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                    activePoll.status === 'active'
                      ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activePoll.status === 'active' ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                  />
                  {activePoll.status === 'active' ? '🔴 LIVE AUDIENCE POLL' : '🏆 FINAL POLL RESULTS'}
                </span>
                <span className="text-xs text-neutral-400 font-medium">
                  {activePoll.status === 'active' ? 'Vote from your phone now!' : 'Audience voting concluded'}
                </span>
              </div>

              <div className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 px-4 py-1.5 rounded-2xl">
                <Users className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-mono font-bold text-white">
                  {activePoll.totalVotes} Total Votes
                </span>
              </div>
            </div>

            {/* Giant Question Display */}
            <div className="p-8 rounded-3xl bg-neutral-900/90 border border-neutral-800 shadow-2xl backdrop-blur-md text-center">
              <h2 className="text-2xl md:text-4xl font-black text-white font-display leading-tight">
                {activePoll.question}
              </h2>
            </div>

            {/* Giant Live Percentage Bar Rows */}
            <div className="space-y-4">
              {activePoll.options.map((option, idx) => {
                const votes = activePoll.votes[idx] || 0;
                const total = activePoll.totalVotes || 0;
                const percent = total > 0 ? Math.round((votes / total) * 100) : 0;
                const colors = [
                  'from-fuchsia-600 via-pink-600 to-rose-500',
                  'from-cyan-500 via-blue-600 to-indigo-600',
                  'from-amber-500 via-orange-500 to-yellow-400',
                  'from-emerald-500 via-teal-500 to-green-600',
                ];
                const gradient = colors[idx % colors.length];

                const maxVotes = Math.max(...(activePoll.votes || [0]));
                const isLeader = votes > 0 && votes === maxVotes;

                return (
                  <div
                    key={idx}
                    className={`relative overflow-hidden p-5 rounded-2xl border transition-all ${
                      isLeader
                        ? 'bg-neutral-900/95 border-neutral-700 shadow-2xl ring-2 ring-white/10'
                        : 'bg-neutral-900/70 border-neutral-800/80'
                    }`}
                  >
                    {/* Background Fill Progress Bar */}
                    <div
                      className={`absolute top-0 bottom-0 left-0 bg-gradient-to-r ${gradient} opacity-20 transition-all duration-500`}
                      style={{ width: `${percent}%` }}
                    />

                    <div className="relative z-10 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-neutral-800 border border-neutral-700 text-white font-black text-base flex items-center justify-center shrink-0">
                          {OPTION_LETTERS[idx]}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-lg md:text-2xl font-bold text-white truncate">
                              {option}
                            </span>
                            {isLeader && total > 0 && (
                              <span className="text-xs px-2.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40 font-bold shrink-0">
                                ⭐ LEADING
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-mono text-neutral-400">
                            {votes} {votes === 1 ? 'vote' : 'votes'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-2xl md:text-4xl font-mono font-black text-white">
                          {percent}%
                        </span>
                      </div>
                    </div>

                    {/* Precise Underline Bar */}
                    <div className="relative z-10 w-full bg-neutral-800/80 h-2.5 rounded-full overflow-hidden mt-3">
                      <div
                        className={`h-full bg-gradient-to-r ${gradient} transition-all duration-500`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : allowTriviaFeed && (triviaState.status === 'round_active' || triviaState.status === 'revealed') ? (
          /* IF TRIVIA IS ACTIVE */
          <div className="max-w-4xl mx-auto space-y-6">
            <TriviaStandingsOverlay
              leaderboard={leaderboard}
              triviaStatus={triviaState.status}
            />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-fuchsia-600/20 border border-fuchsia-500/30 text-fuchsia-300 font-bold text-sm">
                  TRIVIA ROUND {triviaState.roundNumber} OF {triviaState.totalRounds}
                </span>
                <span className="px-3 py-1 rounded-xl bg-neutral-800 text-neutral-300 font-medium text-sm capitalize">
                  {triviaState.currentQuestion?.customTopicLabel || triviaState.currentQuestion?.topic.replace('_', ' ')}
                </span>
              </div>

              {/* Huge Timer Clock */}
              <div
                className={`flex items-center gap-2 px-5 py-2 rounded-2xl font-mono text-2xl font-black border transition-all ${
                  remainingSec <= 5 && triviaState.status === 'round_active'
                    ? 'bg-red-500/20 border-red-500 text-red-400 animate-pulse scale-110'
                    : 'bg-neutral-900 border-neutral-700 text-white'
                }`}
              >
                <span>⏱️</span>
                <span>{triviaState.status === 'round_active' ? `${remainingSec}s` : 'TIME UP'}</span>
              </div>
            </div>

            {/* Giant Question Display */}
            <div className="p-8 rounded-3xl bg-neutral-900/90 border border-neutral-800 shadow-2xl backdrop-blur-md">
              <h2 className="text-2xl md:text-4xl font-black text-white font-display text-center leading-relaxed">
                {triviaState.currentQuestion?.question}
              </h2>
            </div>

            {/* 4 Massive Answer Cards for TV Viewing */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {triviaState.currentQuestion?.options.map((option, idx) => {
                const isCorrect = idx === triviaState.currentQuestion?.correctAnswerIndex;
                const isRevealed = triviaState.status === 'revealed';
                const votes = triviaState.answersDistribution[idx] || 0;

                let cardStyle = 'bg-neutral-900/80 border-neutral-800 text-white';
                if (isRevealed) {
                  if (isCorrect) {
                    cardStyle =
                      'bg-emerald-500/20 border-emerald-500 text-emerald-300 ring-4 ring-emerald-500/40 shadow-2xl shadow-emerald-500/30 scale-[1.02] animate-pulse-correct';
                  } else {
                    cardStyle = 'bg-neutral-950/40 border-neutral-900 text-neutral-600 opacity-50 animate-shake-incorrect';
                  }
                }

                return (
                  <div
                    key={idx}
                    className={`p-5 rounded-2xl border flex items-center justify-between gap-4 transition-all duration-300 ${cardStyle}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center shrink-0 ${
                          isRevealed && isCorrect ? 'bg-emerald-500 text-black' : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-lg md:text-xl font-bold truncate">{option}</span>
                    </div>

                    {isRevealed && (
                      <span className="text-sm font-bold font-mono px-3 py-1 rounded-xl bg-neutral-800/80 shrink-0">
                        {votes} votes
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {triviaState.status === 'revealed' && triviaState.currentQuestion?.explanation && (
              <div className="p-4 rounded-2xl bg-neutral-900 border border-emerald-500/30 text-center text-sm md:text-base text-emerald-300 animate-fadeIn">
                ✨ <strong>Fact:</strong> {triviaState.currentQuestion.explanation}
              </div>
            )}
          </div>
        ) : allowCompetitionFeed && (activeMode === 'competition' || karaokeCompetition?.currentPerformerId || effectiveRole === 'tab_competition') ? (
          /* KARAOKE TOURNAMENT CENTER STAGE VIEW */
          <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
            {(() => {
              const activeContestant = karaokeCompetition?.contestants?.find(
                (c) => c.id === karaokeCompetition?.currentPerformerId
              );
              const currentRound = karaokeCompetition?.rounds?.[karaokeCompetition?.currentRoundIndex || 0];

              if (activeContestant) {
                return (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="px-4 py-1.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-black tracking-widest uppercase animate-pulse flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                          LIVE VOCAL CONTEST PERFORMANCE
                        </span>
                        <span className="px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-amber-300 text-xs font-bold">
                          Round {activeContestant.roundNumber}: {currentRound?.name}
                        </span>
                      </div>

                      <span className="px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400 text-xs font-mono">
                        Genre: <strong className="text-white">{activeContestant.vocalGenre}</strong>
                      </span>
                    </div>

                    {/* Giant Center Stage Card */}
                    <div className="relative py-10 px-8 rounded-3xl bg-gradient-to-b from-rose-950/30 via-neutral-900 to-fuchsia-950/30 border-2 border-rose-500/50 shadow-2xl text-center">
                      <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-rose-500 to-amber-500 mx-auto flex items-center justify-center shadow-2xl shadow-rose-500/40 mb-4">
                        <Mic2 className="w-10 h-10 text-white animate-bounce" />
                      </div>

                      <h2 className="text-3xl md:text-5xl font-black text-white font-display tracking-tight mb-2">
                        {activeContestant.songTitle}
                      </h2>
                      <p className="text-xl md:text-2xl text-neutral-300 font-medium mb-4">
                        Originally by {activeContestant.artist}
                      </p>

                      <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-neutral-950/80 border border-neutral-800">
                        <span className="text-xs uppercase font-bold text-neutral-400">Contestant:</span>
                        <span className="text-xl font-black text-rose-400">{activeContestant.singerName}</span>
                      </div>
                    </div>

                    {/* Dual Real-Time Score Displays */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* 1. Official Judges Section */}
                      <div className="p-5 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-fuchsia-400" />
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                              Official Judges ({karaokeCompetition?.scoringWeight?.judgePercent || 60}%)
                            </span>
                          </div>
                          <span className="text-lg font-black font-mono text-fuchsia-400">
                            {activeContestant.judgeScoreAverage.toFixed(1)} / 10.0
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 pt-1">
                          {karaokeCompetition?.judges?.map((judge) => {
                            const score = activeContestant.judgeScores?.[judge.id];
                            return (
                              <div
                                key={judge.id}
                                className={`p-2 rounded-xl border text-center transition ${
                                  score
                                    ? 'bg-fuchsia-950/60 border-fuchsia-500/50'
                                    : 'bg-neutral-950 border-neutral-800/80'
                                }`}
                              >
                                <span className="block text-[9px] font-bold text-neutral-400 truncate">
                                  J{judge.judgeNumber}
                                </span>
                                <span
                                  className={`text-xs font-black font-mono ${
                                    score ? 'text-emerald-400' : 'text-neutral-600'
                                  }`}
                                >
                                  {score ? `${score.average.toFixed(1)}★` : '—'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Anonymous Crowd Rating Poll */}
                      <div className="p-5 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-cyan-400" />
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                              Anonymous Crowd Rating ({karaokeCompetition?.scoringWeight?.crowdPercent || 40}%)
                            </span>
                          </div>
                          <span className="text-lg font-black font-mono text-cyan-400">
                            {activeContestant.crowdScoreAverage.toFixed(1)} / 10.0
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-full bg-neutral-800 h-3 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-cyan-500 via-blue-500 to-fuchsia-500 transition-all duration-500"
                              style={{ width: `${Math.min(100, (activeContestant.crowdScoreAverage / 10) * 100)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-neutral-400">
                            <span>{activeContestant.crowdVotesCount} Anonymous Crowd Votes</span>
                            <span className="text-cyan-300 font-semibold">
                              Combined: {activeContestant.finalCombinedScore} / 100
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // Standby Tournament Bracket
              return (
                <div className="text-center space-y-6">
                  <div className="w-20 h-20 rounded-3xl bg-neutral-900 border border-neutral-800 mx-auto flex items-center justify-center shadow-xl">
                    <Trophy className="w-10 h-10 text-amber-400 animate-pulse" />
                  </div>

                  <h2 className="text-3xl md:text-5xl font-black text-white font-display">
                    {karaokeCompetition?.title || 'KARAOKE CHAMPIONSHIP TOURNAMENT'}
                  </h2>
                  <p className="text-base text-neutral-400">
                    Up next on center stage • Anonymous crowd poll rating (40%) + 5 Official Judges (60%)
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto pt-2">
                    {karaokeCompetition?.prizes?.slice(0, 3).map((prize) => (
                      <div
                        key={prize.place}
                        className="p-4 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-center space-y-1"
                      >
                        <span className="text-2xl block">{prize.icon}</span>
                        <h4 className="text-xs font-bold text-white">{prize.title}</h4>
                        <span className="text-xs font-mono font-bold text-amber-400 block">{prize.reward}</span>
                        <span className="text-[10px] text-neutral-500">{prize.valueEstimate}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : allowKaraokeCardFeed && currentSong ? (
          /* KARAOKE STAGE HIGHLIGHT VIEW */
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-black tracking-widest uppercase animate-pulse">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              NOW ON CENTER STAGE
            </div>

            <div className="relative py-10 px-8 rounded-3xl bg-gradient-to-b from-neutral-900 via-neutral-900 to-fuchsia-950/40 border border-fuchsia-500/40 shadow-2xl">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-fuchsia-600 to-amber-500 mx-auto flex items-center justify-center shadow-2xl shadow-fuchsia-500/50 mb-4">
                <Mic2 className="w-10 h-10 text-white animate-bounce" />
              </div>

              <h2 className="text-3xl md:text-5xl font-black text-white font-display tracking-tight mb-2">
                {currentSong.songTitle}
              </h2>
              <p className="text-xl md:text-2xl text-neutral-300 font-medium mb-4">Original by {currentSong.artist}</p>

              <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-neutral-950/80 border border-neutral-800 text-fuchsia-300 text-base md:text-lg font-bold">
                <span>Performer: {currentSong.singerName}</span>
                {currentSong.keyShift !== 0 && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                    Key: {currentSong.keyShift > 0 ? `+${currentSong.keyShift}` : currentSong.keyShift}
                  </span>
                )}
              </div>

              {currentSong.notes && (
                <p className="mt-4 text-sm text-neutral-400 italic">“{currentSong.notes}”</p>
              )}
            </div>

            {/* Next 3 in queue banner */}
            {songQueue.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-400">
                <span className="uppercase font-bold text-neutral-500">Up Next:</span>
                {songQueue.slice(0, 3).map((song, i) => (
                  <span key={song.id} className="px-3 py-1 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300">
                    #{i + 1} {song.songTitle} ({song.singerName})
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : effectiveFallbackTab === 'queue_leaderboard' && effectiveRole !== 'mixed_auto' ? (
          /* FALLBACK TO SINGER QUEUE & LEADERBOARD WHEN ASSIGNED TAB IS IDLE */
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
            <div className="lg:col-span-7 p-6 rounded-3xl bg-neutral-900/90 border border-fuchsia-500/35 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <h2 className="text-xl font-black text-white font-display">UP NEXT KARAOKE QUEUE</h2>
                <span className="text-xs font-mono text-fuchsia-300 font-bold">{songQueue.length} Queued</span>
              </div>
              {songQueue.length === 0 ? (
                <p className="text-sm text-neutral-500 py-6 text-center">Room #{roomCode} — Submit songs from your phone!</p>
              ) : (
                <div className="space-y-2">
                  {songQueue.slice(0, 6).map((song, idx) => (
                    <div key={song.id} className="px-4 py-2.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3">
                      <span className="text-sm font-bold text-white truncate">#{idx + 1} {song.songTitle} — {song.artist}</span>
                      <span className="text-xs font-bold text-fuchsia-300 shrink-0">{song.singerName}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="lg:col-span-5 p-6 rounded-3xl bg-neutral-900/90 border border-amber-500/35 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <h2 className="text-xl font-black text-white font-display">TOP STANDINGS</h2>
                <span className="text-xs font-mono text-cyan-300 font-bold">#{roomCode}</span>
              </div>
              <div className="space-y-2">
                {sortedLeaderboard.slice(0, 6).map((player, idx) => (
                  <div key={player.playerId} className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
                    <span className="text-sm font-bold text-white truncate">#{idx + 1} {player.username}</span>
                    <span className="font-mono text-xs font-black text-amber-400">{player.score.toLocaleString()} pts</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : effectiveFallbackTab === 'tab_leaderboard' && effectiveRole !== 'mixed_auto' ? (
          /* FALLBACK TO LEADERBOARD WHEN ASSIGNED TAB IS IDLE */
          <div className="max-w-5xl mx-auto p-6 rounded-3xl bg-neutral-900/90 border border-amber-500/35 shadow-2xl space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <span className="text-lg font-black text-amber-300 flex items-center gap-2">
                <Trophy className="w-5 h-5" />
                {roleMeta.shortLabel} Standby · Live Venue Leaderboard
              </span>
              <span className="font-mono text-sm font-black text-cyan-300">ROOM #{roomCode}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sortedLeaderboard.slice(0, 8).map((player, idx) => (
                <div key={player.playerId} className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white truncate">#{idx + 1} {player.username}</span>
                  <span className="font-mono text-xs font-black text-amber-400 shrink-0">{player.score.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        ) : isAnyGameTabRole ? (
          /* DEDICATED GAMES SCREEN STANDBY & LIVE STANDINGS BOARD */
          <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
            <div className="p-8 rounded-3xl bg-gradient-to-r from-amber-950/50 via-neutral-900 to-fuchsia-950/40 border border-amber-500/40 shadow-2xl text-center space-y-4">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-black uppercase tracking-wider">
                <Trophy className="w-4 h-4" />
                <span>DEDICATED {roleMeta.shortLabel.toUpperCase()} MONITOR · ROOM #{roomCode}</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-black text-white font-display tracking-tight">
                {effectiveRole === 'games_only' ? 'LIVE CROWD GAMES ARENA' : `${roleMeta.shortLabel.toUpperCase()} READY`}
              </h2>
              <p className="text-sm md:text-base text-neutral-300 max-w-2xl mx-auto">
                {effectiveRole === 'games_only'
                  ? 'This display stays locked on Crowd Trivia, Speed Trap, Singer Bingo Jackpot, 12 Balloons, Fortune Wheel, and Live Audience Polls while Karaoke & Music Videos run on the main stage screen.'
                  : `This display is assigned to ${roleMeta.label}. Start a round from the Host Deck to display it live on this screen without interrupting Karaoke or Video feeds.`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs font-bold text-neutral-200">
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">Crowd Trivia</span>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">Speed Trap</span>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">Singer Bingo</span>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">12 Balloons</span>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">Fortune Wheel</span>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800">Live Polls</span>
              </div>
            </div>

            {sortedLeaderboard.length > 0 && (
              <div className="p-6 rounded-3xl bg-neutral-900/85 border border-neutral-800 shadow-xl space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    <Crown className="w-4 h-4" />
                    Current Top Game Standings
                  </span>
                  <span className="text-xs text-neutral-400">Join Room #{roomCode} on your phone to play</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {sortedLeaderboard.slice(0, 8).map((player, idx) => (
                    <div
                      key={player.playerId}
                      className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-black'
                              : idx === 1
                                ? 'bg-neutral-300 text-black'
                                : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-sm font-bold text-white truncate">{player.username}</span>
                      </div>
                      <span className="font-mono text-xs font-black text-amber-400 shrink-0">
                        {player.score.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* STAGE STANDBY / KARAOKE VIDEO STANDBY */
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <div className="w-24 h-24 rounded-3xl bg-neutral-900 border border-neutral-800 mx-auto flex items-center justify-center shadow-xl">
              {effectiveRole === 'karaoke_video' ? (
                <Mic2 className="w-12 h-12 text-fuchsia-400 animate-pulse" />
              ) : (
                <Radio className="w-12 h-12 text-fuchsia-400 animate-pulse" />
              )}
            </div>

            <h2 className="text-3xl md:text-4xl font-black text-white font-display">
              {effectiveRole === 'karaoke_video' ? 'KARAOKE & VIDEO STAGE READY' : 'SHOWDRIVE ARENA'}
            </h2>
            <p className="text-base text-neutral-400">
              {effectiveRole === 'karaoke_video'
                ? 'Locked to karaoke tracks, lyrics, and VDJ music videos. Ready for the next singer on center stage.'
                : 'Stage ready for live crowd polls, song performances, or trivia battles.'}
            </p>

            {effectiveRole === 'karaoke_video' && songQueue.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-300">
                <span className="uppercase font-black text-fuchsia-400 tracking-wider">Up Next:</span>
                {songQueue.slice(0, 4).map((song, i) => (
                  <span key={song.id} className="px-3 py-1 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-200 font-semibold">
                    #{i + 1} {song.songTitle} ({song.singerName})
                  </span>
                ))}
              </div>
            )}

            <div className="p-6 rounded-2xl bg-neutral-900/60 border border-neutral-800 inline-block text-left text-xs text-neutral-300">
              <p className="font-bold text-amber-400 mb-1">How Guests Participate:</p>
              <p>1. Open this URL on your phone or tablet</p>
              <p>2. Connect to Room #{roomCode}</p>
              <p>3. Request karaoke songs, vote live on polls &amp; play crowd games!</p>
            </div>
          </div>
        )}
      </div>

      {/* STAGE FOOTER: LIVE LEADERBOARD PODIUM STRIP */}
      <div className="z-10 pt-6 border-t border-neutral-800/80">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Leaderboard Top Scorers:</span>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {sortedLeaderboard.slice(0, 4).map((player, idx) => (
              <div
                key={player.playerId}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 shrink-0"
              >
                <span
                  className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center ${
                    idx === 0
                      ? 'bg-amber-400 text-black'
                      : idx === 1
                      ? 'bg-neutral-300 text-black'
                      : idx === 2
                      ? 'bg-amber-700 text-white'
                      : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="text-xs font-bold text-white">{player.username}</span>
                {player.comboMultiplier && player.comboMultiplier > 1 && (
                  <span className="px-1.5 py-0.2 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 text-black text-[9px] font-black tracking-wide shrink-0 flex items-center gap-0.5 shadow-sm">
                    <Flame className="w-2.5 h-2.5 fill-black" />
                    {player.comboMultiplier.toFixed(1)}x
                  </span>
                )}
                <span className="text-xs font-mono font-extrabold text-amber-400">{player.score} pts</span>
                {player.streak > 1 && (
                  <span className="text-[10px] text-orange-400 flex items-center">
                    <Flame className="w-3 h-3 fill-current" /> {player.streak}x
                  </span>
                )}
              </div>
            ))}

            {monthlyChampionship && (
              <button
                onClick={() => setIsMonthlyModalOpen(true)}
                className="ml-2 py-1.5 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Monthly Championship Prizes</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2-Step Local Venue Wi-Fi + Guest App QR Overlay (Zero-Cell-Service Travel Router Mode) */}
      {offlineConfig.showStageWifiQr && (
        <div className="fixed inset-0 z-50 bg-neutral-950/95 backdrop-blur-md flex items-center justify-center p-6">
          <div className="w-full max-w-4xl rounded-3xl bg-neutral-900 border border-neutral-800 p-8 sm:p-10 space-y-8 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                  No Cell Service Needed · Local Venue Wi-Fi
                </div>
                <h2 className="text-2xl sm:text-4xl font-black text-white font-display mt-1">
                  Join Tonight&apos;s Show in 2 Quick Scans
                </h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Connect to the DJ booth&apos;s private Wi-Fi to request karaoke songs &amp; play crowd games with zero cell bars.
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveOfflineNetworkConfig({ showStageWifiQr: false })}
                className="p-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer shrink-0"
                title="Hide Wi-Fi QR Overlay"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col items-center text-center space-y-4">
                <div className="text-sm font-bold text-cyan-300">
                  Step 1 · Scan to Join Booth Wi-Fi
                </div>
                <div className="p-4 rounded-2xl bg-white shadow-lg">
                  <QRCodeSVG
                    value={buildWifiQrPayload(
                      offlineConfig.routerSsid,
                      offlineConfig.routerPassword,
                      offlineConfig.routerSecurity
                    )}
                    size={210}
                    level="M"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-base font-bold text-white">
                    {offlineConfig.routerSsid || 'ShowDrive-Venue-WiFi'}
                  </div>
                  <div className="text-xs text-neutral-400 font-mono">
                    {offlineConfig.routerSecurity === 'nopass' || !offlineConfig.routerPassword
                      ? 'Open Local Network (No Password)'
                      : `Password: ${offlineConfig.routerPassword}`}
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col items-center text-center space-y-4">
                <div className="text-sm font-bold text-fuchsia-300">
                  Step 2 · Scan to Open ShowDrive
                </div>
                <div className="p-4 rounded-2xl bg-white shadow-lg">
                  <QRCodeSVG
                    value={resolveLocalGuestJoinUrl(offlineConfig)}
                    size={210}
                    level="M"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-base font-bold text-white">
                    Room #{roomCode} · Request Songs &amp; Play
                  </div>
                  <div className="text-xs text-neutral-400 font-mono break-all">
                    {resolveLocalGuestJoinUrl(offlineConfig)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Monthly Championship Modal */}
      {monthlyChampionship && (
        <MonthlyPrizeModal
          isOpen={isMonthlyModalOpen}
          onClose={() => setIsMonthlyModalOpen(false)}
          monthlyState={monthlyChampionship}
          isHost={false}
        />
      )}
    </div>
  );
};
