import { encodeAudioBufferToWavBlob } from '../audio/wavEncoder';

export type ExternalDawProfileId =
  | 'mixcraft'
  | 'ableton'
  | 'logic'
  | 'pro_tools'
  | 'reaper'
  | 'studio_one'
  | 'fl_studio'
  | 'cubase'
  | 'custom';

export type MidiTransportProtocol = 'mackie_mcu' | 'mmc_clock' | 'realtime_clock' | 'midi_cc';

export interface ExternalDawProfile {
  id: ExternalDawProfileId;
  name: string;
  recommendedProtocol: MidiTransportProtocol;
  macDriverTip: string;
  windowsDriverTip: string;
  setupSteps: string[];
}

export const EXTERNAL_DAW_PROFILES: ExternalDawProfile[] = [
  {
    id: 'mixcraft',
    name: 'Mixcraft 10 Pro Studio',
    recommendedProtocol: 'mackie_mcu',
    macDriverTip: 'Windows-only DAW (use Windows booth PC with loopMIDI + VB-Cable)',
    windowsDriverTip: 'Audio: VB-Cable / ASIO Interface • MIDI: loopMIDI (create a port with "+")',
    setupSteps: [
      'Open loopMIDI on Windows, type "ShowDrive MIDI" at the bottom, and click "+" (loopMIDI starts with 0 ports until you add one). Then click "Rescan MIDI" here.',
      'In Mixcraft 10 Pro Studio, open File → Preferences → Control Surfaces, click "Add New", pick "Mackie Control", and set Input to your loopMIDI port (or use Mix → Edit MIDI Control Surface Settings with Custom MIDI CC Learn).',
      'For live return audio: set Mixcraft 10 output (or a Send/Monitor bus) to "CABLE Input (VB-Audio Virtual Cable)", then select "CABLE Output" in Step 2 here—or mix down a WAV in Mixcraft and drop it in Step 4.',
    ],
  },
  {
    id: 'ableton',
    name: 'Ableton Live',
    recommendedProtocol: 'midi_cc',
    macDriverTip: 'Audio: BlackHole 2ch / Loopback • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'Audio: VB-Cable / VoiceMeeter • MIDI: loopMIDI Port',
    setupSteps: [
      'Open Live Settings → Link, Tempo & MIDI and enable Track + Sync + Remote on your virtual MIDI port.',
      'Click MIDI (top-right) in Live, click Record / Play / Stop, then click the matching MIDI Learn buttons below.',
      'Set Live Master Audio Output to your loopback bus (or export a stereo WAV master and drop it in Step 4).',
    ],
  },
  {
    id: 'logic',
    name: 'Logic Pro',
    recommendedProtocol: 'mmc_clock',
    macDriverTip: 'Audio: BlackHole 2ch / Loopback • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'macOS only — use IAC Driver + BlackHole 2ch',
    setupSteps: [
      'Open Project Settings → Synchronization → MIDI and enable "Listen to MIDI Machine Control (MMC) Input".',
      'Select IAC Driver Bus 1 as MIDI Output below so ShowDrive Play / Record / Stop drives Logic directly.',
      'Route Logic Stereo Out to BlackHole 2ch (or bounce stereo WAV and drop into Step 4 for video sync).',
    ],
  },
  {
    id: 'pro_tools',
    name: 'Pro Tools',
    recommendedProtocol: 'mmc_clock',
    macDriverTip: 'Audio: Pro Tools Audio Bridge / BlackHole • MIDI: IAC Driver',
    windowsDriverTip: 'Audio: Pro Tools Aux I/O / VB-Cable • MIDI: loopMIDI',
    setupSteps: [
      'Open Setup → Peripherals → Machine Control and enable MIDI Machine Control Remote (Slave) on your virtual MIDI port.',
      'Arm your vocal/band tracks in Pro Tools and select MMC + Clock protocol below.',
      'Use Pro Tools Aux I/O or bounce a 48kHz WAV mix and drop it into Step 4 to combine with phone video.',
    ],
  },
  {
    id: 'reaper',
    name: 'REAPER',
    recommendedProtocol: 'mmc_clock',
    macDriverTip: 'Audio: BlackHole 2ch / Loopback • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'Audio: ReaRoute ASIO / VB-Cable • MIDI: loopMIDI Port',
    setupSteps: [
      'Open Preferences → MIDI Devices and enable your virtual MIDI port for Input + Control.',
      'Right-click the Play button in REAPER → External Timecode Sync → enable MMC, or map CC via Actions List.',
      'Send REAPER Master to your loopback bus to capture live, or render WAV and re-import in Step 4.',
    ],
  },
  {
    id: 'studio_one',
    name: 'Studio One',
    recommendedProtocol: 'mmc_clock',
    macDriverTip: 'Audio: BlackHole 2ch / Loopback • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'Audio: VB-Cable / VoiceMeeter • MIDI: loopMIDI Port',
    setupSteps: [
      'Open Studio One → External Devices → Add New Control Surface (MMC / Mackie Control) receiving from your virtual MIDI port.',
      'Arm your tracks and select MMC + Clock below to sync Record/Stop with ShowDrive phone video.',
      'Route Main Out to your loopback bus or export a WAV mix and drop it into Step 4.',
    ],
  },
  {
    id: 'fl_studio',
    name: 'FL Studio',
    recommendedProtocol: 'midi_cc',
    macDriverTip: 'Audio: BlackHole 2ch • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'Audio: FL Studio ASIO + VB-Cable • MIDI: loopMIDI Port',
    setupSteps: [
      'Open Options → MIDI Settings, select your virtual MIDI Input port, and click Enable (Controller type: Mackie Control Universal or generic).',
      'Use MIDI Realtime Clock or MIDI Learn CC below to drive Play/Record/Stop cleanly.',
      'Export stereo WAV (24-bit or 16-bit) and drop it into Step 4 for lip-synced Video Studio delivery.',
    ],
  },
  {
    id: 'cubase',
    name: 'Cubase / Nuendo',
    recommendedProtocol: 'mmc_clock',
    macDriverTip: 'Audio: BlackHole 2ch • MIDI: IAC Driver Bus 1',
    windowsDriverTip: 'Audio: VB-Cable / VoiceMeeter • MIDI: loopMIDI Port',
    setupSteps: [
      'Open Transport → Project Synchronization Setup → Machine Control and check "MMC Slave Active" on your virtual MIDI port.',
      'Select MMC + Clock below and press Record + Phone Sync to roll Cubase and stamp ShowDrive video sync together.',
      'Export Audio Mixdown (.wav) and drop it into Step 4 to combine with phone video and deliver to the artist.',
    ],
  },
  {
    id: 'custom',
    name: 'Custom / Any DAW',
    recommendedProtocol: 'realtime_clock',
    macDriverTip: 'Audio: BlackHole / Loopback / USB Interface • MIDI: IAC Driver',
    windowsDriverTip: 'Audio: VB-Cable / VoiceMeeter / USB Interface • MIDI: loopMIDI',
    setupSteps: [
      'Connect your DAW via a virtual MIDI port (IAC Driver on macOS, loopMIDI on Windows) or hardware MIDI cable.',
      'Choose MMC + Clock, MIDI Realtime Clock, or Custom MIDI CC mapping depending on what your DAW supports.',
      'Route audio over a loopback bus to record live, or drag-and-drop your exported stereo WAV master into Step 4.',
    ],
  },
];

