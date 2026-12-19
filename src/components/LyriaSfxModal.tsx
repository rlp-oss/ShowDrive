import React, { useState } from 'react';
import { Sparkles, Music, Play, Pause, Disc, Check, Wand2, X, AlertCircle, Volume2 } from 'lucide-react';
import { SoundPadAssignment } from '../types';
import { soundEngine } from '../utils/audio/audio';

interface LyriaSfxModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetPadId?: string;
  soundPads: SoundPadAssignment[];
  onAssignPad: (padId: string, assignment: Partial<SoundPadAssignment>) => void;
}

const PRESET_LYRIA_PROMPTS = [
  { label: '🎺 Reggaeton Airhorn & Sub', prompt: 'Classic club reggaeton airhorn blast with heavy sub-bass drop and vinyl stop', icon: '🎺' },
  { label: '🎸 Rock Guitar Solo Sting', prompt: 'Explosive 80s heavy metal electric guitar whammy bar screech into power chord sting', icon: '🎸' },
  { label: '🚀 Sci-Fi Laser Riser', prompt: 'Futuristic electronic laser riser pitch sweep building up into a sharp punchy bass impact', icon: '🚀' },
  { label: '💥 Trap 808 Boom', prompt: 'Crisp hip-hop 808 sub-bass boom drop with snare roll and hi-hat stutter', icon: '💥' },
  { label: '🏆 Stadium Victory Fanfare', prompt: 'Triumphant brass horn fanfare with dramatic orchestral timpani drums and cymbal crash', icon: '🏆' },
  { label: '💿 Vinyl Rewind & Spinback', prompt: 'Fast analog vinyl record turntable spinback rewind into deep dub echo', icon: '💿' },
  { label: '⚡ Four-on-Floor Club Build', prompt: 'High-energy EDM snare roll riser with vocal chant "Make Some Noise" and drop', icon: '⚡' },
  { label: '🌌 Ethereal Shimmer Chime', prompt: 'Magical glittering sparkle chime sweep with warm ambient reverb tail', icon: '✨' },
];

