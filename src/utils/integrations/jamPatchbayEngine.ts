import { createStudioReverbImpulse } from '../audio/wavEncoder';

export type InputInstrumentRole = 'vocal' | 'guitar' | 'bass' | 'drums' | 'keys' | 'aux';
export type OutputBusRole = 'main_pa' | 'stage_monitor' | 'headphones' | 'stream_bus';

export type AudioPluginType =
  | 'param_eq'
  | 'compressor'
  | 'tape_sat'
  | 'reverb'
  | 'delay'
  | 'chorus'
  | 'rumble_filter';

export type VideoPluginType =
  | 'color_grade'
  | 'vignette'
  | 'bloom_glow'
  | 'audio_reactive_eq'
  | 'chroma_tint'
  | 'bw_noir';

export interface AudioPluginInstance {
  id: string;
  type: AudioPluginType;
  name: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface VideoPluginInstance {
  id: string;
  type: VideoPluginType;
  name: string;
  enabled: boolean;
  params: Record<string, number>;
}

export interface JamAudioInputChannel {
  id: string;
  name: string;
  role: InputInstrumentRole;
  deviceId: string;
  deviceLabel: string;
  armed: boolean;
  mute: boolean;
  solo: boolean;
  gain: number; // 0..2
  pan: number; // -1..1
  plugins: AudioPluginInstance[];
  recordedBuffer?: AudioBuffer | null;
  peaks?: number[];
}

export interface JamAudioOutputBus {
  id: string;
  name: string;
  role: OutputBusRole;
  deviceId: string;
  deviceLabel: string;
  gain: number; // 0..1.5
  mute: boolean;
}

export interface JamVideoInputSource {
  id: string;
  name: string;
  kind: 'phone_feed' | 'local_cam' | 'screen_capture';
  deviceId: string;
  deviceLabel: string;
  active: boolean;
  mirror: boolean;
}

export interface DetectedHardwareDevices {
  audioInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  videoInputs: MediaDeviceInfo[];
  sinkIdSupported: boolean;
}

export const AUDIO_PLUGIN_CATALOG: Array<{
  type: AudioPluginType;
  name: string;
  category: string;
  description: string;
  defaultParams: Record<string, number>;
  controls: Array<{ key: string; label: string; min: number; max: number; step: number; unit: string }>;
}> = [
  {
    type: 'param_eq',
    name: '3-Band Studio EQ',
    category: 'Tone',
    description: 'Low shelf (110Hz), Presence Mid (1.8kHz), Air High (8kHz)',
    defaultParams: { lowDb: 1.5, midDb: 1.0, highDb: 2.0 },
    controls: [
      { key: 'lowDb', label: 'Low', min: -12, max: 12, step: 0.5, unit: 'dB' },
      { key: 'midDb', label: 'Mid', min: -12, max: 12, step: 0.5, unit: 'dB' },
      { key: 'highDb', label: 'High', min: -12, max: 12, step: 0.5, unit: 'dB' },
    ],
  },
  {
    type: 'compressor',
    name: 'Bus Glue Compressor',
    category: 'Dynamics',
    description: 'Evens out live vocals, guitars, and band peaks cleanly',
    defaultParams: { threshold: -18, ratio: 4, makeupDb: 2 },
    controls: [
      { key: 'threshold', label: 'Thresh', min: -42, max: -2, step: 1, unit: 'dB' },
      { key: 'ratio', label: 'Ratio', min: 1.5, max: 12, step: 0.5, unit: ':1' },
      { key: 'makeupDb', label: 'Makeup', min: 0, max: 12, step: 0.5, unit: 'dB' },
    ],
  },
  {
    type: 'tape_sat',
    name: 'Warm Tube / Tape Drive',
    category: 'Color',
    description: 'Harmonic analog warmth for guitars, bass, and live room mics',
    defaultParams: { drive: 22, mix: 0.45 },
    controls: [
      { key: 'drive', label: 'Drive', min: 2, max: 80, step: 1, unit: '%' },
      { key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.05, unit: '' },
    ],
  },
  {
    type: 'reverb',
    name: 'Concert Hall Reverb',
    category: 'Space',
    description: 'Lush stereo room decay for vocals & acoustic instruments',
    defaultParams: { decaySec: 1.8, mix: 0.22 },
    controls: [
      { key: 'decaySec', label: 'Decay', min: 0.4, max: 4.5, step: 0.1, unit: 's' },
      { key: 'mix', label: 'Wet Mix', min: 0, max: 0.75, step: 0.02, unit: '' },
    ],
  },
  {
    type: 'delay',
    name: 'Stereo Slapback Echo',
    category: 'Space',
    description: 'Classic live vocal / guitar slapback & dub echo',
    defaultParams: { timeMs: 185, feedback: 0.28, mix: 0.2 },
    controls: [
      { key: 'timeMs', label: 'Time', min: 40, max: 750, step: 5, unit: 'ms' },
      { key: 'feedback', label: 'Feedback', min: 0, max: 0.75, step: 0.02, unit: '' },
      { key: 'mix', label: 'Wet Mix', min: 0, max: 0.7, step: 0.02, unit: '' },
    ],
  },
  {
    type: 'chorus',
    name: 'Analog Stereo Chorus',
    category: 'Modulation',
    description: 'Widens clean guitars, synths, and backing harmonies',
    defaultParams: { rateHz: 1.4, depthMs: 4.5, mix: 0.35 },
    controls: [
      { key: 'rateHz', label: 'Rate', min: 0.2, max: 6, step: 0.1, unit: 'Hz' },
      { key: 'depthMs', label: 'Depth', min: 1, max: 12, step: 0.5, unit: 'ms' },
      { key: 'mix', label: 'Mix', min: 0, max: 0.8, step: 0.05, unit: '' },
    ],
  },
  {
    type: 'rumble_filter',
    name: 'Stage Mic High-Pass',
    category: 'Cleanup',
    description: 'Cuts sub-bass stage thumps, mic handling noise & room mud',
    defaultParams: { cutoffHz: 95 },
    controls: [{ key: 'cutoffHz', label: 'HPF Cut', min: 40, max: 260, step: 5, unit: 'Hz' }],
  },
];

export const VIDEO_PLUGIN_CATALOG: Array<{
  type: VideoPluginType;
  name: string;
  category: string;
  description: string;
  defaultParams: Record<string, number>;
  controls: Array<{ key: string; label: string; min: number; max: number; step: number; unit: string }>;
}> = [
  {
    type: 'color_grade',
    name: 'Stage Cinema Color Grade',
    category: 'Color',
    description: 'Adjusts stage exposure, punchy contrast & concert saturation',
    defaultParams: { brightness: 105, contrast: 112, saturate: 118 },
    controls: [
      { key: 'brightness', label: 'Bright', min: 60, max: 150, step: 1, unit: '%' },
      { key: 'contrast', label: 'Contrast', min: 70, max: 160, step: 1, unit: '%' },
      { key: 'saturate', label: 'Color', min: 0, max: 200, step: 2, unit: '%' },
    ],
  },
  {
    type: 'vignette',
    name: 'Concert Spotlight Vignette',
    category: 'Lighting',
    description: 'Frames the band with a dark theatrical stage edge vignette',
    defaultParams: { intensity: 0.52 },
    controls: [{ key: 'intensity', label: 'Strength', min: 0.1, max: 0.9, step: 0.02, unit: '' }],
  },
  {
    type: 'bloom_glow',
    name: 'Neon Stage Glow',
    category: 'FX',
    description: 'Soft halation glow around stage lights & highlights',
    defaultParams: { strength: 0.28 },
    controls: [{ key: 'strength', label: 'Glow', min: 0.05, max: 0.75, step: 0.02, unit: '' }],
  },
  {
    type: 'audio_reactive_eq',
    name: 'Audio-Reactive Spectrum',
    category: 'Overlay',
    description: 'Live cyan/gold spectrum analyzer bars synced to the jam mix',
    defaultParams: { opacity: 0.82, heightPct: 18 },
    controls: [
      { key: 'opacity', label: 'Opacity', min: 0.2, max: 1, step: 0.05, unit: '' },
      { key: 'heightPct', label: 'Height', min: 8, max: 35, step: 1, unit: '%' },
    ],
  },
  {
    type: 'chroma_tint',
    name: 'ShowDrive Stage Wash',
    category: 'Lighting',
    description: 'Adds a subtle cyan-to-gold live club lighting tint across video',
    defaultParams: { opacity: 0.22, hueShift: 0 },
    controls: [
      { key: 'opacity', label: 'Wash', min: 0.05, max: 0.55, step: 0.02, unit: '' },
      { key: 'hueShift', label: 'Hue', min: 0, max: 360, step: 10, unit: '°' },
    ],
  },
  {
    type: 'bw_noir',
    name: 'Acoustic Noir B&W Film',
    category: 'Look',
    description: 'High-contrast monochrome studio session look',
    defaultParams: { amount: 100, contrast: 122 },
    controls: [
      { key: 'amount', label: 'B&W', min: 0, max: 100, step: 5, unit: '%' },
      { key: 'contrast', label: 'Contrast', min: 90, max: 165, step: 2, unit: '%' },
    ],
  },
];

export function createAudioPlugin(type: AudioPluginType): AudioPluginInstance {
  const def = AUDIO_PLUGIN_CATALOG.find((p) => p.type === type) || AUDIO_PLUGIN_CATALOG[0];
  return {
    id: `ap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: def.type,
    name: def.name,
    enabled: true,
    params: { ...def.defaultParams },
  };
}

export function createVideoPlugin(type: VideoPluginType): VideoPluginInstance {
  const def = VIDEO_PLUGIN_CATALOG.find((p) => p.type === type) || VIDEO_PLUGIN_CATALOG[0];
  return {
    id: `vp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: def.type,
    name: def.name,
    enabled: true,
    params: { ...def.defaultParams },
  };
}

export async function enumerateStudioDevices(): Promise<DetectedHardwareDevices> {
  const sinkIdSupported =
    typeof HTMLMediaElement !== 'undefined' &&
    typeof (HTMLMediaElement.prototype as any).setSinkId === 'function';

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { audioInputs: [], audioOutputs: [], videoInputs: [], sinkIdSupported };
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return {
      audioInputs: devices.filter((d) => d.kind === 'audioinput'),
      audioOutputs: devices.filter((d) => d.kind === 'audiooutput'),
      videoInputs: devices.filter((d) => d.kind === 'videoinput'),
      sinkIdSupported,
    };
  } catch {
    return { audioInputs: [], audioOutputs: [], videoInputs: [], sinkIdSupported };
  }
}

