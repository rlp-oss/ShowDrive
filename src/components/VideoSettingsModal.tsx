import React, { useEffect, useState } from 'react';
import {
  X,
  Monitor,
  Tv2,
  Gamepad2,
  Mic2,
  Camera,
  ListMusic,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Volume2,
  VolumeX,
  Megaphone,
  Layers,
  Power,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  Plus,
  Minus,
  Trophy,
  Zap,
  BarChart3,
  Award,
  Eye,
} from 'lucide-react';
import {
  DetectedHardwareScreen,
  OUTPUT_FALLBACK_TABS,
  OUTPUT_ROLE_GROUPS,
  OutputFallbackTab,
  STAGE_OUTPUT_ROLES,
  StageOutputRole,
  VideoOutputRoutingConfig,
  VideoOutputSlot,
  broadcastIdentifyScreens,
  buildOutputWindowUrl,
  closeAllOutputWindows,
  closeOutputWindow,
  createDefaultSlot,
  detectHardwareScreens,
  getOpenOutputWindowIds,
  getOutputRoleMeta,
  launchAllEnabledOutputs,
  loadVideoOutputConfig,
  normalizeVideoOutputConfig,
  openOutputWindow,
  saveVideoOutputConfig,
} from '../utils/integrations/videoOutputRouter';

interface VideoSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode: string;
  onConfigUpdated?: (config: VideoOutputRoutingConfig) => void;
}

const ROLE_ICON: Record<StageOutputRole, React.ComponentType<{ className?: string }>> = {
  karaoke_video: Mic2,
  games_only: Gamepad2,
  mixed_auto: Tv2,
  tab_trivia: Sparkles,
  tab_music_bingo: ListMusic,
  tab_wheel: Sparkles,
  tab_polls: BarChart3,
  tab_competition: Award,
  queue_leaderboard: ListMusic,
  tab_leaderboard: Trophy,
  stage_cam: Camera,
};

