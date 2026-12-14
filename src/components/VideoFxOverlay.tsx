import React, { useEffect, useRef, useState } from 'react';
import { CustomFX } from '../types';
import { X, Volume2, VolumeX, Sparkles, Video, Play, Maximize2 } from 'lucide-react';

interface VideoFxOverlayProps {
  fx: CustomFX | null;
  onDismiss: () => void;
  isHost?: boolean;
}

export const VideoFxOverlay: React.FC<VideoFxOverlayProps> = ({ fx, onDismiss, isHost = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState<number>(fx?.durationSec || 8);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isMuted, setIsMuted] = useState(false);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    if (!fx) return;
    setCurrentTime(0);
    setVideoError(false);

    // Auto-dismiss safety fallback if duration known
    const targetDuration = (fx.durationSec || 8) * 1000;
    const fallbackTimer = setTimeout(() => {
      onDismiss();
    }, targetDuration + 1200);

    return () => clearTimeout(fallbackTimer);
  }, [fx, onDismiss]);

  if (!fx) return null;

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
      if (videoRef.current.duration) {
        setDuration(videoRef.current.duration);
      }
    }
  };

  const handleEnded = () => {
    onDismiss();
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
    } else {
      setIsMuted(!isMuted);
    }
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const remainingSec = Math.max(0, Math.ceil(duration - currentTime));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-xl p-4 md:p-8 animate-fadeIn">
      {/* Surrounding Ambient Stinger Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden flex items-center justify-center">
        <div className="w-[600px] h-[600px] bg-gradient-to-r from-fuchsia-600/30 via-pink-600/20 to-amber-500/30 rounded-full blur-3xl animate-pulse" />
      </div>

      <div className="relative w-full max-w-4xl bg-neutral-950 border-2 border-fuchsia-500/70 rounded-3xl overflow-hidden shadow-2xl flex flex-col z-10 ring-4 ring-fuchsia-500/20">
        {/* TOP OVERLAY HEADER BAR */}
        <div className="p-4 bg-neutral-900/90 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{fx.icon || '🎬'}</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-400 text-[10px] font-black uppercase tracking-widest animate-pulse">
                  LIVE VIDEO FX DROP
                </span>
                <span className="text-xs font-mono font-bold text-neutral-400">
                  {fx.format.toUpperCase()}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-white font-display truncate">{fx.name}</h3>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <div className="px-3 py-1 rounded-xl bg-neutral-800 text-amber-400 font-mono text-xs font-bold border border-neutral-700">
              ⏱️ {remainingSec}s
            </div>

            <button
              onClick={toggleMute}
              className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onDismiss}
              className="p-2 rounded-xl bg-neutral-800 hover:bg-red-500/20 hover:border-red-500 text-neutral-400 hover:text-red-400 border border-neutral-700 transition"
              title="Close Video Drop"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MAIN VIDEO DISPLAY AREA */}
        <div className="relative w-full aspect-video bg-black flex items-center justify-center overflow-hidden">
          {!videoError && fx.mediaUrl ? (
            <video
              ref={videoRef}
              src={fx.mediaUrl}
              autoPlay
              playsInline
              onTimeUpdate={handleTimeUpdate}
              onEnded={handleEnded}
              onError={() => setVideoError(true)}
              className="w-full h-full object-contain"
            />
          ) : (
            /* Procedural Animated Fallback Video Visualizer (if video URL is placeholder or custom canvas) */
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-tr from-fuchsia-950 via-neutral-950 to-amber-950 p-6 text-center space-y-4">
              <div className="relative">
                <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-amber-500 flex items-center justify-center text-4xl shadow-2xl shadow-fuchsia-500/50 animate-bounce">
                  {fx.icon || '🔥'}
                </div>
                <Sparkles className="w-8 h-8 text-amber-300 absolute -top-2 -right-2 animate-spin-slow" />
              </div>

              <div>
                <h2 className="text-3xl md:text-5xl font-black text-white font-display tracking-tight uppercase">
                  {fx.name}
                </h2>
                <p className="text-sm md:text-base text-fuchsia-300 font-bold mt-1">
                  DJ STINGER &bull; BROADCAST OVERLAY
                </p>
              </div>

              {/* Animated Equalizer Wave Bars */}
              <div className="flex items-end gap-1.5 h-12">
                {[...Array(18)].map((_, i) => (
                  <div
                    key={i}
                    className="w-2 bg-gradient-to-t from-fuchsia-500 to-amber-400 rounded-full animate-pulse"
                    style={{
                      height: `${25 + Math.sin(i * 0.8 + currentTime * 3) * 60}%`,
                      animationDuration: `${0.3 + (i % 5) * 0.15}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Lower Third Stinger Banner */}
          <div className="absolute bottom-4 left-4 right-4 p-3 rounded-2xl bg-neutral-950/80 backdrop-blur-md border border-neutral-800/80 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 animate-ping" />
              <span className="text-xs font-extrabold text-white uppercase tracking-wider font-display">
                {fx.name}
              </span>
              <span className="text-[11px] text-neutral-400">Triggered by {fx.addedBy || 'DJ Host'}</span>
            </div>
            <span className="text-[11px] font-mono text-fuchsia-400">
              Auto-closes in {remainingSec}s
            </span>
          </div>
        </div>

        {/* PROGRESS DURATION BAR */}
        <div className="w-full bg-neutral-800 h-2 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-fuchsia-500 via-pink-500 to-amber-400 transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