function makeSoftClipCurve(drivePercent: number): Float32Array<ArrayBuffer> {
  const k = Math.max(1, drivePercent) * 1.6;
  const nSamples = 2048;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/**
 * Connects an ordered rack of real Web Audio API plugins between sourceNode and destinationNode.
 * Works identically for live AudioContext monitoring and OfflineAudioContext rendering.
 */
export function connectAudioPluginChain(
  ctx: BaseAudioContext,
  sourceNode: AudioNode,
  destinationNode: AudioNode,
  plugins: AudioPluginInstance[]
): { stopOscillators: () => void } {
  let cursor: AudioNode = sourceNode;
  const oscillators: OscillatorNode[] = [];

  for (const plugin of plugins) {
    if (!plugin.enabled) continue;

    if (plugin.type === 'rumble_filter') {
      const hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = Math.max(20, Math.min(400, plugin.params.cutoffHz ?? 95));
      hpf.Q.value = 0.707;
      cursor.connect(hpf);
      cursor = hpf;
      continue;
    }

    if (plugin.type === 'param_eq') {
      const low = ctx.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 110;
      low.gain.value = plugin.params.lowDb ?? 0;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1800;
      mid.Q.value = 1.05;
      mid.gain.value = plugin.params.midDb ?? 0;

      const high = ctx.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 8000;
      high.gain.value = plugin.params.highDb ?? 0;

      cursor.connect(low);
      low.connect(mid);
      mid.connect(high);
      cursor = high;
      continue;
    }

    if (plugin.type === 'compressor') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = plugin.params.threshold ?? -18;
      comp.ratio.value = Math.max(1, plugin.params.ratio ?? 4);
      comp.knee.value = 18;
      comp.attack.value = 0.008;
      comp.release.value = 0.15;

      const makeup = ctx.createGain();
      const db = plugin.params.makeupDb ?? 0;
      makeup.gain.value = Math.pow(10, db / 20);

      cursor.connect(comp);
      comp.connect(makeup);
      cursor = makeup;
      continue;
    }

    if (plugin.type === 'tape_sat') {
      const mix = Math.max(0, Math.min(1, plugin.params.mix ?? 0.45));
      const drive = Math.max(1, plugin.params.drive ?? 22);
      const sum = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = 1 - mix * 0.6;
      wet.gain.value = mix;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSoftClipCurve(drive);
      shaper.oversample = '2x';

      cursor.connect(dry);
      dry.connect(sum);
      cursor.connect(shaper);
      shaper.connect(wet);
      wet.connect(sum);
      cursor = sum;
      continue;
    }

    if (plugin.type === 'reverb') {
      const mix = Math.max(0, Math.min(0.85, plugin.params.mix ?? 0.22));
      const decay = Math.max(0.3, Math.min(5, plugin.params.decaySec ?? 1.8));
      const sum = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix;

      const conv = ctx.createConvolver();
      conv.buffer = createStudioReverbImpulse(ctx, decay, 2.6);

      cursor.connect(dry);
      dry.connect(sum);
      cursor.connect(conv);
      conv.connect(wet);
      wet.connect(sum);
      cursor = sum;
      continue;
    }

    if (plugin.type === 'delay') {
      const timeSec = Math.max(0.02, Math.min(1.5, (plugin.params.timeMs ?? 185) / 1000));
      const feedbackVal = Math.max(0, Math.min(0.8, plugin.params.feedback ?? 0.28));
      const mix = Math.max(0, Math.min(0.8, plugin.params.mix ?? 0.2));

      const sum = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix;

      const delayNode = ctx.createDelay(2.0);
      delayNode.delayTime.value = timeSec;
      const fbGain = ctx.createGain();
      fbGain.gain.value = feedbackVal;

      cursor.connect(dry);
      dry.connect(sum);
      cursor.connect(delayNode);
      delayNode.connect(fbGain);
      fbGain.connect(delayNode);
      delayNode.connect(wet);
      wet.connect(sum);
      cursor = sum;
      continue;
    }

    if (plugin.type === 'chorus') {
      const rateHz = Math.max(0.1, Math.min(8, plugin.params.rateHz ?? 1.4));
      const depthSec = Math.max(0.0005, Math.min(0.015, (plugin.params.depthMs ?? 4.5) / 1000));
      const mix = Math.max(0, Math.min(0.85, plugin.params.mix ?? 0.35));

      const sum = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = 1;
      wet.gain.value = mix;

      const delayNode = ctx.createDelay(0.05);
      delayNode.delayTime.value = 0.016;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = rateHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = depthSec;
      lfo.connect(lfoGain);
      lfoGain.connect(delayNode.delayTime);
      lfo.start();
      oscillators.push(lfo);

      cursor.connect(dry);
      dry.connect(sum);
      cursor.connect(delayNode);
      delayNode.connect(wet);
      wet.connect(sum);
      cursor = sum;
      continue;
    }
  }

  cursor.connect(destinationNode);

  return {
    stopOscillators: () => {
      oscillators.forEach((osc) => {
        try {
          osc.stop();
        } catch {}
      });
    },
  };
}

