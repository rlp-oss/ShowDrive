import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Mic2, Music, Sparkles, Plus, Check, Play, Disc3, Flame, Filter, SlidersHorizontal } from 'lucide-react';
import { KARAOKE_CATALOG, CatalogSong } from '../data/karaokeCatalog';
import { MediaTrack } from '../types';

export interface HostQuickSearchToolbarProps {
  onQueueSong: (song: {
    singerName: string;
    songTitle: string;
    artist?: string;
    genre?: string;
    era?: string;
    lyricsHook?: string;
    keyShift?: number;
    notes?: string;
  }) => void;
  additionalTracks?: MediaTrack[];
  onAuditionTrack?: (title: string, artist: string) => void;
}

export const HostQuickSearchToolbar: React.FC<HostQuickSearchToolbarProps> = ({
  onQueueSong,
  additionalTracks = [],
  onAuditionTrack,
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'karaoke' | 'music'>('all');
  const [selectedEra, setSelectedEra] = useState<string>('all');
  const [isFocused, setIsFocused] = useState(false);
  const [quickSingerName, setQuickSingerName] = useState('');
  const [activeQueueSongId, setActiveQueueSongId] = useState<string | null>(null);
  const [queuedFeedback, setQueuedFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Combine standard KARAOKE_CATALOG with any loaded media tracks
  const combinedCatalog = useMemo(() => {
    const list: CatalogSong[] = [...KARAOKE_CATALOG];
    const existingIds = new Set(list.map((s) => s.id));

    if (additionalTracks && additionalTracks.length > 0) {
      additionalTracks.forEach((t) => {
        if (!existingIds.has(t.id)) {
          const isKaraoke = t.format === 'cdg+mp3' || t.format === 'zip' || t.format === 'mp4';
          list.push({
            id: t.id,
            title: t.title,
            artist: t.artist,
            genre: t.genre || 'General',
            era: t.era || '2000s',
            difficulty: 'Medium',
            lyricsHook: (t as any).notes || `${t.artist} - ${t.title}`,
            trackType: isKaraoke ? 'karaoke' : 'music',
            format: (t.format as any) || 'mp3',
            bpm: t.bpm,
          });
          existingIds.add(t.id);
        }
      });
    }

    return list;
  }, [additionalTracks]);

  // Real-time filtering by artist OR title (plus genre/era/format)
  const filteredResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();

    return combinedCatalog.filter((song) => {
      // Type filter
      if (filterType !== 'all' && song.trackType !== filterType) {
        return false;
      }
      // Era filter
      if (selectedEra !== 'all' && song.era !== selectedEra) {
        return false;
      }

      if (!trimmed) return true;

      // Match artist or title (primary criteria)
      const titleMatch = song.title.toLowerCase().includes(trimmed);
      const artistMatch = song.artist.toLowerCase().includes(trimmed);
      const genreMatch = song.genre.toLowerCase().includes(trimmed);
      const hookMatch = song.lyricsHook?.toLowerCase().includes(trimmed);

      return titleMatch || artistMatch || genreMatch || hookMatch;
    });
  }, [query, filterType, selectedEra, combinedCatalog]);

  // Keyboard shortcut listener ('/' focuses search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape' && isFocused) {
        setIsFocused(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocused]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
        setActiveQueueSongId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleExecuteQueue = (song: CatalogSong, singerNameOverride?: string) => {
    const singer = (singerNameOverride || quickSingerName).trim() || 'Host Quick Pick';
    onQueueSong({
      singerName: singer,
      songTitle: song.title,
      artist: song.artist,
      genre: song.genre,
      era: song.era,
      lyricsHook: song.lyricsHook,
      notes: `Format: ${song.format.toUpperCase()} | BPM: ${song.bpm || 'N/A'}`,
    });

    setQueuedFeedback(`✓ Queued "${song.title}" for ${singer}!`);
    setTimeout(() => setQueuedFeedback(null), 3000);
    setActiveQueueSongId(null);
    setQuickSingerName('');
  };

  const eras = ['all', '70s', '80s', '90s', '2000s', '2010s', '2020s'];
  const karaokeCount = useMemo(() => combinedCatalog.filter((s) => s.trackType === 'karaoke').length, [combinedCatalog]);
  const musicCount = useMemo(() => combinedCatalog.filter((s) => s.trackType === 'music').length, [combinedCatalog]);

  return (
    <div ref={containerRef} className="w-full relative z-30">
      {/* MAIN SEARCH BAR STRIP */}
      <div className={`p-2.5 rounded-2xl border transition-all duration-200 shadow-xl ${
        isFocused || query
          ? 'bg-neutral-900 border-cyan-500/80 ring-2 ring-cyan-500/20'
          : 'bg-neutral-900/90 hover:bg-neutral-900 border-neutral-800'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          {/* SEARCH INPUT */}
          <div className="relative flex-1 flex items-center">
            <Search className={`w-4 h-4 absolute left-3.5 transition-colors ${
              isFocused ? 'text-cyan-400' : 'text-neutral-500'
            }`} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsFocused(true);
              }}
              onFocus={() => setIsFocused(true)}
              placeholder="Quick Search karaoke catalog by artist or title (e.g. Journey, Queen, Adele, Flowers)..."
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-cyan-500/70 rounded-xl pl-10 pr-20 py-2 text-xs sm:text-sm text-white placeholder-neutral-500 outline-none transition font-medium"
            />

            <div className="absolute right-2.5 flex items-center gap-1.5">
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className="p-1 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-800 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 rounded">
                  /
                </kbd>
              )}
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-800 text-cyan-300 font-bold border border-neutral-700">
                {filteredResults.length} {filteredResults.length === 1 ? 'match' : 'matches'}
              </span>
            </div>
          </div>

          {/* QUICK CATEGORY & ERA PILLS */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Format filter pills */}
            <div className="flex items-center bg-neutral-950 p-1 rounded-xl border border-neutral-800 text-[11px]">
              <button
                type="button"
                onClick={() => setFilterType('all')}
                className={`px-2 py-1 rounded-lg font-bold transition cursor-pointer ${
                  filterType === 'all'
                    ? 'bg-neutral-800 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                All ({combinedCatalog.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterType('karaoke')}
                className={`px-2 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
                  filterType === 'karaoke'
                    ? 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-fuchsia-300'
                }`}
                title="Only Karaoke tracks with lyrics (ZIP, CDG, MP4)"
              >
                <Mic2 className="w-3 h-3" />
                <span>Karaoke ({karaokeCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterType('music')}
                className={`px-2 py-1 rounded-lg font-bold flex items-center gap-1 transition cursor-pointer ${
                  filterType === 'music'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-cyan-300'
                }`}
                title="Only DJ Dancefloor & Filler audio tracks (MP3, WAV)"
              >
                <Music className="w-3 h-3" />
                <span>DJ Sets ({musicCount})</span>
              </button>
            </div>

            {/* Era filter dropdown/select */}
            <div className="flex items-center gap-1">
              <select
                value={selectedEra}
                onChange={(e) => setSelectedEra(e.target.value)}
                className="bg-neutral-950 border border-neutral-800 hover:border-neutral-700 text-neutral-300 text-[11px] font-bold py-1.5 px-2.5 rounded-xl outline-none cursor-pointer"
                title="Filter catalog by era"
              >
                <option value="all">Decade: All</option>
                {eras.filter((e) => e !== 'all').map((era) => (
                  <option key={era} value={era}>
                    {era.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* NOTIFICATION FEEDBACK TOAST */}
        {queuedFeedback && (
          <div className="mt-2 py-1.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{queuedFeedback}</span>
          </div>
        )}
      </div>

      {/* INSTANT RESULTS FLYOUT DRAWER (VISIBLE WHEN TYPING OR ACTIVELY FOCUSED) */}
      {(isFocused || query) && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl overflow-hidden z-50 max-h-[480px] flex flex-col animate-fadeIn">
          {/* RESULTS HEADER */}
          <div className="p-3 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="font-extrabold text-white">
                {query ? `Search Results for "${query}"` : 'Top Karaoke Catalog Titles'}
              </span>
              <span className="text-neutral-400 font-mono text-[11px]">
                ({filteredResults.length} available)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-neutral-400 hidden sm:inline">
                Click <strong className="text-cyan-400">⚡ Fast Queue</strong> for instant live stage add
              </span>
              <button
                type="button"
                onClick={() => setIsFocused(false)}
                className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 cursor-pointer text-[11px]"
              >
                Close (Esc)
              </button>
            </div>
          </div>

          {/* LIST OF TRACKS */}
          <div className="overflow-y-auto divide-y divide-neutral-800/80 max-h-[400px] p-1.5">
            {filteredResults.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Disc3 className="w-8 h-8 text-neutral-600 mx-auto animate-spin-slow" />
                <p className="text-sm font-bold text-neutral-300">
                  No matching tracks found for "{query}"
                </p>
                <p className="text-xs text-neutral-500">
                  Try searching by single artist name (e.g. "Adele", "Journey") or title keyword.
                </p>
              </div>
            ) : (
              filteredResults.slice(0, 40).map((song) => {
                const isKaraoke = song.trackType === 'karaoke';
                const isThisActiveQueue = activeQueueSongId === song.id;

                return (
                  <div
                    key={song.id}
                    className="p-2.5 rounded-xl hover:bg-neutral-800/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                  >
                    {/* TRACK INFO */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm text-white group-hover:text-cyan-300 transition">
                          {song.title}
                        </span>
                        <span className="text-xs font-bold text-neutral-400">
                          by <strong className="text-neutral-200">{song.artist}</strong>
                        </span>

                        {/* Format Badge */}
                        <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded font-black border ${
                          song.format === 'zip'
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            : song.format === 'cdg+mp3'
                            ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                            : song.format === 'mp4'
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            : 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                        }`}>
                          {song.format.toUpperCase()}
                        </span>

                        {/* Era & Genre */}
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-950 text-neutral-400 border border-neutral-800">
                          {song.era}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-950 text-neutral-400 border border-neutral-800">
                          {song.genre}
                        </span>
                        {song.bpm && (
                          <span className="text-[10px] font-mono text-neutral-500">
                            {song.bpm} BPM
                          </span>
                        )}
                      </div>

                      {/* Lyrics Hook Preview */}
                      {song.lyricsHook && (
                        <p className="text-[11px] text-neutral-400 italic line-clamp-1">
                          "{song.lyricsHook}"
                        </p>
                      )}
                    </div>

                    {/* QUICK ACTION BUTTONS */}
                    <div className="flex items-center gap-2 shrink-0">
                      {isThisActiveQueue ? (
                        /* SINGER NAME PROMPT INLINE */
                        <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-cyan-500/60 animate-fadeIn">
                          <input
                            type="text"
                            value={quickSingerName}
                            onChange={(e) => setQuickSingerName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleExecuteQueue(song);
                              if (e.key === 'Escape') setActiveQueueSongId(null);
                            }}
                            placeholder="Singer Name (or Enter for Host)"
                            autoFocus
                            className="bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1 text-xs text-white placeholder-neutral-500 outline-none w-44"
                          />
                          <button
                            type="button"
                            onClick={() => handleExecuteQueue(song)}
                            className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition cursor-pointer shadow"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveQueueSongId(null)}
                            className="p-1 text-neutral-400 hover:text-white rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          {onAuditionTrack && (
                            <button
                              type="button"
                              onClick={() => onAuditionTrack(song.title, song.artist)}
                              className="px-2 py-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white text-xs font-bold border border-neutral-700 flex items-center gap-1 transition cursor-pointer"
                              title="Audition track preview in headphones"
                            >
                              <Play className="w-3 h-3 text-emerald-400" />
                              <span className="hidden md:inline">Audition</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setActiveQueueSongId(song.id)}
                            className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md ${
                              isKaraoke
                                ? 'bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white shadow-fuchsia-600/30'
                                : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-600/30'
                            }`}
                            title="Add directly to the live performance rotation"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>⚡ Fast Queue</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* FOOTER SUMMARY */}
          {filteredResults.length > 40 && (
            <div className="p-2 bg-neutral-950 text-center border-t border-neutral-800 text-[11px] text-neutral-400 font-medium">
              Showing top 40 of {filteredResults.length} matches. Type more characters to narrow down results.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
