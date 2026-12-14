import React, { useState } from 'react';
import {
  RackPresetId,
  RackModuleId,
  RACK_MODULES,
  PRESET_RACKS,
  HostModalId,
  HOST_MODALS,
} from '../types/rack';
import {
  Sliders,
  Search,
  Check,
  X,
  Sparkles,
  Pin,
  PinOff,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Layers,
  SlidersHorizontal,
  Headphones,
  Radio,
  FolderTree,
  Mic2,
  Trophy,
  Zap,
  HelpCircle,
  Disc,
  Info,
} from 'lucide-react';

export interface MasterLeftColumnMenuProps {
  isDocked?: boolean;
  isOpen: boolean;
  onToggleDock?: () => void;
  onClose: () => void;
  activePreset: RackPresetId;
  mountedModuleIds: RackModuleId[];
  activeMountedModalIds: HostModalId[];
  activeModuleId: string;
  onSelectModule: (moduleId: RackModuleId) => void;
  onToggleModuleCheckbox: (moduleId: RackModuleId) => void;
  onToggleModalCheckbox: (modalId: HostModalId) => void;
  onSelectPreset: (presetId: RackPresetId) => void;
  onOpenModalDirectly: (modalId: HostModalId) => void;
  onMountAll: () => void;
  onClearToMinimal: () => void;
  // Live indicators
  activeTriviaRunning?: boolean;
  activeSpeedTrapRunning?: boolean;
  activeBalloonRunning?: boolean;
  activeBingoRunning?: boolean;
  activeWheelWaiting?: boolean;
  isFillerMusicActive?: boolean;
  isStreamingActive?: boolean;
  hasActivePoll?: boolean;
  isWebcamActive?: boolean;
}

