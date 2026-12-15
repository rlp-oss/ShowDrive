import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Disc3,
  GripHorizontal,
  Loader2,
  Mic,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';

export type PuzzlePieceId = 'vinyl' | 'mic' | 'fader' | 'wave';

interface PuzzleChallengeData {
  challengeId: string;
  challengeToken: string;
  pieceId: PuzzlePieceId;
  pieceLabel: string;
  slotY: number;
  stageImageUrl: string;
  maxAttempts: number;
  expiresInSec: number;
}

export interface SliderPuzzleChallengeProps {
  onVerified: (verificationToken: string | null) => void;
  resetTrigger?: number;
  accent?: 'fuchsia' | 'cyan';
  disabled?: boolean;
}

const STAGE_WIDTH = 360;
const STAGE_HEIGHT = 104;
const STAGE_PAD_X = 22;
const STAGE_USABLE_WIDTH = STAGE_WIDTH - STAGE_PAD_X * 2;
const SLOT_SIZE = 38;
const INITIAL_POSITION_X = 6;

const PieceIcon: React.FC<{ pieceId: PuzzlePieceId; verified: boolean }> = ({
  pieceId,
  verified,
}) => {
  const cls = verified ? 'w-4 h-4 text-emerald-300' : 'w-4 h-4';
  switch (pieceId) {
    case 'vinyl':
      return <Disc3 className={`${cls} ${verified ? '' : 'text-cyan-300'}`} />;
    case 'mic':
      return <Mic className={`${cls} ${verified ? '' : 'text-fuchsia-300'}`} />;
    case 'fader':
      return <SlidersHorizontal className={`${cls} ${verified ? '' : 'text-sky-300'}`} />;
    case 'wave':
      return <Activity className={`${cls} ${verified ? '' : 'text-emerald-300'}`} />;
  }
};

