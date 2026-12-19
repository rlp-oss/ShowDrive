import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Power,
  Mic2,
  Speaker,
  Sliders,
  Sparkles,
  Video,
  RefreshCw,
  X,
  Guitar,
  Music2,
  Headphones,
  Monitor,
  Camera,
} from 'lucide-react';
import {
  AUDIO_PLUGIN_CATALOG,
  VIDEO_PLUGIN_CATALOG,
  createAudioPlugin,
  createVideoPlugin,
  enumerateStudioDevices,
  type AudioPluginInstance,
  type AudioPluginType,
  type DetectedHardwareDevices,
  type InputInstrumentRole,
  type JamAudioInputChannel,
  type JamAudioOutputBus,
  type JamVideoInputSource,
  type OutputBusRole,
  type VideoPluginInstance,
  type VideoPluginType,
} from '../utils/integrations/jamPatchbayEngine';

export type PatchbayTab = 'inputs' | 'outputs' | 'audio_plugins' | 'video_plugins';

interface JamStudioPatchbayProps {
  open: boolean;
  activeTab: PatchbayTab;
  onTabChange: (tab: PatchbayTab) => void;
  onClose: () => void;
  audioInputs: JamAudioInputChannel[];
  onChangeAudioInputs: React.Dispatch<React.SetStateAction<JamAudioInputChannel[]>>;
  audioOutputs: JamAudioOutputBus[];
  onChangeAudioOutputs: React.Dispatch<React.SetStateAction<JamAudioOutputBus[]>>;
  videoInputs: JamVideoInputSource[];
  onChangeVideoInputs: React.Dispatch<React.SetStateAction<JamVideoInputSource[]>>;
  masterAudioPlugins: AudioPluginInstance[];
  onChangeMasterAudioPlugins: React.Dispatch<React.SetStateAction<AudioPluginInstance[]>>;
  videoPlugins: VideoPluginInstance[];
  onChangeVideoPlugins: React.Dispatch<React.SetStateAction<VideoPluginInstance[]>>;
  onActivateVideoInput: (source: JamVideoInputSource) => void;
}

const ROLE_LABELS: Record<InputInstrumentRole, string> = {
  vocal: 'Vocal Mic',
  guitar: 'Guitar / Amp',
  bass: 'Bass DI',
  drums: 'Drum Overhead / Kit',
  keys: 'Keys / Synth',
  aux: 'Aux / Room Mic',
};

const BUS_LABELS: Record<OutputBusRole, string> = {
  main_pa: 'Main Venue PA',
  stage_monitor: 'Stage Wedge Monitor',
  headphones: 'Host / Engineer Cue',
  stream_bus: 'Broadcast / Sub Bus',
};

