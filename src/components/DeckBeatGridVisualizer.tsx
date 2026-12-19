/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Glowing Beat Grid + Real-Time Frequency Spectrum & Room EQ Deck Display
 */

import React, { useEffect, useRef } from 'react';
import {
  Activity,
  AudioWaveform,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Repeat,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CUE_LOOP_PRESETS,
  CueLoopBeatPreset,
  DeckBeatGridState,
  ROOM_EQ_BANDS,
  RoomEqProfile,
  computeBeatPhase,
  formatBeatPresetLabel,
} from '../utils/audio/beatGridAndRoomEq';

export type DeckVisualViewMode = 'beat_grid' | 'frequencies';

interface DeckBeatGridVisualizerProps {
  deck: 'A' | 'B';
  viewMode: DeckVisualViewMode;
  onChangeViewMode: (mode: DeckVisualViewMode) => void;
  isPlaying: boolean;
  canControl: boolean;
  getLiveTime: () => number;
  durationSec: number;
  cueSec: number;
  pitchRate: number;
  beatGrid: DeckBeatGridState;
  waveformPeaks: number[] | null;
  analyserNode: AnalyserNode | null;
  roomEq: RoomEqProfile;
  onSelectCuePreset: (beats: CueLoopBeatPreset) => void;
  onToggleLoop: () => void;
  onBeatJump: (direction: -1 | 1) => void;
  onTapBpm: () => void;
  onNudgeGridOffset: (deltaSec: number) => void;
  onSeekToSec: (sec: number) => void;
  onOpenRoomTuning?: () => void;
}

