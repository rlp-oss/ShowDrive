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
} from 'lucide-react';
import { loadNormalizationPrefs, LOUDNESS_TARGETS } from '../utils/volumeNormalizationEngine';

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
  const normPrefs = loadNormalizationPrefs();
  const targetCfg = LOUDNESS_TARGETS[normPrefs.targetPreset] || LOUDNESS_TARGETS.standard_14;

  useEffect(() => {
    if (!isOpen) return;
    setChecks(loadChecklistState());
  }, [isOpen]);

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
      title: 'Installed as Standalone App (Recommended)',
      detail: 'Keeps local music folders persistent, unlocks reliable USB MIDI, and caches offline assets.',
      icon: <Download className="w-4 h-4 text-cyan-400" />,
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
              <h2 className="text-sm font-bold text-white">Pre-Gig Booth Checklist &amp; Shortcuts</h2>
              <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
                {completedCount} of {totalCount} checks ready before doors open
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pre-Gig Checklist"
            className="w-8 h-8 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* 60-Second Checklist */}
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
