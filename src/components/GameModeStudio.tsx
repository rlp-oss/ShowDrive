import React, { useEffect, useRef, useState } from 'react';
import {
  RoomState,
  User,
  SongRequest,
  PlayerScore,
  TriviaState,
  TriviaTopic,
  EraTarget,
  BalloonPrize,
  SpeedTrapQuestionType,
  SpeedTrapSong,
  WheelPrizeTier,
  CompetitionStatus,
  CompetitionPrize,
  KaraokeCompetition,
  LiveStreamMasterMode,
  SoundEffectTrigger,
  HostAnnouncement,
} from '../types';
import { SingerBingoJackpotHost } from './SingerBingoJackpotHost';
import { SpeedTrapHost } from './SpeedTrapHost';
import { BalloonGameHost } from './BalloonGameHost';
import { TriviaBoard } from './TriviaBoard';
import { WheelHostManager } from './WheelHostManager';
import { KaraokeCompetitionHost } from './KaraokeCompetitionHost';
import { HostPollController } from './HostPollController';
import { Leaderboard } from './Leaderboard';
import { socketClient } from '../services/socket';
import {
  Gamepad2,
  ChevronDown,
  LayoutGrid,
  Tv2,
  Disc3,
  Radio,
  Volume2,
  Mic,
  MicOff,
  Megaphone,
  Trophy,
  Users,
  Building2,
  Sparkles,
  Crown,
  X,
  Check,
  Sliders,
} from 'lucide-react';

export type GameModeScreen =
  | 'overview'
  | 'bingo'
  | 'speed_trap'
  | 'balloons'
  | 'trivia'
  | 'wheel'
  | 'competition'
  | 'polls'
  | 'leaderboard';

interface GameScreenMeta {
  id: GameModeScreen;
  label: string;
  shortLabel: string;
  icon: string;
  category: 'overview' | 'gameshow' | 'crowd' | 'stage';
  description: string;
  stageMode?: RoomState['activeMode'];
  accent: string;
}

const GAME_SCREENS: GameScreenMeta[] = [
  {
    id: 'overview',
    label: 'All Games Command Center',
    shortLabel: 'Overview',
    icon: '🎮',
    category: 'overview',
    description: 'Live status grid across every game show, contest, poll & scoreboard',
    accent: 'from-amber-500 to-orange-600',
  },
  {
    id: 'bingo',
    label: 'Singer Bingo Jackpot',
    shortLabel: 'Singer Bingo',
    icon: '🎰',
    category: 'gameshow',
    description: 'Monthly promotional bingo card, song blotting, winner verification & Hall of Fame',
    stageMode: 'music_bingo',
    accent: 'from-amber-500 to-yellow-500',
  },
  {
    id: 'speed_trap',
    label: 'Speed Trap Song Trivia',
    shortLabel: 'Speed Trap',
    icon: '⚡',
    category: 'gameshow',
    description: '10-second rapid-fire song & artist showdown with bonus rounds',
    stageMode: 'speed_trap',
    accent: 'from-cyan-500 to-blue-600',
  },
  {
    id: 'balloons',
    label: '12 Virtual Balloons',
    shortLabel: '12 Balloons',
    icon: '🎈',
    category: 'gameshow',
    description: 'High-stakes elimination & barter deal stage game',
    stageMode: 'balloons',
    accent: 'from-rose-500 to-pink-600',
  },
  {
    id: 'trivia',
    label: 'Crowd Trivia Show',
    shortLabel: 'Crowd Trivia',
    icon: '🎯',
    category: 'gameshow',
    description: 'Era-filtered live trivia rounds with real-time guest scoring',
    stageMode: 'trivia',
    accent: 'from-fuchsia-500 to-purple-600',
  },
  {
    id: 'wheel',
    label: 'Fortune Prize Wheel',
    shortLabel: 'Prize Wheel',
    icon: '🎡',
    category: 'gameshow',
    description: 'Tiered venue prize wheel spins with singer & crowd selection',
    accent: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'competition',
    label: 'Vocal Contest Showcase',
    shortLabel: 'Vocal Contest',
    icon: '🏆',
    category: 'crowd',
    description: 'Multi-round judged vocal tournament, judges panel & prize rules',
    stageMode: 'competition',
    accent: 'from-violet-500 to-indigo-600',
  },
  {
    id: 'polls',
    label: 'Audience Live Polls',
    shortLabel: 'Live Polls',
    icon: '📊',
    category: 'crowd',
    description: 'Instant real-time audience voting with big-screen chart results',
    accent: 'from-sky-500 to-cyan-600',
  },
  {
    id: 'leaderboard',
    label: 'Live Leaderboard & Roster',
    shortLabel: 'Leaderboard',
    icon: '👑',
    category: 'stage',
    description: 'Full room standings, player scores & active guest roster',
    accent: 'from-amber-400 to-rose-500',
  },
];

