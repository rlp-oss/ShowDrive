import React, { useState, useEffect } from 'react';
import {
  SpeedTrapGameState,
  SpeedTrapSong,
  SpeedTrapQuestionType,
  SpeedTrapTeam,
} from '../types';
import {
  Zap,
  Play,
  RotateCcw,
  FastForward,
  Trophy,
  Users,
  Timer,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Radio,
  Flame,
  Globe,
  Calendar,
  Disc,
  Plus,
  Eye,
  Sparkles,
  ChevronRight,
  Shield,
  Layers,
} from 'lucide-react';

interface SpeedTrapHostProps {
  speedTrapState: SpeedTrapGameState;
  onStartRound: (roundNumber?: number, isFinalRound?: boolean, songId?: string) => void;
  onStartQuestion: (questionType: SpeedTrapQuestionType) => void;
  onRevealAnswer: () => void;
  onNextQuestion: () => void;
  onAdvanceRound: (nextRoundNumber?: number, isFinalRound?: boolean) => void;
  onResetGame: () => void;
  onAddSong: (song: SpeedTrapSong) => void;
}

export const SpeedTrapHost: React.FC<SpeedTrapHostProps> = ({
  speedTrapState,
  onStartRound,
  onStartQuestion,
  onRevealAnswer,
  onNextQuestion,
  onAdvanceRound,
  onResetGame,
  onAddSong,
}) => {
  const {
    status,
    roundNumber,
    totalRounds,
    isFinalRound,
    currentSong,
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
    songCatalog,
  } = speedTrapState;

  // Local real-time decaying points counter
  const [livePoints, setLivePoints] = useState<number>(startingPoints);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(durationSec);
  const [isAddSongModalOpen, setIsAddSongModalOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'control' | 'teams' | 'catalog'>('control');

  // New Song Form State
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newYear, setNewYear] = useState<number>(1985);
  const [newCountry, setNewCountry] = useState('United States');
  const [newGenre, setNewGenre] = useState('Pop / Rock');
  const [newTitleOpts, setNewTitleOpts] = useState(['', '', '']);
  const [newArtistOpts, setNewArtistOpts] = useState(['', '', '']);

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
    }, 80);

    return () => clearInterval(interval);
  }, [status, startedAt, endsAt, startingPoints, durationSec, decayPerSecond]);

  const correctSubmissions = submissions
    .filter((s) => s.isCorrect)
    .sort((a, b) => b.pointsAwarded - a.pointsAwarded);

  const sortedTeams = [...teams].sort((a, b) => b.totalScore - a.totalScore);
  const sortedPlayers = Object.entries(playerScores)
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => b.score - a.score);

  const handleCreateSongSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newArtist.trim()) return;

    const customSong: SpeedTrapSong = {
      id: 'st_cust_' + Date.now(),
      songTitle: newTitle.trim(),
      artist: newArtist.trim(),
      releaseYear: Number(newYear),
      countryOfOrigin: newCountry.trim(),
      genre: newGenre.trim(),
      songTitleOptions: [newTitle.trim(), ...newTitleOpts.filter(Boolean)].slice(0, 4),
      artistOptions: [newArtist.trim(), ...newArtistOpts.filter(Boolean)].slice(0, 4),
      yearOptions: [Number(newYear), Number(newYear) - 3, Number(newYear) + 2, Number(newYear) + 5],
      countryOptions: [newCountry.trim(), 'United Kingdom', 'Canada', 'Australia'],
    };

    onAddSong(customSong);
    setIsAddSongModalOpen(false);
    setNewTitle('');
    setNewArtist('');
  };

  return (
    <div className="space-y-6">
      {/* SPEED TRAP MASTER HEADER */}
      <div className="bg-neutral-900 border-2 border-amber-500/50 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-600 to-red-600 flex items-center justify-center text-white shadow-xl shadow-amber-500/30">
              <Zap className="w-7 h-7 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl md:text-2xl font-black text-white font-display">
                  SPEED TRAP GAME MASTER
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase tracking-wider animate-pulse">
                  {isFinalRound ? '🔥 GRAND FINALE' : `ROUND ${roundNumber} OF ${totalRounds}`}
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Name That Song • Real-Time Decaying Point Countdown ({isFinalRound ? '15,000 pts ↘ 15s' : '5,000 pts ↘ 10s'})
              </p>
            </div>
          </div>

          {/* Master Action Triggers */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onResetGame()}
              className="py-2 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold border border-neutral-700 transition cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Game
            </button>

            <button
              onClick={() => onAdvanceRound(roundNumber + 1, roundNumber + 1 >= totalRounds)}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition shadow-md cursor-pointer flex items-center gap-1.5"
            >
              <FastForward className="w-3.5 h-3.5" /> Next Round
            </button>

            <button
              onClick={() => onStartRound(roundNumber, isFinalRound)}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black font-black text-xs uppercase tracking-wider transition shadow-lg shadow-amber-500/20 cursor-pointer flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-black" /> Launch Track
            </button>
          </div>
        </div>

        {/* Sub-tabs: Control Deck / Teams / Catalog */}
        <div className="flex items-center gap-2 mt-5 pt-3 border-t border-neutral-800 overflow-x-auto">
          <button
            onClick={() => setActiveSubTab('control')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeSubTab === 'control'
                ? 'bg-amber-500 text-black shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            🎮 Live Question Console
          </button>
          <button
            onClick={() => setActiveSubTab('teams')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'teams'
                ? 'bg-amber-500 text-black shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Table Teams ({teams.length})
          </button>
          <button
            onClick={() => setActiveSubTab('catalog')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'catalog'
                ? 'bg-amber-500 text-black shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Disc className="w-3.5 h-3.5" /> Song Vault ({songCatalog.length})
          </button>
        </div>
      </div>

      {activeSubTab === 'control' ? (
        <div className="space-y-6">
          {/* LIVE COUNTDOWN & POINT POOL BANNER */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Real-Time Decaying Points Gauge (5 cols) */}
            <div className="md:col-span-5 bg-neutral-950 border-2 border-amber-500/60 rounded-3xl p-5 shadow-xl flex flex-col justify-between text-center space-y-3">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span className="font-bold uppercase tracking-wider flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-400" /> Decaying Point Pool
                </span>
                <span className="font-mono text-amber-300">
                  -{decayPerSecond} pts/sec
                </span>
              </div>

              <div>
                <span className="text-4xl md:text-5xl font-mono font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-400">
                  {status === 'question_active' ? livePoints.toLocaleString() : startingPoints.toLocaleString()} PTS
                </span>
                <span className="block text-xs text-neutral-400 mt-1">
                  Speed decides score! Answer fast to claim maximum points!
                </span>
              </div>

              {/* Countdown Progress Bar */}
              <div className="space-y-1">
                <div className="w-full bg-neutral-800 h-3 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      secondsRemaining <= 3 ? 'bg-red-500' : 'bg-gradient-to-r from-amber-500 to-orange-500'
                    }`}
                    style={{
                      width: `${status === 'question_active' ? (secondsRemaining / durationSec) * 100 : 100}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                  <span>⏱️ Time Remaining:</span>
                  <span className={`font-black ${secondsRemaining <= 3 ? 'text-red-400 animate-pulse' : 'text-white'}`}>
                    {status === 'question_active' ? `${secondsRemaining}s` : `${durationSec}s`} / {durationSec}s
                  </span>
                </div>
              </div>
            </div>

            {/* Current Song & Question Controller (7 cols) */}
            <div className="md:col-span-7 bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Active Track:</span>
                  <span className="text-sm font-black text-white">
                    "{currentSong?.songTitle}" by {currentSong?.artist}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold uppercase">
                  {currentSong?.genre}
                </span>
              </div>

              {/* Category Step Selectors */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  onClick={() => onStartQuestion('song_title')}
                  className={`p-2.5 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                    currentQuestionType === 'song_title' && status === 'question_active'
                      ? 'bg-amber-500 text-black border-amber-400 shadow-md font-black'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <Disc className="w-3.5 h-3.5 mx-auto mb-1 text-cyan-400" />
                  1. Song Title
                </button>

                <button
                  onClick={() => onStartQuestion('artist')}
                  className={`p-2.5 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                    currentQuestionType === 'artist' && status === 'question_active'
                      ? 'bg-amber-500 text-black border-amber-400 shadow-md font-black'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 mx-auto mb-1 text-fuchsia-400" />
                  2. Artist Name
                </button>

                <button
                  onClick={() => onStartQuestion('release_year')}
                  className={`p-2.5 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                    !isFinalRound ? 'opacity-40' : ''
                  } ${
                    currentQuestionType === 'release_year' && status === 'question_active'
                      ? 'bg-amber-500 text-black border-amber-400 shadow-md font-black'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                  }`}
                  title={!isFinalRound ? 'Final Round Feature' : 'Name Release Year'}
                >
                  <Calendar className="w-3.5 h-3.5 mx-auto mb-1 text-emerald-400" />
                  3. Year {isFinalRound ? '(Finals)' : '🔒'}
                </button>

                <button
                  onClick={() => onStartQuestion('country_of_origin')}
                  className={`p-2.5 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                    !isFinalRound ? 'opacity-40' : ''
                  } ${
                    currentQuestionType === 'country_of_origin' && status === 'question_active'
                      ? 'bg-amber-500 text-black border-amber-400 shadow-md font-black'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                  }`}
                  title={!isFinalRound ? 'Final Round Feature' : 'Name Origin Country'}
                >
                  <Globe className="w-3.5 h-3.5 mx-auto mb-1 text-amber-400" />
                  4. Country {isFinalRound ? '(Finals)' : '🔒'}
                </button>
              </div>

              {/* Host Control Action Row */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-800">
                <button
                  onClick={() => onRevealAnswer()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider transition shadow-md cursor-pointer flex items-center justify-center gap-2"
                >
                  <Eye className="w-4 h-4" /> Reveal Answer
                </button>

                <button
                  onClick={() => onNextQuestion()}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs uppercase tracking-wider transition border border-neutral-700 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Advance Step</span> <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* ACTIVE MULTIPLE CHOICE BOARD WITH ANSWER KEY (Host View) */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                Question Multiple Choice Options • Correct Answer Highlighted for Host
              </span>
              <span className="text-xs font-mono font-bold text-amber-400">
                Submissions: {submissions.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {currentQuestionOptions.map((opt, idx) => {
                const isCorrect = String(opt).toLowerCase() === String(correctAnswer).toLowerCase();
                const letter = ['A', 'B', 'C', 'D'][idx] || '';

                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-2 ${
                      isCorrect
                        ? 'bg-emerald-950/60 border-emerald-500/80 text-emerald-200 ring-2 ring-emerald-500/30'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 ${
                          isCorrect ? 'bg-emerald-500 text-black' : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="text-xs font-bold truncate">{String(opt)}</span>
                    </div>

                    {isCorrect && (
                      <span className="text-[10px] font-black uppercase text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded shrink-0">
                        Correct
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* LIVE FASTEST RESPONDERS FEED */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Live Question Speed Leaderboard
            </h4>

            {correctSubmissions.length > 0 ? (
              <div className="space-y-2">
                {correctSubmissions.map((sub, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between p-3 rounded-2xl border text-xs ${
                      i === 0
                        ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-neutral-800 font-mono font-bold flex items-center justify-center text-[10px] shrink-0">
                        #{i + 1}
                      </span>
                      <span className="font-extrabold text-white truncate">{sub.username}</span>
                      {sub.teamId && (
                        <span className="text-[10px] text-neutral-500 font-mono hidden sm:inline">
                          ({teams.find((t) => t.id === sub.teamId)?.name || 'Team'})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-cyan-400 text-xs">
                        {(sub.timeElapsedMs / 1000).toFixed(2)}s
                      </span>
                      <span className="font-mono font-black text-amber-400 text-sm">
                        +{sub.pointsAwarded.toLocaleString()} pts
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 italic py-2 text-center">
                Waiting for contestant submissions... Point decay is rolling!
              </p>
            )}
          </div>
        </div>
      ) : activeSubTab === 'teams' ? (
        /* TABLE TEAMS MANAGEMENT & STANDINGS */
        <div className="space-y-6">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white font-display">
                  Table Teams &amp; Combined Group Scores
                </h3>
                <p className="text-xs text-neutral-400">
                  Up to 4 people per team • Total team score combines all members' speeds
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 px-3 py-1 rounded-xl border border-amber-500/30">
                {teams.length} Active Teams
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sortedTeams.map((team, rank) => (
                <div
                  key={team.id}
                  className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className={`w-7 h-7 rounded-xl font-mono font-black text-xs flex items-center justify-center ${
                        rank === 0 ? 'bg-amber-400 text-black' : rank === 1 ? 'bg-slate-300 text-black' : 'bg-neutral-800 text-neutral-300'
                      }`}>
                        #{rank + 1}
                      </span>
                      <div>
                        <h4 className="text-sm font-extrabold text-white">{team.name}</h4>
                        {team.tableNumber && (
                          <span className="text-[10px] text-neutral-500 font-mono">
                            📍 {team.tableNumber}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-base font-mono font-black text-amber-400">
                      {team.totalScore.toLocaleString()} pts
                    </span>
                  </div>

                  <div className="space-y-1 pt-2 border-t border-neutral-900">
                    <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                      Team Members ({team.members.length}/4 Max):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {team.members.map((m) => (
                        <span
                          key={m.playerId}
                          className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 flex items-center gap-1.5"
                        >
                          <span className="font-bold text-white">{m.username}</span>
                          <span className="text-[10px] font-mono text-amber-300">
                            ({m.score.toLocaleString()} pts)
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* SPEED TRAP SONG VAULT */
        <div className="space-y-6">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white font-display">
                  Speed Trap Song Catalog ({songCatalog.length} Songs)
                </h3>
                <p className="text-xs text-neutral-400">
                  Curated across classic rock, synthwave, 80s/90s pop, and stadium anthems
                </p>
              </div>

              <button
                onClick={() => setIsAddSongModalOpen(true)}
                className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Song
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {songCatalog.map((song) => (
                <div
                  key={song.id}
                  className={`p-4 rounded-2xl border transition space-y-2 ${
                    currentSong?.id === song.id
                      ? 'bg-neutral-950 border-amber-500 ring-2 ring-amber-500/20'
                      : 'bg-neutral-950 border-neutral-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-amber-400 font-bold">
                      {song.releaseYear} • {song.countryOfOrigin}
                    </span>
                    <span className="text-[10px] font-semibold text-neutral-400 bg-neutral-900 px-2 py-0.5 rounded">
                      {song.genre}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-black text-white truncate">"{song.songTitle}"</h4>
                    <span className="text-xs text-neutral-400 block truncate">{song.artist}</span>
                  </div>

                  <button
                    onClick={() => onStartRound(roundNumber, isFinalRound, song.id)}
                    className="w-full py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-amber-300 font-bold text-[10px] uppercase tracking-wider transition cursor-pointer"
                  >
                    Select As Active
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD SONG MODAL */}
      {isAddSongModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <h3 className="text-lg font-black text-white font-display">
              Add Song to Speed Trap Vault
            </h3>

            <form onSubmit={handleCreateSongSubmit} className="space-y-3">
              <div>
                <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                  Song Title (Correct Answer)
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Don’t Stop Believin’"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                  Artist Name (Correct Answer)
                </label>
                <input
                  type="text"
                  required
                  value={newArtist}
                  onChange={(e) => setNewArtist(e.target.value)}
                  placeholder="e.g. Journey"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                    Release Year
                  </label>
                  <input
                    type="number"
                    value={newYear}
                    onChange={(e) => setNewYear(Number(e.target.value))}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                    Country of Origin
                  </label>
                  <input
                    type="text"
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    placeholder="e.g. United States"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                  3 Distractor Song Titles
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      type="text"
                      placeholder={`Wrong Title ${idx + 1}`}
                      value={newTitleOpts[idx] || ''}
                      onChange={(e) => {
                        const copy = [...newTitleOpts];
                        copy[idx] = e.target.value;
                        setNewTitleOpts(copy);
                      }}
                      className="bg-neutral-950 border border-neutral-800 rounded-xl px-2 py-1.5 text-xs text-white"
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-neutral-400 block mb-1">
                  3 Distractor Artists
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      type="text"
                      placeholder={`Wrong Artist ${idx + 1}`}
                      value={newArtistOpts[idx] || ''}
                      onChange={(e) => {
                        const copy = [...newArtistOpts];
                        copy[idx] = e.target.value;
                        setNewArtistOpts(copy);
                      }}
                      className="bg-neutral-950 border border-neutral-800 rounded-xl px-2 py-1.5 text-xs text-white"
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsAddSongModalOpen(false)}
                  className="py-2 px-4 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 px-5 rounded-xl bg-amber-500 text-black text-xs font-black uppercase"
                >
                  Save Song
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
