import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Disc3,
  CheckCircle2,
  XCircle,
  Mail,
  Mic2,
  Video,
  Play,
  Square,
  Sliders,
  Download,
  RefreshCw,
  FileText,
  ShieldCheck,
  ShieldAlert,
  ScanSearch,
  Send,
  Settings,
  Radio,
  Sparkles,
  ExternalLink,
  Volume2,
  CalendarClock,
  Plus,
  Minus,
  Film,
  Link2,
  Clock,
  CheckCheck,
  Wand2,
  Speaker,
  Guitar,
  Timer,
  Wallet,
  Cable,
  Upload,
} from 'lucide-react';
import type {
  CopyrightScanReport,
  EventSlotSummary,
  HostSubscriptionStatus,
  RecordingSessionPricing,
  SundayRecordingSubmission,
} from '../types';
import { safeFetchJson } from '../utils/core/apiHelper';
import { formatMoney, formatDuration as formatSec, getNextWeekSundayIso } from '../utils/core/formatters';
import { obsBridgeEngine } from '../utils/integrations/obsBridgeEngine';
import { autoAlignDawAudioWithVideoUrl } from '../utils/audio/audioVideoAutoSync';
import {
  blobToDataUrl,
  createStudioReverbImpulse,
  encodeAudioBufferToWavBlob,
  extractWaveformPeaks,
} from '../utils/audio/wavEncoder';
import {
  connectAudioPluginChain,
  createAudioPlugin,
  createVideoPlugin,
  renderVideoFrameWithPlugins,
  type AudioPluginInstance,
  type JamAudioInputChannel,
  type JamAudioOutputBus,
  type JamVideoInputSource,
  type VideoPluginInstance,
} from '../utils/integrations/jamPatchbayEngine';
import { JamStudioPatchbay, type PatchbayTab } from './JamStudioPatchbay';
import { EngineerPayoutsPanel } from './EngineerPayoutsPanel';
import { ExternalDawBridge } from './ExternalDawBridge';

type RecordingPackageId = 'single_song' | 'jam_15' | 'half_show_30' | 'full_show_60' | 'custom';

interface ShowPackagePricing {
  singleSongMinutes: number;
  jamSetMinutes: number;
  jamSetAudioDollars: number;
  jamSetVideoDollars: number;
  halfShowMinutes: number;
  halfShowAudioDollars: number;
  halfShowVideoDollars: number;
  fullShowMinutes: number;
  fullShowAudioDollars: number;
  fullShowVideoDollars: number;
  extraCamAddonDollars: number;
}

const DEFAULT_SHOW_PACKAGES: ShowPackagePricing = {
  singleSongMinutes: 6,
  jamSetMinutes: 15,
  jamSetAudioDollars: 65,
  jamSetVideoDollars: 110,
  halfShowMinutes: 30,
  halfShowAudioDollars: 120,
  halfShowVideoDollars: 195,
  fullShowMinutes: 60,
  fullShowAudioDollars: 220,
  fullShowVideoDollars: 350,
  extraCamAddonDollars: 50,
};

function loadSavedShowPackages(): ShowPackagePricing {
  try {
    const raw = localStorage.getItem('showdrive_jam_show_packages');
    if (raw) {
      return { ...DEFAULT_SHOW_PACKAGES, ...JSON.parse(raw) };
    }
  } catch {}
  return DEFAULT_SHOW_PACKAGES;
}

interface SundayRecordingDawStudioProps {
  onLoadTrackToDeckA?: (track: { title: string; artist: string; streamUrl: string; lyrics?: string }) => void;
  currentSubscription?: HostSubscriptionStatus | null;
  onOpenSubscriptionModal?: () => void;
}

