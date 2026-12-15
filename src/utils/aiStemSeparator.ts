/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Main-thread orchestrator & in-memory LRU cache for browser-side Studio AI Stem Separation
 * (Meta HTDemucs v4 running inside a dedicated Web Worker).
 */

import { StemId } from './stemSeparationEngine';

export type AiStemJobPhase =
  | 'idle'
  | 'decoding'
  | 'downloading'
  | 'initializing'
  | 'separating'
  | 'ready'
  | 'error';

export interface AiStemProgressState {
  phase: AiStemJobPhase;
  progress: number; // 0..1
  message: string;
  backend?: 'webgpu' | 'wasm';
  error?: string;
}

export interface SeparatedAiStemBuffers {
  cacheKey: string;
  sampleRate: number;
  duration: number;
  backend: 'webgpu' | 'wasm';
  buffers: Record<StemId, AudioBuffer>;
}

const TARGET_SAMPLE_RATE = 44100;
const MAX_CACHED_TRACKS = 6;

const stemBufferCache = new Map<string, SeparatedAiStemBuffers>();

let sharedWorker: Worker | null = null;
let activeJobId: string | null = null;
let activeReject: ((err: Error) => void) | null = null;

function getOrCreateWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./aiStemWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return sharedWorker;
}

function resetWorker() {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {}
    sharedWorker = null;
  }
}

export function getCachedAiStems(cacheKey: string): SeparatedAiStemBuffers | null {
  const hit = stemBufferCache.get(cacheKey);
  if (!hit) return null;
  // Refresh LRU order
  stemBufferCache.delete(cacheKey);
  stemBufferCache.set(cacheKey, hit);
  return hit;
}

export function primeCachedAiStems(entry: SeparatedAiStemBuffers) {
  if (stemBufferCache.has(entry.cacheKey)) {
    stemBufferCache.delete(entry.cacheKey);
  }
  stemBufferCache.set(entry.cacheKey, entry);
  while (stemBufferCache.size > MAX_CACHED_TRACKS) {
    const oldestKey = stemBufferCache.keys().next().value;
    if (oldestKey) stemBufferCache.delete(oldestKey);
    else break;
  }
}

function putCachedAiStems(entry: SeparatedAiStemBuffers) {
  primeCachedAiStems(entry);
}

/**
 * Decodes a local audio URL (blob:) or File to a 44.1 kHz stereo AudioBuffer
 * required by Meta HTDemucs v4.
 */
