import React, { useState } from 'react';
import { SongWishlistRequest } from '../types';
import { Sparkles, Search, Music2, Mic, Clock, HelpCircle, X, Send } from 'lucide-react';
import { DraggableModalWrapper, ModalNavItem } from './DraggableModalWrapper';

interface SongWishlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitWishlist: (item: {
    songTitle: string;
    artist: string;
    preferredFormat: 'karaoke' | 'music' | 'any';
    notes?: string;
  }) => void;
  defaultTitle?: string;
  defaultArtist?: string;
  isEmbedded?: boolean;
  currentModalId?: string;
  onNavigateModal?: (modalId: string) => void;
  availableModals?: ModalNavItem[];
}

export const SongWishlistModal: React.FC<SongWishlistModalProps> = ({
  isOpen,
  onClose,
  onSubmitWishlist,
  defaultTitle = '',
  defaultArtist = '',
  isEmbedded = false,
  currentModalId = 'wishlist',
  onNavigateModal,
  availableModals,
}) => {
  const [songTitle, setSongTitle] = useState(defaultTitle);
  const [artist, setArtist] = useState(defaultArtist);
  const [preferredFormat, setPreferredFormat] = useState<'karaoke' | 'music' | 'any'>('karaoke');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Update if defaults change
  React.useEffect(() => {
    if (defaultTitle) setSongTitle(defaultTitle);
    if (defaultArtist) setArtist(defaultArtist);
    setSubmitted(false);
  }, [defaultTitle, defaultArtist, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!songTitle.trim() || !artist.trim()) return;

    onSubmitWishlist({
      songTitle: songTitle.trim(),
      artist: artist.trim(),
      preferredFormat,
      notes: notes.trim() || undefined,
    });

    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      onClose();
    }, 1600);
  };

  const modalInnerContent = (
    <div className="space-y-4">
      {/* 3-MONTH AI SEARCH PROMISE BANNER */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-fuchsia-500/10 to-amber-500/10 border border-amber-500/30 text-xs text-neutral-300 space-y-1.5">
        <div className="flex items-center gap-2 text-amber-400 font-bold">
          <Clock className="w-4 h-4" />
          <span>Automated 3-Month AI Availability Search</span>
        </div>
        <p className="text-[11px] text-neutral-400 leading-relaxed">
          Our automated scanner searches Karaoke Cloud catalogs, YouTube stems, and digital record pools <strong>once every 2 weeks for the next 3 months</strong>. When located, it’s automatically queued for the DJ to import!
        </p>
      </div>

      {submitted ? (
        <div className="py-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-2xl animate-bounce">
            ✓
          </div>
          <h3 className="text-lg font-bold text-white">Wishlist Request Submitted!</h3>
          <p className="text-xs text-neutral-400">
            AI search initiated! The DJ and other audience members can now see &amp; upvote your song.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1">
              Song Title <span className="text-fuchsia-400">*</span>
            </label>
            <input
              type="text"
              required
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              placeholder="e.g. Lose Yourself, Cruel Summer, Flowers"
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1">
              Artist / Band <span className="text-fuchsia-400">*</span>
            </label>
            <input
              type="text"
              required
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="e.g. Eminem, Taylor Swift, Miley Cyrus"
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
            />
          </div>

          {/* Target Track Format */}
          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1.5">
              Desired Format
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPreferredFormat('karaoke')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  preferredFormat === 'karaoke'
                    ? 'border-fuchsia-500 bg-fuchsia-500/20 text-fuchsia-300 shadow-sm'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                }`}
              >
                <Mic className="w-3.5 h-3.5" /> Karaoke Track
              </button>
              <button
                type="button"
                onClick={() => setPreferredFormat('music')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  preferredFormat === 'music'
                    ? 'border-cyan-500 bg-cyan-500/20 text-cyan-300 shadow-sm'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                }`}
              >
                <Music2 className="w-3.5 h-3.5" /> DJ Music Track
              </button>
              <button
                type="button"
                onClick={() => setPreferredFormat('any')}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  preferredFormat === 'any'
                    ? 'border-amber-500 bg-amber-500/20 text-amber-300 shadow-sm'
                    : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-white'
                }`}
              >
                Either Format
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-300 mb-1">
              Dedication or Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. For our anniversary group sing-along!"
              className="w-full bg-neutral-950 border border-neutral-800 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-neutral-500 outline-none transition"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl text-neutral-400 hover:text-white text-xs font-bold transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer transition"
            >
              <Send className="w-3.5 h-3.5" /> Submit to Wishlist &amp; AI Scan
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (isEmbedded) {
    return (
      <div className="w-full animate-fadeIn bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl">
        {modalInnerContent}
      </div>
    );
  }

  return (
    <DraggableModalWrapper
      isOpen={isOpen}
      onClose={onClose}
      title="Song Not in Library? Wishlist"
      subtitle="Request it & our AI Agent will track it down for the host"
      icon={<Sparkles className="w-4 h-4 text-amber-400" />}
      modalKey="song_wishlist_modal"
      defaultWidth="max-w-xl"
      currentModalId={currentModalId}
      onNavigateModal={onNavigateModal}
      availableModals={availableModals}
    >
      {modalInnerContent}
    </DraggableModalWrapper>
  );
};
