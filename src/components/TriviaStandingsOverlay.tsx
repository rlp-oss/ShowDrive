import React, { useState } from 'react';
import { PlayerScore, TriviaStatus } from '../types';
import { Trophy, Flame, ChevronDown, ChevronUp, Sparkles, Award, Users } from 'lucide-react';

interface TriviaStandingsOverlayProps {
  leaderboard: PlayerScore[];
  triviaStatus: TriviaStatus;
  currentUserId?: string;
  compact?: boolean;
  className?: string;
}

const RANK_BADGES = [
  { rank: 1, label: '#1', trophy: '🥇', bg: 'from-amber-400 via-yellow-500 to-amber-600', text: 'text-black', border: 'border-amber-400/80', glow: 'shadow-amber-500/30' },
  { rank: 2, label: '#2', trophy: '🥈', bg: 'from-slate-200 via-neutral-300 to-slate-400', text: 'text-black', border: 'border-slate-300/80', glow: 'shadow-slate-400/20' },
  { rank: 3, label: '#3', trophy: '🥉', bg: 'from-amber-700 via-amber-800 to-amber-950', text: 'text-amber-100', border: 'border-amber-600/80', glow: 'shadow-amber-700/20' },
  { rank: 4, label: '#4', trophy: '⭐', bg: 'from-purple-600 to-indigo-700', text: 'text-white', border: 'border-purple-500/50', glow: '' },
  { rank: 5, label: '#5', trophy: '✨', bg: 'from-neutral-800 to-neutral-900', text: 'text-neutral-200', border: 'border-neutral-700', glow: '' },
];

export const TriviaStandingsOverlay: React.FC<TriviaStandingsOverlayProps> = ({
  leaderboard = [],
  triviaStatus,
  currentUserId,
  compact = false,
  className = '',
}) => {
  const [isMinimized, setIsMinimized] = useState(false);

  if (triviaStatus !== 'round_active' && triviaStatus !== 'revealed') {
    return null;
  }

  const top5 = [...leaderboard]
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 5);

  return (
    <div
      className={`rounded-2xl bg-neutral-900/95 border border-fuchsia-500/40 shadow-2xl backdrop-blur-md overflow-hidden transition-all duration-300 animate-fadeIn ${className}`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between p-3 sm:p-3.5 bg-gradient-to-r from-fuchsia-950/80 via-neutral-900 to-purple-950/80 border-b border-fuchsia-500/30">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-amber-400 to-yellow-500 flex items-center justify-center text-black font-black text-xs shadow-md">
            <Trophy className="w-4 h-4 fill-current" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-white font-display">
                Trivia Standings
              </h4>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase border border-emerald-500/40 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Live Top 5
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsMinimized(!isMinimized)}
          className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition cursor-pointer"
          title={isMinimized ? 'Expand Standings' : 'Minimize Standings'}
        >
          {isMinimized ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {/* Leaderboard List */}
      {!isMinimized && (
        <div className="p-3 space-y-2">
          {top5.length === 0 ? (
            <div className="p-3 text-center text-xs text-neutral-400 italic">
              No points submitted yet for this round. Be the first to answer!
            </div>
          ) : (
            top5.map((player, idx) => {
              const badge = RANK_BADGES[idx] || RANK_BADGES[4];
              const isMe = currentUserId && player.playerId === currentUserId;

              return (
                <div
                  key={player.playerId || idx}
                  className={`flex items-center justify-between p-2 sm:p-2.5 rounded-xl border transition-all ${
                    isMe
                      ? 'bg-fuchsia-500/20 border-fuchsia-500/60 ring-1 ring-fuchsia-500/40'
                      : idx === 0
                      ? 'bg-amber-500/10 border-amber-500/40'
                      : 'bg-neutral-950/80 border-neutral-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 bg-gradient-to-tr ${badge.bg} ${badge.text} ${badge.border} ${badge.glow} shadow-sm`}
                    >
                      {badge.trophy}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-bold truncate ${isMe ? 'text-fuchsia-300 font-extrabold' : 'text-white'}`}>
                          {player.username}
                        </span>
                        {isMe && (
                          <span className="px-1.5 py-0.2 rounded bg-fuchsia-500 text-white text-[9px] font-black uppercase tracking-wider">
                            YOU
                          </span>
                        )}
                      </div>

                      {player.comboMultiplier && player.comboMultiplier > 1 ? (
                        <span className="text-[10px] font-mono font-bold text-amber-400 flex items-center gap-0.5">
                          <Flame className="w-3 h-3 text-amber-400 fill-current" />
                          {player.comboMultiplier.toFixed(1)}x Streak
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-xs sm:text-sm font-black font-mono text-amber-300">
                      {(player.score || 0).toLocaleString()} <span className="text-[10px] text-neutral-400 font-normal">pts</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