const STAGE_MODE_OPTIONS: { id: RoomState['activeMode']; label: string; icon: string }[] = [
  { id: 'mixed', label: 'Mixed / Auto Stage', icon: '✨' },
  { id: 'trivia', label: 'Crowd Trivia Stage', icon: '🎯' },
  { id: 'speed_trap', label: 'Speed Trap Stage', icon: '⚡' },
  { id: 'balloons', label: '12 Balloons Stage', icon: '🎈' },
  { id: 'music_bingo', label: 'Singer Bingo Stage', icon: '🎰' },
  { id: 'competition', label: 'Vocal Contest Stage', icon: '🏆' },
  { id: 'karaoke', label: 'Karaoke Stage', icon: '🎤' },
];

const QUICK_SFX_DROPS: { id: SoundEffectTrigger['name']; label: string; emoji: string }[] = [
  { id: 'fanfare', label: 'Winner Fanfare', emoji: '🎺' },
  { id: 'cheer', label: 'Crowd Applause', emoji: '👏' },
  { id: 'drumroll', label: 'Drumroll Suspense', emoji: '🥁' },
  { id: 'ding', label: 'Correct Ding', emoji: '🔔' },
  { id: 'buzzer', label: 'Wrong Buzzer', emoji: '🚨' },
  { id: 'airhorn', label: 'Hype Airhorn', emoji: '📯' },
  { id: 'clock', label: 'Countdown Clock', emoji: '⏱️' },
  { id: 'scratch', label: 'Record Scratch', emoji: '💿' },
];

interface GameModeStudioProps {
  roomState: RoomState;
  currentUser: User | null;
  songQueue: SongRequest[];
  currentSong: SongRequest | null;
  leaderboard: PlayerScore[];
  triviaState: TriviaState;
  hostAnswerIndex?: number;
  activePoll?: RoomState['activePoll'];
  karaokeCompetition?: KaraokeCompetition;
  onSetMode: (mode: RoomState['activeMode']) => void;
  onSwitchMasterMode: (mode: LiveStreamMasterMode) => void;
  onTriggerSound: (sound: SoundEffectTrigger['name']) => void;
  onSetMicTalkover: (active: boolean) => void;
  onSetAnnouncement: (text: string, category: HostAnnouncement['category']) => void;
  onClearAnnouncement: () => void;
  onOpenVenueManager: () => void;
  onOpenMonthlyPrizes: () => void;
  onOpenPromotionsModal: () => void;
  onStartTriviaQuestion: (topic?: TriviaTopic, era?: EraTarget, questionId?: string) => void;
  onRevealTriviaAnswer: () => void;
  onNextTriviaRound: () => void;
  onResetTrivia: () => void;
  onSelectTriviaAnswer?: (optionIndex: number, timeElapsedMs: number) => void;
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
  onStartPoll?: (question: string, options: string[]) => void;
  onClosePoll?: () => void;
  onClearPoll?: () => void;
}

