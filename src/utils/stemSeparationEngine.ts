/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Real-time Web Audio 5-Stem Separation & Isolation Matrix for Live DJ Remixes.
 *
 * Splits a stereo AudioNode input into 5 controllable parallel stem buses:
 *  - vocals:    Center-channel (Mid = L+R) vocal formant band (260 Hz – 4.2 kHz)
 *  - bass:      Cascaded 24 dB/oct Linkwitz-Riley low-pass sub & bass guitar (<= 185 Hz)
 *  - drums:     Parallel kick punch (95 Hz) + snare/hi-hat transient sparkle (>= 5.2 kHz)
 *  - guitars:   Stereo Side (L-R) + wide upper-mid harmonic bite (320 Hz – 3.2 kHz)
 *  - keyboards: Stereo Side + harmonic piano/synth chord bed (220 Hz – 6.2 kHz)
 *
 * When all 5 stems are active at 100% (Full Mix), the matrix smoothly switches into
 * true unity bypass (dry = 1, wet = 0) so un-remixed playback has zero phase coloration.
 * When only Vocals is muted (Instrumental / Karaoke preset), a dedicated Mid-Vocal
 * cancellation path preserves full stereo bass, drums, guitars, and keys cleanly.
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
    freqRange: 'Mid 260Hz–4.2kHz',
    accentActive: 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200',
    accentSolo: 'bg-cyan-500 border-cyan-300 text-neutral-950 font-black',
    sliderAccent: 'accent-cyan-400',
  },
  {
    id: 'bass',
    label: 'Bass',
    shortLabel: 'BASS',
    freqRange: 'Sub <= 185Hz',
    accentActive: 'bg-violet-500/15 border-violet-500/45 text-violet-200',
    accentSolo: 'bg-violet-500 border-violet-300 text-white font-black',
    sliderAccent: 'accent-violet-400',
  },
  {
    id: 'drums',
    label: 'Drums',
    shortLabel: 'DRUM',
    freqRange: 'Kick + Hats',
    accentActive: 'bg-amber-500/15 border-amber-500/45 text-amber-200',
    accentSolo: 'bg-amber-400 border-amber-200 text-neutral-950 font-black',
    sliderAccent: 'accent-amber-400',
  },
  {
    id: 'guitars',
    label: 'Guitars',
    shortLabel: 'GTR',
    freqRange: 'Side 320Hz–3.2kHz',
    accentActive: 'bg-rose-500/15 border-rose-500/45 text-rose-200',
    accentSolo: 'bg-rose-500 border-rose-300 text-white font-black',
    sliderAccent: 'accent-rose-400',
  },
  {
    id: 'keyboards',
    label: 'Keyboards',
    shortLabel: 'KEYS',
    freqRange: 'Wide 220Hz–6.2kHz',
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
}

