import React, { useState, useEffect, useRef } from 'react';
import {
  RoomState,
  User,
  SongRequest,
  SongStatus,
  TriviaTopic,
  EraTarget,
  HostAnnouncement,
  CustomFX,
  SoundPadAssignment,
  VirtualHostConfig,
  WheelPrizeTier,
  CompetitionStatus,
  CompetitionPrize,
  MonthlyPrize,
  HostSubscriptionStatus,
  BalloonPrize,
  SpeedTrapQuestionType,
  SpeedTrapSong,
  SingerProfile,
  MidiControlAction,
  HostWebcamConfig,
  LibrarySeparationSettings,
  SingerFinishTransitionRules,
  VdjStageState,
  MediaTrack,
} from '../types';
import { DjMusicTrack, INITIAL_DJ_MUSIC_TRACKS } from '../data/djMusicLibrary';
import { AmbientFillerConfigModal } from './AmbientFillerConfigModal';
import { TransitionAuditionModal } from './TransitionAuditionModal';
import { DEFAULT_LIBRARY_SEPARATION_SETTINGS } from '../data/librarySeparationConfig';
import { QuickLaunchToolbar } from './QuickLaunchToolbar';
import { BalloonGameHost } from './BalloonGameHost';
import { SpeedTrapHost } from './SpeedTrapHost';
import { SongQueueList } from './SongQueueList';
import { TriviaBoard } from './TriviaBoard';
import { SoundboardDrawer } from './SoundboardDrawer';
import { VirtualHostController } from './VirtualHostController';
import { WheelHostManager } from './WheelHostManager';
import { Leaderboard } from './Leaderboard';
import { RequestSongModal } from './RequestSongModal';
import { MediaDatabaseManager } from './MediaDatabaseManager';
import { PendingLibraryTrackLoad } from './HostTrackLoadModal';
import { HostMessagingBar } from './HostMessagingBar';
import { CustomFxManager } from './CustomFxManager';
import { HostPollController } from './HostPollController';
import { SongWishlistManager } from './SongWishlistManager';
import { SongWishlistModal } from './SongWishlistModal';
import { DjMixer } from './DjMixer';
import { KaraokeCompetitionHost } from './KaraokeCompetitionHost';
import { MonthlyPrizeModal } from './MonthlyPrizeModal';
import { StreamingPlaylistHub } from './StreamingPlaylistHub';
import { useStreamingPlayback } from '../hooks/useStreamingPlayback';
import { MasterPlaybackDeck, MasterPlaybackDeckHandle } from './MasterPlaybackDeck';
import { MusicBingoHost } from './MusicBingoHost';
import { SingerBingoJackpotHost } from './SingerBingoJackpotHost';
import { CrowdPilotKaraokeScreen } from './CrowdPilotKaraokeScreen';
import { GamesHub } from './GamesHub';
import { DjProductionHub } from './DjProductionHub';
import { SingerMigrationHub } from './SingerMigrationHub';
import { StreamDeckPowerhouse } from './StreamDeckPowerhouse';
import { MidiControllerModal } from './MidiControllerModal';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { KeyboardShortcutListener } from './KeyboardShortcutListener';
import { HostWebcamMonitor } from './HostWebcamMonitor';
import { RackSideMenu } from './RackSideMenu';
import { RackColumnMenu } from './RackColumnMenu';
import { ModalNavItem } from './DraggableModalWrapper';

const HOST_MODALS_NAV: ModalNavItem[] = [
  { id: 'request_song', name: 'Request Song', emoji: '🎤' },
  { id: 'wishlist', name: 'Song Wishlist', emoji: '✨' },
  { id: 'monthly_prize', name: 'Singer Bingo Jackpot', emoji: '🏆' },
  { id: 'keyboard_shortcuts', name: 'Keyboard Hotkeys', emoji: '⌨️' },
  { id: 'midi_controller', name: 'MIDI Controller', emoji: '🎛️' },
  { id: 'ambient_config', name: 'Ambient Filler', emoji: '🎷' },
  { id: 'transition_audition', name: 'Transition Audition', emoji: '🎧' },
];
import { MasterLeftColumnMenu } from './MasterLeftColumnMenu';
import {
  RackPresetId,
  RackModuleId,
  PRESET_RACKS,
  RACK_MODULES,
  HostModalId,
  HOST_MODALS,
} from '../types/rack';
import { socketClient } from '../services/socket';
import {
  Disc,
  Users,
  Layers,
  Database,
  Tv,
  Plus,
  HardDrive,
  Film,
  BarChart3,
  Sparkles,
  Sliders,
  Zap,
  Trophy,
  Crown,
  Building2,
  Bot,
  CreditCard,
  Globe,
  FolderTree,
  FolderOpen,
  UploadCloud,
  CheckCircle2,
  Loader2,
  SlidersHorizontal,
  Volume2,
  Radio,
  Youtube,
  Headphones,
  SkipBack,
  SkipForward,
  Flame,
  Pause,
  Play,
  Camera,
  Video,
  GripVertical,
  Pin,
  PinOff,
  PanelRightClose,
  Keyboard,
} from 'lucide-react';
import { soundEngine, autopilotAudioEngine } from '../utils/audio';

