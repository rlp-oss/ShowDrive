/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Sample-accurate 5-Stem Synchronized Playback Engine for Studio AI Stems.
 *
 * Plays all 5 neural AudioBuffers (`vocals`, `bass`, `drums`, `guitars`, `keyboards`)
 * in sample-locked sync into the deck's existing Web Audio bus (EQ -> Analyser -> Limiter -> Fader -> Crossfader).
 * Supports play, pause, instant seek/cue, live playbackRate pitch adjustment, and click-free stem gain ramping.
 */

import {
  DeckStemsState,
  STEM_LIST,
  StemId,
  getEffectiveStemGains,
} from './stemSeparationEngine';
import { SeparatedAiStemBuffers } from './aiStemSeparator';

export class AiStemDeckPlayer {
  private ctx: AudioContext;
  public readonly output: GainNode;
  private stemGains: Record<StemId, GainNode>;
  private sources: Partial<Record<StemId, AudioBufferSourceNode>> = {};

  private loadedStems: SeparatedAiStemBuffers | null = null;
  private playing = false;
  private startCtxTime = 0;
  private offsetAtStart = 0;
  private pausedOffset = 0;
  private playbackRate = 1.0;
  private onEndedCallback: (() => void) | null = null;
  private endGeneration = 0;

  constructor(ctx: AudioContext, onEnded?: () => void) {
    this.ctx = ctx;
    this.output = ctx.createGain();
    this.output.gain.value = 1.0;
    this.onEndedCallback = onEnded || null;

    this.stemGains = {} as Record<StemId, GainNode>;
    STEM_LIST.forEach((stem) => {
      const g = ctx.createGain();
      g.gain.value = 1.0;
      g.connect(this.output);
      this.stemGains[stem.id] = g;
    });
  }

  public hasStems(): boolean {
    return this.loadedStems !== null;
  }

  public getCacheKey(): string | null {
    return this.loadedStems?.cacheKey || null;
  }

  public getDuration(): number {
    return this.loadedStems?.duration || 0;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getCurrentTime(): number {
    if (!this.loadedStems) return 0;
    const dur = this.loadedStems.duration;
    if (!this.playing) {
      return Math.max(0, Math.min(dur, this.pausedOffset));
    }
    const elapsed = (this.ctx.currentTime - this.startCtxTime) * this.playbackRate;
    return Math.max(0, Math.min(dur, this.offsetAtStart + elapsed));
  }

  public loadStems(stems: SeparatedAiStemBuffers, initialStemsState: DeckStemsState, startOffsetSec = 0) {
    this.stopSourcesOnly();
    this.loadedStems = stems;
    this.pausedOffset = Math.max(0, Math.min(stems.duration, startOffsetSec));
    this.offsetAtStart = this.pausedOffset;
    this.playing = false;
    this.applyStemState(initialStemsState);
  }

  public clearStems() {
    this.stopSourcesOnly();
    this.loadedStems = null;
    this.playing = false;
    this.pausedOffset = 0;
    this.offsetAtStart = 0;
  }

  public applyStemState(stems: DeckStemsState) {
    const gains = getEffectiveStemGains(stems);
    const now = this.ctx.currentTime;
    const ramp = 0.018;
    STEM_LIST.forEach((stem) => {
      this.stemGains[stem.id].gain.setTargetAtTime(gains[stem.id], now, ramp);
    });
  }

  public setPlaybackRate(rate: number) {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    if (Math.abs(clamped - this.playbackRate) < 0.0005) return;

    if (this.playing) {
      // Anchor current track position before changing rate so getCurrentTime() stays exact
      const now = this.ctx.currentTime;
      this.offsetAtStart = this.getCurrentTime();
      this.startCtxTime = now;
      this.playbackRate = clamped;
      STEM_LIST.forEach((stem) => {
        const src = this.sources[stem.id];
        if (src) {
          src.playbackRate.setValueAtTime(clamped, now);
        }
      });
    } else {
      this.playbackRate = clamped;
    }
  }

  public play(fromOffsetSec?: number) {
    if (!this.loadedStems) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const dur = this.loadedStems.duration;
    let offset = typeof fromOffsetSec === 'number' ? fromOffsetSec : this.pausedOffset;
    if (offset >= dur - 0.05) offset = 0;
    offset = Math.max(0, Math.min(dur - 0.01, offset));

    this.stopSourcesOnly();

    // Schedule all 5 AudioBufferSourceNodes at the exact same Web Audio hardware timestamp
    const startAt = this.ctx.currentTime + 0.015;
    const generation = ++this.endGeneration;

    STEM_LIST.forEach((stem, idx) => {
      const buf = this.loadedStems!.buffers[stem.id];
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(this.playbackRate, startAt);
      src.connect(this.stemGains[stem.id]);

      if (idx === 0) {
        src.onended = () => {
          if (this.endGeneration !== generation || !this.playing) return;
          this.playing = false;
          this.pausedOffset = 0;
          this.offsetAtStart = 0;
          this.sources = {};
          this.onEndedCallback?.();
        };
      }

      src.start(startAt, offset);
      this.sources[stem.id] = src;
    });

    this.startCtxTime = startAt;
    this.offsetAtStart = offset;
    this.pausedOffset = offset;
    this.playing = true;
  }

  public pause() {
    if (!this.playing) return;
    this.pausedOffset = this.getCurrentTime();
    this.playing = false;
    this.stopSourcesOnly();
  }

  public seek(timeSec: number) {
    if (!this.loadedStems) return;
    const clamped = Math.max(0, Math.min(this.loadedStems.duration - 0.02, timeSec));
    this.pausedOffset = clamped;
    this.offsetAtStart = clamped;
    if (this.playing) {
      this.play(clamped);
    }
  }

  private stopSourcesOnly() {
    this.endGeneration++;
    STEM_LIST.forEach((stem) => {
      const src = this.sources[stem.id];
      if (src) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {}
      }
    });
    this.sources = {};
  }

  public dispose() {
    this.clearStems();
    STEM_LIST.forEach((stem) => {
      try {
        this.stemGains[stem.id].disconnect();
      } catch {}
    });
    try {
      this.output.disconnect();
    } catch {}
  }
}
