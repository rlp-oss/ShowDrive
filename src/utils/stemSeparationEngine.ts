/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Real-time Web Audio 5-Stem Separation & Isolation Engine for Live DJ Remixes.
 *
 * Upgraded Dual-Path Architecture:
 *  1. Live Spectral STFT + HPSS AudioWorklet Engine (2048-pt Hann STFT, 75% overlap):
 *     - 2D Median Harmonic-Percussive Source Separation (HPSS) separates transient drums
 *       (kick attack, snare crack, hi-hats, claps) from sustained harmonic tones across
 *       the ENTIRE spectrum — even when they share the exact same frequencies.
 *     - Per-bin Stereo Phase Coherence & Azimuth Soft Masking sharply isolates dead-center
 *       vocals vs panned guitars vs wide stereo keyboards/synths.
 *     - Partition-of-Unity Wiener normalization ensures all 5 bin weights sum to 1.0,
 *       so muting vocals removes ONLY center-harmonic vocal bins without hollow EQ coloration.
 *  2. Automatic graceful fallback to an improved multi-stage Mid/Side filter matrix if
 *     AudioWorklet is unavailable in a restricted browser environment.
 *  3. True Unity Bypass when all 5 stems are active at 100% (zero latency, zero coloration).
 */

export type StemId = 'vocals' | 'bass' | 'drums' | 'guitars' | 'keyboards';

export interface StemChannelState {
  level: number; // 0 to 1.25 (1.0 = unity)
  muted: boolean;
  solo: boolean;
}

export type DeckStemsState = Record<StemId, StemChannelState>;

export interface StemMeta {
  id: StemId;
  label: string;
  shortLabel: string;
  freqRange: string;
  accentActive: string;
  accentSolo: string;
  sliderAccent: string;
}

export const STEM_LIST: StemMeta[] = [
  {
    id: 'vocals',
    label: 'Vocals',
    shortLabel: 'VOX',
    freqRange: 'Center Harmonic',
    accentActive: 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200',
    accentSolo: 'bg-cyan-500 border-cyan-300 text-neutral-950 font-black',
    sliderAccent: 'accent-cyan-400',
  },
  {
    id: 'bass',
    label: 'Bass',
    shortLabel: 'BASS',
    freqRange: 'Sub Harmonic',
    accentActive: 'bg-violet-500/15 border-violet-500/45 text-violet-200',
    accentSolo: 'bg-violet-500 border-violet-300 text-white font-black',
    sliderAccent: 'accent-violet-400',
  },
  {
    id: 'drums',
    label: 'Drums',
    shortLabel: 'DRUM',
    freqRange: 'Percussive HPSS',
    accentActive: 'bg-amber-500/15 border-amber-500/45 text-amber-200',
    accentSolo: 'bg-amber-400 border-amber-200 text-neutral-950 font-black',
    sliderAccent: 'accent-amber-400',
  },
  {
    id: 'guitars',
    label: 'Guitars',
    shortLabel: 'GTR',
    freqRange: 'Mid Pan Harmonic',
    accentActive: 'bg-rose-500/15 border-rose-500/45 text-rose-200',
    accentSolo: 'bg-rose-500 border-rose-300 text-white font-black',
    sliderAccent: 'accent-rose-400',
  },
  {
    id: 'keyboards',
    label: 'Keyboards',
    shortLabel: 'KEYS',
    freqRange: 'Wide Synth/Piano',
    accentActive: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200',
    accentSolo: 'bg-emerald-400 border-emerald-200 text-neutral-950 font-black',
    sliderAccent: 'accent-emerald-400',
  },
];

export type StemPresetId =
  | 'full'
  | 'acapella'
  | 'instrumental'
  | 'drums_bass'
  | 'melodic'
  | 'drums_only'
  | 'bass_only';

export function createDefaultDeckStems(): DeckStemsState {
  return {
    vocals: { level: 1, muted: false, solo: false },
    bass: { level: 1, muted: false, solo: false },
    drums: { level: 1, muted: false, solo: false },
    guitars: { level: 1, muted: false, solo: false },
    keyboards: { level: 1, muted: false, solo: false },
  };
}

export function isFullMixUnity(stems: DeckStemsState): boolean {
  return (Object.keys(stems) as StemId[]).every(
    (id) => !stems[id].muted && !stems[id].solo && Math.abs(stems[id].level - 1) < 0.015
  );
}

/**
 * Computes the effective linear gain for each stem taking Solo ("Mute Everything Else")
 * and individual Mute toggles into account.
 */
export function getEffectiveStemGains(stems: DeckStemsState): Record<StemId, number> {
  const anySolo = (Object.keys(stems) as StemId[]).some((id) => stems[id].solo);
  const result = {} as Record<StemId, number>;

  (Object.keys(stems) as StemId[]).forEach((id) => {
    const ch = stems[id];
    if (anySolo) {
      result[id] = ch.solo && !ch.muted ? Math.max(0, Math.min(1.25, ch.level)) : 0;
    } else {
      result[id] = ch.muted ? 0 : Math.max(0, Math.min(1.25, ch.level));
    }
  });

  return result;
}

