import React, { useState, useEffect } from 'react';
import { SongRequest, CustomFX } from '../types';
import { soundEngine, autopilotAudioEngine, FillerGenre } from '../utils/audio';
import { DjMusicTrack, INITIAL_DJ_MUSIC_TRACKS } from '../data/djMusicLibrary';
import { DjMusicLibraryBrowser } from './DjMusicLibraryBrowser';
import {
  Sliders,
  Volume2,
  VolumeX,
  Mic,
  Music,
  Disc,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Zap,
  Radio,
  SlidersHorizontal,
  Search,
  Folder,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface DjMixerProps {
  currentKaraokeSong?: SongRequest | null;
  onTriggerCustomFx?: (fx: CustomFX) => void;
  className?: string;
  isAutopilotEnabled?: boolean;
  onSetMicTalkover?: (active: boolean) => void;
  onOpenAmbientConfig?: () => void;
  loadedDeckATrack?: DjMusicTrack | null;
  loadedDeckBTrack?: DjMusicTrack | null;
  onLoadTrackDeckA?: (track: DjMusicTrack) => void;
  onLoadTrackDeckB?: (track: DjMusicTrack) => void;
  hideEmbeddedBrowser?: boolean;
}

export const DjMixer: React.FC<DjMixerProps> = ({
  currentKaraokeSong,
  className = '',
  isAutopilotEnabled = true,
  onSetMicTalkover,
  onOpenAmbientConfig,
  loadedDeckATrack: propLoadedDeckATrack,
  loadedDeckBTrack: propLoadedDeckBTrack,
  onLoadTrackDeckA: propOnLoadTrackDeckA,
  onLoadTrackDeckB: propOnLoadTrackDeckB,
  hideEmbeddedBrowser = false,
}) => {
  // --- DECK A: KARAOKE / SINGER STEMS ---
  const [karaokeVolume, setKaraokeVolume] = useState<number>(85); // 0 - 100
  const [karaokeGain, setKaraokeGain] = useState<number>(0); // -12 to +12 dB
  const [karaokeEqHi, setKaraokeEqHi] = useState<number>(0); // -10 to +10 dB
  const [karaokeEqMid, setKaraokeEqMid] = useState<number>(2); // boost singer presence
  const [karaokeEqLow, setKaraokeEqLow] = useState<number>(-1); // cut mud
  const [isKaraokeMuted, setIsKaraokeMuted] = useState<boolean>(false);
  const [isKaraokeSolo, setIsKaraokeSolo] = useState<boolean>(false);
  const [karaokeKeyShift, setKaraokeKeyShift] = useState<number>(0); // -4 to +4 semitones
  const [isKaraokePlaying, setIsKaraokePlaying] = useState<boolean>(true);

  // --- DECK B: BACKGROUND MUSIC (BGM) / HOUSE BEATS ---
  const [bgmVolume, setBgmVolume] = useState<number>(65); // 0 - 100
  const [bgmGain, setBgmGain] = useState<number>(0);
  const [bgmEqHi, setBgmEqHi] = useState<number>(0);
  const [bgmEqMid, setBgmEqMid] = useState<number>(0);
  const [bgmEqLow, setBgmEqLow] = useState<number>(1);
  const [isBgmMuted, setIsBgmMuted] = useState<boolean>(false);
  const [isBgmSolo, setIsBgmSolo] = useState<boolean>(false);
  const [bgmTrackPreset, setBgmTrackPreset] = useState<FillerGenre>('lounge');
  const [isBgmPlaying, setIsBgmPlaying] = useState<boolean>(true);
  const [bgmFadeDurationSec, setBgmFadeDurationSec] = useState<number>(4);
  const [isBgmFading, setIsBgmFading] = useState<boolean>(false);

  // --- LOADED MUSIC TRACKS FOR DECK A & DECK B ---
  const [internalDeckATrack, setInternalDeckATrack] = useState<DjMusicTrack | null>(() => INITIAL_DJ_MUSIC_TRACKS[0]);
  const [internalDeckBTrack, setInternalDeckBTrack] = useState<DjMusicTrack | null>(() => INITIAL_DJ_MUSIC_TRACKS[1]);

  const activeDeckATrack = propLoadedDeckATrack !== undefined ? propLoadedDeckATrack : internalDeckATrack;
  const activeDeckBTrack = propLoadedDeckBTrack !== undefined ? propLoadedDeckBTrack : internalDeckBTrack;

  const [deckAElapsedSec, setDeckAElapsedSec] = useState<number>(0);
  const [deckBElapsedSec, setDeckBElapsedSec] = useState<number>(0);
  const [deckAPitchPercent, setDeckAPitchPercent] = useState<number>(0);
  const [deckBPitchPercent, setDeckBPitchPercent] = useState<number>(0);
  const [showMusicBrowser, setShowMusicBrowser] = useState<boolean>(true);

  const handleLoadTrackA = (track: DjMusicTrack) => {
    setInternalDeckATrack(track);
    if (propOnLoadTrackDeckA) propOnLoadTrackDeckA(track);
    setIsKaraokePlaying(true);
    setDeckAElapsedSec(0);
    soundEngine.play('ding');
  };

  const handleLoadTrackB = (track: DjMusicTrack) => {
    setInternalDeckBTrack(track);
    if (propOnLoadTrackDeckB) propOnLoadTrackDeckB(track);
    setIsBgmPlaying(true);
    setDeckBElapsedSec(0);
    soundEngine.play('ding');
  };

  useEffect(() => {
    let interval: any = null;
    if (isKaraokePlaying && activeDeckATrack) {
      interval = setInterval(() => {
        setDeckAElapsedSec((prev) => (prev >= (activeDeckATrack.durationSec || 240) ? 0 : prev + 1));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isKaraokePlaying, activeDeckATrack]);

  // Listen for site-wide search track loading events from Navbar
  useEffect(() => {
    const handleEventLoadA = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.track) {
        handleLoadTrackA(detail.track);
      }
    };
    const handleEventLoadB = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.track) {
        handleLoadTrackB(detail.track);
      }
    };
    window.addEventListener('crowdpilot:load-deck-a', handleEventLoadA);
    window.addEventListener('crowdpilot:load-deck-b', handleEventLoadB);
    return () => {
      window.removeEventListener('crowdpilot:load-deck-a', handleEventLoadA);
      window.removeEventListener('crowdpilot:load-deck-b', handleEventLoadB);
    };
  }, []);

  useEffect(() => {
    let interval: any = null;
    if (isBgmPlaying && activeDeckBTrack) {
      interval = setInterval(() => {
        setDeckBElapsedSec((prev) => (prev >= (activeDeckBTrack.durationSec || 240) ? 0 : prev + 1));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isBgmPlaying, activeDeckBTrack]);

  const formatTimeStr = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // --- REAL-TIME MICROPHONE SIDECHAIN & TALKOVER DUCKING ---
  const [isLiveMicActive, setIsLiveMicActive] = useState<boolean>(false);
  const [liveMicLevel, setLiveMicLevel] = useState<number>(0);
  const [isDucking, setIsDucking] = useState<boolean>(false);
  const [isTalkoverActive, setIsTalkoverActive] = useState<boolean>(false);
  const [duckingDepth, setDuckingDepth] = useState<number>(80); // 80% volume drop
  const [micThreshold, setMicThreshold] = useState<number>(14);
  const [micOutputVolume, setMicOutputVolume] = useState<number>(80);
  const [isMicOutputMuted, setIsMicOutputMuted] = useState<boolean>(false);
  const [isSimulatedMic, setIsSimulatedMic] = useState<boolean>(false);

  useEffect(() => {
    const unsub = autopilotAudioEngine.subscribe((payload) => {
      setLiveMicLevel(payload.level);
      setIsDucking(payload.isDucking);
      setIsLiveMicActive(payload.isMicActive);
      setIsTalkoverActive(payload.isTalkoverActive);
      if (payload.isSimulated !== undefined) setIsSimulatedMic(payload.isSimulated);
      if (payload.micOutputVolume !== undefined) setMicOutputVolume(Math.round(payload.micOutputVolume * 100));
      if (payload.isMicOutputMuted !== undefined) setIsMicOutputMuted(payload.isMicOutputMuted);
    });
    return unsub;
  }, []);

  const handleToggleLiveMic = async () => {
    const active = await autopilotAudioEngine.toggleMicrophone();
    setIsLiveMicActive(active);
    soundEngine.play(active ? 'ding' : 'scratch');
  };

  const handleMicOutputVolumeChange = (vol: number) => {
    setMicOutputVolume(vol);
    autopilotAudioEngine.setMicOutputVolume(vol / 100);
  };

  const handleToggleMicOutputMute = () => {
    const muted = autopilotAudioEngine.toggleMicOutputMute();
    setIsMicOutputMuted(muted);
    soundEngine.play('ding');
  };

  const handleToggleTalkover = () => {
    const active = autopilotAudioEngine.toggleManualTalkover();
    setIsTalkoverActive(active);
    if (onSetMicTalkover) onSetMicTalkover(active);
    soundEngine.play('ding');
  };

  const handleToggleBgm = () => {
    const next = !isBgmPlaying;
    setIsBgmPlaying(next);
    if (next) {
      autopilotAudioEngine.startBackgroundFiller(bgmTrackPreset);
    } else {
      autopilotAudioEngine.stopBackgroundFiller();
    }
  };

  const handleFadeOutBgm = async () => {
    setIsBgmFading(true);
    await autopilotAudioEngine.fadeOut(bgmFadeDurationSec);
    setIsBgmPlaying(false);
    setIsBgmFading(false);
  };

  const handleChangeBgmGenre = (genre: FillerGenre) => {
    setBgmTrackPreset(genre);
    autopilotAudioEngine.setGenre(genre);
  };

  const handleDuckingDepthChange = (depth: number) => {
    setDuckingDepth(depth);
    autopilotAudioEngine.setDuckingDepth(depth);
  };

  const handleMicThresholdChange = (thresh: number) => {
    setMicThreshold(thresh);
    autopilotAudioEngine.setMicThreshold(thresh);
  };

  // --- MASTER & CROSSFADER CONTROLS ---
  // -100 (Full Deck A Karaoke) to 0 (Center 50/50) to +100 (Full Deck B BGM)
  const [crossfaderPos, setCrossfaderPos] = useState<number>(0);
  const [crossfaderCurve, setCrossfaderCurve] = useState<'smooth' | 'sharp'>('smooth');
  const [isCrossfaderReversed, setIsCrossfaderReversed] = useState<boolean>(false);
  const [autoDucking, setAutoDucking] = useState<boolean>(true); // Ducker lowers BGM when singer is active
  const [masterVolume, setMasterVolume] = useState<number>(90);

  // VU Meter dynamic simulation
  const [vuA, setVuA] = useState<number>(75);
  const [vuB, setVuB] = useState<number>(60);
  const [vuMasterL, setVuMasterL] = useState<number>(70);
  const [vuMasterR, setVuMasterR] = useState<number>(72);

  // Animated VU meters reacting to simulated audio output
  useEffect(() => {
    const interval = setInterval(() => {
      // Calculate effective deck A factor
      let effA = (isKaraokePlaying && !isKaraokeMuted) ? (karaokeVolume / 100) : 0;
      let effB = (isBgmPlaying && !isBgmMuted) ? (bgmVolume / 100) : 0;

      // Crossfader weighting
      const normCross = isCrossfaderReversed ? -crossfaderPos : crossfaderPos;
      // normCross in [-100, 100]
      let weightA = 1;
      let weightB = 1;

      if (crossfaderCurve === 'smooth') {
        // Equal power or linear fade
        if (normCross < 0) {
          // biased to A
          weightA = 1;
          weightB = (100 + normCross) / 100;
        } else {
          // biased to B
          weightA = (100 - normCross) / 100;
          weightB = 1;
        }
      } else {
        // Sharp cut / DJ scratch
        weightA = normCross > 80 ? 0 : 1;
        weightB = normCross < -80 ? 0 : 1;
      }

      // Auto ducking effect: if Deck A is loud (> 40) and auto-ducking is enabled, pull Deck B down 50%
      if (autoDucking && effA > 0.4) {
        weightB *= 0.45;
      }

      if (isKaraokeSolo) weightB = 0;
      if (isBgmSolo) weightA = 0;

      const randomJitterA = (Math.random() * 16 - 8);
      const randomJitterB = (Math.random() * 14 - 7);

      const calculatedVuA = Math.max(0, Math.min(100, (effA * weightA * 95) + randomJitterA));
      const calculatedVuB = Math.max(0, Math.min(100, (effB * weightB * 90) + randomJitterB));

      setVuA(Math.round(calculatedVuA));
      setVuB(Math.round(calculatedVuB));

      const masterFactor = masterVolume / 100;
      const combinedL = Math.max(0, Math.min(100, ((calculatedVuA * 0.7 + calculatedVuB * 0.6) * masterFactor) + (Math.random() * 6 - 3)));
      const combinedR = Math.max(0, Math.min(100, ((calculatedVuA * 0.68 + calculatedVuB * 0.72) * masterFactor) + (Math.random() * 6 - 3)));

      setVuMasterL(Math.round(combinedL));
      setVuMasterR(Math.round(combinedR));
    }, 120);

    return () => clearInterval(interval);
  }, [
    karaokeVolume,
    bgmVolume,
    isKaraokeMuted,
    isBgmMuted,
    isKaraokePlaying,
    isBgmPlaying,
    crossfaderPos,
    crossfaderCurve,
    isCrossfaderReversed,
    autoDucking,
    isKaraokeSolo,
    isBgmSolo,
    masterVolume,
  ]);

  // Helper to format dB readout
  const formatDb = (val: number, maxDb: number = 6) => {
    if (val === 0) return '-∞ dB';
    const db = Math.round(((val / 100) * (maxDb + 36)) - 36);
    return `${db > 0 ? '+' : ''}${db} dB`;
  };

  // Quick Crossfader Snap
  const snapCrossfader = (target: -100 | 0 | 100) => {
    setCrossfaderPos(target);
    soundEngine.play('ding');
  };

  // Sound FX Quick Trigger
  const triggerMixerEffect = (type: 'airhorn' | 'scratch' | 'cheer' | 'buzzer') => {
    switch (type) {
      case 'airhorn':
        soundEngine.play('airhorn');
        break;
      case 'scratch':
        soundEngine.play('scratch');
        break;
      case 'cheer':
        soundEngine.play('cheer');
        break;
      case 'buzzer':
        soundEngine.play('buzzer');
        break;
    }
  };

  return (
    <div className={`bg-neutral-900 border-2 border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-6 ${className}`}>
      {/* MIXER CONSOLE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 via-fuchsia-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-white font-display uppercase tracking-wide">
                ShowDrive DJ Audio Mixer
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold">
                DUAL STEM DECK
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Karaoke Vocal/Track Fader • Background Beats • Crossfader Blending &amp; Mic Auto-Duck
            </p>
          </div>
        </div>

      </div>

      {/* DUAL CHANNEL FADER DECKS (CH 1: KARAOKE vs CH 2: BGM) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* ========================================================= */}
        {/* CHANNEL 1: DECK A (KARAOKE TRACK & SINGER MIC) */}
        {/* ========================================================= */}
        <div className="bg-neutral-950/80 border border-fuchsia-500/30 rounded-2xl p-4 space-y-4 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-fuchsia-500/5 rounded-full blur-2xl pointer-events-none" />

          {/* Channel Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-fuchsia-600/30 text-fuchsia-400 border border-fuchsia-500/40 font-mono font-bold text-xs flex items-center justify-center">
                CH 1
              </span>
              <div>
                <span className="text-xs font-bold text-white flex items-center gap-1">
                  <Mic className="w-3.5 h-3.5 text-fuchsia-400" /> DECK A: Karaoke &amp; Vocals
                </span>
                <span className="text-[10px] text-fuchsia-400/80">Singer Stems &amp; Backing</span>
              </div>
            </div>

            {/* Play/Pause Deck Toggle */}
            <button
              onClick={() => setIsKaraokePlaying(!isKaraokePlaying)}
              className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                isKaraokePlaying
                  ? 'bg-fuchsia-600 text-white border-fuchsia-500 shadow-md shadow-fuchsia-600/30'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
              title={isKaraokePlaying ? 'Pause Karaoke Deck' : 'Resume Karaoke Deck'}
            >
              {isKaraokePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="text-[10px]">{isKaraokePlaying ? 'LIVE' : 'CUE'}</span>
            </button>
          </div>

          {/* Current Loaded Track Info (Deck A) */}
          {activeDeckATrack ? (
            <div className="p-3 rounded-2xl bg-neutral-900 border border-fuchsia-500/40 text-xs space-y-2 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] uppercase font-bold text-fuchsia-400 bg-fuchsia-950 px-1.5 py-0.2 rounded border border-fuchsia-500/30">
                      {activeDeckATrack.format.toUpperCase()}
                    </span>
                    <span className="text-[9px] uppercase font-bold text-neutral-400 truncate">
                      📁 {activeDeckATrack.subfolder}
                    </span>
                  </div>
                  <p className="font-bold text-white text-sm truncate mt-0.5">{activeDeckATrack.title}</p>
                  <p className="text-xs text-neutral-300 truncate">
                    by <strong className="text-fuchsia-300">{activeDeckATrack.artist}</strong>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-black border border-amber-500/30 block mb-0.5">
                    {Math.round(activeDeckATrack.bpm * (1 + deckAPitchPercent / 100))} BPM
                  </span>
                  <span className="text-[9px] font-mono text-cyan-300 block">
                    KEY: {activeDeckATrack.key}
                  </span>
                </div>
              </div>

              {/* Waveform / Progress playback bar */}
              <div className="space-y-1 bg-neutral-950/80 p-2 rounded-xl border border-neutral-850">
                <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                  <span className="text-emerald-400 font-bold">{formatTimeStr(deckAElapsedSec)}</span>
                  <span className="text-[9px] text-fuchsia-300 uppercase font-semibold">{activeDeckATrack.version}</span>
                  <span>{activeDeckATrack.durationStr}</span>
                </div>
                <div className="h-2 w-full bg-neutral-900 rounded-full overflow-hidden border border-neutral-800 relative">
                  <div
                    className="h-full bg-gradient-to-r from-fuchsia-600 via-pink-500 to-amber-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, (deckAElapsedSec / (activeDeckATrack.durationSec || 240)) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Pitch slider & Cue / Eject */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800 text-[10px]">
                <div className="flex items-center gap-1.5 flex-1">
                  <span className="text-neutral-500 font-mono">PITCH:</span>
                  <input
                    type="range"
                    min="-8"
                    max="8"
                    step="0.5"
                    value={deckAPitchPercent}
                    onChange={(e) => setDeckAPitchPercent(Number(e.target.value))}
                    className="w-20 accent-fuchsia-500 cursor-pointer h-1 bg-neutral-800 rounded"
                  />
                  <span className="font-mono text-fuchsia-300 w-9 text-right font-bold">
                    {deckAPitchPercent > 0 ? `+${deckAPitchPercent}` : deckAPitchPercent}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeckAElapsedSec(0);
                    soundEngine.play('scratch');
                  }}
                  className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold cursor-pointer"
                  title="Cue to track start"
                >
                  CUE
                </button>
                <button
                  type="button"
                  onClick={() => setInternalDeckATrack(null)}
                  className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                  title="Eject track"
                >
                  Eject
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 text-xs flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Queue Feed</span>
                <p className="font-bold text-white truncate">
                  {currentKaraokeSong ? `${currentKaraokeSong.songTitle} - ${currentKaraokeSong.artist}` : 'Empty Deck A - Load Music Track Below'}
                </p>
                <p className="text-[10px] text-neutral-400 truncate">
                  Performer: <strong className="text-fuchsia-400">{currentKaraokeSong?.singerName || 'Ready for Deck A Load'}</strong>
                </p>
              </div>
              {currentKaraokeSong && (
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-fuchsia-500/20 text-fuchsia-300 font-bold border border-fuchsia-500/30 shrink-0">
                  {(currentKaraokeSong.genre || 'KARAOKE').toUpperCase()}
                </span>
              )}
            </div>
          )}

          {/* EQ Knobs (Hi, Mid, Low) & Trim */}
          <div className="grid grid-cols-4 gap-2 pt-1 text-center">
            {/* Trim */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">TRIM</span>
              <input
                type="range"
                min="-12"
                max="12"
                value={karaokeGain}
                onChange={(e) => setKaraokeGain(Number(e.target.value))}
                className="w-full accent-fuchsia-500 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-neutral-300 block mt-0.5">
                {karaokeGain > 0 ? `+${karaokeGain}` : karaokeGain}dB
              </span>
            </div>

            {/* Hi (Treble) */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">HI</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={karaokeEqHi}
                onChange={(e) => setKaraokeEqHi(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-cyan-300 block mt-0.5">
                {karaokeEqHi > 0 ? `+${karaokeEqHi}` : karaokeEqHi}
              </span>
            </div>

            {/* Mid (Vocals) */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">MID (VOX)</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={karaokeEqMid}
                onChange={(e) => setKaraokeEqMid(Number(e.target.value))}
                className="w-full accent-fuchsia-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-fuchsia-300 block mt-0.5">
                {karaokeEqMid > 0 ? `+${karaokeEqMid}` : karaokeEqMid}
              </span>
            </div>

            {/* Low (Bass) */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">LOW</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={karaokeEqLow}
                onChange={(e) => setKaraokeEqLow(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-amber-300 block mt-0.5">
                {karaokeEqLow > 0 ? `+${karaokeEqLow}` : karaokeEqLow}
              </span>
            </div>
          </div>

          {/* MAIN VERTICAL FADER & VU METER SECTION */}
          <div className="bg-neutral-900/80 border border-neutral-800/90 rounded-2xl p-4 flex items-center justify-between gap-4">
            {/* VU Meter Bars */}
            <div className="flex items-center gap-1.5 h-44 bg-neutral-950 p-2 rounded-xl border border-neutral-800">
              {/* LED Stack for Ch 1 */}
              <div className="w-4 h-full flex flex-col justify-end gap-1">
                {[...Array(14)].map((_, i) => {
                  const levelThreshold = ((14 - i) / 14) * 100;
                  const isLit = vuA >= levelThreshold;
                  let color = 'bg-emerald-500';
                  if (i < 3) color = 'bg-red-500';
                  else if (i < 6) color = 'bg-amber-400';

                  return (
                    <div
                      key={i}
                      className={`h-2 rounded-sm transition-all duration-75 ${
                        isLit ? `${color} shadow-sm shadow-${color}/50` : 'bg-neutral-800/50'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[9px] font-mono text-neutral-500 uppercase -rotate-90 origin-center whitespace-nowrap">
                VU PEAK
              </span>
            </div>

            {/* Fader Slider Track */}
            <div className="flex-1 flex flex-col items-center gap-3">
              <div className="flex items-center justify-between w-full text-xs font-mono">
                <span className="text-neutral-500 text-[10px]">GAIN LEVEL</span>
                <span className="font-bold text-fuchsia-400">{karaokeVolume}% ({formatDb(karaokeVolume)})</span>
              </div>

              {/* Large Vertical Fader Handle */}
              <div className="h-44 w-full flex items-center justify-center relative">
                {/* Visual Fader Track Background with Decibel Ticks */}
                <div className="absolute inset-y-0 w-3 bg-neutral-950 rounded-full border border-neutral-800" />
                <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 flex flex-col justify-between text-[8px] font-mono text-neutral-600 pointer-events-none">
                  <span>+6</span>
                  <span>0</span>
                  <span>-6</span>
                  <span>-12</span>
                  <span>-24</span>
                  <span>-∞</span>
                </div>

                <input
                  type="range"
                  min="0"
                  max="100"
                  value={karaokeVolume}
                  onChange={(e) => setKaraokeVolume(Number(e.target.value))}
                  className="w-44 -rotate-90 appearance-none bg-transparent cursor-pointer z-10 accent-fuchsia-500"
                  style={{
                    height: '36px',
                  }}
                />
              </div>

              {/* Quick Volume Presets */}
              <div className="flex items-center gap-1 w-full justify-between">
                {[0, 50, 75, 100].map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      setKaraokeVolume(v);
                      soundEngine.play('ding');
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                      karaokeVolume === v
                        ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40'
                        : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Channel Control Toggles: Mute, Solo, Pitch Shift */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsKaraokeMuted(!isKaraokeMuted)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                  isKaraokeMuted
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'bg-neutral-900 text-neutral-300 border border-neutral-800 hover:bg-neutral-800'
                }`}
              >
                {isKaraokeMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isKaraokeMuted ? 'MUTED' : 'MUTE'}</span>
              </button>

              <button
                onClick={() => setIsKaraokeSolo(!isKaraokeSolo)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isKaraokeSolo
                    ? 'bg-amber-500 text-neutral-950 font-black shadow-md'
                    : 'bg-neutral-900 text-neutral-400 border border-neutral-800 hover:text-white'
                }`}
              >
                SOLO
              </button>
            </div>

            {/* Key / Pitch Shift */}
            <div className="flex items-center gap-1 bg-neutral-900 px-2 py-1 rounded-xl border border-neutral-800 text-xs">
              <span className="text-[10px] font-bold text-neutral-400">KEY:</span>
              <button
                onClick={() => setKaraokeKeyShift(Math.max(-4, karaokeKeyShift - 1))}
                className="w-5 h-5 rounded bg-neutral-800 text-neutral-300 hover:text-white font-bold flex items-center justify-center cursor-pointer"
              >
                -
              </button>
              <span className="font-mono font-bold text-fuchsia-300 w-6 text-center text-xs">
                {karaokeKeyShift > 0 ? `+${karaokeKeyShift}` : karaokeKeyShift}
              </span>
              <button
                onClick={() => setKaraokeKeyShift(Math.min(4, karaokeKeyShift + 1))}
                className="w-5 h-5 rounded bg-neutral-800 text-neutral-300 hover:text-white font-bold flex items-center justify-center cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* CHANNEL 2: DECK B (BACKGROUND MUSIC / HOUSE BEATS) */}
        {/* ========================================================= */}
        <div className="bg-neutral-950/80 border border-cyan-500/30 rounded-2xl p-4 space-y-4 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />

          {/* Channel Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-cyan-600/30 text-cyan-400 border border-cyan-500/40 font-mono font-bold text-xs flex items-center justify-center">
                CH 2
              </span>
              <div>
                <span className="text-xs font-bold text-white flex items-center gap-1">
                  <Music className="w-3.5 h-3.5 text-cyan-400" /> DECK B: Background Music
                </span>
                <span className="text-[10px] text-cyan-400/80">Venue House Beats &amp; Atmosphere</span>
              </div>
            </div>

            {/* Play/Pause & Fade Out Deck Controls */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {onOpenAmbientConfig && (
                <button
                  type="button"
                  onClick={onOpenAmbientConfig}
                  className="py-1 px-2.5 rounded-xl bg-gradient-to-r from-cyan-600/30 to-blue-600/30 hover:from-cyan-600/50 hover:to-blue-600/50 border border-cyan-500/40 text-cyan-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                  title="Configure Ambient Filler Playlists, 257k File Separation & Anti-Dead-Air Rules"
                >
                  <SlidersHorizontal className="w-3 h-3 text-cyan-300" />
                  <span>Playlists &amp; Rules</span>
                </button>
              )}

              <button
                disabled={isBgmFading || !isBgmPlaying}
                onClick={handleFadeOutBgm}
                className="py-1 px-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                title={`Smoothly fade out background filler over ${bgmFadeDurationSec}s`}
              >
                <span>{isBgmFading ? 'Fading...' : `Fade Out (${bgmFadeDurationSec}s)`}</span>
              </button>

              <button
                onClick={handleToggleBgm}
                className={`p-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                  isBgmPlaying
                    ? 'bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-600/30'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
                title={isBgmPlaying ? 'Pause BGM Deck' : 'Resume Continuous Background Filler Music'}
              >
                {isBgmPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="text-[10px]">{isBgmPlaying ? 'FILLER LOOP' : 'STOP'}</span>
              </button>
            </div>
          </div>

          {/* Auto Play Fade Out Range (1s to 8s) */}
          <div className="p-2.5 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-neutral-300 flex items-center gap-1">
                <span>🎚️</span> Fade Out Duration
              </span>
              <span className="font-mono font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/20 text-[10px]">
                {bgmFadeDurationSec}s
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-neutral-500">1s</span>
              <input
                type="range"
                min="1"
                max="8"
                step="1"
                value={bgmFadeDurationSec}
                onChange={(e) => setBgmFadeDurationSec(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] text-neutral-500">8s</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              {[8, 6, 4, 2, 1].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setBgmFadeDurationSec(s)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                    bgmFadeDurationSec === s
                      ? 'bg-amber-500 text-neutral-950 font-bold'
                      : 'bg-neutral-900 text-neutral-400 hover:text-white'
                  }`}
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>

          {/* Current Loaded Track Info (Deck B) */}
          {activeDeckBTrack ? (
            <div className="p-3 rounded-2xl bg-neutral-900 border border-cyan-500/40 text-xs space-y-2 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] uppercase font-bold text-cyan-400 bg-cyan-950 px-1.5 py-0.2 rounded border border-cyan-500/30">
                      {activeDeckBTrack.format.toUpperCase()}
                    </span>
                    <span className="text-[9px] uppercase font-bold text-neutral-400 truncate">
                      📁 {activeDeckBTrack.subfolder}
                    </span>
                  </div>
                  <p className="font-bold text-white text-sm truncate mt-0.5">{activeDeckBTrack.title}</p>
                  <p className="text-xs text-neutral-300 truncate">
                    by <strong className="text-cyan-300">{activeDeckBTrack.artist}</strong>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-black border border-amber-500/30 block mb-0.5">
                    {Math.round(activeDeckBTrack.bpm * (1 + deckBPitchPercent / 100))} BPM
                  </span>
                  <span className="text-[9px] font-mono text-cyan-300 block">
                    KEY: {activeDeckBTrack.key}
                  </span>
                </div>
              </div>

              {/* Waveform / Progress playback bar */}
              <div className="space-y-1 bg-neutral-950/80 p-2 rounded-xl border border-neutral-850">
                <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
                  <span className="text-emerald-400 font-bold">{formatTimeStr(deckBElapsedSec)}</span>
                  <span className="text-[9px] text-cyan-300 uppercase font-semibold">{activeDeckBTrack.version}</span>
                  <span>{activeDeckBTrack.durationStr}</span>
                </div>
                <div className="h-2 w-full bg-neutral-900 rounded-full overflow-hidden border border-neutral-800 relative">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-600 via-blue-500 to-indigo-400 transition-all duration-300"
                    style={{ width: `${Math.min(100, (deckBElapsedSec / (activeDeckBTrack.durationSec || 240)) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Pitch slider & Cue / Eject */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800 text-[10px]">
                <div className="flex items-center gap-1.5 flex-1">
                  <span className="text-neutral-500 font-mono">PITCH:</span>
                  <input
                    type="range"
                    min="-8"
                    max="8"
                    step="0.5"
                    value={deckBPitchPercent}
                    onChange={(e) => setDeckBPitchPercent(Number(e.target.value))}
                    className="w-20 accent-cyan-500 cursor-pointer h-1 bg-neutral-800 rounded"
                  />
                  <span className="font-mono text-cyan-300 w-9 text-right font-bold">
                    {deckBPitchPercent > 0 ? `+${deckBPitchPercent}` : deckBPitchPercent}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeckBElapsedSec(0);
                    soundEngine.play('scratch');
                  }}
                  className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold cursor-pointer"
                  title="Cue to track start"
                >
                  CUE
                </button>
                <button
                  type="button"
                  onClick={() => setInternalDeckBTrack(null)}
                  className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                  title="Eject / Return to Continuous Atmosphere Filler"
                >
                  Eject
                </button>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 text-xs flex items-center justify-between gap-2">
              <div className="flex-1">
                <span className="text-[10px] uppercase font-bold text-neutral-500 block">Continuous Atmosphere Filler</span>
                <select
                  value={bgmTrackPreset}
                  onChange={(e) => handleChangeBgmGenre(e.target.value as FillerGenre)}
                  className="w-full bg-transparent font-bold text-cyan-300 outline-none text-xs cursor-pointer"
                >
                  <option value="lounge" className="bg-neutral-900 text-white">🎷 Smooth Lounge Jazz &amp; House Chords</option>
                  <option value="lofi" className="bg-neutral-900 text-white">☕ Warm Lo-Fi Chill Beats &amp; Soft Rhodes</option>
                  <option value="club_energy" className="bg-neutral-900 text-white">⚡ Four-On-The-Floor Club Energy Beats</option>
                  <option value="funk_groove" className="bg-neutral-900 text-white">🕺 Funky Slap Bass &amp; Syncopated Comping</option>
                </select>
              </div>
              <Disc className="w-5 h-5 text-cyan-400 animate-spin-slow shrink-0" />
            </div>
          )}

          {/* EQ Knobs (Hi, Mid, Low) & Trim */}
          <div className="grid grid-cols-4 gap-2 pt-1 text-center">
            {/* Trim */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">TRIM</span>
              <input
                type="range"
                min="-12"
                max="12"
                value={bgmGain}
                onChange={(e) => setBgmGain(Number(e.target.value))}
                className="w-full accent-cyan-500 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-neutral-300 block mt-0.5">
                {bgmGain > 0 ? `+${bgmGain}` : bgmGain}dB
              </span>
            </div>

            {/* Hi (Treble) */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">HI</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={bgmEqHi}
                onChange={(e) => setBgmEqHi(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-cyan-300 block mt-0.5">
                {bgmEqHi > 0 ? `+${bgmEqHi}` : bgmEqHi}
              </span>
            </div>

            {/* Mid */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">MID</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={bgmEqMid}
                onChange={(e) => setBgmEqMid(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-cyan-300 block mt-0.5">
                {bgmEqMid > 0 ? `+${bgmEqMid}` : bgmEqMid}
              </span>
            </div>

            {/* Low (Bass) */}
            <div className="bg-neutral-900/60 p-2 rounded-xl border border-neutral-800">
              <span className="text-[10px] font-bold text-neutral-400 block mb-1">BASS</span>
              <input
                type="range"
                min="-10"
                max="10"
                value={bgmEqLow}
                onChange={(e) => setBgmEqLow(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] font-mono text-amber-300 block mt-0.5">
                {bgmEqLow > 0 ? `+${bgmEqLow}` : bgmEqLow}
              </span>
            </div>
          </div>

          {/* MAIN VERTICAL FADER & VU METER SECTION */}
          <div className="bg-neutral-900/80 border border-neutral-800/90 rounded-2xl p-4 flex items-center justify-between gap-4">
            {/* VU Meter Bars */}
            <div className="flex items-center gap-1.5 h-44 bg-neutral-950 p-2 rounded-xl border border-neutral-800">
              <div className="w-4 h-full flex flex-col justify-end gap-1">
                {[...Array(14)].map((_, i) => {
                  const levelThreshold = ((14 - i) / 14) * 100;
                  const isLit = vuB >= levelThreshold;
                  let color = 'bg-cyan-500';
                  if (i < 3) color = 'bg-red-500';
                  else if (i < 6) color = 'bg-amber-400';

                  return (
                    <div
                      key={i}
                      className={`h-2 rounded-sm transition-all duration-75 ${
                        isLit ? `${color} shadow-sm shadow-${color}/50` : 'bg-neutral-800/50'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-[9px] font-mono text-neutral-500 uppercase -rotate-90 origin-center whitespace-nowrap">
                VU PEAK
              </span>
            </div>

            {/* Fader Slider Track */}
            <div className="flex-1 flex flex-col items-center gap-3">
              <div className="flex items-center justify-between w-full text-xs font-mono">
                <span className="text-neutral-500 text-[10px]">GAIN LEVEL</span>
                <span className="font-bold text-cyan-400">{bgmVolume}% ({formatDb(bgmVolume)})</span>
              </div>

              {/* Large Vertical Fader Handle */}
              <div className="h-44 w-full flex items-center justify-center relative">
                <div className="absolute inset-y-0 w-3 bg-neutral-950 rounded-full border border-neutral-800" />
                <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 flex flex-col justify-between text-[8px] font-mono text-neutral-600 pointer-events-none">
                  <span>+6</span>
                  <span>0</span>
                  <span>-6</span>
                  <span>-12</span>
                  <span>-24</span>
                  <span>-∞</span>
                </div>

                <input
                  type="range"
                  min="0"
                  max="100"
                  value={bgmVolume}
                  onChange={(e) => setBgmVolume(Number(e.target.value))}
                  className="w-44 -rotate-90 appearance-none bg-transparent cursor-pointer z-10 accent-cyan-500"
                  style={{
                    height: '36px',
                  }}
                />
              </div>

              {/* Quick Volume Presets */}
              <div className="flex items-center gap-1 w-full justify-between">
                {[0, 40, 65, 90].map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      setBgmVolume(v);
                      soundEngine.play('ding');
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                      bgmVolume === v
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Channel Control Toggles: Mute, Solo, Auto-Duck Indicator */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsBgmMuted(!isBgmMuted)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                  isBgmMuted
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'bg-neutral-900 text-neutral-300 border border-neutral-800 hover:bg-neutral-800'
                }`}
              >
                {isBgmMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isBgmMuted ? 'MUTED' : 'MUTE'}</span>
              </button>

              <button
                onClick={() => setIsBgmSolo(!isBgmSolo)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isBgmSolo
                    ? 'bg-cyan-500 text-neutral-950 font-black shadow-md'
                    : 'bg-neutral-900 text-neutral-400 border border-neutral-800 hover:text-white'
                }`}
              >
                SOLO
              </button>
            </div>

            {/* Auto Ducking status tag */}
            {autoDucking && karaokeVolume > 40 && isKaraokePlaying && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold flex items-center gap-1 animate-pulse">
                <Zap className="w-3 h-3" /> DUCKED -12dB
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* PROFESSIONAL LIVE MICROPHONE SIDECHAIN DUCKING MODULE */}
      {/* ========================================================= */}
      <div className="bg-neutral-950 border-2 border-emerald-500/40 rounded-2xl p-4 sm:p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-lg transition ${
              isLiveMicActive
                ? 'bg-gradient-to-tr from-emerald-500 to-teal-600 shadow-emerald-500/30 animate-pulse'
                : 'bg-neutral-800 text-neutral-400'
            }`}>
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  DJ Microphone Live Sidechain Ducking
                </h3>
                {isLiveMicActive && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-black uppercase flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    {isSimulatedMic ? 'VOICE SIMULATOR' : 'HARDWARE MIC LIVE'}
                  </span>
                )}
                {isDucking && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase animate-bounce">
                    ⚡ MUSIC DUCKED -{duckingDepth}%
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400">
                Direct Web Audio hardware capture • Instant 25ms music ducking &amp; PA speaker pass-through
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto flex-wrap">
            {/* Live Mic Toggle */}
            <button
              onClick={handleToggleLiveMic}
              className={`py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 cursor-pointer ${
                isLiveMicActive
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/30 border border-emerald-500'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-700'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {isLiveMicActive ? 'Mic Active (Tap to Mute)' : '🎙️ Connect Live DJ Mic'}
            </button>

            {/* Manual DJ Talkover Button */}
            <button
              onClick={handleToggleTalkover}
              className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition active:scale-95 cursor-pointer ${
                isTalkoverActive
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-lg shadow-amber-500/40 border-2 border-amber-300 animate-pulse'
                  : 'bg-neutral-900 hover:bg-neutral-800 text-amber-400 border border-amber-500/40'
              }`}
              title="Instantly duck background music by 80% to speak"
            >
              <Radio className="w-3.5 h-3.5" />
              {isTalkoverActive ? 'TALKOVER ON (DUCKING)' : 'DJ TALKOVER'}
            </button>
          </div>
        </div>

        {/* Live Mic VU Meter & Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 items-center">
          {/* Real-time Hardware Mic VU Level */}
          <div className="md:col-span-5 bg-neutral-900/90 border border-neutral-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-neutral-400 flex items-center gap-1.5">
                <Mic className="w-3 h-3 text-emerald-400" /> Mic Input Signal (VU)
              </span>
              <span className="font-mono text-xs font-bold text-emerald-400">
                {isLiveMicActive ? `${liveMicLevel}%` : 'Offline'}
              </span>
            </div>

            {/* Animated 18-step LED VU meter */}
            <div className="h-4 bg-neutral-950 rounded-lg p-1 border border-neutral-800 flex items-center gap-1">
              {[...Array(18)].map((_, i) => {
                const threshold = ((i + 1) / 18) * 100;
                const active = isLiveMicActive && liveMicLevel >= threshold;
                const isPeak = i >= 15;
                const isMid = i >= 10;
                return (
                  <div
                    key={i}
                    className={`flex-1 h-full rounded-xs transition-colors duration-75 ${
                      active
                        ? isPeak
                          ? 'bg-red-500 shadow-sm shadow-red-500'
                          : isMid
                          ? 'bg-amber-400 shadow-sm shadow-amber-400'
                          : 'bg-emerald-400 shadow-sm shadow-emerald-400'
                        : 'bg-neutral-800/60'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
              <span>-36 dB</span>
              <span className={liveMicLevel >= micThreshold ? 'text-amber-400 font-bold' : ''}>Threshold: {micThreshold}%</span>
              <span>0 dB Peak</span>
            </div>
          </div>

          {/* Sidechain Parameters: Sensitivity Threshold & Ducking Depth */}
          <div className="md:col-span-7 grid grid-cols-2 gap-3">
            <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-300">Voice Sensitivity</span>
                <span className="font-mono text-xs text-cyan-400 font-bold">{micThreshold}%</span>
              </div>
              <input
                type="range"
                min="5"
                max="50"
                value={micThreshold}
                onChange={(e) => handleMicThresholdChange(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] text-neutral-400 block">
                Lower = ducks easily • Higher = only loud voice
              </span>
            </div>

            <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-300">Ducking Depth</span>
                <span className="font-mono text-xs text-amber-400 font-bold">-{duckingDepth}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="95"
                value={duckingDepth}
                onChange={(e) => handleDuckingDepthChange(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
              <span className="text-[10px] text-neutral-400 block">
                Music drops {duckingDepth}% during voice talkover
              </span>
            </div>
          </div>

          {/* PA Speaker Pass-Through Controls */}
          <div className="md:col-span-12 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-800/80">
            <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <span className="font-bold text-xs text-white block">Speaker PA Pass-Through</span>
                <span className="text-[10px] text-neutral-400 block">
                  {isMicOutputMuted ? 'Muted to Speakers (Sidechain Only)' : 'Broadcast Live Mic Audio to Room PA Speakers'}
                </span>
              </div>
              <button
                onClick={handleToggleMicOutputMute}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  isMicOutputMuted
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {isMicOutputMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isMicOutputMuted ? 'PA MUTED' : 'PA ACTIVE'}</span>
              </button>
            </div>

            <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-3 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-neutral-300">PA Mic Output Level</span>
                <span className="font-mono text-xs text-emerald-400 font-bold">{isMicOutputMuted ? 'Muted' : `${micOutputVolume}%`}</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={isMicOutputMuted ? 0 : micOutputVolume}
                onChange={(e) => handleMicOutputVolumeChange(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MASTER SECTION: HORIZONTAL CROSSFADER & MASTER OUTPUT */}
      {/* ========================================================= */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800/80 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Crossfader &amp; Master Bus
            </h3>
          </div>

          {/* Crossfader Curve & Auto-Ducking Toggles */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setAutoDucking(!autoDucking)}
              className={`py-1 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                autoDucking
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm'
                  : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300'
              }`}
              title="Automatically lowers Background Music when Karaoke singer performs"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Auto-Duck BGM: {autoDucking ? 'ON' : 'OFF'}</span>
            </button>

            <button
              onClick={() => setCrossfaderCurve(crossfaderCurve === 'smooth' ? 'sharp' : 'smooth')}
              className="py-1 px-2.5 rounded-xl text-xs font-bold bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 transition cursor-pointer"
            >
              Curve: <strong className="text-cyan-400 capitalize">{crossfaderCurve}</strong>
            </button>

            <button
              onClick={() => setIsCrossfaderReversed(!isCrossfaderReversed)}
              className={`py-1 px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                isCrossfaderReversed
                  ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40'
                  : 'bg-neutral-900 text-neutral-500 border-neutral-800 hover:text-neutral-300'
              }`}
              title="Reverse Crossfader Direction (Hamster Switch)"
            >
              Hamster: {isCrossfaderReversed ? 'REV' : 'NORM'}
            </button>
          </div>
        </div>

        {/* HORIZONTAL CROSSFADER INTERACTION */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <button
              onClick={() => snapCrossfader(-100)}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                crossfaderPos === -100
                  ? 'bg-fuchsia-600 text-white border-fuchsia-500 shadow-md shadow-fuchsia-600/30'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              <span>◀ DECK A</span>
              <span className="text-[10px] opacity-75">(Karaoke Solo)</span>
            </button>

            <button
              onClick={() => snapCrossfader(0)}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                crossfaderPos === 0
                  ? 'bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white border-transparent shadow-md'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              <span>🎚️ 50 / 50 BLEND</span>
            </button>

            <button
              onClick={() => snapCrossfader(100)}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition cursor-pointer ${
                crossfaderPos === 100
                  ? 'bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-600/30'
                  : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
              }`}
            >
              <span className="text-[10px] opacity-75">(BGM Solo)</span>
              <span>DECK B ▶</span>
            </button>
          </div>

          {/* Crossfader Slider Track */}
          <div className="relative pt-2 pb-1">
            <div className="h-4 bg-neutral-900 rounded-full border border-neutral-800 overflow-hidden flex items-center relative">
              {/* Center Detent Marker */}
              <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-amber-400/80 -translate-x-1/2 z-0" />

              {/* Gradient Fill from Left or Right */}
              <div
                className="h-full bg-gradient-to-r from-fuchsia-600 via-purple-600 to-cyan-500 opacity-60"
                style={{ width: '100%' }}
              />
            </div>

            <input
              type="range"
              min="-100"
              max="100"
              value={crossfaderPos}
              onChange={(e) => setCrossfaderPos(Number(e.target.value))}
              className="w-full absolute inset-y-0 h-8 opacity-0 cursor-ew-resize z-20"
            />

            {/* Custom Crossfader Cap Graphic */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-8 h-10 bg-gradient-to-b from-neutral-200 to-neutral-400 rounded-lg shadow-xl border-2 border-neutral-900 flex items-center justify-center pointer-events-none transition-transform duration-75"
              style={{
                left: `calc(${((crossfaderPos + 100) / 200) * 100}% - 16px)`,
              }}
            >
              <div className="w-1 h-6 bg-red-600 rounded-full" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 pt-1">
            <span className="text-fuchsia-400">100% Karaoke</span>
            <span className="text-neutral-400">Position: {crossfaderPos > 0 ? `+${crossfaderPos} (B)` : crossfaderPos < 0 ? `${crossfaderPos} (A)` : 'CENTER'}</span>
            <span className="text-cyan-400">100% House BGM</span>
          </div>
        </div>

        {/* MASTER VOLUME & STEREO VU METERS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-neutral-900">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">MASTER BROADCAST LEVEL</span>
              <span className="text-[10px] text-neutral-400">Sent to Live Big Screen Stage &amp; Audience Phones</span>
            </div>
          </div>

          <div className="flex items-center gap-4 flex-1 max-w-md">
            {/* Master Stereo Peak LED Meters */}
            <div className="flex flex-col gap-1 w-28 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono text-neutral-500 w-3">L</span>
                <div className="flex-1 h-2 bg-neutral-900 rounded-full overflow-hidden flex">
                  <div
                    className={`h-full transition-all duration-75 ${
                      vuMasterL > 85 ? 'bg-red-500' : vuMasterL > 70 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${vuMasterL}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono text-neutral-500 w-3">R</span>
                <div className="flex-1 h-2 bg-neutral-900 rounded-full overflow-hidden flex">
                  <div
                    className={`h-full transition-all duration-75 ${
                      vuMasterR > 85 ? 'bg-red-500' : vuMasterR > 70 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${vuMasterR}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Master Slider */}
            <div className="flex items-center gap-2 flex-1">
              <Volume2 className="w-4 h-4 text-neutral-400" />
              <input
                type="range"
                min="0"
                max="100"
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-2 bg-neutral-800 rounded-lg"
              />
              <span className="text-xs font-mono font-bold text-amber-300 w-10 text-right">
                {masterVolume}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. SEARCH ASSIGNED MUSIC FOLDER & PLAYLISTS (STANDALONE FALLBACK ONLY) */}
      {/* ========================================================================= */}
      {!hideEmbeddedBrowser && (
        <div className="border-t border-neutral-800/80 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-fuchsia-600 flex items-center justify-center text-white shadow-md">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white font-display uppercase tracking-wide">
                  Music Folder Track Loader &amp; Playlists
                </h3>
                <p className="text-[10px] text-neutral-400">
                  Search assigned music library &bull; Load Deck A &amp; Deck B &bull; Playlist Management &amp; Quick Sort
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMusicBrowser((prev) => !prev)}
              className="py-1 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{showMusicBrowser ? 'Collapse Library' : 'Expand Music Library (68k)'}</span>
            </button>
          </div>

          {showMusicBrowser && (
            <DjMusicLibraryBrowser
              onLoadTrackDeckA={handleLoadTrackA}
              onLoadTrackDeckB={handleLoadTrackB}
              loadedDeckATrackId={activeDeckATrack?.id}
              loadedDeckBTrackId={activeDeckBTrack?.id}
            />
          )}
        </div>
      )}
    </div>
  );
};
