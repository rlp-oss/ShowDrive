/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Dedicated Web Worker running Meta HTDemucs v4 (via demucs-web + onnxruntime-web)
 * completely client-side so the DJ interface and live audio decks never stutter
 * during neural stem separation.
 */

import * as ort from 'onnxruntime-web';
import { DemucsProcessor, CONSTANTS } from 'demucs-web';

const MODEL_CACHE_NAME = 'showdrive-htdemucs-onnx-v1';
const ORT_WASM_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

let processor: DemucsProcessor | null = null;
let loadedBackend: 'webgpu' | 'wasm' = 'wasm';

interface SeparateRequestMessage {
  type: 'separate';
  jobId: string;
  left: Float32Array;
  right: Float32Array;
}

/**
 * Splits HTDemucs's isolated "other" neural stem (guitars + keyboards/synths/strings)
 * into two complementary stereo stems (guitars + keyboards) such that:
 *   guitarsL[i] + keyboardsL[i] === otherL[i]
 *   guitarsR[i] + keyboardsR[i] === otherR[i]
 *
 * Uses a zero-phase (forward + backward) 2nd-order Linkwitz-Riley-style bandpass
 * targeting guitar fundamental/crunch (280 Hz - 3.2 kHz) combined with stereo
 * side-asymmetry weighting so rhythm/lead guitars separate cleanly from wide
 * piano/synth low-mid beds and shimmering upper harmonics.
 */
function splitOtherIntoGuitarsAndKeys(
  otherL: Float32Array,
  otherR: Float32Array,
  sampleRate: number
): {
  guitars: { left: Float32Array; right: Float32Array };
  keyboards: { left: Float32Array; right: Float32Array };
} {
  const len = otherL.length;

  // One-pole forward-backward zero-phase lowpass helper
  const zeroPhaseLowpass = (src: Float32Array, cutoffHz: number): Float32Array => {
    const out = new Float32Array(len);
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoffHz) / sampleRate);
    // Forward pass
    let y = 0;
    for (let i = 0; i < len; i++) {
      y += alpha * (src[i] - y);
      out[i] = y;
    }
    // Backward pass (cancels phase shift completely)
    y = 0;
    for (let i = len - 1; i >= 0; i--) {
      y += alpha * (out[i] - y);
      out[i] = y;
    }
    return out;
  };

  // Isolate guitar presence band (280 Hz – 3100 Hz) with zero phase distortion
  const low280L = zeroPhaseLowpass(otherL, 280);
  const low280R = zeroPhaseLowpass(otherR, 280);
  const low3100L = zeroPhaseLowpass(otherL, 3100);
  const low3100R = zeroPhaseLowpass(otherR, 3100);

  const gtrL = new Float32Array(len);
  const gtrR = new Float32Array(len);
  const keyL = new Float32Array(len);
  const keyR = new Float32Array(len);

  // Adaptive short-window stereo asymmetry envelope (~12ms smoothing)
  const envAlpha = 1 - Math.exp(-1 / (0.012 * sampleRate));
  let envL = 0;
  let envR = 0;

  for (let i = 0; i < len; i++) {
    // Mid-band (280Hz - 3.1kHz) vs outer-bands (warm low piano <280Hz + airy synth/keys >3.1kHz)
    const midL = low3100L[i] - low280L[i];
    const midR = low3100R[i] - low280R[i];

    envL += envAlpha * (midL * midL - envL);
    envR += envAlpha * (midR * midR - envR);

    // Panned asymmetric instruments in the mid-band lean strongly Guitar;
    // symmetrical wide stereo pads/pianos share mid warmth with Keys
    const asym = Math.abs(envL - envR) / (envL + envR + 1e-10);
    const gtrShare = 0.62 + 0.34 * asym; // 0.62..0.96 of mid-band goes to Guitars

    const gL = midL * gtrShare;
    const gR = midR * gtrShare;

    gtrL[i] = gL;
    gtrR[i] = gR;
    // Exact complement so Guitars + Keyboards reconstructs HTDemucs `other` bit-for-bit!
    keyL[i] = otherL[i] - gL;
    keyR[i] = otherR[i] - gR;
  }

  return {
    guitars: { left: gtrL, right: gtrR },
    keyboards: { left: keyL, right: keyR },
  };
}

