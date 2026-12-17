import React, { useState, useMemo } from 'react';
import {
  Disc3,
  X,
  Save,
  CopyPlus,
  Trash2,
  Shuffle,
  ArrowUpDown,
  Play,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Loader2,
  FolderInput,
  Check,
  Plus,
} from 'lucide-react';
import { MediaTrack, Playlist } from '../types';

export const AUTOMIX_DRAG_MIME = 'application/x-showdrive-automix';
const AUTOMIX_REORDER_MIME = 'application/x-showdrive-automix-reorder';

export type AutoMixDragPayload =
  | {
      kind: 'folder';
      databaseId: string;
      folderPrefix: string | null;
      label: string;
      trackCount?: number;
    }
  | {
      kind: 'tracks';
      tracks: MediaTrack[];
    };

export type AutoMixSortMode =
  | 'custom'
  | 'title_asc'
  | 'title_desc'
  | 'artist_asc'
  | 'bpm_asc'
  | 'bpm_desc'
  | 'key_asc'
  | 'duration_asc'
  | 'duration_desc'
  | 'added_desc';

export function sortAutoMixTracks(tracks: MediaTrack[], mode: AutoMixSortMode): MediaTrack[] {
  if (mode === 'custom') return tracks;
  const copy = [...tracks];
  switch (mode) {
    case 'title_asc':
      return copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }));
    case 'title_desc':
      return copy.sort((a, b) => b.title.localeCompare(a.title, undefined, { numeric: true, sensitivity: 'base' }));
    case 'artist_asc':
      return copy.sort(
        (a, b) =>
          a.artist.localeCompare(b.artist, undefined, { numeric: true, sensitivity: 'base' }) ||
          a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' })
      );
    case 'bpm_asc':
      return copy.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
    case 'bpm_desc':
      return copy.sort((a, b) => (b.bpm ?? 0) - (a.bpm ?? 0));
    case 'key_asc':
      return copy.sort((a, b) => (a.key || 'ZZZ').localeCompare(b.key || 'ZZZ', undefined, { sensitivity: 'base' }));
    case 'duration_asc':
      return copy.sort((a, b) => (a.durationSec || 0) - (b.durationSec || 0));
    case 'duration_desc':
      return copy.sort((a, b) => (b.durationSec || 0) - (a.durationSec || 0));
    case 'added_desc':
      return copy.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
    default:
      return copy;
  }
}

function formatTotalDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return '0:00';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  if (hrs > 0) {
    return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatTrackDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
}

interface AutoMixPlaylistWindowProps {
  tracks: MediaTrack[];
  playlistName: string;
  onPlaylistNameChange: (name: string) => void;
  activePlaylistId: string | null;
  savedPlaylists: Playlist[];
  sortMode: AutoMixSortMode;
  onChangeSortMode: (mode: AutoMixSortMode) => void;
  onShuffle: () => void;
  onReverse: () => void;
  onReorderTrack: (fromIndex: number, toIndex: number) => void;
  onRemoveTrack: (trackId: string) => void;
  onClearAll: () => void;
  onDropPayload: (payload: AutoMixDragPayload) => void;
  onSavePlaylist: (mode: 'save' | 'save_as') => Promise<void>;
  onLoadSavedPlaylist: (playlistId: string) => Promise<void>;
  onLoadAndPlaySavedPlaylist: (playlistId: string) => Promise<void>;
  onNewPlaylist: () => void;
  onDeleteSavedPlaylist?: (playlistId: string) => Promise<void>;
  onStartAutoMixOnDecks: () => void;
  onHide: () => void;
  isDirty: boolean;
  isBusyDropping?: boolean;
  isSaving?: boolean;
  statusMessage?: string | null;
  playlistsReadOnly?: boolean;
}