export const LyriaSfxModal: React.FC<LyriaSfxModalProps> = ({
  isOpen,
  onClose,
  targetPadId = 'pad_1',
  soundPads,
  onAssignPad,
}) => {
  const [prompt, setPrompt] = useState('');
  const [selectedModel, setSelectedModel] = useState<'lyria-3-clip-preview' | 'lyria-3-pro-preview'>('lyria-3-clip-preview');
  const [selectedPadId, setSelectedPadId] = useState(targetPadId);
  const [sfxName, setSfxName] = useState('');
  const [sfxIcon, setSfxIcon] = useState('✨');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewAudio, setPreviewAudio] = useState<HTMLAudioElement | null>(null);

  if (!isOpen) return null;

  const handleSelectPromptPreset = (item: typeof PRESET_LYRIA_PROMPTS[0]) => {
    setPrompt(item.prompt);
    setSfxName(item.label.replace(/^[^a-zA-Z0-9]+/, '').trim());
    setSfxIcon(item.icon);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setGenerating(true);
    setErrorMsg(null);
    if (previewAudio) {
      previewAudio.pause();
      setIsPlayingPreview(false);
    }

    try {
      const res = await fetch('/api/lyria/generate-sfx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          model: selectedModel,
          name: sfxName.trim() || prompt.slice(0, 24),
          icon: sfxIcon,
          padId: selectedPadId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate Lyria sound effect');
      }

      setGeneratedAudioUrl(data.audioUrl);
      soundEngine.play('ding');

      // Auto play audio preview
      const audio = new Audio(data.audioUrl);
      setPreviewAudio(audio);
      audio.onended = () => setIsPlayingPreview(false);
      audio.play().catch(() => {});
      setIsPlayingPreview(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setGenerating(false);
    }
  };

  const togglePreview = () => {
    if (!generatedAudioUrl) return;

    if (isPlayingPreview && previewAudio) {
      previewAudio.pause();
      setIsPlayingPreview(false);
    } else {
      const audio = previewAudio || new Audio(generatedAudioUrl);
      setPreviewAudio(audio);
      audio.onended = () => setIsPlayingPreview(false);
      audio.play().catch(() => {});
      setIsPlayingPreview(true);
    }
  };

  const handleSaveAndAssign = () => {
    if (!generatedAudioUrl) return;

    onAssignPad(selectedPadId, {
      label: sfxName.trim() || prompt.slice(0, 16),
      icon: sfxIcon,
      soundType: 'lyria',
      audioUrl: generatedAudioUrl,
      modelUsed: selectedModel,
      prompt,
      assignedAt: Date.now(),
    });

    soundEngine.play('scratch');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-neutral-900 border-2 border-fuchsia-500/50 rounded-3xl p-6 shadow-2xl overflow-hidden space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Glow Header */}
        <div className="absolute -top-24 -right-24 w-60 h-60 bg-fuchsia-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-60 h-60 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-neutral-800 pb-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-amber-500 flex items-center justify-center shadow-lg shadow-fuchsia-500/30 text-white">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white font-display tracking-tight flex items-center gap-2">
                Lyria AI Sound FX Studio
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 uppercase">
                  DJ Stinger Creator
                </span>
              </h2>
              <p className="text-xs text-neutral-400">
                Generate live on-the-fly custom SFX drops &amp; assign them directly to any DJ Soundboard pad
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (previewAudio) previewAudio.pause();
              onClose();
            }}
            className="p-2 rounded-xl bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Target Soundboard Pad Selector */}
        <div className="bg-neutral-950/80 p-3.5 rounded-2xl border border-neutral-800 space-y-2">
          <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider block">
            Target Soundboard Pad To Assign:
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {soundPads.map((pad, idx) => {
              const isSelected = selectedPadId === pad.id;
              return (
                <button
                  type="button"
                  key={pad.id}
                  onClick={() => setSelectedPadId(pad.id)}
                  className={`py-2 px-2.5 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-fuchsia-600/30 border-fuchsia-500 text-white ring-2 ring-fuchsia-500/40'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <span className="text-base">{pad.icon}</span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] text-neutral-400 block font-mono">Pad {idx + 1}</span>
                    <span className="text-xs font-bold truncate block">{pad.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Style Chips */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider block">
            DJ Inspiration Presets (Click To Autofill):
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_LYRIA_PROMPTS.map((p, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => handleSelectPromptPreset(p)}
                className="py-1 px-2.5 rounded-xl bg-neutral-800/80 hover:bg-neutral-700 text-xs text-neutral-300 hover:text-white border border-neutral-700 transition cursor-pointer flex items-center gap-1.5"
              >
                <span>{p.icon}</span>
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Form Inputs */}
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center justify-between">
              <span>Sound Effect Prompt:</span>
              <span className="text-[10px] text-fuchsia-400 font-mono">Describe sound, instruments, sub-bass, build</span>
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Heavy dubstep laser riser sweep with intense 808 sub bass drop and vinyl backspin..."
              rows={3}
              className="w-full p-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500 focus:ring-1 focus:ring-fuchsia-500"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Button Label Name */}
            <div>
              <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider block mb-1">
                Pad Label:
              </label>
              <input
                type="text"
                value={sfxName}
                onChange={(e) => setSfxName(e.target.value)}
                placeholder="e.g. Sub Riser"
                className="w-full p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            {/* Emoji Icon */}
            <div>
              <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider block mb-1">
                Emoji Icon:
              </label>
              <input
                type="text"
                value={sfxIcon}
                onChange={(e) => setSfxIcon(e.target.value)}
                maxLength={4}
                className="w-full p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-sm text-center text-white focus:outline-none focus:border-fuchsia-500"
              />
            </div>

            {/* Lyria Model Selection */}
            <div>
              <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider block mb-1">
                Lyria Model:
              </label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value as 'lyria-3-clip-preview' | 'lyria-3-pro-preview')}
                className="w-full p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-fuchsia-500 font-mono cursor-pointer"
              >
                <option value="lyria-3-clip-preview">lyria-3-clip-preview (Fast SFX Drop, up to 30s)</option>
                <option value="lyria-3-pro-preview">lyria-3-pro-preview (Full Track / Interlude)</option>
              </select>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Generation Issue:</span>
                <span>{errorMsg}</span>
              </div>
            </div>
          )}

          {/* Generate Button */}
          <button
            type="submit"
            disabled={generating || !prompt.trim()}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <>
                <Disc className="w-5 h-5 animate-spin" />
                <span>Lyria Is Synthesizing Sound FX Audio...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-5 h-5" />
                <span>Generate Sound Effect with Lyria</span>
              </>
            )}
          </button>
        </form>

        {/* Audio Waveform & Preview Section */}
        {generatedAudioUrl && (
          <div className="p-4 rounded-2xl bg-neutral-950 border border-fuchsia-500/40 space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-fuchsia-400 flex items-center gap-2">
                <Volume2 className="w-4 h-4" /> Ready for Pad Assignment: {sfxName || 'Lyria SFX'}
              </span>
              <span className="text-[10px] font-mono text-neutral-400">Target: {selectedPadId.toUpperCase()}</span>
            </div>

            {/* Playback Controls & Assign Button */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={togglePreview}
                className="py-2.5 px-4 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center gap-2 border border-neutral-700 transition cursor-pointer w-full sm:w-auto"
              >
                {isPlayingPreview ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
                <span>{isPlayingPreview ? 'Pause Preview' : 'Play Preview'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndAssign}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition cursor-pointer w-full sm:w-auto"
              >
                <Check className="w-4 h-4" />
                <span>Assign To {selectedPadId.toUpperCase()} &amp; Close</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
