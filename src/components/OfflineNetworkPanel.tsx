import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { RoomState } from '../types';
import {
  OfflineNetworkConfig,
  PersistentOutboxEntry,
  PreGigReadinessReport,
  VenueNetworkMode,
  buildWifiQrPayload,
  clearAllOutboxEntries,
  loadOfflineNetworkConfig,
  resolveLocalGuestJoinUrl,
  runPreGigOfflinePrep,
  saveOfflineNetworkConfig,
  subscribeToOfflineNetworkConfig,
  subscribeToOutbox,
} from '../utils/storage/offlineResilienceDb';
import { socketClient, TransportStatusSnapshot } from '../services/socket';
import { openAppWindow } from '../utils/core/windowRouter';
import {
  Wifi,
  WifiOff,
  Radio,
  Router,
  Tablet,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Send,
  ShieldCheck,
  Monitor,
  FlaskConical,
} from 'lucide-react';

interface OfflineNetworkPanelProps {
  roomState: RoomState;
  onLaunchKioskHere: () => void;
}

interface LanInfoResponse {
  ok: boolean;
  port: number;
  hostname: string;
  lanAddresses: Array<{ interfaceName: string; address: string; isPrivateLan: boolean }>;
  recommendedLanUrl: string;
  isCloudHosted: boolean;
}

