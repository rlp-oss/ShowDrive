/**
 * Web Audio API Sound Synthesizer for ShowDrive Live
 * High-fidelity real-time procedural sound effects (no external audio file dependencies)
 */
import {
  NormalizationPreferences,
  computeUniversalRoomScalar,
  loadNormalizationPrefs,
  subscribeToNormalizationPrefs,
} from './volumeNormalizationEngine';

import { sfx, SFX_PAD, ShowDriveSFX } from './showdriveSfx';

export { sfx, SFX_PAD, ShowDriveSFX };

class SoundEngine {
  private wheelTickCtx: AudioContext | null = null;

  public unlock() {
    sfx.unlock();
  }

  public setMuted(muted: boolean) {
    sfx.setMuted(muted);
  }

  public getMuted(): boolean {
    return sfx.getMuted();
  }

  public setVolume(vol: number) {
    sfx.setVolume(vol);
  }

  public getVolume(): number {
    return sfx.getVolume();
  }

  public playCustomAudio(audioUrl: string): HTMLAudioElement | null {
    if (sfx.getMuted() || !audioUrl || typeof Audio === 'undefined') {
      return null;
    }
    try {
      const audio = new Audio(audioUrl);
      const roomScalar = computeUniversalRoomScalar(loadNormalizationPrefs(), 'local').linear;
      audio.volume = Math.max(0, Math.min(1, sfx.getVolume() * roomScalar));
      audio.play().catch(() => {});
      return audio;
    } catch {
      return null;
    }
  }

  /**
   * Intentional Live SFX playback (Soundboard Pads, Game Show Drops, MIDI / StreamDeck Pads, Room Broadcasts).
   * Synthesized in real time via ShowDriveSFX with a master PA dynamics compressor/limiter.
   */
  public playSfx(name: string, customAudioUrl?: string) {
    if (sfx.getMuted()) return;
    if (customAudioUrl) {
      this.playCustomAudio(customAudioUrl);
      return;
    }
    sfx.playByName(name);
  }

  /**
   * Legacy UI click confirmation hook — kept silent by design so routine menu clicks
   * never bleed accidental beeps over venue PA speakers. Use playSfx() for real SFX drops.
   */
  public play(_name: string, _customAudioUrl?: string) {
    return;
  }

  // Realistic Wheel Peg Flapper Mechanical Click
  public playWheelTick(ctx?: AudioContext) {
    if (sfx.getMuted() || typeof window === 'undefined') return;

    let audioCtx = ctx || this.wheelTickCtx;
    if (!audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.wheelTickCtx = new AudioCtx();
      audioCtx = this.wheelTickCtx;
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      // Sharp mechanical pitch snap
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1100 + Math.random() * 200, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.025);

      gain.gain.setValueAtTime(0.25 * sfx.getVolume(), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.035);
    } catch {}
  }
}

export const soundEngine = new SoundEngine();

// =========================================================================
// AUTOPILOT PROCEDURAL BACKGROUND FILLER & MICROPHONE SIDECHAIN ENGINE
// =========================================================================

export type FillerGenre = 'lofi' | 'lounge' | 'club_energy' | 'funk_groove';

export interface MicLevelPayload {
  level: number; // 0 - 100
  isDucking: boolean;
  isMicActive: boolean;
  isTalkoverActive: boolean;
  isSimulated?: boolean;
  micOutputVolume?: number;
  isMicOutputMuted?: boolean;
}

class AutopilotAudioEngine {
  private ctx: AudioContext | null = null;
  private fillerMasterGain: GainNode | null = null;
  private fillerLimiter: DynamicsCompressorNode | null = null;
  private duckingGain: GainNode | null = null;
  private normPrefs: NormalizationPreferences = loadNormalizationPrefs();

  // Background audio state
  private isFillerPlaying: boolean = false;
  private currentGenre: FillerGenre = 'lounge';
  private loopTimer: NodeJS.Timeout | null = null;
  private loopStep: number = 0;
  private fillerVolume: number = 0.55;

  // Sidechain microphone state
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micOutputGain: GainNode | null = null;
  private isMicOutputMuted: boolean = false;
  private micOutputVolume: number = 0.8;
  private isSimulatedMic: boolean = false;
  private isMicActive: boolean = false;
  private isManualTalkover: boolean = false;
  private isDuckingActive: boolean = false;
  private duckingDepthPercent: number = 80; // Ducks background music down by 80% (to 0.20)
  private micThreshold: number = 14; // Sensitivity threshold (0-100)
  private holdReleaseTimer: NodeJS.Timeout | null = null;
  private micMonitorInterval: NodeJS.Timeout | null = null;