/**
 * Click-to-isolate helper: isolates the clicked stem (mutes everything else).
 * Clicking the already-sole-isolated stem restores Full Mix.
 */
export function toggleIsolateStem(stems: DeckStemsState, target: StemId): DeckStemsState {
  const currentlySoloed = (Object.keys(stems) as StemId[]).filter((id) => stems[id].solo);
  const isOnlyThisSolo = currentlySoloed.length === 1 && currentlySoloed[0] === target;

  if (isOnlyThisSolo) {
    return createDefaultDeckStems();
  }

  const next = createDefaultDeckStems();
  (Object.keys(next) as StemId[]).forEach((id) => {
    next[id] = {
      level: stems[id].level > 0.05 ? stems[id].level : 1,
      muted: id !== target,
      solo: id === target,
    };
  });
  return next;
}

/**
 * Toggles mute on an individual stem (clears solo on that stem if it was soloed).
 */
export function toggleMuteStem(stems: DeckStemsState, target: StemId): DeckStemsState {
  const ch = stems[target];
  const anySolo = (Object.keys(stems) as StemId[]).some((id) => stems[id].solo);

  // If we were in solo mode and user un-mutes a muted stem, add it to the active solo group
  if (anySolo && !ch.solo && ch.muted) {
    return {
      ...stems,
      [target]: { ...ch, muted: false, solo: true },
    };
  }

  // If muting the last soloed stem, clear solo and mute it instead
  if (anySolo && ch.solo) {
    const remainingSolos = (Object.keys(stems) as StemId[]).filter((id) => id !== target && stems[id].solo);
    if (remainingSolos.length === 0) {
      const next = createDefaultDeckStems();
      next[target] = { ...next[target], muted: true };
      return next;
    }
    return {
      ...stems,
      [target]: { ...ch, muted: true, solo: false },
    };
  }

  return {
    ...stems,
    [target]: { ...ch, muted: !ch.muted, solo: false },
  };
}

export function applyStemPreset(preset: StemPresetId): DeckStemsState {
  const base = createDefaultDeckStems();
  switch (preset) {
    case 'full':
      return base;
    case 'acapella':
      return {
        vocals: { level: 1.12, muted: false, solo: true },
        bass: { level: 1, muted: true, solo: false },
        drums: { level: 1, muted: true, solo: false },
        guitars: { level: 1, muted: true, solo: false },
        keyboards: { level: 1, muted: true, solo: false },
      };
    case 'instrumental':
      return {
        vocals: { level: 1, muted: true, solo: false },
        bass: { level: 1.05, muted: false, solo: false },
        drums: { level: 1.05, muted: false, solo: false },
        guitars: { level: 1.05, muted: false, solo: false },
        keyboards: { level: 1.05, muted: false, solo: false },
      };
    case 'drums_bass':
      return {
        vocals: { level: 1, muted: true, solo: false },
        bass: { level: 1.08, muted: false, solo: true },
        drums: { level: 1.08, muted: false, solo: true },
        guitars: { level: 1, muted: true, solo: false },
        keyboards: { level: 1, muted: true, solo: false },
      };
    case 'melodic':
      return {
        vocals: { level: 1, muted: true, solo: false },
        bass: { level: 1, muted: true, solo: false },
        drums: { level: 1, muted: true, solo: false },
        guitars: { level: 1.08, muted: false, solo: true },
        keyboards: { level: 1.08, muted: false, solo: true },
      };
    case 'drums_only':
      return toggleIsolateStem(base, 'drums');
    case 'bass_only':
      return toggleIsolateStem(base, 'bass');
    default:
      return base;
  }
}

export function describeActiveStemMode(stems: DeckStemsState): string {
  if (isFullMixUnity(stems)) return 'Full Mix (Unity)';
  const gains = getEffectiveStemGains(stems);
  const active = STEM_LIST.filter((s) => gains[s.id] > 0.02);
  if (active.length === 0) return 'All Stems Muted';
  if (active.length === 1) return `${active[0].label} Isolated`;
  if (active.length === 4 && gains.vocals <= 0.02) return 'Instrumental (No Vocals)';
  if (active.length === 2 && gains.drums > 0.02 && gains.bass > 0.02) return 'Drums + Bass Bed';
  if (active.length === 2 && gains.guitars > 0.02 && gains.keyboards > 0.02) return 'Guitars + Keys Bed';
  return active.map((s) => s.shortLabel).join(' + ');
}

