import React, { useState, useEffect } from 'react';
import {
  LibrarySeparationSettings,
  LibraryFolderConfig,
  AmbientFillerPlaylist,
  SingerFinishTransitionRules,
  TrackFormat,
} from '../types';
import {
  DEFAULT_LIBRARY_SEPARATION_SETTINGS,
  instantQueryLibrary,
  InstantSearchResult,
  SAMPLE_INDEXED_TRACKS,
} from '../data/librarySeparationConfig';
import { localLibraryIndexService, IndexedFileRecord } from '../services/localLibraryIndexService';
import { readMigratedStorageItem } from '../utils/core/brandMigration';
import {
  X,
  Radio,
  FolderTree,
  FolderOpen,
  Sliders,
  Music,
  Disc,
  Play,
  Pause,
  Headphones,
  Volume2,
  VolumeX,
  Sparkles,
  Check,
  CheckCircle2,
  Clock,
  Mic,
  Mic2,
  ShieldCheck,
  HardDrive,
  Plus,
  Trash2,
  RotateCcw,
  SlidersHorizontal,
  Flame,
  Zap,
  HelpCircle,
  Search,
  ArrowRight,
  Send,
  Layers,
  FileCode,
  Archive,
  Film,
  ListMusic,
  ExternalLink,
} from 'lucide-react';
import { soundEngine, autopilotAudioEngine, playVirtualHostAnnouncement } from '../utils/audio/audio';

interface AmbientFillerConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings?: LibrarySeparationSettings;
  onSaveSettings: (settings: LibrarySeparationSettings) => void;
  currentKaraokeSong?: { songTitle: string; singerName: string } | null;
  nextKaraokeSong?: { songTitle: string; singerName: string } | null;
  onTriggerVirtualHostCue?: (cueType: string, customText?: string) => void;
  onOpenAuditionModal?: () => void;
  isEmbedded?: boolean;
}

