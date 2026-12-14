/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Sliders,
  Upload,
  Copy,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  DeckStemsState,
  STEM_LIST,
  StemId,
  StemPresetId,
  applyStemPreset,
  createDefaultDeckStems,
  describeActiveStemMode,
  getEffectiveStemGains,
  isFullMixUnity,
  toggleIsolateStem,
  toggleMuteStem,
} from '../utils/stemSeparationEngine';

interface DeckStemMixerProps {
  deck: 'A' | 'B';
  stems: DeckStemsState;
  onChangeStems: (next: DeckStemsState) => void;
  isLocalWebAudioTrack: boolean;
  hasTrackLoaded: boolean;
  onLoadLocalForStems: () => void;
  onCloneToOppositeDeck: () => void;
}

const QUICK_PRESETS: Array<{ id: StemPresetId; label: string }> = [
  { id: 'full', label: 'Full Mix' },
  { id: 'acapella', label: 'Acapella' },
  { id: 'instrumental', label: 'No Vocals' },
  { id: 'drums_bass', label: 'Drums + Bass' },
  { id: 'melodic', label: 'Gtr + Keys' },
];

export const DeckStemMixer: React.FC<DeckStemMixerProps> = ({
  deck,
  stems,
  onChangeStems,
  isLocalWebAudioTrack,
  hasTrackLoaded,
  onLoadLocalForStems,
  onCloneToOppositeDeck,
}) => {
  const [showFaders, setShowFaders] = useState(false);
  const isA = deck === 'A';
  const unity = isFullMixUnity(stems);
  const effectiveGains = getEffectiveStemGains(stems);
  const anySolo = (Object.keys(stems) as StemId[]).some((id) => stems[id].solo);
  const activeModeLabel = describeActiveStemMode(stems);
  const oppositeDeck = isA ? 'B' : 'A';

  return (
    <div className="bg-neutral-950/90 rounded-xl px-2.5 py-2.5 border border-neutral-800/80 space-y-2">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Layers className={`w-3.5 h-3.5 shrink-0 ${unity ? 'text-neutral-400' : isA ? 'text-cyan-400' : 'text-fuchsia-400'}`} />
          <span className="text-[11px] font-bold text-neutral-200 whitespace-nowrap">
            5-Stem Isolator
          </span>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <span
            className={`text-[10px] font-mono truncate ${
              !isLocalWebAudioTrack
                ? 'text-neutral-500'
                : unity
                  ? 'text-neutral-400'
                  : isA
                    ? 'text-cyan-300 font-semibold'
                    : 'text-fuchsia-300 font-semibold'
            }`}
          >
            {isLocalWebAudioTrack ? activeModeLabel : 'Local audio required'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isLocalWebAudioTrack && hasTrackLoaded && (
            <button
              type="button"
              onClick={onCloneToOppositeDeck}
              className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-semibold text-neutral-300 hover:text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              title={`Duplicate this track to Deck ${oppositeDeck} so you can isolate Vocals on one deck and Beat on the other`}
            >
              <Copy className="w-2.5 h-2.5" />
              <span>Clone → {oppositeDeck}</span>
            </button>
          )}

          <button
            type="button"
            disabled={!isLocalWebAudioTrack}
            onClick={() => setShowFaders((prev) => !prev)}
            className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-semibold text-neutral-300 hover:text-white flex items-center gap-1 transition cursor-pointer disabled:opacity-35 whitespace-nowrap shrink-0"
            title="Show or hide per-stem volume faders"
          >
            <Sliders className="w-2.5 h-2.5" />
            <span>Levels</span>
            {showFaders ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
          </button>

          <button
            type="button"
            disabled={!isLocalWebAudioTrack || unity}
            onClick={() => onChangeStems(createDefaultDeckStems())}
            className="p-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer disabled:opacity-30 shrink-0"
            title="Reset all 5 stems to Full Mix"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Helpful 1-click Local File loader when deck currently holds YouTube/streaming or is empty */}
      {!isLocalWebAudioTrack ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-neutral-900/70 border border-neutral-800/80 text-[11px]">
          <span className="text-neutral-400">
            Load any local MP3, WAV, FLAC, or M4A onto Deck {deck} to isolate Vocals, Bass, Drums, Guitars &amp; Keys in real time.
          </span>
          <button
            type="button"
            onClick={onLoadLocalForStems}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              isA ? 'bg-cyan-600 hover:bg-cyan-500' : 'bg-fuchsia-600 hover:bg-fuchsia-500'
            }`}
          >
            <Upload className="w-3 h-3" />
            <span>Load Local to Deck {deck}</span>
          </button>
        </div>
      ) : (
        <>
          {/* 5 Stem Isolate / Mute Pads */}
          <div className="grid grid-cols-5 gap-1.5">
            {STEM_LIST.map((stem) => {
              const ch = stems[stem.id];
              const effective = effectiveGains[stem.id];
              const isAudible = effective > 0.02;
              const isSoloed = ch.solo && !ch.muted;

              return (
                <div key={stem.id} className="flex flex-col gap-1">
                  {/* Primary Pad: Click to Isolate (Solo / Mute Everything Else) */}
                  <button
                    type="button"
                    onClick={() => onChangeStems(toggleIsolateStem(stems, stem.id))}
                    className={`w-full px-1.5 py-2 rounded-lg border text-center transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                      isSoloed
                        ? stem.accentSolo
                        : isAudible
                          ? `${stem.accentActive} hover:brightness-110`
                          : 'bg-neutral-900/60 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                    }`}
                    title={`Click to isolate ${stem.label} (mutes all other stems). Click again to restore full mix.`}
                  >
                    <span className="text-[11px] font-bold leading-tight whitespace-nowrap">
                      {stem.label}
                    </span>
                    <span className="text-[9px] font-mono uppercase tracking-wider opacity-85 whitespace-nowrap">
                      {isSoloed ? 'Solo' : isAudible ? `${Math.round(effective * 100)}%` : 'Muted'}
                    </span>
                  </button>

                  {/* Secondary Mute / Add Toggle */}
                  <button
                    type="button"
                    onClick={() => onChangeStems(toggleMuteStem(stems, stem.id))}
                    className={`w-full py-1 rounded-md border text-[9px] font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                      !isAudible
                        ? 'bg-red-950/50 border-red-500/40 text-red-300 hover:bg-red-900/50'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                    }`}
                    title={
                      anySolo && !isAudible
                        ? `Add ${stem.label} back into this isolated mix`
                        : isAudible
                          ? `Mute ${stem.label}`
                          : `Unmute ${stem.label}`
                    }
                  >
                    {!isAudible ? (
                      <>
                        <VolumeX className="w-2.5 h-2.5" />
                        <span>{anySolo ? 'Add' : 'Off'}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-2.5 h-2.5" />
                        <span>Mute</span>
                      </>
                    )}
                  </button>

                  {/* Optional Per-Stem Level Slider */}
                  {showFaders && (
                    <div className="pt-0.5 flex flex-col items-center gap-0.5">
                      <input
                        type="range"
                        min={0}
                        max={1.25}
                        step={0.05}
                        value={ch.level}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onChangeStems({
                            ...stems,
                            [stem.id]: {
                              ...ch,
                              level: val,
                              muted: val <= 0.01 ? true : false,
                            },
                          });
                        }}
                        aria-label={`Deck ${deck} ${stem.label} stem level`}
                        className={`w-full h-1 cursor-pointer ${stem.sliderAccent}`}
                      />
                      <span className="text-[9px] font-mono tabular-nums text-neutral-400">
                        {Math.round(ch.level * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 1-Click Remix Preset Strip */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {QUICK_PRESETS.map((preset) => {
              const isSelected =
                (preset.id === 'full' && unity) ||
                (preset.id === 'acapella' && activeModeLabel === 'Vocals Isolated') ||
                (preset.id === 'instrumental' && activeModeLabel === 'Instrumental (No Vocals)') ||
                (preset.id === 'drums_bass' && activeModeLabel === 'Drums + Bass Bed') ||
                (preset.id === 'melodic' && activeModeLabel === 'Guitars + Keys Bed');

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeStems(applyStemPreset(preset.id))}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? isA
                        ? 'bg-cyan-600 text-white'
                        : 'bg-fuchsia-600 text-white'
                      : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800/90'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <span className="ml-auto text-[9px] text-neutral-500 hidden sm:inline">
              Tap stem to solo · Mute to layer
            </span>
          </div>
        </>
      )}
    </div>
  );
};
