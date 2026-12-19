// showdriveSfx.ts — Zero-dependency SFX synthesizer for ShowDrive

import type { SoundEffectTrigger } from '../../types';

export type ShowDriveSfxId =
  | 'winner-fanfare'
  | 'crowd-applause'
  | 'drumroll-suspense'
  | 'correct-ding'
  | 'wrong-buzzer'
  | 'hype-airhorn'
  | 'countdown-clock'
  | 'record-scratch';

export interface SfxPadDefinition {
  id: ShowDriveSfxId;
  soundKey: SoundEffectTrigger['name'];
  emoji: string;
  label: string;
  play: () => void;
}

export class ShowDriveSFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted: boolean = false;
  private volume: number = 0.85;
  private lastPlayedAt: Map<string, number> = new Map();

  private _init(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      // Master limiter/compressor for safe live PA playback
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.2;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(compressor);
      compressor.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this._init();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public getMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private _noiseBuffer(duration: number): AudioBuffer | null {
    const ctx = this._init();
    if (!ctx) return null;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private _shouldSkipDuplicate(key: string, dedupeMs = 120): boolean {
    if (this.muted) return true;
    const now = Date.now();
    const prev = this.lastPlayedAt.get(key) || 0;
    if (now - prev < dedupeMs) {
      return true;
    }
    this.lastPlayedAt.set(key, now);
    return false;
  }

  // 🎺 Winner Fanfare
  public winnerFanfare(): void {
    if (this._shouldSkipDuplicate('winner-fanfare')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, time: 0.0, dur: 0.14 },  // C5
      { freq: 659.25, time: 0.13, dur: 0.14 }, // E5
      { freq: 783.99, time: 0.26, dur: 0.14 }, // G5
      { freq: 1046.5, time: 0.40, dur: 0.85 }, // C6 (hold)
      { freq: 783.99, time: 0.40, dur: 0.85 }, // Harmony G5
      { freq: 523.25, time: 0.40, dur: 0.85 }, // Harmony C5
    ];

    notes.forEach(({ freq, time, dur }) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now + time);
      filter.frequency.exponentialRampToValueAtTime(1100, now + time + dur);

      gain.gain.setValueAtTime(0.001, now + time);
      gain.gain.linearRampToValueAtTime(0.22, now + time + 0.02);
      gain.gain.setValueAtTime(0.2, now + time + dur * 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master!);

      osc.start(now + time);
      osc.stop(now + time + dur + 0.02);
    });
  }

  // 👏 Crowd Applause
  public crowdApplause(): void {
    if (this._shouldSkipDuplicate('crowd-applause')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const dur = 2.4;

    // Wash of crowd noise
    const washBuf = this._noiseBuffer(dur);
    if (!washBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = washBuf;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1200;
    bandpass.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.25);
    gain.gain.setValueAtTime(0.42, now + 1.4);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.master);
    src.start(now);

    // Individual clap transients layered on top
    for (let i = 0; i < 36; i++) {
      const t = now + Math.random() * 1.9;
      const clapBuf = this._noiseBuffer(0.04);
      if (!clapBuf) continue;
      const clap = ctx.createBufferSource();
      clap.buffer = clapBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900 + Math.random() * 1400;
      bp.Q.value = 1.5;

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.28 * (0.5 + Math.random() * 0.5), t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

      clap.connect(bp);
      bp.connect(cg);
      cg.connect(this.master);
      clap.start(t);
    }
  }

  // 🥁 Drumroll Suspense
  public drumrollSuspense(): void {
    if (this._shouldSkipDuplicate('drumroll-suspense')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const steps = 28;
    const totalDur = 1.8;

    for (let i = 0; i < steps; i++) {
      const progress = i / steps;
      const t = now + progress * totalDur;
      const vol = 0.08 + progress * 0.35;

      const stepBuf = this._noiseBuffer(0.06);
      if (!stepBuf) continue;
      const noise = ctx.createBufferSource();
      noise.buffer = stepBuf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 900;

      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      noise.connect(hp);
      hp.connect(g);
      g.connect(this.master);
      noise.start(t);
    }

    // Final cymbal crash
    const crashTime = now + totalDur;
    const crashBuf = this._noiseBuffer(1.1);
    if (!crashBuf) return;
    const crash = ctx.createBufferSource();
    crash.buffer = crashBuf;
    const chp = ctx.createBiquadFilter();
    chp.type = 'highpass';
    chp.frequency.value = 2600;

    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.55, crashTime);
    cg.gain.exponentialRampToValueAtTime(0.001, crashTime + 1.05);

    crash.connect(chp);
    chp.connect(cg);
    cg.connect(this.master);
    crash.start(crashTime);
  }

  // 🔔 Correct Ding
  public correctDing(): void {
    if (this._shouldSkipDuplicate('correct-ding')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;

    [
      { freq: 880, time: 0, dur: 0.35 },    // A5
      { freq: 1318.5, time: 0.1, dur: 0.6 }, // E6
    ].forEach(({ freq, time, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + time);

      gain.gain.setValueAtTime(0.001, now + time);
      gain.gain.linearRampToValueAtTime(0.4, now + time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);

      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(now + time);
      osc.stop(now + time + dur + 0.02);
    });
  }

  // 🚨 Wrong Buzzer
  public wrongBuzzer(): void {
    if (this._shouldSkipDuplicate('wrong-buzzer')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;

    [
      { start: 0.0, dur: 0.16, freq: 145 },
      { start: 0.2, dur: 0.42, freq: 128 },
    ].forEach(({ start, dur, freq }) => {
      [freq, freq * 1.04].forEach((f) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + start);
        osc.frequency.linearRampToValueAtTime(f * 0.92, now + start + dur);

        filter.type = 'lowpass';
        filter.frequency.value = 650;

        gain.gain.setValueAtTime(0.28, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master!);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    });
  }

  // 📯 Hype Airhorn
  public hypeAirhorn(): void {
    if (this._shouldSkipDuplicate('hype-airhorn')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;

    // Classic triple-blast pattern
    const blasts = [
      { start: 0.0, dur: 0.14 },
      { start: 0.18, dur: 0.14 },
      { start: 0.36, dur: 0.55 },
    ];

    blasts.forEach(({ start, dur }) => {
      [392, 396, 587].forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * 0.96, now + start);
        osc.frequency.linearRampToValueAtTime(freq, now + start + 0.03);

        filter.type = 'lowpass';
        filter.frequency.value = 2200;

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.linearRampToValueAtTime(0.24, now + start + 0.015);
        gain.gain.setValueAtTime(0.22, now + start + dur * 0.8);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.master!);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    });
  }

  // ⏱️ Countdown Clock
  public countdownClock(): void {
    if (this._shouldSkipDuplicate('countdown-clock')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;

    // 4 crisp ticks + final chime
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.5;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i % 2 === 0 ? 1400 : 1050, t);

      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.06);
    }

    // Time-up tone at 2.0s
    const endOsc = ctx.createOscillator();
    const endGain = ctx.createGain();
    endOsc.type = 'sine';
    endOsc.frequency.setValueAtTime(1760, now + 2.0);
    endGain.gain.setValueAtTime(0.35, now + 2.0);
    endGain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
    endOsc.connect(endGain);
    endGain.connect(this.master);
    endOsc.start(now + 2.0);
    endOsc.stop(now + 2.38);
  }

  // 💿 Record Scratch
  public recordScratch(): void {
    if (this._shouldSkipDuplicate('record-scratch')) return;
    const ctx = this._init();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const dur = 0.48;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(920, now + 0.09);
    osc.frequency.linearRampToValueAtTime(160, now + 0.2);
    osc.frequency.linearRampToValueAtTime(760, now + 0.3);
    osc.frequency.exponentialRampToValueAtTime(75, now + dur);

    oscGain.gain.setValueAtTime(0.35, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(oscGain);
    oscGain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // Vinyl needle friction noise
    const noiseBuf = this._noiseBuffer(dur);
    if (!noiseBuf) return;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1500, now);
    bp.Q.value = 2.0;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    noise.start(now);
  }

  // Play by ShowDrive sound key or SFX_PAD id
  public playByName(name: string): boolean {
    switch ((name || '').toLowerCase().trim()) {
      case 'fanfare':
      case 'winner-fanfare':
      case 'winner_fanfare':
        this.winnerFanfare();
        return true;
      case 'cheer':
      case 'applause':
      case 'crowd-applause':
      case 'crowd_applause':
      case 'crowd_roar':
        this.crowdApplause();
        return true;
      case 'drumroll':
      case 'drumroll-suspense':
      case 'drumroll_suspense':
        this.drumrollSuspense();
        return true;
      case 'ding':
      case 'correct-ding':
      case 'correct_ding':
        this.correctDing();
        return true;
      case 'buzzer':
      case 'wrong-buzzer':
      case 'wrong_buzzer':
        this.wrongBuzzer();
        return true;
      case 'airhorn':
      case 'hype-airhorn':
      case 'hype_airhorn':
        this.hypeAirhorn();
        return true;
      case 'clock':
      case 'tick':
      case 'countdown-clock':
      case 'countdown_clock':
        this.countdownClock();
        return true;
      case 'scratch':
      case 'vinyl_scratch':
      case 'record-scratch':
      case 'record_scratch':
        this.recordScratch();
        return true;
      default:
        return false;
    }
  }
}