  // Subscribers
  private listeners: Set<(payload: MicLevelPayload) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      subscribeToNormalizationPrefs((prefs) => {
        this.normPrefs = prefs;
        this.applyUniversalGainStaging();
      });
    }
  }

  private getEffectiveFillerGain(): number {
    const scalar = computeUniversalRoomScalar(this.normPrefs, 'ambient_filler').linear;
    return Math.max(0, Math.min(1.25, this.fillerVolume * scalar));
  }

  private applyUniversalGainStaging() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.fillerMasterGain) {
      this.fillerMasterGain.gain.setTargetAtTime(this.getEffectiveFillerGain(), now, 0.05);
    }
    if (this.fillerLimiter) {
      const limitActive = this.normPrefs.enabled && this.normPrefs.limiterEnabled;
      this.fillerLimiter.threshold.setValueAtTime(limitActive ? -2.0 : 0, now);
      this.fillerLimiter.ratio.setValueAtTime(limitActive ? 12 : 1, now);
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // Setup audio graph:
        // Background Filler -> duckingGain -> fillerLimiter -> fillerMasterGain -> destination
        this.duckingGain = this.ctx.createGain();
        this.duckingGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

        this.fillerLimiter = this.ctx.createDynamicsCompressor();
        this.fillerLimiter.threshold.setValueAtTime(
          this.normPrefs.enabled && this.normPrefs.limiterEnabled ? -2.0 : 0,
          this.ctx.currentTime
        );
        this.fillerLimiter.knee.setValueAtTime(4, this.ctx.currentTime);
        this.fillerLimiter.ratio.setValueAtTime(
          this.normPrefs.enabled && this.normPrefs.limiterEnabled ? 12 : 1,
          this.ctx.currentTime
        );
        this.fillerLimiter.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.fillerLimiter.release.setValueAtTime(0.15, this.ctx.currentTime);

        this.fillerMasterGain = this.ctx.createGain();
        this.fillerMasterGain.gain.setValueAtTime(this.getEffectiveFillerGain(), this.ctx.currentTime);

        this.duckingGain.connect(this.fillerLimiter);
        this.fillerLimiter.connect(this.fillerMasterGain);
        this.fillerMasterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public subscribe(cb: (payload: MicLevelPayload) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify(level: number, isDucking: boolean) {
    const payload: MicLevelPayload = {
      level,
      isDucking,
      isMicActive: this.isMicActive,
      isTalkoverActive: this.isManualTalkover,
      isSimulated: this.isSimulatedMic,
      micOutputVolume: this.micOutputVolume,
      isMicOutputMuted: this.isMicOutputMuted,
    };
    this.listeners.forEach((fn) => fn(payload));
  }

  // --- BACKGROUND MUSIC ENGINE ---
  public startBackgroundFiller(genre: FillerGenre = 'lounge') {
    this.currentGenre = genre;
    this.isFillerPlaying = true;
    const ctx = this.getContext();
    if (!ctx) return;

    if (this.loopTimer) clearInterval(this.loopTimer);
    this.loopStep = 0;

    // Trigger immediate beat step then set interval (120 BPM = 500ms per beat / 250ms per eighth)
    this.stepMusicLoop();
    this.loopTimer = setInterval(() => {
      if (this.isFillerPlaying) {
        this.stepMusicLoop();
      }
    }, 280);
  }

  public stopBackgroundFiller() {
    this.isFillerPlaying = false;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  // Smoothly fades out auto-play background filler over selectable duration (1s - 8s)
  public fadeOut(durationSec: number = 4): Promise<void> {
    const ctx = this.getContext();
    const duration = Math.max(1, Math.min(8, durationSec));

    if (!ctx || !this.fillerMasterGain || !this.isFillerPlaying) {
      this.stopBackgroundFiller();
      return Promise.resolve();
    }

    const now = ctx.currentTime;

    this.fillerMasterGain.gain.cancelScheduledValues(now);
    this.fillerMasterGain.gain.setValueAtTime(this.fillerMasterGain.gain.value, now);
    this.fillerMasterGain.gain.linearRampToValueAtTime(0.0001, now + duration);

    return new Promise((resolve) => {
      setTimeout(() => {
        this.stopBackgroundFiller();
        if (this.fillerMasterGain && this.ctx) {
          this.fillerMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.fillerMasterGain.gain.setValueAtTime(this.getEffectiveFillerGain(), this.ctx.currentTime);
        }
        resolve();
      }, duration * 1000);
    });
  }

  public toggleBackgroundFiller(genre?: FillerGenre): boolean {
    if (this.isFillerPlaying) {
      this.stopBackgroundFiller();
      return false;
    } else {
      this.startBackgroundFiller(genre || this.currentGenre);
      return true;
    }
  }

  public setGenre(genre: FillerGenre) {
    this.currentGenre = genre;
    if (this.isFillerPlaying) {
      this.startBackgroundFiller(genre);
    }
  }

  public getGenre(): FillerGenre {
    return this.currentGenre;
  }

  public isPlaying(): boolean {
    return this.isFillerPlaying;
  }

  public setFillerVolume(vol: number) {
    this.fillerVolume = Math.max(0, Math.min(1, vol));
    if (this.fillerMasterGain && this.ctx) {
      this.fillerMasterGain.gain.setTargetAtTime(this.getEffectiveFillerGain(), this.ctx.currentTime, 0.05);
    }
  }

  public setDuckingDepth(percent: number) {
    this.duckingDepthPercent = Math.max(10, Math.min(95, percent));
  }

  public setMicThreshold(thresh: number) {
    this.micThreshold = Math.max(2, Math.min(80, thresh));
  }

  // Synthesizes procedural background music stems according to genre
  private stepMusicLoop() {
    const ctx = this.getContext();
    if (!ctx || !this.duckingGain) return;
    const now = ctx.currentTime;
    const step = this.loopStep % 16;
    this.loopStep++;

    try {
      if (this.currentGenre === 'lofi') {
        // Lofi Chill: soft electric piano 7ths + subtle sub kick on 0, 8, snare on 4, 12
        if (step === 0 || step === 8) {
          this.synthesizeSoftKick(ctx, now);
        }
        if (step === 4 || step === 12) {
          this.synthesizeSoftSnare(ctx, now);
        }
        if (step % 2 === 0) {
          this.synthesizeHiHat(ctx, now, 0.04);
        }
        // Lush Rhodes Chords every 4 steps
        if (step === 0) {
          this.playRhodesChord(ctx, now, [261.63, 329.63, 392.0, 493.88]); // Cmaj7
        } else if (step === 8) {
          this.playRhodesChord(ctx, now, [220.0, 261.63, 329.63, 392.0]); // Am7
        }
      } else if (this.currentGenre === 'club_energy') {
        // Four on the floor kick every 4 steps (0, 4, 8, 12)
        if (step % 4 === 0) {
          this.synthesizePunchyKick(ctx, now);
        }
        if (step % 4 === 2) {
          this.synthesizeHiHat(ctx, now, 0.12); // Open off-beat hat
        }
        if (step === 4 || step === 12) {
          this.synthesizeClap(ctx, now);
        }
        // Driving Bass synth
        const bassFreqs = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
        this.synthesizeClubBass(ctx, now, bassFreqs[step % bassFreqs.length]);
      } else if (this.currentGenre === 'funk_groove') {
        // Funky syncopated groove
        if (step === 0 || step === 6 || step === 10) {
          this.synthesizePunchyKick(ctx, now);
        }
        if (step === 4 || step === 12) {
          this.synthesizeClap(ctx, now);
        }
        this.synthesizeHiHat(ctx, now, step % 2 === 1 ? 0.09 : 0.04);
        const funkNotes = [146.83, 146.83, 174.61, 196.0, 220.0, 174.61, 196.0, 146.83];
        this.synthesizeSlapBass(ctx, now, funkNotes[step % funkNotes.length]);
      } else {
        // Lounge Vibes (Default): Ambient jazzy house
        if (step === 0 || step === 7 || step === 10) {
          this.synthesizeSoftKick(ctx, now);
        }
        if (step % 2 === 0) {
          this.synthesizeHiHat(ctx, now, 0.05);
        }
        if (step === 4 || step === 12) {
          this.synthesizeSoftSnare(ctx, now);
        }
        if (step === 0) {
          this.playRhodesChord(ctx, now, [349.23, 440.0, 523.25, 659.25]); // Fmaj7
        } else if (step === 8) {
          this.playRhodesChord(ctx, now, [293.66, 349.23, 440.0, 523.25]); // Dm7
        }
      }
    } catch {
      // Ignore background audio glitch
    }
  }

  // --- Web Audio Procedural Instrument Nodes ---
  private synthesizeSoftKick(ctx: AudioContext, time: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.16);

    gain.gain.setValueAtTime(0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  private synthesizePunchyKick(ctx: AudioContext, time: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.12);

    gain.gain.setValueAtTime(0.48, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private synthesizeSoftSnare(ctx: AudioContext, time: number) {
    const noise = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1000, time);

    noise.type = 'triangle';
    noise.frequency.setValueAtTime(180, time);
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.duckingGain!);
    noise.start(time);
    noise.stop(time + 0.15);
  }

  private synthesizeClap(ctx: AudioContext, time: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(400, time);
    osc.frequency.exponentialRampToValueAtTime(120, time + 0.1);

    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    osc.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  private synthesizeHiHat(ctx: AudioContext, time: number, vol = 0.08) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7500, time);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(8000, time);

    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  private playRhodesChord(ctx: AudioContext, time: number, freqs: number[]) {
    freqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, time);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);

      gain.gain.setValueAtTime(0.06, time);
      gain.gain.linearRampToValueAtTime(0.09, time + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.7);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.duckingGain!);

      osc.start(time);
      osc.stop(time + 0.75);
    });
  }

  private synthesizeClubBass(ctx: AudioContext, time: number, freq: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, time);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private synthesizeSlapBass(ctx: AudioContext, time: number, freq: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.9, time + 0.12);

    gain.gain.setValueAtTime(0.24, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(gain);
    gain.connect(this.duckingGain!);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  // --- LIVE MICROPHONE & SIDECHAIN DUCKING ENGINE ---
  public async startMicrophoneSidechain(): Promise<boolean> {
    const ctx = this.getContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      if (typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        this.micSource = ctx.createMediaStreamSource(this.micStream);
        this.micAnalyser = ctx.createAnalyser();
        this.micAnalyser.fftSize = 256;
        this.micAnalyser.smoothingTimeConstant = 0.4;

        this.micSource.connect(this.micAnalyser);

        // PA Output Pass-through Gain Node
        this.micOutputGain = ctx.createGain();
        this.micOutputGain.gain.setValueAtTime(this.isMicOutputMuted ? 0 : this.micOutputVolume, ctx.currentTime);
        this.micSource.connect(this.micOutputGain);
        this.micOutputGain.connect(ctx.destination);

        this.isMicActive = true;
        this.isSimulatedMic = false;
        this.startLevelMonitoring();
        return true;
      }
    } catch (err) {
      console.warn('Hardware microphone permission/access denied, switching to simulated mic mode:', err);
    }

    // Fallback: Enable simulated voice monitoring so DJ talkover & auto-ducking always work smoothly even inside constrained preview windows or if no physical mic is connected!
    this.isMicActive = true;
    this.isSimulatedMic = true;
    this.startSimulatedLevelMonitoring();
    return true;
  }

  private startSimulatedLevelMonitoring() {
    if (this.micMonitorInterval) clearInterval(this.micMonitorInterval);

    let simTick = 0;
    this.micMonitorInterval = setInterval(() => {
      if (!this.isMicActive) return;
      simTick++;
      const voiceActive = Math.sin(simTick * 0.3) > 0.1;
      const level = voiceActive ? Math.floor(Math.random() * 45 + 35) : Math.floor(Math.random() * 8);
      this.checkDuckingCondition(level);
      this.notify(level, this.isDuckingActive);
    }, 100);
  }

  public stopMicrophoneSidechain() {
    this.isMicActive = false;
    this.isSimulatedMic = false;
    if (this.micMonitorInterval) {
      clearInterval(this.micMonitorInterval);
      this.micMonitorInterval = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.micOutputGain) {
      try {
        this.micOutputGain.disconnect();
      } catch {}
      this.micOutputGain = null;
    }
    this.applyDucking(false);
    this.notify(0, false);
  }

  public toggleMicrophone(): Promise<boolean> {
    if (this.isMicActive) {
      this.stopMicrophoneSidechain();
      return Promise.resolve(false);
    } else {
      return this.startMicrophoneSidechain();
    }
  }

  public setMicOutputVolume(vol: number) {
    this.micOutputVolume = Math.max(0, Math.min(1, vol));
    if (this.micOutputGain && this.ctx) {
      const target = this.isMicOutputMuted ? 0 : this.micOutputVolume;
      this.micOutputGain.gain.setValueAtTime(target, this.ctx.currentTime);
    }
    this.notify(0, this.isDuckingActive);
  }

  public toggleMicOutputMute(): boolean {
    this.isMicOutputMuted = !this.isMicOutputMuted;
    if (this.micOutputGain && this.ctx) {
      const target = this.isMicOutputMuted ? 0 : this.micOutputVolume;
      this.micOutputGain.gain.setValueAtTime(target, this.ctx.currentTime);
    }
    this.notify(0, this.isDuckingActive);
    return this.isMicOutputMuted;
  }

  public setManualTalkover(active: boolean) {
    this.isManualTalkover = active;
    this.checkDuckingCondition(active ? 85 : 0);
  }

  public toggleManualTalkover(): boolean {
    const next = !this.isManualTalkover;
    this.setManualTalkover(next);
    return next;
  }

  public getMicState() {
    return {
      isMicActive: this.isMicActive,
      isTalkoverActive: this.isManualTalkover,
      isDucking: this.isDuckingActive,
      threshold: this.micThreshold,
      duckingDepthPercent: this.duckingDepthPercent,
    };
  }

  private startLevelMonitoring() {
    if (this.micMonitorInterval) clearInterval(this.micMonitorInterval);

    const buffer = new Uint8Array(this.micAnalyser?.frequencyBinCount || 128);

    this.micMonitorInterval = setInterval(() => {
      if (!this.micAnalyser || !this.isMicActive) {
        if (this.isManualTalkover) {
          this.notify(80, true);
        } else {
          this.notify(0, false);
        }
        return;
      }

      this.micAnalyser.getByteTimeDomainData(buffer);

      // Compute RMS volume
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) {
        const val = (buffer[i] - 128) / 128;
        sum += val * val;
      }
      const rms = Math.sqrt(sum / buffer.length);
      const level = Math.min(100, Math.round(rms * 400)); // Scaled 0 - 100

      this.checkDuckingCondition(level);
      this.notify(level, this.isDuckingActive);
    }, 50); // 20 updates per second for snappy VU meter response
  }

  private checkDuckingCondition(currentLevel: number) {
    const voiceDetected = currentLevel >= this.micThreshold;
    const shouldDuck = voiceDetected || this.isManualTalkover;

    if (shouldDuck) {
      if (this.holdReleaseTimer) {
        clearTimeout(this.holdReleaseTimer);
        this.holdReleaseTimer = null;
      }
      if (!this.isDuckingActive) {
        this.applyDucking(true);
      }
    } else if (this.isDuckingActive && !this.holdReleaseTimer) {
      // Hold for 400ms after speech stops before smoothly restoring
      this.holdReleaseTimer = setTimeout(() => {
        this.applyDucking(false);
        this.holdReleaseTimer = null;
      }, 450);
    }
  }

  // Smoothly dips or restores the background music gain
  private applyDucking(duck: boolean) {
    this.isDuckingActive = duck;
    if (!this.duckingGain || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (duck) {
      // Fast attack (25ms) down to reduced target (e.g. 0.20 when depth is 80%)
      const targetGain = Math.max(0.05, 1.0 - (this.duckingDepthPercent / 100));
      this.duckingGain.gain.cancelScheduledValues(now);
      this.duckingGain.gain.setTargetAtTime(targetGain, now, 0.025);
    } else {
      // Smooth release (450ms) back to unity gain (1.0)
      this.duckingGain.gain.cancelScheduledValues(now);
      this.duckingGain.gain.setTargetAtTime(1.0, now, 0.2);
    }
  }

  public isDucking(): boolean {
    return this.isDuckingActive;
  }
}