export interface ExternalDawBridgeConfig {
  dawProfileId: ExternalDawProfileId;
  protocol: MidiTransportProtocol;
  midiOutputId: string;
  midiInputId: string;
  bpm: number;
  sendMidiClock: boolean;
  playSyncClapOnRecord: boolean;
  autoRecordReturnBus: boolean;
  midiChannel: number; // 1-16
  ccRecord: number;
  ccPlay: number;
  ccStop: number;
  ccRewind: number;
  returnInputDeviceId: string;
  cueOutputDeviceId: string;
  latencyOffsetMs: number;
}

const STORAGE_KEY = 'showdrive_external_daw_bridge_v1';

export const DEFAULT_EXTERNAL_DAW_CONFIG: ExternalDawBridgeConfig = {
  dawProfileId: 'ableton',
  protocol: 'mmc_clock',
  midiOutputId: '',
  midiInputId: '',
  bpm: 120,
  sendMidiClock: true,
  playSyncClapOnRecord: true,
  autoRecordReturnBus: false,
  midiChannel: 1,
  ccRecord: 119,
  ccPlay: 118,
  ccStop: 117,
  ccRewind: 116,
  returnInputDeviceId: 'default',
  cueOutputDeviceId: 'default',
  latencyOffsetMs: 0,
};

