import React, { useState, useEffect } from 'react';
import {
  Video,
  Radio,
  Circle,
  Square,
  Pause,
  Play,
  Camera,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  WifiOff,
  Sliders,
  Layers,
  AlertCircle,
  Bookmark,
  MonitorPlay,
} from 'lucide-react';
import { obsBridgeEngine, ObsBridgeState } from '../utils/integrations/obsBridgeEngine';

interface ObsStudioPanelProps {
  roomCode?: string;
}

export const ObsStudioPanel: React.FC<ObsStudioPanelProps> = ({ roomCode }) => {
  const [obs, setObs] = useState<ObsBridgeState>(() => obsBridgeEngine.getState());
  const [wsUrlInput, setWsUrlInput] = useState(obs.wsUrl);
  const [passwordInput, setPasswordInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    return obsBridgeEngine.subscribe((next) => {
      setObs(next);
    });
  }, []);

  const isConnected = obs.status === 'connected';
  const isConnecting = obs.status === 'connecting' || obs.status === 'authenticating';

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setActionError(null);
    try {
      await fn();
    } catch (err: any) {
      setActionError(err?.message || 'OBS command failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://showdrive.ca';
  const roomQuery = roomCode ? `&room=${encodeURIComponent(roomCode)}` : '';

  const browserSources = [
    {
      id: 'stage_main',
      title: 'Stage Lyrics & Now Playing (1920×1080)',
      desc: 'Primary karaoke lyrics, singer callouts, and visuals for OBS main scene.',
      url: `${baseOrigin}/?mode=stage&obs=1${roomQuery}`,
    },
    {
      id: 'gameshow',
      title: 'Game Show & Leaderboard Feed',
      desc: 'Live Trivia, Music Bingo board, Fortune Wheel, and crowd standings.',
      url: `${baseOrigin}/?mode=stage&view=gameshow&obs=1${roomQuery}`,
    },
    {
      id: 'singer_qr',
      title: 'Singer Queue & Room Join QR Overlay',
      desc: 'Keep up-next rotation & instant QR scan code visible on broadcast feeds.',
      url: `${baseOrigin}/?mode=stage&view=queue&obs=1${roomQuery}`,
    },
  ];

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setActionError('Clipboard copy was blocked by browser permissions.');
    }
  };

  return (
    <div className="space-y-4">
      {/* HEADER & LIVE STATUS TALLY */}
      <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Video className="w-4 h-4 text-cyan-400 shrink-0" />
            <h3 className="text-sm font-black text-white tracking-tight">
              OBS Studio Pro Broadcast &amp; Multi-Cam Bridge
            </h3>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                isConnected
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                  : obs.status === 'error'
                  ? 'bg-red-500/15 border-red-400/45 text-red-300'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
              }`}
            >
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>
                {isConnected
                  ? `Connected${obs.obsVersion ? ` · OBS ${obs.obsVersion}` : ''}`
                  : isConnecting
                  ? 'Connecting...'
                  : 'Not Connected'}
              </span>
            </span>
          </div>
          <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
            Connect directly to OBS Studio 28+ WebSocket v5 for multi-camera switching, live streaming, instant replays, and synchronized band video recording alongside your External DAW Bridge.
          </p>
        </div>

        {/* Live Tally Indicators */}
        {isConnected && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {obs.isStreaming && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-600/25 border border-rose-500/60 text-rose-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                <Radio className="w-3 h-3 text-rose-400" />
                ON AIR
              </span>
            )}
            {obs.isRecording && (
              <span className="px-2.5 py-1 rounded-lg bg-red-600/25 border border-red-500/60 text-red-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                {obs.isRecordingPaused ? 'REC PAUSED' : 'REC LIVE'}
              </span>
            )}
            <button
              type="button"
              onClick={() => void runAction('refresh', () => obsBridgeEngine.refreshStatus())}
              disabled={busyAction === 'refresh'}
              className="p-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white transition cursor-pointer"
              title="Refresh OBS scenes and status"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {/* CONNECTION BAR */}
      <div className="p-4 rounded-2xl bg-neutral-900/80 border border-neutral-800 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-6">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              OBS WebSocket v5 URL (Local or Studio LAN)
            </label>
            <input
              type="text"
              value={wsUrlInput}
              onChange={(e) => setWsUrlInput(e.target.value)}
              disabled={isConnected}
              placeholder="ws://127.0.0.1:4455"
              className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-mono text-white focus:outline-none focus:border-cyan-400 disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
              Server Password (Optional)
            </label>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              disabled={isConnected}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400 disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-3">
            {!isConnected ? (
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => {
                  setActionError(null);
                  obsBridgeEngine.connect(wsUrlInput, passwordInput);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:brightness-110 text-neutral-950 font-black text-xs transition cursor-pointer disabled:opacity-60"
              >
                {isConnecting ? 'Connecting...' : 'Connect OBS'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => obsBridgeEngine.disconnect()}
                className="w-full py-2 px-3 rounded-xl bg-neutral-800 hover:bg-red-950/70 border border-neutral-700 hover:border-red-500/50 text-neutral-200 hover:text-red-200 font-bold text-xs transition cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </div>
        </div>

        {(obs.errorMessage || actionError) && (
          <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{actionError || obs.errorMessage}</span>
          </div>
        )}

        {obs.lastEventMessage && !obs.errorMessage && (
          <div className="text-[11px] text-neutral-400 font-mono flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-neutral-500'}`} />
            <span>{obs.lastEventMessage}</span>
          </div>
        )}
      </div>

      {/* LIVE PRODUCTION TRANSPORT & SCENE SWITCHER */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Broadcast Transport Deck */}
        <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <MonitorPlay className="w-3.5 h-3.5 text-cyan-400" />
              Live Video Transport Controls
            </h4>
            {obs.currentProgramScene && (
              <span className="text-[10px] font-mono text-cyan-300 truncate max-w-[180px]">
                PGM: {obs.currentProgramScene}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!isConnected || busyAction === 'record'}
              onClick={() => void runAction('record', () => obsBridgeEngine.toggleRecord())}
              className={`p-3 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 ${
                obs.isRecording
                  ? 'bg-red-600/25 border-red-500 text-red-100'
                  : 'bg-neutral-950 border-neutral-800 hover:border-red-500/50 text-neutral-200'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                {obs.isRecording ? (
                  <Square className="w-3.5 h-3.5 fill-red-400 text-red-400" />
                ) : (
                  <Circle className="w-3.5 h-3.5 fill-red-500 text-red-500" />
                )}
                <span>{obs.isRecording ? 'Stop Recording' : 'Start Recording'}</span>
              </div>
              <div className="text-[10px] text-neutral-400 mt-0.5">
                {obs.isRecording ? 'Capturing multi-cam video' : 'Record show / band set'}
              </div>
            </button>

            <button
              type="button"
              disabled={!isConnected || busyAction === 'stream'}
              onClick={() => void runAction('stream', () => obsBridgeEngine.toggleStream())}
              className={`p-3 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 ${
                obs.isStreaming
                  ? 'bg-rose-600/25 border-rose-500 text-rose-100'
                  : 'bg-neutral-950 border-neutral-800 hover:border-rose-500/50 text-neutral-200'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-black">
                <Radio className={`w-3.5 h-3.5 ${obs.isStreaming ? 'text-rose-400 animate-pulse' : 'text-neutral-400'}`} />
                <span>{obs.isStreaming ? 'End Live Stream' : 'Start Live Stream'}</span>
              </div>
              <div className="text-[10px] text-neutral-400 mt-0.5">
                {obs.isStreaming ? 'Broadcasting live RTMP' : 'YouTube / Twitch / FB Live'}
              </div>
            </button>

            <button
              type="button"
              disabled={!isConnected || !obs.isRecording || busyAction === 'pause'}
              onClick={() => void runAction('pause', () => obsBridgeEngine.toggleRecordPause())}
              className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 hover:border-amber-500/50 text-neutral-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
            >
              {obs.isRecordingPaused ? <Play className="w-3.5 h-3.5 text-amber-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
              <span>{obs.isRecordingPaused ? 'Resume Rec' : 'Pause Rec'}</span>
            </button>

            <button
              type="button"
              disabled={!isConnected || busyAction === 'vcam'}
              onClick={() => void runAction('vcam', () => obsBridgeEngine.toggleVirtualCam())}
              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                obs.isVirtualCamActive
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-neutral-950 border-neutral-800 hover:border-cyan-500/50 text-neutral-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-cyan-400" />
              <span>{obs.isVirtualCamActive ? 'Virtual Cam ON' : 'Virtual Cam'}</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!isConnected || busyAction === 'replay'}
            onClick={() => void runAction('replay', () => obsBridgeEngine.saveReplayBuffer())}
            className="w-full py-2 px-3 rounded-xl bg-neutral-950 hover:bg-amber-950/40 border border-neutral-800 hover:border-amber-500/50 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
            <span>Save Instant Highlight Clip (OBS Replay Buffer)</span>
          </button>
        </div>

        {/* One-Click Scene Switcher */}
        <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              OBS Program Scene Switcher
            </h4>
            <span className="text-[10px] text-neutral-400">
              {obs.scenes.length} {obs.scenes.length === 1 ? 'scene' : 'scenes'}
            </span>
          </div>

          {obs.scenes.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
              {obs.scenes.map((scene) => {
                const active = obs.currentProgramScene === scene;
                return (
                  <button
                    key={scene}
                    type="button"
                    disabled={!isConnected || busyAction === `scene_${scene}`}
                    onClick={() => void runAction(`scene_${scene}`, () => obsBridgeEngine.setCurrentScene(scene))}
                    className={`px-3 py-2.5 rounded-xl border text-left text-xs font-bold truncate transition cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm shadow-emerald-950/60'
                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600 text-neutral-200'
                    }`}
                  >
                    <span className="truncate">{scene}</span>
                    {active && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-neutral-950 border border-dashed border-neutral-800 text-center space-y-1">
              <p className="text-xs font-semibold text-neutral-300">
                {isConnected ? 'No scenes detected in OBS Studio.' : 'Connect to OBS Studio to load your live scenes.'}
              </p>
              <p className="text-[11px] text-neutral-500">
                Create scenes like Stage Cam, Crowd Wide, Game Show Overlay, and Band Multi-Cam in OBS.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* AUTO-SCENE SWITCHING & DAW RECORDING SYNC RULES */}
      <div className="p-4 rounded-2xl bg-neutral-900/90 border border-cyan-500/30 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              ShowDrive → OBS Automation &amp; DAW Video Sync
            </h4>
            <p className="text-[11px] text-neutral-400 mt-0.5">
              Let ShowDrive automatically switch camera angles as the night progresses and start/stop OBS video capture in lockstep with your DAW multi-track recorder.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={obs.rules.enabled}
              onChange={(e) => obsBridgeEngine.updateRules({ enabled: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0"
            />
            <div>
              <div className="text-xs font-bold text-white">Auto-Switch OBS Scenes by Show Mode</div>
              <div className="text-[10px] text-neutral-400">
                Automatically transitions OBS when Karaoke, DJ Intermission, Game Show, or Recording starts.
              </div>
            </div>
          </label>

          <label className="p-3 rounded-xl bg-neutral-950 border border-emerald-500/30 flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={obs.rules.syncRecordWithDaw}
              onChange={(e) => obsBridgeEngine.updateRules({ syncRecordWithDaw: e.target.checked })}
              className="mt-0.5 w-4 h-4 accent-emerald-400 rounded cursor-pointer shrink-0"
            />
            <div>
              <div className="text-xs font-bold text-emerald-200">Sync OBS Recording with DAW Capture</div>
              <div className="text-[10px] text-neutral-400">
                Pressing REC / STOP in ShowDrive&apos;s Recording Studio automatically starts &amp; stops OBS multi-cam recording.
              </div>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(
            [
              { key: 'karaokeScene', label: 'Karaoke Stage Scene', placeholder: 'e.g. Stage Lyrics Cam' },
              { key: 'djScene', label: 'DJ Intermission Scene', placeholder: 'e.g. Crowd & Booth Cam' },
              { key: 'gameShowScene', label: 'Game Show Scene', placeholder: 'e.g. Trivia / Bingo Overlay' },
              { key: 'recordingScene', label: 'Band Recording Scene', placeholder: 'e.g. Multi-Cam Pro Rec' },
            ] as const
          ).map((field) => (
            <div key={field.key}>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                {field.label}
              </label>
              {obs.scenes.length > 0 ? (
                <select
                  value={obs.rules[field.key]}
                  onChange={(e) => obsBridgeEngine.updateRules({ [field.key]: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="">— No Auto-Switch —</option>
                  {obs.scenes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={obs.rules[field.key]}
                  onChange={(e) => obsBridgeEngine.updateRules({ [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  className="w-full px-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* OBS BROWSER SOURCE OVERLAY URLS */}
      <div className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-xs font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            OBS Browser Source Feeds (1920×1080)
          </h4>
          <span className="text-[10px] text-neutral-400">
            Add in OBS → Sources → + Browser
          </span>
        </div>

        <div className="space-y-2">
          {browserSources.map((src) => (
            <div
              key={src.id}
              className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">{src.title}</div>
                <div className="text-[10px] text-neutral-400">{src.desc}</div>
                <div className="text-[10px] font-mono text-cyan-300/90 truncate mt-0.5">{src.url}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUrl(src.id, src.url)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {copiedKey === src.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        <div className="p-3 rounded-xl bg-neutral-950/90 border border-neutral-800 text-[11px] text-neutral-400 leading-relaxed">
          <strong className="text-neutral-200">Pro Booth Setup Tip:</strong> In OBS Studio 28+, open{' '}
          <strong className="text-white">Tools → WebSocket Server Settings</strong>, check{' '}
          <strong className="text-white">Enable WebSocket server</strong> (Port <code className="text-cyan-300">4455</code>), and route your ShowDrive master audio or External DAW mix into OBS via{' '}
          <strong className="text-white">VB-Cable</strong> (Windows) or <strong className="text-white">BlackHole 2ch</strong> (macOS) for broadcast-grade audio/video sync.
        </div>
      </div>
    </div>
  );
};
