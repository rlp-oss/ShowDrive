import React, { useState } from 'react';
import {
  RoomState,
  SongRequest,
  CustomFX,
  VirtualHostConfig,
  SoundPadAssignment,
  HostAnnouncement,
} from '../types';
import { DjMixer } from './DjMixer';
import { HostMessagingBar } from './HostMessagingBar';
import { VirtualHostController } from './VirtualHostController';
import { SoundboardDrawer } from './SoundboardDrawer';
import { DjMusicLibraryBrowser } from './DjMusicLibraryBrowser';
import { DjMusicTrack, INITIAL_DJ_MUSIC_TRACKS } from '../data/djMusicLibrary';
import { PendingLibraryTrackLoad } from './HostTrackLoadModal';
import {
  SlidersHorizontal,
  Bot,
  Volume2,
  Radio,
  Zap,
  Disc,
  Flame,
  Megaphone,
  FolderSearch,
  Music,
} from 'lucide-react';

interface DjProductionHubProps {
  roomState: RoomState;
  currentSong: SongRequest | null;
  activeAnnouncement: HostAnnouncement | null;
  onSetAnnouncement: (text: string, category: any) => void;
  onClearAnnouncement: () => void;
  onSetAutopilotConfig?: (config: Partial<RoomState['autopilotConfig']>) => void;
  onUpdateVirtualHostConfig?: (config: Partial<VirtualHostConfig>) => void;
  onTriggerVirtualHostCue?: (cueType: string, customText?: string) => void;
  onAssignSoundPad?: (padId: string, assignment: Partial<SoundPadAssignment>) => void;
  onResetSoundPads?: () => void;
  onTriggerCustomFx: (fx: CustomFX) => void;
  onSetMicTalkover?: (active: boolean) => void;
  onOpenAmbientConfig?: () => void;
  onOpenAuditionModal?: () => void;
  onRequestLibraryTrackLoad?: (item: PendingLibraryTrackLoad) => void;
  loadedDeckATrack?: DjMusicTrack | null;
  loadedDeckBTrack?: DjMusicTrack | null;
  onSetDeckATrack?: (track: DjMusicTrack | null) => void;
  onSetDeckBTrack?: (track: DjMusicTrack | null) => void;
}

