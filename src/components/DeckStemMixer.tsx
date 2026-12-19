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
  Cpu,
  CheckCircle2,
  X,
  Loader2,
  BookmarkCheck,
  HardDriveDownload,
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
} from '../utils/audio/stemSeparationEngine';
import { AiStemProgressState } from '../utils/audio/aiStemSeparator';
import { SavedStemCatalogEntry } from '../utils/audio/stemCatalogDb';

interface DeckStemMixerProps {
  deck: 'A' | 'B';
  stems: DeckStemsState;
  onChangeStems: (next: DeckStemsState) => void;
  isLocalWebAudioTrack: boolean;
  hasTrackLoaded: boolean;
  aiStemStatus?: AiStemProgressState;
  isAiStemsActive?: boolean;
  savedCatalogEntry?: SavedStemCatalogEntry | null;
  isSavingStems?: boolean;
  onRunAiStemSplit?: () => void;
  onCancelAiStemSplit?: () => void;
  onSaveStemsToVault?: () => void;
  onOpenStemVault?: () => void;
  onLoadLocalForStems: () => void;
  onCloneToOppositeDeck: () => void;
  compact?: boolean;
  isCollapsed?: boolean;
  onToggleCollapsed?: () => void;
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
  aiStemStatus,
  isAiStemsActive = false,
  savedCatalogEntry = null,
  isSavingStems = false,
  onRunAiStemSplit,
  onCancelAiStemSplit,
  onSaveStemsToVault,
  onOpenStemVault,
  onLoadLocalForStems,
  onCloneToOppositeDeck,
  compact = false,
  isCollapsed: controlledCollapsed,
  onToggleCollapsed,
}) => {
  const [showFaders, setShowFaders] = useState(false);
  const [internalCollapsed, setInternalCollapsed] = useState(compact);
  const isCollapsed = controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;
  const handleToggleCollapse = () => {
    if (onToggleCollapsed) onToggleCollapsed();
    else setInternalCollapsed((prev) => !prev);
  };
  const isA = deck === 'A';
  const unity = isFullMixUnity(stems);
  const effectiveGains = getEffectiveStemGains(stems);
  const anySolo = (Object.keys(stems) as StemId[]).some((id) => stems[id].solo);
  const activeModeLabel = describeActiveStemMode(stems);
  const oppositeDeck = isA ? 'B' : 'A';

  const isAiBusy =
    aiStemStatus?.phase === 'decoding' ||
    aiStemStatus?.phase === 'downloading' ||
    aiStemStatus?.phase === 'initializing' ||
    aiStemStatus?.phase === 'separating';

  const progressPct = Math.round(Math.max(0, Math.min(1, aiStemStatus?.progress ?? 0)) * 100);

  return (
    <div
      className={`bg-neutral-950/90 rounded-xl border border-neutral-800/80 ${
        compact ? (isCollapsed ? 'px-2 py-1 space-y-1' : 'px-2 py-1.5 space-y-1') : 'px-2.5 py-2.5 space-y-2'
      }`}
    >
      {/* Header Row (Click title or chevron to collapse/expand Stem Isolator) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={handleToggleCollapse}
          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer group"
          title={isCollapsed ? 'Expand 5-Stem Isolator' : 'Collapse 5-Stem Isolator to save vertical space'}
        >
          <Layers
            className={`w-3.5 h-3.5 shrink-0 ${
              isAiStemsActive
                ? 'text-cyan-300'
                : unity
                  ? 'text-neutral-400 group-hover:text-white'
                  : isA
                    ? 'text-cyan-400'
                    : 'text-amber-300'
            }`}
          />
          <span className="text-[11px] font-bold text-neutral-200 whitespace-nowrap">
            5-Stem Isolator
          </span>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <span
            className={`text-[10px] font-mono truncate ${
              !isLocalWebAudioTrack
                ? 'text-neutral-500'
                : isAiStemsActive
                  ? 'text-cyan-300 font-semibold'
                  : unity
                    ? 'text-neutral-400'
                    : isA
                      ? 'text-cyan-300 font-semibold'
                      : 'text-amber-300 font-semibold'
            }`}
          >
            {!isLocalWebAudioTrack
              ? 'Local audio'
              : isAiStemsActive
                ? `Studio AI · ${activeModeLabel}`
                : `Live STFT · ${activeModeLabel}`}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isCollapsed && (
            <>
              {/* 1-Click Neural HTDemucs Studio Split Trigger */}
              {isLocalWebAudioTrack && hasTrackLoaded && onRunAiStemSplit && !isAiStemsActive && !isAiBusy && (
                <button
                  type="button"
                  onClick={onRunAiStemSplit}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    isA ? 'sd-brand-cyan' : 'sd-brand-gold'
                  }`}
                  title="Run Meta HTDemucs v4 neural separation locally in your browser for studio-clean vocal, drum, bass & instrument isolation"
                >
                  <Cpu className="w-3 h-3" />
                  <span>AI Studio Split</span>
                </button>
              )}

              {isLocalWebAudioTrack && isAiStemsActive && (
                <span
                  className="text-[10px] font-mono text-emerald-300 flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Playback is driven by 5 sample-locked Meta HTDemucs v4 neural stems"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>HTDemucs {aiStemStatus?.backend ? aiStemStatus.backend.toUpperCase() : 'AI'}</span>
                </span>
              )}

              {/* Save Separated Stems to Local Stem Vault / Show Cataloged Pack ID */}
              {isLocalWebAudioTrack && isAiStemsActive && savedCatalogEntry && onOpenStemVault && (
                <button
                  type="button"
                  onClick={onOpenStemVault}
                  className="px-2 py-1 rounded-lg bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/45 text-[10px] font-mono font-bold text-emerald-300 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  title={`Saved in Stem Vault as ${savedCatalogEntry.id}. Click to open Saved Stems Vault.`}
                >
                  <BookmarkCheck className="w-3 h-3 text-emerald-400" />
                  <span>{savedCatalogEntry.id}</span>
                </button>
              )}

              {isLocalWebAudioTrack && isAiStemsActive && !savedCatalogEntry && onSaveStemsToVault && (
                <button
                  type="button"
                  disabled={isSavingStems}
                  onClick={onSaveStemsToVault}
                  className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/50 text-[10px] font-bold text-emerald-200 flex items-center gap-1 transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  title="Save separated 5-stem audio into the searchable local Stem Vault linked to this track"
                >
                  {isSavingStems ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <HardDriveDownload className="w-3 h-3" />
                  )}
                  <span>{isSavingStems ? 'Saving...' : 'Save Stems'}</span>
                </button>
              )}

              {isLocalWebAudioTrack && hasTrackLoaded && (
                <button
                  type="button"
                  onClick={onCloneToOppositeDeck}
                  className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-semibold text-neutral-300 hover:text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  title={`Duplicate this track to Deck ${oppositeDeck} (shares Studio AI stems instantly if separated)`}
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
            </>
          )}

          <button
            type="button"
            onClick={handleToggleCollapse}
            className="px-2 py-0.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] font-semibold text-neutral-300 hover:text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
            title={isCollapsed ? 'Expand 5-Stem Isolator' : 'Collapse 5-Stem Isolator'}
          >
            <span>{isCollapsed ? 'Stems' : 'Hide'}</span>
            {isCollapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Neural AI Separation Live Progress / Error Strip */}
      {isLocalWebAudioTrack && isAiBusy && aiStemStatus && (
        <div className="px-2.5 py-2 rounded-lg bg-neutral-900/90 border border-neutral-800 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="flex items-center gap-1.5 text-neutral-200 min-w-0 truncate">
              <Loader2 className={`w-3 h-3 animate-spin shrink-0 ${isA ? 'text-cyan-400' : 'text-amber-300'}`} />
              <span className="truncate">{aiStemStatus.message}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-nums text-neutral-300 font-semibold">{progressPct}%</span>
              {onCancelAiStemSplit && (
                <button
                  type="button"
                  onClick={onCancelAiStemSplit}
                  className="p-0.5 rounded text-neutral-400 hover:text-rose-300 transition cursor-pointer"
                  title="Cancel AI stem separation"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-neutral-950 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                isA ? 'bg-cyan-500' : 'bg-amber-400'
              }`}
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {/* Collapsible Body (Hidden when collapsed to keep full studio viewport visible) */}
      {!isCollapsed && (
        <>
          {isLocalWebAudioTrack && aiStemStatus?.phase === 'error' && aiStemStatus.error && (
            <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/40 border border-rose-500/35 text-[10px] text-rose-200 flex items-center justify-between gap-2">
              <span className="truncate">AI split unavailable: {aiStemStatus.error} (using Live STFT Spectral engine)</span>
              {onRunAiStemSplit && (
                <button
                  type="button"
                  onClick={onRunAiStemSplit}
                  className="text-rose-200 underline hover:text-white shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* Helpful 1-click Local File loader when deck currently holds YouTube/streaming or is empty */}
          {!isLocalWebAudioTrack ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutral-900/70 border border-neutral-800/80 ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-2 text-[11px]'
          }`}
        >
          <span className="text-neutral-400 truncate">
            Load local audio (MP3/WAV/FLAC/M4A) on Deck {deck} for Live STFT + Studio AI stems.
          </span>
          <button
            type="button"
            onClick={onLoadLocalForStems}
            className={`rounded-lg font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1.5 text-[11px]'
            } ${isA ? 'sd-brand-cyan-solid' : 'sd-brand-gold-solid'}`}
          >
            <Upload className="w-3 h-3" />
            <span>Load Local</span>
          </button>
        </div>
      ) : (
        <>
          {/* 5 Stem Isolate / Mute Pads */}
          <div className={`grid grid-cols-5 ${compact ? 'gap-1' : 'gap-1.5'}`}>
            {STEM_LIST.map((stem) => {
              const ch = stems[stem.id];
              const effective = effectiveGains[stem.id];
              const isAudible = effective > 0.02;
              const isSoloed = ch.solo && !ch.muted;

              return (
                <div key={stem.id} className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1'}`}>
                  {/* Primary Pad: Click to Isolate (Solo / Mute Everything Else) */}
                  <button
                    type="button"
                    onClick={() => onChangeStems(toggleIsolateStem(stems, stem.id))}
                    className={`w-full rounded-lg border text-center transition cursor-pointer flex flex-col items-center justify-center ${
                      compact ? 'px-1 py-1 gap-0' : 'px-1.5 py-2 gap-0.5'
                    } ${
                      isSoloed
                        ? stem.accentSolo
                        : isAudible
                          ? `${stem.accentActive} hover:brightness-110`
                          : 'bg-neutral-900/60 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                    }`}
                    title={`Click to isolate ${stem.label} (mutes all other stems). Click again to restore full mix.`}
                  >
                    <span className={`${compact ? 'text-[10px]' : 'text-[11px]'} font-bold leading-tight whitespace-nowrap`}>
                      {stem.label}
                    </span>
                    <span className="text-[8.5px] font-mono uppercase tracking-wider opacity-85 whitespace-nowrap leading-tight">
                      {isSoloed ? 'Solo' : isAudible ? `${Math.round(effective * 100)}%` : 'Muted'}
                    </span>
                  </button>

                  {/* Secondary Mute / Add Toggle */}
                  <button
                    type="button"
                    onClick={() => onChangeStems(toggleMuteStem(stems, stem.id))}
                    className={`w-full rounded-md border text-[8.5px] font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-0.5 transition cursor-pointer whitespace-nowrap ${
                      compact ? 'py-0.5' : 'py-1'
                    } ${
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
          <div className="flex flex-wrap items-center gap-1">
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
                  className={`rounded-md font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[10px]'
                  } ${
                    isSelected
                      ? isA
                        ? 'sd-brand-cyan-solid'
                        : 'sd-brand-gold-solid'
                      : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800/90'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {!compact && (
              <span className="ml-auto text-[9px] text-neutral-500 hidden sm:inline">
                {isAiStemsActive ? 'Studio AI separation active' : 'Live STFT · Click AI Studio Split for zero-bleed stems'}
              </span>
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
};
