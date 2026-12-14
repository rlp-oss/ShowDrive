import React, { useState } from 'react';
import { MonthlyChampionshipState, MonthlyPrize, MonthlyPlayerEntry, PastMonthlyChampion } from '../types';
import { Trophy, Award, Crown, Calendar, Sparkles, Check, Edit2, RotateCcw, X, Flame } from 'lucide-react';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';

interface MonthlyPrizeModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthlyState: MonthlyChampionshipState;
  isHost?: boolean;
  currentUserId?: string;
  onUpdatePrizes?: (prizes: MonthlyPrize[]) => void;
  onResetSeason?: () => void;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
}

export const MonthlyPrizeModal: React.FC<MonthlyPrizeModalProps> = ({
  isOpen,
  onClose,
  monthlyState,
  isHost = false,
  currentUserId = '',
  onUpdatePrizes,
  onResetSeason,
  currentModalId = 'monthly_prize',
  onNavigateModal,
  availableModals,
}) => {
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'prizes' | 'hall_of_fame'>('leaderboard');
  const [isEditingPrizes, setIsEditingPrizes] = useState(false);
  const [editedPrizes, setEditedPrizes] = useState<MonthlyPrize[]>(monthlyState?.prizes || []);

  if (!isOpen || !monthlyState) return null;

  const { currentMonth, endsAt, prizes = [], monthlyLeaderboard = [], pastChampions = [], rulesSummary } = monthlyState;

  const daysRemaining = Math.max(0, Math.ceil((endsAt - Date.now()) / (1000 * 60 * 60 * 24)));
  const topLeader = monthlyLeaderboard[0];
  const myEntry = monthlyLeaderboard.find((entry) => entry.userId === currentUserId);

  const handleSavePrizes = () => {
    if (onUpdatePrizes) {
      onUpdatePrizes(editedPrizes);
    }
    setIsEditingPrizes(false);
  };

  const handlePrizeChange = (index: number, field: keyof MonthlyPrize, value: string) => {
    const updated = [...editedPrizes];
    updated[index] = { ...updated[index], [field]: value };
    setEditedPrizes(updated);
  };

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title={`${currentMonth} CHAMPIONSHIP • SINGER BINGO JACKPOT`}
      subtitle="Accumulate points all month through rapid trivia combos & karaoke performances"
      icon={<Crown className="w-4 h-4 text-amber-400" />}
      modalKey="monthly_prize_modal"
      defaultWidth="max-w-3xl"
      currentModalId={currentModalId}
      onNavigateModal={onNavigateModal}
      availableModals={availableModals}
    >
      <div className="space-y-4">

        {/* Top Countdown & Status Strip */}
        <div className="bg-neutral-950/80 px-5 py-3 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-neutral-300">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>Season Ends In: <strong className="text-amber-400 font-mono">{daysRemaining} Days</strong></span>
          </div>

          {myEntry && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-fuchsia-950/60 border border-fuchsia-500/40 text-fuchsia-300 text-xs">
              <span>Your Standing: <strong>#{myEntry.rank}</strong> ({myEntry.monthlyPoints.toLocaleString()} pts)</span>
              {myEntry.rank <= 3 && <span className="text-amber-400 font-bold">🏆 In the Prize Zone!</span>}
            </div>
          )}

          {/* Sub Navigation */}
          <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'leaderboard' ? 'bg-amber-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Leaderboard
            </button>
            <button
              onClick={() => setActiveTab('prizes')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'prizes' ? 'bg-amber-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Prize Ladder
            </button>
            <button
              onClick={() => setActiveTab('hall_of_fame')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'hall_of_fame' ? 'bg-amber-500 text-black shadow-sm' : 'text-neutral-400 hover:text-white'
              }`}
            >
              Hall of Fame
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: MONTHLY LEADERBOARD */}
          {activeTab === 'leaderboard' && (
            <div className="space-y-4">
              {/* Leaderboard Champion Spotlight */}
              {topLeader && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-neutral-900 to-amber-500/10 border-2 border-amber-400/60 shadow-xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative">
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-500 flex items-center justify-center text-black font-black text-2xl shadow-lg">
                        👑
                      </div>
                      <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-amber-400 text-black font-black text-[9px]">
                        #1
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-amber-400 tracking-wider block">
                        CURRENT MONTHLY POLE POSITION
                      </span>
                      <h3 className="text-lg font-black text-white">{topLeader.username}</h3>
                      <div className="flex items-center gap-2 text-xs text-neutral-400 mt-0.5">
                        <span className="text-amber-300 font-bold font-mono">{topLeader.monthlyPoints.toLocaleString()} Monthly Points</span>
                        <span>•</span>
                        <span>{topLeader.triviaWins} Trivia Wins</span>
                        <span>•</span>
                        <span className="flex items-center gap-0.5 text-orange-400">
                          <Flame className="w-3 h-3 fill-current" /> {topLeader.streakHigh}x Combo High
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold block">Current Projected Reward</span>
                    <span className="text-sm font-black text-amber-300">{prizes[0]?.reward || '$250 Cash'}</span>
                  </div>
                </div>
              )}

              {/* Roster List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase font-bold text-neutral-500 px-3">
                  <span>Rank &amp; Member</span>
                  <div className="flex items-center gap-6">
                    <span className="hidden sm:inline">Stats</span>
                    <span>Monthly Points</span>
                  </div>
                </div>

                {monthlyLeaderboard.map((entry, index) => {
                  const isCurrent = entry.userId === currentUserId;
                  const rank = index + 1;

                  return (
                    <div
                      key={entry.userId}
                      className={`flex items-center justify-between p-3 rounded-2xl border transition ${
                        isCurrent
                          ? 'bg-fuchsia-950/40 border-fuchsia-500/60 shadow-md'
                          : rank <= 3
                          ? 'bg-neutral-950/70 border-amber-500/30'
                          : 'bg-neutral-950/40 border-neutral-800'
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
                            <span className="font-bold text-sm text-white truncate">{entry.username}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.2 rounded bg-fuchsia-500/30 text-fuchsia-300 text-[9px] font-bold">
                                YOU
                              </span>
                            )}
                            {rank === 1 && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold">
                                Projected #1
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-neutral-400 block sm:hidden">
                            {entry.triviaWins} wins • {entry.streakHigh}x high combo
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 shrink-0">
                        <div className="text-right text-xs text-neutral-400 hidden sm:block">
                          <span>{entry.triviaWins} Wins</span>
                          <span className="mx-1.5 text-neutral-600">•</span>
                          <span className="text-orange-400 font-semibold">{entry.streakHigh}x Combo High</span>
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-mono font-black text-amber-400">
                            {entry.monthlyPoints.toLocaleString()}
                          </span>
                          <span className="block text-[9px] uppercase font-bold text-neutral-500">pts</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: PRIZE LADDER */}
          {activeTab === 'prizes' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Monthly Prize Pool</h3>
                  <p className="text-xs text-neutral-400">Awarded on the final day of {currentMonth} at midnight</p>
                </div>

                {isHost && !isEditingPrizes && (
                  <button
                    onClick={() => setIsEditingPrizes(true)}
                    className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-neutral-200 border border-neutral-700 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-amber-400" /> Edit Prizes
                  </button>
                )}

                {isHost && isEditingPrizes && (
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
                      <Check className="w-3.5 h-3.5" /> Save Changes
                    </button>
                  </div>
                )}
              </div>

              {/* Prize Cards */}
              <div className="space-y-3">
                {prizes.map((prize, idx) => (
                  <div
                    key={prize.rank}
                    className={`p-4 rounded-2xl bg-neutral-950/80 border ${
                      idx === 0
                        ? 'border-amber-500/50 ring-1 ring-amber-500/30'
                        : idx === 1
                        ? 'border-slate-400/40'
                        : 'border-amber-800/40'
                    } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-2xl shrink-0 shadow-md">
                        {prize.icon}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              idx === 0
                                ? 'bg-amber-500 text-black'
                                : idx === 1
                                ? 'bg-slate-300 text-black'
                                : 'bg-amber-700 text-white'
                            }`}
                          >
                            {prize.badge}
                          </span>
                          <span className="text-xs font-bold text-neutral-400">
                            Est. Value: {prize.valueEstimate}
                          </span>
                        </div>

                        {isEditingPrizes ? (
                          <div className="space-y-2 pt-1">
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
                          </div>
                        ) : (
                          <>
                            <h4 className="text-base font-black text-white">{prize.title}</h4>
                            <p className="text-xs text-neutral-300 font-medium">{prize.reward}</p>
                            <p className="text-[11px] text-neutral-400">{prize.description}</p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {rulesSummary && (
                <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800/80 text-xs text-neutral-400">
                  <strong className="text-amber-400 block mb-1">Championship Rules:</strong>
                  {rulesSummary}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PAST CHAMPIONS */}
          {activeTab === 'hall_of_fame' && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-white">Hall of Monthly Champions</h3>
                <p className="text-xs text-neutral-400">Honoring top points leaders from previous seasons</p>
              </div>

              <div className="space-y-2">
                {pastChampions.map((champ, idx) => (
                  <div
                    key={champ.month + idx}
                    className="p-3.5 rounded-2xl bg-neutral-950/70 border border-neutral-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold">
                        🏆
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-amber-400 uppercase tracking-wider">
                            {champ.month}
                          </span>
                          <span className="px-2 py-0.2 rounded-full bg-neutral-800 text-[10px] text-neutral-300">
                            {champ.badge}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white">{champ.winnerName}</h4>
                        <span className="text-[11px] text-neutral-400">Prize Awarded: {champ.prizeAwarded}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-mono font-bold text-neutral-200">
                        {champ.totalPoints.toLocaleString()}
                      </span>
                      <span className="block text-[9px] uppercase font-bold text-neutral-500">Final Pts</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between gap-3">
          {isHost && onResetSeason && (
            <button
              onClick={() => {
                if (window.confirm('Are you sure you want to archive this month and reset the monthly season?')) {
                  onResetSeason();
                }
              }}
              className="py-1.5 px-3 rounded-xl bg-red-950/60 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Monthly Season
            </button>
          )}

          <div className="ml-auto">
            <button
              onClick={onClose}
              className="py-2 px-5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </DraggableModalWrapper>
  );
};