export const GameModeStudio: React.FC<GameModeStudioProps> = ({
  roomState,
  currentUser,
  songQueue,
  currentSong,
  leaderboard,
  triviaState,
  hostAnswerIndex,
  activePoll,
  karaokeCompetition,
  onSetMode,
  onSwitchMasterMode,
  onTriggerSound,
  onSetMicTalkover,
  onSetAnnouncement,
  onClearAnnouncement,
  onOpenVenueManager,
  onOpenMonthlyPrizes,
  onOpenPromotionsModal,
  onStartTriviaQuestion,
  onRevealTriviaAnswer,
  onNextTriviaRound,
  onResetTrivia,
  onSelectTriviaAnswer,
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
  onStartPoll,
  onClosePoll,
  onClearPoll,
}) => {
  const [activeScreen, setActiveScreen] = useState<GameModeScreen>('overview');
  const [openDropdown, setOpenDropdown] = useState<'games' | 'tools' | 'sfx' | null>(null);
  const [crowdEraFilter, setCrowdEraFilter] = useState<EraTarget>('all');
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [announcementCategory, setAnnouncementCategory] =
    useState<HostAnnouncement['category']>('trivia');
  const dropdownContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(event.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSelectScreen = (screenId: GameModeScreen, syncStageMode = true) => {
    setActiveScreen(screenId);
    setOpenDropdown(null);
    if (syncStageMode) {
      const meta = GAME_SCREENS.find((s) => s.id === screenId);
      if (meta?.stageMode) {
        onSetMode(meta.stageMode);
      }
    }
  };

  const handleSendAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = announcementDraft.trim();
    if (!trimmed) return;
    onSetAnnouncement(trimmed, announcementCategory);
    setAnnouncementDraft('');
  };

  const activeMeta = GAME_SCREENS.find((s) => s.id === activeScreen) || GAME_SCREENS[0];
  const bingoState = roomState.singerBingoJackpotState || roomState.singoBingoState;
  const isMicActive = Boolean(roomState.autopilotConfig?.talkoverDuckingActive);

  const getGameStatusSummary = (id: GameModeScreen): { label: string; isLive: boolean } => {
    switch (id) {
      case 'bingo': {
        const amount = bingoState?.pool?.currentPoolAmount ?? 0;
        const curr = bingoState?.pool?.poolCurrency || '$';
        return {
          label: bingoState?.status === 'jackpot_won'
            ? 'Prize Claimed'
            : `Pool ${curr}${amount.toFixed(0)}`,
          isLive: roomState.activeMode === 'music_bingo' || bingoState?.status === 'active',
        };
      }
      case 'speed_trap': {
        const st = roomState.speedTrapState;
        const isLive = Boolean(st && st.status !== 'idle');
        return {
          label: isLive ? `Round ${st?.roundNumber || 1} • ${st?.status}` : 'Ready to Launch',
          isLive,
        };
      }
      case 'balloons': {
        const bg = roomState.balloonGameState;
        const isLive = Boolean(bg && bg.status !== 'idle');
        return {
          label: isLive ? `${bg?.status.replace('_', ' ')}` : '12 Balloons Ready',
          isLive,
        };
      }
      case 'trivia': {
        const isLive = triviaState.status !== 'idle';
        return {
          label: isLive ? `Round ${triviaState.roundNumber} • ${triviaState.status}` : 'Ready for Q&A',
          isLive,
        };
      }
      case 'wheel': {
        const wg = roomState.wheelGameState;
        const isLive = Boolean(wg && wg.status !== 'idle');
        return {
          label: isLive ? `Spin ${wg?.status}` : 'Prize Wheel Ready',
          isLive,
        };
      }
      case 'competition': {
        const isLive = Boolean(karaokeCompetition && karaokeCompetition.status !== 'idle');
        return {
          label: karaokeCompetition
            ? `${karaokeCompetition.contestants.length} Entrants • ${karaokeCompetition.status}`
            : 'Setup Ready',
          isLive,
        };
      }
      case 'polls': {
        const isLive = activePoll?.status === 'active';
        return {
          label: isLive ? `Live Poll (${activePoll?.totalVotes || 0} votes)` : 'Create New Poll',
          isLive,
        };
      }
      case 'leaderboard':
        return {
          label: `${leaderboard.length} Ranked Players`,
          isLive: leaderboard.length > 0,
        };
      default:
        return { label: 'All Areas', isLive: true };
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* GAME MODE MASTER COMMAND HEADER & DROPDOWN MENUS */}
      <div
        ref={dropdownContainerRef}
        className="bg-neutral-900 border border-amber-500/30 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-3"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Left Identity & Room Telemetry */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-500 to-rose-600 flex items-center justify-center text-neutral-950 shadow-lg shadow-amber-500/25 shrink-0">
              <Gamepad2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-white font-display tracking-tight">
                  GAME SHOW COMMAND STUDIO
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase tracking-wider">
                  GAME MODE
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-neutral-400">
                <span>
                  Host: <strong className="text-amber-300">{currentUser?.username || roomState.hostName}</strong>
                </span>
                <span className="text-neutral-600">•</span>
                <button
                  type="button"
                  onClick={onOpenVenueManager}
                  className="inline-flex items-center gap-1 text-violet-300 hover:text-violet-200 font-semibold cursor-pointer"
                >
                  <Building2 className="w-3 h-3" />
                  <span>{roomState.activeVenue?.name || 'Venue Stage'}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-violet-950/70 border border-violet-500/30">
                    #{roomState.roomCode}
                  </span>
                </button>
                <span className="text-neutral-600">•</span>
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <Users className="w-3 h-3" />
                  {roomState.connectedClientsCount} Guests
                </span>
              </div>
            </div>
          </div>

          {/* Right Dropdown Command Menus */}
          <div className="flex flex-wrap items-center gap-2">
            {/* DROPDOWN 1: GAME SCREENS */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'games' ? null : 'games'))}
                className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition cursor-pointer border shadow-md ${
                  openDropdown === 'games'
                    ? 'bg-amber-500 text-neutral-950 border-amber-400 ring-2 ring-amber-400/40'
                    : 'bg-neutral-950 hover:bg-neutral-800 text-white border-amber-500/40'
                }`}
              >
                <span>{activeMeta.icon}</span>
                <span>Games: {activeMeta.shortLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    openDropdown === 'games' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openDropdown === 'games' && (
                <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 w-80 sm:w-96 bg-neutral-950 border-2 border-amber-500/40 rounded-3xl p-3.5 shadow-2xl z-50 space-y-3 max-h-[78vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>Switch Active Game Screen</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(null)}
                      className="text-neutral-500 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Overview button */}
                  <button
                    type="button"
                    onClick={() => handleSelectScreen('overview', false)}
                    className={`w-full text-left px-3 py-2.5 rounded-2xl text-xs flex items-center justify-between gap-2 transition cursor-pointer border ${
                      activeScreen === 'overview'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                        : 'bg-neutral-900/70 border-neutral-800 text-neutral-200 hover:bg-neutral-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <LayoutGrid className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-black text-white">All Games Command Center</div>
                        <div className="text-[10px] text-neutral-400 truncate">
                          Monitor &amp; launch all 7 games from one view
                        </div>
                      </div>
                    </div>
                    {activeScreen === 'overview' && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                  </button>

                  {/* Core Game Shows */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-1 block">
                      Interactive Game Shows
                    </span>
                    {GAME_SCREENS.filter((s) => s.category === 'gameshow').map((item) => {
                      const status = getGameStatusSummary(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectScreen(item.id, true)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                            activeScreen === item.id
                              ? 'bg-amber-500/20 border border-amber-400/60 text-white'
                              : 'hover:bg-neutral-900 text-neutral-200 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-base shrink-0">{item.icon}</span>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{item.label}</div>
                              <div className="text-[10px] text-neutral-400 truncate">{item.description}</div>
                            </div>
                          </div>
                          <span
                            className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                              status.isLive
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-neutral-900 text-neutral-400 border border-neutral-800'
                            }`}
                          >
                            {status.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Contests, Polls & Leaderboard */}
                  <div className="space-y-1 border-t border-neutral-800 pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-1 block">
                      Contests, Crowd Voting &amp; Standings
                    </span>
                    {GAME_SCREENS.filter((s) => s.category === 'crowd' || s.category === 'stage').map((item) => {
                      const status = getGameStatusSummary(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectScreen(item.id, true)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                            activeScreen === item.id
                              ? 'bg-amber-500/20 border border-amber-400/60 text-white'
                              : 'hover:bg-neutral-900 text-neutral-200 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-base shrink-0">{item.icon}</span>
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{item.label}</div>
                              <div className="text-[10px] text-neutral-400 truncate">{item.description}</div>
                            </div>
                          </div>
                          <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-lg bg-neutral-900 text-neutral-400 border border-neutral-800 shrink-0">
                            {status.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* DROPDOWN 2: SHOW & STAGE AREAS */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'tools' ? null : 'tools'))}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border shadow-md ${
                  openDropdown === 'tools'
                    ? 'bg-cyan-500 text-neutral-950 border-cyan-400'
                    : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-200 border-neutral-700'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                <span>Stage &amp; Areas</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    openDropdown === 'tools' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openDropdown === 'tools' && (
                <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 w-80 bg-neutral-950 border-2 border-neutral-700 rounded-3xl p-3.5 shadow-2xl z-50 space-y-3 max-h-[78vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-cyan-400">
                      Stage Display &amp; Workspace Areas
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(null)}
                      className="text-neutral-500 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Big Screen / Guest Phone Stage Mode */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-1 block">
                      Broadcast Stage Mode (TV &amp; Phones)
                    </span>
                    <div className="grid grid-cols-1 gap-1">
                      {STAGE_MODE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onSetMode(opt.id);
                            setOpenDropdown(null);
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                            roomState.activeMode === opt.id
                              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50'
                              : 'text-neutral-300 hover:bg-neutral-900 border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span>{opt.icon}</span>
                            <span>{opt.label}</span>
                          </span>
                          {roomState.activeMode === opt.id && (
                            <span className="text-[9px] font-mono font-black text-cyan-300 uppercase">LIVE</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Prizes & Venue Modals */}
                  <div className="space-y-1 border-t border-neutral-800 pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-1 block">
                      Prizes, Venues &amp; Sponsorships
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenMonthlyPrizes();
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-neutral-200 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      <span>Monthly Championship Prize Ladder</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenVenueManager();
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-neutral-200 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Building2 className="w-3.5 h-3.5 text-violet-400" />
                      <span>Venue Profiles &amp; Room Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPromotionsModal();
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-neutral-200 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Venue Promotions &amp; Prize Redemptions</span>
                    </button>
                  </div>

                  {/* Cross-Mode Switcher */}
                  <div className="space-y-1 border-t border-neutral-800 pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 px-1 block">
                      Switch Master Host Mode
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchMasterMode('venue');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-cyan-300 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Tv2 className="w-3.5 h-3.5" />
                      <span>Live Karaoke Venue Console</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchMasterMode('dj');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-emerald-300 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Disc3 className="w-3.5 h-3.5" />
                      <span>DJ Mode (Double Deck)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchMasterMode('livestream');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-fuchsia-300 hover:bg-neutral-900 flex items-center gap-2 cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>Live Stream (9:16 Studio)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* DROPDOWN 3: SOUND FX & STAGE ANNOUNCEMENT */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'sfx' ? null : 'sfx'))}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border shadow-md ${
                  openDropdown === 'sfx'
                    ? 'bg-fuchsia-600 text-white border-fuchsia-400'
                    : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-200 border-neutral-700'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-fuchsia-400" />
                <span>SFX &amp; Ticker</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    openDropdown === 'sfx' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openDropdown === 'sfx' && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-neutral-950 border-2 border-fuchsia-500/40 rounded-3xl p-4 shadow-2xl z-50 space-y-3">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-fuchsia-400">
                      Game Show SFX &amp; Big Screen Ticker
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(null)}
                      className="text-neutral-500 hover:text-white p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {QUICK_SFX_DROPS.map((fx) => (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => onTriggerSound(fx.id)}
                        className="px-2.5 py-2 rounded-xl bg-neutral-900 hover:bg-fuchsia-600/25 border border-neutral-800 hover:border-fuchsia-500/50 text-left text-xs font-bold text-neutral-200 flex items-center gap-2 transition cursor-pointer"
                      >
                        <span>{fx.emoji}</span>
                        <span className="truncate">{fx.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Quick Stage Ticker Announcement */}
                  <form onSubmit={handleSendAnnouncement} className="space-y-2 border-t border-neutral-800 pt-3">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                      <Megaphone className="w-3 h-3 text-amber-400" />
                      <span>Broadcast Stage Announcement</span>
                    </label>
                    <input
                      type="text"
                      value={announcementDraft}
                      onChange={(e) => setAnnouncementDraft(e.target.value)}
                      placeholder="e.g., Next Speed Trap round starts in 2 minutes!"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={announcementCategory}
                        onChange={(e) =>
                          setAnnouncementCategory(e.target.value as HostAnnouncement['category'])
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-neutral-200 focus:outline-none cursor-pointer"
                      >
                        <option value="trivia">Game / Trivia Alert</option>
                        <option value="general">General Announcement</option>
                        <option value="specials">Venue Special / Promo</option>
                        <option value="karaoke">Stage / Karaoke Callout</option>
                      </select>
                      <div className="flex items-center gap-1.5">
                        {roomState.activeAnnouncement && (
                          <button
                            type="button"
                            onClick={onClearAnnouncement}
                            className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black cursor-pointer"
                        >
                          Broadcast
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Mic Talkover Button */}
            <button
              type="button"
              onClick={() => onSetMicTalkover(!isMicActive)}
              className={`px-3 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer border ${
                isMicActive
                  ? 'bg-rose-600 text-white border-rose-400 shadow-md shadow-rose-600/30'
                  : 'bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border-neutral-700'
              }`}
              title="Duck music volume while announcing game questions or winners"
            >
              {isMicActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{isMicActive ? 'Mic Live' : 'Talkover'}</span>
            </button>
          </div>
        </div>

        {/* DIRECT QUICK-ACCESS BAR & NATIVE DROPDOWN SELECT */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800/80">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {GAME_SCREENS.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectScreen(item.id, item.id !== 'overview')}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? 'bg-amber-500 text-neutral-950 font-black shadow-sm'
                      : 'bg-neutral-950/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px] font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-neutral-400">Stage:</span>
              <span className="text-amber-300 font-bold uppercase">{roomState.activeMode}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE GAME SCREEN WORKSPACE */}
      {activeScreen === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* 8-Card Game Launchpad */}
          <div className="xl:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {GAME_SCREENS.filter((s) => s.id !== 'overview').map((game) => {
                const status = getGameStatusSummary(game.id);
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => handleSelectScreen(game.id, true)}
                    className="group text-left p-4 rounded-3xl bg-neutral-900 hover:bg-neutral-900/90 border border-neutral-800 hover:border-amber-500/50 transition shadow-lg flex flex-col justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${game.accent} flex items-center justify-center text-xl shadow-md shrink-0`}
                        >
                          {game.icon}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-black text-white group-hover:text-amber-300 transition truncate">
                            {game.label}
                          </h3>
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg ${
                              status.isLive
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-neutral-950 text-neutral-400 border border-neutral-800'
                            }`}
                          >
                            {status.label}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-amber-400 group-hover:translate-x-0.5 transition shrink-0">
                        Open →
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 leading-relaxed">{game.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Live Game Show Sidebar: Quick Ticker + Top Leaderboard */}
          <div className="xl:col-span-4 space-y-4">
            {/* Instant Stage Announcement Card */}
            <div className="p-4 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Stage Screen Ticker</span>
                </h3>
                {roomState.activeAnnouncement && (
                  <button
                    type="button"
                    onClick={onClearAnnouncement}
                    className="text-[10px] text-rose-400 hover:text-rose-300 font-bold underline cursor-pointer"
                  >
                    Clear Active
                  </button>
                )}
              </div>
              {roomState.activeAnnouncement && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 font-semibold">
                  Live: “{roomState.activeAnnouncement.text}”
                </div>
              )}
              <form onSubmit={handleSendAnnouncement} className="space-y-2">
                <input
                  type="text"
                  value={announcementDraft}
                  onChange={(e) => setAnnouncementDraft(e.target.value)}
                  placeholder="Push announcement to big screen & guest phones..."
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black transition cursor-pointer"
                >
                  Broadcast to Stage
                </button>
              </form>
            </div>

            {/* Live Room Leaderboard Preview */}
            <div className="p-4 rounded-3xl bg-neutral-900 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Live Standings</span>
                </h3>
                <button
                  type="button"
                  onClick={() => handleSelectScreen('leaderboard', false)}
                  className="text-[11px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Full Roster →
                </button>
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  No player scores yet. Launch Trivia, Speed Trap, or Singer Bingo to start scoring.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {leaderboard.slice(0, 6).map((player, idx) => (
                    <div
                      key={player.playerId}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-neutral-800 text-amber-300 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-white truncate">{player.username}</span>
                      </div>
                      <span className="font-mono font-bold text-amber-400 shrink-0">
                        {player.score.toLocaleString()} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeScreen === 'bingo' && (
        <SingerBingoJackpotHost
          state={bingoState}
          songQueue={songQueue}
          onUpdateState={(nextState) => {
            socketClient.send({
              type: 'UPDATE_SINGER_BINGO_JACKPOT',
              payload: nextState,
            });
          }}
          onAnnounceJackpotWinner={(winnerName, songTitle, amount) => {
            socketClient.send({
              type: 'ANNOUNCE_SINGER_BINGO_JACKPOT_WINNER',
              payload: { winnerName, songTitle, amount },
            });
          }}
        />
      )}

      {activeScreen === 'speed_trap' && roomState.speedTrapState && (
        <SpeedTrapHost
          speedTrapState={roomState.speedTrapState}
          onStartRound={onStartSpeedTrapRound || (() => {})}
          onStartQuestion={onStartSpeedTrapQuestion || (() => {})}
          onRevealAnswer={onRevealSpeedTrapAnswer || (() => {})}
          onNextQuestion={onNextSpeedTrapQuestion || (() => {})}
          onAdvanceRound={onAdvanceSpeedTrapRound || (() => {})}
          onResetGame={onResetSpeedTrapGame || (() => {})}
          onAddSong={onAddSpeedTrapSong || (() => {})}
        />
      )}

      {activeScreen === 'balloons' && roomState.balloonGameState && (
        <BalloonGameHost
          balloonGameState={roomState.balloonGameState}
          roomState={roomState}
          onSelectContestant={onSelectBalloonContestant || (() => {})}
          onChooseBalloon={onChooseBalloon || (() => {})}
          onOfferBarter={onOfferBalloonBarter || (() => {})}
          onAcceptBarter={onAcceptBalloonBarter || (() => {})}
          onKeepBalloon={onKeepBalloon || (() => {})}
          onTradeBalloon={onTradeBalloon || (() => {})}
          onRevealFinalBalloon={onRevealFinalBalloon || (() => {})}
          onUpdatePrizes={onUpdateBalloonPrizes || (() => {})}
          onResetGame={onResetBalloonGame || (() => {})}
        />
      )}

      {activeScreen === 'trivia' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8">
            <TriviaBoard
              triviaState={triviaState}
              leaderboard={leaderboard}
              currentUserId={currentUser?.id}
              isHost={true}
              selectedAnswerIndex={hostAnswerIndex}
              onSelectAnswer={onSelectTriviaAnswer}
              onStartQuestion={onStartTriviaQuestion}
              onRevealAnswer={onRevealTriviaAnswer}
              onNextRound={onNextTriviaRound}
              onResetTrivia={onResetTrivia}
              crowdEraFilter={crowdEraFilter}
              onEraFilterChange={setCrowdEraFilter}
            />
          </div>
          <div className="lg:col-span-4 bg-neutral-900 border border-neutral-800 rounded-3xl p-4 space-y-2.5">
            <span className="text-xs font-black uppercase text-neutral-400 tracking-wider block">
              Top Trivia Leaderboard
            </span>
            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {leaderboard.length === 0 ? (
                <p className="text-xs text-neutral-500 py-6 text-center">
                  Scores appear here live as guests answer questions.
                </p>
              ) : (
                leaderboard.slice(0, 12).map((player, idx) => (
                  <div
                    key={player.playerId}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded font-mono font-bold text-[10px] bg-neutral-800 text-neutral-300 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-white truncate">{player.username}</span>
                    </div>
                    <span className="font-mono font-bold text-fuchsia-400 shrink-0">
                      {player.score.toLocaleString()} pts
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeScreen === 'wheel' && (
        <WheelHostManager
          wheelState={roomState.wheelGameState}
          songQueue={songQueue}
          currentSong={currentSong}
          onStartWheelGame={onStartWheelGame || (() => {})}
          onChooseSpinner={onChooseWheelSpinner || (() => {})}
          onSpinWheel={onSpinWheel || (() => {})}
          onResetWheelGame={onResetWheelGame || (() => {})}
          onUpdatePrizes={onUpdateWheelPrizes}
        />
      )}

      {activeScreen === 'competition' && karaokeCompetition && (
        <KaraokeCompetitionHost
          competition={karaokeCompetition}
          currentUser={currentUser}
          onSetPerformer={onSetCompetitionPerformer || (() => {})}
          onUpdateStatus={onUpdateCompetitionStatus || (() => {})}
          onAssignJudge={onAssignCompetitionJudge || (() => {})}
          onAdvanceRound={onAdvanceCompetitionRound || (() => {})}
          onUpdatePrizes={onUpdateCompetitionPrizes || (() => {})}
          onUpdateRules={onUpdateCompetitionRules || (() => {})}
          onGenerateRules={onGenerateCompetitionRules || (() => {})}
          onAddContestant={onAddCompetitionContestant || (() => {})}
        />
      )}

      {activeScreen === 'polls' && (
        <div className="max-w-4xl mx-auto w-full">
          <HostPollController
            activePoll={activePoll || null}
            onStartPoll={onStartPoll || (() => {})}
            onClosePoll={onClosePoll || (() => {})}
            onClearPoll={onClearPoll || (() => {})}
          />
        </div>
      )}

      {activeScreen === 'leaderboard' && (
        <div className="max-w-4xl mx-auto w-full">
          <Leaderboard players={leaderboard} currentPlayerId={currentUser?.id} />
        </div>
      )}
    </div>
  );
};
