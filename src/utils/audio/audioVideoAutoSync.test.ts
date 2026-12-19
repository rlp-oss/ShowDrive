import test from 'node:test';
import assert from 'node:assert/strict';
import { alignEnvelopes, buildEnergyEnvelopeFromSamples } from './audioVideoAutoSync';

function makeSyntheticPerformance(sampleRate: number, durationSec: number): Float32Array {
  const samples = new Float32Array(Math.floor(sampleRate * durationSec));
  // Deterministic drum/vocal-like rhythmic bursts at uneven intervals so correlation peak is unique
  const hitTimesSec = [0.6, 1.15, 1.9, 2.35, 3.1, 3.4, 4.25, 5.0, 5.65, 6.8, 7.2, 8.1];
  for (const hitSec of hitTimesSec) {
    const start = Math.floor(hitSec * sampleRate);
    const burstLen = Math.floor(0.08 * sampleRate);
    for (let i = 0; i < burstLen && start + i < samples.length; i++) {
      const env = Math.exp(-i / (0.025 * sampleRate));
      samples[start + i] += env * Math.sin((2 * Math.PI * 880 * i) / sampleRate);
    }
  }
  return samples;
}

function shiftSignal(src: Float32Array, sampleRate: number, delaySec: number): Float32Array {
  const shiftSamples = Math.round(delaySec * sampleRate);
  const out = new Float32Array(src.length + Math.abs(shiftSamples));
  if (shiftSamples >= 0) {
    out.set(src, shiftSamples);
  } else {
    out.set(src.subarray(-shiftSamples), 0);
  }
  return out;
}

test('alignEnvelopes detects positive offset when video starts 2.25s before DAW audio', () => {
  const sr = 16000;
  const dawAudio = makeSyntheticPerformance(sr, 10);
  // Video started 2.25s earlier -> performance occurs 2.25s later inside video timeline
  const videoAudio = shiftSignal(dawAudio, sr, 2.25);

  const dawEnv = buildEnergyEnvelopeFromSamples(dawAudio, sr, 5, 30);
  const vidEnv = buildEnergyEnvelopeFromSamples(videoAudio, sr, 5, 30);
  const res = alignEnvelopes(dawEnv, vidEnv, 5, 15000);

  assert.ok(Math.abs(res.offsetMs - 2250) <= 15, `Expected ~+2250ms, got ${res.offsetMs}ms`);
  assert.ok(res.confidencePct >= 85, `Expected high confidence, got ${res.confidencePct}%`);
});

test('alignEnvelopes detects negative offset when DAW audio starts 3.4s before video', () => {
  const sr = 16000;
  const videoAudio = makeSyntheticPerformance(sr, 10);
  // DAW started 3.4s earlier -> performance occurs 3.4s later inside DAW timeline
  const dawAudio = shiftSignal(videoAudio, sr, 3.4);

  const dawEnv = buildEnergyEnvelopeFromSamples(dawAudio, sr, 5, 30);
  const vidEnv = buildEnergyEnvelopeFromSamples(videoAudio, sr, 5, 30);
  const res = alignEnvelopes(dawEnv, vidEnv, 5, 15000);

  assert.ok(Math.abs(res.offsetMs - -3400) <= 15, `Expected ~-3400ms, got ${res.offsetMs}ms`);
  assert.ok(res.confidencePct >= 85, `Expected high confidence, got ${res.confidencePct}%`);
});
