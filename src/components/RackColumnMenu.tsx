import React, { useState } from 'react';
import {
  RackPresetId,
  RackModuleId,
  RACK_MODULES,
  PRESET_RACKS,
} from '../types/rack';
import {
  GripVertical,
  SlidersHorizontal,
  Search,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  X,
  Sparkles,
  ArrowRight,
  Bookmark,
  Layers,
  PanelRightClose,
  Pin,
  PinOff,
  CheckCircle2,
  ListOrdered,
} from 'lucide-react';

export interface RackColumnMenuProps {
  isDocked?: boolean;
  onToggleDock?: () => void;
  onClose: () => void;
  activePreset: RackPresetId;
  mountedModuleIds: RackModuleId[];
  activeModuleId: string;
  onSelectModule: (moduleId: RackModuleId) => void;
  onReorderModules: (newOrder: RackModuleId[]) => void;
  onAddModule: (moduleId: RackModuleId, targetIndex?: number) => void;
  onRemoveModule: (moduleId: RackModuleId) => void;
  onSelectPreset: (presetId: RackPresetId) => void;
  onMountAll: () => void;
  onClearRack: () => void;
}

export const RackColumnMenu: React.FC<RackColumnMenuProps> = ({
  isDocked = false,
  onToggleDock,
  onClose,
  activePreset,
  mountedModuleIds,
  activeModuleId,
  onSelectModule,
  onReorderModules,
  onAddModule,
  onRemoveModule,
  onSelectPreset,
  onMountAll,
  onClearRack,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | 'karaoke' | 'dj' | 'gameshow'>('all');
  const [activeViewSection, setActiveViewSection] = useState<'both' | 'rack' | 'available'>('both');

  // Drag and drop states
  const [draggedModuleId, setDraggedModuleId] = useState<RackModuleId | null>(null);
  const [draggedSource, setDraggedSource] = useState<'rack' | 'available' | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isOverRackDropZone, setIsOverRackDropZone] = useState(false);
  const [isOverAvailableDropZone, setIsOverAvailableDropZone] = useState(false);

  // Filter available modules for the catalog
  const filteredAvailableModules = RACK_MODULES.filter((m) => {
    if (activeCategoryFilter !== 'all' && m.category !== activeCategoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.shortName.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Reorder handlers
  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    const next = [...mountedModuleIds];
    const [item] = next.splice(index, 1);
    next.splice(index - 1, 0, item);
    onReorderModules(next);
  };

  const handleMoveDown = (index: number) => {
    if (index >= mountedModuleIds.length - 1) return;
    const next = [...mountedModuleIds];
    const [item] = next.splice(index, 1);
    next.splice(index + 1, 0, item);
    onReorderModules(next);
  };

  // Drag Start
  const handleDragStartFromRack = (e: React.DragEvent, moduleId: RackModuleId, index: number) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ moduleId, source: 'rack', fromIndex: index }));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedModuleId(moduleId);
    setDraggedSource('rack');
  };

  const handleDragStartFromAvailable = (e: React.DragEvent, moduleId: RackModuleId) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ moduleId, source: 'available' }));
    e.dataTransfer.effectAllowed = 'copyMove';
    setDraggedModuleId(moduleId);
    setDraggedSource('available');
  };

  const handleDragEnd = () => {
    setDraggedModuleId(null);
    setDraggedSource(null);
    setDragOverIndex(null);
    setIsOverRackDropZone(false);
    setIsOverAvailableDropZone(false);
  };

  // Drag Over Rack Item
  const handleDragOverRackItem = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== targetIndex) {
      setDragOverIndex(targetIndex);
    }
  };

  // Drop on Rack Item
  const handleDropOnRackItem = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverIndex(null);
    setIsOverRackDropZone(false);

    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      const { moduleId, source, fromIndex } = data;

      if (source === 'rack' && typeof fromIndex === 'number') {
        // Reordering within the rack
        if (fromIndex === targetIndex) return;
        const next = [...mountedModuleIds];
        const [removed] = next.splice(fromIndex, 1);
        next.splice(targetIndex, 0, removed);
        onReorderModules(next);
      } else if (source === 'available') {
        // Dragging into rack from available catalog
        onAddModule(moduleId, targetIndex);
      }
    } catch (err) {
      console.error('Failed to parse drag drop event:', err);
    } finally {
      handleDragEnd();
    }
  };

  // Drop into Rack container (e.g. at the bottom)
  const handleDropOnRackContainer = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOverRackDropZone(false);
    setDragOverIndex(null);

    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      const { moduleId, source } = data;

      if (source === 'available') {
        onAddModule(moduleId);
      }
    } catch (err) {
      console.error('Failed to parse container drop:', err);
    } finally {
      handleDragEnd();
    }
  };

  // Drop onto Available zone (unmounts from rack)
  const handleDropOnAvailableZone = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOverAvailableDropZone(false);

    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      const { moduleId, source } = data;

      if (source === 'rack') {
        onRemoveModule(moduleId);
      }
    } catch (err) {
      console.error('Failed to drop onto available:', err);
    } finally {
      handleDragEnd();
    }
  };

  const categories = [
    { id: 'all', label: 'All', count: RACK_MODULES.length },
    { id: 'karaoke', label: '🎤 Karaoke', count: RACK_MODULES.filter((m) => m.category === 'karaoke').length },
    { id: 'dj', label: '🎧 DJ', count: RACK_MODULES.filter((m) => m.category === 'dj').length },
    { id: 'gameshow', label: '🏆 Games', count: RACK_MODULES.filter((m) => m.category === 'gameshow').length },
  ];

  const content = (
    <div className="flex flex-col h-full bg-neutral-950 border border-neutral-800 rounded-3xl shadow-2xl overflow-hidden text-white">
      {/* COLUMN MENU HEADER */}
      <div className="p-4 bg-neutral-900/90 border-b border-neutral-800 shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white font-display flex items-center gap-2">
                MODAL RACK COLUMN
              </h3>
              <p className="text-[11px] text-neutral-400">
                Drag items to prioritize active performance tools
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onToggleDock && (
              <button
                type="button"
                onClick={onToggleDock}
                className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
                title={isDocked ? 'Float side drawer' : 'Dock column to host console'}
              >
                {isDocked ? <PinOff className="w-4 h-4 text-amber-400" /> : <Pin className="w-4 h-4 text-cyan-400" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
              title="Close rack column"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1-Click Host Presets */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onSelectPreset('karaoke')}
            className={`py-1.5 px-2 rounded-xl text-center border transition cursor-pointer ${
              activePreset === 'karaoke'
                ? 'bg-pink-950/60 border-pink-500 text-pink-200 shadow-sm'
                : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white'
            }`}
            title="Pure Karaoke Queue & Rotation"
          >
            <span className="block text-sm">🎤</span>
            <span className="text-[10px] font-bold block truncate">Karaoke Only</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPreset('karaoke_gameshow')}
            className={`py-1.5 px-2 rounded-xl text-center border transition cursor-pointer ${
              activePreset === 'karaoke_gameshow'
                ? 'bg-purple-950/60 border-purple-500 text-purple-200 shadow-sm'
                : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white'
            }`}
            title="Singing Rotation + Trivia, Fortune Wheel & Balloons"
          >
            <span className="block text-sm">🎤🏆</span>
            <span className="text-[10px] font-bold block truncate">Karaoke + Games</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPreset('dj')}
            className={`py-1.5 px-2 rounded-xl text-center border transition cursor-pointer ${
              activePreset === 'dj'
                ? 'bg-cyan-950/60 border-cyan-500 text-cyan-200 shadow-sm'
                : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white'
            }`}
            title="Dual-Deck DJ Audio & Soundboard"
          >
            <span className="block text-sm">🎧</span>
            <span className="text-[10px] font-bold block truncate">DJ Only</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPreset('dj_gameshow')}
            className={`py-1.5 px-2 rounded-xl text-center border transition cursor-pointer ${
              activePreset === 'dj_gameshow'
                ? 'bg-blue-950/60 border-blue-500 text-blue-200 shadow-sm'
                : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white'
            }`}
            title="DJ Audio Sets + 12 Balloons, Trivia & Singer Bingo Jackpot"
          >
            <span className="block text-sm">🎧🏆</span>
            <span className="text-[10px] font-bold block truncate">DJ + Games</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPreset('gameshow')}
            className={`py-1.5 px-2 rounded-xl text-center border transition cursor-pointer col-span-2 sm:col-span-1 ${
              activePreset === 'gameshow'
                ? 'bg-amber-950/60 border-amber-500 text-amber-200 shadow-sm'
                : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 text-neutral-400 hover:text-white'
            }`}
            title="12 Balloons, Singer Bingo Jackpot, Fortune Wheel & Trivia"
          >
            <span className="block text-sm">🏆</span>
            <span className="text-[10px] font-bold block truncate">Game Show</span>
          </button>
        </div>

        {/* Column View Toggle Chips */}
        <div className="flex items-center justify-between text-xs pt-0.5">
          <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setActiveViewSection('both')}
              className={`py-0.5 px-2 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                activeViewSection === 'both' ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Split View
            </button>
            <button
              type="button"
              onClick={() => setActiveViewSection('rack')}
              className={`py-0.5 px-2 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                activeViewSection === 'rack' ? 'bg-cyan-600 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Performance Rack ({mountedModuleIds.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveViewSection('available')}
              className={`py-0.5 px-2 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                activeViewSection === 'available' ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Catalog ({RACK_MODULES.length})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMountAll}
              className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
            >
              Mount All
            </button>
            <span className="text-neutral-700">•</span>
            <button
              type="button"
              onClick={onClearRack}
              className="text-[10px] text-neutral-500 hover:text-rose-400 transition cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* DUAL COLUMN / STACKED CONTENT AREA */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* SECTION 1: PERFORMANCE RACK (Drop zone & Drag to reorder) */}
        {(activeViewSection === 'both' || activeViewSection === 'rack') && (
          <div
            className={`flex flex-col border-b border-neutral-800 ${
              activeViewSection === 'both' ? 'flex-1 min-h-[220px]' : 'flex-1'
            } transition-colors ${
              isOverRackDropZone ? 'bg-cyan-950/20' : 'bg-neutral-950'
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsOverRackDropZone(true);
            }}
            onDragLeave={() => setIsOverRackDropZone(false)}
            onDrop={handleDropOnRackContainer}
          >
            {/* Rack Header */}
            <div className="p-3 bg-neutral-900/60 border-b border-neutral-800/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5">
                <ListOrdered className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Performance Rack
                </span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {mountedModuleIds.length} mounted
                </span>
              </div>
              <span className="text-[10px] text-neutral-400 hidden sm:inline">
                Drag to reorder priority
              </span>
            </div>

            {/* Mounted Modules Drag-and-Drop List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-neutral-800 [&::-webkit-scrollbar-thumb]:rounded-full">
              {mountedModuleIds.length === 0 ? (
                <div className="p-6 border-2 border-dashed border-neutral-800 rounded-2xl text-center space-y-2 text-neutral-500 my-auto">
                  <p className="text-xs">Your performance rack is empty.</p>
                  <p className="text-[11px] text-neutral-600">
                    Drag modules from the catalog below into this rack.
                  </p>
                </div>
              ) : (
                mountedModuleIds.map((modId, index) => {
                  const def = RACK_MODULES.find((m) => m.id === modId);
                  if (!def) return null;
                  const isActive = activeModuleId === modId;
                  const isBeingDragged = draggedModuleId === modId;
                  const isDragTarget = dragOverIndex === index;

                  return (
                    <div
                      key={modId}
                      draggable
                      onDragStart={(e) => handleDragStartFromRack(e, modId, index)}
                      onDragEnd={handleDragEnd}
                      onDragOver={(e) => handleDragOverRackItem(e, index)}
                      onDrop={(e) => handleDropOnRackItem(e, index)}
                      className={`group relative p-2 rounded-2xl border transition flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none ${
                        isBeingDragged
                          ? 'opacity-40 scale-98 bg-neutral-900 border-dashed border-cyan-400'
                          : isActive
                          ? 'bg-neutral-900/90 border-cyan-500/50 shadow-md shadow-cyan-950/40'
                          : 'bg-neutral-900/50 border-neutral-800/80 hover:border-neutral-700 hover:bg-neutral-900'
                      } ${isDragTarget ? 'border-t-2 border-t-cyan-400 bg-cyan-950/30' : ''}`}
                    >
                      {/* Priority Rank & Drag Handle */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <GripVertical className="w-3.5 h-3.5 text-neutral-500 group-hover:text-cyan-400 transition" />
                        <span className="w-5 h-5 rounded-lg bg-neutral-950 border border-neutral-800 flex items-center justify-center text-[10px] font-mono font-black text-amber-400">
                          {index + 1}
                        </span>
                      </div>

                      {/* Tool info & Click to View */}
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => onSelectModule(modId)}
                        title={`Click to open ${def.name}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm">{def.emoji}</span>
                          <span className={`text-xs font-bold truncate ${isActive ? 'text-white' : 'text-neutral-300'}`}>
                            {def.shortName}
                          </span>
                          {isActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-500 truncate block">
                          {def.description}
                        </span>
                      </div>

                      {/* Quick Accessible Reorder & Remove Buttons */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveUp(index);
                          }}
                          disabled={index === 0}
                          className="p-1 rounded-md text-neutral-500 hover:text-white hover:bg-neutral-800 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                          title="Move priority up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveDown(index);
                          }}
                          disabled={index === mountedModuleIds.length - 1}
                          className="p-1 rounded-md text-neutral-500 hover:text-white hover:bg-neutral-800 disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                          title="Move priority down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveModule(modId);
                          }}
                          className="p-1 rounded-md text-neutral-500 hover:text-rose-400 hover:bg-neutral-800 transition cursor-pointer ml-0.5"
                          title="Remove from performance rack"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* SECTION 2: AVAILABLE CATALOG (Drag FROM here into rack) */}
        {(activeViewSection === 'both' || activeViewSection === 'available') && (
          <div
            className={`flex flex-col bg-neutral-950 ${
              activeViewSection === 'both' ? 'flex-1 min-h-[220px]' : 'flex-1'
            } ${isOverAvailableDropZone ? 'bg-rose-950/20' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsOverAvailableDropZone(true);
            }}
            onDragLeave={() => setIsOverAvailableDropZone(false)}
            onDrop={handleDropOnAvailableZone}
          >
            {/* Catalog Header & Search */}
            <div className="p-3 bg-neutral-900/40 border-b border-neutral-800/80 space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-neutral-500" />
                  Available Modal Tools
                </span>
                <span className="text-[10px] text-neutral-500">
                  Drag into rack or click +
                </span>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3 h-3 text-neutral-500 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter tools..."
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-7 pr-2.5 py-1 text-xs text-white placeholder-neutral-500 outline-none focus:border-cyan-500"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategoryFilter(cat.id as any)}
                    className={`py-0.5 px-2 rounded-lg text-[10px] font-semibold whitespace-nowrap transition cursor-pointer ${
                      activeCategoryFilter === cat.id
                        ? 'bg-neutral-800 text-white border border-neutral-700'
                        : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    {cat.label} ({cat.count})
                  </button>
                ))}
              </div>
            </div>

            {/* Catalog Items List (Draggable items) */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-neutral-800 [&::-webkit-scrollbar-thumb]:rounded-full">
              {filteredAvailableModules.map((module) => {
                const isMounted = mountedModuleIds.includes(module.id);
                const mountedIndex = mountedModuleIds.indexOf(module.id);

                return (
                  <div
                    key={module.id}
                    draggable
                    onDragStart={(e) => handleDragStartFromAvailable(e, module.id)}
                    onDragEnd={handleDragEnd}
                    className={`p-2 rounded-2xl border transition flex items-center justify-between gap-2 select-none group cursor-grab active:cursor-grabbing ${
                      isMounted
                        ? 'bg-neutral-900/30 border-neutral-800/50 opacity-70 hover:opacity-100'
                        : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <GripVertical className="w-3.5 h-3.5 text-neutral-600 group-hover:text-cyan-400 transition shrink-0" />
                      <span className="text-base shrink-0">{module.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white truncate">
                            {module.shortName}
                          </span>
                          {module.badge && (
                            <span className="text-[9px] px-1 rounded bg-neutral-800 text-amber-300 font-mono shrink-0">
                              {module.badge}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-500 block truncate">
                          {module.description}
                        </span>
                      </div>
                    </div>

                    {/* Action button */}
                    <div className="shrink-0">
                      {isMounted ? (
                        <div className="flex items-center gap-1 text-[10px] text-cyan-400 font-mono font-bold bg-cyan-950/40 border border-cyan-800/40 px-2 py-0.5 rounded-lg">
                          <CheckCircle2 className="w-3 h-3 text-cyan-400" />
                          <span>#{mountedIndex + 1}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddModule(module.id)}
                          className="py-1 px-2.5 rounded-lg bg-neutral-800 hover:bg-cyan-600 text-neutral-300 hover:text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                          title="Add to performance rack"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Mount</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* FOOTER */}
      <div className="p-3 bg-neutral-900/80 border-t border-neutral-800 flex items-center justify-between gap-2 shrink-0 text-xs">
        <span className="text-[11px] text-neutral-500">
          Auto-saves to browser storage
        </span>
        <button
          type="button"
          onClick={onClose}
          className="py-1 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-neutral-950 font-black text-xs transition cursor-pointer shadow-md"
        >
          Done
        </button>
      </div>
    </div>
  );

  // If docked alongside the console
  if (isDocked) {
    return (
      <div className="h-[calc(100vh-6rem)] min-h-[580px] w-full animate-fadeIn">
        {content}
      </div>
    );
  }

  // If floating drawer mode
  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-fadeIn">
      {/* Dimmed backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Slide-in column drawer */}
      <div className="relative w-full max-w-md bg-neutral-950 h-full shadow-2xl flex flex-col z-10 animate-slideInRight text-white p-3 sm:p-4">
        {content}
      </div>
    </div>
  );
};
