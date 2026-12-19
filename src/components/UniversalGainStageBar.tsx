import React, { useEffect, useRef, useState } from 'react';
import {
  LOUDNESS_TARGETS,
  LoudnessTargetPreset,
  NormalizationPreferences,
  loadNormalizationPrefs,
  subscribeToNormalizationPrefs,
  updateNormalizationPrefs,
} from '../utils/audio/volumeNormalizationEngine';
import { SlidersHorizontal, ShieldCheck, RotateCcw, ChevronDown, RefreshCw } from 'lucide-react';
import { autopilotAudioEngine } from '../utils/audio/audio';

export const UniversalGainStageBar: React.FC = () => {
  const [prefs, setPrefs] = useState<NormalizationPreferences>(() => loadNormalizationPrefs());
  const [open, setOpen] = useState(false);
  const [audioWokenNotice, setAudioWokenNotice] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeToNormalizationPrefs(setPrefs);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const targetCfg = LOUDNESS_TARGETS[prefs.targetPreset] || LOUDNESS_TARGETS.standard_14;
  const formattedRoomTrim =
    prefs.roomTrimDb > 0 ? `+${prefs.roomTrimDb.toFixed(1)} dB` : `${prefs.roomTrimDb.toFixed(1)} dB`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
          prefs.enabled
            ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300 hover:bg-emerald-950'
            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
        }`}
        title="Universal Room Gain Staging across Karaoke, DJ Dual Decks, VDJ, Ambient Filler, and Stage Outputs"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>
          Room Sound: {prefs.enabled ? targetCfg.shortLabel : 'OFF'}
          {prefs.enabled && prefs.roomTrimDb !== 0 ? ` (${formattedRoomTrim})` : ''}
        </span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl p-4 space-y-4 z-50">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-neutral-800">
            <div>
              <div className="text-xs font-semibold text-white">Universal Room Gain Staging</div>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Levels Karaoke, DJ Deck A &amp; B, VDJ video, Ambient Filler, and Stage audio to one consistent room loudness.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateNormalizationPrefs({ enabled: !prefs.enabled })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                prefs.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              {prefs.enabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Room LUFS Target */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-neutral-400 font-medium">Room Target Loudness</span>
              <span className="font-mono tabular-nums text-emerald-300">
                {prefs.enabled ? targetCfg.shortLabel : 'Bypassed'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(LOUDNESS_TARGETS) as LoudnessTargetPreset[]).map((key) => {
                const preset = LOUDNESS_TARGETS[key];
                const active = prefs.targetPreset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!prefs.enabled}
                    onClick={() => updateNormalizationPrefs({ targetPreset: key })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                    title={preset.label}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Universal Room Trim */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-neutral-400 font-medium">Global Room Trim</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums text-white">{formattedRoomTrim}</span>
                {prefs.roomTrimDb !== 0 && (
                  <button
                    type="button"
                    onClick={() => updateNormalizationPrefs({ roomTrimDb: 0 })}
                    className="p-0.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                    title="Reset room trim to 0.0 dB"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={-6}
              max={6}
              step={0.5}
              value={prefs.roomTrimDb}
              disabled={!prefs.enabled}
              onChange={(e) => updateNormalizationPrefs({ roomTrimDb: Number(e.target.value) })}
              className="w-full h-1.5 accent-emerald-500 cursor-pointer disabled:opacity-40"
              aria-label="Global Room Trim in decibels"
            />
          </div>

          {/* Brickwall Safety Limiter */}
          <div className="pt-3 border-t border-neutral-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-neutral-300">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>Brickwall Peak Limiter (-2 dB)</span>
            </div>
            <button
              type="button"
              disabled={!prefs.enabled}
              onClick={() => updateNormalizationPrefs({ limiterEnabled: !prefs.limiterEnabled })}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-40 ${
                prefs.limiterEnabled
                  ? 'bg-cyan-600/20 border border-cyan-500/40 text-cyan-300'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400'
              }`}
            >
              {prefs.limiterEnabled ? 'ACTIVE' : 'OFF'}
            </button>
          </div>

          {/* 1-Click Audio Wake & Gain Bus Re-Sync */}
          <div className="pt-3 border-t border-neutral-800 flex items-center justify-between gap-2">
            <span className="text-[11px] text-neutral-400">
              {audioWokenNotice ? 'Audio engines resumed & re-synced' : 'HDMI / sleep audio drop?'}
            </span>
            <button
              type="button"
              onClick={() => {
                try {
                  const AudioCtx =
                    window.AudioContext ||
                    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
                  if (AudioCtx) {
                    const probe = new AudioCtx();
                    probe.resume().finally(() => {
                      probe.close().catch(() => {});
                    });
                  }
                  // Re-broadcast current gain preferences to every mounted player & Stage TV
                  updateNormalizationPrefs({ ...prefs });
                  // Re-apply ambient filler gain if active
                  if (autopilotAudioEngine.isPlaying()) {
                    autopilotAudioEngine.setFillerVolume(0.55);
                  }
                } catch {}
                setAudioWokenNotice(true);
                window.setTimeout(() => setAudioWokenNotice(false), 2500);
              }}
              className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Resume suspended Web Audio engines and re-sync loudness across all decks and stage outputs"
            >
              <RefreshCw className="w-3 h-3 text-emerald-400" />
              <span>Wake Audio</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
