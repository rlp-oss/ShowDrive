/**
 * Client-side Audio-to-Video Waveform Auto-Sync Engine ($0 server cost).
 *
 * Aligns a separate DAW master (.wav/.mp3/.flac) against a phone or camera video's
 * room-mic audio track by computing high-pass onset/energy envelopes and running
 * two-stage normalized cross-correlation (coarse 25ms sweep + fine 5ms refinement).
 *
 * Sign convention matches `SundayRecordingDawStudio.tsx`:
 *   videoCurrentTime = audioTime + videoOffsetMs / 1000
 *   - Positive offsetMs (+2000): video started 2.0s BEFORE the DAW audio
 *   - Negative offsetMs (-2000): DAW audio started 2.0s BEFORE the video
 */

export interface AudioVideoAutoSyncResult {
  /** Recommended videoOffsetMs in milliseconds (videoTime = audioTime + offsetMs / 1000). */
  offsetMs: number;
  /** Confidence percentage (0-100) derived from normalized cross-correlation peak. */
  confidencePct: number;
  /** Raw Pearson correlation at best lag (-1 to 1). */
  peakCorrelation: number;
}

export interface AutoSyncOptions {
  /** Maximum lag to search in either direction (default 30_000 ms = ±30s). */
  maxOffsetMs?: number;
  /** Envelope frame duration in milliseconds (default 5 ms = 200 Hz). */
  frameMs?: number;
  /** Max audio duration analyzed in seconds to stay fast on long jams (default 90s). */
  maxAnalyzeSec?: number;
}

/**
 * Mixes an AudioBuffer (or mono Float32Array) down into a high-passed RMS + onset
 * envelope sampled at `1000 / frameMs` Hz. Using high-pass + onset emphasis makes
 * correlation resilient to room reverb and EQ differences between a board WAV and
 * a phone camera mic.
 */
export function buildEnergyEnvelopeFromSamples(
  samples: Float32Array,
  sampleRate: number,
  frameMs = 5,
  maxAnalyzeSec = 90
): Float32Array {
  const safeRate = Math.max(8000, sampleRate || 44100);
  const maxSamples = Math.min(samples.length, Math.floor(safeRate * maxAnalyzeSec));
  const hop = Math.max(1, Math.round((safeRate * frameMs) / 1000));
  const frameCount = Math.floor(maxSamples / hop);
  if (frameCount <= 0) return new Float32Array(0);

  const rms = new Float32Array(frameCount);
  let prevSample = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hop;
    const end = Math.min(maxSamples, start + hop);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const s = samples[i];
      // Simple first-order pre-emphasis / high-pass filter to reduce low-end room rumble
      const hp = s - 0.92 * prevSample;
      prevSample = s;
      sumSq += hp * hp;
    }
    const n = Math.max(1, end - start);
    rms[f] = Math.sqrt(sumSq / n);
  }

  // Blend RMS amplitude with half-wave rectified onset flux so transients (drums/claps/vocals)
  // lock crisply even when room audio is reverberant.
  const env = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const prev = f > 0 ? rms[f - 1] : rms[f];
    const flux = Math.max(0, rms[f] - prev);
    env[f] = Math.log1p((rms[f] + 1.5 * flux) * 40);
  }

  return env;
}

export function extractMonoSamplesFromAudioBuffer(
  buffer: AudioBuffer,
  maxAnalyzeSec = 90
): Float32Array {
  const maxSamples = Math.min(buffer.length, Math.floor(buffer.sampleRate * maxAnalyzeSec));
  const mono = new Float32Array(maxSamples);
  const channels = Math.max(1, buffer.numberOfChannels);
  const scale = 1 / channels;
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < maxSamples; i++) {
      mono[i] += data[i] * scale;
    }
  }
  return mono;
}

function normalizedCorrelationAtLag(
  audioEnv: Float32Array,
  videoEnv: Float32Array,
  lagFrames: number
): number {
  const aLen = audioEnv.length;
  const vLen = videoEnv.length;

  // Overlap: i in [aStart, aEnd), corresponding video index j = i + lagFrames in [0, vLen)
  const aStart = Math.max(0, -lagFrames);
  const aEnd = Math.min(aLen, vLen - lagFrames);
  const count = aEnd - aStart;
  if (count < 40) return -1; // Require at least ~200ms overlap at 5ms/frame

  let sumA = 0;
  let sumV = 0;
  for (let i = aStart; i < aEnd; i++) {
    sumA += audioEnv[i];
    sumV += videoEnv[i + lagFrames];
  }
  const meanA = sumA / count;
  const meanV = sumV / count;

  let num = 0;
  let denA = 0;
  let denV = 0;
  for (let i = aStart; i < aEnd; i++) {
    const da = audioEnv[i] - meanA;
    const dv = videoEnv[i + lagFrames] - meanV;
    num += da * dv;
    denA += da * da;
    denV += dv * dv;
  }

  const denom = Math.sqrt(denA * denV);
  if (denom <= 1e-9) return 0;
  return num / denom;
}