interface HostConsoleProps {
  roomState: RoomState;
  currentUser: User | null;
  currentSubscription?: HostSubscriptionStatus;
  onOpenVenueManager?: () => void;
  onOpenAiExpert?: () => void;
  onOpenSubscriptionModal?: () => void;
  onOpenLicensingGuide?: () => void;
  onUpdateSongStatus: (songId: string, status: SongStatus) => void;
  onLoadToDeck?: (payload: {
    songId?: string;
    song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => void;
  onReorderQueue?: (songId: string, direction: 'up' | 'down') => void;
  onRemoveSong: (songId: string) => void;
  onUpvoteSong: (songId: string) => void;
  onSubmitSong: (song: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>) => void;
  onStartTriviaQuestion: (topic?: TriviaTopic, era?: EraTarget, questionId?: string) => void;
  onRevealTriviaAnswer: () => void;
  onNextTriviaRound: () => void;
  onResetTrivia: () => void;
  onSetMode: (mode: RoomState['activeMode']) => void;
  onStartBingoRound?: (roundNumber?: number, themeId?: string) => void;
  onCallBingoSong?: (songId: string, letter?: 'B' | 'I' | 'N' | 'G' | 'O') => void;
  onVerifyBingo?: (claimId: string, approved: boolean, pointsAwarded?: number) => void;
  onAdvanceBingoRound?: (nextThemeId?: string) => void;
  onResetBingoGame?: () => void;
  onOpenPromotionsModal?: () => void;
  onStartBalloonGame?: () => void;
  onSelectBalloonContestant?: (contestantId: string, contestantName: string) => void;
  onChooseBalloon?: (balloonId: string) => void;
  onOfferBalloonBarter?: (points: number) => void;
  onAcceptBalloonBarter?: () => void;
  onKeepBalloon?: () => void;
  onTradeBalloon?: (newBalloonId: string) => void;
  onRevealFinalBalloon?: () => void;
  onUpdateBalloonPrizes?: (prizes: BalloonPrize[]) => void;
  onResetBalloonGame?: () => void;
  onStartSpeedTrapRound?: (roundNumber?: number, isFinalRound?: boolean, songId?: string) => void;
  onStartSpeedTrapQuestion?: (questionType: SpeedTrapQuestionType) => void;
  onRevealSpeedTrapAnswer?: () => void;
  onNextSpeedTrapQuestion?: () => void;
  onAdvanceSpeedTrapRound?: (nextRoundNumber?: number, isFinalRound?: boolean) => void;
  onResetSpeedTrapGame?: () => void;
  onAddSpeedTrapSong?: (song: SpeedTrapSong) => void;
  onSelectTriviaAnswer?: (optionIndex: number, timeElapsedMs: number) => void;
  hostAnswerIndex?: number;
  onSetAnnouncement: (text: string, category: HostAnnouncement['category']) => void;
  onClearAnnouncement: () => void;
  onViewSingerProfile?: (singerId: string, singerName: string) => void;
  onTriggerCustomFx: (fx: CustomFX) => void;
  onAddCustomFx: (fx: CustomFX) => void;
  onDeleteCustomFx?: (fxId: string) => void;
  onStartPoll?: (question: string, options: string[]) => void;
  onClosePoll?: () => void;
  onClearPoll?: () => void;
  onUpvoteWishlist?: (wishlistId: string) => void;
  onTriggerAiWishlistSearch?: (wishlistId: string) => void;
  onAcquireWishlistTrack?: (wishlistId: string) => void;
  onSubmitWishlist?: (item: {
    songTitle: string;
    artist: string;
    preferredFormat: 'karaoke' | 'music' | 'any';
    notes?: string;
  }) => void;
  onSetAutopilotConfig?: (config: Partial<RoomState['autopilotConfig']>) => void;
  initialTab?: string;
  onSingerConfirmReady?: (songId: string) => void;
  onResumePausedSong?: (songId: string) => void;
  onSkipCallingSinger?: (songId: string) => void;
  onSetMicTalkover?: (active: boolean) => void;
  onAssignSoundPad?: (padId: string, assignment: Partial<SoundPadAssignment>) => void;
  onResetSoundPads?: () => void;
  onUpdateVirtualHostConfig?: (config: Partial<VirtualHostConfig>) => void;
  onTriggerVirtualHostCue?: (cueType: string, customText?: string) => void;
  onStartWheelGame?: (roundNumber?: number) => void;
  onChooseWheelSpinner?: (singerId?: string) => void;
  onSpinWheel?: (initiatedBy: string) => void;
  onResetWheelGame?: (resetNightWinners?: boolean) => void;
  onUpdateWheelPrizes?: (prizeLadder: WheelPrizeTier[]) => void;
  onSetCompetitionPerformer?: (contestantId: string | null) => void;
  onUpdateCompetitionStatus?: (status: CompetitionStatus) => void;
  onAssignCompetitionJudge?: (judgeNumber: number, userId?: string, username?: string, title?: string) => void;
  onAdvanceCompetitionRound?: (roundIndex: number, advancedContestantIds: string[]) => void;
  onUpdateCompetitionPrizes?: (prizes: CompetitionPrize[]) => void;
  onUpdateCompetitionRules?: (text: string, shareWithEntrants?: boolean) => void;
  onGenerateCompetitionRules?: (style?: 'tournament' | 'lounge' | 'battle') => void;
  onAddCompetitionContestant?: (singerId: string, singerName: string, songTitle: string, artist: string, vocalGenre: string) => void;
  onUpdateMonthlyPrizes?: (prizes: MonthlyPrize[]) => void;
  onResetMonthlySeason?: () => void;
  onSaveSingerProfiles?: (updatedProfiles: Record<string, SingerProfile>) => void;
  onUpdateHostWebcamConfig?: (config: Partial<HostWebcamConfig>) => void;
  onUpdateVdjStage?: (patch: Partial<VdjStageState>) => void;
  // Controlled modal & sidebar props for App.tsx integration
  isRequestModalOpen?: boolean;
  onSetRequestModalOpen?: (open: boolean) => void;
  isWishlistModalOpen?: boolean;
  onSetWishlistModalOpen?: (open: boolean) => void;
  isMonthlyModalOpen?: boolean;
  onSetMonthlyModalOpen?: (open: boolean) => void;
  isMidiModalOpen?: boolean;
  onSetMidiModalOpen?: (open: boolean) => void;
  isKeyboardShortcutsModalOpen?: boolean;
  onSetKeyboardShortcutsModalOpen?: (open: boolean) => void;
  isAmbientModalOpen?: boolean;
  onSetAmbientModalOpen?: (open: boolean) => void;
  isAuditionModalOpen?: boolean;
  onSetAuditionModalOpen?: (open: boolean) => void;
  activeRackPreset?: RackPresetId;
  onSelectRackPreset?: (preset: RackPresetId) => void;
  hideInternalSidebar?: boolean;
  onRequestLibraryTrackLoad?: (item: PendingLibraryTrackLoad) => void;
}

export const HostConsole: React.FC<HostConsoleProps> = ({
  roomState,
  currentUser,
  currentSubscription,
  onOpenVenueManager,
  onOpenAiExpert,
  onOpenSubscriptionModal,
  onOpenLicensingGuide,
  isKeyboardShortcutsModalOpen: controlledKeyboardShortcutsModalOpen,
  onSetKeyboardShortcutsModalOpen,
  onUpdateSongStatus,
  onLoadToDeck,
  onReorderQueue,
  onRemoveSong,
  onUpvoteSong,
  onSubmitSong,
  onStartTriviaQuestion,
  onRevealTriviaAnswer,
  onNextTriviaRound,
  onResetTrivia,
  onSetMode,
  onSelectTriviaAnswer,
  hostAnswerIndex,
  onSetAnnouncement,
  onClearAnnouncement,
  onViewSingerProfile,
  onTriggerCustomFx,
  onAddCustomFx,
  onDeleteCustomFx,
  onStartPoll,
  onClosePoll,
  onClearPoll,
  onUpvoteWishlist,
  onTriggerAiWishlistSearch,
  onAcquireWishlistTrack,
  onSubmitWishlist,
  onSetAutopilotConfig,
  onSingerConfirmReady,
  onResumePausedSong,
  onSkipCallingSinger,
  onSetMicTalkover,
  onAssignSoundPad,
  onResetSoundPads,
  onUpdateVirtualHostConfig,
  onTriggerVirtualHostCue,
  onStartWheelGame,
  onChooseWheelSpinner,
  onSpinWheel,
  onResetWheelGame,
  onUpdateWheelPrizes,
  onSetCompetitionPerformer,
  onUpdateCompetitionStatus,
  onAssignCompetitionJudge,
  onAdvanceCompetitionRound,
  onUpdateCompetitionPrizes,
  onUpdateCompetitionRules,
  onGenerateCompetitionRules,
  onAddCompetitionContestant,
  onUpdateMonthlyPrizes,
  onResetMonthlySeason,
  onStartBalloonGame,
  onSelectBalloonContestant,
  onChooseBalloon,
  onOfferBalloonBarter,
  onAcceptBalloonBarter,
  onKeepBalloon,
  onTradeBalloon,
  onRevealFinalBalloon,
  onUpdateBalloonPrizes,
  onResetBalloonGame,
  onStartSpeedTrapRound,
  onStartSpeedTrapQuestion,
  onRevealSpeedTrapAnswer,
  onNextSpeedTrapQuestion,
  onAdvanceSpeedTrapRound,
  onResetSpeedTrapGame,
  onAddSpeedTrapSong,
  onStartBingoRound,
  onCallBingoSong,
  onVerifyBingo,
  onAdvanceBingoRound,
  onResetBingoGame,
  onOpenPromotionsModal,
  onSaveSingerProfiles,
  onUpdateHostWebcamConfig,
  onUpdateVdjStage,
  initialTab,
  isRequestModalOpen: controlledRequestModalOpen,
  onSetRequestModalOpen,
  isWishlistModalOpen: controlledWishlistModalOpen,
  onSetWishlistModalOpen,
  isMonthlyModalOpen: controlledMonthlyModalOpen,
  onSetMonthlyModalOpen,
  isMidiModalOpen: controlledMidiModalOpen,
  onSetMidiModalOpen,
  isAmbientModalOpen: controlledAmbientModalOpen,
  onSetAmbientModalOpen,
  isAuditionModalOpen: controlledAuditionModalOpen,
  onSetAuditionModalOpen,
  activeRackPreset: controlledActiveRackPreset,
  onSelectRackPreset: controlledOnSelectRackPreset,
  hideInternalSidebar = false,
  onRequestLibraryTrackLoad,
}) => {
  const masterDeckRef = useRef<MasterPlaybackDeckHandle | null>(null);

  const handleLoadToDeckSafe = (payload: {
    songId?: string;
    song?: Omit<SongRequest, 'id' | 'upvotes' | 'upvotedBy' | 'status' | 'requestedAt'>;
    autoplay?: boolean;
  }) => {
    if (onLoadToDeck) {
      onLoadToDeck(payload);
    } else if (payload.songId) {
      onUpdateSongStatus(payload.songId, payload.autoplay ? 'playing' : 'paused');
    } else if (payload.song) {
      onSubmitSong(payload.song);
    }
  };

  const [isRequestModalOpenInternal, setIsRequestModalOpenInternal] = useState(false);
  const isRequestModalOpen = controlledRequestModalOpen !== undefined ? controlledRequestModalOpen : isRequestModalOpenInternal;
  const setIsRequestModalOpen = (open: boolean) => {
    setIsRequestModalOpenInternal(open);
    onSetRequestModalOpen?.(open);
  };

  const [isWishlistModalOpenInternal, setIsWishlistModalOpenInternal] = useState(false);
  const isWishlistModalOpen = controlledWishlistModalOpen !== undefined ? controlledWishlistModalOpen : isWishlistModalOpenInternal;
  const setIsWishlistModalOpen = (open: boolean) => {
    setIsWishlistModalOpenInternal(open);
    onSetWishlistModalOpen?.(open);
  };

  const [isMonthlyModalOpenInternal, setIsMonthlyModalOpenInternal] = useState(false);
  const isMonthlyModalOpen = controlledMonthlyModalOpen !== undefined ? controlledMonthlyModalOpen : isMonthlyModalOpenInternal;
  const setIsMonthlyModalOpen = (open: boolean) => {
    setIsMonthlyModalOpenInternal(open);
    onSetMonthlyModalOpen?.(open);
  };

  const [isMidiModalOpenInternal, setIsMidiModalOpenInternal] = useState(false);
  const isMidiModalOpen = controlledMidiModalOpen !== undefined ? controlledMidiModalOpen : isMidiModalOpenInternal;
  const setIsMidiModalOpen = (open: boolean) => {
    setIsMidiModalOpenInternal(open);
    onSetMidiModalOpen?.(open);
  };

  const [isKeyboardShortcutsModalOpenInternal, setIsKeyboardShortcutsModalOpenInternal] = useState(false);
  const isKeyboardShortcutsModalOpen = controlledKeyboardShortcutsModalOpen !== undefined ? controlledKeyboardShortcutsModalOpen : isKeyboardShortcutsModalOpenInternal;
  const setIsKeyboardShortcutsModalOpen = (open: boolean) => {
    setIsKeyboardShortcutsModalOpenInternal(open);
    onSetKeyboardShortcutsModalOpen?.(open);
  };

  const [isMicTalkoverActive, setIsMicTalkoverActive] = useState(false);

  const [crowdEraFilter, setCrowdEraFilter] = useState<EraTarget>('all');
  const [activeHostTab, setActiveHostTab] = useState<
    'overview' | 'stream_deck' | 'webcam' | 'dj_mixer' | 'wheel' | 'balloons' | 'speed_trap' | 'music_bingo' | 'competition' | 'monthly_prizes' | 'karaoke' | 'streaming' | 'trivia' | 'polls' | 'wishlist' | 'custom_fx' | 'media' | 'players' | 'migration' | 'ambient_filler' | 'games'
  >('karaoke');
  const [isAllPagesDropdownOpen, setIsAllPagesDropdownOpen] = useState(false);

  // Persistent Bottom Media Library Dock target tab + DJ Mixer deck state
  const [libraryDockTabRequest, setLibraryDockTabRequest] = useState<{
    tab: 'tracks' | 'databases' | 'playlists' | 'streaming';
    nonce: number;
  } | null>(null);
  const [djDeckATrack, setDjDeckATrack] = useState<DjMusicTrack | null>(null);
  const [djDeckBTrack, setDjDeckBTrack] = useState<DjMusicTrack | null>(null);

  const focusLibraryDock = (tab: 'tracks' | 'databases' | 'playlists' | 'streaming') => {
    setLibraryDockTabRequest({ tab, nonce: Date.now() });
  };

  const handleLoadLibraryTrackToDjDeck = (deck: 'A' | 'B', track: MediaTrack) => {
    const dur = track.durationSec || 210;
    const mins = Math.floor(dur / 60);
    const secs = String(dur % 60).padStart(2, '0');
    const djTrack: DjMusicTrack = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      version: 'Original Mix',
      bpm: track.bpm || 120,
      key: track.key || '8A',
      durationSec: dur,
      durationStr: `${mins}:${secs}`,
      genre: track.genre || 'Club',
      folderPath: track.folderUrl || 'Media Library',
      subfolder: track.filePath || 'Media Library',
      fileName: track.filePath?.split('/').pop() || `${track.artist} - ${track.title}`,
      format: (track.format?.toUpperCase() as DjMusicTrack['format']) || 'MP3',
    };
    const applyDeck = () => {
      if (deck === 'A') setDjDeckATrack(djTrack);
      else setDjDeckBTrack(djTrack);
    };
    if (onRequestLibraryTrackLoad) {
      onRequestLibraryTrackLoad({
        trackId: track.id,
        librarySource: 'Media Library',
        defaultAction: deck === 'A' ? 'dj_deck_a' : 'dj_deck_b',
        formatLabel: track.format,
        bpm: track.bpm,
        musicalKey: track.key,
        djDeckLabel: deck === 'A' ? 'Load to Deck A' : 'Load to Deck B',
        onLoadDjDeck: applyDeck,
        song: {
          singerName: '',
          songTitle: track.title,
          artist: track.artist,
          genre: track.genre || 'Music',
          era: track.era || '2000s',
          keyShift: 0,
          notes: `Media Library (${track.format?.toUpperCase() || 'AUDIO'})`,
          source: track.source === 'youtube' || track.source === 'spotify' ? track.source : 'local',
        },
      });
    } else {
      applyDeck();
    }
  };

  // Sync activeHostTab with initialTab when parent changes it
  useEffect(() => {
    if (!initialTab) return;
    if (['media', 'library', 'vault'].includes(initialTab)) {
      focusLibraryDock('tracks');
      return;
    }
    if (initialTab === 'folders') {
      focusLibraryDock('databases');
      return;
    }
    if (initialTab === 'streaming') {
      focusLibraryDock('streaming');
      return;
    }
    if (initialTab !== activeHostTab) {
      setActiveHostTab(initialTab as any);
    }
  }, [initialTab]);

  // --- AMBIENT FILLER & 257K LIBRARY SEPARATION STATE ---
  const [isAmbientModalOpenInternal, setIsAmbientModalOpenInternal] = useState(false);
  const isAmbientModalOpen = controlledAmbientModalOpen !== undefined ? controlledAmbientModalOpen : isAmbientModalOpenInternal;
  const setIsAmbientModalOpen = (open: boolean) => {
    setIsAmbientModalOpenInternal(open);
    onSetAmbientModalOpen?.(open);
  };

  const [isAuditionModalOpenInternal, setIsAuditionModalOpenInternal] = useState(false);
  const isAuditionModalOpen = controlledAuditionModalOpen !== undefined ? controlledAuditionModalOpen : isAuditionModalOpenInternal;
  const setIsAuditionModalOpen = (open: boolean) => {
    setIsAuditionModalOpenInternal(open);
    onSetAuditionModalOpen?.(open);
  };

  const handleSwitchModal = (modalId: string) => {
    setIsRequestModalOpen(false);
    setIsWishlistModalOpen(false);
    setIsMonthlyModalOpen(false);
    setIsMidiModalOpen(false);
    setIsKeyboardShortcutsModalOpen(false);
    setIsAmbientModalOpen(false);
    setIsAuditionModalOpen(false);

    if (modalId === 'request_song') setIsRequestModalOpen(true);
    if (modalId === 'wishlist') setIsWishlistModalOpen(true);
    if (modalId === 'monthly_prize') setIsMonthlyModalOpen(true);
    if (modalId === 'midi_controller') setIsMidiModalOpen(true);
    if (modalId === 'keyboard_shortcuts') setIsKeyboardShortcutsModalOpen(true);
    if (modalId === 'ambient_config') setIsAmbientModalOpen(true);
    if (modalId === 'transition_audition') setIsAuditionModalOpen(true);
  };
  const [librarySettings, setLibrarySettings] = useState<LibrarySeparationSettings>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_library_separation');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_LIBRARY_SEPARATION_SETTINGS;
  });
  const [isFillerActive, setIsFillerActive] = useState<boolean>(false);
  const [intermissionRemaining, setIntermissionRemaining] = useState<number | null>(null);
  const [nextSingerNotice, setNextSingerNotice] = useState<{ singer: string; song: string; id: string } | null>(null);
  const intermissionTimerRef = React.useRef<any>(null);

  const handleApplyAuditionRules = (updatedRules: Partial<SingerFinishTransitionRules>) => {
    setLibrarySettings((prev) => {
      const next: LibrarySeparationSettings = {
        ...prev,
        transitionRules: {
          ...prev.transitionRules,
          ...updatedRules,
        },
        lastUpdated: Date.now(),
      };
      try {
        localStorage.setItem('crowdpilot_library_separation', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Sync ambient filler playing state with autopilot audio engine
  useEffect(() => {
    const checkPlaying = () => {
      setIsFillerActive(autopilotAudioEngine.isPlaying());
    };
    const interval = setInterval(checkPlaying, 1000);
    return () => clearInterval(interval);
  }, []);

  // Clean up intermission timer on unmount
  useEffect(() => {
    return () => {
      if (intermissionTimerRef.current) clearInterval(intermissionTimerRef.current);
    };
  }, []);

  // --- MASTER LEFT SIDE MENU & MODAL/MODULE DISPATCHER ---
  const [isRackSideMenuOpen, setIsRackSideMenuOpen] = useState(true);
  const [activeRackPreset, setActiveRackPreset] = useState<RackPresetId>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_preset');
      if (saved && ['karaoke', 'karaoke_gameshow', 'dj', 'dj_gameshow', 'gameshow', 'custom'].includes(saved)) {
        return saved as RackPresetId;
      }
    } catch {}
    return 'karaoke';
  });

  const [mountedRackModules, setMountedRackModules] = useState<RackModuleId[]>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_modules');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return PRESET_RACKS.karaoke.moduleIds;
  });

  const [activeMountedModalIds, setActiveMountedModalIds] = useState<HostModalId[]>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_mounted_modals');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as HostModalId[];
      }
    } catch {}
    return PRESET_RACKS.karaoke.modalIds || ['ambient_filler', 'audition_transition', 'request_song', 'venues'];
  });

  const [isRackDocked, setIsRackDocked] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('crowdpilot_rack_docked');
      if (saved !== null) return saved === 'true';
    } catch {}
    return true; // Default docked on left for pro workflow
  });

  useEffect(() => {
    if (controlledActiveRackPreset && controlledActiveRackPreset !== activeRackPreset) {
      handleSelectRackPreset(controlledActiveRackPreset);
    }
  }, [controlledActiveRackPreset]);

  const handleSelectRackPreset = (presetId: RackPresetId) => {
    setActiveRackPreset(presetId);
    controlledOnSelectRackPreset?.(presetId);
    try {
      localStorage.setItem('crowdpilot_rack_preset', presetId);
    } catch {}

    if (presetId !== 'custom') {
      const preset = PRESET_RACKS[presetId];
      const modules = preset.moduleIds;
      const modals = preset.modalIds;
      setMountedRackModules(modules);
      setActiveMountedModalIds(modals);
      try {
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(modules));
        localStorage.setItem('crowdpilot_mounted_modals', JSON.stringify(modals));
      } catch {}

      if (activeHostTab !== 'overview' && !modules.includes(activeHostTab as RackModuleId)) {
        setActiveHostTab(modules[0] as any);
      }
    }
  };

  const handleToggleModuleCheckbox = (moduleId: RackModuleId) => {
    setActiveRackPreset('custom');
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
    } catch {}

    setMountedRackModules((prev) => {
      let next: RackModuleId[];
      if (prev.includes(moduleId)) {
        next = prev.filter((id) => id !== moduleId);
        if (next.length === 0) next = ['karaoke']; // keep at least one
      } else {
        next = [...prev, moduleId];
      }
      try {
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(next));
      } catch {}
      if (activeHostTab !== 'overview' && !next.includes(activeHostTab as RackModuleId)) {
        setActiveHostTab(next[0] as any);
      }
      return next;
    });
  };

  const handleToggleModalCheckbox = (modalId: HostModalId) => {
    setActiveRackPreset('custom');
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
    } catch {}

    setActiveMountedModalIds((prev) => {
      const next = prev.includes(modalId)
        ? prev.filter((id) => id !== modalId)
        : [...prev, modalId];
      try {
        localStorage.setItem('crowdpilot_mounted_modals', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleOpenModalDirectly = (modalId: HostModalId) => {
    switch (modalId) {
      case 'ambient_filler':
        setIsAmbientModalOpen(true);
        break;
      case 'audition_transition':
        setIsAuditionModalOpen(true);
        break;
      case 'midi_gear':
        setIsMidiModalOpen(true);
        break;
      case 'keyboard_shortcuts':
        setIsKeyboardShortcutsModalOpen(true);
        break;
      case 'request_song':
        setIsRequestModalOpen(true);
        break;
      case 'wishlist':
        setIsWishlistModalOpen(true);
        break;
      case 'venues':
        if (onOpenVenueManager) onOpenVenueManager();
        break;
      case 'ai_expert':
        if (onOpenAiExpert) onOpenAiExpert();
        break;
      case 'subscription':
        if (onOpenSubscriptionModal) onOpenSubscriptionModal();
        break;
      case 'monthly_prizes':
        setIsMonthlyModalOpen(true);
        break;
      case 'promotions':
        if (onOpenPromotionsModal) onOpenPromotionsModal();
        break;
      case 'licensing':
        if (onOpenLicensingGuide) onOpenLicensingGuide();
        break;
    }
  };

  const handleClearToMinimal = () => {
    setActiveRackPreset('custom');
    const minimalModules: RackModuleId[] = ['karaoke'];
    const minimalModals: HostModalId[] = ['request_song'];
    setMountedRackModules(minimalModules);
    setActiveMountedModalIds(minimalModals);
    setActiveHostTab('karaoke');
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
      localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(minimalModules));
      localStorage.setItem('crowdpilot_mounted_modals', JSON.stringify(minimalModals));
    } catch {}
  };

  const [headerDragOverIndex, setHeaderDragOverIndex] = useState<number | null>(null);
  const [headerDraggedIndex, setHeaderDraggedIndex] = useState<number | null>(null);

  const handleToggleDock = () => {
    setIsRackDocked((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('crowdpilot_rack_docked', String(next));
      } catch {}
      return next;
    });
  };

  const handleReorderRackModules = (newOrder: RackModuleId[]) => {
    setActiveRackPreset('custom');
    setMountedRackModules(newOrder);
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
      localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(newOrder));
    } catch {}
  };

  const handleAddModuleToRack = (moduleId: RackModuleId, targetIndex?: number) => {
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      const next = prev.filter((id) => id !== moduleId);
      if (typeof targetIndex === 'number' && targetIndex >= 0 && targetIndex <= next.length) {
        next.splice(targetIndex, 0, moduleId);
      } else {
        next.push(moduleId);
      }
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleRemoveModuleFromRack = (moduleId: RackModuleId) => {
    setActiveRackPreset('custom');
    setMountedRackModules((prev) => {
      const next = prev.filter((id) => id !== moduleId);
      const finalNext: RackModuleId[] = next.length > 0 ? next : ['karaoke'];
      try {
        localStorage.setItem('crowdpilot_rack_preset', 'custom');
        localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(finalNext));
      } catch {}
      if (activeHostTab === moduleId) {
        setActiveHostTab(finalNext[0] as any);
      }
      return finalNext;
    });
  };

  const handleMountAllModules = () => {
    setActiveRackPreset('custom');
    const all = RACK_MODULES.map((m) => m.id);
    setMountedRackModules(all);
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
      localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(all));
    } catch {}
  };

  const handleClearRackModules = () => {
    setActiveRackPreset('custom');
    const minimal: RackModuleId[] = ['karaoke'];
    setMountedRackModules(minimal);
    setActiveHostTab('karaoke');
    try {
      localStorage.setItem('crowdpilot_rack_preset', 'custom');
      localStorage.setItem('crowdpilot_rack_modules', JSON.stringify(minimal));
    } catch {}
  };

  const handleDropOnHeaderTab = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    setHeaderDragOverIndex(null);
    setHeaderDraggedIndex(null);
    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      const { moduleId, source, fromIndex } = data;
      if (source === 'rack' && typeof fromIndex === 'number') {
        if (fromIndex === targetIndex) return;
        const next = [...mountedRackModules];
        const [removed] = next.splice(fromIndex, 1);
        next.splice(targetIndex, 0, removed);
        handleReorderRackModules(next);
      } else if (source === 'available') {
        handleAddModuleToRack(moduleId, targetIndex);
      }
    } catch (err) {
      console.error('Header tab drop error:', err);
    }
  };

  const handleDropOnHeaderContainer = (e: React.DragEvent) => {
    e.preventDefault();
    setHeaderDragOverIndex(null);
    setHeaderDraggedIndex(null);
    try {
      const dataStr = e.dataTransfer.getData('text/plain');
      if (!dataStr) return;
      const data = JSON.parse(dataStr);
      const { moduleId, source } = data;
      if (source === 'available') {
        handleAddModuleToRack(moduleId);
      }
    } catch (err) {
      console.error('Header container drop error:', err);
    }
  };

  useEffect(() => {
    const handleRackUpdated = () => {
      try {
        const savedPreset = localStorage.getItem('crowdpilot_rack_preset') as RackPresetId;
        if (savedPreset && ['karaoke', 'karaoke_gameshow', 'dj', 'dj_gameshow', 'gameshow', 'custom'].includes(savedPreset)) {
          setActiveRackPreset(savedPreset);
        }
        const savedModules = localStorage.getItem('crowdpilot_rack_modules');
        if (savedModules) {
          const parsed = JSON.parse(savedModules);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMountedRackModules(parsed);
          }
        }
      } catch {}
    };

    window.addEventListener('crowdpilot_rack_updated', handleRackUpdated);
    window.addEventListener('storage', handleRackUpdated);
    return () => {
      window.removeEventListener('crowdpilot_rack_updated', handleRackUpdated);
      window.removeEventListener('storage', handleRackUpdated);
    };
  }, []);

  useEffect(() => {
    if (initialTab) {
      if (['media', 'library', 'vault'].includes(initialTab)) {
        focusLibraryDock('tracks');
        return;
      }
      if (initialTab === 'folders') {
        focusLibraryDock('databases');
        return;
      }
      if (initialTab === 'streaming') {
        focusLibraryDock('streaming');
        return;
      }
      const validTabs = [
        'overview', 'stream_deck', 'webcam', 'dj_mixer', 'wheel', 'balloons',
        'speed_trap', 'music_bingo', 'competition', 'monthly_prizes', 'karaoke',
        'trivia', 'polls', 'wishlist', 'players', 'migration', 'games',
      ];
      if (validTabs.includes(initialTab)) {
        setActiveHostTab(initialTab as any);
      }
    }
  }, [initialTab]);

  const handleUpdateWebcamConfig = (config: Partial<HostWebcamConfig>) => {
    if (onUpdateHostWebcamConfig) {
      onUpdateHostWebcamConfig(config);
    } else {
      socketClient.send({ type: 'UPDATE_HOST_WEBCAM', payload: config });
    }
  };

  // Streaming Playback Controller Hooks (YouTube & Spotify)
  const streamingPlayback = useStreamingPlayback(roomState.autopilotConfig?.fadeOutDurationSec || 4);

  // File ingestion & catalog recursion states
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isCatalogScanning, setIsCatalogScanning] = useState(false);
  const [catalogScanStatus, setCatalogScanStatus] = useState<string | null>(null);
  const [isTestingFadeOut, setIsTestingFadeOut] = useState(false);

  const yieldToMainThread = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  const isSupportedCatalogMediaFile = (fileName: string): boolean => {
    const dotIdx = fileName.lastIndexOf('.');
    if (dotIdx === -1) return false;
    const ext = fileName.slice(dotIdx).toLowerCase();
    return (
      ext === '.zip' ||
      ext === '.cdg' ||
      ext === '.mp3' ||
      ext === '.mp4' ||
      ext === '.mkv' ||
      ext === '.webm' ||
      ext === '.wav' ||
      ext === '.m4a'
    );
  };

  // --- ITERATIVE NON-BLOCKING DIRECTORY SCANNING ENGINE FOR LARGE KARAOKE LIBRARIES (250k+ FILES) ---
  const scanDirectoryRecursively = async (
    rootDirHandle: any
  ): Promise<Array<{ name: string; relativePath: string; size?: number }>> => {
    const results: Array<{ name: string; relativePath: string; size?: number }> = [];
    const stack: Array<{ handle: any; path: string }> = [{ handle: rootDirHandle, path: '' }];
    let inspectedCount = 0;
    let folderCount = 0;
    let lastUiUpdate = Date.now();

    while (stack.length > 0) {
      const current = stack.pop()!;
      folderCount++;

      try {
        for await (const entry of current.handle.values()) {
          inspectedCount++;
          const relPath = current.path ? `${current.path}/${entry.name}` : entry.name;

          if (entry.kind === 'file') {
            if (isSupportedCatalogMediaFile(entry.name)) {
              // Avoid calling entry.getFile() on 250k+ files to prevent browser file-descriptor exhaustion
              results.push({ name: entry.name, relativePath: relPath });
            }
          } else if (entry.kind === 'directory') {
            stack.push({ handle: entry, path: relPath });
          }

          if (inspectedCount % 500 === 0) {
            const now = Date.now();
            if (now - lastUiUpdate >= 250) {
              lastUiUpdate = now;
              setCatalogScanStatus(
                `Scanning "${current.path || rootDirHandle.name}"... ${results.length.toLocaleString()} karaoke files (${inspectedCount.toLocaleString()} items across ${folderCount.toLocaleString()} folders)`
              );
            }
            await yieldToMainThread();
          }
        }
      } catch (err) {
        console.warn('Error reading sub-directory handle:', err);
      }
    }

    return results;
  };

  const processCatalogFilesAsync = async (files: Array<{ name: string; relativePath: string; size?: number }>) => {
    const cdgMap = new Map<string, { name: string; relativePath: string; size?: number }>();
    const mp3Map = new Map<string, { name: string; relativePath: string; size?: number }>();
    const others: Array<{ name: string; relativePath: string; size?: number }> = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!isSupportedCatalogMediaFile(f.name)) continue;

      const lower = f.name.toLowerCase();
      const dotIdx = f.relativePath.lastIndexOf('.');
      const basePath = dotIdx > 0 ? f.relativePath.substring(0, dotIdx) : f.relativePath;
      if (lower.endsWith('.cdg')) {
        cdgMap.set(basePath, f);
      } else if (lower.endsWith('.mp3')) {
        mp3Map.set(basePath, f);
      } else {
        others.push(f);
      }

      if (i > 0 && i % 5000 === 0) {
        setCatalogScanStatus(`Grouping ${i.toLocaleString()} / ${files.length.toLocaleString()} karaoke files...`);
        await yieldToMainThread();
      }
    }

    const parseMeta = (name: string, relPath: string) => {
      const clean = name.replace(/\.[^/.]+$/, '');
      const parts = relPath.split('/').filter(Boolean);
      let era = '2000s';
      let genre = 'Karaoke Anthem';

      for (const p of parts) {
        const lp = p.toLowerCase();
        if (lp.includes('70s')) era = '70s';
        else if (lp.includes('80s')) era = '80s';
        else if (lp.includes('90s')) era = '90s';
        else if (lp.includes('2000s') || lp.includes('00s')) era = '2000s';
        else if (lp.includes('2010s') || lp.includes('10s')) era = '2010s';
        else if (lp.includes('2020s') || lp.includes('20s')) era = '2020s';

        if (lp.includes('rock')) genre = 'Classic Rock';
        else if (lp.includes('pop')) genre = 'Pop';
        else if (lp.includes('country')) genre = 'Country';
        else if (lp.includes('disco')) genre = 'Disco';
        else if (lp.includes('hip') || lp.includes('rap')) genre = 'Hip-Hop';
        else if (lp.includes('soul') || lp.includes('r&b')) genre = 'R&B / Soul';
      }

      const discPattern = /^([A-Za-z0-9]+(?:-[A-Za-z0-9]+)?)\s*-\s*(.+)$/;
      let discId: string | undefined;
      let remaining = clean;
      const match = clean.match(discPattern);
      if (match && match[1].length <= 10 && /\d/.test(match[1])) {
        discId = match[1].toUpperCase();
        remaining = match[2];
      }

      const dashParts = remaining.split(/\s+-\s+/);
      let artist = 'Unknown Artist';
      let title = remaining;
      if (dashParts.length >= 2) {
        artist = dashParts[0].trim();
        title = dashParts.slice(1).join(' - ').replace(/\s*\([^)]*(cdg|mp3)[^)]*\)/gi, '').trim();
      } else if (parts.length >= 2) {
        const parent = parts[parts.length - 2];
        if (parent && !parent.toLowerCase().includes('karaoke') && !parent.toLowerCase().includes('collection')) {
          artist = parent.trim();
        }
      }

      return { title, artist, discId, genre, era };
    };

    const tracks: any[] = [];
    let processedCount = 0;
    let lastUiUpdate = Date.now();

    const maybeYield = async () => {
      processedCount++;
      if (processedCount % 4000 === 0) {
        const now = Date.now();
        if (now - lastUiUpdate >= 200) {
          lastUiUpdate = now;
          setCatalogScanStatus(`Parsing track metadata: ${tracks.length.toLocaleString()} songs prepared...`);
        }
        await yieldToMainThread();
      }
    };

    // 1. Process all .zip archives & standalone video/audio
    for (let i = 0; i < others.length; i++) {
      const f = others[i];
      const lower = f.name.toLowerCase();
      const meta = parseMeta(f.name, f.relativePath);
      if (lower.endsWith('.zip')) {
        tracks.push({
          ...meta,
          format: 'zip',
          filePath: f.relativePath,
          fileSizeBytes: f.size,
          durationSec: 215,
          key: 'C Maj',
          bpm: 120,
        });
      } else {
        const isWav = lower.endsWith('.wav');
        const isM4a = lower.endsWith('.m4a');
        tracks.push({
          ...meta,
          format: isWav ? 'wav' : isM4a ? 'mp3' : 'mp4',
          filePath: f.relativePath,
          fileSizeBytes: f.size,
          durationSec: isWav || isM4a ? 210 : 240,
          key: 'E Maj',
          bpm: 124,
        });
      }
      await maybeYield();
    }

    // 2. Process paired CDG + MP3 in same subfolder
    const paired = new Set<string>();
    for (const [basePath, cdg] of cdgMap.entries()) {
      paired.add(basePath);
      const mp3 = mp3Map.get(basePath);
      const meta = parseMeta(cdg.name, cdg.relativePath);
      tracks.push({
        ...meta,
        format: 'cdg+mp3',
        filePath: cdg.relativePath,
        fileSizeBytes: (cdg.size || 0) + (mp3?.size || 0) || undefined,
        durationSec: 220,
        key: 'D Min',
        bpm: 118,
      });
      await maybeYield();
    }

    // 3. Standalone MP3s
    for (const [basePath, mp3] of mp3Map.entries()) {
      if (paired.has(basePath)) continue;
      const meta = parseMeta(mp3.name, mp3.relativePath);
      tracks.push({
        ...meta,
        format: 'mp3',
        filePath: mp3.relativePath,
        fileSizeBytes: mp3.size,
        durationSec: 210,
        key: 'G Maj',
        bpm: 115,
      });
      await maybeYield();
    }

    return tracks;
  };

  const importScannedCatalogItems = async (items: Array<{ name: string; relativePath: string; size?: number }>, folderName: string) => {
    setIsCatalogScanning(true);
    setCatalogScanStatus(`Parsing ${items.length.toLocaleString()} files across all sub-directories...`);

    const parsed = await processCatalogFilesAsync(items);
    if (parsed.length === 0) {
      setIsCatalogScanning(false);
      setCatalogScanStatus(`No karaoke files found in "${folderName}" or its sub-directories. (Scanned ${items.length.toLocaleString()} files)`);
      setTimeout(() => setCatalogScanStatus(null), 5000);
      return;
    }

    try {
      // Connect / get database to store tracks
      const createRes = await fetch('/api/media/databases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${folderName} (Catalog Library)`,
          folderUrl: `local://${folderName}`,
          source: 'local',
        }),
      });
      const createData = await createRes.json();
      const dbId = createData.database?.id;

      if (dbId) {
        const CHUNK_SIZE = 2000;
        const totalBatches = Math.ceil(parsed.length / CHUNK_SIZE);
        let uploadedCount = 0;

        for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
          const start = batchIdx * CHUNK_SIZE;
          const chunk = parsed.slice(start, start + CHUNK_SIZE);

          const scanRes = await fetch('/api/media/scan-folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ databaseId: dbId, tracks: chunk }),
          });
          if (!scanRes.ok) {
            throw new Error(`Batch ${batchIdx + 1}/${totalBatches} failed (${scanRes.status})`);
          }

          uploadedCount += chunk.length;
          setCatalogScanStatus(
            `Indexing karaoke catalog: ${uploadedCount.toLocaleString()} / ${parsed.length.toLocaleString()} tracks (batch ${batchIdx + 1}/${totalBatches})...`
          );

          if (batchIdx % 2 === 1) {
            await yieldToMainThread();
          }
        }

        let zipCount = 0;
        let cdgCount = 0;
        for (let i = 0; i < parsed.length; i++) {
          if (parsed[i].format === 'zip') zipCount++;
          else if (parsed[i].format === 'cdg+mp3') cdgCount++;
        }

        setCatalogScanStatus(
          `✓ Recursive scan complete! Indexed ${parsed.length.toLocaleString()} nested files (${zipCount.toLocaleString()} ZIP packages, ${cdgCount.toLocaleString()} CDG+MP3 pairs) from "${folderName}"`
        );
        setTimeout(() => setCatalogScanStatus(null), 6000);
      }
    } catch (err) {
      console.error('Catalog ingestion error:', err);
      setCatalogScanStatus('Error indexing catalog files from sub-directories');
      setTimeout(() => setCatalogScanStatus(null), 4000);
    } finally {
      setIsCatalogScanning(false);
    }
  };

  // 1-Click Launch Folder Import with Sub-directory Traversal
  const handleImportCatalogFolder = async () => {
    if ('showDirectoryPicker' in window) {
      try {
        setIsCatalogScanning(true);
        setCatalogScanStatus('Opening folder picker for karaoke catalog...');
        const dirHandle = await (window as unknown as { showDirectoryPicker: () => Promise<any> }).showDirectoryPicker();
        setCatalogScanStatus(`Recursively scanning "${dirHandle.name}" and all sub-directories...`);
        const files = await scanDirectoryRecursively(dirHandle);
        await importScannedCatalogItems(files, dirHandle.name);
      } catch (err: unknown) {
        setIsCatalogScanning(false);
        setCatalogScanStatus(null);
        if ((err as Error)?.name !== 'AbortError') {
          fileInputRef.current?.click();
        }
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  // HTML5 webkitdirectory change handler for sub-directory catalog imports (yielding for 250k+ files)
  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsCatalogScanning(true);
    setCatalogScanStatus(`Reading ${files.length.toLocaleString()} nested files across sub-directories...`);

    const items: Array<{ name: string; relativePath: string; size?: number }> = [];
    let rootName = 'Imported Catalog';
    let lastUiUpdate = Date.now();

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (i === 0 && f.webkitRelativePath) {
        rootName = f.webkitRelativePath.split('/')[0] || rootName;
      }
      if (isSupportedCatalogMediaFile(f.name)) {
        const relPath = f.webkitRelativePath || f.name;
        items.push({ name: f.name, relativePath: relPath, size: f.size });
      }
      if (i > 0 && i % 4000 === 0) {
        const now = Date.now();
        if (now - lastUiUpdate >= 200) {
          lastUiUpdate = now;
          setCatalogScanStatus(
            `Scanning folder "${rootName}": ${items.length.toLocaleString()} karaoke files (${i.toLocaleString()} / ${files.length.toLocaleString()} checked)...`
          );
        }
        await yieldToMainThread();
      }
    }

    await importScannedCatalogItems(items, rootName);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Interactive Fade-Out Tester for Auto-Play
  const handleTestFadeOut = async (durationSec?: number) => {
    const fadeSec = durationSec || roomState.autopilotConfig?.fadeOutDurationSec || 4;
    setIsTestingFadeOut(true);
    setCatalogScanStatus(`Testing ${fadeSec}s auto-play fade out...`);

    if (!autopilotAudioEngine.isPlaying()) {
      autopilotAudioEngine.startBackgroundFiller(roomState.autopilotConfig?.backgroundGenre || 'lounge');
      await new Promise((r) => setTimeout(r, 600));
    }

    await autopilotAudioEngine.fadeOut(fadeSec);
    setIsTestingFadeOut(false);
    setCatalogScanStatus(`Fade out completed (${fadeSec}s).`);
    setTimeout(() => setCatalogScanStatus(null), 3000);
  };

  const handleSaveLibrarySettings = (newSettings: LibrarySeparationSettings) => {
    setLibrarySettings(newSettings);
    try {
      localStorage.setItem('crowdpilot_library_separation', JSON.stringify(newSettings));
    } catch {}
  };

  // Start karaoke song with automatic fade out of auto-play filler
  const handleStartSongWithFade = (songId: string) => {
    const fadeSec = roomState.autopilotConfig?.fadeOutDurationSec || 4;
    if (autopilotAudioEngine.isPlaying()) {
      autopilotAudioEngine.fadeOut(fadeSec);
      setIsFillerActive(false);
    }
    if (intermissionTimerRef.current) {
      clearInterval(intermissionTimerRef.current);
      intermissionTimerRef.current = null;
      setIntermissionRemaining(null);
      setNextSingerNotice(null);
    }
    onUpdateSongStatus(songId, 'playing');
  };

  // Transition handler when singer finishes, triggering anti-dead-air filler & auto-cueing
  const handleUpdateSongStatusWithTransition = (songId: string, status: SongStatus) => {
    if (status === 'completed') {
      const finishedSong = roomState.songQueue.find((s) => s.id === songId);
      const prevSinger = finishedSong?.singerName || 'Our Singer';

      // 1. Play outro stinger (applause/fanfare) if enabled
      if (librarySettings.transitionRules.playOutroStinger) {
        const soundKey = librarySettings.transitionRules.outroStingerSound === 'cheer' ? 'cheer' : 'fanfare';
        soundEngine.play(soundKey);
      }

      // 2. Auto-play Ambient Filler music to prevent dead air
      if (librarySettings.transitionRules.autoPlayFillerOnSingerFinish) {
        const activePlaylist =
          librarySettings.ambientPlaylists.find((p) => p.id === librarySettings.activeAmbientPlaylistId) ||
          librarySettings.ambientPlaylists[0];
        const genreKey =
          activePlaylist?.genrePreset === 'club_energy' ||
          activePlaylist?.genrePreset === 'lofi' ||
          activePlaylist?.genrePreset === 'funk_groove'
            ? activePlaylist.genrePreset
            : 'lounge';
        autopilotAudioEngine.startBackgroundFiller(genreKey);
        setIsFillerActive(true);
      }

      // 3. Auto-cue next singer with audible name announcement
      if (librarySettings.transitionRules.autoCueNextSinger) {
        const nextPending = roomState.songQueue.find((s) => s.status === 'pending' && s.id !== songId);
        if (nextPending) {
          const bufferSec = Math.max(5, librarySettings.transitionRules.intermissionDurationSec || 20);
          setIntermissionRemaining(bufferSec);
          setNextSingerNotice({
            singer: nextPending.singerName,
            song: nextPending.songTitle,
            id: nextPending.id,
          });

          if (intermissionTimerRef.current) clearInterval(intermissionTimerRef.current);

          intermissionTimerRef.current = setInterval(() => {
            setIntermissionRemaining((prev) => {
              if (prev === null || prev <= 1) {
                clearInterval(intermissionTimerRef.current);
                intermissionTimerRef.current = null;

                const template =
                  librarySettings.transitionRules.singerAnnouncementTemplate ||
                  "Give it up for {previousSinger}! Coming to the stage next is {nextSinger} singing {songTitle}!";
                const announcementText = template
                  .replace(/\{previousSinger\}/gi, prevSinger)
                  .replace(/\{nextSinger\}/gi, nextPending.singerName)
                  .replace(/\{songTitle\}/gi, nextPending.songTitle);

                // Speech synthesis audible voice if enabled
                if (librarySettings.transitionRules.announceNextSinger && 'speechSynthesis' in window) {
                  try {
                    window.speechSynthesis.cancel();
                    const utterance = new SpeechSynthesisUtterance(announcementText);
                    utterance.rate = 1.05;
                    window.speechSynthesis.speak(utterance);
                  } catch {}
                }

                if (onTriggerVirtualHostCue) {
                  onTriggerVirtualHostCue('custom', announcementText);
                }

                onUpdateSongStatus(nextPending.id, 'calling_singer');
                setNextSingerNotice(null);
                return null;
              }
              return prev - 1;
            });
          }, 1000);
        }
      }
    }

    onUpdateSongStatus(songId, status);
  };

  // Real-time MIDI hardware controller action executor
  const handleExecuteMidiAction = (action: MidiControlAction, value: number) => {
    switch (action) {
      case 'deck_a_play_pause':
      case 'deck_b_play_pause':
        masterDeckRef.current?.togglePlayPause();
        break;
      case 'mic_talkover_duck':
        if (onSetMicTalkover) {
          onSetMicTalkover(value > 0.5);
        }
        break;
      case 'next_singer_call': {
        masterDeckRef.current?.finishAndNext();
        break;
      }
      case 'spin_wheel':
        if (onSpinWheel) {
          onSpinWheel('host');
        }
        break;
      case 'start_trivia':
        onStartTriviaQuestion();
        break;
      case 'pad_1_airhorn':
        soundEngine.play('airhorn');
        break;
      case 'pad_2_scratch':
        soundEngine.play('vinyl_scratch');
        break;
      case 'pad_3_cheer':
        soundEngine.play('cheer');
        break;
      case 'pad_4_buzzer':
        soundEngine.play('buzzer');
        break;
      case 'pad_5_ding':
        soundEngine.play('ding');
        break;
      case 'pad_6_drumroll':
        soundEngine.play('drumroll');
        break;
      case 'pad_7_fanfare':
        soundEngine.play('fanfare');
        break;
      case 'pad_8_clock':
        soundEngine.play('applause');
        break;
      case 'emergency_fade_dj':
        if (value > 0) {
          window.dispatchEvent(new CustomEvent('crowdpilot:midi-emergency-fade-dj'));
        }
        break;
      case 'vdj_toggle':
        if (value > 0) {
          window.dispatchEvent(new CustomEvent('crowdpilot:midi-vdj-toggle'));
        }
        break;
      default:
        break;
    }
  };

  // Global Keyboard Shortcut Action Executor
  const handleExecuteKeyboardShortcut = (action: string) => {
    switch (action) {
      case 'deck_a_play_pause':
      case 'deck_b_play_pause':
        masterDeckRef.current?.togglePlayPause();
        break;

      case 'next_singer_call': {
        masterDeckRef.current?.finishAndNext();
        break;
      }

      case 'mic_talkover_duck':
        if (onSetMicTalkover) {
          const nextTalkover = !isMicTalkoverActive;
          setIsMicTalkoverActive(nextTalkover);
          onSetMicTalkover(nextTalkover);
          soundEngine.play('vinyl_scratch');
        }
        break;

      case 'key_shift_up':
        soundEngine.play('ding');
        break;

      case 'key_shift_down':
        soundEngine.play('ding');
        break;

      case 'key_shift_reset':
        soundEngine.play('ding');
        break;

      case 'spin_wheel':
        if (onSpinWheel) {
          onSpinWheel('host');
        }
        break;

      case 'start_trivia':
        onStartTriviaQuestion();
        break;

      case 'toggle_autopilot':
        if (onSetAutopilotConfig && roomState.autopilotConfig) {
          onSetAutopilotConfig({ enabled: !roomState.autopilotConfig.enabled });
          soundEngine.play('ding');
        }
        break;

      case 'open_shortcuts_modal':
        setIsKeyboardShortcutsModalOpen(true);
        break;

      default:
        // Route to MIDI handler for Sound FX pads (pad_1_airhorn ... pad_8_clock) and other mapped actions
        handleExecuteMidiAction(action as any, 1);
        break;
    }
  };

  const { activeMode, currentSong, songQueue, triviaState, leaderboard, connectedClientsCount, roomCode, activeAnnouncement, customFxList, activePoll, songWishlist = [], karaokeCompetition, monthlyChampionship } =
    roomState;

  return (
    <div className="w-full space-y-6">
      {/* HOST MASTER DECK HEADER */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30 shrink-0">
                <Disc className="w-6 h-6 animate-spin-slow" />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl md:text-2xl font-black text-white font-display">
                    DJ MASTER HOST CONSOLE
                  </h1>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider">
                    AUTHORITATIVE
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <p className="text-xs text-neutral-400">
                    Logged in as <strong className="text-fuchsia-400">{currentUser?.username || roomState.hostName}</strong>
                  </p>
                  <span className="text-neutral-600">•</span>
                  {roomState.activeVenue ? (
                    <button
                      onClick={onOpenVenueManager}
                      className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/40 text-xs font-semibold hover:bg-violet-500/30 transition cursor-pointer"
                      title="Click to Switch or Manage Venues"
                    >
                      <Building2 className="w-3 h-3 text-violet-400" />
                      <span>📍 {roomState.activeVenue.name}</span>
                      <span className="font-mono text-[10px] bg-violet-900/60 px-1 rounded text-violet-200">
                        #{roomCode}
                      </span>
                    </button>
                  ) : (
                    <span className="text-xs text-neutral-400 font-mono">Broadcast Room #{roomCode}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Access Top Bar & Dropdown Menu */}
            <div className="flex items-center gap-2 relative">
              {/* Direct Dropdown Menu for Quick Page Jump */}
              <div className="flex items-center gap-1.5 bg-neutral-900 border border-neutral-700 rounded-2xl px-2.5 py-1.5 shadow-md">
                <span className="text-[10px] font-black uppercase text-amber-400">Page ▾</span>
                <select
                  value={activeHostTab}
                  onChange={(e) => {
                    const next = e.target.value as any;
                    if (next === 'media') {
                      focusLibraryDock('tracks');
                      return;
                    }
                    if (next === 'streaming') {
                      focusLibraryDock('streaming');
                      return;
                    }
                    setActiveHostTab(next);
                    if (next === 'music_bingo') onSetMode('music_bingo');
                    else if (next === 'karaoke') onSetMode('karaoke');
                    else if (next === 'speed_trap') onSetMode('speed_trap');
                    else if (next === 'balloons') onSetMode('balloons');
                    else if (next === 'trivia') onSetMode('trivia');
                    else if (next === 'competition') onSetMode('competition');
                  }}
                  className="bg-transparent text-white font-black text-xs focus:outline-none cursor-pointer"
                  title="Drop-down menu to quickly jump to any page"
                >
                  <option value="karaoke" className="bg-neutral-900 text-white">🎤 ShowDrive Karaoke (Main Workstation)</option>
                  <option value="games" className="bg-neutral-900 text-white">🎮 Games Hub (All 7 Games)</option>
                  <option value="music_bingo" className="bg-neutral-900 text-white">🎰 Singer Bingo Jackpot</option>
                  <option value="dj_mixer" className="bg-neutral-900 text-white">🎚️ DJ Production (Mixer &amp; Autopilot)</option>
                  <option value="speed_trap" className="bg-neutral-900 text-white">⚡ Speed Trap Trivia</option>
                  <option value="balloons" className="bg-neutral-900 text-white">🎈 12 Balloons</option>
                  <option value="trivia" className="bg-neutral-900 text-white">🎯 Crowd Trivia Show</option>
                  <option value="wheel" className="bg-neutral-900 text-white">🎡 Fortune Prize Wheel</option>
                  <option value="competition" className="bg-neutral-900 text-white">🏆 Vocal Contest Showcase</option>
                  <option value="webcam" className="bg-neutral-900 text-white">📹 Host Cam &amp; OBS</option>
                  <option value="players" className="bg-neutral-900 text-white">👥 Audience Roster</option>
                </select>
              </div>

              {/* Simple Dropdown Menu Button */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsAllPagesDropdownOpen((prev) => !prev)}
                  className={`py-2 px-3 rounded-2xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer border shadow-md ${
                    isAllPagesDropdownOpen
                      ? 'bg-cyan-500 text-neutral-950 border-cyan-400 ring-2 ring-cyan-400/50'
                      : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-700'
                  }`}
                  title="Expand to browse all available pages & decks"
                >
                  <FolderTree className="w-3.5 h-3.5 text-cyan-400" />
                  <span>All Pages ▾</span>
                </button>

                {/* EXPANDABLE SIMPLE DROPDOWN MENU */}
                {isAllPagesDropdownOpen && (
                  <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 bg-neutral-950 border-2 border-neutral-700 rounded-3xl p-4 shadow-2xl z-50 animate-fadeIn space-y-4 max-h-[80vh] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                      <span className="text-xs font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                        <FolderTree className="w-3.5 h-3.5" />
                        <span>Console Pages &amp; Decks</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsAllPagesDropdownOpen(false)}
                        className="text-neutral-500 hover:text-white text-xs p-1"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Section 1: Karaoke & Vocals */}
                    <div className="space-y-1">
                      <span className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider block">
                        🎤 Karaoke &amp; Singing
                      </span>
                      {[
                        { id: 'karaoke', name: 'ShowDrive Karaoke (Queue & Big Screen)', emoji: '🎤' },
                        { id: 'media', name: 'Media Library Dock (Tracks, Folders & Playlists)', emoji: '📁' },
                        { id: 'streaming', name: 'Streaming Hub (YouTube & Spotify)', emoji: '📻' },
                        { id: 'wishlist', name: 'Singer Wishlist Hub', emoji: '💡' },
                        { id: 'migration', name: 'Singer CSV Migration', emoji: '🔄' },
                        { id: 'players', name: 'Audience & Singer Roster', emoji: '👥' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (item.id === 'media') {
                              focusLibraryDock('tracks');
                            } else if (item.id === 'streaming') {
                              focusLibraryDock('streaming');
                            } else {
                              setActiveHostTab(item.id as any);
                            }
                            setIsAllPagesDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                            activeHostTab === item.id
                              ? 'bg-fuchsia-600/30 text-fuchsia-200 border border-fuchsia-500/50'
                              : 'text-neutral-300 hover:bg-neutral-850 hover:text-white'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span className="truncate">{item.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Section 2: Game Shows & Jackpot */}
                    <div className="space-y-1 border-t border-neutral-800/80 pt-2">
                      <span className="text-[10px] uppercase font-bold text-amber-400/90 tracking-wider block">
                        🏆 Game Shows &amp; Jackpot
                      </span>
                      {[
                        { id: 'games', name: 'Games Hub (All 7 Games On One Screen)', emoji: '🎮' },
                        { id: 'music_bingo', name: 'Singer Bingo Jackpot (Monthly Card & Pool)', emoji: '🎰' },
                        { id: 'speed_trap', name: 'Speed Trap Timed Song Trivia', emoji: '⚡' },
                        { id: 'balloons', name: '12 Virtual Balloons Elimination', emoji: '🎈' },
                        { id: 'trivia', name: 'Crowd Trivia Board', emoji: '🎯' },
                        { id: 'wheel', name: 'Fortune Prize Wheel', emoji: '🎡' },
                        { id: 'competition', name: 'Vocal Championship Contest', emoji: '🏆' },
                        { id: 'polls', name: 'Audience Live Polls', emoji: '📊' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveHostTab(item.id as any);
                            onSetMode(item.id === 'music_bingo' ? 'music_bingo' : (item.id as any));
                            setIsAllPagesDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                            activeHostTab === item.id
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                              : 'text-neutral-300 hover:bg-neutral-850 hover:text-white'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span className="truncate">{item.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Section 3: DJ & Audio Engineering */}
                    <div className="space-y-1 border-t border-neutral-800/80 pt-2">
                      <span className="text-[10px] uppercase font-bold text-cyan-400/90 tracking-wider block">
                        🎚️ DJ &amp; Audio Production
                      </span>
                      {[
                        { id: 'dj_mixer', name: 'DJ Production Hub (Mixer, Autopilot, MC)', emoji: '🎚️' },
                        { id: 'ambient_filler', name: 'Ambient Filler & Anti-Dead-Air', emoji: '📻' },
                        { id: 'webcam', name: 'Host Cam & OBS Virtual Monitor', emoji: '📹' },
                        { id: 'stream_deck', name: 'Multimedia Macro Pad (15 Keys)', emoji: '⌨️' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveHostTab(item.id as any);
                            setIsAllPagesDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                            activeHostTab === item.id
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                              : 'text-neutral-300 hover:bg-neutral-850 hover:text-white'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span className="truncate">{item.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* API Budget Guard Indicator */}
            <div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-500/30 px-3 py-1.5 rounded-2xl shrink-0" title="External generative APIs in ShowDrive are disabled. No outbound calls burn your budget.">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <div>
                <span className="block text-[8px] uppercase font-bold text-emerald-400">Budget Guard Active</span>
                <span className="text-[11px] font-mono font-bold text-white">External APIs: OFF ($0 Cost)</span>
              </div>
            </div>

            {/* Connected Audience Counter */}
            <div className="flex items-center gap-2 bg-neutral-950 border border-neutral-800 px-3 py-2 rounded-2xl shrink-0">
              <Users className="w-4 h-4 text-fuchsia-400" />
              <div>
                <span className="block text-[9px] uppercase font-bold text-neutral-500">Live Consoles</span>
                <span className="text-xs font-mono font-bold text-white">{connectedClientsCount} Connected</span>
              </div>
            </div>
          </div>
        </div>

      {/* ALWAYS-VISIBLE MASTER PLAYBACK DECK (Single Authoritative YouTube + Karaoke Player) */}
      <MasterPlaybackDeck
        ref={masterDeckRef}
        currentSong={currentSong}
        songQueue={songQueue}
        vdjStageState={roomState.vdjStageState}
        onUpdateSongStatus={onUpdateSongStatus}
        onLoadToDeck={handleLoadToDeckSafe}
        onOpenStreamingTab={() => focusLibraryDock('streaming')}
        onUpdateVdjStage={onUpdateVdjStage}
      />

        {/* ROW OF QUICK-ACCESS TABS ACROSS THE TOP (Unified Media Library stays docked across the bottom of every tab) */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto shadow-md">
          {[
            { id: 'karaoke', label: 'ShowDrive Karaoke', emoji: '🎤' },
            { id: 'games', label: 'Games Hub', emoji: '🎮' },
            { id: 'dj_mixer', label: 'DJ Production', emoji: '🎚️' },
            { id: 'webcam', label: 'Host Cam', emoji: '📹' },
            { id: 'players', label: 'Audience', emoji: '👥' },
          ].map((tab) => {
            const isActive = activeHostTab === tab.id || (tab.id === 'games' && ['music_bingo', 'speed_trap', 'balloons', 'trivia', 'wheel', 'competition', 'polls'].includes(activeHostTab));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveHostTab(tab.id as any);
                  if (tab.id === 'karaoke') onSetMode('karaoke');
                  else if (tab.id === 'games') onSetMode('music_bingo');
                }}
                className={`py-2 px-3.5 rounded-xl text-xs font-black whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 text-white shadow-md shadow-fuchsia-950/50'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
              >
                <span>{tab.emoji}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

      {/* SCANNING & CATALOG RECURSION STATUS BANNER */}
      {(isCatalogScanning || catalogScanStatus) && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2.5">
            {isCatalogScanning ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{catalogScanStatus || 'Scanning nested sub-directories for karaoke catalog files...'}</span>
          </div>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-amber-500/20 rounded border border-amber-500/30">
            Sub-directory Ingestion
          </span>
        </div>
      )}

      {/* CLEAN WORKSTATION PAGE VIEWS (ZERO SCROLL, DEDICATED FULL SCREEN PER TAB) */}
      {activeHostTab === 'karaoke' ? (
        <CrowdPilotKaraokeScreen
          roomState={roomState}
          currentUser={currentUser}
          onUpdateSongStatus={onUpdateSongStatus}
          onLoadToDeck={handleLoadToDeckSafe}
          onReorderQueue={onReorderQueue}
          onRemoveSong={onRemoveSong}
          onUpvoteSong={onUpvoteSong}
          onSubmitSong={(song) => {
            onSubmitSong({
              songTitle: song.songTitle,
              artist: song.artist || 'Artist',
              genre: song.genre || 'Pop',
              era: song.era || '2000s',
              singerName: song.singerName,
              keyShift: song.keyShift || 0,
              notes: song.notes,
              streamUrl: song.streamUrl,
              youtubeId: song.youtubeId,
              thumbnailUrl: song.thumbnailUrl,
              durationSec: song.durationSec,
              source: song.source,
            });
          }}
          onSetMicTalkover={onSetMicTalkover}
          onSetMode={onSetMode}
          onSwitchTab={(tab) => {
            if (tab === 'media') {
              focusLibraryDock('tracks');
            } else if (tab === 'streaming') {
              focusLibraryDock('streaming');
            } else if (['music_bingo', 'speed_trap', 'balloons', 'trivia', 'wheel', 'competition', 'polls'].includes(tab)) {
              setActiveHostTab('games');
              onSetMode(tab as any);
            } else {
              setActiveHostTab(tab as any);
            }
          }}
          activeHostPreset={activeRackPreset}
          onSelectRackPreset={handleSelectRackPreset}
          onRequestLibraryTrackLoad={onRequestLibraryTrackLoad}
        />
      ) : activeHostTab === 'games' || ['music_bingo', 'speed_trap', 'balloons', 'trivia', 'wheel', 'competition', 'polls'].includes(activeHostTab) ? (
        <GamesHub
          roomState={roomState}
          currentUser={currentUser}
          songQueue={songQueue}
          currentSong={currentSong}
          leaderboard={leaderboard}
          triviaState={triviaState}
          hostAnswerIndex={hostAnswerIndex}
          crowdEraFilter={crowdEraFilter}
          activePoll={activePoll}
          karaokeCompetition={karaokeCompetition}
          onSetMode={onSetMode}
          onStartTriviaQuestion={onStartTriviaQuestion}
          onRevealTriviaAnswer={onRevealTriviaAnswer}
          onNextTriviaRound={onNextTriviaRound}
          onResetTrivia={onResetTrivia}
          onSelectTriviaAnswer={onSelectTriviaAnswer}
          onEraFilterChange={setCrowdEraFilter}
          onStartBalloonGame={onStartBalloonGame}
          onSelectBalloonContestant={onSelectBalloonContestant}
          onChooseBalloon={onChooseBalloon}
          onOfferBalloonBarter={onOfferBalloonBarter}
          onAcceptBalloonBarter={onAcceptBalloonBarter}
          onKeepBalloon={onKeepBalloon}
          onTradeBalloon={onTradeBalloon}
          onRevealFinalBalloon={onRevealFinalBalloon}
          onUpdateBalloonPrizes={onUpdateBalloonPrizes}
          onResetBalloonGame={onResetBalloonGame}
          onStartSpeedTrapRound={onStartSpeedTrapRound}
          onStartSpeedTrapQuestion={onStartSpeedTrapQuestion}
          onRevealSpeedTrapAnswer={onRevealSpeedTrapAnswer}
          onNextSpeedTrapQuestion={onNextSpeedTrapQuestion}
          onAdvanceSpeedTrapRound={onAdvanceSpeedTrapRound}
          onResetSpeedTrapGame={onResetSpeedTrapGame}
          onAddSpeedTrapSong={onAddSpeedTrapSong}
          onStartWheelGame={onStartWheelGame}
          onChooseWheelSpinner={onChooseWheelSpinner}
          onSpinWheel={onSpinWheel}
          onResetWheelGame={onResetWheelGame}
          onUpdateWheelPrizes={onUpdateWheelPrizes}
          onSetCompetitionPerformer={onSetCompetitionPerformer}
          onUpdateCompetitionStatus={onUpdateCompetitionStatus}
          onAssignCompetitionJudge={onAssignCompetitionJudge}
          onAdvanceCompetitionRound={onAdvanceCompetitionRound}
          onUpdateCompetitionPrizes={onUpdateCompetitionPrizes}
          onUpdateCompetitionRules={onUpdateCompetitionRules}
          onGenerateCompetitionRules={onGenerateCompetitionRules}
          onAddCompetitionContestant={onAddCompetitionContestant}
          onStartPoll={onStartPoll}
          onClosePoll={onClosePoll}
          onClearPoll={onClearPoll}
          initialGameTab={
            activeHostTab === 'speed_trap' ? 'speed_trap' :
            activeHostTab === 'balloons' ? 'balloons' :
            activeHostTab === 'trivia' ? 'trivia' :
            activeHostTab === 'wheel' ? 'wheel' :
            activeHostTab === 'competition' ? 'competition' :
            activeHostTab === 'polls' ? 'polls' : 'bingo'
          }
        />
      ) : activeHostTab === 'dj_mixer' || activeHostTab === 'custom_fx' || activeHostTab === 'ambient_filler' ? (
        <DjProductionHub
          roomState={roomState}
          currentSong={currentSong}
          activeAnnouncement={activeAnnouncement}
          onSetAnnouncement={onSetAnnouncement}
          onClearAnnouncement={onClearAnnouncement}
          onSetAutopilotConfig={onSetAutopilotConfig}
          onUpdateVirtualHostConfig={onUpdateVirtualHostConfig}
          onTriggerVirtualHostCue={onTriggerVirtualHostCue}
          onAssignSoundPad={onAssignSoundPad}
          onResetSoundPads={onResetSoundPads}
          onTriggerCustomFx={onTriggerCustomFx}
          onSetMicTalkover={onSetMicTalkover}
          onOpenAmbientConfig={() => setIsAmbientModalOpen(true)}
          onOpenAuditionModal={() => setIsAuditionModalOpen(true)}
          onRequestLibraryTrackLoad={onRequestLibraryTrackLoad}
          loadedDeckATrack={djDeckATrack}
          loadedDeckBTrack={djDeckBTrack}
          onSetDeckATrack={setDjDeckATrack}
          onSetDeckBTrack={setDjDeckBTrack}
        />
      ) : activeHostTab === 'webcam' ? (
        <div className="max-w-6xl mx-auto space-y-6">
          <HostWebcamMonitor
            webcamConfig={roomState.hostWebcamConfig}
            onUpdateConfig={handleUpdateWebcamConfig}
            isHost={true}
          />
        </div>
      ) : activeHostTab === 'stream_deck' ? (
        <div className="max-w-6xl mx-auto space-y-6">
          <StreamDeckPowerhouse
            roomState={roomState}
            currentUser={currentUser}
            onTriggerSound={(s) => soundEngine.play(s)}
            onTriggerCustomFx={onTriggerCustomFx}
            onSetMicTalkover={(active) => onSetMicTalkover && onSetMicTalkover(active)}
            onPlayPauseKaraoke={() => masterDeckRef.current?.togglePlayPause()}
            onSkipSong={() => masterDeckRef.current?.finishAndNext()}
            onCallNextSinger={() => masterDeckRef.current?.finishAndNext()}
            onStartWheel={() => setActiveHostTab('games')}
            onSpinWheel={() => onSpinWheel && onSpinWheel('host')}
            onStartTrivia={() => onStartTriviaQuestion()}
            onStartBalloons={() => {
              onSetMode('balloons');
              setActiveHostTab('games');
            }}
            onStartSpeedTrap={() => {
              onSetMode('speed_trap');
              setActiveHostTab('games');
            }}
            onStartBingo={() => {
              onSetMode('music_bingo');
              setActiveHostTab('games');
            }}
            onSetAnnouncement={onSetAnnouncement}
            onTriggerVirtualHostCue={(cue) => onTriggerVirtualHostCue && onTriggerVirtualHostCue(cue as any)}
            onOpenMidiModal={() => setIsMidiModalOpen(true)}
            onOpenMigration={() => setActiveHostTab('migration')}
            onOpenVenueManager={onOpenVenueManager}
            onToggleWebcam={() => handleUpdateWebcamConfig({ enabled: !roomState.hostWebcamConfig?.enabled })}
            onOpenWebcamTab={() => setActiveHostTab('webcam')}
          />
        </div>
      ) : activeHostTab === 'migration' ? (
        <div className="max-w-6xl mx-auto space-y-6">
          <SingerMigrationHub
            existingProfiles={roomState.singerProfiles}
            onSaveProfiles={(profiles) => {
              if (onSaveSingerProfiles) {
                onSaveSingerProfiles(profiles);
              } else {
                fetch('/api/singers/migrate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ records: Object.values(profiles).flatMap(p => p.performances.map(perf => ({
                    singerName: p.username,
                    songTitle: perf.songTitle,
                    artist: perf.artist,
                    keyShift: perf.keyShift,
                    location: perf.location || p.location,
                    date: perf.performedAt,
                  })))}),
                }).catch(console.error);
              }
            }}
            onQueueHistoricalSong={(song) => {
              if (onRequestLibraryTrackLoad) {
                onRequestLibraryTrackLoad({
                  librarySource: 'Singer History',
                  defaultAction: 'queue',
                  song: { ...song, genre: 'Karaoke' },
                });
              } else {
                onSubmitSong({ ...song, genre: 'Karaoke' });
              }
            }}
            onOpenAiGuide={onOpenAiExpert}
            activeVenueName={roomState.activeVenue?.name || 'Main Stage Lounge'}
          />
        </div>
      ) : (
        <div className="max-w-4xl mx-auto space-y-6">
          <Leaderboard players={leaderboard} currentPlayerId={currentUser?.id} />
        </div>
      )}

      {/* PERSISTENT UNIFIED BOTTOM MEDIA LIBRARY, MANAGER & SEARCH BAR (Across Every Host Screen) */}
      <MediaDatabaseManager
        dockMode={true}
        externalTabRequest={libraryDockTabRequest}
        libraryReadOnly={Boolean(
          currentUser?.hostPermissions?.isAssignedShowHost &&
            !currentUser.hostPermissions.canModifyLibraries
        )}
        playlistsReadOnly={Boolean(
          currentUser?.hostPermissions?.isAssignedShowHost &&
            !currentUser.hostPermissions.canModifyPlaylists
        )}
        onQueueTrack={onSubmitSong}
        onLoadTrackToDeck={(song) => handleLoadToDeckSafe({ song, autoplay: false })}
        onRequestLibraryTrackLoad={onRequestLibraryTrackLoad}
        djDeckMode={activeHostTab === 'dj_mixer' || activeHostTab === 'ambient_filler'}
        onLoadDjDeckTrack={handleLoadLibraryTrackToDjDeck}
        streamingSlot={
          <StreamingPlaylistHub
            embeddedMode={true}
            playback={streamingPlayback}
            roomState={roomState}
            currentSubscription={currentSubscription}
            onOpenSubscriptionModal={onOpenSubscriptionModal}
            onQueueSong={onSubmitSong}
            onLoadToDeck={handleLoadToDeckSafe}
            onUpdateSongStatus={onUpdateSongStatus}
            onRequestLibraryTrackLoad={onRequestLibraryTrackLoad}
          />
        }
      />

      {/* Request Song Modal */}
      <RequestSongModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        onSubmitSong={onSubmitSong}
        defaultSingerName={currentUser?.username || 'DJ VIP'}
        defaultSingerId={currentUser?.id || 'host'}
        currentModalId="request_song"
        onNavigateModal={handleSwitchModal}
        availableModals={HOST_MODALS_NAV}
      />

      {/* Song Wishlist Modal */}
      <SongWishlistModal
        isOpen={isWishlistModalOpen}
        onClose={() => setIsWishlistModalOpen(false)}
        onSubmitWishlist={(item) => {
          if (onSubmitWishlist) {
            onSubmitWishlist(item);
          }
        }}
        currentModalId="wishlist"
        onNavigateModal={handleSwitchModal}
        availableModals={HOST_MODALS_NAV}
      />

      {/* Monthly Championship Management Modal */}
      {monthlyChampionship && (
        <MonthlyPrizeModal
          isOpen={isMonthlyModalOpen}
          onClose={() => setIsMonthlyModalOpen(false)}
          monthlyState={monthlyChampionship}
          isHost={true}
          currentUserId={currentUser?.id}
          onUpdatePrizes={onUpdateMonthlyPrizes}
          onResetSeason={onResetMonthlySeason}
          currentModalId="monthly_prize"
          onNavigateModal={handleSwitchModal}
          availableModals={HOST_MODALS_NAV}
        />
      )}

      {/* Hardware MIDI Controller Configuration Modal */}
      <MidiControllerModal
        isOpen={isMidiModalOpen}
        onClose={() => setIsMidiModalOpen(false)}
        onExecuteMidiAction={handleExecuteMidiAction}
        currentModalId="midi_controller"
        onNavigateModal={handleSwitchModal}
        availableModals={HOST_MODALS_NAV}
      />

      {/* Ambient Filler & 257k Library Separation Modal */}
      <AmbientFillerConfigModal
        isOpen={isAmbientModalOpen}
        onClose={() => setIsAmbientModalOpen(false)}
        settings={librarySettings}
        onSaveSettings={handleSaveLibrarySettings}
        onTriggerVirtualHostCue={onTriggerVirtualHostCue}
        onOpenAuditionModal={() => setIsAuditionModalOpen(true)}
      />

      {/* Interactive Transition Audition Modal (Private Preview & Stage Rehearsal) */}
      <TransitionAuditionModal
        isOpen={isAuditionModalOpen}
        onClose={() => setIsAuditionModalOpen(false)}
        currentSong={currentSong}
        nextSong={songQueue.find((s) => s.status === 'pending') || null}
        transitionRules={librarySettings.transitionRules}
        onApplyRulesToLive={handleApplyAuditionRules}
      />

      {/* Hidden file input with webkitdirectory for recursive sub-directory folder picking */}
      <input
        ref={fileInputRef}
        type="file"
        // @ts-expect-error webkitdirectory is standard for folder picking in HTML5
        webkitdirectory=""
        directory=""
        multiple
        className="hidden"
        onChange={handleFileInputChange}
      />
    </div>
  );
};
