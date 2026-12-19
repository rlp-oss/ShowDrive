import React, { useState } from 'react';
import {
  SingerBingoJackpotGameState,
  SingerBingoJackpotCell,
  SongRequest,
} from '../types';
import {
  checkJackpotPattern,
  INITIAL_SECRET_SONGS,
  buildDefaultMonthlyGrid,
} from '../data/singerBingoJackpotCatalog';
import {
  Sparkles,
  Trophy,
  DollarSign,
  PlusCircle,
  Eye,
  EyeOff,
  RefreshCw,
  Search,
  CheckCircle2,
  Calendar,
  Layers,
  Award,
  Music2,
  ChevronRight,
  Flame,
  Volume2,
} from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

interface SingerBingoJackpotHostProps {
  state?: SingerBingoJackpotGameState;
  songQueue?: SongRequest[];
  onUpdateState?: (nextState: SingerBingoJackpotGameState) => void;
  onAnnounceJackpotWinner?: (winnerName: string, songTitle: string, amount: number) => void;
}

export const SingerBingoJackpotHost: React.FC<SingerBingoJackpotHostProps> = ({
  state: controlledState,
  songQueue = [],
  onUpdateState,
  onAnnounceJackpotWinner,
}) => {
  // Local state if controlled state is not yet passed from parent
  const [internalState, setInternalState] = useState<SingerBingoJackpotGameState>(() => {
    return controlledState || {
      id: 'singer_bingo_jackpot_active',
      status: 'active',
      monthLabel: 'November 2026 Monthly Jackpot',
      seasonNumber: 11,
      pool: {
        seedAmount: 150,
        nightlyContribution: 25,
        currentPoolAmount: 450,
        nightsAccumulated: 12,
        poolCurrency: '$',
        targetPattern: 'any_line',
      },
      grid: buildDefaultMonthlyGrid(),
      totalSecretSongs: 24,
      blottedCount: 6,
      recentBlots: [],
      lastWinner: null,
      history: [],
      lastUpdated: Date.now(),
    };
  });

  const state = controlledState || internalState;

  const updateState = (updater: (prev: SingerBingoJackpotGameState) => SingerBingoJackpotGameState) => {
    const next = updater(state);
    setInternalState(next);
    onUpdateState?.(next);
  };

  const [activeTab, setActiveTab] = useState<'card' | 'sung_list' | 'settings' | 'history'>('card');
  const [privacyShield, setPrivacyShield] = useState(false); // Host privacy: hide titles from crowd
  const [selectedCell, setSelectedCell] = useState<SingerBingoJackpotCell | null>(null);
  const [singerNameInput, setSingerNameInput] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [isEditingPool, setIsEditingPool] = useState(false);
  const [poolInput, setPoolInput] = useState(state.pool.currentPoolAmount.toString());
  const [nightlyInput, setNightlyInput] = useState(state.pool.nightlyContribution.toString());
  const [seedInput, setSeedInput] = useState(state.pool.seedAmount.toString());
  const [patternInput, setPatternInput] = useState(state.pool.targetPattern);

  // Check pattern status in real-time
  const jackpotCheck = checkJackpotPattern(state.grid);

  // Handle Blotting a cell
  const handleBlotCell = (cellId: string, singerName?: string) => {
    const singer = singerName?.trim() || singerNameInput.trim() || 'Guest Singer';

    updateState((prev) => {
      const nextGrid = prev.grid.map((c) => {
        if (c.id === cellId) {
          return {
            ...c,
            isBlotted: true,
            blottedAt: Date.now(),
            blottedBySinger: singer,
            blottedBySongTitle: c.title,
          };
        }
        return c;
      });

      const cell = nextGrid.find((c) => c.id === cellId);
      const newRecentBlot = cell
        ? {
            cellId: cell.id,
            letter: cell.letter,
            songTitle: cell.title,
            artist: cell.artist,
            singerName: singer,
            timestamp: Date.now(),
          }
        : null;

      const newBlots = newRecentBlot ? [newRecentBlot, ...prev.recentBlots.slice(0, 19)] : prev.recentBlots;
      const blottedCount = nextGrid.filter((c) => c.isBlotted).length;

      soundEngine.play('ding');

      // Check if jackpot won
      const check = checkJackpotPattern(nextGrid);
      let status = prev.status;
      let lastWinner = prev.lastWinner;
      let history = prev.history;

      if (check.hasJackpot && prev.status !== 'jackpot_won') {
        status = 'jackpot_won';
        soundEngine.play('cheer');
        lastWinner = {
          id: `win_${Date.now()}`,
          singerName: singer,
          winningSongTitle: cell?.title || 'Winning Secret Song',
          winningSongArtist: cell?.artist || 'Artist',
          wonAt: Date.now(),
          pattern: check.pattern || 'line',
          jackpotAmount: prev.pool.currentPoolAmount,
          poolCurrency: prev.pool.poolCurrency,
          monthName: prev.monthLabel,
        };
        history = [lastWinner, ...history];
        onAnnounceJackpotWinner?.(singer, cell?.title || '', prev.pool.currentPoolAmount);
      }

      return {
        ...prev,
        status,
        grid: nextGrid,
        blottedCount,
        recentBlots: newBlots,
        lastWinner,
        history,
        lastUpdated: Date.now(),
      };
    });

    setSelectedCell(null);
    setSingerNameInput('');
  };

  // Handle Un-blotting a cell
  const handleUnblotCell = (cellId: string) => {
    updateState((prev) => {
      const nextGrid = prev.grid.map((c) => {
        if (c.id === cellId && !c.isFreeSpace) {
          return {
            ...c,
            isBlotted: false,
            blottedAt: undefined,
            blottedBySinger: undefined,
            blottedBySongTitle: undefined,
          };
        }
        return c;
      });

      return {
        ...prev,
        status: 'active',
        grid: nextGrid,
        blottedCount: nextGrid.filter((c) => c.isBlotted).length,
        recentBlots: prev.recentBlots.filter((b) => b.cellId !== cellId),
        lastUpdated: Date.now(),
      };
    });
    setSelectedCell(null);
  };

  // Add Nightly Contribution
  const handleAddNightlyContribution = () => {
    updateState((prev) => ({
      ...prev,
      pool: {
        ...prev.pool,
        currentPoolAmount: prev.pool.currentPoolAmount + prev.pool.nightlyContribution,
        nightsAccumulated: prev.pool.nightsAccumulated + 1,
      },
      lastUpdated: Date.now(),
    }));
    soundEngine.play('ding');
  };

  // Save Pool Settings
  const handleSavePoolConfig = () => {
    const cur = parseFloat(poolInput) || state.pool.currentPoolAmount;
    const nightly = parseFloat(nightlyInput) || state.pool.nightlyContribution;
    const seed = parseFloat(seedInput) || state.pool.seedAmount;

    updateState((prev) => ({
      ...prev,
      pool: {
        ...prev.pool,
        currentPoolAmount: cur,
        nightlyContribution: nightly,
        seedAmount: seed,
        targetPattern: patternInput as any,
      },
      lastUpdated: Date.now(),
    }));
    setIsEditingPool(false);
  };

  // Reset to a new monthly card
  const handleGenerateNewCard = () => {
    if (!window.confirm('Start a new monthly Singer Bingo Jackpot card? This will reset blotted squares for the new month.')) {
      return;
    }
    updateState((prev) => ({
      ...prev,
      id: `jackpot_${Date.now()}`,
      status: 'active',
      monthLabel: `${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })} Monthly Jackpot`,
      seasonNumber: prev.seasonNumber + 1,
      pool: {
        ...prev.pool,
        currentPoolAmount: prev.pool.seedAmount,
        nightsAccumulated: 1,
      },
      grid: buildDefaultMonthlyGrid().map((c) =>
        c.isFreeSpace
          ? c
          : {
              ...c,
              isBlotted: false,
              blottedAt: undefined,
              blottedBySinger: undefined,
              blottedBySongTitle: undefined,
            }
      ),
      blottedCount: 1,
      recentBlots: [],
      lastUpdated: Date.now(),
    }));
  };

  const columns: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];

  // Secret songs already sung (excluding free space)
  const sungSecretSongs = state.grid.filter((c) => c.isBlotted && !c.isFreeSpace);
  const unsungSecretSongs = state.grid.filter((c) => !c.isBlotted && !c.isFreeSpace);

  const filteredGrid = state.grid.filter((c) => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      c.title.toLowerCase().includes(q) ||
      c.artist.toLowerCase().includes(q) ||
      (c.blottedBySinger && c.blottedBySinger.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* TOP JACKPOT PROGRESSIVE BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-neutral-950 via-purple-950/80 to-amber-950/70 border-2 border-amber-500/50 p-6 md:p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-fuchsia-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Jackpot Title & Month Info */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-yellow-400 text-neutral-950 shadow-md flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Monthly Progressive Jackpot</span>
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-neutral-900/90 text-purple-300 border border-purple-500/40 font-mono">
                {state.monthLabel}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                  state.status === 'jackpot_won'
                    ? 'bg-emerald-500 text-neutral-950 animate-bounce'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {state.status === 'jackpot_won' ? '🎉 JACKPOT CLAIMED!' : '● JACKPOT ACTIVE'}
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight font-display flex items-center gap-3">
              <span>Singer Bingo Jackpot</span>
              <span className="text-2xl md:text-3xl">🎰</span>
            </h1>

            <p className="text-xs md:text-sm text-neutral-300 max-w-2xl leading-relaxed">
              When singers perform secret songs on the monthly card, that square gets blotted. The first singer to complete a{' '}
              <strong className="text-amber-400 font-bold uppercase">{state.pool.targetPattern.replace('_', ' ')}</strong> wins the venue promotional prize pool!
            </p>
            <div className="mt-2 p-2.5 rounded-xl bg-amber-950/35 border border-amber-500/30 text-[11px] text-amber-200/90 leading-relaxed max-w-2xl">
              <strong className="text-amber-300">Canadian Contest &amp; Giveaway Compliance Reminder:</strong>{' '}
              ShowDrive provides entertainment scoring and daubing tools only. For promotional contests in Canada, hosts and venues are responsible for ensuring compliance with the <em>Criminal Code</em> (s. 206 — mathematical skill-testing question &amp; No Purchase Necessary), the <em>Competition Act</em> (s. 74.06 — upfront rules, prize values &amp; odds disclosure), and applicable provincial gaming/liquor regulations.
            </div>
          </div>

          {/* Current Pool Big Counter */}
          <div className="bg-neutral-950/90 border-2 border-amber-400/80 rounded-2xl p-5 sm:p-6 text-center shadow-xl shadow-amber-500/10 shrink-0 min-w-[280px]">
            <span className="text-[11px] uppercase tracking-widest font-black text-amber-300/80 block">
              Current Prize Pool Amount
            </span>
            <div className="text-4xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-500 font-mono tracking-tight my-1 drop-shadow-md">
              {state.pool.poolCurrency}
              {state.pool.currentPoolAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="flex items-center justify-center gap-3 text-[11px] text-neutral-400 font-mono">
              <span>Seed: {state.pool.poolCurrency}{state.pool.seedAmount}</span>
              <span>•</span>
              <span className="text-emerald-400 font-bold">+{state.pool.poolCurrency}{state.pool.nightlyContribution}/Night</span>
              <span>•</span>
              <span>{state.pool.nightsAccumulated} Nights</span>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center justify-center gap-2 mt-4 pt-3 border-t border-neutral-800">
              <button
                type="button"
                onClick={handleAddNightlyContribution}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                title="Add tonight's contribution to the progressive jackpot pool"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+Add Nightly ({state.pool.poolCurrency}{state.pool.nightlyContribution})</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditingPool((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl bg-neutral-850 hover:bg-neutral-750 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-bold transition cursor-pointer"
              >
                ⚙️ {isEditingPool ? 'Close' : 'Adjust'}
              </button>
            </div>
          </div>
        </div>

        {/* Inline Pool Editor */}
        {isEditingPool && (
          <div className="mt-6 pt-5 border-t border-neutral-800 bg-neutral-900/90 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 animate-fadeIn">
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Current Pool ({state.pool.poolCurrency})</label>
              <input
                type="number"
                value={poolInput}
                onChange={(e) => setPoolInput(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-white font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Nightly Addition</label>
              <input
                type="number"
                value={nightlyInput}
                onChange={(e) => setNightlyInput(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Starting Seed</label>
              <input
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Target Win Pattern</label>
              <div className="flex gap-2">
                <select
                  value={patternInput}
                  onChange={(e) => setPatternInput(e.target.value as any)}
                  className="flex-1 bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="any_line">Any Line (Horizontal, Vertical, Diag)</option>
                  <option value="four_corners">Four Corners</option>
                  <option value="x_pattern">X-Pattern (Both Diagonals)</option>
                  <option value="blackout">Blackout (All 25 Squares)</option>
                </select>
                <button
                  type="button"
                  onClick={handleSavePoolConfig}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs transition cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {/* JACKPOT TRIGGER ALERT BANNER (IF ACHIEVED) */}
        {jackpotCheck.hasJackpot && (
          <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-neutral-950 font-black shadow-2xl flex flex-wrap items-center justify-between gap-4 animate-bounce">
            <div className="flex items-center gap-3">
              <span className="text-3xl">👑</span>
              <div>
                <span className="text-xs uppercase tracking-wider block font-black">
                  WINNING JACKPOT PATTERN ACHIEVED!
                </span>
                <span className="text-base md:text-lg">
                  {state.lastWinner
                    ? `${state.lastWinner.singerName} won the ${state.pool.poolCurrency}${state.pool.currentPoolAmount} Jackpot with "${state.lastWinner.winningSongTitle}"!`
                    : `Verified ${jackpotCheck.pattern?.replace('_', ' ').toUpperCase()} pattern complete on the active card!`}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGenerateNewCard}
              className="px-4 py-2 rounded-xl bg-neutral-950 text-amber-300 font-extrabold text-xs hover:bg-neutral-900 transition cursor-pointer shadow-lg"
            >
              Start Next Month's Jackpot &rarr;
            </button>
          </div>
        )}
      </div>

      {/* SUB-NAVIGATION & REAL-TIME CONTROLS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-neutral-900/80 border border-neutral-800 rounded-2xl p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('card')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'card'
                ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md'
                : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Active Monthly Card (5x5)</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-neutral-950/80 text-amber-300 font-mono">
              {state.blottedCount}/25
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sung_list')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'sung_list'
                ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md'
                : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Secret Songs Sung ({sungSecretSongs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md'
                : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4 text-yellow-400" />
            <span>Jackpot Hall of Fame ({state.history.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Privacy Shield Button */}
          <button
            type="button"
            onClick={() => setPrivacyShield((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
              privacyShield
                ? 'bg-amber-950/60 border-amber-500/60 text-amber-300'
                : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
            }`}
            title="When active, hides secret song titles to prevent audience screen peeking"
          >
            {privacyShield ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{privacyShield ? 'Crowd Privacy Active (Titles Hidden)' : 'Host View (Titles Visible)'}</span>
          </button>

          {/* New Month Card Button */}
          <button
            type="button"
            onClick={handleGenerateNewCard}
            className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            title="Generate a fresh 5x5 card for the new monthly cycle"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>New Month Card</span>
          </button>
        </div>
      </div>

      {/* TAB 1: 5x5 ACTIVE MONTHLY BINGO CARD */}
      {activeTab === 'card' && (
        <div className="space-y-6">
          {/* Real-time Instructions / Blot Prompt Bar */}
          <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🎯</span>
              <div>
                <span className="text-xs font-bold text-white block">
                  Click any square to blot a sung secret song or record singer credit
                </span>
                <span className="text-[11px] text-neutral-400">
                  {sungSecretSongs.length} secret songs blotted this month • {unsungSecretSongs.length} secret tracks remaining to trigger jackpot
                </span>
              </div>
            </div>

            {/* Quick Song Search */}
            <div className="relative min-w-[240px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                placeholder="Search card tracks or singers..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>

          {/* 5X5 BINGO GRID */}
          <div className="bg-neutral-950/90 border-2 border-purple-500/30 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-3">
            {/* 5-Column Letters Header: B - I - N - G - O */}
            <div className="grid grid-cols-5 gap-2 sm:gap-4 text-center">
              {columns.map((letter) => (
                <div
                  key={letter}
                  className="py-2.5 sm:py-3.5 rounded-2xl bg-gradient-to-b from-purple-600 via-pink-600 to-amber-500 text-white font-black text-xl sm:text-3xl font-display shadow-lg shadow-purple-900/30 tracking-wider"
                >
                  {letter}
                </div>
              ))}
            </div>

            {/* 25 Cells (5 Rows x 5 Cols) */}
            <div className="grid grid-cols-5 gap-2 sm:gap-3.5">
              {state.grid.map((cell) => {
                const isMatchSearch =
                  !searchFilter.trim() ||
                  cell.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
                  cell.artist.toLowerCase().includes(searchFilter.toLowerCase()) ||
                  (cell.blottedBySinger && cell.blottedBySinger.toLowerCase().includes(searchFilter.toLowerCase()));

                return (
                  <div
                    key={cell.id}
                    onClick={() => setSelectedCell(cell)}
                    className={`relative rounded-2xl p-2.5 sm:p-3.5 min-h-[90px] sm:min-h-[110px] flex flex-col justify-between transition-all cursor-pointer select-none text-left border ${
                      !isMatchSearch ? 'opacity-30' : 'opacity-100'
                    } ${
                      cell.isFreeSpace
                        ? 'bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-neutral-900 border-amber-400/80 shadow-md shadow-amber-500/20'
                        : cell.isBlotted
                        ? 'bg-gradient-to-br from-fuchsia-950/60 via-purple-950/50 to-neutral-900 border-fuchsia-500/80 shadow-lg shadow-fuchsia-950/40 ring-1 ring-fuchsia-400/40'
                        : 'bg-neutral-900/90 hover:bg-neutral-850 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    {/* Top Row: Coordinate & Badge */}
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-bold text-neutral-500">
                        {cell.letter}{cell.row + 1}
                      </span>
                      {cell.isFreeSpace ? (
                        <span className="text-[9px] font-black uppercase bg-amber-400 text-neutral-950 px-1.5 py-0.2 rounded font-mono">
                          FREE
                        </span>
                      ) : cell.isBlotted ? (
                        <span className="text-[9px] font-black uppercase bg-fuchsia-500 text-white px-1.5 py-0.2 rounded font-mono flex items-center gap-0.5">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>SUNG</span>
                        </span>
                      ) : (
                        <span className="text-[9px] text-neutral-500 font-mono uppercase truncate max-w-[60px]">
                          {cell.era}
                        </span>
                      )}
                    </div>

                    {/* Middle: Title & Artist */}
                    <div className="my-1">
                      {cell.isFreeSpace ? (
                        <div className="text-center py-1">
                          <span className="text-lg block">⭐</span>
                          <span className="text-xs font-black text-amber-300 block uppercase tracking-tight">
                            Free Space
                          </span>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs sm:text-sm font-extrabold text-white leading-tight line-clamp-2">
                            {privacyShield ? '••••••••••••' : cell.title}
                          </p>
                          <p className="text-[10px] sm:text-[11px] text-neutral-400 truncate mt-0.5">
                            {privacyShield ? 'Secret Artist' : cell.artist}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Bottom: Blotted Singer Badge */}
                    <div className="pt-1 border-t border-neutral-800/80 flex items-center justify-between text-[10px]">
                      {cell.isBlotted ? (
                        <span className="text-fuchsia-300 font-bold truncate">
                          🎤 {cell.blottedBySinger || 'Singer'}
                        </span>
                      ) : (
                        <span className="text-neutral-500 text-[10px]">Click to Blot</span>
                      )}
                      {cell.isBlotted && !cell.isFreeSpace && (
                        <span className="text-[9px] text-neutral-400 font-mono">
                          {cell.blottedAt ? new Date(cell.blottedAt).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) : ''}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SINGER BLOT MODAL / POPOVER WHEN CELL IS CLICKED */}
          {selectedCell && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-neutral-900 border-2 border-purple-500/60 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-amber-500 flex items-center justify-center text-white font-black text-xl">
                      {selectedCell.letter}
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-neutral-400 block">
                        Coordinate {selectedCell.letter}{selectedCell.row + 1}
                      </span>
                      <h3 className="text-base font-black text-white">{selectedCell.title}</h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCell(null)}
                    className="p-1.5 rounded-lg bg-neutral-800 text-neutral-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>

                <div className="text-xs text-neutral-300">
                  <p><strong>Artist:</strong> {selectedCell.artist}</p>
                  <p><strong>Genre / Era:</strong> {selectedCell.genre || 'Classic'} • {selectedCell.era || 'Era'}</p>
                  {selectedCell.isBlotted && (
                    <p className="mt-2 text-fuchsia-300 font-bold">
                      Currently blotted by: <strong className="text-white">{selectedCell.blottedBySinger}</strong>
                    </p>
                  )}
                </div>

                {/* Blot / Unblot Controls */}
                {!selectedCell.isBlotted ? (
                  <div className="space-y-3 pt-2">
                    <label className="block text-xs font-bold text-neutral-300 uppercase">
                      Enter Singer Who Sang This Song:
                    </label>
                    <input
                      type="text"
                      placeholder="Singer's name (e.g. Sarah K.)..."
                      value={singerNameInput}
                      onChange={(e) => setSingerNameInput(e.target.value)}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-purple-500 font-medium"
                      autoFocus
                    />

                    {/* Quick Suggestions from Live Song Queue */}
                    {songQueue.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                          Or select singer from live queue:
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {songQueue.map((sq) => (
                            <button
                              key={sq.id}
                              type="button"
                              onClick={() => setSingerNameInput(sq.singerName)}
                              className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs transition cursor-pointer font-medium"
                            >
                              🎤 {sq.singerName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => handleBlotCell(selectedCell.id)}
                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:brightness-110 text-white font-black text-sm shadow-lg shadow-purple-900/30 transition cursor-pointer active:scale-95"
                      >
                        ✓ Mark Song As Sung (Blot Cell)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-2">
                    <div className="p-3 rounded-xl bg-fuchsia-950/40 border border-fuchsia-500/30 text-xs text-neutral-300">
                      This secret song was stamped on {selectedCell.blottedAt ? new Date(selectedCell.blottedAt).toLocaleString() : 'this month'} by <strong>{selectedCell.blottedBySinger}</strong>.
                    </div>
                    {!selectedCell.isFreeSpace && (
                      <button
                        type="button"
                        onClick={() => handleUnblotCell(selectedCell.id)}
                        className="w-full py-2.5 rounded-xl bg-neutral-800 hover:bg-red-950/80 hover:text-red-300 text-neutral-400 font-bold text-xs border border-neutral-700 hover:border-red-500/50 transition cursor-pointer"
                      >
                        Undo / Remove Blot (Mark Unsung)
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SECRET SONGS ALREADY SUNG LIST */}
      {activeTab === 'sung_list' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <span>Secret Songs Already Sung</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">
                  {sungSecretSongs.length} Tracks
                </span>
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Record of all secret jackpot songs successfully sung by performers during this month.
              </p>
            </div>
          </div>

          {sungSecretSongs.length === 0 ? (
            <div className="p-8 rounded-3xl bg-neutral-900/50 border border-dashed border-neutral-800 text-center text-neutral-400">
              <span className="text-3xl block mb-2">🎶</span>
              <p className="text-base font-bold text-white">No Secret Songs Sung Yet</p>
              <p className="text-xs text-neutral-400 mt-1">
                When a singer performs a song that matches one of the secret tracks on the monthly card, click the square to blot it!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sungSecretSongs.map((cell) => (
                <div
                  key={cell.id}
                  className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 flex items-center justify-between gap-4 shadow-md hover:border-neutral-700 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-purple-700 flex items-center justify-center text-white font-black shrink-0 font-display">
                      {cell.letter}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-white truncate">{cell.title}</span>
                        <span className="text-[10px] font-mono text-neutral-500 uppercase">{cell.letter}{cell.row + 1}</span>
                      </div>
                      <p className="text-[11px] text-neutral-400 truncate">{cell.artist}</p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-fuchsia-300 font-bold">
                        <span>🎤 Sung by {cell.blottedBySinger}</span>
                        {cell.blottedAt && (
                          <span className="text-neutral-500 font-mono">
                            • {new Date(cell.blottedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUnblotCell(cell.id)}
                    className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-red-400 text-xs transition cursor-pointer shrink-0"
                    title="Undo Blot"
                  >
                    Undo
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: JACKPOT HALL OF FAME / HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800">
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>Singer Bingo Jackpot Hall of Fame</span>
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Previous champions who completed winning lines and claimed the monthly promotional prize pool.
            </p>
          </div>

          <div className="space-y-3">
            {state.history.map((winner) => (
              <div
                key={winner.id}
                className="p-5 rounded-2xl bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border border-amber-500/40 flex flex-wrap items-center justify-between gap-4 shadow-xl"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-2xl shadow-lg shadow-amber-500/20 shrink-0">
                    👑
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-base font-extrabold text-white">{winner.singerName}</h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        {winner.pattern.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-300 mt-0.5">
                      Winning Song: <strong className="text-white">"{winner.winningSongTitle}"</strong> - {winner.winningSongArtist}
                    </p>
                    <span className="text-[11px] text-neutral-500 font-mono">
                      {winner.monthName} • {new Date(winner.wonAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-2xl font-black text-amber-400 font-mono">
                    {winner.poolCurrency}{winner.jackpotAmount.toFixed(2)}
                  </span>
                  <span className="block text-[10px] text-neutral-400 uppercase font-bold tracking-wider">
                    Promotional Prize Value
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
