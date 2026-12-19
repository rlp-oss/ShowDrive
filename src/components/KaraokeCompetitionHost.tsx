import React, { useState } from 'react';
import {
  KaraokeCompetition,
  CompetitionJudge,
  CompetitionRound,
  ContestantEntry,
  CompetitionPrize,
  CompetitionRules,
  CompetitionStatus,
  User,
} from '../types';
import {
  Trophy,
  Mic2,
  Users,
  Award,
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  ChevronRight,
  Flame,
  FileText,
  Send,
  Edit2,
  Check,
  Star,
  Plus,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

interface KaraokeCompetitionHostProps {
  competition: KaraokeCompetition;
  currentUser: User | null;
  onSetPerformer: (contestantId: string | null) => void;
  onUpdateStatus: (status: CompetitionStatus) => void;
  onAssignJudge: (judgeNumber: number, userId?: string, username?: string, title?: string) => void;
  onAdvanceRound: (roundIndex: number, advancedContestantIds: string[]) => void;
  onUpdatePrizes: (prizes: CompetitionPrize[]) => void;
  onUpdateRules: (text: string, shareWithEntrants?: boolean) => void;
  onGenerateRules: (style?: 'tournament' | 'lounge' | 'battle') => void;
  onAddContestant: (singerId: string, singerName: string, songTitle: string, artist: string, vocalGenre: string) => void;
}

export const KaraokeCompetitionHost: React.FC<KaraokeCompetitionHostProps> = ({
  competition,
  currentUser,
  onSetPerformer,
  onUpdateStatus,
  onAssignJudge,
  onAdvanceRound,
  onUpdatePrizes,
  onUpdateRules,
  onGenerateRules,
  onAddContestant,
}) => {
  const [activeTab, setActiveTab] = useState<'performer' | 'roster' | 'judges' | 'rounds' | 'prizes' | 'rules'>('performer');

  // Rules Box State
  const [ruleText, setRuleText] = useState(competition?.rules?.text || '');
  const [selectedRulePreset, setSelectedRulePreset] = useState<'tournament' | 'lounge' | 'battle'>('tournament');
  const [rulesCopied, setRulesCopied] = useState(false);

  // Prize Editing State
  const [isEditingPrizes, setIsEditingPrizes] = useState(false);
  const [editedPrizes, setEditedPrizes] = useState<CompetitionPrize[]>(competition?.prizes || []);

  // Add Contestant Form State
  const [newSingerName, setNewSingerName] = useState('');
  const [newSongTitle, setNewSongTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newVocalGenre, setNewVocalGenre] = useState(competition?.availableGenres?.[0] || 'Pop / Dance Anthems');
  const [isAddContestantOpen, setIsAddContestantOpen] = useState(false);

  // Sync rule text if updated from backend
  React.useEffect(() => {
    if (competition?.rules?.text) {
      setRuleText(competition.rules.text);
    }
  }, [competition?.rules?.text]);

  const {
    title,
    status,
    currentRoundIndex = 0,
    rounds = [],
    availableGenres = [],
    contestants = [],
    currentPerformerId,
    judges = [],
    scoringWeight = { judgePercent: 60, crowdPercent: 40 },
    prizes = [],
    rules,
  } = competition;

  const currentRound = rounds[currentRoundIndex] || rounds[0];
  const activeContestant = contestants.find((c) => c.id === currentPerformerId);

  // Filter contestants for current round or all
  const roundContestants = contestants.filter((c) => c.roundNumber === currentRound?.roundNumber);
  const sortedByScore = [...contestants].sort((a, b) => b.finalCombinedScore - a.finalCombinedScore);

  const handlePrizeChange = (index: number, field: keyof CompetitionPrize, value: string) => {
    const updated = [...editedPrizes];
    updated[index] = { ...updated[index], [field]: value };
    setEditedPrizes(updated);
  };

  const handleSavePrizes = () => {
    onUpdatePrizes(editedPrizes);
    setIsEditingPrizes(false);
  };

  const handleSaveAndShareRules = (share: boolean) => {
    onUpdateRules(ruleText, share);
    if (share) {
      soundEngine.play('fanfare');
    }
  };

  const handleCreateContestant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSingerName.trim() || !newSongTitle.trim()) return;

    const singerId = 'contestant_' + Math.floor(Math.random() * 90000 + 10000);
    onAddContestant(singerId, newSingerName.trim(), newSongTitle.trim(), newArtist.trim() || 'Various', newVocalGenre);

    setNewSingerName('');
    setNewSongTitle('');
    setNewArtist('');
    setIsAddContestantOpen(false);
    soundEngine.play('ding');
  };

  const handleAutoAdvance = () => {
    if (!currentRound) return;
    const count = currentRound.advanceCount || 3;
    const topIds = [...roundContestants]
      .sort((a, b) => b.finalCombinedScore - a.finalCombinedScore)
      .slice(0, count)
      .map((c) => c.id);

    if (topIds.length === 0) {
      alert('No contestants available in this round to advance.');
      return;
    }

    if (window.confirm(`Advance top ${topIds.length} contestants to Round ${currentRound.roundNumber + 1}?`)) {
      onAdvanceRound(currentRoundIndex, topIds);
      soundEngine.play('fanfare');
    }
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-neutral-800">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-rose-500/30">
            <Trophy className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white font-display">
                {title || 'SHOWDRIVE VOCAL CHAMPIONSHIP'}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase tracking-wider">
                TOURNAMENT MODE
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Round {currentRound?.roundNumber || 1}: <strong className="text-fuchsia-400">{currentRound?.name}</strong> • Vocal Genre: <strong className="text-amber-300">{currentRound?.vocalGenre}</strong>
            </p>
          </div>
        </div>

        {/* Global Tournament Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800 text-xs">
            <span className="text-[10px] uppercase font-bold text-neutral-500 px-2">Status:</span>
            {(['idle', 'round_active', 'performer_live', 'judging_open', 'completed'] as const).map((st) => (
              <button
                key={st}
                onClick={() => onUpdateStatus(st)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold capitalize transition cursor-pointer ${
                  status === st
                    ? 'bg-rose-600 text-white shadow-md'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <button
            onClick={() => setIsAddContestantOpen(!isAddContestantOpen)}
            className="py-2 px-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-black text-xs font-bold flex items-center gap-1.5 shadow-md hover:from-amber-400 hover:to-orange-400 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Contestant
          </button>
        </div>
      </div>

      {/* QUICK ADD CONTESTANT DRAWER */}
      {isAddContestantOpen && (
        <form onSubmit={handleCreateContestant} className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Register On-Stage Contestant
            </h4>
            <span className="text-[10px] text-neutral-400">Enters into Round {currentRound?.roundNumber}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              placeholder="Singer / Stage Name"
              value={newSingerName}
              onChange={(e) => setNewSingerName(e.target.value)}
              required
              className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500"
            />
            <input
              type="text"
              placeholder="Song Title"
              value={newSongTitle}
              onChange={(e) => setNewSongTitle(e.target.value)}
              required
              className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500"
            />
            <input
              type="text"
              placeholder="Original Artist"
              value={newArtist}
              onChange={(e) => setNewArtist(e.target.value)}
              className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500"
            />
            <select
              value={newVocalGenre}
              onChange={(e) => setNewVocalGenre(e.target.value)}
              className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {availableGenres.map((genre) => (
                <option key={genre} value={genre}>
                  {genre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsAddContestantOpen(false)}
              className="py-1.5 px-3 rounded-xl bg-neutral-800 text-xs text-neutral-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="py-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow"
            >
              Enroll Contestant
            </button>
          </div>
        </form>
      )}

      {/* SUB-TABS NAVIGATION */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold border-b border-neutral-800">
        <button
          onClick={() => setActiveTab('performer')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'performer' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Mic2 className="w-3.5 h-3.5 text-rose-400" /> Center Stage &amp; Live Scoring
          {activeContestant && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />}
        </button>
        <button
          onClick={() => setActiveTab('roster')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'roster' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-amber-400" /> Contestants ({contestants.length})
        </button>
        <button
          onClick={() => setActiveTab('judges')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'judges' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Award className="w-3.5 h-3.5 text-fuchsia-400" /> 5-Judge Panel
        </button>
        <button
          onClick={() => setActiveTab('rounds')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'rounds' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <ChevronRight className="w-3.5 h-3.5 text-cyan-400" /> Rounds &amp; Vocal Genres
        </button>
        <button
          onClick={() => setActiveTab('prizes')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'prizes' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Prizes ({prizes.length})
        </button>
        <button
          onClick={() => setActiveTab('rules')}
          className={`py-2 px-3.5 rounded-xl flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'rules' ? 'bg-neutral-800 text-white border border-neutral-700' : 'text-neutral-400 hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-purple-400" /> Rule Generation Box
          {rules?.sharedWithEntrants && (
            <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[9px]">Shared</span>
          )}
        </button>
      </div>

      {/* TAB 1: CENTER STAGE & LIVE SCORING MONITOR */}
      {activeTab === 'performer' && (
        <div className="space-y-6">
          {activeContestant ? (
            <div className="p-6 rounded-3xl bg-gradient-to-br from-rose-950/40 via-neutral-950 to-neutral-900 border-2 border-rose-500/50 shadow-2xl space-y-6">
              {/* Contestant Spotlight Card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-3xl shadow-xl shadow-rose-500/30">
                    🎤
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-black uppercase tracking-wider">
                        NOW ON STAGE • ROUND {activeContestant.roundNumber}
                      </span>
                      <span className="text-xs text-neutral-400 font-semibold">
                        Genre: {activeContestant.vocalGenre}
                      </span>
                    </div>
                    <h3 className="text-2xl font-black text-white font-display mt-0.5">
                      {activeContestant.singerName}
                    </h3>
                    <p className="text-sm text-neutral-300">
                      "{activeContestant.songTitle}" by {activeContestant.artist}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right bg-neutral-900 px-4 py-2.5 rounded-2xl border border-neutral-800">
                    <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                      Total Combined Score
                    </span>
                    <span className="text-3xl font-black font-mono text-amber-400">
                      {activeContestant.finalCombinedScore}
                      <span className="text-xs text-neutral-500 font-sans font-normal"> / 100</span>
                    </span>
                  </div>

                  <button
                    onClick={() => onSetPerformer(null)}
                    className="py-2.5 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold transition cursor-pointer"
                  >
                    Clear Center Stage
                  </button>
                </div>
              </div>

              {/* REAL-TIME DUAL SCORING MONITOR (60% OFFICIAL JUDGES + 40% ANONYMOUS CROWD) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Official Judges Section (60%) */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-fuchsia-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        Official Judges ({scoringWeight.judgePercent}%)
                      </h4>
                    </div>
                    <span className="text-sm font-black font-mono text-fuchsia-400">
                      {activeContestant.judgeScoreAverage.toFixed(1)} / 10.0
                    </span>
                  </div>

                  {/* 5 Judges Status Strip */}
                  <div className="space-y-2 pt-1">
                    {judges.map((judge) => {
                      const score = activeContestant.judgeScores[judge.id];
                      return (
                        <div
                          key={judge.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-neutral-950/70 border border-neutral-800 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-neutral-800 text-[10px] font-bold flex items-center justify-center text-neutral-300">
                              J{judge.judgeNumber}
                            </span>
                            <span className="font-bold text-neutral-200">
                              {judge.name} {judge.assignedUsername ? `(@${judge.assignedUsername})` : ''}
                            </span>
                          </div>

                          {score ? (
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-neutral-400">
                                P:{score.pitch} T:{score.tone} S:{score.stagePresence} C:{score.songChoice}
                              </span>
                              <span className="font-mono font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                                {score.average.toFixed(1)} ★
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-neutral-500 italic">Waiting for score...</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Anonymous Crowd Poll Section (40%) */}
                <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-cyan-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        Anonymous Crowd Rating ({scoringWeight.crowdPercent}%)
                      </h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-neutral-400 font-mono">
                        {activeContestant.crowdVotesCount} {activeContestant.crowdVotesCount === 1 ? 'vote' : 'votes'}
                      </span>
                      <span className="text-sm font-black font-mono text-cyan-400">
                        {activeContestant.crowdScoreAverage.toFixed(1)} / 10.0
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Crowd Energy Gauge:</span>
                      <span className="font-bold text-cyan-300">
                        {activeContestant.crowdScoreAverage >= 8.5
                          ? '🔥 Electric Crowd Standing Ovation!'
                          : activeContestant.crowdScoreAverage >= 7.0
                          ? '👏 Strong Audience Reception'
                          : '🎵 Warming Up The Room'}
                      </span>
                    </div>

                    {/* Gauge bar */}
                    <div className="w-full bg-neutral-800 h-3 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 via-blue-500 to-fuchsia-500 transition-all duration-500"
                        style={{ width: `${Math.min(100, (activeContestant.crowdScoreAverage / 10) * 100)}%` }}
                      />
                    </div>

                    <p className="text-[11px] text-neutral-400">
                      Audience members rate anonymously via the Guest Mobile Console. Identities remain strictly private.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-3xl bg-neutral-950/60 border-2 border-dashed border-neutral-800 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-rose-400 mx-auto">
                <Mic2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-white">No Performer on Center Stage</h3>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                Select a contestant from the queue below to send them to the main stage and open official judging and anonymous crowd ratings!
              </p>
            </div>
          )}

          {/* Quick Performer Selection Carousel */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-neutral-400">
                Round {currentRound?.roundNumber} Contestants Ready For Stage
              </h4>
              <span className="text-xs text-neutral-500">
                {roundContestants.length} in this round
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {roundContestants.map((contestant) => {
                const isPerforming = contestant.id === currentPerformerId;
                return (
                  <div
                    key={contestant.id}
                    className={`p-3.5 rounded-2xl border transition ${
                      isPerforming
                        ? 'bg-rose-950/40 border-rose-500 ring-2 ring-rose-500/50 shadow-lg'
                        : 'bg-neutral-950/70 border-neutral-800 hover:border-neutral-700'
                    } flex flex-col justify-between gap-3`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white truncate">{contestant.singerName}</span>
                        <span className="px-1.5 py-0.2 rounded bg-neutral-800 text-[10px] text-amber-300 font-mono">
                          {contestant.finalCombinedScore} pts
                        </span>
                      </div>
                      <p className="text-xs text-neutral-300 truncate mt-0.5">"{contestant.songTitle}"</p>
                      <span className="text-[10px] text-neutral-500 block">{contestant.artist} • {contestant.vocalGenre}</span>
                    </div>

                    <button
                      onClick={() => onSetPerformer(contestant.id)}
                      className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isPerforming
                          ? 'bg-rose-600 text-white'
                          : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                      }`}
                    >
                      <Play className="w-3 h-3" />
                      {isPerforming ? 'Currently Performing' : 'Send to Center Stage'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FULL CONTESTANT ROSTER & STANDINGS */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Contestant Standings &amp; Scoreboard</h3>
              <p className="text-xs text-neutral-400">Sorted by 60% Judge + 40% Crowd Combined Score</p>
            </div>

            <button
              onClick={handleAutoAdvance}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" /> Advance Top {currentRound?.advanceCount || 3} to Next Round
            </button>
          </div>

          <div className="space-y-2">
            {sortedByScore.map((contestant, index) => {
              const rank = index + 1;
              const isPerforming = contestant.id === currentPerformerId;

              return (
                <div
                  key={contestant.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl border transition gap-3 ${
                    isPerforming
                      ? 'bg-rose-950/40 border-rose-500/80 shadow-md'
                      : rank <= 3
                      ? 'bg-neutral-950/80 border-amber-500/30'
                      : 'bg-neutral-950/50 border-neutral-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                        rank === 1
                          ? 'bg-amber-400 text-black shadow-md shadow-amber-400/30'
                          : rank === 2
                          ? 'bg-slate-300 text-black'
                          : rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-neutral-800 text-neutral-400'
                      }`}
                    >
                      {rank}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white truncate">{contestant.singerName}</span>
                        <span className="px-1.5 py-0.2 rounded bg-neutral-800 text-[9px] text-neutral-400">
                          R{contestant.roundNumber}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                          {contestant.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-300 truncate">
                        "{contestant.songTitle}" by {contestant.artist}
                      </p>
                      <span className="text-[10px] text-neutral-500">{contestant.vocalGenre}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-800">
                    <div className="text-right text-xs">
                      <span className="text-neutral-400 block text-[10px]">Judges (60%)</span>
                      <span className="font-mono font-bold text-fuchsia-400">
                        {contestant.judgeScoreAverage.toFixed(1)} / 10
                      </span>
                    </div>

                    <div className="text-right text-xs">
                      <span className="text-neutral-400 block text-[10px]">Crowd (40%)</span>
                      <span className="font-mono font-bold text-cyan-400">
                        {contestant.crowdScoreAverage.toFixed(1)} / 10 ({contestant.crowdVotesCount}v)
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-base font-black font-mono text-amber-400 block">
                        {contestant.finalCombinedScore}
                      </span>
                      <span className="text-[9px] text-neutral-500 uppercase font-bold">Total Pts</span>
                    </div>

                    <button
                      onClick={() => onSetPerformer(contestant.id)}
                      className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {isPerforming ? 'On Stage' : 'Cue Up'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: 5 OFFICIAL JUDGES SETUP */}
      {activeTab === 'judges' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Official 5-Judge Panel Assignment</h3>
              <p className="text-xs text-neutral-400">
                Judges sign into their mobile console and receive an official rubric sheet (Pitch, Tone, Stage Presence, Song Choice)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 text-xs font-bold">
              {judges.filter((j) => j.isAssigned).length} of 5 Assigned
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {judges.map((judge) => (
              <div
                key={judge.id}
                className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-indigo-600 flex items-center justify-center text-white font-black text-sm shrink-0 shadow">
                    J{judge.judgeNumber}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-white truncate">{judge.name}</h4>
                      {judge.isAssigned ? (
                        <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[9px] font-bold">
                          Assigned
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded-full bg-neutral-800 text-neutral-400 text-[9px]">
                          Unassigned
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-400">{judge.title}</p>
                    {judge.assignedUsername && (
                      <p className="text-[11px] text-fuchsia-300 font-medium">
                        Device Linked: @{judge.assignedUsername}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => {
                      const name = prompt(`Enter Judge #${judge.judgeNumber} Display Name:`, judge.name);
                      if (name) {
                        const title = prompt(`Enter Judge #${judge.judgeNumber} Title:`, judge.title);
                        onAssignJudge(judge.judgeNumber, undefined, undefined, title || judge.title);
                      }
                    }}
                    className="py-1 px-2.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-300 font-medium transition cursor-pointer"
                  >
                    Edit Info
                  </button>
                  <button
                    onClick={() => {
                      const username = prompt(`Link Judge #${judge.judgeNumber} to Guest Username:`, judge.assignedUsername || '');
                      if (username !== null) {
                        onAssignJudge(judge.judgeNumber, username ? `user_${username}` : undefined, username || undefined);
                      }
                    }}
                    className="py-1 px-2.5 rounded-lg bg-fuchsia-950 hover:bg-fuchsia-900 border border-fuchsia-500/40 text-xs text-fuchsia-300 font-bold transition cursor-pointer"
                  >
                    {judge.assignedUsername ? 'Reassign' : 'Link Player'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ROUNDS & VOCAL GENRES */}
      {activeTab === 'rounds' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Tournament Rounds &amp; Vocal Genres</h3>
              <p className="text-xs text-neutral-400">Multi-stage progression with advancing cutoffs</p>
            </div>
            <button
              onClick={handleAutoAdvance}
              className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer"
            >
              Advance Round <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {rounds.map((rnd, idx) => {
              const isCurrent = idx === currentRoundIndex;
              return (
                <div
                  key={rnd.roundNumber}
                  className={`p-4 rounded-2xl border transition ${
                    isCurrent
                      ? 'bg-cyan-950/40 border-cyan-500/80 ring-2 ring-cyan-500/30'
                      : 'bg-neutral-950/70 border-neutral-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-xl bg-neutral-800 text-xs font-black flex items-center justify-center text-white">
                        R{rnd.roundNumber}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-white">{rnd.name}</h4>
                          {isCurrent && (
                            <span className="px-2 py-0.2 rounded-full bg-cyan-500 text-black text-[9px] font-black uppercase">
                              Active Round
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-300">{rnd.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="px-2.5 py-1 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-semibold text-amber-300">
                        Genre: {rnd.vocalGenre}
                      </span>
                      <span className="text-xs font-mono text-neutral-400">
                        Top {rnd.advanceCount} Advance
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: HOST PRIZE CUSTOMIZER */}
      {activeTab === 'prizes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Competition Prizes</h3>
              <p className="text-xs text-neutral-400">Customizable rewards for 1st, 2nd, 3rd, and Crowd Favorite</p>
            </div>

            {!isEditingPrizes ? (
              <button
                onClick={() => setIsEditingPrizes(true)}
                className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-neutral-200 border border-neutral-700 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5 text-amber-400" /> Edit Contest Prizes
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditingPrizes(false)}
                  className="py-1 px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-400 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePrizes}
                  className="py-1 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center gap-1 transition cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Save Prizes
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {prizes.map((pz, idx) => (
              <div
                key={pz.place}
                className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 flex items-start gap-3.5"
              >
                <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-2xl shrink-0 shadow">
                  {pz.icon}
                </div>

                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-400">
                      Est. Value: {pz.valueEstimate}
                    </span>
                    <span className="text-[10px] font-bold text-amber-400 uppercase">
                      Place #{pz.place}
                    </span>
                  </div>

                  {isEditingPrizes ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editedPrizes[idx]?.title || ''}
                        onChange={(e) => handlePrizeChange(idx, 'title', e.target.value)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white"
                        placeholder="Prize Title"
                      />
                      <input
                        type="text"
                        value={editedPrizes[idx]?.reward || ''}
                        onChange={(e) => handlePrizeChange(idx, 'reward', e.target.value)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white"
                        placeholder="Reward details"
                      />
                      <input
                        type="text"
                        value={editedPrizes[idx]?.valueEstimate || ''}
                        onChange={(e) => handlePrizeChange(idx, 'valueEstimate', e.target.value)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1 text-xs text-white"
                        placeholder="Value estimate ($...)"
                      />
                    </div>
                  ) : (
                    <>
                      <h4 className="text-sm font-black text-white">{pz.title}</h4>
                      <p className="text-xs text-amber-300 font-semibold">{pz.reward}</p>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: RULE GENERATION BOX & BROADCAST SHARING */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-purple-400" />
                Rule Generation Box
              </h3>
              <p className="text-xs text-neutral-400">
                Generate, edit, and restructure rules. Share them instantly to all entrant screens!
              </p>
            </div>

            {/* Presets */}
            <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
              <span className="text-[10px] text-neutral-500 font-bold uppercase pl-2">Preset:</span>
              {(['tournament', 'lounge', 'battle'] as const).map((style) => (
                <button
                  key={style}
                  onClick={() => {
                    setSelectedRulePreset(style);
                    onGenerateRules(style);
                  }}
                  className={`py-1 px-2.5 rounded-lg text-xs font-bold capitalize transition cursor-pointer ${
                    selectedRulePreset === style
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          {/* Editable Textarea for Rules */}
          <div className="relative">
            <textarea
              rows={12}
              value={ruleText}
              onChange={(e) => setRuleText(e.target.value)}
              className="w-full font-mono text-xs text-neutral-200 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 focus:ring-2 focus:ring-purple-500 focus:outline-none leading-relaxed"
              placeholder="Write or generate official rules here..."
            />
          </div>

          {/* Broadcast / Share Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-neutral-950 border border-purple-500/30">
            <div className="flex items-center gap-2 text-xs text-neutral-300">
              <span className={`w-2.5 h-2.5 rounded-full ${rules?.sharedWithEntrants ? 'bg-emerald-400' : 'bg-neutral-600'}`} />
              <span>
                Status: {rules?.sharedWithEntrants ? (
                  <strong className="text-emerald-400">Shared with all connected entrants &amp; audience</strong>
                ) : (
                  <strong className="text-neutral-400">Draft mode (not broadcasted yet)</strong>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSaveAndShareRules(false)}
                className="py-2 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold transition cursor-pointer"
              >
                Save Draft
              </button>
              <button
                onClick={() => handleSaveAndShareRules(true)}
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-rose-600 hover:from-purple-500 hover:to-rose-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-purple-600/30 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Broadcast &amp; Share to Entrants
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