export const AutoMixPlaylistWindow: React.FC<AutoMixPlaylistWindowProps> = ({
  tracks,
  playlistName,
  onPlaylistNameChange,
  activePlaylistId,
  savedPlaylists,
  sortMode,
  onChangeSortMode,
  onShuffle,
  onReverse,
  onReorderTrack,
  onRemoveTrack,
  onClearAll,
  onDropPayload,
  onSavePlaylist,
  onLoadSavedPlaylist,
  onLoadAndPlaySavedPlaylist,
  onNewPlaylist,
  onDeleteSavedPlaylist,
  onStartAutoMixOnDecks,
  onHide,
  isDirty,
  isBusyDropping = false,
  isSaving = false,
  statusMessage = null,
  playlistsReadOnly = false,
}) => {
  const [isExternalDragOver, setIsExternalDragOver] = useState(false);
  const [dragReorderIdx, setDragReorderIdx] = useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pickedPlaylistId, setPickedPlaylistId] = useState<string>('');

  const effectiveSelectedPlaylistId = activePlaylistId || pickedPlaylistId || savedPlaylists[0]?.id || '';

  const totalDurationSec = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.durationSec || 0), 0),
    [tracks]
  );

  const handleContainerDragOver = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(AUTOMIX_DRAG_MIME) || types.includes(AUTOMIX_REORDER_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = types.includes(AUTOMIX_REORDER_MIME) ? 'move' : 'copy';
      if (types.includes(AUTOMIX_DRAG_MIME)) {
        setIsExternalDragOver(true);
      }
    }
  };

  const handleContainerDragLeave = (e: React.DragEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (
      e.clientX <= rect.left ||
      e.clientX >= rect.right ||
      e.clientY <= rect.top ||
      e.clientY >= rect.bottom
    ) {
      setIsExternalDragOver(false);
      setDropTargetIdx(null);
    }
  };

  const handleContainerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsExternalDragOver(false);
    setDropTargetIdx(null);
    setDragReorderIdx(null);

    const rawExternal = e.dataTransfer.getData(AUTOMIX_DRAG_MIME);
    if (rawExternal) {
      try {
        const parsed = JSON.parse(rawExternal) as AutoMixDragPayload;
        if (parsed && (parsed.kind === 'folder' || parsed.kind === 'tracks')) {
          onDropPayload(parsed);
        }
      } catch {
        // Ignore invalid payload
      }
    }
  };

  const handleRowDragStart = (e: React.DragEvent, idx: number) => {
    setDragReorderIdx(idx);
    e.dataTransfer.setData(AUTOMIX_REORDER_MIME, String(idx));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleRowDragOver = (e: React.DragEvent, idx: number) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(AUTOMIX_REORDER_MIME)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (dropTargetIdx !== idx) setDropTargetIdx(idx);
    }
  };

  const handleRowDrop = (e: React.DragEvent, targetIdx: number) => {
    const rawIdx = e.dataTransfer.getData(AUTOMIX_REORDER_MIME);
    if (rawIdx !== '') {
      e.preventDefault();
      e.stopPropagation();
      const fromIdx = Number(rawIdx);
      setDropTargetIdx(null);
      setDragReorderIdx(null);
      if (Number.isInteger(fromIdx) && fromIdx >= 0 && fromIdx !== targetIdx) {
        onReorderTrack(fromIdx, targetIdx);
      }
    }
  };

  return (
    <section
      aria-label="AutoMix Playlist Window"
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={handleContainerDrop}
      className={`w-full lg:w-[320px] xl:w-[360px] shrink-0 rounded-xl bg-neutral-950 border flex flex-col overflow-hidden transition-colors ${
        isExternalDragOver
          ? 'border-cyan-400 ring-1 ring-cyan-400/50 bg-cyan-950/20'
          : 'border-neutral-800'
      }`}
    >
      {/* Top Window Bar */}
      <div className="px-3 py-2 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0 bg-neutral-900/60">
        <div className="flex items-center gap-2 min-w-0">
          <Disc3 className="w-4 h-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">AutoMix Playlist</div>
            <div className="text-[10px] text-neutral-400 font-mono tabular-nums truncate">
              {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} · {formatTotalDuration(totalDurationSec)}
              {isDirty ? ' · Unsaved' : ''}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onHide}
          className="h-7 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
          title="Hide AutoMix window"
        >
          <span>Hide</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Playlist Name, Load Saved, & Save Controls */}
      <div className="p-2.5 border-b border-neutral-800 space-y-2 shrink-0">
        {/* Load Existing Saved Playlist + 1-Click Load & Play */}
        <div className="flex items-center gap-1.5">
          <select
            value={activePlaylistId || pickedPlaylistId || ''}
            onChange={(e) => {
              const val = e.target.value;
              setPickedPlaylistId(val);
              if (!val) {
                onNewPlaylist();
              } else {
                void onLoadSavedPlaylist(val);
              }
            }}
            className="flex-1 min-w-0 h-7 bg-neutral-900 border border-neutral-800 rounded-lg px-2 text-[11px] text-neutral-200 focus:outline-none focus:border-cyan-500"
            title="Select a saved playlist to load into AutoMix"
          >
            <option value="">
              {savedPlaylists.length > 0 ? 'Choose saved playlist...' : 'No saved playlists yet'}
            </option>
            {savedPlaylists.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.name} ({pl.trackIds.length || pl.tracks?.length || 0})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!effectiveSelectedPlaylistId || isBusyDropping}
            onClick={() => {
              if (effectiveSelectedPlaylistId) {
                setPickedPlaylistId(effectiveSelectedPlaylistId);
                void onLoadAndPlaySavedPlaylist(effectiveSelectedPlaylistId);
              }
            }}
            className="h-7 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-neutral-950 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
            title="Load selected saved playlist into AutoMix and start playing immediately"
          >
            {isBusyDropping ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Play className="w-3 h-3 fill-current" />
            )}
            <span>Load &amp; Play</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPickedPlaylistId('');
              onNewPlaylist();
            }}
            className="h-7 w-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            title="Start a fresh AutoMix playlist"
            aria-label="New AutoMix playlist"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {activePlaylistId && onDeleteSavedPlaylist && !playlistsReadOnly && (
            confirmDeleteId === activePlaylistId ? (
              <button
                type="button"
                onClick={async () => {
                  const idToDelete = activePlaylistId;
                  setConfirmDeleteId(null);
                  await onDeleteSavedPlaylist(idToDelete);
                }}
                className="h-7 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                title="Confirm delete saved playlist"
              >
                Delete?
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activePlaylistId)}
                className="h-7 w-7 rounded-lg bg-neutral-900 hover:bg-rose-500/20 border border-neutral-800 hover:border-rose-500/40 text-neutral-400 hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                title="Delete saved playlist"
                aria-label="Delete saved playlist"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>

        {/* Editable Playlist Name + Save Buttons */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={playlistName}
            onChange={(e) => onPlaylistNameChange(e.target.value)}
            placeholder="Name this AutoMix playlist..."
            maxLength={80}
            className="flex-1 min-w-0 h-8 bg-neutral-900 border border-neutral-800 focus:border-cyan-500 rounded-lg px-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none transition"
          />

          {!playlistsReadOnly && (
            <>
              <button
                type="button"
                disabled={isSaving || !playlistName.trim() || tracks.length === 0}
                onClick={() => void onSavePlaylist('save')}
                className="h-8 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-neutral-950 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0 transition cursor-pointer"
                title={activePlaylistId ? 'Update saved playlist' : 'Save new playlist'}
              >
                {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                <span>Save</span>
              </button>

              {activePlaylistId && (
                <button
                  type="button"
                  disabled={isSaving || !playlistName.trim() || tracks.length === 0}
                  onClick={() => void onSavePlaylist('save_as')}
                  className="h-8 w-8 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 border border-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                  title="Save as a new playlist copy"
                  aria-label="Save as new playlist"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Sorting & Order Controls */}
        <div className="flex items-center gap-1.5">
          <select
            value={sortMode}
            onChange={(e) => onChangeSortMode(e.target.value as AutoMixSortMode)}
            className="flex-1 min-w-0 h-7 bg-neutral-900 border border-neutral-800 rounded-lg px-2 text-[11px] text-neutral-300 focus:outline-none focus:border-cyan-500"
            title="Sort AutoMix tracks"
          >
            <option value="custom">Sort: Custom Order</option>
            <option value="title_asc">Sort: Title (A–Z)</option>
            <option value="title_desc">Sort: Title (Z–A)</option>
            <option value="artist_asc">Sort: Artist (A–Z)</option>
            <option value="bpm_asc">Sort: BPM (Slow → Fast)</option>
            <option value="bpm_desc">Sort: BPM (Fast → Slow)</option>
            <option value="key_asc">Sort: Musical Key (A–Z)</option>
            <option value="duration_asc">Sort: Duration (Short → Long)</option>
            <option value="duration_desc">Sort: Duration (Long → Short)</option>
            <option value="added_desc">Sort: Recently Added</option>
          </select>

          <button
            type="button"
            disabled={tracks.length < 2}
            onClick={onShuffle}
            className="h-7 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 border border-neutral-800 text-neutral-300 hover:text-white text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            title="Shuffle AutoMix order"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden xl:inline">Shuffle</span>
          </button>

          <button
            type="button"
            disabled={tracks.length < 2}
            onClick={onReverse}
            className="h-7 w-7 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 border border-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            title="Reverse track order"
            aria-label="Reverse track order"
          >
            <ArrowUpDown className="w-3 h-3" />
          </button>
        </div>

        {/* Status feedback line */}
        {statusMessage && (
          <div className="flex items-center gap-1.5 text-[11px] text-cyan-300 pt-0.5">
            <Check className="w-3 h-3 shrink-0" />
            <span className="truncate">{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Drop Zone + Track Queue */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 max-h-[300px] lg:max-h-none">
        {isBusyDropping && (
          <div className="px-2.5 py-2 rounded-lg bg-neutral-900 border border-cyan-500/40 text-xs text-cyan-300 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Adding folder tracks to AutoMix...</span>
          </div>
        )}

        {tracks.length === 0 ? (
          <div
            className={`h-full min-h-[160px] rounded-xl border border-dashed flex flex-col items-center justify-center text-center p-4 transition-colors ${
              isExternalDragOver
                ? 'border-cyan-400 bg-cyan-500/10 text-cyan-200'
                : 'border-neutral-800 bg-neutral-900/30 text-neutral-400'
            }`}
          >
            <FolderInput className="w-7 h-7 mb-2 text-neutral-500" />
            <div className="text-xs font-semibold text-neutral-200">
              {isExternalDragOver ? 'Release to add into AutoMix' : 'Drop folders or songs here'}
            </div>
            <p className="text-[11px] text-neutral-500 mt-1 max-w-[230px]">
              Drag any folder from the Folder Tree, a single song, or a multi-selected group of tracks.
            </p>
          </div>
        ) : (
          tracks.map((track, idx) => {
            const isBeingDragged = dragReorderIdx === idx;
            const isDropTarget = dropTargetIdx === idx && dragReorderIdx !== idx;

            return (
              <div
                key={track.id}
                draggable
                onDragStart={(e) => handleRowDragStart(e, idx)}
                onDragOver={(e) => handleRowDragOver(e, idx)}
                onDrop={(e) => handleRowDrop(e, idx)}
                onDragEnd={() => {
                  setDragReorderIdx(null);
                  setDropTargetIdx(null);
                }}
                className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg border transition select-none ${
                  isDropTarget
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : isBeingDragged
                    ? 'opacity-50 border-neutral-700 bg-neutral-900'
                    : 'border-neutral-800/80 bg-neutral-900/50 hover:border-neutral-700'
                }`}
              >
                <GripVertical className="w-3.5 h-3.5 text-neutral-600 group-hover:text-neutral-400 cursor-grab shrink-0" />
                <span className="w-5 text-[10px] font-mono tabular-nums text-neutral-500 text-right shrink-0">
                  {idx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">{track.title}</div>
                  <div className="text-[10px] text-neutral-400 truncate font-mono tabular-nums">
                    <span className="font-sans text-neutral-300">{track.artist}</span>
                    {track.bpm ? ` · ${track.bpm} BPM` : ''}
                    {track.key ? ` · ${track.key}` : ''}
                    {` · ${formatTrackDuration(track.durationSec)}`}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderTrack(idx, idx - 1)}
                    className="w-5 h-5 rounded hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white flex items-center justify-center cursor-pointer"
                    title="Move up"
                    aria-label="Move track up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === tracks.length - 1}
                    onClick={() => onReorderTrack(idx, idx + 1)}
                    className="w-5 h-5 rounded hover:bg-neutral-800 disabled:opacity-30 text-neutral-400 hover:text-white flex items-center justify-center cursor-pointer"
                    title="Move down"
                    aria-label="Move track down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTrack(track.id)}
                    className="w-5 h-5 rounded hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    title="Remove from AutoMix"
                    aria-label="Remove track from AutoMix"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Actions: Play AutoMix on Decks + Clear */}
      <div className="p-2.5 border-t border-neutral-800 bg-neutral-900/50 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={tracks.length === 0}
          onClick={onStartAutoMixOnDecks}
          className="flex-1 h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
          title="Load this AutoMix playlist into the DJ Decks with Auto-Advance enabled"
        >
          <Play className="w-3.5 h-3.5 fill-current shrink-0" />
          <span>Start AutoMix</span>
        </button>

        <button
          type="button"
          disabled={tracks.length === 0}
          onClick={onClearAll}
          className="h-8 px-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 border border-neutral-800 text-neutral-300 hover:text-white text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer"
          title="Clear current AutoMix queue"
        >
          Clear
        </button>
      </div>
    </section>
  );
};
