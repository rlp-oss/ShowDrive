import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CatalogSong, KARAOKE_CATALOG } from '../data/karaokeCatalog';
import { DjMusicTrack, loadAllDjTracks, getAssignedMusicFolder } from '../data/djMusicLibrary';
import { soundEngine } from '../utils/audio';
import {
  Search,
  X,
  Mic2,
  Music,
  Video,
  SlidersHorizontal,
  Disc,
  Sparkles,
  ArrowRight,
  ExternalLink,
  Folder,
  Play,
  Volume2,
  Check,
  Plus,
  Zap,
  Clock,
  Layers,
  ChevronRight,
} from 'lucide-react';

export interface UnifiedSearchResult {
  id: string;
  source: 'karaoke_vault' | 'music_folder';
  title: string;
  artist: string;
  genre: string;
  format: string;
  trackType: 'karaoke' | 'music' | 'video';
  bpm?: number;
  key?: string;
  version?: string;
  era?: string;
  difficulty?: 'Easy' | 'Medium' | 'Challenging';
  lyricsHook?: string;
  subfolder?: string;
  durationStr?: string;
  originalTrack: CatalogSong | DjMusicTrack;
}

interface SiteWideSearchBarProps {
  onNavigateToView?: (view: 'host' | 'stage' | 'guest' | 'social') => void;
  onNavigateToHostTab?: (tab: 'karaoke' | 'dj' | 'games') => void;
  onQueueSong?: (song: { singerName?: string; songTitle: string; artist?: string; genre?: string; era?: string; notes?: string }) => void;
  className?: string;
}