export const SliderPuzzleChallenge: React.FC<SliderPuzzleChallengeProps> = ({
  onVerified,
  resetTrigger = 0,
  accent = 'fuchsia',
  disabled = false,
}) => {
  const [challenge, setChallenge] = useState<PuzzleChallengeData | null>(null);
  const [positionX, setPositionX] = useState<number>(INITIAL_POSITION_X);
  const [status, setStatus] = useState<'loading' | 'ready' | 'verifying' | 'verified' | 'error'>('loading');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const latestPositionRef = useRef<number>(INITIAL_POSITION_X);
  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;

  const loadChallenge = useCallback(async () => {
    setStatus('loading');
    setFeedback(null);
    setPositionX(INITIAL_POSITION_X);
    latestPositionRef.current = INITIAL_POSITION_X;
    onVerifiedRef.current(null);

    try {
      const res = await fetch('/api/auth/puzzle/challenge', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: '{}',
      });
      const data = await res.json();
      if (!res.ok) {
        setChallenge(null);
        setStatus('error');
        setFeedback(data.error || 'Could not load verification puzzle. Please refresh.');
        return;
      }
      setChallenge(data as PuzzleChallengeData);
      setStatus('ready');
    } catch {
      setChallenge(null);
      setStatus('error');
      setFeedback('Unable to reach verification server. Click refresh to try again.');
    }
  }, []);

  useEffect(() => {
    void loadChallenge();
  }, [loadChallenge, resetTrigger]);

  const submitPosition = useCallback(
    async (finalX: number, dragDurationMs: number) => {
      if (!challenge || status === 'verifying' || status === 'verified' || disabled) return;
      setStatus('verifying');
      setFeedback(null);

      try {
        const res = await fetch('/api/auth/puzzle/verify', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            challengeToken: challenge.challengeToken,
            positionX: Number(finalX.toFixed(2)),
            pieceId: challenge.pieceId,
            dragDurationMs,
          }),
        });
        const data = await res.json();
        if (res.ok && data.verified && typeof data.verificationToken === 'string') {
          setStatus('verified');
          setFeedback(null);
          onVerifiedRef.current(data.verificationToken);
          return;
        }

        onVerifiedRef.current(null);
        setStatus('error');
        setFeedback(data.error || 'Not aligned with the slot. Try sliding again.');

        if (data.expired || data.attemptsRemaining === 0 || res.status === 429) {
          window.setTimeout(() => {
            void loadChallenge();
          }, 900);
        } else {
          // Reset piece back to start for next attempt
          window.setTimeout(() => {
            setPositionX(INITIAL_POSITION_X);
            latestPositionRef.current = INITIAL_POSITION_X;
            setStatus('ready');
          }, 350);
        }
      } catch {
        onVerifiedRef.current(null);
        setStatus('error');
        setFeedback('Verification request failed. Please try again.');
      }
    },
    [challenge, disabled, loadChallenge, status]
  );

  const computePositionFromClientX = useCallback((clientX: number, source: 'stage' | 'track'): number => {
    const el = source === 'stage' ? stageRef.current : trackRef.current;
    if (!el) return latestPositionRef.current;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return latestPositionRef.current;

    if (source === 'stage') {
      const padPx = (STAGE_PAD_X / STAGE_WIDTH) * rect.width;
      const usablePx = rect.width - padPx * 2;
      if (usablePx <= 0) return 0;
      const pct = ((clientX - rect.left - padPx) / usablePx) * 100;
      return Math.max(0, Math.min(100, pct));
    }

    const thumbHalf = 20;
    const usablePx = Math.max(1, rect.width - thumbHalf * 2);
    const pct = ((clientX - rect.left - thumbHalf) / usablePx) * 100;
    return Math.max(0, Math.min(100, pct));
  }, []);

  const handlePointerDown = (source: 'stage' | 'track') => (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !challenge || status === 'loading' || status === 'verifying' || status === 'verified') {
      return;
    }
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    dragStartTimeRef.current = performance.now();
    setDragging(true);
    setFeedback(null);
    if (status === 'error') setStatus('ready');

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const nextX = computePositionFromClientX(e.clientX, source);
    setPositionX(nextX);
    latestPositionRef.current = nextX;
  };

  const handlePointerMove = (source: 'stage' | 'track') => (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const nextX = computePositionFromClientX(e.clientX, source);
    setPositionX(nextX);
    latestPositionRef.current = nextX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    setDragging(false);
    activePointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    const elapsed = Math.round(performance.now() - dragStartTimeRef.current);
    void submitPosition(latestPositionRef.current, elapsed);
  };

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || !challenge || status === 'loading' || status === 'verifying' || status === 'verified') {
      return;
    }
    const step = e.shiftKey ? 0.5 : 2;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!dragStartTimeRef.current) dragStartTimeRef.current = performance.now();
      const next = Math.min(100, latestPositionRef.current + step);
      setPositionX(next);
      latestPositionRef.current = next;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!dragStartTimeRef.current) dragStartTimeRef.current = performance.now();
      const next = Math.max(0, latestPositionRef.current - step);
      setPositionX(next);
      latestPositionRef.current = next;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const elapsed = dragStartTimeRef.current
        ? Math.round(performance.now() - dragStartTimeRef.current)
        : 220;
      dragStartTimeRef.current = 0;
      void submitPosition(latestPositionRef.current, Math.max(120, elapsed));
    }
  };

  const pieceLeftPercent =
    ((STAGE_PAD_X + (positionX / 100) * STAGE_USABLE_WIDTH) / STAGE_WIDTH) * 100;
  const pieceWidthPercent = (SLOT_SIZE / STAGE_WIDTH) * 100;
  const pieceHeightPercent = (SLOT_SIZE / STAGE_HEIGHT) * 100;
  const isVerified = status === 'verified';

  const accentBorder =
    accent === 'cyan' ? 'border-cyan-400/80 shadow-cyan-500/30' : 'border-fuchsia-400/80 shadow-fuchsia-500/30';
  const accentFill =
    accent === 'cyan' ? 'from-cyan-500/30 to-blue-500/20' : 'from-fuchsia-500/30 to-cyan-500/20';

  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 transition ${
        isVerified
          ? 'bg-emerald-950/20 border-emerald-500/40'
          : 'bg-neutral-950/90 border-neutral-800'
      }`}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isVerified ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          )}
          <span className="text-[11px] font-semibold text-neutral-200 truncate">
            {isVerified
              ? 'Puzzle Verified · Human Check Passed'
              : challenge
                ? `Slide the ${challenge.pieceLabel} into the matching slot`
                : 'Loading security puzzle...'}
          </span>
        </div>

        <button
          type="button"
          disabled={disabled || status === 'loading' || status === 'verifying'}
          onClick={() => void loadChallenge()}
          title="Load a new puzzle"
          className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer disabled:opacity-40 shrink-0"
          aria-label="Refresh verification puzzle"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Server-Rendered Puzzle Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown('stage')}
        onPointerMove={handlePointerMove('stage')}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full aspect-[360/104] rounded-lg overflow-hidden border border-neutral-800 bg-neutral-950 select-none touch-none ${
          isVerified ? 'cursor-default' : dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {challenge ? (
          <>
            <img
              src={challenge.stageImageUrl}
              alt="Server verification slot backdrop"
              draggable={false}
              className="w-full h-full object-cover pointer-events-none select-none"
            />

            {/* Draggable Puzzle Piece */}
            <div
              style={{
                left: `${pieceLeftPercent}%`,
                top: `${challenge.slotY}%`,
                width: `${pieceWidthPercent}%`,
                height: `${pieceHeightPercent}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors ${
                isVerified
                  ? 'bg-emerald-500/25 border-emerald-400 shadow-emerald-500/40'
                  : `bg-neutral-900/90 ${accentBorder}`
              }`}
            >
              <PieceIcon pieceId={challenge.pieceId} verified={isVerified} />
            </div>
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs text-neutral-500 gap-2">
            {status === 'loading' ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
                <span>Preparing challenge...</span>
              </>
            ) : (
              <span>Puzzle unavailable — click refresh</span>
            )}
          </div>
        )}

        {status === 'verifying' && (
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px] flex items-center justify-center">
            <div className="px-2.5 py-1 rounded-lg bg-neutral-900/95 border border-neutral-700 text-[11px] font-semibold text-cyan-300 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Verifying with server...</span>
            </div>
          </div>
        )}
      </div>

      {/* Horizontal Slider Track */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={isVerified || disabled ? -1 : 0}
        aria-label="Drag puzzle piece to matching slot"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(positionX)}
        onKeyDown={handleSliderKeyDown}
        onPointerDown={handlePointerDown('track')}
        onPointerMove={handlePointerMove('track')}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative h-9 rounded-lg border select-none touch-none overflow-hidden focus:outline-none focus:ring-2 focus:ring-cyan-500/60 ${
          isVerified
            ? 'bg-emerald-950/35 border-emerald-500/40 cursor-default'
            : 'bg-neutral-900 border-neutral-800 cursor-grab active:cursor-grabbing'
        }`}
      >
        {/* Filled Progress */}
        <div
          style={{ width: `${Math.max(10, positionX)}%` }}
          className={`absolute inset-y-0 left-0 bg-gradient-to-r pointer-events-none ${
            isVerified ? 'from-emerald-600/35 to-emerald-500/20' : accentFill
          }`}
        />

        {/* Track Prompt */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-12">
          <span
            className={`text-[11px] font-medium truncate ${
              isVerified ? 'text-emerald-300' : 'text-neutral-400'
            }`}
          >
            {isVerified
              ? 'Verified'
              : dragging
                ? 'Release inside the glowing slot'
                : 'Drag handle to align piece'}
          </span>
        </div>

        {/* Draggable Thumb */}
        <div
          style={{
            left: `calc(${positionX}% - ${(positionX / 100) * 40}px)`,
          }}
          className={`absolute top-0.5 bottom-0.5 w-10 rounded-md border flex items-center justify-center shadow pointer-events-none transition-colors ${
            isVerified
              ? 'bg-emerald-500 border-emerald-300 text-neutral-950'
              : dragging
                ? 'bg-white border-white text-neutral-950'
                : 'bg-neutral-800 border-neutral-600 text-neutral-200'
          }`}
        >
          {isVerified ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <GripHorizontal className="w-4 h-4" />
          )}
        </div>
      </div>

      {/* Inline Feedback */}
      {feedback && (
        <div className="flex items-start gap-1.5 text-[11px] text-amber-300 leading-snug">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
};

export interface PuzzleGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: (verificationToken: string) => void;
  accent?: 'fuchsia' | 'cyan';
  title?: string;
  subtitle?: string;
}