async function decodeAndResampleTo44100Stereo(
  audioUrl: string,
  targetCtx: AudioContext
): Promise<{ left: Float32Array; right: Float32Array; sampleRate: number }> {
  const resp = await fetch(audioUrl);
  if (!resp.ok) {
    throw new Error('Could not read local audio file for AI stem separation.');
  }
  const arrayBuffer = await resp.arrayBuffer();
  const decoded = await targetCtx.decodeAudioData(arrayBuffer.slice(0));

  let bufferToUse = decoded;

  // Resample to 44.1 kHz stereo if source differs
  if (decoded.sampleRate !== TARGET_SAMPLE_RATE || decoded.numberOfChannels < 2) {
    const lengthAt44100 = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offline = new OfflineAudioContext(2, lengthAt44100, TARGET_SAMPLE_RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    bufferToUse = await offline.startRendering();
  }

  const left = new Float32Array(bufferToUse.getChannelData(0));
  const right = new Float32Array(
    bufferToUse.numberOfChannels > 1 ? bufferToUse.getChannelData(1) : bufferToUse.getChannelData(0)
  );

  return { left, right, sampleRate: TARGET_SAMPLE_RATE };
}

function createStereoAudioBuffer(
  ctx: AudioContext,
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): AudioBuffer {
  const buf = ctx.createBuffer(2, left.length, sampleRate);
  buf.getChannelData(0).set(left);
  buf.getChannelData(1).set(right);
  return buf;
}

export function cancelActiveAiStemSeparation(jobId?: string) {
  if (!activeJobId) return;
  if (jobId && activeJobId !== jobId) return;
  const reject = activeReject;
  activeJobId = null;
  activeReject = null;
  resetWorker();
  if (reject) {
    reject(new Error('AI stem separation cancelled.'));
  }
}

/**
 * Separates a local track into 5 studio-grade neural AudioBuffers
 * (`vocals`, `bass`, `drums`, `guitars`, `keyboards`) using Meta HTDemucs v4.
 * Results are cached per track key so cloned decks & reloads are instant.
 */
export async function separateTrackWithAiDemucs(params: {
  cacheKey: string;
  audioUrl: string;
  audioCtx: AudioContext;
  onProgress: (state: AiStemProgressState) => void;
}): Promise<SeparatedAiStemBuffers> {
  const { cacheKey, audioUrl, audioCtx, onProgress } = params;

  const cached = getCachedAiStems(cacheKey);
  if (cached) {
    onProgress({
      phase: 'ready',
      progress: 1,
      backend: cached.backend,
      message: `Studio AI Stems Ready (${cached.backend.toUpperCase()})`,
    });
    return cached;
  }

  // Cancel any in-flight job cleanly before starting a new one
  if (activeJobId) {
    cancelActiveAiStemSeparation();
  }

  const jobId = `stem_job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  activeJobId = jobId;

  onProgress({
    phase: 'decoding',
    progress: 0.05,
    message: 'Decoding audio to 44.1 kHz stereo...',
  });

  const { left, right } = await decodeAndResampleTo44100Stereo(audioUrl, audioCtx);

  if (activeJobId !== jobId) {
    throw new Error('AI stem separation cancelled.');
  }

  return new Promise<SeparatedAiStemBuffers>((resolve, reject) => {
    activeReject = reject;
    const worker = getOrCreateWorker();

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      if (activeJobId === jobId) {
        activeJobId = null;
        activeReject = null;
      }
    };

    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (!data || data.jobId !== jobId) return;

      if (data.type === 'status') {
        onProgress({
          phase: data.phase,
          progress: typeof data.progress === 'number' ? data.progress : 0,
          backend: data.backend,
          message: data.message || 'Processing stems...',
        });
        return;
      }

      if (data.type === 'complete') {
        cleanup();
        try {
          const sr = data.sampleRate || TARGET_SAMPLE_RATE;
          const s = data.stems as Record<StemId, { left: Float32Array; right: Float32Array }>;
          const buffers: Record<StemId, AudioBuffer> = {
            vocals: createStereoAudioBuffer(audioCtx, s.vocals.left, s.vocals.right, sr),
            bass: createStereoAudioBuffer(audioCtx, s.bass.left, s.bass.right, sr),
            drums: createStereoAudioBuffer(audioCtx, s.drums.left, s.drums.right, sr),
            guitars: createStereoAudioBuffer(audioCtx, s.guitars.left, s.guitars.right, sr),
            keyboards: createStereoAudioBuffer(audioCtx, s.keyboards.left, s.keyboards.right, sr),
          };
          const result: SeparatedAiStemBuffers = {
            cacheKey,
            sampleRate: sr,
            duration: buffers.vocals.duration,
            backend: data.backend || 'wasm',
            buffers,
          };
          putCachedAiStems(result);
          onProgress({
            phase: 'ready',
            progress: 1,
            backend: result.backend,
            message: `Studio AI Stems Ready (${result.backend.toUpperCase()})`,
          });
          resolve(result);
        } catch (buildErr) {
          const msg = buildErr instanceof Error ? buildErr.message : 'Failed to construct stem audio buffers.';
          onProgress({ phase: 'error', progress: 0, message: msg, error: msg });
          reject(new Error(msg));
        }
        return;
      }

      if (data.type === 'error') {
        cleanup();
        const msg = data.error || 'AI stem separation failed.';
        onProgress({ phase: 'error', progress: 0, message: msg, error: msg });
        reject(new Error(msg));
      }
    };

    const onError = (ev: ErrorEvent) => {
      cleanup();
      resetWorker();
      const msg = ev.message || 'AI stem worker encountered an unexpected error.';
      onProgress({ phase: 'error', progress: 0, message: msg, error: msg });
      reject(new Error(msg));
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);

    worker.postMessage(
      {
        type: 'separate',
        jobId,
        left,
        right,
      },
      [left.buffer, right.buffer]
    );
  });
}
