import React from 'react';
import showDriveLogo from '../assets/images/showdrive_logo_1795571433292.jpg';

interface CrowdPilotLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  className?: string;
  subtitle?: string;
}

export const CrowdPilotLogo: React.FC<CrowdPilotLogoProps> = ({
  size = 'md',
  showText = false,
  className = '',
  subtitle,
}) => {
  const sizeMap = {
    sm: { box: 'w-9 h-9 rounded-xl', font: 'text-base', sub: 'text-[10px]' },
    md: { box: 'w-11 h-11 rounded-xl', font: 'text-lg', sub: 'text-[11px]' },
    lg: { box: 'w-14 h-14 rounded-2xl', font: 'text-2xl', sub: 'text-xs' },
    xl: { box: 'w-20 h-20 rounded-2xl', font: 'text-4xl', sub: 'text-sm' },
  };

  const { box, font, sub } = sizeMap[size];

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* Official ShowDrive App Logo */}
      <div
        className={`${box} relative flex items-center justify-center overflow-hidden bg-black border border-cyan-500/35 shadow-lg shadow-cyan-500/15 group-hover:border-cyan-400/70 group-hover:shadow-cyan-500/25 transition-all shrink-0`}
      >
        <img
          src={showDriveLogo}
          alt="ShowDrive"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Optional Brand Wordmark */}
      {showText && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1 leading-none">
            <span className={`font-black font-display tracking-tight text-white ${font}`}>
              Show<span className="text-cyan-300">Drive</span>
            </span>
          </div>
          <span className={`text-neutral-400 font-medium tracking-tight ${sub}`}>
            {subtitle || 'Live DJ, Karaoke & Crowd Trivia Host'}
          </span>
        </div>
      )}
    </div>
  );
};
