import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Keyboard,
  ShieldCheck,
  SlidersHorizontal,
  Tv2,
  Wifi,
  X,
  Download,
  Scale,
  Disc3,
  Monitor,
  HardDrive,
} from 'lucide-react';
import { loadNormalizationPrefs, LOUDNESS_TARGETS } from '../utils/audio/volumeNormalizationEngine';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PreGigChecklistModalProps {
  isOpen: boolean;
  onClose: () => void;
  isConnected: boolean;
  onOpenOfflineSettings: () => void;
  onOpenVideoSettings: () => void;
  onOpenLicensingGuide: () => void;
  onSwitchToDjMode: () => void;
}

const CHECKLIST_STORAGE_KEY = 'crowdpilot_pro_pregig_checklist_v1';
const LICENSING_ACK_STORAGE_KEY = 'crowdpilot_pro_licensing_ack_v1';

interface ChecklistState {
  installedPwa: boolean;
  midiChecked: boolean;
  offlinePrepped: boolean;
  stageOutputsAssigned: boolean;
  roomGainVerified: boolean;
  licensingAcknowledged: boolean;
}

function loadChecklistState(): ChecklistState {
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  let licensingAck = false;
  try {
    licensingAck = localStorage.getItem(LICENSING_ACK_STORAGE_KEY) === 'true';
  } catch {}

  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChecklistState>;
      return {
        installedPwa: Boolean(parsed.installedPwa || isStandalone),
        midiChecked: Boolean(parsed.midiChecked),
        offlinePrepped: Boolean(parsed.offlinePrepped),
        stageOutputsAssigned: Boolean(parsed.stageOutputsAssigned),
        roomGainVerified: Boolean(parsed.roomGainVerified),
        licensingAcknowledged: Boolean(parsed.licensingAcknowledged || licensingAck),
      };
    }
  } catch {}

  return {
    installedPwa: isStandalone,
    midiChecked: false,
    offlinePrepped: false,
    stageOutputsAssigned: false,
    roomGainVerified: false,
    licensingAcknowledged: licensingAck,
  };
}