export interface WebAudioStemMatrix {
  input: GainNode;
  output: GainNode;
  applyState: (stems: DeckStemsState) => void;
  getEngineMode: () => 'spectral_stft' | 'fallback_matrix';
  dispose?: () => void;
}

/**
 * Inline AudioWorkletProcessor code implementing a real-time 2048-point Hann STFT
 * with 2D Median HPSS (Harmonic-Percussive Source Separation) + per-bin Stereo
 * Coherence & Azimuth Soft Masking + Partition-of-Unity 5-Stem Wiener reconstruction.
 */
const SPECTRAL_STEM_WORKLET_CODE = `
class ShowDriveSpectralStemProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.fftSize = 2048;
    this.hopSize = 512;
    this.numBins = 1025; // fftSize / 2 + 1
    this.sr = sampleRate || 48000;

    // Smoothed target stem gains: [vocals, bass, drums, guitars, keyboards]
    this.targetGains = new Float32Array([1, 1, 1, 1, 1]);
    this.gains = new Float32Array([1, 1, 1, 1, 1]);
    this.sharpness = 1.0;
    this.targetSharpness = 1.0;

    // Precompute bit-reversal & twiddle factors for 2048-pt radix-2 FFT
    const N = this.fftSize;
    this.bitRev = new Uint16Array(N);
    let bits = 11; // log2(2048)
    for (let i = 0; i < N; i++) {
      let x = i;
      let r = 0;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      this.bitRev[i] = r;
    }
    this.cosTable = new Float32Array(N >> 1);
    this.sinTable = new Float32Array(N >> 1);
    for (let i = 0; i < (N >> 1); i++) {
      const angle = (-2 * Math.PI * i) / N;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }

    // Hann window (analysis + synthesis, 75% overlap COLA scale = 1 / 1.5)
    this.win = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / N));
    }
    this.olaNorm = 1.0 / 1.5;

    // Precompute frequency-domain spectral envelopes per bin
    this.binFreq = new Float32Array(this.numBins);
    this.voxBand = new Float32Array(this.numBins);
    this.bassBand = new Float32Array(this.numBins);
    this.gtrBand = new Float32Array(this.numBins);
    this.keysBand = new Float32Array(this.numBins);
    this.drumLowBoost = new Float32Array(this.numBins);

    const smoothStep = (edge0, edge1, x) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    for (let k = 0; k < this.numBins; k++) {
      const f = (k * this.sr) / N;
      this.binFreq[k] = f;

      // Bass harmonic envelope: strong below 175Hz, smooth taper out by 270Hz
      const bassHigh = 1 - smoothStep(145, 275, f);
      const bassSub = smoothStep(24, 42, f);
      this.bassBand[k] = bassSub * bassHigh;

      // Vocal formant envelope: fundamental 175Hz up to breath/consonants 7.2kHz (clamped 0..1)
      const voxLo = smoothStep(165, 290, f);
      const voxHi = 1 - smoothStep(4200, 8200, f);
      const voxFormantBoost = 0.72 + 0.28 * Math.exp(-Math.pow((f - 1400) / 1400, 2));
      this.voxBand[k] = Math.max(0, Math.min(1, voxLo * voxHi * voxFormantBoost));

      // Guitar mid-body / crunch envelope: 220Hz - 3.6kHz
      const gtrLo = smoothStep(200, 340, f);
      const gtrHi = 1 - smoothStep(2600, 4400, f);
      this.gtrBand[k] = Math.max(0, Math.min(1, gtrLo * gtrHi));

      // Keyboard / piano / synth bed: warm low-mid 160-600Hz + airy upper harmonics 2.4k-15kHz
      const keysLo = smoothStep(150, 240, f);
      const keysHi = 1 - smoothStep(12000, 16500, f);
      const keysDipMid = 1.0 - 0.38 * Math.exp(-Math.pow((f - 1200) / 850, 2));
      this.keysBand[k] = Math.max(0, Math.min(1, keysLo * keysHi * keysDipMid));

      // Extra percussive sensitivity for kick (45-135Hz) & hi-hats (>5.5kHz)
      const kickZone = smoothStep(38, 65, f) * (1 - smoothStep(110, 185, f));
      const hatZone = smoothStep(4800, 7200, f);
      this.drumLowBoost[k] = 1.0 + 0.45 * kickZone + 0.55 * hatZone;
    }

    // Ring buffers for STFT input & overlap-add output
    this.inL = new Float32Array(N);
    this.inR = new Float32Array(N);
    this.inWritePos = 0;
    this.hopCounter = 0;

    this.outL = new Float32Array(N * 2);
    this.outR = new Float32Array(N * 2);
    this.outReadPos = 0;
    this.outWritePos = this.hopSize; // small lookahead latency (1 hop)

    // FFT scratch buffers
    this.reL = new Float32Array(N);
    this.imL = new Float32Array(N);
    this.reR = new Float32Array(N);
    this.imR = new Float32Array(N);

    // HPSS 9-frame circular spectrogram magnitude history
    this.hpssFrames = 9;
    this.magHistory = new Float32Array(this.hpssFrames * this.numBins);
    this.histIdx = 0;
    this.medianTmp = new Float32Array(9);
    this.curMag = new Float32Array(this.numBins);

    // Delayed complex spectrum ring buffer (aligned to center frame of 9-frame HPSS window: delay = 4 hops)
    this.specDelay = 4;
    this.specBufLen = this.specDelay + 1;
    this.specReL = Array.from({ length: this.specBufLen }, () => new Float32Array(this.numBins));
    this.specImL = Array.from({ length: this.specBufLen }, () => new Float32Array(this.numBins));
    this.specReR = Array.from({ length: this.specBufLen }, () => new Float32Array(this.numBins));
    this.specImR = Array.from({ length: this.specBufLen }, () => new Float32Array(this.numBins));
    this.specWriteIdx = 0;

    // Temporal mask smoothing per bin to eliminate musical-noise chatter
    this.smoothMaskL = new Float32Array(this.numBins);
    this.smoothMaskR = new Float32Array(this.numBins);
    this.smoothMaskL.fill(1.0);
    this.smoothMaskR.fill(1.0);

    this.port.onmessage = (ev) => {
      const d = ev.data;
      if (!d) return;
      if (d.type === 'gains') {
        this.targetGains[0] = Number.isFinite(d.vocals) ? Math.max(0, Math.min(1.5, d.vocals)) : 1;
        this.targetGains[1] = Number.isFinite(d.bass) ? Math.max(0, Math.min(1.5, d.bass)) : 1;
        this.targetGains[2] = Number.isFinite(d.drums) ? Math.max(0, Math.min(1.5, d.drums)) : 1;
        this.targetGains[3] = Number.isFinite(d.guitars) ? Math.max(0, Math.min(1.5, d.guitars)) : 1;
        this.targetGains[4] = Number.isFinite(d.keyboards) ? Math.max(0, Math.min(1.5, d.keyboards)) : 1;
        this.targetSharpness = Number.isFinite(d.sharpness) ? Math.max(1.0, Math.min(2.2, d.sharpness)) : 1.0;
      }
    };
  }

  fft(re, im, inverse) {
    const N = this.fftSize;
    const bitRev = this.bitRev;
    for (let i = 0; i < N; i++) {
      const j = bitRev[i];
      if (j > i) {
        let tr = re[i]; re[i] = re[j]; re[j] = tr;
        let ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }

    const cosT = this.cosTable;
    const sinT = this.sinTable;
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1;
      const step = N / size;
      for (let i = 0; i < N; i += size) {
        let k = 0;
        for (let j = i; j < i + half; j++) {
          const wr = cosT[k];
          const wi = inverse ? -sinT[k] : sinT[k];
          const j2 = j + half;
          const tr = wr * re[j2] - wi * im[j2];
          const ti = wr * im[j2] + wi * re[j2];
          re[j2] = re[j] - tr;
          im[j2] = im[j] - ti;
          re[j] += tr;
          im[j] += ti;
          k += step;
        }
      }
    }

    if (inverse) {
      const invN = 1.0 / N;
      for (let i = 0; i < N; i++) {
        re[i] *= invN;
        im[i] *= invN;
      }
    }
  }

  median9(arr) {
    // Fast insertion sort on 9 elements for exact median (index 4)
    for (let i = 1; i < 9; i++) {
      const v = arr[i];
      let j = i - 1;
      while (j >= 0 && arr[j] > v) {
        arr[j + 1] = arr[j];
        j--;
      }
      arr[j + 1] = v;
    }
    return arr[4];
  }

  processFrame() {
    const N = this.fftSize;
    const numBins = this.numBins;
    const win = this.win;
    const reL = this.reL;
    const imL = this.imL;
    const reR = this.reR;
    const imR = this.imR;

    // 1. Copy windowed frame from ring buffer
    let idx = this.inWritePos;
    for (let i = 0; i < N; i++) {
      const w = win[i];
      reL[i] = this.inL[idx] * w;
      imL[i] = 0;
      reR[i] = this.inR[idx] * w;
      imR[i] = 0;
      idx = (idx + 1) & (N - 1);
    }

    // 2. Forward FFT for L and R
    this.fft(reL, imL, false);
    this.fft(reR, imR, false);

    // 3. Store current frame spectrum & magnitude in HPSS history ring
    const curSpecReL = this.specReL[this.specWriteIdx];
    const curSpecImL = this.specImL[this.specWriteIdx];
    const curSpecReR = this.specReR[this.specWriteIdx];
    const curSpecImR = this.specImR[this.specWriteIdx];
    const histBase = this.histIdx * numBins;

    for (let k = 0; k < numBins; k++) {
      const lr = reL[k], li = imL[k], rr = reR[k], ri = imR[k];
      curSpecReL[k] = lr;
      curSpecImL[k] = li;
      curSpecReR[k] = rr;
      curSpecImR[k] = ri;
      this.magHistory[histBase + k] = Math.sqrt(lr * lr + li * li + rr * rr + ri * ri + 1e-12);
    }

    // Center frame for 9-frame HPSS is 4 hops behind the newest frame
    const centerSpecIdx = (this.specWriteIdx + this.specBufLen - this.specDelay) % this.specBufLen;
    const centerHistIdx = (this.histIdx + this.hpssFrames - this.specDelay) % this.hpssFrames;
    const centerHistBase = centerHistIdx * numBins;

    const cReL = this.specReL[centerSpecIdx];
    const cImL = this.specImL[centerSpecIdx];
    const cReR = this.specReR[centerSpecIdx];
    const cImR = this.specImR[centerSpecIdx];

    // Copy center magnitude slice for frequency-median lookup
    for (let k = 0; k < numBins; k++) {
      this.curMag[k] = this.magHistory[centerHistBase + k];
    }

    // Advance history indices
    this.specWriteIdx = (this.specWriteIdx + 1) % this.specBufLen;
    this.histIdx = (this.histIdx + 1) % this.hpssFrames;

    // Smooth gains per hop (~10ms)
    for (let s = 0; s < 5; s++) {
      this.gains[s] += (this.targetGains[s] - this.gains[s]) * 0.35;
    }
    this.sharpness += (this.targetSharpness - this.sharpness) * 0.35;

    const gVox = this.gains[0];
    const gBass = this.gains[1];
    const gDrum = this.gains[2];
    const gGtr = this.gains[3];
    const gKeys = this.gains[4];
    const sharp = this.sharpness;

    const tmp = this.medianTmp;
    const hist = this.magHistory;
    const cMag = this.curMag;

    // Check if pure vocal-kill mode or vocal-solo mode for extra center suppression precision
    const voxMuted = gVox < 0.03;
    const voxSolo = gVox > 0.5 && gBass < 0.05 && gDrum < 0.05 && gGtr < 0.05 && gKeys < 0.05;

    // 4. Compute per-bin 2D HPSS + Stereo Azimuth Soft Masks & reconstruct stereo spectrum
    for (let k = 0; k < numBins; k++) {
      const lr = cReL[k], li = cImL[k];
      const rr = cReR[k], ri = cImR[k];

      // Temporal median across 9 frames -> Harmonic energy H
      for (let f = 0; f < 9; f++) {
        tmp[f] = hist[f * numBins + k];
      }
      const H = this.median9(tmp);

      // Frequency median across 9 bins -> Percussive energy P
      for (let d = -4; d <= 4; d++) {
        const bk = k + d < 0 ? 0 : k + d >= numBins ? numBins - 1 : k + d;
        tmp[d + 4] = cMag[bk];
      }
      const P = this.median9(tmp) * this.drumLowBoost[k];

      const H2 = H * H;
      const P2 = P * P;
      const hpDen = H2 + P2 + 1e-12;
      const mPerc = P2 / hpDen;
      const mHarm = H2 / hpDen;

      // Stereo coherence & azimuth pan analysis
      const eL = lr * lr + li * li;
      const eR = rr * rr + ri * ri;
      const eTot = eL + eR + 1e-12;
      const crossRe = lr * rr + li * ri;
      const coherence = Math.max(0, Math.min(1, (2.0 * crossRe) / eTot));
      const panAsym = Math.max(0, Math.min(1, Math.abs(eL - eR) / eTot));

      // Sharp center mask (power 2.6 rejects panned guitars/keys cleanly!)
      const mCenter = Math.pow(coherence, 2.6);
      const mSide = Math.max(0, 1.0 - mCenter);

      // Raw 5-stem spectral affinities (strictly non-negative so Math.pow never produces NaN)
      const wDrum = Math.max(0, mPerc * (0.85 + 0.35 * (1.0 - this.bassBand[k] * 0.35)));
      const wBass = Math.max(0, mHarm * this.bassBand[k] * (0.45 + 0.75 * coherence));
      const wVox = Math.max(0, mHarm * this.voxBand[k] * mCenter * (1.0 - panAsym * 0.7));
      const wGtr = Math.max(
        0,
        mHarm * this.gtrBand[k] * (mSide * (0.55 + 0.9 * panAsym) + 0.12 * mCenter * Math.max(0, 1.0 - this.voxBand[k]))
      );
      const wKeys = Math.max(
        0,
        mHarm * this.keysBand[k] * (mSide * (0.95 - 0.45 * panAsym) + 0.18 * mSide)
      );

      const wSum = wDrum + wBass + wVox + wGtr + wKeys + 1e-9;

      // Partition-of-unity normalized probabilities
      let pVox = Math.max(0, wVox / wSum);
      let pBass = Math.max(0, wBass / wSum);
      let pDrum = Math.max(0, wDrum / wSum);
      let pGtr = Math.max(0, wGtr / wSum);
      let pKeys = Math.max(0, wKeys / wSum);

      // Sharpen contrast when isolating 1-2 stems
      if (sharp > 1.05) {
        pVox = Math.pow(pVox, sharp);
        pBass = Math.pow(pBass, sharp);
        pDrum = Math.pow(pDrum, sharp);
        pGtr = Math.pow(pGtr, sharp);
        pKeys = Math.pow(pKeys, sharp);
        const sNorm = pVox + pBass + pDrum + pGtr + pKeys + 1e-9;
        pVox /= sNorm;
        pBass /= sNorm;
        pDrum /= sNorm;
        pGtr /= sNorm;
        pKeys /= sNorm;
      }

      // Compute effective bin gain
      let binGain = pVox * gVox + pBass * gBass + pDrum * gDrum + pGtr * gGtr + pKeys * gKeys;

      // Extra vocal-band center notch suppression when Vocals is muted
      if (voxMuted && pVox > 0.32) {
        const suppress = Math.max(0, 1.0 - Math.pow(pVox, 1.4));
        binGain *= suppress;
      }

      if (!Number.isFinite(binGain)) binGain = 0;
      const prevSm = Number.isFinite(this.smoothMaskL[k]) ? this.smoothMaskL[k] : binGain;
      const sm = prevSm + (binGain - prevSm) * 0.58;
      this.smoothMaskL[k] = Number.isFinite(sm) ? sm : 0;

      if (voxSolo) {
        // In Acapella Solo, collapse vocal bin to clean coherent center (L+R)/2 to strip side bleed
        const midR = 0.5 * (lr + rr) * this.smoothMaskL[k];
        const midI = 0.5 * (li + ri) * this.smoothMaskL[k];
        reL[k] = midR;
        imL[k] = midI;
        reR[k] = midR;
        imR[k] = midI;
      } else if (voxMuted && this.voxBand[k] > 0.25 && coherence > 0.72) {
        // In Instrumental mode, softly subtract residual center component only where vocal affinity is high
        const kill = Math.min(0.92, pVox * coherence);
        const midR = 0.5 * (lr + rr);
        const midI = 0.5 * (li + ri);
        const sideLr = lr - midR;
        const sideLi = li - midI;
        const sideRr = rr - midR;
        const sideRi = ri - midI;
        const scale = Math.max(this.smoothMaskL[k], 0.75 * mSide);
        reL[k] = (sideLr + midR * (1 - kill)) * scale;
        imL[k] = (sideLi + midI * (1 - kill)) * scale;
        reR[k] = (sideRr + midR * (1 - kill)) * scale;
        imR[k] = (sideRi + midI * (1 - kill)) * scale;
      } else {
        reL[k] = lr * this.smoothMaskL[k];
        imL[k] = li * this.smoothMaskL[k];
        reR[k] = rr * this.smoothMaskL[k];
        imR[k] = ri * this.smoothMaskL[k];
      }
    }

    // Hermitian symmetry for real inverse FFT
    for (let k = 1; k < numBins - 1; k++) {
      const mk = N - k;
      reL[mk] = reL[k];
      imL[mk] = -imL[k];
      reR[mk] = reR[k];
      imR[mk] = -imR[k];
    }

    // 5. Inverse FFT + Hann synthesis window overlap-add
    this.fft(reL, imL, true);
    this.fft(reR, imR, true);

    const outMask = this.outL.length - 1;
    const norm = this.olaNorm;
    let wPos = this.outWritePos;
    for (let i = 0; i < N; i++) {
      const sw = win[i] * norm;
      const vL = reL[i] * sw;
      const vR = reR[i] * sw;
      if (Number.isFinite(vL)) this.outL[wPos] += vL;
      if (Number.isFinite(vR)) this.outR[wPos] += vR;
      wPos = (wPos + 1) & outMask;
    }
    this.outWritePos = (this.outWritePos + this.hopSize) & outMask;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;

    const inCh0 = input[0];
    const inCh1 = input.length > 1 ? input[1] : input[0];
    const outCh0 = output[0];
    const outCh1 = output.length > 1 ? output[1] : output[0];
    const blockLen = inCh0 ? inCh0.length : 128;

    const NMask = this.fftSize - 1;
    const outMask = this.outL.length - 1;

    for (let i = 0; i < blockLen; i++) {
      const rawL = inCh0 ? inCh0[i] : 0;
      const rawR = inCh1 ? inCh1[i] : rawL;
      const sL = Number.isFinite(rawL) ? rawL : 0;
      const sR = Number.isFinite(rawR) ? rawR : 0;

      this.inL[this.inWritePos] = sL;
      this.inR[this.inWritePos] = sR;
      this.inWritePos = (this.inWritePos + 1) & NMask;
      this.hopCounter++;

      if (this.hopCounter >= this.hopSize) {
        this.hopCounter = 0;
        this.processFrame();
      }

      const oL = this.outL[this.outReadPos];
      const oR = this.outR[this.outReadPos];
      outCh0[i] = Number.isFinite(oL) ? oL : 0;
      outCh1[i] = Number.isFinite(oR) ? oR : 0;
      this.outL[this.outReadPos] = 0;
      this.outR[this.outReadPos] = 0;
      this.outReadPos = (this.outReadPos + 1) & outMask;
    }

    return true;
  }
}

registerProcessor('showdrive-spectral-stem-processor', ShowDriveSpectralStemProcessor);
`;

