import React, { useState, useEffect, useRef } from 'react';
import {
  TransitionPreviewConfig,
  TransitionPreviewStatus,
  CrossfadeCurve,
  FillerGenre,
  SingerFinishTransitionRules,
  SongRequest,
} from '../types';
import { ambientAudioService } from '../services/ambientAudioService';
import { soundEngine, playVirtualHostAnnouncement } from '../utils/audio/audio';
import {
  X,
  Play,
  RotateCcw,
  Check,
  Headphones,
  Radio,
  Sliders,
  Sparkles,
  Music,
  Disc,
  Mic,
  Clock,
  Volume2,
  Zap,
  HelpCircle,
  SlidersHorizontal,
  Flame,
} from 'lucide-react';

interface TransitionAuditionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSong?: SongRequest | null;
  nextSong?: SongRequest | null;
  transitionRules: SingerFinishTransitionRules;
  onApplyRulesToLive: (updatedRules: Partial<SingerFinishTransitionRules>) => void;
  isEmbedded?: boolean;
}

export const TransitionAuditionModal: React.FC<TransitionAuditionModalProps> = ({
  isOpen,
  onClose,
  currentSong,
  nextSong,
  transitionRules,
  onApplyRulesToLive,
  isEmbedded = false,
}) => {
  // Config state
  const [outgoingTitle, setOutgoingTitle] = useState(currentSong?.songTitle || "Livin' on a Prayer");
  const [outgoingSinger, setOutgoingSinger] = useState(currentSong?.singerName || 'Jordan Vance');
  const [nextTitle, setNextTitle] = useState(nextSong?.songTitle || "Don't Stop Believin'");
  const [nextSinger, setNextSinger] = useState(nextSong?.singerName || 'Elena Rostova');
  const [fillerGenre, setFillerGenre] = useState<FillerGenre>('lounge');
  const [crossfadeDurationSec, setCrossfadeDurationSec] = useState<number>(
    transitionRules.crossfadeDurationSec || 3
  );
  const [crossfadeCurve, setCrossfadeCurve] = useState<CrossfadeCurve>('equal_power');
  const [playOutroStinger, setPlayOutroStinger] = useState<boolean>(transitionRules.playOutroStinger);
  const [stingerSound, setStingerSound] = useState<'cheer' | 'applause' | 'fanfare' | 'airhorn'>(
    transitionRules.outroStingerSound || 'cheer'
  );
  const [intermissionDurationSec, setIntermissionDurationSec] = useState<number>(
    transitionRules.intermissionDurationSec || 15
  );
  const [announcementTemplate, setAnnouncementTemplate] = useState<string>(
    transitionRules.singerAnnouncementTemplate ||
      "Give it up for {previousSinger}! Coming to the stage next is {nextSinger} singing {songTitle}!"
  );
  const [duckFillerOnCall, setDuckFillerOnCall] = useState<boolean>(
    transitionRules.duckFillerOnSingerCall ?? true
  );
  const [isAuditionOnly, setIsAuditionOnly] = useState<boolean>(true); // Private preview bus vs live stage

  // Live status from ambientAudioService
  const [previewStatus, setPreviewStatus] = useState<TransitionPreviewStatus>(
    ambientAudioService.getStatus()
  );
  const [vuLevels, setVuLevels] = useState<{ karaokeLevel: number; fillerLevel: number }>({
    karaokeLevel: 0,
    fillerLevel: 0,
  });
  const [appliedNotification, setAppliedNotification] = useState<string | null>(null);

  const vuRafRef = useRef<number | null>(null);

  // Subscribe to service state changes
  useEffect(() => {
    const unsub = ambientAudioService.subscribe((status) => {
      setPreviewStatus(status);
    });
    return unsub;
  }, []);

  // Sync VU Meter levels when active
  useEffect(() => {
    let active = true;
    const pollVu = () => {
      if (!active) return;
      if (previewStatus.isActive) {
        setVuLevels(ambientAudioService.getVuLevels());
      } else {
        setVuLevels({ karaokeLevel: 0, fillerLevel: 0 });
      }
      vuRafRef.current = requestAnimationFrame(pollVu);
    };
    vuRafRef.current = requestAnimationFrame(pollVu);

    return () => {
      active = false;
      if (vuRafRef.current) cancelAnimationFrame(vuRafRef.current);
    };
  }, [previewStatus.isActive]);

  // Clean up preview on modal close
  useEffect(() => {
    if (!isOpen) {
      ambientAudioService.stopTransitionPreview();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartAudition = () => {
    const config: TransitionPreviewConfig = {
      outgoingTitle,
      outgoingSinger,
      nextSinger,
      nextTitle,
      fillerGenre,
      crossfadeDurationSec,
      curve: crossfadeCurve,
      playOutroStinger,
      stingerSound,
      intermissionDurationSec,
      announcementTemplate,
      duckFillerOnCall,
      previewAuditionOnly: isAuditionOnly,
    };

    ambientAudioService.startTransitionPreview(config);
    soundEngine.play('ding');
  };

  const handleStopAudition = () => {
    ambientAudioService.stopTransitionPreview();
  };

  const handleApplyToLive = () => {
    onApplyRulesToLive({
      crossfadeDurationSec,
      playOutroStinger,
      outroStingerSound: stingerSound,
      intermissionDurationSec,
      singerAnnouncementTemplate: announcementTemplate,
      duckFillerOnSingerCall: duckFillerOnCall,
    });
    setAppliedNotification('✓ Transition settings pushed live to stage audience!');
    soundEngine.play('ding');
    setTimeout(() => setAppliedNotification(null), 3500);
  };

  const handleTestStingerSound = () => {
    soundEngine.play(stingerSound);
  };

  const handleTestAnnouncementVoice = () => {
    const text = announcementTemplate
      .replace(/\{previousSinger\}/gi, outgoingSinger)
      .replace(/\{nextSinger\}/gi, nextSinger)
      .replace(/\{songTitle\}/gi, nextTitle);

    playVirtualHostAnnouncement(text);
  };

  return (
    <div className={isEmbedded ? "w-full animate-fadeIn" : "fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"}>
      <div className={`relative w-full ${isEmbedded ? "rounded-3xl shadow-2xl" : "max-w-4xl my-auto max-h-[95vh] rounded-3xl shadow-2xl"} bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col`}>
        {/* MODAL HEADER */}
        <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white font-display">
                  Audition Crossfade Transition
                </h2>
                <span className="text-[10px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  Private Host Cue
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Audition the karaoke-to-filler crossfade and singer announcement privately before audience hear it live.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              ambientAudioService.stopTransitionPreview();
              onClose();
            }}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer self-end sm:self-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* NOTIFICATION BANNER */}
        {appliedNotification && (
          <div className="px-6 py-2.5 bg-emerald-500/20 border-b border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
            <Check className="w-4 h-4 shrink-0" />
            <span>{appliedNotification}</span>
          </div>
        )}

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* ========================================================================= */}
          {/* INTERACTIVE DUAL-DECK CROSSFADER CONSOLE                                  */}
          {/* ========================================================================= */}
          <div className="p-5 rounded-3xl bg-neutral-950 border border-neutral-800 relative overflow-hidden space-y-4">
            <div className="flex items-center justify-between text-xs border-b border-neutral-800/80 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
                <span className="font-bold uppercase tracking-wider text-white">Live Transition Bus Monitor</span>
              </div>

              {/* Private Cue vs Stage Toggle */}
              <div className="flex items-center gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-xs">
                <button
                  type="button"
                  onClick={() => setIsAuditionOnly(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    isAuditionOnly
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                  title="Audition only in host headphones (doesn't cut into stage)"
                >
                  <Headphones className="w-3 h-3" />
                  <span>Host Headphones</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsAuditionOnly(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                    !isAuditionOnly
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                  title="Rehearse over master stage speakers"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Stage Master</span>
                </button>
              </div>
            </div>

            {/* DUAL DECKS & CENTRAL CROSSFADER */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* DECK A: KARAOKE OUTRO */}
              <div className="md:col-span-4 p-4 rounded-2xl bg-neutral-900 border border-fuchsia-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-fuchsia-400 bg-fuchsia-950 px-2 py-0.5 rounded border border-fuchsia-800/40">
                    DECK A &bull; KARAOKE
                  </span>
                  <span className="text-xs font-mono font-bold text-white">
                    {Math.round(previewStatus.karaokeVolume * 100)}% VOL
                  </span>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white truncate">{outgoingTitle}</h4>
                  <p className="text-[11px] text-fuchsia-300 truncate">Singer: {outgoingSinger}</p>
                </div>

                {/* Animated VU Meter LED */}
                <div className="space-y-1">
                  <div className="h-2 w-full bg-neutral-950 rounded-full overflow-hidden p-0.5 border border-neutral-800">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 rounded-full transition-all duration-75"
                      style={{ width: `${vuLevels.karaokeLevel}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-neutral-500">
                    <span>-&infin;</span>
                    <span>-12dB</span>
                    <span>0dB</span>
                  </div>
                </div>
              </div>

              {/* CENTER: CROSSFADER KNOB & CURVE */}
              <div className="md:col-span-4 p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 space-y-3 text-center">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-fuchsia-400 font-bold">Deck A</span>
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    {Math.round(previewStatus.crossfadeProgress * 100)}% Crossfaded
                  </span>
                  <span className="text-cyan-400 font-bold">Deck B</span>
                </div>

                {/* Dynamic Crossfader Slider Track */}
                <div className="relative py-2">
                  <div className="h-3 w-full bg-neutral-950 rounded-full border border-neutral-800 overflow-hidden relative">
                    {/* Fill envelopes */}
                    <div
                      className="absolute left-0 top-0 bottom-0 bg-fuchsia-600/40"
                      style={{ width: `${(1 - previewStatus.crossfadeProgress) * 50}%` }}
                    />
                    <div
                      className="absolute right-0 top-0 bottom-0 bg-cyan-600/40"
                      style={{ width: `${previewStatus.crossfadeProgress * 50}%` }}
                    />
                  </div>
                  {/* Slider Thumb / Crossfader Handle */}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-6 h-7 bg-gradient-to-b from-neutral-200 to-neutral-400 rounded border-2 border-neutral-950 shadow-lg cursor-pointer transition-all duration-75 flex items-center justify-center text-[10px] font-bold text-neutral-900"
                    style={{
                      left: `calc(${previewStatus.crossfadeProgress * 100}% - 12px)`,
                    }}
                  >
                    ||
                  </div>
                </div>

                {/* Curve Selector */}
                <div className="flex items-center justify-center gap-1">
                  {(['equal_power', 'linear', 'slow_cut'] as const).map((crv) => (
                    <button
                      key={crv}
                      type="button"
                      disabled={previewStatus.isActive}
                      onClick={() => setCrossfadeCurve(crv)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer capitalize disabled:opacity-50 ${
                        crossfadeCurve === crv
                          ? 'bg-cyan-500 text-neutral-950 shadow-sm'
                          : 'bg-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {crv.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* DECK B: AMBIENT FILLER */}
              <div className="md:col-span-4 p-4 rounded-2xl bg-neutral-900 border border-cyan-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800/40">
                    DECK B &bull; AMBIENT FILLER
                  </span>
                  <span className="text-xs font-mono font-bold text-white">
                    {Math.round(previewStatus.fillerVolume * 100)}% VOL
                  </span>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white truncate capitalize">
                    {fillerGenre.replace('_', ' ')} Intermission Beat
                  </h4>
                  <p className="text-[11px] text-cyan-300 truncate">Anti-Dead-Air Continuous</p>
                </div>

                {/* Animated VU Meter LED */}
                <div className="space-y-1">
                  <div className="h-2 w-full bg-neutral-950 rounded-full overflow-hidden p-0.5 border border-neutral-800">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 via-cyan-400 to-indigo-500 rounded-full transition-all duration-75"
                      style={{ width: `${vuLevels.fillerLevel}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-neutral-500">
                    <span>-&infin;</span>
                    <span>-12dB</span>
                    <span>0dB</span>
                  </div>
                </div>
              </div>
            </div>

            {/* AUTO-VOLUME NORMALIZATION & LOUDNESS MATCH MONITOR */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-neutral-950 via-neutral-900 to-neutral-950 border border-emerald-500/30 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Auto Volume Normalization Engine</span>
                  </span>
                  <span className="text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.2 rounded font-bold">
                    LUFS Reference Matched
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Toggle Normalization */}
                  <button
                    type="button"
                    onClick={() =>
                      ambientAudioService.setNormalizationEnabled(
                        !previewStatus.normalizationStatus?.enabled
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer flex items-center gap-1 ${
                      previewStatus.normalizationStatus?.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-neutral-800 text-neutral-400 border-neutral-700'
                    }`}
                  >
                    <span>Auto-Gain:</span>
                    <span className="font-mono">
                      {previewStatus.normalizationStatus?.enabled ? 'ACTIVE (ON)' : 'BYPASS (OFF)'}
                    </span>
                  </button>

                  {/* Target Loudness Presets */}
                  <div className="flex items-center bg-neutral-950 p-0.5 rounded-lg border border-neutral-800 text-[10px] font-mono font-bold">
                    {[-16, -14, -12].map((db) => {
                      const isSel = previewStatus.normalizationStatus?.targetLoudnessDb === db;
                      return (
                        <button
                          key={db}
                          type="button"
                          onClick={() => ambientAudioService.setTargetLoudnessDb(db)}
                          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                            isSel
                              ? 'bg-emerald-500 text-neutral-950 font-black shadow-sm'
                              : 'text-neutral-400 hover:text-white'
                          }`}
                          title={`${db} dBFS Broadcast Target`}
                        >
                          {db}dB
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Deck Level & Offset Comparison Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
                <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                  <span className="text-neutral-400 text-[11px]">Deck A (Karaoke):</span>
                  <div className="text-right">
                    <span className="text-white font-bold">
                      {previewStatus.normalizationStatus?.karaokeRmsDb || -14.0} dBFS
                    </span>
                    <span className="block text-[10px] text-fuchsia-400">
                      Offset: {previewStatus.normalizationStatus && previewStatus.normalizationStatus.karaokeGainOffsetDb > 0 ? '+' : ''}
                      {previewStatus.normalizationStatus?.karaokeGainOffsetDb || 0.0} dB
                    </span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                  <span className="text-neutral-400 text-[11px]">Deck B (Filler):</span>
                  <div className="text-right">
                    <span className="text-white font-bold">
                      {previewStatus.normalizationStatus?.fillerRmsDb || -14.0} dBFS
                    </span>
                    <span className="block text-[10px] text-cyan-400">
                      Offset: {previewStatus.normalizationStatus && previewStatus.normalizationStatus.fillerGainOffsetDb > 0 ? '+' : ''}
                      {previewStatus.normalizationStatus?.fillerGainOffsetDb || 0.0} dB
                    </span>
                  </div>
                </div>

                <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between">
                  <span className="text-neutral-400 text-[11px]">Deck Delta:</span>
                  <div className="text-right">
                    <span className="text-emerald-400 font-bold">
                      {previewStatus.normalizationStatus?.loudnessDeltaDb || 0.0} dB
                    </span>
                    <span className="block text-[10px] text-emerald-300 font-sans font-bold">
                      {previewStatus.normalizationStatus?.isMatched ? '✓ Balanced' : 'Leveling...'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* TIMELINE PROGRESS & STATUS TICKER */}
            <div className="p-3 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      previewStatus.isActive ? 'bg-cyan-400 animate-ping' : 'bg-neutral-600'
                    }`}
                  />
                  <span className="font-bold text-white">{previewStatus.statusMessage}</span>
                </div>
                <span className="font-mono text-xs text-amber-400 font-bold">
                  {previewStatus.elapsedSec.toFixed(1)}s / {previewStatus.totalDurationSec.toFixed(1)}s
                </span>
              </div>

              {/* Timeline Progress Bar */}
              <div className="h-1.5 w-full bg-neutral-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-500 via-cyan-400 to-emerald-400 transition-all duration-100"
                  style={{
                    width: `${
                      previewStatus.totalDurationSec > 0
                        ? (previewStatus.elapsedSec / previewStatus.totalDurationSec) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>

              {/* Phase Indicators */}
              <div className="grid grid-cols-4 gap-1 text-center pt-1">
                <span
                  className={`text-[10px] font-bold py-1 rounded ${
                    previewStatus.phase === 'karaoke_outro'
                      ? 'bg-fuchsia-600 text-white font-black'
                      : 'text-neutral-500 bg-neutral-950/40'
                  }`}
                >
                  1. Outro Cadence
                </span>
                <span
                  className={`text-[10px] font-bold py-1 rounded ${
                    previewStatus.phase === 'crossfading'
                      ? 'bg-indigo-600 text-white font-black animate-pulse'
                      : 'text-neutral-500 bg-neutral-950/40'
                  }`}
                >
                  2. Crossfade ({crossfadeDurationSec}s)
                </span>
                <span
                  className={`text-[10px] font-bold py-1 rounded ${
                    previewStatus.phase === 'filler_playing'
                      ? 'bg-cyan-600 text-white font-black'
                      : 'text-neutral-500 bg-neutral-950/40'
                  }`}
                >
                  3. Intermission ({intermissionDurationSec}s)
                </span>
                <span
                  className={`text-[10px] font-bold py-1 rounded ${
                    previewStatus.phase === 'announcing' || previewStatus.phase === 'singer_cued'
                      ? 'bg-emerald-600 text-white font-black animate-pulse'
                      : 'text-neutral-500 bg-neutral-950/40'
                  }`}
                >
                  4. Voice &amp; Next Singer
                </span>
              </div>
            </div>

            {/* AUDITION PLAYBACK BUTTONS */}
            <div className="flex items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                {!previewStatus.isActive ? (
                  <button
                    type="button"
                    onClick={handleStartAudition}
                    className="py-2 px-5 rounded-xl bg-gradient-to-r from-cyan-600 via-indigo-600 to-fuchsia-600 hover:from-cyan-500 hover:to-fuchsia-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-cyan-900/30 transition cursor-pointer active:scale-95"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play Audition Transition</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopAudition}
                    className="py-2 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-rose-900/30 transition cursor-pointer active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Stop Audition</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleTestStingerSound}
                  className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  title="Test selected applause/cheer stinger sound"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Test {stingerSound}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestAnnouncementVoice}
                  className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  title="Test speech synthesis announcement"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Test Announcement</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleApplyToLive}
                className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer active:scale-95"
              >
                <Check className="w-4 h-4" />
                <span>Apply to Live Show</span>
              </button>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* TRANSITION TUNING PARAMETERS (2 COLUMNS)                                  */}
          {/* ========================================================================= */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* COLUMN 1: TRACK & SINGER CONTEXT */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <span>🎤</span> Audition Test Singers &amp; Tracks
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-neutral-400 font-semibold mb-1">
                    Outgoing Singer Name:
                  </label>
                  <input
                    type="text"
                    value={outgoingSinger}
                    onChange={(e) => setOutgoingSinger(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-400 font-semibold mb-1">
                    Outgoing Song Title:
                  </label>
                  <input
                    type="text"
                    value={outgoingTitle}
                    onChange={(e) => setOutgoingTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-neutral-400 font-semibold mb-1">
                    Next Singer Name:
                  </label>
                  <input
                    type="text"
                    value={nextSinger}
                    onChange={(e) => setNextSinger(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-cyan-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-neutral-400 font-semibold mb-1">
                    Next Song Title:
                  </label>
                  <input
                    type="text"
                    value={nextTitle}
                    onChange={(e) => setNextTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-cyan-300 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-neutral-400 font-semibold mb-1">
                  Ambient Filler Vibe / Genre:
                </label>
                <select
                  value={fillerGenre}
                  onChange={(e) => setFillerGenre(e.target.value as FillerGenre)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs font-bold text-white cursor-pointer"
                >
                  <option value="lounge">🎷 Smooth Cocktail Lounge &amp; Rhodes Chords</option>
                  <option value="lofi">☕ Warm Lo-Fi Chill Beats &amp; Soft Electric Piano</option>
                  <option value="club_energy">⚡ Four-on-the-Floor Club Dance Beats</option>
                  <option value="funk_groove">🕺 Retro Funk Slap Bass &amp; Syncopated Comping</option>
                </select>
              </div>
            </div>

            {/* COLUMN 2: TIMING, CROSSFADE & STINGER */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <span>⚡</span> Crossfade Duration &amp; Buffer
              </h4>

              {/* Crossfade Duration Slider */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300 font-semibold">Crossfade Duration:</span>
                  <span className="font-mono text-amber-400 font-bold">{crossfadeDurationSec}s</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-neutral-500">1s</span>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    step="1"
                    value={crossfadeDurationSec}
                    onChange={(e) => setCrossfadeDurationSec(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
                  />
                  <span className="text-[10px] text-neutral-500">8s</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  {[1, 2, 3, 4, 6, 8].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setCrossfadeDurationSec(s)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                        crossfadeDurationSec === s
                          ? 'bg-amber-500 text-neutral-950 font-bold'
                          : 'bg-neutral-900 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Intermission Buffer */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300 font-semibold">Intermission Buffer Timer:</span>
                  <span className="font-mono text-cyan-400 font-bold">{intermissionDurationSec}s</span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  {[10, 15, 20, 30, 45, 60].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setIntermissionDurationSec(s)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition cursor-pointer ${
                        intermissionDurationSec === s
                          ? 'bg-cyan-500 text-neutral-950 font-bold'
                          : 'bg-neutral-900 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Stinger Selection */}
              <div className="space-y-1 pt-1 border-t border-neutral-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-300 font-semibold">Outro Stinger FX:</span>
                  <label className="flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={playOutroStinger}
                      onChange={(e) => setPlayOutroStinger(e.target.checked)}
                      className="rounded border-neutral-700 bg-neutral-900 text-fuchsia-500"
                    />
                    <span>Enabled</span>
                  </label>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['cheer', 'applause', 'fanfare', 'airhorn'] as const).map((snd) => (
                    <button
                      key={snd}
                      type="button"
                      onClick={() => setStingerSound(snd)}
                      className={`py-1 rounded text-[10px] font-bold capitalize transition cursor-pointer ${
                        stingerSound === snd
                          ? 'bg-fuchsia-600 text-white font-black'
                          : 'bg-neutral-900 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {snd}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ANNOUNCEMENT TEMPLATE */}
          <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-cyan-400" />
                <span>Audible Next Singer Announcement Template:</span>
              </span>
              <label className="flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={duckFillerOnCall}
                  onChange={(e) => setDuckFillerOnCall(e.target.checked)}
                  className="rounded border-neutral-700 bg-neutral-900 text-cyan-500"
                />
                <span>Duck Filler (-70%) During Speech</span>
              </label>
            </div>
            <textarea
              rows={2}
              value={announcementTemplate}
              onChange={(e) => setAnnouncementTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 font-mono"
            />
            <div className="flex items-center justify-between text-[10px] text-neutral-500">
              <span>
                Available variables: <code>{'{previousSinger}'}</code>, <code>{'{nextSinger}'}</code>, <code>{'{songTitle}'}</code>
              </span>
              <button
                type="button"
                onClick={handleTestAnnouncementVoice}
                className="text-cyan-400 hover:text-cyan-300 font-bold underline cursor-pointer"
              >
                Listen Now &rarr;
              </button>
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2 text-neutral-400">
            <Headphones className="w-4 h-4 text-cyan-400" />
            <span>
              {isAuditionOnly
                ? 'Private Auditioning Mode: Sound only plays to host.'
                : 'Stage Monitor Mode: Audio plays on master venue speakers.'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                ambientAudioService.stopTransitionPreview();
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleApplyToLive}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply to Live Show</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