export const SiteWideSearchBar: React.FC<SiteWideSearchBarProps> = ({
  onNavigateToView,
  onNavigateToHostTab,
  onQueueSong,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'karaoke' | 'music' | 'video' | 'fast_bpm'>('all');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isMobileSearchExpanded, setIsMobileSearchExpanded] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  // Load Assigned Music Folder Path
  const assignedMusicFolder = useMemo(() => getAssignedMusicFolder(), []);

  // Build unified indexed dataset from Karaoke Vault + Music Folder
  const indexedLibrary: UnifiedSearchResult[] = useMemo(() => {
    const list: UnifiedSearchResult[] = [];

    // 1. Karaoke Catalog (Karaoke Vault tracks + Music tracks + Video tracks)
    KARAOKE_CATALOG.forEach((item) => {
      list.push({
        id: `vault_${item.id}`,
        source: 'karaoke_vault',
        title: item.title,
        artist: item.artist,
        genre: item.genre,
        format: item.format,
        trackType: item.trackType,
        bpm: item.bpm,
        era: item.era,
        difficulty: item.difficulty,
        lyricsHook: item.lyricsHook,
        durationStr: item.trackType === 'karaoke' ? '3:45' : '3:30',
        originalTrack: item,
      });
    });

    // 2. DJ Music Library (Audio Tracks in Assigned Folder)
    const djTracks = loadAllDjTracks();
    djTracks.forEach((dj) => {
      list.push({
        id: `music_${dj.id}`,
        source: 'music_folder',
        title: dj.title,
        artist: dj.artist,
        genre: dj.genre,
        format: dj.format,
        trackType: 'music',
        bpm: dj.bpm,
        key: dj.key,
        version: dj.version,
        subfolder: dj.subfolder,
        durationStr: dj.durationStr,
        originalTrack: dj,
      });
    });

    return list;
  }, []);

  // Global Keyboard shortcut: Pressing "/" or "Ctrl+K" / "Cmd+K" opens the search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA')) {
        e.preventDefault();
        setIsOpen(true);
        setIsMobileSearchExpanded(true);
        setTimeout(() => {
          inputRef.current?.focus();
          mobileInputRef.current?.focus();
        }, 50);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        setIsMobileSearchExpanded(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Click outside listener to dismiss dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Filtered & ranked results
  const filteredResults = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery) {
      // Default recommended / popular tracks when search input is empty
      let base = indexedLibrary;
      if (activeFilter === 'karaoke') base = base.filter((t) => t.source === 'karaoke_vault' && t.trackType === 'karaoke');
      if (activeFilter === 'music') base = base.filter((t) => t.source === 'music_folder' || t.trackType === 'music');
      if (activeFilter === 'video') base = base.filter((t) => t.trackType === 'video');
      if (activeFilter === 'fast_bpm') base = base.filter((t) => t.bpm && t.bpm >= 120);
      return base.slice(0, 10);
    }

    return indexedLibrary
      .filter((item) => {
        // Source / Type filter
        if (activeFilter === 'karaoke' && !(item.source === 'karaoke_vault' && item.trackType === 'karaoke')) return false;
        if (activeFilter === 'music' && !(item.source === 'music_folder' || item.trackType === 'music')) return false;
        if (activeFilter === 'video' && item.trackType !== 'video') return false;
        if (activeFilter === 'fast_bpm' && (!item.bpm || item.bpm < 120)) return false;

        // Keyword matching
        const matchTitle = item.title.toLowerCase().includes(cleanQuery);
        const matchArtist = item.artist.toLowerCase().includes(cleanQuery);
        const matchGenre = item.genre.toLowerCase().includes(cleanQuery);
        const matchHook = item.lyricsHook?.toLowerCase().includes(cleanQuery);
        const matchVersion = item.version?.toLowerCase().includes(cleanQuery);
        const matchSubfolder = item.subfolder?.toLowerCase().includes(cleanQuery);
        const matchBpm = item.bpm ? item.bpm.toString().includes(cleanQuery) : false;
        const matchFormat = item.format.toLowerCase().includes(cleanQuery);

        return (
          matchTitle ||
          matchArtist ||
          matchGenre ||
          matchHook ||
          matchVersion ||
          matchSubfolder ||
          matchBpm ||
          matchFormat
        );
      })
      .slice(0, 24);
  }, [indexedLibrary, query, activeFilter]);

  // Keyboard navigation within results
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredResults.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredResults.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredResults[selectedIndex]) {
        handleExecutePrimaryAction(filteredResults[selectedIndex]);
      }
    }
  };

  // Primary Action execution
  const handleExecutePrimaryAction = (result: UnifiedSearchResult) => {
    if (result.source === 'karaoke_vault') {
      handleOpenInKaraoke(result);
    } else {
      handleLoadToDeckA(result);
    }
  };

  // 1. Direct Linking to ShowDrive Karaoke Workstation
  const handleOpenInKaraoke = (result: UnifiedSearchResult) => {
    soundEngine.play('ding');
    // Save search intent to localStorage & fire custom event
    try {
      localStorage.setItem('crowdpilot_selected_karaoke_song', JSON.stringify({
        title: result.title,
        artist: result.artist,
        genre: result.genre,
        format: result.format,
      }));
      window.dispatchEvent(new CustomEvent('crowdpilot:select-karaoke-song', {
        detail: { song: result.originalTrack, query: result.title },
      }));
    } catch {}

    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('karaoke');

    setActionFeedback(`Opened "${result.title}" in ShowDrive Karaoke!`);
    setTimeout(() => {
      setActionFeedback(null);
      setIsOpen(false);
      setIsMobileSearchExpanded(false);
    }, 1200);
  };

  // 2. Direct 1-Click Queue for Singer
  const handleDirectQueue = (result: UnifiedSearchResult) => {
    soundEngine.play('cheer');
    const songPayload = {
      singerName: 'Host Direct Cue',
      songTitle: result.title,
      artist: result.artist,
      genre: result.genre,
      era: result.era || '2000s',
      notes: `Queued via Navbar Site-Wide Search (${result.format.toUpperCase()})`,
    };

    if (onQueueSong) {
      onQueueSong(songPayload);
    }

    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('karaoke');

    setActionFeedback(`✓ Added "${result.title}" to Karaoke Cue List!`);
    setTimeout(() => {
      setActionFeedback(null);
      setIsOpen(false);
      setIsMobileSearchExpanded(false);
    }, 1200);
  };

  // 3. Direct Linking to DJ Music Folder / Deck A
  const handleLoadToDeckA = (result: UnifiedSearchResult) => {
    soundEngine.play('scratch');
    try {
      window.dispatchEvent(new CustomEvent('crowdpilot:load-deck-a', {
        detail: { track: result.originalTrack },
      }));
    } catch {}

    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('dj');

    setActionFeedback(`Loaded "${result.title}" to DJ Deck A!`);
    setTimeout(() => {
      setActionFeedback(null);
      setIsOpen(false);
      setIsMobileSearchExpanded(false);
    }, 1200);
  };

  // 4. Direct Linking to DJ Music Folder / Deck B
  const handleLoadToDeckB = (result: UnifiedSearchResult) => {
    soundEngine.play('scratch');
    try {
      window.dispatchEvent(new CustomEvent('crowdpilot:load-deck-b', {
        detail: { track: result.originalTrack },
      }));
    } catch {}

    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('dj');

    setActionFeedback(`Loaded "${result.title}" to DJ Deck B!`);
    setTimeout(() => {
      setActionFeedback(null);
      setIsOpen(false);
      setIsMobileSearchExpanded(false);
    }, 1200);
  };

  // 5. Open in DJ Music Folder Browser
  const handleOpenInDjFolder = (result: UnifiedSearchResult) => {
    soundEngine.play('ding');
    if (onNavigateToView) onNavigateToView('host');
    if (onNavigateToHostTab) onNavigateToHostTab('dj');

    setActionFeedback(`Navigating to Music Folder: ${result.subfolder || 'Master Library'}...`);
    setTimeout(() => {
      setActionFeedback(null);
      setIsOpen(false);
      setIsMobileSearchExpanded(false);
    }, 1200);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* DESKTOP SEARCH BAR INPUT */}
      <div className="hidden sm:flex items-center">
        <div
          onClick={() => {
            setIsOpen(true);
            inputRef.current?.focus();
          }}
          className={`flex items-center gap-2 bg-neutral-900/90 hover:bg-neutral-900 border rounded-xl px-3 py-1.5 transition cursor-text shadow-sm ${
            isOpen
              ? 'border-cyan-500 ring-2 ring-cyan-500/20 w-64 md:w-80 lg:w-96'
              : 'border-neutral-800 hover:border-neutral-700 w-52 md:w-64 lg:w-72'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
              setSelectedIndex(0);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search Vault & Music Folder..."
            className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-none"
          />

          {query ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQuery('');
                inputRef.current?.focus();
              }}
              className="text-neutral-500 hover:text-white p-0.5 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-mono text-neutral-500 bg-neutral-950 border border-neutral-800 rounded">
              <span>⌘</span>K
            </kbd>
          )}
        </div>
      </div>

      {/* MOBILE EXPANDABLE SEARCH TRIGGER BUTTON */}
      <div className="sm:hidden">
        <button
          type="button"
          onClick={() => {
            setIsMobileSearchExpanded(true);
            setIsOpen(true);
            setTimeout(() => mobileInputRef.current?.focus(), 50);
          }}
          className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-cyan-400 transition cursor-pointer"
          title="Search Karaoke Vault & Music Folder"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* MOBILE FULL-WIDTH SEARCH BAR OVERLAY */}
      {isMobileSearchExpanded && (
        <div className="sm:hidden fixed inset-x-0 top-0 z-50 bg-neutral-950 border-b border-neutral-800 p-3 shadow-2xl flex items-center gap-2">
          <Search className="w-4 h-4 text-cyan-400 shrink-0" />
          <input
            ref={mobileInputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search songs, artists, BPM..."
            className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 text-neutral-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsMobileSearchExpanded(false);
              setIsOpen(false);
            }}
            className="text-xs text-neutral-400 hover:text-white font-bold px-2 py-1"
          >
            Cancel
          </button>
        </div>
      )}

      {/* SEARCH RESULTS DROPDOWN MODAL / FLOATING DRAWER */}
      {isOpen && (
        <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-[92vw] sm:w-[540px] md:w-[620px] max-w-[95vw] bg-neutral-950/95 backdrop-blur-2xl border border-neutral-800 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col">
          {/* ACTION FEEDBACK TOAST */}
          {actionFeedback && (
            <div className="bg-gradient-to-r from-cyan-600 via-fuchsia-600 to-amber-500 text-white font-bold text-xs py-2 px-4 flex items-center justify-between shadow-md animate-fade-in">
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{actionFeedback}</span>
              </span>
              <span className="text-[10px] uppercase font-mono opacity-80">Syncing Workstation</span>
            </div>
          )}

          {/* FILTER PILLS STRIP & STATS */}
          <div className="bg-neutral-900/90 border-b border-neutral-800 px-3 py-2 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] text-neutral-400">
              <div className="flex items-center gap-1.5 font-bold">
                <span className="text-white">{filteredResults.length} matches</span>
                <span>in 257k indexed catalog</span>
              </div>
              <div className="flex items-center gap-1 font-mono text-[10px] text-neutral-400 truncate max-w-[240px]">
                <Folder className="w-3 h-3 text-cyan-400 shrink-0" />
                <span className="truncate">{assignedMusicFolder}</span>
              </div>
            </div>

            {/* Quick Filter Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-xs font-bold scrollbar-none">
              {[
                { id: 'all', label: 'All Results', icon: '🌐' },
                { id: 'karaoke', label: 'Karaoke Vault', icon: '🎤' },
                { id: 'music', label: 'DJ Music Folder', icon: '🎵' },
                { id: 'video', label: 'Music Videos', icon: '🎬' },
                { id: 'fast_bpm', label: '120+ BPM', icon: '⚡' },
              ].map((tab) => {
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab.id as any);
                      setSelectedIndex(0);
                    }}
                    className={`py-1 px-2.5 rounded-lg text-[11px] transition whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                      isActive
                        ? 'bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white font-black shadow-sm'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RESULTS SCROLLABLE LIST */}
          <div className="max-h-[380px] sm:max-h-[440px] overflow-y-auto divide-y divide-neutral-900 p-1">
            {filteredResults.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-500">
                  <Search className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-bold text-neutral-300">No matching songs found</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Try searching by artist, title, genre, lyrics hook, or BPM range (e.g. "Queen", "Daft Punk", "125")
                  </p>
                </div>
              </div>
            ) : (
              filteredResults.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const isVault = item.source === 'karaoke_vault';

                return (
                  <div
                    key={item.id}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`p-2.5 rounded-xl transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 group cursor-pointer ${
                      isSelected
                        ? 'bg-neutral-900/95 border border-cyan-500/30 shadow-md'
                        : 'hover:bg-neutral-900/50 border border-transparent'
                    }`}
                  >
                    {/* LEFT INFO: ICON, TITLE, ARTIST, METADATA */}
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      {/* SOURCE ICON BADGE */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                          isVault
                            ? item.trackType === 'video'
                              ? 'bg-gradient-to-tr from-rose-600 to-orange-500 text-white'
                              : 'bg-gradient-to-tr from-fuchsia-600 to-pink-500 text-white'
                            : 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white'
                        }`}
                      >
                        {isVault ? (
                          item.trackType === 'video' ? (
                            <Video className="w-4 h-4" />
                          ) : (
                            <Mic2 className="w-4 h-4" />
                          )
                        ) : (
                          <Music className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white group-hover:text-cyan-300 transition truncate">
                            {item.title}
                          </span>

                          {/* SOURCE BADGE */}
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase tracking-wider border ${
                              isVault
                                ? 'bg-fuchsia-950/60 text-fuchsia-300 border-fuchsia-800/40'
                                : 'bg-cyan-950/60 text-cyan-300 border-cyan-800/40'
                            }`}
                          >
                            {isVault ? 'Karaoke Vault' : 'Music Folder'}
                          </span>

                          {/* FORMAT BADGE */}
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono text-neutral-400 bg-neutral-950 border border-neutral-800 uppercase">
                            {item.format}
                          </span>

                          {/* BPM BADGE */}
                          {item.bpm && (
                            <span className="text-[10px] font-mono text-amber-300 font-bold">
                              {item.bpm} BPM
                            </span>
                          )}

                          {/* KEY BADGE */}
                          {item.key && (
                            <span className="text-[10px] font-mono text-violet-300 font-bold">
                              Key {item.key}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-neutral-400 flex-wrap">
                          <span className="font-semibold text-neutral-200">{item.artist}</span>
                          <span>&bull;</span>
                          <span className="text-neutral-400">{item.genre}</span>
                          {item.version && (
                            <>
                              <span>&bull;</span>
                              <span className="text-cyan-400 font-mono text-[10px]">{item.version}</span>
                            </>
                          )}
                          {item.subfolder && (
                            <>
                              <span>&bull;</span>
                              <span className="text-neutral-500 font-mono text-[9px] truncate max-w-[120px]">
                                📁 {item.subfolder}
                              </span>
                            </>
                          )}
                        </div>

                        {/* LYRICS HOOK (IF KARAOKE) */}
                        {item.lyricsHook && (
                          <p className="text-[10px] text-neutral-400 italic line-clamp-1 pt-0.5">
                            "{item.lyricsHook}"
                          </p>
                        )}
                      </div>
                    </div>

                    {/* RIGHT DIRECT LINKING ACTIONS */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {isVault ? (
                        <>
                          {/* 1. Open in Karaoke Workstation */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenInKaraoke(item);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-fuchsia-600 hover:text-white text-fuchsia-300 text-xs font-bold transition flex items-center gap-1 border border-neutral-700 cursor-pointer shadow-sm"
                            title="Open ShowDrive Karaoke workstation & highlight this song"
                          >
                            <Mic2 className="w-3 h-3" />
                            <span>Open Karaoke</span>
                          </button>

                          {/* 2. Direct Quick Queue */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDirectQueue(item);
                            }}
                            className="px-2 py-1 rounded-lg bg-fuchsia-500/20 hover:bg-fuchsia-500 text-fuchsia-300 hover:text-neutral-950 text-xs font-black transition flex items-center gap-1 border border-fuchsia-500/40 cursor-pointer"
                            title="Add directly to current Singer Cue List"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Queue</span>
                          </button>
                        </>
                      ) : (
                        <>
                          {/* 1. Load to DJ Deck A */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadToDeckA(item);
                            }}
                            className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-fuchsia-600 hover:text-white text-fuchsia-300 text-xs font-bold transition flex items-center gap-1 border border-neutral-700 cursor-pointer"
                            title="Load onto Deck A"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Deck A</span>
                          </button>

                          {/* 2. Load to DJ Deck B */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLoadToDeckB(item);
                            }}
                            className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-cyan-600 hover:text-white text-cyan-300 text-xs font-bold transition flex items-center gap-1 border border-neutral-700 cursor-pointer"
                            title="Load onto Deck B"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Deck B</span>
                          </button>

                          {/* 3. Open in Music Library */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenInDjFolder(item);
                            }}
                            className="p-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 cursor-pointer transition"
                            title="Open in DJ Music Folder Browser"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* FOOTER SHORTCUT HINTS */}
          <div className="bg-neutral-900 border-t border-neutral-800 px-3 py-1.5 flex items-center justify-between text-[10px] text-neutral-500 font-mono">
            <div className="flex items-center gap-3">
              <span><strong className="text-neutral-400">↑↓</strong> Navigate</span>
              <span><strong className="text-neutral-400">↵ Enter</strong> Select</span>
              <span><strong className="text-neutral-400">ESC</strong> Close</span>
            </div>
            <span className="text-neutral-400 font-sans">
              Direct links to ShowDrive Karaoke &amp; DJ Decks
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