export const PuzzleGateModal: React.FC<PuzzleGateModalProps> = ({
  isOpen,
  onClose,
  onUnlocked,
  accent = 'fuchsia',
  title = 'Human Verification Puzzle',
  subtitle = 'Slide the piece into the matching slot to unlock the sign-up screen.',
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [openSeq, setOpenSeq] = useState(0);
  const unlockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUnlocked(false);
      setOpenSeq((n) => n + 1);
    } else if (unlockTimerRef.current) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    return () => {
      if (unlockTimerRef.current) {
        window.clearTimeout(unlockTimerRef.current);
        unlockTimerRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !unlocked) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, unlocked, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleVerified = (token: string | null) => {
    if (!token) return;
    setUnlocked(true);
    if (unlockTimerRef.current) window.clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = window.setTimeout(() => {
      unlockTimerRef.current = null;
      onUnlocked(token);
    }, 320);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !unlocked) onClose();
      }}
      className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                accent === 'cyan'
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                  : 'bg-fuchsia-500/10 border-fuchsia-500/30 text-fuchsia-400'
              }`}
            >
              {unlocked ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{title}</h3>
              <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                {unlocked ? 'Verification passed — unlocking now...' : subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={unlocked}
            aria-label="Close verification puzzle"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <SliderPuzzleChallenge
          key={openSeq}
          accent={accent}
          resetTrigger={openSeq}
          onVerified={handleVerified}
          disabled={unlocked}
        />

        <div className="flex items-center justify-between pt-1 text-[11px] text-neutral-500">
          <span>Protected by ShowDrive server-verified puzzle gate</span>
          <button
            type="button"
            onClick={onClose}
            disabled={unlocked}
            className="text-neutral-400 hover:text-white font-medium cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
