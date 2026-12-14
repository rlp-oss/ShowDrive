import React, { useState } from 'react';
import {
  MusicBingoGameState,
  MusicBingoGenreTheme,
  MusicBingoTrack,
  MusicBingoCalledSong,
  MusicBingoClaim,
  PromotionsReceipt,
} from '../types';

interface MusicBingoHostProps {
  bingoState?: MusicBingoGameState;
  promotionsReceipts?: PromotionsReceipt[];
  onStartRound: (roundNumber?: number, themeId?: string) => void;
  onCallSong: (songId: string, letter?: 'B' | 'I' | 'N' | 'G' | 'O') => void;
  onVerifyBingo: (claimId: string, approved: boolean, pointsAwarded?: number) => void;
  onAdvanceRound: (nextThemeId?: string) => void;
  onResetGame: () => void;
  onOpenPromotionsModal: () => void;
}

export const MusicBingoHost: React.FC<MusicBingoHostProps> = ({
  bingoState,
  promotionsReceipts = [],
  onStartRound,
  onCallSong,
  onVerifyBingo,
  onAdvanceRound,
  onResetGame,
  onOpenPromotionsModal,
}) => {
  const [selectedThemeId, setSelectedThemeId] = useState<string>(
    bingoState?.currentTheme?.id || 'theme_80s_rock'
  );
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedLetter, setSelectedLetter] = useState<'AUTO' | 'B' | 'I' | 'N' | 'G' | 'O'>('AUTO');

  if (!bingoState) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
        <p className="text-lg font-medium text-white mb-2">Singer Bingo Jackpot Deck Offline</p>
        <p className="text-sm mb-4">Initialize the Singer Bingo Jackpot engine to host interactive rounds for guests.</p>
        <button
          onClick={() => onStartRound(1, selectedThemeId)}
          className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold rounded-xl hover:brightness-110 shadow-lg shadow-teal-900/30 transition-all cursor-pointer"
        >
          Start Singer Bingo Jackpot Round 1
        </button>
      </div>
    );
  }

  const { currentTheme, availableThemes, roundNumber, calledSongs, currentSong, claims, roundWinners, status } =
    bingoState;

  const calledSongIds = new Set(calledSongs.map((c) => c.songId));
  const uncalledTracks = (currentTheme?.tracks || []).filter((t) => !calledSongIds.has(t.id));

  const filteredUncalled = uncalledTracks.filter(
    (t) =>
      t.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
      t.artist.toLowerCase().includes(filterQuery.toLowerCase()) ||
      t.genre.toLowerCase().includes(filterQuery.toLowerCase())
  );

  const handleQuickNextCall = () => {
    if (uncalledTracks.length === 0) return;
    const randomTrack = uncalledTracks[Math.floor(Math.random() * uncalledTracks.length)];
    const letter = selectedLetter === 'AUTO' ? undefined : selectedLetter;
    onCallSong(randomTrack.id, letter);
  };

  const letters: Array<'B' | 'I' | 'N' | 'G' | 'O'> = ['B', 'I', 'N', 'G', 'O'];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-6 shadow-2xl">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 via-pink-500 to-purple-600 flex items-center justify-center text-2xl shadow-lg shadow-pink-900/40">
            🎶
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black tracking-tight text-white uppercase">Singer Bingo Jackpot Console</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-pink-500/20 text-pink-300 border border-pink-500/30">
                Round {roundNumber}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                  status === 'round_active' || status === 'song_calling'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
              >
                {status.replace('_', ' ').toUpperCase()}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Host live rounds • 5x5 card daubing for guests • Auto-verified winner claims • Night-end report audit
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onOpenPromotionsModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-bold transition-all cursor-pointer shadow-sm"
            title="View receipts, monthly top-up & download accounting promotions report"
          >
            <span>🧾</span>
            <span>Promotions & Audit ({promotionsReceipts.length})</span>
          </button>
          <button
            onClick={() => onAdvanceRound()}
            className="px-3.5 py-2 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 text-xs font-bold transition-all cursor-pointer"
          >
            Advance to Round {roundNumber + 1} ⏩
          </button>
          <button
            onClick={onResetGame}
            className="px-3 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/40 text-xs font-medium transition-all cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Theme selection & Round stats */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Round Theme Card */}
        <div className="lg:col-span-3 bg-slate-950/70 border border-slate-800/80 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-pink-400">Current Round Theme</span>
              <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                <span>{currentTheme?.icon}</span>
                <span>{currentTheme?.name}</span>
                <span className="text-xs font-normal px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {currentTheme?.eraLabel}
                </span>
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400">Switch Theme:</label>
              <select
                value={selectedThemeId}
                onChange={(e) => {
                  setSelectedThemeId(e.target.value);
                  onStartRound(roundNumber, e.target.value);
                }}
                className="bg-slate-900 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-pink-500 cursor-pointer"
              >
                {availableThemes.map((th) => (
                  <option key={th.id} value={th.id}>
                    {th.icon} {th.name} ({th.eraLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-400 mb-3">{currentTheme?.description}</p>

          <div className="flex items-center gap-4 text-xs font-medium text-slate-300 flex-wrap">
            <span className="flex items-center gap-1.5 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              Called: <strong>{calledSongs.length}</strong> / {currentTheme?.tracks?.length || 0}
            </span>
            <span className="flex items-center gap-1.5 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-800">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              Remaining: <strong>{uncalledTracks.length}</strong>
            </span>
            <span className="flex items-center gap-1.5 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-800">
              <span className="w-2 h-2 rounded-full bg-purple-400"></span>
              Extra Card Cost: <strong>{bingoState.extraCardCostPoints || 200} pts</strong> (1st card free!)
            </span>
            <span className="flex items-center gap-1.5 bg-slate-900 px-2.5 py-1 rounded-md border border-slate-800">
              <span className="w-2 h-2 rounded-full bg-pink-400"></span>
              Verified Winners: <strong>{roundWinners.length}</strong>
            </span>
          </div>
        </div>

        {/* Big Next Call Trigger */}
        <div className="bg-gradient-to-br from-indigo-950/70 via-purple-950/60 to-slate-950 border border-indigo-800/40 rounded-xl p-4 flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold text-indigo-300 uppercase tracking-wide">Track Caller</span>
            <div className="mt-2 flex items-center gap-1 text-xs">
              <span className="text-slate-400">Letter:</span>
              {(['AUTO', 'B', 'I', 'N', 'G', 'O'] as const).map((letKey) => (
                <button
                  key={letKey}
                  onClick={() => setSelectedLetter(letKey)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-all ${
                    selectedLetter === letKey
                      ? 'bg-pink-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {letKey}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={handleQuickNextCall}
            disabled={uncalledTracks.length === 0}
            className="w-full mt-4 py-3 bg-gradient-to-r from-pink-600 via-rose-600 to-amber-500 hover:brightness-110 active:scale-[0.98] text-white font-extrabold rounded-xl shadow-lg shadow-pink-900/40 text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
          >
            <span>📢</span>
            <span>Call Random Track</span>
          </button>
        </div>
      </div>

      {/* Current Called Song Spotlight */}
      {currentSong ? (
        <div className="bg-gradient-to-r from-pink-950/80 via-purple-950/80 to-slate-900 border-2 border-pink-500/50 rounded-2xl p-5 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 transform translate-x-4 -translate-y-4 w-32 h-32 bg-pink-500/10 rounded-full blur-2xl pointer-events-none"></div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-500 to-purple-600 flex flex-col items-center justify-center shadow-lg shadow-pink-900/60 font-black text-white">
                <span className="text-xs uppercase tracking-widest text-pink-200">Letter</span>
                <span className="text-2xl leading-none">{currentSong.letter}</span>
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded bg-pink-500/30 text-pink-200 text-xs font-bold border border-pink-500/40">
                    Call #{currentSong.callNumber}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date(currentSong.calledAt).toLocaleTimeString()}
                  </span>
                </div>
                <h3 className="text-2xl font-black text-white tracking-tight leading-tight">
                  {currentSong.title}
                </h3>
                <p className="text-base text-pink-300 font-semibold">{currentSong.artist}</p>
                {currentSong.audioHint && (
                  <p className="text-xs text-slate-400 mt-1 italic flex items-center gap-1">
                    <span>💡 Hint:</span>
                    <span>{currentSong.audioHint}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs text-slate-400 block mb-1">Live Host DJ Action</span>
              <button
                onClick={handleQuickNextCall}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg border border-slate-700 transition-all cursor-pointer"
              >
                Call Next Song ⏩
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-950/40 border border-dashed border-slate-800 rounded-xl p-4 text-center text-slate-500 text-sm">
          No song called yet in Round {roundNumber}. Click "Call Random Track" above or choose a track from the catalog below.
        </div>
      )}

      {/* Winner Claims Section */}
      {claims.length > 0 && (
        <div className="bg-amber-950/40 border border-amber-600/50 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-2">
              <span>🏆</span>
              <span>BINGO Winner Claims ({claims.length})</span>
            </h4>
            <span className="text-xs text-amber-400 font-medium">Automatic verification active</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {claims.map((claim) => (
              <div
                key={claim.id}
                className="bg-slate-900/90 border border-amber-500/40 rounded-lg p-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-white text-sm">{claim.playerUsername}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        claim.verified
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      {claim.verified ? 'Verified Winner' : 'Pending Check'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-300 font-medium">
                    Pattern: <strong>{claim.pattern.replace('_', ' ').toUpperCase()}</strong>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Card #{claim.cardId.slice(-6)} • {new Date(claim.claimedAt).toLocaleTimeString()}
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xs font-bold text-emerald-400">+{claim.pointsAwarded || 1000} pts</span>
                  {!claim.verified && (
                    <button
                      onClick={() => onVerifyBingo(claim.id, true, 1000)}
                      className="ml-auto px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                    >
                      Approve BINGO
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* B-I-N-G-O Called Tracks Matrix */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
          <span>📋</span>
          <span>Called Songs Board ({calledSongs.length} Called)</span>
        </h4>

        <div className="grid grid-cols-5 gap-2">
          {letters.map((letChar) => {
            const letterSongs = calledSongs.filter((c) => c.letter === letChar);
            return (
              <div key={letChar} className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                <div className="text-center pb-2 border-b border-slate-800 font-black text-xl text-pink-400">
                  {letChar}
                  <span className="text-[10px] font-normal text-slate-500 block">
                    {letterSongs.length} tracks
                  </span>
                </div>
                <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {letterSongs.length === 0 ? (
                    <p className="text-[11px] text-slate-600 text-center py-4">None yet</p>
                  ) : (
                    letterSongs.map((c) => (
                      <div
                        key={c.songId}
                        className="bg-slate-950/80 border border-slate-800/80 rounded p-1.5 text-[11px]"
                      >
                        <div className="font-semibold text-white truncate" title={c.title}>
                          {c.title}
                        </div>
                        <div className="text-slate-400 truncate text-[10px]" title={c.artist}>
                          {c.artist}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Uncalled Theme Tracks & Manual Selection */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <span>🎵</span>
            <span>Available Theme Tracks ({uncalledTracks.length} Uncalled)</span>
          </h4>
          <input
            type="text"
            placeholder="Search song, artist, genre..."
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            className="bg-slate-900 border border-slate-700 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-pink-500 w-64"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
          {filteredUncalled.map((t) => (
            <div
              key={t.id}
              className="bg-slate-900/90 border border-slate-800 hover:border-pink-500/50 rounded-lg p-2.5 flex items-center justify-between gap-2 transition-all"
            >
              <div className="min-w-0">
                <div className="font-bold text-white text-xs truncate" title={t.title}>
                  {t.title}
                </div>
                <div className="text-slate-400 text-[11px] truncate">{t.artist}</div>
                <div className="text-[10px] text-pink-400 font-mono">
                  {t.releaseYear} • {t.genre}
                </div>
              </div>
              <button
                onClick={() => onCallSong(t.id, selectedLetter === 'AUTO' ? undefined : selectedLetter)}
                className="shrink-0 px-2.5 py-1.5 bg-pink-600/30 hover:bg-pink-600 text-pink-300 hover:text-white rounded-lg text-xs font-bold transition-all cursor-pointer"
                title="Call this track"
              >
                Call
              </button>
            </div>
          ))}
          {filteredUncalled.length === 0 && (
            <p className="col-span-full text-center text-xs text-slate-500 py-6">
              All tracks from this theme have been called or no tracks match your search filter.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