/**
 * Pure deterministic alignment on precomputed envelopes (ideal for unit testing).
 * Finds lag where `videoEnv[i + lag]` best matches `audioEnv[i]`.
 */
export function alignEnvelopes(
  audioEnv: Float32Array,
  videoEnv: Float32Array,
  frameMs = 5,
  maxOffsetMs = 30000
): AudioVideoAutoSyncResult {
  if (audioEnv.length < 40 || videoEnv.length < 40) {
    return { offsetMs: 0, confidencePct: 0, peakCorrelation: 0 };
  }

  const maxLagFrames = Math.min(
    Math.floor(maxOffsetMs / frameMs),
    Math.max(audioEnv.length, videoEnv.length) - 40
  );
  if (maxLagFrames <= 0) {
    return { offsetMs: 0, confidencePct: 0, peakCorrelation: 0 };
  }

  // Stage 1: Coarse sweep every 5 frames (25ms step at 5ms/frame)
  const coarseStep = Math.max(1, Math.round(25 / frameMs));
  let bestCoarseLag = 0;
  let bestCoarseCorr = -Infinity;

  for (let lag = -maxLagFrames; lag <= maxLagFrames; lag += coarseStep) {
    const corr = normalizedCorrelationAtLag(audioEnv, videoEnv, lag);
    if (corr > bestCoarseCorr) {
      bestCoarseCorr = corr;
      bestCoarseLag = lag;
    }
  }

  // Stage 2: Fine 1-frame (5ms) sweep around coarse winner
  const fineRadius = coarseStep * 3;
  const fineMin = Math.max(-maxLagFrames, bestCoarseLag - fineRadius);
  const fineMax = Math.min(maxLagFrames, bestCoarseLag + fineRadius);

  let bestLag = bestCoarseLag;
  let bestCorr = bestCoarseCorr;
  for (let lag = fineMin; lag <= fineMax; lag++) {
    const corr = normalizedCorrelationAtLag(audioEnv, videoEnv, lag);
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  const clampedCorr = Math.max(0, Math.min(1, Number.isFinite(bestCorr) ? bestCorr : 0));
  const offsetMs = Math.round(bestLag * frameMs);
  // Map typical room-to-board correlation (0.20..0.85+) into intuitive 0-100% confidence
  const confidencePct = Math.round(Math.min(100, Math.max(0, clampedCorr * 100)));

  return {
    offsetMs,
    confidencePct,
    peakCorrelation: Number(clampedCorr.toFixed(4)),
  };
}

/**
 * Decodes audio from a video Blob/URL and aligns it against a DAW AudioBuffer.
 * Runs 100% locally in the browser using Web Audio API.
 */
export async function autoAlignDawAudioWithVideoUrl(
  dawAudioBuffer: AudioBuffer,
  videoUrl: string,
  options: AutoSyncOptions = {}
): Promise<AudioVideoAutoSyncResult> {
  const frameMs = options.frameMs ?? 5;
  const maxOffsetMs = options.maxOffsetMs ?? 30000;
  const maxAnalyzeSec = options.maxAnalyzeSec ?? 90;

  let res: Response;
  try {
    res = await fetch(videoUrl);
  } catch {
    throw new Error(
      'Could not read the video audio track (remote URL may block browser CORS). Import the video file directly for 1-click Auto-Sync, or adjust the offset slider manually.'
    );
  }

  if (!res.ok) {
    throw new Error(`Could not fetch video for waveform sync (HTTP ${res.status}).`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const decodeCtx = new AudioCtx();

  let videoAudioBuffer: AudioBuffer;
  try {
    videoAudioBuffer = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
  } catch {
    throw new Error(
      'Could not extract an audio track from this video file. Make sure the camera/phone video includes room audio, or adjust the offset slider manually.'
    );
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  const dawMono = extractMonoSamplesFromAudioBuffer(dawAudioBuffer, maxAnalyzeSec);
  const vidMono = extractMonoSamplesFromAudioBuffer(videoAudioBuffer, maxAnalyzeSec);

  const dawEnv = buildEnergyEnvelopeFromSamples(dawMono, dawAudioBuffer.sampleRate, frameMs, maxAnalyzeSec);
  const vidEnv = buildEnergyEnvelopeFromSamples(vidMono, videoAudioBuffer.sampleRate, frameMs, maxAnalyzeSec);

  return alignEnvelopes(dawEnv, vidEnv, frameMs, maxOffsetMs);
}
