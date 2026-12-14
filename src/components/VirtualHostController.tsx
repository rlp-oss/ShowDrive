import React, { useState } from 'react';
import { VirtualHostConfig } from '../types';
import { Mic, Radio, Sparkles, Volume2, Wand2, Power, Settings2, Play, Check } from 'lucide-react';
import { soundEngine } from '../utils/audio';

interface VirtualHostControllerProps {
  virtualHostConfig: VirtualHostConfig;
  autopilotEnabled: boolean;
  onUpdateConfig: (config: Partial<VirtualHostConfig>) => void;
  onTriggerCue: (cueType: string, customText?: string) => void;
  isHost?: boolean;
}

export const VirtualHostController: React.FC<VirtualHostControllerProps> = ({
  virtualHostConfig,
  autopilotEnabled,
  onUpdateConfig,
  onTriggerCue,
  isHost = false,
}) => {
  const [customText, setCustomText] = useState('');
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleToggleActive = () => {
    const next = !virtualHostConfig.enabled;
    onUpdateConfig({ enabled: next });
    soundEngine.play(next ? 'ding' : 'buzzer');
  };

  const handleBroadcastCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim()) return;

    setIsBroadcasting(true);
    onTriggerCue('custom', customText.trim());
    soundEngine.play('scratch');
    setTimeout(() => {
      setIsBroadcasting(false);
      setCustomText('');
    }, 1200);
  };

  return (
    <div className="bg-neutral-900 border-2 border-fuchsia-500/30 rounded-3xl p-5 shadow-2xl space-y-5 relative overflow-hidden">
      {/* Background glow atmosphere */}
      <div className="absolute -top-16 -right-16 w-48 h-48 bg-fuchsia-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-lg transition ${
            virtualHostConfig.enabled
              ? 'bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-amber-500 shadow-fuchsia-600/30 animate-pulse'
              : 'bg-neutral-800 text-neutral-400'
          }`}>
            <Mic className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-white font-display uppercase tracking-wide">
                Virtual Host &amp; MC
              </h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                virtualHostConfig.enabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-neutral-800 text-neutral-400 border border-neutral-700'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${virtualHostConfig.enabled ? 'bg-emerald-400 animate-ping' : 'bg-neutral-500'}`} />
                {virtualHostConfig.enabled ? 'MC ACTIVE' : 'MC INACTIVE'}
              </span>
              {autopilotEnabled && virtualHostConfig.enabled && (
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[9px] font-mono font-bold">
                  AUTOPILOT SYNCED
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400">
              Audible introductions for new singers, songs, trivia &amp; venue specials with sidechain music ducking
            </p>
          </div>
        </div>

        {/* Action Toggles */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-neutral-700 transition cursor-pointer"
            title="Configure Persona &amp; Voice Settings"
          >
            <Settings2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleToggleActive}
            className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-md ${
              virtualHostConfig.enabled
                ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-fuchsia-500/30'
                : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700'
            }`}
          >
            <Power className="w-4 h-4" />
            {virtualHostConfig.enabled ? 'Host: ON' : 'Host: OFF'}
          </button>
        </div>
      </div>

      {/* Quick Cue Trigger Buttons */}
      <div className="space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
          Trigger Audible Host Cues (Live On The Fly):
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            onClick={() => onTriggerCue('singer_call')}
            className="py-2 px-2.5 rounded-xl bg-neutral-950/80 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 hover:border-amber-500/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>🎤</span>
            <span className="truncate">Call Singer</span>
          </button>

          <button
            onClick={() => onTriggerCue('song_intro')}
            className="py-2 px-2.5 rounded-xl bg-neutral-950/80 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 hover:border-fuchsia-500/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>🎶</span>
            <span className="truncate">Song Intro</span>
          </button>

          <button
            onClick={() => onTriggerCue('song_outro')}
            className="py-2 px-2.5 rounded-xl bg-neutral-950/80 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 hover:border-emerald-500/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>👏</span>
            <span className="truncate">Hype Outro</span>
          </button>

          <button
            onClick={() => onTriggerCue('trivia_start')}
            className="py-2 px-2.5 rounded-xl bg-neutral-950/80 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 hover:border-cyan-500/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>⚡</span>
            <span className="truncate">Trivia Start</span>
          </button>

          <button
            onClick={() => onTriggerCue('venue_ad')}
            className="py-2 px-2.5 rounded-xl bg-neutral-950/80 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 hover:border-orange-500/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer col-span-2 sm:col-span-1"
          >
            <span>🍸</span>
            <span className="truncate">Drink Special</span>
          </button>
        </div>
      </div>

      {/* Custom Spoken Announcement Input */}
      <form onSubmit={handleBroadcastCustom} className="flex gap-2">
        <input
          type="text"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Speak custom DJ host announcement over the crowd..."
          className="flex-1 p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500"
        />
        <button
          type="submit"
          disabled={!customText.trim() || isBroadcasting}
          className="py-2 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md transition disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Radio className="w-3.5 h-3.5" />
          <span>{isBroadcasting ? 'Speaking...' : 'Speak Now'}</span>
        </button>
      </form>

      {/* Expandable Virtual Host Configuration Settings */}
      {showSettings && (
        <div className="p-4 rounded-2xl bg-neutral-950/90 border border-neutral-800 space-y-4 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <span className="text-xs font-black uppercase text-fuchsia-400 flex items-center gap-1.5">
              <Settings2 className="w-4 h-4" /> Virtual Host Voice Persona &amp; Trigger Options
            </span>
            <span className="text-[10px] text-neutral-400 font-mono">
              Autopilot begins speaking immediately when active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Persona Selector */}
            <div>
              <label className="text-[11px] font-bold text-neutral-300 block mb-1">
                DJ Persona:
              </label>
              <select
                value={virtualHostConfig.voicePersona}
                onChange={(e) =>
                  onUpdateConfig({ voicePersona: e.target.value as VirtualHostConfig['voicePersona'] })
                }
                className="w-full p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-fuchsia-500 cursor-pointer"
              >
                <option value="hype_mc">⚡ Hype Club Festival MC (Puck)</option>
                <option value="smooth_lounge">🎷 Smooth Speakeasy Lounge Host (Kore)</option>
                <option value="radio_dj">📻 Top-40 Punchy Radio DJ (Zephyr)</option>
                <option value="rock_announcer">🎸 Arena Rock Stadium Announcer (Fenrir)</option>
              </select>
            </div>

            {/* Voice Pitch Model */}
            <div>
              <label className="text-[11px] font-bold text-neutral-300 block mb-1">
                Audible Speech Engine:
              </label>
              <select
                value={virtualHostConfig.voiceName}
                onChange={(e) => onUpdateConfig({ voiceName: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-fuchsia-500 cursor-pointer font-mono"
              >
                <option value="Puck">Voice: Puck (Charismatic, energetic tenor)</option>
                <option value="Kore">Voice: Kore (Warm, rich resonant host)</option>
                <option value="Zephyr">Voice: Zephyr (Crisp, modern dynamic broadcast)</option>
                <option value="Fenrir">Voice: Fenrir (Deep, commanding announcer)</option>
                <option value="Charon">Voice: Charon (Calm, authoritative master of ceremonies)</option>
              </select>
            </div>
          </div>

          {/* Automatic Cue Switches */}
          <div className="pt-2 border-t border-neutral-900 space-y-2">
            <span className="text-[10px] uppercase font-bold text-neutral-400 block">
              Automatic Audible Event Cues (Triggered by Autopilot Rotation):
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.speakOnSingerCall}
                  onChange={(e) => onUpdateConfig({ speakOnSingerCall: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Calling Singer to Mic</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.speakOnSongStart}
                  onChange={(e) => onUpdateConfig({ speakOnSongStart: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Song Start Intro</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.speakOnSongEnd}
                  onChange={(e) => onUpdateConfig({ speakOnSongEnd: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Song Finished Outro</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.speakOnTriviaStart}
                  onChange={(e) => onUpdateConfig({ speakOnTriviaStart: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Trivia Contest Start</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.speakOnAdBreak}
                  onChange={(e) => onUpdateConfig({ speakOnAdBreak: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Venue Ad Specials</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs cursor-pointer text-neutral-300">
                <input
                  type="checkbox"
                  checked={virtualHostConfig.useLyriaStingers}
                  onChange={(e) => onUpdateConfig({ useLyriaStingers: e.target.checked })}
                  className="accent-fuchsia-500 w-4 h-4 rounded cursor-pointer"
                />
                <span>Lyria Musical Stings</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Last Announcement Banner */}
      {virtualHostConfig.lastAnnouncementText && (
        <div className="p-3 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 truncate">
            <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-ping shrink-0" />
            <span className="text-neutral-400 font-mono text-[11px] truncate">
              Last Cue: <span className="text-white font-medium">"{virtualHostConfig.lastAnnouncementText}"</span>
            </span>
          </div>
          <span className="text-[10px] text-fuchsia-400 font-mono shrink-0 ml-2">
            Auto-ducks music 80%
          </span>
        </div>
      )}
    </div>
  );
};
