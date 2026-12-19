import React, { useState } from 'react';
import {
  Venue,
  VenuePromotion,
  VenueSinger,
  VenueSong,
  User,
} from '../types';
import {
  Building2,
  X,
  Plus,
  Check,
  Trash2,
  Music,
  Users,
  Sparkles,
  MapPin,
  Tag,
  Radio,
  Flame,
  Award,
  ChevronRight,
  Send,
  AlertCircle,
  ExternalLink,
  Pencil,
  HardDrive,
} from 'lucide-react';
import {
  getDefaultVenueLibraryCode,
  getOrCreateComputerLibraryCode,
  normalizeLibraryCode,
  resolveActiveLibraryScope,
  setComputerLibraryCode,
} from '../utils/storage/libraryCode';

interface VenueManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  venuesList: Venue[];
  activeVenue: Venue | undefined;
  activeVenueId?: string;
  currentUser: User | null;
  onOpenAuth: () => void;
  onSelectVenue: (venueId: string) => void;
  onCreateVenue: (venueData: { name: string; code: string; libraryCode?: string; address: string; city: string; themeColor: Venue['themeColor'] }) => void;
  onUpdateVenue: (venueId: string, updates: Partial<Venue>) => void;
  onDeleteVenue: (venueId: string) => void;
  onAddPromotion: (venueId: string, promo: Omit<VenuePromotion, 'id' | 'createdAt'>) => void;
  onTogglePromotion: (venueId: string, promoId: string, active: boolean) => void;
  onDeletePromotion: (venueId: string, promoId: string) => void;
  onAddSong: (venueId: string, song: Omit<VenueSong, 'id'>) => void;
  onRemoveSong: (venueId: string, songId: string) => void;
  onAddSinger: (venueId: string, singer: Omit<VenueSinger, 'id' | 'lastVisit'>) => void;
  onBroadcastAnnouncement?: (text: string, category: 'specials' | 'karaoke' | 'trivia' | 'general') => void;
  isEmbedded?: boolean;
}