const workletRegisteredContexts = new WeakSet<AudioContext>();
const workletRegisterPromises = new WeakMap<AudioContext, Promise<boolean>>();

async function ensureSpectralWorkletRegistered(ctx: AudioContext): Promise<boolean> {
  if (!ctx.audioWorklet) return false;
  if (workletRegisteredContexts.has(ctx)) return true;
  const existing = workletRegisterPromises.get(ctx);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const blob = new Blob([SPECTRAL_STEM_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      try {
        await ctx.audioWorklet.addModule(url);
        workletRegisteredContexts.add(ctx);
        return true;
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.warn('[ShowDrive Spectral Stems] AudioWorklet registration failed, using fallback matrix:', err);
      return false;
    }
  })();

  workletRegisterPromises.set(ctx, promise);
  return promise;
}

/**
 * Constructs a Real-Time 5-Stem Separation Matrix with:
 *  - True Unity Bypass (zero latency / zero coloration when all 5 stems are at 100%)
 *  - Real-Time STFT Spectral + 2D HPSS AudioWorkletProcessor (dramatically cleaner separation)
 *  - Automatic seamless fallback filter matrix while worklet initializes or if unavailable
 */
export function createWebAudioStemMatrix(ctx: AudioContext): WebAudioStemMatrix {
  const input = ctx.createGain();
  input.gain.value = 1.0;

  const output = ctx.createGain();
  output.gain.value = 1.0;

  // 1. Clean Unity Dry Bypass Path (active when Full Mix is selected)
  const dryBypassGain = ctx.createGain();
  dryBypassGain.gain.value = 1.0;
  input.connect(dryBypassGain);
  dryBypassGain.connect(output);

  // 2. Spectral STFT Worklet Path (upgraded live asynchronously as soon as AudioWorklet loads)
  const spectralWetGain = ctx.createGain();
  spectralWetGain.gain.value = 0.0;
  spectralWetGain.connect(output);

  let workletNode: AudioWorkletNode | null = null;
  let workletReady = false;
  let latestStems: DeckStemsState = createDefaultDeckStems();
  let disposed = false;

  // 3. Fallback Mid/Side Matrix (used ONLY until AudioWorklet finishes initializing ~15ms)
  const fallbackWetGain = ctx.createGain();
  fallbackWetGain.gain.value = 0.0;
  fallbackWetGain.connect(output);

  const splitter = ctx.createChannelSplitter(2);
  input.connect(splitter);

  const midSum = ctx.createGain();
  midSum.gain.value = 0.5;
  splitter.connect(midSum, 0);
  splitter.connect(midSum, 1);

  const sideSum = ctx.createGain();
  sideSum.gain.value = 1.0;
  const sideL = ctx.createGain();
  sideL.gain.value = 0.6;
  const sideRInvert = ctx.createGain();
  sideRInvert.gain.value = -0.6;
  splitter.connect(sideL, 0);
  splitter.connect(sideRInvert, 1);
  sideL.connect(sideSum);
  sideRInvert.connect(sideSum);

  const createStereoReconstructor = (sourceNode: AudioNode, targetGain: GainNode) => {
    const merger = ctx.createChannelMerger(2);
    const pos = ctx.createGain();
    pos.gain.value = 0.85;
    const neg = ctx.createGain();
    neg.gain.value = -0.85;
    sourceNode.connect(pos);
    sourceNode.connect(neg);
    pos.connect(merger, 0, 0);
    neg.connect(merger, 0, 1);
    merger.connect(targetGain);
  };

  // Fallback buses
  const voxHp = ctx.createBiquadFilter();
  voxHp.type = 'highpass';
  voxHp.frequency.value = 260;
  const voxLp = ctx.createBiquadFilter();
  voxLp.type = 'lowpass';
  voxLp.frequency.value = 4200;
  const voxGain = ctx.createGain();
  midSum.connect(voxHp);
  voxHp.connect(voxLp);
  voxLp.connect(voxGain);
  voxGain.connect(fallbackWetGain);

  const bassLp = ctx.createBiquadFilter();
  bassLp.type = 'lowpass';
  bassLp.frequency.value = 185;
  const bassGain = ctx.createGain();
  input.connect(bassLp);
  bassLp.connect(bassGain);
  bassGain.connect(fallbackWetGain);

  const drumHatHp = ctx.createBiquadFilter();
  drumHatHp.type = 'highpass';
  drumHatHp.frequency.value = 5200;
  const drumGain = ctx.createGain();
  input.connect(drumHatHp);
  drumHatHp.connect(drumGain);
  drumGain.connect(fallbackWetGain);

  const gtrHp = ctx.createBiquadFilter();
  gtrHp.type = 'highpass';
  gtrHp.frequency.value = 320;
  const gtrLp = ctx.createBiquadFilter();
  gtrLp.type = 'lowpass';
  gtrLp.frequency.value = 3200;
  const gtrGain = ctx.createGain();
  sideSum.connect(gtrHp);
  gtrHp.connect(gtrLp);
  createStereoReconstructor(gtrLp, gtrGain);
  gtrGain.connect(fallbackWetGain);

  const keysHp = ctx.createBiquadFilter();
  keysHp.type = 'highpass';
  keysHp.frequency.value = 220;
  const keysLp = ctx.createBiquadFilter();
  keysLp.type = 'lowpass';
  keysLp.frequency.value = 6200;
  const keysGain = ctx.createGain();
  sideSum.connect(keysHp);
  keysHp.connect(keysLp);
  createStereoReconstructor(keysLp, keysGain);
  keysGain.connect(fallbackWetGain);

  const applyState = (stems: DeckStemsState) => {
    latestStems = stems;
    const now = ctx.currentTime;
    const ramp = 0.025;

    // Case 1: Unity Full Mix -> Pure dry bypass, zero DSP latency or coloration
    if (isFullMixUnity(stems)) {
      dryBypassGain.gain.setTargetAtTime(1.0, now, ramp);
      spectralWetGain.gain.setTargetAtTime(0.0, now, ramp);
      fallbackWetGain.gain.setTargetAtTime(0.0, now, ramp);
      if (workletReady && workletNode) {
        workletNode.port.postMessage({
          type: 'gains',
          vocals: 1,
          bass: 1,
          drums: 1,
          guitars: 1,
          keyboards: 1,
          sharpness: 1.0,
        });
      }
      return;
    }

    const gains = getEffectiveStemGains(stems);
    const activeCount = (Object.values(gains) as number[]).filter((g) => g > 0.02).length;
    const isolationMakeup = activeCount === 1 ? 1.28 : activeCount === 2 ? 1.12 : 1.04;
    const sharpness = activeCount === 1 ? 1.55 : activeCount === 2 ? 1.25 : 1.08;

    dryBypassGain.gain.setTargetAtTime(0.0, now, ramp);

    if (workletReady && workletNode) {
      fallbackWetGain.gain.setTargetAtTime(0.0, now, ramp);
      spectralWetGain.gain.setTargetAtTime(isolationMakeup, now, ramp);
      workletNode.port.postMessage({
        type: 'gains',
        vocals: gains.vocals,
        bass: gains.bass,
        drums: gains.drums,
        guitars: gains.guitars,
        keyboards: gains.keyboards,
        sharpness,
      });
    } else {
      spectralWetGain.gain.setTargetAtTime(0.0, now, ramp);
      fallbackWetGain.gain.setTargetAtTime(isolationMakeup, now, ramp);
      voxGain.gain.setTargetAtTime(gains.vocals, now, ramp);
      bassGain.gain.setTargetAtTime(gains.bass, now, ramp);
      drumGain.gain.setTargetAtTime(gains.drums, now, ramp);
      gtrGain.gain.setTargetAtTime(gains.guitars, now, ramp);
      keysGain.gain.setTargetAtTime(gains.keyboards, now, ramp);
    }
  };

  // Register and wire the Spectral STFT + HPSS AudioWorklet in the background immediately
  ensureSpectralWorkletRegistered(ctx).then((ok) => {
    if (!ok || disposed) return;
    try {
      const node = new AudioWorkletNode(ctx, 'showdrive-spectral-stem-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
      });
      input.connect(node);
      node.connect(spectralWetGain);
      workletNode = node;
      workletReady = true;
      // Immediately re-apply current stems state through the upgraded STFT worklet
      applyState(latestStems);
    } catch (err) {
      console.warn('[ShowDrive Spectral Stems] Could not instantiate AudioWorkletNode:', err);
    }
  });

  return {
    input,
    output,
    applyState,
    getEngineMode: () => (workletReady ? 'spectral_stft' : 'fallback_matrix'),
    dispose: () => {
      disposed = true;
      try {
        workletNode?.disconnect();
      } catch {}
      workletNode = null;
      workletReady = false;
    },
  };
}
