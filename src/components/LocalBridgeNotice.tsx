import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  X,
  BookOpen,
  Laptop,
  Cable,
  HardDrive,
  Terminal,
  Copy,
  Check,
  MonitorDown,
} from 'lucide-react';
import {
  subscribeToOpenLocalBridgeGuide,
  useLocalBridgeStatus,
} from '../utils/localBridgeStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface LocalBridgeStatusPillProps {
  /** 'header' keeps ultra-compact mobile styling for <400px viewports; 'toolbar' fits inside DAW Bridge header */
  variant?: 'header' | 'toolbar';
  className?: string;
}

export const LocalBridgeStatusPill: React.FC<LocalBridgeStatusPillProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isConnected, isChecking, openSetupGuide } = useLocalBridgeStatus();

  if (isConnected) {
    return (
      <button
        type="button"
        onClick={() => openSetupGuide('setup')}
        title="DAW Bridge Connected • Local Access Active — Click for connection details"
        className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/45 hover:bg-emerald-950/70 text-emerald-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          variant === 'header'
            ? 'h-8 px-2 sm:px-3 text-[11px] font-semibold max-w-[160px] sm:max-w-none'
            : 'h-7 px-2.5 text-[11px] font-semibold'
        } ${className}`}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 hidden sm:inline" />
        <span className="truncate">
          {variant === 'header' ? (
            <>
              <span className="hidden lg:inline">DAW Bridge Connected • Local Access Active</span>
              <span className="lg:hidden">Bridge Connected</span>
            </>
          ) : (
            <>
              <span className="hidden sm:inline">DAW Bridge Connected • Local Access Active</span>
              <span className="sm:hidden">Bridge Connected</span>
            </>
          )}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => openSetupGuide('download')}
      title="Web Mode • Local Bridge Required for DAW & Local Files — Click to open setup & download instructions"
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-950/40 hover:bg-amber-950/65 text-amber-200 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        variant === 'header'
          ? 'h-8 px-2 sm:px-3 text-[11px] font-semibold max-w-[155px] sm:max-w-[260px] xl:max-w-none'
          : 'h-7 px-2.5 text-[11px] font-semibold max-w-full'
      } ${className}`}
    >
      <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />
      {isChecking ? (
        <RefreshCw className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 hidden sm:inline" />
      )}
      <span className="truncate">
        {variant === 'header' ? (
          <>
            <span className="hidden xl:inline">Web Mode • Local Bridge Required for DAW &amp; Local Files</span>
            <span className="hidden sm:inline xl:hidden">Web Mode • Local Bridge Needed</span>
            <span className="sm:hidden">Web Mode</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline">Web Mode • Local Bridge Required for DAW &amp; Local Files</span>
            <span className="sm:hidden">Web Mode • Bridge Required</span>
          </>
        )}
      </span>
    </button>
  );
};

interface LocalBridgeCalloutBannerProps {
  context?: 'daw' | 'vault';
  compact?: boolean;
  className?: string;
}

