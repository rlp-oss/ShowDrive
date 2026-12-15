/**
 * Ambient Audio Service
 * 
 * Manages audio crossfading between karaoke track endings and ambient filler music,
 * sidechain ducking, and provides a zero-latency Web Audio preview/audition engine
 * for hosts to preview transitions privately before deploying them to the audience.
 */

import {
  CrossfadeCurve,
  TransitionPreviewConfig,
  TransitionPreviewPhase,
  TransitionPreviewStatus,
  FillerGenre,
  VolumeNormalizationStatus,
  VolumeNormalizationSettings,
} from '../types';
import { soundEngine, playVirtualHostAnnouncement } from '../utils/audio';

export type AmbientAudioEventListener = (status: TransitionPreviewStatus) => void;

class AmbientAudioService {
  private ctx: AudioContext | null = null;

  // Audio Graph Busses
  private karaokeGainNode: GainNode | null = null;
  private fillerGainNode: GainNode | null = null;
  private masterOutputGain: GainNode | null = null;
  private previewBusGain: GainNode | null = null;

  // Dedicated Auto-Volume Normalization Gain Stages
  private karaokeNormalizerGain: GainNode | null = null;
  private fillerNormalizerGain: GainNode | null = null;
  private masterDynamicsCompressor: DynamicsCompressorNode | null = null;

  // Analyser nodes for real-time visual VU & RMS metering
  private karaokeAnalyser: AnalyserNode | null = null;
  private fillerAnalyser: AnalyserNode | null = null;

  // Automatic Volume Normalization State & Calibration
  private normalizationSettings: VolumeNormalizationSettings = {
    enabled: true,
    targetLoudnessDb: -14.0, // Standard Broadcast / Streaming LUFS target
    compressorLimiter: true,
    maxBoostDb: 6.0, // Prevent over-boosting low-level silence
    maxCutDb: 12.0, // Tame aggressive, squashed loud tracks
  };

  private karaokeRmsDb = -14.0;
  private fillerRmsDb = -14.0;
  private karaokeGainOffsetDb = 0.0;
  private fillerGainOffsetDb = 0.0;
  private isLimiterActive = false;

  // State
  private isAuditionActive = false;
  private currentPhase: TransitionPreviewPhase = 'idle';
  private currentConfig: TransitionPreviewConfig | null = null;
  private auditionTimer: any = null;
  private elapsedSeconds = 0;
  private totalDurationSeconds = 0;
  private crossfadeProgress = 0; // 0 (100% karaoke) -> 1 (100% filler)
  private currentKaraokeVolume = 1;
  private currentFillerVolume = 0;
  private announcementText = '';
  private statusMessage = 'Idle';

  // Procedural audio loop handles for simulated audio during preview
  private karaokeLoopTimer: any = null;
  private fillerLoopTimer: any = null;
  private fillerStep = 0;

  // Listeners
  private listeners: Set<AmbientAudioEventListener> = new Set();