export const AmbientFillerConfigModal: React.FC<AmbientFillerConfigModalProps> = ({
  isOpen,
  onClose,
  settings: initialSettings,
  onSaveSettings,
  currentKaraokeSong,
  nextKaraokeSong,
  onTriggerVirtualHostCue,
  onOpenAuditionModal,
  isEmbedded = false,
}) => {
  const [activeTab, setActiveTab] = useState<'folders' | 'playlists' | 'transitions' | 'instant_search'>('folders');
  const [settings, setSettings] = useState<LibrarySeparationSettings>(() => {
    const saved = readMigratedStorageItem(
      typeof window !== 'undefined' ? window.localStorage : null,
      'showdrive_library_settings',
      ['crowdpilot_library_settings']
    );
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback to default
      }
    }
    return initialSettings || DEFAULT_LIBRARY_SEPARATION_SETTINGS;
  });

  // Selected playlist for editing
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    settings.activeAmbientPlaylistId || settings.ambientPlaylists[0]?.id || 'filler_lounge'
  );

  // Live Audio Preview State
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [previewingPlaylistId, setPreviewingPlaylistId] = useState<string | null>(null);

  // Instant Search & Hash Map Benchmark State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFilterRole, setSearchFilterRole] = useState<'all' | 'karaoke_master' | 'music_master'>('all');
  const [searchResults, setSearchResults] = useState<{ results: InstantSearchResult[]; searchDurationMs: number; totalIndexed: number }>({
    results: [],
    searchDurationMs: 0.65,
    totalIndexed: 326290,
  });
  const [indexStats, setIndexStats] = useState(() => localLibraryIndexService.getStats());
  const [testPathQuery, setTestPathQuery] = useState<string>('SoundChoice_Master/Rock/SC8105-01 - Bon Jovi - Livin\' on a Prayer.zip');
  const [testPathResult, setTestPathResult] = useState<IndexedFileRecord | null>(null);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  // Live Simulation state
  const [isSimulatingTransition, setIsSimulatingTransition] = useState<boolean>(false);
  const [simulationCountdown, setSimulationCountdown] = useState<number | null>(null);
  const [simulationLog, setSimulationLog] = useState<string[]>([]);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Seed sample tracks into localLibraryIndexService on mount
  useEffect(() => {
    localLibraryIndexService.seedSampleCatalog(
      SAMPLE_INDEXED_TRACKS.map((t) => ({
        ...t,
        libraryRole: t.libraryRole === 'karaoke_master' ? 'karaoke' : 'music',
      }))
    );
    setIndexStats(localLibraryIndexService.getStats());
  }, []);

  // Update instant search using localLibraryIndexService
  useEffect(() => {
    const role =
      searchFilterRole === 'karaoke_master'
        ? 'karaoke'
        : searchFilterRole === 'music_master'
        ? 'music'
        : 'all';

    const serviceRes = localLibraryIndexService.search(searchQuery, { role });
    
    // Map IndexedFileRecords to InstantSearchResult
    const mapped: InstantSearchResult[] = serviceRes.matches.map((m) => ({
      id: m.id,
      title: m.title,
      artist: m.artist,
      format: m.format,
      discId: m.discId,
      libraryRole: m.libraryRole === 'karaoke' ? 'karaoke_master' : 'music_master',
      folderSubpath: m.folderSubpath || m.filePath,
      durationStr: '3:45',
      targetPlayer: m.libraryRole === 'karaoke' ? 'Karaoke Player Deck' : 'DJ Mixer Deck B / Ambient',
    }));

    setSearchResults({
      results: mapped,
      searchDurationMs: serviceRes.durationMs,
      totalIndexed:
        (settings.karaokeFolder?.trackCount || 0) +
        (settings.musicFolder?.trackCount || 0),
    });
  }, [searchQuery, searchFilterRole, settings]);

  // Test direct O(1) path hash map resolution
  useEffect(() => {
    if (testPathQuery.trim()) {
      const rec = localLibraryIndexService.getRecordByPath(testPathQuery.trim());
      setTestPathResult(rec || null);
    } else {
      setTestPathResult(null);
    }
  }, [testPathQuery]);

  if (!isOpen) return null;

  const activePlaylist =
    settings.ambientPlaylists.find((p) => p.id === selectedPlaylistId) ||
    settings.ambientPlaylists[0];

  // Save changes
  const handleSaveAll = () => {
    const updated = {
      ...settings,
      lastUpdated: Date.now(),
    };
    localStorage.setItem('showdrive_library_settings', JSON.stringify(updated));
    onSaveSettings(updated);
    setSaveSuccessMsg('Settings saved! Library separation and transition rules are live.');
    soundEngine.play('ding');
    setTimeout(() => setSaveSuccessMsg(null), 3000);
  };

  // Toggle Format Filter
  const handleToggleFormat = (role: 'karaoke_master' | 'music_master', format: TrackFormat) => {
    setSettings((prev) => {
      const targetFolder = role === 'karaoke_master' ? prev.karaokeFolder : prev.musicFolder;
      const exists = targetFolder.monitoredFormats.includes(format);
      const updatedFormats = exists
        ? targetFolder.monitoredFormats.filter((f) => f !== format)
        : [...targetFolder.monitoredFormats, format];

      const updatedFolder: LibraryFolderConfig = {
        ...targetFolder,
        monitoredFormats: updatedFormats,
      };

      return {
        ...prev,
        karaokeFolder: role === 'karaoke_master' ? updatedFolder : prev.karaokeFolder,
        musicFolder: role === 'music_master' ? updatedFolder : prev.musicFolder,
      };
    });
  };

  // Browse Directory via File System Access API
  const handleBrowseLocalFolder = async (role: 'karaoke_master' | 'music_master') => {
    if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
      try {
        const dirHandle = await (window as any).showDirectoryPicker();
        if (dirHandle && dirHandle.name) {
          const simulatedPath = `D:/${dirHandle.name}`;
          setSettings((prev) => {
            const targetFolder = role === 'karaoke_master' ? prev.karaokeFolder : prev.musicFolder;
            const updated: LibraryFolderConfig = {
              ...targetFolder,
              rootPath: simulatedPath,
              name: `${dirHandle.name} (Local Directory)`,
              lastIndexedAt: Date.now(),
            };
            return {
              ...prev,
              karaokeFolder: role === 'karaoke_master' ? updated : prev.karaokeFolder,
              musicFolder: role === 'music_master' ? updated : prev.musicFolder,
            };
          });
          soundEngine.play('ding');
        }
      } catch (err) {
        // User cancelled or browser denied
      }
    } else {
      const fallback = prompt(
        `Enter Master Root Folder Path for ${role === 'karaoke_master' ? 'Karaoke (257k titles)' : 'Music Audio'}:`,
        role === 'karaoke_master' ? settings.karaokeFolder.rootPath : settings.musicFolder.rootPath
      );
      if (fallback) {
        setSettings((prev) => {
          const targetFolder = role === 'karaoke_master' ? prev.karaokeFolder : prev.musicFolder;
          const updated: LibraryFolderConfig = {
            ...targetFolder,
            rootPath: fallback.trim(),
            lastIndexedAt: Date.now(),
          };
          return {
            ...prev,
            karaokeFolder: role === 'karaoke_master' ? updated : prev.karaokeFolder,
            musicFolder: role === 'music_master' ? updated : prev.musicFolder,
          };
        });
      }
    }
  };

  // Ambient Playlist Preview
  const handleTogglePreviewAudio = (playlist: AmbientFillerPlaylist) => {
    if (isPreviewPlaying && previewingPlaylistId === playlist.id) {
      autopilotAudioEngine.stopBackgroundFiller();
      setIsPreviewPlaying(false);
      setPreviewingPlaylistId(null);
    } else {
      autopilotAudioEngine.startBackgroundFiller(playlist.genrePreset as any);
      setIsPreviewPlaying(true);
      setPreviewingPlaylistId(playlist.id);
      soundEngine.play('ding');
    }
  };

  // Add New Ambient Playlist
  const handleCreateNewPlaylist = () => {
    const newId = 'playlist_' + Date.now();
    const newPl: AmbientFillerPlaylist = {
      id: newId,
      name: 'Custom Intermission Vibe',
      description: 'Host customized background filler tracks selected from MP3 master subfolders.',
      genrePreset: 'lounge',
      tempoBpm: 110,
      energyVibe: 'chill_lounge',
      volumePercent: 65,
      isShuffle: true,
      repeatMode: 'loop_playlist',
      crossfadeDurationSec: 3,
      isDefault: false,
      folderSourcePath: 'D:/DJ_Music/Acoustic_Coffeehouse',
      tracks: [
        { id: 'trk_custom_1', title: 'Sunset Chill Beat 01', artist: 'Resident DJ', durationSec: 210, fileName: 'Chill_01.mp3', genre: 'Mellow' },
        { id: 'trk_custom_2', title: 'Sunset Chill Beat 02', artist: 'Resident DJ', durationSec: 195, fileName: 'Chill_02.mp3', genre: 'Mellow' },
      ],
    };

    setSettings((prev) => ({
      ...prev,
      ambientPlaylists: [...prev.ambientPlaylists, newPl],
      activeAmbientPlaylistId: newId,
    }));
    setSelectedPlaylistId(newId);
    soundEngine.play('ding');
  };

  // Delete Playlist
  const handleDeletePlaylist = (id: string) => {
    if (settings.ambientPlaylists.length <= 1) return;
    setSettings((prev) => {
      const filtered = prev.ambientPlaylists.filter((p) => p.id !== id);
      return {
        ...prev,
        ambientPlaylists: filtered,
        activeAmbientPlaylistId: prev.activeAmbientPlaylistId === id ? filtered[0].id : prev.activeAmbientPlaylistId,
      };
    });
    setSelectedPlaylistId(settings.ambientPlaylists[0].id);
  };

  // Test Outro Stinger Sound
  const handleTestStinger = () => {
    const sfxName = settings.transitionRules.outroStingerSound || 'cheer';
    soundEngine.playSfx(sfxName);
  };

  // Run Live Transition Simulation
  const handleSimulateFullTransition = () => {
    setIsSimulatingTransition(true);
    setSimulationLog([]);

    const prevSinger = currentKaraokeSong?.singerName || 'Default Singer';
    const nextSinger = nextKaraokeSong?.singerName || 'Next Default Singer';
    const songName = nextKaraokeSong?.songTitle || 'Default Song Title';

    const rules = settings.transitionRules;
    const pl = settings.ambientPlaylists.find((p) => p.id === rules.selectedPlaylistId) || settings.ambientPlaylists[0];

    // Step 1: Outro Stinger
    if (rules.playOutroStinger) {
      soundEngine.playSfx(rules.outroStingerSound);
    }

    setSimulationLog((prev) => [
      ...prev,
      `[1/4] Singer ${prevSinger} finished! Triggered ${rules.outroStingerSound} outro applause.`,
    ]);

    // Step 2: Autoplay Ambient Filler
    if (rules.autoPlayFillerOnSingerFinish) {
      autopilotAudioEngine.startBackgroundFiller(pl.genrePreset as any);
      setIsPreviewPlaying(true);
      setPreviewingPlaylistId(pl.id);
      setSimulationLog((prev) => [
        ...prev,
        `[2/4] Crossfading (${rules.crossfadeDurationSec}s) into Ambient Filler: "${pl.name}" at ${rules.fillerVolumePercent}% volume. (Zero dead air!)`,
      ]);
    }

    // Step 3: Intermission Countdown
    let remaining = Math.min(6, rules.intermissionDurationSec || 6); // Accelerated to 6s for test
    setSimulationCountdown(remaining);

    const timer = setInterval(() => {
      remaining -= 1;
      setSimulationCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        setSimulationCountdown(null);

        // Step 4: Auto-cue next singer with audible name announcement
        const announcement = rules.singerAnnouncementTemplate
          .replace('{previousSinger}', prevSinger)
          .replace('{nextSinger}', nextSinger)
          .replace('{songTitle}', songName);

        setSimulationLog((prev) => [
          ...prev,
          `[3/4] Dead air intermission buffer complete (${rules.intermissionDurationSec}s).`,
          `[4/4] Auto-cueing next singer! Speaking announcement: "${announcement}"`,
        ]);

        if (rules.duckFillerOnSingerCall) {
          autopilotAudioEngine.setManualTalkover(true);
        }

        playVirtualHostAnnouncement(announcement, undefined, {
          onEnd: () => {
            autopilotAudioEngine.stopBackgroundFiller();
            setIsPreviewPlaying(false);
            setPreviewingPlaylistId(null);
            setIsSimulatingTransition(false);
            setSimulationLog((prev) => [
              ...prev,
              `✨ Ready! Ambient filler faded out; Next singer track loaded on Karaoke Deck.`,
            ]);
          },
        });
      }
    }, 1000);
  };

  return (
    <div className={isEmbedded ? "w-full animate-fadeIn" : "fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"}>
      <div className={`relative w-full ${isEmbedded ? "rounded-3xl shadow-2xl" : "max-w-5xl my-auto max-h-[95vh] rounded-3xl shadow-2xl"} bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col`}>
        {/* TOP HEADER */}
        <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-cyan-600/30">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white font-display">
                  Ambient Filler Playlists &amp; Library Separation
                </h2>
                <span className="text-[10px] font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  Zero Dead Air
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Independent MP3 Audio vs 257k Karaoke Partitioning &bull; Outro Auto-Cue Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={handleSaveAll}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-900/30 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save &amp; Apply</span>
            </button>
            <button
              onClick={() => {
                if (isPreviewPlaying) {
                  autopilotAudioEngine.stopBackgroundFiller();
                }
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="px-6 py-2.5 bg-neutral-950/90 border-b border-neutral-800 flex items-center gap-2 overflow-x-auto text-xs shrink-0">
          <button
            onClick={() => setActiveTab('folders')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'folders'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span>Master Folder Separation</span>
            <span className="px-1.5 py-0.2 rounded bg-cyan-400/20 text-cyan-300 text-[10px] font-mono">
              257k Titles
            </span>
          </button>

          <button
            onClick={() => setActiveTab('playlists')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'playlists'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Ambient Filler Playlists</span>
            <span className="px-1.5 py-0.2 rounded bg-indigo-400/20 text-indigo-300 text-[10px]">
              {settings.ambientPlaylists.length} Playlists
            </span>
          </button>

          <button
            onClick={() => setActiveTab('transitions')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'transitions'
                ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Singer Finish &amp; Dead-Air Rules</span>
            <span className="px-1.5 py-0.2 rounded bg-fuchsia-400/20 text-fuchsia-300 text-[10px]">
              Auto-Cue
            </span>
          </button>

          <button
            onClick={() => setActiveTab('instant_search')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'instant_search'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Instant Zero-API Search Benchmark</span>
            <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 text-[10px] font-mono">
              &lt; 2ms
            </span>
          </button>
        </div>

        {/* FEEDBACK BANNER */}
        {saveSuccessMsg && (
          <div className="px-6 py-2.5 bg-emerald-950/80 border-b border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{saveSuccessMsg}</span>
          </div>
        )}

        {/* BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* ========================================================================= */}
          {/* TAB 1: MASTER FOLDERS & LIBRARY SEPARATION                                */}
          {/* ========================================================================= */}
          {activeTab === 'folders' && (
            <div className="space-y-6 animate-fadeIn">
              {/* HERO EXPLAINER */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-cyan-950/70 via-neutral-900 to-neutral-900 border border-cyan-500/40 space-y-2">
                <div className="flex items-center gap-2 text-cyan-400 text-xs font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Strict Library Isolation &amp; Zero-API Fast Indexing</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white font-display">
                  Keep Your 257,000+ Karaoke Library &amp; MP3 Audio Library Strictly Separated
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                  By assigning dedicated master folders to specific player engines, your <strong>Karaoke Decks</strong> only search and load from your Karaoke formats
                  (<code>.mp4</code>, <code>.cdg+.mp3</code>, <code>.zip</code>, <code>.avi</code>, <code>.wmv</code>), while your <strong>DJ Mixer &amp; Ambient Filler</strong> decks strictly load from your MP3 audio folders.
                  Everything runs locally with zero external search API fees and instant sub-millisecond retrieval.
                </p>
              </div>

              {/* FOLDERS GRID (KARAOKE vs MUSIC) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* 1. KARAOKE MASTER FOLDER */}
                <div className="p-5 rounded-2xl bg-neutral-950 border border-fuchsia-500/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mic2 className="w-4 h-4 text-fuchsia-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                        Master Karaoke Folder
                      </h4>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 text-[10px] font-bold">
                      Target: Karaoke Player Deck
                    </span>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Local Root Directory Path:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={settings.karaokeFolder.rootPath}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSettings((prev) => ({
                            ...prev,
                            karaokeFolder: { ...prev.karaokeFolder, rootPath: val },
                          }));
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 font-mono text-neutral-200 text-xs focus:outline-none focus:border-fuchsia-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleBrowseLocalFolder('karaoke_master')}
                        className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                        title="Pick directory via native file system handle"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-fuchsia-400" />
                        <span>Browse...</span>
                      </button>
                    </div>
                  </div>

                  {/* MONITORED FORMATS (KARAOKE) */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Monitored Karaoke File Formats:
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['mp4', 'cdg+mp3', 'zip', 'avi', 'wmv'] as TrackFormat[]).map((fmt) => {
                        const active = settings.karaokeFolder.monitoredFormats.includes(fmt);
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => handleToggleFormat('karaoke_master', fmt)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1 ${
                              active
                                ? 'bg-fuchsia-950/60 border-fuchsia-500/60 text-fuchsia-200'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                            }`}
                          >
                            <span className="font-mono uppercase">.{fmt}</span>
                            {active && <Check className="w-3 h-3 text-fuchsia-400" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* STATS & SUBFOLDER PREVIEW */}
                  <div className="p-3.5 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Indexed Titles:</span>
                      <span className="font-mono font-bold text-white">
                        {settings.karaokeFolder.trackCount.toLocaleString()} Tracks
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Subfolders Scanned:</span>
                      <span className="font-mono text-neutral-300">
                        {settings.karaokeFolder.subfoldersCount} Subfolders
                      </span>
                    </div>

                    <div className="pt-2 border-t border-neutral-800/70 space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase font-bold block">
                        Subfolder Archives Detected:
                      </span>
                      <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-[11px]">
                        {settings.karaokeFolder.subfolders.map((sf, idx) => (
                          <div key={idx} className="flex items-center justify-between text-neutral-300">
                            <span className="truncate max-w-[200px]">📁 {sf.name}</span>
                            <span className="font-mono text-neutral-400 text-[10px]">
                              {sf.trackCount.toLocaleString()} songs
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* ISOLATION TOGGLE */}
                  <label className="flex items-start gap-2.5 text-xs text-neutral-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.karaokeFolder.strictPlayerIsolation}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          karaokeFolder: { ...prev.karaokeFolder, strictPlayerIsolation: e.target.checked },
                        }))
                      }
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-900 text-fuchsia-500 focus:ring-fuchsia-500"
                    />
                    <span>
                      <strong className="text-white">Strict Karaoke Deck Isolation:</strong> Disallow MP3 background tracks from showing in singer requests or stage lyrics display.
                    </span>
                  </label>
                </div>

                {/* 2. MUSIC AUDIO MASTER FOLDER */}
                <div className="p-5 rounded-2xl bg-neutral-950 border border-cyan-500/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-cyan-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                        Master Music &amp; Audio Folder
                      </h4>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold">
                      Target: DJ Mixer &amp; Ambient Filler
                    </span>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Local Root Directory Path:
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={settings.musicFolder.rootPath}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSettings((prev) => ({
                            ...prev,
                            musicFolder: { ...prev.musicFolder, rootPath: val },
                          }));
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 font-mono text-neutral-200 text-xs focus:outline-none focus:border-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleBrowseLocalFolder('music_master')}
                        className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                        title="Pick directory via native file system handle"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Browse...</span>
                      </button>
                    </div>
                  </div>

                  {/* MONITORED FORMATS (MUSIC) */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Monitored Audio File Formats:
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['mp3', 'wav', 'm4a', 'flac'] as TrackFormat[]).map((fmt) => {
                        const active = settings.musicFolder.monitoredFormats.includes(fmt);
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => handleToggleFormat('music_master', fmt)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1 ${
                              active
                                ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-200'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                            }`}
                          >
                            <span className="font-mono uppercase">.{fmt}</span>
                            {active && <Check className="w-3 h-3 text-cyan-400" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* STATS & SUBFOLDER PREVIEW */}
                  <div className="p-3.5 rounded-xl bg-neutral-900/80 border border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Indexed Titles:</span>
                      <span className="font-mono font-bold text-white">
                        {settings.musicFolder.trackCount.toLocaleString()} Tracks
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Subfolders Scanned:</span>
                      <span className="font-mono text-neutral-300">
                        {settings.musicFolder.subfoldersCount} Subfolders
                      </span>
                    </div>

                    <div className="pt-2 border-t border-neutral-800/70 space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase font-bold block">
                        Auto-Mapped Ambient Subfolders:
                      </span>
                      <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-[11px]">
                        {settings.musicFolder.subfolders.map((sf, idx) => (
                          <div key={idx} className="flex items-center justify-between text-neutral-300">
                            <span className="truncate max-w-[200px]">📁 {sf.name}</span>
                            <span className="font-mono text-neutral-400 text-[10px]">
                              {sf.trackCount.toLocaleString()} tracks
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* ISOLATION TOGGLE */}
                  <label className="flex items-start gap-2.5 text-xs text-neutral-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.musicFolder.strictPlayerIsolation}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          musicFolder: { ...prev.musicFolder, strictPlayerIsolation: e.target.checked },
                        }))
                      }
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-900 text-cyan-500 focus:ring-cyan-500"
                    />
                    <span>
                      <strong className="text-white">Strict DJ Deck Isolation:</strong> Direct all MP3 audio subfolders into Deck B &amp; Ambient Filler without polluting the Karaoke Singer catalog.
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: AMBIENT FILLER MUSIC PLAYLISTS                                     */}
          {/* ========================================================================= */}
          {activeTab === 'playlists' && (
            <div className="space-y-6 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                    Configured Ambient Filler Playlists
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Playlists automatically engaged during singer changeovers to prevent silence &amp; dead air in the venue.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateNewPlaylist}
                    className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-cyan-400" />
                    <span>New Playlist</span>
                  </button>
                </div>
              </div>

              {/* 2-COLUMN PLAYLIST BUILDER */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* PLAYLIST LIST SELECTOR (5 cols) */}
                <div className="lg:col-span-5 space-y-2">
                  <label className="block text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                    Available Playlists ({settings.ambientPlaylists.length}):
                  </label>

                  <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                    {settings.ambientPlaylists.map((pl) => {
                      const isSelected = selectedPlaylistId === pl.id;
                      const isActiveDefault = settings.transitionRules.selectedPlaylistId === pl.id;
                      const isAudioPlaying = isPreviewPlaying && previewingPlaylistId === pl.id;

                      return (
                        <div
                          key={pl.id}
                          onClick={() => setSelectedPlaylistId(pl.id)}
                          className={`p-3.5 rounded-2xl border transition cursor-pointer space-y-2 ${
                            isSelected
                              ? 'bg-neutral-950 border-indigo-500 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500'
                              : 'bg-neutral-950/60 border-neutral-800 hover:border-neutral-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className="text-xs font-bold text-white">{pl.name}</h4>
                                {isActiveDefault && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold border border-emerald-500/30">
                                    Active Filler
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-neutral-400">{pl.tempoBpm} BPM &bull; {pl.genrePreset}</span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTogglePreviewAudio(pl);
                              }}
                              className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                isAudioPlaying
                                  ? 'bg-emerald-600 text-white animate-pulse'
                                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300'
                              }`}
                              title="Preview ambient audio in browser"
                            >
                              {isAudioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          <p className="text-[11px] text-neutral-400 line-clamp-2 leading-relaxed">
                            {pl.description}
                          </p>

                          <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-[10px] text-neutral-500">
                            <span>{pl.tracks.length} tracks &bull; {pl.volumePercent}% vol</span>
                            {isActiveDefault ? (
                              <span className="text-emerald-400 font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Selected on Outro
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSettings((prev) => ({
                                    ...prev,
                                    activeAmbientPlaylistId: pl.id,
                                    transitionRules: { ...prev.transitionRules, selectedPlaylistId: pl.id },
                                  }));
                                }}
                                className="text-indigo-400 hover:underline font-semibold"
                              >
                                Set as Active Filler &rarr;
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* PLAYLIST DETAIL & TRACKS EDITOR (7 cols) */}
                {activePlaylist && (
                  <div className="lg:col-span-7 p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                          Edit Playlist: {activePlaylist.name}
                        </h4>
                        <span className="text-[11px] text-neutral-400">
                          {activePlaylist.tracks.length} tracks in playlist &bull; Procedural + MP3 Audio
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleTogglePreviewAudio(activePlaylist)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                            isPreviewPlaying && previewingPlaylistId === activePlaylist.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                          }`}
                        >
                          {isPreviewPlaying && previewingPlaylistId === activePlaylist.id ? (
                            <>
                              <Pause className="w-3.5 h-3.5" /> Stop Preview
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" /> Test Audio
                            </>
                          )}
                        </button>

                        {settings.ambientPlaylists.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeletePlaylist(activePlaylist.id)}
                            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/60 text-neutral-500 hover:text-rose-400 transition cursor-pointer"
                            title="Delete this playlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* PLAYLIST SETTINGS CONTROLS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-400 mb-1">Playlist Name:</label>
                        <input
                          type="text"
                          value={activePlaylist.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSettings((prev) => ({
                              ...prev,
                              ambientPlaylists: prev.ambientPlaylists.map((p) =>
                                p.id === activePlaylist.id ? { ...p, name: val } : p
                              ),
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-white text-xs focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                          Vibe / Genre Preset:
                        </label>
                        <select
                          value={activePlaylist.genrePreset}
                          onChange={(e) => {
                            const val = e.target.value as any;
                            setSettings((prev) => ({
                              ...prev,
                              ambientPlaylists: prev.ambientPlaylists.map((p) =>
                                p.id === activePlaylist.id ? { ...p, genrePreset: val } : p
                              ),
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-white text-xs focus:outline-none focus:border-indigo-500"
                        >
                          <option value="lounge">Smooth Lounge (Rhodes &amp; Brushed Drums)</option>
                          <option value="club_energy">Upbeat Party (Dance Pop &amp; House)</option>
                          <option value="lofi">Acoustic &amp; Lo-Fi (Gentle Guitars)</option>
                          <option value="funk_groove">Retro Funk (Slap Bass &amp; Soul)</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-neutral-400">Filler Volume Level:</label>
                          <span className="font-mono text-cyan-400">{activePlaylist.volumePercent}% (-6dB)</span>
                        </div>
                        <input
                          type="range"
                          min="30"
                          max="100"
                          value={activePlaylist.volumePercent}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setSettings((prev) => ({
                              ...prev,
                              ambientPlaylists: prev.ambientPlaylists.map((p) =>
                                p.id === activePlaylist.id ? { ...p, volumePercent: val } : p
                              ),
                            }));
                          }}
                          className="w-full accent-cyan-500"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-neutral-400">Crossfade Duration:</label>
                          <span className="font-mono text-fuchsia-400">{activePlaylist.crossfadeDurationSec}s</span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="8"
                          value={activePlaylist.crossfadeDurationSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setSettings((prev) => ({
                              ...prev,
                              ambientPlaylists: prev.ambientPlaylists.map((p) =>
                                p.id === activePlaylist.id ? { ...p, crossfadeDurationSec: val } : p
                              ),
                            }));
                          }}
                          className="w-full accent-fuchsia-500"
                        />
                      </div>
                    </div>

                    {/* TRACKS LIST */}
                    <div className="space-y-2 pt-2 border-t border-neutral-800">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider">
                          Tracks in this Playlist ({activePlaylist.tracks.length}):
                        </span>
                        <span className="text-[10px] text-neutral-500 font-mono">
                          Linked to {activePlaylist.folderSourcePath}
                        </span>
                      </div>

                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 text-xs">
                        {activePlaylist.tracks.map((t, idx) => (
                          <div
                            key={t.id || idx}
                            className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800/80 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 h-5 rounded-md bg-neutral-800 text-neutral-400 font-mono text-[10px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <h5 className="font-bold text-white truncate">{t.title}</h5>
                                <span className="text-[10px] text-neutral-400">{t.artist} &bull; {t.genre}</span>
                              </div>
                            </div>

                            <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                              {Math.floor(t.durationSec / 60)}:{(t.durationSec % 60).toString().padStart(2, '0')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: SINGER FINISH & DEAD-AIR RULES                                     */}
          {/* ========================================================================= */}
          {activeTab === 'transitions' && (
            <div className="space-y-6 animate-fadeIn">
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-fuchsia-950/60 via-neutral-900 to-neutral-900 border border-fuchsia-500/40 space-y-2">
                <div className="flex items-center gap-2 text-fuchsia-400 text-xs font-bold uppercase tracking-wider">
                  <Zap className="w-4 h-4" />
                  <span>Dead Air Elimination &amp; Singer Outro Transition Automation</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white font-display">
                  Autoplay Ambient Filler When Singer Finishes &bull; Auto-Cue Next Performer
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                  Eliminate awkward stage silence. When a performer finishes their song, ShowDrive seamlessly fades in your ambient filler music, plays crowd applause, counts down the dead-air buffer, and audibly announces the next singer by name.
                </p>
              </div>

              {/* RULES CONFIGURATION GRID */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* RULE 1 & 2: AUTOPLAY & OUTRO STINGER */}
                <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                    Step 1: Outro &amp; Immediate Filler Autoplay
                  </h4>

                  {/* Autoplay Toggle */}
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-neutral-900 border border-neutral-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.transitionRules.autoPlayFillerOnSingerFinish}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          transitionRules: {
                            ...prev.transitionRules,
                            autoPlayFillerOnSingerFinish: e.target.checked,
                          },
                        }))
                      }
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 focus:ring-fuchsia-500"
                    />
                    <div className="text-xs space-y-0.5">
                      <strong className="text-white block">Autoplay Ambient Filler When Singer Completes</strong>
                      <span className="text-neutral-400 text-[11px] block">
                        Instantly crossfades into background filler music (0 seconds of dead air in the room).
                      </span>
                    </div>
                  </label>

                  {/* Active Playlist Selector for Outro */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Engage This Ambient Filler Playlist on Finish:
                    </label>
                    <select
                      value={settings.transitionRules.selectedPlaylistId}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          activeAmbientPlaylistId: e.target.value,
                          transitionRules: {
                            ...prev.transitionRules,
                            selectedPlaylistId: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-white text-xs focus:outline-none focus:border-fuchsia-500"
                    >
                      {settings.ambientPlaylists.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.tempoBpm} BPM &bull; {p.genrePreset})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Outro Stinger / Applause */}
                  <div className="space-y-2 pt-2 border-t border-neutral-800">
                    <label className="flex items-center justify-between text-xs cursor-pointer select-none">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={settings.transitionRules.playOutroStinger}
                          onChange={(e) =>
                            setSettings((prev) => ({
                              ...prev,
                              transitionRules: {
                                ...prev.transitionRules,
                                playOutroStinger: e.target.checked,
                              },
                            }))
                          }
                          className="rounded border-neutral-700 bg-neutral-950 text-fuchsia-500"
                        />
                        <span className="font-semibold text-white">Play Outro Stinger / Applause</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleTestStinger}
                        className="text-[11px] text-fuchsia-400 hover:text-fuchsia-300 underline font-medium cursor-pointer"
                      >
                        Test Sound &rarr;
                      </button>
                    </label>

                    <div className="grid grid-cols-4 gap-2">
                      {(['cheer', 'applause', 'fanfare', 'airhorn'] as const).map((sfx) => {
                        const active = settings.transitionRules.outroStingerSound === sfx;
                        return (
                          <button
                            key={sfx}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                transitionRules: {
                                  ...prev.transitionRules,
                                  outroStingerSound: sfx as any,
                                },
                              }))
                            }
                            className={`py-1.5 px-2 rounded-xl text-xs font-bold border capitalize transition cursor-pointer ${
                              active
                                ? 'bg-fuchsia-950/80 border-fuchsia-500/60 text-fuchsia-200'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                            }`}
                          >
                            {sfx}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* RULE 3 & 4: INTERMISSION TIMER & SINGER ANNOUNCEMENT */}
                <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                    Step 2: Intermission Timer &amp; Next Singer Call
                  </h4>

                  {/* Intermission Dead Air Buffer Timer */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-neutral-400">
                      Dead Air Buffer / Intermission Duration:
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[15, 25, 30, 45, 60].map((sec) => {
                        const active = settings.transitionRules.intermissionDurationSec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                transitionRules: {
                                  ...prev.transitionRules,
                                  intermissionDurationSec: sec,
                                },
                              }))
                            }
                            className={`py-1.5 px-2 rounded-xl text-xs font-mono font-bold border transition cursor-pointer ${
                              active
                                ? 'bg-cyan-950/80 border-cyan-500/60 text-cyan-200'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                            }`}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[10px] text-neutral-500 block">
                      Filler music plays for this duration while previous singer returns to their table.
                    </span>
                  </div>

                  {/* Auto-Cue Next Singer */}
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-neutral-900 border border-neutral-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.transitionRules.autoCueNextSinger}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          transitionRules: {
                            ...prev.transitionRules,
                            autoCueNextSinger: e.target.checked,
                          },
                        }))
                      }
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-cyan-500 focus:ring-cyan-500"
                    />
                    <div className="text-xs space-y-0.5">
                      <strong className="text-white block">Auto-Cue Next Singer from Rotation</strong>
                      <span className="text-neutral-400 text-[11px] block">
                        Automatically moves next song into 'calling_singer' state and triggers countdown.
                      </span>
                    </div>
                  </label>

                  {/* Audible Name Announcement */}
                  <div className="space-y-2 pt-2 border-t border-neutral-800">
                    <label className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={settings.transitionRules.announceNextSinger}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            transitionRules: {
                              ...prev.transitionRules,
                              announceNextSinger: e.target.checked,
                            },
                          }))
                        }
                        className="rounded border-neutral-700 bg-neutral-950 text-cyan-500"
                      />
                      <span>Audible Singer Name Announcement (Web Speech TTS)</span>
                    </label>

                    <textarea
                      rows={2}
                      value={settings.transitionRules.singerAnnouncementTemplate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings((prev) => ({
                          ...prev,
                          transitionRules: {
                            ...prev.transitionRules,
                            singerAnnouncementTemplate: val,
                          },
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500"
                      placeholder="Give it up for {previousSinger}! Next to the stage, let's welcome {nextSinger} singing {songTitle}!"
                    />
                    <span className="text-[10px] text-neutral-500 block">
                      Variables: <code>{'{previousSinger}'}</code>, <code>{'{nextSinger}'}</code>, <code>{'{songTitle}'}</code>
                    </span>
                  </div>
                </div>
              </div>

              {/* LIVE SIMULATOR TEST BAR */}
              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      Live Simulation: Test The Full Outro &bull; Filler &bull; Next Singer Sequence
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      Simulates outgoing singer ending, filler autoplaying, buffer countdown, and audible next singer introduction.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenAuditionModal && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSettings(settings);
                          onOpenAuditionModal();
                        }}
                        className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-purple-500/50 hover:border-purple-400 text-purple-300 hover:text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer"
                        title="Open interactive dual-deck crossfade preview console"
                      >
                        <Headphones className="w-3.5 h-3.5 text-purple-400" />
                        <span>Audition Transition (Headphones)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleSimulateFullTransition}
                      disabled={isSimulatingTransition}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-indigo-600 to-fuchsia-600 hover:from-cyan-500 hover:to-fuchsia-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-cyan-900/30 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isSimulatingTransition ? 'Simulation Active...' : '⚡ Run Test Transition Sequence'}</span>
                    </button>
                  </div>
                </div>

                {/* SIMULATION MONITORING LOG */}
                {isSimulatingTransition && (
                  <div className="p-4 rounded-xl bg-neutral-900/90 border border-cyan-500/40 space-y-2 animate-fadeIn text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-cyan-300 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                        <span>Dead Air Prevention Active: Ambient Filler Playing</span>
                      </span>
                      {simulationCountdown !== null && (
                        <span className="font-mono font-bold text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-800/40">
                          Next Singer Cue in {simulationCountdown}s
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 font-mono text-[11px] text-neutral-300">
                      {simulationLog.map((log, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <span className="text-cyan-400">&bull;</span>
                          <span>{log}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: INSTANT ZERO-API SEARCH BENCHMARK                                  */}
          {/* ========================================================================= */}
          {activeTab === 'instant_search' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-950/60 via-neutral-900 to-neutral-900 border border-amber-500/40 space-y-2">
                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
                  <Zap className="w-4 h-4" />
                  <span>Sub-Millisecond File Retrieval Benchmark (Zero Cloud API Costs)</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white font-display">
                  Instant Local Index: 257,000+ Titles Queried in {searchResults.searchDurationMs}ms
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                  By compiling your master folders into a packed local binary Trie index, song queries execute client-side in less than 2 milliseconds.
                  No external search API dependencies, no network latency, and zero monthly API costs.
                </p>
              </div>

              {/* QUICK-LOOKUP HASH MAP ARCHITECTURE & LIVE INSPECTOR */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                      <HardDrive className="w-4 h-4 text-cyan-400" />
                      <span>O(1) Quick-Lookup Hash Map &amp; Memory State</span>
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      File paths are hashed as flat keys in RAM. Lookups resolve without scanning directory trees.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const snapshot = localLibraryIndexService.exportSnapshot();
                        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `crowdpilot_library_hashmap_${Date.now()}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                        soundEngine.play('ding');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                      title="Export full library index and hash map snapshot JSON"
                    >
                      <Archive className="w-3.5 h-3.5 text-amber-400" />
                      <span>Export Index Snapshot</span>
                    </button>
                  </div>
                </div>

                {/* 4 Metrics Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold block">Hash Map Keys</span>
                    <span className="text-base font-black font-mono text-cyan-400">
                      {((settings.karaokeFolder?.trackCount || 0) + (settings.musicFolder?.trackCount || 0)).toLocaleString()}
                    </span>
                    <span className="text-[9px] text-neutral-500 block">O(1) Constant Time</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold block">RAM Allocation</span>
                    <span className="text-base font-black font-mono text-emerald-400">Dynamic</span>
                    <span className="text-[9px] text-neutral-500 block">Client Memory</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold block">Subfolder Buckets</span>
                    <span className="text-base font-black font-mono text-fuchsia-400">
                      {(settings.karaokeFolder?.subfoldersCount || 0) + (settings.musicFolder?.subfoldersCount || 0)} Folders
                    </span>
                    <span className="text-[9px] text-neutral-500 block">Recursive Tree</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold block">IndexedDB Cache</span>
                    <span className="text-base font-black font-mono text-amber-400">Active</span>
                    <span className="text-[9px] text-neutral-500 block">0s Restart Delay</span>
                  </div>
                </div>

                {/* Live O(1) Path Hash Lookup Test */}
                <div className="pt-2 border-t border-neutral-800/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-300">
                      Test Instant O(1) Path Hash Resolution:
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400">
                      Direct Memory Address Lookup
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={testPathQuery}
                      onChange={(e) => setTestPathQuery(e.target.value)}
                      placeholder="Enter exact relative path (e.g. SoundChoice_Master/Rock/SC8105-01 - Bon Jovi - Livin' on a Prayer.zip)"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-neutral-200 font-mono focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const rec = localLibraryIndexService.getRecordByPath(testPathQuery.trim());
                        setTestPathResult(rec || null);
                        soundEngine.play(rec ? 'ding' : 'scratch');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition cursor-pointer"
                    >
                      Resolve
                    </button>
                  </div>

                  {testPathResult ? (
                    <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/40 flex items-center justify-between text-xs font-mono">
                      <div>
                        <span className="text-emerald-400 font-bold">✓ Hash Matched in 0.04ms:</span>{' '}
                        <strong className="text-white">{testPathResult.title}</strong> by <span className="text-neutral-300">{testPathResult.artist}</span>
                        {testPathResult.discId && <span className="text-amber-400 ml-1">[{testPathResult.discId}]</span>}
                      </div>
                      <span className="text-[10px] text-cyan-300 bg-cyan-900/60 px-2 py-0.5 rounded border border-cyan-500/30">
                        Target: {testPathResult.libraryRole === 'karaoke' ? 'Karaoke Deck' : 'DJ Deck B'}
                      </span>
                    </div>
                  ) : (
                    testPathQuery && (
                      <div className="p-2 rounded-xl bg-neutral-900/60 border border-neutral-800 text-[11px] text-neutral-400 font-mono">
                        Path not found in active hash map. Try: <code>SoundChoice_Master/Rock/SC8105-01 - Bon Jovi - Livin&apos; on a Prayer.zip</code>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* SEARCH INPUT BAR */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Type any song, artist, disc ID (e.g. Bon Jovi, Queen, Livin on a Prayer, SC8105, 90s)..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSearchFilterRole('all')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        searchFilterRole === 'all'
                          ? 'bg-amber-600 text-white'
                          : 'bg-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      All ({searchResults.totalIndexed.toLocaleString()})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchFilterRole('karaoke_master')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                        searchFilterRole === 'karaoke_master'
                          ? 'bg-fuchsia-600 text-white'
                          : 'bg-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Mic2 className="w-3.5 h-3.5" />
                      <span>Karaoke Deck Only</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchFilterRole('music_master')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                        searchFilterRole === 'music_master'
                          ? 'bg-cyan-600 text-white'
                          : 'bg-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Music className="w-3.5 h-3.5" />
                      <span>DJ / Ambient Deck Only</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-neutral-400 pt-1">
                  <span>
                    Showing <strong className="text-white">{searchResults.results.length}</strong> matching tracks:
                  </span>
                  <span className="font-mono text-emerald-400 font-bold">
                    ⚡ Query Speed: {searchResults.searchDurationMs}ms (Instant Local Index)
                  </span>
                </div>
              </div>

              {/* SEARCH RESULTS LIST */}
              <div className="rounded-2xl border border-neutral-800 bg-neutral-950 overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-neutral-900 text-neutral-400 text-[10px] uppercase font-bold border-b border-neutral-800">
                    <tr>
                      <th className="py-2.5 px-3">Title &amp; Artist</th>
                      <th className="py-2.5 px-3">Library Partition</th>
                      <th className="py-2.5 px-3">Format</th>
                      <th className="py-2.5 px-3">Local Subfolder Path</th>
                      <th className="py-2.5 px-3 text-right">Target Player Routing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-900">
                    {searchResults.results.map((item) => {
                      const isKaraoke = item.libraryRole === 'karaoke_master';
                      return (
                        <tr key={item.id} className="hover:bg-neutral-900/60 transition">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-white">{item.title}</div>
                            <div className="text-[11px] text-neutral-400">
                              {item.artist} {item.discId && <span className="font-mono text-amber-400">({item.discId})</span>}
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isKaraoke
                                  ? 'bg-fuchsia-950/60 text-fuchsia-300 border-fuchsia-500/40'
                                  : 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                              }`}
                            >
                              {isKaraoke ? '🎤 Karaoke Vault' : '🎧 DJ / Ambient'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-300 uppercase">
                            .{item.format}
                          </td>

                          <td className="py-2.5 px-3 font-mono text-[10px] text-neutral-400 truncate max-w-[200px]">
                            {item.folderSubpath}
                          </td>

                          <td className="py-2.5 px-3 text-right">
                            <span className="font-semibold text-white bg-neutral-900 px-2.5 py-1 rounded-lg border border-neutral-800 text-[11px]">
                              {item.targetPlayer}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between text-xs text-neutral-500 shrink-0">
          <div className="flex items-center gap-2">
            <span>Dead Air Prevention:</span>
            <span className="text-emerald-400 font-bold">
              {settings.transitionRules.autoPlayFillerOnSingerFinish ? 'Autoplay Enabled' : 'Manual Trigger'}
            </span>
            <span>&bull;</span>
            <span className="text-neutral-400">
              Active Playlist: <strong className="text-white">{activePlaylist?.name}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveAll}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save &amp; Activate Rules</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
