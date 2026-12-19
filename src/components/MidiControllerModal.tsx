/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Sliders,
  Radio,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Zap,
  Activity,
  Layers,
  RotateCcw,
  Download,
  Upload,
  Cpu,
  Volume2,
  Music,
  Gamepad2,
  Mic,
  Plus,
  Play,
} from 'lucide-react';
import {
  MidiControllerPreset,
  MidiControllerPresetId,
  MidiMappingRule,
  MidiControlAction,
  ConnectedMidiDevice,
} from '../types';
import {
  midiControllerEngine,
  MIDI_CONTROLLER_PRESETS,
  MidiPacketEvent,
} from '../utils/integrations/midiControllerEngine';
import { soundEngine } from '../utils/audio/audio';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';

interface MidiControllerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExecuteMidiAction?: (action: MidiControlAction, value: number) => void;
  isEmbedded?: boolean;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
}

export const MidiControllerModal: React.FC<MidiControllerModalProps> = ({
  isOpen,
  onClose,
  onExecuteMidiAction,
  isEmbedded = false,
  currentModalId = 'midi_controller',
  onNavigateModal,
  availableModals,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<MidiControllerPresetId>(
    midiControllerEngine.getCurrentPreset().id
  );
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [connectedDevices, setConnectedDevices] = useState<ConnectedMidiDevice[]>(
    midiControllerEngine.getConnectedDevices()
  );
  const [lastPacket, setLastPacket] = useState<MidiPacketEvent | null>(null);
  const [packetHistory, setPacketHistory] = useState<MidiPacketEvent[]>([]);
  const [learningAction, setLearningAction] = useState<MidiControlAction | null>(null);
  const [initStatusMessage, setInitStatusMessage] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);

  // Crossfader and volume preview states
  const [previewCrossfader, setPreviewCrossfader] = useState(0.5);
  const [previewDeckAVolume, setPreviewDeckAVolume] = useState(0.85);
  const [previewDeckBVolume, setPreviewDeckBVolume] = useState(0.9);

  // Listen to MIDI engine events
  useEffect(() => {
    if (!isOpen) return;

    // Connect to Web MIDI
    setIsInitializing(true);
    midiControllerEngine.initialize().then((res) => {
      setIsInitializing(false);
      setInitStatusMessage(res.message);
      setConnectedDevices(midiControllerEngine.getConnectedDevices());
    });

    const unsubscribePacket = midiControllerEngine.onPacket((packet) => {
      setLastPacket(packet);
      setPacketHistory((prev) => [packet, ...prev.slice(0, 14)]);

      // Update interactive visual previews
      if (packet.action === 'crossfader') {
        setPreviewCrossfader(packet.normalizedValue);
      } else if (packet.action === 'deck_a_volume') {
        setPreviewDeckAVolume(packet.normalizedValue);
      } else if (packet.action === 'deck_b_volume') {
        setPreviewDeckBVolume(packet.normalizedValue);
      }
    });

    const unsubscribeAction = midiControllerEngine.onAction((action, val) => {
      if (onExecuteMidiAction) {
        onExecuteMidiAction(action, val);
      }
    });

    const interval = setInterval(() => {
      setConnectedDevices(midiControllerEngine.getConnectedDevices());
    }, 2000);

    return () => {
      unsubscribePacket();
      unsubscribeAction();
      clearInterval(interval);
    };
  }, [isOpen, onExecuteMidiAction]);

  if (!isOpen) return null;

  const currentPreset = MIDI_CONTROLLER_PRESETS[selectedPresetId] || MIDI_CONTROLLER_PRESETS.pioneer_ddj_flx4;

  const handleSelectPreset = (presetId: MidiControllerPresetId) => {
    setSelectedPresetId(presetId);
    midiControllerEngine.setPreset(presetId);
    soundEngine.play('ding');
  };

  const handleStartLearn = (action: MidiControlAction) => {
    setLearningAction(action);
    soundEngine.play('drumroll');
    midiControllerEngine.startLearning(action, (rule) => {
      setLearningAction(null);
      soundEngine.play('fanfare');
    });
  };

  const handleCancelLearn = () => {
    midiControllerEngine.cancelLearning();
    setLearningAction(null);
  };

  const filteredMappings = currentPreset.mappings.filter(
    (m) => activeCategory === 'all' || m.category === activeCategory
  );

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title="DJ Hardware & Web MIDI Controller Hub"
      subtitle="Direct tactile control for Pioneer DJ®, Numark®, Hercules®, Denon DJ® rigs, and class-compliant MIDI controllers (independent mapping; not affiliated with hardware manufacturers)"
      icon={<Sliders className="w-4 h-4 text-cyan-400" />}
      modalKey="midi_controller_modal"
      defaultWidth="max-w-4xl"
      currentModalId={currentModalId}
      onNavigateModal={onNavigateModal}
      availableModals={availableModals}
      headerRightExtra={
        <button
          onClick={() => {
            midiControllerEngine.initialize().then((res) => {
              setInitStatusMessage(res.message);
              setConnectedDevices(midiControllerEngine.getConnectedDevices());
            });
          }}
          className="py-1 px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold transition flex items-center gap-1 cursor-pointer mr-1"
          title="Rescan USB MIDI Ports"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Rescan</span>
        </button>
      }
    >
      <div className="space-y-4">

        {/* CONNECTION STATUS & ACTIVE DEVICE BANNER */}
        <div className="px-5 py-3 bg-neutral-950/70 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-3 h-3 rounded-full ${
                connectedDevices.length > 0 ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'
              }`}
            />
            <div className="text-xs">
              <span className="font-bold text-white">
                {connectedDevices.length > 0
                  ? `Connected: ${connectedDevices.map((d) => d.name).join(' + ')}`
                  : 'No Physical MIDI Device Detected'}
              </span>
              <span className="text-[11px] text-neutral-400 block sm:inline sm:ml-2">
                (Standard W3C Web MIDI API • Zero Drivers Required)
              </span>
            </div>
          </div>

          {/* Quick Latency & Packet Badge */}
          {lastPacket && (
            <div className="flex items-center gap-2 text-[10px] font-mono text-cyan-300 bg-cyan-950/50 border border-cyan-800/60 px-2.5 py-1 rounded-xl">
              <Activity className="w-3 h-3 animate-pulse text-cyan-400" />
              <span>Last Packet: Status {lastPacket.statusByte} | Note/CC {lastPacket.data1} | Val {lastPacket.data2}</span>
              {lastPacket.action && <span className="text-amber-400 font-bold">({lastPacket.action})</span>}
            </div>
          )}
        </div>

        {/* MODAL MAIN CONTENT */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          {/* HARDWARE CONTROLLER PRESET SELECTOR */}
          <div className="space-y-2.5">
            <span className="text-xs font-black uppercase text-neutral-400 tracking-wider flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" /> Select Controller Preset
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {(Object.keys(MIDI_CONTROLLER_PRESETS) as MidiControllerPresetId[]).map((pid) => {
                const preset = MIDI_CONTROLLER_PRESETS[pid];
                const isSelected = selectedPresetId === pid;
                return (
                  <button
                    key={pid}
                    onClick={() => handleSelectPreset(pid)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-gradient-to-br from-cyan-950/80 to-blue-950/80 border-cyan-500 shadow-md shadow-cyan-500/20'
                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div>
                      <span className="text-xl block mb-1">{preset.imageIcon}</span>
                      <h4 className="text-xs font-bold text-white leading-tight">{preset.name}</h4>
                    </div>
                    <span
                      className={`text-[9px] font-bold uppercase mt-2 px-1.5 py-0.5 rounded text-center block ${
                        isSelected
                          ? 'bg-cyan-500 text-neutral-950'
                          : 'bg-neutral-900 text-neutral-400 border border-neutral-800'
                      }`}
                    >
                      {isSelected ? 'Active Preset' : preset.brand}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* HARDWARE MIXER & FADER INTERACTIVE PREVIEW */}
          <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Tactile Fader &amp; Crossfader Monitor
              </span>
              <span className="text-[10px] text-neutral-500">Turn hardware faders or drag sliders below</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              {/* Deck A Volume */}
              <div className="space-y-1 text-center">
                <span className="text-[10px] font-bold text-neutral-400 uppercase">Deck A (Background Music)</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={previewDeckAVolume}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setPreviewDeckAVolume(v);
                    if (onExecuteMidiAction) onExecuteMidiAction('deck_a_volume', v);
                  }}
                  className="w-full accent-cyan-500"
                />
                <span className="text-[10px] font-mono text-cyan-400 font-bold">{Math.round(previewDeckAVolume * 100)}%</span>
              </div>

              {/* Crossfader */}
              <div className="space-y-1 text-center">
                <div className="flex justify-between text-[10px] font-bold px-1">
                  <span className="text-cyan-400">Deck A</span>
                  <span className="text-neutral-400 uppercase">Crossfader</span>
                  <span className="text-fuchsia-400">Karaoke (Deck B)</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={previewCrossfader}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setPreviewCrossfader(v);
                    if (onExecuteMidiAction) onExecuteMidiAction('crossfader', v);
                  }}
                  className="w-full accent-fuchsia-500"
                />
                <span className="text-[10px] font-mono text-neutral-400">Center: {(previewCrossfader * 100).toFixed(0)}%</span>
              </div>

              {/* Deck B Volume */}
              <div className="space-y-1 text-center">
                <span className="text-[10px] font-bold text-neutral-400 uppercase">Deck B (Karaoke Lead)</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={previewDeckBVolume}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setPreviewDeckBVolume(v);
                    if (onExecuteMidiAction) onExecuteMidiAction('deck_b_volume', v);
                  }}
                  className="w-full accent-fuchsia-500"
                />
                <span className="text-[10px] font-mono text-fuchsia-400 font-bold">{Math.round(previewDeckBVolume * 100)}%</span>
              </div>
            </div>
          </div>

          {/* ACTIVE PRESET MAPPINGS TABLE WITH MIDI LEARN */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-black uppercase text-neutral-300 tracking-wider">
                  Preset Mappings: {currentPreset.name} ({filteredMappings.length})
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Click "Learn" on any action to bind a button, knob, or pad from your DJ controller
                </p>
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto text-xs">
                {['all', 'deck', 'audio', 'pads', 'karaoke', 'games'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase transition cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-cyan-600 text-white'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Mappings Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {filteredMappings.map((rule) => {
                const isThisLearning = learningAction === rule.action;
                return (
                  <div
                    key={rule.action}
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-3 ${
                      isThisLearning
                        ? 'bg-amber-950/60 border-amber-500 animate-pulse'
                        : 'bg-neutral-950 border-neutral-800/90 hover:border-neutral-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">{rule.name}</span>
                        <span className="px-1.5 py-0.2 rounded bg-neutral-900 text-neutral-400 border border-neutral-800 text-[9px] font-mono uppercase font-bold">
                          {rule.category}
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-0.5 truncate">{rule.description}</p>
                      <div className="flex items-center gap-2 mt-1 text-[9px] font-mono text-neutral-500">
                        <span>Status: {rule.statusByte}</span>
                        <span>•</span>
                        <span>Data1: {rule.data1}</span>
                        <span>•</span>
                        <span>{rule.isContinuous ? 'Continuous (Fader)' : 'Momentary (Button)'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isThisLearning ? (
                        <button
                          onClick={handleCancelLearn}
                          className="px-2.5 py-1 rounded-xl bg-amber-500 text-black text-[10px] font-bold uppercase tracking-wider transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStartLearn(rule.action)}
                          className="px-2.5 py-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer"
                          title="Touch or turn a control on your hardware to bind"
                        >
                          <Zap className="w-3 h-3 text-cyan-400" />
                          <span>Learn</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* REAL-TIME MIDI PACKET MONITOR LOG */}
          <div className="p-3.5 rounded-2xl bg-neutral-950/80 border border-neutral-800 space-y-2">
            <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider flex items-center gap-1.5">
              <Activity className="w-3 h-3 text-cyan-400" /> Live MIDI Packet Sniffer
            </span>
            <div className="max-h-24 overflow-y-auto space-y-1 font-mono text-[10px] text-neutral-400 pr-1">
              {packetHistory.length === 0 ? (
                <p className="text-neutral-600 italic">No incoming MIDI events yet. Turn a knob or press a pad on your controller.</p>
              ) : (
                packetHistory.map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between py-0.5 border-b border-neutral-900 text-neutral-300">
                    <span>{p.device}</span>
                    <span className="text-cyan-400 font-bold">Byte: {p.statusByte}</span>
                    <span className="text-neutral-400">Data1: {p.data1}</span>
                    <span className="text-neutral-400">Val: {p.data2}</span>
                    <span className="text-amber-400 font-bold">{p.action || 'Unmapped'}</span>
                    <span className="text-neutral-600">{new Date(p.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 border-t border-neutral-800 bg-neutral-950 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-neutral-400">
              {connectedDevices.length > 0 ? (
                <span className="text-emerald-400 font-bold">✓ Ready for live performance with hardware controller.</span>
              ) : (
                <span>Connect any USB DJ Controller to take physical tactile command.</span>
              )}
            </p>

            <button
              onClick={onClose}
              className="py-1.5 px-5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer"
            >
              Done
            </button>
          </div>
          <p className="text-[10px] text-neutral-500 leading-relaxed border-t border-neutral-800/80 pt-2">
            All brand names, product names, and controller models are trademarks of their respective owners. ShowDrive is not affiliated with or endorsed by them.
          </p>
        </div>
      </div>
    </DraggableModalWrapper>
  );
};
