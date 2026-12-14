import React from 'react';
import { PlayerScore } from '../types';
import { Trophy, Flame, CheckCircle, XCircle } from 'lucide-react';

interface LeaderboardProps {
  players: PlayerScore[];
  currentPlayerId?: string;
  className?: string;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ players, currentPlayerId = '', className = '' }) => {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className={`bg-neutral-900/90 border border-neutral-800 rounded-2xl p-4 shadow-xl ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white font-display">Live Room Leaderboard</h3>
            <p className="text-[11px] text-neutral-400">Real-time player scores &amp; streaks</p>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-neutral-400 bg-neutral-800 px-2 py-0.5 rounded-lg">
          {players.length} Players
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="py-6 text-center text-neutral-500 text-xs">
          No players scored yet. First question starts the battle!
        </div>
      ) : (
        <div className="space-y-2">
          {sorted.map((player, index) => {
            const isSelf = player.playerId === currentPlayerId;
            const rank = index + 1;

            return (
              <div
                key={player.playerId}
                className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                  isSelf
                    ? 'bg-fuchsia-950/40 border-fuchsia-500/50 shadow-sm'
                    : 'bg-neutral-950/60 border-neutral-800/80 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Rank Badge */}
                  <span
                    className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                      rank === 1
                        ? 'bg-amber-400 text-black shadow-md shadow-amber-400/30'
                        : rank === 2
                        ? 'bg-neutral-300 text-black'
                        : rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-neutral-800 text-neutral-400'
                    }`}
                  >
                    {rank}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold truncate ${isSelf ? 'text-fuchsia-300' : 'text-neutral-200'}`}>
                        {player.username}
                      </span>
                      {player.comboMultiplier && player.comboMultiplier > 1 && (
                        <span className="px-1.5 py-0.2 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 text-black text-[9px] font-black tracking-wide shrink-0 flex items-center gap-0.5 shadow-sm">
                          <Flame className="w-2.5 h-2.5 fill-black" />
                          {player.comboMultiplier.toFixed(1)}x Combo
                        </span>
                      )}
                      {isSelf && (
                        <span className="text-[9px] px-1 py-0.2 rounded bg-fuchsia-500/20 text-fuchsia-300 font-semibold">
                          YOU
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[10px] text-neutral-400">
                      {player.streak > 1 && (
                        <span className="flex items-center gap-0.5 text-amber-400 font-semibold">
                          <Flame className="w-2.5 h-2.5 fill-current" /> {player.streak}x Streak
                        </span>
                      )}
                      {player.isCorrect !== undefined && (
                        <span
                          className={`flex items-center gap-0.5 font-medium ${
                            player.isCorrect ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {player.isCorrect ? (
                            <>
                              <CheckCircle className="w-2.5 h-2.5" /> +Speed Bonus
                            </>
                          ) : (
                            <>
                              <XCircle className="w-2.5 h-2.5" /> Miss
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-mono font-extrabold text-sm text-white">
                    {player.score.toLocaleString()}
                  </span>
                  <span className="block text-[9px] uppercase tracking-wider text-neutral-500">pts</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