export const autopilotAudioEngine = new AutopilotAudioEngine();

// --- VIRTUAL HOST AUDIBLE ANNOUNCEMENTS PLAYBACK ENGINE ---
export function playVirtualHostAnnouncement(
  text: string,
  audioUrl?: string,
  options?: { onStart?: () => void; onEnd?: () => void }
) {
  autopilotAudioEngine.setManualTalkover(true);
  options?.onStart?.();

  if (audioUrl) {
    const audio = new Audio(audioUrl);
    const roomScalar = computeUniversalRoomScalar(loadNormalizationPrefs(), 'local').linear;
    audio.volume = Math.max(0, Math.min(1, soundEngine.getVolume() * roomScalar));
    audio.onended = () => {
      autopilotAudioEngine.setManualTalkover(false);
      options?.onEnd?.();
    };
    audio.onerror = () => {
      fallbackSpeak(text, options);
    };
    audio.play().catch(() => {
      fallbackSpeak(text, options);
    });
  } else {
    fallbackSpeak(text, options);
  }
}

function fallbackSpeak(text: string, options?: { onStart?: () => void; onEnd?: () => void }) {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.pitch = 1.0;
      utterance.onend = () => {
        autopilotAudioEngine.setManualTalkover(false);
        options?.onEnd?.();
      };
      utterance.onerror = () => {
        autopilotAudioEngine.setManualTalkover(false);
        options?.onEnd?.();
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      setTimeout(() => {
        autopilotAudioEngine.setManualTalkover(false);
        options?.onEnd?.();
      }, 3000);
    }
  } else {
    setTimeout(() => {
      autopilotAudioEngine.setManualTalkover(false);
      options?.onEnd?.();
    }, 3000);
  }
}