export const DjProductionHub: React.FC<DjProductionHubProps> = ({
  roomState,
  currentSong,
  activeAnnouncement,
  onSetAnnouncement,
  onClearAnnouncement,
  onSetAutopilotConfig,
  onUpdateVirtualHostConfig,
  onTriggerVirtualHostCue,
  onAssignSoundPad,
  onResetSoundPads,
  onTriggerCustomFx,
  onSetMicTalkover,
  onOpenAmbientConfig,
  onOpenAuditionModal,
  onRequestLibraryTrackLoad,
  loadedDeckATrack: propDeckATrack,
  loadedDeckBTrack: propDeckBTrack,
  onSetDeckATrack,
  onSetDeckBTrack,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'mixer' | 'autopilot' | 'announcements'>('mixer');
  const [isTestingFade, setIsTestingFade] = useState(false);
  const [internalDeckATrack, setInternalDeckATrack] = useState<DjMusicTrack | null>(null);
  const [internalDeckBTrack, setInternalDeckBTrack] = useState<DjMusicTrack | null>(null);

  const loadedDeckATrack = propDeckATrack !== undefined ? propDeckATrack : internalDeckATrack;
  const loadedDeckBTrack = propDeckBTrack !== undefined ? propDeckBTrack : internalDeckBTrack;
  const setLoadedDeckATrack = (t: DjMusicTrack | null) => {
    setInternalDeckATrack(t);
    onSetDeckATrack?.(t);
  };
  const setLoadedDeckBTrack = (t: DjMusicTrack | null) => {
    setInternalDeckBTrack(t);
    onSetDeckBTrack?.(t);
  };

  const handleTestFadeOut = () => {
    setIsTestingFade(true);
    setTimeout(() => setIsTestingFade(false), (roomState.autopilotConfig?.fadeOutDurationSec || 4) * 1000);
  };

  return (
    <div className="w-full flex flex-col space-y-3">
      {/* COMPACT SUB-NAVIGATION STRIP */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-1.5 flex items-center justify-between gap-2 overflow-x-auto shadow-md">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-cyan-400 bg-cyan-500/10 rounded-xl border border-cyan-500/20">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>DJ Production</span>
          </div>

          <div className="h-5 w-px bg-neutral-800 mx-1 hidden sm:block" />

          {[
            { id: 'mixer', label: 'DJ Mixer & Decks', icon: '🎚️' },
            { id: 'autopilot', label: 'Autopilot & Virtual MC', icon: '🤖' },
            { id: 'announcements', label: 'Live Broadcast & Specials', icon: '📢' },
          ].map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-cyan-500 text-neutral-950 font-black shadow-md'
                    : 'bg-neutral-950/70 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800'
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Status indicator */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-neutral-950 border border-neutral-800 rounded-xl text-[11px] font-mono shrink-0">
          <span className={`w-2 h-2 rounded-full ${roomState.autopilotConfig?.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'}`} />
          <span className="text-neutral-400">Autopilot:</span>
          <span className={`font-bold ${roomState.autopilotConfig?.enabled ? 'text-emerald-400' : 'text-neutral-400'}`}>
            {roomState.autopilotConfig?.enabled ? 'ACTIVE' : 'MANUAL'}
          </span>
        </div>
      </div>

      {/* CONTENT DECK */}
      <div className="w-full">
        {activeSubTab === 'mixer' && (
          <div className="space-y-4">
            <DjMixer
              currentKaraokeSong={currentSong}
              onTriggerCustomFx={onTriggerCustomFx}
              isAutopilotEnabled={roomState.autopilotConfig?.enabled}
              onSetMicTalkover={onSetMicTalkover}
              onOpenAmbientConfig={onOpenAmbientConfig}
              loadedDeckATrack={loadedDeckATrack}
              loadedDeckBTrack={loadedDeckBTrack}
              onLoadTrackDeckA={(track) => {
                if (onRequestLibraryTrackLoad) {
                  onRequestLibraryTrackLoad({
                    trackId: track.id,
                    librarySource: 'DJ Music Library',
                    defaultAction: 'dj_deck_a',
                    formatLabel: track.format,
                    bpm: track.bpm,
                    musicalKey: track.key,
                    djDeckLabel: 'Load to Deck A',
                    onLoadDjDeck: () => setLoadedDeckATrack(track),
                    song: {
                      singerName: '',
                      songTitle: track.title,
                      artist: track.artist,
                      genre: track.genre,
                      era: 'DJ Library',
                      keyShift: 0,
                      notes: `DJ Library (${track.subfolder || track.version || track.format})`,
                      source: 'local',
                    },
                  });
                } else {
                  setLoadedDeckATrack(track);
                }
              }}
              onLoadTrackDeckB={(track) => {
                if (onRequestLibraryTrackLoad) {
                  onRequestLibraryTrackLoad({
                    trackId: track.id,
                    librarySource: 'DJ Music Library',
                    defaultAction: 'dj_deck_b',
                    formatLabel: track.format,
                    bpm: track.bpm,
                    musicalKey: track.key,
                    djDeckLabel: 'Load to Deck B',
                    onLoadDjDeck: () => setLoadedDeckBTrack(track),
                    song: {
                      singerName: '',
                      songTitle: track.title,
                      artist: track.artist,
                      genre: track.genre,
                      era: 'DJ Library',
                      keyShift: 0,
                      notes: `DJ Library (${track.subfolder || track.version || track.format})`,
                      source: 'local',
                    },
                  });
                } else {
                  setLoadedDeckBTrack(track);
                }
              }}
              hideEmbeddedBrowser={true}
            />
          </div>
        )}

        {activeSubTab === 'autopilot' && roomState.autopilotConfig && (
          <div className="space-y-4">
            {/* AUTOPILOT ENGINE COMMAND CENTER */}
            <div className="bg-neutral-900 border-2 border-fuchsia-500/40 rounded-3xl p-5 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-fuchsia-500/5 rounded-full blur-3xl pointer-events-none" />

              {/* Header & Master Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-lg ${
                      roomState.autopilotConfig.enabled
                        ? 'bg-gradient-to-tr from-fuchsia-600 to-amber-500 shadow-fuchsia-500/30 animate-pulse'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    <Disc className="w-5 h-5 animate-spin-slow" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-black text-white font-display uppercase tracking-wide">
                        Autopilot Host &amp; Playlist Engine
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          roomState.autopilotConfig.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-neutral-800 text-neutral-500 border-neutral-700'
                        }`}
                      >
                        {roomState.autopilotConfig.enabled ? 'ACTIVE & OPERATING' : 'MANUAL PAUSED'}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                      Continuous filler music • Ready-button auto start • 10m pause limit with queue bottom priority • Trivia &amp; ad breaks
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() =>
                      onSetAutopilotConfig &&
                      onSetAutopilotConfig({ enabled: !roomState.autopilotConfig.enabled })
                    }
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-md ${
                      roomState.autopilotConfig.enabled
                        ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-fuchsia-500/30'
                        : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700'
                    }`}
                  >
                    <Zap className="w-4 h-4 fill-current" />
                    {roomState.autopilotConfig.enabled ? 'Autopilot: ON' : 'Autopilot: OFF'}
                  </button>
                </div>
              </div>

              {/* Real-time Status Message */}
              <div className="mt-3 p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping shrink-0" />
                  <span className="text-neutral-300 font-mono text-[11px] truncate">
                    {roomState.autopilotConfig.statusMessage || 'Autopilot operating background music seamlessly.'}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest shrink-0 hidden sm:inline">
                  NEVER DEAD AIR
                </span>
              </div>

              {/* 5 Interval Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4">
                {/* 1. Trivia Interval */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-300 flex items-center gap-1.5">
                      <span>🎯</span> Trivia Interval
                    </span>
                    <span className="text-[10px] font-mono text-fuchsia-400 font-bold bg-fuchsia-500/10 px-2 py-0.5 rounded border border-fuchsia-500/20">
                      {roomState.autopilotConfig.songsCompletedSinceTrivia} / {roomState.autopilotConfig.songsBeforeTrivia || '∞'}
                    </span>
                  </div>
                  <select
                    value={roomState.autopilotConfig.songsBeforeTrivia}
                    onChange={(e) =>
                      onSetAutopilotConfig &&
                      onSetAutopilotConfig({ songsBeforeTrivia: Number(e.target.value) })
                    }
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-bold text-white outline-none cursor-pointer"
                  >
                    <option value={1}>Every 1 Song (High Hype)</option>
                    <option value={2}>Every 2 Songs (Recommended)</option>
                    <option value={3}>Every 3 Songs</option>
                    <option value={5}>Every 5 Songs</option>
                    <option value={0}>Disabled / Manual Only</option>
                  </select>
                  <span className="text-[10px] text-neutral-500 block">
                    Automatically launches a crowd trivia round after threshold
                  </span>
                </div>

                {/* 2. Ad / Special Interval */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-300 flex items-center gap-1.5">
                      <span>🍸</span> Ad / Special Interval
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                      {roomState.autopilotConfig.songsCompletedSinceAd} / {roomState.autopilotConfig.songsBeforeAd || '∞'}
                    </span>
                  </div>
                  <select
                    value={roomState.autopilotConfig.songsBeforeAd}
                    onChange={(e) =>
                      onSetAutopilotConfig &&
                      onSetAutopilotConfig({ songsBeforeAd: Number(e.target.value) })
                    }
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-bold text-white outline-none cursor-pointer"
                  >
                    <option value={2}>Every 2 Songs</option>
                    <option value={3}>Every 3 Songs (Recommended)</option>
                    <option value={4}>Every 4 Songs</option>
                    <option value={6}>Every 6 Songs</option>
                    <option value={0}>Disabled</option>
                  </select>
                  <span className="text-[10px] text-neutral-500 block">
                    Broadcasts venue specials, drink deals &amp; host promos
                  </span>
                </div>

                {/* 3. Ready Check Limit */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-300 flex items-center gap-1.5">
                      <span>⏱️</span> Ready Check Limit
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400 font-bold bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                      {roomState.autopilotConfig.readyTimeoutSec}s
                    </span>
                  </div>
                  <select
                    value={roomState.autopilotConfig.readyTimeoutSec}
                    onChange={(e) =>
                      onSetAutopilotConfig &&
                      onSetAutopilotConfig({ readyTimeoutSec: Number(e.target.value) })
                    }
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-bold text-white outline-none cursor-pointer"
                  >
                    <option value={30}>30 Seconds (Fast Pace)</option>
                    <option value={60}>60 Seconds (Standard)</option>
                    <option value={90}>90 Seconds (Relaxed)</option>
                  </select>
                  <span className="text-[10px] text-neutral-500 block">
                    Time before unconfirmed song pauses to bottom of queue
                  </span>
                </div>

                {/* 4. Filler Audio Style */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-300 flex items-center gap-1.5">
                      <span>🎵</span> Filler Audio Style
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      10m Discard
                    </span>
                  </div>
                  <select
                    value={roomState.autopilotConfig.backgroundGenre}
                    onChange={(e) =>
                      onSetAutopilotConfig &&
                      onSetAutopilotConfig({ backgroundGenre: e.target.value as any })
                    }
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-bold text-white outline-none cursor-pointer"
                  >
                    <option value="lounge">🎷 Smooth Lounge Jazz</option>
                    <option value="lofi">☕ Warm Lo-Fi Chillhop</option>
                    <option value="club_energy">⚡ Club Energy Beats</option>
                    <option value="funk_groove">🕺 Funky Slap Bass</option>
                  </select>
                  <span className="text-[10px] text-neutral-500 block">
                    Paused songs discard in 10m • Music plays continuously
                  </span>
                </div>

                {/* 5. Fade Out Range */}
                <div className="bg-neutral-950/80 border border-amber-500/30 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <span>🎚️</span> Fade Out Range
                    </span>
                    <span className="text-[10px] font-mono text-amber-400 font-bold bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/40">
                      {roomState.autopilotConfig.fadeOutDurationSec || 4}s
                    </span>
                  </div>

                  <div className="space-y-1">
                    <input
                      type="range"
                      min="1"
                      max="8"
                      step="1"
                      value={roomState.autopilotConfig.fadeOutDurationSec || 4}
                      onChange={(e) =>
                        onSetAutopilotConfig &&
                        onSetAutopilotConfig({ fadeOutDurationSec: Number(e.target.value) })
                      }
                      className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
                    />
                  </div>

                  {/* Quick Select Buttons */}
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    {[8, 6, 4, 2, 1].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          onSetAutopilotConfig &&
                          onSetAutopilotConfig({ fadeOutDurationSec: sec })
                        }
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                          (roomState.autopilotConfig.fadeOutDurationSec || 4) === sec
                            ? 'bg-amber-500 text-neutral-950 shadow-sm'
                            : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-neutral-900">
                    <span className="text-[10px] text-neutral-500">Smooth fade</span>
                    <button
                      type="button"
                      disabled={isTestingFade}
                      onClick={handleTestFadeOut}
                      className="py-1 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-[10px] font-bold border border-neutral-700 transition cursor-pointer shrink-0"
                    >
                      {isTestingFade ? 'Fading...' : 'Test Fade'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* VIRTUAL HOST & AUDIBLE MC CONTROLLER */}
            {roomState.autopilotConfig.virtualHost && (
              <VirtualHostController
                virtualHostConfig={roomState.autopilotConfig.virtualHost}
                autopilotEnabled={roomState.autopilotConfig.enabled}
                onUpdateConfig={(cfg) => {
                  if (onUpdateVirtualHostConfig) {
                    onUpdateVirtualHostConfig(cfg);
                  }
                }}
                onTriggerCue={(cueType, customText) => {
                  if (onTriggerVirtualHostCue) {
                    onTriggerVirtualHostCue(cueType, customText);
                  }
                }}
                isHost={true}
              />
            )}
          </div>
        )}

        {activeSubTab === 'announcements' && (
          <div className="space-y-4 max-w-4xl mx-auto">
            <HostMessagingBar
              activeAnnouncement={activeAnnouncement}
              onSetAnnouncement={onSetAnnouncement}
              onClearAnnouncement={onClearAnnouncement}
            />
          </div>
        )}
      </div>
    </div>
  );
};
