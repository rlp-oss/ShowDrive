/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Master Visual Beat-Match Phase Synchronization Bar + Auto Room Tuning Calibration Drawer
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  CheckCircle2,
  Loader2,
  Mic,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  DeckBeatGridState,
  ROOM_EQ_BANDS,
  ROOM_TARGET_CURVES,
  RoomEqProfile,
  RoomTargetCurve,
  computeBeatPhase,
  runAutoRoomTuningCalibration,
  saveRoomEqProfile,
} from '../utils/audio/beatGridAndRoomEq';
import { DeckVisualViewMode } from './DeckBeatGridVisualizer';

interface BeatMatchPhaseBarProps {
  deckAPlaying: boolean;
  deckBPlaying: boolean;
  getLiveTimeA: () => number;
  getLiveTimeB: () => number;
  deckAPitch: number;
  deckBPitch: number;
  beatGridA: DeckBeatGridState;
  beatGridB: DeckBeatGridState;
  visualViewMode: DeckVisualViewMode;
  onChangeVisualViewMode: (mode: DeckVisualViewMode) => void;
  onSyncDeckToOther: (slaveDeck: 'A' | 'B') => void;
  roomEq: RoomEqProfile;
  onChangeRoomEq: (profile: RoomEqProfile) => void;
  isRoomTuneOpen: boolean;
  onSetRoomTuneOpen: (open: boolean) => void;
}

