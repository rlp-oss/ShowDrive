/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Video,
  VideoOff,
  Radio,
  Sliders,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  FlipHorizontal,
  Download,
  Eye,
  Tv,
  Users,
  Layers,
  Zap,
  Globe,
  Settings,
  ShieldCheck,
  Cpu,
  Monitor,
  ExternalLink,
} from 'lucide-react';
import {
  HostWebcamConfig,
  WebcamSourceType,
  WebcamDisplayMode,
  WebcamPipPosition,
  WebcamPipSize,
  WebcamStageFilter,
} from '../types';
import {
  webcamEngine,
  ConnectedVideoDevice,
  DEFAULT_HOST_WEBCAM_CONFIG,
  WEBCAM_STAGE_FILTERS,
  POPULAR_STREAM_PRESETS,
  getCameraErrorDetails,
} from '../utils/integrations/webcamEngine';
import { soundEngine } from '../utils/audio/audio';

interface HostWebcamMonitorProps {
  webcamConfig?: HostWebcamConfig;
  onUpdateConfig: (config: Partial<HostWebcamConfig>) => void;
  isHost?: boolean;
}

export const HostWebcamMonitor: React.FC<HostWebcamMonitorProps> = ({
  webcamConfig = DEFAULT_HOST_WEBCAM_CONFIG,
  onUpdateConfig,
  isHost = true,
}) => {
  const [activeTab, setActiveTab] = useState<WebcamSourceType>(webcamConfig.sourceType || 'usb_webcam');
  const [connectedDevices, setConnectedDevices] = useState<ConnectedVideoDevice[]>([]);
  const [isObsDetected, setIsObsDetected] = useState<boolean>(false);
  const [obsDevice, setObsDevice] = useState<ConnectedVideoDevice | undefined>();
  const [isRefreshingDevices, setIsRefreshingDevices] = useState<boolean>(false);
  const [streamUrlInput, setStreamUrlInput] = useState<string>(webcamConfig.streamUrl || '');
  const [isSnapshotFlash, setIsSnapshotFlash] = useState<boolean>(false);
  const [snapshotPreview, setSnapshotPreview] = useState<string | null>(webcamConfig.lastSnapshotUrl || null);
  const [streamError, setStreamError] = useState<{ title: string; message: string } | null>(null);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement>(null);

  // Scan video input devices on mount (passive) & when explicitly requested by the host
  const refreshDevices = async (requestPermission = false) => {
    setIsRefreshingDevices(true);
    try {
      const { devices, isObsDetected: obsFound, obsDevice: obsDev } =
        await webcamEngine.getConnectedVideoDevices(requestPermission);
      setConnectedDevices(devices);
      setIsObsDetected(obsFound);
      setObsDevice(obsDev);

      if (obsFound && !webcamConfig.isObsDetected) {
        onUpdateConfig({ isObsDetected: true });
      }

      // If no device currently selected, default to first device or OBS
      if (!webcamConfig.deviceId && devices.length > 0) {
        const target = obsDev || devices[0];
        onUpdateConfig({
          deviceId: target.deviceId,
          deviceName: target.label,
        });
      }
    } catch (err) {
      console.warn('Failed to refresh video devices', err);
    } finally {
      setIsRefreshingDevices(false);
    }
  };

  useEffect(() => {
    refreshDevices(false);
  }, []);

  // Sync active camera stream when config changes or retry is triggered
  useEffect(() => {
    let isCancelled = false;

    const setupStream = async () => {
      setStreamError(null);
      if (!webcamConfig.enabled) {
        webcamEngine.stopCameraStream();
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        return;
      }

      if (webcamConfig.sourceType === 'url_stream') {
        // Direct URL stream handled via video src or iframe
        webcamEngine.stopCameraStream();
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
        return;
      }

      try {
        const stream = await webcamEngine.startCameraStream({
          deviceId: webcamConfig.deviceId,
          resolution: webcamConfig.resolution,
          frameRate: webcamConfig.frameRate,
          audioMuted: webcamConfig.audioMuted,
        });

        if (!isCancelled) {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch((err) => {
              console.warn('Video play interrupted or muted required', err);
            });
          }
          // Refresh device labels now that camera permission has been granted
          refreshDevices(false);
        }
      } catch (err) {
        if (!isCancelled) {
          const details = getCameraErrorDetails(err);
          console.warn(`Stage camera unavailable (${details.kind}):`, err);
          setStreamError({ title: details.title, message: details.message });
        }
      }
    };

    setupStream();

    return () => {
      isCancelled = true;
    };
  }, [
    webcamConfig.enabled,
    webcamConfig.sourceType,
    webcamConfig.deviceId,
    webcamConfig.resolution,
    webcamConfig.frameRate,
    webcamConfig.audioMuted,
    retryNonce,
  ]);

  const handleRetryCamera = () => {
    setStreamError(null);
    setRetryNonce((n) => n + 1);
  };

  const handleSwitchToUrlStream = () => {
    setStreamError(null);
    setActiveTab('url_stream');
    onUpdateConfig({ sourceType: 'url_stream' });
  };

  // Handle Snapshot
  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    soundEngine.play('ding');
    setIsSnapshotFlash(true);
    setTimeout(() => setIsSnapshotFlash(false), 250);

    const snapshotDataUrl = webcamEngine.captureSnapshot(
      videoRef.current,
      webcamConfig.activeFilter,
      webcamConfig.isMirrored
    );

    if (snapshotDataUrl) {
      setSnapshotPreview(snapshotDataUrl);
      onUpdateConfig({ lastSnapshotUrl: snapshotDataUrl });
    }
  };

  const handleDownloadSnapshot = () => {
    if (!snapshotPreview) return;
    const a = document.createElement('a');
    a.href = snapshotPreview;
    a.download = `crowdpilot-stage-snapshot-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Switch to OBS Virtual Camera
  const handleSelectObsCamera = () => {
    if (obsDevice) {
      onUpdateConfig({
        enabled: true,
        sourceType: 'obs_virtual_cam',
        deviceId: obsDevice.deviceId,
        deviceName: obsDevice.label,
      });
      setActiveTab('obs_virtual_cam');
    }
  };

  // Switch to USB Camera device
  const handleSelectUsbDevice = (dev: ConnectedVideoDevice) => {
    onUpdateConfig({
      enabled: true,
      sourceType: dev.isObsVirtualCam ? 'obs_virtual_cam' : 'usb_webcam',
      deviceId: dev.deviceId,
      deviceName: dev.label,
    });
  };

  // Apply URL Stream
  const handleApplyUrlStream = (url: string) => {
    setStreamUrlInput(url);
    onUpdateConfig({
      enabled: true,
      sourceType: 'url_stream',
      streamUrl: url,
    });
  };

  const activeFilterCss = WEBCAM_STAGE_FILTERS[webcamConfig.activeFilter]?.css || 'none';

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-6">
      {/* HEADER BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-xl transition-all duration-300 ${
              webcamConfig.enabled
                ? 'bg-gradient-to-tr from-rose-600 via-pink-600 to-amber-500 shadow-rose-600/30 animate-pulse'
                : 'bg-neutral-800 text-neutral-400'
            }`}
          >
            <Camera className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-black text-white font-display tracking-wide uppercase">
                Host Webcam &amp; Stage Cam
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  webcamConfig.enabled
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                    : 'bg-neutral-800 text-neutral-500 border-neutral-700'
                }`}
              >
                {webcamConfig.enabled ? '🔴 LIVE ON AIR' : 'OFFLINE'}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              USB webcams • OBS Virtual Camera • IP Cam / HLS URL streams • Big screen PiP &amp; guest consoles
            </p>
          </div>
        </div>

        {/* Master ON/OFF Switch & Quick Snap */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleCaptureSnapshot}
            disabled={!webcamConfig.enabled}
            className="py-2 px-3.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700 text-xs font-bold flex items-center gap-2 transition cursor-pointer disabled:opacity-40"
            title="Take instant stage photo snapshot with active filter"
          >
            <Camera className="w-4 h-4 text-amber-400" />
            <span>Photo Snap</span>
          </button>

          <button
            onClick={() => onUpdateConfig({ enabled: !webcamConfig.enabled })}
            className={`py-2 px-5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-lg ${
              webcamConfig.enabled
                ? 'bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-rose-600/30 hover:from-rose-500 hover:to-amber-400'
                : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700'
            }`}
          >
            {webcamConfig.enabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span>{webcamConfig.enabled ? 'Disable Camera' : 'Go Live / Enable'}</span>
          </button>
        </div>
      </div>

      {/* MAIN MONITOR GRID: PREVIEW (LEFT) & SOURCE CONTROLLER (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: LIVE VIDEO CONFIDENCE MONITOR (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-video bg-neutral-950 rounded-2xl border border-neutral-800 overflow-hidden shadow-2xl flex items-center justify-center group">
            {/* Shutter Flash Animation */}
            {isSnapshotFlash && (
              <div className="absolute inset-0 bg-white z-40 animate-ping opacity-90 pointer-events-none" />
            )}

            {webcamConfig.enabled ? (
              webcamConfig.sourceType === 'url_stream' && webcamConfig.streamUrl ? (
                // URL Stream Player (supports HLS / direct stream / iframe embed)
                webcamConfig.streamUrl.includes('youtube.com') || webcamConfig.streamUrl.includes('twitch.tv') ? (
                  <iframe
                    src={webcamConfig.streamUrl}
                    className="w-full h-full border-0"
                    allow="autoplay; encrypted-media"
                    title="URL Live Stream"
                  />
                ) : (
                  <video
                    src={webcamConfig.streamUrl}
                    autoPlay
                    playsInline
                    muted={webcamConfig.audioMuted}
                    controls
                    className="w-full h-full object-cover"
                    style={{
                      filter: activeFilterCss,
                      transform: webcamConfig.isMirrored ? 'scaleX(-1)' : 'none',
                    }}
                  />
                )
              ) : (
                // Local USB / OBS MediaStream Video
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted={webcamConfig.audioMuted}
                  className="w-full h-full object-cover transition-all duration-300"
                  style={{
                    filter: activeFilterCss,
                    transform: webcamConfig.isMirrored ? 'scaleX(-1)' : 'none',
                  }}
                />
              )
            ) : (
              // Offline State
              <div className="text-center p-6 space-y-3">
                <div className="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-600">
                  <VideoOff className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-neutral-400">Stage Camera Feed Offline</h3>
                  <p className="text-xs text-neutral-600 max-w-xs mt-1">
                    Click &ldquo;Go Live / Enable&rdquo; above to start broadcast from your USB webcam, OBS Virtual Camera, or URL stream.
                  </p>
                </div>
              </div>
            )}

            {/* Live Badges Overlay */}
            {webcamConfig.enabled && (
              <>
                <div className="absolute top-3 left-3 flex items-center gap-2 z-20">
                  <span className="px-2.5 py-1 rounded-full bg-rose-600/90 text-white font-mono text-[10px] font-black tracking-wider flex items-center gap-1.5 shadow-lg backdrop-blur-md">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    <span>REC • LIVE</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-neutral-900/80 text-cyan-300 font-mono text-[10px] font-bold border border-neutral-700/80 backdrop-blur-md">
                    {webcamConfig.sourceType === 'obs_virtual_cam'
                      ? 'OBS Virtual Camera'
                      : webcamConfig.sourceType === 'url_stream'
                      ? 'URL Stream'
                      : webcamConfig.deviceName || 'USB Webcam'}
                  </span>
                </div>

                <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
                  <span className="px-2 py-0.5 rounded-lg bg-neutral-950/80 text-neutral-400 font-mono text-[10px] border border-neutral-800">
                    {webcamConfig.resolution} @ {webcamConfig.frameRate}fps
                  </span>
                  {webcamConfig.isMirrored && (
                    <span className="px-2 py-0.5 rounded-lg bg-neutral-950/80 text-fuchsia-400 font-mono text-[10px] border border-neutral-800" title="Mirror enabled">
                      FLIPPED
                    </span>
                  )}
                </div>

                {/* Bottom Overlay Info */}
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between z-20 pointer-events-none">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-neutral-950/80 text-amber-300 text-[10px] font-bold border border-neutral-800 flex items-center gap-1 backdrop-blur-md">
                      <Sparkles className="w-3 h-3 text-amber-400" />
                      <span>{WEBCAM_STAGE_FILTERS[webcamConfig.activeFilter].name}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {webcamConfig.broadcastToAudience && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold uppercase">
                        Audience Big Screen ({webcamConfig.displayMode.replace(/_/g, ' ')})
                      </span>
                    )}
                    {webcamConfig.broadcastToGuests && (
                      <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[9px] font-bold uppercase">
                        Guest Mobile
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}

            {streamError && (
              <div className="absolute inset-0 bg-neutral-950/92 flex items-center justify-center p-4 z-30 backdrop-blur-sm">
                <div className="bg-neutral-900 border border-amber-500/40 rounded-2xl p-5 text-center max-w-md space-y-3 shadow-2xl">
                  <AlertCircle className="w-7 h-7 text-amber-400 mx-auto" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-black text-white tracking-wide">{streamError.title}</h4>
                    <p className="text-xs text-neutral-300 leading-relaxed">{streamError.message}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      onClick={handleRetryCamera}
                      className="py-1.5 px-3.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 rounded-xl text-xs font-black transition cursor-pointer"
                    >
                      Retry Camera Access
                    </button>
                    <button
                      onClick={handleSwitchToUrlStream}
                      className="py-1.5 px-3.5 bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Use URL Stream
                    </button>
                    <button
                      onClick={() => {
                        setStreamError(null);
                        onUpdateConfig({ enabled: false });
                      }}
                      className="py-1.5 px-3 bg-neutral-950 hover:bg-neutral-800 text-neutral-400 border border-neutral-800 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Turn Off
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Quick Monitor Action Bar Underneath Video */}
          <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              {/* Flip / Mirror Button */}
              <button
                onClick={() => onUpdateConfig({ isMirrored: !webcamConfig.isMirrored })}
                className={`py-1.5 px-3 rounded-xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  webcamConfig.isMirrored
                    ? 'bg-fuchsia-500/20 border-fuchsia-500/40 text-fuchsia-300'
                    : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-400'
                }`}
                title="Horizontally flip camera image (Mirror Mode)"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                <span>{webcamConfig.isMirrored ? 'Mirrored (Selfie)' : 'Standard'}</span>
              </button>

              {/* Audio Mic Button */}
              <button
                onClick={() => onUpdateConfig({ audioMuted: !webcamConfig.audioMuted })}
                className={`py-1.5 px-3 rounded-xl border font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  !webcamConfig.audioMuted
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-400'
                }`}
                title="Mute / unmute camera microphone"
              >
                {!webcamConfig.audioMuted ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-neutral-500" />}
                <span>{!webcamConfig.audioMuted ? 'Mic: Live' : 'Mic: Muted'}</span>
              </button>
            </div>

            {/* Snapshot Preview Pill */}
            {snapshotPreview && (
              <div className="flex items-center gap-2 bg-neutral-900 border border-neutral-800 py-1 px-2.5 rounded-xl">
                <img
                  src={snapshotPreview}
                  alt="Snapshot"
                  className="w-6 h-6 rounded object-cover border border-amber-500/40"
                />
                <span className="text-[11px] text-neutral-300 font-semibold truncate max-w-[120px]">
                  Snapshot Ready
                </span>
                <button
                  onClick={handleDownloadSnapshot}
                  className="text-amber-400 hover:text-amber-300 transition cursor-pointer"
                  title="Download snapshot image"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SOURCE SELECTOR & BROADCAST SETTINGS (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* SOURCE TYPE TABS */}
          <div className="bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800 flex items-center gap-1">
            <button
              onClick={() => {
                setActiveTab('usb_webcam');
                onUpdateConfig({ sourceType: 'usb_webcam' });
              }}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'usb_webcam'
                  ? 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>USB Cam</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('obs_virtual_cam');
                onUpdateConfig({ sourceType: 'obs_virtual_cam' });
              }}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer relative ${
                activeTab === 'obs_virtual_cam'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Virtual OBS</span>
              {isObsDetected && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping ml-0.5" />
              )}
            </button>

            <button
              onClick={() => {
                setActiveTab('url_stream');
                onUpdateConfig({ sourceType: 'url_stream' });
              }}
              className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'url_stream'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <span>URL Stream</span>
            </button>
          </div>

          {/* TAB 1: CONNECTED USB CAMERAS */}
          {activeTab === 'usb_webcam' && (
            <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-fuchsia-400" />
                  <span>Detected USB Video Devices ({connectedDevices.length})</span>
                </span>
                <button
                  onClick={() => refreshDevices(true)}
                  disabled={isRefreshingDevices}
                  className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition cursor-pointer disabled:opacity-50"
                  title="Rescan video input devices"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingDevices ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {connectedDevices.length === 0 ? (
                  <div className="p-3 text-center text-neutral-500 text-xs">
                    No camera devices found. Ensure webcam is plugged in and browser camera permissions are granted.
                  </div>
                ) : (
                  connectedDevices.map((dev) => {
                    const isSelected = webcamConfig.deviceId === dev.deviceId;
                    return (
                      <button
                        key={dev.deviceId}
                        onClick={() => handleSelectUsbDevice(dev)}
                        className={`w-full p-2.5 rounded-xl text-left text-xs transition cursor-pointer flex items-center justify-between border ${
                          isSelected
                            ? 'bg-fuchsia-950/40 border-fuchsia-500 text-white font-bold shadow-sm'
                            : 'bg-neutral-900/60 hover:bg-neutral-800 border-neutral-800/80 text-neutral-300'
                        }`}
                      >
                        <div className="truncate mr-2">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="truncate">{dev.label}</span>
                            {dev.isUsbDevice && (
                              <span className="px-1.5 py-0.2 rounded bg-neutral-800 text-[9px] text-cyan-400 uppercase font-mono">
                                USB
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-neutral-500 font-mono block truncate">
                            ID: {dev.deviceId.slice(0, 16)}...
                          </span>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-fuchsia-400 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: VIRTUAL OBS (OBS VIRTUAL CAMERA) */}
          {activeTab === 'obs_virtual_cam' && (
            <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-black text-xs border border-cyan-500/40">
                    OBS
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">OBS Studio Virtual Camera</h4>
                    <span className="text-[10px] text-neutral-400">Stream scenes, overlays &amp; NDI directly</span>
                  </div>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    isObsDetected
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  {isObsDetected ? 'OBS Detected' : 'OBS Standby'}
                </span>
              </div>

              {isObsDetected ? (
                <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 space-y-2">
                  <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold">
                    <span>Virtual Camera Ready:</span>
                    <span className="font-mono text-[10px] text-cyan-200">{obsDevice?.label}</span>
                  </div>
                  <button
                    onClick={handleSelectObsCamera}
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold transition cursor-pointer shadow-md shadow-cyan-600/20 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Select OBS Virtual Camera Feed</span>
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 space-y-2 text-xs">
                  <p className="text-neutral-300 font-bold">How to activate Virtual OBS:</p>
                  <ol className="list-decimal list-inside text-neutral-400 space-y-1 text-[11px]">
                    <li>Open <strong>OBS Studio</strong> on this computer</li>
                    <li>In the bottom right Controls box, click <strong>Start Virtual Camera</strong></li>
                    <li>Click the refresh button below to link to ShowDrive</li>
                  </ol>
                  <button
                    onClick={() => refreshDevices(true)}
                    disabled={isRefreshingDevices}
                    className="w-full mt-1 py-1.5 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-400 text-xs font-bold border border-neutral-700 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingDevices ? 'animate-spin' : ''}`} />
                    <span>Rescan for OBS Virtual Camera</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: URL STREAMS (IP CAM / RTSP / HLS / WEB STREAM) */}
          {activeTab === 'url_stream' && (
            <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1.5">
                  Stream URL (HLS / m3u8 / RTSP / YouTube Live / IP Camera):
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={streamUrlInput}
                    onChange={(e) => setStreamUrlInput(e.target.value)}
                    placeholder="https://... or http://192.168.1.150:8080/video"
                    className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-neutral-600 outline-none focus:border-amber-500"
                  />
                  <button
                    onClick={() => handleApplyUrlStream(streamUrlInput)}
                    className="py-2 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold text-xs shadow-md transition cursor-pointer shrink-0"
                  >
                    Load Stream
                  </button>
                </div>
              </div>

              {/* Popular Stream Presets */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                  Quick Venue Presets &amp; Test Feeds:
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {POPULAR_STREAM_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() => handleApplyUrlStream(preset.url)}
                      className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-left text-[11px] text-neutral-300 transition cursor-pointer truncate"
                      title={preset.url}
                    >
                      <span className="font-bold block truncate text-amber-300">{preset.name}</span>
                      <span className="text-[9px] text-neutral-500 font-mono truncate block">{preset.category}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* BROADCAST DESTINATIONS & BIG SCREEN DISPLAY MODE */}
          <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
              <Tv className="w-4 h-4 text-cyan-400" />
              <span>Big Screen Display Mode</span>
            </h4>

            {/* Display Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'pip_corner', label: 'Floating PiP', desc: 'Corner window over lyrics' },
                { id: 'side_by_side', label: 'Side-by-Side', desc: '50/50 Split with stage' },
                { id: 'full_stage_background', label: 'Stage Backdrop', desc: 'Dimmed live background' },
                { id: 'host_only_confidence', label: 'DJ Confidence Only', desc: 'Hidden from audience' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => onUpdateConfig({ displayMode: m.id as WebcamDisplayMode })}
                  className={`p-2 rounded-xl text-left text-xs transition cursor-pointer border ${
                    webcamConfig.displayMode === m.id
                      ? 'bg-cyan-950/50 border-cyan-500 text-white font-bold'
                      : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-400'
                  }`}
                >
                  <span className="block font-bold">{m.label}</span>
                  <span className="text-[9px] text-neutral-500 block">{m.desc}</span>
                </button>
              ))}
            </div>

            {/* If PiP Corner: choose corner & size */}
            {webcamConfig.displayMode === 'pip_corner' && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-900 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-neutral-400 block mb-1">PiP Position:</label>
                  <select
                    value={webcamConfig.pipPosition}
                    onChange={(e) => onUpdateConfig({ pipPosition: e.target.value as WebcamPipPosition })}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-semibold text-white outline-none cursor-pointer"
                  >
                    <option value="bottom_right">Bottom Right Corner</option>
                    <option value="top_right">Top Right Corner</option>
                    <option value="bottom_left">Bottom Left Corner</option>
                    <option value="top_left">Top Left Corner</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-neutral-400 block mb-1">PiP Window Size:</label>
                  <select
                    value={webcamConfig.pipSize}
                    onChange={(e) => onUpdateConfig({ pipSize: e.target.value as WebcamPipSize })}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-2 text-xs font-semibold text-white outline-none cursor-pointer"
                  >
                    <option value="small">Small (280px)</option>
                    <option value="medium">Medium (360px)</option>
                    <option value="large">Large (480px)</option>
                  </select>
                </div>
              </div>
            )}

            {/* Broadcast Toggles */}
            <div className="pt-2 border-t border-neutral-900 flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={webcamConfig.broadcastToAudience}
                  onChange={(e) => onUpdateConfig({ broadcastToAudience: e.target.checked })}
                  className="rounded border-neutral-700 text-cyan-500 focus:ring-0 cursor-pointer"
                />
                <span className="text-neutral-300 font-semibold">Broadcast to Big Screen</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={webcamConfig.broadcastToGuests}
                  onChange={(e) => onUpdateConfig({ broadcastToGuests: e.target.checked })}
                  className="rounded border-neutral-700 text-purple-500 focus:ring-0 cursor-pointer"
                />
                <span className="text-neutral-300 font-semibold">Broadcast to Mobile Guests</span>
              </label>
            </div>
          </div>

          {/* STAGE LIGHTING FX & FILTERS */}
          <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 space-y-2.5">
            <span className="text-xs font-bold text-neutral-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Concert Stage Filters &amp; Color Grade</span>
            </span>

            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(WEBCAM_STAGE_FILTERS) as WebcamStageFilter[]).map((filterKey) => {
                const f = WEBCAM_STAGE_FILTERS[filterKey];
                const isSelected = webcamConfig.activeFilter === filterKey;
                return (
                  <button
                    key={filterKey}
                    onClick={() => onUpdateConfig({ activeFilter: filterKey })}
                    className={`p-2 rounded-xl text-center text-xs transition cursor-pointer border ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                        : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full mx-auto mb-1 block"
                      style={{ backgroundColor: f.previewColor }}
                    />
                    <span className="block text-[10px] leading-tight truncate">{f.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
