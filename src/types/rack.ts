export type RackPresetId =
  | 'karaoke'
  | 'karaoke_gameshow'
  | 'dj'
  | 'dj_gameshow'
  | 'gameshow'
  | 'custom';

export type RackModuleId =
  | 'overview'
  | 'karaoke'
  | 'media'
  | 'streaming'
  | 'dj_mixer'
  | 'custom_fx'
  | 'speed_trap'
  | 'balloons'
  | 'trivia'
  | 'music_bingo'
  | 'wheel'
  | 'competition'
  | 'monthly_prizes'
  | 'webcam'
  | 'polls'
  | 'wishlist'
  | 'migration'
  | 'stream_deck'
  | 'ambient_filler'
  | 'players';

export interface RackModuleDefinition {
  id: RackModuleId;
  name: string;
  shortName: string;
  iconName: string; // Lucide or emoji icon reference
  emoji: string;
  category: 'karaoke' | 'dj' | 'gameshow' | 'system';
  badge?: string;
  description: string;
}

export const RACK_MODULES: RackModuleDefinition[] = [
  // 1. Karaoke & Performance
  {
    id: 'karaoke',
    name: 'Song Queue & Live Performer',
    shortName: 'Song Queue',
    iconName: 'Mic2',
    emoji: '🎤',
    category: 'karaoke',
    badge: 'Core',
    description: 'Live singer rotation, check-in countdown, auto-fill & vote prioritization',
  },
  {
    id: 'media',
    name: 'Media Vault & Track Database',
    shortName: 'Media Vault',
    iconName: 'FolderTree',
    emoji: '📁',
    category: 'karaoke',
    badge: 'ZIP/CDG',
    description: 'Deep subfolder scanner for .zip, .cdg, .mp3, .mp4 and non-destructive library',
  },
  {
    id: 'streaming',
    name: 'Streaming Playlist Hub',
    shortName: 'Streaming',
    iconName: 'Radio',
    emoji: '📻',
    category: 'karaoke',
    badge: 'Online',
    description: 'Stream directly from YouTube IFrame, Spotify B2B Soundtrack & KaraFun stations',
  },
  {
    id: 'wishlist',
    name: 'Song Wishlist & 3-Month AI Agent',
    shortName: 'Wishlist',
    iconName: 'Sparkles',
    emoji: '💡',
    category: 'karaoke',
    description: 'Audience song requests with recurring 2-week automated availability scanner',
  },
  {
    id: 'migration',
    name: 'Singer Migration & CSV Vault',
    shortName: 'Migration',
    iconName: 'FileSpreadsheet',
    emoji: '🔄',
    category: 'karaoke',
    description: 'Import singer profiles and histories from Compuhost, Karma, Karafun, or CSV',
  },

  // 2. DJ & Sound Production
  {
    id: 'dj_mixer',
    name: 'DJ Dual-Deck Mixer & Faders',
    shortName: 'DJ Mixer',
    iconName: 'Sliders',
    emoji: '🎚️',
    category: 'dj',
    badge: 'Pro Audio',
    description: 'Dual-deck volume faders, crossfader, stem mutes, EQ 3-band & live mic talkover ducking',
  },
  {
    id: 'ambient_filler',
    name: 'Ambient Filler & Library Separation',
    shortName: 'Ambient & Lib',
    iconName: 'Radio',
    emoji: '📻',
    category: 'dj',
    badge: 'Anti-Dead-Air',
    description: 'Configure ambient playlists, separate Karaoke vs MP3 master folders, and singer outro auto-cue transitions',
  },
  {
    id: 'custom_fx',
    name: 'Soundboard Pads & Video Drops',
    shortName: 'Soundboard',
    iconName: 'Drum',
    emoji: '🥁',
    category: 'dj',
    badge: 'SFX & Drops',
    description: '8 hardware audio pads, Lyria AI sound effects generator, and MP4 video popups',
  },
  {
    id: 'webcam',
    name: 'Host Cam & OBS Broadcast Monitor',
    shortName: 'Host Cam',
    iconName: 'Camera',
    emoji: '📷',
    category: 'dj',
    badge: 'OBS / Web',
    description: 'Webcam input, OBS Virtual Cam, PiP positioning and Big Screen stage broadcast',
  },

  // 3. Game Show & Entertainment
  {
    id: 'speed_trap',
    name: 'Speed Trap Timed Song Trivia',
    shortName: 'Speed Trap',
    iconName: 'Zap',
    emoji: '⚡',
    category: 'gameshow',
    badge: '10s Decay',
    description: 'High-octane Name That Song with 5,000 pt decay, 4-person teams, and final rounds',
  },
  {
    id: 'balloons',
    name: '12 Virtual Balloons Game Deck',
    shortName: '12 Balloons',
    iconName: 'Sparkles',
    emoji: '🎈',
    category: 'gameshow',
    badge: 'Barter Game',
    description: 'Interactive prize elimination with point barters, keep/trade mechanics and host secrets',
  },
  {
    id: 'trivia',
    name: 'Crowd Trivia Battle Board',
    shortName: 'Crowd Trivia',
    iconName: 'HelpCircle',
    emoji: '❓',
    category: 'gameshow',
    badge: '15s Timer',
    description: 'Full-room interactive trivia across eras, 80s rock, Netflix series and real-time distribution',
  },
  {
    id: 'music_bingo',
    name: 'Singer Bingo Jackpot Host & Cards Engine',
    shortName: 'Singer Bingo Jackpot',
    iconName: 'Music',
    emoji: '🎶',
    category: 'gameshow',
    badge: '5x5 Grid',
    description: 'Automated 75-ball style song caller, randomized player cards & QR audit verification',
  },
  {
    id: 'wheel',
    name: 'Singer Fortune Wheel Game',
    shortName: 'Fortune Wheel',
    iconName: 'Disc',
    emoji: '🎡',
    category: 'gameshow',
    badge: '5 Tiers',
    description: 'Prize wheel with bronze to platinum tiers, animated physics, and grand finale host spin',
  },
  {
    id: 'competition',
    name: 'Vocal Contest & Judge Scoring',
    shortName: 'Vocal Contest',
    iconName: 'Trophy',
    emoji: '🏆',
    category: 'gameshow',
    badge: '5 Judges',
    description: 'Multi-round singing tournament with 60% judge + 40% crowd scoring and bracket advance',
  },
  {
    id: 'monthly_prizes',
    name: 'Monthly Championship & Rewards',
    shortName: 'Monthly Season',
    iconName: 'Crown',
    emoji: '👑',
    category: 'gameshow',
    description: 'Season leaderboard standings, Top 3 prizes, and month-end championship archive',
  },
  {
    id: 'polls',
    name: 'Real-Time Audience Polls',
    shortName: 'Live Polls',
    iconName: 'BarChart3',
    emoji: '📊',
    category: 'gameshow',
    description: 'Launch instant crowd polls for vibe checks, next song picks, or venue decisions',
  },
  {
    id: 'stream_deck',
    name: 'Multimedia Macro Pad (15-Key)',
    shortName: 'Macro Pad',
    iconName: 'Tv',
    emoji: '📺',
    category: 'dj',
    badge: '15-Key',
    description: 'Tactile broadcast macro pad with show cues, visual overlays, and Web MIDI hotkeys',
  },
  {
    id: 'players',
    name: 'Player Scores & Attendee Roster',
    shortName: 'Player Roster',
    iconName: 'Users',
    emoji: '👥',
    category: 'system',
    description: 'Live leaderboard, singer streak counts, and audience attendee rosters',
  },
];

