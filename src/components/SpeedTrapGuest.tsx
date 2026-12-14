import React, { useState, useEffect } from 'react';
import {
  SpeedTrapGameState,
  SpeedTrapQuestionType,
  SpeedTrapTeam,
} from '../types';
import {
  Zap,
  Timer,
  CheckCircle2,
  XCircle,
  Users,
  Trophy,
  Flame,
  Globe,
  Calendar,
  Disc,
  UserPlus,
  LogOut,
  Sparkles,
} from 'lucide-react';

interface SpeedTrapGuestProps {
  speedTrapState: SpeedTrapGameState;
  guestPlayerId: string;
  guestUsername: string;
  onSubmitAnswer: (questionType: SpeedTrapQuestionType, selectedOption: string | number, timeElapsedMs: number) => void;
  onCreateTeam: (teamName: string, tableNumber?: string) => void;
  onJoinTeam: (teamId: string) => void;
  onLeaveTeam: (teamId: string) => void;
}

export const SpeedTrapGuest: React.FC<SpeedTrapGuestProps> = ({
  speedTrapState,
  guestPlayerId,
  guestUsername,
  onSubmitAnswer,
  onCreateTeam,
  onJoinTeam,
  onLeaveTeam,
}) => {
  const {
    status,
    roundNumber,
    isFinalRound,
    currentQuestionType,
    currentQuestionOptions,
    correctAnswer,
    startedAt,
    endsAt,
    durationSec,
    startingPoints,
    decayPerSecond,
    submissions,
    teams,
    playerScores,
  } = speedTrapState;

  // Real-time ticking points
  const [livePoints, setLivePoints] = useState<number>(startingPoints);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(durationSec);
  const [selectedOption, setSelectedOption] = useState<string | number | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [lockedScore, setLockedScore] = useState<number | null>(null);

  // Team creation form
  const [isCreatingTeam, setIsCreatingTeam] = useState<boolean>(false);
  const [newTeamName, setNewTeamName] = useState<string>('');
  const [newTableNumber, setNewTableNumber] = useState<string>('');
  const [viewMode, setViewMode] = useState<'play' | 'teams'>('play');

  // Check if player has already submitted for current question
  useEffect(() => {
    const existing = submissions.find(
      (s) => s.playerId === guestPlayerId && s.questionType === currentQuestionType
    );
    if (existing) {
      setHasSubmitted(true);
      setSelectedOption(existing.selectedOption);
      setLockedScore(existing.pointsAwarded);
    } else {
      setHasSubmitted(false);
      setSelectedOption(null);
      setLockedScore(null);
    }
  }, [submissions, guestPlayerId, currentQuestionType, startedAt]);

  // Live timer tick
  useEffect(() => {
    if (status !== 'question_active') {
      setLivePoints(startingPoints);
      setSecondsRemaining(durationSec);
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const elapsedMs = Math.max(0, now - startedAt);
      const elapsedSec = elapsedMs / 1000;
      const remSec = Math.max(0, Math.ceil((endsAt - now) / 1000));
      setSecondsRemaining(remSec);

      const calculated = Math.max(250, Math.round(startingPoints - elapsedSec * decayPerSecond));
      setLivePoints(calculated);
    }, 70);

    return () => clearInterval(interval);
  }, [status, startedAt, endsAt, startingPoints, durationSec, decayPerSecond]);

  const handleOptionClick = (opt: string | number) => {
    if (hasSubmitted || status !== 'question_active') return;

    const timeElapsedMs = Math.max(100, Date.now() - startedAt);
    setSelectedOption(opt);
    setHasSubmitted(true);

    const isCorrect = String(opt).trim().toLowerCase() === String(correctAnswer).trim().toLowerCase();
    const elapsedSec = Math.min(durationSec, timeElapsedMs / 1000);
    const points = isCorrect ? Math.max(250, Math.round(startingPoints - elapsedSec * decayPerSecond)) : 0;
    setLockedScore(points);

    onSubmitAnswer(currentQuestionType, opt, timeElapsedMs);
  };

  const handleCreateTeamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    onCreateTeam(newTeamName.trim(), newTableNumber.trim() || undefined);
    setNewTeamName('');
    setNewTableNumber('');
    setIsCreatingTeam(false);
  };

  const myTeam = teams.find((t) => t.members.some((m) => m.playerId === guestPlayerId));
  const myPlayerStats = playerScores[guestPlayerId];

  const getQuestionLabel = () => {
    switch (currentQuestionType) {
      case 'song_title':
        return '🎵 NAME THAT SONG TITLE';
      case 'artist':
        return '🎤 NAME THE ARTIST';
      case 'release_year':
        return '📅 WHAT YEAR WAS THIS RELEASED?';
      case 'country_of_origin':
        return '🌍 WHERE DOES THIS ARTIST ORIGINATE?';
      default:
        return '⚡ SPEED TRAP GUESS';
    }
  };

  const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

  return (
    <div className="space-y-4">
      {/* TOP STATUS BAR: Round & Team Tag */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
          <span className="font-black text-amber-400 uppercase tracking-wider">
            SPEED TRAP {isFinalRound ? '• GRAND FINALE' : `• ROUND ${roundNumber}`}
          </span>
        </div>

        {myTeam ? (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-neutral-400 font-bold">Team:</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-extrabold border border-amber-500/40 text-[11px]">
              {myTeam.name} ({myTeam.totalScore.toLocaleString()} pts)
            </span>
          </div>
        ) : (
          <button
            onClick={() => setViewMode(viewMode === 'teams' ? 'play' : 'teams')}
            className="text-[10px] font-bold text-amber-400 hover:text-white underline"
          >
            + Join Table Team
          </button>
        )}
      </div>

      {/* VIEW TOGGLE BUTTONS */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setViewMode('play')}
          className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer text-center ${
            viewMode === 'play'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black shadow-md'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          ⚡ Live Speed Play
        </button>
        <button
          onClick={() => setViewMode('teams')}
          className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer text-center flex items-center justify-center gap-1.5 ${
            viewMode === 'teams'
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black shadow-md'
              : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" /> Table Teams ({teams.length})
        </button>
      </div>

      {viewMode === 'play' ? (
        <div className="space-y-4">
          {/* DECAYING POINT TICKER & TIMER */}
          <div className="bg-gradient-to-b from-neutral-900 to-neutral-950 border-2 border-amber-500/70 rounded-3xl p-5 shadow-2xl text-center space-y-2">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-extrabold uppercase tracking-widest text-amber-400 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> Live Decaying Point Pool
              </span>
              <span className="font-mono font-bold text-neutral-300">
                ⏱️ {secondsRemaining}s left
              </span>
            </div>

            {/* Giant Live Decreasing Points */}
            <div className="py-2">
              <span className="text-5xl md:text-6xl font-mono font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400 drop-shadow">
                {status === 'question_active' && !hasSubmitted
                  ? livePoints.toLocaleString()
                  : lockedScore !== null
                  ? `+${lockedScore.toLocaleString()}`
                  : startingPoints.toLocaleString()}{' '}
                <span className="text-2xl text-amber-400 font-sans">PTS</span>
              </span>
              <span className="block text-[11px] text-neutral-400 mt-1 font-semibold">
                {hasSubmitted
                  ? lockedScore && lockedScore > 0
                    ? '🎉 Score locked in with speed bonus!'
                    : 'Locked in! Answer will be revealed shortly.'
                  : `Losing ${decayPerSecond} pts every 1 second • Tap fast!`}
              </span>
            </div>

            {/* Visual Countdown Bar */}
            <div className="w-full bg-neutral-800 h-2.5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${
                  secondsRemaining <= 3 ? 'bg-red-500' : 'bg-gradient-to-r from-amber-500 to-orange-500'
                }`}
                style={{
                  width: `${status === 'question_active' ? (secondsRemaining / durationSec) * 100 : 100}%`,
                }}
              />
            </div>
          </div>

          {/* QUESTION PROMPT CARD */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 text-center">
            <span className="text-xs font-black uppercase tracking-wider text-amber-300">
              {getQuestionLabel()}
            </span>
            <p className="text-xs text-neutral-400 mt-0.5">
              Listen to the track on stage and tap your choice below!
            </p>
          </div>

          {/* 4 MULTIPLE CHOICE TARGETS (Responsive, Big Touch Targets) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQuestionOptions.map((opt, idx) => {
              const isSelected = selectedOption === opt;
              const isRevealed = status === 'question_revealed';
              const isCorrect = String(opt).toLowerCase() === String(correctAnswer).toLowerCase();

              let btnStyle =
                'bg-neutral-900 border-neutral-800 text-white hover:border-neutral-700 active:scale-95';
              if (isSelected) {
                btnStyle = 'bg-amber-500/20 border-amber-400 text-amber-300 ring-2 ring-amber-400/50';
              }
              if (isRevealed) {
                if (isCorrect) {
                  btnStyle =
                    'bg-emerald-500/30 border-emerald-400 text-emerald-200 ring-4 ring-emerald-400/50 scale-[1.02]';
                } else if (isSelected && !isCorrect) {
                  btnStyle = 'bg-red-950/60 border-red-500 text-red-300 opacity-60';
                } else {
                  btnStyle = 'bg-neutral-950 border-neutral-900 text-neutral-600 opacity-40';
                }
              }

              return (
                <button
                  key={idx}
                  disabled={hasSubmitted || status !== 'question_active'}
                  onClick={() => handleOptionClick(opt)}
                  className={`p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer disabled:cursor-not-allowed ${btnStyle}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl font-black text-sm flex items-center justify-center shrink-0 ${
                        isRevealed && isCorrect
                          ? 'bg-emerald-500 text-black'
                          : isSelected
                          ? 'bg-amber-400 text-black'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="font-extrabold text-sm md:text-base truncate">
                      {String(opt)}
                    </span>
                  </div>

                  {isSelected && !isRevealed && (
                    <span className="text-[10px] font-black uppercase text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded shrink-0">
                      Locked In
                    </span>
                  )}

                  {isRevealed && isCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* MY PERSONAL SCORE STATS */}
          <div className="p-3.5 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] text-neutral-500 uppercase font-bold block">
                My Total Speed Trap Points
              </span>
              <span className="font-mono font-black text-amber-400 text-base">
                {myPlayerStats?.score?.toLocaleString() || 0} pts
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-neutral-500 uppercase font-bold block">Accuracy</span>
              <span className="font-mono text-neutral-300 font-bold">
                {myPlayerStats?.correctCount || 0} / {myPlayerStats?.answersCount || 0} Correct
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* TABLE TEAMS INTERACTIVE TAB */
        <div className="space-y-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white font-display">
                  Table Teams (Up to 4 People)
                </h3>
                <p className="text-[11px] text-neutral-400">
                  Scores from all 4 teammates combine automatically!
                </p>
              </div>

              {!myTeam && (
                <button
                  onClick={() => setIsCreatingTeam(!isCreatingTeam)}
                  className="py-1.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase transition cursor-pointer"
                >
                  {isCreatingTeam ? 'Cancel' : '+ Create Team'}
                </button>
              )}
            </div>

            {/* CREATE TEAM FORM */}
            {isCreatingTeam && !myTeam && (
              <form
                onSubmit={handleCreateTeamSubmit}
                className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 space-y-3 animate-fadeIn"
              >
                <div>
                  <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                    Team Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Table 4 Rockers"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                    Table Number (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Table #4 / High-Top #2"
                    value={newTableNumber}
                    onChange={(e) => setNewTableNumber(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black text-xs uppercase tracking-wider"
                >
                  Register Team &amp; Invite Table
                </button>
              </form>
            )}

            {/* MY CURRENT TEAM CARD */}
            {myTeam && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-neutral-950 to-orange-500/10 border border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[9px] font-black text-amber-400 uppercase tracking-wider block">
                      YOUR TABLE TEAM
                    </span>
                    <h4 className="text-sm font-black text-white">{myTeam.name}</h4>
                    {myTeam.tableNumber && (
                      <span className="text-[10px] text-neutral-500 font-mono">
                        📍 {myTeam.tableNumber}
                      </span>
                    )}
                  </div>

                  <div className="text-right">
                    <span className="text-base font-mono font-black text-amber-400">
                      {myTeam.totalScore.toLocaleString()} pts
                    </span>
                    <button
                      onClick={() => onLeaveTeam(myTeam.id)}
                      className="block text-[10px] text-red-400 hover:text-red-300 underline mt-0.5"
                    >
                      Leave Team
                    </button>
                  </div>
                </div>

                {/* Team Roster */}
                <div className="space-y-1.5 pt-2 border-t border-neutral-800">
                  <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                    Teammates ({myTeam.members.length}/4 Max):
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {myTeam.members.map((m) => (
                      <div
                        key={m.playerId}
                        className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-white truncate">{m.username}</span>
                        <span className="font-mono text-[10px] text-amber-300 font-bold shrink-0">
                          {m.score.toLocaleString()} pts
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* AVAILABLE TEAMS TO JOIN */}
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                All Venue Table Teams
              </span>

              {teams.map((t, idx) => {
                const isMember = t.members.some((m) => m.playerId === guestPlayerId);
                const isFull = t.members.length >= 4;

                return (
                  <div
                    key={t.id}
                    className="p-3 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-white truncate">{t.name}</span>
                        <span className="text-[10px] text-neutral-500 font-mono">
                          ({t.members.length}/4)
                        </span>
                      </div>
                      <span className="font-mono text-amber-400 font-bold text-[11px]">
                        {t.totalScore.toLocaleString()} pts
                      </span>
                    </div>

                    {!isMember && (
                      <button
                        disabled={isFull}
                        onClick={() => onJoinTeam(t.id)}
                        className={`py-1.5 px-3 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                          isFull
                            ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                            : 'bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700'
                        }`}
                      >
                        {isFull ? 'Full (4/4)' : 'Join Team'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