export function loadExternalDawConfig(): ExternalDawBridgeConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_EXTERNAL_DAW_CONFIG, ...JSON.parse(raw) };
    }
  } catch {}
  return { ...DEFAULT_EXTERNAL_DAW_CONFIG };
}

export function saveExternalDawConfig(cfg: ExternalDawBridgeConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

export interface MidiPortSummary {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
  isVirtualBridge: boolean;
}

export function isVirtualMidiPortName(name: string): boolean {
  return /(iac|loopmidi|showdrive|mixcraft|virtual|yoke|rearoute|ableton|logic|pro tools|network|rtp|bus|bridge|daw)/i.test(
    name || ''
  );
}

export type AudioBusCategory = 'loopback' | 'interface' | 'system';

export function classifyAudioDevice(label: string): AudioBusCategory {
  const l = label || '';
  if (/(blackhole|loopback|vb-cable|cable input|cable output|voicemeeter|rearoute|jack|soundflower|dante|pro tools audio bridge|aux i\/o|virtual)/i.test(l)) {
    return 'loopback';
  }
  if (/(focusrite|scarlett|presonus|behringer|motu|uad|apollo|rme|ssl|audient|m-audio|steinberg|zoom|tascam|xr18|x32|wing|allen|heath|yamaha|roland|komplete|universal audio|interface|usb audio)/i.test(l)) {
    return 'interface';
  }
  return 'system';
}

export class ExternalDawMidiEngine {
  private midiAccess: MIDIAccess | null = null;
  private sysexGranted = false;
  private clockTimer: number | null = null;
  private activeInputPort: MIDIInput | null = null;

  get isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof (navigator as any).requestMIDIAccess === 'function';
  }

  get hasSysex(): boolean {
    return this.sysexGranted;
  }

  async connect(): Promise<{
    ok: boolean;
    sysex: boolean;
    outputs: MidiPortSummary[];
    inputs: MidiPortSummary[];
    error?: string;
  }> {
    if (!this.isSupported) {
      return {
        ok: false,
        sysex: false,
        outputs: [],
        inputs: [],
        error: 'Web MIDI API is not available in this browser. Use Chrome, Edge, or Opera for direct MIDI transport sync.',
      };
    }

    try {
      this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
      this.sysexGranted = true;
    } catch {
      try {
        this.midiAccess = await navigator.requestMIDIAccess({ sysex: false });
        this.sysexGranted = false;
      } catch (err: any) {
        return {
          ok: false,
          sysex: false,
          outputs: [],
          inputs: [],
          error: err?.message || 'MIDI permission was denied by the browser.',
        };
      }
    }

    return {
      ok: true,
      sysex: this.sysexGranted,
      outputs: this.listOutputs(),
      inputs: this.listInputs(),
    };
  }

  listOutputs(): MidiPortSummary[] {
    if (!this.midiAccess) return [];
    const list: MidiPortSummary[] = [];
    this.midiAccess.outputs.forEach((port) => {
      const name = port.name || `MIDI Output ${port.id}`;
      list.push({
        id: port.id,
        name,
        manufacturer: port.manufacturer || '',
        state: port.state || 'connected',
        isVirtualBridge: isVirtualMidiPortName(name),
      });
    });
    return list.sort((a, b) => Number(b.isVirtualBridge) - Number(a.isVirtualBridge));
  }

  listInputs(): MidiPortSummary[] {
    if (!this.midiAccess) return [];
    const list: MidiPortSummary[] = [];
    this.midiAccess.inputs.forEach((port) => {
      const name = port.name || `MIDI Input ${port.id}`;
      list.push({
        id: port.id,
        name,
        manufacturer: port.manufacturer || '',
        state: port.state || 'connected',
        isVirtualBridge: isVirtualMidiPortName(name),
      });
    });
    return list.sort((a, b) => Number(b.isVirtualBridge) - Number(a.isVirtualBridge));
  }

  onStateChange(cb: () => void): () => void {
    if (!this.midiAccess) return () => {};
    const handler = () => cb();
    this.midiAccess.addEventListener('statechange', handler);
    return () => {
      this.midiAccess?.removeEventListener('statechange', handler);
    };
  }

  private getOutput(portId: string): MIDIOutput | null {
    if (!this.midiAccess || !portId) return null;
    return this.midiAccess.outputs.get(portId) || null;
  }

  sendRaw(portId: string, bytes: number[]): boolean {
    const out = this.getOutput(portId);
    if (!out) return false;
    try {
      out.send(bytes);
      return true;
    } catch {
      return false;
    }
  }

  sendCc(portId: string, channel1To16: number, ccNumber: number, value = 127): boolean {
    const ch = Math.max(0, Math.min(15, Math.round(channel1To16) - 1));
    const cc = Math.max(0, Math.min(127, Math.round(ccNumber)));
    const val = Math.max(0, Math.min(127, Math.round(value)));
    return this.sendRaw(portId, [0xb0 | ch, cc, val]);
  }

  sendMmc(portId: string, command: 'stop' | 'play' | 'rewind' | 'record_strobe' | 'record_exit'): boolean {
    if (!this.sysexGranted) return false;
    const cmdByte: Record<typeof command, number> = {
      stop: 0x01,
      play: 0x02,
      rewind: 0x05,
      record_strobe: 0x06,
      record_exit: 0x07,
    };
    // Universal Real Time SysEx MMC: F0 7F <deviceID=7F all> 06 <cmd> F7
    return this.sendRaw(portId, [0xf0, 0x7f, 0x7f, 0x06, cmdByte[command], 0xf7]);
  }

  startClock(portId: string, bpm: number): void {
    this.stopClock();
    const out = this.getOutput(portId);
    if (!out) return;
    const clampedBpm = Math.max(40, Math.min(240, bpm || 120));
    const pulseMs = 60000 / (clampedBpm * 24);
    this.clockTimer = window.setInterval(() => {
      try {
        out.send([0xf8]); // MIDI Timing Clock (24 PPQN)
      } catch {}
    }, pulseMs);
  }

  stopClock(): void {
    if (this.clockTimer !== null) {
      window.clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  sendMcuTransport(portId: string, action: 'play' | 'record' | 'stop' | 'rewind'): boolean {
    // Standard Mackie Control Universal (MCU) Transport Note-On messages on Channel 1:
    // Rewind = 91 (0x5B), Stop = 93 (0x5D), Play = 94 (0x5E), Record = 95 (0x5F)
    const noteMap: Record<typeof action, number> = {
      rewind: 91,
      stop: 93,
      play: 94,
      record: 95,
    };
    const note = noteMap[action];
    const pressed = this.sendRaw(portId, [0x90, note, 0x7f]);
    if (pressed) {
      window.setTimeout(() => {
        this.sendRaw(portId, [0x90, note, 0x00]);
      }, 60);
    }
    return pressed;
  }

  sendTransport(
    action: 'play' | 'record' | 'stop' | 'rewind',
    config: ExternalDawBridgeConfig
  ): { sent: boolean; detail: string } {
    const out = this.getOutput(config.midiOutputId);
    if (!out) {
      return { sent: false, detail: 'No MIDI output port selected.' };
    }

    if (config.protocol === 'mackie_mcu') {
      const ok = this.sendMcuTransport(config.midiOutputId, action);
      if (action === 'play' || action === 'record') {
        if (config.sendMidiClock) this.startClock(config.midiOutputId, config.bpm);
      } else if (action === 'stop') {
        this.stopClock();
      }
      return {
        sent: ok,
        detail: ok
          ? `Sent Mackie Control (MCU) ${action.toUpperCase()} → ${out.name}`
          : 'Failed to send Mackie Control (MCU) transport command.',
      };
    }

    if (config.protocol === 'midi_cc') {
      const ccMap = {
        record: config.ccRecord,
        play: config.ccPlay,
        stop: config.ccStop,
        rewind: config.ccRewind,
      };
      const ok = this.sendCc(config.midiOutputId, config.midiChannel, ccMap[action], 127);
      if (action === 'play' || action === 'record') {
        if (config.sendMidiClock) this.startClock(config.midiOutputId, config.bpm);
      } else if (action === 'stop') {
        this.stopClock();
      }
      return {
        sent: ok,
        detail: ok
          ? `Sent MIDI CC #${ccMap[action]} (Ch ${config.midiChannel}) → ${out.name}`
          : 'Failed to send MIDI CC.',
      };
    }

    if (config.protocol === 'mmc_clock') {
      let sentAny = false;
      if (action === 'record') {
        if (this.sysexGranted) {
          sentAny = this.sendMmc(config.midiOutputId, 'record_strobe') || sentAny;
        }
        sentAny = this.sendRaw(config.midiOutputId, [0xfa]) || sentAny; // MIDI Start
        if (config.sendMidiClock) this.startClock(config.midiOutputId, config.bpm);
      } else if (action === 'play') {
        if (this.sysexGranted) {
          sentAny = this.sendMmc(config.midiOutputId, 'play') || sentAny;
        }
        sentAny = this.sendRaw(config.midiOutputId, [0xfa]) || sentAny;
        if (config.sendMidiClock) this.startClock(config.midiOutputId, config.bpm);
      } else if (action === 'stop') {
        this.stopClock();
        if (this.sysexGranted) {
          sentAny = this.sendMmc(config.midiOutputId, 'record_exit') || sentAny;
          sentAny = this.sendMmc(config.midiOutputId, 'stop') || sentAny;
        }
        sentAny = this.sendRaw(config.midiOutputId, [0xfc]) || sentAny; // MIDI Stop
      } else if (action === 'rewind') {
        if (this.sysexGranted) {
          sentAny = this.sendMmc(config.midiOutputId, 'rewind') || sentAny;
        }
        sentAny = this.sendRaw(config.midiOutputId, [0xf2, 0x00, 0x00]) || sentAny; // Song Position Pointer 0
      }

      return {
        sent: sentAny,
        detail: sentAny
          ? `Sent ${this.sysexGranted ? 'MMC + Realtime' : 'Realtime'} ${action.toUpperCase()} → ${out.name}`
          : 'MIDI port rejected message.',
      };
    }

    // realtime_clock
    let ok = false;
    if (action === 'play' || action === 'record') {
      ok = this.sendRaw(config.midiOutputId, [0xfa]);
      if (config.sendMidiClock) this.startClock(config.midiOutputId, config.bpm);
    } else if (action === 'stop') {
      this.stopClock();
      ok = this.sendRaw(config.midiOutputId, [0xfc]);
    } else if (action === 'rewind') {
      ok = this.sendRaw(config.midiOutputId, [0xf2, 0x00, 0x00]);
    }
    return {
      sent: ok,
      detail: ok ? `Sent MIDI Realtime ${action.toUpperCase()} → ${out.name}` : 'Failed to send MIDI Realtime.',
    };
  }

  attachInboundTransportListener(
    inputPortId: string,
    config: ExternalDawBridgeConfig,
    onEvent: (action: 'play' | 'record' | 'stop') => void
  ): void {
    this.detachInboundListener();
    if (!this.midiAccess || !inputPortId) return;
    const input = this.midiAccess.inputs.get(inputPortId);
    if (!input) return;

    input.onmidimessage = (ev: MIDIMessageEvent) => {
      const data = ev.data;
      if (!data || data.length === 0) return;
      const status = data[0];

      // MIDI Realtime Start / Continue / Stop
      if (status === 0xfa || status === 0xfb) {
        onEvent('play');
        return;
      }
      if (status === 0xfc) {
        onEvent('stop');
        return;
      }
      // MMC SysEx inbound: F0 7F <id> 06 <cmd> F7
      if (status === 0xf0 && data.length >= 6 && data[1] === 0x7f && data[3] === 0x06) {
        if (data[4] === 0x06) onEvent('record');
        else if (data[4] === 0x02) onEvent('play');
        else if (data[4] === 0x01) onEvent('stop');
        return;
      }
      // Mackie Control Universal (MCU) inbound transport notes (Ch 1: 93=Stop, 94=Play, 95=Record)
      if ((status & 0xf0) === 0x90 && data.length >= 3 && data[2] >= 64) {
        const note = data[1];
        if (note === 95) {
          onEvent('record');
          return;
        }
        if (note === 94) {
          onEvent('play');
          return;
        }
        if (note === 93) {
          onEvent('stop');
          return;
        }
      }
      // Custom CC inbound
      if ((status & 0xf0) === 0xb0 && data.length >= 3 && data[2] >= 64) {
        const ch = (status & 0x0f) + 1;
        if (ch !== config.midiChannel) return;
        const cc = data[1];
        if (cc === config.ccRecord) onEvent('record');
        else if (cc === config.ccPlay) onEvent('play');
        else if (cc === config.ccStop) onEvent('stop');
      }
    };
    this.activeInputPort = input;
  }

  detachInboundListener(): void {
    if (this.activeInputPort) {
      this.activeInputPort.onmidimessage = null;
      this.activeInputPort = null;
    }
  }

  dispose(): void {
    this.stopClock();
    this.detachInboundListener();
  }
}

/**
 * Generates a studio 48kHz 16-bit PCM WAV 2-Pop / Sync-Clap Count-In file.
 * Contains 4 count-in clicks at `bpm` followed by a sharp 1kHz 1-frame (33ms) 2-pop spike
 * so engineers can align an external DAW timeline with ShowDrive phone video to the millisecond.
 */
export async function generateSyncClapWavBlob(bpm = 120): Promise<Blob> {
  const safeBpm = Math.max(40, Math.min(240, bpm || 120));
  const beatSec = 60 / safeBpm;
  const sampleRate = 48000;
  const totalSec = Math.max(4.0, beatSec * 5 + 0.5);
  const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);

  // 4 metronome count-in clicks
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + i * beatSec;
    const osc = offline.createOscillator();
    const gain = offline.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 0 ? 1500 : 900;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.45, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(gain);
    gain.connect(offline.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  // Broadcast 1kHz 2-pop transient at exact downbeat (beat 5)
  const popTime = 0.25 + 4 * beatSec;
  const popOsc = offline.createOscillator();
  const popGain = offline.createGain();
  popOsc.type = 'sine';
  popOsc.frequency.value = 1000;
  popGain.gain.setValueAtTime(0.0001, popTime);
  popGain.gain.linearRampToValueAtTime(0.85, popTime + 0.001);
  popGain.gain.setValueAtTime(0.85, popTime + 0.032);
  popGain.gain.linearRampToValueAtTime(0.0001, popTime + 0.034);
  popOsc.connect(popGain);
  popGain.connect(offline.destination);
  popOsc.start(popTime);
  popOsc.stop(popTime + 0.04);

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWavBlob(rendered);
}

/**
 * Fires a brief live 1kHz 2-pop sync transient out of the selected output bus (`setSinkId` when supported)
 * so both the external DAW and the singer's phone camera capture the exact sync spike.
 */
export async function playLiveSyncClapPulse(cueOutputDeviceId?: string): Promise<void> {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx = new AudioCtx();
  const now = ctx.currentTime + 0.02;

  const dest =
    cueOutputDeviceId &&
    cueOutputDeviceId !== 'default' &&
    typeof ctx.createMediaStreamDestination === 'function'
      ? ctx.createMediaStreamDestination()
      : null;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 1000;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.75, now + 0.002);
  gain.gain.setValueAtTime(0.75, now + 0.035);
  gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
  osc.connect(gain);

  let sinkEl: HTMLAudioElement | null = null;
  if (dest) {
    gain.connect(dest);
    sinkEl = new Audio();
    sinkEl.srcObject = dest.stream;
    if (typeof (sinkEl as any).setSinkId === 'function') {
      await (sinkEl as any).setSinkId(cueOutputDeviceId).catch(() => {});
    }
    await sinkEl.play().catch(() => {});
  } else {
    gain.connect(ctx.destination);
  }

  osc.start(now);
  osc.stop(now + 0.06);

  window.setTimeout(() => {
    if (sinkEl) {
      sinkEl.pause();
      sinkEl.srcObject = null;
    }
    void ctx.close().catch(() => {});
  }, 220);
}