export const LocalBridgeCalloutBanner: React.FC<LocalBridgeCalloutBannerProps> = ({
  context = 'daw',
  compact = false,
  className = '',
}) => {
  const { isConnected, dismissed, dismissNotice, openSetupGuide } = useLocalBridgeStatus();

  if (isConnected || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-amber-500/35 bg-neutral-950/90 text-neutral-100 shrink-0 ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3 sm:px-4 sm:py-3.5'
      } ${className}`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h4 className="text-xs sm:text-[13px] font-bold text-amber-100 leading-snug">
                Local Installation Required for External DAWs &amp; Local Media
              </h4>
              <span className="text-[11px] font-medium text-amber-300/90">
                · {context === 'daw' ? 'DAW Bridge Web Mode' : 'Local Media Vault Web Mode'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-300 leading-relaxed max-w-3xl">
              Browser-only mode supports standard web playback and queue previews. To route multi-track audio to external DAWs, use low-latency audio interfaces, or access local drive vaults, install and run the ShowDrive Local Bridge.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 md:pl-0">
          <button
            type="button"
            onClick={() => openSetupGuide('download')}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download Local Bridge</span>
          </button>
          <button
            type="button"
            onClick={() => openSetupGuide('setup')}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>View Setup Guide</span>
          </button>
          <button
            type="button"
            onClick={dismissNotice}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-transparent hover:bg-neutral-800/80 border border-neutral-800 text-neutral-400 hover:text-neutral-100 text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500"
            aria-label="Dismiss local installation notice"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Dismiss</span>
          </button>
        </div>
      </div>
    </div>
  );
};

function downloadBridgeLauncherScript(os: 'mac' | 'win') {
  const isMac = os === 'mac';
  const filename = isMac ? 'showdrive-local-bridge.command' : 'showdrive-local-bridge.bat';
  const content = isMac
    ? [
        '#!/bin/bash',
        'echo "=========================================="',
        'echo " ShowDrive Local Bridge Setup (macOS)"',
        'echo "=========================================="',
        'echo ""',
        'echo "1. Ensure Node.js 20+ is installed (https://nodejs.org)"',
        'echo "2. In your ShowDrive project folder, run: npm install && npm run dev"',
        'echo "3. Enable macOS Audio MIDI Setup -> IAC Driver Bus 1 for DAW MIDI sync"',
        'echo "4. Install BlackHole 2ch (https://existential.audio/blackhole) for loopback audio"',
        'echo ""',
        'if [ -f "./package.json" ]; then',
        '  echo "Detected ShowDrive workspace — starting local booth server on http://localhost:3000..."',
        '  npm run dev',
        'else',
        '  echo "Place this launcher inside your cloned ShowDrive directory and double-click to start."',
        '  read -p "Press Enter to close..."',
        'fi',
      ].join('\n')
    : [
        '@echo off',
        'echo ==========================================',
        'echo  ShowDrive Local Bridge Setup (Windows)',
        'echo ==========================================',
        'echo.',
        'echo 1. Ensure Node.js 20+ is installed (https://nodejs.org)',
        'echo 2. Install loopMIDI (virtual MIDI) and VB-Cable / VoiceMeeter (audio loopback)',
        'echo 3. Place this launcher in your ShowDrive folder and double-click to start',
        'echo.',
        'if exist "package.json" (',
        '  echo Starting local ShowDrive booth server on http://localhost:3000...',
        '  npm run dev',
        ') else (',
        '  echo Clone ShowDrive locally, then run: npm install && npm run dev',
        '  pause',
        ')',
      ].join('\r\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const LocalBridgeSetupModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeOs, setActiveOs] = useState<'mac' | 'win'>(() => {
    if (typeof navigator !== 'undefined' && /win/i.test(navigator.platform || navigator.userAgent)) {
      return 'win';
    }
    return 'mac';
  });
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [lastProbeMessage, setLastProbeMessage] = useState<string | null>(null);
  const { isConnected, isChecking, dismissed, bridgeVersion, recheck, restoreNotice } =
    useLocalBridgeStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    return subscribeToOpenLocalBridgeGuide(() => {
      setLastProbeMessage(null);
      setIsOpen(true);
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const localRunCommand = 'npm install && npm run dev';

  const handleCopyCommand = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(localRunCommand);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    }
  };

  const handleRecheck = async () => {
    setLastProbeMessage(null);
    const result = await recheck();
    if (result.state === 'connected') {
      setLastProbeMessage('ShowDrive Local Bridge detected and active.');
    } else {
      setLastProbeMessage(
        'No local bridge detected on 127.0.0.1:47290 yet. Start the local ShowDrive runner, then click Check Connection again.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={() => setIsOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="local-bridge-modal-title"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-neutral-950 border border-neutral-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="local-bridge-modal-title"
                className="text-base sm:text-lg font-bold text-white leading-tight"
              >
                ShowDrive Local Bridge &amp; Desktop Setup
              </h2>
              <span
                className={`text-xs font-semibold ${
                  isConnected ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                · {isConnected ? `Connected${bridgeVersion ? ` (${bridgeVersion})` : ''}` : 'Web Mode'}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Unlock low-latency ASIO/CoreAudio interfaces, External DAW MIDI &amp; loopback routing, and full local drive library access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer shrink-0"
            aria-label="Close setup guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5">
          {/* Live Status Row */}
          <div
            className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isConnected
                ? 'border-emerald-500/35 bg-emerald-950/25'
                : 'border-amber-500/35 bg-amber-950/20'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {isConnected ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className={`text-xs font-bold ${isConnected ? 'text-emerald-200' : 'text-amber-200'}`}>
                  {isConnected
                    ? 'DAW Bridge Connected • Local Access Active'
                    : 'Web Mode • Local Bridge Required for DAW & Local Files'}
                </div>
                <p className="text-[11px] text-neutral-300 mt-0.5">
                  {lastProbeMessage ||
                    (isConnected
                      ? 'Low-latency local audio routing, MIDI clock sync, and drive vaults are ready.'
                      : 'Currently running in browser-only preview mode. Install the desktop bridge to route external DAWs and local drives.')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRecheck()}
              disabled={isChecking}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-neutral-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Checking…' : 'Check Connection'}</span>
            </button>
          </div>

          {/* OS Selector + Download Actions */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-cyan-400" />
                <span>1. Choose Your Booth Operating System</span>
              </h3>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-neutral-900 border border-neutral-800">
                <button
                  type="button"
                  onClick={() => setActiveOs('mac')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    activeOs === 'mac'
                      ? 'bg-neutral-800 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  macOS
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOs('win')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    activeOs === 'win'
                      ? 'bg-neutral-800 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Windows
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadBridgeLauncherScript(activeOs)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>
                  Download {activeOs === 'mac' ? 'macOS (.command)' : 'Windows (.bat)'} Launcher
                </span>
              </button>

              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MonitorDown className="w-4 h-4 text-cyan-400" />
                  <span>Install Desktop App (Chrome/Edge)</span>
                </button>
              )}
            </div>
          </div>

          {/* Setup Steps */}
          <div className="space-y-2.5 pt-2 border-t border-neutral-800">
            <h3 className="text-xs font-bold text-neutral-200">
              2. Booth Audio, DAW &amp; Local Drive Checklist ({activeOs === 'mac' ? 'macOS' : 'Windows'})
            </h3>

            <div className="divide-y divide-neutral-800/80 rounded-xl border border-neutral-800 bg-neutral-900/40">
              <div className="p-3 flex items-start gap-3">
                <Cable className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-semibold text-white">External DAW Transport &amp; Audio Loopback</div>
                  <p className="text-neutral-400 leading-relaxed">
                    {activeOs === 'mac'
                      ? 'Enable IAC Driver Bus 1 in Audio MIDI Setup for MMC/MIDI Clock sync, and install BlackHole 2ch (or Rogue Amoeba Loopback) to route stereo mixes from Ableton, Logic Pro, Pro Tools, or REAPER.'
                      : 'Install loopMIDI for virtual MIDI transport sync and VB-Cable, VoiceMeeter, or ReaRoute ASIO to route low-latency stereo audio between your DAW and ShowDrive.'}
                  </p>
                </div>
              </div>

              <div className="p-3 flex items-start gap-3">
                <HardDrive className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs space-y-0.5">
                  <div className="font-semibold text-white">Local Drive Media Vaults (50,000+ Tracks)</div>
                  <p className="text-neutral-400 leading-relaxed">
                    Run ShowDrive in desktop Chrome/Edge or via the local host runner to mount external USB/SSD karaoke and DJ folders via the File System Access API with persistent offline caching.
                  </p>
                </div>
              </div>

              <div className="p-3 flex items-start gap-3">
                <Terminal className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 text-xs space-y-1.5">
                  <div className="font-semibold text-white">Local Booth Runner Command</div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 font-mono text-[11px] text-neutral-200">
                    <span className="truncate">{localRunCommand}</span>
                    <button
                      type="button"
                      onClick={handleCopyCommand}
                      className="px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedCmd ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {dismissed && !isConnected && (
              <button
                type="button"
                onClick={() => {
                  restoreNotice();
                  setIsOpen(false);
                }}
                className="text-xs text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
              >
                Re-show in-panel notice banners
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
