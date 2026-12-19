/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Beat Grid, Auto-BPM Detection, Beat-Loop Math & Acoustic Auto Room Tuning Engine
 */

export const CUE_LOOP_PRESETS = [0.25, 0.5, 1, 2, 4, 8, 16, 32] as const;
export type CueLoopBeatPreset = (typeof CUE_LOOP_PRESETS)[number];

export function formatBeatPresetLabel(beats: CueLoopBeatPreset): string {
  if (beats === 0.25) return '1/4';
  if (beats === 0.5) return '1/2';
  return String(beats);
}

export interface DeckBeatGridState {
  baseBpm: number; // Detected or manually tapped native track BPM
  gridOffsetSec: number; // First downbeat timestamp in seconds
  cueLoopBeats: CueLoopBeatPreset; // Selected cue/loop preset length in beats
  loopActive: boolean; // Whether beat-locked loop is currently engaged
  loopStartSec: number; // Loop start anchor in seconds
  bpmConfidence: 'detected' | 'tapped' | 'estimated';
  isAnalyzingBpm: boolean;
}

export function createDefaultDeckBeatGrid(initialBpm: number = 122): DeckBeatGridState {
  return {
    baseBpm: initialBpm,
    gridOffsetSec: 0,
    cueLoopBeats: 4,
    loopActive: false,
    loopStartSec: 0,
    bpmConfidence: 'estimated',
    isAnalyzingBpm: false,
  };
}

export interface BeatPhaseSnapshot {
  beatFloat: number;
  beatIndex: number;
  barIndex: number;
  beatInBar: number; // 0, 1, 2, 3
  phase: number; // 0..1 progress inside current beat
  signedPhase: number; // -0.5..+0.5 distance to nearest beat
  beatPulse: number; // 0..1 smooth glowing pulse peaking at beat start
  downbeatPulse: number; // 0..1 stronger glow on beat 1 of bar
  isDownbeat: boolean;
  beatDurationSec: number;
}

/**
 * Compute continuous beat phase and faintly glowing beat pulse envelope
 * for a given playback time, effective BPM, and downbeat offset.
 */
export function computeBeatPhase(
  timeSec: number,
  effectiveBpm: number,
  gridOffsetSec: number = 0
): BeatPhaseSnapshot {
  const safeBpm = Math.max(50, Math.min(220, Number.isFinite(effectiveBpm) ? effectiveBpm : 120));
  const beatDurationSec = 60 / safeBpm;
  const relSec = timeSec - gridOffsetSec;
  const beatFloat = relSec / beatDurationSec;
  const beatIndex = Math.floor(beatFloat);
  const phase = beatFloat - beatIndex; // 0..1
  const signedPhase = phase <= 0.5 ? phase : phase - 1; // -0.5..+0.5
  const beatInBar = ((beatIndex % 4) + 4) % 4;
  const barIndex = Math.floor(beatIndex / 4);
  const isDownbeat = beatInBar === 0;

  // Smooth exponential beat glow decay: peaks crisply on the beat, fades softly across the beat
  const beatPulse = Math.exp(-phase * 5.2);
  const downbeatPulse = isDownbeat ? Math.exp(-phase * 3.8) : 0;

  return {
    beatFloat,
    beatIndex,
    barIndex,
    beatInBar,
    phase,
    signedPhase,
    beatPulse,
    downbeatPulse,
    isDownbeat,
    beatDurationSec,
  };
}

/**
 * Compute exact playbackRate multiplier so a source deck matches a target deck's live BPM.
 * Automatically checks half-time / double-time alignment when tempos are far apart.
 */
export function computeSyncedPitchRate(sourceBaseBpm: number, targetEffectiveBpm: number): number {
  const src = Math.max(55, Math.min(220, sourceBaseBpm || 120));
  let target = Math.max(55, Math.min(220, targetEffectiveBpm || 120));

  // Auto-resolve half-time / double-time (e.g. 70 BPM <-> 140 BPM)
  if (target / src > 1.45) target /= 2;
  else if (target / src < 0.68) target *= 2;

  const rawRate = target / src;
  return Math.max(0.75, Math.min(1.25, Number(rawRate.toFixed(4))));
}

/**
 * Compute minimal seek adjustment (in seconds) to snap a deck's beat phase onto the master deck's phase.
 */