async function fetchOrLoadCachedModel(
  url: string,
  onDownloadProgress: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  // 1. Check browser Cache Storage first so the 172MB model is downloaded only once ever
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = await cached.arrayBuffer();
        if (buf.byteLength > 50_000_000) {
          onDownloadProgress(buf.byteLength, buf.byteLength);
          return buf;
        }
      }
    } catch {
      // Cache API may be restricted in private browsing; continue to network fetch
    }
  }

  // 2. Stream download with live progress reporting
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Could not download HTDemucs AI model (HTTP ${response.status}).`);
  }

  const contentLengthHeader = response.headers.get('Content-Length');
  const totalSize = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 180_534_758;

  let modelBuffer: ArrayBuffer;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedSize = 0;
    let lastReportTime = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedSize += value.byteLength;
        const now = performance.now();
        if (now - lastReportTime > 120 || loadedSize >= totalSize) {
          lastReportTime = now;
          onDownloadProgress(loadedSize, totalSize);
        }
      }
    }

    const combined = new Uint8Array(loadedSize);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    modelBuffer = combined.buffer;
  } else {
    modelBuffer = await response.arrayBuffer();
    onDownloadProgress(modelBuffer.byteLength, modelBuffer.byteLength);
  }

  // 3. Persist to Cache Storage for instant future startups
  if (typeof caches !== 'undefined' && modelBuffer.byteLength > 50_000_000) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        url,
        new Response(modelBuffer.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // Ignore quota errors cleanly
    }
  }

  return modelBuffer;
}

async function ensureModelLoaded(jobId: string): Promise<DemucsProcessor> {
  if (processor && processor.session) {
    return processor;
  }

  // Configure ONNX Runtime Web safely (works both with and without Cross-Origin Isolation!)
  ort.env.wasm.wasmPaths = ORT_WASM_CDN;
  const hasSharedArrayBuffer =
    typeof self.crossOriginIsolated !== 'undefined' &&
    self.crossOriginIsolated &&
    typeof SharedArrayBuffer !== 'undefined';
  ort.env.wasm.numThreads = hasSharedArrayBuffer
    ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
    : 1;
  ort.env.wasm.simd = true;

  self.postMessage({
    type: 'status',
    jobId,
    phase: 'downloading',
    progress: 0,
    message: 'Loading Meta HTDemucs v4 AI model (cached locally after first download)...',
  });

  const modelBuffer = await fetchOrLoadCachedModel(
    CONSTANTS.DEFAULT_MODEL_URL,
    (loaded, total) => {
      const pct = total > 0 ? Math.min(1, loaded / total) : 0;
      const loadedMb = (loaded / (1024 * 1024)).toFixed(0);
      const totalMb = (total / (1024 * 1024)).toFixed(0);
      self.postMessage({
        type: 'status',
        jobId,
        phase: 'downloading',
        progress: pct,
        message: `Downloading HTDemucs AI model (${loadedMb} / ${totalMb} MB)...`,
      });
    }
  );

  self.postMessage({
    type: 'status',
    jobId,
    phase: 'initializing',
    progress: 0.99,
    message: 'Initializing neural stem engine...',
  });

  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;

  // Attempt WebGPU first for blazing GPU inference, with automatic WASM fallback for older PCs
  const tryCreate = async (providers: string[]) => {
    const proc = new DemucsProcessor({
      ort,
      sessionOptions: {
        executionProviders: providers,
        graphOptimizationLevel: 'basic',
      },
      onProgress: () => {},
      onLog: () => {},
    });
    await proc.loadModel(modelBuffer);
    return proc;
  };

  if (hasWebGpu) {
    try {
      processor = await tryCreate(['webgpu', 'wasm']);
      loadedBackend = 'webgpu';
      return processor;
    } catch {
      // Fallback cleanly to WASM on older GPUs / drivers without full WebGPU support
    }
  }

  processor = await tryCreate(['wasm']);
  loadedBackend = 'wasm';
  return processor;
}

self.onmessage = async (event: MessageEvent<SeparateRequestMessage>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'separate') return;

  const { jobId, left, right } = msg;

  try {
    const proc = await ensureModelLoaded(jobId);

    // Wire per-job segment progress callback
    (proc as unknown as { onProgress: (p: { progress: number; currentSegment: number; totalSegments: number }) => void }).onProgress = (
      info
    ) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(info.progress) ? info.progress : 0));
      self.postMessage({
        type: 'status',
        jobId,
        phase: 'separating',
        progress: clamped,
        backend: loadedBackend,
        message: `Separating neural stems (${loadedBackend.toUpperCase()}) · Segment ${info.currentSegment}/${Math.max(1, info.totalSegments)}`,
      });
    };

    self.postMessage({
      type: 'status',
      jobId,
      phase: 'separating',
      progress: 0.02,
      backend: loadedBackend,
      message: `Separating neural stems (${loadedBackend.toUpperCase()})...`,
    });

    // Pad clips shorter than HTDemucs's 7.8s training segment cleanly, then trim back
    const origLen = left.length;
    const minLen = CONSTANTS.TRAINING_SAMPLES;
    let inLeft = left;
    let inRight = right;
    if (origLen < minLen) {
      inLeft = new Float32Array(minLen);
      inRight = new Float32Array(minLen);
      inLeft.set(left);
      inRight.set(right);
    }

    const separated = await proc.separate(inLeft, inRight);

    const trim = (ch: { left: Float32Array; right: Float32Array }) => ({
      left: ch.left.length > origLen ? ch.left.slice(0, origLen) : ch.left,
      right: ch.right.length > origLen ? ch.right.slice(0, origLen) : ch.right,
    });

    const vocals = trim(separated.vocals);
    const bass = trim(separated.bass);
    const drums = trim(separated.drums);
    const other = trim(separated.other);

    // Split neural `other` stem into exact complementary Guitars & Keyboards stems
    const { guitars, keyboards } = splitOtherIntoGuitarsAndKeys(
      other.left,
      other.right,
      CONSTANTS.SAMPLE_RATE
    );

    const transferables: Transferable[] = [
      vocals.left.buffer,
      vocals.right.buffer,
      bass.left.buffer,
      bass.right.buffer,
      drums.left.buffer,
      drums.right.buffer,
      guitars.left.buffer,
      guitars.right.buffer,
      keyboards.left.buffer,
      keyboards.right.buffer,
    ].filter((buf): buf is ArrayBuffer => buf instanceof ArrayBuffer);

    (self as unknown as Worker).postMessage(
      {
        type: 'complete',
        jobId,
        backend: loadedBackend,
        sampleRate: CONSTANTS.SAMPLE_RATE,
        stems: {
          vocals,
          bass,
          drums,
          guitars,
          keyboards,
        },
      },
      transferables
    );
  } catch (err) {
    self.postMessage({
      type: 'error',
      jobId,
      error: err instanceof Error ? err.message : String(err || 'AI stem separation failed.'),
    });
  }
};