  constructor() {
    // Lazy AudioContext setup upon user gesture
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.setupAudioGraph();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupAudioGraph(): void {
    if (!this.ctx) return;

    // 1. Normalization Gain Stages (Pre-Fader Loudness Matching)
    this.karaokeNormalizerGain = this.ctx.createGain();
    this.karaokeNormalizerGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

    this.fillerNormalizerGain = this.ctx.createGain();
    this.fillerNormalizerGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

    // 2. Deck A: Karaoke Crossfader Gain & Analyser
    this.karaokeGainNode = this.ctx.createGain();
    this.karaokeGainNode.gain.setValueAtTime(1.0, this.ctx.currentTime);
    this.karaokeAnalyser = this.ctx.createAnalyser();
    this.karaokeAnalyser.fftSize = 128;

    this.karaokeNormalizerGain.connect(this.karaokeGainNode);
    this.karaokeGainNode.connect(this.karaokeAnalyser);

    // 3. Deck B: Ambient Filler Crossfader Gain & Analyser
    this.fillerGainNode = this.ctx.createGain();
    this.fillerGainNode.gain.setValueAtTime(0.0, this.ctx.currentTime);
    this.fillerAnalyser = this.ctx.createAnalyser();
    this.fillerAnalyser.fftSize = 128;

    this.fillerNormalizerGain.connect(this.fillerGainNode);
    this.fillerGainNode.connect(this.fillerAnalyser);

    // 4. Broadcast Dynamics Compressor & Brickwall Limiter
    this.masterDynamicsCompressor = this.ctx.createDynamicsCompressor();
    this.masterDynamicsCompressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
    this.masterDynamicsCompressor.knee.setValueAtTime(8, this.ctx.currentTime);
    this.masterDynamicsCompressor.ratio.setValueAtTime(4, this.ctx.currentTime);
    this.masterDynamicsCompressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
    this.masterDynamicsCompressor.release.setValueAtTime(0.12, this.ctx.currentTime);

    this.karaokeAnalyser.connect(this.masterDynamicsCompressor);
    this.fillerAnalyser.connect(this.masterDynamicsCompressor);

    // 5. Master Stage Output Bus (Audience)
    this.masterOutputGain = this.ctx.createGain();
    this.masterOutputGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    this.masterDynamicsCompressor.connect(this.masterOutputGain);
    this.masterOutputGain.connect(this.ctx.destination);

    // 6. Private Host Preview Bus (Audition)
    this.previewBusGain = this.ctx.createGain();
    this.previewBusGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    this.masterDynamicsCompressor.connect(this.previewBusGain);
    this.previewBusGain.connect(this.ctx.destination);
  }

  public subscribe(listener: AmbientAudioEventListener): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const status = this.getStatus();
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  public getStatus(): TransitionPreviewStatus {
    return {
      isActive: this.isAuditionActive,
      phase: this.currentPhase,
      elapsedSec: Math.round(this.elapsedSeconds * 10) / 10,
      totalDurationSec: this.totalDurationSeconds,
      karaokeVolume: Math.round(this.currentKaraokeVolume * 100) / 100,
      fillerVolume: Math.round(this.currentFillerVolume * 100) / 100,
      crossfadeProgress: Math.round(this.crossfadeProgress * 100) / 100,
      announcementText: this.announcementText,
      statusMessage: this.statusMessage,
      normalizationStatus: this.getNormalizationStatus(),
    };
  }

  // =========================================================================
  // AUTOMATIC VOLUME NORMALIZATION & GAIN LEVELING ENGINE
  // =========================================================================

  /**
   * Sets whether automatic volume normalization is active between karaoke and filler
   */
  public setNormalizationEnabled(enabled: boolean): void {
    this.normalizationSettings.enabled = enabled;
    if (!enabled && this.ctx) {
      const now = this.ctx.currentTime;
      if (this.karaokeNormalizerGain) {
        this.karaokeNormalizerGain.gain.setTargetAtTime(1.0, now, 0.1);
      }
      if (this.fillerNormalizerGain) {
        this.fillerNormalizerGain.gain.setTargetAtTime(1.0, now, 0.1);
      }
      this.karaokeGainOffsetDb = 0;
      this.fillerGainOffsetDb = 0;
    }
    this.notify();
  }

  /**
   * Sets the target broadcast loudness level in dBFS (defaults to -14 dB)
   */
  public setTargetLoudnessDb(targetDb: number): void {
    this.normalizationSettings.targetLoudnessDb = Math.max(-24, Math.min(-6, targetDb));
    this.notify();
  }

  /**
   * Returns real-time volume normalization metrics and gain offsets
   */
  public getNormalizationStatus(): VolumeNormalizationStatus {
    const delta = Math.abs(this.karaokeRmsDb - this.fillerRmsDb);
    return {
      enabled: this.normalizationSettings.enabled,
      targetLoudnessDb: this.normalizationSettings.targetLoudnessDb,
      karaokeRmsDb: Math.round(this.karaokeRmsDb * 10) / 10,
      fillerRmsDb: Math.round(this.fillerRmsDb * 10) / 10,
      karaokeGainOffsetDb: Math.round(this.karaokeGainOffsetDb * 10) / 10,
      fillerGainOffsetDb: Math.round(this.fillerGainOffsetDb * 10) / 10,
      isLimiting: this.isLimiterActive,
      loudnessDeltaDb: Math.round(delta * 10) / 10,
      isMatched: this.normalizationSettings.enabled ? delta <= 1.0 : false,
    };
  }

  /**
   * Measures RMS loudness of an analyser in dBFS
   */
  private measureRmsDb(analyser: AnalyserNode | null): number {
    if (!analyser) return -60;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    let sumSquares = 0;
    let count = 0;
    for (let i = 0; i < data.length; i++) {
      const normalized = data[i] / 255;
      sumSquares += normalized * normalized;
      count++;
    }
    if (count === 0) return -60;
    const rms = Math.sqrt(sumSquares / count);
    if (rms < 0.001) return -60;
    return Math.max(-60, Math.min(0, 20 * Math.log10(rms)));
  }

  /**
   * Recalculates and smoothly applies normalization gain offsets to both decks
   */
  private updateAutomaticVolumeNormalization(): void {
    if (!this.ctx || !this.normalizationSettings.enabled) return;
    const now = this.ctx.currentTime;
    const target = this.normalizationSettings.targetLoudnessDb;

    // Measure live levels if audio is active on each deck
    if (this.currentKaraokeVolume > 0.05) {
      const rawK = this.measureRmsDb(this.karaokeAnalyser);
      // EMA smoothing
      this.karaokeRmsDb = this.karaokeRmsDb * 0.85 + rawK * 0.15;
      const desiredOffset = target - this.karaokeRmsDb;
      this.karaokeGainOffsetDb = Math.max(
        -this.normalizationSettings.maxCutDb,
        Math.min(this.normalizationSettings.maxBoostDb, desiredOffset)
      );

      const mult = Math.pow(10, this.karaokeGainOffsetDb / 20);
      if (this.karaokeNormalizerGain) {
        this.karaokeNormalizerGain.gain.setTargetAtTime(mult, now, 0.12);
      }
    }

    if (this.currentFillerVolume > 0.05) {
      const rawF = this.measureRmsDb(this.fillerAnalyser);
      this.fillerRmsDb = this.fillerRmsDb * 0.85 + rawF * 0.15;
      const desiredOffset = target - this.fillerRmsDb;
      this.fillerGainOffsetDb = Math.max(
        -this.normalizationSettings.maxCutDb,
        Math.min(this.normalizationSettings.maxBoostDb, desiredOffset)
      );

      const mult = Math.pow(10, this.fillerGainOffsetDb / 20);
      if (this.fillerNormalizerGain) {
        this.fillerNormalizerGain.gain.setTargetAtTime(mult, now, 0.12);
      }
    }

    // Check limiter activity
    if (this.masterDynamicsCompressor) {
      this.isLimiterActive = (this.masterDynamicsCompressor.reduction || 0) < -1.0;
    }
  }

  // =========================================================================
  // EQUAL-POWER & CURVE CROSSFADE CALCULATIONS
  // =========================================================================

  /**
   * Calculates volume weights [karaokeVol, fillerVol] based on progress (0 to 1)
   * Equal-Power: V_A^2 + V_B^2 = 1 (preserves acoustic energy, zero dip in the middle)
   */
  public calculateCrossfadeGains(
    progress: number,
    curve: CrossfadeCurve = 'equal_power'
  ): { karaokeGain: number; fillerGain: number } {
    const p = Math.max(0, Math.min(1, progress));

    switch (curve) {
      case 'equal_power': {
        // Quarter-sine wave curve: 0 -> cos(0)=1, sin(0)=0; 1 -> cos(pi/2)=0, sin(pi/2)=1
        const rad = p * (Math.PI / 2);
        return {
          karaokeGain: Math.cos(rad),
          fillerGain: Math.sin(rad),
        };
      }
      case 'linear': {
        return {
          karaokeGain: 1 - p,
          fillerGain: p,
        };
      }
      case 'exponential': {
        return {
          karaokeGain: Math.pow(1 - p, 2),
          fillerGain: Math.pow(p, 2),
        };
      }
      case 'slow_cut': {
        // Holds outgoing song near full until 75%, then rapid crossfade
        const kGain = p < 0.75 ? 1 : (1 - p) * 4;
        const fGain = p < 0.25 ? 0 : (p - 0.25) * (1 / 0.75);
        return {
          karaokeGain: Math.max(0, Math.min(1, kGain)),
          fillerGain: Math.max(0, Math.min(1, fGain)),
        };
      }
      default:
        return { karaokeGain: 1 - p, fillerGain: p };
    }
  }

  // =========================================================================
  // HOST AUDITION & PREVIEW ENGINE
  // =========================================================================

  /**
   * Starts an interactive, real-time audition simulation of the crossfade transition
   * Hosts can listen through headphones before committing settings to the live event.
   */
  public async startTransitionPreview(config: TransitionPreviewConfig): Promise<void> {
    this.stopTransitionPreview();

    const ctx = this.getContext();
    if (!ctx) return;

    this.isAuditionActive = true;
    this.currentConfig = config;
    this.elapsedSeconds = 0;
    this.fillerStep = 0;

    // Timeline planning:
    // 0s -> 3s: Outgoing Karaoke Track Final Outro Bars (karaoke 100%, filler 0%)
    // 3s -> 3s + crossfadeDurationSec: Crossfade (equal-power ramp) + Outro Stinger
    // 3s + crossfadeDurationSec -> + intermissionDurationSec: Ambient Filler playing
    // + intermissionDurationSec: Audible Singer Announcement
    // End: Next singer cued & filler ducks
    const outroLeadInSec = 3.0;
    const crossfadeSec = Math.max(1, config.crossfadeDurationSec || 3);
    const intermissionSec = Math.max(5, config.intermissionDurationSec || 20);
    const announcementDurationSec = 5.0;

    this.totalDurationSeconds = outroLeadInSec + crossfadeSec + intermissionSec + announcementDurationSec;

    // Formulate announcement text
    const template =
      config.announcementTemplate ||
      "Give it up for {previousSinger}! Coming to the stage next is {nextSinger} singing {songTitle}!";
    this.announcementText = template
      .replace(/\{previousSinger\}/gi, config.outgoingSinger)
      .replace(/\{nextSinger\}/gi, config.nextSinger)
      .replace(/\{songTitle\}/gi, config.nextTitle);

    // Initial bus levels
    this.setDeckVolumes(1.0, 0.0);
    this.currentPhase = 'karaoke_outro';
    this.statusMessage = `Auditioning: Outgoing track "${config.outgoingTitle}" outro cadence...`;
    this.notify();

    // Start procedural audio generators
    this.startProceduralKaraokeOutro();
    this.startProceduralFillerLoop(config.fillerGenre);

    // 100ms high-resolution animation ticker
    const tickIntervalMs = 100;
    let stingerFired = false;
    let announcementSpoken = false;

    this.auditionTimer = setInterval(() => {
      this.elapsedSeconds += tickIntervalMs / 1000;
      this.updateAutomaticVolumeNormalization();

      // Phase 1: Karaoke Outro (0 to outroLeadInSec)
      if (this.elapsedSeconds < outroLeadInSec) {
        this.currentPhase = 'karaoke_outro';
        this.crossfadeProgress = 0;
        this.setDeckVolumes(1.0, 0.0);
        this.statusMessage = `[Phase 1/4] Outgoing Karaoke Outro: "${config.outgoingSinger}" finishing performance.`;
      }
      // Phase 2: Active Crossfade (outroLeadInSec to outroLeadInSec + crossfadeSec)
      else if (this.elapsedSeconds < outroLeadInSec + crossfadeSec) {
        this.currentPhase = 'crossfading';
        const crossfadeElapsed = this.elapsedSeconds - outroLeadInSec;
        this.crossfadeProgress = Math.min(1, crossfadeElapsed / crossfadeSec);

        const { karaokeGain, fillerGain } = this.calculateCrossfadeGains(
          this.crossfadeProgress,
          config.curve
        );

        this.setDeckVolumes(karaokeGain, fillerGain * 0.85);
        this.statusMessage = `[Phase 2/4] Crossfading (${config.curve.replace('_', ' ')}): Deck A ${Math.round(karaokeGain * 100)}% ➔ Deck B ${Math.round(fillerGain * 100)}%`;

        // Trigger stinger at crossfade midpoint
        if (!stingerFired && this.crossfadeProgress >= 0.3) {
          stingerFired = true;
          if (config.playOutroStinger) {
            soundEngine.playSfx(config.stingerSound || 'cheer');
          }
        }
      }
      // Phase 3: Filler Playing & Intermission Buffer
      else if (this.elapsedSeconds < outroLeadInSec + crossfadeSec + intermissionSec) {
        this.currentPhase = 'filler_playing';
        this.crossfadeProgress = 1.0;
        this.setDeckVolumes(0.0, 0.85);

        const countdownRemaining = Math.max(
          0,
          Math.ceil(outroLeadInSec + crossfadeSec + intermissionSec - this.elapsedSeconds)
        );
        this.statusMessage = `[Phase 3/4] Dead Air Prevention: Ambient filler playing. Intermission countdown: ${countdownRemaining}s`;
      }
      // Phase 4: Audible Announcement & Next Singer Call
      else if (this.elapsedSeconds < this.totalDurationSeconds) {
        this.currentPhase = 'announcing';
        this.statusMessage = `[Phase 4/4] Audible Announcement: Introducing ${config.nextSinger}!`;

        if (config.duckFillerOnCall) {
          // Duck filler to -70% during speech
          this.setDeckVolumes(0.0, 0.25);
        }

        if (!announcementSpoken) {
          announcementSpoken = true;
          playVirtualHostAnnouncement(this.announcementText, undefined, {
            onEnd: () => {
              this.statusMessage = `Audition Complete: ${config.nextSinger} cued to stage!`;
              this.currentPhase = 'singer_cued';
              this.notify();
            },
          });
        }
      }
      // Audition Complete
      else {
        this.stopTransitionPreview();
      }

      this.notify();
    }, tickIntervalMs);
  }

  /**
   * Stops the audition preview immediately and resets levels
   */
  public stopTransitionPreview(): void {
    if (this.auditionTimer) {
      clearInterval(this.auditionTimer);
      this.auditionTimer = null;
    }
    if (this.karaokeLoopTimer) {
      clearInterval(this.karaokeLoopTimer);
      this.karaokeLoopTimer = null;
    }
    if (this.fillerLoopTimer) {
      clearInterval(this.fillerLoopTimer);
      this.fillerLoopTimer = null;
    }

    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    this.isAuditionActive = false;
    this.currentPhase = 'idle';
    this.elapsedSeconds = 0;
    this.crossfadeProgress = 0;
    this.statusMessage = 'Preview stopped. Ready to audition or commit live.';
    this.setDeckVolumes(0.0, 0.0);
    this.notify();
  }

  /**
   * Applies crossfade and volume gain adjustments smoothly
   */
  private setDeckVolumes(karaokeVol: number, fillerVol: number): void {
    this.currentKaraokeVolume = karaokeVol;
    this.currentFillerVolume = fillerVol;

    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.karaokeGainNode) {
      this.karaokeGainNode.gain.cancelScheduledValues(now);
      this.karaokeGainNode.gain.setTargetAtTime(Math.max(0.0001, karaokeVol), now, 0.04);
    }
    if (this.fillerGainNode) {
      this.fillerGainNode.gain.cancelScheduledValues(now);
      this.fillerGainNode.gain.setTargetAtTime(Math.max(0.0001, fillerVol), now, 0.04);
    }
  }