/**
 * Constructs a zero-latency Web Audio 5-Stem Separation Matrix with unity bypass
 * and Mid/Side stereo phase decomposition.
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

  // 2. Wet Matrix Bus Sum
  const wetSumGain = ctx.createGain();
  wetSumGain.gain.value = 0.0;
  wetSumGain.connect(output);

  // 3. Stereo Mid / Side Decoder (L, R -> Mid = 0.5(L+R), Side = 0.5(L-R))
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

  // Stereo widener helper: reconstructs wide stereo (L = +Side, R = -Side) from a mono Side bus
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

  // --- STEM 1: VOCALS (Center / Mid Formant Isolation: 260 Hz – 4.2 kHz) ---
  const voxHp1 = ctx.createBiquadFilter();
  voxHp1.type = 'highpass';
  voxHp1.frequency.value = 260;
  voxHp1.Q.value = 0.707;

  const voxHp2 = ctx.createBiquadFilter();
  voxHp2.type = 'highpass';
  voxHp2.frequency.value = 280;
  voxHp2.Q.value = 0.707;

  const voxLp1 = ctx.createBiquadFilter();
  voxLp1.type = 'lowpass';
  voxLp1.frequency.value = 4200;
  voxLp1.Q.value = 0.707;

  const voxPresence = ctx.createBiquadFilter();
  voxPresence.type = 'peaking';
  voxPresence.frequency.value = 2350;
  voxPresence.Q.value = 1.05;
  voxPresence.gain.value = 3.0;

  const voxGain = ctx.createGain();
  voxGain.gain.value = 1.0;

  midSum.connect(voxHp1);
  voxHp1.connect(voxHp2);
  voxHp2.connect(voxLp1);
  voxLp1.connect(voxPresence);
  voxPresence.connect(voxGain);
  voxGain.connect(wetSumGain);

  // --- STEM 2: BASS (Cascaded 24 dB/oct Sub & Bass Guitar <= 185 Hz) ---
  const bassLp1 = ctx.createBiquadFilter();
  bassLp1.type = 'lowpass';
  bassLp1.frequency.value = 185;
  bassLp1.Q.value = 0.707;

  const bassLp2 = ctx.createBiquadFilter();
  bassLp2.type = 'lowpass';
  bassLp2.frequency.value = 185;
  bassLp2.Q.value = 0.707;

  const bassWarmth = ctx.createBiquadFilter();
  bassWarmth.type = 'lowshelf';
  bassWarmth.frequency.value = 85;
  bassWarmth.gain.value = 2.0;

  const bassGain = ctx.createGain();
  bassGain.gain.value = 1.0;

  input.connect(bassLp1);
  bassLp1.connect(bassLp2);
  bassLp2.connect(bassWarmth);
  bassWarmth.connect(bassGain);
  bassGain.connect(wetSumGain);

  // --- STEM 3: DRUMS (Kick Punch + Snare/Hi-Hat Transient Sparkle) ---
  const drumKickBp = ctx.createBiquadFilter();
  drumKickBp.type = 'bandpass';
  drumKickBp.frequency.value = 95;
  drumKickBp.Q.value = 1.25;

  const drumSnareBp = ctx.createBiquadFilter();
  drumSnareBp.type = 'bandpass';
  drumSnareBp.frequency.value = 220;
  drumSnareBp.Q.value = 1.8;

  const drumHatHp1 = ctx.createBiquadFilter();
  drumHatHp1.type = 'highpass';
  drumHatHp1.frequency.value = 5200;
  drumHatHp1.Q.value = 0.707;

  const drumHatHp2 = ctx.createBiquadFilter();
  drumHatHp2.type = 'highpass';
  drumHatHp2.frequency.value = 5500;
  drumHatHp2.Q.value = 0.707;

  const drumPunchComp = ctx.createDynamicsCompressor();
  drumPunchComp.threshold.value = -16;
  drumPunchComp.knee.value = 6;
  drumPunchComp.ratio.value = 4;
  drumPunchComp.attack.value = 0.018; // Let initial drum stick/kick transient punch through
  drumPunchComp.release.value = 0.085;

  const drumGain = ctx.createGain();
  drumGain.gain.value = 1.0;

  const drumKickLevel = ctx.createGain();
  drumKickLevel.gain.value = 1.25;
  const drumSnareLevel = ctx.createGain();
  drumSnareLevel.gain.value = 0.65;
  const drumHatLevel = ctx.createGain();
  drumHatLevel.gain.value = 1.35;

  midSum.connect(drumKickBp);
  drumKickBp.connect(drumKickLevel);
  drumKickLevel.connect(drumPunchComp);

  midSum.connect(drumSnareBp);
  drumSnareBp.connect(drumSnareLevel);
  drumSnareLevel.connect(drumPunchComp);

  input.connect(drumHatHp1);
  drumHatHp1.connect(drumHatHp2);
  drumHatHp2.connect(drumHatLevel);
  drumHatLevel.connect(drumPunchComp);

  drumPunchComp.connect(drumGain);
  drumGain.connect(wetSumGain);

  // --- STEM 4: GUITARS (Wide Stereo Side + Upper-Mid Riff Crunch: 320 Hz – 3.2 kHz) ---
  const gtrHp = ctx.createBiquadFilter();
  gtrHp.type = 'highpass';
  gtrHp.frequency.value = 320;
  gtrHp.Q.value = 0.85;

  const gtrLp = ctx.createBiquadFilter();
  gtrLp.type = 'lowpass';
  gtrLp.frequency.value = 3200;
  gtrLp.Q.value = 0.85;

  const gtrBite = ctx.createBiquadFilter();
  gtrBite.type = 'peaking';
  gtrBite.frequency.value = 1250;
  gtrBite.Q.value = 1.1;
  gtrBite.gain.value = 2.5;

  const gtrGain = ctx.createGain();
  gtrGain.gain.value = 1.0;

  sideSum.connect(gtrHp);
  gtrHp.connect(gtrLp);
  gtrLp.connect(gtrBite);
  createStereoReconstructor(gtrBite, gtrGain);
  gtrGain.connect(wetSumGain);

  // --- STEM 5: KEYBOARDS (Harmonic Piano/Synth Stereo Bed: 220 Hz – 6.2 kHz) ---
  const keysHp = ctx.createBiquadFilter();
  keysHp.type = 'highpass';
  keysHp.frequency.value = 220;
  keysHp.Q.value = 0.707;

  const keysLp = ctx.createBiquadFilter();
  keysLp.type = 'lowpass';
  keysLp.frequency.value = 6200;
  keysLp.Q.value = 0.707;

  const keysWarm = ctx.createBiquadFilter();
  keysWarm.type = 'peaking';
  keysWarm.frequency.value = 520;
  keysWarm.Q.value = 0.9;
  keysWarm.gain.value = 2.0;

  const keysAir = ctx.createBiquadFilter();
  keysAir.type = 'peaking';
  keysAir.frequency.value = 3800;
  keysAir.Q.value = 1.0;
  keysAir.gain.value = 2.2;

  const keysGain = ctx.createGain();
  keysGain.gain.value = 1.0;

  sideSum.connect(keysHp);
  keysHp.connect(keysLp);
  keysLp.connect(keysWarm);
  keysWarm.connect(keysAir);
  createStereoReconstructor(keysAir, keysGain);
  keysGain.connect(wetSumGain);

  // --- DEDICATED CLEAN INSTRUMENTAL PATH (Vocal-Kill Mode when only Vocals is muted) ---
  // Combines full stereo low-end (<= 240 Hz) + stereo Side (all panned instruments, zero center vocal) + air (>= 5 kHz)
  const instGain = ctx.createGain();
  instGain.gain.value = 0.0;

  const instLowPass = ctx.createBiquadFilter();
  instLowPass.type = 'lowpass';
  instLowPass.frequency.value = 240;
  instLowPass.Q.value = 0.707;
  input.connect(instLowPass);
  instLowPass.connect(instGain);

  const instSideHp = ctx.createBiquadFilter();
  instSideHp.type = 'highpass';
  instSideHp.frequency.value = 210;
  sideSum.connect(instSideHp);
  createStereoReconstructor(instSideHp, instGain);

  const instAirHp = ctx.createBiquadFilter();
  instAirHp.type = 'highpass';
  instAirHp.frequency.value = 5000;
  input.connect(instAirHp);
  instAirHp.connect(instGain);

  instGain.connect(output);

  const applyState = (stems: DeckStemsState) => {
    const now = ctx.currentTime;
    const ramp = 0.025;

    // Case 1: Unity Full Mix -> Pure bypass, zero DSP coloration
    if (isFullMixUnity(stems)) {
      dryBypassGain.gain.setTargetAtTime(1.0, now, ramp);
      wetSumGain.gain.setTargetAtTime(0.0, now, ramp);
      instGain.gain.setTargetAtTime(0.0, now, ramp);
      return;
    }

    const gains = getEffectiveStemGains(stems);

    // Case 2: Pure Instrumental / Vocal-Kill mode (Vocals muted, all 4 other stems active around unity)
    const isPureInstrumental =
      gains.vocals <= 0.02 &&
      gains.bass >= 0.85 &&
      gains.drums >= 0.85 &&
      gains.guitars >= 0.85 &&
      gains.keyboards >= 0.85;

    if (isPureInstrumental) {
      dryBypassGain.gain.setTargetAtTime(0.0, now, ramp);
      wetSumGain.gain.setTargetAtTime(0.0, now, ramp);
      const avgLevel = (gains.bass + gains.drums + gains.guitars + gains.keyboards) / 4;
      instGain.gain.setTargetAtTime(Math.min(1.25, avgLevel * 1.05), now, ramp);
      return;
    }

    // Case 3: Custom 5-Stem Matrix Isolation / Remix Blend
    dryBypassGain.gain.setTargetAtTime(0.0, now, ramp);
    instGain.gain.setTargetAtTime(0.0, now, ramp);

    // Gentle makeup boost when only 1-2 stems are isolated so live remixes stay punchy in the room
    const activeCount = (Object.values(gains) as number[]).filter((g) => g > 0.02).length;
    const isolationMakeup = activeCount === 1 ? 1.25 : activeCount === 2 ? 1.12 : 1.0;

    wetSumGain.gain.setTargetAtTime(isolationMakeup, now, ramp);
    voxGain.gain.setTargetAtTime(gains.vocals, now, ramp);
    bassGain.gain.setTargetAtTime(gains.bass, now, ramp);
    drumGain.gain.setTargetAtTime(gains.drums, now, ramp);
    gtrGain.gain.setTargetAtTime(gains.guitars, now, ramp);
    keysGain.gain.setTargetAtTime(gains.keyboards, now, ramp);
  };

  return {
    input,
    output,
    applyState,
  };
}
