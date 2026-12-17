/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Search,
  Layers,
  HardDrive,
  Tag,
  Trash2,
  Copy,
  Check,
  Loader2,
  FileAudio,
  X,
  Link2,
  Pencil,
  Save,
} from 'lucide-react';
import { STEM_LIST, StemId } from '../utils/stemSeparationEngine';
import {
  SavedStemCatalogEntry,
  formatStorageBytes,
  searchStemCatalog,
} from '../utils/stemCatalogDb';
import { TrackStatusPills } from './TrackStatusPill';

interface StemVaultPanelProps {
  entries: SavedStemCatalogEntry[];
  loadingEntryKey: string | null;
  autoSaveAiSplits: boolean;
  onToggleAutoSave: (next: boolean) => void;
  onLoadStemPackToDeck: (
    deck: 'A' | 'B',
    entry: SavedStemCatalogEntry,
    isolateStemId?: StemId | 'instrumental'
  ) => void;
  onUpdateEntryMetadata: (
    id: string,
    patch: Partial<Pick<SavedStemCatalogEntry, 'tags' | 'notes' | 'musicalKey' | 'bpm'>>
  ) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  deckAActiveCacheKey?: string | null;
  deckBActiveCacheKey?: string | null;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const STEM_CHIP_COLORS: Record<StemId, string> = {
  vocals: 'border-pink-500/35 bg-pink-950/30 text-pink-200',
  drums: 'border-amber-500/35 bg-amber-950/30 text-amber-200',
  bass: 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200',
  guitars: 'border-cyan-500/35 bg-cyan-950/30 text-cyan-200',
  keyboards: 'border-violet-500/35 bg-violet-950/30 text-violet-200',
};

export const StemVaultPanel: React.FC<StemVaultPanelProps> = ({
  entries,
  loadingEntryKey,
  autoSaveAiSplits,
  onToggleAutoSave,
  onLoadStemPackToDeck,
  onUpdateEntryMetadata,
  onDeleteEntry,
  deckAActiveCacheKey,
  deckBActiveCacheKey,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [stemFilter, setStemFilter] = useState<'all' | StemId>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [draftTagsText, setDraftTagsText] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftKey, setDraftKey] = useState('');
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null);

  const filteredEntries = useMemo(
    () => searchStemCatalog(entries, searchQuery, stemFilter),
    [entries, searchQuery, stemFilter]
  );

  const totalBytes = useMemo(
    () => entries.reduce((sum, e) => sum + (e.storageBytes || 0), 0),
    [entries]
  );

