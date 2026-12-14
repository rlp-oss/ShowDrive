import React, { useState, useEffect } from 'react';
import { RoomState } from '../types';
import {
  Zap,
  RotateCw,
  Volume2,
  Dices,
  Clock,
  Calendar,
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  Settings,
  HelpCircle,
  X,
  Trophy,
} from 'lucide-react';
import { soundEngine } from '../utils/audio';
import { socketClient } from '../services/socket';

interface QuickLaunchToolbarProps {
  roomState: RoomState;
  onStartTriviaQuestion: () => void;
  onStartWheelGame: () => void;
  onSetMode: (mode: RoomState['activeMode']) => void;
  setActiveHostTab: (tab: any) => void;
}

export interface GameOption {
  id: string;
  name: string;
  icon: string;
  description: string;
  modeKey: RoomState['activeMode'];
  launchAction: (
    onStartTrivia: () => void,
    onStartWheel: () => void,
    onSetMode: (m: RoomState['activeMode']) => void,
    setActiveTab: (t: string) => void
  ) => void;
}

const VENUE_GAMES: GameOption[] = [
  {
    id: 'trivia',
    name: 'Crowd Trivia Challenge',
    icon: '⚡',
    description: '4-Choice fast-paced demographic crowd trivia',
    modeKey: 'trivia',
    launchAction: (onStartTrivia, _w, _m, setActiveTab) => {
      onStartTrivia();
      setActiveTab('overview');
    },
  },
  {
    id: 'wheel',
    name: 'Singer Fortune Wheel',
    icon: '🎡',
    description: 'Random singer wheel selector for bar tab prizes',
    modeKey: 'mixed',
    launchAction: (_t, onStartWheel, _m, setActiveTab) => {
      onStartWheel();
      setActiveTab('wheel');
    },
  },
  {
    id: 'balloons',
    name: '12 Virtual Balloons',
    icon: '🎈',
    description: 'High-stakes venue points barter & balloon pop game',
    modeKey: 'balloons',
    launchAction: (_t, _w, onSetMode, setActiveTab) => {
      onSetMode('balloons');
      setActiveTab('balloons');
    },
  },
  {
    id: 'speed_trap',
    name: 'Speed Trap Music Game',
    icon: '⚡',
    description: 'Decaying points countdown & song recognition blitz',
    modeKey: 'speed_trap',
    launchAction: (_t, _w, onSetMode, setActiveTab) => {
      onSetMode('speed_trap');
      setActiveTab('speed_trap');
    },
  },
  {
    id: 'music_bingo',
    name: 'Singer Bingo Jackpot',
    icon: '🎵',
    description: '5x5 daubing bingo card matrix with audio stings & jackpot rewards',
    modeKey: 'music_bingo',
    launchAction: (_t, _w, onSetMode, setActiveTab) => {
      onSetMode('music_bingo');
      setActiveTab('music_bingo');
    },
  },
  {
    id: 'competition',
    name: 'Vocal Championship',
    icon: '🎤',
    description: 'Official judged karaoke tournament with crowd ratings',
    modeKey: 'competition',
    launchAction: (_t, _w, onSetMode, setActiveTab) => {
      onSetMode('competition');
      setActiveTab('competition');
    },
  },
];

