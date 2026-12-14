import React from 'react';
import { useCachedUiIcon } from '../hooks/useCachedAssets';

interface CachedUiIconProps {
  iconId: string;
  fallbackGlyph?: string;
  mode?: 'svg' | 'glyph';
  className?: string;
}

/**
 * Renders a frequently used UI icon directly from the IndexedDB/L1 asset cache.
 */
export const CachedUiIcon: React.FC<CachedUiIconProps> = ({
  iconId,
  fallbackGlyph,
  mode = 'glyph',
  className = '',
}) => {
  const cachedIcon = useCachedUiIcon(iconId);

  if (mode === 'svg' && cachedIcon?.svgPath) {
    return (
      <svg
        viewBox={cachedIcon.svgViewBox || '0 0 24 24'}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-label={cachedIcon.label}
        className={className || 'w-4 h-4'}
      >
        <path d={cachedIcon.svgPath} />
      </svg>
    );
  }

  return (
    <span className={className} aria-label={cachedIcon?.label || iconId}>
      {cachedIcon?.glyph || fallbackGlyph || '✨'}
    </span>
  );
};