export const sfx = new ShowDriveSFX();

// Ready-to-render UI manifest
export const SFX_PAD: SfxPadDefinition[] = [
  { id: 'winner-fanfare', soundKey: 'fanfare', emoji: '🎺', label: 'Winner Fanfare', play: () => sfx.winnerFanfare() },
  { id: 'crowd-applause', soundKey: 'cheer', emoji: '👏', label: 'Crowd Applause', play: () => sfx.crowdApplause() },
  { id: 'drumroll-suspense', soundKey: 'drumroll', emoji: '🥁', label: 'Drumroll Suspense', play: () => sfx.drumrollSuspense() },
  { id: 'correct-ding', soundKey: 'ding', emoji: '🔔', label: 'Correct Ding', play: () => sfx.correctDing() },
  { id: 'wrong-buzzer', soundKey: 'buzzer', emoji: '🚨', label: 'Wrong Buzzer', play: () => sfx.wrongBuzzer() },
  { id: 'hype-airhorn', soundKey: 'airhorn', emoji: '📯', label: 'Hype Airhorn', play: () => sfx.hypeAirhorn() },
  { id: 'countdown-clock', soundKey: 'clock', emoji: '⏱️', label: 'Countdown Clock', play: () => sfx.countdownClock() },
  { id: 'record-scratch', soundKey: 'scratch', emoji: '💿', label: 'Record Scratch', play: () => sfx.recordScratch() },
];