function getAuthHeader(): Record<string, string> {
  try {
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (token && token !== 'demo_guest_token') {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {}
  return {};
}

async function fetchAuthorizedBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url, { headers: getAuthHeader() });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

function calcRecommendedSlots(durMin: number, slotMin: number, breakMin: number): number {
  const d = Math.max(30, Math.min(720, durMin || 180));
  const s = Math.max(3, Math.min(60, slotMin || 10));
  const b = Math.max(0, Math.min(60, breakMin || 0));
  return Math.max(1, Math.floor((d + b) / (s + b)));
}

export const SundayRecordingDawStudio: React.FC<SundayRecordingDawStudioProps> = ({
  onLoadTrackToDeckA,
  currentSubscription,
  onOpenSubscriptionModal,
}) => {
  const [trialRecordingLockMsg, setTrialRecordingLockMsg] = useState<string | null>(null);
  const [countersigningId, setCountersigningId] = useState<string | null>(null);
  const [engineerSignName, setEngineerSignName] = useState<string>('');
  const [showAgreementClauses, setShowAgreementClauses] = useState(false);
  const [viewMode, setViewMode] = useState<'queue' | 'daw' | 'external_daw' | 'video_studio' | 'pricing' | 'payouts'>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('connect_return') === '1' || p.get('connect_refresh') === '1') return 'payouts';
    } catch {}
    return 'queue';
  });
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending_review' | 'approved' | 'denied' | 'delivered'
  >('all');
  const [submissions, setSubmissions] = useState<SundayRecordingSubmission[]>([]);
  const [slotSummaries, setSlotSummaries] = useState<Record<string, EventSlotSummary>>({});
  const [scheduleDatePreview, setScheduleDatePreview] = useState<string>(getNextWeekSundayIso);
  const [pricing, setPricing] = useState<RecordingSessionPricing>({
    oneShotFeeCents: 2000,
    retakeFeeCents: 1000,
    extraTakeFeeCents: 3000,
    videoAddonFeeCents: 1500,
    audioOnlyFeeCents: 2000,
    audioVideoFeeCents: 3500,
    currency: 'CAD',
    venueInstructions: '',
    autoScanOnSubmit: false,
    autoApproveOnClear: true,
    autoDenyOnInfringement: true,
    schedule: {
      eventStartTime: '19:00',
      eventDurationMinutes: 180,
      slotDurationMinutes: 10,
      breakBetweenSetsMinutes: 8,
      maxSlots: 10,
      recommendedMaxSlots: 10,
    },
    engineerMarketplace: {
      enabled: true,
      platformMarkupPercent: 30,
      venueLocationFeePercent: 15,
      venueDisplayName: 'Hosting Venue',
      productionCostCents: {
        single_song: 1000,
        jam_set: 2500,
        half_show: 4000,
        full_show: 6000,
      },
      hostEngineeringFeeCents: {
        single_song: 1500,
        jam_set: 4500,
        half_show: 8500,
        full_show: 18000,
      },
      videoAddonProductionCents: 500,
      hostVideoEngineeringFeeCents: 1000,
      includeStripeFeePassThrough: true,
      payoutReleaseMode: 'singer_release_or_deadline',
      paymentStructure: 'singer_choice',
      depositPercent: 50,
      balanceDeadlineHours: 72,
    },
  });
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Queue Approval / Scan / Messaging State
  const [slotInput, setSlotInput] = useState('');
  const [hostNoteInput, setHostNoteInput] = useState('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);
  const [showLyricsModalId, setShowLyricsModalId] = useState<string | null>(null);

  // Pricing, Take Tiers, Auto-Scan & Event Slot Schedule Editor State
  const [editOneShotDollars, setEditOneShotDollars] = useState('20.00');
  const [editRetakeDollars, setEditRetakeDollars] = useState('10.00');
  const [editExtraTakeDollars, setEditExtraTakeDollars] = useState('30.00');
  const [editVideoAddonDollars, setEditVideoAddonDollars] = useState('15.00');
  const [editCurrency, setEditCurrency] = useState('CAD');
  const [editInstructions, setEditInstructions] = useState('');
  const [editAutoScanOnSubmit, setEditAutoScanOnSubmit] = useState(false);
  const [editAutoApproveOnClear, setEditAutoApproveOnClear] = useState(true);
  const [editAutoDenyOnInfringement, setEditAutoDenyOnInfringement] = useState(true);

  const [editStartTime, setEditStartTime] = useState('19:00');
  const [editEventDurationMin, setEditEventDurationMin] = useState(180);
  const [editSlotDurationMin, setEditSlotDurationMin] = useState(10);
  const [editBreakBetweenMin, setEditBreakBetweenMin] = useState(8);
  const [editMaxSlots, setEditMaxSlots] = useState(10);

  // --- INTERNAL MINI-DAW STATE ---
  const [backingBuffer, setBackingBuffer] = useState<AudioBuffer | null>(null);
  const [backingPeaks, setBackingPeaks] = useState<number[]>([]);
  const [vocalBuffer, setVocalBuffer] = useState<AudioBuffer | null>(null);
  const [vocalPeaks, setVocalPeaks] = useState<number[]>([]);
  const [phoneVideoUrl, setPhoneVideoUrl] = useState<string | null>(null);
  const [dawLoadingAssets, setDawLoadingAssets] = useState(false);

  // Mixer Parameters
  const [backingGain, setBackingGain] = useState(0.95);
  const [vocalGain, setVocalGain] = useState(1.15);
  const [vocalLowDb, setVocalLowDb] = useState(1);
  const [vocalMidDb, setVocalMidDb] = useState(2);
  const [vocalHighDb, setVocalHighDb] = useState(2.5);
  const [vocalCompressorOn, setVocalCompressorOn] = useState(true);
  const [vocalReverbMix, setVocalReverbMix] = useState(0.18);
  const [vocalOffsetMs, setVocalOffsetMs] = useState(0);
  const [videoOffsetMs, setVideoOffsetMs] = useState(0);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);

  // Transport & Live Capture State
  const [isRecordingTake, setIsRecordingTake] = useState(false);
  const [isPlayingMix, setIsPlayingMix] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgressText, setRenderProgressText] = useState<string | null>(null);
  const [emailOnPublish, setEmailOnPublish] = useState(true);

  // --- VIDEO STUDIO (COMBINE, AUTO-SYNC & 2-STAGE HOST APPROVAL) STATE ---
  const [videoFraming, setVideoFraming] = useState<'blur_fill' | 'contain'>('blur_fill');
  const [showLowerThird, setShowLowerThird] = useState(true);
  const [pendingApprovalBlob, setPendingApprovalBlob] = useState<Blob | null>(null);
  const [pendingApprovalUrl, setPendingApprovalUrl] = useState<string | null>(null);
  const [pendingApprovalFileName, setPendingApprovalFileName] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'hosted' | 'external_link'>('hosted');
  const [externalLinkInput, setExternalLinkInput] = useState('');
  const [isPublishingApproval, setIsPublishingApproval] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadedWavName, setUploadedWavName] = useState<string | null>(null);
  const [isDecodingVideoStudioWav, setIsDecodingVideoStudioWav] = useState(false);
  const [isAutoSyncingWaveform, setIsAutoSyncingWaveform] = useState(false);
  const [autoSyncSummary, setAutoSyncSummary] = useState<string | null>(null);

  // --- COMPLETE JAM STUDIO: I/O PATCHBAY, AUDIO/VIDEO PLUG-INS & RECORDING TIME LIMITS ---
  const [jamModeActive, setJamModeActive] = useState(false);
  const [jamTitle, setJamTitle] = useState('Sunday Live Band Jam');
  const [patchbayOpen, setPatchbayOpen] = useState(false);
  const [patchbayTab, setPatchbayTab] = useState<PatchbayTab>('inputs');

  const [showPackages, setShowPackages] = useState<ShowPackagePricing>(loadSavedShowPackages);
  const [recordingPackage, setRecordingPackage] = useState<RecordingPackageId>('single_song');
  const [recordingLimitSec, setRecordingLimitSec] = useState<number>(360); // 6 min default
  const [liveRecElapsedSec, setLiveRecElapsedSec] = useState<number>(0);

  const [audioInputs, setAudioInputs] = useState<JamAudioInputChannel[]>(() => [
    {
      id: 'in_stage_main',
      name: 'Stage Vocal / Room Mic',
      role: 'vocal',
      deviceId: 'default',
      deviceLabel: 'System Default Mic / Line-In',
      armed: true,
      mute: false,
      solo: false,
      gain: 1.1,
      pan: 0,
      plugins: [createAudioPlugin('rumble_filter')],
      recordedBuffer: null,
      peaks: [],
    },
  ]);

  const [audioOutputs, setAudioOutputs] = useState<JamAudioOutputBus[]>(() => [
    {
      id: 'out_main_pa',
      name: 'Main Venue PA',
      role: 'main_pa',
      deviceId: 'default',
      deviceLabel: 'System Default Output',
      gain: 1.0,
      mute: false,
    },
  ]);

  const [videoInputs, setVideoInputs] = useState<JamVideoInputSource[]>([]);
  const [masterAudioPlugins, setMasterAudioPlugins] = useState<AudioPluginInstance[]>(() => [
    createAudioPlugin('compressor'),
  ]);
  const [videoPlugins, setVideoPlugins] = useState<VideoPluginInstance[]>(() => [
    createVideoPlugin('color_grade'),
  ]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activePlaybackNodesRef = useRef<{ stopAll: () => void } | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const multiTrackCapturesRef = useRef<
    Array<{ channelId: string; stream: MediaStream; recorder: MediaRecorder; chunks: Blob[] }>
  >([]);
  const liveCamStreamRef = useRef<MediaStream | null>(null);
  const liveCamRecorderRef = useRef<MediaRecorder | null>(null);
  const liveCamChunksRef = useRef<Blob[]>([]);
  const liveCamVideoElRef = useRef<HTMLVideoElement | null>(null);
  const fxPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mixAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputSinkElsRef = useRef<HTMLAudioElement[]>([]);
  const recTimerIntervalRef = useRef<number | null>(null);
  const phoneVideoElRef = useRef<HTMLVideoElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playheadRafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const playStartOffsetRef = useRef<number>(0);
  const videoDelayTimerRef = useRef<number | null>(null);

  const selectedSession = submissions.find((s) => s.id === selectedId) || submissions[0] || null;
  const activeJamHasTracks =
    Boolean(backingBuffer) ||
    Boolean(vocalBuffer) ||
    audioInputs.some((ch) => Boolean(ch.recordedBuffer));
  const totalDurationSec = Math.max(
    backingBuffer?.duration || 0,
    vocalBuffer?.duration || 0,
    ...audioInputs.map((ch) => ch.recordedBuffer?.duration || 0)
  );
  const liveRecommendedSlots = calcRecommendedSlots(
    editEventDurationMin,
    editSlotDurationMin,
    editBreakBetweenMin
  );

  const openPatchbay = (tab: PatchbayTab) => {
    setPatchbayTab(tab);
    setPatchbayOpen(true);
  };

  const selectRecordingPackage = (pkg: RecordingPackageId) => {
    setRecordingPackage(pkg);
    if (pkg === 'single_song') setRecordingLimitSec(showPackages.singleSongMinutes * 60);
    else if (pkg === 'jam_15') setRecordingLimitSec(showPackages.jamSetMinutes * 60);
    else if (pkg === 'half_show_30') setRecordingLimitSec(showPackages.halfShowMinutes * 60);
    else if (pkg === 'full_show_60') setRecordingLimitSec(showPackages.fullShowMinutes * 60);
  };

  const activePackageEstimateDollars = (() => {
    const isVideo = Boolean(phoneVideoUrl || videoInputs.some((v) => v.active) || selectedSession?.format === 'audio_video');
    const extraCams = Math.max(0, videoInputs.length - 1);
    const camFee = extraCams * showPackages.extraCamAddonDollars;
    if (recordingPackage === 'single_song') {
      const base = (pricing.oneShotFeeCents + (isVideo ? pricing.videoAddonFeeCents : 0)) / 100;
      return base + camFee;
    }
    if (recordingPackage === 'jam_15') {
      return (isVideo ? showPackages.jamSetVideoDollars : showPackages.jamSetAudioDollars) + camFee;
    }
    if (recordingPackage === 'half_show_30') {
      return (isVideo ? showPackages.halfShowVideoDollars : showPackages.halfShowAudioDollars) + camFee;
    }
    if (recordingPackage === 'full_show_60') {
      return (isVideo ? showPackages.fullShowVideoDollars : showPackages.fullShowAudioDollars) + camFee;
    }
    const mins = Math.max(1, Math.round(recordingLimitSec / 60));
    const perMin = isVideo ? showPackages.fullShowVideoDollars / 60 : showPackages.fullShowAudioDollars / 60;
    return Math.round(mins * perMin) + camFee;
  })();

  const getAudioCtx = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const loadHostSessions = useCallback(async () => {
    setLoading(true);
    const res = await safeFetchJson<{
      pricing: RecordingSessionPricing;
      submissions: SundayRecordingSubmission[];
      slotSummaries?: Record<string, EventSlotSummary>;
    }>(`/api/recording-sessions/host?sessionDate=${encodeURIComponent(scheduleDatePreview)}`);
    if (res.ok && res.data) {
      setSubmissions(res.data.submissions || []);
      if (res.data.slotSummaries) {
        setSlotSummaries(res.data.slotSummaries);
      }
      if (res.data.pricing) {
        const p = res.data.pricing;
        setPricing(p);
        setEditOneShotDollars((p.oneShotFeeCents / 100).toFixed(2));
        setEditRetakeDollars((p.retakeFeeCents / 100).toFixed(2));
        setEditExtraTakeDollars((p.extraTakeFeeCents / 100).toFixed(2));
        setEditVideoAddonDollars((p.videoAddonFeeCents / 100).toFixed(2));
        setEditCurrency(p.currency || 'CAD');
        setEditInstructions(p.venueInstructions || '');
        setEditAutoScanOnSubmit(Boolean(p.autoScanOnSubmit));
        setEditAutoApproveOnClear(p.autoApproveOnClear !== false);
        setEditAutoDenyOnInfringement(p.autoDenyOnInfringement !== false);
        if (p.schedule) {
          setEditStartTime(p.schedule.eventStartTime || '19:00');
          setEditEventDurationMin(p.schedule.eventDurationMinutes || 180);
          setEditSlotDurationMin(p.schedule.slotDurationMinutes || 10);
          setEditBreakBetweenMin(p.schedule.breakBetweenSetsMinutes ?? 8);
          setEditMaxSlots(p.schedule.maxSlots || 10);
        }
      }
      if (!selectedId && res.data.submissions.length > 0) {
        setSelectedId(res.data.submissions[0].id);
      }
    } else if (res.error) {
      setBannerMsg({ type: 'err', text: res.error });
    }
    setLoading(false);
  }, [selectedId, scheduleDatePreview]);

  useEffect(() => {
    void loadHostSessions();
  }, [loadHostSessions]);

  const stopMixPlayback = useCallback(() => {
    if (playheadRafRef.current) {
      cancelAnimationFrame(playheadRafRef.current);
      playheadRafRef.current = null;
    }
    if (activePlaybackNodesRef.current) {
      activePlaybackNodesRef.current.stopAll();
      activePlaybackNodesRef.current = null;
    }
    if (videoDelayTimerRef.current) {
      window.clearTimeout(videoDelayTimerRef.current);
      videoDelayTimerRef.current = null;
    }
    outputSinkElsRef.current.forEach((el) => {
      try {
        el.pause();
        el.srcObject = null;
      } catch {}
    });
    outputSinkElsRef.current = [];
    mixAnalyserRef.current = null;
    if (phoneVideoElRef.current) {
      phoneVideoElRef.current.pause();
    }
    setIsPlayingMix(false);
  }, []);

  const stopLiveTake = useCallback(() => {
    stopMixPlayback();
    if (recTimerIntervalRef.current) {
      window.clearInterval(recTimerIntervalRef.current);
      recTimerIntervalRef.current = null;
    }
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      try {
        micRecorderRef.current.stop();
      } catch {}
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    multiTrackCapturesRef.current.forEach((cap) => {
      if (cap.recorder.state !== 'inactive') {
        try {
          cap.recorder.stop();
        } catch {}
      }
      cap.stream.getTracks().forEach((t) => t.stop());
    });
    multiTrackCapturesRef.current = [];
    if (liveCamRecorderRef.current && liveCamRecorderRef.current.state !== 'inactive') {
      try {
        liveCamRecorderRef.current.stop();
      } catch {}
    }
    setIsRecordingTake(false);
    void obsBridgeEngine.notifyDawRecordingState(false);
  }, [stopMixPlayback]);

  // Activate a hardware USB camera or screen capture video input from the Jam Patchbay
  const handleActivateVideoInput = useCallback(async (source: JamVideoInputSource) => {
    if (liveCamStreamRef.current) {
      liveCamStreamRef.current.getTracks().forEach((t) => t.stop());
      liveCamStreamRef.current = null;
    }
    try {
      const stream =
        source.kind === 'screen_capture'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({
              video:
                source.deviceId && source.deviceId !== 'default'
                  ? { deviceId: { exact: source.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                  : { width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
      liveCamStreamRef.current = stream;
      if (!liveCamVideoElRef.current) {
        const el = document.createElement('video');
        el.muted = true;
        el.playsInline = true;
        liveCamVideoElRef.current = el;
      }
      liveCamVideoElRef.current.srcObject = stream;
      await liveCamVideoElRef.current.play().catch(() => {});
      setVideoInputs((prev) => prev.map((v) => ({ ...v, active: v.id === source.id })));
      setBannerMsg({
        type: 'ok',
        text: `Live video input "${source.name}" connected! Open Video Studio to preview with Video Plug-Ins or hit REC to capture.`,
      });
    } catch {
      setBannerMsg({
        type: 'err',
        text: `Could not open video input "${source.name}". Check browser camera/screen permissions.`,
      });
    }
  }, []);

  // Real-time Video FX Canvas compositor loop inside Video Studio
  useEffect(() => {
    if (viewMode !== 'video_studio') return;
    let rafId = 0;
    const activeCam = videoInputs.find((v) => v.active);

    let freqBuf: Uint8Array<ArrayBuffer> | null = null;

    const draw = () => {
      const canvas = fxPreviewCanvasRef.current;
      if (canvas) {
        const c2d = canvas.getContext('2d');
        if (c2d) {
          let freqData: Uint8Array | null = null;
          if (mixAnalyserRef.current) {
            const bins = mixAnalyserRef.current.frequencyBinCount;
            if (!freqBuf || freqBuf.length !== bins) {
              freqBuf = new Uint8Array(new ArrayBuffer(bins));
            }
            mixAnalyserRef.current.getByteFrequencyData(freqBuf);
            freqData = freqBuf;
          }
          const srcEl =
            activeCam && liveCamVideoElRef.current && liveCamStreamRef.current
              ? liveCamVideoElRef.current
              : phoneVideoElRef.current;

          const topLabel = jamModeActive
            ? 'SHOWDRIVE LIVE JAM STUDIO'
            : 'SHOWDRIVE SUNDAY ORIGINAL SESSIONS';
          const mainTitle = jamModeActive
            ? jamTitle || 'Live Band Jam Session'
            : selectedSession
            ? `${selectedSession.bandName} — ${selectedSession.songTitle}`
            : 'ShowDrive Live Session';

          renderVideoFrameWithPlugins(c2d, canvas.width, canvas.height, srcEl, {
            framing: videoFraming,
            videoPlugins,
            frequencyData: freqData,
            lowerThird: showLowerThird ? { topLabel, mainTitle } : null,
            mirror: Boolean(activeCam?.mirror),
          });
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [viewMode, videoInputs, videoFraming, videoPlugins, showLowerThird, jamModeActive, jamTitle, selectedSession]);

  useEffect(() => {
    return () => {
      stopLiveTake();
      if (liveCamStreamRef.current) {
        liveCamStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
      if (phoneVideoUrl) URL.revokeObjectURL(phoneVideoUrl);
      if (pendingApprovalUrl) URL.revokeObjectURL(pendingApprovalUrl);
    };
  }, [stopLiveTake, previewAudioUrl, phoneVideoUrl, pendingApprovalUrl]);

  const loadSessionIntoDaw = useCallback(
    async (session: SundayRecordingSubmission) => {
      stopLiveTake();
      setDawLoadingAssets(true);
      setBackingBuffer(null);
      setBackingPeaks([]);
      setVocalBuffer(null);
      setVocalPeaks([]);
      if (phoneVideoUrl) {
        URL.revokeObjectURL(phoneVideoUrl);
        setPhoneVideoUrl(null);
      }
      if (pendingApprovalUrl) {
        URL.revokeObjectURL(pendingApprovalUrl);
        setPendingApprovalUrl(null);
      }
      setPendingApprovalBlob(null);
      setPendingApprovalFileName('');
      setExternalLinkInput(session.externalMasterLink || '');
      setDeliveryMode(session.externalMasterLink ? 'external_link' : 'hosted');
      setVideoOffsetMs(typeof session.autoSyncOffsetMs === 'number' ? session.autoSyncOffsetMs : 0);
      setTrimStartSec(0);
      setTrimEndSec(0);
      setPlayheadSec(0);

      try {
        const ctx = getAudioCtx();
        if (session.hasWavFile) {
          const wavBlob = await fetchAuthorizedBlob(
            `/api/recording-sessions/${encodeURIComponent(session.id)}/media/wav`
          );
          if (wavBlob) {
            const arr = await wavBlob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr.slice(0));
            setBackingBuffer(decoded);
            setBackingPeaks(extractWaveformPeaks(decoded, 200));
            setTrimStartSec(0);
            setTrimEndSec(Number(decoded.duration.toFixed(2)));
          }
        }
        if (session.hasPhoneVideo) {
          const vidBlob = await fetchAuthorizedBlob(
            `/api/recording-sessions/${encodeURIComponent(session.id)}/media/phone_video`
          );
          if (vidBlob) {
            setPhoneVideoUrl(URL.createObjectURL(vidBlob));
          }
        }
      } catch (err) {
        console.warn('[Mini-DAW] Failed decoding session media:', err);
        setBannerMsg({ type: 'err', text: 'Could not decode track media for Mini-DAW.' });
      } finally {
        setDawLoadingAssets(false);
      }
    },
    [getAudioCtx, phoneVideoUrl, pendingApprovalUrl, stopLiveTake]
  );

  // Auto-poll every 4s for singer's auto-uploaded phone video while Host is in Mini-DAW, External DAW Bridge, or Video Studio
  useEffect(() => {
    if (
      (viewMode !== 'video_studio' && viewMode !== 'daw' && viewMode !== 'external_daw') ||
      !selectedSession ||
      selectedSession.format !== 'audio_video' ||
      phoneVideoUrl
    ) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      const res = await safeFetchJson<{
        submissions: SundayRecordingSubmission[];
      }>(`/api/recording-sessions/host?sessionDate=${encodeURIComponent(scheduleDatePreview)}`);
      if (cancelled || !res.ok || !res.data?.submissions) return;
      const fresh = res.data.submissions.find((s) => s.id === selectedSession.id);
      if (fresh && fresh.hasPhoneVideo) {
        setSubmissions(res.data.submissions);
        const vidBlob = await fetchAuthorizedBlob(
          `/api/recording-sessions/${encodeURIComponent(fresh.id)}/media/phone_video`
        );
        if (!cancelled && vidBlob) {
          setPhoneVideoUrl(URL.createObjectURL(vidBlob));
          if (typeof fresh.autoSyncOffsetMs === 'number') {
            setVideoOffsetMs(fresh.autoSyncOffsetMs);
          }
          setBannerMsg({
            type: 'ok',
            text: `Phone video auto-uploaded from ${fresh.singerName}!${
              typeof fresh.autoSyncOffsetMs === 'number'
                ? ` Auto-sync offset applied (${fresh.autoSyncOffsetMs >= 0 ? '+' : ''}${fresh.autoSyncOffsetMs}ms).`
                : ' Ready to combine in Video Studio.'
            }`,
          });
        }
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [viewMode, selectedSession, phoneVideoUrl, scheduleDatePreview]);

  // Draw dual-lane waveform canvas
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const dur = Math.max(0.01, totalDurationSec);
    const startX = (trimStartSec / dur) * w;
    const endX = ((trimEndSec > trimStartSec ? trimEndSec : dur) / dur) * w;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, 0, startX, h);
    ctx.fillRect(endX, 0, w - endX, h);

    if (backingPeaks.length > 0) {
      const midY = h * 0.27;
      const maxAmp = h * 0.21;
      const barW = w / backingPeaks.length;
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < backingPeaks.length; i++) {
        const amp = Math.max(1.5, backingPeaks[i] * maxAmp);
        ctx.fillRect(i * barW + 0.5, midY - amp, Math.max(1, barW - 1), amp * 2);
      }
    }

    if (vocalPeaks.length > 0) {
      const midY = h * 0.74;
      const maxAmp = h * 0.21;
      const barW = w / vocalPeaks.length;
      ctx.fillStyle = '#fbbf24';
      for (let i = 0; i < vocalPeaks.length; i++) {
        const amp = Math.max(1.5, vocalPeaks[i] * maxAmp);
        ctx.fillRect(i * barW + 0.5, midY - amp, Math.max(1, barW - 1), amp * 2);
      }
    }

    const playX = Math.max(0, Math.min(w, (playheadSec / dur) * w));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, h);
    ctx.stroke();
  }, [backingPeaks, vocalPeaks, playheadSec, totalDurationSec, trimStartSec, trimEndSec]);

  const buildMixGraph = useCallback(
    (
      ctx: BaseAudioContext,
      destination: AudioNode,
      startOffsetSec: number,
      durationLimitSec?: number
    ): { stopAll: () => void } => {
      const sources: AudioBufferSourceNode[] = [];
      const now = ctx.currentTime + 0.04;

      // Master Jam Bus -> Master Audio Plug-In Rack -> Destination
      const masterBus = ctx.createGain();
      masterBus.gain.value = 1.0;
      const stopChains: Array<() => void> = [];
      const masterChain = connectAudioPluginChain(ctx, masterBus, destination, masterAudioPlugins);
      stopChains.push(masterChain.stopOscillators);

      if (backingBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = backingBuffer;
        const g = ctx.createGain();
        g.gain.value = backingGain;
        src.connect(g);
        g.connect(masterBus);
        const safeOffset = Math.max(0, Math.min(backingBuffer.duration, startOffsetSec));
        const rem = Math.max(0, backingBuffer.duration - safeOffset);
        const playDur = durationLimitSec !== undefined ? Math.min(rem, durationLimitSec) : rem;
        if (playDur > 0.01) {
          src.start(now, safeOffset, playDur);
          sources.push(src);
        }
      }

      if (vocalBuffer) {
        const vSrc = ctx.createBufferSource();
        vSrc.buffer = vocalBuffer;

        const lowEq = ctx.createBiquadFilter();
        lowEq.type = 'lowshelf';
        lowEq.frequency.value = 120;
        lowEq.gain.value = vocalLowDb;

        const midEq = ctx.createBiquadFilter();
        midEq.type = 'peaking';
        midEq.frequency.value = 1800;
        midEq.Q.value = 1.1;
        midEq.gain.value = vocalMidDb;

        const highEq = ctx.createBiquadFilter();
        highEq.type = 'highshelf';
        highEq.frequency.value = 8000;
        highEq.gain.value = vocalHighDb;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = vocalCompressorOn ? -20 : 0;
        comp.knee.value = 18;
        comp.ratio.value = vocalCompressorOn ? 4 : 1;
        comp.attack.value = 0.008;
        comp.release.value = 0.14;

        const dryGain = ctx.createGain();
        dryGain.gain.value = vocalGain;

        vSrc.connect(lowEq);
        lowEq.connect(midEq);
        midEq.connect(highEq);
        highEq.connect(comp);
        comp.connect(dryGain);
        dryGain.connect(masterBus);

        if (vocalReverbMix > 0.01) {
          const convolver = ctx.createConvolver();
          convolver.buffer = createStudioReverbImpulse(ctx, 1.5, 2.7);
          const wetGain = ctx.createGain();
          wetGain.gain.value = vocalGain * vocalReverbMix;
          comp.connect(convolver);
          convolver.connect(wetGain);
          wetGain.connect(masterBus);
        }

        const shiftSec = vocalOffsetMs / 1000;
        const effectiveStart = startOffsetSec - shiftSec;
        const when = effectiveStart < 0 ? now + Math.abs(effectiveStart) : now;
        const bufOffset = Math.max(0, effectiveStart);
        const rem = Math.max(0, vocalBuffer.duration - bufOffset);
        const playDur = durationLimitSec !== undefined ? Math.min(rem, durationLimitSec) : rem;
        if (playDur > 0.01) {
          vSrc.start(when, bufOffset, playDur);
          sources.push(vSrc);
        }
      }

      // Mix all recorded Multi-Input Jam Channels (with Mute, Solo, Pan, Gain & Per-Channel Plug-Ins)
      const anySolo = audioInputs.some((ch) => ch.solo);
      for (const ch of audioInputs) {
        if (!ch.recordedBuffer) continue;
        if (ch.mute) continue;
        if (anySolo && !ch.solo) continue;

        const chSrc = ctx.createBufferSource();
        chSrc.buffer = ch.recordedBuffer;
        const chGain = ctx.createGain();
        chGain.gain.value = ch.gain;
        const panner =
          typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
        if (panner) {
          panner.pan.value = Math.max(-1, Math.min(1, ch.pan));
          chGain.connect(panner);
          panner.connect(masterBus);
        } else {
          chGain.connect(masterBus);
        }

        const chChain = connectAudioPluginChain(ctx, chSrc, chGain, ch.plugins);
        stopChains.push(chChain.stopOscillators);

        const shiftSec = vocalOffsetMs / 1000;
        const effectiveStart = startOffsetSec - shiftSec;
        const when = effectiveStart < 0 ? now + Math.abs(effectiveStart) : now;
        const bufOffset = Math.max(0, effectiveStart);
        const rem = Math.max(0, ch.recordedBuffer.duration - bufOffset);
        const playDur = durationLimitSec !== undefined ? Math.min(rem, durationLimitSec) : rem;
        if (playDur > 0.01) {
          chSrc.start(when, bufOffset, playDur);
          sources.push(chSrc);
        }
      }

      return {
        stopAll: () => {
          sources.forEach((s) => {
            try {
              s.stop();
            } catch {}
          });
          stopChains.forEach((fn) => fn());
        },
      };
    },
    [
      backingBuffer,
      vocalBuffer,
      backingGain,
      vocalGain,
      vocalLowDb,
      vocalMidDb,
      vocalHighDb,
      vocalCompressorOn,
      vocalReverbMix,
      vocalOffsetMs,
      audioInputs,
      masterAudioPlugins,
    ]
  );

  const handleUpdateTakes = async (session: SundayRecordingSubmission, nextTakes: number) => {
    setBusyAction(true);
    const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/takes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ takesUsed: nextTakes }),
      }
    );
    if (res.ok && res.data?.submission) {
      setSubmissions((prev) =>
        prev.map((s) => (s.id === session.id ? res.data!.submission : s))
      );
      setBannerMsg({
        type: 'ok',
        text: `Logged Take #${res.data.submission.takesUsed} — Session Total: ${formatMoney(
          res.data.submission.totalBilledCents,
          res.data.submission.currency
        )}`,
      });
    } else if (res.error) {
      setBannerMsg({ type: 'err', text: res.error });
    }
    setBusyAction(false);
  };

  const startLiveStageCapture = async () => {
    stopLiveTake();
    setBannerMsg(null);
    setLiveRecElapsedSec(0);
    const hadPreviousTake = Boolean(vocalBuffer) || audioInputs.some((ch) => Boolean(ch.recordedBuffer));

    const armedChannels = audioInputs.filter((ch) => ch.armed);
    if (armedChannels.length === 0) {
      setBannerMsg({
        type: 'err',
        text: 'No audio inputs are armed. Click "+ Input" to arm at least one microphone or instrument channel.',
      });
      return;
    }

    try {
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const captures: Array<{
        channelId: string;
        channelName: string;
        stream: MediaStream;
        recorder: MediaRecorder;
        chunks: Blob[];
      }> = [];

      for (const ch of armedChannels) {
        const audioConstraint: MediaTrackConstraints = {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          ...(ch.deviceId && ch.deviceId !== 'default' ? { deviceId: { ideal: ch.deviceId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: false,
        });
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 192000 })
          : new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          try {
            const ctx = getAudioCtx();
            const arr = await blob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            const peaks = extractWaveformPeaks(decoded, 200);
            setAudioInputs((prev) =>
              prev.map((item) =>
                item.id === ch.id ? { ...item, recordedBuffer: decoded, peaks } : item
              )
            );
            // Also mirror primary armed track onto main waveform preview if single-channel
            if (ch.id === armedChannels[0].id) {
              setVocalPeaks(peaks);
            }
            setTrimEndSec((prev) => Math.max(prev, Number(decoded.duration.toFixed(2))));
          } catch {
            setBannerMsg({
              type: 'err',
              text: `Recorded audio on "${ch.name}" could not be decoded.`,
            });
          }
        };
        captures.push({ channelId: ch.id, channelName: ch.name, stream, recorder, chunks });
      }

      multiTrackCapturesRef.current = captures;

      // If Host connected a live USB camera / screen capture input, record it simultaneously!
      if (liveCamStreamRef.current) {
        liveCamChunksRef.current = [];
        const vMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';
        const vRec = new MediaRecorder(liveCamStreamRef.current, {
          mimeType: vMime,
          videoBitsPerSecond: 2000000,
        });
        liveCamRecorderRef.current = vRec;
        vRec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) liveCamChunksRef.current.push(ev.data);
        };
        vRec.onstop = () => {
          if (liveCamChunksRef.current.length > 0) {
            const vBlob = new Blob(liveCamChunksRef.current, { type: vMime });
            if (phoneVideoUrl) URL.revokeObjectURL(phoneVideoUrl);
            setPhoneVideoUrl(URL.createObjectURL(vBlob));
            setVideoOffsetMs(0);
          }
        };
        vRec.start(500);
      }

      const ctx = getAudioCtx();
      if (backingBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = backingBuffer;
        const g = ctx.createGain();
        g.gain.value = backingGain;
        src.connect(g);
        g.connect(ctx.destination);
        src.start(ctx.currentTime + 0.03, 0);
        activePlaybackNodesRef.current = {
          stopAll: () => {
            try {
              src.stop();
            } catch {}
          },
        };
        playStartCtxTimeRef.current = ctx.currentTime + 0.03;
        playStartOffsetRef.current = 0;
        const tick = () => {
          const elapsed = Math.max(0, ctx.currentTime - playStartCtxTimeRef.current);
          setPlayheadSec(elapsed);
          if (elapsed < backingBuffer.duration) {
            playheadRafRef.current = requestAnimationFrame(tick);
          }
        };
        playheadRafRef.current = requestAnimationFrame(tick);
      }

      const dawTakeStartedAtMs = Date.now();
      captures.forEach((cap) => cap.recorder.start(250));
      setIsRecordingTake(true);
      void obsBridgeEngine.notifyDawRecordingState(true);

      // Live Recording Time Limit Enforcement & Countdown
      const startedAt = Date.now();
      recTimerIntervalRef.current = window.setInterval(() => {
        const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
        setLiveRecElapsedSec(elapsedSec);
        if (elapsedSec >= recordingLimitSec) {
          stopLiveTake();
          setBannerMsg({
            type: 'ok',
            text: `Recording time limit reached (${formatSec(recordingLimitSec)}) — captured ${captures.length} track(s) cleanly! Upgrade package for longer jam or full-show sets.`,
          });
        }
      }, 250);

      if (hadPreviousTake && selectedSession && !jamModeActive) {
        void handleUpdateTakes(selectedSession, (selectedSession.takesUsed || 1) + 1);
      }

      // Stamp DAW start clock on server so Singer's Phone Video auto-calculates exact sync offset
      if (selectedSession && !jamModeActive) {
        void safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
          `/api/recording-sessions/${encodeURIComponent(selectedSession.id)}/daw-sync`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dawTakeStartedAtMs }),
          }
        ).then((syncRes) => {
          if (syncRes.ok && syncRes.data?.submission) {
            const updated = syncRes.data.submission;
            setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            if (typeof updated.autoSyncOffsetMs === 'number') {
              setVideoOffsetMs(updated.autoSyncOffsetMs);
            }
          }
        });
      }
    } catch {
      setBannerMsg({
        type: 'err',
        text: 'Microphone / audio interface permission denied. Allow mic access or import audio stems.',
      });
    }
  };

  const togglePreviewMix = () => {
    if (isPlayingMix) {
      stopMixPlayback();
      return;
    }
    if (!activeJamHasTracks) {
      setBannerMsg({
        type: 'err',
        text: 'Load a backing track or hit REC to capture your live jam inputs first.',
      });
      return;
    }
    stopLiveTake();
    const ctx = getAudioCtx();
    const startSec = Math.max(0, trimStartSec);
    const endSec = trimEndSec > startSec ? trimEndSec : totalDurationSec;
    const dur = Math.max(0.1, endSec - startSec);

    // Attach live AnalyserNode for Audio-Reactive Video Plug-In + fan out to configured Output Buses
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    mixAnalyserRef.current = analyser;

    const mainBus = audioOutputs[0];
    if (!mainBus || !mainBus.mute) {
      const mainGain = ctx.createGain();
      mainGain.gain.value = mainBus ? mainBus.gain : 1.0;
      analyser.connect(mainGain);
      mainGain.connect(ctx.destination);
    }

    // Route additional hardware output buses using setSinkId where supported
    const extraBuses = audioOutputs.slice(1).filter((b) => !b.mute);
    if (extraBuses.length > 0 && typeof ctx.createMediaStreamDestination === 'function') {
      const createdSinks: HTMLAudioElement[] = [];
      for (const bus of extraBuses) {
        const busGain = ctx.createGain();
        busGain.gain.value = bus.gain;
        const streamDest = ctx.createMediaStreamDestination();
        analyser.connect(busGain);
        busGain.connect(streamDest);
        const sinkEl = new Audio();
        sinkEl.srcObject = streamDest.stream;
        if (
          bus.deviceId &&
          bus.deviceId !== 'default' &&
          typeof (sinkEl as any).setSinkId === 'function'
        ) {
          void (sinkEl as any).setSinkId(bus.deviceId).catch(() => {});
        }
        void sinkEl.play().catch(() => {});
        createdSinks.push(sinkEl);
      }
      outputSinkElsRef.current = createdSinks;
    }

    const graph = buildMixGraph(ctx, analyser, startSec, dur);
    activePlaybackNodesRef.current = graph;
    setIsPlayingMix(true);

    if (phoneVideoElRef.current && phoneVideoUrl) {
      const shiftedSec = startSec + videoOffsetMs / 1000;
      phoneVideoElRef.current.muted = true;
      if (shiftedSec >= 0) {
        phoneVideoElRef.current.currentTime = shiftedSec;
        void phoneVideoElRef.current.play().catch(() => {});
      } else {
        phoneVideoElRef.current.currentTime = 0;
        phoneVideoElRef.current.pause();
        videoDelayTimerRef.current = window.setTimeout(() => {
          if (phoneVideoElRef.current) {
            phoneVideoElRef.current.currentTime = 0;
            void phoneVideoElRef.current.play().catch(() => {});
          }
        }, Math.abs(shiftedSec) * 1000);
      }
    }

    playStartCtxTimeRef.current = ctx.currentTime + 0.04;
    playStartOffsetRef.current = startSec;
    const tick = () => {
      const elapsed = ctx.currentTime - playStartCtxTimeRef.current;
      const cur = playStartOffsetRef.current + Math.max(0, elapsed);
      setPlayheadSec(Math.min(endSec, cur));
      if (elapsed < dur) {
        playheadRafRef.current = requestAnimationFrame(tick);
      } else {
        stopMixPlayback();
      }
    };
    playheadRafRef.current = requestAnimationFrame(tick);
  };

  // Local browser render engine ($0 server transcoding cost): builds studio WAV or synced 720p WebM with all Audio & Video Plug-Ins!
  const renderMasterBlobLocally = async (
    forceAudioOnly = false
  ): Promise<{ blob: Blob; fileName: string } | null> => {
    if (!selectedSession && !jamModeActive) return null;
    if (!activeJamHasTracks) {
      setBannerMsg({
        type: 'err',
        text: 'Nothing to render yet. Load a .wav backing track or record a live stage/jam take first.',
      });
      return null;
    }

    // During 14-day Free Trial, Song & Video recording exports are metered (live MIDI/VB-Cable routing stays free)
    if (currentSubscription?.tier === 'free_trial') {
      try {
        const quotaRes = await fetch('/api/trial/usage/consume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body: JSON.stringify({ metric: 'songVideoRecordingsUsed' }),
        });
        const quotaData = await quotaRes.json().catch(() => ({}));
        if (quotaRes.status === 402 || quotaData?.trialQuotaExceeded) {
          const msg =
            quotaData?.error ||
            'Free Trial Song & Video recording limit reached. Pay cost-of-use ($4.99) or subscribe (50% off Month 1) to export more songs & videos — live MIDI/VB-Cable routing and free booth tools remain unlocked.';
          setTrialRecordingLockMsg(msg);
          setBannerMsg({ type: 'err', text: msg });
          return null;
        }
        setTrialRecordingLockMsg(null);
      } catch {
        // Proceed if offline local render
      }
    }

    const projectBaseName = jamModeActive
      ? (jamTitle || 'ShowDrive-Live-Jam').replace(/[^a-zA-Z0-9 _-]/g, '').trim()
      : `${selectedSession!.bandName}-${selectedSession!.songTitle}`;

    stopLiveTake();
    setIsRendering(true);
    setBannerMsg(null);

    try {
      const startSec = Math.max(0, trimStartSec);
      const endSec = trimEndSec > startSec ? trimEndSec : totalDurationSec;
      const renderDur = Math.max(1, endSec - startSec);
      const firstChannelBuf = audioInputs.find((c) => c.recordedBuffer)?.recordedBuffer;
      const sampleRate = backingBuffer?.sampleRate || vocalBuffer?.sampleRate || firstChannelBuf?.sampleRate || 44100;

      setRenderProgressText('Mixing multi-track Jam bus & Studio Audio Plug-Ins...');
      const offlineCtx = new OfflineAudioContext(2, Math.ceil(renderDur * sampleRate), sampleRate);
      buildMixGraph(offlineCtx, offlineCtx.destination, startSec, renderDur);
      const renderedAudio = await offlineCtx.startRendering();

      if (!forceAudioOnly && phoneVideoUrl) {
        setRenderProgressText(
          `Combining ShowDrive audio + synced video + Video Plug-Ins (${formatSec(renderDur)}) locally...`
        );
        const liveCtx = getAudioCtx();
        const audioDest = liveCtx.createMediaStreamDestination();
        const renderAnalyser = liveCtx.createAnalyser();
        renderAnalyser.fftSize = 256;
        const mixSrc = liveCtx.createBufferSource();
        mixSrc.buffer = renderedAudio;
        mixSrc.connect(renderAnalyser);
        renderAnalyser.connect(audioDest);

        const vid = document.createElement('video');
        if (!phoneVideoUrl.startsWith('blob:')) {
          vid.crossOrigin = 'anonymous';
        }
        vid.src = phoneVideoUrl;
        vid.muted = true;
        vid.playsInline = true;
        await new Promise<void>((resolve) => {
          vid.onloadedmetadata = () => resolve();
          vid.onerror = () => resolve();
        });

        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const c2d = canvas.getContext('2d')!;
        const canvasStream = canvas.captureStream(30);
        const combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioDest.stream.getAudioTracks(),
        ]);

        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';
        const recorder = new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond: 2100000,
          audioBitsPerSecond: 192000,
        });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        const finishedPromise = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        const videoOffsetSec = videoOffsetMs / 1000;
        const initialVideoTime = Math.max(0, startSec + videoOffsetSec);
        vid.currentTime = initialVideoTime;
        const videoDelayMs = startSec + videoOffsetSec < 0 ? Math.abs(startSec + videoOffsetSec) * 1000 : 0;

        if (videoDelayMs === 0) {
          await vid.play().catch(() => {});
        } else {
          window.setTimeout(() => {
            vid.currentTime = 0;
            void vid.play().catch(() => {});
          }, videoDelayMs);
        }

        const freqBuf = new Uint8Array(renderAnalyser.frequencyBinCount);
        let drawActive = true;
        const topLabel = jamModeActive
          ? 'SHOWDRIVE LIVE JAM STUDIO'
          : 'SHOWDRIVE SUNDAY ORIGINAL SESSIONS';
        const mainTitle = jamModeActive
          ? jamTitle || 'Live Band Jam Session'
          : `${selectedSession!.bandName} — ${selectedSession!.songTitle}`;

        const drawFrame = () => {
          if (!drawActive) return;
          renderAnalyser.getByteFrequencyData(freqBuf);
          renderVideoFrameWithPlugins(c2d, canvas.width, canvas.height, vid, {
            framing: videoFraming,
            videoPlugins,
            frequencyData: freqBuf,
            lowerThird: showLowerThird ? { topLabel, mainTitle } : null,
          });
          requestAnimationFrame(drawFrame);
        };

        recorder.start(500);
        mixSrc.start(liveCtx.currentTime + 0.03);
        drawFrame();

        await new Promise<void>((resolve) => {
          window.setTimeout(() => {
            drawActive = false;
            try {
              mixSrc.stop();
            } catch {}
            vid.pause();
            if (recorder.state !== 'inactive') recorder.stop();
            resolve();
          }, Math.min(renderDur, Math.max(240, recordingLimitSec)) * 1000 + 180);
        });

        const masterBlob = await finishedPromise;
        const safeName = `${projectBaseName}-ShowDrive-Video.webm`;
        return { blob: masterBlob, fileName: safeName };
      }

      setRenderProgressText('Encoding studio 16-bit PCM .WAV master...');
      const wavBlob = encodeAudioBufferToWavBlob(renderedAudio);
      const wavName = `${projectBaseName}-ShowDrive-Master.wav`;
      return { blob: wavBlob, fileName: wavName };
    } catch (err: any) {
      setBannerMsg({ type: 'err', text: err?.message || 'Local render failed.' });
      return null;
    } finally {
      setIsRendering(false);
      setRenderProgressText(null);
    }
  };

  // Stage 1 (Video Studio): Combine & preview locally BEFORE Host Approval
  const combineMasterForHostApproval = async (forceAudioOnly = false) => {
    const result = await renderMasterBlobLocally(forceAudioOnly);
    if (!result) return;
    if (pendingApprovalUrl) URL.revokeObjectURL(pendingApprovalUrl);
    const previewUrl = URL.createObjectURL(result.blob);
    setPendingApprovalBlob(result.blob);
    setPendingApprovalUrl(previewUrl);
    setPendingApprovalFileName(result.fileName);

    const mb = result.blob.size / (1024 * 1024);
    if (mb > 38.5) {
      setDeliveryMode('external_link');
      setBannerMsg({
        type: 'ok',
        text: `Combined master ready for Host preview (${mb.toFixed(1)} MB). Because it exceeds 38.5 MB, save a local copy & attach an External Cloud Link (Google Drive / Dropbox / Unlisted YouTube) for $0 hosting cost.`,
      });
    } else {
      setBannerMsg({
        type: 'ok',
        text: `Combined master ready for Host review (${mb.toFixed(1)} MB)! Inspect lip-sync & audio below, then click "Host Approve & Deliver Link".`,
      });
    }
  };

  // Stage 2 (Video Studio): Explicit Host Approval -> Deliver Private ShowDrive Link OR $0-Storage External Link
  const approveAndDeliverMaster = async () => {
    if (!selectedSession) return;
    setIsPublishingApproval(true);
    setBannerMsg(null);

    try {
      if (deliveryMode === 'external_link') {
        const trimmedUrl = externalLinkInput.trim();
        if (!trimmedUrl.startsWith('https://')) {
          setBannerMsg({
            type: 'err',
            text: 'Enter a valid https:// link (Google Drive, Dropbox, OneDrive, or Unlisted YouTube).',
          });
          setIsPublishingApproval(false);
          return;
        }
        const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
          `/api/recording-sessions/${encodeURIComponent(selectedSession.id)}/master`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              externalMasterLink: trimmedUrl,
              fileName:
                pendingApprovalFileName ||
                `${selectedSession.bandName}-${selectedSession.songTitle}-Studio-Link`,
              sendEmail: emailOnPublish,
            }),
          }
        );
        if (!res.ok || !res.data?.submission) {
          setBannerMsg({ type: 'err', text: res.error || 'Failed to save external master link.' });
        } else {
          setSubmissions((prev) =>
            prev.map((s) => (s.id === selectedSession.id ? res.data!.submission : s))
          );
          setBannerMsg({
            type: 'ok',
            text: `Host Approved! External studio link saved to ${selectedSession.singerName}'s Singer Profile${
              emailOnPublish ? ' & emailed via sales@showdrive.ca' : ''
            }. ($0 server storage used)`,
          });
        }
        return;
      }

      if (!pendingApprovalBlob) {
        setBannerMsg({
          type: 'err',
          text: 'Combine & Preview the synced master first so you can inspect it before Host Approval.',
        });
        setIsPublishingApproval(false);
        return;
      }

      if (pendingApprovalBlob.size > 39 * 1024 * 1024) {
        setBannerMsg({
          type: 'err',
          text: 'Combined video exceeds 39 MB hosted limit. Click "Save Local Copy", upload to Google Drive / Dropbox / Unlisted YouTube, and switch to External Cloud Link mode.',
        });
        setIsPublishingApproval(false);
        return;
      }

      setRenderProgressText('Publishing Host-approved private download link to Singer Profile...');
      const masterBase64 = await blobToDataUrl(pendingApprovalBlob);
      const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
        `/api/recording-sessions/${encodeURIComponent(selectedSession.id)}/master`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            masterBase64,
            fileName:
              pendingApprovalFileName ||
              `${selectedSession.bandName}-${selectedSession.songTitle}-ShowDrive-Master.webm`,
            sendEmail: emailOnPublish,
          }),
        }
      );

      if (!res.ok || !res.data?.submission) {
        setBannerMsg({ type: 'err', text: res.error || 'Failed to publish master link.' });
      } else {
        setSubmissions((prev) =>
          prev.map((s) => (s.id === selectedSession.id ? res.data!.submission : s))
        );
        setBannerMsg({
          type: 'ok',
          text: `Host Approved & Published! Private 30-day download link is now live in ${selectedSession.singerName}'s Singer Profile${
            emailOnPublish ? ' & emailed via sales@showdrive.ca' : ''
          }.`,
        });
      }
    } catch (err: any) {
      setBannerMsg({ type: 'err', text: err?.message || 'Approval publish failed.' });
    } finally {
      setIsPublishingApproval(false);
      setRenderProgressText(null);
    }
  };

  // One-click Audio WAV publish from Mini-DAW (or redirects Audio+Video sessions to Video Studio for Host Approval, or downloads local master in Free Jam Mode)
  const renderAndPublishMaster = async () => {
    if (jamModeActive || !selectedSession) {
      if (phoneVideoUrl) {
        setViewMode('video_studio');
        await combineMasterForHostApproval(false);
        return;
      }
      const jamRes = await renderMasterBlobLocally(true);
      if (!jamRes) return;
      const dlUrl = URL.createObjectURL(jamRes.blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = jamRes.fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);
      setBannerMsg({
        type: 'ok',
        text: `Saved live jam master "${jamRes.fileName}" (${(jamRes.blob.size / (1024 * 1024)).toFixed(1)} MB) locally!`,
      });
      return;
    }

    if (selectedSession.format === 'audio_video' && phoneVideoUrl) {
      setViewMode('video_studio');
      await combineMasterForHostApproval(false);
      return;
    }

    const result = await renderMasterBlobLocally(true);
    if (!result) return;
    if (result.blob.size > 39 * 1024 * 1024) {
      setBannerMsg({
        type: 'err',
        text: 'Rendered file exceeds 39 MB server limit. Trim length slightly or use External Cloud Link in Video Studio.',
      });
      return;
    }

    setIsPublishingApproval(true);
    setRenderProgressText('Publishing private download link to Singer Profile...');
    try {
      const masterBase64 = await blobToDataUrl(result.blob);
      const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
        `/api/recording-sessions/${encodeURIComponent(selectedSession.id)}/master`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            masterBase64,
            fileName: result.fileName,
            sendEmail: emailOnPublish,
          }),
        }
      );
      if (!res.ok || !res.data?.submission) {
        setBannerMsg({ type: 'err', text: res.error || 'Failed to save master to Singer Profile.' });
      } else {
        setSubmissions((prev) =>
          prev.map((s) => (s.id === selectedSession.id ? res.data!.submission : s))
        );
        setBannerMsg({
          type: 'ok',
          text: `Master published! Private download link is now live inside ${selectedSession.singerName}'s Singer Profile${
            emailOnPublish ? ' and emailed via sales@showdrive.ca' : ''
          }.`,
        });
      }
    } finally {
      setIsPublishingApproval(false);
      setRenderProgressText(null);
    }
  };

  // Host triggers Copyright Infringement Scan + Auto-Approve / Auto-Deny + Auto-Email via sales@showdrive.ca
  const handleCountersignAgreement = async (session: SundayRecordingSubmission) => {
    setCountersigningId(session.id);
    setBannerMsg(null);
    const signer =
      engineerSignName.trim() ||
      pricing.engineerAccount?.engineerDisplayName ||
      'ShowDrive House Engineer';
    const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/countersign`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engineerSignedName: signer }),
      }
    );
    setCountersigningId(null);
    if (!res.ok || !res.data?.submission) {
      setBannerMsg({ type: 'err', text: res.error || 'Could not countersign agreement.' });
      return;
    }
    const updated = res.data.submission;
    setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setBannerMsg({
      type: 'ok',
      text: `Agreement #${updated.serviceAgreement?.agreementHash || ''} countersigned by ${signer} — fully executed by both parties!`,
    });
  };

  const handleDownloadSignedAgreement = (session: SundayRecordingSubmission) => {
    const ag = session.serviceAgreement;
    if (!ag) return;
    const lines = [
      'SHOWDRIVE RECORDING SERVICES AGREEMENT',
      '======================================',
      `Agreement ID / Hash : ${ag.agreementHash} (v${ag.agreementVersion})`,
      `Status              : ${ag.status === 'fully_executed' ? 'FULLY EXECUTED (BOTH PARTIES SIGNED)' : 'SIGNED BY PERFORMER — AWAITING ENGINEER COUNTERSIGN'}`,
      '',
      `Independent Engineer: ${ag.engineerDisplayName}`,
      `Performer / Band    : ${ag.bandOrActName} (${ag.performerLegalName})`,
      `Song Title          : ${ag.songTitle}`,
      `Target Session Date : ${ag.sessionDate}`,
      `Package             : ${ag.packageLabel} (${ag.format === 'audio_video' ? 'Audio + Synced Video' : 'Audio Only'})`,
      `Agreed Total        : ${formatMoney(ag.agreedTotalCents, ag.currency)}`,
      `Stage 1 Deposit     : ${formatMoney(ag.depositCents, ag.currency)}`,
      `Final Balance       : ${formatMoney(ag.balanceCents, ag.currency)}`,
      `Delivery Turnaround : ${ag.turnaroundDays} day(s)`,
      '',
      'AGREED TERMS & CLAUSES',
      '----------------------',
      ...ag.clauses.map((c, idx) => `${idx + 1}. ${c}`),
      '',
      'DIGITAL SIGNATURES',
      '------------------',
      `Performer/Band Signed : ${ag.performerSignedName} on ${new Date(ag.performerSignedAt).toLocaleString()}`,
      `Engineer Countersigned: ${
        ag.engineerCountersignedName && ag.engineerCountersignedAt
          ? `${ag.engineerCountersignedName} on ${new Date(ag.engineerCountersignedAt).toLocaleString()}`
          : 'Pending Engineer Countersign'
      }`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ShowDrive-Agreement-${ag.agreementHash}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRunCopyrightScan = async (session: SundayRecordingSubmission, applyAutoDecision: boolean) => {
    setScanningId(session.id);
    setBannerMsg(null);
    const res = await safeFetchJson<{
      ok: boolean;
      report: CopyrightScanReport;
      submission: SundayRecordingSubmission;
      slotSummary?: EventSlotSummary;
      slotWarning?: string;
    }>(`/api/recording-sessions/${encodeURIComponent(session.id)}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applyAutoDecision }),
    });

    if (res.ok && res.data?.submission) {
      setSubmissions((prev) =>
        prev.map((s) => (s.id === session.id ? res.data!.submission : s))
      );
      if (res.data.slotSummary) {
        setSlotSummaries((prev) => ({
          ...prev,
          [res.data!.slotSummary!.sessionDate]: res.data!.slotSummary!,
        }));
      }
      const rep = res.data.report;
      if (res.data.slotWarning) {
        setBannerMsg({ type: 'err', text: `Copyright scan clear, but: ${res.data.slotWarning}` });
      } else if (rep.autoDecisionApplied === 'approved') {
        setBannerMsg({
          type: 'ok',
          text: `Copyright CLEAR (${rep.confidence}%) — Auto-approved into ${res.data.submission.sundayTimeSlot} & emailed ${session.singerEmail} from sales@showdrive.ca!`,
        });
      } else if (rep.autoDecisionApplied === 'denied') {
        setBannerMsg({
          type: 'err',
          text: `Copyright INFRINGEMENT DETECTED (${rep.confidence}%) — Auto-denied & emailed ${session.singerEmail} from sales@showdrive.ca.`,
        });
      } else {
        setBannerMsg({
          type: rep.verdict === 'clear' ? 'ok' : 'err',
          text: `Scan complete: ${rep.verdict.replace(/_/g, ' ').toUpperCase()} (${rep.confidence}% confidence).`,
        });
      }
    } else {
      setBannerMsg({ type: 'err', text: res.error || 'Copyright scan failed.' });
    }
    setScanningId(null);
  };

  const handleReviewDecision = async (
    session: SundayRecordingSubmission,
    decision: 'approved' | 'denied' | 'changes_requested'
  ) => {
    setBusyAction(true);
    setBannerMsg(null);
    const res = await safeFetchJson<{
      ok: boolean;
      submission: SundayRecordingSubmission;
      slotSummary?: EventSlotSummary;
    }>(`/api/recording-sessions/${encodeURIComponent(session.id)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        sundayTimeSlot: slotInput.trim() || undefined,
        hostNote: hostNoteInput.trim(),
        sendEmail: true,
      }),
    });
    if (res.ok && res.data?.submission) {
      setSubmissions((prev) =>
        prev.map((s) => (s.id === session.id ? res.data!.submission : s))
      );
      if (res.data.slotSummary) {
        setSlotSummaries((prev) => ({
          ...prev,
          [res.data!.slotSummary!.sessionDate]: res.data!.slotSummary!,
        }));
      }
      setHostNoteInput('');
      setSlotInput('');
      setBannerMsg({
        type: decision === 'denied' ? 'err' : 'ok',
        text:
          decision === 'approved'
            ? `Approved "${session.songTitle}" (${res.data.submission.sundayTimeSlot}) & emailed via sales@showdrive.ca!`
            : decision === 'denied'
            ? `Declined "${session.songTitle}" & informed ${session.singerEmail} via sales@showdrive.ca.`
            : `Requested changes for "${session.songTitle}" via sales@showdrive.ca.`,
      });
    } else {
      setBannerMsg({ type: 'err', text: res.error || 'Review update failed.' });
    }
    setBusyAction(false);
  };

  const handleSendSalesMessage = async (session: SundayRecordingSubmission) => {
    if (!msgSubject.trim() || !msgBody.trim()) {
      setBannerMsg({ type: 'err', text: 'Enter a subject and message before sending.' });
      return;
    }
    setBusyAction(true);
    setBannerMsg(null);
    const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/message`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: msgSubject.trim(),
          message: msgBody.trim(),
        }),
      }
    );
    if (res.ok && res.data?.submission) {
      setSubmissions((prev) =>
        prev.map((s) => (s.id === session.id ? res.data!.submission : s))
      );
      setMsgSubject('');
      setMsgBody('');
      setBannerMsg({
        type: 'ok',
        text: `Message sent from sales@showdrive.ca to ${session.singerEmail}.`,
      });
    } else {
      setBannerMsg({ type: 'err', text: res.error || 'Could not send email.' });
    }
    setBusyAction(false);
  };

  const handleSavePricingAndSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setBannerMsg(null);
    const res = await safeFetchJson<{ ok: boolean; pricing: RecordingSessionPricing }>(
      '/api/recording-sessions/pricing',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          oneShotFeeCents: Math.round(Number(editOneShotDollars || 20) * 100),
          retakeFeeCents: Math.round(Number(editRetakeDollars || 10) * 100),
          extraTakeFeeCents: Math.round(Number(editExtraTakeDollars || 30) * 100),
          videoAddonFeeCents: Math.round(Number(editVideoAddonDollars || 15) * 100),
          currency: editCurrency,
          venueInstructions: editInstructions,
          autoScanOnSubmit: editAutoScanOnSubmit,
          autoApproveOnClear: editAutoApproveOnClear,
          autoDenyOnInfringement: editAutoDenyOnInfringement,
          eventStartTime: editStartTime,
          eventDurationMinutes: editEventDurationMin,
          slotDurationMinutes: editSlotDurationMin,
          breakBetweenSetsMinutes: editBreakBetweenMin,
          maxSlots: editMaxSlots,
        }),
      }
    );
    try {
      localStorage.setItem('showdrive_jam_show_packages', JSON.stringify(showPackages));
    } catch {}
    if (res.ok && res.data?.pricing) {
      setPricing(res.data.pricing);
      setBannerMsg({
        type: 'ok',
        text: 'Saved take-tier pricing, full-show jam packages, event slots, and copyright auto-rules!',
      });
      void loadHostSessions();
    } else {
      setBannerMsg({ type: 'err', text: res.error || 'Failed to save settings.' });
    }
    setBusyAction(false);
  };

  const handlePreviewWav = async (session: SundayRecordingSubmission) => {
    if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
    const blob = await fetchAuthorizedBlob(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/media/wav`
    );
    if (!blob) {
      setBannerMsg({ type: 'err', text: 'No .wav backing track uploaded for this submission.' });
      return;
    }
    setPreviewAudioUrl(URL.createObjectURL(blob));
  };

  const handleLoadToDeckA = async (session: SundayRecordingSubmission) => {
    const blob = await fetchAuthorizedBlob(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/media/wav`
    );
    if (!blob) {
      setBannerMsg({ type: 'err', text: 'Backing .wav file unavailable.' });
      return;
    }
    const url = URL.createObjectURL(blob);
    if (onLoadTrackToDeckA) {
      onLoadTrackToDeckA({
        title: `${session.songTitle} (Sunday Original)`,
        artist: session.bandName,
        streamUrl: url,
        lyrics: session.lyrics,
      });
    } else {
      window.dispatchEvent(
        new CustomEvent('showdrive:load-deck', {
          detail: {
            deck: 'A',
            track: {
              id: `sunday_${session.id}`,
              title: `${session.songTitle} (Sunday Original)`,
              artist: session.bandName,
              source: 'local',
              streamUrl: url,
              durationSec: 210,
            },
          },
        })
      );
    }
    setBannerMsg({ type: 'ok', text: `Loaded "${session.songTitle}" original .wav onto Deck A!` });
  };

  const handleOpenProof = async (session: SundayRecordingSubmission) => {
    const blob = await fetchAuthorizedBlob(
      `/api/recording-sessions/${encodeURIComponent(session.id)}/media/proof`
    );
    if (!blob) {
      setBannerMsg({ type: 'err', text: 'No proof attachment uploaded.' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = session.proofOriginalName || 'proof-of-ownership';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleUploadDawWavInVideoStudio = async (file: File) => {
    setIsDecodingVideoStudioWav(true);
    setAutoSyncSummary(null);
    try {
      const ctx = getAudioCtx();
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      stopLiveTake();
      stopMixPlayback();
      setBackingBuffer(decoded);
      setBackingPeaks(extractWaveformPeaks(decoded, 240));
      setVocalBuffer(null);
      setVocalPeaks([]);
      setBackingGain(1.0);
      setTrimStartSec(0);
      setTrimEndSec(decoded.duration);
      setUploadedWavName(file.name);
      setBannerMsg({
        type: 'ok',
        text: phoneVideoUrl
          ? `Loaded DAW master "${file.name}" (${formatSec(decoded.duration)}). Click "Auto-Sync Audio & Video" below to align it with your video!`
          : `Loaded DAW master "${file.name}" (${formatSec(decoded.duration)}). Now import a video file, paste a video URL, or wait for the phone clip.`,
      });
    } catch {
      setBannerMsg({
        type: 'err',
        text: 'Could not decode audio file. Please upload a standard .WAV, .MP3, .FLAC, or .M4A export from your DAW.',
      });
    } finally {
      setIsDecodingVideoStudioWav(false);
    }
  };

  const handleLoadVideoUrlInVideoStudio = () => {
    const trimmed = videoUrlInput.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setBannerMsg({ type: 'err', text: 'Enter a valid http:// or https:// direct video URL (.mp4, .webm, .mov).' });
        return;
      }
      if (phoneVideoUrl && phoneVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(phoneVideoUrl);
      }
      setPhoneVideoUrl(parsed.toString());
      setVideoInputs((prev) => prev.map((v) => ({ ...v, active: false })));
      setAutoSyncSummary(null);
      setBannerMsg({
        type: 'ok',
        text: 'Loaded Video URL into Video Studio. Click "Auto-Sync Audio & Video" or "TEST LIP-SYNC" to preview alignment.',
      });
    } catch {
      setBannerMsg({ type: 'err', text: 'Invalid video URL. Paste a direct link to an .mp4, .webm, or .mov video.' });
    }
  };

  const handleRunWaveformAutoSync = async () => {
    const primaryAudio =
      backingBuffer ||
      vocalBuffer ||
      audioInputs.find((ch) => Boolean(ch.recordedBuffer))?.recordedBuffer ||
      null;
    if (!primaryAudio) {
      setBannerMsg({
        type: 'err',
        text: 'Upload your DAW .WAV audio file first before running Auto-Sync.',
      });
      return;
    }
    if (!phoneVideoUrl) {
      setBannerMsg({
        type: 'err',
        text: 'Import a video file, paste a video URL, or wait for the singer phone clip before running Auto-Sync.',
      });
      return;
    }

    setIsAutoSyncingWaveform(true);
    setAutoSyncSummary(null);
    try {
      const result = await autoAlignDawAudioWithVideoUrl(primaryAudio, phoneVideoUrl, {
        maxOffsetMs: 30000,
      });
      setVideoOffsetMs(result.offsetMs);
      const sign = result.offsetMs >= 0 ? '+' : '';
      const summary = `Auto-aligned ${sign}${result.offsetMs} ms (${result.confidencePct}% waveform match)`;
      setAutoSyncSummary(summary);
      setBannerMsg({
        type: 'ok',
        text: `${summary}. Click "TEST LIP-SYNC" to verify, then fine-tune with ±25ms if needed.`,
      });
    } catch (err: any) {
      setBannerMsg({
        type: 'err',
        text: err?.message || 'Could not auto-align audio and video waveforms. Adjust the sync offset manually.',
      });
    } finally {
      setIsAutoSyncingWaveform(false);
    }
  };

  const filteredSubmissions = submissions.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  const pendingCount = submissions.filter((s) => s.status === 'pending_review').length;
  const activeSlotSummary =
    (selectedSession && slotSummaries[selectedSession.sessionDate]) ||
    slotSummaries[scheduleDatePreview] ||
    null;

  return (
    <div className="h-full flex flex-col bg-[#070a10] text-slate-100 overflow-hidden">
      {/* Compact Studio Header Bar */}
      <div className="shrink-0 px-3 py-2 bg-[#0c111b] border-b border-slate-800/90 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Disc3 className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-black uppercase tracking-wider text-white">
            Sunday Original Sessions &amp; Mini-DAW
          </span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black">
              {pendingCount} Pending
            </span>
          )}
          {activeSlotSummary && (
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300">
              {activeSlotSummary.bookedCount}/{activeSlotSummary.maxSlots} Slots ({activeSlotSummary.sessionDate})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              const next = !jamModeActive;
              setJamModeActive(next);
              if (next) {
                setViewMode('daw');
                if (recordingPackage === 'single_song') {
                  selectRecordingPackage('jam_15');
                }
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1 border ${
              jamModeActive
                ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 border-amber-200 shadow'
                : 'bg-slate-900 border-amber-500/40 text-amber-300 hover:bg-amber-950/40'
            }`}
            title="Switch into Free Multi-Input Jam & Full Live Show Recording Mode"
          >
            <Guitar className="w-3 h-3" />
            {jamModeActive ? 'Live Jam ON' : 'Live Jam Mode'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('queue')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition ${
              viewMode === 'queue'
                ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Approval &amp; Scan ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('daw');
              if (selectedSession && !jamModeActive && !backingBuffer) {
                void loadSessionIntoDaw(selectedSession);
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1 ${
              viewMode === 'daw'
                ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sliders className="w-3 h-3" />
            Jam &amp; Mini-DAW
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('external_daw');
              if (selectedSession && !jamModeActive && !backingBuffer) {
                void loadSessionIntoDaw(selectedSession);
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1 whitespace-nowrap ${
              viewMode === 'external_daw'
                ? 'bg-indigo-500/25 border border-indigo-400/70 text-indigo-100'
                : 'bg-slate-900 border border-slate-800 text-indigo-300/90 hover:text-white'
            }`}
            title="Upload a finished .WAV master from Mixcraft / any DAW, or capture audio + multi-cam locked together through OBS Studio"
          >
            <Cable className="w-3 h-3" />
            DAW .WAV &amp; OBS Sync
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('video_studio');
              if (selectedSession && !backingBuffer && !phoneVideoUrl) {
                void loadSessionIntoDaw(selectedSession);
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1 ${
              viewMode === 'video_studio'
                ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Combine synced phone video + ShowDrive studio audio, inspect lip-sync & approve link delivery"
          >
            <Film className="w-3 h-3" />
            Video Studio
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pricing')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition flex items-center gap-1 ${
              viewMode === 'pricing'
                ? 'bg-slate-700 text-white'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Event Slots, Set Changeover Timing, Take Tiers & Auto-Scan Rules"
          >
            <Settings className="w-3.5 h-3.5" />
            Slots &amp; Tiers
          </button>
          <button
            type="button"
            onClick={() => setViewMode('payouts')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition flex items-center gap-1 whitespace-nowrap ${
              viewMode === 'payouts'
                ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                : 'bg-slate-900 border border-slate-800 text-emerald-300/90 hover:text-emerald-200'
            }`}
            title="Stripe Connect Express Onboarding, Custom Engineering Fees (Prod + 30% + Your Fee) & Escrow Payouts"
          >
            <Wallet className="w-3.5 h-3.5" />
            Engineer Payouts
          </button>
          <button
            type="button"
            onClick={() => void loadHostSessions()}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-cyan-300 cursor-pointer"
            title="Refresh Submissions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {trialRecordingLockMsg && (
        <div className="shrink-0 mx-3 mt-2 px-3 py-2 rounded-xl bg-amber-950/55 border border-amber-500/45 text-amber-100 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="leading-snug">{trialRecordingLockMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenSubscriptionModal && (
              <button
                type="button"
                onClick={onOpenSubscriptionModal}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
              >
                Pay Cost of Use or Subscribe
              </button>
            )}
            <button
              type="button"
              onClick={() => setTrialRecordingLockMsg(null)}
              className="px-2 py-1 rounded-lg bg-neutral-900/70 hover:bg-neutral-800 text-neutral-300 text-[11px] cursor-pointer"
            >
              Keep Locked
            </button>
          </div>
        </div>
      )}

      {bannerMsg && (
        <div
          className={`shrink-0 mx-3 mt-2 px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-2 ${
            bannerMsg.type === 'ok'
              ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/70 border border-red-500/40 text-red-200'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* VIEW 1: HOST APPROVAL QUEUE, COPYRIGHT SCANNER & sales@showdrive.ca MESSAGING */}
      {viewMode === 'queue' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
          {/* Left: Submission Roster */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-[#0b0f18] rounded-2xl border border-slate-800/80 overflow-hidden">
            <div className="shrink-0 p-2 border-b border-slate-800/80 flex items-center gap-1 flex-wrap">
              {(['all', 'pending_review', 'approved', 'denied', 'delivered'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStatusFilter(f)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                    statusFilter === f
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f === 'pending_review' ? 'Pending' : f}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredSubmissions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No Sunday original song submissions yet. Artists submit via the Singer Portal&apos;s &ldquo;Sunday Studio&rdquo; tab one week before the show.
                </div>
              ) : (
                filteredSubmissions.map((sub) => {
                  const active = selectedSession?.id === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedId(sub.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                        active
                          ? 'bg-cyan-950/40 border-cyan-400/60'
                          : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-white truncate">{sub.songTitle}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                            sub.status === 'delivered'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : sub.status === 'approved'
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : sub.status === 'denied'
                              ? 'bg-red-600/25 text-red-300'
                              : sub.status === 'changes_requested'
                              ? 'bg-orange-500/20 text-orange-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {sub.status === 'pending_review'
                            ? 'Pending'
                            : sub.status === 'changes_requested'
                            ? 'Changes'
                            : sub.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {sub.bandName} • {sub.singerName}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                        <span>
                          Sun {sub.sessionDate}
                          {sub.sundayTimeSlot ? ` · ${sub.sundayTimeSlot}` : ''}
                        </span>
                        <span className="font-mono text-amber-300">
                          Take #{sub.takesUsed || 1} · {formatMoney(sub.totalBilledCents ?? sub.feeCents, sub.currency)}
                        </span>
                      </div>
                      {sub.copyrightScan && (
                        <div className="mt-1 flex items-center gap-1 text-[10px]">
                          {sub.copyrightScan.verdict === 'clear' ? (
                            <span className="text-emerald-400 font-bold">
                              ✓ Scan Clear ({sub.copyrightScan.confidence}%)
                            </span>
                          ) : sub.copyrightScan.verdict === 'infringement_detected' ? (
                            <span className="text-red-400 font-bold">
                              ✕ Copyright Flagged ({sub.copyrightScan.confidence}%)
                            </span>
                          ) : (
                            <span className="text-amber-300 font-bold">
                              ! Needs Review ({sub.copyrightScan.confidence}%)
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Selected Submission Inspector, Copyright Scanner, Approval & Emailer */}
          <div className="lg:col-span-7 flex flex-col min-h-0 bg-[#0b0f18] rounded-2xl border border-slate-800/80 overflow-y-auto p-3 space-y-2.5">
            {!selectedSession ? (
              <div className="m-auto text-center text-xs text-slate-500 p-6">
                Select an artist submission on the left to scan for copyright infringement, approve or deny via sales@showdrive.ca, or open in the Internal Mini-DAW.
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2 flex-wrap border-b border-slate-800/80 pb-2">
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-2">
                      <span>{selectedSession.songTitle}</span>
                      <span className="text-xs font-semibold text-cyan-300">by {selectedSession.bandName}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Singer: <strong className="text-slate-200">{selectedSession.singerName}</strong> ({selectedSession.singerEmail}) • Sun {selectedSession.sessionDate}
                      {selectedSession.sundayTimeSlot ? ` • Slot: ${selectedSession.sundayTimeSlot}` : ''}
                      {selectedSession.checkInCode ? ` • Code: ${selectedSession.checkInCode}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handleLoadToDeckA(selectedSession)}
                      disabled={!selectedSession.hasWavFile}
                      className="px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-200 text-[11px] font-black cursor-pointer disabled:opacity-40"
                    >
                      Load .WAV → Deck A
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('daw');
                        void loadSessionIntoDaw(selectedSession);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[11px] shadow cursor-pointer flex items-center gap-1"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      Open in Mini-DAW
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('video_studio');
                        void loadSessionIntoDaw(selectedSession);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 font-black text-[11px] cursor-pointer flex items-center gap-1"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Video Studio
                    </button>
                  </div>
                </div>

                {/* COPYRIGHT INFRINGEMENT SCANNER PANEL */}
                <div className="p-2.5 rounded-xl bg-gradient-to-r from-[#0c1627] to-[#111524] border border-cyan-500/35 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <ScanSearch className="w-4 h-4 text-amber-300" />
                      <span>Copyright Infringement Scanner &amp; Auto-Decision</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={scanningId === selectedSession.id}
                        onClick={() => void handleRunCopyrightScan(selectedSession, true)}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[11px] shadow flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ScanSearch className={`w-3.5 h-3.5 text-cyan-800 ${scanningId === selectedSession.id ? 'animate-spin' : ''}`} />
                        <span>
                          {scanningId === selectedSession.id
                            ? 'Scanning Lyrics & Catalog...'
                            : 'Scan & Auto-Approve / Deny'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={scanningId === selectedSession.id}
                        onClick={() => void handleRunCopyrightScan(selectedSession, false)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        title="Scan using your saved auto-rules from Slots & Tiers"
                      >
                        Scan Only
                      </button>
                    </div>
                  </div>

                  {/* TWO-PARTY RECORDING SERVICES AGREEMENT (PERFORMER + ENGINEER SIGN-OFF) */}
                  {selectedSession.serviceAgreement && (
                    <div
                      className={`p-3 rounded-xl border text-xs space-y-2 ${
                        selectedSession.serviceAgreement.status === 'fully_executed'
                          ? 'bg-emerald-950/30 border-emerald-500/40'
                          : 'bg-amber-950/30 border-amber-500/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Two-Party Recording Agreement</span>
                          <span className="font-mono text-[10px] text-slate-400">
                            #{selectedSession.serviceAgreement.agreementHash}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            selectedSession.serviceAgreement.status === 'fully_executed'
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {selectedSession.serviceAgreement.status === 'fully_executed'
                            ? 'Fully Executed (Both Signed)'
                            : 'Awaiting Engineer Countersign'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                          <span className="text-[10px] text-slate-400 block">Performer / Band Signed</span>
                          <span className="font-semibold text-white block">
                            {selectedSession.serviceAgreement.performerSignedName}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(selectedSession.serviceAgreement.performerSignedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                          <span className="text-[10px] text-slate-400 block">Engineer Countersignature</span>
                          {selectedSession.serviceAgreement.engineerCountersignedName ? (
                            <>
                              <span className="font-semibold text-emerald-300 block">
                                {selectedSession.serviceAgreement.engineerCountersignedName}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {selectedSession.serviceAgreement.engineerCountersignedAt
                                  ? new Date(selectedSession.serviceAgreement.engineerCountersignedAt).toLocaleString()
                                  : ''}
                              </span>
                            </>
                          ) : (
                            <span className="text-amber-300 font-medium">Pending your sign-off</span>
                          )}
                        </div>
                      </div>

                      {selectedSession.serviceAgreement.status !== 'fully_executed' && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                          <input
                            type="text"
                            value={
                              engineerSignName ||
                              pricing.engineerAccount?.engineerDisplayName ||
                              ''
                            }
                            onChange={(e) => setEngineerSignName(e.target.value)}
                            placeholder="Type your legal / engineer name to countersign"
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={countersigningId === selectedSession.id}
                            onClick={() => void handleCountersignAgreement(selectedSession)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {countersigningId === selectedSession.id
                              ? 'Signing…'
                              : 'Countersign Agreement'}
                          </button>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setShowAgreementClauses((v) => !v)}
                          className="text-[11px] text-cyan-300 hover:text-cyan-200 underline underline-offset-2 cursor-pointer"
                        >
                          {showAgreementClauses ? 'Hide Contract Clauses' : 'View Full Signed Clauses'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSignedAgreement(selectedSession)}
                          className="text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download Copy</span>
                        </button>
                      </div>

                      {showAgreementClauses && (
                        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-300 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                          {selectedSession.serviceAgreement.clauses.map((clause, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {clause}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}

                  {selectedSession.copyrightScan ? (
                    <div
                      className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                        selectedSession.copyrightScan.verdict === 'clear'
                          ? 'bg-emerald-950/40 border-emerald-500/40'
                          : selectedSession.copyrightScan.verdict === 'infringement_detected'
                          ? 'bg-red-950/50 border-red-500/50'
                          : 'bg-amber-950/40 border-amber-500/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="font-black flex items-center gap-1.5">
                          {selectedSession.copyrightScan.verdict === 'clear' ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <ShieldAlert className="w-4 h-4 text-red-400" />
                          )}
                          <span className="uppercase">
                            {selectedSession.copyrightScan.verdict === 'clear'
                              ? 'Originality Clear'
                              : selectedSession.copyrightScan.verdict === 'infringement_detected'
                              ? 'Copyright Infringement Detected'
                              : 'Manual Review Recommended'}
                          </span>
                          <span className="font-mono text-[10px] opacity-80">
                            ({selectedSession.copyrightScan.confidence}% confidence)
                          </span>
                        </div>
                        {selectedSession.copyrightScan.autoDecisionApplied &&
                          selectedSession.copyrightScan.autoDecisionApplied !== 'none' && (
                            <span className="px-2 py-0.5 rounded bg-black/40 text-[10px] font-bold uppercase text-cyan-200">
                              Auto-{selectedSession.copyrightScan.autoDecisionApplied} &amp; Emailed
                            </span>
                          )}
                      </div>

                      <p className="text-[11px] text-slate-200 leading-snug">
                        {selectedSession.copyrightScan.summary}
                      </p>

                      {selectedSession.copyrightScan.matchedTrackTitle && (
                        <div className="text-[11px] text-red-200 font-semibold">
                          Matched Commercial Work: &ldquo;{selectedSession.copyrightScan.matchedTrackTitle}&rdquo;
                          {selectedSession.copyrightScan.matchedRightsHolder
                            ? ` — ${selectedSession.copyrightScan.matchedRightsHolder}`
                            : ''}
                        </div>
                      )}

                      {selectedSession.copyrightScan.flags.length > 0 && (
                        <ul className="list-disc pl-4 text-[10px] text-slate-300 space-y-0.5">
                          {selectedSession.copyrightScan.flags.map((flag, i) => (
                            <li key={i}>{flag}</li>
                          ))}
                        </ul>
                      )}

                      {selectedSession.copyrightScan.sources.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1 border-t border-white/10">
                          {selectedSession.copyrightScan.sources.map((src, i) => (
                            <a
                              key={i}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-cyan-300 hover:underline inline-flex items-center gap-0.5"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                              {src.title || 'Source'}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      Not scanned yet. Click <strong>Scan &amp; Auto-Approve / Deny</strong> to check lyrics &amp; title against copyrighted songs and automatically email the artist from sales@showdrive.ca.
                    </div>
                  )}
                </div>

                {/* Proof of Ownership & Audio Preview */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-emerald-500/25 space-y-1">
                    <div className="text-[10px] font-black uppercase text-emerald-300 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Singer Opt-In &amp; Ownership Proof
                    </div>
                    <div className="text-[11px] text-slate-300">
                      • Singer Opt-In: <span className="text-emerald-300 font-bold">Verified</span> • Takes:{' '}
                      <span className="text-amber-300 font-mono font-bold">
                        {selectedSession.takesUsed || 1} ({formatMoney(selectedSession.totalBilledCents ?? selectedSession.feeCents, selectedSession.currency)})
                      </span>
                    </div>
                    {selectedSession.ownershipRegistrationId && (
                      <div className="text-[11px] text-amber-200 font-mono">
                        ID: {selectedSession.ownershipRegistrationId}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 leading-snug">
                      {selectedSession.proofOfOwnershipText || 'No additional notes provided.'}
                    </p>
                    {selectedSession.hasProofFile && (
                      <button
                        type="button"
                        onClick={() => void handleOpenProof(selectedSession)}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 hover:underline cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Download Proof ({selectedSession.proofOriginalName})
                      </button>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-cyan-300">
                        Backing Track &amp; Lyrics
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setShowLyricsModalId(
                            showLyricsModalId === selectedSession.id ? null : selectedSession.id
                          )
                        }
                        className="text-[10px] font-bold text-amber-300 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <FileText className="w-3 h-3" />
                        {showLyricsModalId === selectedSession.id ? 'Hide Lyrics' : 'Read Lyrics'}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePreviewWav(selectedSession)}
                        disabled={!selectedSession.hasWavFile}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Preview .WAV
                      </button>
                      <span className="text-[10px] text-slate-400 truncate">
                        {selectedSession.wavOriginalName || 'No .wav attached'}
                      </span>
                    </div>
                    {previewAudioUrl && (
                      <audio src={previewAudioUrl} controls className="w-full h-8" />
                    )}
                    <div className="text-[10px] text-slate-400 flex items-center justify-between">
                      <span>
                        Phone Video:{' '}
                        {selectedSession.hasPhoneVideo
                          ? '✅ Synced'
                          : selectedSession.format === 'audio_video'
                          ? '⏳ Awaiting Singer'
                          : 'Audio Only'}
                      </span>
                      {selectedSession.downloadUrl && (
                        <a
                          href={`${selectedSession.downloadUrl}&download=1`}
                          className="text-emerald-300 font-bold hover:underline flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> Master
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {showLyricsModalId === selectedSession.id && (
                  <pre className="p-3 rounded-xl bg-black/70 border border-amber-500/30 text-[11px] text-slate-200 whitespace-pre-wrap font-mono max-h-40 overflow-y-auto">
                    {selectedSession.lyrics}
                  </pre>
                )}

                {/* Manual Host Decision Bar (Auto-assigns next open schedule slot if left blank) */}
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-cyan-400" />
                    Manual Override &amp; Notify via sales@showdrive.ca
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={slotInput}
                      onChange={(e) => setSlotInput(e.target.value)}
                      placeholder="Slot (blank = auto next open)"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="text"
                      value={hostNoteInput}
                      onChange={(e) => setHostNoteInput(e.target.value)}
                      placeholder="Optional arrival / decision note..."
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleReviewDecision(selectedSession, 'approved')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve &amp; Email Slot
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleReviewDecision(selectedSession, 'denied')}
                      className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Deny (Copyright) &amp; Email
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleReviewDecision(selectedSession, 'changes_requested')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Request Changes
                    </button>
                  </div>
                </div>

                {/* Direct Follow-Up Message from sales@showdrive.ca */}
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Direct Message from sales@showdrive.ca → {selectedSession.singerEmail}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={msgSubject}
                      onChange={(e) => setMsgSubject(e.target.value)}
                      placeholder="Subject"
                      className="sm:w-2/5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder="Message to artist..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleSendSalesMessage(selectedSession)}
                      className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: INTERNAL MINI-DAW & COMPLETE JAM SESSION MULTI-TRACK RECORDER */}
      {viewMode === 'daw' && (
        <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2 overflow-y-auto">
          {!selectedSession && !jamModeActive ? (
            <div className="m-auto text-center space-y-3 p-6 max-w-md">
              <div className="text-xs text-slate-400">
                Select an approved Sunday Session from the Approval Queue, OR start an instant multi-input Live Band Jam / Full Show Recording right now.
              </div>
              <button
                type="button"
                onClick={() => {
                  setJamModeActive(true);
                  selectRecordingPackage('jam_15');
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Guitar className="w-4 h-4 text-cyan-800" />
                Start Live Band Jam / Full Show Recording
              </button>
            </div>
          ) : (
            <>
              {/* DAW Session Bar, Recording Time Limit, Package Estimator & Brushed-Chrome Hardware Transport */}
              <div className="shrink-0 p-2.5 rounded-2xl bg-[#0c111b] border border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {jamModeActive ? (
                        <input
                          type="text"
                          value={jamTitle}
                          onChange={(e) => setJamTitle(e.target.value)}
                          className="px-2 py-0.5 rounded-lg bg-slate-950 border border-amber-500/40 text-xs font-black text-amber-200 focus:outline-none focus:border-amber-300"
                          placeholder="Live Band Jam Title"
                        />
                      ) : (
                        <span className="text-xs font-black text-white truncate">
                          {selectedSession!.bandName} — {selectedSession!.songTitle}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-black uppercase">
                        {jamModeActive
                          ? `Jam Studio (${audioInputs.filter((a) => a.armed).length} Armed)`
                          : selectedSession!.format === 'audio_video'
                          ? 'Audio + Phone Video'
                          : 'Studio WAV'}
                      </span>

                      {/* Live Recording Time Limit & Show Package Selector */}
                      <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-950 border border-cyan-500/35 text-[10px]">
                        <Timer className="w-3 h-3 text-cyan-400 shrink-0" />
                        <select
                          value={recordingPackage}
                          onChange={(e) =>
                            selectRecordingPackage(e.target.value as RecordingPackageId)
                          }
                          className="bg-transparent text-cyan-200 font-black focus:outline-none cursor-pointer"
                          title="Select Recording Time Limit & Live Show Tier"
                        >
                          <option value="single_song" className="bg-slate-950">
                            Single Song ({showPackages.singleSongMinutes}m cap)
                          </option>
                          <option value="jam_15" className="bg-slate-950">
                            Jam Set ({showPackages.jamSetMinutes}m cap)
                          </option>
                          <option value="half_show_30" className="bg-slate-950">
                            Half Live Show ({showPackages.halfShowMinutes}m cap)
                          </option>
                          <option value="full_show_60" className="bg-slate-950">
                            Full Live Show ({showPackages.fullShowMinutes}m cap)
                          </option>
                          <option value="custom" className="bg-slate-950">
                            Custom Limit
                          </option>
                        </select>
                        {recordingPackage === 'custom' && (
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={Math.max(1, Math.round(recordingLimitSec / 60))}
                            onChange={(e) =>
                              setRecordingLimitSec(
                                Math.max(60, Math.min(10800, (Number(e.target.value) || 10) * 60))
                              )
                            }
                            className="w-11 px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[10px]"
                          />
                        )}
                        <span className="font-mono font-black text-emerald-300 pl-1 border-l border-slate-800">
                          Est. ${activePackageEstimateDollars.toFixed(0)} {pricing.currency}
                        </span>
                      </div>

                      {/* Live Retake Tier Billing Pill (for booked Sunday Original Sessions) */}
                      {selectedSession && !jamModeActive && (
                        <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-950/60 border border-amber-500/40 text-[10px]">
                          <button
                            type="button"
                            disabled={busyAction || (selectedSession.takesUsed || 1) <= 1}
                            onClick={() =>
                              void handleUpdateTakes(
                                selectedSession,
                                Math.max(1, (selectedSession.takesUsed || 1) - 1)
                              )
                            }
                            className="p-0.5 text-amber-300 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Decrease Take Count"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-black text-amber-200 px-1">
                            Take #{selectedSession.takesUsed || 1} •{' '}
                            {formatMoney(
                              selectedSession.totalBilledCents ?? selectedSession.feeCents,
                              selectedSession.currency
                            )}
                          </span>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              void handleUpdateTakes(
                                selectedSession,
                                (selectedSession.takesUsed || 1) + 1
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-200 font-black flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            {(selectedSession.takesUsed || 1) === 1
                              ? `Retake (+$${(pricing.retakeFeeCents / 100).toFixed(0)})`
                              : `Take (+$${(pricing.extraTakeFeeCents / 100).toFixed(0)})`}
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>
                        {dawLoadingAssets
                          ? 'Loading backing track & phone video...'
                          : `Backing: ${backingBuffer ? formatSec(backingBuffer.duration) : 'Optional'} • Inputs: ${audioInputs.length} • Playhead: ${formatSec(playheadSec)}`}
                      </span>
                      {isRecordingTake && (
                        <span
                          className={`font-mono font-black px-1.5 py-0.5 rounded ${
                            recordingLimitSec - liveRecElapsedSec <= 30
                              ? 'bg-red-600/30 text-red-200 animate-pulse'
                              : 'bg-red-950/60 text-red-300'
                          }`}
                        >
                          ● REC {formatSec(liveRecElapsedSec)} / {formatSec(recordingLimitSec)} MAX
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Brushed-Chrome Hardware Transport Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedSession && !jamModeActive && (
                      <button
                        type="button"
                        onClick={() => void loadSessionIntoDaw(selectedSession)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-[11px] font-bold hover:border-cyan-400 cursor-pointer"
                      >
                        Reload Tracks
                      </button>
                    )}

                    {!isRecordingTake ? (
                      <button
                        type="button"
                        onClick={() => void startLiveStageCapture()}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[11px] shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/70 flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600 shadow-sm" />
                        {jamModeActive
                          ? `REC Jam (${audioInputs.filter((c) => c.armed).length} Ch)`
                          : vocalBuffer || audioInputs.some((c) => c.recordedBuffer)
                          ? 'REC Retake'
                          : 'REC Stage'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopLiveTake}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-black text-[11px] flex items-center gap-1.5 animate-pulse cursor-pointer"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        STOP ({formatSec(liveRecElapsedSec)})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={togglePreviewMix}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[11px] shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/70 flex items-center gap-1.5 cursor-pointer"
                    >
                      {isPlayingMix ? (
                        <>
                          <Square className="w-3 h-3 fill-current text-cyan-800" />
                          STOP MIX
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current text-cyan-800" />
                          PREVIEW MIX
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isRendering}
                      onClick={() => void renderAndPublishMaster()}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isRendering
                        ? 'Rendering...'
                        : jamModeActive || !selectedSession
                        ? 'Export Jam Master'
                        : 'Render & Save to Profile'}
                    </button>
                  </div>
                </div>

                {/* HARDWARE PATCHBAY ACTION STRIP: + Input / + Output / + Audio Plug-In / + Video Plug-In */}
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => openPatchbay('inputs')}
                      className="px-2.5 py-1 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow border border-white/70 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-cyan-800" />
                      Input ({audioInputs.length}A / {videoInputs.length}V)
                    </button>
                    <button
                      type="button"
                      onClick={() => openPatchbay('outputs')}
                      className="px-2.5 py-1 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow border border-white/70 flex items-center gap-1 cursor-pointer"
                    >
                      <Speaker className="w-3 h-3 text-amber-800" />
                      + Output ({audioOutputs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => openPatchbay('audio_plugins')}
                      className="px-2.5 py-1 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow border border-white/70 flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3 text-emerald-800" />
                      + Audio Plug-In ({masterAudioPlugins.filter((p) => p.enabled).length + audioInputs.reduce((acc, c) => acc + c.plugins.filter((p) => p.enabled).length, 0)})
                    </button>
                    <button
                      type="button"
                      onClick={() => openPatchbay('video_plugins')}
                      className="px-2.5 py-1 rounded-lg bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[10px] uppercase tracking-wider shadow border border-white/70 flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-fuchsia-800" />
                      + Video Plug-In ({videoPlugins.filter((p) => p.enabled).length})
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Multi-track live jam bus • Auto-stops cleanly at {formatSec(recordingLimitSec)} limit
                  </span>
                </div>
              </div>

              {renderProgressText && (
                <div className="px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold flex items-center gap-2">
                  <Radio className="w-3.5 h-3.5 animate-spin" />
                  <span>{renderProgressText}</span>
                </div>
              )}

              {/* Multi-Track Waveform + Optional Phone Video Monitor + Stage Lyrics */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                <div className="lg:col-span-8 bg-[#0b0f18] rounded-2xl border border-slate-800 p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase">
                    <span className="text-cyan-300">Track 1: Original .WAV Backing</span>
                    <span className="text-amber-300">Track 2: Live Stage Vocal Mic</span>
                    <div className="flex items-center gap-2">
                      <label className="text-slate-300 hover:text-cyan-300 cursor-pointer underline normal-case font-bold">
                        Import Vocal Stem
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const ctx = getAudioCtx();
                              const dec = await ctx.decodeAudioData(await f.arrayBuffer());
                              setVocalBuffer(dec);
                              setVocalPeaks(extractWaveformPeaks(dec, 200));
                              setTrimEndSec((prev) => Math.max(prev, Number(dec.duration.toFixed(2))));
                            } catch {
                              setBannerMsg({ type: 'err', text: 'Unable to decode vocal stem.' });
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="text-slate-300 hover:text-amber-300 cursor-pointer underline normal-case font-bold">
                        Attach Phone Video
                        <input
                          type="file"
                          accept="video/webm,video/mp4,video/quicktime"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (phoneVideoUrl) URL.revokeObjectURL(phoneVideoUrl);
                            setPhoneVideoUrl(URL.createObjectURL(f));
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <canvas
                    ref={waveformCanvasRef}
                    width={760}
                    height={112}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      setPlayheadSec(ratio * totalDurationSec);
                    }}
                    className="w-full h-[112px] rounded-xl border border-slate-800 cursor-crosshair"
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[10px]">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between font-bold text-cyan-300 mb-1">
                        <span>Backing Vol</span>
                        <span>{Math.round(backingGain * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.01}
                        value={backingGain}
                        onChange={(e) => setBackingGain(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between font-bold text-amber-300 mb-1">
                        <span>Vocal Vol</span>
                        <span>{Math.round(vocalGain * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.01}
                        value={vocalGain}
                        onChange={(e) => setVocalGain(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between font-bold text-slate-300 mb-1">
                        <span>Studio Reverb</span>
                        <span>{Math.round(vocalReverbMix * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.6}
                        step={0.01}
                        value={vocalReverbMix}
                        onChange={(e) => setVocalReverbMix(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between">
                      <label className="flex items-center justify-between font-bold text-slate-300 cursor-pointer">
                        <span>Vocal Comp</span>
                        <input
                          type="checkbox"
                          checked={vocalCompressorOn}
                          onChange={(e) => setVocalCompressorOn(e.target.checked)}
                          className="accent-emerald-400"
                        />
                      </label>
                      <label className="flex items-center justify-between text-slate-400 cursor-pointer mt-1">
                        <span>Email Ready</span>
                        <input
                          type="checkbox"
                          checked={emailOnPublish}
                          onChange={(e) => setEmailOnPublish(e.target.checked)}
                          className="accent-cyan-400"
                        />
                      </label>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-slate-300 font-bold mb-1">
                        <span>Vocal Low</span>
                        <span>{vocalLowDb > 0 ? `+${vocalLowDb}` : vocalLowDb}dB</span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={vocalLowDb}
                        onChange={(e) => setVocalLowDb(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-slate-300 font-bold mb-1">
                        <span>Vocal Mid</span>
                        <span>{vocalMidDb > 0 ? `+${vocalMidDb}` : vocalMidDb}dB</span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={vocalMidDb}
                        onChange={(e) => setVocalMidDb(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-slate-300 font-bold mb-1">
                        <span>Vocal High</span>
                        <span>{vocalHighDb > 0 ? `+${vocalHighDb}` : vocalHighDb}dB</span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={vocalHighDb}
                        onChange={(e) => setVocalHighDb(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-cyan-300 font-bold mb-1">
                        <span>Mic Latency</span>
                        <span>{vocalOffsetMs > 0 ? `+${vocalOffsetMs}` : vocalOffsetMs}ms</span>
                      </div>
                      <input
                        type="range"
                        min={-500}
                        max={500}
                        step={5}
                        value={vocalOffsetMs}
                        onChange={(e) => setVocalOffsetMs(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px]">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-slate-300 font-bold mb-1">
                        <span>Trim Start</span>
                        <span>{formatSec(trimStartSec)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, totalDurationSec - 0.5)}
                        step={0.1}
                        value={trimStartSec}
                        onChange={(e) => setTrimStartSec(Number(e.target.value))}
                        className="w-full accent-slate-300"
                      />
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="flex justify-between text-slate-300 font-bold mb-1">
                        <span>Trim End</span>
                        <span>{formatSec(trimEndSec || totalDurationSec)}</span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(totalDurationSec, trimStartSec + 0.5)}
                        max={Math.max(1, totalDurationSec)}
                        step={0.1}
                        value={trimEndSec || totalDurationSec}
                        onChange={(e) => setTrimEndSec(Number(e.target.value))}
                        className="w-full accent-slate-300"
                      />
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-amber-500/25">
                      <div className="flex justify-between text-amber-300 font-bold mb-1">
                        <span>Phone Video Sync</span>
                        <span>{videoOffsetMs > 0 ? `+${videoOffsetMs}` : videoOffsetMs}ms</span>
                      </div>
                      <input
                        type="range"
                        min={-500}
                        max={500}
                        step={10}
                        value={videoOffsetMs}
                        onChange={(e) => setVideoOffsetMs(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>
                  </div>
                  {/* LIVE MULTI-INPUT JAM MIXER STRIP (Rendered for every configured Audio Input) */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase">
                      <span className="text-cyan-300 flex items-center gap-1">
                        <Guitar className="w-3.5 h-3.5" />
                        Multi-Input Jam Mixer ({audioInputs.length} Channels)
                      </span>
                      <button
                        type="button"
                        onClick={() => openPatchbay('inputs')}
                        className="text-amber-300 hover:underline cursor-pointer normal-case font-bold"
                      >
                        + Add Mic / Guitar / Instrument Input
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {audioInputs.map((ch) => (
                        <div
                          key={ch.id}
                          className={`p-2 rounded-xl border text-[10px] space-y-1.5 ${
                            ch.armed
                              ? 'bg-slate-950 border-cyan-500/35'
                              : 'bg-slate-950/60 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-black text-white truncate">{ch.name}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setAudioInputs((prev) =>
                                    prev.map((c) => (c.id === ch.id ? { ...c, armed: !c.armed } : c))
                                  )
                                }
                                className={`px-1.5 py-0.5 rounded font-black cursor-pointer ${
                                  ch.armed ? 'bg-red-600/30 text-red-300' : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                R
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAudioInputs((prev) =>
                                    prev.map((c) => (c.id === ch.id ? { ...c, mute: !c.mute } : c))
                                  )
                                }
                                className={`px-1.5 py-0.5 rounded font-black cursor-pointer ${
                                  ch.mute ? 'bg-amber-600/40 text-amber-200' : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                M
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAudioInputs((prev) =>
                                    prev.map((c) => (c.id === ch.id ? { ...c, solo: !c.solo } : c))
                                  )
                                }
                                className={`px-1.5 py-0.5 rounded font-black cursor-pointer ${
                                  ch.solo ? 'bg-cyan-500/35 text-cyan-200' : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                S
                              </button>
                              <button
                                type="button"
                                onClick={() => openPatchbay('audio_plugins')}
                                className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
                              >
                                FX ({ch.plugins.filter((p) => p.enabled).length})
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min={0}
                              max={2}
                              step={0.05}
                              value={ch.gain}
                              onChange={(e) =>
                                setAudioInputs((prev) =>
                                  prev.map((c) =>
                                    c.id === ch.id ? { ...c, gain: Number(e.target.value) } : c
                                  )
                                )
                              }
                              className="flex-1 accent-cyan-400"
                              title="Channel Volume"
                            />
                            <span className="font-mono text-slate-400 shrink-0">
                              {ch.recordedBuffer ? formatSec(ch.recordedBuffer.duration) : 'Ready'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Panel: Phone Video Monitor + Original Stage Lyrics Prompter */}
                <div className="lg:col-span-4 flex flex-col gap-2">
                  {phoneVideoUrl ? (
                    <div className="bg-[#0b0f18] rounded-2xl border border-amber-500/30 p-2 space-y-1">
                      <div className="text-[10px] font-black uppercase text-amber-300 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Video className="w-3.5 h-3.5" /> Video Feed Synced
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewMode('video_studio')}
                          className="text-cyan-300 hover:underline cursor-pointer"
                        >
                          Open Video Studio →
                        </button>
                      </div>
                      <video
                        ref={phoneVideoElRef}
                        src={phoneVideoUrl}
                        muted
                        playsInline
                        className="w-full aspect-video rounded-xl bg-black object-cover"
                      />
                    </div>
                  ) : (
                    <div className="bg-[#0b0f18] rounded-2xl border border-slate-800 p-3 text-[11px] text-slate-400 flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>
                        {jamModeActive || !selectedSession
                          ? 'Click "+ Input" to add USB stage cameras or screen capture, or attach a phone video clip to mix in Video Studio.'
                          : selectedSession.format === 'audio_video'
                          ? 'Waiting for singer to send phone video from their portal (or use "Attach Phone Video" above).'
                          : 'Audio-Only Studio Session — renders 16-bit PCM .WAV master straight to Singer Profile.'}
                      </span>
                    </div>
                  )}

                  <div className="flex-1 bg-[#0b0f18] rounded-2xl border border-slate-800 p-2.5 flex flex-col min-h-[140px]">
                    <div className="text-[10px] font-black uppercase text-cyan-300 mb-1 flex items-center gap-1">
                      <Mic2 className="w-3.5 h-3.5" />
                      {jamModeActive || !selectedSession
                        ? 'Live Jam Routing Summary'
                        : `Original Stage Lyrics (${selectedSession.songTitle})`}
                    </div>
                    {jamModeActive || !selectedSession ? (
                      <div className="text-[11px] text-slate-300 space-y-1.5">
                        <div>
                          • Active Audio Inputs: <strong className="text-cyan-300">{audioInputs.length}</strong> ({audioInputs.filter((c) => c.armed).length} armed)
                        </div>
                        <div>
                          • Hardware Outputs: <strong className="text-amber-300">{audioOutputs.length}</strong> ({audioOutputs.map((o) => o.name).join(', ')})
                        </div>
                        <div>
                          • Master Audio Plug-Ins:{' '}
                          <strong className="text-emerald-300">
                            {masterAudioPlugins.filter((p) => p.enabled).map((p) => p.name).join(', ') || 'None'}
                          </strong>
                        </div>
                        <div>
                          • Live Video Plug-Ins:{' '}
                          <strong className="text-fuchsia-300">
                            {videoPlugins.filter((p) => p.enabled).map((p) => p.name).join(', ') || 'None'}
                          </strong>
                        </div>
                        <div className="pt-1 text-[10px] text-slate-400">
                          Recording cap: <strong>{formatSec(recordingLimitSec)}</strong> • Estimated package: <strong>${activePackageEstimateDollars.toFixed(0)} {pricing.currency}</strong>
                        </div>
                      </div>
                    ) : (
                      <pre className="flex-1 text-[11px] text-slate-200 whitespace-pre-wrap font-mono overflow-y-auto max-h-48 pr-1 leading-relaxed">
                        {selectedSession.lyrics}
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 2B: EXTERNAL DAW BRIDGE (WEB MIDI TRANSPORT SYNC, LOOPBACK BUS ROUTER & MASTER RE-IMPORT) */}
      {viewMode === 'external_daw' && (
        <ExternalDawBridge
          selectedSession={selectedSession}
          jamModeActive={jamModeActive}
          jamTitle={jamTitle}
          backingBuffer={backingBuffer}
          vocalBuffer={vocalBuffer}
          extraStems={audioInputs
            .filter((ch) => Boolean(ch.recordedBuffer))
            .map((ch) => ({
              id: ch.id,
              label: `Track: ${ch.name}`,
              buffer: ch.recordedBuffer!,
              fileName: `${(jamModeActive || !selectedSession
                ? jamTitle || 'ShowDrive-Jam'
                : `${selectedSession.bandName}-${selectedSession.songTitle}`
              )
                .replace(/[^a-zA-Z0-9 _-]/g, '')
                .trim()}-${ch.name.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || ch.id}.wav`,
            }))}
          hasPhoneVideo={Boolean(phoneVideoUrl || selectedSession?.hasPhoneVideo)}
          videoOffsetMs={videoOffsetMs}
          onUpdateVideoOffsetMs={(nextOffset) => setVideoOffsetMs(nextOffset)}
          onStampDawSyncClock={async (dawTakeStartedAtMs) => {
            if (!selectedSession) return;
            const syncRes = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
              `/api/recording-sessions/${encodeURIComponent(selectedSession.id)}/daw-sync`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ dawTakeStartedAtMs }),
              }
            );
            if (syncRes.ok && syncRes.data?.submission) {
              const updated = syncRes.data.submission;
              setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
              if (typeof updated.autoSyncOffsetMs === 'number') {
                setVideoOffsetMs(updated.autoSyncOffsetMs);
              }
              setBannerMsg({
                type: 'ok',
                text: `External DAW start clock stamped for ${updated.bandName} — phone video will auto-align automatically.`,
              });
            }
          }}
          onImportExternalMaster={({ blob, audioBuffer, fileName, latencyOffsetMs, targetView }) => {
            stopLiveTake();
            stopMixPlayback();
            setBackingBuffer(audioBuffer);
            setBackingPeaks(extractWaveformPeaks(audioBuffer, 240));
            setVocalBuffer(null);
            setVocalPeaks([]);
            setBackingGain(1.0);
            setTrimStartSec(0);
            setTrimEndSec(audioBuffer.duration);
            if (latencyOffsetMs !== 0) {
              setVideoOffsetMs((prev) => prev + latencyOffsetMs);
            }
            if (targetView === 'video_studio') {
              if (pendingApprovalUrl) URL.revokeObjectURL(pendingApprovalUrl);
              setPendingApprovalBlob(blob);
              setPendingApprovalUrl(URL.createObjectURL(blob));
              setPendingApprovalFileName(fileName);
              const mb = blob.size / (1024 * 1024);
              if (mb > 38.5) setDeliveryMode('external_link');
              setViewMode('video_studio');
              setBannerMsg({
                type: 'ok',
                text: phoneVideoUrl
                  ? `External DAW master "${fileName}" loaded into Video Studio! Inspect lip-sync and click "Combine & Preview" to merge with phone video.`
                  : `External DAW master "${fileName}" (${mb.toFixed(1)} MB) staged in Video Studio — ready for Host Approval & Client Delivery!`,
              });
            } else {
              setViewMode('daw');
              setBannerMsg({
                type: 'ok',
                text: `External DAW master "${fileName}" loaded into Mini-DAW (${formatSec(audioBuffer.duration)}).`,
              });
            }
          }}
          onNotify={(msg) => setBannerMsg(msg)}
        />
      )}

      {/* VIEW 3: VIDEO STUDIO (AUTO-SYNC, LIVE VIDEO FX PLUG-INS, COMBINE, HOST APPROVAL & LINK DELIVERY) */}
      {viewMode === 'video_studio' && (
        <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2 overflow-y-auto">
          {!selectedSession && !jamModeActive ? (
            <div className="m-auto text-center space-y-3 p-6 max-w-md">
              <div className="text-xs text-slate-400">
                Select an approved Sunday Session from the Approval Queue, or enter Live Jam Mode to connect cameras &amp; live Video FX Plug-Ins.
              </div>
              <button
                type="button"
                onClick={() => setJamModeActive(true)}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Film className="w-4 h-4 text-emerald-800" />
                Open Live Jam Video Studio
              </button>
            </div>
          ) : (
            <>
              {/* Top Video Studio Bar */}
              <div className="shrink-0 p-2.5 rounded-2xl bg-[#0c111b] border border-emerald-500/35 flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Film className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs font-black text-white truncate">
                      Video Studio:{' '}
                      {jamModeActive || !selectedSession
                        ? jamTitle
                        : `${selectedSession.bandName} — ${selectedSession.songTitle}`}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        phoneVideoUrl || videoInputs.some((v) => v.active)
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
                      }`}
                    >
                      {videoInputs.some((v) => v.active)
                        ? 'Live Stage Camera Active'
                        : phoneVideoUrl
                        ? 'Phone Video Synced'
                        : 'Listening for Video Feed...'}
                    </span>
                    {selectedSession && typeof selectedSession.autoSyncOffsetMs === 'number' && (
                      <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/40 text-cyan-200 text-[10px] font-mono">
                        Auto-Sync: {selectedSession.autoSyncOffsetMs >= 0 ? '+' : ''}
                        {selectedSession.autoSyncOffsetMs}ms
                      </span>
                    )}
                    {selectedSession?.videoMasterApprovedByHost && (
                      <span className="px-2 py-0.5 rounded bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 text-[10px] font-black flex items-center gap-1">
                        <CheckCheck className="w-3 h-3" />
                        Host Approved &amp; Linked
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Real-time Video FX Plug-Ins + local browser mastering ($0 cloud transcoding) → Host Preview &amp; Approval → Private or External Cloud Link.
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openPatchbay('inputs')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-amber-500/40 text-amber-200 text-[11px] font-black hover:border-amber-300 cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Camera ({videoInputs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => openPatchbay('video_plugins')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-fuchsia-500/40 text-fuchsia-200 text-[11px] font-black hover:border-fuchsia-300 cursor-pointer flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    + Video Plug-In ({videoPlugins.filter((p) => p.enabled).length})
                  </button>
                  <button
                    type="button"
                    onClick={togglePreviewMix}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-[11px] shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/70 flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPlayingMix ? (
                      <>
                        <Square className="w-3 h-3 fill-current text-cyan-800" />
                        STOP SYNC TEST
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current text-cyan-800" />
                        TEST LIP-SYNC
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isRendering || !activeJamHasTracks}
                    onClick={() => void combineMasterForHostApproval(false)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Wand2 className={`w-3.5 h-3.5 ${isRendering ? 'animate-spin' : ''}`} />
                    {isRendering ? 'Combining...' : '1. Combine for Host Approval'}
                  </button>
                </div>
              </div>

              {renderProgressText && (
                <div className="px-3 py-1.5 rounded-xl bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold flex items-center gap-2">
                  <Radio className="w-3.5 h-3.5 animate-spin" />
                  <span>{renderProgressText}</span>
                </div>
              )}

              {/* 2-Column Video Studio Workspace: Left = Real-Time FX Monitor + Alignment, Right = Stage 2 Host Approval & Link Delivery */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-0">
                {/* Left: Real-Time Video FX Compositor Monitor & Alignment Controls */}
                <div className="lg:col-span-6 bg-[#0b0f18] rounded-2xl border border-slate-800 p-2.5 flex flex-col gap-2">
                  {/* Direct WAV Master + Video File / URL Loader Strip */}
                  <div className="p-2 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <label className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/45 text-emerald-200 text-[10px] font-black cursor-pointer inline-flex items-center gap-1 transition">
                          <Upload className="w-3 h-3" />
                          <span>{isDecodingVideoStudioWav ? 'Loading WAV...' : 'Upload DAW .WAV'}</span>
                          <input
                            type="file"
                            accept=".wav,.mp3,.flac,.m4a,.aiff,.ogg,audio/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadDawWavInVideoStudio(f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <label className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/45 text-cyan-200 text-[10px] font-black cursor-pointer inline-flex items-center gap-1 transition">
                          <Film className="w-3 h-3" />
                          <span>Import Video / OBS File</span>
                          <input
                            type="file"
                            accept="video/webm,video/mp4,video/quicktime,video/x-matroska,video/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              if (phoneVideoUrl && phoneVideoUrl.startsWith('blob:')) {
                                URL.revokeObjectURL(phoneVideoUrl);
                              }
                              setPhoneVideoUrl(URL.createObjectURL(f));
                              setVideoInputs((prev) => prev.map((v) => ({ ...v, active: false })));
                              setAutoSyncSummary(null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {videoInputs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setVideoInputs((prev) => prev.map((v) => ({ ...v, active: false })))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer text-[10px] font-bold"
                          >
                            Use Phone / Uploaded Clip
                          </button>
                        )}
                      </div>
                      {uploadedWavName && (
                        <span className="text-[10px] font-mono text-emerald-300 truncate max-w-[200px]" title={uploadedWavName}>
                          WAV: {uploadedWavName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={videoUrlInput}
                        onChange={(e) => setVideoUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleLoadVideoUrlInVideoStudio();
                          }
                        }}
                        placeholder="Or paste direct Video URL (https://.../video.mp4 or .webm)"
                        className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={handleLoadVideoUrlInVideoStudio}
                        disabled={!videoUrlInput.trim()}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-cyan-600/40 border border-slate-700 hover:border-cyan-400/50 text-cyan-200 text-[10px] font-black cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Load URL
                      </button>
                    </div>
                  </div>

                  {/* Hidden synced <video> source element driving the Live FX Canvas */}
                  {phoneVideoUrl && (
                    <video
                      ref={phoneVideoElRef}
                      src={phoneVideoUrl}
                      crossOrigin={phoneVideoUrl.startsWith('blob:') ? undefined : 'anonymous'}
                      muted
                      playsInline
                      className="hidden"
                    />
                  )}

                  {phoneVideoUrl || videoInputs.some((v) => v.active) ? (
                    <div className="relative rounded-xl overflow-hidden bg-black border border-slate-800 aspect-video">
                      <canvas
                        ref={fxPreviewCanvasRef}
                        width={960}
                        height={540}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="aspect-video rounded-xl bg-slate-950 border border-dashed border-slate-700 flex flex-col items-center justify-center text-center p-4 gap-2">
                      <Video className="w-7 h-7 text-slate-600" />
                      <div className="text-xs font-bold text-slate-300">
                        Waiting for Phone Video, OBS Recording, or Video URL
                      </div>
                      <div className="text-[11px] text-slate-500 max-w-sm">
                        Upload your DAW <strong>.WAV</strong> + import your video file (or paste a Video URL) above, then click <strong>Auto-Sync Audio &amp; Video</strong> — even if you started recording at different times.
                      </div>
                    </div>
                  )}

                  {/* Precision Auto-Sync & Nudge Controls */}
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-amber-500/25 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[10px]">
                      <span className="font-black uppercase text-amber-300 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Video-to-Audio Sync Offset (±30s)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isAutoSyncingWaveform || !phoneVideoUrl || !activeJamHasTracks}
                          onClick={() => void handleRunWaveformAutoSync()}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition"
                          title="Automatically aligns your separate DAW .WAV with the video's room mic audio — no need to press Record at the exact same second"
                        >
                          <Wand2 className={`w-3 h-3 ${isAutoSyncingWaveform ? 'animate-spin' : ''}`} />
                          <span>{isAutoSyncingWaveform ? 'Aligning Waveforms...' : 'Auto-Sync Audio & Video'}</span>
                        </button>
                        <span className="font-mono font-black text-white tabular-nums">
                          {videoOffsetMs > 0 ? `+${videoOffsetMs}` : videoOffsetMs} ms
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] leading-snug text-slate-400">
                      {autoSyncSummary ? (
                        <span className="text-emerald-300 font-semibold">{autoSyncSummary}</span>
                      ) : phoneVideoUrl ? (
                        'Click "Auto-Sync Audio & Video" to match your DAW .WAV against the video room audio automatically, or drag to fine-tune during TEST LIP-SYNC.'
                      ) : (
                        'Live camera preview always runs in real time. Once a phone/OBS clip is loaded, Auto-Sync aligns it with your DAW .WAV automatically.'
                      )}
                    </p>
                    <input
                      type="range"
                      min={-30000}
                      max={30000}
                      step={10}
                      value={videoOffsetMs}
                      onChange={(e) => setVideoOffsetMs(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <div className="flex items-center gap-1 flex-wrap">
                        {[-500, -100, -25, 25, 100, 500].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() =>
                              setVideoOffsetMs((v) => Math.max(-30000, Math.min(30000, v + delta)))
                            }
                            className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-200 cursor-pointer"
                          >
                            {delta > 0 ? `+${delta}ms` : `${delta}ms`}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoSyncSummary(null);
                          setVideoOffsetMs(
                            selectedSession && typeof selectedSession.autoSyncOffsetMs === 'number'
                              ? selectedSession.autoSyncOffsetMs
                              : 0
                          );
                        }}
                        className="px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 text-[10px] font-bold cursor-pointer"
                      >
                        Reset (
                        {selectedSession && typeof selectedSession.autoSyncOffsetMs === 'number'
                          ? `${selectedSession.autoSyncOffsetMs >= 0 ? '+' : ''}${selectedSession.autoSyncOffsetMs}ms`
                          : '0ms'}
                        )
                      </button>
                    </div>
                  </div>

                  {/* Framing & Lower Third Toggles */}
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <label className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between cursor-pointer">
                      <span className="font-bold text-slate-300">Portrait Blur Backdrop</span>
                      <input
                        type="checkbox"
                        checked={videoFraming === 'blur_fill'}
                        onChange={(e) => setVideoFraming(e.target.checked ? 'blur_fill' : 'contain')}
                        className="accent-cyan-400"
                      />
                    </label>
                    <label className="p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between cursor-pointer">
                      <span className="font-bold text-slate-300">ShowDrive Lower-Third</span>
                      <input
                        type="checkbox"
                        checked={showLowerThird}
                        onChange={(e) => setShowLowerThird(e.target.checked)}
                        className="accent-amber-400"
                      />
                    </label>
                  </div>
                </div>

                {/* Right: Stage 2 — Host Approval Inspection Player & Low-Cost Link Delivery */}
                <div className="lg:col-span-6 bg-[#0b0f18] rounded-2xl border border-emerald-500/30 p-2.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      2. Host Approval Review &amp; Singer Profile Link Delivery
                    </span>
                    {pendingApprovalUrl && (
                      <a
                        href={pendingApprovalUrl}
                        download={pendingApprovalFileName || 'ShowDrive-Master.webm'}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-200 text-[10px] font-bold flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        Save Local Copy
                      </a>
                    )}
                  </div>

                  {/* Combined Master Preview Player for Host Inspection */}
                  {pendingApprovalUrl ? (
                    <div className="space-y-1">
                      <video
                        src={pendingApprovalUrl}
                        controls
                        className="w-full aspect-video rounded-xl bg-black border border-emerald-500/40"
                      />
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate">{pendingApprovalFileName}</span>
                        <span className="font-mono text-emerald-300 shrink-0">
                          {pendingApprovalBlob
                            ? `${(pendingApprovalBlob.size / (1024 * 1024)).toFixed(1)} MB combined locally`
                            : ''}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-video rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-center p-4 gap-2">
                      <CheckCheck className="w-7 h-7 text-slate-600" />
                      <div className="text-xs font-bold text-slate-300">
                        Combined Master Awaiting Host Render
                      </div>
                      <div className="text-[11px] text-slate-500 max-w-sm">
                        Click <strong>&ldquo;1. Combine for Host Approval&rdquo;</strong> above to merge the phone video and ShowDrive audio locally so you can watch &amp; approve it before sending the link to the singer.
                      </div>
                    </div>
                  )}

                  {/* Link Delivery Mode Switcher: Hosted Private ShowDrive Link vs $0-Storage External Cloud Link */}
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Choose Link Delivery Method (Cost Control)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('hosted')}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                          deliveryMode === 'hosted'
                            ? 'bg-cyan-950/50 border-cyan-400/70 text-white'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-[11px] font-black flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-cyan-300" />
                          Private ShowDrive Link
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Instant 30-day token link (up to 39 MB). Best for Audio WAV &amp; compact 720p videos.
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('external_link')}
                        className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                          deliveryMode === 'external_link'
                            ? 'bg-amber-950/50 border-amber-400/70 text-white'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-[11px] font-black flex items-center gap-1">
                          <Link2 className="w-3 h-3 text-amber-300" />
                          External Cloud Link ($0 Storage)
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Save local HD copy → drop in Google Drive / Dropbox / Unlisted YouTube → paste link.
                        </div>
                      </button>
                    </div>

                    {deliveryMode === 'external_link' && (
                      <div className="space-y-1 pt-1">
                        <label className="block text-[10px] font-bold uppercase text-amber-300">
                          Paste Private Cloud Link (https://...)
                        </label>
                        <input
                          type="url"
                          value={externalLinkInput}
                          onChange={(e) => setExternalLinkInput(e.target.value)}
                          placeholder="https://drive.google.com/file/d/... or https://youtu.be/..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-amber-500/40 text-xs text-white focus:outline-none focus:border-amber-300"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={emailOnPublish}
                          onChange={(e) => setEmailOnPublish(e.target.checked)}
                          className="accent-cyan-400"
                        />
                        <span>Auto-email access link from sales@showdrive.ca</span>
                      </label>

                      <button
                        type="button"
                        disabled={
                          isPublishingApproval ||
                          (deliveryMode === 'hosted' && !pendingApprovalBlob) ||
                          (deliveryMode === 'external_link' && !externalLinkInput.trim())
                        }
                        onClick={() => void approveAndDeliverMaster()}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-black text-xs shadow-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isPublishingApproval
                          ? 'Approving & Publishing...'
                          : 'Host Approve & Deliver Link to Profile'}
                      </button>
                    </div>
                  </div>

                  {/* Active Delivered Link Status (when attached to a Singer Submission) */}
                  {selectedSession && (selectedSession.externalMasterLink || selectedSession.downloadUrl) && (
                    <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/35 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-emerald-200 font-bold truncate">
                        ✓ Live in {selectedSession.singerName}&apos;s Profile
                        {selectedSession.masterExpiresAt && !selectedSession.externalMasterLink
                          ? ` (expires ${new Date(selectedSession.masterExpiresAt).toLocaleDateString()})`
                          : ' (External Cloud Link)'}
                      </span>
                      <a
                        href={
                          selectedSession.externalMasterLink ||
                          `${selectedSession.downloadUrl}&download=1`
                        }
                        target={selectedSession.externalMasterLink ? '_blank' : undefined}
                        rel={selectedSession.externalMasterLink ? 'noopener noreferrer' : undefined}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] shrink-0 flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open Link
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* VIEW 4: EVENT SLOT CALCULATOR, TAKE-TIER PRICING & COPYRIGHT AUTO-RULES */}
      {viewMode === 'pricing' && (
        <form
          onSubmit={handleSavePricingAndSchedule}
          className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-1 lg:grid-cols-12 gap-3"
        >
          {/* Left Column: Take Pricing Tiers + Copyright Auto-Rules */}
          <div className="lg:col-span-7 space-y-3">
            {/* Tiered Take Pricing */}
            <div className="p-3 rounded-2xl bg-[#0b0f18] border border-amber-500/30 space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                Take-Based Recording Pricing Tiers
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    One-Shot (Take 1)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editOneShotDollars}
                    onChange={(e) => setEditOneShotDollars(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Retake #2 (+Add)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editRetakeDollars}
                    onChange={(e) => setEditRetakeDollars(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Take 3+ (Each)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editExtraTakeDollars}
                    onChange={(e) => setEditExtraTakeDollars(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    +Phone Video
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editVideoAddonDollars}
                    onChange={(e) => setEditVideoAddonDollars(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Currency
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Preview: Take 1 = <strong className="text-white">${editOneShotDollars}</strong> → Take 2 ={' '}
                <strong className="text-amber-300">
                  ${(Number(editOneShotDollars || 0) + Number(editRetakeDollars || 0)).toFixed(2)}
                </strong>{' '}
                → Take 3 ={' '}
                <strong className="text-cyan-300">
                  $
                  {(
                    Number(editOneShotDollars || 0) +
                    Number(editRetakeDollars || 0) +
                    Number(editExtraTakeDollars || 0)
                  ).toFixed(2)}
                </strong>{' '}
                (+${editExtraTakeDollars}/extra take)
              </div>
            </div>

            {/* Recording Time Limits & Full Live Show / Band Jam Package Tiers */}
            <div className="p-3 rounded-2xl bg-[#0b0f18] border border-emerald-500/30 space-y-2.5">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Timer className="w-4 h-4" />
                Recording Time Limits &amp; Full Live Show / Band Jam Pricing
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-black text-slate-300 uppercase">Single Song Cap</div>
                  <label className="flex items-center justify-between text-slate-400">
                    Max Min
                    <input
                      type="number"
                      min={2}
                      max={15}
                      value={showPackages.singleSongMinutes}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, singleSongMinutes: Number(e.target.value) || 6 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center justify-between text-slate-400">
                    +Cam $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.extraCamAddonDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({
                          ...p,
                          extraCamAddonDollars: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 font-mono"
                    />
                  </label>
                </div>

                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-black text-cyan-300 uppercase">
                    Jam Set ({showPackages.jamSetMinutes}m)
                  </div>
                  <label className="flex items-center justify-between text-slate-400">
                    Audio $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.jamSetAudioDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, jamSetAudioDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center justify-between text-slate-400">
                    Video $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.jamSetVideoDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, jamSetVideoDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 font-mono"
                    />
                  </label>
                </div>

                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-black text-amber-300 uppercase">
                    Half Show ({showPackages.halfShowMinutes}m)
                  </div>
                  <label className="flex items-center justify-between text-slate-400">
                    Audio $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.halfShowAudioDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, halfShowAudioDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center justify-between text-slate-400">
                    Video $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.halfShowVideoDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, halfShowVideoDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 font-mono"
                    />
                  </label>
                </div>

                <div className="p-2 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-1">
                  <div className="font-black text-emerald-300 uppercase">
                    Full Show ({showPackages.fullShowMinutes}m)
                  </div>
                  <label className="flex items-center justify-between text-slate-400">
                    Audio $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.fullShowAudioDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, fullShowAudioDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                  <label className="flex items-center justify-between text-slate-400">
                    Video $
                    <input
                      type="number"
                      min={0}
                      value={showPackages.fullShowVideoDollars}
                      onChange={(e) =>
                        setShowPackages((p) => ({ ...p, fullShowVideoDollars: Number(e.target.value) || 0 }))
                      }
                      className="w-14 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 font-mono font-bold"
                    />
                  </label>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Full live shows automatically deliver via <strong>External Cloud Link ($0 storage)</strong> after Host Approval, with auto-stop enforced at each package&apos;s minute cap.
              </div>
            </div>

            {/* Event Duration, Changeover Time & Adjustable Recording Slots */}
            <div className="p-3 rounded-2xl bg-[#0b0f18] border border-cyan-500/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  Event Schedule &amp; Adjustable Recording Slots
                </div>
                <button
                  type="button"
                  onClick={() => setEditMaxSlots(liveRecommendedSlots)}
                  className="text-[10px] font-black text-amber-300 hover:underline cursor-pointer"
                >
                  Apply Recommended ({liveRecommendedSlots} slots)
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={editStartTime}
                    onChange={(e) => setEditStartTime(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Event Length (m)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={720}
                    step={15}
                    value={editEventDurationMin}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 180;
                      setEditEventDurationMin(v);
                      setEditMaxSlots(calcRecommendedSlots(v, editSlotDurationMin, editBreakBetweenMin));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Per-Set Slot (m)
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={60}
                    value={editSlotDurationMin}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 10;
                      setEditSlotDurationMin(v);
                      setEditMaxSlots(calcRecommendedSlots(editEventDurationMin, v, editBreakBetweenMin));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Break Between (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={editBreakBetweenMin}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 0;
                      setEditBreakBetweenMin(v);
                      setEditMaxSlots(calcRecommendedSlots(editEventDurationMin, editSlotDurationMin, v));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-cyan-300 mb-1">
                    Max Slots Cap
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={editMaxSlots}
                    onChange={(e) => setEditMaxSlots(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-cyan-950/50 border border-cyan-500/50 text-xs text-white font-mono font-black"
                  />
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Capacity Math: A <strong>{(editEventDurationMin / 60).toFixed(1)} hr</strong> Sunday session with{' '}
                <strong>{editSlotDurationMin}m sets</strong> + <strong>{editBreakBetweenMin}m changeover/DJ break</strong>{' '}
                comfortably fits <strong className="text-cyan-300">{liveRecommendedSlots} recording slots</strong> (currently set to{' '}
                <strong className="text-white">{editMaxSlots}</strong>).
              </div>
            </div>

            {/* Copyright Scanner Automation Rules */}
            <div className="p-3 rounded-2xl bg-[#0b0f18] border border-slate-800 space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-300">
                Copyright Auto-Approve / Auto-Deny Rules (Emails via sales@showdrive.ca)
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAutoScanOnSubmit}
                  onChange={(e) => setEditAutoScanOnSubmit(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>Auto-scan every new artist submission immediately when submitted</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAutoApproveOnClear}
                  onChange={(e) => setEditAutoApproveOnClear(e.target.checked)}
                  className="accent-emerald-400"
                />
                <span>Auto-approve, assign next open time slot &amp; email artist when scan is CLEAR</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editAutoDenyOnInfringement}
                  onChange={(e) => setEditAutoDenyOnInfringement(e.target.checked)}
                  className="accent-red-400"
                />
                <span>Auto-deny &amp; inform artist via sales@showdrive.ca when copyright infringement is detected</span>
              </label>
              <textarea
                rows={2}
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                placeholder="Venue arrival instructions included in approval emails..."
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white mt-1"
              />
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow cursor-pointer disabled:opacity-50"
              >
                Save Slots, Tiers &amp; Auto-Scan Settings
              </button>
            </div>
          </div>

          {/* Right Column: Live Calculated Time-Slot Grid Preview for any Sunday Date */}
          <div className="lg:col-span-5 bg-[#0b0f18] rounded-2xl border border-slate-800 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                Live Sunday Slot Roster
              </span>
              <input
                type="date"
                value={scheduleDatePreview}
                onChange={(e) => setScheduleDatePreview(e.target.value)}
                className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white"
              />
            </div>

            {slotSummaries[scheduleDatePreview] ? (
              <>
                <div className="text-[11px] text-slate-400">
                  Booked:{' '}
                  <strong className="text-white">{slotSummaries[scheduleDatePreview].bookedCount}</strong> /{' '}
                  <strong>{slotSummaries[scheduleDatePreview].maxSlots}</strong> • Open:{' '}
                  <strong className="text-emerald-300">
                    {slotSummaries[scheduleDatePreview].remainingSlots}
                  </strong>
                </div>
                <div className="space-y-1.5 overflow-y-auto max-h-80 pr-1">
                  {slotSummaries[scheduleDatePreview].slots.map((sl) => (
                    <div
                      key={sl.slotIndex}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        sl.bookedBySubmissionId
                          ? 'bg-cyan-950/40 border-cyan-500/40'
                          : 'bg-slate-950/70 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-slate-500">#{sl.slotIndex}</span>
                        <span className="font-mono font-black text-amber-300 shrink-0">{sl.timeLabel}</span>
                        <span className="truncate text-[11px] text-slate-200">
                          {sl.bookedByBand ? `${sl.bookedByBand} — ${sl.bookedBySong}` : 'Open Recording Slot'}
                        </span>
                      </div>
                      <span
                        className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          sl.bookedBySubmissionId
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {sl.bookedBySubmissionId ? 'Booked' : 'Open'}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500 p-4 text-center">
                Loading calculated slots for {scheduleDatePreview}...
              </div>
            )}
          </div>
        </form>
      )}

      {/* VIEW 5: STRIPE CONNECT EXPRESS ENGINEER PAYOUTS & CUSTOM FEE BUILDER */}
      {viewMode === 'payouts' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
          <EngineerPayoutsPanel
            submissions={submissions}
            onRefreshHostData={loadHostSessions}
            onStatusToast={(type, text) => setBannerMsg({ type, text })}
          />
        </div>
      )}

      {/* JAM STUDIO HARDWARE I/O & AUDIO/VIDEO PLUG-IN PATCHBAY MODAL */}
      <JamStudioPatchbay
        open={patchbayOpen}
        activeTab={patchbayTab}
        onTabChange={setPatchbayTab}
        onClose={() => setPatchbayOpen(false)}
        audioInputs={audioInputs}
        onChangeAudioInputs={setAudioInputs}
        audioOutputs={audioOutputs}
        onChangeAudioOutputs={setAudioOutputs}
        videoInputs={videoInputs}
        onChangeVideoInputs={setVideoInputs}
        masterAudioPlugins={masterAudioPlugins}
        onChangeMasterAudioPlugins={setMasterAudioPlugins}
        videoPlugins={videoPlugins}
        onChangeVideoPlugins={setVideoPlugins}
        onActivateVideoInput={(src) => void handleActivateVideoInput(src)}
      />
    </div>
  );
};
