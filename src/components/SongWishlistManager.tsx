import React, { useState } from 'react';
import { SongWishlistRequest } from '../types';
import { Sparkles, ThumbsUp, RefreshCw, CheckCircle2, Clock, Search, FolderPlus, ChevronDown, ChevronUp, Music, Mic } from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

interface SongWishlistManagerProps {
  wishlist: SongWishlistRequest[];
  isHost?: boolean;
  currentPlayerId: string;
  onUpvote: (wishlistId: string) => void;
  onTriggerAiSearch?: (wishlistId: string) => void;
  onAcquireTrack?: (wishlistId: string) => void;
  onOpenWishlistModal?: () => void;
}

export const SongWishlistManager: React.FC<SongWishlistManagerProps> = ({
  wishlist,
  isHost = false,
  currentPlayerId,
  onUpvote,
  onTriggerAiSearch,
  onAcquireTrack,
  onOpenWishlistModal,
}) => {
  const [filter, setFilter] = useState<'all' | 'available' | 'searching' | 'acquired'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredItems = wishlist
    .filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.songTitle.toLowerCase().includes(q) ||
          item.artist.toLowerCase().includes(q) ||
          item.requestedBy.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => b.upvotes - a.upvotes);

  const handleUpvoteClick = (id: string) => {
    onUpvote(id);
    soundEngine.play('ding');
  };

  const formatDaysLeft = (targetTimestamp: number) => {
    const diff = targetTimestamp - Date.now();
    if (diff <= 0) return 'Due today';
    const days = Math.ceil(diff / (1000 * 3600 * 24));
    return `in ${days} ${days === 1 ? 'day' : 'days'}`;
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 md:p-6 shadow-2xl space-y-5">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/20">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg md:text-xl font-black text-white font-display">
                Song Wishlist &amp; AI Scanner
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40 text-[10px] font-bold uppercase tracking-wider">
                3-Month Auto Cycle
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Crowd-requested tracks not currently in library • AI scans every 2 weeks for 3 months
            </p>
          </div>
        </div>

        {onOpenWishlistModal && (
          <button
            onClick={onOpenWishlistModal}
            className="py-2 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer self-start sm:self-auto shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" /> Request Missing Song
          </button>
        )}
      </div>

      {/* FILTER TABS & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(['all', 'available', 'searching', 'acquired'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold capitalize transition cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-neutral-800 text-white border border-neutral-700'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab === 'all'
                ? `All (${wishlist.length})`
                : tab === 'available'
                ? `Ready to Import (${wishlist.filter((w) => w.status === 'available').length})`
                : tab === 'searching'
                ? `Scanning (${wishlist.filter((w) => w.status === 'searching').length})`
                : `Acquired (${wishlist.filter((w) => w.status === 'acquired').length})`}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search wishlist..."
            className="w-full sm:w-56 bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-neutral-500 outline-none transition"
          />
        </div>
      </div>

      {/* WISHLIST ITEMS */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center bg-neutral-950/60 border border-neutral-800/60 rounded-2xl space-y-2">
            <Sparkles className="w-8 h-8 mx-auto text-neutral-600" />
            <p className="text-xs font-bold text-neutral-400">No songs match this wishlist filter</p>
            {onOpenWishlistModal && (
              <button
                onClick={onOpenWishlistModal}
                className="text-xs text-amber-400 hover:underline font-bold"
              >
                Request a song now →
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const hasUpvoted = item.upvotedBy.includes(currentPlayerId);
            const isExpanded = expandedId === item.id;
            const latestScan = item.aiSearchHistory[0];

            return (
              <div
                key={item.id}
                className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 transition-all hover:border-neutral-700 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Upvote Button */}
                    <button
                      onClick={() => handleUpvoteClick(item.id)}
                      className={`flex flex-col items-center justify-center p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                        hasUpvoted
                          ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                          : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-white hover:border-neutral-700'
                      }`}
                      title={hasUpvoted ? 'Remove Upvote' : 'Upvote this song'}
                    >
                      <ThumbsUp className="w-4 h-4" />
                      <span className="text-[11px] font-mono font-bold mt-0.5">{item.upvotes}</span>
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-black text-white truncate">{item.songTitle}</h3>
                        <span className="text-xs text-neutral-400 truncate">— {item.artist}</span>

                        {/* Format Badge */}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                          item.preferredFormat === 'karaoke'
                            ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30'
                            : item.preferredFormat === 'music'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            : 'bg-neutral-800 text-neutral-300'
                        }`}>
                          {item.preferredFormat === 'karaoke' ? <Mic className="w-2.5 h-2.5" /> : <Music className="w-2.5 h-2.5" />}
                          {item.preferredFormat}
                        </span>

                        {/* Status Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            item.status === 'acquired'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                              : item.status === 'available'
                              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 animate-pulse'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                          }`}
                        >
                          {item.status === 'acquired'
                            ? '✓ In DJ Library'
                            : item.status === 'available'
                            ? '⚡ Located by AI'
                            : '⏳ AI Scanning'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-neutral-400 flex-wrap">
                        <span>Requested by <strong className="text-neutral-300">{item.requestedBy}</strong></span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-amber-400 font-mono">
                          <Clock className="w-3 h-3" /> Next AI check: {formatDaysLeft(item.nextScheduledSearchAt)}
                        </span>
                        {item.notes && (
                          <>
                            <span>•</span>
                            <span className="italic text-neutral-300">"{item.notes}"</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* ACTION CONTROLS */}
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    {/* Host Acquire Button */}
                    {isHost && item.status !== 'acquired' && onAcquireTrack && (
                      <button
                        onClick={() => onAcquireTrack(item.id)}
                        className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-emerald-600/20"
                        title="Add track directly to DJ active vault"
                      >
                        <FolderPlus className="w-3.5 h-3.5" /> Acquire to Library
                      </button>
                    )}

                    {/* Trigger AI Scan Now */}
                    {onTriggerAiSearch && (
                      <button
                        onClick={() => onTriggerAiSearch(item.id)}
                        className="py-1.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                        title="Force immediate AI scan across global sources"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-amber-400" /> Scan Now
                      </button>
                    )}

                    {/* Toggle Details button */}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="p-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
                      title="View AI scan history"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* EXPANDED AI SEARCH AUDIT TRAIL */}
                {isExpanded && (
                  <div className="p-3.5 rounded-xl bg-neutral-900 border border-neutral-800/80 space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] uppercase font-bold text-neutral-400 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" /> AI Scan Audit Trail &amp; Source Matches
                      </span>
                      <span className="text-[10px] text-neutral-400 font-mono">
                        Bi-weekly cycle • 3 months active window
                      </span>
                    </div>

                    <div className="space-y-2">
                      {item.aiSearchHistory.map((scan, sIdx) => (
                        <div
                          key={sIdx}
                          className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-amber-300">{scan.source}</span>
                            <span className="font-mono text-neutral-400">
                              {new Date(scan.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Match: {scan.confidence}%
                            </span>
                          </div>
                          {scan.matchTitle && (
                            <p className="text-white font-semibold text-[11px]">
                              Found: {scan.matchTitle} [{scan.matchFormat?.toUpperCase()}]
                            </p>
                          )}
                          <p className="text-neutral-400 text-[11px] leading-relaxed">{scan.statusNote}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
