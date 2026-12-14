import React, { useState } from 'react';
import { Volume2, VolumeX, Sparkles, Wand2, RotateCcw } from 'lucide-react';
import { soundEngine } from '../utils/audio';
import { socketClient } from '../services/socket';
import { SoundPadAssignment, SoundEffectTrigger } from '../types';
import { LyriaSfxModal } from './LyriaSfxModal';
import { useCachedSoundPads } from '../hooks/useCachedAssets';
import { assetCache, DEFAULT_SOUND_PAD_METADATA } from '../services/assetCache';
import { CachedUiIcon } from './CachedUiIcon';

interface SoundboardDrawerProps {
  className?: string;
  isHost?: boolean;
  soundPads?: SoundPadAssignment[];
  onAssignPad?: (padId: string, assignment: Partial<SoundPadAssignment>) => void;
  onResetPads?: () => void;
}

export const SoundboardDrawer: React.FC<SoundboardDrawerProps> = ({
  className = '',
  isHost = false,
  soundPads,
  onAssignPad,
  onResetPads,
}) => {
  const [isMuted, setIsMuted] = useState(soundEngine.getMuted());
  const [activePad, setActivePad] = useState<string | null>(null);
  const [isLyriaModalOpen, setIsLyriaModalOpen] = useState(false);
  const [targetEditPadId, setTargetEditPadId] = useState<string>('pad_1');

  const pads = useCachedSoundPads(soundPads);

  const handleTrigger = (pad: SoundPadAssignment) => {
    setActivePad(pad.id);

    if (pad.soundType === 'lyria' && pad.audioUrl) {
      soundEngine.playCustomAudio(pad.audioUrl);
      socketClient.send({
        type: 'TRIGGER_SOUND_PAD',
        payload: { padId: pad.id, audioUrl: pad.audioUrl, label: pad.label },
      });
    } else if (pad.synthSoundId) {
      soundEngine.play(pad.synthSoundId);
      socketClient.send({
        type: 'TRIGGER_SOUND',
        payload: { sound: pad.synthSoundId as SoundEffectTrigger['name'] },
      });
    } else if (pad.audioUrl) {
      soundEngine.playCustomAudio(pad.audioUrl);
      socketClient.send({
        type: 'TRIGGER_SOUND_PAD',
        payload: { padId: pad.id, audioUrl: pad.audioUrl, label: pad.label },
      });
    }

    setTimeout(() => {
      setActivePad(null);
    }, 450);
  };

  const toggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    soundEngine.setMuted(nextMute);
  };

  const handleOpenLyriaForPad = (padId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setTargetEditPadId(padId);
    setIsLyriaModalOpen(true);
  };

  const handleAssignPadWrapper = (padId: string, assignment: Partial<SoundPadAssignment>) => {
    const updatedPads = pads.map((pad) =>
      pad.id === padId ? { ...pad, ...assignment, assignedAt: Date.now() } : pad
    );
    assetCache.saveSoundPadMetadata(updatedPads).catch(() => {});

    if (onAssignPad) {
      onAssignPad(padId, assignment);
    } else {
      socketClient.send({
        type: 'ASSIGN_SOUND_PAD',
        payload: { padId, assignment },
      });
    }
  };

  const handleResetWrapper = () => {
    assetCache.saveSoundPadMetadata(DEFAULT_SOUND_PAD_METADATA).catch(() => {});
    if (onResetPads) {
      onResetPads();
    } else {
      socketClient.send({
        type: 'RESET_SOUND_PADS',
        payload: {},
      });
    }
    soundEngine.play('ding');
  };

  return (
    <>
      <div className={`bg-neutral-900/90 border border-neutral-800 rounded-3xl p-5 backdrop-blur-md shadow-2xl space-y-4 ${className}`}>
        {/* Top Soundboard Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800/80 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-fuchsia-500 animate-pulse" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black uppercase tracking-wider text-white font-display">
                  Live DJ Sound FX Deck
                </h3>
                {isHost && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">
                    Broadcast Synced
                  </span>
                )}
              </div>
              <p className="text-[11px] text-neutral-400">
                Trigger on-the-fly drops • Assign AI-generated audio with Lyria
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {/* Create SFX with Lyria button */}
            {isHost && (
              <button
                onClick={() => handleOpenLyriaForPad('pad_1')}
                className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-fuchsia-600/25 transition active:scale-95 cursor-pointer"
                title="Create custom audio stinger using Lyria AI"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>✨ Create SFX (Lyria)</span>
              </button>
            )}

            {/* Reset Soundboard Button */}
            {isHost && (
              <button
                onClick={handleResetWrapper}
                className="p-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white border border-neutral-700 transition cursor-pointer"
                title="Reset Pads to Defaults"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Mute/Unmute */}
            <button
              onClick={toggleMute}
              className={`p-1.5 rounded-xl border text-xs flex items-center gap-1 transition cursor-pointer ${
                isMuted
                  ? 'bg-red-500/10 border-red-500/30 text-red-400'
                  : 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:text-white'
              }`}
              title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline text-[11px]">{isMuted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>
        </div>

        {/* 8-Pad Soundboard Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2.5">
          {pads.map((pad, idx) => {
            const isActive = activePad === pad.id;
            const isLyria = pad.soundType === 'lyria';

            return (
              <div key={pad.id} className="relative group">
                <button
                  onClick={() => handleTrigger(pad)}
                  className={`relative w-full overflow-hidden flex flex-col items-center justify-center py-3 px-2 rounded-2xl border transition-all transform active:scale-95 cursor-pointer ${
                    isActive
                      ? 'border-white bg-white/20 scale-105 shadow-xl shadow-fuchsia-500/50 ring-2 ring-fuchsia-400'
                      : isLyria
                      ? 'border-fuchsia-500/50 bg-gradient-to-b from-fuchsia-950/40 to-neutral-950 hover:border-fuchsia-400 hover:shadow-lg hover:shadow-fuchsia-600/20'
                      : 'border-neutral-800 bg-neutral-950/70 hover:border-neutral-700 hover:bg-neutral-800/80'
                  }`}
                >
                  {/* Glowing Lyria Badge */}
                  {isLyria && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded-md bg-fuchsia-500/40 text-fuchsia-200 text-[8px] font-black uppercase tracking-wider font-mono">
                      ✨ LYRIA
                    </span>
                  )}

                  {/* Pad Number */}
                  <span className="absolute top-1 right-2 text-[9px] font-mono text-neutral-500 font-bold">
                    {idx + 1}
                  </span>

                  {/* Icon */}
                  <div
                    className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${pad.color} flex items-center justify-center text-xl mb-1.5 shadow-md group-hover:scale-110 transition`}
                  >
                    <CachedUiIcon iconId={pad.synthSoundId || pad.id} fallbackGlyph={pad.icon} />
                  </div>

                  <span className="text-xs font-bold text-neutral-200 truncate w-full text-center">
                    {pad.label}
                  </span>
                  <span className="text-[9px] text-neutral-500 truncate w-full text-center">
                    {isLyria ? 'AI Generated Stinger' : pad.description}
                  </span>
                </button>

                {/* Reassign Pad Wand Button (Host Only) */}
                {isHost && (
                  <button
                    onClick={(e) => handleOpenLyriaForPad(pad.id, e)}
                    className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-neutral-800 hover:bg-fuchsia-600 text-neutral-400 hover:text-white border border-neutral-700 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition shadow-md z-10 cursor-pointer"
                    title={`Create & assign Lyria SFX to Pad ${idx + 1}`}
                  >
                    <Wand2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Embedded Lyria AI SFX Creator Modal */}
      {isHost && (
        <LyriaSfxModal
          isOpen={isLyriaModalOpen}
          onClose={() => setIsLyriaModalOpen(false)}
          targetPadId={targetEditPadId}
          soundPads={pads}
          onAssignPad={handleAssignPadWrapper}
        />
      )}
    </>
  );
};
