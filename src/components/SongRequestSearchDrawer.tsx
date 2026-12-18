import React, { useState, useMemo } from 'react';
import { KARAOKE_CATALOG, CatalogSong } from '../data/karaokeCatalog';
import { Search, Mic, Music, Sparkles, Plus, ExternalLink, X, ChevronRight, Check } from 'lucide-react';

interface SongRequestSearchDrawerProps {
  onSelectSong: (song: {
    songTitle: string;
    artist: string;
    genre: string;
    era?: string;
  }) => void;
  onRequestMissingSong: (searchTerm?: string) => void;
  onClose?: () => void;
}

export const SongRequestSearchDrawer: React.FC<SongRequestSearchDrawerProps> = ({
  onSelectSong,
  onRequestMissingSong,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'karaoke' | 'music'>('all');
  const [selectedEra, setSelectedEra] = useState<string>('all');
  const [showFullCatalogModal, setShowFullCatalogModal] = useState(false);

  // Auto-suggest suggestions (first 6 matches)
  const suggestions = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const query = searchTerm.toLowerCase();
    return KARAOKE_CATALOG.filter((song) => {
      const matchText = `${song.title} ${song.artist} ${song.genre}`.toLowerCase();
      const matchesQuery = matchText.includes(query);
      const matchesType = filterType === 'all' || song.trackType === filterType;
      return matchesQuery && matchesType;
    }).slice(0, 8);
  }, [searchTerm, filterType]);

  // Full filtered catalog
  const filteredCatalog = useMemo(() => {
    return KARAOKE_CATALOG.filter((song) => {
      if (filterType !== 'all' && song.trackType !== filterType) return false;
      if (selectedEra !== 'all' && song.era !== selectedEra) return false;
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        return `${song.title} ${song.artist} ${song.genre}`.toLowerCase().includes(query);
      }
      return true;
    });
  }, [searchTerm, filterType, selectedEra]);

  const handlePickSong = (song: CatalogSong) => {
    onSelectSong({
      songTitle: song.title,
      artist: song.artist,
      genre: song.genre,
      era: song.era,
    });
    setSearchTerm('');
    if (onClose) onClose();
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
      {/* HEADER & VIEW FULL LIST LINK */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center text-white text-xs font-black shadow-md">
            🎤
          </div>
          <div>
            <h3 className="text-sm font-black text-white">Find &amp; Request a Song</h3>
            <p className="text-[11px] text-neutral-400">Search songs marked as Music or Karaoke</p>
          </div>
        </div>

        <button
          onClick={() => setShowFullCatalogModal(true)}
          className="text-xs font-bold text-fuchsia-400 hover:text-fuchsia-300 flex items-center gap-1 transition cursor-pointer underline decoration-fuchsia-500/50 whitespace-nowrap shrink-0"
        >
          View Full List ({KARAOKE_CATALOG.length}) <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {/* SEARCH BAR & AUTO-SUGGEST */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Type song title, artist, or genre..."
            className="w-full bg-neutral-950 border border-neutral-800 focus:border-fuchsia-500 rounded-2xl pl-10 pr-9 py-2.5 text-xs sm:text-sm text-white placeholder-neutral-500 outline-none transition"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 text-neutral-400 hover:text-white p-0.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* TYPE FILTER PILLS */}
        <div className="flex items-center gap-1.5 mt-2.5">
          <button
            onClick={() => setFilterType('all')}
            className={`py-1 px-2.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              filterType === 'all'
                ? 'bg-neutral-800 text-white border border-neutral-700'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            All Tracks
          </button>
          <button
            onClick={() => setFilterType('karaoke')}
            className={`py-1 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              filterType === 'karaoke'
                ? 'bg-fuchsia-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Mic className="w-3 h-3" /> Karaoke ({KARAOKE_CATALOG.filter((s) => s.trackType === 'karaoke').length})
          </button>
          <button
            onClick={() => setFilterType('music')}
            className={`py-1 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              filterType === 'music'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Music className="w-3 h-3" /> Music ({KARAOKE_CATALOG.filter((s) => s.trackType === 'music').length})
          </button>
        </div>

        {/* AUTO-SUGGEST DROPDOWN */}
        {searchTerm.trim().length > 0 && (
          <div className="mt-2 bg-neutral-950 border border-neutral-800 rounded-2xl p-2 shadow-2xl space-y-1 divide-y divide-neutral-900 max-h-72 overflow-y-auto">
            {suggestions.length > 0 ? (
              suggestions.map((song) => (
                <div
                  key={song.id}
                  onClick={() => handlePickSong(song)}
                  className="p-2.5 rounded-xl hover:bg-neutral-900 flex items-center justify-between gap-3 cursor-pointer transition group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-white group-hover:text-fuchsia-300 truncate">
                        {song.title}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider ${
                        song.trackType === 'karaoke'
                          ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}>
                        {song.trackType === 'karaoke' ? '🎤 Karaoke' : '🎵 Music'}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">[{song.format.toUpperCase()}]</span>
                    </div>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {song.artist} • {song.genre} ({song.era})
                    </p>
                    {song.lyricsHook && (
                      <p className="text-[10px] text-neutral-500 italic truncate">"{song.lyricsHook}"</p>
                    )}
                  </div>

                  <button className="px-2.5 py-1 rounded-lg bg-fuchsia-600/30 group-hover:bg-fuchsia-600 text-fuchsia-200 group-hover:text-white text-[11px] font-bold shrink-0 transition">
                    Pick
                  </button>
                </div>
              ))
            ) : (
              <div className="p-4 text-center space-y-2">
                <p className="text-xs text-neutral-400">
                  No song matching "<strong>{searchTerm}</strong>" found in our current library.
                </p>
                <button
                  onClick={() => onRequestMissingSong(searchTerm)}
                  className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-black flex items-center justify-center gap-1.5 mx-auto transition shadow-md shadow-amber-500/20 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Song not available? Request us to get it!
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ALWAYS VISIBLE 'SONG NOT AVAILABLE' WISHLIST PROMPT BAR */}
      <div className="p-3 rounded-2xl bg-neutral-950/70 border border-amber-500/30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
          </div>
          <div className="min-w-0">
            <span className="block text-xs font-bold text-amber-200 leading-snug">
              Can&apos;t find your song? Request it
            </span>
            <span className="block text-[10px] text-neutral-400 leading-snug">
              Sent directly to your host&apos;s wishlist for upcoming shows
            </span>
          </div>
        </div>

        <button
          onClick={() => onRequestMissingSong(searchTerm)}
          className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black shrink-0 transition cursor-pointer shadow-md"
        >
          Request Track
        </button>
      </div>

      {/* FULL SONG CATALOG MODAL */}
      {showFullCatalogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div>
                <h3 className="text-lg font-black text-white font-display">
                  ShowDrive Song Vault ({filteredCatalog.length} tracks)
                </h3>
                <p className="text-xs text-neutral-400">
                  Select any title below to immediately request or perform
                </p>
              </div>
              <button
                onClick={() => setShowFullCatalogModal(false)}
                className="p-1 rounded-xl bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold">
              <span className="text-neutral-500 text-[11px] uppercase">Type:</span>
              {(['all', 'karaoke', 'music'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`py-1 px-3 rounded-xl capitalize transition cursor-pointer whitespace-nowrap ${
                    filterType === t ? 'bg-fuchsia-600 text-white' : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'karaoke' ? '🎤 Karaoke' : '🎵 Music'}
                </button>
              ))}

              <span className="text-neutral-500 text-[11px] uppercase ml-2">Era:</span>
              {['all', '70s', '80s', '90s', '2000s', '2010s', '2020s'].map((era) => (
                <button
                  key={era}
                  onClick={() => setSelectedEra(era)}
                  className={`py-1 px-2.5 rounded-xl uppercase transition cursor-pointer whitespace-nowrap ${
                    selectedEra === era ? 'bg-neutral-700 text-white' : 'bg-neutral-950 text-neutral-400'
                  }`}
                >
                  {era}
                </button>
              ))}
            </div>

            {/* Song Grid / List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {filteredCatalog.map((song) => (
                <div
                  key={song.id}
                  onClick={() => {
                    handlePickSong(song);
                    setShowFullCatalogModal(false);
                  }}
                  className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-fuchsia-500 flex items-center justify-between gap-3 cursor-pointer transition group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white group-hover:text-fuchsia-300 truncate">
                        {song.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                        song.trackType === 'karaoke'
                          ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}>
                        {song.trackType === 'karaoke' ? '🎤 Karaoke' : '🎵 Music'}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">[{song.format.toUpperCase()}]</span>
                    </div>
                    <p className="text-xs text-neutral-400 truncate">
                      {song.artist} • {song.genre} ({song.era})
                    </p>
                    {song.lyricsHook && (
                      <p className="text-[11px] text-neutral-500 italic truncate">"{song.lyricsHook}"</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-fuchsia-400 group-hover:translate-x-0.5 transition flex items-center">
                      Request <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom not available callout inside modal */}
            <div className="pt-3 border-t border-neutral-800 flex items-center justify-between gap-2">
              <span className="text-xs text-neutral-400">Can't find your favorite track?</span>
              <button
                onClick={() => {
                  setShowFullCatalogModal(false);
                  onRequestMissingSong();
                }}
                className="text-xs font-black text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Request it on 3-Month AI Wishlist →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
