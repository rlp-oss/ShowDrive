import React, { useState } from 'react';
import {
  MusicBingoGameState,
  MusicBingoCard,
  MusicBingoCell,
  MusicBingoCalledSong,
} from '../types';

interface MusicBingoGuestProps {
  bingoState?: MusicBingoGameState;
  playerId: string;
  username: string;
  userPoints: number;
  onGenerateCard: (isExtraCard?: boolean) => void;
  onDaubCell: (cardId: string, cellId: string) => void;
  onClaimBingo: (cardId: string) => void;
  onOpenPromotionsModal: () => void;
}

export const MusicBingoGuest: React.FC<MusicBingoGuestProps> = ({
  bingoState,
  playerId,
  username,
  userPoints,
  onGenerateCard,
  onDaubCell,
  onClaimBingo,
  onOpenPromotionsModal,
}) => {
  const [activeCardIndex, setActiveCardIndex] = useState<number>(0);
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);

  if (!bingoState) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-slate-400">
        <span className="text-3xl block mb-2">🎶</span>
        <h3 className="text-base font-bold text-white mb-1">Singer Bingo Jackpot Not In Progress</h3>
        <p className="text-xs">The host will launch the next Singer Bingo Jackpot round shortly. Stay tuned!</p>
      </div>
    );
  }

  const { roundNumber, currentTheme, calledSongs, currentSong, cards, roundWinners } = bingoState;
  const playerCards: MusicBingoCard[] = cards[playerId] || [];
  const activeCard = playerCards[activeCardIndex] || playerCards[0] || null;

  const calledSongIds = new Set(calledSongs.map((c) => c.songId));

  const handleClaim = (cardId: string) => {
    onClaimBingo(cardId);
    setClaimFeedback('Checking BINGO claim against called tracks...');
    setTimeout(() => {
      setClaimFeedback(null);
    }, 5000);
  };

  const letters: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];

  return (
    <div className="space-y-4">
      {/* Top Banner: Round & Points */}
      <div className="bg-gradient-to-r from-pink-950/80 via-purple-950/80 to-slate-900 border border-pink-500/40 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{currentTheme?.icon || '🎵'}</span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black uppercase text-pink-400 tracking-wider">
                  Round {roundNumber}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 font-bold">
                  {currentTheme?.eraLabel}
                </span>
              </div>
              <h2 className="text-sm font-extrabold text-white">{currentTheme?.name}</h2>
            </div>
          </div>

          <div className="text-right">
            <button
              onClick={onOpenPromotionsModal}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-amber-300 px-2.5 py-1 rounded-lg border border-amber-500/30 font-bold transition-all cursor-pointer"
            >
              ⭐ {userPoints} pts
            </button>
          </div>
        </div>

        {/* Current Song Callout */}
        {currentSong ? (
          <div className="bg-slate-900/90 border border-pink-500/40 rounded-xl p-3 flex items-center justify-between gap-3 mt-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-500 to-purple-600 flex flex-col items-center justify-center text-white font-black shrink-0">
                <span className="text-[9px] uppercase tracking-widest text-pink-200">Col</span>
                <span className="text-lg leading-none">{currentSong.letter}</span>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-pink-300 uppercase font-bold">
                  Now Playing (Call #{currentSong.callNumber})
                </div>
                <div className="text-sm font-black text-white truncate">{currentSong.title}</div>
                <div className="text-xs text-slate-300 truncate">{currentSong.artist}</div>
              </div>
            </div>
            <span className="animate-ping w-2.5 h-2.5 rounded-full bg-pink-400 shrink-0"></span>
          </div>
        ) : (
          <p className="text-xs text-slate-400 mt-2 text-center">
            Host has not called the first song yet. Get your card ready!
          </p>
        )}
      </div>

      {/* Card Generation Bar */}
      {playerCards.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center text-3xl shadow-lg shadow-pink-900/40">
            🎟️
          </div>
          <div>
            <h3 className="text-base font-extrabold text-white">Get Your Free Round {roundNumber} Card</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Everyone receives <strong>1 Free Singer Bingo Jackpot Card</strong> per round. Tap below to generate your unique 5x5 card for {currentTheme?.name}!
            </p>
          </div>

          <button
            onClick={() => onGenerateCard(false)}
            className="w-full py-3.5 bg-gradient-to-r from-pink-600 via-rose-600 to-purple-600 hover:brightness-110 active:scale-[0.98] text-white font-black rounded-xl shadow-lg shadow-pink-900/50 text-sm transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <span>✨</span>
            <span>Generate Free Singer Bingo Card</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Multi-Card Switcher & Extra Card Purchase */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1">
            <div className="flex items-center gap-1.5 shrink-0">
              {playerCards.map((card, idx) => (
                <button
                  key={card.id}
                  onClick={() => setActiveCardIndex(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeCardIndex === idx
                      ? 'bg-pink-600 text-white shadow-md shadow-pink-900/40'
                      : 'bg-slate-800/90 text-slate-400 hover:text-white border border-slate-700/60'
                  }`}
                >
                  Card #{idx + 1} {card.cardIndex === 0 ? '(Free)' : '(Extra)'}
                  {card.isWinner && ' 🏆'}
                </button>
              ))}
            </div>

            <button
              onClick={() => onGenerateCard(true)}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-purple-900/60 hover:bg-purple-800/80 border border-purple-500/40 text-purple-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
              title="Spend 200 points to play an extra card and double your win odds!"
            >
              <span>+</span>
              <span>Extra Card (200 pts)</span>
            </button>
          </div>

          {/* 5x5 Interactive B-I-N-G-O Matrix */}
          {activeCard && (
            <div className="bg-slate-900 border-2 border-slate-800 rounded-2xl p-3 shadow-2xl space-y-3">
              {/* Matrix Column Letters */}
              <div className="grid grid-cols-5 gap-1 text-center">
                {letters.map((letChar) => (
                  <div
                    key={letChar}
                    className="py-1.5 rounded-lg bg-gradient-to-b from-slate-800 to-slate-900 font-black text-sm text-pink-400 border border-slate-700/60 shadow-inner"
                  >
                    {letChar}
                  </div>
                ))}
              </div>

              {/* 25 Cells Grid */}
              <div className="grid grid-cols-5 gap-1.5">
                {activeCard.cells.map((cell) => {
                  const wasSongCalled = cell.songId ? calledSongIds.has(cell.songId) : false;
                  return (
                    <button
                      key={cell.id}
                      onClick={() => onDaubCell(activeCard.id, cell.id)}
                      disabled={cell.isFreeSpace}
                      className={`relative aspect-square p-1 rounded-xl flex flex-col items-center justify-center text-center transition-all cursor-pointer select-none ${
                        cell.isFreeSpace
                          ? 'bg-gradient-to-br from-amber-500/30 via-pink-500/30 to-purple-600/40 border-2 border-amber-400/80 text-amber-200 shadow-md shadow-amber-900/30'
                          : cell.isDaubed
                          ? 'bg-gradient-to-br from-pink-600 to-purple-700 border-2 border-pink-300 text-white shadow-md shadow-pink-900/50 scale-[0.98]'
                          : wasSongCalled
                          ? 'bg-slate-800/90 border-2 border-amber-400/70 text-slate-200 hover:border-pink-400'
                          : 'bg-slate-950/80 border border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      {/* Daub Stamp overlay */}
                      {cell.isDaubed && (
                        <div className="absolute inset-0 rounded-xl bg-pink-500/30 flex items-center justify-center pointer-events-none">
                          <span className="text-xl drop-shadow-md">🟣</span>
                        </div>
                      )}

                      {/* Called Badge */}
                      {wasSongCalled && !cell.isDaubed && !cell.isFreeSpace && (
                        <span className="absolute top-1 right-1 text-[8px] font-black bg-amber-400 text-slate-950 px-1 rounded-full uppercase leading-none py-0.5">
                          Hit!
                        </span>
                      )}

                      {cell.isFreeSpace ? (
                        <div className="space-y-0.5">
                          <span className="text-base leading-none block">⭐</span>
                          <span className="text-[9px] font-black uppercase tracking-wider block">
                            FREE JAM
                          </span>
                        </div>
                      ) : (
                        <div className="relative z-10 w-full overflow-hidden px-0.5">
                          <div className="text-[10px] font-black leading-tight line-clamp-2">
                            {cell.title}
                          </div>
                          <div className="text-[8px] text-slate-400 font-medium truncate mt-0.5">
                            {cell.artist}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Big "CALL BINGO!" Trigger Button */}
              <div className="pt-2">
                <button
                  onClick={() => handleClaim(activeCard.id)}
                  className="w-full py-4 bg-gradient-to-r from-amber-500 via-pink-600 to-purple-600 hover:brightness-110 active:scale-[0.98] text-white font-black rounded-xl shadow-xl shadow-pink-900/50 text-base uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>🎉</span>
                  <span>CALL BINGO!</span>
                  <span>🏆</span>
                </button>
              </div>

              {claimFeedback && (
                <div className="p-2.5 rounded-xl bg-pink-950/60 border border-pink-500/40 text-center text-xs text-pink-200 animate-pulse">
                  {claimFeedback}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Round Winners Banner */}
      {roundWinners.length > 0 && (
        <div className="bg-slate-900/80 border border-amber-500/40 rounded-xl p-3">
          <div className="flex items-center gap-2 mb-2 text-xs font-bold uppercase text-amber-300">
            <span>👑</span>
            <span>Round {roundNumber} Champions</span>
          </div>
          <div className="space-y-1">
            {roundWinners.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between text-xs bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800"
              >
                <span className="font-bold text-white">{w.playerUsername}</span>
                <span className="text-[11px] text-amber-400">
                  {w.pattern.replace('_', ' ').toUpperCase()} • +{w.pointsAwarded} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Info card on points and monthly top-up */}
      <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 flex items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          <span className="text-white font-semibold block">Need more points or want a deal?</span>
          <span>Claim your monthly 500 bonus points or redeem 10% off food receipts.</span>
        </div>
        <button
          onClick={onOpenPromotionsModal}
          className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold border border-amber-500/30 cursor-pointer"
        >
          Open Deals
        </button>
      </div>
    </div>
  );
};
