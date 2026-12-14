import React, { useState } from 'react';
import { HostAnnouncement } from '../types';
import { Megaphone, Sparkles, X, Send, Tag, Flame } from 'lucide-react';

interface HostMessagingBarProps {
  activeAnnouncement: HostAnnouncement | null;
  onSetAnnouncement: (text: string, category: HostAnnouncement['category']) => void;
  onClearAnnouncement: () => void;
}

const PRESET_SPECIALS = [
  { text: '🍹 Happy Hour: 2-for-1 draft beers & cocktails at the bar until 10 PM!', category: 'specials' as const, label: 'Happy Hour 2-for-1' },
  { text: '🍕 Venue Special: Half-price sliders & nachos for the next 30 minutes!', category: 'specials' as const, label: 'Half-Price Snacks' },
  { text: '🎤 Karaoke Alert: 3 performance slots left in the queue! Get your requests in!', category: 'karaoke' as const, label: 'Karaoke Open Slots' },
  { text: '⚡ Trivia Mega-Round: Double score multipliers for this round!', category: 'trivia' as const, label: 'Double Points Round' },
  { text: '📸 Share your photos & stories using #ShowDriveLive on Instagram & TikTok!', category: 'general' as const, label: 'Social Tag Shoutout' },
];

export const HostMessagingBar: React.FC<HostMessagingBarProps> = ({
  activeAnnouncement,
  onSetAnnouncement,
  onClearAnnouncement,
}) => {
  const [customText, setCustomText] = useState('');
  const [category, setCategory] = useState<HostAnnouncement['category']>('specials');

  const handleBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim()) return;
    onSetAnnouncement(customText.trim(), category);
    setCustomText('');
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 shadow-xl space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white font-display">
              Host Broadcast Announcements &amp; Venue Specials
            </h3>
            <p className="text-[11px] text-neutral-400">
              Pushes live tickers and popups to the Big Stage Screen and Mobile Guest consoles
            </p>
          </div>
        </div>

        {activeAnnouncement && (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-bold animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Broadcasting Live
            </span>
            <button
              onClick={onClearAnnouncement}
              className="py-1 px-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white text-xs border border-neutral-700 transition"
              title="Dismiss Announcement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ACTIVE TICKER PREVIEW */}
      {activeAnnouncement && (
        <div className="p-3 rounded-xl bg-neutral-950 border border-amber-500/30 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold uppercase text-[10px]">
              {activeAnnouncement.category}
            </span>
            <span className="font-semibold text-neutral-200 truncate">{activeAnnouncement.text}</span>
          </div>
          <button
            onClick={onClearAnnouncement}
            className="text-neutral-500 hover:text-red-400 text-[11px] underline shrink-0"
          >
            Clear Broadcast
          </button>
        </div>
      )}

      {/* QUICK PRESETS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="text-[10px] uppercase font-bold text-neutral-500 shrink-0">Presets:</span>
        {PRESET_SPECIALS.map((preset, i) => (
          <button
            key={i}
            onClick={() => onSetAnnouncement(preset.text, preset.category)}
            className="py-1 px-2.5 rounded-lg bg-neutral-950 border border-neutral-800 hover:border-amber-500/50 hover:bg-neutral-800 text-[11px] text-neutral-300 shrink-0 transition flex items-center gap-1"
          >
            <Tag className="w-2.5 h-2.5 text-amber-400" />
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* CUSTOM BROADCAST COMPOSER */}
      <form onSubmit={handleBroadcast} className="flex items-center gap-2 pt-1">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as HostAnnouncement['category'])}
          className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-2 text-xs text-neutral-300 focus:outline-none focus:border-amber-500 shrink-0"
        >
          <option value="specials">🍹 Specials</option>
          <option value="karaoke">🎤 Karaoke</option>
          <option value="trivia">⚡ Trivia</option>
          <option value="general">📢 General</option>
        </select>

        <input
          type="text"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Type live announcement or bar special..."
          className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
        />

        <button
          type="submit"
          disabled={!customText.trim()}
          className="py-2 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-bold text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" /> Broadcast
        </button>
      </form>
    </div>
  );
};