  // =========================================================================
  // REAL-TIME VU METER LEVELS (0 - 100)
  // =========================================================================

  public getVuLevels(): { karaokeLevel: number; fillerLevel: number } {
    let karaokeLevel = 0;
    let fillerLevel = 0;

    if (this.karaokeAnalyser && this.currentKaraokeVolume > 0.01) {
      const data = new Uint8Array(this.karaokeAnalyser.frequencyBinCount);
      this.karaokeAnalyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const raw = (sum / data.length / 255) * 100;
      karaokeLevel = Math.min(100, Math.round(raw * this.currentKaraokeVolume * 1.8));
    }

    if (this.fillerAnalyser && this.currentFillerVolume > 0.01) {
      const data = new Uint8Array(this.fillerAnalyser.frequencyBinCount);
      this.fillerAnalyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      const raw = (sum / data.length / 255) * 100;
      fillerLevel = Math.min(100, Math.round(raw * this.currentFillerVolume * 1.8));
    }

    return { karaokeLevel, fillerLevel };
  }

  // =========================================================================
  // PROCEDURAL AUDIO SYNTHESIZERS (For Realistic In-Memory Audition)
  // =========================================================================

  private startProceduralKaraokeOutro(): void {
    const ctx = this.getContext();
    if (!ctx || !this.karaokeGainNode) return;

    let step = 0;
    this.karaokeLoopTimer = setInterval(() => {
      if (!ctx || !this.karaokeGainNode || this.currentKaraokeVolume <= 0.01) return;
      const now = ctx.currentTime;

      // Realistic cadence resolution chords (IV -> V -> I cadence)
      const chords = [
        [349.23, 440.0, 523.25], // F major (IV)
        [392.0, 493.88, 587.33], // G major (V)
        [261.63, 329.63, 392.0, 523.25], // C major (I) resolution
      ];

      const chord = chords[step % chords.length];
      step++;

      for (const freq of chord) {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);

          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

          osc.connect(gain);
          gain.connect(this.karaokeNormalizerGain || this.karaokeGainNode);

          osc.start(now);
          osc.stop(now + 0.85);
        } catch {}
      }
    }, 700);
  }

  private startProceduralFillerLoop(genre: FillerGenre = 'lounge'): void {
    const ctx = this.getContext();
    if (!ctx || !this.fillerGainNode) return;

    this.fillerLoopTimer = setInterval(() => {
      if (!ctx || !this.fillerGainNode || this.currentFillerVolume <= 0.01) return;
      const now = ctx.currentTime;
      const step = this.fillerStep % 16;
      this.fillerStep++;

      try {
        if (genre === 'lounge') {
          // Lush Rhodes Piano Chords + gentle brushed pulse
          if (step === 0) {
            this.playSynthChord(ctx, [261.63, 329.63, 392.0, 493.88], now, 1.4); // Cmaj7
          } else if (step === 8) {
            this.playSynthChord(ctx, [220.0, 261.63, 329.63, 392.0], now, 1.4); // Am7
          }
        } else if (genre === 'club_energy') {
          // Four on the floor kick + driving bass
          if (step % 4 === 0) {
            this.playSimpleKick(ctx, now);
          }
          const bass = [110, 110, 130.81, 146.83];
          this.playBassTone(ctx, bass[step % bass.length], now);
        } else {
          // Ambient Chill Chords
          if (step % 8 === 0) {
            this.playSynthChord(ctx, [196.0, 246.94, 293.66, 369.99], now, 1.6);
          }
        }
      } catch {}
    }, 280);
  }

  private playSynthChord(ctx: AudioContext, freqs: number[], time: number, duration: number): void {
    if (!this.fillerGainNode) return;
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, time);

      gain.gain.setValueAtTime(0.04, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(gain);
      gain.connect(this.fillerNormalizerGain || this.fillerGainNode);

      osc.start(time);
      osc.stop(time + duration + 0.05);
    }
  }

  private playSimpleKick(ctx: AudioContext, time: number): void {
    if (!this.fillerGainNode) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.12);

    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    osc.connect(gain);
    gain.connect(this.fillerNormalizerGain || this.fillerGainNode);

    osc.start(time);
    osc.stop(time + 0.16);
  }

  private playBassTone(ctx: AudioContext, freq: number, time: number): void {
    if (!this.fillerGainNode) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq / 2, time);

    gain.gain.setValueAtTime(0.05, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

    osc.connect(gain);
    gain.connect(this.fillerNormalizerGain || this.fillerGainNode);

    osc.start(time);
    osc.stop(time + 0.22);
  }
}

// Global Singleton Instance
export const ambientAudioService = new AmbientAudioService();
