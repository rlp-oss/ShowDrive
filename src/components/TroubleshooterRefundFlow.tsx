import React, { useState, useEffect, useCallback } from 'react';
import {
  Wrench,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Send,
  Volume2,
  Wifi,
  Server,
  Monitor,
  Youtube,
  Cpu,
  RotateCcw,
  Receipt,
  CheckSquare,
  Square,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import { HostSubscriptionStatus, User } from '../types';
import { PLATFORM_COMPLIANCE } from '../data/subscriptionPlans';
import { PrivacyContactButton } from './PrivacyContactButton';

type IssueCategory =
  | 'audio_mic'
  | 'youtube_playback'
  | 'stage_display'
  | 'guest_qr_sync'
  | 'billing_access'
  | 'app_bug_crash'
  | 'other';

interface LocalDiagnosticsState {
  browserName: string;
  osName: string;
  online: boolean;
  audioContextState: string;
  audioSampleRate?: number;
  mediaDevicesSupported: boolean;
  apiHealthOk: boolean;
  apiLatencyMs: number;
  wsConnected: boolean;
  youtubeReachable: boolean;
  screenWidth: number;
  screenHeight: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  checkedAt: number;
}

interface TroubleshooterDiagnosis {
  faultClassification: 'user_system' | 'crowdpilot_bug' | 'needs_more_info';
  confidence: 'high' | 'medium' | 'low';
  diagnosisTitle: string;
  summary: string;
  likelyCause: string;
  fixSteps: string[];
  refundEligibleImmediately: boolean;
  followUpQuestion: string;
  engineMode: 'gemini_ai' | 'rule_based_diagnostics';
}

interface ChatEntry {
  id: string;
  role: 'user' | 'agent';
  text: string;
  diagnosis?: TroubleshooterDiagnosis;
  timestamp: number;
}

interface RefundHistoryItem {
  ticketId: string;
  reasonType: string;
  status: string;
  stripeRefundId?: string;
  amountCents?: number;
  currency?: string;
  createdAt: number;
}

interface TroubleshooterRefundFlowProps {
  currentUser: User | null;
  currentSubscription?: HostSubscriptionStatus;
  onSubscriptionUpdated?: (sub: HostSubscriptionStatus) => void;
  onResolvedKeepPlan?: () => void;
}

const ISSUE_CATEGORIES: { id: IssueCategory; label: string; promptHint: string }[] = [
  {
    id: 'audio_mic',
    label: 'Audio / Mic / Speakers',
    promptHint: 'e.g. No sound from karaoke tracks, crackling audio, or mic routing issue...',
  },
  {
    id: 'youtube_playback',
    label: 'YouTube Video / Karaoke',
    promptHint: 'e.g. YouTube karaoke video shows black screen, stalls, or won’t play...',
  },
  {
    id: 'stage_display',
    label: 'Stage Display / 2nd TV',
    promptHint: 'e.g. Stage Display pop-out won’t open or stays on my laptop screen...',
  },
  {
    id: 'guest_qr_sync',
    label: 'Guest QR / Mobile Sync',
    promptHint: 'e.g. Singers scan the QR code but their phones cannot submit songs...',
  },
  {
    id: 'billing_access',
    label: 'Billing / Plan Access',
    promptHint: 'e.g. Paid for a pass on Stripe but Host Deck features are still locked...',
  },
  {
    id: 'app_bug_crash',
    label: 'App Crash / Bug',
    promptHint: 'e.g. Blank screen, frozen queue, or server error while running a show...',
  },
];

function detectBrowserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('OPR/') || ua.includes('Opera')) return 'Opera';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  if (ua.includes('Chrome/') && !ua.includes('Edg/')) return 'Google Chrome';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Apple Safari';
  return 'Web Browser';
}

function detectOsName(): string {
  const ua = navigator.userAgent;
  if (/Windows NT/i.test(ua)) return 'Windows';
  if (/Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua)) return 'macOS';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS / iPadOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Desktop OS';
}