export const OfflineNetworkPanel: React.FC<OfflineNetworkPanelProps> = ({
  roomState,
  onLaunchKioskHere,
}) => {
  const [config, setConfig] = useState<OfflineNetworkConfig>(() => loadOfflineNetworkConfig());
  const [transport, setTransport] = useState<TransportStatusSnapshot>(() =>
    socketClient.getTransportStatus()
  );
  const [outbox, setOutbox] = useState<PersistentOutboxEntry[]>([]);
  const [prepReport, setPrepReport] = useState<PreGigReadinessReport | null>(null);
  const [isPrepping, setIsPrepping] = useState(false);
  const [isSyncingOutbox, setIsSyncingOutbox] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [lanInfo, setLanInfo] = useState<LanInfoResponse | null>(null);
  const [isDetectingLan, setIsDetectingLan] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const unsubCfg = subscribeToOfflineNetworkConfig(setConfig);
    const unsubTransport = socketClient.onTransportStatus(setTransport);
    const unsubOutbox = subscribeToOutbox(setOutbox);
    return () => {
      unsubCfg();
      unsubTransport();
      unsubOutbox();
    };
  }, []);

  const detectLanInfo = useCallback(async () => {
    setIsDetectingLan(true);
    try {
      const res = await fetch('/api/network/lan-info', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as LanInfoResponse;
        setLanInfo(data);
        if (!loadOfflineNetworkConfig().lanServerUrl && data.recommendedLanUrl) {
          saveOfflineNetworkConfig({ lanServerUrl: data.recommendedLanUrl });
        }
      }
    } catch {
      // Offline or unreachable — keep manual LAN override input editable
    } finally {
      setIsDetectingLan(false);
    }
  }, []);

  useEffect(() => {
    void detectLanInfo();
  }, [detectLanInfo]);

  const handleRunPreGigPrep = async () => {
    setIsPrepping(true);
    setSyncMessage(null);
    try {
      const report = await runPreGigOfflinePrep(roomState);
      setPrepReport(report);
    } finally {
      setIsPrepping(false);
    }
  };

  const handleSetNetworkMode = (mode: VenueNetworkMode) => {
    saveOfflineNetworkConfig({ networkMode: mode });
  };

  const handleToggleSimulateOffline = () => {
    saveOfflineNetworkConfig({ simulateOffline: !config.simulateOffline });
  };

  const handleSyncNow = async () => {
    setIsSyncingOutbox(true);
    setSyncMessage(null);
    try {
      const res = await socketClient.flushOutboxNow();
      if (res.synced > 0) {
        setSyncMessage(`Synced ${res.synced} queued action${res.synced === 1 ? '' : 's'} cleanly.`);
      } else if (res.remaining > 0) {
        setSyncMessage('Still waiting for venue server signal — items remain safely stored.');
      } else {
        setSyncMessage('All venue data is up to date.');
      }
    } finally {
      setIsSyncingOutbox(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {}
  };

  const wifiQrValue = buildWifiQrPayload(
    config.routerSsid,
    config.routerPassword,
    config.routerSecurity
  );
  const localGuestUrl = resolveLocalGuestJoinUrl(config);
  const kioskUrl =
    typeof window !== 'undefined'
      ? `${(config.networkMode === 'local_lan' && config.lanServerUrl.trim() ? config.lanServerUrl.trim().replace(/\/+$/, '') : window.location.origin)}/?view=kiosk`
      : '/?view=kiosk';

  const transportLabel =
    transport.mode === 'websocket'
      ? 'Connected (WebSocket Live)'
      : transport.mode === 'http_fallback'
        ? 'Connected (HTTP Fallback Sync)'
        : transport.mode === 'local_lan'
          ? 'Connected (Local LAN Router)'
          : transport.mode === 'reconnecting'
            ? `Reconnecting (Attempt #${Math.max(1, transport.reconnectAttempts)})`
            : transport.simulateOffline
              ? 'Offline Dry-Run Active'
              : 'Offline Standalone Mode';

  const transportToneClass =
    transport.isConnected
      ? 'text-emerald-400'
      : transport.mode === 'reconnecting'
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-800">
        <div>
          <h3 className="text-lg font-semibold text-white">Offline &amp; Venue Network</h3>
          <p className="text-xs text-neutral-400 mt-1">
            Keep karaoke, DJ decks, multi-monitor stage displays, crowd games, and guest requests running through dead Wi-Fi and weak cell reception.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSimulateOffline}
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
              config.simulateOffline
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{config.simulateOffline ? 'End Offline Dry-Run' : 'Test Offline Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleRunPreGigPrep}
            disabled={isPrepping}
            className="px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isPrepping ? 'Preparing...' : "Prepare for Tonight's Gig"}</span>
          </button>
        </div>
      </div>

      {/* Section 1: Live Transport Mode & Operating Tier */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-medium text-neutral-400">Active Venue Connection</div>
            <div className={`text-sm font-semibold flex items-center gap-2 ${transportToneClass}`}>
              {transport.isConnected ? (
                <Wifi className="w-4 h-4" />
              ) : (
                <WifiOff className="w-4 h-4" />
              )}
              <span>{transportLabel}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400 font-mono tabular-nums">
            <span>Target: {transport.targetServerUrl}</span>
            <span aria-hidden="true">·</span>
            <span>Outbox: {outbox.length} queued</span>
            {config.lastPreGigPrepAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Last prepped: {new Date(config.lastPreGigPrepAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </>
            )}
          </div>
        </div>

        {/* 3-Way Network Mode Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 p-1 rounded-xl bg-neutral-950 border border-neutral-800">
          {(
            [
              {
                id: 'cloud_resilient' as VenueNetworkMode,
                label: 'Cloud Resilient (Auto HTTP Fallback)',
                sub: 'Best for spotty Wi-Fi & weak cell bars',
              },
              {
                id: 'local_lan' as VenueNetworkMode,
                label: 'Local LAN Booth (Travel Router)',
                sub: 'Zero internet — private venue Wi-Fi bubble',
              },
              {
                id: 'offline_standalone' as VenueNetworkMode,
                label: 'Standalone Offline + Booth Kiosk',
                sub: 'Zero network — local vault & HDMI displays',
              },
            ] as const
          ).map((option) => {
            const active = config.networkMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSetNetworkMode(option.id)}
                className={`px-3.5 py-2.5 rounded-lg text-left transition cursor-pointer ${
                  active
                    ? 'bg-neutral-800 text-white'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <div className="text-xs font-semibold">{option.label}</div>
                <div className="text-[11px] text-neutral-400 mt-0.5">{option.sub}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: 1-Click Pre-Gig Offline Prep Checklist */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-white">Pre-Gig Offline Readiness Check</h4>
            <p className="text-xs text-neutral-400 mt-0.5">
              Run once before doors open to lock app-shell caching, persistent browser storage, offline trivia/game packs, and the Kiosk songbook.
            </p>
          </div>
          {prepReport && (
            <span className="text-xs font-mono tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
              Verified {new Date(prepReport.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        {prepReport ? (
          <div className="divide-y divide-neutral-800">
            {prepReport.steps.map((step) => (
              <div
                key={step.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {step.status === 'ready' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{step.title}</div>
                    <div className="text-xs text-neutral-400 mt-0.5">{step.detail}</div>
                  </div>
                </div>
                <div className="text-xs font-mono tabular-nums text-neutral-300 whitespace-nowrap shrink-0 pl-7 sm:pl-0">
                  {step.metric}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-neutral-400">
              Click <span className="text-white font-semibold">Prepare for Tonight&apos;s Gig</span> above to cache the full app shell, lock storage against OS eviction, and verify your offline songbook &amp; game packs.
            </div>
            <button
              type="button"
              onClick={handleRunPreGigPrep}
              disabled={isPrepping}
              className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Run Check Now
            </button>
          </div>
        )}
      </section>

      {/* Section 3: Travel Router & Local LAN Booth Mode (2-Step Stage Wi-Fi QR) */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-800">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Router className="w-4 h-4 text-cyan-400" />
              <span>Travel Router &amp; Local LAN Booth Mode</span>
            </h4>
            <p className="text-xs text-neutral-400 mt-0.5">
              For basement bars with dead cell signal: plug a pocket Wi-Fi travel router into your booth laptop (no internet needed) and project the 2-step QR code so guests join at LAN speed.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              saveOfflineNetworkConfig({ showStageWifiQr: !config.showStageWifiQr })
            }
            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
              config.showStageWifiQr
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                : 'bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-neutral-700'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>
              {config.showStageWifiQr
                ? 'Hide 2-Step QR on Stage'
                : 'Project 2-Step Wi-Fi QR on Stage'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Config Inputs */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">
                  Travel Router Wi-Fi Name (SSID)
                </label>
                <input
                  type="text"
                  value={config.routerSsid}
                  onChange={(e) => saveOfflineNetworkConfig({ routerSsid: e.target.value })}
                  placeholder="ShowDrive-Venue-WiFi"
                  className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-neutral-400 mb-1">
                  Wi-Fi Password ({config.routerSecurity === 'nopass' ? 'Open Network' : 'WPA/WPA2'})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={config.routerPassword}
                    disabled={config.routerSecurity === 'nopass'}
                    onChange={(e) => saveOfflineNetworkConfig({ routerPassword: e.target.value })}
                    placeholder={config.routerSecurity === 'nopass' ? 'No password' : 'e.g. sing2026'}
                    className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white disabled:opacity-50 focus:border-cyan-500 focus:outline-none"
                  />
                  <select
                    value={config.routerSecurity}
                    onChange={(e) =>
                      saveOfflineNetworkConfig({
                        routerSecurity: e.target.value === 'nopass' ? 'nopass' : 'WPA',
                      })
                    }
                    className="px-2.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-200 focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="WPA">WPA</option>
                    <option value="nopass">Open</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-neutral-400">Local Booth Server URL (LAN IP)</label>
                <button
                  type="button"
                  onClick={detectLanInfo}
                  disabled={isDetectingLan}
                  className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isDetectingLan ? 'animate-spin' : ''}`} />
                  <span>Detect Local IP</span>
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={config.lanServerUrl}
                  onChange={(e) => saveOfflineNetworkConfig({ lanServerUrl: e.target.value })}
                  placeholder="http://192.168.8.100:3000"
                  className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => copyText('lan_url', localGuestUrl)}
                  className="px-3 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === 'lan_url' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'lan_url' ? 'Copied' : 'Copy Join URL'}</span>
                </button>
              </div>
              {lanInfo && lanInfo.lanAddresses.length > 0 && (
                <div className="mt-1.5 text-[11px] text-neutral-400 font-mono tabular-nums">
                  Detected interfaces:{' '}
                  {lanInfo.lanAddresses.slice(0, 3).map((a) => `${a.interfaceName} (${a.address})`).join(' · ')}
                  {lanInfo.isCloudHosted && ' — when running locally on your booth laptop, enter its 192.168.x.x IP here.'}
                </div>
              )}
            </div>

            <div className="pt-2 text-xs text-neutral-400 space-y-1">
              <div className="font-semibold text-neutral-200">Zero-Cell-Service Travel Router Checklist:</div>
              <div>1. Connect your host laptop to a portable router (e.g. GL.iNet / TP-Link) over Ethernet or Wi-Fi—no venue WAN cable needed.</div>
              <div>2. Start the local ShowDrive booth server (<span className="font-mono text-neutral-300">npm start</span>) and set Network Mode to <span className="text-neutral-200">Local LAN Booth</span>.</div>
              <div>3. Toggle <span className="text-neutral-200">Project 2-Step Wi-Fi QR on Stage</span> so guests join the router and open ShowDrive with zero mobile data.</div>
            </div>
          </div>

          {/* 2-Step Live QR Preview */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col items-center text-center space-y-2.5">
              <div className="text-[11px] font-semibold text-cyan-300">Step 1 · Join Booth Wi-Fi</div>
              <div className="p-2.5 rounded-lg bg-white">
                <QRCodeSVG value={wifiQrValue} size={112} level="M" />
              </div>
              <div className="text-[11px] text-neutral-300 font-medium truncate w-full">
                {config.routerSsid || 'ShowDrive-Venue-WiFi'}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col items-center text-center space-y-2.5">
              <div className="text-[11px] font-semibold text-fuchsia-300">Step 2 · Open Guest App</div>
              <div className="p-2.5 rounded-lg bg-white">
                <QRCodeSVG value={localGuestUrl} size={112} level="M" />
              </div>
              <div className="text-[11px] text-neutral-400 font-mono truncate w-full">
                Room #{roomState.roomCode}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Walk-Up Booth Kiosk Station */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-800">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Tablet className="w-4 h-4 text-fuchsia-400" />
              <span>Walk-Up Booth Kiosk Station</span>
            </h4>
            <p className="text-xs text-neutral-400 mt-0.5">
              Zero-hardware fallback: run a PIN-locked touchscreen songbook right at the DJ booth or on a tethered tablet. Works 100% offline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onLaunchKioskHere}
              className="px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Kiosk Here
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  const popup = openAppWindow('/?view=kiosk', 'ShowDriveBoothKiosk', 'width=1180,height=780');
                  if (!popup) {
                    onLaunchKioskHere();
                  }
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Popout Window</span>
            </button>
            <button
              type="button"
              onClick={() => copyText('kiosk_url', kioskUrl)}
              className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'kiosk_url' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'kiosk_url' ? 'Copied' : 'Copy Tablet URL'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">
              Host Unlock PIN (4–6 digits to exit Kiosk Mode)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={config.kioskPin}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                if (digits.length >= 4) {
                  saveOfflineNetworkConfig({ kioskPin: digits });
                } else {
                  setConfig((prev) => ({ ...prev, kioskPin: digits }));
                }
              }}
              onBlur={() => {
                if (!/^\d{4,6}$/.test(config.kioskPin)) {
                  saveOfflineNetworkConfig({ kioskPin: '1234' });
                }
              }}
              className="w-full max-w-[180px] px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 font-mono tabular-nums text-sm text-white focus:border-fuchsia-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-neutral-400 mb-1">
              Auto-Reset Confirmation Timer
            </label>
            <select
              value={config.kioskAutoResetSec}
              onChange={(e) =>
                saveOfflineNetworkConfig({ kioskAutoResetSec: Number(e.target.value) || 10 })
              }
              className="w-full max-w-[220px] px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:border-fuchsia-500 focus:outline-none"
            >
              <option value={5}>5 seconds (Fast rush)</option>
              <option value={10}>10 seconds (Recommended)</option>
              <option value={15}>15 seconds</option>
              <option value={20}>20 seconds</option>
            </select>
          </div>
        </div>
      </section>

      {/* Section 5: Persistent Sync Outbox */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-amber-400" />
              <span>Persistent Offline Sync Outbox</span>
              <span className="text-xs font-mono tabular-nums text-neutral-400">
                ({outbox.length} pending)
              </span>
            </h4>
            <p className="text-xs text-neutral-400 mt-0.5">
              Actions submitted while Wi-Fi is down are safely stored in IndexedDB with idempotency keys and sync automatically once signal returns—never creating duplicates.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={isSyncingOutbox || outbox.length === 0 || config.simulateOffline}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSyncingOutbox ? 'Syncing...' : 'Sync Now'}</span>
            </button>
            {outbox.length > 0 && (
              <button
                type="button"
                onClick={() => void clearAllOutboxEntries()}
                className="px-3 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-400 hover:text-rose-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {syncMessage && (
          <div className="px-5 py-2.5 bg-neutral-950 border-b border-neutral-800 text-xs text-cyan-300">
            {syncMessage}
          </div>
        )}

        {outbox.length > 0 ? (
          <div className="divide-y divide-neutral-800 max-h-60 overflow-y-auto">
            {outbox.map((entry) => (
              <div
                key={entry.clientMutationId}
                className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{entry.label}</div>
                  <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
                    {entry.sourceRole} · {new Date(entry.createdAt).toLocaleTimeString()}
                    {entry.lastError ? ` · ${entry.lastError}` : ''}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-medium shrink-0 ${
                    entry.status === 'failed' ? 'text-amber-400' : 'text-neutral-300'
                  }`}
                >
                  {entry.status === 'failed' ? `Retrying (${entry.retryCount})` : 'Queued'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-5 text-xs text-neutral-400">
            Outbox is empty — all song requests, game answers, and host updates are fully synced.
          </div>
        )}
      </section>
    </div>
  );
};