export const JamStudioPatchbay: React.FC<JamStudioPatchbayProps> = ({
  open,
  activeTab,
  onTabChange,
  onClose,
  audioInputs,
  onChangeAudioInputs,
  audioOutputs,
  onChangeAudioOutputs,
  videoInputs,
  onChangeVideoInputs,
  masterAudioPlugins,
  onChangeMasterAudioPlugins,
  videoPlugins,
  onChangeVideoPlugins,
  onActivateVideoInput,
}) => {
  const [devices, setDevices] = useState<DetectedHardwareDevices>({
    audioInputs: [],
    audioOutputs: [],
    videoInputs: [],
    sinkIdSupported: false,
  });
  const [scanningDevices, setScanningDevices] = useState(false);

  // Add Input Form State
  const [newInputName, setNewInputName] = useState('Guitar / Stage Line');
  const [newInputRole, setNewInputRole] = useState<InputInstrumentRole>('guitar');
  const [newInputDeviceId, setNewInputDeviceId] = useState('default');

  // Add Video Input Form State
  const [newCamName, setNewCamName] = useState('Stage Cam 2');
  const [newCamDeviceId, setNewCamDeviceId] = useState('');

  // Add Output Form State
  const [newOutputName, setNewOutputName] = useState('Stage Monitor Wedge');
  const [newOutputRole, setNewOutputRole] = useState<OutputBusRole>('stage_monitor');
  const [newOutputDeviceId, setNewOutputDeviceId] = useState('default');

  // Audio Plugin Target ('master' or an input channel id)
  const [pluginTargetId, setPluginTargetId] = useState<string>('master');

  const refreshDevices = useCallback(async (requestPermission = false) => {
    setScanningDevices(true);
    try {
      if (requestPermission && navigator.mediaDevices?.getUserMedia) {
        try {
          const temp = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          temp.getTracks().forEach((t) => t.stop());
        } catch {}
      }
      const found = await enumerateStudioDevices();
      setDevices(found);
      if (found.audioInputs.length > 0 && newInputDeviceId === 'default') {
        setNewInputDeviceId(found.audioInputs[0].deviceId);
      }
      if (found.audioOutputs.length > 0 && newOutputDeviceId === 'default') {
        setNewOutputDeviceId(found.audioOutputs[0].deviceId);
      }
      if (found.videoInputs.length > 0 && !newCamDeviceId) {
        setNewCamDeviceId(found.videoInputs[0].deviceId);
      }
    } finally {
      setScanningDevices(false);
    }
  }, [newInputDeviceId, newOutputDeviceId, newCamDeviceId]);

  useEffect(() => {
    if (open) {
      void refreshDevices(false);
    }
  }, [open, refreshDevices]);

  if (!open) return null;

  const handleAddAudioInput = () => {
    const dev = devices.audioInputs.find((d) => d.deviceId === newInputDeviceId);
    const nextNum = audioInputs.length + 1;
    const label = newInputName.trim() || `${ROLE_LABELS[newInputRole]} ${nextNum}`;
    const nextChannel: JamAudioInputChannel = {
      id: `in_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: label,
      role: newInputRole,
      deviceId: newInputDeviceId || 'default',
      deviceLabel: dev?.label || `Audio Input #${nextNum}`,
      armed: true,
      mute: false,
      solo: false,
      gain: 1.0,
      pan: 0,
      plugins: [createAudioPlugin('rumble_filter')],
      recordedBuffer: null,
      peaks: [],
    };
    onChangeAudioInputs((prev) => [...prev, nextChannel]);
    setNewInputName(`Track ${nextNum + 1}`);
  };

  const handleAddVideoInput = (kind: 'local_cam' | 'screen_capture') => {
    const dev = devices.videoInputs.find((d) => d.deviceId === newCamDeviceId);
    const nextNum = videoInputs.length + 1;
    const source: JamVideoInputSource = {
      id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name:
        kind === 'screen_capture'
          ? `Stage Screen / Lyrics Feed`
          : newCamName.trim() || `Stage Camera ${nextNum}`,
      kind,
      deviceId: kind === 'local_cam' ? newCamDeviceId || 'default' : 'screen',
      deviceLabel:
        kind === 'screen_capture'
          ? 'Display / Stage Screen'
          : dev?.label || `Camera Input #${nextNum}`,
      active: false,
      mirror: false,
    };
    onChangeVideoInputs((prev) => [...prev, source]);
    onActivateVideoInput(source);
    setNewCamName(`Stage Cam ${nextNum + 1}`);
  };

  const handleAddAudioOutput = () => {
    const dev = devices.audioOutputs.find((d) => d.deviceId === newOutputDeviceId);
    const nextNum = audioOutputs.length + 1;
    const nextBus: JamAudioOutputBus = {
      id: `out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newOutputName.trim() || `${BUS_LABELS[newOutputRole]} ${nextNum}`,
      role: newOutputRole,
      deviceId: newOutputDeviceId || 'default',
      deviceLabel: dev?.label || `Hardware Output #${nextNum}`,
      gain: 1.0,
      mute: false,
    };
    onChangeAudioOutputs((prev) => [...prev, nextBus]);
  };

  const targetAudioPlugins: AudioPluginInstance[] =
    pluginTargetId === 'master'
      ? masterAudioPlugins
      : audioInputs.find((c) => c.id === pluginTargetId)?.plugins || [];

  const updateTargetAudioPlugins = (updater: (prev: AudioPluginInstance[]) => AudioPluginInstance[]) => {
    if (pluginTargetId === 'master') {
      onChangeMasterAudioPlugins(updater);
    } else {
      onChangeAudioInputs((prev) =>
        prev.map((ch) => (ch.id === pluginTargetId ? { ...ch, plugins: updater(ch.plugins) } : ch))
      );
    }
  };

  const handleAddAudioPlugin = (type: AudioPluginType) => {
    updateTargetAudioPlugins((prev) => [...prev, createAudioPlugin(type)]);
  };

  const handleAddVideoPlugin = (type: VideoPluginType) => {
    onChangeVideoPlugins((prev) => [...prev, createVideoPlugin(type)]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#090d16] border border-cyan-500/40 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100">
        {/* Top Hardware Rack Header */}
        <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-[#0e1525] via-[#101827] to-[#141422] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                ShowDrive Jam Patchbay &amp; Plug-In Rack
              </h3>
              <p className="text-[10px] text-slate-400">
                Add multi-track inputs, hardware output buses, studio audio DSP plug-ins &amp; live video FX
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void refreshDevices(true)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              title="Scan connected USB audio interfaces, mics, speakers & cameras"
            >
              <RefreshCw className={`w-3 h-3 ${scanningDevices ? 'animate-spin' : ''}`} />
              Scan Hardware
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Patchbay"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Tab Bar */}
        <div className="shrink-0 px-3 py-2 bg-[#0c111d] border-b border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {[
            {
              id: 'inputs' as const,
              label: `Inputs (${audioInputs.length}A / ${videoInputs.length}V)`,
              icon: Mic2,
              accent: 'cyan',
            },
            {
              id: 'outputs' as const,
              label: `Outputs (${audioOutputs.length})`,
              icon: Speaker,
              accent: 'amber',
            },
            {
              id: 'audio_plugins' as const,
              label: `Audio Plug-Ins (${masterAudioPlugins.length})`,
              icon: Music2,
              accent: 'emerald',
            },
            {
              id: 'video_plugins' as const,
              label: `Video Plug-Ins (${videoPlugins.length})`,
              icon: Sparkles,
              accent: 'fuchsia',
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition border ${
                  active
                    ? 'bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 border-white/80 shadow'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
          {/* TAB 1: AUDIO & VIDEO INPUTS */}
          {activeTab === 'inputs' && (
            <div className="space-y-3">
              {/* Add New Audio Input Strip */}
              <div className="p-3 rounded-2xl bg-slate-950 border border-cyan-500/30 space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Guitar className="w-3.5 h-3.5" />
                  Add Multi-Track Audio Input (Mics, Guitars, Bass, Keys, USB Interfaces)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newInputName}
                    onChange={(e) => setNewInputName(e.target.value)}
                    placeholder="Channel Name (e.g. Lead Guitar)"
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <select
                    value={newInputRole}
                    onChange={(e) => setNewInputRole(e.target.value as InputInstrumentRole)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    {Object.entries(ROLE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newInputDeviceId}
                    onChange={(e) => setNewInputDeviceId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="default">System Default Mic / Line-In</option>
                    {devices.audioInputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Audio Input ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAudioInput}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 shadow cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Audio Input
                  </button>
                </div>

                {/* Active Audio Input Channels */}
                <div className="space-y-1.5 pt-1">
                  {audioInputs.map((ch) => (
                    <div
                      key={ch.id}
                      className="p-2.5 rounded-xl bg-[#0c1220] border border-slate-800 flex items-center justify-between gap-2 flex-wrap"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAudioInputs((prev) =>
                              prev.map((c) => (c.id === ch.id ? { ...c, armed: !c.armed } : c))
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer border ${
                            ch.armed
                              ? 'bg-red-600/25 border-red-500 text-red-300'
                              : 'bg-slate-900 border-slate-700 text-slate-500'
                          }`}
                          title="Arm channel for simultaneous jam recording"
                        >
                          {ch.armed ? '● REC ARMED' : 'ARM'}
                        </button>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {ch.name}{' '}
                            <span className="text-[10px] font-normal text-cyan-300">
                              ({ROLE_LABELS[ch.role]})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {ch.deviceLabel} • {ch.plugins.filter((p) => p.enabled).length} FX active
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="text-[10px] text-slate-400 flex items-center gap-1">
                          Vol
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={0.05}
                            value={ch.gain}
                            onChange={(e) =>
                              onChangeAudioInputs((prev) =>
                                prev.map((c) =>
                                  c.id === ch.id ? { ...c, gain: Number(e.target.value) } : c
                                )
                              )
                            }
                            className="w-16 accent-cyan-400"
                          />
                        </label>
                        <label className="text-[10px] text-slate-400 flex items-center gap-1">
                          Pan
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={ch.pan}
                            onChange={(e) =>
                              onChangeAudioInputs((prev) =>
                                prev.map((c) =>
                                  c.id === ch.id ? { ...c, pan: Number(e.target.value) } : c
                                )
                              )
                            }
                            className="w-14 accent-amber-400"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setPluginTargetId(ch.id);
                            onTabChange('audio_plugins');
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold cursor-pointer"
                        >
                          + FX ({ch.plugins.length})
                        </button>
                        {audioInputs.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeAudioInputs((prev) => prev.filter((c) => c.id !== ch.id))
                            }
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-950 text-slate-400 hover:text-red-300 cursor-pointer"
                            title="Remove Input Channel"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Video Input Sources (Stage Cameras / Capture Cards / Screen) */}
              <div className="p-3 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  Add Live Video Inputs (USB Webcams, HDMI Capture Cards, Phone Feeds &amp; Stage Screen)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newCamName}
                    onChange={(e) => setNewCamName(e.target.value)}
                    placeholder="Camera Angle Name"
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <select
                    value={newCamDeviceId}
                    onChange={(e) => setNewCamDeviceId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="">Default Stage Camera</option>
                    {devices.videoInputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Video Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddVideoInput('local_cam')}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Camera Input
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddVideoInput('screen_capture')}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    + Screen Capture
                  </button>
                </div>

                {videoInputs.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                    {videoInputs.map((v) => (
                      <div
                        key={v.id}
                        className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                          v.active
                            ? 'bg-amber-950/35 border-amber-400/60'
                            : 'bg-[#0c1220] border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate flex items-center gap-1.5">
                            <Video className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>{v.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{v.deviceLabel}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onActivateVideoInput(v)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                              v.active
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            }`}
                          >
                            {v.active ? 'LIVE' : 'Switch'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeVideoInputs((prev) => prev.filter((item) => item.id !== v.id))
                            }
                            className="p-1 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: AUDIO OUTPUT BUSES */}
          {activeTab === 'outputs' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Speaker className="w-4 h-4" />
                    Add Hardware Output Bus (Main PA, Stage Monitors, Headphones Cue)
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {devices.sinkIdSupported
                      ? '✓ Multi-Output Hardware Routing Supported'
                      : 'Browser routes all outputs to system default device'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={newOutputName}
                    onChange={(e) => setNewOutputName(e.target.value)}
                    placeholder="Output Name (e.g. Booth Cue)"
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                  <select
                    value={newOutputRole}
                    onChange={(e) => setNewOutputRole(e.target.value as OutputBusRole)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    {Object.entries(BUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newOutputDeviceId}
                    onChange={(e) => setNewOutputDeviceId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  >
                    <option value="default">System Default Output</option>
                    {devices.audioOutputs.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Audio Output ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddAudioOutput}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 shadow cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Output Bus
                  </button>
                </div>

                <div className="space-y-1.5 pt-1">
                  {audioOutputs.map((bus) => (
                    <div
                      key={bus.id}
                      className="p-2.5 rounded-xl bg-[#0c1220] border border-slate-800 flex items-center justify-between gap-2 flex-wrap"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Headphones className="w-4 h-4 text-amber-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {bus.name}{' '}
                            <span className="text-[10px] font-normal text-amber-300">
                              ({BUS_LABELS[bus.role]})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{bus.deviceLabel}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[10px] text-slate-300 flex items-center gap-1.5">
                          Level ({Math.round(bus.gain * 100)}%)
                          <input
                            type="range"
                            min={0}
                            max={1.5}
                            step={0.05}
                            value={bus.gain}
                            onChange={(e) =>
                              onChangeAudioOutputs((prev) =>
                                prev.map((b) =>
                                  b.id === bus.id ? { ...b, gain: Number(e.target.value) } : b
                                )
                              )
                            }
                            className="w-24 accent-amber-400"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAudioOutputs((prev) =>
                              prev.map((b) => (b.id === bus.id ? { ...b, mute: !b.mute } : b))
                            )
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                            bus.mute
                              ? 'bg-red-600/30 text-red-300 border border-red-500/40'
                              : 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {bus.mute ? 'MUTED' : 'ACTIVE'}
                        </button>
                        {audioOutputs.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onChangeAudioOutputs((prev) => prev.filter((b) => b.id !== bus.id))
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: AUDIO PLUG-IN RACK */}
          {activeTab === 'audio_plugins' && (
            <div className="space-y-3">
              {/* Target Selector: Master Bus vs Individual Jam Input Channel */}
              <div className="p-2.5 rounded-2xl bg-slate-950 border border-emerald-500/30 flex items-center justify-between gap-2 flex-wrap">
                <div className="text-[11px] font-black uppercase text-emerald-300">
                  Insert Rack Target:
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPluginTargetId('master')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border ${
                      pluginTargetId === 'master'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    Master Jam Bus ({masterAudioPlugins.length})
                  </button>
                  {audioInputs.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setPluginTargetId(ch.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border ${
                        pluginTargetId === ch.id
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {ch.name} ({ch.plugins.length})
                    </button>
                  ))}
                </div>
              </div>

              {/* Plugin Picker Catalog */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {AUDIO_PLUGIN_CATALOG.map((plug) => (
                  <button
                    key={plug.type}
                    type="button"
                    onClick={() => handleAddAudioPlugin(plug.type)}
                    className="p-2 rounded-xl bg-slate-950 hover:bg-emerald-950/35 border border-slate-800 hover:border-emerald-500/50 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black text-white truncate">{plug.name}</span>
                      <Plus className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    </div>
                    <div className="text-[9px] font-bold uppercase text-cyan-400 mt-0.5">
                      {plug.category}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                      {plug.description}
                    </div>
                  </button>
                ))}
              </div>

              {/* Active Inserted Audio Plugins */}
              <div className="space-y-2">
                {targetAudioPlugins.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950 border border-dashed border-slate-800 text-center text-xs text-slate-500">
                    No audio plug-ins inserted on this bus yet. Click any studio plug-in above to insert it into the real-time signal chain.
                  </div>
                ) : (
                  targetAudioPlugins.map((inst) => {
                    const def = AUDIO_PLUGIN_CATALOG.find((c) => c.type === inst.type);
                    return (
                      <div
                        key={inst.id}
                        className={`p-2.5 rounded-xl border space-y-2 ${
                          inst.enabled
                            ? 'bg-[#0c1421] border-emerald-500/40'
                            : 'bg-slate-950/60 border-slate-800 opacity-65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateTargetAudioPlugins((prev) =>
                                  prev.map((p) =>
                                    p.id === inst.id ? { ...p, enabled: !p.enabled } : p
                                  )
                                )
                              }
                              className={`p-1 rounded-lg cursor-pointer ${
                                inst.enabled
                                  ? 'bg-emerald-500/25 text-emerald-300'
                                  : 'bg-slate-800 text-slate-500'
                              }`}
                              title="Toggle Plug-In Power / Bypass"
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-black text-white">{inst.name}</span>
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-900 text-cyan-300">
                              {def?.category || 'DSP'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateTargetAudioPlugins((prev) =>
                                prev.filter((p) => p.id !== inst.id)
                              )
                            }
                            className="p-1 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                            title="Remove Plug-In"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {def && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {def.controls.map((ctrl) => (
                              <div
                                key={ctrl.key}
                                className="p-1.5 rounded-lg bg-slate-950 border border-slate-800/80 text-[10px]"
                              >
                                <div className="flex justify-between font-bold text-slate-300 mb-1">
                                  <span>{ctrl.label}</span>
                                  <span className="font-mono text-emerald-300">
                                    {inst.params[ctrl.key] ?? def.defaultParams[ctrl.key]}
                                    {ctrl.unit}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={ctrl.min}
                                  max={ctrl.max}
                                  step={ctrl.step}
                                  value={inst.params[ctrl.key] ?? def.defaultParams[ctrl.key]}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    updateTargetAudioPlugins((prev) =>
                                      prev.map((p) =>
                                        p.id === inst.id
                                          ? { ...p, params: { ...p.params, [ctrl.key]: val } }
                                          : p
                                      )
                                    );
                                  }}
                                  className="w-full accent-emerald-400"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 4: VIDEO PLUG-IN RACK */}
          {activeTab === 'video_plugins' && (
            <div className="space-y-3">
              {/* Video Plugin Picker */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {VIDEO_PLUGIN_CATALOG.map((plug) => (
                  <button
                    key={plug.type}
                    type="button"
                    onClick={() => handleAddVideoPlugin(plug.type)}
                    className="p-2 rounded-xl bg-slate-950 hover:bg-fuchsia-950/30 border border-slate-800 hover:border-fuchsia-400/50 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black text-white truncate">{plug.name}</span>
                      <Plus className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    </div>
                    <div className="text-[9px] font-bold uppercase text-amber-300 mt-0.5">
                      {plug.category}
                    </div>
                    <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                      {plug.description}
                    </div>
                  </button>
                ))}
              </div>

              {/* Active Video FX Chain */}
              <div className="space-y-2">
                {videoPlugins.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950 border border-dashed border-slate-800 text-center text-xs text-slate-500">
                    No video FX plug-ins active. Click any plug-in above to apply real-time stage color grading, neon glow, vignette, or live audio-reactive spectrum bars to your Video Studio feed &amp; final render.
                  </div>
                ) : (
                  videoPlugins.map((inst) => {
                    const def = VIDEO_PLUGIN_CATALOG.find((c) => c.type === inst.type);
                    return (
                      <div
                        key={inst.id}
                        className={`p-2.5 rounded-xl border space-y-2 ${
                          inst.enabled
                            ? 'bg-[#120f1f] border-amber-400/40'
                            : 'bg-slate-950/60 border-slate-800 opacity-65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onChangeVideoPlugins((prev) =>
                                  prev.map((p) =>
                                    p.id === inst.id ? { ...p, enabled: !p.enabled } : p
                                  )
                                )
                              }
                              className={`p-1 rounded-lg cursor-pointer ${
                                inst.enabled
                                  ? 'bg-amber-500/25 text-amber-300'
                                  : 'bg-slate-800 text-slate-500'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-black text-white">{inst.name}</span>
                            <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-900 text-amber-300">
                              {def?.category || 'Video FX'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeVideoPlugins((prev) => prev.filter((p) => p.id !== inst.id))
                            }
                            className="p-1 rounded-lg text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {def && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {def.controls.map((ctrl) => (
                              <div
                                key={ctrl.key}
                                className="p-1.5 rounded-lg bg-slate-950 border border-slate-800/80 text-[10px]"
                              >
                                <div className="flex justify-between font-bold text-slate-300 mb-1">
                                  <span>{ctrl.label}</span>
                                  <span className="font-mono text-amber-300">
                                    {inst.params[ctrl.key] ?? def.defaultParams[ctrl.key]}
                                    {ctrl.unit}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={ctrl.min}
                                  max={ctrl.max}
                                  step={ctrl.step}
                                  value={inst.params[ctrl.key] ?? def.defaultParams[ctrl.key]}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    onChangeVideoPlugins((prev) =>
                                      prev.map((p) =>
                                        p.id === inst.id
                                          ? { ...p, params: { ...p.params, [ctrl.key]: val } }
                                          : p
                                      )
                                    );
                                  }}
                                  className="w-full accent-amber-400"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
