import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  Download,
  Upload,
  Play,
  Square,
  RotateCcw,
  Radio,
  Volume2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Film,
  Sliders,
  Sparkles,
  Clock,
  Mic2,
  Headphones,
  FileAudio,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { SundayRecordingSubmission } from '../types';
import { encodeAudioBufferToWavBlob, extractWaveformPeaks } from '../utils/audio/wavEncoder';
import {
  EXTERNAL_DAW_PROFILES,
  ExternalDawBridgeConfig,
  ExternalDawMidiEngine,
  ExternalDawProfileId,
  MidiPortSummary,
  MidiTransportProtocol,
  classifyAudioDevice,
  generateSyncClapWavBlob,
  loadExternalDawConfig,
  playLiveSyncClapPulse,
  saveExternalDawConfig,
} from '../utils/integrations/externalDawBridge';
import { ObsStudioPanel } from './ObsStudioPanel';
import { formatDuration as formatSec } from '../utils/core/formatters';

export interface ExternalDawStemEntry {
  id: string;
  label: string;
  buffer: AudioBuffer;
  fileName: string;
}

interface ExternalDawBridgeProps {
  selectedSession: SundayRecordingSubmission | null;
  jamModeActive: boolean;
  jamTitle: string;
  backingBuffer: AudioBuffer | null;
  vocalBuffer: AudioBuffer | null;
  extraStems: ExternalDawStemEntry[];
  hasPhoneVideo: boolean;
  videoOffsetMs: number;
  onUpdateVideoOffsetMs: (nextOffsetMs: number) => void;
  onStampDawSyncClock: (dawTakeStartedAtMs: number) => Promise<void>;
  onImportExternalMaster: (params: {
    blob: Blob;
    audioBuffer: AudioBuffer;
    fileName: string;
    latencyOffsetMs: number;
    targetView: 'video_studio' | 'daw';
  }) => void;
  onNotify: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const ExternalDawBridge: React.FC<ExternalDawBridgeProps> = ({
  selectedSession,
  jamModeActive,
  jamTitle,
  backingBuffer,
  vocalBuffer,
  extraStems,
  hasPhoneVideo,
  videoOffsetMs,
  onUpdateVideoOffsetMs,
  onStampDawSyncClock,
  onImportExternalMaster,
  onNotify,
}) => {
  const [config, setConfig] = useState<ExternalDawBridgeConfig>(loadExternalDawConfig);
  const [showSetupGuide, setShowSetupGuide] = useState(true);

  // Web MIDI state
  const midiEngineRef = useRef<ExternalDawMidiEngine | null>(null);
  const [midiConnected, setMidiConnected] = useState(false);
  const [midiSysex, setMidiSysex] = useState(false);
  const [midiOutputs, setMidiOutputs] = useState<MidiPortSummary[]>([]);
  const [midiInputs, setMidiInputs] = useState<MidiPortSummary[]>([]);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [lastMidiLog, setLastMidiLog] = useState<string>('Ready — connect virtual MIDI port to sync transport.');
  const [transportState, setTransportState] = useState<'stopped' | 'playing' | 'recording'>('stopped');
  const [takeElapsedSec, setTakeElapsedSec] = useState(0);
  const takeTimerRef = useRef<number | null>(null);

  // Audio Loopback Bus & Return Capture state
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [isMonitoringReturn, setIsMonitoringReturn] = useState(false);
  const [returnMeterLevel, setReturnMeterLevel] = useState(0);
  const [returnPeakDb, setReturnPeakDb] = useState(-60);
  const [isCapturingReturn, setIsCapturingReturn] = useState(false);
  const [capturedReturnMaster, setCapturedReturnMaster] = useState<{
    blob: Blob;
    buffer: AudioBuffer;
    fileName: string;
    peaks: number[];
    url: string;
  } | null>(null);

  const monitorCtxRef = useRef<AudioContext | null>(null);
  const monitorStreamRef = useRef<MediaStream | null>(null);
  const monitorRafRef = useRef<number | null>(null);
  const returnRecorderRef = useRef<MediaRecorder | null>(null);
  const returnChunksRef = useRef<Blob[]>([]);

  // External DAW Master Re-Import state
  const [importedMaster, setImportedMaster] = useState<{
    blob: Blob;
    buffer: AudioBuffer;
    fileName: string;
    peaks: number[];
    url: string;
    sizeMb: number;
  } | null>(null);
  const [isDecodingImport, setIsDecodingImport] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExportingClap, setIsExportingClap] = useState(false);

  const activeProfile = useMemo(
    () => EXTERNAL_DAW_PROFILES.find((p) => p.id === config.dawProfileId) || EXTERNAL_DAW_PROFILES[0],
    [config.dawProfileId]
  );

  const sessionBaseName = useMemo(() => {
    if (jamModeActive || !selectedSession) {
      return (jamTitle || 'ShowDrive-Live-Jam').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'ShowDrive-Session';
    }
    return `${selectedSession.bandName}-${selectedSession.songTitle}`
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .trim();
  }, [jamModeActive, jamTitle, selectedSession]);