function testYouTubeImageReachability(): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, 3500);
    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(true);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(false);
      }
    };
    img.src = `https://i.ytimg.com/vi/fJ9rUzIMcZQ/default.jpg?t=${Date.now()}`;
  });
}

export const TroubleshooterRefundFlow: React.FC<TroubleshooterRefundFlowProps> = ({
  currentUser,
  currentSubscription,
  onSubscriptionUpdated,
  onResolvedKeepPlan,
}) => {
  const [diagnostics, setDiagnostics] = useState<LocalDiagnosticsState | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<IssueCategory>('audio_mic');
  const [issueInput, setIssueInput] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [latestDiagnosis, setLatestDiagnosis] = useState<TroubleshooterDiagnosis | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [isSending, setIsSending] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);

  const [resolvedBanner, setResolvedBanner] = useState<string | null>(null);
  const [stillUnhappyUnlocked, setStillUnhappyUnlocked] = useState(false);
  const [showBillingErrorForm, setShowBillingErrorForm] = useState(false);

  // Refund state
  const [refundExplanation, setRefundExplanation] = useState('');
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundConfirmation, setRefundConfirmation] = useState<{
    ticketId: string;
    status: string;
    stripeRefundId?: string;
    amountFormatted?: string | null;
    message: string;
  } | null>(null);
  const [refundHistory, setRefundHistory] = useState<RefundHistoryItem[]>([]);

  const authToken = typeof window !== 'undefined' ? localStorage.getItem('pulsebeat_token') || '' : '';
  const isSignedIn = Boolean(currentUser && authToken && authToken !== 'demo_guest_token');

  const runLiveDiagnostics = useCallback(async () => {
    setIsScanning(true);
    const browserName = detectBrowserName();
    const osName = detectOsName();

    // 1. Live Server API Health + Latency
    let apiHealthOk = false;
    let apiLatencyMs = 0;
    const t0 = performance.now();
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      apiLatencyMs = Math.round(performance.now() - t0);
      apiHealthOk = res.ok;
    } catch {
      apiLatencyMs = Math.round(performance.now() - t0);
      apiHealthOk = false;
    }

    // 2. Web Audio API State
    let audioContextState = 'unavailable';
    let audioSampleRate: number | undefined;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextState = ctx.state;
        audioSampleRate = ctx.sampleRate;
        await ctx.close().catch(() => {});
      }
    } catch {
      audioContextState = 'blocked';
    }

    // 3. YouTube Reachability Check
    const youtubeReachable = navigator.onLine ? await testYouTubeImageReachability() : false;

    const navAny = navigator as Navigator & { deviceMemory?: number };

    setDiagnostics({
      browserName,
      osName,
      online: navigator.onLine,
      audioContextState,
      audioSampleRate,
      mediaDevicesSupported: Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      apiHealthOk,
      apiLatencyMs,
      wsConnected: apiHealthOk && navigator.onLine,
      youtubeReachable,
      screenWidth: window.screen?.width || window.innerWidth,
      screenHeight: window.screen?.height || window.innerHeight,
      hardwareConcurrency: navigator.hardwareConcurrency,
      deviceMemoryGb: navAny.deviceMemory,
      checkedAt: Date.now(),
    });
    setIsScanning(false);
  }, []);

  const loadRefundHistory = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      const res = await fetch('/api/subscriptions/refund-status', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.refunds)) {
          setRefundHistory(data.refunds);
        }
      }
    } catch {
      // Non-blocking
    }
  }, [authToken, isSignedIn]);

  useEffect(() => {
    runLiveDiagnostics();
    loadRefundHistory();
  }, [runLiveDiagnostics, loadRefundHistory]);

  const handleWakeAudioEngine = async () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const nextState = ctx.state;
        const rate = ctx.sampleRate;
        await ctx.close().catch(() => {});
        setDiagnostics((prev) =>
          prev
            ? {
                ...prev,
                audioContextState: nextState,
                audioSampleRate: rate,
                checkedAt: Date.now(),
              }
            : prev
        );
      }
    } catch {
      // Handled by diagnostic indicator
    }
  };

  const handleSendToTroubleshooter = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = issueInput.trim();
    if (!trimmed) return;
    if (!isSignedIn) {
      setAgentError('Please sign in to your Host account to run the Technical Troubleshooter.');
      return;
    }

    setAgentError(null);
    setResolvedBanner(null);
    setIsSending(true);

    const userEntry: ChatEntry = {
      id: 'u_' + Date.now(),
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };
    setChatHistory((prev) => [...prev, userEntry]);
    setIssueInput('');

    try {
      const res = await fetch('/api/support/troubleshoot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sessionId,
          issueCategory: selectedCategory,
          userMessage: trimmed,
          clientDiagnostics: diagnostics || {},
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setAgentError(data.error || 'Could not complete diagnostic analysis.');
        return;
      }

      if (data.sessionId) setSessionId(data.sessionId);
      if (data.diagnosis) {
        setLatestDiagnosis(data.diagnosis);
        setCheckedSteps({});
        setChatHistory((prev) => [
          ...prev,
          {
            id: 'a_' + Date.now(),
            role: 'agent',
            text: data.diagnosis.summary,
            diagnosis: data.diagnosis,
            timestamp: Date.now(),
          },
        ]);
      }
    } catch {
      setAgentError('Could not reach ShowDrive’s Troubleshooter server. Check your internet connection and try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleMarkResolved = async () => {
    if (sessionId && isSignedIn) {
      try {
        await fetch('/api/support/troubleshoot/resolve', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ sessionId }),
        });
      } catch {
        // Non-blocking
      }
    }
    setStillUnhappyUnlocked(false);
    setResolvedBanner(
      'Glad that solved it! Your ShowDrive subscription remains active with zero interruption to your show.'
    );
    if (onResolvedKeepPlan) onResolvedKeepPlan();
  };

  const canSubmitBugRefund = Boolean(
    sessionId &&
      latestDiagnosis &&
      latestDiagnosis.faultClassification === 'crowdpilot_bug' &&
      latestDiagnosis.refundEligibleImmediately
  );
  const canSubmitUnhappyRefund = Boolean(sessionId && chatHistory.length > 0 && stillUnhappyUnlocked);
  const refundPanelUnlocked = canSubmitBugRefund || canSubmitUnhappyRefund || showBillingErrorForm;

  const handleRequestRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setRefundError('Please sign in to your account to submit a refund request.');
      return;
    }

    setRefundError(null);
    setIsSubmittingRefund(true);

    const reasonType = showBillingErrorForm
      ? 'billing_error'
      : canSubmitBugRefund
        ? 'verified_platform_bug'
        : 'unresolved_after_troubleshooting';

    try {
      const res = await fetch('/api/subscriptions/refund-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          reasonType,
          troubleshootingSessionId: sessionId || undefined,
          stillUnhappyAfterTroubleshooting: stillUnhappyUnlocked,
          explanation: refundExplanation.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setRefundError(data.error || 'Refund request could not be processed.');
        return;
      }

      setRefundConfirmation({
        ticketId: data.ticketId,
        status: data.status,
        stripeRefundId: data.stripeRefundId,
        amountFormatted: data.amountFormatted,
        message: data.message,
      });

      if (data.subscription && onSubscriptionUpdated) {
        onSubscriptionUpdated(data.subscription);
      }

      loadRefundHistory();
    } catch {
      setRefundError('Could not connect to the billing server. Please try again or use the Privacy Contact button.');
    } finally {
      setIsSubmittingRefund(false);
    }
  };

  const activeCategoryMeta =
    ISSUE_CATEGORIES.find((c) => c.id === selectedCategory) || ISSUE_CATEGORIES[0];

  return (
    <div className="space-y-5">
      {/* REFUND & TROUBLESHOOTER POLICY HEADER */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-sky-950/50 via-neutral-950 to-neutral-950 border border-sky-500/30 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-300">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                ShowDrive Technical Troubleshooter &amp; Fair Refund Center
              </h3>
              <p className="text-xs text-neutral-400">
                Let’s pinpoint whether the issue is on your computer/setup or our platform — and fix it fast.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={runLiveDiagnostics}
            disabled={isScanning}
            className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-sky-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scanning...' : 'Re-run System Check'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="font-bold text-emerald-400 block mb-0.5">1. Live Diagnostics</span>
            <p className="text-neutral-400 leading-relaxed">
              Checks ShowDrive servers, your browser audio engine, network, and YouTube embed connectivity.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="font-bold text-amber-300 block mb-0.5">2. Local System Fix Guide</span>
            <p className="text-neutral-400 leading-relaxed">
              If the issue is on your device/browser/mixer, our Troubleshooter Agent guides you step-by-step to fix it.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-neutral-900/90 border border-neutral-800">
            <span className="font-bold text-rose-300 block mb-0.5">3. Fair Refund Guarantee</span>
            <p className="text-neutral-400 leading-relaxed">
              Verified ShowDrive bugs qualify for an immediate refund — and if troubleshooting still leaves you unhappy, you can request a refund.
            </p>
          </div>
        </div>
      </div>

      {/* LIVE SYSTEM DIAGNOSTICS CARDS */}
      {diagnostics && (
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              Live System vs. ShowDrive Health Check
            </span>
            <span className="text-[11px] text-neutral-500">
              {diagnostics.osName} · {diagnostics.browserName} ({diagnostics.screenWidth}×{diagnostics.screenHeight})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-2">
              <Server className={`w-4 h-4 shrink-0 ${diagnostics.apiHealthOk ? 'text-emerald-400' : 'text-rose-400'}`} />
              <div className="min-w-0">
                <span className="text-[10px] text-neutral-500 block">ShowDrive Servers</span>
                <span className={`font-bold ${diagnostics.apiHealthOk ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {diagnostics.apiHealthOk ? `Healthy (${diagnostics.apiLatencyMs}ms)` : 'Server Error'}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-2">
              <Wifi className={`w-4 h-4 shrink-0 ${diagnostics.online ? 'text-emerald-400' : 'text-rose-400'}`} />
              <div className="min-w-0">
                <span className="text-[10px] text-neutral-500 block">Your Network</span>
                <span className={`font-bold ${diagnostics.online ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {diagnostics.online ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Volume2
                  className={`w-4 h-4 shrink-0 ${
                    diagnostics.audioContextState === 'running'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}
                />
                <div className="min-w-0">
                  <span className="text-[10px] text-neutral-500 block">Browser Audio</span>
                  <span
                    className={`font-bold truncate block ${
                      diagnostics.audioContextState === 'running'
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {diagnostics.audioContextState === 'running'
                      ? `Ready (${Math.round((diagnostics.audioSampleRate || 48000) / 1000)}kHz)`
                      : diagnostics.audioContextState === 'suspended'
                        ? 'Suspended'
                        : diagnostics.audioContextState}
                  </span>
                </div>
              </div>
              {diagnostics.audioContextState === 'suspended' && (
                <button
                  type="button"
                  onClick={handleWakeAudioEngine}
                  className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                >
                  Wake
                </button>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-2">
              <Youtube className={`w-4 h-4 shrink-0 ${diagnostics.youtubeReachable ? 'text-emerald-400' : 'text-amber-400'}`} />
              <div className="min-w-0">
                <span className="text-[10px] text-neutral-500 block">YouTube Embed</span>
                <span className={`font-bold ${diagnostics.youtubeReachable ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {diagnostics.youtubeReachable ? 'Reachable' : 'Blocked / Slow'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TROUBLESHOOTER AGENT INTERACTION */}
      <div className="p-4 sm:p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-fuchsia-400" />
            <h4 className="text-sm font-bold text-white">Interactive Troubleshooting Agent</h4>
          </div>
          {!isSignedIn && (
            <span className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
              Sign in to a Host account to run diagnostics &amp; refunds
            </span>
          )}
        </div>

        {/* Category Selector */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-neutral-400">
            What area are you having trouble with?
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ISSUE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                  selectedCategory === cat.id
                    ? 'bg-sky-600/20 border-sky-400 text-sky-200'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Thread */}
        {chatHistory.length > 0 && (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {chatHistory.map((entry) =>
              entry.role === 'user' ? (
                <div key={entry.id} className="flex justify-end">
                  <div className="max-w-[85%] p-3 rounded-2xl rounded-tr-sm bg-fuchsia-600/20 border border-fuchsia-500/30 text-xs text-white">
                    <span className="text-[10px] font-bold text-fuchsia-300 block mb-1">You</span>
                    <p className="leading-relaxed whitespace-pre-wrap">{entry.text}</p>
                  </div>
                </div>
              ) : (
                <div key={entry.id} className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
                  {entry.diagnosis && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-black text-white">
                          {entry.diagnosis.diagnosisTitle}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            entry.diagnosis.faultClassification === 'crowdpilot_bug'
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                              : entry.diagnosis.faultClassification === 'user_system'
                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                          }`}
                        >
                          {entry.diagnosis.faultClassification === 'crowdpilot_bug'
                            ? 'Verified ShowDrive Issue — Refund Eligible'
                            : entry.diagnosis.faultClassification === 'user_system'
                              ? 'Your System / Local Setup Issue'
                              : 'Gathering Diagnostic Details'}
                        </span>
                      </div>

                      <p className="text-xs text-neutral-300 leading-relaxed">{entry.diagnosis.summary}</p>

                      <div className="p-3 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-2">
                        <span className="text-[11px] font-bold text-sky-300 uppercase tracking-wider block">
                          Recommended Steps to Fix on Your System
                        </span>
                        <div className="space-y-1.5">
                          {entry.diagnosis.fixSteps.map((step, idx) => {
                            const key = `${entry.id}_${idx}`;
                            const done = Boolean(checkedSteps[key]);
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))
                                }
                                className={`w-full text-left p-2 rounded-lg border text-xs flex items-start gap-2 transition cursor-pointer ${
                                  done
                                    ? 'bg-emerald-950/30 border-emerald-600/40 text-emerald-200 line-through'
                                    : 'bg-neutral-900 border-neutral-800 text-neutral-200 hover:border-neutral-700'
                                }`}
                              >
                                {done ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
                                )}
                                <span className="leading-relaxed">
                                  <strong className="text-sky-300 mr-1">{idx + 1}.</strong>
                                  {step}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <p className="text-xs text-neutral-400 italic">
                        {entry.diagnosis.followUpQuestion}
                      </p>
                    </>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Resolution Action Bar after diagnosis */}
        {latestDiagnosis && !resolvedBanner && !refundConfirmation && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleMarkResolved}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>That Fixed It! Keep My Subscription</span>
            </button>

            {!canSubmitBugRefund && !stillUnhappyUnlocked && (
              <button
                type="button"
                onClick={() => {
                  setStillUnhappyUnlocked(true);
                  setShowBillingErrorForm(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>I Tried These Steps — Still Not Happy / Request Refund</span>
              </button>
            )}
          </div>
        )}

        {resolvedBanner && (
          <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{resolvedBanner}</span>
          </div>
        )}

        {agentError && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{agentError}</span>
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSendToTroubleshooter} className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={issueInput}
              onChange={(e) => setIssueInput(e.target.value)}
              placeholder={
                chatHistory.length === 0
                  ? activeCategoryMeta.promptHint
                  : 'Reply with what happened after trying those steps, or paste any error text...'
              }
              disabled={!isSignedIn || isSending}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-sky-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isSignedIn || isSending || issueInput.trim().length < 4}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Diagnosing...' : chatHistory.length === 0 ? 'Diagnose Issue' : 'Send Follow-Up'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* POLICY-GATED REFUND SECTION */}
      <div className="p-4 sm:p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-rose-400" />
            <h4 className="text-sm font-bold text-white">Refund Request</h4>
          </div>
          {!showBillingErrorForm && !refundConfirmation && (
            <button
              type="button"
              onClick={() => setShowBillingErrorForm(true)}
              className="text-[11px] text-neutral-400 hover:text-white underline cursor-pointer flex items-center gap-1"
            >
              <HelpCircle className="w-3 h-3" />
              <span>Duplicate charge or billing error?</span>
            </button>
          )}
        </div>

        {refundConfirmation ? (
          <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {refundConfirmation.status === 'refunded_via_stripe'
                  ? `Stripe Refund Processed (${refundConfirmation.amountFormatted || 'Full Refund'})`
                  : `Refund Support Ticket Logged (${refundConfirmation.ticketId})`}
              </span>
            </div>
            <p className="text-neutral-200 leading-relaxed">{refundConfirmation.message}</p>
            {refundConfirmation.stripeRefundId && (
              <p className="text-[11px] text-emerald-300 font-mono">
                Stripe Refund ID: {refundConfirmation.stripeRefundId} · Ticket: {refundConfirmation.ticketId}
              </p>
            )}
          </div>
        ) : !refundPanelUnlocked ? (
          <div className="p-3.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-400 flex items-start gap-2.5">
            <Monitor className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-neutral-200 font-semibold">
                Run the Technical Troubleshooter above first
              </p>
              <p className="leading-relaxed">
                Refunds for technical problems are approved immediately when diagnostics confirm a ShowDrive platform bug. If it’s a local device or browser issue, try the step-by-step fix guide first — and if you’re still not satisfied afterward, the refund form unlocks automatically right here.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRequestRefund} className="space-y-3 pt-1">
            <div
              className={`p-3 rounded-xl border text-xs ${
                canSubmitBugRefund
                  ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                  : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
              }`}
            >
              {showBillingErrorForm ? (
                <span>
                  <strong>Billing / Duplicate Charge Refund:</strong> Describe the billing error below. Eligible recent Stripe charges are refunded automatically, or routed securely to our Privacy &amp; Billing team.
                </span>
              ) : canSubmitBugRefund ? (
                <span>
                  <strong>Verified ShowDrive Bug — Immediate Refund Unlocked:</strong> Your diagnostic report will be attached and your latest eligible Stripe payment will be refunded automatically (and your subscription cancelled).
                </span>
              ) : (
                <span>
                  <strong>Still Not Happy After Troubleshooting — Refund Unlocked:</strong> We’re sorry those system fixes didn’t get you running smoothly. Submit below to process your refund and attach your full diagnostic log.
                </span>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-300 block">
                {showBillingErrorForm
                  ? 'Describe the billing error (required):'
                  : 'Optional note for our support & engineering team:'}
              </label>
              <textarea
                rows={2}
                value={refundExplanation}
                onChange={(e) => setRefundExplanation(e.target.value)}
                required={showBillingErrorForm}
                placeholder={
                  showBillingErrorForm
                    ? 'e.g. Charged twice on my Visa ending in 4242 on Nov 21...'
                    : 'Any extra details about what remained unresolved...'
                }
                className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            {refundError && (
              <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">
                {refundError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {showBillingErrorForm ? (
                <button
                  type="button"
                  onClick={() => setShowBillingErrorForm(false)}
                  className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel billing form
                </button>
              ) : (
                <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                  <span>Plan: {currentSubscription?.tierName || 'Current Account'}</span>
                  <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Billing & Refund Support" currentUser={currentUser} />
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmittingRefund || !isSignedIn}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isSubmittingRefund ? 'Processing Refund...' : 'Confirm & Request Refund'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Past Refund Tickets */}
        {refundHistory.length > 0 && (
          <div className="pt-2 border-t border-neutral-800 space-y-1.5">
            <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
              Your Refund History
            </span>
            {refundHistory.map((item) => (
              <div
                key={item.ticketId}
                className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-white font-bold">{item.ticketId}</span>
                  <span className="text-neutral-500 ml-2">
                    {new Date(item.createdAt).toLocaleDateString('en-CA')}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    item.status === 'refunded_via_stripe'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {item.status === 'refunded_via_stripe'
                    ? `Refunded${item.amountCents ? ` ($${(item.amountCents / 100).toFixed(2)} ${(item.currency || 'CAD').toUpperCase()})` : ''}`
                    : 'Submitted for Review'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
