import React, { useState } from 'react';
import {
  RackPresetId,
  PRESET_RACKS,
  RACK_MODULES,
  RackModuleId,
} from '../types/rack';
import {
  Sliders,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Check,
  Search,
  Building2,
  Bot,
  CreditCard,
  Scale,
  Gift,
  ShieldCheck,
  User,
  Radio,
  SlidersHorizontal,
  FolderTree,
  Mic2,
  Zap,
  HelpCircle,
  Trophy,
  Camera,
  Layers,
  X,
  ExternalLink,
  Plus,
  Tv,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

export interface HostSidebarModalItem {
  id: string;
  name: string;
  shortName: string;
  emoji: string;
  category: 'modals' | 'system' | 'audio' | 'games';
  description: string;
  badge?: string;
  isOpen: boolean;
  onToggle: () => void;
  metadataBadge?: string;
}

export interface HostSidebarMenuProps {
  onHideMenu?: () => void;
  activePreset: RackPresetId;
  onSelectPreset: (presetId: RackPresetId) => void;
  // Modal visibility states & toggles
  isVenueModalOpen: boolean;
  onToggleVenueModal: () => void;
  isAiExpertModalOpen: boolean;
  onToggleAiExpertModal: () => void;
  isSubscriptionModalOpen: boolean;
  onToggleSubscriptionModal: () => void;
  isLicensingModalOpen: boolean;
  onToggleLicensingModal: () => void;
  isPromotionsModalOpen: boolean;
  onTogglePromotionsModal: () => void;
  isComplianceModalOpen: boolean;
  onToggleComplianceModal: () => void;
  isSingerModalOpen: boolean;
  onToggleSingerModal: () => void;
  isAuthModalOpen: boolean;
  onToggleAuthModal: () => void;
  // Host audio & console modals
  isAmbientModalOpen?: boolean;
  onToggleAmbientModal?: () => void;
  isAuditionModalOpen?: boolean;
  onToggleAuditionModal?: () => void;
  isMidiModalOpen?: boolean;
  onToggleMidiModal?: () => void;
  isRequestModalOpen?: boolean;
  onToggleRequestModal?: () => void;
  isWishlistModalOpen?: boolean;
  onToggleWishlistModal?: () => void;
  isMonthlyModalOpen?: boolean;
  onToggleMonthlyModal?: () => void;
  // Metadata for badges
  activeVenueName?: string;
  subscriptionTierName?: string;
  promotionsCount?: number;
  currentUsername?: string;
  // Screen Decks Navigation (replaces unreadable top scrolling menu)
  activeDeckTab?: string;
  onSelectDeckTab?: (tab: string) => void;
}

export const HostSidebarMenu: React.FC<HostSidebarMenuProps> = ({
  onHideMenu,
  activePreset,
  onSelectPreset,
  isVenueModalOpen,
  onToggleVenueModal,
  isAiExpertModalOpen,
  onToggleAiExpertModal,
  isSubscriptionModalOpen,
  onToggleSubscriptionModal,
  isLicensingModalOpen,
  onToggleLicensingModal,
  isPromotionsModalOpen,
  onTogglePromotionsModal,
  isComplianceModalOpen,
  onToggleComplianceModal,
  isSingerModalOpen,
  onToggleSingerModal,
  isAuthModalOpen,
  onToggleAuthModal,
  isAmbientModalOpen = false,
  onToggleAmbientModal,
  isAuditionModalOpen = false,
  onToggleAuditionModal,
  isMidiModalOpen = false,
  onToggleMidiModal,
  isRequestModalOpen = false,
  onToggleRequestModal,
  isWishlistModalOpen = false,
  onToggleWishlistModal,
  isMonthlyModalOpen = false,
  onToggleMonthlyModal,
  activeVenueName,
  subscriptionTierName = 'Pro DJ',
  promotionsCount = 0,
  currentUsername,
  activeDeckTab = 'karaoke',
  onSelectDeckTab,
}) => {
  const [activeSection, setActiveSection] = useState<'all' | 'modals' | 'decks'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isPresetsExpanded, setIsPresetsExpanded] = useState(true);

  // All 14 Host Modals with their exact checkbox bindings
  const modalItems: HostSidebarModalItem[] = [
    {
      id: 'venues',
      name: 'Venue & Operations Manager',
      shortName: 'Venue Manager',
      emoji: '🏢',
      category: 'system',
      description: 'Switch venues, customize digital QR menus, limits & venue sound profiles',
      badge: activeVenueName ? `📍 ${activeVenueName}` : 'Operations',
      isOpen: isVenueModalOpen,
      onToggle: onToggleVenueModal,
    },
    {
      id: 'ai_expert',
      name: 'AI System Expert & Stage Copilot',
      shortName: 'AI Expert Copilot',
      emoji: '🤖',
      category: 'system',
      description: 'Real-time stage hype announcements, sound optimization & crowd banter',
      badge: 'Gemini 2.5',
      isOpen: isAiExpertModalOpen,
      onToggle: onToggleAiExpertModal,
    },
    {
      id: 'subscription',
      name: 'Host Subscriptions & Retention',
      shortName: 'Subscriptions & Pass',
      emoji: '💳',
      category: 'system',
      description: 'Billing, 3-month win-back offers, referral free months & license tiers',
      badge: subscriptionTierName,
      isOpen: isSubscriptionModalOpen,
      onToggle: onToggleSubscriptionModal,
    },
    {
      id: 'licensing',
      name: 'Public Performance Licensing Guide',
      shortName: 'Music Licensing',
      emoji: '📜',
      category: 'system',
      description: 'ASCAP, BMI, SESAC, GMR clearance guidelines & legal compliance',
      badge: 'Legal',
      isOpen: isLicensingModalOpen,
      onToggle: onToggleLicensingModal,
    },
    {
      id: 'promotions',
      name: 'Venue Promotions & Happy Hour Specials',
      shortName: 'Promotions & Deals',
      emoji: '🎁',
      category: 'system',
      description: 'Set up drink discounts, food specials & QR redemption audit receipt log',
      badge: promotionsCount > 0 ? `${promotionsCount} Deals` : undefined,
      isOpen: isPromotionsModalOpen,
      onToggle: onTogglePromotionsModal,
    },
    {
      id: 'compliance',
      name: 'Legal Terms & Audio Disclaimers',
      shortName: 'Compliance Center',
      emoji: '⚖️',
      category: 'system',
      description: 'Commercial performance terms, privacy shields & streaming disclaimers',
      isOpen: isComplianceModalOpen,
      onToggle: onToggleComplianceModal,
    },
    {
      id: 'singer_profile',
      name: 'Singer Profiles & Badges Hub',
      shortName: 'Singer Profiles',
      emoji: '👤',
      category: 'games',
      description: 'Performer profile viewer, song history, badges & crowd applause count',
      isOpen: isSingerModalOpen,
      onToggle: onToggleSingerModal,
    },
    {
      id: 'auth',
      name: 'Host Account & Access Security',
      shortName: 'Host Account',
      emoji: '🔐',
      category: 'system',
      description: 'Login credentials, host role management & secure session tokens',
      badge: currentUsername ? `@${currentUsername}` : 'Host Auth',
      isOpen: isAuthModalOpen,
      onToggle: onToggleAuthModal,
    },
    ...(onToggleAmbientModal
      ? [
          {
            id: 'ambient_filler',
            name: 'Ambient Filler & Library Separation',
            shortName: 'Ambient Filler Music',
            emoji: '📻',
            category: 'audio' as const,
            description: 'Autoplay background music between singers, folder separation & auto-cue',
            badge: 'Anti-Dead-Air',
            isOpen: isAmbientModalOpen,
            onToggle: onToggleAmbientModal,
          },
        ]
      : []),
    ...(onToggleAuditionModal
      ? [
          {
            id: 'audition_transition',
            name: 'Transition Audition & Loudness Normalizer',
            shortName: 'Transition Audition',
            emoji: '🎚️',
            category: 'audio' as const,
            description: 'Preview crossfades, test voice ducking & calibrate -14 LUFS auto-gain',
            badge: '-14 LUFS',
            isOpen: isAuditionModalOpen,
            onToggle: onToggleAuditionModal,
          },
        ]
      : []),
    ...(onToggleMidiModal
      ? [
          {
            id: 'midi_gear',
            name: 'MIDI Hardware & Macro Pad Mapping',
            shortName: 'MIDI Hardware & Gear',
            emoji: '🎛️',
            category: 'audio' as const,
            description: 'Map physical hardware MIDI controllers, jog wheels & hotkey buttons',
            badge: 'Hardware',
            isOpen: isMidiModalOpen,
            onToggle: onToggleMidiModal,
          },
        ]
      : []),
    ...(onToggleRequestModal
      ? [
          {
            id: 'request_song',
            name: 'Manual Song Request & Queue Insert',
            shortName: 'Request Song Modal',
            emoji: '➕',
            category: 'games' as const,
            description: 'Insert singer manually into queue with custom pitch key and tempo',
            isOpen: isRequestModalOpen,
            onToggle: onToggleRequestModal,
          },
        ]
      : []),
    ...(onToggleWishlistModal
      ? [
          {
            id: 'wishlist',
            name: 'Song Wishlist & 3-Month AI Agent',
            shortName: 'Wishlist Modal',
            emoji: '💡',
            category: 'games' as const,
            description: 'Review audience song backlog with automated library scraper',
            isOpen: isWishlistModalOpen,
            onToggle: onToggleWishlistModal,
          },
        ]
      : []),
    ...(onToggleMonthlyModal
      ? [
          {
            id: 'monthly_prizes',
            name: 'Monthly Championship Prize Ladder',
            shortName: 'Monthly Season Prizes',
            emoji: '👑',
            category: 'games' as const,
            description: 'Configure season prizes, top singer trophies & cash rewards',
            isOpen: isMonthlyModalOpen,
            onToggle: onToggleMonthlyModal,
          },
        ]
      : []),
  ];

  // Screen Decks (replaces the top scrolling horizontal tab bar)
  const deckItems = [
    { id: 'karaoke', name: 'Song Queue & Rotation', emoji: '🎤', category: 'karaoke', desc: 'Singer queue, live lyrics & rotation' },
    { id: 'dj_mixer', name: 'DJ Dual-Deck Mixer', emoji: '🎚️', category: 'dj', desc: 'Volume faders, crossfader, stem mutes & EQ' },
    { id: 'media', name: 'Media Vault (Local & Cloud Library)', emoji: '📁', category: 'karaoke', desc: 'Deep subfolder scanner for MP3/CDG/MP4' },
    { id: 'trivia', name: 'Crowd Trivia Board', emoji: '🎯', category: 'gameshow', desc: 'Live trivia rounds with real-time scoring' },
    { id: 'wheel', name: 'Fortune Prize Wheel', emoji: '🎡', category: 'gameshow', desc: 'Tiered venue prize ladder spins' },
    { id: 'balloons', name: '12 Virtual Balloons Game', emoji: '🎈', category: 'gameshow', desc: 'Barter elimination game for prizes' },
    { id: 'speed_trap', name: 'Speed Trap Timed Trivia', emoji: '⚡', category: 'gameshow', desc: '10s rapid song name showdown' },
    { id: 'music_bingo', name: 'Singer Bingo Jackpot Engine', emoji: '🎵', category: 'gameshow', desc: 'Instant card daubing & verify claims' },
    { id: 'streaming', name: 'Streaming Playlist Hub', emoji: '📻', category: 'karaoke', desc: 'YouTube®, Spotify® & KaraFun® playlists' },
    { id: 'custom_fx', name: 'Soundboard Pads & Drops', emoji: '🥁', category: 'dj', desc: '8 audio pads & MP4 video popups' },
    { id: 'webcam', name: 'Host Cam & OBS Monitor', emoji: '📹', category: 'dj', desc: 'OBS® virtual camera & live stage PiP' },
    { id: 'polls', name: 'Audience Polls Controller', emoji: '📊', category: 'gameshow', desc: 'Real-time voting & live chart graphs' },
    { id: 'wishlist', name: 'Song Wishlist Hub', emoji: '💡', category: 'karaoke', desc: 'Audience requests & acquisition tracker' },
    { id: 'migration', name: 'Singer CSV Migration', emoji: '🔄', category: 'karaoke', desc: 'Import from CompuHost®, Karma®, KaraFun®' },
    { id: 'players', name: 'Audience & Singer Roster', emoji: '👥', category: 'system', desc: 'Connected guests & leaderboard' },
  ];

  const filteredModals = modalItems.filter((item) => {
    if (activeSection === 'decks') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredDecks = deckItems.filter((deck) => {
    if (activeSection === 'modals') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        deck.name.toLowerCase().includes(q) ||
        deck.desc.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visibleModalsCount = modalItems.filter((m) => m.isOpen).length;

  const currentPreset =
    activePreset !== 'custom'
      ? PRESET_RACKS[activePreset]
      : {
          name: 'Custom Setup',
          shortName: 'Custom',
          emoji: '⚙️',
          description: 'Custom configuration of host decks and modals',
        };

  return (
    <div className="flex flex-col h-full bg-neutral-900 text-white select-none w-full">
      {/* 1. MASTER MENU BRAND HEADER */}
      <div className="p-4 border-b border-neutral-800 bg-neutral-950/90 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-wider text-white font-display uppercase">
                MASTER HOST MENU
              </h2>
              <p className="text-[11px] text-neutral-400 font-medium">
                Presets, Modals &amp; Screen Decks
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-800/80 px-2 py-0.5 rounded-full font-bold">
              {visibleModalsCount} Open
            </span>
            {onHideMenu && (
              <button
                type="button"
                onClick={onHideMenu}
                className="px-2 py-1 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer flex items-center gap-1 text-[11px] font-bold border border-neutral-700"
                title="Hide Sidebar Menu (Reclaim Full Screen)"
              >
                <PanelLeftClose className="w-3.5 h-3.5 text-cyan-400" />
                <span>Hide</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SCROLLABLE MENU BODY */}
      <div className="flex-1 overflow-y-auto divide-y divide-neutral-800/80 p-3 space-y-4">
        {/* 2. PRESETS AT THE VERY TOP OF THE MENU */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsPresetsExpanded((prev) => !prev)}
              className="flex items-center gap-1.5 text-left text-xs font-black uppercase tracking-wider text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>1. Workflow Presets</span>
              {isPresetsExpanded ? (
                <ChevronUp className="w-4 h-4 text-neutral-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-neutral-400" />
              )}
            </button>

            <span className="text-[10px] font-mono uppercase bg-neutral-950 px-2 py-0.5 rounded text-neutral-300 border border-neutral-800 font-bold">
              {activePreset === 'custom' ? 'Custom Mode' : 'Preset Active'}
            </span>
          </div>

          {/* Active Preset Banner */}
          <div className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 shadow-inner">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-2xl shrink-0">{currentPreset.emoji}</span>
              <div className="min-w-0">
                <span className="font-extrabold text-sm text-white block truncate">
                  {currentPreset.name}
                </span>
                <span className="text-[11px] text-neutral-400 block truncate">
                  {currentPreset.description}
                </span>
              </div>
            </div>
          </div>

          {/* Preset Buttons Grid */}
          {isPresetsExpanded && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { id: 'karaoke', label: 'Karaoke Only', emoji: '🎤', desc: 'Queue & Vault' },
                { id: 'karaoke_gameshow', label: 'Karaoke+Games', emoji: '🎤🏆', desc: 'Queue + Trivia' },
                { id: 'dj', label: 'DJ Only', emoji: '🎧', desc: 'Faders & FX' },
                { id: 'dj_gameshow', label: 'DJ + Games', emoji: '🎧🏆', desc: 'Mixer + Speed Trap' },
                { id: 'gameshow', label: 'Game Show', emoji: '🏆', desc: 'Bingo Jackpot & 12 Balloons' },
                { id: 'custom', label: 'Custom Setup', emoji: '⚙️', desc: 'Manual Toggles' },
              ].map((p) => {
                const isSelected = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPreset(p.id as RackPresetId)}
                    className={`p-2.5 rounded-2xl text-left border transition cursor-pointer flex flex-col gap-1 ${
                      isSelected
                        ? 'bg-gradient-to-r from-fuchsia-950/80 to-pink-950/80 border-fuchsia-500 text-white shadow-md ring-1 ring-fuchsia-500/50'
                        : 'bg-neutral-950/70 border-neutral-800 text-neutral-300 hover:bg-neutral-850 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs flex items-center gap-1.5">
                        <span className="text-sm">{p.emoji}</span> {p.label}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-fuchsia-400" />}
                    </div>
                    <span className="text-[10px] text-neutral-400 truncate">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. SECTION FILTER & SEARCH */}
        <div className="space-y-2 pt-3">
          <div className="flex items-center justify-between gap-1 bg-neutral-950 p-1 rounded-2xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setActiveSection('all')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-center ${
                activeSection === 'all'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              All Items
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('modals')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-center ${
                activeSection === 'modals'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Modals ({modalItems.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('decks')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-center ${
                activeSection === 'decks'
                  ? 'bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Screen Decks ({deckItems.length})
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search functions &amp; modals..."
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-9 pr-8 py-2 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-500 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 4. MODALS CHECKLIST (WITH CHECKBOXES TO TOGGLE VISIBILITY) */}
        {filteredModals.length > 0 && (
          <div className="space-y-2 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <span>🪟</span> 2. Host Modals Checklist
              </span>
              <span className="text-[10px] text-neutral-500">Check to show/hide</span>
            </div>

            <div className="space-y-1.5">
              {filteredModals.map((modal) => (
                <div
                  key={modal.id}
                  className={`p-3 rounded-2xl border transition flex items-center gap-3 ${
                    modal.isOpen
                      ? 'bg-neutral-800 border-cyan-500 text-white shadow-lg shadow-cyan-950/40 ring-1 ring-cyan-500/50'
                      : 'bg-neutral-950 border-neutral-800/80 text-neutral-300 hover:bg-neutral-850 hover:border-neutral-700'
                  }`}
                >
                  {/* REAL CHECKBOX */}
                  <label className="cursor-pointer shrink-0 flex items-center">
                    <input
                      type="checkbox"
                      checked={modal.isOpen}
                      onChange={modal.onToggle}
                      className="sr-only"
                    />
                    <div
                      className={`w-6 h-6 rounded-xl border flex items-center justify-center transition ${
                        modal.isOpen
                          ? 'bg-gradient-to-tr from-cyan-500 to-indigo-600 border-cyan-400 text-white shadow-md'
                          : 'bg-neutral-900 border-neutral-700 text-transparent hover:border-neutral-500'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  </label>

                  {/* TITLE & DESCRIPTION */}
                  <div
                    className="flex-1 min-w-0 cursor-pointer"
                    onClick={modal.onToggle}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-extrabold text-xs flex items-center gap-1.5 truncate">
                        <span className="text-base">{modal.emoji}</span>
                        <span>{modal.shortName}</span>
                      </span>
                      <span
                        className={`text-[9px] font-mono px-2 py-0.5 rounded-full font-bold uppercase shrink-0 transition ${
                          modal.isOpen
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-600'
                            : 'bg-neutral-900 text-neutral-500 border border-neutral-800'
                        }`}
                      >
                        {modal.isOpen ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 line-clamp-1 mt-0.5">
                      {modal.description}
                    </p>
                  </div>

                  {/* OPEN/HIDE BUTTON */}
                  <button
                    type="button"
                    onClick={modal.onToggle}
                    className={`shrink-0 px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold transition cursor-pointer ${
                      modal.isOpen
                        ? 'bg-red-950/80 hover:bg-red-900 text-red-200 border border-red-800'
                        : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                    }`}
                  >
                    {modal.isOpen ? 'Hide' : 'Open'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. SCREEN DECKS VERTICAL LIST (REPLACES THE UNREADABLE TOP SCROLLING MENU) */}
        {filteredDecks.length > 0 && onSelectDeckTab && (
          <div className="space-y-2 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-pink-400 flex items-center gap-1.5">
                <span>🎛️</span> 3. Screen Decks (Click to Focus)
              </span>
              <span className="text-[10px] text-neutral-500">Zero top clutter</span>
            </div>

            <div className="space-y-1.5">
              {filteredDecks.map((deck) => {
                const isActive = activeDeckTab === deck.id;
                return (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => onSelectDeckTab(deck.id)}
                    className={`w-full p-2.5 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                      isActive
                        ? 'bg-gradient-to-r from-fuchsia-950 via-purple-950 to-neutral-900 border-fuchsia-500 text-white shadow-lg ring-1 ring-fuchsia-400/50'
                        : 'bg-neutral-950/70 border-neutral-800 text-neutral-300 hover:bg-neutral-850 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xl shrink-0">{deck.emoji}</span>
                      <div className="min-w-0">
                        <span className="font-extrabold text-xs block truncate text-white">
                          {deck.name}
                        </span>
                        <span className="text-[10px] text-neutral-400 block truncate">
                          {deck.desc}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`text-[9px] font-mono px-2 py-0.5 rounded-full font-bold uppercase shrink-0 ${
                        isActive
                          ? 'bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-600'
                          : 'bg-neutral-900 text-neutral-500 border border-neutral-800'
                      }`}
                    >
                      {isActive ? 'Active Deck' : 'View'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* FOOTER BATCH ACTIONS */}
      <div className="p-3 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between text-xs text-neutral-400 shrink-0">
        <span className="font-mono text-[10px]">Left Menu v4.0</span>
        <button
          type="button"
          onClick={() => {
            if (isVenueModalOpen) onToggleVenueModal();
            if (isAiExpertModalOpen) onToggleAiExpertModal();
            if (isSubscriptionModalOpen) onToggleSubscriptionModal();
            if (isLicensingModalOpen) onToggleLicensingModal();
            if (isPromotionsModalOpen) onTogglePromotionsModal();
            if (isComplianceModalOpen) onToggleComplianceModal();
            if (isSingerModalOpen) onToggleSingerModal();
            if (isAuthModalOpen) onToggleAuthModal();
            if (isAmbientModalOpen && onToggleAmbientModal) onToggleAmbientModal();
            if (isAuditionModalOpen && onToggleAuditionModal) onToggleAuditionModal();
            if (isMidiModalOpen && onToggleMidiModal) onToggleMidiModal();
            if (isRequestModalOpen && onToggleRequestModal) onToggleRequestModal();
            if (isWishlistModalOpen && onToggleWishlistModal) onToggleWishlistModal();
            if (isMonthlyModalOpen && onToggleMonthlyModal) onToggleMonthlyModal();
          }}
          className="text-neutral-400 hover:text-amber-400 font-bold transition cursor-pointer text-[11px]"
        >
          Hide All Modals
        </button>
      </div>
    </div>
  );
};