  const updateConfig = useCallback((patch: Partial<ExternalDawBridgeConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveExternalDawConfig(next);
      return next;
    });
  }, []);

  // Initialize MIDI engine instance
  useEffect(() => {
    const engine = new ExternalDawMidiEngine();
    midiEngineRef.current = engine;
    return () => {
      engine.dispose();
      midiEngineRef.current = null;
    };
  }, []);

  // Enumerate Audio Loopback & Interface I/O devices
  const scanAudioDevices = useCallback(async (requestPermission = false) => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      if (requestPermission) {
        const temp = await navigator.mediaDevices.getUserMedia({ audio: true });
        temp.getTracks().forEach((t) => t.stop());
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const inputs = list.filter((d) => d.kind === 'audioinput');
      const outputs = list.filter((d) => d.kind === 'audiooutput');
      setAudioInputDevices(inputs);
      setAudioOutputDevices(outputs);
    } catch {
      onNotify({
        type: 'err',
        text: 'Allow microphone/audio interface permission in your browser to see virtual loopback bus names.',
      });
    }
  }, [onNotify]);

  useEffect(() => {
    void scanAudioDevices(false);
  }, [scanAudioDevices]);

  // Connect Web MIDI ports
  const handleConnectMidi = useCallback(async () => {
    const engine = midiEngineRef.current;
    if (!engine) return;
    setMidiError(null);
    const res = await engine.connect();
    if (!res.ok) {
      setMidiConnected(false);
      setMidiError(res.error || 'Could not initialize Web MIDI.');
      return;
    }
    setMidiConnected(true);
    setMidiSysex(res.sysex);
    setMidiOutputs(res.outputs);
    setMidiInputs(res.inputs);

    // Auto-select first virtual MIDI bridge if no port is currently selected
    setConfig((prev) => {
      const hasValidOut = res.outputs.some((p) => p.id === prev.midiOutputId);
      const bestOut = hasValidOut ? prev.midiOutputId : res.outputs[0]?.id || '';
      const hasValidIn = res.inputs.some((p) => p.id === prev.midiInputId);
      const bestIn = hasValidIn ? prev.midiInputId : '';
      const next = { ...prev, midiOutputId: bestOut, midiInputId: bestIn };
      saveExternalDawConfig(next);
      return next;
    });

    setLastMidiLog(
      res.outputs.length > 0
        ? `Connected (${res.outputs.length} output${res.outputs.length === 1 ? '' : 's'}, SysEx ${res.sysex ? 'ON' : 'OFF'}).`
        : 'MIDI active, but 0 virtual MIDI ports found. Most booths skip virtual MIDI and use OBS Studio or WAV Upload + Waveform Auto-Sync above.'
    );
  }, []);

  // Listen for hot-plugged MIDI ports & inbound transport sync from External DAW
  useEffect(() => {
    const engine = midiEngineRef.current;
    if (!engine || !midiConnected) return;

    const unsub = engine.onStateChange(() => {
      setMidiOutputs(engine.listOutputs());
      setMidiInputs(engine.listInputs());
    });

    if (config.midiInputId) {
      engine.attachInboundTransportListener(config.midiInputId, config, (action) => {
        if (action === 'record' || action === 'play') {
          const startedAt = Date.now();
          setTransportState(action === 'record' ? 'recording' : 'playing');
          setLastMidiLog(
            `Inbound DAW ${action.toUpperCase()} received — stamped ShowDrive phone video sync!`
          );
          if (selectedSession && !jamModeActive) {
            void onStampDawSyncClock(startedAt);
          }
        } else if (action === 'stop') {
          setTransportState('stopped');
          setLastMidiLog('Inbound DAW STOP received.');
        }
      });
    } else {
      engine.detachInboundListener();
    }

    return () => {
      unsub();
      engine.detachInboundListener();
    };
  }, [midiConnected, config, selectedSession, jamModeActive, onStampDawSyncClock]);

  // Stop return monitor & capture cleanup on unmount
  const stopReturnMonitor = useCallback(() => {
    if (monitorRafRef.current !== null) {
      cancelAnimationFrame(monitorRafRef.current);
      monitorRafRef.current = null;
    }
    if (returnRecorderRef.current && returnRecorderRef.current.state !== 'inactive') {
      try {
        returnRecorderRef.current.stop();
      } catch {}
    }
    returnRecorderRef.current = null;
    if (monitorStreamRef.current) {
      monitorStreamRef.current.getTracks().forEach((t) => t.stop());
      monitorStreamRef.current = null;
    }
    if (monitorCtxRef.current) {
      void monitorCtxRef.current.close().catch(() => {});
      monitorCtxRef.current = null;
    }
    setIsMonitoringReturn(false);
    setIsCapturingReturn(false);
    setReturnMeterLevel(0);
    setReturnPeakDb(-60);
  }, []);

  useEffect(() => {
    return () => {
      if (takeTimerRef.current !== null) window.clearInterval(takeTimerRef.current);
      stopReturnMonitor();
      if (importedMaster?.url) URL.revokeObjectURL(importedMaster.url);
      if (capturedReturnMaster?.url) URL.revokeObjectURL(capturedReturnMaster.url);
    };
  }, [stopReturnMonitor]);

  // Start live VU monitoring on the selected External DAW Return Bus
  const startReturnMonitor = useCallback(async (): Promise<MediaStream | null> => {
    try {
      if (monitorStreamRef.current && isMonitoringReturn) {
        return monitorStreamRef.current;
      }
      const constraints: MediaStreamConstraints = {
        audio: {
          deviceId:
            config.returnInputDeviceId && config.returnInputDeviceId !== 'default'
              ? { exact: config.returnInputDeviceId }
              : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 2,
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      monitorStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      monitorCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);

      const data = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!monitorStreamRef.current) return;
        analyser.getFloatTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const abs = Math.abs(data[i]);
          if (abs > peak) peak = abs;
        }
        const db = peak > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(peak))) : -60;
        const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
        setReturnPeakDb(Math.round(db));
        setReturnMeterLevel(pct);
        monitorRafRef.current = requestAnimationFrame(tick);
      };
      setIsMonitoringReturn(true);
      monitorRafRef.current = requestAnimationFrame(tick);
      void scanAudioDevices(false);
      return stream;
    } catch (err: any) {
      onNotify({
        type: 'err',
        text: err?.message || 'Could not open selected External DAW Return audio input bus.',
      });
      return null;
    }
  }, [config.returnInputDeviceId, isMonitoringReturn, onNotify, scanAudioDevices]);

  // Capture the stereo audio coming back from the External DAW into a studio WAV
  const startReturnBusCapture = useCallback(async () => {
    const stream = await startReturnMonitor();
    if (!stream) return;

    returnChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 256000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) returnChunksRef.current.push(ev.data);
    };
    recorder.onstop = async () => {
      setIsCapturingReturn(false);
      const rawBlob = new Blob(returnChunksRef.current, { type: mimeType });
      if (rawBlob.size < 512) return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const decodeCtx = new AudioCtx();
        const arrBuf = await rawBlob.arrayBuffer();
        const decoded = await decodeCtx.decodeAudioData(arrBuf);
        await decodeCtx.close().catch(() => {});
        const wavBlob = encodeAudioBufferToWavBlob(decoded);
        const peaks = extractWaveformPeaks(decoded, 160);
        const fileName = `${sessionBaseName}-ExternalDAW-Return.wav`;
        setCapturedReturnMaster((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            blob: wavBlob,
            buffer: decoded,
            fileName,
            peaks,
            url: URL.createObjectURL(wavBlob),
          };
        });
        onNotify({
          type: 'ok',
          text: `Captured External DAW stereo return (${formatSec(decoded.duration)}) as WAV! Ready to send to Video Studio or Mini-DAW.`,
        });
      } catch {
        onNotify({ type: 'err', text: 'Could not decode captured External DAW return stream.' });
      }
    };

    returnRecorderRef.current = recorder;
    recorder.start(250);
    setIsCapturingReturn(true);
  }, [onNotify, sessionBaseName, startReturnMonitor]);

  const stopReturnBusCapture = useCallback(() => {
    if (returnRecorderRef.current && returnRecorderRef.current.state !== 'inactive') {
      try {
        returnRecorderRef.current.stop();
      } catch {}
    }
  }, []);

  // Transport actions (MIDI + Phone-Video Sync Clock + Optional 2-Pop + Optional Return Bus Record)
  const handleTransport = async (action: 'play' | 'record' | 'stop' | 'rewind') => {
    const engine = midiEngineRef.current;

    if (action === 'record') {
      const startedAt = Date.now();
      if (config.playSyncClapOnRecord) {
        void playLiveSyncClapPulse(config.cueOutputDeviceId);
      }
      if (engine && midiConnected && config.midiOutputId) {
        const res = engine.sendTransport('record', config);
        setLastMidiLog(res.detail);
      } else {
        setLastMidiLog('Phone-Video Sync Clock stamped (connect a MIDI port to also trigger your DAW automatically).');
      }
      if (selectedSession && !jamModeActive) {
        await onStampDawSyncClock(startedAt);
      }
      if (config.autoRecordReturnBus && !isCapturingReturn) {
        await startReturnBusCapture();
      }
      setTransportState('recording');
      setTakeElapsedSec(0);
      if (takeTimerRef.current !== null) window.clearInterval(takeTimerRef.current);
      takeTimerRef.current = window.setInterval(() => {
        setTakeElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
      return;
    }

    if (action === 'play') {
      if (engine && midiConnected && config.midiOutputId) {
        const res = engine.sendTransport('play', config);
        setLastMidiLog(res.detail);
      } else {
        setLastMidiLog('Connect a MIDI Output port first to trigger Play in your external DAW.');
      }
      setTransportState('playing');
      return;
    }

    if (action === 'stop') {
      if (takeTimerRef.current !== null) {
        window.clearInterval(takeTimerRef.current);
        takeTimerRef.current = null;
      }
      if (engine && midiConnected && config.midiOutputId) {
        const res = engine.sendTransport('stop', config);
        setLastMidiLog(res.detail);
      }
      if (isCapturingReturn) {
        stopReturnBusCapture();
      }
      setTransportState('stopped');
      return;
    }

    if (action === 'rewind') {
      if (engine && midiConnected && config.midiOutputId) {
        const res = engine.sendTransport('rewind', config);
        setLastMidiLog(res.detail);
      }
      setTakeElapsedSec(0);
    }
  };

  // Export stems & sync-clap WAV for drag-and-drop into External DAW
  const handleDownloadSyncClap = async () => {
    setIsExportingClap(true);
    try {
      const wav = await generateSyncClapWavBlob(config.bpm);
      triggerBlobDownload(wav, `${sessionBaseName}-SyncClap-2Pop-${config.bpm}BPM.wav`);
      onNotify({
        type: 'ok',
        text: `Downloaded 48kHz 2-Pop Sync-Clap WAV (${config.bpm} BPM). Drop it at 0:00:00 in ${activeProfile.name}.`,
      });
    } catch {
      onNotify({ type: 'err', text: 'Failed to generate Sync-Clap WAV.' });
    } finally {
      setIsExportingClap(false);
    }
  };

  const handleDownloadAudioBuffer = (buffer: AudioBuffer, fileName: string) => {
    const wav = encodeAudioBufferToWavBlob(buffer);
    triggerBlobDownload(wav, fileName);
    onNotify({ type: 'ok', text: `Exported "${fileName}" for your external DAW.` });
  };

  const handleDownloadSessionNotes = () => {
    const lines = [
      `ShowDrive External DAW Session Sheet`,
      `====================================`,
      `Project: ${sessionBaseName}`,
      selectedSession ? `Artist / Band: ${selectedSession.bandName}` : `Mode: Live Jam Mode`,
      selectedSession ? `Singer: ${selectedSession.singerName}` : '',
      selectedSession ? `Song Title: ${selectedSession.songTitle}` : '',
      `Target DAW: ${activeProfile.name}`,
      `Tempo: ${config.bpm} BPM`,
      `Phone Video Auto-Sync Offset: ${videoOffsetMs >= 0 ? '+' : ''}${videoOffsetMs} ms`,
      `Calibrated Loopback Latency Offset: ${config.latencyOffsetMs >= 0 ? '+' : ''}${config.latencyOffsetMs} ms`,
      selectedSession?.dawTakeStartedAtMs
        ? `Last DAW Record Stamp (UTC): ${new Date(selectedSession.dawTakeStartedAtMs).toISOString()}`
        : '',
      ``,
      `Instructions:`,
      `1. Place exported backing track & Sync-Clap WAV at bar 1 (0:00:00).`,
      `2. Export finished stereo mix as 44.1kHz or 48kHz WAV.`,
      `3. Drop your finished WAV into ShowDrive -> External DAW Bridge -> Step 4 to auto-sync with phone video & deliver.`,
    ].filter(Boolean);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, `${sessionBaseName}-Session-Notes.txt`);
  };

  // Re-import finished external DAW master file (.wav, .mp3, .flac, .m4a, .aiff)
  const processImportedMasterFile = async (file: File) => {
    setIsDecodingImport(true);
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      await ctx.close().catch(() => {});

      const wavBlob = file.name.toLowerCase().endsWith('.wav')
        ? file
        : encodeAudioBufferToWavBlob(decoded);
      const peaks = extractWaveformPeaks(decoded, 180);
      const cleanName = file.name.toLowerCase().endsWith('.wav')
        ? file.name
        : `${file.name.replace(/\.[^.]+$/, '')}.wav`;

      setImportedMaster((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          blob: wavBlob,
          buffer: decoded,
          fileName: cleanName,
          peaks,
          url: URL.createObjectURL(wavBlob),
          sizeMb: wavBlob.size / (1024 * 1024),
        };
      });

      onNotify({
        type: 'ok',
        text: `Loaded external DAW master "${cleanName}" (${formatSec(decoded.duration)}, ${(wavBlob.size / (1024 * 1024)).toFixed(1)} MB). Send it to Video Studio or Mini-DAW below.`,
      });
    } catch {
      onNotify({
        type: 'err',
        text: 'Could not decode audio file. Please export a standard WAV, MP3, FLAC, or M4A from your DAW.',
      });
    } finally {
      setIsDecodingImport(false);
    }
  };

  const allAvailableStems = useMemo(() => {
    const items: ExternalDawStemEntry[] = [];
    if (backingBuffer) {
      items.push({
        id: 'backing',
        label: 'Session Backing Track',
        buffer: backingBuffer,
        fileName: `${sessionBaseName}-BackingTrack.wav`,
      });
    }
    if (vocalBuffer) {
      items.push({
        id: 'vocal',
        label: 'Recorded Stage Vocal',
        buffer: vocalBuffer,
        fileName: `${sessionBaseName}-StageVocal.wav`,
      });
    }
    return [...items, ...extraStems];
  }, [backingBuffer, vocalBuffer, extraStems, sessionBaseName]);

  const activeMasterReady = importedMaster || capturedReturnMaster;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 bg-slate-950/70">
      {/* TOP BAR: WORKFLOW HEADER & SESSION CONTEXT */}
      <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/50 via-slate-900 to-slate-950 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0">
            <FileAudio className="w-4 h-4 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                DAW .WAV Uploader &amp; OBS Studio Sync
              </h3>
              {selectedSession && !jamModeActive ? (
                <span className="text-[11px] font-semibold text-cyan-300 truncate">
                  Active Session: {selectedSession.bandName} — {selectedSession.songTitle}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-amber-300">
                  Live Jam Mode: {jamTitle}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Keep your DAW (Mixcraft 10, Pro Tools, Ableton, etc.) completely separate — no virtual MIDI drivers needed. Drop your finished <strong>.WAV</strong> here and let <strong>Video Studio Auto-Sync</strong> match it to your video, or capture your DAW + cameras locked together through <strong>OBS Studio</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center gap-1.5 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              Video Offset:{' '}
              <strong className="text-cyan-300 tabular-nums">
                {videoOffsetMs >= 0 ? '+' : ''}
                {videoOffsetMs}ms
              </strong>
            </span>
          </div>
          {hasPhoneVideo ? (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[10px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1 whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              Video Ready for Sync
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-400 whitespace-nowrap">
              Ready for Video File / Phone / URL
            </span>
          )}
        </div>
      </div>

      {/* PRIMARY WORKFLOWS: 1) SEPARATE DAW .WAV UPLOADER  +  2) OBS STUDIO ALL-IN-ONE CAPTURE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT (5 COLS): UPLOAD FINISHED DAW WAV MASTER + OPTIONAL STEM EXPORT */}
        <div className="xl:col-span-5 flex flex-col gap-3">
          <div className="rounded-xl border border-emerald-500/35 bg-slate-900/85 p-3.5 flex flex-col gap-3">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                Option 1 • Separate DAW (No Virtual Drivers Needed)
              </div>
              <h4 className="text-sm font-black text-white">
                Upload Finished DAW Master (.WAV) → Video Auto-Sync
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Record in Mixcraft 10 or any DAW separately, export your stereo .WAV, and drop it here. Send it to <strong>Video Studio</strong> and click <strong>Auto-Sync Audio &amp; Video</strong> — even if the camera started earlier or later.
              </p>
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void processImportedMasterFile(file);
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition flex flex-col items-center justify-center gap-1.5 ${
                isDraggingFile
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : 'border-slate-700 hover:border-emerald-500/60 bg-slate-950/70'
              }`}
            >
              <input
                type="file"
                accept=".wav,.mp3,.flac,.m4a,.aiff,.ogg,audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processImportedMasterFile(file);
                  e.target.value = '';
                }}
              />
              <Upload className="w-6 h-6 text-emerald-400" />
              <div className="text-xs font-bold text-white">
                {isDecodingImport
                  ? 'Decoding DAW Master...'
                  : 'Drop Finished DAW .WAV Here or Click to Browse'}
              </div>
              <div className="text-[10px] text-slate-400">
                Supports .WAV (44.1 / 48kHz), .MP3, .FLAC, .M4A, .AIFF
              </div>
            </label>

            {activeMasterReady && (
              <div className="rounded-xl bg-slate-950 border border-emerald-500/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileAudio className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-black text-emerald-200 truncate">
                        {activeMasterReady.fileName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {formatSec(activeMasterReady.buffer.duration)} •{' '}
                        {(activeMasterReady.blob.size / (1024 * 1024)).toFixed(1)} MB •{' '}
                        {importedMaster ? 'Uploaded DAW Master' : 'Captured Return Bus'}
                      </div>
                    </div>
                  </div>
                  <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>

                <div className="h-10 rounded-lg bg-slate-900 border border-slate-800 px-1.5 flex items-center gap-[1px] overflow-hidden">
                  {activeMasterReady.peaks.map((pk, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-emerald-400/80 rounded-full min-w-[1px]"
                      style={{ height: `${Math.max(8, Math.round(pk * 100))}%` }}
                    />
                  ))}
                </div>

                <audio controls src={activeMasterReady.url} className="w-full h-8" />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onImportExternalMaster({
                        blob: activeMasterReady.blob,
                        audioBuffer: activeMasterReady.buffer,
                        fileName: activeMasterReady.fileName,
                        latencyOffsetMs: config.latencyOffsetMs,
                        targetView: 'video_studio',
                      })
                    }
                    className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5 transition"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Open in Video Studio &amp; Auto-Sync
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onImportExternalMaster({
                        blob: activeMasterReady.blob,
                        audioBuffer: activeMasterReady.buffer,
                        fileName: activeMasterReady.fileName,
                        latencyOffsetMs: config.latencyOffsetMs,
                        targetView: 'daw',
                      })
                    }
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-200 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 transition"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Load into Mini-DAW
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Export Session Stems & Optional 2-Pop Sync Clap */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 flex flex-col gap-2.5">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                Session Stems &amp; Optional Sync Slate
              </div>
              <h4 className="text-xs font-black text-white">
                Download Backing Tracks or 2-Pop Slate for Your DAW
              </h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isExportingClap}
                onClick={() => void handleDownloadSyncClap()}
                className="px-3 py-2 rounded-xl bg-amber-950/40 hover:bg-amber-900/50 border border-amber-500/40 text-left transition cursor-pointer flex items-center justify-between gap-2 disabled:opacity-50"
              >
                <div>
                  <div className="text-[11px] font-black text-amber-200">
                    2-Pop Sync-Clap WAV
                  </div>
                  <div className="text-[10px] text-amber-300/70">
                    Optional count-in ({config.bpm} BPM)
                  </div>
                </div>
                <Download className="w-4 h-4 text-amber-300 shrink-0" />
              </button>
              <button
                type="button"
                onClick={handleDownloadSessionNotes}
                className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-left transition cursor-pointer flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[11px] font-bold text-slate-200">Session Notes (.txt)</div>
                  <div className="text-[10px] text-slate-400">Artist, BPM &amp; offset info</div>
                </div>
                <Download className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
            {allAvailableStems.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {allAvailableStems.map((stem) => (
                  <div
                    key={stem.id}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">{stem.label}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {formatSec(stem.buffer.duration)} • {stem.buffer.sampleRate} Hz
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadAudioBuffer(stem.buffer, stem.fileName)}
                      className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold text-cyan-200 cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      WAV
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT (7 COLS): OBS STUDIO ALL-IN-ONE CAPTURE (DAW AUDIO + CAMERAS LOCKED TOGETHER) */}
        <div className="xl:col-span-7 rounded-xl border border-cyan-500/35 bg-slate-900/75 p-3.5 space-y-3">
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
              Option 2 • Recommended for Live Shows (Zero Sync Drift)
            </div>
            <h4 className="text-sm font-black text-white">
              Run Your DAW + Cameras Through OBS Studio
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
              Add Mixcraft 10 (via <strong>Application Audio Capture</strong> or your audio interface) + your stage cameras in OBS Studio so video &amp; DAW audio record locked together from frame 1. Control OBS recording/scenes right here, then drop the finished OBS video into <strong>Video Studio</strong> for branding &amp; client link delivery.
            </p>
          </div>
          <ObsStudioPanel />
        </div>
      </div>

      {/* OPTIONAL COLLAPSED ADVANCED SECTION: DIRECT VIRTUAL MIDI & LOOPBACK BRIDGE */}
      <details className="rounded-xl border border-slate-800 bg-slate-900/50 group">
        <summary className="px-3.5 py-2.5 text-xs font-bold text-slate-400 hover:text-slate-200 cursor-pointer flex items-center justify-between list-none select-none">
          <span className="inline-flex items-center gap-2">
            <Cable className="w-3.5 h-3.5 text-indigo-400" />
            <span>Optional Advanced: Direct Virtual MIDI &amp; Loopback Audio Bridge (macOS IAC / Windows LoopBe)</span>
          </span>
          <ChevronDown className="w-4 h-4 text-slate-500 group-open:rotate-180 transition-transform" />
        </summary>
        <div className="p-3 pt-1 grid grid-cols-1 xl:grid-cols-2 gap-3 border-t border-slate-800/80">
          {/* STEP 1: MIDI TRANSPORT & PHONE-VIDEO CLOCK SYNC */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-indigo-300">
                  Advanced • MIDI Transport Sync
                </div>
                <h4 className="text-sm font-black text-white">
                  Web MIDI DAW Transport &amp; Phone-Video Sync
                </h4>
            </div>
            <button
              type="button"
              onClick={() => void handleConnectMidi()}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1.5 border ${
                midiConnected
                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200 hover:bg-emerald-900/50'
                  : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400 text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {midiConnected ? 'Rescan MIDI' : 'Connect MIDI'}
            </button>
          </div>

          {midiError && (
            <div className="px-2.5 py-2 rounded-lg bg-amber-950/50 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>{midiError}</span>
            </div>
          )}

          {midiConnected && midiOutputs.length === 0 && !midiError && (
            <div className="px-2.5 py-2 rounded-lg bg-amber-950/50 border border-amber-500/40 text-[11px] text-amber-100 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <div className="font-bold text-amber-200">
                  No virtual MIDI port detected yet (this is why your DAW isn&apos;t linked yet)
                </div>
                <p className="text-amber-100/90 mt-0.5 leading-snug">
                  <strong>Windows:</strong> Open <strong>loopMIDI</strong> from your Start Menu, type{' '}
                  <code className="px-1 rounded bg-black/40 text-cyan-300">ShowDrive MIDI</code>, and click{' '}
                  <strong>+</strong> (loopMIDI installs with 0 ports until you add one). Then click{' '}
                  <strong>Rescan MIDI</strong> above.
                </p>
              </div>
            </div>
          )}

          {/* DAW Profile + Protocol Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Target External DAW
              </label>
              <select
                value={config.dawProfileId}
                onChange={(e) => {
                  const id = e.target.value as ExternalDawProfileId;
                  const prof = EXTERNAL_DAW_PROFILES.find((p) => p.id === id);
                  updateConfig({
                    dawProfileId: id,
                    protocol: prof?.recommendedProtocol || config.protocol,
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                {EXTERNAL_DAW_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Sync Protocol
              </label>
              <select
                value={config.protocol}
                onChange={(e) =>
                  updateConfig({ protocol: e.target.value as MidiTransportProtocol })
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                <option value="mackie_mcu">
                  Mackie Control (MCU) — Best for Mixcraft 10 / FL / Studio One
                </option>
                <option value="mmc_clock">
                  MMC (SysEx) + MIDI Clock {midiConnected && !midiSysex ? '(SysEx off -> Realtime)' : ''}
                </option>
                <option value="realtime_clock">MIDI Realtime (Start/Stop + 24 PPQN Clock)</option>
                <option value="midi_cc">Custom MIDI CC (MIDI Learn)</option>
              </select>
            </div>
          </div>

          {/* MIDI Ports & Tempo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                MIDI Out → DAW
              </label>
              <select
                value={config.midiOutputId}
                onChange={(e) => updateConfig({ midiOutputId: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white cursor-pointer"
              >
                <option value="">
                  {midiConnected
                    ? midiOutputs.length === 0
                      ? 'No MIDI outputs detected'
                      : 'Select virtual MIDI port...'
                    : 'Click "Connect MIDI" first'}
                </option>
                {midiOutputs.map((port) => (
                  <option key={port.id} value={port.id}>
                    {port.isVirtualBridge ? '[Bridge] ' : ''}
                    {port.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                MIDI In ← DAW (Auto-Stamp)
              </label>
              <select
                value={config.midiInputId}
                onChange={(e) => updateConfig({ midiInputId: e.target.value })}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white cursor-pointer"
              >
                <option value="">Off (ShowDrive is Master)</option>
                {midiInputs.map((port) => (
                  <option key={port.id} value={port.id}>
                    {port.isVirtualBridge ? '[Bridge] ' : ''}
                    {port.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Session BPM
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={40}
                  max={240}
                  value={config.bpm}
                  onChange={(e) =>
                    updateConfig({ bpm: Math.max(40, Math.min(240, Number(e.target.value) || 120)) })
                  }
                  className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white"
                />
                <label className="flex items-center gap-1 text-[10px] text-slate-300 whitespace-nowrap cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.sendMidiClock}
                    onChange={(e) => updateConfig({ sendMidiClock: e.target.checked })}
                    className="accent-indigo-500"
                  />
                  Clock
                </label>
              </div>
            </div>
          </div>

          {/* Custom MIDI CC Learn Controls */}
          {config.protocol === 'midi_cc' && (
            <div className="p-2.5 rounded-lg bg-slate-950/90 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  MIDI Learn CC Mapping (Click "Learn" while your DAW is in MIDI Map mode)
                </span>
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <span>Ch</span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={config.midiChannel}
                    onChange={(e) =>
                      updateConfig({
                        midiChannel: Math.max(1, Math.min(16, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-11 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[10px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'ccRecord', label: 'REC CC', val: config.ccRecord },
                    { key: 'ccPlay', label: 'PLAY CC', val: config.ccPlay },
                    { key: 'ccStop', label: 'STOP CC', val: config.ccStop },
                    { key: 'ccRewind', label: 'ZERO CC', val: config.ccRewind },
                  ] as const
                ).map((item) => (
                  <div key={item.key} className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={127}
                      value={item.val}
                      onChange={(e) =>
                        updateConfig({
                          [item.key]: Math.max(0, Math.min(127, Number(e.target.value) || 0)),
                        } as Partial<ExternalDawBridgeConfig>)
                      }
                      className="w-12 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] font-mono text-white"
                      title={item.label}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!midiConnected || !config.midiOutputId) {
                          onNotify({ type: 'err', text: 'Connect and select a MIDI Output port first.' });
                          return;
                        }
                        midiEngineRef.current?.sendCc(
                          config.midiOutputId,
                          config.midiChannel,
                          item.val,
                          127
                        );
                        setLastMidiLog(`Sent MIDI Learn pulse: CC #${item.val} (Ch ${config.midiChannel})`);
                      }}
                      className="flex-1 px-1.5 py-1 rounded bg-slate-800 hover:bg-indigo-600 text-[10px] font-bold text-slate-200 hover:text-white cursor-pointer transition truncate"
                    >
                      Learn {item.label.replace(' CC', '')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Master Transport Bar */}
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTransport('rewind')}
                className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer flex items-center gap-1"
                title="Rewind External DAW to 0:00:00"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                0:00
              </button>

              <button
                type="button"
                onClick={() => void handleTransport('play')}
                className={`px-3 py-2 rounded-lg border text-xs font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5 transition ${
                  transportState === 'playing'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-900 hover:bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                }`}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Play DAW
              </button>

              <button
                type="button"
                onClick={() => void handleTransport('record')}
                className={`flex-1 min-w-[180px] px-3 py-2 rounded-lg border text-xs font-black uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5 transition ${
                  transportState === 'recording'
                    ? 'bg-rose-600 border-rose-400 text-white shadow-lg shadow-rose-600/30'
                    : 'bg-rose-950/70 hover:bg-rose-600 border-rose-500/60 text-rose-100'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${transportState === 'recording' ? 'animate-pulse' : ''}`} />
                {transportState === 'recording'
                  ? `Recording DAW (${formatSec(takeElapsedSec)})`
                  : 'REC DAW + Stamp Phone Sync'}
              </button>

              <button
                type="button"
                onClick={() => void handleTransport('stop')}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-black uppercase tracking-wider text-slate-200 cursor-pointer flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.playSyncClapOnRecord}
                  onChange={(e) => updateConfig({ playSyncClapOnRecord: e.target.checked })}
                  className="accent-cyan-500"
                />
                <span>Fire 1kHz 2-Pop Sync Clap on REC</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.autoRecordReturnBus}
                  onChange={(e) => updateConfig({ autoRecordReturnBus: e.target.checked })}
                  className="accent-rose-500"
                />
                <span>Also record Loopback Return Bus</span>
              </label>
            </div>

            <div className="text-[11px] font-mono text-cyan-300/90 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 truncate">
              {lastMidiLog}
            </div>
          </div>

          {/* Collapsible DAW-specific Quick Setup Guide */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/60">
            <button
              type="button"
              onClick={() => setShowSetupGuide((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-left text-[11px] font-bold text-slate-200 hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-indigo-400" />
                Quick Setup for {activeProfile.name}
              </span>
              {showSetupGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showSetupGuide && (
              <div className="px-3 pb-2.5 space-y-1.5 border-t border-slate-800/80 pt-2">
                <div className="text-[10px] text-indigo-300 font-semibold">
                  macOS: {activeProfile.macDriverTip}
                </div>
                <div className="text-[10px] text-cyan-300 font-semibold">
                  Windows: {activeProfile.windowsDriverTip}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300 pt-1">
                  {activeProfile.setupSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* STEP 2: VIRTUAL LOOPBACK AUDIO BUS ROUTER & LIVE RETURN CAPTURE */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                Step 2 • Audio Loopback Bus
              </div>
              <h4 className="text-sm font-black text-white">
                Loopback Return Bus, Latency Offset &amp; Live Capture
              </h4>
            </div>
            <button
              type="button"
              onClick={() => void scanAudioDevices(true)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Scan Buses
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                <Mic2 className="w-3 h-3 text-cyan-400" />
                External DAW Stereo Return (Input)
              </label>
              <select
                value={config.returnInputDeviceId}
                onChange={(e) => {
                  if (isMonitoringReturn) stopReturnMonitor();
                  updateConfig({ returnInputDeviceId: e.target.value });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white cursor-pointer"
              >
                <option value="default">System Default Audio Input</option>
                {audioInputDevices.map((dev, idx) => {
                  const cat = classifyAudioDevice(dev.label);
                  const prefix =
                    cat === 'loopback' ? '[Loopback] ' : cat === 'interface' ? '[Interface] ' : '';
                  return (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {prefix}
                      {dev.label || `Audio Input ${idx + 1}`}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                <Headphones className="w-3 h-3 text-amber-400" />
                Sync-Clap / Cue Output Bus
              </label>
              <select
                value={config.cueOutputDeviceId}
                onChange={(e) => updateConfig({ cueOutputDeviceId: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white cursor-pointer"
              >
                <option value="default">System Default Output</option>
                {audioOutputDevices.map((dev, idx) => {
                  const cat = classifyAudioDevice(dev.label);
                  const prefix =
                    cat === 'loopback' ? '[Loopback] ' : cat === 'interface' ? '[Interface] ' : '';
                  return (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {prefix}
                      {dev.label || `Audio Output ${idx + 1}`}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Live Loopback VU Meter & Return Bus Capture Controls */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                Live DAW Return Bus Signal
              </span>
              <span className="font-mono text-xs text-cyan-300">
                {isMonitoringReturn ? `${returnPeakDb} dBFS` : 'Standby'}
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  returnPeakDb > -3
                    ? 'bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500'
                    : 'bg-gradient-to-r from-cyan-500 to-emerald-400'
                }`}
                style={{ width: `${returnMeterLevel}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isMonitoringReturn) stopReturnMonitor();
                  else void startReturnMonitor();
                }}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                  isMonitoringReturn
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {isMonitoringReturn ? 'Stop Signal Meter' : 'Test / Meter Return Bus'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isCapturingReturn) stopReturnBusCapture();
                  else void startReturnBusCapture();
                }}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1.5 ${
                  isCapturingReturn
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : 'bg-rose-950/60 hover:bg-rose-600 border-rose-500/50 text-rose-100'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isCapturingReturn ? 'animate-pulse' : ''}`} />
                {isCapturingReturn ? 'Stop & Save Return WAV' : 'Capture DAW Return Live'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void playLiveSyncClapPulse(config.cueOutputDeviceId);
                  onNotify({ type: 'ok', text: 'Fired 1kHz 2-Pop Sync Clap pulse to Cue Output Bus.' });
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-amber-300 cursor-pointer"
              >
                Fire 2-Pop Test
              </button>
            </div>
          </div>

          {/* Latency Calibration */}
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-white">
                  Loopback / Interface Latency Calibration
                </div>
                <p className="text-[10px] text-slate-400">
                  Compensate for virtual driver or DAW buffer delay when syncing against phone video.
                </p>
              </div>
              <span className="font-mono text-xs font-black text-amber-300 shrink-0">
                {config.latencyOffsetMs >= 0 ? '+' : ''}
                {config.latencyOffsetMs} ms
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={-500}
                max={500}
                step={5}
                value={config.latencyOffsetMs}
                onChange={(e) => updateConfig({ latencyOffsetMs: Number(e.target.value) })}
                className="flex-1 accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => updateConfig({ latencyOffsetMs: 0 })}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateVideoOffsetMs(videoOffsetMs + config.latencyOffsetMs);
                  onNotify({
                    type: 'ok',
                    text: `Applied ${config.latencyOffsetMs >= 0 ? '+' : ''}${config.latencyOffsetMs}ms latency calibration to Video Studio sync offset.`,
                  });
                }}
                className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[10px] font-bold text-amber-200 cursor-pointer whitespace-nowrap"
              >
                Apply to Video Sync
              </button>
            </div>
          </div>
        </div>
        </div>
      </details>
    </div>
  );
};
