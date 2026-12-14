import React, { useState, useEffect } from 'react';
import { SmartAutoFillAnalysis, SmartAutoFillSuggestion } from '../types';
import {
  Sparkles,
  Zap,
  Flame,
  Music,
  CheckCircle2,
  RefreshCw,
  Plus,
  Loader2,
  TrendingUp,
  Radio,
  ChevronDown,
  Layers,
  ThumbsUp,
} from 'lucide-react';

interface SmartAutoFillPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTracks: (tracks: Array<{ songTitle: string; artist: string; genre: string; era?: string; recommendedKeyShift?: number; notes?: string }>) => void;
  currentSongTitle?: string;
  queueCount: number;
}

export const SmartAutoFillPanel: React.FC<SmartAutoFillPanelProps> = ({
  isOpen,
  onClose,
  onApplyTracks,
  currentSongTitle,
  queueCount,
}) => {
  const [targetVibe, setTargetVibe] = useState<'peak_party' | 'singalong' | 'late_night' | 'warmup'>('peak_party');
  const [loading, setLoading] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<SmartAutoFillAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [allAdded, setAllAdded] = useState<boolean>(false);

  const fetchSuggestions = async (vibe = targetVibe) => {
    try {
      setLoading(true);
      setError(null);
      setAddedIds({});
      setAllAdded(false);

      const res = await fetch('/api/queue/smart-autofill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetVibe: vibe }),
      });

      if (!res.ok) {
        throw new Error('Failed to analyze crowd energy');
      }

      const data: SmartAutoFillAnalysis = await res.json();
      setAnalysis(data);
    } catch (err: unknown) {
      console.error(err);
      setError('Unable to load AI predictions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && !analysis) {
      fetchSuggestions();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAddSingle = (track: SmartAutoFillSuggestion) => {
    onApplyTracks([
      {
        songTitle: track.songTitle,
        artist: track.artist,
        genre: track.genre,
        era: track.era,
        recommendedKeyShift: track.recommendedKeyShift,
        notes: `AI Auto-Fill: ${track.matchReason}`,
      },
    ]);
    setAddedIds((prev) => ({ ...prev, [track.id]: true }));
  };

  const handleAddAll = () => {
    if (!analysis || !analysis.suggestions) return;
    const tracksToAdd = analysis.suggestions.map((s) => ({
      songTitle: s.songTitle,
      artist: s.artist,
      genre: s.genre,
      era: s.era,
      recommendedKeyShift: s.recommendedKeyShift,
      notes: `AI Auto-Fill: ${s.matchReason}`,
    }));
    onApplyTracks(tracksToAdd);
    setAllAdded(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-3xl shadow-2xl p-5 md:p-6 text-white space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-1/4 w-48 h-48 bg-gradient-to-br from-amber-500/10 to-fuchsia-600/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 relative z-10 border-b border-neutral-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-fuchsia-600 flex items-center justify-center text-white shadow-lg shadow-amber-500/20">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black font-display text-white">AI Smart Queue Auto-Fill</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Next 3 Tracks
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Analyzes live crowd telemetry, past singer history, and dancefloor momentum.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Energy & Crowd Telemetry Gauge */}
        {analysis && (
          <div className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-400 animate-bounce" />
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                  Current Crowd Energy:
                </span>
                <span className="text-sm font-black font-mono text-amber-400">
                  {analysis.currentEnergyScore}%
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 font-semibold border border-amber-500/20">
                  {analysis.currentEnergyScore >= 85 ? 'Peak Party Heat' : 'Warmup Flow'}
                </span>
              </div>

              {/* Vibe Mode Selector */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-neutral-500 text-[11px]">Vibe Target:</span>
                <select
                  value={targetVibe}
                  onChange={(e) => {
                    const newVibe = e.target.value as any;
                    setTargetVibe(newVibe);
                    fetchSuggestions(newVibe);
                  }}
                  className="bg-neutral-900 border border-neutral-700 rounded-lg px-2 py-1 text-xs text-white font-bold outline-none cursor-pointer"
                >
                  <option value="peak_party">🔥 Peak Dance Floor</option>
                  <option value="singalong">🎤 Massive Sing-Along</option>
                  <option value="late_night">🌙 Late Night Deep Groove</option>
                  <option value="warmup">🍹 Chill Warm-Up</option>
                </select>
              </div>
            </div>

            {/* Energy Bar visual */}
            <div className="w-full bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-800">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 via-amber-400 to-rose-500 transition-all duration-700"
                style={{ width: `${analysis.currentEnergyScore}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-neutral-400">
              <span>{analysis.crowdVibeSummary}</span>
              <div className="flex items-center gap-1.5">
                <span className="text-neutral-500">Historical Affinity:</span>
                {analysis.topHistoricalGenres.slice(0, 3).map((g) => (
                  <span key={g} className="px-1.5 py-0.5 rounded bg-neutral-900 text-neutral-300 text-[10px] font-mono border border-neutral-800">
                    {g}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Suggestions List */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-neutral-400">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
            <p className="text-xs font-semibold">
              Analyzing dancefloor momentum &amp; historical singer affinity...
            </p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center space-y-2">
            <p>{error}</p>
            <button
              onClick={() => fetchSuggestions()}
              className="py-1 px-3 bg-neutral-800 text-white rounded-lg font-bold"
            >
              Retry Analysis
            </button>
          </div>
        ) : analysis?.suggestions ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                Predicted Next 3 Floor-Fillers
              </h4>
              <button
                onClick={() => fetchSuggestions()}
                className="text-[11px] text-neutral-400 hover:text-white flex items-center gap-1 transition cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Re-Roll Suggestions
              </button>
            </div>

            {analysis.suggestions.map((song, idx) => {
              const isAdded = addedIds[song.id] || allAdded;

              return (
                <div
                  key={song.id}
                  className="p-3.5 rounded-2xl bg-neutral-950/70 border border-neutral-800 hover:border-neutral-700 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 font-black text-neutral-950 text-xs flex items-center justify-center shrink-0 shadow-md">
                      #{idx + 1}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-white truncate">{song.songTitle}</span>
                        <span className="text-xs text-neutral-300 font-medium">by {song.artist}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30 font-bold">
                          {song.vibeTag}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-neutral-400">
                        <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-300">
                          {song.genre}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-amber-300">
                          {song.era}
                        </span>
                        {song.bpm && (
                          <span className="text-[10px] text-neutral-500 font-mono">
                            {song.bpm} BPM
                          </span>
                        )}
                        <span className="text-emerald-400 font-bold text-[11px] flex items-center gap-0.5">
                          🔥 {song.danceFloorProbability}% Dance Floor Lock
                        </span>
                      </div>

                      <p className="text-[11px] text-neutral-400 italic mt-1.5 line-clamp-2">
                        “{song.matchReason}”
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex sm:flex-col items-center justify-end gap-1.5 self-end sm:self-center">
                    <button
                      disabled={isAdded}
                      onClick={() => handleAddSingle(song)}
                      className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                        isAdded
                          ? 'bg-neutral-800 text-emerald-400 border border-emerald-500/30'
                          : 'bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Added
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 text-cyan-400" /> Add Track
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Bottom Actions */}
        <div className="pt-3 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-neutral-500">
            Current Queue: <strong className="text-white">{queueCount} songs</strong> • Auto-populates into live queue
          </span>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold transition cursor-pointer w-1/3 sm:w-auto"
            >
              Done
            </button>

            <button
              disabled={allAdded || loading}
              onClick={handleAddAll}
              className={`flex-1 sm:flex-none py-2.5 px-5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition active:scale-95 cursor-pointer ${
                allAdded
                  ? 'bg-emerald-600 text-white cursor-default'
                  : 'bg-gradient-to-r from-amber-500 via-rose-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-neutral-950 shadow-amber-500/20'
              }`}
            >
              {allAdded ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> All 3 Tracks In Queue!
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 fill-current" /> Auto-Fill All 3 to Queue
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