// Master Modals Definition (All popups & modal utilities)
export type HostModalId =
  | 'ambient_filler'
  | 'audition_transition'
  | 'midi_gear'
  | 'keyboard_shortcuts'
  | 'request_song'
  | 'wishlist'
  | 'venues'
  | 'ai_expert'
  | 'subscription'
  | 'monthly_prizes'
  | 'promotions'
  | 'licensing';

export interface HostModalDefinition {
  id: HostModalId;
  name: string;
  shortName: string;
  emoji: string;
  category: 'dj' | 'karaoke' | 'gameshow' | 'system';
  badge?: string;
  description: string;
}

export const HOST_MODALS: HostModalDefinition[] = [
  {
    id: 'ambient_filler',
    name: 'Ambient Filler & Library Separation',
    shortName: 'Ambient & Libs',
    emoji: '📻',
    category: 'dj',
    badge: 'Anti-Dead-Air',
    description: 'Configure ambient playlists, separate 257k master folders, and singer outro auto-cue transitions',
  },
  {
    id: 'audition_transition',
    name: 'Transition Audition & Normalizer',
    shortName: 'Audition Crossfade',
    emoji: '🎧',
    category: 'dj',
    badge: 'Private Preview',
    description: 'Audition equal-power crossfades, applause stingers, and TTS singer announcements privately',
  },
  {
    id: 'midi_gear',
    name: 'Hardware MIDI Gear Controller',
    shortName: 'MIDI Gear',
    emoji: '🎛️',
    category: 'dj',
    badge: 'Hardware',
    description: 'Connect Pioneer DDJ-FLX4, DDJ-400, Numark, Hercules faders, knobs, and pads',
  },
  {
    id: 'keyboard_shortcuts',
    name: 'Global Keyboard Shortcuts Manager',
    shortName: 'Keyboard Hotkeys',
    emoji: '⌨️',
    category: 'dj',
    badge: 'Pro DJ',
    description: 'Trigger playback, sound FX drops, mic talkover & singer queue with custom hotkeys',
  },
  {
    id: 'request_song',
    name: 'Add Song Request to Queue',
    shortName: 'Add Request',
    emoji: '➕',
    category: 'karaoke',
    badge: 'Fast Add',
    description: 'Host manual search and entry for walk-up performers and VIP singers',
  },
  {
    id: 'wishlist',
    name: 'Song Wishlist & AI Acquisition',
    shortName: 'Song Wishlist',
    emoji: '💡',
    category: 'karaoke',
    description: 'Review audience song requests with 2-week recurring automated library scraper',
  },
  {
    id: 'venues',
    name: 'Venue & Event Operations Manager',
    shortName: 'Venues',
    emoji: '📍',
    category: 'system',
    badge: 'Multi-Venue',
    description: 'Switch venues, adjust venue branding, table ordering, audio presets and song limits',
  },
  {
    id: 'ai_expert',
    name: 'AI System & Host Assistant',
    shortName: 'AI Expert',
    emoji: '🤖',
    category: 'system',
    description: 'Real-time assistant for sound optimization, witty stage banter, and crowd energizers',
  },
  {
    id: 'subscription',
    name: 'Host Pass & Stripe Subscriptions',
    shortName: 'Host Pass',
    emoji: '💳',
    category: 'system',
    badge: 'Pro Tier',
    description: 'Subscription status, 3-month win-back trials, referral rewards, and license tiers',
  },
  {
    id: 'monthly_prizes',
    name: 'Monthly Championship Prize Ladder',
    shortName: 'Monthly Season',
    emoji: '👑',
    category: 'gameshow',
    badge: 'Season Prizes',
    description: 'Manage monthly standings, Top 3 prizes, cash bonuses, and season champion archives',
  },
  {
    id: 'promotions',
    name: 'Venue Promotions & Happy Hour Deals',
    shortName: 'Promotions',
    emoji: '🏷️',
    category: 'system',
    description: 'Set up drink discounts, food specials, and QR prize redemption audit verification',
  },
  {
    id: 'licensing',
    name: 'ASCAP / BMI / SESAC Licensing Guide',
    shortName: 'Licensing Guide',
    emoji: '⚖️',
    category: 'system',
    description: 'Performance rights compliance guidelines for commercial venues, bars, and mobile DJs',
  },
];