export function computePhaseMatchedSeekSec(
  slaveTimeSec: number,
  slaveEffectiveBpm: number,
  slaveOffsetSec: number,
  masterTimeSec: number,
  masterEffectiveBpm: number,
  masterOffsetSec: number
): number {
  const masterPhase = computeBeatPhase(masterTimeSec, masterEffectiveBpm, masterOffsetSec).phase;
  const slaveSnap = computeBeatPhase(slaveTimeSec, slaveEffectiveBpm, slaveOffsetSec);
  let deltaPhase = masterPhase - slaveSnap.phase;
  if (deltaPhase > 0.5) deltaPhase -= 1;
  if (deltaPhase < -0.5) deltaPhase += 1;
  const targetSec = slaveTimeSec + deltaPhase * slaveSnap.beatDurationSec;
  return Math.max(0, targetSec);
}

/**
 * Real browser-side BPM & downbeat grid analyzer for local audio files.
 * Uses onset energy envelope + autocorrelation across 72–172 BPM.
 */
export async function detectLocalAudioBpmAndGrid(
  audioUrl: string
): Promise<{ bpm: number; gridOffsetSec: number; peaks: number[] } | null> {
  try {
    const response = await fetch(audioUrl);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const decodeCtx = new AudioCtx();
    let audioBuffer: AudioBuffer;
    try {
      audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
    } finally {
      decodeCtx.close().catch(() => {});
    }

    const sr = audioBuffer.sampleRate;
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : null;
    const totalSamples = ch0.length;

    // 1. Build 180-bar visual waveform overview peaks for the Beat Grid canvas
    const peakCount = 180;
    const samplesPerPeak = Math.max(1, Math.floor(totalSamples / peakCount));
    const peaks: number[] = new Array(peakCount).fill(0.15);
    let maxPeak = 0.001;
    for (let i = 0; i < peakCount; i++) {
      const start = i * samplesPerPeak;
      const end = Math.min(totalSamples, start + samplesPerPeak);
      const stride = Math.max(1, Math.floor((end - start) / 64));
      let peak = 0;
      for (let s = start; s < end; s += stride) {
        const v = ch1 ? Math.abs((ch0[s] + ch1[s]) * 0.5) : Math.abs(ch0[s]);
        if (v > peak) peak = v;
      }
      peaks[i] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }
    for (let i = 0; i < peakCount; i++) {
      peaks[i] = Math.max(0.08, Math.min(1, peaks[i] / maxPeak));
    }

    // 2. Analyze up to 35s from the body of the track (skip silent intros)
    const analyzeStartSec = audioBuffer.duration > 45 ? 12 : 0;
    const analyzeDurationSec = Math.min(35, Math.max(6, audioBuffer.duration - analyzeStartSec));
    const startSample = Math.floor(analyzeStartSec * sr);
    const sampleCount = Math.min(totalSamples - startSample, Math.floor(analyzeDurationSec * sr));
    if (sampleCount < sr * 4) {
      return { bpm: 120, gridOffsetSec: 0, peaks };
    }

    // Compute onset energy envelope at ~100 frames/sec (hop = sr / 100)
    const hop = Math.max(128, Math.floor(sr / 100));
    const frameRate = sr / hop;
    const frameCount = Math.floor(sampleCount / hop);
    const energy = new Float32Array(frameCount);

    for (let f = 0; f < frameCount; f++) {
      const base = startSample + f * hop;
      let sumSq = 0;
      const step = Math.max(1, Math.floor(hop / 32));
      let n = 0;
      for (let k = 0; k < hop && base + k < totalSamples; k += step) {
        const v = ch1 ? (ch0[base + k] + ch1[base + k]) * 0.5 : ch0[base + k];
        sumSq += v * v;
        n++;
      }
      energy[f] = Math.sqrt(sumSq / Math.max(1, n));
    }

    // Half-wave rectified spectral flux (positive onset differences)
    const onset = new Float32Array(frameCount);
    let onsetMean = 0;
    for (let f = 1; f < frameCount; f++) {
      const diff = energy[f] - energy[f - 1];
      onset[f] = diff > 0 ? diff : 0;
      onsetMean += onset[f];
    }
    onsetMean /= Math.max(1, frameCount);
    for (let f = 0; f < frameCount; f++) {
      onset[f] = Math.max(0, onset[f] - onsetMean * 0.6);
    }

    // Autocorrelation over BPM 72..172
    const minBpm = 72;
    const maxBpm = 172;
    const minLag = Math.max(1, Math.floor((frameRate * 60) / maxBpm));
    const maxLag = Math.min(Math.floor(frameCount / 2), Math.ceil((frameRate * 60) / minBpm));

    let bestLag = Math.round((frameRate * 60) / 122);
    let bestScore = -1;

    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      const limit = frameCount - lag;
      for (let f = 0; f < limit; f++) {
        corr += onset[f] * onset[f + lag];
      }
      // Subtle preference curve for dance/pop range (95-140 BPM) to avoid 2x/0.5x octave confusion
      const candidateBpm = (frameRate * 60) / lag;
      const octavePrior =
        candidateBpm >= 92 && candidateBpm <= 145
          ? 1.15
          : candidateBpm >= 78 && candidateBpm <= 162
            ? 1.0
            : 0.85;
      const score = (corr / Math.max(1, limit)) * octavePrior;
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
      }
    }

    const detectedBpm = Math.round(((frameRate * 60) / bestLag) * 10) / 10;

    // 3. Find strongest downbeat grid phase offset within [0, beatPeriod)
    const beatFrames = bestLag;
    let bestPhaseFrame = 0;
    let bestPhaseEnergy = -1;
    for (let phase = 0; phase < beatFrames; phase++) {
      let sum = 0;
      let count = 0;
      for (let f = phase; f < frameCount; f += beatFrames) {
        sum += onset[f];
        count++;
      }
      const avg = sum / Math.max(1, count);
      if (avg > bestPhaseEnergy) {
        bestPhaseEnergy = avg;
        bestPhaseFrame = phase;
      }
    }

    const beatSec = 60 / detectedBpm;
    const rawOffsetSec = analyzeStartSec + bestPhaseFrame / frameRate;
    const gridOffsetSec = Number((rawOffsetSec % beatSec).toFixed(3));

    return {
      bpm: Math.max(70, Math.min(175, detectedBpm)),
      gridOffsetSec,
      peaks,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// AUTO ROOM TUNING (5-BAND WEB AUDIO ACOUSTIC CORRECTION EQ & MIC CALIBRATION)
// ============================================================================

export interface RoomEqBandSpec {
  id: 'sub' | 'bass' | 'low_mid' | 'vocal' | 'air';
  label: string;
  shortLabel: string;
  frequency: number;
  q: number;
  type: BiquadFilterType;
  minHz: number;
  maxHz: number;
}

export const ROOM_EQ_BANDS: RoomEqBandSpec[] = [
  { id: 'sub', label: 'Sub Bass', shortLabel: '63Hz', frequency: 63, q: 0.9, type: 'lowshelf', minHz: 35, maxHz: 105 },
  { id: 'bass', label: 'Room Boom', shortLabel: '160Hz', frequency: 160, q: 1.2, type: 'peaking', minHz: 105, maxHz: 290 },
  { id: 'low_mid', label: 'Warmth / Mud', shortLabel: '500Hz', frequency: 500, q: 1.1, type: 'peaking', minHz: 290, maxHz: 1050 },
  { id: 'vocal', label: 'Vocal Clarity', shortLabel: '2kHz', frequency: 2000, q: 1.1, type: 'peaking', minHz: 1050, maxHz: 4500 },
  { id: 'air', label: 'Highs / Air', shortLabel: '8kHz', frequency: 8000, q: 0.85, type: 'highshelf', minHz: 4500, maxHz: 14000 },
];

export type RoomTargetCurve = 'flat' | 'warm_club' | 'karaoke_vocal' | 'bass_punch';

export const ROOM_TARGET_CURVES: Record<
  RoomTargetCurve,
  { label: string; description: string; targetOffsetsDb: [number, number, number, number, number] }
> = {
  flat: {
    label: 'Studio Flat',
    description: 'Neutral reference balance across all 5 bands',
    targetOffsetsDb: [0, 0, 0, 0, 0],
  },
  warm_club: {
    label: 'Warm Club',
    description: 'Full low-end warmth, smooth mids, fatigue-free highs',
    targetOffsetsDb: [2.0, 0.5, -1.0, 0.5, 1.0],
  },
  karaoke_vocal: {
    label: 'Karaoke Vocal',
    description: 'Tightens room mud and lifts 2kHz vocal presence',
    targetOffsetsDb: [0.5, -1.0, -1.5, 2.5, 1.5],
  },
  bass_punch: {
    label: 'Dance Floor Punch',
    description: 'Deep sub punch and crisp hi-hat sparkle',
    targetOffsetsDb: [3.0, 1.0, -1.5, 1.0, 2.0],
  },
};

export interface RoomEqProfile {
  enabled: boolean;
  targetCurve: RoomTargetCurve;
  bandsDb: [number, number, number, number, number];
  measuredBandsDb: [number, number, number, number, number] | null;
  lastCalibratedAt: number | null;
  calibrationMode: 'pink_noise' | 'live_music' | 'manual' | null;
  summary: string;
}

const ROOM_EQ_STORAGE_KEY = 'showdrive_room_eq_profile_v1';

export function createDefaultRoomEqProfile(): RoomEqProfile {
  return {
    enabled: false,
    targetCurve: 'warm_club',
    bandsDb: [0, 0, 0, 0, 0],
    measuredBandsDb: null,
    lastCalibratedAt: null,
    calibrationMode: null,
    summary: 'Not calibrated yet — run Auto Room Tune with your booth mic.',
  };
}

export function loadRoomEqProfile(): RoomEqProfile {
  if (typeof window === 'undefined') return createDefaultRoomEqProfile();
  try {
    const raw = window.localStorage.getItem(ROOM_EQ_STORAGE_KEY);
    if (!raw) return createDefaultRoomEqProfile();
    const parsed = JSON.parse(raw) as Partial<RoomEqProfile>;
    const defaults = createDefaultRoomEqProfile();
    const bands =
      Array.isArray(parsed.bandsDb) && parsed.bandsDb.length === 5
        ? (parsed.bandsDb.map((v) => Math.max(-6, Math.min(6, Number(v) || 0))) as [
            number,
            number,
            number,
            number,
            number,
          ])
        : defaults.bandsDb;
    return {
      ...defaults,
      ...parsed,
      bandsDb: bands,
      targetCurve:
        parsed.targetCurve && parsed.targetCurve in ROOM_TARGET_CURVES
          ? parsed.targetCurve
          : defaults.targetCurve,
    };
  } catch {
    return createDefaultRoomEqProfile();
  }
}

export function saveRoomEqProfile(profile: RoomEqProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROOM_EQ_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota issues
  }
}