export const BeatMatchPhaseBar: React.FC<BeatMatchPhaseBarProps> = ({
  deckAPlaying,
  deckBPlaying,
  getLiveTimeA,
  getLiveTimeB,
  deckAPitch,
  deckBPitch,
  beatGridA,
  beatGridB,
  visualViewMode,
  onChangeVisualViewMode,
  onSyncDeckToOther,
  roomEq,
  onChangeRoomEq,
  isRoomTuneOpen,
  onSetRoomTuneOpen,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calProgress, setCalProgress] = useState(0);
  const [calStatus, setCalStatus] = useState('');
  const [calError, setCalError] = useState<string | null>(null);
  const abortRef = useRef<{ cancelled: boolean }>({ cancelled: false });

  const effBpmA = Math.round(beatGridA.baseBpm * deckAPitch * 10) / 10;
  const effBpmB = Math.round(beatGridB.baseBpm * deckBPitch * 10) / 10;
  const bpmDelta = Math.abs(effBpmA - effBpmB);
  const isBpmMatched = bpmDelta <= 0.3;

  const propsRef = useRef({
    deckAPlaying,
    deckBPlaying,
    getLiveTimeA,
    getLiveTimeB,
    effBpmA,
    effBpmB,
    beatGridA,
    beatGridB,
  });
  propsRef.current = {
    deckAPlaying,
    deckBPlaying,
    getLiveTimeA,
    getLiveTimeB,
    effBpmA,
    effBpmB,
    beatGridA,
    beatGridB,
  };

  useEffect(() => {
    let rafId = 0;

    const drawPhaseScope = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(drawPhaseScope);
        return;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(140, Math.floor(rect.width));
      const height = Math.max(24, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(drawPhaseScope);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const p = propsRef.current;
      const snapA = computeBeatPhase(p.getLiveTimeA(), p.effBpmA, p.beatGridA.gridOffsetSec);
      const snapB = computeBeatPhase(p.getLiveTimeB(), p.effBpmB, p.beatGridB.gridOffsetSec);
      const pulseA = p.deckAPlaying ? snapA.beatPulse : 0.12 + 0.05 * Math.sin(nowMs * 0.003);
      const pulseB = p.deckBPlaying ? snapB.beatPulse : 0.12 + 0.05 * Math.sin(nowMs * 0.003 + 1.4);

      // Compute phase alignment delta (-0.5..+0.5 beat)
      let phaseDiff = snapA.phase - snapB.phase;
      if (phaseDiff > 0.5) phaseDiff -= 1;
      if (phaseDiff < -0.5) phaseDiff += 1;
      const absPhaseDiff = Math.abs(phaseDiff);
      const isPhaseLocked =
        p.deckAPlaying && p.deckBPlaying && Math.abs(p.effBpmA - p.effBpmB) <= 0.35 && absPhaseDiff <= 0.06;

      // Obsidian phase meter canvas
      ctx.fillStyle = '#06090f';
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const midY = height * 0.5;

      // Faint glowing beat pulse aura across center alignment crosshair
      const combinedPulse = Math.max(pulseA, pulseB);
      const lockRgb = isPhaseLocked ? '52, 211, 153' : '56, 189, 248';
      const centerGlow = ctx.createRadialGradient(cx, midY, 2, cx, midY, width * (0.2 + combinedPulse * 0.12));
      centerGlow.addColorStop(
        0,
        `rgba(${lockRgb}, ${(isPhaseLocked ? 0.2 + combinedPulse * 0.26 : 0.07 + combinedPulse * 0.12).toFixed(3)})`
      );
      centerGlow.addColorStop(1, 'rgba(6, 9, 15, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, width, height);

      // Horizontal track divider
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      // Draw scrolling glowing beat markers for Deck A (top half, Ice Cyan) and Deck B (bottom half, Champagne Gold)
      const pxPerBeat = width / 4.2;

      const drawTrackBeats = (
        snap: ReturnType<typeof computeBeatPhase>,
        pulse: number,
        isTop: boolean,
        rgb: string,
        brightRgb: string
      ) => {
        const yTop = isTop ? 2 : midY + 2;
        const yBot = isTop ? midY - 2 : height - 2;
        const yCenter = (yTop + yBot) * 0.5;

        for (let offset = -3; offset <= 3; offset++) {
          const beatIdx = snap.beatIndex + offset;
          const distBeats = offset - snap.phase;
          const x = cx + distBeats * pxPerBeat;
          if (x < -14 || x > width + 14) continue;

          const beatInBar = ((beatIdx % 4) + 4) % 4;
          const isDownbeat = beatInBar === 0;
          const prox = Math.max(0, 1 - Math.abs(x - cx) / 36);

          // Soft glow halo around each beat pill
          const gw = isDownbeat ? 12 + pulse * 6 : 7 + pulse * 4;
          const g = ctx.createLinearGradient(x - gw, 0, x + gw, 0);
          g.addColorStop(0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.5, `rgba(${rgb}, ${Math.min(0.55, 0.14 + pulse * 0.25 + prox * 0.2).toFixed(3)})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - gw, yTop, gw * 2, yBot - yTop);

          // Crisp glowing beat marker bar
          ctx.fillStyle = isDownbeat
            ? `rgba(${brightRgb}, ${(0.65 + pulse * 0.35).toFixed(3)})`
            : `rgba(${rgb}, ${(0.45 + pulse * 0.4 + prox * 0.15).toFixed(3)})`;
          const barW = isDownbeat ? 3.5 : 2.2;
          ctx.fillRect(x - barW * 0.5, yTop + 1, barW, yBot - yTop - 2);

          // Subtle beat dot
          if (isDownbeat) {
            ctx.fillStyle = `rgba(${brightRgb}, ${(0.75 + pulse * 0.25).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x, yCenter, 2.2 + pulse * 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      drawTrackBeats(snapA, pulseA, true, '56, 189, 248', '165, 243, 252');
      drawTrackBeats(snapB, pulseB, false, '245, 197, 107', '254, 243, 199');

      // Center precision beat-match crosshair
      ctx.strokeStyle = isPhaseLocked
        ? `rgba(52, 211, 153, ${(0.75 + combinedPulse * 0.25).toFixed(3)})`
        : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = isPhaseLocked ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();

      // Phase alignment status label
      ctx.font = '800 8.5px ui-monospace, SFMono-Regular, monospace';
      const statusText = isPhaseLocked
        ? 'LOCKED'
        : p.deckAPlaying && p.deckBPlaying
          ? `${phaseDiff >= 0 ? '+' : ''}${Math.round(phaseDiff * 100)}%`
          : 'PHASE';
      const sw = ctx.measureText(statusText).width + 8;
      ctx.fillStyle = 'rgba(6, 9, 15, 0.82)';
      ctx.fillRect(width - sw - 4, 3, sw, 13);
      ctx.fillStyle = isPhaseLocked ? '#34d399' : 'rgba(203, 213, 225, 0.85)';
      ctx.fillText(statusText, width - sw, 12);

      // Track tags A (top-left) and B (bottom-left)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.fillText('A', 4, 10);
      ctx.fillStyle = 'rgba(245, 197, 107, 0.9)';
      ctx.fillText('B', 4, height - 3);

      ctx.restore();
      rafId = window.requestAnimationFrame(drawPhaseScope);
    };

    rafId = window.requestAnimationFrame(drawPhaseScope);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleRunCalibration = async (mode: 'pink_noise' | 'live_music') => {
    setCalError(null);
    setIsCalibrating(true);
    setCalProgress(5);
    setCalStatus('Initializing microphone...');
    abortRef.current = { cancelled: false };

    const result = await runAutoRoomTuningCalibration({
      mode,
      targetCurve: roomEq.targetCurve,
      abortSignal: abortRef.current,
      onProgress: (pct, status) => {
        setCalProgress(pct);
        setCalStatus(status);
      },
    });

    setIsCalibrating(false);
    if ('error' in result) {
      setCalError(result.error);
    } else {
      onChangeRoomEq(result.profile);
      onChangeVisualViewMode('frequencies');
    }
  };

  const handleUpdateBandDb = (index: number, db: number) => {
    const nextBands = [...roomEq.bandsDb] as [number, number, number, number, number];
    nextBands[index] = Math.max(-6, Math.min(6, db));
    const updated: RoomEqProfile = {
      ...roomEq,
      enabled: true,
      calibrationMode: roomEq.calibrationMode || 'manual',
      bandsDb: nextBands,
    };
    saveRoomEqProfile(updated);
    onChangeRoomEq(updated);
  };

  const handleSelectTargetCurve = (curve: RoomTargetCurve) => {
    const offsets = ROOM_TARGET_CURVES[curve].targetOffsetsDb;
    // Re-apply curve onto measured room response if already calibrated, else use curve directly
    const nextBands = (
      roomEq.measuredBandsDb
        ? roomEq.measuredBandsDb.map((dev, idx) => {
            const raw = -dev * 0.55 + offsets[idx];
            return Math.round(Math.max(-6, Math.min(6, raw)) * 2) / 2;
          })
        : [...offsets]
    ) as [number, number, number, number, number];

    const updated: RoomEqProfile = {
      ...roomEq,
      targetCurve: curve,
      bandsDb: nextBands,
      summary: `${ROOM_TARGET_CURVES[curve].label} room tuning curve applied.`,
    };
    saveRoomEqProfile(updated);
    onChangeRoomEq(updated);
  };

  return (
    <>
      {/* SLIM MASTER VISUAL BEAT-MATCH PHASE BAR + GLOBAL VIEW & AUTO ROOM TUNE CONTROLS */}
      <div className="shrink-0 rounded-xl bg-neutral-900/90 border border-neutral-800 px-2.5 py-1 flex flex-wrap items-center justify-between gap-2">
        {/* Left: Deck A BPM + Auto-Sync A -> B */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono font-black text-cyan-300 tabular-nums w-16">
            A {effBpmA.toFixed(1)}
          </span>
          <button
            type="button"
            onClick={() => onSyncDeckToOther('A')}
            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              isBpmMatched ? 'sd-brand-cyan-solid' : 'sd-brand-cyan'
            }`}
            title="Auto-Sync Deck A BPM & beat phase to match Deck B"
          >
            <Zap className="w-2.5 h-2.5" />
            <span>Sync A→B</span>
          </button>
        </div>

        {/* Center: Live Dual-Deck Glowing Beat-Match Phase Scope */}
        <div className="flex-1 min-w-[180px] max-w-[540px] rounded-lg overflow-hidden border border-neutral-800 bg-[#06090f]">
          <canvas
            ref={canvasRef}
            className="w-full h-[28px] block"
            title="Live Dual-Deck Beat-Match Phase Bar — align Deck A (cyan) and Deck B (gold) glowing pulses on the center line"
          />
        </div>

        {/* Right: Auto-Sync B -> A + Deck B BPM + Grid/Freq Switch + Auto Room Tune */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onSyncDeckToOther('B')}
            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
              isBpmMatched ? 'sd-brand-gold-solid' : 'sd-brand-gold'
            }`}
            title="Auto-Sync Deck B BPM & beat phase to match Deck A"
          >
            <Zap className="w-2.5 h-2.5" />
            <span>Sync B→A</span>
          </button>
          <span className="text-[10px] font-mono font-black text-amber-300 tabular-nums w-16 text-right">
            B {effBpmB.toFixed(1)}
          </span>

          {/* Global Visual View Switch: Beat Grid | Frequencies */}
          <div
            role="group"
            aria-label="Deck Visual Mode"
            className="inline-flex items-center p-0.5 rounded-lg bg-neutral-950 border border-neutral-800 gap-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeVisualViewMode('beat_grid')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                visualViewMode === 'beat_grid' ? 'sd-brand-cyan-solid' : 'text-neutral-400 hover:text-white'
              }`}
              title="Switch both decks to Glowing Pulsing Beat Grid view"
            >
              <AudioWaveform className="w-3 h-3" />
              <span>Beat Grid</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeVisualViewMode('frequencies')}
              className={`px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                visualViewMode === 'frequencies' ? 'sd-brand-gold-solid' : 'text-neutral-400 hover:text-white'
              }`}
              title="Switch both decks to Live Frequency Spectrum (RTA) & Room EQ Curve view"
            >
              <Activity className="w-3 h-3" />
              <span>Frequencies</span>
            </button>
          </div>

          {/* Auto Room Tuning Drawer Toggle */}
          <button
            type="button"
            onClick={() => onSetRoomTuneOpen(!isRoomTuneOpen)}
            className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              roomEq.enabled
                ? 'sd-brand-active'
                : isRoomTuneOpen
                  ? 'sd-brand-gold'
                  : 'sd-brand-btn'
            }`}
            title="Auto Room Tuning: measure venue room acoustics with your mic & apply 5-band corrective Room EQ"
          >
            <SlidersHorizontal className="w-3 h-3 text-cyan-300" />
            <span>{roomEq.enabled ? 'Room Tune ON' : 'Auto Room Tune'}</span>
          </button>
        </div>
      </div>

      {/* FLOATING DOCKED AUTO ROOM TUNING & 5-BAND ACOUSTIC ROOM EQ CALIBRATION DRAWER */}
      {isRoomTuneOpen && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 w-[min(96vw,780px)] rounded-2xl bg-neutral-950/96 backdrop-blur-md border border-cyan-500/45 p-4 shadow-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-950/70 border border-cyan-500/40 flex items-center justify-center">
                <SlidersHorizontal className="w-4 h-4 text-cyan-300" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <span>Auto Room Tuning &amp; 5-Band Room EQ</span>
                  {roomEq.enabled && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-black">
                      ACTIVE
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-neutral-400">{roomEq.summary}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const updated = { ...roomEq, enabled: !roomEq.enabled };
                  saveRoomEqProfile(updated);
                  onChangeRoomEq(updated);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer ${
                  roomEq.enabled ? 'sd-brand-cyan-solid' : 'sd-brand-btn'
                }`}
              >
                {roomEq.enabled ? 'Room EQ: ON' : 'Room EQ: Bypassed'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const reset: RoomEqProfile = {
                    ...roomEq,
                    enabled: false,
                    bandsDb: [0, 0, 0, 0, 0],
                    measuredBandsDb: null,
                    calibrationMode: null,
                    summary: 'Reset to Flat 0.0 dB across all 5 room bands.',
                  };
                  saveRoomEqProfile(reset);
                  onChangeRoomEq(reset);
                }}
                className="sd-brand-btn px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Reset all 5 Room EQ bands to 0.0 dB"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Flat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  abortRef.current.cancelled = true;
                  onSetRoomTuneOpen(false);
                }}
                className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Target House Curve + 1-Click Mic Acoustic Calibration Triggers */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-6 p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                1. Target Venue Sound Curve
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(ROOM_TARGET_CURVES) as RoomTargetCurve[]).map((curveKey) => {
                  const curve = ROOM_TARGET_CURVES[curveKey];
                  const active = roomEq.targetCurve === curveKey;
                  return (
                    <button
                      key={curveKey}
                      type="button"
                      disabled={isCalibrating}
                      onClick={() => handleSelectTargetCurve(curveKey)}
                      className={`px-2 py-1.5 rounded-lg text-left border transition cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-cyan-950/60 border-cyan-400/60 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-[11px] font-black">{curve.label}</div>
                      <div className="text-[9.5px] text-neutral-400 truncate">{curve.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-6 p-2.5 rounded-xl bg-neutral-900/90 border border-neutral-800 flex flex-col justify-between gap-2">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
                  2. Auto Acoustic Measurement (Booth Mic)
                </div>
                <p className="text-[10.5px] text-neutral-400 mt-0.5 leading-relaxed">
                  Measures standing-wave bass boom, vocal mud, and room damping in 4 seconds and applies real Web Audio 5-band correction to Deck A &amp; Deck B.
                </p>
              </div>

              {isCalibrating ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-cyan-200 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                      {calStatus}
                    </span>
                    <span className="font-mono tabular-nums">{calProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-neutral-950 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all duration-150"
                      style={{ width: `${calProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRunCalibration('pink_noise')}
                    className="sd-brand-cyan-solid py-2 px-2.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Plays a gentle 4-second calibrated pink-noise test tone through your speakers and listens with your mic"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>4s Pink Noise Tune</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunCalibration('live_music')}
                    className="sd-brand-gold-solid py-2 px-2.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    title="Passively listens to music already playing in the room without interrupting the dance floor"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Tune on Live Music</span>
                  </button>
                </div>
              )}

              {calError && (
                <div className="text-[10.5px] text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded-lg px-2 py-1">
                  {calError}
                </div>
              )}
            </div>
          </div>

          {/* 5-Band Room Correction EQ Manual Fine-Tune Sliders */}
          <div className="grid grid-cols-5 gap-2">
            {ROOM_EQ_BANDS.map((band, idx) => {
              const val = roomEq.bandsDb[idx];
              const measured = roomEq.measuredBandsDb ? roomEq.measuredBandsDb[idx] : null;
              return (
                <div
                  key={band.id}
                  className="p-2 rounded-xl bg-neutral-900/90 border border-neutral-800 flex flex-col items-center gap-1"
                >
                  <div className="text-[10px] font-mono font-black text-cyan-300">{band.shortLabel}</div>
                  <div className="text-[9px] text-neutral-400 truncate max-w-full">{band.label}</div>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={0.5}
                    value={val}
                    onChange={(e) => handleUpdateBandDb(idx, Number(e.target.value))}
                    className="w-full h-1.5 accent-cyan-400 cursor-pointer"
                    aria-label={`${band.label} room EQ gain`}
                  />
                  <div className="flex items-center justify-between w-full text-[10px] font-mono tabular-nums">
                    <span className={val > 0 ? 'text-emerald-300 font-bold' : val < 0 ? 'text-amber-300 font-bold' : 'text-neutral-400'}>
                      {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}dB
                    </span>
                    {measured !== null && (
                      <span className="text-[9px] text-neutral-500" title="Measured room acoustic deviation">
                        rm {measured > 0 ? `+${measured.toFixed(0)}` : measured.toFixed(0)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-1 border-t border-neutral-800/80">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3 h-3 text-cyan-400" />
              Applies real-time Web Audio 5-band acoustic EQ to all Local Audio &amp; AI Stems on Deck A and Deck B.
            </span>
            {roomEq.lastCalibratedAt && (
              <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                <span>Calibrated {new Date(roomEq.lastCalibratedAt).toLocaleTimeString()}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
};