// Preorganized Rack Presets
export const PRESET_RACKS: Record<
  Exclude<RackPresetId, 'custom'>,
  {
    name: string;
    shortName: string;
    emoji: string;
    description: string;
    moduleIds: RackModuleId[];
    modalIds: HostModalId[];
  }
> = {
  karaoke: {
    name: 'Karaoke Only',
    shortName: 'Karaoke Only',
    emoji: '🎤',
    description: 'Tailored for pure karaoke rotation: song queue, singer profiles, media vault, streaming & wishlist',
    moduleIds: ['karaoke', 'media', 'streaming', 'wishlist', 'migration'],
    modalIds: ['request_song', 'ambient_filler', 'wishlist', 'venues'],
  },
  karaoke_gameshow: {
    name: 'Karaoke + Game Show',
    shortName: 'Karaoke + Games',
    emoji: '🎤🏆',
    description: 'The ultimate party combo: live singer rotation mixed with trivia battles, Fortune Wheel & vocal tournaments',
    moduleIds: ['karaoke', 'media', 'streaming', 'wheel', 'trivia', 'competition', 'balloons', 'speed_trap'],
    modalIds: ['request_song', 'monthly_prizes', 'ambient_filler', 'venues'],
  },
  dj: {
    name: 'DJ Only (Sound Producer)',
    shortName: 'DJ Only',
    emoji: '🎧',
    description: 'Tailored for live DJs: dual-deck audio mixer, 15-key macro pad, webcam monitor & queue',
    moduleIds: ['dj_mixer', 'stream_deck', 'webcam', 'karaoke'],
    modalIds: ['ambient_filler', 'audition_transition', 'midi_gear', 'venues'],
  },
  dj_gameshow: {
    name: 'DJ + Game Show',
    shortName: 'DJ + Games',
    emoji: '🎧🏆',
    description: 'High-energy DJ performance plus interactive crowd game shows (Speed Trap, 12 Balloons, Singer Bingo Jackpot & Trivia)',
    moduleIds: ['dj_mixer', 'stream_deck', 'speed_trap', 'balloons', 'trivia', 'music_bingo', 'wheel', 'polls'],
    modalIds: ['midi_gear', 'ambient_filler', 'monthly_prizes', 'venues'],
  },
  gameshow: {
    name: 'Game Show Only',
    shortName: 'Game Show',
    emoji: '🏆',
    description: 'Pure crowd competition night: Speed Trap timed song trivia, 12 Virtual Balloons, Singer Bingo Jackpot, Trivia & Polls',
    moduleIds: ['speed_trap', 'balloons', 'trivia', 'music_bingo', 'wheel', 'competition', 'polls', 'monthly_prizes'],
    modalIds: ['monthly_prizes', 'promotions', 'venues'],
  },
};
