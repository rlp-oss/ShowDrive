import React, { useState } from 'react';
import { WheelGameState, WheelPrizeTier, WheelWinner, RoomState } from '../types';
import { SingerWheel } from './SingerWheel';
import { Trophy, Sparkles, RefreshCw, Play, RotateCcw, Award, Users, AlertCircle, CheckCircle, Gift, Flame } from 'lucide-react';

interface WheelHostManagerProps {
  wheelState: WheelGameState;
  songQueue: RoomState['songQueue'];
  currentSong: RoomState['currentSong'];
  onStartWheelGame: (roundNumber?: number, isFinalRound?: boolean) => void;
  onChooseSpinner: (singerId?: string) => void;
  onSpinWheel: (initiatedBy: string) => void;
  onResetWheelGame: (resetNightWinners?: boolean) => void;
  onUpdatePrizes?: (prizeLadder: WheelPrizeTier[]) => void;
}

export const WheelHostManager: React.FC<WheelHostManagerProps> = ({
  wheelState,
  songQueue,
  currentSong,
  onStartWheelGame,
  onChooseSpinner,
  onSpinWheel,
  onResetWheelGame,
}) => {
  const { status, roundNumber, totalRounds, currentPrize, prizeLadder, chosenSpinner, nightWinners, candidates, isFinalRound, finalGrandChampion } = wheelState;
  const isSpinning = status === 'spinning';

  return (
    <div className="space-y-6">
      {/* HEADER BANNER */}
      <div className={`p-5 rounded-3xl border-2 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-4 transition-all ${
        isFinalRound
          ? 'bg-gradient-to-r from-amber-950 via-yellow-950 to-neutral-900 border-amber-400 shadow-amber-500/20'
          : 'bg-gradient-to-r from-amber-950/80 via-neutral-900 to-fuchsia-950/80 border-amber-500/50'
      }`}>
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className={`px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border ${
              isFinalRound
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
            }`}>
              <Sparkles className="w-3.5 h-3.5" />
              {isFinalRound ? '👑 Grand Finale Final Spin' : 'Live Performer Game'}
            </span>
            <span className="px-3 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold uppercase tracking-wider">
              {isFinalRound ? '⭐ All Round Winners Entered' : '1 Win Per Person Tonight'}
            </span>
            <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold uppercase tracking-wider">
              {isFinalRound ? 'Spun Exclusively by DJ Host' : 'Golden Ticket Ladder'}
            </span>
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-white font-display flex items-center gap-2">
            {isFinalRound ? '👑 GRAND FINALE: ALL-WINNERS FINAL SPIN' : '🎡 SINGER FORTUNE WHEEL'}
          </h2>
          <p className="text-xs md:text-sm text-neutral-300 mt-1 max-w-2xl">
            {isFinalRound
              ? 'To keep earlier winners from leaving early, all previous round winners tonight are loaded onto this final wheel! The DJ Host spins to crown tonight’s Grand Champion for the $100 Cash & VIP Champagne Top Prize.'
              : 'Randomly picks a singer in the cue to spin for escalating progressive prizes. Winners earn a Golden Ticket into tonight’s Host Grand Finale Final Spin! Values increase every round.'}
          </p>
        </div>

        {/* PRIMARY HOST ACTION BUTTONS */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Launch / Reroll Button */}
          <button
            onClick={() => onStartWheelGame(roundNumber, false)}
            disabled={isSpinning || isFinalRound}
            className="px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-neutral-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/25 transition cursor-pointer flex items-center gap-1.5 active:scale-95"
            title="Launch standard round picking a singer from the cue"
          >
            <Play className="w-4 h-4 fill-current" />
            {status === 'idle' ? 'Launch Round' : 'Reroll Spinner'}
          </button>

          {/* Dedicated Launch Grand Finale Button */}
          <button
            onClick={() => onStartWheelGame(totalRounds, true)}
            disabled={isSpinning}
            className={`px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
              isFinalRound
                ? 'bg-amber-400 text-black border-2 border-yellow-200 ring-2 ring-amber-400/50'
                : 'bg-gradient-to-r from-yellow-500 via-amber-500 to-rose-500 hover:from-yellow-400 hover:to-rose-400 text-black'
            }`}
            title="Load all earlier winners onto the wheel for the Host Final Spin"
          >
            <Trophy className="w-4 h-4 fill-current text-black" />
            {isFinalRound ? 'Finale Active' : 'Start Grand Finale'}
          </button>

          {/* Host Spin Button */}
          <button
            onClick={() => onSpinWheel('host_override')}
            disabled={isSpinning || status !== 'waiting_for_spin'}
            className={`px-5 py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg transition cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-40 ${
              isFinalRound
                ? 'bg-gradient-to-r from-yellow-400 via-amber-400 to-orange-500 text-black animate-pulse shadow-yellow-500/40 ring-2 ring-yellow-300'
                : 'bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:from-fuchsia-500 hover:to-pink-500 text-white'
            }`}
            title={isFinalRound ? 'Host spins the Grand Finale Wheel with all winners!' : 'Host force spin override'}
          >
            <Flame className={`w-4 h-4 ${isFinalRound ? 'text-black' : 'text-amber-300'}`} />
            {isFinalRound ? '👑 HOST SPIN FINAL WHEEL' : 'Host Spin'}
          </button>

          <button
            onClick={() => onResetWheelGame(false)}
            disabled={isSpinning}
            className="p-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
            title="Reset Wheel to Idle"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MAIN TWO-COLUMN DECK */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: LIVE WHEEL & CHOSEN SPINNER STATUS */}
        <div className="lg:col-span-7 bg-neutral-900/90 border border-neutral-800 rounded-3xl p-6 shadow-xl flex flex-col items-center">
          <div className="w-full flex items-center justify-between pb-4 mb-4 border-b border-neutral-800">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-200">
                Live Wheel Broadcast Preview
              </h3>
            </div>
            <span className="text-xs font-mono text-amber-400 font-bold">
              STATUS: <span className="uppercase text-white">{status.replace('_', ' ')}</span>
            </span>
          </div>

          {/* SINGER WHEEL COMPONENT */}
          <SingerWheel
            wheelState={wheelState}
            onSpin={() => onSpinWheel('host_deck')}
            canSpin={status === 'waiting_for_spin'}
            isHostOverride={true}
            size="lg"
            showPrizeBanner={true}
          />

          {/* CHOSEN SPINNER CARD */}
          {chosenSpinner && (
            <div className="w-full mt-6 p-4 rounded-2xl bg-purple-950/40 border border-purple-500/40 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-fuchsia-500 flex items-center justify-center text-xl shadow-lg">
                  🎤
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 block">
                    Active Spinner Chosen From Cue
                  </span>
                  <h4 className="text-base font-extrabold text-white">{chosenSpinner.singerName}</h4>
                  <p className="text-xs text-neutral-400">
                    Notified on phone via audio alert & popup banner
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => onChooseSpinner()}
                  disabled={isSpinning}
                  className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold transition cursor-pointer"
                >
                  Pick Someone Else
                </button>
                <button
                  onClick={() => onSpinWheel('host_deck')}
                  disabled={isSpinning || status !== 'waiting_for_spin'}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase tracking-wider transition cursor-pointer active:scale-95 shadow-md shadow-amber-500/20"
                >
                  Spin Now
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: PROGRESSIVE PRIZE LADDER & NIGHT'S WINNERS */}
        <div className="lg:col-span-5 space-y-6">
          {/* PROGRESSIVE PRIZE LADDER */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                  Progressive Prize Ladder
                </h3>
              </div>
              <span className="text-[10px] font-mono text-neutral-400 uppercase">
                Values Increase Night-Long
              </span>
            </div>

            <div className="space-y-2.5">
              {prizeLadder.map((tier) => {
                const isCurrent = roundNumber === tier.tierNumber;
                const isPassed = roundNumber > tier.tierNumber;
                const isFinal = tier.tierNumber === totalRounds;

                return (
                  <div
                    key={tier.tierNumber}
                    className={`p-3 rounded-2xl border transition ${
                      isCurrent
                        ? 'bg-gradient-to-r from-amber-500/20 via-purple-950/40 to-amber-500/20 border-amber-500/80 shadow-md shadow-amber-500/10'
                        : isPassed
                        ? 'bg-neutral-950/40 border-neutral-800/60 opacity-60'
                        : 'bg-neutral-950/70 border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xl shrink-0">{tier.icon}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-white truncate">
                              Round {tier.tierNumber}: {tier.name}
                            </span>
                            {isFinal && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-black text-[9px] font-black uppercase">
                                Top Prize
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-400 truncate">{tier.description}</p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-black text-amber-400 block">{tier.valueEstimate}</span>
                        {isCurrent ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/30 text-amber-300 text-[9px] font-black uppercase animate-pulse">
                            Active Spin
                          </span>
                        ) : isPassed ? (
                          <span className="text-[9px] font-bold text-neutral-400">Awarded</span>
                        ) : isFinal ? (
                          <span className="px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-300 text-[9px] font-black uppercase border border-yellow-500/30">
                            Host Final Spin
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold text-neutral-500">Upcoming</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* TONIGHT'S WHEEL WINNERS (ONE WIN PER PERSON TONIGHT & GOLDEN TICKETS) */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-white">
                  Tonight's Winners & Finalists ({nightWinners.length})
                </h3>
              </div>
              {nightWinners.length > 0 && (
                <button
                  onClick={() => onResetWheelGame(true)}
                  className="text-[10px] text-rose-400 hover:text-rose-300 font-bold uppercase transition cursor-pointer"
                  title="Clear night's winners list for a new event"
                >
                  Reset Night
                </button>
              )}
            </div>

            {/* GRAND CHAMPION HIGHLIGHT IF CROWNED */}
            {finalGrandChampion && (
              <div className="mb-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/30 via-yellow-500/20 to-amber-500/30 border-2 border-yellow-400 text-center shadow-lg shadow-yellow-500/20 animate-fadeIn">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-yellow-400 text-black text-[10px] font-black uppercase tracking-wider mb-1">
                  👑 Grand Finale Champion
                </span>
                <h4 className="text-base font-black text-white">{finalGrandChampion.singerName}</h4>
                <p className="text-xs font-bold text-yellow-300 mt-0.5">
                  Top Prize: {finalGrandChampion.prizeName} ({finalGrandChampion.prizeValue})
                </p>
                <p className="text-[10px] text-neutral-300 mt-0.5">
                  Spun by DJ Host • Stayed till the final spin!
                </p>
              </div>
            )}

            {nightWinners.length === 0 ? (
              <div className="text-center py-6 text-neutral-500 text-xs">
                <Gift className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
                No winners crowned yet tonight! Launch Round 1 to award the first prize. All winners earn a Golden Ticket into the Grand Finale!
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {nightWinners.map((winner, idx) => {
                  const isFinaleWinner = winner.roundNumber >= totalRounds;
                  return (
                    <div
                      key={winner.id || idx}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        isFinaleWinner
                          ? 'bg-amber-950/40 border-amber-500/70 shadow-md'
                          : 'bg-neutral-950 border-neutral-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg">{winner.prizeIcon}</span>
                        <div className="min-w-0">
                          <span className="text-xs font-extrabold text-white block truncate">
                            {winner.singerName}
                          </span>
                          <span className="text-[10px] text-emerald-400 font-semibold truncate block">
                            Round {winner.roundNumber}: {winner.prizeName}
                          </span>
                          {!isFinaleWinner && (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/40 mt-0.5">
                              🎟️ Golden Ticket: Final Spin Entry
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs font-mono font-bold text-amber-400">
                          {winner.prizeValue}
                        </span>
                        <span className="text-[9px] text-neutral-500 block">
                          {new Date(winner.wonAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