export const MasterLeftColumnMenu: React.FC<MasterLeftColumnMenuProps> = ({
  isDocked = true,
  isOpen,
  onToggleDock,
  onClose,
  activePreset,
  mountedModuleIds,
  activeMountedModalIds,
  activeModuleId,
  onSelectModule,
  onToggleModuleCheckbox,
  onToggleModalCheckbox,
  onSelectPreset,
  onOpenModalDirectly,
  onMountAll,
  onClearToMinimal,
  activeTriviaRunning = false,
  activeSpeedTrapRunning = false,
  activeBalloonRunning = false,
  activeBingoRunning = false,
  activeWheelWaiting = false,
  isFillerMusicActive = false,
  isStreamingActive = false,
  hasActivePoll = false,
  isWebcamActive = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | 'modals' | 'karaoke' | 'dj' | 'gameshow'>('all');
  const [isPresetsExpanded, setIsPresetsExpanded] = useState(true);
  const [isPresetExplainerOpen, setIsPresetExplainerOpen] = useState(false);

  // Filtered Modals
  const filteredModals = HOST_MODALS.filter((modal) => {
    if (activeCategoryFilter !== 'all' && activeCategoryFilter !== 'modals') {
      if (modal.category !== activeCategoryFilter) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        modal.name.toLowerCase().includes(q) ||
        modal.shortName.toLowerCase().includes(q) ||
        modal.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Filtered Screen Modules
  const filteredModules = RACK_MODULES.filter((mod) => {
    if (activeCategoryFilter === 'modals') return false;
    if (activeCategoryFilter !== 'all' && mod.category !== activeCategoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        mod.name.toLowerCase().includes(q) ||
        mod.shortName.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Active preset info
  const currentPresetInfo =
    activePreset !== 'custom'
      ? PRESET_RACKS[activePreset]
      : {
          name: 'Custom Host Setup',
          shortName: 'Custom Setup',
          emoji: '⭐',
          description: 'Custom configuration of checked screen decks and modals',
        };

  return (
    <div className="flex flex-col h-full bg-neutral-950 border-r border-neutral-800 text-white select-none w-full xl:w-84 2xl:w-92 shadow-2xl relative">
      {/* 1. TOP HEADER & DOCK CONTROLS */}
      <div className="p-3.5 border-b border-neutral-800/80 bg-neutral-900/90 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-600/25 shrink-0">
            <Sliders className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-white font-display truncate">
                MASTER WORKFLOW MENU
              </h2>
              <span className="text-[10px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-800/60 px-1.5 py-0.2 rounded font-bold shrink-0">
                {mountedModuleIds.length + activeMountedModalIds.length} Active
              </span>
            </div>
            <p className="text-[10px] text-neutral-400 truncate">
              Manually check tools to add/remove from screen
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleDock && (
            <button
              type="button"
              onClick={onToggleDock}
              className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
              title={isDocked ? 'Undock menu to overlay drawer' : 'Dock menu persistently to left sidebar'}
            >
              {isDocked ? <PinOff className="w-3.5 h-3.5 text-cyan-400" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
            title="Close / Hide menu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. PRESET SELECTION BOX (PLACED AT THE TOP OF THE MENU, NOT IN HOST SCREEN) */}
      <div className="p-3 border-b border-neutral-800 bg-gradient-to-b from-neutral-900/60 to-neutral-950 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setIsPresetsExpanded((prev) => !prev)}
            className="flex items-center gap-1.5 text-left text-xs font-black uppercase tracking-wider text-neutral-200 hover:text-white cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Workflow Presets</span>
            {isPresetsExpanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-neutral-500" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsPresetExplainerOpen((prev) => !prev)}
            className="text-[10px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
            title="Learn about workflow presets"
          >
            <Info className="w-3 h-3" />
            <span>Preset Guide</span>
          </button>
        </div>

        {/* Current Active Preset Card */}
        <div className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base shrink-0">{currentPresetInfo.emoji}</span>
            <div className="min-w-0">
              <span className="font-bold text-white block truncate">{currentPresetInfo.name}</span>
              <span className="text-[10px] text-neutral-400 block truncate">
                {currentPresetInfo.description}
              </span>
            </div>
          </div>
          <span className="text-[9px] font-mono uppercase bg-neutral-950 px-1.5 py-0.5 rounded text-amber-400 border border-neutral-800 shrink-0 font-bold">
            {activePreset === 'custom' ? 'Custom' : 'Active'}
          </span>
        </div>

        {/* 1-Click Preset Buttons */}
        {isPresetsExpanded && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onSelectPreset('karaoke')}
              className={`p-2 rounded-xl text-left border transition cursor-pointer flex flex-col gap-0.5 ${
                activePreset === 'karaoke'
                  ? 'bg-pink-950/60 border-pink-500 text-white shadow-sm'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-300 hover:bg-neutral-850'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  <span>🎤</span> Karaoke Only
                </span>
                {activePreset === 'karaoke' && <Check className="w-3 h-3 text-pink-400" />}
              </div>
              <span className="text-[10px] text-neutral-400 line-clamp-1">
                Queue, Vault, Streaming &amp; Wishlist
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('karaoke_gameshow')}
              className={`p-2 rounded-xl text-left border transition cursor-pointer flex flex-col gap-0.5 ${
                activePreset === 'karaoke_gameshow'
                  ? 'bg-purple-950/60 border-purple-500 text-white shadow-sm'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-300 hover:bg-neutral-850'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  <span>🎤🏆</span> Karaoke+Games
                </span>
                {activePreset === 'karaoke_gameshow' && <Check className="w-3 h-3 text-purple-400" />}
              </div>
              <span className="text-[10px] text-neutral-400 line-clamp-1">
                Singing + Trivia &amp; Fortune Wheel
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('dj')}
              className={`p-2 rounded-xl text-left border transition cursor-pointer flex flex-col gap-0.5 ${
                activePreset === 'dj'
                  ? 'bg-cyan-950/60 border-cyan-500 text-white shadow-sm'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-300 hover:bg-neutral-850'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  <span>🎧</span> DJ Only
                </span>
                {activePreset === 'dj' && <Check className="w-3 h-3 text-cyan-400" />}
              </div>
              <span className="text-[10px] text-neutral-400 line-clamp-1">
                Dual Mixer, FX Soundboard, MIDI
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('dj_gameshow')}
              className={`p-2 rounded-xl text-left border transition cursor-pointer flex flex-col gap-0.5 ${
                activePreset === 'dj_gameshow'
                  ? 'bg-blue-950/60 border-blue-500 text-white shadow-sm'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-300 hover:bg-neutral-850'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs flex items-center gap-1">
                  <span>🎧🏆</span> DJ + Games
                </span>
                {activePreset === 'dj_gameshow' && <Check className="w-3 h-3 text-blue-400" />}
              </div>
              <span className="text-[10px] text-neutral-400 line-clamp-1">
                DJ Decks + Speed Trap, Balloons, Bingo
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectPreset('gameshow')}
              className={`col-span-2 p-2 rounded-xl text-left border transition cursor-pointer flex items-center justify-between ${
                activePreset === 'gameshow'
                  ? 'bg-amber-950/60 border-amber-500 text-white shadow-sm'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-300 hover:bg-neutral-850'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 font-bold text-xs">
                  <span>🏆</span> Game Show Night (Speed Trap &bull; Balloons &bull; Bingo &bull; Trivia)
                </div>
                <span className="text-[10px] text-neutral-400 block truncate">
                  Pure audience game competition, team battles and prize tournaments
                </span>
              </div>
              {activePreset === 'gameshow' && <Check className="w-3 h-3 text-amber-400 shrink-0" />}
            </button>
          </div>
        )}

        {/* Preset Explainer Modal / Dropdown Drawer */}
        {isPresetExplainerOpen && (
          <div className="p-3 rounded-xl bg-neutral-900 border border-cyan-500/40 text-xs space-y-2 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                <span>How Presets Unclutter the Host Screen</span>
              </span>
              <button
                type="button"
                onClick={() => setIsPresetExplainerOpen(false)}
                className="text-neutral-400 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <p className="text-[11px] text-neutral-300 leading-relaxed">
              Instead of endless scrolling through irrelevant modules, selecting a preset instantly mounts only the tools you need for tonight:
            </p>
            <ul className="space-y-1 text-[10px] text-neutral-400">
              <li>&bull; <strong className="text-white">Karaoke Only:</strong> Live singer queue, media vault &amp; wishlist.</li>
              <li>&bull; <strong className="text-white">DJ Only:</strong> Dual-deck mixer, soundboard pads, 15-key macro pad &amp; MIDI gear.</li>
              <li>&bull; <strong className="text-white">Game Show:</strong> Speed Trap song trivia, 12 Balloons, Singer Bingo Jackpot &amp; Trivia.</li>
            </ul>
          </div>
        )}
      </div>

      {/* 3. SEARCH & CATEGORY FILTER BAR */}
      <div className="p-3 border-b border-neutral-800 bg-neutral-950 shrink-0 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search modals, decks &amp; tools..."
            className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white text-xs"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px] font-bold">
          {(['all', 'modals', 'karaoke', 'dj', 'gameshow'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategoryFilter(cat)}
              className={`px-2 py-1 rounded-lg capitalize whitespace-nowrap transition cursor-pointer ${
                activeCategoryFilter === cat
                  ? 'bg-neutral-800 text-white font-black border border-neutral-700 shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
              }`}
            >
              {cat === 'all'
                ? 'All Tools'
                : cat === 'modals'
                ? '📋 Modals Only'
                : cat === 'karaoke'
                ? '🎤 Karaoke'
                : cat === 'dj'
                ? '🎧 DJ & Audio'
                : '🏆 Games'}
            </button>
          ))}
        </div>
      </div>

      {/* 4. SCROLLABLE CHECKLIST OF MODALS & SCREEN MODULES */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* SECTION A: MODALS & UTILITY TOOLS CHECKLIST */}
        {filteredModals.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                <span>📋</span> Modals &amp; Popup Utilities ({filteredModals.length})
              </span>
              <span className="text-[9px] text-neutral-500">Check to pin on screen</span>
            </div>

            <div className="space-y-1">
              {filteredModals.map((modal) => {
                const isChecked = activeMountedModalIds.includes(modal.id);

                return (
                  <div
                    key={modal.id}
                    className={`p-2 rounded-xl border transition flex items-center justify-between gap-2 text-xs group ${
                      isChecked
                        ? 'bg-neutral-900 border-neutral-700/80 text-white'
                        : 'bg-neutral-950/60 border-neutral-850 text-neutral-400 hover:border-neutral-800'
                    }`}
                  >
                    {/* Checkbox to add/remove to host screen */}
                    <label className="flex items-center gap-2.5 min-w-0 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleModalCheckbox(modal.id)}
                        className="w-4 h-4 rounded border-neutral-700 bg-neutral-950 text-cyan-500 focus:ring-cyan-500 cursor-pointer shrink-0"
                      />
                      <span className="text-base shrink-0">{modal.emoji}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold truncate ${isChecked ? 'text-white' : 'text-neutral-300'}`}>
                            {modal.shortName}
                          </span>
                          {modal.badge && (
                            <span className="text-[9px] font-mono px-1 rounded bg-neutral-800 text-neutral-400 shrink-0">
                              {modal.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-neutral-400 line-clamp-1">
                          {modal.description}
                        </p>
                      </div>
                    </label>

                    {/* Direct 1-Click Launch Button */}
                    <button
                      type="button"
                      onClick={() => onOpenModalDirectly(modal.id)}
                      className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 hover:text-cyan-300 text-[10px] font-bold text-neutral-300 transition cursor-pointer shrink-0 flex items-center gap-1 shadow-sm"
                      title={`Open ${modal.name} immediately`}
                    >
                      <span>Open</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SECTION B: SCREEN DECKS & MODULES CHECKLIST */}
        {filteredModules.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-fuchsia-400 flex items-center gap-1">
                <span>🎛️</span> Screen Decks &amp; Modules ({filteredModules.length})
              </span>
              <span className="text-[9px] text-neutral-500">Check to mount on screen</span>
            </div>

            <div className="space-y-1">
              {filteredModules.map((mod) => {
                const isChecked = mountedModuleIds.includes(mod.id);
                const isCurrentlyActiveOnScreen = activeModuleId === mod.id;

                // Live status check
                const isLive =
                  (mod.id === 'speed_trap' && activeSpeedTrapRunning) ||
                  (mod.id === 'balloons' && activeBalloonRunning) ||
                  (mod.id === 'trivia' && activeTriviaRunning) ||
                  (mod.id === 'music_bingo' && activeBingoRunning) ||
                  (mod.id === 'wheel' && activeWheelWaiting) ||
                  (mod.id === 'ambient_filler' && isFillerMusicActive) ||
                  (mod.id === 'streaming' && isStreamingActive) ||
                  (mod.id === 'polls' && hasActivePoll) ||
                  (mod.id === 'webcam' && isWebcamActive);

                return (
                  <div
                    key={mod.id}
                    className={`p-2 rounded-xl border transition flex items-center justify-between gap-2 text-xs group ${
                      isCurrentlyActiveOnScreen
                        ? 'bg-gradient-to-r from-cyan-950/70 via-neutral-900 to-neutral-900 border-cyan-500/60 text-white shadow-md'
                        : isChecked
                        ? 'bg-neutral-900 border-neutral-700/80 text-white hover:border-neutral-600'
                        : 'bg-neutral-950/60 border-neutral-850 text-neutral-400 hover:border-neutral-800'
                    }`}
                  >
                    {/* Checkbox to add/remove to host screen */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleModuleCheckbox(mod.id)}
                        className="w-4 h-4 rounded border-neutral-700 bg-neutral-950 text-cyan-500 focus:ring-cyan-500 cursor-pointer shrink-0"
                        title={isChecked ? 'Remove from host screen' : 'Add to host screen'}
                      />

                      {/* Click title to switch to this module */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!isChecked) onToggleModuleCheckbox(mod.id);
                          onSelectModule(mod.id);
                        }}
                        className="text-left min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-base shrink-0">{mod.emoji}</span>
                          <span
                            className={`font-bold truncate ${
                              isCurrentlyActiveOnScreen
                                ? 'text-cyan-300 font-black'
                                : isChecked
                                ? 'text-white'
                                : 'text-neutral-300'
                            }`}
                          >
                            {mod.shortName}
                          </span>
                          {isLive && (
                            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
                          )}
                        </div>
                        <p className="text-[10px] text-neutral-400 line-clamp-1">
                          {mod.description}
                        </p>
                      </button>
                    </div>

                    {/* View / Focus Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!isChecked) onToggleModuleCheckbox(mod.id);
                        onSelectModule(mod.id);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer shrink-0 ${
                        isCurrentlyActiveOnScreen
                          ? 'bg-cyan-500 text-neutral-950 font-black shadow-sm'
                          : isChecked
                          ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300'
                          : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-500'
                      }`}
                    >
                      {isCurrentlyActiveOnScreen ? 'Viewing' : 'Focus'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 5. BOTTOM BATCH ACTIONS BAR */}
      <div className="p-3 border-t border-neutral-800 bg-neutral-900/95 shrink-0 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onMountAll}
          className="flex-1 py-1.5 px-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1"
          title="Check all modules to display everything"
        >
          <Layers className="w-3.5 h-3.5 text-cyan-400" />
          <span>Mount All</span>
        </button>

        <button
          type="button"
          onClick={onClearToMinimal}
          className="flex-1 py-1.5 px-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1"
          title="Uncheck modules to leave only Song Queue (zero clutter)"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
          <span>Minimal Clean</span>
        </button>
      </div>
    </div>
  );
};