/**
 * Run a real 3.8-second acoustic room calibration using the host's microphone.
 * - 'pink_noise': Plays gentle calibrated pink noise through the speakers and measures room resonance.
 * - 'live_music': Passively listens to live PA music in the room without interrupting playback!
 */
export async function runAutoRoomTuningCalibration(params: {
  mode: 'pink_noise' | 'live_music';
  targetCurve: RoomTargetCurve;
  onProgress?: (pct: number, statusText: string) => void;
  abortSignal?: { cancelled: boolean };
}): Promise<{ profile: RoomEqProfile } | { error: string }> {
  const { mode, targetCurve, onProgress, abortSignal } = params;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { error: 'Microphone access is not available in this browser.' };
  }

  let stream: MediaStream | null = null;
  let calCtx: AudioContext | null = null;
  let noiseSource: AudioBufferSourceNode | null = null;

  try {
    onProgress?.(5, 'Requesting booth microphone for acoustic analysis...');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    calCtx = new AudioCtx();
    if (calCtx.state === 'suspended') {
      await calCtx.resume();
    }

    const micSource = calCtx.createMediaStreamSource(stream);
    const analyser = calCtx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0.72;
    micSource.connect(analyser);

    // Optional calibrated gentle pink-noise reference signal (Paul Kellet filter)
    if (mode === 'pink_noise') {
      const sampleRate = calCtx.sampleRate;
      const durationSec = 4.0;
      const length = Math.floor(sampleRate * durationSec);
      const buffer = calCtx.createBuffer(1, length, sampleRate);
      const out = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;

        // Smooth 0.3s fade-in and fade-out envelope so speakers never pop
        const fadeSamples = sampleRate * 0.3;
        let env = 1;
        if (i < fadeSamples) env = i / fadeSamples;
        else if (i > length - fadeSamples) env = (length - i) / fadeSamples;

        out[i] = Math.max(-0.4, Math.min(0.4, pink * env * 0.65));
      }

      const noiseGain = calCtx.createGain();
      noiseGain.gain.value = 0.45;
      noiseSource = calCtx.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.connect(noiseGain);
      noiseGain.connect(calCtx.destination);
      noiseSource.start();
    }

    const freqData = new Float32Array(analyser.frequencyBinCount);
    const binHz = calCtx.sampleRate / analyser.fftSize;
    const bandAccum = [0, 0, 0, 0, 0];
    let sampleFrames = 0;

    const totalMs = 3600;
    const stepMs = 120;
    const totalSteps = Math.floor(totalMs / stepMs);

    for (let step = 0; step < totalSteps; step++) {
      if (abortSignal?.cancelled) {
        return { error: 'Room calibration cancelled.' };
      }
      await new Promise((r) => window.setTimeout(r, stepMs));

      // Skip first 400ms settle window
      if (step >= 3) {
        analyser.getFloatFrequencyData(freqData);
        for (let b = 0; b < ROOM_EQ_BANDS.length; b++) {
          const spec = ROOM_EQ_BANDS[b];
          const loBin = Math.max(1, Math.floor(spec.minHz / binHz));
          const hiBin = Math.min(freqData.length - 1, Math.ceil(spec.maxHz / binHz));
          let sumDb = 0;
          let count = 0;
          for (let bin = loBin; bin <= hiBin; bin++) {
            const val = freqData[bin];
            if (Number.isFinite(val) && val > -120) {
              sumDb += val;
              count++;
            }
          }
          if (count > 0) {
            bandAccum[b] += sumDb / count;
          }
        }
        sampleFrames++;
      }

      const pct = Math.min(98, Math.round(((step + 1) / totalSteps) * 90) + 8);
      onProgress?.(
        pct,
        mode === 'pink_noise'
          ? `Measuring room acoustics with pink noise (${Math.ceil((totalSteps - step) * (stepMs / 1000))}s)...`
          : `Analyzing live room PA response (${Math.ceil((totalSteps - step) * (stepMs / 1000))}s)...`
      );
    }

    if (sampleFrames === 0) {
      return { error: 'No room audio detected. Check your microphone input level.' };
    }

    // Average measured dB per band
    const rawAvg = bandAccum.map((sum) => sum / sampleFrames);
    // Expected natural pink-noise / music spectral tilt (high frequencies naturally fall in linear FFT bins)
    // Compensate by ~3 dB per octave relative to 500 Hz reference
    const expectedSlopeOffsets = [4.5, 2.0, 0, -2.5, -5.5];
    const normalized = rawAvg.map((db, idx) => db - expectedSlopeOffsets[idx]);
    const meanLevel = normalized.reduce((a, b) => a + b, 0) / normalized.length;
    const deviations = normalized.map((v) => Number((v - meanLevel).toFixed(1))) as [
      number,
      number,
      number,
      number,
      number,
    ];

    // Compute smooth corrective EQ = (-deviation * dampingFactor) + targetCurveOffset, clamped to [-6, +6] dB
    const targetOffsets = ROOM_TARGET_CURVES[targetCurve].targetOffsetsDb;
    const damping = 0.55; // Safe acoustic damping prevents over-correcting mic proximity effects
    const correctiveBands = deviations.map((dev, idx) => {
      const rawCorrection = -dev * damping + targetOffsets[idx];
      const clamped = Math.max(-6, Math.min(6, rawCorrection));
      return Math.round(clamped * 2) / 2; // 0.5 dB steps
    }) as [number, number, number, number, number];

    // Build human-readable acoustic calibration summary
    let maxIdx = 0;
    let maxAbs = 0;
    correctiveBands.forEach((db, idx) => {
      if (Math.abs(db) > maxAbs) {
        maxAbs = Math.abs(db);
        maxIdx = idx;
      }
    });
    const highlightBand = ROOM_EQ_BANDS[maxIdx];
    const highlightVal = correctiveBands[maxIdx];
    const summary =
      maxAbs < 0.5
        ? `Room acoustics are well balanced (${ROOM_TARGET_CURVES[targetCurve].label} curve applied).`
        : `${highlightVal < 0 ? 'Tamed' : 'Lifted'} ${highlightBand.shortLabel} (${highlightBand.label}) by ${
            highlightVal > 0 ? `+${highlightVal.toFixed(1)}` : highlightVal.toFixed(1)
          } dB · ${ROOM_TARGET_CURVES[targetCurve].label} active.`;

    const profile: RoomEqProfile = {
      enabled: true,
      targetCurve,
      bandsDb: correctiveBands,
      measuredBandsDb: deviations,
      lastCalibratedAt: Date.now(),
      calibrationMode: mode,
      summary,
    };
    saveRoomEqProfile(profile);
    onProgress?.(100, 'Room tuning complete!');
    return { profile };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
    return { error: `Auto Room Tune could not access microphone: ${msg}` };
  } finally {
    try {
      noiseSource?.stop();
    } catch {}
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (calCtx && calCtx.state !== 'closed') {
      calCtx.close().catch(() => {});
    }
  }
}
