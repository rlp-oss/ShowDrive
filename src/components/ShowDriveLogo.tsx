import React, { useId } from 'react';

export interface ShowDriveLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  className?: string;
  wordmarkClassName?: string;
}

const SIZE_MAP = {
  xs: { px: 24, text: 'text-sm', sub: 'text-[10px]', gap: 'gap-2' },
  sm: { px: 32, text: 'text-base sm:text-lg', sub: 'text-[10px]', gap: 'gap-2.5' },
  md: { px: 40, text: 'text-xl', sub: 'text-[11px]', gap: 'gap-2.5' },
  lg: { px: 52, text: 'text-2xl', sub: 'text-xs', gap: 'gap-3' },
  xl: { px: 72, text: 'text-4xl', sub: 'text-sm', gap: 'gap-3.5' },
} as const;

export const ShowDriveLogo: React.FC<ShowDriveLogoProps> = ({
  size = 'sm',
  showText = true,
  subtitle,
  className = '',
  wordmarkClassName = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const cyanGradId = `sd-cyan-${uid}`;
  const amberGradId = `sd-amber-${uid}`;
  const silverGradId = `sd-silver-${uid}`;

  const { px, text, sub, gap } = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center ${gap} select-none ${className}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden={showText ? 'true' : undefined}
        aria-label={showText ? undefined : 'ShowDrive'}
        role={showText ? undefined : 'img'}
        className="shrink-0 overflow-visible"
      >
        <defs>
          <linearGradient id={cyanGradId} x1="12" y1="6" x2="26" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
          <linearGradient id={amberGradId} x1="52" y1="6" x2="38" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
          <linearGradient id={silverGradId} x1="20" y1="15" x2="48" y2="49" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
        </defs>

        {/* Outer Split Ring — Left Half: Bright Cyan-Blue */}
        <path
          d="M 27.31 5.41 A 27 27 0 0 0 27.31 58.59"
          stroke={`url(#${cyanGradId})`}
          strokeWidth="4.8"
          strokeLinecap="round"
        />

        {/* Outer Split Ring — Right Half: Warm Amber-Gold */}
        <path
          d="M 36.69 5.41 A 27 27 0 0 1 36.69 58.59"
          stroke={`url(#${amberGradId})`}
          strokeWidth="4.8"
          strokeLinecap="round"
        />

        {/* Center Mark — Crisp White/Silver Forward Play Triangle */}
        <path
          d="M 20.5 18.2 C 20.5 16.05 22.85 14.72 24.7 15.82 L 48.1 29.62 C 49.92 30.69 49.92 33.31 48.1 34.38 L 24.7 48.18 C 22.85 49.28 20.5 47.95 20.5 45.8 Z"
          fill={`url(#${silverGradId})`}
        />

        {/* Solid Dark Charcoal Classic Microphone Cutout */}
        <g fill="#18181b" stroke="#18181b">
          {/* Mic Capsule */}
          <rect x="26.8" y="23.5" width="5.4" height="8.5" rx="2.7" stroke="none" />
          {/* Classic U-Shaped Cradle */}
          <path
            d="M 25.0 30.6 A 4.5 4.5 0 0 0 34.0 30.6"
            fill="none"
            strokeWidth="1.95"
            strokeLinecap="round"
          />
          {/* Stand Stem */}
          <line x1="29.5" y1="35.1" x2="29.5" y2="38.5" strokeWidth="1.95" strokeLinecap="round" />
          {/* Stand Base */}
          <line x1="26.7" y1="38.7" x2="32.3" y2="38.7" strokeWidth="1.95" strokeLinecap="round" />
        </g>
      </svg>

      {showText && (
        <span className="flex flex-col text-left leading-none">
          <span
            className={`font-extrabold font-display tracking-tight text-white ${text} ${wordmarkClassName}`}
          >
            ShowDrive
          </span>
          {subtitle && (
            <span className={`text-neutral-400 font-medium tracking-tight mt-0.5 ${sub}`}>
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