export const DeckBeatGridVisualizer: React.FC<DeckBeatGridVisualizerProps> = ({
  deck,
  viewMode,
  onChangeViewMode,
  isPlaying,
  canControl,
  getLiveTime,
  durationSec,
  cueSec,
  pitchRate,
  beatGrid,
  waveformPeaks,
  analyserNode,
  roomEq,
  onSelectCuePreset,
  onToggleLoop,
  onBeatJump,
  onTapBpm,
  onNudgeGridOffset,
  onSeekToSec,
  onOpenRoomTuning,
}) => {
  const isA = deck === 'A';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<Float32Array>(new Float32Array(32));
  const freqBytesRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  // Keep latest props accessible inside rAF loop without recreating animation loop
  const propsRef = useRef({
    viewMode,
    isPlaying,
    getLiveTime,
    durationSec,
    cueSec,
    pitchRate,
    beatGrid,
    waveformPeaks,
    analyserNode,
    roomEq,
  });
  propsRef.current = {
    viewMode,
    isPlaying,
    getLiveTime,
    durationSec,
    cueSec,
    pitchRate,
    beatGrid,
    waveformPeaks,
    analyserNode,
    roomEq,
  };

  const effectiveBpm = Math.round(beatGrid.baseBpm * pitchRate * 10) / 10;

  useEffect(() => {
    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const height = Math.max(54, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const p = propsRef.current;
      const liveTime = p.getLiveTime();
      const effBpm = Math.max(55, Math.min(220, p.beatGrid.baseBpm * p.pitchRate));
      const snap = computeBeatPhase(liveTime, effBpm, p.beatGrid.gridOffsetSec);
      const pulse = p.isPlaying ? snap.beatPulse : 0.14 + 0.06 * Math.sin(nowMs * 0.003);
      const downPulse = p.isPlaying ? snap.downbeatPulse : 0;

      // Deck Brand Colors: Ice Cyan (Deck A) | Champagne Gold (Deck B)
      const primaryRgb = isA ? '56, 189, 248' : '245, 197, 107';
      const brightRgb = isA ? '165, 243, 252' : '254, 243, 199';
      const accentRgb = isA ? '14, 165, 233' : '217, 119, 6';

      // Deep obsidian hardware screen background
      ctx.fillStyle = '#06090f';
      ctx.fillRect(0, 0, width, height);

      // Subtle faintly glowing ambient beat aura that breathes to the beat
      const glowRadius = width * (0.32 + pulse * 0.14);
      const ambientGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        2,
        width * 0.5,
        height * 0.5,
        glowRadius
      );
      ambientGlow.addColorStop(0, `rgba(${primaryRgb}, ${(0.06 + pulse * 0.13 + downPulse * 0.08).toFixed(3)})`);
      ambientGlow.addColorStop(0.6, `rgba(${accentRgb}, ${(0.02 + pulse * 0.04).toFixed(3)})`);
      ambientGlow.addColorStop(1, 'rgba(6, 9, 15, 0)');
      ctx.fillStyle = ambientGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle horizontal console hairline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.5);
      ctx.lineTo(width, height * 0.5);
      ctx.stroke();

      if (p.viewMode === 'beat_grid') {
        // =====================================================================
        // MODE 1: GLOWING PULSING BEAT GRID + CUE/LOOP REGION
        // =====================================================================
        const beatsVisible = p.beatGrid.cueLoopBeats >= 16 ? 20 : p.beatGrid.cueLoopBeats >= 8 ? 14 : 10;
        const windowSec = beatsVisible * snap.beatDurationSec;
        const playheadX = width * 0.34;
        const pxPerSec = width / Math.max(0.5, windowSec);
        const startSec = liveTime - playheadX / pxPerSec;
        const endSec = liveTime + (width - playheadX) / pxPerSec;

        // 1. Waveform body behind the beat grid
        const peaks = p.waveformPeaks;
        const dur = Math.max(1, p.durationSec);
        const midY = height * 0.54;
        const maxBarH = height * 0.38;
        const barStep = 3;

        for (let x = 0; x < width; x += barStep) {
          const t = startSec + x / pxPerSec;
          if (t < 0 || t > dur) continue;
          let amp = 0.22;
          if (peaks && peaks.length > 0) {
            const idx = Math.min(peaks.length - 1, Math.max(0, Math.floor((t / dur) * peaks.length)));
            amp = peaks[idx];
          } else {
            // Smooth procedural energy contour for streaming tracks without raw PCM
            const bFloat = (t - p.beatGrid.gridOffsetSec) / snap.beatDurationSec;
            const bFrac = ((bFloat % 1) + 1) % 1;
            const transient = Math.exp(-bFrac * 6.5);
            amp = 0.18 + 0.48 * transient + 0.14 * Math.abs(Math.sin(t * 2.1 + (isA ? 0.5 : 1.7)));
          }
          const h = Math.max(2, amp * maxBarH * (1 + pulse * 0.1));
          const isPast = x < playheadX;
          ctx.fillStyle = isPast
            ? `rgba(${primaryRgb}, ${(0.24 + pulse * 0.12).toFixed(3)})`
            : `rgba(${primaryRgb}, ${(0.12 + pulse * 0.06).toFixed(3)})`;
          ctx.fillRect(x, midY - h, 2, h * 2);
        }

        // 2. Highlight active Cue / Beat-Loop Region
        const regionStartSec = p.beatGrid.loopActive ? p.beatGrid.loopStartSec : p.cueSec;
        const regionDurationSec = p.beatGrid.cueLoopBeats * snap.beatDurationSec;
        const regionEndSec = regionStartSec + regionDurationSec;
        const rx1 = (regionStartSec - startSec) * pxPerSec;
        const rx2 = (regionEndSec - startSec) * pxPerSec;

        if (rx2 >= 0 && rx1 <= width && regionDurationSec > 0) {
          const clampX1 = Math.max(0, rx1);
          const clampX2 = Math.min(width, rx2);
          if (clampX2 > clampX1) {
            const fillAlpha = p.beatGrid.loopActive ? 0.18 + pulse * 0.11 : 0.08 + pulse * 0.04;
            ctx.fillStyle = `rgba(${primaryRgb}, ${fillAlpha.toFixed(3)})`;
            ctx.fillRect(clampX1, 0, clampX2 - clampX1, height);

            // Top glowing bracket bar
            ctx.fillStyle = `rgba(${brightRgb}, ${p.beatGrid.loopActive ? 0.85 : 0.45})`;
            ctx.fillRect(clampX1, 0, clampX2 - clampX1, 2.5);
          }
          if (rx1 >= 0 && rx1 <= width) {
            ctx.strokeStyle = `rgba(${brightRgb}, 0.9)`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(rx1, 0);
            ctx.lineTo(rx1, height);
            ctx.stroke();
          }
          if (rx2 >= 0 && rx2 <= width) {
            ctx.strokeStyle = `rgba(${brightRgb}, ${p.beatGrid.loopActive ? 0.9 : 0.5})`;
            ctx.lineWidth = 1.5;
            ctx.setLineDash(p.beatGrid.loopActive ? [] : [3, 3]);
            ctx.beginPath();
            ctx.moveTo(rx2, 0);
            ctx.lineTo(rx2, height);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // 3. Draw Beat Grid Lines + Faintly Glowing Beat Pulses
        const firstBeatIdx = Math.floor((startSec - p.beatGrid.gridOffsetSec) / snap.beatDurationSec) - 1;
        const lastBeatIdx = Math.ceil((endSec - p.beatGrid.gridOffsetSec) / snap.beatDurationSec) + 1;

        for (let b = firstBeatIdx; b <= lastBeatIdx; b++) {
          const beatTime = p.beatGrid.gridOffsetSec + b * snap.beatDurationSec;
          const bx = (beatTime - startSec) * pxPerSec;
          if (bx < -12 || bx > width + 12) continue;

          const beatInBar = ((b % 4) + 4) % 4;
          const isDownbeat = beatInBar === 0;
          const distToPlayhead = Math.abs(bx - playheadX);
          const nearPlayheadBoost = Math.max(0, 1 - distToPlayhead / 46);

          // Faint luminous glow halo around beat lines that pulses with the beat
          if (isDownbeat || nearPlayheadBoost > 0.15) {
            const haloWidth = isDownbeat ? 10 + pulse * 8 : 6 + pulse * 5;
            const haloGrad = ctx.createLinearGradient(bx - haloWidth, 0, bx + haloWidth, 0);
            const alpha = (isDownbeat ? 0.12 : 0.06) + pulse * (isDownbeat ? 0.22 : 0.12) + nearPlayheadBoost * 0.14;
            haloGrad.addColorStop(0, `rgba(${primaryRgb}, 0)`);
            haloGrad.addColorStop(0.5, `rgba(${primaryRgb}, ${Math.min(0.48, alpha).toFixed(3)})`);
            haloGrad.addColorStop(1, `rgba(${primaryRgb}, 0)`);
            ctx.fillStyle = haloGrad;
            ctx.fillRect(bx - haloWidth, 0, haloWidth * 2, height);
          }

          // Crisp beat vertical line
          ctx.strokeStyle = isDownbeat
            ? `rgba(${brightRgb}, ${(0.45 + pulse * 0.45).toFixed(3)})`
            : `rgba(${primaryRgb}, ${(0.2 + pulse * 0.25 + nearPlayheadBoost * 0.25).toFixed(3)})`;
          ctx.lineWidth = isDownbeat ? 1.6 : 1;
          ctx.beginPath();
          ctx.moveTo(bx, isDownbeat ? 4 : 14);
          ctx.lineTo(bx, height - 4);
          ctx.stroke();

          // Glowing beat pulse orb at top rail
          const dotRadius = isDownbeat ? 2.6 + pulse * 1.4 : 1.5 + pulse * 0.8;
          ctx.fillStyle = isDownbeat
            ? `rgba(${brightRgb}, ${(0.55 + pulse * 0.45).toFixed(3)})`
            : `rgba(${primaryRgb}, ${(0.3 + pulse * 0.4).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, 8, dotRadius, 0, Math.PI * 2);
          ctx.fill();

          // Bar number label on downbeats
          if (isDownbeat && b >= 0) {
            const barNum = Math.floor(b / 4) + 1;
            ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = `rgba(${brightRgb}, 0.72)`;
            ctx.fillText(String(barNum), bx + 4, 13);
          }
        }

        // 4. Glowing Playhead Rail + Live Beat Pulse Ring
        const phGlow = ctx.createLinearGradient(playheadX - 10, 0, playheadX + 10, 0);
        phGlow.addColorStop(0, `rgba(${primaryRgb}, 0)`);
        phGlow.addColorStop(0.5, `rgba(${brightRgb}, ${(0.22 + pulse * 0.38).toFixed(3)})`);
        phGlow.addColorStop(1, `rgba(${primaryRgb}, 0)`);
        ctx.fillStyle = phGlow;
        ctx.fillRect(playheadX - 10, 0, 20, height);

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(playheadX, 0);
        ctx.lineTo(playheadX, height);
        ctx.stroke();

        // Top-right HUD pill inside canvas: Beat counter (e.g. BAR 12 · BEAT 3/4) + Loop badge
        ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
        const hudText = p.beatGrid.loopActive
          ? `LOOP ${formatBeatPresetLabel(p.beatGrid.cueLoopBeats)}B · BAR ${Math.max(1, snap.barIndex + 1)}.${snap.beatInBar + 1}`
          : `CUE ${formatBeatPresetLabel(p.beatGrid.cueLoopBeats)}B · BAR ${Math.max(1, snap.barIndex + 1)}.${snap.beatInBar + 1}`;
        const textW = ctx.measureText(hudText).width + 12;
        ctx.fillStyle = 'rgba(6, 9, 15, 0.78)';
        ctx.fillRect(width - textW - 6, 4, textW, 15);
        ctx.strokeStyle = `rgba(${primaryRgb}, ${(0.35 + pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(width - textW - 6, 4, textW, 15);
        ctx.fillStyle = p.beatGrid.loopActive ? `rgb(${brightRgb})` : 'rgba(229, 231, 235, 0.85)';
        ctx.fillText(hudText, width - textW, 14.5);
      } else {
        // =====================================================================
        // MODE 2: REAL-TIME FREQUENCY SPECTRUM (RTA) + AUTO ROOM TUNING EQ CURVE
        // =====================================================================
        const barCount = 32;
        const analyser = p.analyserNode;
        const peaks = peakHoldRef.current;

        let hasLiveFft = false;
        if (analyser) {
          if (!freqBytesRef.current || freqBytesRef.current.length !== analyser.frequencyBinCount) {
            freqBytesRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          }
          analyser.getByteFrequencyData(freqBytesRef.current);
          // Check if real signal is flowing through Web Audio
          for (let i = 1; i < 64; i++) {
            if (freqBytesRef.current[i] > 2) {
              hasLiveFft = true;
              break;
            }
          }
        }

        const gap = 2;
        const barW = Math.max(2, (width - 12 - gap * (barCount - 1)) / barCount);
        const bottomY = height - 13;
        const usableH = height - 20;

        for (let i = 0; i < barCount; i++) {
          let level = 0;
          if (hasLiveFft && analyser && freqBytesRef.current) {
            // Logarithmic frequency mapping from 35 Hz to 15 kHz
            const minLog = Math.log10(35);
            const maxLog = Math.log10(15000);
            const loHz = Math.pow(10, minLog + (i / barCount) * (maxLog - minLog));
            const hiHz = Math.pow(10, minLog + ((i + 1) / barCount) * (maxLog - minLog));
            const binHz = analyser.context.sampleRate / analyser.fftSize;
            const loBin = Math.max(1, Math.floor(loHz / binHz));
            const hiBin = Math.min(freqBytesRef.current.length - 1, Math.max(loBin, Math.ceil(hiHz / binHz)));
            let sum = 0;
            for (let b = loBin; b <= hiBin; b++) sum += freqBytesRef.current[b];
            level = sum / Math.max(1, hiBin - loBin + 1) / 255;
          } else if (p.isPlaying) {
            // Beat-reactive visual spectrum fallback for YouTube embeds (browser CORS blocks YT PCM)
            const bassWeight = Math.exp(-i / 6.5);
            const midWeight = Math.exp(-Math.pow((i - 14) / 7, 2));
            const airWeight = Math.exp(-Math.pow((i - 26) / 6, 2));
            const ripple = 0.5 + 0.5 * Math.sin(nowMs * 0.008 + i * 0.65 + (isA ? 0 : 2.1));
            level = Math.min(
              0.95,
              bassWeight * (0.28 + pulse * 0.65) +
                midWeight * (0.18 + ripple * 0.35 + pulse * 0.2) +
                airWeight * (0.1 + ripple * 0.25)
            );
          } else {
            level = 0.04;
          }

          // Smooth peak-hold decay
          if (level > peaks[i]) peaks[i] = level;
          else peaks[i] = Math.max(level, peaks[i] - 0.012);

          const x = 6 + i * (barW + gap);
          const barH = Math.max(2, level * usableH);

          const barGrad = ctx.createLinearGradient(0, bottomY - barH, 0, bottomY);
          barGrad.addColorStop(0, `rgba(${brightRgb}, ${(0.72 + pulse * 0.25).toFixed(3)})`);
          barGrad.addColorStop(0.55, `rgba(${primaryRgb}, 0.58)`);
          barGrad.addColorStop(1, `rgba(${accentRgb}, 0.24)`);
          ctx.fillStyle = barGrad;
          ctx.fillRect(x, bottomY - barH, barW, barH);

          // Glowing peak hold cap
          const capY = bottomY - peaks[i] * usableH - 2;
          ctx.fillStyle = `rgba(${brightRgb}, 0.9)`;
          ctx.fillRect(x, capY, barW, 1.8);
        }

        // Draw Auto Room Tuning 5-Band EQ Curve Overlay directly over spectrum
        const eq = p.roomEq;
        const midEqY = height * 0.48;
        const eqScalePxPerDb = (height * 0.32) / 6; // +/- 6 dB
        const bandXs = ROOM_EQ_BANDS.map((_, idx) => 22 + (idx / (ROOM_EQ_BANDS.length - 1)) * (width - 44));
        const bandYs = eq.bandsDb.map((db) => midEqY - (eq.enabled ? db : 0) * eqScalePxPerDb);

        // 0 dB reference line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(6, midEqY);
        ctx.lineTo(width - 6, midEqY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Smooth glowing Room EQ spline
        ctx.strokeStyle = eq.enabled ? `rgba(${brightRgb}, 0.92)` : 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = eq.enabled ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(bandXs[0], bandYs[0]);
        for (let i = 0; i < bandXs.length - 1; i++) {
          const xc = (bandXs[i] + bandXs[i + 1]) * 0.5;
          const yc = (bandYs[i] + bandYs[i + 1]) * 0.5;
          ctx.quadraticCurveTo(bandXs[i], bandYs[i], xc, yc);
        }
        ctx.lineTo(bandXs[bandXs.length - 1], bandYs[bandYs.length - 1]);
        ctx.stroke();

        // Control dots + frequency labels along bottom axis
        ctx.font = '700 8.5px ui-monospace, SFMono-Regular, monospace';
        for (let i = 0; i < ROOM_EQ_BANDS.length; i++) {
          ctx.fillStyle = eq.enabled ? `rgb(${brightRgb})` : 'rgba(148, 163, 184, 0.6)';
          ctx.beginPath();
          ctx.arc(bandXs[i], bandYs[i], eq.enabled ? 3 : 2, 0, Math.PI * 2);
          ctx.fill();

          const label = ROOM_EQ_BANDS[i].shortLabel;
          const lw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(163, 163, 163, 0.85)';
          ctx.fillText(label, bandXs[i] - lw * 0.5, height - 2.5);
        }

        // Top-right HUD badge: Live RTA + Room EQ status
        const rtaLabel = `${hasLiveFft ? 'LIVE RTA' : 'BEAT RTA'} · ROOM EQ ${eq.enabled ? 'ON' : 'OFF'}`;
        ctx.font = '700 8.5px ui-monospace, SFMono-Regular, monospace';
        const rw = ctx.measureText(rtaLabel).width + 10;
        ctx.fillStyle = 'rgba(6, 9, 15, 0.8)';
        ctx.fillRect(width - rw - 5, 3, rw, 14);
        ctx.strokeStyle = eq.enabled ? `rgba(${primaryRgb}, 0.65)` : 'rgba(115, 115, 115, 0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(width - rw - 5, 3, rw, 14);
        ctx.fillStyle = eq.enabled ? `rgb(${brightRgb})` : 'rgba(163, 163, 163, 0.85)';
        ctx.fillText(rtaLabel, width - rw, 13);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isA]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canControl || durationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (viewMode === 'beat_grid') {
      const effBpm = Math.max(55, Math.min(220, beatGrid.baseBpm * pitchRate));
      const beatSec = 60 / effBpm;
      const beatsVisible = beatGrid.cueLoopBeats >= 16 ? 20 : beatGrid.cueLoopBeats >= 8 ? 14 : 10;
      const pxPerSec = rect.width / Math.max(0.5, beatsVisible * beatSec);
      const playheadX = rect.width * 0.34;
      const deltaSec = (clickX - playheadX) / pxPerSec;
      const target = Math.max(0, Math.min(durationSec, getLiveTime() + deltaSec));
      onSeekToSec(target);
    } else {
      const ratio = Math.max(0, Math.min(1, clickX / Math.max(1, rect.width)));
      onSeekToSec(ratio * durationSec);
    }
  };

  return (
    <div className="space-y-1">
      {/* Interactive High-FPS Glowing Beat Grid / Frequency Spectrum Canvas */}
      <div
        className={`relative rounded-lg overflow-hidden border transition-colors ${
          isA ? 'border-cyan-500/35' : 'border-amber-400/35'
        } bg-[#06090f]`}
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full h-[64px] xl:h-[70px] block cursor-pointer"
          title={
            viewMode === 'beat_grid'
              ? 'Click Beat Grid to jump backward/forward relative to playhead'
              : 'Live Frequency Spectrum & Auto Room EQ curve (click to seek)'
          }
        />

        {/* Top-Left Compact View Switch & BPM Readout Overlay */}
        <div className="absolute top-1 left-1 flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeViewMode(viewMode === 'beat_grid' ? 'frequencies' : 'beat_grid')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer backdrop-blur-sm border transition ${
              viewMode === 'frequencies'
                ? isA
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                  : 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                : 'bg-neutral-950/80 border-neutral-700/80 text-neutral-300 hover:text-white'
            }`}
            title="Switch between Glowing Beat Grid and Live Frequency Spectrum + Room EQ view"
          >
            {viewMode === 'beat_grid' ? (
              <>
                <AudioWaveform className="w-2.5 h-2.5" />
                <span>Grid</span>
              </>
            ) : (
              <>
                <Activity className="w-2.5 h-2.5" />
                <span>Freq</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onTapBpm}
            className="px-1.5 py-0.5 rounded bg-neutral-950/80 hover:bg-neutral-900 border border-neutral-700/80 text-[9px] font-mono font-bold text-white flex items-center gap-1 cursor-pointer backdrop-blur-sm tabular-nums"
            title="Click repeatedly to Tap BPM manually (or auto-detected on local tracks)"
          >
            {beatGrid.isAnalyzingBpm ? (
              <Loader2 className="w-2.5 h-2.5 animate-spin text-cyan-400" />
            ) : (
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isPlaying
                    ? isA
                      ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)] animate-pulse'
                      : 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)] animate-pulse'
                    : 'bg-neutral-600'
                }`}
              />
            )}
            <span>{effectiveBpm.toFixed(1)} BPM</span>
          </button>

          {viewMode === 'frequencies' && onOpenRoomTuning && (
            <button
              type="button"
              onClick={onOpenRoomTuning}
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold flex items-center gap-0.5 cursor-pointer backdrop-blur-sm border ${
                roomEq.enabled
                  ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
                  : 'bg-neutral-950/80 border-neutral-700/80 text-neutral-300 hover:text-white'
              }`}
              title="Open Auto Room Tuning & 5-Band Room EQ Calibration"
            >
              <SlidersHorizontal className="w-2.5 h-2.5" />
              <span>Tune</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Beat-Cue Preset Selector + Beat Jump + Loop Toggle + Grid Nudge */}
      <div className="flex flex-wrap items-center justify-between gap-1 bg-neutral-950/85 border border-neutral-800/90 rounded-lg px-1.5 py-1">
        {/* Cue / Loop Length Presets */}
        <div className="flex items-center gap-0.5 overflow-x-auto">
          <span className="text-[8.5px] font-black uppercase tracking-wider text-neutral-500 mr-0.5 shrink-0">
            Cue
          </span>
          {CUE_LOOP_PRESETS.map((preset) => {
            const selected = beatGrid.cueLoopBeats === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onSelectCuePreset(preset)}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black cursor-pointer transition tabular-nums shrink-0 ${
                  selected
                    ? isA
                      ? 'sd-brand-cyan-solid'
                      : 'sd-brand-gold-solid'
                    : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
                }`}
                title={`Set Cue & Loop length to ${formatBeatPresetLabel(preset)} beat${preset === 1 ? '' : 's'}`}
              >
                {formatBeatPresetLabel(preset)}
              </button>
            );
          })}
        </div>

        {/* Beat-Jump Back / Loop Engage / Beat-Jump Forward / Phase Grid Nudge */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!canControl}
            onClick={() => onBeatJump(-1)}
            className="sd-brand-btn px-1 py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer disabled:opacity-35"
            title={`Jump back ${formatBeatPresetLabel(beatGrid.cueLoopBeats)} beats`}
          >
            <ChevronLeft className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={!canControl}
            onClick={onToggleLoop}
            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-35 transition ${
              beatGrid.loopActive
                ? isA
                  ? 'sd-brand-cyan-solid shadow-[0_0_10px_rgba(34,211,238,0.45)]'
                  : 'sd-brand-gold-solid shadow-[0_0_10px_rgba(251,191,36,0.45)]'
                : 'sd-brand-btn'
            }`}
            title={`Engage ${formatBeatPresetLabel(beatGrid.cueLoopBeats)}-beat seamless loop at current position`}
          >
            <Repeat className="w-2.5 h-2.5" />
            <span>{beatGrid.loopActive ? 'LOOP ON' : 'LOOP'}</span>
          </button>

          <button
            type="button"
            disabled={!canControl}
            onClick={() => onBeatJump(1)}
            className="sd-brand-btn px-1 py-0.5 rounded text-[9px] font-mono font-bold cursor-pointer disabled:opacity-35"
            title={`Jump forward ${formatBeatPresetLabel(beatGrid.cueLoopBeats)} beats`}
          >
            <ChevronRight className="w-3 h-3" />
          </button>

          <div className="hidden sm:flex items-center gap-0.5 pl-1 border-l border-neutral-800">
            <button
              type="button"
              onClick={() => onNudgeGridOffset(-0.02)}
              className="px-1 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[8.5px] font-mono text-neutral-400 hover:text-white cursor-pointer"
              title="Nudge beat grid -20ms left"
            >
              -G
            </button>
            <button
              type="button"
              onClick={() => onNudgeGridOffset(0.02)}
              className="px-1 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[8.5px] font-mono text-neutral-400 hover:text-white cursor-pointer"
              title="Nudge beat grid +20ms right"
            >
              +G
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
