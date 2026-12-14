import React, { useState } from 'react';
import {
  BalloonGameState,
  BalloonPrize,
  PlayerScore,
  SongRequest,
  RoomState,
} from '../types';
import {
  Sparkles,
  HelpCircle,
  Eye,
  EyeOff,
  Coins,
  Repeat,
  ShieldCheck,
  Trophy,
  AlertCircle,
  CheckCircle2,
  Users,
  Edit3,
  RotateCcw,
  Volume2,
  Tv,
  Flame,
  ArrowRight,
  Gift,
  Award,
} from 'lucide-react';

interface BalloonGameHostProps {
  balloonGameState: BalloonGameState;
  roomState: RoomState;
  onSelectContestant: (contestantId: string, contestantName: string) => void;
  onChooseBalloon: (balloonId: string) => void;
  onOfferBarter: (points: number) => void;
  onAcceptBarter: () => void;
  onKeepBalloon: () => void;
  onTradeBalloon: (newBalloonId: string) => void;
  onRevealFinalBalloon: () => void;
  onUpdatePrizes: (prizes: BalloonPrize[]) => void;
  onResetGame: () => void;
}

export const BalloonGameHost: React.FC<BalloonGameHostProps> = ({
  balloonGameState,
  roomState,
  onSelectContestant,
  onChooseBalloon,
  onOfferBarter,
  onAcceptBarter,
  onKeepBalloon,
  onTradeBalloon,
  onRevealFinalBalloon,
  onUpdatePrizes,
  onResetGame,
}) => {
  const {
    status,
    contestantName,
    contestantId,
    balloons,
    chosenBalloonId,
    tradedBalloonId,
    tradedBalloonPrize,
    currentPointOffer,
    barterCount,
    maxBarters,
    keepCount,
    maxKeeps,
    tradeCount,
    maxTrades,
    lastActionMessage,
    finalPrize,
    finalPointsWon,
    acceptedOffer,
    actionHistory,
  } = balloonGameState;

  const [hoveredBalloonId, setHoveredBalloonId] = useState<string | null>(null);
  const [pointOfferInput, setPointOfferInput] = useState<number>(500);
  const [isAnswerKeyOpen, setIsAnswerKeyOpen] = useState(false);
  const [isEditPrizesOpen, setIsEditPrizesOpen] = useState(false);
  const [isSelectingContestant, setIsSelectingContestant] = useState(false);
  const [customContestantName, setCustomContestantName] = useState('');
  const [editedPrizes, setEditedPrizes] = useState<BalloonPrize[]>(balloons);
  const [isTradeModeActive, setIsTradeModeActive] = useState(false);

  const chosenBalloon = balloons.find((b) => b.id === chosenBalloonId);
  const tradedBalloon = balloons.find((b) => b.id === tradedBalloonId);

  // Quick points increment
  const addPointsToOffer = (pts: number) => {
    setPointOfferInput((prev) => Math.max(50, prev + pts));
  };

  const handleSavePrizes = () => {
    onUpdatePrizes(editedPrizes);
    setIsEditPrizesOpen(false);
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl text-white space-y-6">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-500 via-amber-500 to-yellow-400 flex items-center justify-center text-white shadow-lg shadow-rose-500/30">
            <span className="text-2xl">🎈</span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-white font-display">
                12 VIRTUAL BALLOONS BARTER GAME
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold uppercase tracking-wider">
                DEAL &amp; BARTER
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Host Console • Secret prizes revealed to host ONLY on pointer hover • Big Screen sees zero host actions
            </p>
          </div>
        </div>

        {/* Action Controls & Answer Key Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsAnswerKeyOpen(!isAnswerKeyOpen)}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer ${
              isAnswerKeyOpen
                ? 'bg-amber-500 text-black border-amber-400 shadow-md'
                : 'bg-neutral-800 hover:bg-neutral-700 text-amber-300 border-neutral-700'
            }`}
            title="Toggle Host Confidential Answer Key"
          >
            {isAnswerKeyOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{isAnswerKeyOpen ? 'Hide Answer Key' : 'Confidential Answer Key'}</span>
          </button>

          <button
            onClick={() => {
              setEditedPrizes(balloons);
              setIsEditPrizesOpen(true);
            }}
            className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold border border-neutral-700 flex items-center gap-1.5 transition cursor-pointer"
            title="Edit the 12 Balloon Prizes"
          >
            <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Edit Prizes</span>
          </button>

          <button
            onClick={onResetGame}
            className="py-1.5 px-3 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs font-bold border border-rose-800/60 flex items-center gap-1.5 transition cursor-pointer"
            title="Reset Game for Next Contestant"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Game</span>
          </button>
        </div>
      </div>

      {/* PRIVACY WARNING BANNER */}
      <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-neutral-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong className="text-white">Host Privacy Shield Active:</strong> Balloons show secret prizes <em>only when you hover your pointer</em> over them. The crowd on the big screen only sees the balloon colors and the final revealed / traded prize!
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-cyan-400 bg-cyan-950/40 px-2.5 py-1 rounded-xl border border-cyan-800/40 shrink-0">
          <Tv className="w-3.5 h-3.5" />
          <span>Big Screen Synced</span>
        </div>
      </div>

      {/* CONTESTANT & ROUND STATUS HUD */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {/* Contestant Card */}
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
            Active Contestant:
          </span>
          {contestantName ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-fuchsia-600 to-amber-500 flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {contestantName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-white truncate">{contestantName}</h4>
                  <span className="text-[10px] text-emerald-400">Playing for Prizes</span>
                </div>
              </div>
              <button
                onClick={() => setIsSelectingContestant(true)}
                className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
              >
                Change
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsSelectingContestant(true)}
              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Select Contestant</span>
            </button>
          )}
        </div>

        {/* Barters Used Counter (Max 3) */}
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Barters Offered:
            </span>
            <span className="text-xs font-mono font-bold text-amber-400">
              {barterCount} / {maxBarters} Max
            </span>
          </div>
          <div className="flex items-center gap-1 pt-1">
            {[1, 2, 3].map((bNum) => (
              <div
                key={bNum}
                className={`flex-1 h-2 rounded-full transition ${
                  bNum <= barterCount ? 'bg-amber-400 shadow-sm shadow-amber-400/50' : 'bg-neutral-800'
                }`}
              />
            ))}
          </div>
          <p className="text-[10px] text-neutral-400 pt-1">
            {barterCount < maxBarters ? `${maxBarters - barterCount} barter offers remaining` : 'Maximum barters reached'}
          </p>
        </div>

        {/* Keeps Used Counter (Max 3) */}
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Keeps Chosen:
            </span>
            <span className="text-xs font-mono font-bold text-cyan-400">
              {keepCount} / {maxKeeps} Max
            </span>
          </div>
          <div className="flex items-center gap-1 pt-1">
            {[1, 2, 3].map((kNum) => (
              <div
                key={kNum}
                className={`flex-1 h-2 rounded-full transition ${
                  kNum <= keepCount ? 'bg-cyan-400 shadow-sm shadow-cyan-400/50' : 'bg-neutral-800'
                }`}
              />
            ))}
          </div>
          <p className="text-[10px] text-neutral-400 pt-1">
            {keepCount >= maxKeeps ? '3rd Keep triggers final reveal!' : `${maxKeeps - keepCount} keeps remaining`}
          </p>
        </div>

        {/* Trade Counter (Max 1) */}
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Trade Available:
            </span>
            <span className={`text-xs font-mono font-bold ${tradeCount >= maxTrades ? 'text-rose-400' : 'text-emerald-400'}`}>
              {tradeCount >= maxTrades ? 'USED (1/1)' : 'READY (0/1)'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-neutral-800 overflow-hidden pt-0.5">
            <div
              className={`h-full transition ${tradeCount >= maxTrades ? 'w-full bg-rose-500' : 'w-0'}`}
            />
          </div>
          <p className="text-[10px] text-neutral-400 pt-1">
            {tradeCount >= maxTrades ? 'Trade can only occur once per game' : '1 trade available during game'}
          </p>
        </div>
      </div>

      {/* CONTESTANT SELECTION MODAL */}
      {isSelectingContestant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <h3 className="font-bold text-sm text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                <span>Select Balloon Game Contestant</span>
              </h3>
              <button
                onClick={() => setIsSelectingContestant(false)}
                className="text-neutral-500 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Manual Name Input */}
            <div className="space-y-1.5">
              <label className="text-xs text-neutral-400 block font-medium">Custom Contestant Name:</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={customContestantName}
                  onChange={(e) => setCustomContestantName(e.target.value)}
                  placeholder="Default Contestant"
                  className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  onClick={() => {
                    if (customContestantName.trim()) {
                      onSelectContestant('guest_' + Date.now(), customContestantName.trim());
                      setIsSelectingContestant(false);
                      setCustomContestantName('');
                    }
                  }}
                  className="py-2 px-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer transition"
                >
                  Set
                </button>
              </div>
            </div>

            {/* Quick Pick from Queue Singers */}
            <div className="space-y-1.5 pt-2 border-t border-neutral-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                Or Pick from Stage Queue &amp; Leaderboard:
              </span>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                {roomState.songQueue.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      onSelectContestant(s.singerId || s.id, s.singerName);
                      setIsSelectingContestant(false);
                    }}
                    className="w-full p-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-left flex items-center justify-between text-xs transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{s.singerName}</span>
                      <span className="text-[10px] text-neutral-500">({s.songTitle})</span>
                    </div>
                    <span className="text-[10px] text-cyan-400 font-bold">Pick &rarr;</span>
                  </button>
                ))}
                {roomState.leaderboard.map((p) => (
                  <button
                    key={p.playerId}
                    onClick={() => {
                      onSelectContestant(p.playerId, p.username);
                      setIsSelectingContestant(false);
                    }}
                    className="w-full p-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-left flex items-center justify-between text-xs transition cursor-pointer"
                  >
                    <span className="font-bold text-white">{p.username}</span>
                    <span className="text-[10px] text-amber-400 font-mono">{p.score} pts</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIDENTIAL ANSWER KEY TABLE (Host Only) */}
      {isAnswerKeyOpen && (
        <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-amber-400" />
              <h3 className="font-bold text-sm text-white">Host Confidential Answer Key</h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                HIDDEN FROM BIG SCREEN
              </span>
            </div>
            <button
              onClick={() => setIsAnswerKeyOpen(false)}
              className="text-xs text-neutral-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {balloons.map((b) => (
              <div
                key={b.id}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                  b.id === chosenBalloonId
                    ? 'border-cyan-400 bg-cyan-950/40 text-cyan-200'
                    : b.isTraded
                    ? 'border-neutral-800 bg-neutral-900/50 opacity-50 line-through'
                    : 'border-neutral-800 bg-neutral-900 text-neutral-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-4 h-4 rounded-full shrink-0 shadow-sm"
                    style={{ backgroundColor: b.colorHex }}
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-white text-xs block truncate">
                      #{b.number} {b.colorName}
                    </span>
                    <span className="text-[11px] text-amber-300 truncate block">{b.prizeName}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-[10px] text-neutral-400 block">{b.prizeValueEstimate}</span>
                  <span className="font-mono text-[10px] text-cyan-400 block">{b.pointEquivalent} pts</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 12 VIRTUAL BALLOONS BOARD */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">The 12 Virtual Balloons:</span>
            <span className="text-xs text-neutral-400">
              {isTradeModeActive ? '👉 CLICK A NEW BALLOON TO TRADE!' : 'Hover over any balloon to preview secret prize (Host Only)'}
            </span>
          </div>

          {isTradeModeActive && (
            <button
              onClick={() => setIsTradeModeActive(false)}
              className="py-1 px-2.5 rounded-lg bg-neutral-800 text-neutral-300 text-xs font-semibold cursor-pointer"
            >
              Cancel Trade Mode
            </button>
          )}
        </div>

        {/* BALLOON GRID: 12 Balloons */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
          {balloons.map((balloon) => {
            const isChosen = balloon.id === chosenBalloonId;
            const isTraded = balloon.id === tradedBalloonId;
            const isHovered = hoveredBalloonId === balloon.id;
            const isClickableForTrade = isTradeModeActive && !isChosen && !balloon.isPopped;

            return (
              <div
                key={balloon.id}
                onMouseEnter={() => setHoveredBalloonId(balloon.id)}
                onMouseLeave={() => setHoveredBalloonId(null)}
                onClick={() => {
                  if (isTradeModeActive && !isChosen && !balloon.isPopped) {
                    onTradeBalloon(balloon.id);
                    setIsTradeModeActive(false);
                  } else if (!chosenBalloonId && !balloon.isPopped) {
                    onChooseBalloon(balloon.id);
                  }
                }}
                className={`relative group p-4 rounded-3xl border transition flex flex-col items-center justify-between text-center select-none cursor-pointer overflow-hidden ${
                  isChosen
                    ? 'border-cyan-400 bg-cyan-950/40 ring-4 ring-cyan-500/30 scale-105 shadow-xl shadow-cyan-500/20'
                    : isTraded
                    ? 'border-rose-900/60 bg-rose-950/20 opacity-60'
                    : balloon.isPopped
                    ? 'border-neutral-800 bg-neutral-950 opacity-40'
                    : isTradeModeActive
                    ? 'border-amber-500 bg-amber-950/30 animate-pulse hover:scale-105'
                    : 'border-neutral-800 bg-neutral-950 hover:border-neutral-700 hover:scale-102'
                }`}
                style={{
                  minHeight: '190px',
                }}
              >
                {/* Status Badges */}
                {isChosen && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-cyan-500 text-black text-[9px] font-black uppercase tracking-wider shadow">
                    HELD
                  </span>
                )}
                {isTraded && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[9px] font-black uppercase tracking-wider shadow">
                    TRADED
                  </span>
                )}
                {balloon.isPopped && !isTraded && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-neutral-700 text-white text-[9px] font-black uppercase tracking-wider">
                    POPPED
                  </span>
                )}

                {/* Balloon Number Badge */}
                <span className="text-[10px] font-mono text-neutral-400 font-bold">
                  #{balloon.number}
                </span>

                {/* 3D FLOATING BALLOON GRAPHIC */}
                <div className="relative my-2 flex flex-col items-center">
                  <div
                    className={`w-16 h-20 rounded-full relative transition transform group-hover:-translate-y-1 shadow-lg ${
                      isChosen ? 'animate-bounce' : ''
                    }`}
                    style={{
                      backgroundColor: balloon.colorHex,
                      boxShadow: `0 8px 24px ${balloon.glowHex}40, inset -6px -6px 12px rgba(0,0,0,0.35), inset 6px 6px 12px rgba(255,255,255,0.4)`,
                    }}
                  >
                    {/* Gloss shine reflection */}
                    <div className="absolute top-2 left-3 w-4 h-7 rounded-full bg-white/40 transform -rotate-25 blur-[1px]" />
                    <div className="absolute top-2 left-4 w-1.5 h-3 rounded-full bg-white/60" />

                    {/* Balloon Number on front */}
                    <div className="absolute inset-0 flex items-center justify-center font-black text-lg text-white/90 drop-shadow">
                      {balloon.number}
                    </div>
                  </div>

                  {/* Knot & String */}
                  <div
                    className="w-2.5 h-2 rounded-sm -mt-0.5"
                    style={{ backgroundColor: balloon.colorHex }}
                  />
                  <div className="w-0.5 h-6 bg-neutral-500/60" />
                </div>

                {/* Balloon Color Label */}
                <span className="font-bold text-xs text-white truncate max-w-full">
                  {balloon.colorName}
                </span>

                {/* HOVER PREVIEW (HOST ONLY) */}
                <div
                  className={`mt-1.5 p-1.5 rounded-xl text-[10px] leading-tight w-full transition ${
                    isHovered
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold animate-fadeIn'
                      : 'text-neutral-500'
                  }`}
                >
                  {isHovered ? (
                    <div>
                      <span className="text-white block truncate">{balloon.prizeName}</span>
                      <span className="text-[9px] font-mono text-amber-400">{balloon.prizeValueEstimate} • {balloon.pointEquivalent} pts</span>
                    </div>
                  ) : (
                    <span className="text-[9px]">Hover to view</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* GAME CONTROLS & BARTER DECISION CONSOLE */}
      {chosenBalloon && status !== 'game_over' && (
        <div className="p-5 rounded-3xl bg-neutral-950 border border-neutral-800 space-y-4 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Held Balloon Selection:
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <div
                  className="w-5 h-5 rounded-full shadow"
                  style={{ backgroundColor: chosenBalloon.colorHex }}
                />
                <h3 className="font-black text-base text-white">
                  #{chosenBalloon.number} {chosenBalloon.colorName} Balloon
                </h3>
                <span className="text-xs text-neutral-400">
                  held by <strong className="text-cyan-400">{contestantName}</strong>
                </span>
              </div>
            </div>

            {/* Current Point Offer Display */}
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-[10px] text-neutral-400 uppercase tracking-wider font-bold block">
                  Current Host Offer:
                </span>
                <span className="text-lg font-black font-mono text-amber-400">
                  {currentPointOffer > 0 ? `${currentPointOffer} Venue Points` : 'No Offer Made Yet'}
                </span>
              </div>
            </div>
          </div>

          {/* BARTERING TOOLS & DECISION BUTTONS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. HOST OFFER POINTS (BARTER) */}
            <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>1. Offer Venue Points (Barter)</span>
                </span>
                <span className="text-[10px] font-mono text-amber-400">
                  #{barterCount + 1}/3
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={pointOfferInput}
                  onChange={(e) => setPointOfferInput(Number(e.target.value))}
                  disabled={barterCount >= maxBarters}
                  className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={() => onOfferBarter(pointOfferInput)}
                  disabled={barterCount >= maxBarters}
                  className="py-2 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-black text-xs transition cursor-pointer shrink-0 shadow-md"
                >
                  Offer Points
                </button>
              </div>

              {/* Quick Point Increment Chips */}
              <div className="flex items-center gap-1.5">
                {[100, 250, 500, 1000].map((inc) => (
                  <button
                    key={inc}
                    onClick={() => addPointsToOffer(inc)}
                    disabled={barterCount >= maxBarters}
                    className="flex-1 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-[10px] font-mono text-neutral-300 cursor-pointer transition"
                  >
                    +{inc}
                  </button>
                ))}
              </div>

              {currentPointOffer > 0 && (
                <button
                  onClick={onAcceptBarter}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer shadow-md flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Contestant Takes {currentPointOffer} Points!</span>
                </button>
              )}
            </div>

            {/* 2. CONTESTANT KEEPS BALLOON */}
            <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    <span>2. Contestant Keeps Balloon</span>
                  </span>
                  <span className="text-[10px] font-mono text-cyan-400">
                    Keep #{keepCount + 1}/3
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-1.5 leading-relaxed">
                  Contestant rejects points and holds their balloon. Host can counter with more points, offer trade, or continue.
                </p>
              </div>

              <button
                onClick={onKeepBalloon}
                className="w-full py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition cursor-pointer shadow-md flex items-center justify-center gap-1.5"
              >
                <span>Contestant Says: KEEP!</span>
                <span className="font-mono text-[10px] bg-cyan-800 px-1.5 py-0.2 rounded">
                  #{keepCount + 1}/3
                </span>
              </button>
            </div>

            {/* 3. TRADE BALLOON (ONLY ONCE!) */}
            <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Repeat className="w-4 h-4 text-fuchsia-400" />
                    <span>3. Offer Trade (Only Once!)</span>
                  </span>
                  <span className={`text-[10px] font-mono ${tradeCount >= maxTrades ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {tradeCount >= maxTrades ? 'TRADE USED' : '1 TRADE READY'}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-1.5 leading-relaxed">
                  When traded, the original balloon is popped on the big screen to <em>reveal what they would have won</em>!
                </p>
              </div>

              <button
                onClick={() => setIsTradeModeActive(!isTradeModeActive)}
                disabled={tradeCount >= maxTrades}
                className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs transition cursor-pointer shadow-md flex items-center justify-center gap-1.5 ${
                  tradeCount >= maxTrades
                    ? 'bg-neutral-800 text-neutral-500 cursor-not-allowed'
                    : isTradeModeActive
                    ? 'bg-amber-500 text-black animate-pulse'
                    : 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>{isTradeModeActive ? 'Click New Balloon Above...' : 'Execute 1-Time Trade'}</span>
              </button>
            </div>
          </div>

          {/* FINAL REVEAL TRIGGER BUTTON */}
          <div className="pt-2 border-t border-neutral-800 flex items-center justify-between">
            <span className="text-xs text-neutral-400">
              Ready to reveal the final outcome to the crowd on the big screen?
            </span>
            <button
              onClick={onRevealFinalBalloon}
              className="py-2 px-5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs transition cursor-pointer shadow-lg shadow-emerald-600/20 flex items-center gap-1.5"
            >
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>POP BALLOON &amp; REVEAL FINAL PRIZE TO CROWD</span>
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER CELEBRATION RECAP */}
      {status === 'game_over' && (
        <div className="p-6 rounded-3xl bg-gradient-to-r from-neutral-950 via-purple-950/40 to-neutral-950 border border-emerald-500/50 shadow-2xl space-y-4 text-center">
          <div className="inline-flex p-3 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 mb-1">
            <Trophy className="w-8 h-8 text-amber-400 animate-bounce" />
          </div>

          <div>
            <span className="text-xs uppercase font-bold tracking-widest text-emerald-400 block">
              GAME RESOLVED • REVEALED ON BIG SCREEN
            </span>
            <h3 className="text-2xl font-black text-white font-display mt-1">
              {contestantName} WINS!
            </h3>
          </div>

          {/* WINNING REVEAL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl mx-auto text-left">
            {/* Final Outcome Won */}
            <div className="p-4 rounded-2xl bg-neutral-900 border border-emerald-500/50 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                {acceptedOffer ? 'Venue Points Won:' : 'Final Prize Won:'}
              </span>
              <h4 className="text-lg font-black text-white">
                {acceptedOffer
                  ? `${finalPointsWon} Venue Points`
                  : finalPrize?.prizeName || 'Prize Revealed'}
              </h4>
              <p className="text-xs text-neutral-400">
                {acceptedOffer
                  ? 'Contestant accepted the Host Points Barter offer'
                  : `${finalPrize?.prizeValueEstimate} • ${finalPrize?.pointEquivalent} Point Equivalent`}
              </p>
            </div>

            {/* Traded Away Prize (if trade occurred) */}
            {tradedBalloonPrize && (
              <div className="p-4 rounded-2xl bg-neutral-900 border border-rose-900/50 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 block">
                  Traded Away (What They Left Behind):
                </span>
                <h4 className="text-lg font-black text-neutral-300 line-through">
                  {tradedBalloonPrize.prizeName}
                </h4>
                <p className="text-xs text-neutral-400">
                  {tradedBalloonPrize.colorName} Balloon • {tradedBalloonPrize.prizeValueEstimate}
                </p>
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              onClick={onResetGame}
              className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black text-xs transition cursor-pointer shadow-lg hover:brightness-110"
            >
              Start Next Balloon Game &rarr;
            </button>
          </div>
        </div>
      )}

      {/* EDIT PRIZES MODAL */}
      {isEditPrizesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-3xl bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-base text-white font-display">
                  Edit 12 Virtual Balloon Hidden Prizes
                </h3>
              </div>
              <button
                onClick={() => setIsEditPrizesOpen(false)}
                className="text-neutral-500 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-neutral-400 shrink-0">
              Customize the hidden prize and point value behind each colored balloon. These are hidden from the crowd until popped!
            </p>

            <div className="space-y-2.5 overflow-y-auto flex-1 pr-1 text-xs">
              {editedPrizes.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-center gap-3"
                >
                  <div className="flex items-center gap-2 w-full sm:w-36 shrink-0">
                    <div
                      className="w-5 h-5 rounded-full shrink-0 shadow"
                      style={{ backgroundColor: p.colorHex }}
                    />
                    <span className="font-bold text-white truncate">
                      #{p.number} {p.colorName}
                    </span>
                  </div>

                  <input
                    type="text"
                    value={p.prizeName}
                    onChange={(e) => {
                      const updated = [...editedPrizes];
                      updated[idx].prizeName = e.target.value;
                      setEditedPrizes(updated);
                    }}
                    placeholder="Prize Name"
                    className="flex-1 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 w-full"
                  />

                  <div className="flex items-center gap-2 w-full sm:w-56 shrink-0">
                    <input
                      type="text"
                      value={p.prizeValueEstimate}
                      onChange={(e) => {
                        const updated = [...editedPrizes];
                        updated[idx].prizeValueEstimate = e.target.value;
                        setEditedPrizes(updated);
                      }}
                      placeholder="e.g. $50 Value"
                      className="w-24 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-neutral-300 focus:outline-none focus:border-cyan-500"
                    />
                    <input
                      type="number"
                      step={50}
                      value={p.pointEquivalent}
                      onChange={(e) => {
                        const updated = [...editedPrizes];
                        updated[idx].pointEquivalent = Number(e.target.value);
                        setEditedPrizes(updated);
                      }}
                      placeholder="Points"
                      className="w-24 bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800 shrink-0">
              <button
                onClick={() => setIsEditPrizesOpen(false)}
                className="py-2 px-4 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleSavePrizes}
                className="py-2 px-5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-md transition"
              >
                Save All 12 Prizes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECENT ACTIONS LOG TICKER */}
      {actionHistory.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-1.5 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
            Game Action History:
          </span>
          <div className="space-y-1 max-h-24 overflow-y-auto pr-1 font-mono text-[11px] text-neutral-400">
            {actionHistory.slice().reverse().map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-cyan-400 font-bold">•</span>
                <span className="text-neutral-300">{item.description}</span>
                <span className="text-[10px] text-neutral-600 ml-auto">
                  {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