export const PreGigChecklistModal: React.FC<PreGigChecklistModalProps> = ({
  isOpen,
  onClose,
  isConnected,
  onOpenOfflineSettings,
  onOpenVideoSettings,
  onOpenLicensingGuide,
  onSwitchToDjMode,
}) => {
  const [checks, setChecks] = useState<ChecklistState>(() => loadChecklistState());
  const [showInstallSteps, setShowInstallSteps] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const normPrefs = loadNormalizationPrefs();
  const targetCfg = LOUDNESS_TARGETS[normPrefs.targetPreset] || LOUDNESS_TARGETS.standard_14;

  useEffect(() => {
    if (!isOpen) return;
    const loaded = loadChecklistState();
    setChecks(isInstalled ? { ...loaded, installedPwa: true } : loaded);
  }, [isOpen, isInstalled]);

  if (!isOpen) return null;

  const toggleCheck = (key: keyof ChecklistState) => {
    setChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
        if (key === 'licensingAcknowledged') {
          localStorage.setItem(LICENSING_ACK_STORAGE_KEY, String(next.licensingAcknowledged));
        }
      } catch {}
      return next;
    });
  };

  const completedCount = Object.values(checks).filter(Boolean).length;
  const totalCount = Object.keys(checks).length;

  const checklistItems: Array<{
    key: keyof ChecklistState;
    title: string;
    detail: string;
    icon: React.ReactNode;
    actionLabel?: string;
    onAction?: () => void;
  }> = [
    {
      key: 'installedPwa',
      title: 'Installed ShowDrive as Desktop App (Recommended)',
      detail: 'Unlocks persistent local music folders, low-latency USB MIDI controllers, and distraction-free offline booth caching.',
      icon: <Download className="w-4 h-4 text-cyan-400" />,
      actionLabel: isInstalled ? 'Installed' : isInstallable ? 'Install App' : showInstallSteps ? 'Hide Steps' : 'Install Steps',
      onAction: () => {
        if (isInstalled) return;
        if (isInstallable) {
          void install();
        } else {
          setShowInstallSteps((v) => !v);
        }
      },
    },
    {
      key: 'offlinePrepped',
      title: 'Pre-Gig Offline Pack & Venue Wi-Fi Ready',
      detail: isConnected
        ? 'Run 1-click Pre-Gig Offline Prep and verify your Booth Kiosk PIN in case venue Wi-Fi drops.'
        : 'Currently running offline — local vault, games, and queued sync remain active.',
      icon: <Wifi className="w-4 h-4 text-emerald-400" />,
      actionLabel: 'Offline Prep',
      onAction: () => {
        onClose();
        onOpenOfflineSettings();
      },
    },
    {
      key: 'stageOutputsAssigned',
      title: 'Multi-Monitor Stage Outputs Assigned',
      detail: 'Assign Karaoke/Video to Monitor 1 and Games/Leaderboard to Monitor 2 in Video Settings.',
      icon: <Tv2 className="w-4 h-4 text-violet-400" />,
      actionLabel: 'Video Outputs',
      onAction: () => {
        onClose();
        onOpenVideoSettings();
      },
    },
    {
      key: 'roomGainVerified',
      title: `Universal Room Gain Verified (${normPrefs.enabled ? targetCfg.shortLabel : 'OFF'})`,
      detail: 'Levels Karaoke, DJ Deck A & B, VDJ video, Ambient Filler, and Stage TVs with -2 dB peak limiting.',
      icon: <SlidersHorizontal className="w-4 h-4 text-emerald-400" />,
    },
    {
      key: 'midiChecked',
      title: 'DJ Dual-Deck & USB MIDI Controller Tested',
      detail: 'Confirm crossfader, play/cue transport, and local folder mount before doors open.',
      icon: <Disc3 className="w-4 h-4 text-fuchsia-400" />,
      actionLabel: 'Open DJ Mode',
      onAction: () => {
        onClose();
        onSwitchToDjMode();
      },
    },
    {
      key: 'licensingAcknowledged',
      title: 'Commercial Venue Music Licensing Confirmed',
      detail:
        'I confirm this venue holds required public performance licences (e.g., Entandem / SOCAN / Re:Sound or ASCAP / BMI) for live karaoke and DJ playback.',
      icon: <Scale className="w-4 h-4 text-amber-400" />,
      actionLabel: 'Licensing Guide',
      onAction: () => {
        onClose();
        onOpenLicensingGuide();
      },
    },
  ];

  const shortcuts = [
    { keys: 'F', label: 'Emergency Smooth Fade → DJ Deck (when a karaoke song is active)' },
    { keys: 'T', label: 'Toggle Mic Talkover Ducking (-80% music dip)' },
    { keys: '?', label: 'Open / Close Pre-Gig Checklist & Booth Shortcuts' },
    { keys: 'Esc', label: 'Close active booth modal' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Host Booth Setup Checklist &amp; Shortcuts</h2>
              <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
                {completedCount} of {totalCount} checks ready before doors open
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Booth Setup Checklist"
            className="w-8 h-8 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Desktop Booth App Install Card (Moved from Landing Page into Post-Login Host Booth Setup) */}
          <div className="p-4 rounded-xl bg-neutral-950 border border-cyan-500/35 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-[220px]">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                  <Monitor className="w-4 h-4 shrink-0" />
                  <span>Desktop Booth Setup: Install ShowDrive as an App</span>
                </div>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Install ShowDrive directly to your booth laptop (Chrome or Edge) for persistent local drive mounts, plug-and-play USB MIDI decks, multi-channel USB audio interfaces, and zero browser tab throttling.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isInstalled ? (
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Installed App Active</span>
                  </span>
                ) : isInstallable ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void install()}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Install App</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowInstallSteps((v) => !v)}
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 text-[11px] font-semibold transition whitespace-nowrap cursor-pointer"
                    >
                      {showInstallSteps ? 'Hide Steps' : 'Manual Steps'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowInstallSteps((v) => !v)}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{showInstallSteps ? 'Hide Install Steps' : 'How to Install'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>Persistent 250k+ Local Media Vault</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Disc3 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                <span>USB MIDI &amp; Audio Interfaces</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Tv2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Multi-Screen Stage TV Output</span>
              </span>
            </div>

            {showInstallSteps && !isInstalled && (
              <div className="pt-3 border-t border-neutral-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-neutral-300">
                {isIOS ? (
                  <div className="md:col-span-2 p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-1">
                    <p className="font-bold text-white">Install on iPhone / iPad (Safari)</p>
                    <ol className="list-decimal list-inside space-y-0.5 text-neutral-400">
                      <li>Tap the <strong className="text-neutral-200">Share</strong> button in Safari.</li>
                      <li>Select <strong className="text-neutral-200">Add to Home Screen</strong>, then tap <strong className="text-neutral-200">Add</strong>.</li>
                    </ol>
                  </div>
                ) : (
                  <>
                    <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-1">
                      <p className="font-bold text-white">Google Chrome (Windows, macOS, Chromebook)</p>
                      <ol className="list-decimal list-inside space-y-0.5 text-neutral-400">
                        <li>Open <strong className="text-cyan-300">showdrive.ca</strong> directly in Chrome.</li>
                        <li>Click the <strong className="text-neutral-200">Install App</strong> icon in the address bar (or <strong className="text-neutral-200">⋮ Menu → Cast, save, and share → Install ShowDrive</strong>).</li>
                        <li>Click <strong className="text-neutral-200">Install</strong> for a dedicated booth window.</li>
                      </ol>
                    </div>
                    <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-1">
                      <p className="font-bold text-white">Microsoft Edge / macOS Safari</p>
                      <ol className="list-decimal list-inside space-y-0.5 text-neutral-400">
                        <li>In Edge, click <strong className="text-neutral-200">App available</strong> in the address bar (or <strong className="text-neutral-200">⋯ Menu → Apps → Install ShowDrive</strong>).</li>
                        <li>In macOS Safari, choose <strong className="text-neutral-200">File → Add to Dock…</strong>.</li>
                        <li>Pin ShowDrive to your Taskbar or Dock for 1-click gig startup.</li>
                      </ol>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* 60-Second Booth Checklist */}
          <div className="space-y-2">
            {checklistItems.map((item) => {
              const checked = checks[item.key];
              return (
                <div
                  key={item.key}
                  className={`p-3 rounded-xl border transition flex items-start justify-between gap-3 ${
                    checked
                      ? 'bg-emerald-950/25 border-emerald-500/35'
                      : 'bg-neutral-950 border-neutral-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCheck(item.key)}
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    {checked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-neutral-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        {item.icon}
                        <span>{item.title}</span>
                      </div>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">{item.detail}</p>
                    </div>
                  </button>
                  {item.actionLabel && item.onAction && (
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {item.actionLabel}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Live Booth Keyboard Shortcuts */}
          <div className="pt-4 border-t border-neutral-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Keyboard className="w-4 h-4 text-cyan-400" />
              <span>Live Booth Keyboard Shortcuts</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {shortcuts.map((sc) => (
                <div
                  key={sc.keys}
                  className="px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center gap-2.5"
                >
                  <kbd className="px-2 py-0.5 rounded bg-neutral-800 border border-neutral-700 text-cyan-300 font-mono text-[11px] font-bold shrink-0">
                    {sc.keys}
                  </kbd>
                  <span className="text-[11px] text-neutral-300 leading-snug">{sc.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
