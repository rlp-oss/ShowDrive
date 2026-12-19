import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WheelCandidate, WheelGameState, WheelPrizeTier } from '../types';
import { soundEngine } from '../utils/audio/audio';
import { Sparkles, Trophy, Award, Gift, Flame, CheckCircle2, Scale } from 'lucide-react';

interface SingerWheelProps {
  wheelState: WheelGameState;
  onSpin?: () => void;
  canSpin?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showPrizeBanner?: boolean;
  isHostOverride?: boolean;
}

const SLICE_COLORS = [
  '#ec4899', // pink-500
  '#8b5cf6', // violet-500
  '#06b6d4', // cyan-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#3b82f6', // blue-500
  '#d946ef', // fuchsia-500
  '#14b8a6', // teal-500
  '#84cc16', // lime-500
  '#f97316', // orange-500
  '#6366f1', // indigo-500
];

export const SingerWheel: React.FC<SingerWheelProps> = ({
  wheelState,
  onSpin,
  canSpin = false,
  size = 'md',
  showPrizeBanner = true,
  isHostOverride = false,
}) => {
  const { candidates, rotationDegrees, status, currentPrize, winningCandidate, chosenSpinner, roundNumber, isFinalRound, finalGrandChampion } = wheelState;
  const lastTickAngleRef = useRef(0);
  const [currentDisplayAngle, setCurrentDisplayAngle] = useState(rotationDegrees || 0);

  // Wheel sizing
  const dimensions = size === 'sm' ? 280 : size === 'lg' ? 440 : 360;
  const radius = dimensions / 2;
  const center = radius;

  // Candidates on the wheel
  const slices = candidates && candidates.length > 0 ? candidates : [
    { singerId: 'c1', singerName: 'Performer 1', hasWonTonight: false },
    { singerId: 'c2', singerName: 'Performer 2', hasWonTonight: false },
    { singerId: 'c3', singerName: 'Performer 3', hasWonTonight: false },
    { singerId: 'c4', singerName: 'Performer 4', hasWonTonight: false },
  ];

  const sliceAngle = 360 / slices.length;

  // Smooth rotation sync & tick sound playback during spin
  useEffect(() => {
    if (status === 'spinning') {
      const startTime = Date.now();
      const startAngle = currentDisplayAngle;
      const targetAngle = rotationDegrees;
      const duration = wheelState.spinDurationMs || 7500;

      let animationFrameId: number;

      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / duration);

        // Cubic ease-out deceleration curve
        const easeOut = 1 - Math.pow(1 - progress, 3.2);
        const newAngle = startAngle + (targetAngle - startAngle) * easeOut;
        setCurrentDisplayAngle(newAngle);

        // Play tick sound whenever a slice peg crosses the pointer (every sliceAngle degrees)
        const angleDiff = Math.abs(newAngle - lastTickAngleRef.current);
        if (angleDiff >= sliceAngle) {
          soundEngine.playWheelTick();
          lastTickAngleRef.current = newAngle;
        }

        if (progress < 1) {
          animationFrameId = requestAnimationFrame(animate);
        }
      };

      animationFrameId = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(animationFrameId);
    } else {
      setCurrentDisplayAngle(rotationDegrees || 0);
    }
  }, [rotationDegrees, status]);

  // Pointer flapper oscillation when spinning
  const isSpinning = status === 'spinning';

  return (
    <div className="flex flex-col items-center select-none">
      {/* PROGRESSIVE PRIZE BANNER */}
      {showPrizeBanner && currentPrize && (
        <div className={`w-full max-w-md mb-4 p-3.5 rounded-2xl border text-center animate-fadeIn shadow-xl ${
          isFinalRound
            ? 'bg-gradient-to-r from-amber-600/30 via-yellow-500/20 to-amber-600/30 border-amber-400 shadow-amber-500/20'
            : 'bg-gradient-to-r from-amber-500/20 via-fuchsia-950/40 to-amber-500/20 border-amber-500/50'
        }`}>
          <div className="flex items-center justify-center gap-2 mb-1 flex-wrap">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              isFinalRound
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-amber-500/30 text-amber-300 border-amber-500/40'
            }`}>
              {isFinalRound ? '👑 GRAND FINALE • SPUN BY HOST' : `Round ${roundNumber} of ${wheelState.totalRounds} • ${currentPrize.badge}`}
            </span>
            <span className="text-xs text-amber-400 font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" />
              {currentPrize.valueEstimate}
            </span>
          </div>
          <p className="text-sm md:text-base font-extrabold text-white flex items-center justify-center gap-2">
            <span>{currentPrize.icon}</span>
            <span>{currentPrize.name}</span>
          </p>
          <p className="text-[11px] text-neutral-300 mt-0.5 line-clamp-1">
            {isFinalRound
              ? "All previous round winners entered on this wheel! Spun by the DJ Host to crown tonight's champion!"
              : currentPrize.description}
          </p>
        </div>
      )}

      {/* WHEEL CONTAINER WITH NEON LIGHTS */}
      <div className={`relative p-2.5 rounded-full bg-neutral-900/90 transition-all duration-500 ${
        isFinalRound
          ? 'border-4 border-amber-400 shadow-[0_0_60px_rgba(251,191,36,0.5)] ring-4 ring-amber-500/30'
          : 'border-4 border-amber-500/60 shadow-[0_0_40px_rgba(245,158,11,0.35)]'
      }`}>
        {/* TOP POINTER FLAPPER */}
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
          <div
            className={`w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[28px] ${
              isFinalRound ? 'border-t-yellow-300' : 'border-t-amber-400'
            } drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)] transition-transform duration-75 origin-top ${
              isSpinning ? 'rotate-6' : 'rotate-0'
            }`}
          />
          <div className="w-4 h-4 rounded-full bg-amber-200 border-2 border-amber-600 -mt-2 shadow-sm" />
        </div>

        {/* ROTATING SVG WHEEL */}
        <svg
          width={dimensions}
          height={dimensions}
          className="transition-transform ease-out"
          style={{
            transform: `rotate(${currentDisplayAngle}deg)`,
            transformOrigin: '50% 50%',
          }}
        >
          <defs>
            <radialGradient id="hubGradient" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="60%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </radialGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer rim */}
          <circle cx={center} cy={center} r={radius - 2} fill="#171717" stroke="#f59e0b" strokeWidth="4" />

          {/* Wheel Slices */}
          {slices.map((candidate, idx) => {
            const startAngle = idx * sliceAngle;
            const endAngle = (idx + 1) * sliceAngle;
            const startRad = ((startAngle - 90) * Math.PI) / 180;
            const endRad = ((endAngle - 90) * Math.PI) / 180;

            const x1 = center + (radius - 10) * Math.cos(startRad);
            const y1 = center + (radius - 10) * Math.sin(startRad);
            const x2 = center + (radius - 10) * Math.cos(endRad);
            const y2 = center + (radius - 10) * Math.sin(endRad);

            const largeArc = sliceAngle > 180 ? 1 : 0;
            const pathData = `M ${center} ${center} L ${x1} ${y1} A ${radius - 10} ${radius - 10} 0 ${largeArc} 1 ${x2} ${y2} Z`;

            const color = SLICE_COLORS[idx % SLICE_COLORS.length];
            const midAngle = startAngle + sliceAngle / 2;
            const midRad = ((midAngle - 90) * Math.PI) / 180;
            const textRadius = radius * 0.62;
            const textX = center + textRadius * Math.cos(midRad);
            const textY = center + textRadius * Math.sin(midRad);

            const isWinnerCandidate = candidate.hasWonTonight;

            return (
              <g key={candidate.singerId || idx}>
                <path
                  d={pathData}
                  fill={color}
                  stroke="#18181b"
                  strokeWidth="2"
                  opacity={isWinnerCandidate ? 0.45 : 1}
                  className="transition-opacity"
                />
                {/* Performer name text */}
                <text
                  x={textX}
                  y={textY}
                  fill="#ffffff"
                  fontSize={size === 'sm' ? 10 : size === 'lg' ? 13 : 11}
                  fontWeight="800"
                  fontFamily="Space Grotesk, sans-serif"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${midAngle + 90}, ${textX}, ${textY})`}
                  style={{ textShadow: '0 2px 4px rgba(0,0,0,0.85)' }}
                >
                  {candidate.singerName.length > 14
                    ? candidate.singerName.slice(0, 12) + '…'
                    : candidate.singerName}
                  {isWinnerCandidate ? ' (WON)' : ''}
                </text>

                {/* Outer rim peg lights */}
                <circle
                  cx={center + (radius - 5) * Math.cos(startRad)}
                  cy={center + (radius - 5) * Math.sin(startRad)}
                  r="3.5"
                  fill="#fef08a"
                  stroke="#ca8a04"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {/* Golden Center Hub */}
          <circle cx={center} cy={center} r={radius * 0.28} fill="url(#hubGradient)" stroke="#fef08a" strokeWidth="3" />
          <circle cx={center} cy={center} r={radius * 0.23} fill="#09090b" />
        </svg>

        {/* CENTER INTERACTIVE BUTTON / ICON */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center justify-center">
          {canSpin && !isSpinning ? (
            <button
              onClick={onSpin}
              className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full p-0.5 shadow-xl hover:scale-110 active:scale-95 transition cursor-pointer flex flex-col items-center justify-center text-center animate-pulse ${
                isFinalRound
                  ? 'bg-gradient-to-tr from-yellow-400 via-amber-500 to-yellow-200'
                  : 'bg-gradient-to-tr from-amber-500 via-rose-500 to-yellow-400'
              }`}
              title={isFinalRound ? 'Host: Spin the Grand Finale Wheel!' : 'Push to spin the wheel!'}
            >
              <span className="w-full h-full rounded-full bg-neutral-950/85 hover:bg-neutral-900/70 flex flex-col items-center justify-center transition">
                <Flame className={`w-5 h-5 sm:w-6 sm:h-6 animate-bounce ${isFinalRound ? 'text-yellow-300' : 'text-amber-400'}`} />
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-300">
                  {isFinalRound ? 'HOST' : isHostOverride ? 'SPIN' : 'PUSH'}
                </span>
              </span>
            </button>
          ) : (
            <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-neutral-950/90 border-2 flex flex-col items-center justify-center shadow-lg text-center ${
              isFinalRound ? 'border-yellow-400/90 shadow-yellow-500/30' : 'border-amber-500/80'
            }`}>
              <Trophy className={`w-5 h-5 sm:w-6 sm:h-6 text-amber-400 ${isSpinning ? 'animate-spin' : ''}`} />
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 mt-0.5">
                {isSpinning ? 'SPINNING' : isFinalRound ? 'FINALE' : 'CROWD'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* CHOSEN SPINNER NOTIFICATION BADGE */}
      {chosenSpinner && status === 'waiting_for_spin' && (
        <div className={`mt-4 px-4 py-2.5 rounded-2xl border text-center animate-bounce ${
          isFinalRound
            ? 'bg-amber-950/60 border-amber-500/60 shadow-lg shadow-amber-500/20'
            : 'bg-purple-900/50 border-purple-500/40'
        }`}>
          <p className="text-xs uppercase tracking-wider font-black flex items-center justify-center gap-1.5 text-amber-300">
            <span>{isFinalRound ? '👑' : '🎤'}</span>
            <span>{isFinalRound ? 'HOST FINAL SPIN EXCLUSIVE:' : 'Chosen Spinner from Cue:'}</span>
          </p>
          <p className="text-base font-extrabold text-white">{chosenSpinner.singerName}</p>
          {isFinalRound && (
            <p className="text-[11px] text-amber-200/90 font-medium mt-0.5">
              ⭐ All earlier round winners are on the wheel for the $100 Cash Top Prize!
            </p>
          )}
        </div>
      )}

      {/* WINNER DECLARATION TOAST */}
      {status === 'winner_declared' && winningCandidate && currentPrize && (
        <div className={`mt-4 p-4 rounded-2xl border-2 shadow-2xl text-center max-w-sm animate-fadeIn ${
          isFinalRound
            ? 'bg-gradient-to-r from-amber-950 via-neutral-950 to-yellow-950 border-amber-400 shadow-amber-500/30'
            : 'bg-gradient-to-r from-emerald-950 via-neutral-900 to-emerald-950 border-emerald-500'
        }`}>
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-2 border ${
            isFinalRound
              ? 'bg-amber-400 text-black border-amber-300 animate-pulse'
              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          }`}>
            <Trophy className="w-3.5 h-3.5" />
            {isFinalRound ? '👑 GRAND FINALE CHAMPION!' : 'WINNER DECLARED!'}
          </div>
          <h4 className="text-xl md:text-2xl font-extrabold text-white">{winningCandidate.singerName}</h4>
          <p className="text-xs md:text-sm font-bold text-amber-300 mt-1">
            Won: {currentPrize.name} ({currentPrize.valueEstimate})
          </p>
          {isFinalRound ? (
            <p className="text-[11px] text-amber-200/80 mt-1.5 font-semibold">
              🏆 Awarded from the Host Final Spin! Thank you to all tonight's round finalists for staying till the end!
            </p>
          ) : (
            <div className="mt-2 pt-2 border-t border-neutral-800 text-[11px] text-emerald-300 font-semibold space-y-0.5">
              <p>🎟️ GOLDEN TICKET EARNED!</p>
              <p className="text-[10px] text-neutral-300">
                Entered into tonight's Host Grand Finale for the $100 Cash & VIP Champagne! Stay till the end!
              </p>
            </div>
          )}

          {/* Optional Canadian Criminal Code s. 206 Skill-Testing Question Verifier */}
          {isHostOverride && <CanadianSkillTestingVerifier winnerSeed={`${winningCandidate.singerId}_${currentPrize.name}`} />}
        </div>
      )}
    </div>
  );
};

const CanadianSkillTestingVerifier: React.FC<{ winnerSeed: string }> = ({ winnerSeed }) => {
  const [expanded, setExpanded] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [verified, setVerified] = useState(false);

  const problem = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < winnerSeed.length; i++) {
      hash = (hash * 31 + winnerSeed.charCodeAt(i)) >>> 0;
    }
    const a = 4 + (hash % 7); // 4..10
    const b = 2 + ((hash >> 3) % 5); // 2..6
    const c = 6 + ((hash >> 6) % 9); // 6..14
    const d = 2 + ((hash >> 9) % 4); // 2..5
    const answer = a * b + c - d;
    return { prompt: `(${a} × ${b}) + ${c} − ${d} = ?`, answer };
  }, [winnerSeed]);

  return (
    <div className="mt-3 pt-2.5 border-t border-neutral-800/90 text-left">
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full py-1.5 px-2.5 rounded-lg bg-neutral-950/90 hover:bg-neutral-900 border border-neutral-700 text-neutral-300 text-[10px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
        >
          <Scale className="w-3 h-3 text-amber-400" />
          <span>{verified ? 'Skill-Testing Question Verified ✓' : 'Canadian Prize Compliance: Skill-Testing Q (s. 206)'}</span>
        </button>
      ) : (
        <div className="p-2.5 rounded-xl bg-neutral-950 border border-amber-500/35 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-amber-300 flex items-center gap-1">
              <Scale className="w-3 h-3" />
              <span>Skill-Testing Question</span>
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="text-[10px] text-neutral-400 hover:text-white cursor-pointer"
            >
              Hide
            </button>
          </div>
          <p className="font-mono text-sm font-bold text-white text-center py-1 bg-neutral-900 rounded-lg border border-neutral-800">
            {problem.prompt}
          </p>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAnswer((v) => !v)}
              className="px-2 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-[10px] font-mono cursor-pointer"
            >
              {showAnswer ? `Answer: ${problem.answer}` : 'Reveal Answer'}
            </button>
            <button
              type="button"
              onClick={() => setVerified((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition ${
                verified
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>{verified ? 'Verified' : 'Mark Verified'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