export const QuickLaunchToolbar: React.FC<QuickLaunchToolbarProps> = ({
  roomState,
  onStartTriviaQuestion,
  onStartWheelGame,
  onSetMode,
  setActiveHostTab,
}) => {
  const [isClockModalOpen, setIsClockModalOpen] = useState(false);
  const [isDiceModalOpen, setIsDiceModalOpen] = useState(false);
  const [isRolling, setIsRolling] = useState(false);
  const [rolledGame, setRolledGame] = useState<GameOption | null>(null);
  const [diceFace, setDiceFace] = useState(1);

  // Venue Time ticker
  const offsetMs = roomState.venueTimeOffsetMs || 0;
  const [venueNow, setVenueNow] = useState(new Date(Date.now() + offsetMs));

  useEffect(() => {
    const timer = setInterval(() => {
      setVenueNow(new Date(Date.now() + (roomState.venueTimeOffsetMs || 0)));
    }, 1000);
    return () => clearInterval(timer);
  }, [roomState.venueTimeOffsetMs]);

  const playedGames = roomState.playedGamesToday || [];
  const remainingPool = VENUE_GAMES.filter((g) => !playedGames.includes(g.id));

  // Handle Venue Time Offset Adjustment
  const handleAdjustOffset = (additionalMs: number) => {
    const newOffset = offsetMs + additionalMs;
    socketClient.send({
      type: 'SET_VENUE_TIME_OFFSET',
      payload: { offsetMs: newOffset },
    });
    soundEngine.play('ding');
  };

  const handleResetOffset = () => {
    socketClient.send({
      type: 'SET_VENUE_TIME_OFFSET',
      payload: { offsetMs: 0 },
    });
    soundEngine.play('ding');
  };

  // Roll Random Dice Game Selector
  const handleRollDice = () => {
    if (isRolling) return;
    setIsRolling(true);
    setRolledGame(null);
    soundEngine.play('drumroll');

    let pool = remainingPool;
    // Auto reset pool if all games played
    if (pool.length === 0) {
      socketClient.send({ type: 'RESET_PLAYED_GAMES', payload: {} });
      pool = VENUE_GAMES;
    }

    let ticks = 0;
    const interval = setInterval(() => {
      ticks++;
      setDiceFace(Math.floor(Math.random() * 6) + 1);
      soundEngine.play('wheel_tick');

      if (ticks >= 18) {
        clearInterval(interval);
        const selected = pool[Math.floor(Math.random() * pool.length)];
        setRolledGame(selected);
        setIsRolling(false);
        soundEngine.play('fanfare');

        // Record as played
        socketClient.send({
          type: 'RECORD_PLAYED_GAME',
          payload: { gameId: selected.id },
        });
      }
    }, 100);
  };

  const handleResetPlayedGames = () => {
    socketClient.send({ type: 'RESET_PLAYED_GAMES', payload: {} });
    soundEngine.play('ding');
  };

  const handleLaunchChosenGame = (game: GameOption) => {
    game.launchAction(
      onStartTriviaQuestion,
      onStartWheelGame,
      onSetMode,
      setActiveHostTab
    );
    setIsDiceModalOpen(false);
  };

  // Format Venue Date & Time
  const dateFormatted = venueNow.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeFormatted = venueNow.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const isShifted = offsetMs !== 0;
  const shiftedHours = Math.round(offsetMs / (1000 * 60 * 60) * 10) / 10;

  return (
    <div className="bg-neutral-900 border-2 border-neutral-800 rounded-3xl p-3.5 shadow-2xl space-y-3 relative">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* LEFT: VENUE CALENDAR & ADJUSTABLE CLOCK */}
        <div className="flex items-center gap-2.5 bg-neutral-950 p-2 sm:p-2.5 rounded-2xl border border-neutral-800">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-black font-black shadow-md shrink-0">
            <Clock className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-xs font-bold text-white font-mono truncate">
                {dateFormatted}
              </span>
              {isShifted && (
                <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono font-bold border border-amber-500/30">
                  {shiftedHours > 0 ? `+${shiftedHours}h` : `${shiftedHours}h`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-sm font-black text-amber-300 font-mono leading-none">
                {timeFormatted}
              </span>
              <button
                onClick={() => setIsClockModalOpen(true)}
                className="text-[10px] font-bold text-neutral-400 hover:text-white underline cursor-pointer"
                title="Adjust Venue Clock Time"
              >
                Set Venue Time
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: QUICK LAUNCH BUTTONS */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Quick Launch Trivia */}
          <button
            onClick={() => onStartTriviaQuestion()}
            className="py-2 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white font-bold text-xs shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            title="Launch Question Immediately"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>Trivia</span>
          </button>

          {/* Quick Launch Wheel */}
          <button
            onClick={() => {
              onStartWheelGame();
              setActiveHostTab('wheel');
            }}
            className="py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-extrabold text-xs shadow-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            title="Launch Fortune Wheel Game"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Wheel</span>
          </button>

          {/* Top 3 SFX Quick Trigger Buttons */}
          <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
            <button
              onClick={() => soundEngine.play('airhorn')}
              className="py-1.5 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Air Horn Sound Drop"
            >
              🎺 <span className="hidden lg:inline">Horn</span>
            </button>
            <button
              onClick={() => soundEngine.play('cheer')}
              className="py-1.5 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 font-bold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Crowd Applause Cheer"
            >
              👏 <span className="hidden lg:inline">Cheer</span>
            </button>
            <button
              onClick={() => soundEngine.play('scratch')}
              className="py-1.5 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-fuchsia-300 font-bold text-xs flex items-center gap-1 transition cursor-pointer"
              title="Vinyl Scratch Drop"
            >
              💿 <span className="hidden lg:inline">Scratch</span>
            </button>
          </div>

          {/* RANDOM DICE ROLL BUTTON */}
          <button
            onClick={() => {
              setIsDiceModalOpen(true);
              if (rolledGame === null) handleRollDice();
            }}
            className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 hover:from-purple-500 hover:to-cyan-400 text-white font-black text-xs shadow-lg shadow-purple-600/30 flex items-center gap-1.5 transition active:scale-95 cursor-pointer animate-pulse"
          >
            <Dices className="w-4 h-4" />
            <span>Roll Random Game</span>
            <span className="px-1.5 py-0.2 rounded bg-black/40 text-[9px] font-mono font-bold">
              {remainingPool.length}/{VENUE_GAMES.length} Left
            </span>
          </button>
        </div>
      </div>

      {/* VENUE TIME ADJUSTMENT MODAL */}
      {isClockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-neutral-900 border-2 border-amber-500/50 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 relative">
            <button
              onClick={() => setIsClockModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center font-black text-2xl">
                ⏱️
              </div>
              <div>
                <h3 className="text-lg font-black text-white font-display">
                  Venue Clock &amp; Calendar Time
                </h3>
                <p className="text-xs text-neutral-400">
                  Safely adjust the crowd-facing venue clock without altering laptop hardware settings.
                </p>
              </div>
            </div>

            {/* Current Venue Time Display */}
            <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 text-center space-y-1">
              <span className="text-xs uppercase font-bold text-neutral-500 block">
                Active Venue Time
              </span>
              <div className="text-2xl font-black font-mono text-amber-300">
                {timeFormatted}
              </div>
              <div className="text-xs font-bold text-neutral-400 font-mono">
                {dateFormatted}
              </div>
            </div>

            {/* Quick Adjustment Presets */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-400 block">
                Shift Venue Time:
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleAdjustOffset(-3600000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  -1 Hour
                </button>
                <button
                  onClick={() => handleAdjustOffset(-1800000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  -30 Mins
                </button>
                <button
                  onClick={() => handleAdjustOffset(-900000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  -15 Mins
                </button>
                <button
                  onClick={() => handleAdjustOffset(900000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  +15 Mins
                </button>
                <button
                  onClick={() => handleAdjustOffset(1800000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  +30 Mins
                </button>
                <button
                  onClick={() => handleAdjustOffset(3600000)}
                  className="py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 font-bold text-xs transition cursor-pointer border border-neutral-700"
                >
                  +1 Hour
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-neutral-800 flex items-center justify-between">
              <button
                onClick={handleResetOffset}
                className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset to Real Hardware Time
              </button>

              <button
                onClick={() => setIsClockModalOpen(false)}
                className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-black transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RANDOM GAME DICE ROLLER MODAL */}
      {isDiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-neutral-900 border-2 border-purple-500/60 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-6 relative overflow-hidden">
            <button
              onClick={() => setIsDiceModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1">
              <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-black uppercase tracking-wider">
                🎲 Fair Random Game Picker
              </span>
              <h3 className="text-2xl font-black text-white font-display">
                Random Night Game Roller
              </h3>
              <p className="text-xs text-neutral-400">
                Games are played without repeating. Played games are removed from the pool until all 6 are cycled!
              </p>
            </div>

            {/* ANIMATED DICE GRAPHIC */}
            <div className="p-6 rounded-2xl bg-neutral-950 border border-neutral-800 text-center space-y-4">
              <div
                className={`w-20 h-20 mx-auto rounded-3xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-cyan-500 text-white font-black text-4xl flex items-center justify-center shadow-2xl shadow-purple-600/40 border-2 border-white/20 transition-all ${
                  isRolling ? 'animate-bounce scale-110 rotate-12' : ''
                }`}
              >
                {isRolling ? (
                  <span>🎲</span>
                ) : rolledGame ? (
                  <span>{rolledGame.icon}</span>
                ) : (
                  <span>🎲</span>
                )}
              </div>

              {rolledGame && !isRolling && (
                <div className="space-y-1 animate-fadeIn">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                    🎉 ROLLED GAME SELECTED!
                  </span>
                  <h4 className="text-xl font-black text-white font-display">
                    {rolledGame.name}
                  </h4>
                  <p className="text-xs text-neutral-300 max-w-xs mx-auto">
                    {rolledGame.description}
                  </p>

                  <button
                    onClick={() => handleLaunchChosenGame(rolledGame)}
                    className="mt-3 py-3 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-neutral-950 font-black text-sm shadow-xl shadow-emerald-500/30 flex items-center gap-2 mx-auto transition active:scale-95 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>LAUNCH {rolledGame.name.toUpperCase()} NOW!</span>
                  </button>
                </div>
              )}
            </div>

            {/* NIGHT GAMES TRACKER MATRIX (6 GAMES) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Game Pool Cycle ({VENUE_GAMES.length - remainingPool.length}/{VENUE_GAMES.length} Played)
                </span>
                <button
                  onClick={handleResetPlayedGames}
                  className="text-[10px] font-bold text-purple-400 hover:text-purple-300 underline cursor-pointer"
                >
                  Reset Game History
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {VENUE_GAMES.map((game) => {
                  const isPlayed = playedGames.includes(game.id);
                  const isSelected = rolledGame?.id === game.id;

                  return (
                    <div
                      key={game.id}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        isSelected
                          ? 'bg-purple-600/30 border-purple-400 ring-2 ring-purple-500/50'
                          : isPlayed
                          ? 'bg-neutral-950/60 border-neutral-800 text-neutral-500 opacity-60'
                          : 'bg-neutral-950 border-neutral-800 text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base">{game.icon}</span>
                        {isPlayed ? (
                          <span className="text-[9px] font-bold text-neutral-500 uppercase flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3 text-neutral-500" /> Played
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold text-emerald-400 uppercase">
                            In Pool
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold block truncate mt-1">
                        {game.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
              <button
                onClick={handleRollDice}
                disabled={isRolling}
                className="py-2.5 px-5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs shadow-lg flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Dices className="w-4 h-4" />
                <span>{isRolling ? 'Rolling Dice...' : 'Roll Dice Again'}</span>
              </button>

              <button
                onClick={() => setIsDiceModalOpen(false)}
                className="py-2.5 px-4 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