  const handleCopyIdentifier = (identifier: string) => {
    try {
      navigator.clipboard?.writeText(identifier);
    } catch {}
    setCopiedId(identifier);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === identifier ? null : prev));
    }, 1500);
  };

  const handleStartEdit = (entry: SavedStemCatalogEntry) => {
    setEditingEntryId(entry.id);
    setDraftTagsText(entry.tags.join(', '));
    setDraftNotes(entry.notes || '');
    setDraftKey(entry.musicalKey || '');
  };

  const handleSaveEdit = async (entryId: string) => {
    setSavingMetaId(entryId);
    try {
      const parsedTags = draftTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);
      await onUpdateEntryMetadata(entryId, {
        tags: parsedTags,
        notes: draftNotes.trim(),
        musicalKey: draftKey.trim() || undefined,
      });
      setEditingEntryId(null);
    } finally {
      setSavingMetaId(null);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteEntry(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Top Vault Summary & Auto-Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-neutral-950/90 border border-emerald-500/25 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-neutral-300">
          <div className="flex items-center gap-1.5 font-bold text-emerald-300">
            <HardDrive className="w-3.5 h-3.5" />
            <span>On-Device Stem Vault</span>
          </div>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] tabular-nums">
            <strong className="text-white">{entries.length}</strong>{' '}
            {entries.length === 1 ? 'track' : 'tracks'} ({entries.length * 5} cataloged stems)
          </span>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
            {formatStorageBytes(totalBytes)} stored locally
          </span>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoSaveAiSplits}
            onChange={(e) => onToggleAutoSave(e.target.checked)}
            className="rounded border-neutral-700 bg-neutral-900 accent-emerald-500 cursor-pointer"
          />
          <span>Auto-save every AI Studio Split to Vault</span>
        </label>
      </div>

      {/* Search + Stem Type Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search stems by Track, Artist, Pack ID (STEM-XXXX), Stem ID (STEM-XXXX-VOC), filename, BPM, key, or tag..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-neutral-950 border border-neutral-800 focus:border-emerald-500/60 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white cursor-pointer"
              aria-label="Clear stem search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-950 border border-neutral-800 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setStemFilter('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap transition ${
              stemFilter === 'all'
                ? 'sd-brand-cyan-solid'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            All Stems
          </button>
          {STEM_LIST.map((stem) => (
            <button
              key={stem.id}
              type="button"
              onClick={() => setStemFilter(stem.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                stemFilter === stem.id
                  ? 'sd-brand-cyan-solid'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {stem.label}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Stems List */}
      {entries.length === 0 ? (
        <div className="py-10 px-4 rounded-xl bg-neutral-950/60 border border-dashed border-neutral-800 text-center space-y-2">
          <Layers className="w-7 h-7 text-emerald-400/70 mx-auto" />
          <p className="text-sm font-bold text-neutral-200">No saved stems cataloged yet</p>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            Load any local track onto Deck A or Deck B and click <strong className="text-cyan-300">AI Studio Split</strong>.
            Separated 5-stem packs are cataloged here with unique track &amp; stem identifiers so you can search and reload them instantly—even after refreshing.
          </p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="py-8 text-center text-xs text-neutral-400 bg-neutral-950/60 rounded-xl border border-neutral-800">
          No cataloged stems matched &ldquo;{searchQuery}&rdquo;. Try searching a Track Title, Artist, Pack ID (e.g. <span className="font-mono text-emerald-300">STEM-</span>), or tag.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[30rem] overflow-y-auto pr-1">
          {filteredEntries.map((entry) => {
            const isLoadedOnA = deckAActiveCacheKey === entry.cacheKey;
            const isLoadedOnB = deckBActiveCacheKey === entry.cacheKey;
            const isEditing = editingEntryId === entry.id;
            const visibleStems =
              stemFilter === 'all'
                ? entry.stems
                : entry.stems.filter((s) => s.stemId === stemFilter);

            return (
              <div
                key={entry.id}
                className="p-3 rounded-xl bg-neutral-950/90 border border-neutral-800 hover:border-emerald-500/40 transition space-y-2.5"
              >
                {/* Top Row: Original Track Metadata + Pack Identifier + Full Pack Load Actions */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyIdentifier(entry.id)}
                        className="px-2 py-0.5 rounded-md bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                        title="Click to copy Stem Pack ID"
                      >
                        <span>{entry.id}</span>
                        {copiedId === entry.id ? (
                          <Check className="w-2.5 h-2.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 opacity-70" />
                        )}
                      </button>

                      <TrackStatusPills
                        title={entry.title}
                        fileName={entry.originalFileName}
                        isStemVaultEntry={true}
                        isLocalFile={true}
                        stemPackId={entry.id}
                      />

                      <span className="text-xs font-black text-white truncate">
                        {entry.title}
                      </span>

                      <span className="text-[11px] text-neutral-400 truncate">
                        — {entry.artist}
                      </span>

                      {isLoadedOnA && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[9px] font-black uppercase">
                          On Deck A
                        </span>
                      )}
                      {isLoadedOnB && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-amber-300 text-[9px] font-black uppercase">
                          On Deck B
                        </span>
                      )}
                    </div>

                    {/* Linked Original Track Identifier Row */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-mono text-neutral-400">
                      <span
                        className="flex items-center gap-1 text-neutral-300 max-w-full truncate"
                        title={`Linked Original Track ID: ${entry.originalTrackId}`}
                      >
                        <Link2 className="w-3 h-3 text-cyan-400 shrink-0" />
                        <span className="truncate">
                          Original: {entry.originalFileName || entry.originalTrackId}
                        </span>
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span className="text-neutral-500" title="Original Track Record ID">
                        Track ID: {entry.originalTrackId.slice(0, 18)}
                      </span>
                      {entry.bpm ? (
                        <>
                          <span className="text-neutral-600">·</span>
                          <span className="text-cyan-300">{entry.bpm} BPM</span>
                        </>
                      ) : null}
                      {entry.musicalKey ? (
                        <>
                          <span className="text-neutral-600">·</span>
                          <span className="text-fuchsia-300">{entry.musicalKey}</span>
                        </>
                      ) : null}
                      <span className="text-neutral-600">·</span>
                      <span>{formatDuration(entry.durationSec)}</span>
                      <span className="text-neutral-600">·</span>
                      <span>HTDemucs {entry.backend.toUpperCase()}</span>
                      <span className="text-neutral-600">·</span>
                      <span>{formatStorageBytes(entry.storageBytes)}</span>
                    </div>

                    {/* Custom Tags & Notes */}
                    {(entry.tags.length > 0 || entry.notes) && !isEditing && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {entry.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setSearchQuery(tag)}
                            className="px-1.5 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[10px] text-neutral-300 flex items-center gap-1 cursor-pointer"
                            title={`Filter stems by tag "${tag}"`}
                          >
                            <Tag className="w-2.5 h-2.5 text-emerald-400" />
                            <span>{tag}</span>
                          </button>
                        ))}
                        {entry.notes && (
                          <span className="text-[11px] text-neutral-400 italic truncate">
                            “{entry.notes}”
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Full-Pack Load + Edit + Delete Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loadingEntryKey === `${entry.id}:A:full`}
                      onClick={() => onLoadStemPackToDeck('A', entry)}
                      className="sd-brand-cyan-solid px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      title="Load full 5-stem pack onto Deck A"
                    >
                      {loadingEntryKey === `${entry.id}:A:full` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : null}
                      <span>Load A</span>
                    </button>
                    <button
                      type="button"
                      disabled={loadingEntryKey === `${entry.id}:B:full`}
                      onClick={() => onLoadStemPackToDeck('B', entry)}
                      className="sd-brand-gold-solid px-2.5 py-1.5 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      title="Load full 5-stem pack onto Deck B"
                    >
                      {loadingEntryKey === `${entry.id}:B:full` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : null}
                      <span>Load B</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadStemPackToDeck('A', entry, 'instrumental')}
                      className="sd-brand-btn px-2 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      title="Load onto Deck A with Vocals muted (Instant Instrumental / Karaoke Backing)"
                    >
                      No Vox → A
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingEntryId(null) : handleStartEdit(entry)
                      }
                      className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
                      title="Edit searchable tags, key, and notes"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === entry.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === entry.id}
                          onClick={() => handleConfirmDelete(entry.id)}
                          className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {deletingId === entry.id ? '...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 text-[10px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="p-1.5 rounded-lg bg-neutral-900 hover:bg-rose-950/60 border border-neutral-800 hover:border-rose-500/40 text-neutral-400 hover:text-rose-300 cursor-pointer"
                        title="Delete saved stems from local storage"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Searchable Tags / Key / Notes Editor */}
                {isEditing && (
                  <div className="p-2.5 rounded-lg bg-neutral-900/90 border border-neutral-700 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Tags (comma separated)
                      </label>
                      <input
                        type="text"
                        value={draftTagsText}
                        onChange={(e) => setDraftTagsText(e.target.value)}
                        placeholder="mashup, opener, acapella"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Musical Key
                      </label>
                      <input
                        type="text"
                        value={draftKey}
                        onChange={(e) => setDraftKey(e.target.value)}
                        placeholder="e.g. A Min / 8A"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
                        Host Notes
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={draftNotes}
                          onChange={(e) => setDraftNotes(e.target.value)}
                          placeholder="Clean vocal drop @ 1:12..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          disabled={savingMetaId === entry.id}
                          onClick={() => handleSaveEdit(entry.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Save className="w-3 h-3" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Individual Cataloged Stems Grid (Each with Unique Stem ID + 1-Click Isolated Deck Load) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 pt-0.5">
                  {visibleStems.map((stem) => {
                    const loadingA = loadingEntryKey === `${entry.id}:A:${stem.stemId}`;
                    const loadingB = loadingEntryKey === `${entry.id}:B:${stem.stemId}`;
                    return (
                      <div
                        key={stem.stemRecordId}
                        className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 ${STEM_CHIP_COLORS[stem.stemId]}`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold leading-tight flex items-center gap-1 truncate">
                            <FileAudio className="w-3 h-3 shrink-0 opacity-80" />
                            <span className="truncate">{stem.label}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyIdentifier(stem.stemRecordId)}
                            className="text-[9px] font-mono opacity-80 hover:opacity-100 flex items-center gap-1 cursor-pointer truncate"
                            title={`Copy unique stem ID ${stem.stemRecordId} (linked to ${entry.title})`}
                          >
                            <span>{stem.stemRecordId}</span>
                            {copiedId === stem.stemRecordId && (
                              <Check className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={loadingA}
                            onClick={() => onLoadStemPackToDeck('A', entry, stem.stemId)}
                            className="px-1.5 py-0.5 rounded bg-cyan-600/80 hover:bg-cyan-500 text-white text-[9px] font-black cursor-pointer disabled:opacity-50"
                            title={`Load isolated ${stem.label} stem (${stem.stemRecordId}) onto Deck A`}
                          >
                            {loadingA ? '…' : 'A'}
                          </button>
                          <button
                            type="button"
                            disabled={loadingB}
                            onClick={() => onLoadStemPackToDeck('B', entry, stem.stemId)}
                            className="px-1.5 py-0.5 rounded bg-fuchsia-600/80 hover:bg-fuchsia-500 text-white text-[9px] font-black cursor-pointer disabled:opacity-50"
                            title={`Load isolated ${stem.label} stem (${stem.stemRecordId}) onto Deck B`}
                          >
                            {loadingB ? '…' : 'B'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