export const VideoSettingsModal: React.FC<VideoSettingsModalProps> = ({
  isOpen,
  onClose,
  roomCode,
  onConfigUpdated,
}) => {
  const [config, setConfig] = useState<VideoOutputRoutingConfig>(() => loadVideoOutputConfig());
  const [hardwareScreens, setHardwareScreens] = useState<DetectedHardwareScreen[]>([]);
  const [scanningScreens, setScanningScreens] = useState(false);
  const [screenScanNote, setScreenScanNote] = useState<string | null>(null);
  const [openWindowIds, setOpenWindowIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null);
  const [identifyingScreens, setIdentifyingScreens] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfig(loadVideoOutputConfig());
    setOpenWindowIds(getOpenOutputWindowIds());
    const interval = window.setInterval(() => {
      setOpenWindowIds(getOpenOutputWindowIds());
    }, 1500);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const commitConfig = (nextRaw: VideoOutputRoutingConfig, message?: string) => {
    const saved = saveVideoOutputConfig(nextRaw);
    setConfig(saved);
    onConfigUpdated?.(saved);
    if (message) {
      setStatusNotice({ tone: 'success', text: message });
    }
  };

  const handleSetOutputCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(6, nextCount));
    const nextOutputs: VideoOutputSlot[] = [];
    for (let i = 0; i < clamped; i++) {
      nextOutputs.push(config.outputs[i] || createDefaultSlot(i));
    }
    commitConfig(
      normalizeVideoOutputConfig({
        ...config,
        activeOutputCount: clamped,
        outputs: nextOutputs,
      }),
      `Configured ${clamped} assignable video ${clamped === 1 ? 'output' : 'outputs'}.`
    );
  };

  const handleUpdateSlot = (slotId: string, patch: Partial<VideoOutputSlot>) => {
    const nextOutputs = config.outputs.map((slot) =>
      slot.id === slotId ? { ...slot, ...patch } : slot
    );
    commitConfig(
      normalizeVideoOutputConfig({
        ...config,
        outputs: nextOutputs,
      })
    );
  };

  const handleScanDisplays = async (autoMatch = false) => {
    setScanningScreens(true);
    setScreenScanNote(null);
    try {
      const res = await detectHardwareScreens();
      setHardwareScreens(res.screens);

      if (res.permissionDenied) {
        setScreenScanNote(
          'Browser Window Management permission was declined. You can still launch multiple output windows and drag each one onto your venue TVs or projectors.'
        );
        return;
      }

      if (!res.multiScreenApiSupported) {
        setScreenScanNote(
          'Your browser reported 1 display (multi-monitor auto-placement requires installed Chrome/Edge app). You can still configure 2–6 outputs and drag each pop-out window onto separate HDMI screens.'
        );
        return;
      }

      const externalScreens = res.screens.filter((s) => !s.isPrimary);
      if (autoMatch) {
        const targetScreens = externalScreens.length > 0 ? externalScreens : res.screens;
        const targetCount = Math.max(1, Math.min(6, targetScreens.length));
        const nextOutputs: VideoOutputSlot[] = [];
        for (let i = 0; i < targetCount; i++) {
          const base = config.outputs[i] || createDefaultSlot(i);
          nextOutputs.push({
            ...base,
            enabled: true,
            assignedScreenIndex: targetScreens[i]?.index ?? null,
          });
        }
        commitConfig(
          normalizeVideoOutputConfig({
            ...config,
            activeOutputCount: targetCount,
            outputs: nextOutputs,
          }),
          `Auto-matched ${targetCount} output${targetCount === 1 ? '' : 's'} to detected ${
            externalScreens.length > 0 ? 'external displays' : 'displays'
          }.`
        );
      } else {
        setStatusNotice({
          tone: 'success',
          text: `Detected ${res.screens.length} physical ${res.screens.length === 1 ? 'display' : 'displays'} (${externalScreens.length} external HDMI/DP).`,
        });
      }
    } finally {
      setScanningScreens(false);
    }
  };

  const handleIdentifyScreens = () => {
    const durationMs = 5000;
    broadcastIdentifyScreens(config, durationMs);
    setIdentifyingScreens(true);
    const openCount = getOpenOutputWindowIds().length;
    setStatusNotice({
      tone: 'success',
      text:
        openCount > 0
          ? `Flashing Screen 1–${config.outputs.length} overlay badges across ${openCount} open pop-out display${openCount === 1 ? '' : 's'} for 5 seconds.`
          : `Sent Identify Screens pulse (Screen 1–${config.outputs.length}) to any open stage displays for 5 seconds.`,
    });
    window.setTimeout(() => {
      setIdentifyingScreens(false);
    }, durationMs);
  };

  const handleApplyDualSplitPreset = () => {
    const externalScreens = hardwareScreens.filter((s) => !s.isPrimary);
    const screenForKaraoke = externalScreens[0]?.index ?? hardwareScreens[1]?.index ?? null;
    const screenForGames = externalScreens[1]?.index ?? hardwareScreens[2]?.index ?? externalScreens[0]?.index ?? null;

    const out1: VideoOutputSlot = {
      id: 'out-1',
      name: 'Monitor 1 — Karaoke & Video Feed',
      enabled: true,
      role: 'karaoke_video',
      fallbackTab: 'standby',
      assignedScreenIndex: screenForKaraoke,
      audioMuted: true,
      showWebcamOverlay: true,
      showAnnouncementTicker: true,
    };
    const out2: VideoOutputSlot = {
      id: 'out-2',
      name: 'Monitor 2 — Games & Trivia Screen',
      enabled: true,
      role: 'games_only',
      fallbackTab: 'standby',
      assignedScreenIndex: screenForGames !== screenForKaraoke ? screenForGames : null,
      audioMuted: true,
      showWebcamOverlay: false,
      showAnnouncementTicker: true,
    };

    commitConfig(
      normalizeVideoOutputConfig({
        activeOutputCount: 2,
        splitGamesAndKaraoke: true,
        outputs: [out1, out2],
        updatedAt: Date.now(),
      }),
      'Dual-Monitor Split active: Output 1 locked to Karaoke & Video Feed, Output 2 locked to Games & Trivia.'
    );
  };

  const handleApplyThreeScreenPreset = () => {
    const externalScreens = hardwareScreens.filter((s) => !s.isPrimary);
    const nextOutputs: VideoOutputSlot[] = [
      {
        id: 'out-1',
        name: 'Output 1 — Main Stage (Karaoke & Video)',
        enabled: true,
        role: 'karaoke_video',
        fallbackTab: 'standby',
        assignedScreenIndex: externalScreens[0]?.index ?? null,
        audioMuted: true,
        showWebcamOverlay: true,
        showAnnouncementTicker: true,
      },
      {
        id: 'out-2',
        name: 'Output 2 — Venue Games & Trivia TV',
        enabled: true,
        role: 'games_only',
        fallbackTab: 'tab_leaderboard',
        assignedScreenIndex: externalScreens[1]?.index ?? null,
        audioMuted: true,
        showWebcamOverlay: false,
        showAnnouncementTicker: true,
      },
      {
        id: 'out-3',
        name: 'Output 3 — Bar Queue & Leaderboard TV',
        enabled: true,
        role: 'queue_leaderboard',
        fallbackTab: 'tab_leaderboard',
        assignedScreenIndex: externalScreens[2]?.index ?? null,
        audioMuted: true,
        showWebcamOverlay: false,
        showAnnouncementTicker: true,
      },
    ];

    commitConfig(
      normalizeVideoOutputConfig({
        activeOutputCount: 3,
        splitGamesAndKaraoke: true,
        outputs: nextOutputs,
        updatedAt: Date.now(),
      }),
      '3-Screen Venue Preset loaded: Karaoke & Video, Games Screen, and Bar Queue & Leaderboard.'
    );
  };

  const handleApplySingleUnifiedPreset = () => {
    const externalScreens = hardwareScreens.filter((s) => !s.isPrimary);
    commitConfig(
      normalizeVideoOutputConfig({
        activeOutputCount: 1,
        splitGamesAndKaraoke: false,
        outputs: [
          {
            id: 'out-1',
            name: 'Output 1 — Unified Stage Screen',
            enabled: true,
            role: 'mixed_auto',
            fallbackTab: 'standby',
            assignedScreenIndex: externalScreens[0]?.index ?? null,
            audioMuted: true,
            showWebcamOverlay: true,
            showAnnouncementTicker: true,
          },
        ],
        updatedAt: Date.now(),
      }),
      'Switched to Single Unified Output (auto-switches between karaoke and games).'
    );
  };

  const handleLaunchSlot = (slot: VideoOutputSlot) => {
    const res = openOutputWindow(slot, roomCode, hardwareScreens);
    setOpenWindowIds(getOpenOutputWindowIds());
    if (res.blocked) {
      setStatusNotice({
        tone: 'warn',
        text: `Popup blocked for "${slot.name}". Allow pop-ups for this site in your browser bar or copy its direct URL to open on another screen.`,
      });
    } else {
      setStatusNotice({
        tone: 'success',
        text: `Launched "${slot.name}" (${getOutputRoleMeta(slot.role).shortLabel}). Press F11 on that monitor for borderless fullscreen.`,
      });
    }
  };

  const handleLaunchAll = () => {
    const res = launchAllEnabledOutputs(config, roomCode, hardwareScreens);
    setOpenWindowIds(getOpenOutputWindowIds());
    if (res.blocked > 0) {
      setStatusNotice({
        tone: 'warn',
        text: `Opened ${res.launched} output${res.launched === 1 ? '' : 's'}, but the browser blocked ${res.blocked} additional pop-up${res.blocked === 1 ? '' : 's'}. Allow pop-ups in your address bar or click Launch on each output individually.`,
      });
    } else if (res.launched > 0) {
      setStatusNotice({
        tone: 'success',
        text: `Launched all ${res.launched} active video ${res.launched === 1 ? 'output' : 'outputs'}. Changes to any dropdown update open screens live!`,
      });
    } else {
      setStatusNotice({
        tone: 'warn',
        text: 'Enable at least one output slot below before launching.',
      });
    }
  };

  const handleCloseAll = () => {
    closeAllOutputWindows();
    setOpenWindowIds([]);
    setStatusNotice({ tone: 'success', text: 'Closed all pop-out video output windows.' });
  };

  const handleCopyUrl = (slot: VideoOutputSlot) => {
    const url = buildOutputWindowUrl(slot, roomCode);
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(slot.id);
    setStatusNotice({
      tone: 'success',
      text: `Direct URL copied for "${slot.name}". Open it on any smart TV browser, tablet, or secondary PC.`,
    });
    window.setTimeout(() => setCopiedId((curr) => (curr === slot.id ? null : curr)), 2000);
  };

  const enabledCount = config.outputs.filter((o) => o.enabled).length;

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="px-5 sm:px-6 py-4 border-b border-neutral-800 flex items-center justify-between gap-4 bg-neutral-950 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 flex items-center justify-center shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Video Settings &amp; Multi-Output Display Routing
                </h2>
                {config.splitGamesAndKaraoke && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                    Split Mode Active
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Assign multiple venue video outputs and pick any screen tab (Karaoke &amp; Video, Games, Trivia, Bingo, Queue, Cam) from each dropdown.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition cursor-pointer shrink-0"
            aria-label="Close Video Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Status Notice */}
          {statusNotice && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                statusNotice.tone === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {statusNotice.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                )}
                <span>{statusNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* QUICK VENUE PRESETS */}
          <div className="rounded-xl bg-neutral-900/70 border border-neutral-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Quick Venue Screen Presets</span>
              </div>
              <span className="text-[11px] text-neutral-400">
                Dropdown changes hot-swap live on any open output window
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleApplyDualSplitPreset}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  config.activeOutputCount === 2 && config.splitGamesAndKaraoke
                    ? 'bg-cyan-950/40 border-cyan-500/70 text-white'
                    : 'bg-neutral-950 hover:bg-neutral-900 border-neutral-800 text-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-cyan-300">2-Screen Split (Recommended)</span>
                  <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                  Monitor 1 locked to <strong className="text-neutral-200">Karaoke &amp; Video</strong> · Monitor 2 locked to <strong className="text-neutral-200">Games &amp; Trivia</strong>.
                </p>
              </button>

              <button
                type="button"
                onClick={handleApplyThreeScreenPreset}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  config.activeOutputCount === 3 && config.splitGamesAndKaraoke
                    ? 'bg-fuchsia-950/35 border-fuchsia-500/60 text-white'
                    : 'bg-neutral-950 hover:bg-neutral-900 border-neutral-800 text-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-fuchsia-300">3-Screen Full Venue</span>
                  <Tv2 className="w-4 h-4 text-fuchsia-400 shrink-0" />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                  Stage <strong className="text-neutral-200">Karaoke/Video</strong> + <strong className="text-neutral-200">Games TV</strong> + <strong className="text-neutral-200">Queue &amp; Scores</strong> board.
                </p>
              </button>

              <button
                type="button"
                onClick={handleApplySingleUnifiedPreset}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  config.activeOutputCount === 1
                    ? 'bg-neutral-800/80 border-neutral-600 text-white'
                    : 'bg-neutral-950 hover:bg-neutral-900 border-neutral-800 text-neutral-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-200">1-Screen Unified Auto</span>
                  <Monitor className="w-4 h-4 text-neutral-400 shrink-0" />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                  Single TV/projector that automatically switches between karaoke video and active games.
                </p>
              </button>
            </div>
          </div>

          {/* ACTIVE OUTPUT COUNT + HARDWARE DISPLAY SCANNER */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-xl bg-neutral-900/60 border border-neutral-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">Active Video Outputs</div>
                  <div className="text-[11px] text-neutral-400">Match the number of TVs or projectors in your venue</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={config.activeOutputCount <= 1}
                    onClick={() => handleSetOutputCount(config.activeOutputCount - 1)}
                    className="p-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease outputs"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-mono font-bold text-cyan-300">
                    {config.activeOutputCount}
                  </span>
                  <button
                    type="button"
                    disabled={config.activeOutputCount >= 6}
                    onClick={() => handleSetOutputCount(config.activeOutputCount + 1)}
                    className="p-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 disabled:opacity-40 cursor-pointer"
                    aria-label="Increase outputs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleSetOutputCount(n)}
                    className={`py-2 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                      config.activeOutputCount === n
                        ? 'bg-cyan-500 border-cyan-400 text-neutral-950'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl bg-neutral-900/60 border border-neutral-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Connected Physical Displays ({hardwareScreens.length > 0 ? hardwareScreens.length : 'Not Scanned'})
                  </div>
                  <div className="text-[11px] text-neutral-400">
                    Detect HDMI / DisplayPort monitors to assign each output directly to a hardware screen
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleScanDisplays(false)}
                    disabled={scanningScreens}
                    className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${scanningScreens ? 'animate-spin' : ''}`} />
                    <span>Scan Displays</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleScanDisplays(true)}
                    disabled={scanningScreens}
                    className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-xs font-semibold text-cyan-200 transition cursor-pointer disabled:opacity-50"
                  >
                    Auto-Match Monitors
                  </button>
                  <button
                    type="button"
                    onClick={handleIdentifyScreens}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      identifyingScreens
                        ? 'bg-amber-500 border-amber-300 text-neutral-950 shadow-lg shadow-amber-500/30'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/45 text-amber-200'
                    }`}
                    title="Flash a large Screen 1, Screen 2, etc. badge on every connected pop-out monitor/TV for 5 seconds"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{identifyingScreens ? 'Identifying Screens…' : 'Identify Screens'}</span>
                  </button>
                </div>
              </div>

              {hardwareScreens.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {hardwareScreens.map((sc) => (
                    <div
                      key={sc.id + sc.index}
                      className="px-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] flex items-center gap-2"
                    >
                      <span className="font-mono font-bold text-cyan-400">#{sc.index + 1}</span>
                      <span className="text-neutral-200 font-medium">{sc.label}</span>
                      <span className="font-mono text-neutral-500">
                        {sc.width}×{sc.height}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          sc.isPrimary
                            ? 'bg-neutral-800 text-neutral-400'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {sc.isPrimary ? 'Host Booth' : 'External'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-neutral-500">
                  Tip: Click <strong className="text-neutral-300">Scan Displays</strong> in installed Chrome/Edge to populate your physical HDMI/TV screens in each output&apos;s dropdown below.
                </p>
              )}

              {screenScanNote && (
                <p className="text-[11px] text-amber-300/90 leading-relaxed">{screenScanNote}</p>
              )}
            </div>
          </div>

          {/* ASSIGNABLE VIDEO OUTPUT SLOTS WITH DROPDOWN MENUS FOR OUTPUT & TAB */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Assignable Video Outputs &amp; Tabs ({enabledCount} of {config.outputs.length} Active)
              </h3>
              <span className="text-[11px] text-neutral-500">
                Room #{roomCode} · Separate Smart TVs / PCs can use Copy URL
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.outputs.map((slot, idx) => {
                const roleMeta = getOutputRoleMeta(slot.role);
                const RoleIcon = ROLE_ICON[slot.role] || Monitor;
                const isOpen = openWindowIds.includes(slot.id);

                return (
                  <div
                    key={slot.id}
                    className={`rounded-2xl border p-4 space-y-3.5 transition ${
                      slot.enabled
                        ? 'bg-neutral-900/75 border-neutral-800'
                        : 'bg-neutral-950/60 border-neutral-900 opacity-65'
                    }`}
                  >
                    {/* Slot Top Row: Number, Editable Name, Enable Toggle */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${roleMeta.badgeClass}`}
                        >
                          <RoleIcon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            value={slot.name}
                            onChange={(e) => handleUpdateSlot(slot.id, { name: e.target.value })}
                            className="w-full bg-transparent text-sm font-bold text-white border-b border-transparent hover:border-neutral-700 focus:border-cyan-500 outline-none truncate pb-0.5"
                            aria-label={`Output ${idx + 1} name`}
                          />
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[10px] font-mono text-neutral-500 uppercase">
                              Video Output #{idx + 1}
                            </span>
                            {isOpen && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Live Window Synced
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUpdateSlot(slot.id, { enabled: !slot.enabled })}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0 ${
                          slot.enabled
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-500'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        <span>{slot.enabled ? 'Active' : 'Off'}</span>
                      </button>
                    </div>

                    {/* DROPDOWN 1: ASSIGNABLE TAB / SCREEN */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-semibold text-cyan-300">
                        Assigned Tab / Feed
                      </label>
                      <select
                        value={slot.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as StageOutputRole;
                          handleUpdateSlot(slot.id, {
                            role: nextRole,
                            showWebcamOverlay:
                              nextRole === 'karaoke_video' ||
                              nextRole === 'mixed_auto' ||
                              nextRole === 'stage_cam',
                          });
                        }}
                        className="w-full bg-neutral-950 border border-neutral-700 hover:border-cyan-500/60 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs font-semibold text-white outline-none cursor-pointer"
                      >
                        {OUTPUT_ROLE_GROUPS.map((groupName) => (
                          <optgroup key={groupName} label={groupName}>
                            {STAGE_OUTPUT_ROLES.filter((r) => r.group === groupName).map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <p className="text-[11px] text-neutral-400 leading-snug">
                        {roleMeta.description}
                      </p>
                    </div>

                    {/* DROPDOWN 2 & 3: ASSIGNED VIDEO OUTPUT DISPLAY + IDLE FALLBACK TAB */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-neutral-400">
                          Video Output Display
                        </label>
                        <select
                          value={slot.assignedScreenIndex === null ? 'auto' : String(slot.assignedScreenIndex)}
                          onChange={(e) => {
                            const val = e.target.value;
                            handleUpdateSlot(slot.id, {
                              assignedScreenIndex: val === 'auto' ? null : Number(val),
                            });
                          }}
                          className="w-full bg-neutral-950 border border-neutral-800 focus:border-cyan-500 rounded-xl px-2.5 py-2 text-xs text-neutral-200 outline-none cursor-pointer"
                        >
                          <option value="auto">Pop-Out Window (Any TV)</option>
                          {hardwareScreens.map((sc) => (
                            <option key={sc.id + sc.index} value={String(sc.index)}>
                              Display #{sc.index + 1}: {sc.label} ({sc.width}×{sc.height})
                              {sc.isPrimary ? ' — Primary' : ' — External'}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-neutral-400">
                          When Idle Show Tab
                        </label>
                        <select
                          value={slot.fallbackTab || 'standby'}
                          onChange={(e) =>
                            handleUpdateSlot(slot.id, {
                              fallbackTab: e.target.value as OutputFallbackTab,
                            })
                          }
                          className="w-full bg-neutral-950 border border-neutral-800 focus:border-cyan-500 rounded-xl px-2.5 py-2 text-xs text-neutral-200 outline-none cursor-pointer"
                        >
                          {OUTPUT_FALLBACK_TABS.map((fb) => (
                            <option key={fb.id} value={fb.id}>
                              {fb.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Per-Output Options */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateSlot(slot.id, { audioMuted: !slot.audioMuted })}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                          slot.audioMuted
                            ? 'bg-neutral-950 border-neutral-800 text-neutral-300'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}
                        title="Keep TV audio muted when booth PA handles master sound to avoid echo"
                      >
                        {slot.audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        <span>{slot.audioMuted ? 'TV Audio Muted' : 'TV Audio Live'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSlot(slot.id, { showWebcamOverlay: !slot.showWebcamOverlay })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                          slot.showWebcamOverlay
                            ? 'bg-fuchsia-500/15 border-fuchsia-500/40 text-fuchsia-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-500'
                        }`}
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Stage Cam {slot.showWebcamOverlay ? 'On' : 'Off'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateSlot(slot.id, {
                            showAnnouncementTicker: !slot.showAnnouncementTicker,
                          })
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                          slot.showAnnouncementTicker
                            ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-500'
                        }`}
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>Ticker {slot.showAnnouncementTicker ? 'On' : 'Off'}</span>
                      </button>
                    </div>

                    {/* Slot Action Buttons */}
                    <div className="pt-2 border-t border-neutral-800/80 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!slot.enabled}
                        onClick={() => handleLaunchSlot(slot)}
                        className="flex-1 py-2 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isOpen ? 'Focus / Reload Output' : 'Launch Output Window'}</span>
                      </button>

                      {isOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            closeOutputWindow(slot.id);
                            setOpenWindowIds(getOpenOutputWindowIds());
                          }}
                          className="py-2 px-3 rounded-xl bg-neutral-950 hover:bg-rose-950/50 border border-neutral-800 hover:border-rose-500/40 text-xs font-semibold text-neutral-300 hover:text-rose-300 transition cursor-pointer"
                        >
                          Close
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyUrl(slot)}
                        className="py-2 px-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        title="Copy direct URL to open on a separate computer, smart TV browser, or tablet"
                      >
                        {copiedId === slot.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                        <span>{copiedId === slot.id ? 'Copied' : 'Copy URL'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="px-5 sm:px-6 py-4 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLaunchAll}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 hover:from-cyan-400 hover:to-fuchsia-400 text-neutral-950 text-xs font-black inline-flex items-center gap-2 shadow-lg transition cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Launch All Active Outputs ({enabledCount})</span>
            </button>
            {openWindowIds.length > 0 && (
              <button
                type="button"
                onClick={handleCloseAll}
                className="px-3.5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-300 transition cursor-pointer whitespace-nowrap"
              >
                Close All Pop-Outs ({openWindowIds.length})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
