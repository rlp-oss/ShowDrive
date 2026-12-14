import React, { useState } from 'react';
import { SingerProfile } from '../types';
import { X, Trophy, Users, Eye, Mic2, Star, Plus, Trash2, Search, Check, Sliders } from 'lucide-react';

interface SingerProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: SingerProfile | null;
  currentUserId?: string;
  isHost?: boolean;
  onToggleFollow?: (singerId: string) => void;
  onAddSongToSingerProfile?: (
    singerId: string,
    song: { songTitle: string; artist: string; keyShift?: number; genre?: string; location?: string; notes?: string }
  ) => void;
  onRemoveSongFromSingerProfile?: (singerId: string, performanceId: string) => void;
}

export const SingerProfileModal: React.FC<SingerProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  currentUserId = '',
  isHost = true,
  onToggleFollow,
  onAddSongToSingerProfile,
  onRemoveSongFromSingerProfile,
}) => {
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [newSongTitle, setNewSongTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newKeyShift, setNewKeyShift] = useState(0);
  const [newGenre, setNewGenre] = useState('Karaoke Classic');
  const [newLocation, setNewLocation] = useState('Main Stage');
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen || !profile) return null;

  const isFollowing = profile.followers.includes(currentUserId);
  const totalUpvotes = profile.performances.reduce((acc, p) => acc + p.upvotes, 0);

  const filteredPerformances = profile.performances.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.songTitle.toLowerCase().includes(q) ||
      p.artist.toLowerCase().includes(q) ||
      (p.genre && p.genre.toLowerCase().includes(q)) ||
      (p.location && p.location.toLowerCase().includes(q))
    );
  });

  const handleAddSongSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSongTitle.trim() || !onAddSongToSingerProfile) return;

    onAddSongToSingerProfile(profile.id, {
      songTitle: newSongTitle.trim(),
      artist: newArtist.trim() || 'Various Artists',
      keyShift: newKeyShift,
      genre: newGenre,
      location: newLocation,
      notes: 'Manually logged in customer profile',
    });

    setNewSongTitle('');
    setNewArtist('');
    setNewKeyShift(0);
    setIsAddFormOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-lg bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white max-h-[90vh] flex flex-col">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white p-2 rounded-full hover:bg-neutral-800 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Singer Header Card */}
        <div className="flex items-center gap-4 pb-5 border-b border-neutral-800">
          <div
            className={`w-16 h-16 rounded-2xl bg-gradient-to-tr ${
              profile.avatarColor || 'from-fuchsia-600 to-amber-500'
            } flex items-center justify-center text-white text-xl font-black shadow-lg shadow-fuchsia-600/30 shrink-0`}
          >
            {profile.username.slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-white font-display truncate">{profile.username}</h2>
              {profile.visitsCount >= 10 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] font-bold">
                  👑 VIP SINGER
                </span>
              )}
            </div>

            {/* Visits & Followers Stats */}
            <div className="flex items-center gap-3 mt-1.5 text-xs text-neutral-400">
              <span className="flex items-center gap-1 text-cyan-400">
                <Eye className="w-3.5 h-3.5" />
                <strong>{profile.visitsCount}</strong> Profile Visits
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-fuchsia-400">
                <Users className="w-3.5 h-3.5" />
                <strong>{profile.followersCount}</strong> Followers
              </span>
            </div>
          </div>

          {/* Follow Button */}
          {onToggleFollow && currentUserId !== profile.id && (
            <button
              onClick={() => onToggleFollow(profile.id)}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                isFollowing
                  ? 'bg-fuchsia-600/20 border border-fuchsia-500 text-fuchsia-300'
                  : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-md'
              }`}
            >
              <span>{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto space-y-5 pt-4 pr-1 flex-1">
          {/* BADGES SHOWCASE */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-amber-400" /> Badges ({profile.badges.length})
              </h3>
              <span className="text-[10px] text-neutral-500">Earned via visits &amp; performances</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {profile.badges.map((badge) => (
                <div
                  key={badge.id}
                  className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center gap-2.5"
                >
                  <span className="text-2xl">{badge.icon}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-white truncate">{badge.name}</span>
                      <span
                        className={`text-[9px] uppercase font-bold px-1 rounded ${
                          badge.tier === 'platinum'
                            ? 'bg-purple-500/20 text-purple-300'
                            : badge.tier === 'gold'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {badge.tier}
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 leading-tight mt-0.5">{badge.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CUSTOMER PROFILE SONG DATA MANAGEMENT */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <Mic2 className="w-3.5 h-3.5 text-fuchsia-400" /> Song History &amp; Favorites ({profile.performances.length})
              </h3>

              {/* Add Song Toggle */}
              {onAddSongToSingerProfile && (
                <button
                  onClick={() => setIsAddFormOpen(!isAddFormOpen)}
                  className="py-1 px-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-bold text-xs flex items-center gap-1 shadow transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAddFormOpen ? 'Cancel' : 'Add Song to Profile'}</span>
                </button>
              )}
            </div>

            {/* Form to manually add song to customer profile */}
            {isAddFormOpen && (
              <form onSubmit={handleAddSongSubmit} className="p-3.5 rounded-2xl bg-neutral-950 border border-fuchsia-500/30 space-y-3 animate-fadeIn">
                <div className="text-xs font-bold text-fuchsia-300 flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Manually Log Song for {profile.username}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-0.5">Song Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sweet Caroline"
                      value={newSongTitle}
                      onChange={(e) => setNewSongTitle(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-0.5">Artist *</label>
                    <input
                      type="text"
                      placeholder="e.g. Neil Diamond"
                      value={newArtist}
                      onChange={(e) => setNewArtist(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-0.5">Pitch Key Shift</label>
                    <select
                      value={newKeyShift}
                      onChange={(e) => setNewKeyShift(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                    >
                      {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => (
                        <option key={k} value={k}>
                          {k === 0 ? 'Standard Key (0)' : k > 0 ? `+${k} Semitones` : `${k} Semitones`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-neutral-400 mb-0.5">Genre</label>
                    <input
                      type="text"
                      value={newGenre}
                      onChange={(e) => setNewGenre(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white focus:outline-none focus:border-fuchsia-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="py-1.5 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white font-bold text-xs shadow hover:scale-105 transition cursor-pointer flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Song to {profile.username} Profile</span>
                  </button>
                </div>
              </form>
            )}

            {/* Song Search Bar */}
            {profile.performances.length > 3 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search customer's saved song history..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500"
                />
              </div>
            )}

            {/* Song History List */}
            {filteredPerformances.length === 0 ? (
              <div className="p-4 rounded-xl bg-neutral-950 text-center text-xs text-neutral-500">
                {searchQuery ? 'No matching songs in history.' : 'No performances logged yet. Click "+ Add Song" to manually attach tracks!'}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPerformances.map((perf) => (
                  <div
                    key={perf.id}
                    className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 flex items-center justify-between gap-3 group hover:border-neutral-700 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-bold text-xs text-white block truncate">{perf.songTitle}</span>
                      <span className="text-[11px] text-neutral-400">
                        {perf.artist} {perf.genre && `• ${perf.genre}`} {perf.location && `• 📍 ${perf.location}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      {perf.keyShift !== 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-400 font-mono">
                          Key: {perf.keyShift > 0 ? `+${perf.keyShift}` : perf.keyShift}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-300 font-semibold text-[11px] flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current text-fuchsia-400" /> {perf.upvotes}
                      </span>

                      {/* Remove Song from Profile */}
                      {onRemoveSongFromSingerProfile && (
                        <button
                          onClick={() => {
                            if (window.confirm(`Detach "${perf.songTitle}" from ${profile.username}'s profile?`)) {
                              onRemoveSongFromSingerProfile(profile.id, perf.id);
                            }
                          }}
                          className="p-1 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-neutral-900 transition cursor-pointer"
                          title="Remove song from customer profile"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