export const VenueManagerModal: React.FC<VenueManagerModalProps> = ({
  isOpen,
  onClose,
  venuesList,
  activeVenue,
  activeVenueId,
  currentUser,
  onOpenAuth,
  onSelectVenue,
  onCreateVenue,
  onUpdateVenue,
  isEmbedded = false,
  onDeleteVenue,
  onAddPromotion,
  onTogglePromotion,
  onDeletePromotion,
  onAddSong,
  onRemoveSong,
  onAddSinger,
  onBroadcastAnnouncement,
}) => {
  const [activeTab, setActiveTab] = useState<'venues' | 'songs' | 'singers' | 'promotions'>('venues');
  const [selectedVenueId, setSelectedVenueId] = useState<string>(activeVenueId || venuesList[0]?.id || '');

  // Editable Computer Library Code (stored locally per computer)
  const [computerLibraryCode, setComputerLibraryCodeState] = useState<string>(() =>
    getOrCreateComputerLibraryCode()
  );
  const [editingComputerCode, setEditingComputerCode] = useState(false);
  const [computerCodeDraft, setComputerCodeDraft] = useState(computerLibraryCode);

  // Form states for Create Venue
  const [showCreateVenue, setShowCreateVenue] = useState(false);
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueCode, setNewVenueCode] = useState('');
  const [newVenueLibraryCode, setNewVenueLibraryCode] = useState('');
  const [newVenueLibraryTouched, setNewVenueLibraryTouched] = useState(false);
  const [newVenueAddress, setNewVenueAddress] = useState('');
  const [newVenueCity, setNewVenueCity] = useState('');
  const [newVenueTheme, setNewVenueTheme] = useState<Venue['themeColor']>('purple');

  // Inline Edit Venue states (so Default Venue or any venue can be edited via Pencil icon)
  const [editingVenueId, setEditingVenueId] = useState<string | null>(null);
  const [editVenueName, setEditVenueName] = useState('');
  const [editVenueCode, setEditVenueCode] = useState('');
  const [editVenueLibraryCode, setEditVenueLibraryCode] = useState('');
  const [editVenueAddress, setEditVenueAddress] = useState('');
  const [editVenueCity, setEditVenueCity] = useState('');
  const [confirmDeleteVenueId, setConfirmDeleteVenueId] = useState<string | null>(null);

  // Form states for Add Promotion
  const [promoTitle, setPromoTitle] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [promoCategory, setPromoCategory] = useState<VenuePromotion['category']>('drinks');
  const [promoBadge, setPromoBadge] = useState('Happy Hour');
  const [promoDiscount, setPromoDiscount] = useState('');

  // Form states for Add Venue Song
  const [songTitle, setSongTitle] = useState('');
  const [songArtist, setSongArtist] = useState('');
  const [songGenre, setSongGenre] = useState('Pop');
  const [isHouseFav, setIsHouseFav] = useState(true);

  // Form states for Add Venue Singer
  const [singerName, setSingerName] = useState('');
  const [singerGenre, setSingerGenre] = useState('Classic Rock');
  const [singerBadge, setSingerBadge] = useState('VIP Regular');
  const [singerFavSongs, setSingerFavSongs] = useState('');

  if (!isOpen) return null;

  const currentDisplayVenue = venuesList.find((v) => v.id === selectedVenueId) || activeVenue || venuesList[0];

  const handleCreateVenueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVenueName.trim() || !newVenueCode.trim()) return;

    const cleanRoomCode = newVenueCode.trim().toUpperCase();
    const resolvedLibCode =
      normalizeLibraryCode(newVenueLibraryCode) || getDefaultVenueLibraryCode(cleanRoomCode);

    onCreateVenue({
      name: newVenueName.trim(),
      code: cleanRoomCode,
      libraryCode: resolvedLibCode,
      address: newVenueAddress.trim() || 'Default Address',
      city: newVenueCity.trim() || 'Default City',
      themeColor: newVenueTheme,
    });

    setNewVenueName('');
    setNewVenueCode('');
    setNewVenueLibraryCode('');
    setNewVenueLibraryTouched(false);
    setNewVenueAddress('');
    setNewVenueCity('');
    setShowCreateVenue(false);
  };

  const handleStartEditVenue = (venue: Venue) => {
    const resolvedScope = resolveActiveLibraryScope(venue, computerLibraryCode);
    setEditingVenueId(venue.id);
    setEditVenueName(venue.name === 'Default Venue' ? '' : venue.name);
    setEditVenueCode(venue.code === 'DEFAULT' ? '' : venue.code);
    setEditVenueLibraryCode(venue.libraryCode || (resolvedScope.mode === 'legacy' ? '' : resolvedScope.libraryCode));
    setEditVenueAddress(venue.address === 'Default Address' ? '' : venue.address || '');
    setEditVenueCity(venue.city === 'Default City' ? '' : venue.city || '');
  };

  const handleSaveEditVenue = (e: React.FormEvent, venueId: string) => {
    e.preventDefault();
    const cleanedLib = normalizeLibraryCode(editVenueLibraryCode);
    onUpdateVenue(venueId, {
      name: editVenueName.trim() || 'Default Venue',
      code: (editVenueCode.trim() || 'DEFAULT').toUpperCase(),
      libraryCode: cleanedLib || undefined,
      address: editVenueAddress.trim() || 'Default Address',
      city: editVenueCity.trim() || 'Default City',
    });
    setEditingVenueId(null);
  };

  const handleSaveComputerLibraryCode = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = setComputerLibraryCode(computerCodeDraft);
    setComputerLibraryCodeState(saved);
    setComputerCodeDraft(saved);
    setEditingComputerCode(false);
  };

  const handleAddPromotionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDisplayVenue || !promoTitle.trim()) return;

    onAddPromotion(currentDisplayVenue.id, {
      title: promoTitle.trim(),
      description: promoDesc.trim(),
      category: promoCategory,
      badgeTag: promoBadge.trim(),
      discountCode: promoDiscount.trim() || undefined,
      active: true,
    });

    setPromoTitle('');
    setPromoDesc('');
    setPromoDiscount('');
  };

  const handleAddSongSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDisplayVenue || !songTitle.trim() || !songArtist.trim()) return;

    onAddSong(currentDisplayVenue.id, {
      title: songTitle.trim(),
      artist: songArtist.trim(),
      genre: songGenre.trim(),
      isHouseFavorite: isHouseFav,
    });

    setSongTitle('');
    setSongArtist('');
  };

  const handleAddSingerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDisplayVenue || !singerName.trim()) return;

    const favs = singerFavSongs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onAddSinger(currentDisplayVenue.id, {
      username: singerName.trim(),
      avatarColor: 'from-fuchsia-600 to-amber-500',
      visitCount: 1,
      topGenre: singerGenre.trim(),
      favoriteSongs: favs,
      badge: singerBadge.trim(),
    });

    setSingerName('');
    setSingerFavSongs('');
  };

  const getThemeBg = (theme: Venue['themeColor']) => {
    switch (theme) {
      case 'purple':
        return 'from-purple-900/40 via-violet-900/30 to-slate-900/60 border-purple-500/40';
      case 'cyan':
        return 'from-cyan-900/40 via-blue-900/30 to-slate-900/60 border-cyan-500/40';
      case 'emerald':
        return 'from-emerald-900/40 via-teal-900/30 to-slate-900/60 border-emerald-500/40';
      case 'amber':
        return 'from-amber-900/40 via-yellow-900/30 to-slate-900/60 border-amber-500/40';
      case 'rose':
        return 'from-rose-900/40 via-pink-900/30 to-slate-900/60 border-rose-500/40';
      default:
        return 'from-indigo-900/40 via-purple-900/30 to-slate-900/60 border-indigo-500/40';
    }
  };

  return (
    <div className={isEmbedded ? "w-full animate-fadeIn" : "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"}>
      <div className={`relative w-full ${isEmbedded ? "rounded-3xl shadow-2xl" : "max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl"} flex flex-col bg-slate-900/95 border border-slate-700 overflow-hidden`}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-500/20">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold text-white">Venue Management & Multi-Location Isolation</h2>
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                  {venuesList.length} Saved Venues
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Sign in to save and manage different venues. Each venue has its own dedicated song list, singer list, and promotions.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {currentUser ? (
              <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-slate-300">Signed in as:</span>
                <span className="font-semibold text-white">{currentUser.username}</span>
                <span className="text-violet-400 font-mono">({currentUser.role})</span>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-md transition-all flex items-center space-x-1.5"
              >
                <span>Sign In to Save Venues</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Venue Selector Banner / Active Venue Bar */}
        <div className="px-6 py-3 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <span className="text-xs uppercase font-bold tracking-wider text-slate-400">Active Live Venue:</span>
            {activeVenue ? (
              <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>📍 {activeVenue.name}</span>
                <span className="px-1.5 py-0.2 rounded bg-emerald-900/60 font-mono text-[11px] text-emerald-200">
                  CODE: {activeVenue.code}
                </span>
              </div>
            ) : (
              <span className="text-xs text-amber-400 flex items-center space-x-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>No active venue selected</span>
              </span>
            )}
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center space-x-1 bg-slate-800/70 p-1 rounded-xl border border-slate-700/60 text-xs">
            <button
              onClick={() => setActiveTab('venues')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center space-x-1.5 ${
                activeTab === 'venues'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Venues ({venuesList.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('songs')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center space-x-1.5 ${
                activeTab === 'songs'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>Dedicated Songs ({currentDisplayVenue?.catalogTracks?.length || 0})</span>
            </button>
            <button
              onClick={() => setActiveTab('singers')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center space-x-1.5 ${
                activeTab === 'singers'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Dedicated Singers ({currentDisplayVenue?.singerList?.length || 0})</span>
            </button>
            <button
              onClick={() => setActiveTab('promotions')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center space-x-1.5 ${
                activeTab === 'promotions'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Promotions & Specials ({currentDisplayVenue?.promotions?.length || 0})</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: VENUES LIST & SWITCHER */}
          {activeTab === 'venues' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-white">Your Venues Roster</h3>
                  <p className="text-xs text-slate-400">
                    Each venue uses its own Library Code so music libraries stay isolated—or share a Computer Code across venues.
                  </p>
                </div>
                <button
                  onClick={() => setShowCreateVenue(!showCreateVenue)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center space-x-1.5 shadow-md transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showCreateVenue ? 'Cancel' : 'Create New Venue'}</span>
                </button>
              </div>

              {/* This Computer's Library Code Banner */}
              <div className="px-4 py-3 rounded-xl bg-slate-900/80 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-300 shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-200">This Computer Library Code:</span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-mono text-xs font-bold">
                        {computerLibraryCode}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      New venues get a separate library code automatically. Set a venue to <span className="font-mono text-cyan-300">{computerLibraryCode}</span> only if you want it to share this PC&apos;s drive.
                    </p>
                  </div>
                </div>
                {editingComputerCode ? (
                  <form onSubmit={handleSaveComputerLibraryCode} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={24}
                      value={computerCodeDraft}
                      onChange={(e) => setComputerCodeDraft(e.target.value.toUpperCase())}
                      placeholder="e.g. MAIN-PC"
                      className="w-36 px-2.5 py-1 bg-slate-950 border border-cyan-500/50 rounded-lg text-xs font-mono text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComputerCodeDraft(computerLibraryCode);
                        setEditingComputerCode(false);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setComputerCodeDraft(computerLibraryCode);
                      setEditingComputerCode(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Rename Computer Code</span>
                  </button>
                )}
              </div>

              {/* Create Venue Form Drawer */}
              {showCreateVenue && (
                <form
                  onSubmit={handleCreateVenueSubmit}
                  className="p-5 rounded-2xl bg-slate-800/80 border border-violet-500/40 space-y-4 shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                    <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                      <Building2 className="w-4 h-4 text-violet-400" />
                      <span>Create New Venue</span>
                    </h4>
                    <span className="text-[11px] text-slate-400">Generates isolated library, songs, singers &amp; promotions</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Venue Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Downtown Pub"
                        value={newVenueName}
                        onChange={(e) => setNewVenueName(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Room Code (For Guests to Join) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={8}
                        placeholder="e.g. PUB2"
                        value={newVenueCode}
                        onChange={(e) => {
                          const nextCode = e.target.value.toUpperCase();
                          setNewVenueCode(nextCode);
                          if (!newVenueLibraryTouched) {
                            setNewVenueLibraryCode(nextCode.trim() ? getDefaultVenueLibraryCode(nextCode) : '');
                          }
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white font-mono placeholder-slate-500 focus:outline-none focus:border-violet-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-semibold text-slate-300">
                          Library Code (Isolates Media Library for This Venue / Computer)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setNewVenueLibraryTouched(true);
                              setNewVenueLibraryCode(getDefaultVenueLibraryCode(newVenueCode || 'VENUE'));
                            }}
                            className="px-2 py-0.5 rounded bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-200 text-[10px] font-semibold cursor-pointer"
                          >
                            Own Venue Library ({getDefaultVenueLibraryCode(newVenueCode || 'VENUE')})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNewVenueLibraryTouched(true);
                              setNewVenueLibraryCode(computerLibraryCode);
                            }}
                            className="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-[10px] font-semibold cursor-pointer"
                          >
                            Use This PC ({computerLibraryCode})
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        maxLength={24}
                        placeholder={getDefaultVenueLibraryCode(newVenueCode || 'VENUE')}
                        value={newVenueLibraryCode}
                        onChange={(e) => {
                          setNewVenueLibraryTouched(true);
                          setNewVenueLibraryCode(e.target.value.toUpperCase());
                        }}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-cyan-200 font-mono placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">Street Address</label>
                      <input
                        type="text"
                        placeholder="Default Address"
                        value={newVenueAddress}
                        onChange={(e) => setNewVenueAddress(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">City, Province / State</label>
                      <input
                        type="text"
                        placeholder="Default City"
                        value={newVenueCity}
                        onChange={(e) => setNewVenueCity(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">Atmosphere Theme Color</label>
                    <div className="flex flex-wrap gap-2">
                      {(['purple', 'cyan', 'emerald', 'amber', 'rose', 'indigo'] as Venue['themeColor'][]).map(
                        (col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setNewVenueTheme(col)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition-all ${
                              newVenueTheme === col
                                ? 'bg-violet-600 text-white border-violet-400 ring-2 ring-violet-500/50'
                                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                            }`}
                          >
                            {col}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end space-x-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateVenue(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-lg shadow-violet-500/25"
                    >
                      Save & Create Venue
                    </button>
                  </div>
                </form>
              )}

              {/* Venues Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {venuesList.map((venue) => {
                  const isActive = venue.id === activeVenueId;
                  const isInspecting = venue.id === selectedVenueId;

                  return (
                    <div
                      key={venue.id}
                      onClick={() => setSelectedVenueId(venue.id)}
                      className={`relative p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                        isActive
                          ? 'ring-2 ring-emerald-500 shadow-xl shadow-emerald-500/10 ' + getThemeBg(venue.themeColor)
                          : isInspecting
                          ? 'border-violet-500 bg-slate-800/80'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-850'
                      }`}
                    >
                      {editingVenueId === venue.id ? (
                        <form
                          onSubmit={(e) => handleSaveEditVenue(e, venue.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                              <Pencil className="w-3.5 h-3.5" />
                              Edit Venue Requirements
                            </span>
                          </div>
                          <input
                            type="text"
                            value={editVenueName}
                            onChange={(e) => setEditVenueName(e.target.value)}
                            placeholder="Enter venue name..."
                            className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                          <input
                            type="text"
                            maxLength={8}
                            value={editVenueCode}
                            onChange={(e) => setEditVenueCode(e.target.value.toUpperCase())}
                            placeholder="Room code (e.g. STAGE)"
                            className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-semibold text-cyan-300 uppercase tracking-wider">
                                Library Code
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditVenueLibraryCode(getDefaultVenueLibraryCode(editVenueCode || venue.code))
                                  }
                                  className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[10px] font-semibold cursor-pointer"
                                >
                                  Own
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditVenueLibraryCode(computerLibraryCode)}
                                  className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-semibold cursor-pointer"
                                >
                                  This PC
                                </button>
                              </div>
                            </div>
                            <input
                              type="text"
                              maxLength={24}
                              value={editVenueLibraryCode}
                              onChange={(e) => setEditVenueLibraryCode(e.target.value.toUpperCase())}
                              placeholder={`Library code (e.g. ${getDefaultVenueLibraryCode(editVenueCode || venue.code)})`}
                              className="w-full px-2.5 py-1.5 bg-slate-950 border border-cyan-500/40 rounded-lg text-xs text-cyan-200 font-mono placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                            />
                          </div>
                          <input
                            type="text"
                            value={editVenueAddress}
                            onChange={(e) => setEditVenueAddress(e.target.value)}
                            placeholder="Street address..."
                            className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                          <input
                            type="text"
                            value={editVenueCity}
                            onChange={(e) => setEditVenueCity(e.target.value)}
                            placeholder="City / Region..."
                            className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                          />
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingVenueId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider rounded bg-slate-800 text-slate-300 font-mono border border-slate-700">
                                    ROOM: {venue.code}
                                  </span>
                                  <span className="px-2 py-0.5 text-[10px] uppercase font-bold tracking-wider rounded bg-cyan-500/15 text-cyan-300 font-mono border border-cyan-500/30">
                                    LIB: {resolveActiveLibraryScope(venue, computerLibraryCode).libraryCode}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 mt-2">
                                  <h4 className="text-base font-bold text-white leading-tight truncate">{venue.name}</h4>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartEditVenue(venue);
                                    }}
                                    className="p-1 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                                    title="Edit venue details"
                                    aria-label={`Edit ${venue.name}`}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isActive && (
                                <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-emerald-500 text-slate-950 flex items-center space-x-1 shadow-md shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>LIVE NOW</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center space-x-1 text-xs text-slate-400 mt-2">
                              <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate">{venue.address || 'Default Address'}, {venue.city || 'Default City'}</span>
                            </div>

                            {/* Venue Isolated Stats */}
                            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-800 text-center">
                              <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80">
                                <span className="block text-sm font-bold text-violet-400">
                                  {venue.catalogTracks?.length || 0}
                                </span>
                                <span className="block text-[10px] text-slate-400 uppercase tracking-tight">Songs</span>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80">
                                <span className="block text-sm font-bold text-cyan-400">
                                  {venue.singerList?.length || 0}
                                </span>
                                <span className="block text-[10px] text-slate-400 uppercase tracking-tight">Singers</span>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-950/60 border border-slate-800/80">
                                <span className="block text-sm font-bold text-amber-400">
                                  {(venue.promotions || []).filter((p) => p.active).length}
                                </span>
                                <span className="block text-[10px] text-slate-400 uppercase tracking-tight">Promos</span>
                              </div>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="mt-5 pt-3 border-t border-slate-800/60 flex items-center justify-between">
                            {!isActive ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectVenue(venue.id);
                                }}
                                className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all flex items-center space-x-1 cursor-pointer"
                              >
                                <Radio className="w-3.5 h-3.5" />
                                <span>Switch to Venue</span>
                              </button>
                            ) : (
                              <span className="text-xs text-emerald-400 font-medium flex items-center space-x-1">
                                <Check className="w-3.5 h-3.5" />
                                <span>Currently Active</span>
                              </span>
                            )}

                            <div className="flex items-center space-x-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStartEditVenue(venue);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Edit Venue Details"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedVenueId(venue.id);
                                  setActiveTab('promotions');
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Manage Specials"
                              >
                                <Tag className="w-4 h-4" />
                              </button>

                              {venuesList.length > 1 && (
                                confirmDeleteVenueId === venue.id ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteVenue(venue.id);
                                      setConfirmDeleteVenueId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConfirmDeleteVenueId(venue.id);
                                    }}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors cursor-pointer"
                                    title="Delete Venue"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: DEDICATED VENUE SONGS & CATALOG */}
          {activeTab === 'songs' && currentDisplayVenue && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                    <Music className="w-4 h-4 text-violet-400" />
                    <span>Dedicated Song Catalog for: {currentDisplayVenue.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    These tracks and house favorites belong exclusively to this venue's rotation.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-300 text-xs font-mono font-semibold border border-violet-500/30">
                  Room: {currentDisplayVenue.code}
                </span>
              </div>

              {/* Add Song Form */}
              <form
                onSubmit={handleAddSongSubmit}
                className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Song Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Don't Stop Believin'"
                    value={songTitle}
                    onChange={(e) => setSongTitle(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Artist *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Journey"
                    value={songArtist}
                    onChange={(e) => setSongArtist(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div className="w-36">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Genre</label>
                  <select
                    value={songGenre}
                    onChange={(e) => setSongGenre(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-violet-500"
                  >
                    <option value="Classic Rock">Classic Rock</option>
                    <option value="Rock">Rock</option>
                    <option value="Pop">Pop</option>
                    <option value="R&B / Soul">R&B / Soul</option>
                    <option value="Country">Country</option>
                    <option value="Hip-Hop">Hip-Hop</option>
                    <option value="Jazz & Swing">Jazz & Swing</option>
                  </select>
                </div>

                <div className="flex items-center space-x-2 pb-1.5">
                  <label className="flex items-center space-x-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isHouseFav}
                      onChange={(e) => setIsHouseFav(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-violet-600 focus:ring-0"
                    />
                    <span>House Favorite</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-violet-600 hover:bg-violet-500 text-white flex items-center space-x-1.5 shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add to Venue</span>
                </button>
              </form>

              {/* Dedicated Song List Table */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/40 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-4">Title</th>
                      <th className="py-2.5 px-4">Artist</th>
                      <th className="py-2.5 px-4">Genre</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-300">
                    {(currentDisplayVenue.catalogTracks || []).map((song) => (
                      <tr key={song.id} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-semibold text-white flex items-center space-x-2">
                          <Music className="w-3.5 h-3.5 text-violet-400" />
                          <span>{song.title}</span>
                        </td>
                        <td className="py-2.5 px-4">{song.artist}</td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[11px]">
                            {song.genre}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {song.isHouseFavorite && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-semibold flex items-center space-x-1 w-max">
                              <Sparkles className="w-3 h-3" />
                              <span>House Pick</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            onClick={() => onRemoveSong(currentDisplayVenue.id, song.id)}
                            className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                            title="Remove song"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {(currentDisplayVenue.catalogTracks || []).length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No dedicated songs added to this venue yet. Add tracks above!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: DEDICATED SINGER ROSTER */}
          {activeTab === 'singers' && currentDisplayVenue && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    <span>Venue Regulars & Registered Singers: {currentDisplayVenue.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Track loyal performers, frequent visitors, and badge achievements at this location.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 text-xs font-mono font-semibold border border-cyan-500/30">
                  {currentDisplayVenue.singerList?.length || 0} Registered Regulars
                </span>
              </div>

              {/* Add Singer Form */}
              <form
                onSubmit={handleAddSingerSubmit}
                className="p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Performer Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Default Singer"
                    value={singerName}
                    onChange={(e) => setSingerName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="w-36">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Top Genre</label>
                  <input
                    type="text"
                    placeholder="e.g. Classic Rock"
                    value={singerGenre}
                    onChange={(e) => setSingerGenre(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="w-40">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Venue Badge / Tier</label>
                  <input
                    type="text"
                    placeholder="e.g. 👑 Venue Royalty"
                    value={singerBadge}
                    onChange={(e) => setSingerBadge(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Signature Songs (comma separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. Don't Stop Believin', Bohemian Rhapsody"
                    value={singerFavSongs}
                    onChange={(e) => setSingerFavSongs(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white flex items-center space-x-1.5 shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register Performer</span>
                </button>
              </form>

              {/* Singer Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(currentDisplayVenue.singerList || []).map((singer) => (
                  <div
                    key={singer.id}
                    className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start space-x-3"
                  >
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center text-white font-bold text-sm shadow">
                      {singer.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white truncate">{singer.username}</h4>
                        <span className="text-[10px] font-semibold text-cyan-400 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/60">
                          {singer.visitCount} Visits
                        </span>
                      </div>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-semibold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                        {singer.badge}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-2 truncate">
                        <span className="text-slate-500 font-medium">Favorite: </span>
                        {singer.favoriteSongs.join(', ')}
                      </p>
                    </div>
                  </div>
                ))}

                {(currentDisplayVenue.singerList || []).length === 0 && (
                  <div className="col-span-full py-8 text-center text-slate-500">
                    No regular singers registered for this venue yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PROMOTIONS & SPECIALS */}
          {activeTab === 'promotions' && currentDisplayVenue && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center space-x-2">
                    <Tag className="w-4 h-4 text-amber-400" />
                    <span>Venue Promotions & Live Specials: {currentDisplayVenue.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Promotions are broadcasted on the Stage Display ticker, Guest mobile consoles, and read by the Virtual Host during ad breaks.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-mono font-semibold border border-amber-500/30">
                  {(currentDisplayVenue.promotions || []).filter((p) => p.active).length} Active Deals
                </span>
              </div>

              {/* Add Promotion Form */}
              <form
                onSubmit={handleAddPromotionSubmit}
                className="p-5 rounded-xl bg-slate-800/80 border border-amber-500/40 space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between border-b border-slate-700/80 pb-2">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center space-x-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>Create New Promotion / Venue Special</span>
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Promotion Title *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 🍹 2-for-1 Draft Beers & Signature Cocktails"
                      value={promoTitle}
                      onChange={(e) => setPromoTitle(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Badge Tag</label>
                    <input
                      type="text"
                      placeholder="e.g. Happy Hour, VIP Deal"
                      value={promoBadge}
                      onChange={(e) => setPromoBadge(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Offer Description / Conditions
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Available at the main bar until 10 PM for all registered singers & players"
                      value={promoDesc}
                      onChange={(e) => setPromoDesc(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Discount Code (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. NEON2FOR1"
                      value={promoDiscount}
                      onChange={(e) => setPromoDiscount(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-slate-400 font-medium">Category:</span>
                    {(['drinks', 'food', 'vip', 'event'] as VenuePromotion['category'][]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPromoCategory(cat)}
                        className={`px-2.5 py-1 rounded text-xs capitalize border transition-all ${
                          promoCategory === cat
                            ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                            : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 shadow-md transition-all flex items-center space-x-1"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Save & Broadcast Promotion</span>
                  </button>
                </div>
              </form>

              {/* Promotions List */}
              <div className="space-y-3">
                {(currentDisplayVenue.promotions || []).map((promo) => (
                  <div
                    key={promo.id}
                    className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      promo.active
                        ? 'bg-slate-900/90 border-amber-500/50 shadow-lg shadow-amber-500/5'
                        : 'bg-slate-900/40 border-slate-800 opacity-60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          {promo.badgeTag || 'Special'}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-800 text-slate-400 uppercase">
                          {promo.category}
                        </span>
                        {promo.discountCode && (
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-violet-900/50 text-violet-300 border border-violet-700/50">
                            CODE: {promo.discountCode}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-white">{promo.title}</h4>
                      <p className="text-xs text-slate-400">{promo.description}</p>
                    </div>

                    <div className="flex items-center space-x-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-800">
                      {onBroadcastAnnouncement && promo.active && (
                        <button
                          onClick={() =>
                            onBroadcastAnnouncement(
                              `${promo.badgeTag ? `[${promo.badgeTag}] ` : ''}${promo.title} — ${promo.description}`,
                              'specials'
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-violet-600/30 hover:bg-violet-600 text-violet-300 hover:text-white border border-violet-500/40 transition-colors flex items-center space-x-1"
                          title="Broadcast to Stage Ticker"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Push to Stage</span>
                        </button>
                      )}

                      <button
                        onClick={() => onTogglePromotion(currentDisplayVenue.id, promo.id, !promo.active)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          promo.active
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {promo.active ? 'Active on Ticker' : 'Inactive'}
                      </button>

                      <button
                        onClick={() => onDeletePromotion(currentDisplayVenue.id, promo.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
                        title="Delete promotion"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {(currentDisplayVenue.promotions || []).length === 0 && (
                  <div className="py-8 text-center text-slate-500">
                    No promotional specials created yet for this venue. Add one above!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Dedicated Venue Data Store: Isolated Songs, Regulars & Broadcast Specials</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
