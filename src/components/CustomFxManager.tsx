import React, { useState, useRef } from 'react';
import { CustomFX } from '../types';
import { Upload, Video, Music, Sparkles, Play, Trash2, Film, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

interface CustomFxManagerProps {
  customFxList: CustomFX[];
  onTriggerFx: (fx: CustomFX) => void;
  onAddFx: (fx: CustomFX) => void;
  onDeleteFx?: (fxId: string) => void;
  isHost?: boolean;
}

const PRESET_FX: CustomFX[] = [
  {
    id: 'fx_preset_1',
    name: 'Neon Stage Stinger',
    type: 'video',
    format: 'mp4',
    mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    durationSec: 6,
    icon: '🎬',
    addedBy: 'ShowDrive Preset',
    timestamp: Date.now() - 100000,
  },
  {
    id: 'fx_preset_2',
    name: 'VIP Crowd Explosion',
    type: 'video',
    format: 'mp4',
    mediaUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
    durationSec: 8,
    icon: '🔥',
    addedBy: 'ShowDrive Preset',
    timestamp: Date.now() - 90000,
  },
  {
    id: 'fx_preset_3',
    name: 'Bass Cannon Sub-Drop',
    type: 'audio',
    format: 'wav',
    mediaUrl: '',
    durationSec: 3,
    icon: '💣',
    addedBy: 'ShowDrive Preset',
    timestamp: Date.now() - 80000,
  },
  {
    id: 'fx_preset_4',
    name: 'Club Rewind Siren',
    type: 'audio',
    format: 'mp3',
    mediaUrl: '',
    durationSec: 4,
    icon: '🚨',
    addedBy: 'ShowDrive Preset',
    timestamp: Date.now() - 70000,
  },
];

export const CustomFxManager: React.FC<CustomFxManagerProps> = ({
  customFxList,
  onTriggerFx,
  onAddFx,
  onDeleteFx,
  isHost = false,
}) => {
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [fxName, setFxName] = useState('');
  const [fxType, setFxType] = useState<'audio' | 'video'>('video');
  const [fxFormat, setFxFormat] = useState<'mp3' | 'wav' | 'mp4'>('mp4');
  const [fxIcon, setFxIcon] = useState('🎬');
  const [fxDuration, setFxDuration] = useState<number>(6);
  const [fileDataUrl, setFileDataUrl] = useState<string>('');
  const [fileName, setFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Combine built-in presets with user uploaded custom FX
  const allFx = [...PRESET_FX, ...customFxList];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase();

    if (ext === 'mp4') {
      setFxFormat('mp4');
      setFxType('video');
      setFxIcon('🎬');
    } else if (ext === 'wav') {
      setFxFormat('wav');
      setFxType('audio');
      setFxIcon('🔊');
    } else if (ext === 'mp3') {
      setFxFormat('mp3');
      setFxType('audio');
      setFxIcon('🎵');
    }

    if (!fxName) {
      setFxName(file.name.replace(/\.[^/.]+$/, ''));
    }

    // Read file
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setFileDataUrl(result);

      // Try reading video duration if mp4
      if (ext === 'mp4') {
        const tempVideo = document.createElement('video');
        tempVideo.src = result;
        tempVideo.onloadedmetadata = () => {
          if (tempVideo.duration) {
            setFxDuration(Math.round(tempVideo.duration));
          }
        };
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCustomFx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fxName) return;

    setUploading(true);

    const newFx: CustomFX = {
      id: 'fx_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: fxName.trim(),
      type: fxType,
      format: fxFormat,
      mediaUrl: fileDataUrl || '',
      durationSec: fxDuration || 6,
      icon: fxIcon,
      addedBy: isHost ? 'DJ Host' : 'Guest VIP',
      timestamp: Date.now(),
    };

    try {
      // Also upload to server API so other consoles can access the media URL if base64 provided
      if (fileDataUrl) {
        const token = typeof window !== 'undefined' ? localStorage.getItem('pulsebeat_token') || '' : '';
        await fetch('/api/fx/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(newFx),
        }).catch(() => {});
      }

      onAddFx(newFx);
      setStatusMsg(`Added custom ${fxType.toUpperCase()} FX "${newFx.name}"!`);
      setTimeout(() => setStatusMsg(null), 3000);
      setIsUploadModalOpen(false);
      setFxName('');
      setFileDataUrl('');
      setFileName('');
    } catch (err) {
      console.error('Failed to save FX', err);
    } finally {
      setUploading(false);
    }
  };

  const handleTrigger = (fx: CustomFX) => {
    if (fx.type === 'audio') {
      if (fx.mediaUrl) {
        const audio = new Audio(fx.mediaUrl);
        audio.play().catch(() => soundEngine.play('scratch'));
      } else {
        soundEngine.play(fx.format === 'wav' ? 'drumroll' : 'scratch');
      }
    }
    onTriggerFx(fx);
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-2xl space-y-4">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-rose-500/20">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white font-display">
              Custom FX &amp; MP4 Video Drops
            </h3>
            <p className="text-xs text-neutral-400">
              Upload your own WAV, MP3, or MP4 stinger clips with synced visual screen pop-ups
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsUploadModalOpen(true)}
          className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-rose-600/20 transition cursor-pointer self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5" /> Upload Custom FX
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* DROPS GRID */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {allFx.map((fx) => {
          const isVideo = fx.type === 'video';
          return (
            <div
              key={fx.id}
              className="group relative p-3 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-rose-500/60 hover:bg-neutral-850 transition flex flex-col justify-between space-y-2 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <span className="text-3xl p-1 rounded-xl bg-neutral-900 border border-neutral-800">
                  {fx.icon}
                </span>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                    isVideo
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  }`}
                >
                  {fx.format.toUpperCase()} {isVideo ? '• Video Pop-up' : '• Audio'}
                </span>
              </div>

              <div>
                <h4 className="font-bold text-xs text-white truncate group-hover:text-rose-300 transition">
                  {fx.name}
                </h4>
                <p className="text-[10px] text-neutral-400">
                  {fx.durationSec ? `${fx.durationSec}s duration` : 'Quick Stinger'} &bull; {fx.addedBy}
                </p>
              </div>

              {/* Action Trigger Button */}
              <button
                onClick={() => handleTrigger(fx)}
                className="w-full py-2 px-3 rounded-xl bg-neutral-800 hover:bg-rose-600 text-neutral-200 hover:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isVideo ? 'Launch Video Drop' : 'Play Audio FX'}</span>
              </button>

              {onDeleteFx && fx.id.startsWith('fx_') && !fx.id.includes('preset') && (
                <button
                  onClick={() => onDeleteFx(fx.id)}
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 text-neutral-500 hover:text-red-400 transition"
                  title="Delete FX"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* UPLOAD MODAL */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn">
          <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <h3 className="text-lg font-bold font-display">Upload Custom FX / Video Drop</h3>
            <p className="text-xs text-neutral-400">
              Attach any WAV audio, MP3 sample, or MP4 video stinger. MP4 drops will display a visual pop-up screen on all consoles!
            </p>

            <form onSubmit={handleSaveCustomFx} className="space-y-3">
              {/* File Selector */}
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Select Media File</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 rounded-2xl bg-neutral-950 border-2 border-dashed border-neutral-800 hover:border-rose-500 text-center cursor-pointer transition"
                >
                  <Upload className="w-6 h-6 mx-auto mb-1 text-neutral-500" />
                  <p className="text-xs font-semibold text-white">
                    {fileName ? fileName : 'Click to select WAV, MP3, or MP4 file'}
                  </p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">Supports WAV masters, MP3 tracks, MP4 video clips</p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/mp3, audio/wav, video/mp4, .mp3, .wav, .mp4"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">FX Drop Name *</label>
                <input
                  type="text"
                  required
                  value={fxName}
                  onChange={(e) => setFxName(e.target.value)}
                  placeholder="e.g. VIP Video Blast or Laser Siren"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">Type &amp; Format</label>
                  <select
                    value={fxFormat}
                    onChange={(e) => {
                      const fmt = e.target.value as 'mp3' | 'wav' | 'mp4';
                      setFxFormat(fmt);
                      setFxType(fmt === 'mp4' ? 'video' : 'audio');
                    }}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="mp4">MP4 (Video Drop Pop-up)</option>
                    <option value="wav">WAV (Lossless Audio FX)</option>
                    <option value="mp3">MP3 (Compressed Audio)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1">Duration (Sec)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={fxDuration}
                    onChange={(e) => setFxDuration(Number(e.target.value))}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1">Icon / Emoji</label>
                <div className="flex items-center gap-2">
                  {['🎬', '🔥', '💣', '🚨', '⚡', '🎤', '🎷', '🔊', '🌟'].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setFxIcon(em)}
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-lg transition ${
                        fxIcon === em ? 'bg-rose-500 text-white ring-2 ring-rose-400' : 'bg-neutral-950 border border-neutral-800'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="py-2 px-3 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="py-2 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 hover:from-rose-500 hover:to-amber-400 text-white text-xs font-bold transition"
                >
                  {uploading ? 'Processing...' : 'Save & Add to Deck'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
