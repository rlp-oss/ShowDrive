import React, { useState, useMemo, useEffect } from 'react';
import {
  DjMusicTrack,
  DjPlaylist,
  SortField,
  SortDirection,
  getAssignedMusicFolder,
  loadDjPlaylists,
  saveDjPlaylists,
  loadAllDjTracks,
  saveCustomDjTrack,
} from '../data/djMusicLibrary';
import {
  Search,
  Music,
  Disc,
  Sliders,
  Plus,
  Trash2,
  Edit2,
  Folder,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Play,
  Pause,
  Check,
  X,
  ListPlus,
  ListMusic,
  Sparkles,
  Volume2,
  ChevronUp,
  ChevronDown,
  Layers,
  Filter,
} from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

export interface DjMusicLibraryBrowserProps {
  onLoadTrackDeckA: (track: DjMusicTrack) => void;
  onLoadTrackDeckB: (track: DjMusicTrack) => void;
  loadedDeckATrackId?: string | null;
  loadedDeckBTrackId?: string | null;
  compactMode?: boolean;
}

export const DjMusicLibraryBrowser: React.FC<DjMusicLibraryBrowserProps> = ({
  onLoadTrackDeckA,
  onLoadTrackDeckB,
  loadedDeckATrackId,
  loadedDeckBTrackId,
  compactMode = false,
}) => {
  // Assigned music folder path
  const [assignedFolder, setAssignedFolder] = useState<string>(getAssignedMusicFolder());

  // All tracks state (initialized from library + persistent additions)
  const [tracks, setTracks] = useState<DjMusicTrack[]>(() => loadAllDjTracks());

  // Playlists state
  const [playlists, setPlaylists] = useState<DjPlaylist[]>(() => loadDjPlaylists());
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('all'); // 'all' or playlist id

  // Search query & filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSubfolder, setSelectedSubfolder] = useState<string>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [selectedVersion, setSelectedVersion] = useState<string>('all');
  const [selectedBpmBracket, setSelectedBpmBracket] = useState<string>('all');

  // Quick Sort state (artist, title, bpm, genre, version)
  const [sortField, setSortField] = useState<SortField>('artist');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // UI state for creating/editing playlist
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState<boolean>(false);
  const [newPlaylistName, setNewPlaylistName] = useState<string>('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState<string>('');
  const [newPlaylistGenre, setNewPlaylistGenre] = useState<string>('Party Mix');

  const [isEditingPlaylist, setIsEditingPlaylist] = useState<boolean>(false);
  const [editPlaylistName, setEditPlaylistName] = useState<string>('');
  const [editPlaylistDesc, setEditPlaylistDesc] = useState<string>('');

  // Audio preview simulation state
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);

  // Feedback notifications
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Unique subfolders
  const availableSubfolders = useMemo(() => {
    const set = new Set<string>();
    tracks.forEach((t) => {
      if (t.subfolder) set.add(t.subfolder);
    });
    return Array.from(set).sort();
  }, [tracks]);

  // Unique genres
  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    tracks.forEach((t) => {
      if (t.genre) set.add(t.genre);
    });
    return Array.from(set).sort();
  }, [tracks]);

  // Unique versions
  const availableVersions = useMemo(() => {
    const set = new Set<string>();
    tracks.forEach((t) => {
      if (t.version) set.add(t.version);
    });
    return Array.from(set).sort();
  }, [tracks]);

  // Refresh assigned folder from localStorage on mount/focus
  useEffect(() => {
    const handleUpdateFolder = () => {
      setAssignedFolder(getAssignedMusicFolder());
    };
    window.addEventListener('storage', handleUpdateFolder);
    return () => window.removeEventListener('storage', handleUpdateFolder);
  }, []);

  const triggerFeedback = (msg: string) => {
    setFeedbackNotice(msg);
    setTimeout(() => setFeedbackNotice(null), 3500);
  };

  // Sort toggle handler
  const handleSortToggle = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    soundEngine.play('ding');
  };

  // Filtered & Sorted Tracks
  const filteredTracks = useMemo(() => {
    let list = [...tracks];

    // Playlist filter
    if (selectedPlaylistId !== 'all') {
      const activePl = playlists.find((p) => p.id === selectedPlaylistId);
      if (activePl) {
        const idSet = new Set(activePl.trackIds);
        list = list.filter((t) => idSet.has(t.id));
      }
    }

    // Search query
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((t) => {
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q) ||
          t.version.toLowerCase().includes(q) ||
          t.subfolder.toLowerCase().includes(q) ||
          t.key.toLowerCase().includes(q) ||
          t.bpm.toString().includes(q)
        );
      });
    }

    // Subfolder filter
    if (selectedSubfolder !== 'all') {
      list = list.filter((t) => t.subfolder === selectedSubfolder);
    }

    // Genre filter
    if (selectedGenre !== 'all') {
      list = list.filter((t) => t.genre.toLowerCase().includes(selectedGenre.toLowerCase()));
    }

    // Version filter
    if (selectedVersion !== 'all') {
      list = list.filter((t) => t.version.toLowerCase() === selectedVersion.toLowerCase());
    }

    // BPM bracket filter
    if (selectedBpmBracket !== 'all') {
      if (selectedBpmBracket === '<100') list = list.filter((t) => t.bpm < 100);
      else if (selectedBpmBracket === '100-115') list = list.filter((t) => t.bpm >= 100 && t.bpm <= 115);
      else if (selectedBpmBracket === '116-124') list = list.filter((t) => t.bpm >= 116 && t.bpm <= 124);
      else if (selectedBpmBracket === '125-130') list = list.filter((t) => t.bpm >= 125 && t.bpm <= 130);
      else if (selectedBpmBracket === '>130') list = list.filter((t) => t.bpm > 130);
    }

    // Sort
    list.sort((a, b) => {
      let comp = 0;
      if (sortField === 'artist') {
        comp = a.artist.localeCompare(b.artist);
      } else if (sortField === 'title') {
        comp = a.title.localeCompare(b.title);
      } else if (sortField === 'bpm') {
        comp = a.bpm - b.bpm;
      } else if (sortField === 'genre') {
        comp = a.genre.localeCompare(b.genre);
      } else if (sortField === 'version') {
        comp = a.version.localeCompare(b.version);
      }
      return sortDirection === 'asc' ? comp : -comp;
    });

    return list;
  }, [
    tracks,
    playlists,
    selectedPlaylistId,
    searchQuery,
    selectedSubfolder,
    selectedGenre,
    selectedVersion,
    selectedBpmBracket,
    sortField,
    sortDirection,
  ]);

  // Playlist management actions
  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;

    const newPl: DjPlaylist = {
      id: `pl_custom_${Date.now()}`,
      name: newPlaylistName.trim(),
      description: newPlaylistDesc.trim() || 'Custom DJ Set Playlist',
      genreTag: newPlaylistGenre.trim(),
      createdAt: Date.now(),
      trackIds: [],
    };

    const updated = [...playlists, newPl];
    setPlaylists(updated);
    saveDjPlaylists(updated);
    setSelectedPlaylistId(newPl.id);
    setIsCreatingPlaylist(false);
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    triggerFeedback(`✓ Created playlist "${newPl.name}"!`);
    soundEngine.play('fanfare');
  };

  const handleUpdatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPlaylistName.trim()) return;

    const updated = playlists.map((p) => {
      if (p.id === selectedPlaylistId) {
        return {
          ...p,
          name: editPlaylistName.trim(),
          description: editPlaylistDesc.trim(),
        };
      }
      return p;
    });

    setPlaylists(updated);
    saveDjPlaylists(updated);
    setIsEditingPlaylist(false);
    triggerFeedback(`✓ Updated playlist details.`);
    soundEngine.play('ding');
  };

  const handleDeletePlaylist = (id: string) => {
    const pl = playlists.find((p) => p.id === id);
    if (!pl) return;
    if (pl.isDefault) {
      if (!confirm(`Are you sure you want to delete the built-in playlist "${pl.name}"?`)) return;
    }
    const updated = playlists.filter((p) => p.id !== id);
    setPlaylists(updated);
    saveDjPlaylists(updated);
    setSelectedPlaylistId('all');
    triggerFeedback(`Removed playlist "${pl.name}".`);
    soundEngine.play('scratch');
  };

  const handleAddTrackToPlaylist = (trackId: string, playlistId: string) => {
    const targetPl = playlists.find((p) => p.id === playlistId);
    if (!targetPl) return;

    if (targetPl.trackIds.includes(trackId)) {
      triggerFeedback(`Track is already in "${targetPl.name}".`);
      return;
    }

    const updated = playlists.map((p) => {
      if (p.id === playlistId) {
        return {
          ...p,
          trackIds: [...p.trackIds, trackId],
        };
      }
      return p;
    });

    setPlaylists(updated);
    saveDjPlaylists(updated);
    triggerFeedback(`✓ Added track to playlist "${targetPl.name}"!`);
    soundEngine.play('ding');
  };

  const handleRemoveTrackFromPlaylist = (trackId: string, playlistId: string) => {
    const updated = playlists.map((p) => {
      if (p.id === playlistId) {
        return {
          ...p,
          trackIds: p.trackIds.filter((id) => id !== trackId),
        };
      }
      return p;
    });

    setPlaylists(updated);
    saveDjPlaylists(updated);
    triggerFeedback(`Track removed from playlist.`);
    soundEngine.play('scratch');
  };

  const handleMoveTrackInPlaylist = (trackId: string, direction: 'up' | 'down') => {
    const activePl = playlists.find((p) => p.id === selectedPlaylistId);
    if (!activePl) return;

    const ids = [...activePl.trackIds];
    const idx = ids.indexOf(trackId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;

    const temp = ids[idx];
    ids[idx] = ids[targetIdx];
    ids[targetIdx] = temp;

    const updated = playlists.map((p) => {
      if (p.id === selectedPlaylistId) {
        return { ...p, trackIds: ids };
      }
      return p;
    });

    setPlaylists(updated);
    saveDjPlaylists(updated);
  };

  const handleLoadPlaylistToDeckB = (playlist: DjPlaylist) => {
    if (playlist.trackIds.length === 0) {
      triggerFeedback(`Playlist "${playlist.name}" is empty. Add songs first.`);
      return;
    }
    const firstTrack = tracks.find((t) => t.id === playlist.trackIds[0]);
    if (firstTrack) {
      onLoadTrackDeckB(firstTrack);
      triggerFeedback(`✓ Loaded "${firstTrack.title}" (${playlist.name}) to Deck B!`);
      soundEngine.play('fanfare');
    }
  };

  const handleTogglePreview = (track: DjMusicTrack) => {
    if (previewingTrackId === track.id) {
      setPreviewingTrackId(null);
    } else {
      setPreviewingTrackId(track.id);
      soundEngine.play('ding');
      // Automatically stop preview after 5s
      setTimeout(() => {
        setPreviewingTrackId((prev) => (prev === track.id ? null : prev));
      }, 5000);
    }
  };

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId);

  return (
    <div className="bg-neutral-900 border-2 border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
      {/* ========================================================================= */}
      {/* 1. ASSIGNED FOLDER BANNER & SEARCH BAR */}
      {/* ========================================================================= */}
      <div className="bg-neutral-950 p-3 sm:p-4 rounded-2xl border border-cyan-500/30 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-850 pb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
              <Folder className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400">
                  Assigned Music Folder
                </span>
                <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[9px] font-bold border border-emerald-500/30">
                  Live Sync
                </span>
              </div>
              <p className="text-xs font-mono text-white truncate font-bold" title={assignedFolder}>
                {assignedFolder}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span className="px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300 font-mono text-[11px]">
              <strong className="text-cyan-400">{filteredTracks.length}</strong> / 68,450 Tracks
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-400 font-mono text-[11px] hidden md:inline">
              {playlists.length} Playlists
            </span>
          </div>
        </div>

        {/* SEARCH BAR & SUBFOLDER FILTER */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          {/* Main search input */}
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assigned music folder by Artist, Song Title, Genre, Version, BPM..."
              className="w-full bg-neutral-900 border border-neutral-700 focus:border-cyan-400 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-neutral-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Subfolder Filter Dropdown */}
          <div className="sm:col-span-4">
            <select
              value={selectedSubfolder}
              onChange={(e) => setSelectedSubfolder(e.target.value)}
              className="w-full bg-neutral-900 border border-neutral-700 focus:border-cyan-400 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="all">📁 All Subfolders ({tracks.length})</option>
              {availableSubfolders.map((sf) => (
                <option key={sf} value={sf}>
                  📁 {sf}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {feedbackNotice && (
        <div className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs px-3 py-1.5 rounded-xl flex items-center justify-between animate-fadeIn">
          <span>{feedbackNotice}</span>
          <button onClick={() => setFeedbackNotice(null)} className="text-emerald-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. PLAYLIST MENU & MANAGEMENT */}
      {/* ========================================================================= */}
      <div className="bg-neutral-950 p-3 sm:p-4 rounded-2xl border border-neutral-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListMusic className="w-4 h-4 text-fuchsia-400" />
            <span className="text-xs font-black uppercase tracking-wider text-fuchsia-300">
              DJ Playlist Manager:
            </span>

            {/* Playlist Selector Dropdown */}
            <select
              value={selectedPlaylistId}
              onChange={(e) => {
                setSelectedPlaylistId(e.target.value);
                setIsEditingPlaylist(false);
              }}
              className="bg-neutral-900 border border-neutral-700 text-white font-extrabold text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-fuchsia-400 cursor-pointer shadow-inner"
            >
              <option value="all">📁 All Tracks in Assigned Folder ({tracks.length})</option>
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} ({pl.trackIds.length} tracks)
                </option>
              ))}
            </select>
          </div>

          {/* Playlist Action Buttons */}
          <div className="flex items-center gap-1.5">
            {activePlaylist && selectedPlaylistId !== 'all' && (
              <>
                <button
                  type="button"
                  onClick={() => handleLoadPlaylistToDeckB(activePlaylist)}
                  className="py-1 px-2.5 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-200 border border-cyan-500/40 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  title="Load the first track of this playlist into Deck B"
                >
                  <Disc className="w-3.5 h-3.5" />
                  <span>Load to Deck B</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditPlaylistName(activePlaylist.name);
                    setEditPlaylistDesc(activePlaylist.description);
                    setIsEditingPlaylist((prev) => !prev);
                  }}
                  className="py-1 px-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{isEditingPlaylist ? 'Cancel Edit' : 'Edit'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeletePlaylist(activePlaylist.id)}
                  className="p-1 px-2 rounded-xl bg-neutral-900 hover:bg-rose-950 text-neutral-400 hover:text-rose-300 border border-neutral-800 text-xs font-bold transition cursor-pointer"
                  title="Delete this playlist"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsCreatingPlaylist((prev) => !prev)}
              className="py-1 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white font-black text-xs shadow-md flex items-center gap-1 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Playlist</span>
            </button>
          </div>
        </div>

        {/* CREATE PLAYLIST FORM */}
        {isCreatingPlaylist && (
          <form onSubmit={handleCreatePlaylist} className="p-3 bg-neutral-900 rounded-xl border border-fuchsia-500/40 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-1.5">
              <span className="text-xs font-bold text-fuchsia-300 flex items-center gap-1">
                <ListPlus className="w-3.5 h-3.5" /> Create New Custom DJ Playlist
              </span>
              <button
                type="button"
                onClick={() => setIsCreatingPlaylist(false)}
                className="text-neutral-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold text-neutral-400 block mb-0.5">Playlist Name *</label>
                <input
                  type="text"
                  required
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="e.g. Saturday Night 11PM Peak"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-fuchsia-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 block mb-0.5">Vibe / Genre Tag</label>
                <input
                  type="text"
                  value={newPlaylistGenre}
                  onChange={(e) => setNewPlaylistGenre(e.target.value)}
                  placeholder="e.g. High Energy House"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-fuchsia-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 block mb-0.5">Description (Optional)</label>
                <input
                  type="text"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  placeholder="e.g. 124-128 BPM bangers"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-fuchsia-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsCreatingPlaylist(false)}
                className="px-3 py-1 rounded-lg text-neutral-400 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black text-xs shadow-md transition cursor-pointer"
              >
                Create Playlist
              </button>
            </div>
          </form>
        )}

        {/* EDIT PLAYLIST FORM */}
        {isEditingPlaylist && activePlaylist && (
          <form onSubmit={handleUpdatePlaylist} className="p-3 bg-neutral-900 rounded-xl border border-neutral-700 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-1.5">
              <span className="text-xs font-bold text-neutral-200">
                Editing "{activePlaylist.name}"
              </span>
              <button
                type="button"
                onClick={() => setIsEditingPlaylist(false)}
                className="text-neutral-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-neutral-400 block mb-0.5">Playlist Name</label>
                <input
                  type="text"
                  required
                  value={editPlaylistName}
                  onChange={(e) => setEditPlaylistName(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-neutral-400 block mb-0.5">Description</label>
                <input
                  type="text"
                  value={editPlaylistDesc}
                  onChange={(e) => setEditPlaylistDesc(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsEditingPlaylist(false)}
                className="px-3 py-1 rounded-lg text-neutral-400 hover:text-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs shadow-md transition cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 3. NAVIGATION SCREEN: QUICK SORT BY ARTIST, SONG TITLE, BPM, GENRE, VERSION */}
      {/* ========================================================================= */}
      <div className="bg-neutral-950 p-3 rounded-2xl border border-neutral-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-850 pb-2">
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-black uppercase tracking-wider text-amber-300">
              Quick Sort By:
            </span>
          </div>

          {/* Quick Sort Tabs with Direction Arrows */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'artist', label: 'Artist' },
              { id: 'title', label: 'Song Title' },
              { id: 'bpm', label: 'BPM' },
              { id: 'genre', label: 'Genre' },
              { id: 'version', label: 'Version' },
            ].map((s) => {
              const isSelected = sortField === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSortToggle(s.id as SortField)}
                  className={`py-1 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer border ${
                    isSelected
                      ? 'bg-amber-500 text-neutral-950 border-amber-400 shadow-md font-black'
                      : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-700'
                  }`}
                >
                  <span>{s.label}</span>
                  {isSelected && (
                    <span>
                      {sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SECONDARY QUICK FILTER PILLS: BPM BRACKETS & VERSIONS */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1">
          {/* BPM bracket filters */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-neutral-500 font-bold uppercase text-[10px]">BPM Range:</span>
            {['all', '<100', '100-115', '116-124', '125-130', '>130'].map((bracket) => (
              <button
                key={bracket}
                type="button"
                onClick={() => setSelectedBpmBracket(bracket)}
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono transition cursor-pointer ${
                  selectedBpmBracket === bracket
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 font-bold'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                {bracket === 'all' ? 'All BPM' : `${bracket} BPM`}
              </button>
            ))}
          </div>

          <div className="h-4 w-px bg-neutral-800 hidden lg:block" />

          {/* Version filters */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-neutral-500 font-bold uppercase text-[10px]">Version:</span>
            {['all', 'Club Extended Mix', 'Radio Edit', 'Original Mix', 'Instrumental', 'Clean Radio Edit'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setSelectedVersion(v)}
                className={`px-2 py-0.5 rounded-lg border text-[10px] transition cursor-pointer ${
                  selectedVersion === v
                    ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/50 font-bold'
                    : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
                }`}
              >
                {v === 'all' ? 'All Versions' : v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. TRACK RESULTS & DECK A / DECK B LOAD CONTROLS */}
      {/* ========================================================================= */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1 text-xs text-neutral-400">
          <span>
            Displaying <strong className="text-white">{filteredTracks.length}</strong> matching songs in{' '}
            <span className="text-cyan-400">{selectedPlaylistId === 'all' ? 'All Library' : activePlaylist?.name}</span>
          </span>
          <span className="font-mono text-[10px] text-neutral-500">
            Sorted by {sortField.toUpperCase()} ({sortDirection.toUpperCase()})
          </span>
        </div>

        <div className="max-h-[460px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-neutral-800/80 bg-neutral-950 p-2 rounded-2xl border border-neutral-800">
          {filteredTracks.length === 0 ? (
            <div className="py-16 text-center text-neutral-500 text-xs space-y-2">
              <Music className="w-8 h-8 mx-auto text-neutral-700" />
              <p>No tracks found matching your query in the assigned music folder.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSubfolder('all');
                  setSelectedGenre('all');
                  setSelectedVersion('all');
                  setSelectedBpmBracket('all');
                }}
                className="px-3 py-1 rounded-xl bg-neutral-900 border border-neutral-700 text-cyan-300 text-xs font-bold"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            filteredTracks.map((track) => {
              const isLoadedOnA = loadedDeckATrackId === track.id;
              const isLoadedOnB = loadedDeckBTrackId === track.id;
              const isPreviewing = previewingTrackId === track.id;

              return (
                <div
                  key={track.id}
                  className={`pt-2 pb-1.5 px-2.5 rounded-xl transition flex flex-col md:flex-row md:items-center justify-between gap-2 hover:bg-neutral-900/90 ${
                    isLoadedOnA
                      ? 'border-l-4 border-l-fuchsia-500 bg-fuchsia-950/20'
                      : isLoadedOnB
                      ? 'border-l-4 border-l-cyan-500 bg-cyan-950/20'
                      : 'border-l-2 border-l-transparent'
                  }`}
                >
                  {/* Track Info */}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white truncate">
                        {track.title}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-900 text-amber-300 font-mono font-bold border border-neutral-800 shrink-0">
                        {track.bpm} BPM
                      </span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-900 text-cyan-300 font-mono font-semibold border border-neutral-800 shrink-0">
                        {track.key}
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-500/40 shrink-0 font-medium">
                        {track.version}
                      </span>
                    </div>

                    <div className="text-[11px] text-neutral-400 flex items-center gap-1.5 truncate">
                      <strong className="text-neutral-300">{track.artist}</strong>
                      <span className="text-neutral-600">&bull;</span>
                      <span>{track.genre}</span>
                      <span className="text-neutral-600">&bull;</span>
                      <span className="font-mono text-[10px] text-neutral-500">{track.durationStr}</span>
                      <span className="text-neutral-600">&bull;</span>
                      <span className="text-neutral-500 text-[10px] font-mono truncate max-w-[200px]">
                        📁 {track.subfolder}
                      </span>
                    </div>
                  </div>

                  {/* Actions: LOAD DECK A, LOAD DECK B, ADD TO PLAYLIST */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end md:self-auto">
                    {/* Audio preview button */}
                    <button
                      type="button"
                      onClick={() => handleTogglePreview(track)}
                      className={`p-1.5 rounded-xl border text-[11px] transition cursor-pointer ${
                        isPreviewing
                          ? 'bg-amber-500 text-neutral-950 border-amber-400 font-bold animate-pulse'
                          : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border-neutral-800'
                      }`}
                      title={isPreviewing ? 'Stop Preview' : 'Audition Preview (5s)'}
                    >
                      {isPreviewing ? <Volume2 className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>

                    {/* LOAD DECK A */}
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTrackDeckA(track);
                        triggerFeedback(`✓ Loaded "${track.title}" onto DECK A!`);
                        soundEngine.play('ding');
                      }}
                      className={`py-1 px-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                        isLoadedOnA
                          ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30 ring-2 ring-fuchsia-400'
                          : 'bg-neutral-900 hover:bg-fuchsia-600/80 text-fuchsia-300 hover:text-white border border-fuchsia-500/40'
                      }`}
                      title="Load track into Deck A (Channel 1)"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>{isLoadedOnA ? 'DECK A ✓' : 'Load A'}</span>
                    </button>

                    {/* LOAD DECK B */}
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTrackDeckB(track);
                        triggerFeedback(`✓ Loaded "${track.title}" onto DECK B!`);
                        soundEngine.play('ding');
                      }}
                      className={`py-1 px-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                        isLoadedOnB
                          ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30 ring-2 ring-cyan-400'
                          : 'bg-neutral-900 hover:bg-cyan-600/80 text-cyan-300 hover:text-white border border-cyan-500/40'
                      }`}
                      title="Load track into Deck B (Channel 2)"
                    >
                      <Disc className="w-3 h-3" />
                      <span>{isLoadedOnB ? 'DECK B ✓' : 'Load B'}</span>
                    </button>

                    {/* ADD TO PLAYLIST DROPDOWN */}
                    <select
                      onChange={(e) => {
                        const plId = e.target.value;
                        if (plId) {
                          handleAddTrackToPlaylist(track.id, plId);
                          e.target.value = '';
                        }
                      }}
                      defaultValue=""
                      className="bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 text-[11px] font-bold rounded-xl px-2 py-1 outline-none cursor-pointer max-w-[110px]"
                      title="Add to a playlist"
                    >
                      <option value="" disabled>
                        + Playlist
                      </option>
                      {playlists.map((pl) => (
                        <option key={pl.id} value={pl.id} className="bg-neutral-950 text-white">
                          {pl.name}
                        </option>
                      ))}
                    </select>

                    {/* IF INSIDE SPECIFIC PLAYLIST: UP / DOWN / REMOVE */}
                    {selectedPlaylistId !== 'all' && (
                      <div className="flex items-center gap-0.5 border-l border-neutral-800 pl-1">
                        <button
                          type="button"
                          onClick={() => handleMoveTrackInPlaylist(track.id, 'up')}
                          className="p-1 text-neutral-400 hover:text-white"
                          title="Move Up in Playlist"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveTrackInPlaylist(track.id, 'down')}
                          className="p-1 text-neutral-400 hover:text-white"
                          title="Move Down in Playlist"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveTrackFromPlaylist(track.id, selectedPlaylistId)}
                          className="p-1 text-neutral-400 hover:text-rose-400"
                          title="Remove from this playlist"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
