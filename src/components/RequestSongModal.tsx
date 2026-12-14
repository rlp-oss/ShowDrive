import React, { useState, useEffect } from 'react';
import { KARAOKE_CATALOG, CatalogSong } from '../data/karaokeCatalog';
import { Search, Music2, Mic2, Plus, Sparkles, Youtube } from 'lucide-react';
import { SongRequest, SingerSavedSong } from '../types';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';
import { SingerYouTubeSongbook } from './SingerYouTubeSongbook';

interface RequestSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSong: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  defaultSingerName?: string;
  defaultSingerId?: string;
  savedSongs?: SingerSavedSong[];
  onSavedSongsChange?: (songs: SingerSavedSong[]) => void;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
}

export const RequestSongModal: React.FC<RequestSongModalProps> = ({
  isOpen,
  onClose,
  onSubmitSong,
  defaultSingerName = '',
  defaultSingerId = '',
  savedSongs,
  onSavedSongsChange,
  currentModalId = 'request_song',
  onNavigateModal,
  availableModals,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'my_youtube' | 'custom'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [singerName, setSingerName] = useState(defaultSingerName || 'Karaoke Fan');
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [genre, setGenre] = useState('Pop');
  const [era, setEra] = useState('2000s');
  const [keyShift, setKeyShift] = useState(0);
  const [notes, setNotes] = useState('');
  const [internalSavedSongs, setInternalSavedSongs] = useState<SingerSavedSong[]>([]);

  const effectiveSavedSongs = savedSongs ?? internalSavedSongs;
  const handleSavedSongsUpdate = onSavedSongsChange ?? setInternalSavedSongs;

  useEffect(() => {
    if (defaultSingerName) {
      setSingerName(defaultSingerName);
    }
  }, [defaultSingerName]);

  if (!isOpen) return null;

  const filteredCatalog = KARAOKE_CATALOG.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.artist.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.genre.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectCatalogSong = (item: CatalogSong) => {
    onSubmitSong({
      songTitle: item.title,
      artist: item.artist,
      genre: item.genre,
      era: item.era,
      singerName: singerName.trim() || 'Karaoke Star',
      singerId: defaultSingerId,
      keyShift,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle || !customArtist) return;

    onSubmitSong({
      songTitle: customTitle.trim(),
      artist: customArtist.trim(),
      genre,
      era,
      singerName: singerName.trim() || 'Karaoke Star',
      singerId: defaultSingerId,
      keyShift,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title="Request a Karaoke Song"
      subtitle="Join the live queue and get ready to sing"
      icon={<Mic2 className="w-4 h-4 text-fuchsia-400" />}
      modalKey="request_song_modal"
      defaultWidth="max-w-xl"
      currentModalId={currentModalId}
      onNavigateModal={onNavigateModal}
      availableModals={availableModals}
    >
      <div className="space-y-4">
        {/* Singer Name & Key Adjustments Bar */}
        <div className="pb-3 border-b border-neutral-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-neutral-300 mb-1">Your Performer Alias</label>
            <input
              type="text"
              value={singerName}
              onChange={(e) => setSingerName(e.target.value)}
              placeholder="e.g. Jamie Rocket"
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-fuchsia-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-neutral-300 mb-1">
              Key Pitch Shift: <span className="text-fuchsia-400 font-mono">{keyShift > 0 ? `+${keyShift}` : keyShift} Semitones</span>
            </label>
            <div className="flex items-center gap-1.5 bg-neutral-950 border border-neutral-800 rounded-xl p-1">
              {[-3, -2, -1, 0, 1, 2, 3].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setKeyShift(step)}
                  className={`flex-1 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer ${
                    keyShift === step
                      ? 'bg-fuchsia-600 text-white shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {step > 0 ? `+${step}` : step}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tabs: Catalog vs My YouTube List vs Custom */}
        <div className="flex items-center gap-1.5 pt-1 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex-1 py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-neutral-800 text-white border border-neutral-700 shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Music2 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
            <span className="truncate">Hit Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_youtube')}
            className={`flex-1 py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'my_youtube'
                ? 'bg-neutral-800 text-white border border-red-500/50 shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Youtube className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="truncate">My YouTube</span>
            {effectiveSavedSongs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-500/20 text-red-300 text-[10px] font-mono font-bold">
                {effectiveSavedSongs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('custom')}
            className={`flex-1 py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'custom'
                ? 'bg-neutral-800 text-white border border-neutral-700 shadow-sm'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">Custom Entry</span>
          </button>
        </div>

        {activeTab === 'my_youtube' ? (
          <SingerYouTubeSongbook
            singerId={defaultSingerId || 'guest_singer'}
            singerName={singerName.trim() || defaultSingerName || 'Karaoke Star'}
            savedSongs={effectiveSavedSongs}
            onSavedSongsChange={handleSavedSongsUpdate}
            onRequestSong={(song) => {
              onSubmitSong({
                ...song,
                singerName: singerName.trim() || song.singerName,
                keyShift: song.keyShift !== 0 ? song.keyShift : keyShift,
              });
              onClose();
            }}
            compact
          />
        ) : activeTab === 'catalog' ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search catalog by title, artist, or genre..."
                className="w-full bg-neutral-950 border border-neutral-800 rounded-2xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2 pr-1 divide-y divide-neutral-800/60">
              {filteredCatalog.length === 0 ? (
                <div className="text-center py-8 text-neutral-500 text-xs">
                  No hits found matching "{searchQuery}". Try the Custom Entry tab!
                </div>
              ) : (
                filteredCatalog.map((item) => (
                  <div
                    key={item.id}
                    className="pt-2 pb-1.5 flex items-center justify-between gap-3 group hover:bg-neutral-800/40 px-2 rounded-xl transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white group-hover:text-fuchsia-300 transition truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate">
                        {item.artist} &bull; <span className="text-amber-400/90">{item.genre}</span> &bull; {item.era}
                      </div>
                      {item.lyricsHook && (
                        <div className="text-[10px] text-neutral-500 italic truncate mt-0.5">
                          "{item.lyricsHook}"
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectCatalogSong(item)}
                      className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-fuchsia-600 text-white text-xs font-semibold flex items-center gap-1 transition shadow-sm shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Request
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleCustomSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">Song Title *</label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Bohemian Rhapsody"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">Original Artist *</label>
              <input
                type="text"
                required
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                placeholder="e.g. Queen"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                >
                  <option value="Pop">Pop</option>
                  <option value="Rock">Rock</option>
                  <option value="Classic Rock">Classic Rock</option>
                  <option value="Country">Country</option>
                  <option value="R&B">R&B</option>
                  <option value="Hip Hop">Hip Hop</option>
                  <option value="Ballad">Ballad</option>
                  <option value="Alternative">Alternative</option>
                  <option value="Dance / Electronic">Dance / Electronic</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Decade / Era</label>
                <select
                  value={era}
                  onChange={(e) => setEra(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
                >
                  <option value="60s">60s</option>
                  <option value="70s">70s</option>
                  <option value="80s">80s</option>
                  <option value="90s">90s</option>
                  <option value="2000s">2000s</option>
                  <option value="2010s">2010s</option>
                  <option value="2020s">2020s</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1">Special Notes for the DJ Host (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Please bring out the second microphone for a duet!"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            <button
              type="submit"
              className="w-full mt-3 py-2.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-bold text-xs shadow-lg shadow-fuchsia-600/30 transition cursor-pointer"
            >
              Submit Custom Song Request
            </button>
          </form>
        )}
      </div>
    </DraggableModalWrapper>
  );
};