/**
 * Composites a video frame + active Video Plugins (Color Grade, B&W Noir, Bloom Glow,
 * Stage Wash, Vignette, Audio-Reactive Spectrum Bars, Lower-Third) onto any 2D canvas.
 */
export function renderVideoFrameWithPlugins(
  c2d: CanvasRenderingContext2D,
  width: number,
  height: number,
  sourceVideo: HTMLVideoElement | null,
  options: {
    framing: 'blur_fill' | 'contain';
    videoPlugins: VideoPluginInstance[];
    frequencyData?: Uint8Array | null;
    lowerThird?: { topLabel: string; mainTitle: string } | null;
    mirror?: boolean;
  }
): void {
  c2d.save();
  c2d.fillStyle = '#05070b';
  c2d.fillRect(0, 0, width, height);

  // Build CSS filter chain from active color/film plugins
  const filters: string[] = [];
  for (const p of options.videoPlugins) {
    if (!p.enabled) continue;
    if (p.type === 'color_grade') {
      filters.push(
        `brightness(${p.params.brightness ?? 105}%) contrast(${p.params.contrast ?? 112}%) saturate(${p.params.saturate ?? 118}%)`
      );
    } else if (p.type === 'bw_noir') {
      filters.push(
        `grayscale(${p.params.amount ?? 100}%) contrast(${p.params.contrast ?? 122}%)`
      );
    }
  }
  const combinedFilter = filters.length > 0 ? filters.join(' ') : 'none';

  if (sourceVideo && sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0) {
    if (options.framing === 'blur_fill') {
      c2d.save();
      const coverScale = Math.max(width / sourceVideo.videoWidth, height / sourceVideo.videoHeight);
      const bw = sourceVideo.videoWidth * coverScale;
      const bh = sourceVideo.videoHeight * coverScale;
      c2d.filter = `${combinedFilter === 'none' ? '' : `${combinedFilter} `}blur(20px) brightness(0.42)`.trim();
      c2d.drawImage(sourceVideo, (width - bw) / 2, (height - bh) / 2, bw, bh);
      c2d.restore();
    }

    const scale = Math.min(width / sourceVideo.videoWidth, height / sourceVideo.videoHeight);
    const dw = sourceVideo.videoWidth * scale;
    const dh = sourceVideo.videoHeight * scale;
    const dx = (width - dw) / 2;
    const dy = (height - dh) / 2;

    c2d.save();
    c2d.filter = combinedFilter;
    if (options.mirror) {
      c2d.translate(width, 0);
      c2d.scale(-1, 1);
    }
    c2d.drawImage(sourceVideo, dx, dy, dw, dh);
    c2d.restore();

    // Bloom / Neon Stage Glow pass
    const bloom = options.videoPlugins.find((p) => p.enabled && p.type === 'bloom_glow');
    if (bloom) {
      c2d.save();
      c2d.globalCompositeOperation = 'screen';
      c2d.globalAlpha = Math.max(0.05, Math.min(0.8, bloom.params.strength ?? 0.28));
      c2d.filter = 'blur(14px) brightness(135%)';
      if (options.mirror) {
        c2d.translate(width, 0);
        c2d.scale(-1, 1);
      }
      c2d.drawImage(sourceVideo, dx, dy, dw, dh);
      c2d.restore();
    }
  }

  // Club Lighting Duotone Wash
  const wash = options.videoPlugins.find((p) => p.enabled && p.type === 'chroma_tint');
  if (wash) {
    c2d.save();
    const hue = wash.params.hueShift ?? 0;
    const alpha = Math.max(0.04, Math.min(0.6, wash.params.opacity ?? 0.22));
    const grad = c2d.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `hsla(${(195 + hue) % 360}, 92%, 55%, ${alpha})`);
    grad.addColorStop(1, `hsla(${(38 + hue) % 360}, 95%, 56%, ${alpha})`);
    c2d.globalCompositeOperation = 'screen';
    c2d.fillStyle = grad;
    c2d.fillRect(0, 0, width, height);
    c2d.restore();
  }

  // Concert Spotlight Vignette
  const vig = options.videoPlugins.find((p) => p.enabled && p.type === 'vignette');
  if (vig) {
    c2d.save();
    const strength = Math.max(0.1, Math.min(0.92, vig.params.intensity ?? 0.52));
    const grad = c2d.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.24,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${strength})`);
    c2d.fillStyle = grad;
    c2d.fillRect(0, 0, width, height);
    c2d.restore();
  }

  // Audio-Reactive Live Spectrum Bars Overlay
  const eqPlugin = options.videoPlugins.find((p) => p.enabled && p.type === 'audio_reactive_eq');
  if (eqPlugin) {
    c2d.save();
    const opacity = Math.max(0.15, Math.min(1, eqPlugin.params.opacity ?? 0.82));
    const maxBarH = (height * Math.max(8, Math.min(40, eqPlugin.params.heightPct ?? 18))) / 100;
    const bars = 40;
    const barGap = 4;
    const totalW = width - 56;
    const barW = Math.max(3, totalW / bars - barGap);
    const freq = options.frequencyData;
    const nowSec = performance.now() / 1000;

    c2d.globalAlpha = opacity;
    for (let i = 0; i < bars; i++) {
      let norm = 0.14;
      if (freq && freq.length > 0) {
        const idx = Math.min(freq.length - 1, Math.floor((i / bars) * (freq.length * 0.65)));
        norm = Math.max(0.06, freq[idx] / 255);
      } else {
        norm = 0.12 + 0.12 * Math.abs(Math.sin(nowSec * 3.2 + i * 0.45));
      }
      const bh = Math.max(4, norm * maxBarH);
      const x = 28 + i * (barW + barGap);
      const y = height - 12 - bh;
      const grad = c2d.createLinearGradient(0, y, 0, height - 12);
      grad.addColorStop(0, '#fbbf24');
      grad.addColorStop(0.55, '#38bdf8');
      grad.addColorStop(1, 'rgba(56,189,248,0.2)');
      c2d.fillStyle = grad;
      c2d.fillRect(x, y, barW, bh);
    }
    c2d.restore();
  }

  // Lower-third broadcast overlay
  if (options.lowerThird) {
    c2d.save();
    const barY = height - 76;
    c2d.fillStyle = 'rgba(5, 7, 11, 0.74)';
    c2d.fillRect(28, barY, Math.min(540, width - 56), 50);
    c2d.fillStyle = '#38bdf8';
    c2d.fillRect(28, barY, 4, 50);
    c2d.fillStyle = '#67e8f9';
    c2d.font = 'bold 12px sans-serif';
    c2d.fillText(options.lowerThird.topLabel, 44, barY + 21);
    c2d.fillStyle = '#ffffff';
    c2d.font = 'bold 17px sans-serif';
    c2d.fillText(options.lowerThird.mainTitle, 44, barY + 41);
    c2d.restore();
  }

  c2d.restore();
}
