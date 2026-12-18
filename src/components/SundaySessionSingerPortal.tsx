import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic2,
  Video,
  Upload,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  FileAudio,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Mail,
  Camera,
  Square,
  RefreshCw,
  Disc3,
  Sparkles,
  CalendarClock,
  CreditCard,
  Lock,
  Unlock,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import type {
  EngineerMarketplaceConfig,
  EventSlotSummary,
  RecordingPackageTierId,
  RecordingSessionFormat,
  RecordingSessionPricing,
  SessionPriceBreakdown,
  SundayRecordingSubmission,
} from '../types';
import { safeFetchJson } from '../utils/apiHelper';

interface SundaySessionSingerPortalProps {
  singerId: string;
  singerName: string;
  singerEmail?: string;
  preselectedTier?: RecordingPackageTierId | null;
  preselectedFormat?: RecordingSessionFormat | null;
}

function getNextWeekSundayIso(): string {
  const now = new Date();
  const day = now.getDay();
  let daysUntilSunday = (7 - day) % 7;
  if (daysUntilSunday < 6) {
    daysUntilSunday += 7;
  }
  const target = new Date(now.getTime() + daysUntilSunday * 86400000);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatMoney(cents: number, currency: string): string {
  return `$${(cents / 100).toFixed(2)} ${currency || 'CAD'}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

const PACKAGE_TIER_OPTIONS: Array<{
  id: RecordingPackageTierId;
  shortLabel: string;
  durationLabel: string;
  desc: string;
}> = [
  {
    id: 'single_song',
    shortLabel: 'Single Song',
    durationLabel: '6 min cap',
    desc: '1 original track live on stage',
  },
  {
    id: 'jam_set',
    shortLabel: 'Live Jam Set',
    durationLabel: '15 min cap',
    desc: '2–3 songs or extended jam',
  },
  {
    id: 'half_show',
    shortLabel: 'Half Live Show',
    durationLabel: '30 min cap',
    desc: 'Showcase set with band mix',
  },
  {
    id: 'full_show',
    shortLabel: 'Full Live Show',
    durationLabel: '60 min cap',
    desc: 'Complete concert capture',
  },
];

const PACKAGE_TIER_LABELS: Record<RecordingPackageTierId, string> = {
  single_song: 'Single Song (6m)',
  jam_set: 'Live Jam Set (15m)',
  half_show: 'Half Show (30m)',
  full_show: 'Full Show (60m)',
};

const DEFAULT_ENGINEER_MARKETPLACE: EngineerMarketplaceConfig = {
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
};

function computeSingerBreakdown(
  packageTier: RecordingPackageTierId,
  format: RecordingSessionFormat,
  config: EngineerMarketplaceConfig,
  currency: string
): SessionPriceBreakdown {
  const baseProd = config.productionCostCents[packageTier] ?? 1000;
  const videoProd = format === 'audio_video' ? config.videoAddonProductionCents : 0;
  const productionCostCents = baseProd + videoProd;
  const platformMarginCents = Math.round(productionCostCents * 0.3);
  const showDriveBaseCents = productionCostCents + platformMarginCents;

  const baseHost = config.hostEngineeringFeeCents[packageTier] ?? 1500;
  const videoHost = format === 'audio_video' ? config.hostVideoEngineeringFeeCents : 0;
  const hostEngineeringFeeCents = baseHost + videoHost;

  const venuePct =
    typeof config.venueLocationFeePercent === 'number' && Number.isFinite(config.venueLocationFeePercent)
      ? Math.max(0, Math.min(35, Math.round(config.venueLocationFeePercent)))
      : 15;
  const baseSubtotalCents = showDriveBaseCents + hostEngineeringFeeCents;
  const venueLocationFeeCents =
    venuePct > 0 ? Math.round((baseSubtotalCents * venuePct) / (100 - venuePct)) : 0;
  const venueDisplayName = (config.venueDisplayName || 'Hosting Venue').trim() || 'Hosting Venue';

  const subtotalCents = baseSubtotalCents + venueLocationFeeCents;
  const stripeProcessingCents = config.includeStripeFeePassThrough
    ? Math.max(0, Math.ceil((subtotalCents + 30) / (1 - 0.029)) - subtotalCents)
    : 0;

  const depositPct = Math.max(20, Math.min(90, Math.round(config.depositPercent || 50)));
  const rawDepositSubtotal = Math.round((subtotalCents * depositPct) / 100);
  const depositSubtotalCents = Math.min(
    subtotalCents,
    Math.max(showDriveBaseCents, rawDepositSubtotal)
  );
  const escrowPoolCents = Math.max(0, depositSubtotalCents - showDriveBaseCents);
  const combinedStakeCents = hostEngineeringFeeCents + venueLocationFeeCents;
  const venueDepositShareCents =
    venueLocationFeeCents > 0 && combinedStakeCents > 0
      ? Math.min(
          venueLocationFeeCents,
          Math.round((escrowPoolCents * venueLocationFeeCents) / combinedStakeCents)
        )
      : 0;
  const hostDepositShareCents = Math.max(0, escrowPoolCents - venueDepositShareCents);
  const remainingBalanceSubtotalCents = Math.max(0, subtotalCents - depositSubtotalCents);
  const depositStripeFeeCents = config.includeStripeFeePassThrough
    ? Math.max(0, Math.ceil((depositSubtotalCents + 30) / (1 - 0.029)) - depositSubtotalCents)
    : 0;
  const balanceStripeFeeCents =
    remainingBalanceSubtotalCents > 0 && config.includeStripeFeePassThrough
      ? Math.max(
          0,
          Math.ceil((remainingBalanceSubtotalCents + 30) / (1 - 0.029)) - remainingBalanceSubtotalCents
        )
      : 0;

  return {
    packageTier,
    format,
    productionCostCents,
    platformMarginCents,
    showDriveBaseCents,
    hostEngineeringFeeCents,
    venueLocationFeePercentApplied: venuePct,
    venueLocationFeeCents,
    venueDepositShareCents,
    venueDisplayName,
    stripeProcessingCents,
    artistTotalCents: subtotalCents + stripeProcessingCents,
    depositPercentApplied: subtotalCents > 0 ? Math.round((depositSubtotalCents / subtotalCents) * 100) : 100,
    depositSubtotalCents,
    hostDepositShareCents,
    depositStripeFeeCents,
    depositDueCents: depositSubtotalCents + depositStripeFeeCents,
    remainingBalanceSubtotalCents,
    balanceStripeFeeCents,
    remainingBalanceDueCents: remainingBalanceSubtotalCents + balanceStripeFeeCents,
    currency: currency || 'CAD',
  };
}

function formatDeadlineCountdown(deadlineAt?: number): { label: string; expired: boolean } | null {
  if (!deadlineAt) return null;
  const diff = deadlineAt - Date.now();
  if (diff <= 0) {
    return {
      label: `Expired ${new Date(deadlineAt).toLocaleString()}`,
      expired: true,
    };
  }
  const totalMins = Math.ceil(diff / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (days === 0) parts.push(`${mins}m`);
  return {
    label: `${parts.join(' ')} remaining (until ${new Date(deadlineAt).toLocaleString()})`,
    expired: false,
  };
}

export const SundaySessionSingerPortal: React.FC<SundaySessionSingerPortalProps> = ({
  singerId,
  singerName,
  singerEmail: initialEmail,
  preselectedTier,
  preselectedFormat,
}) => {
  const [subTab, setSubTab] = useState<'submit' | 'sessions' | 'downloads'>('submit');
  const [pricing, setPricing] = useState<RecordingSessionPricing>({
    oneShotFeeCents: 2000,
    retakeFeeCents: 1000,
    extraTakeFeeCents: 3000,
    videoAddonFeeCents: 1500,
    audioOnlyFeeCents: 2000,
    audioVideoFeeCents: 3500,
    currency: 'CAD',
    venueInstructions:
      'Submit your original .wav backing track, lyrics, and proof of ownership one week prior to the Sunday session.',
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
    engineerMarketplace: DEFAULT_ENGINEER_MARKETPLACE,
    engineerAccount: {
      payoutsEnabled: false,
      engineerDisplayName: 'ShowDrive House Engineer',
      engineerBio:
        'Live multi-input board capture, vocal/band mixing, and synced stage video production.',
    },
  });
  const [submissions, setSubmissions] = useState<SundayRecordingSubmission[]>([]);
  const [slotSummary, setSlotSummary] = useState<EventSlotSummary | null>(null);
  const [loadingList, setLoadingList] = useState(false);

  // Submission Form State
  const [packageTier, setPackageTier] = useState<RecordingPackageTierId>(preselectedTier || 'single_song');
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const [termsAcceptedBySub, setTermsAcceptedBySub] = useState<Record<string, boolean>>({});
  const [selectedPlanBySub, setSelectedPlanBySub] = useState<Record<string, 'deposit' | 'full'>>({});
  const [paymentBanner, setPaymentBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [singerOptInConfirmed, setSingerOptInConfirmed] = useState(false);
  const [ownershipAttestationConfirmed, setOwnershipAttestationConfirmed] = useState(false);
  const [performerSignedName, setPerformerSignedName] = useState(singerName || '');
  const [serviceAgreementAccepted, setServiceAgreementAccepted] = useState(false);
  const [format, setFormat] = useState<RecordingSessionFormat>(preselectedFormat || 'audio_only');
  const [bandName, setBandName] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [email, setEmail] = useState(initialEmail || '');
  const [sessionDate, setSessionDate] = useState(getNextWeekSundayIso);
  const [lyrics, setLyrics] = useState('');
  const [ownershipRegistrationId, setOwnershipRegistrationId] = useState('');
  const [proofOfOwnershipText, setProofOfOwnershipText] = useState('');

  const [wavFile, setWavFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedTier) {
      setPackageTier(preselectedTier);
      setSubTab('submit');
    }
  }, [preselectedTier]);

  useEffect(() => {
    if (preselectedFormat) {
      setFormat(preselectedFormat);
      setSubTab('submit');
    }
  }, [preselectedFormat]);

  const downloadAgreementCopy = (sub: SundayRecordingSubmission) => {
    const ag = sub.serviceAgreement;
    if (!ag) return;
    const lines = [
      'SHOWDRIVE RECORDING SERVICES AGREEMENT',
      `Version: ${ag.agreementVersion}`,
      `Agreement Hash: ${ag.agreementHash}`,
      `Status: ${ag.status === 'fully_executed' ? 'FULLY EXECUTED (BOTH PARTIES SIGNED)' : 'SIGNED BY PERFORMER — AWAITING ENGINEER COUNTERSIGN'}`,
      '',
      `Engineer / Studio: ${ag.engineerDisplayName}`,
      `Performer / Band Legal Signer: ${ag.performerLegalName}`,
      `Band / Act: ${ag.bandOrActName}`,
      `Song Title: ${ag.songTitle}`,
      `Session Date: ${ag.sessionDate}`,
      `Package: ${ag.packageLabel} (${ag.format === 'audio_video' ? 'Audio + Synced Stage Video' : 'Audio Master .WAV'})`,
      `Agreed Total: ${formatMoney(ag.agreedTotalCents, ag.currency)}`,
      `Deposit Due at Booking: ${formatMoney(ag.depositCents, ag.currency)} | Remaining Balance: ${formatMoney(ag.balanceCents, ag.currency)}`,
      `Target Turnaround: ${ag.turnaroundDays} days`,
      '',
      'AGREED TERMS & CLAUSES:',
      ...ag.clauses.map((c, idx) => `${idx + 1}. ${c}`),
      ...(ag.customEngineerTerms ? ['', `ENGINEER CUSTOM STUDIO TERMS: ${ag.customEngineerTerms}`] : []),
      '',
      `Performer Signature: ${ag.performerSignedName} (${new Date(ag.performerSignedAt).toISOString()})`,
      ag.engineerCountersignedName
        ? `Engineer Countersignature: ${ag.engineerCountersignedName} (${new Date(ag.engineerCountersignedAt || Date.now()).toISOString()})`
        : 'Engineer Countersignature: Pending',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ShowDrive-Agreement-${sub.songTitle.replace(/[^a-z0-9]+/gi, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Phone Video Recorder State
  const [recordingForSessionId, setRecordingForSessionId] = useState<string | null>(null);
  const [isCamLive, setIsCamLive] = useState(false);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoStatusMsg, setVideoStatusMsg] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const phoneRecStartedAtRef = useRef<number>(0);
  const activeRecSessionRef = useRef<SundayRecordingSubmission | null>(null);

  const loadData = useCallback(async () => {
    setLoadingList(true);
    const [slotsRes, mineRes] = await Promise.all([
      safeFetchJson<{ pricing: RecordingSessionPricing; slotSummary: EventSlotSummary }>(
        `/api/recording-sessions/slots?sessionDate=${encodeURIComponent(sessionDate)}`
      ),
      safeFetchJson<{ submissions: SundayRecordingSubmission[] }>(
        `/api/recording-sessions/mine?singerId=${encodeURIComponent(singerId)}${
          email ? `&email=${encodeURIComponent(email)}` : ''
        }`
      ),
    ]);
    if (slotsRes.ok && slotsRes.data) {
      if (slotsRes.data.pricing) setPricing(slotsRes.data.pricing);
      if (slotsRes.data.slotSummary) setSlotSummary(slotsRes.data.slotSummary);
    }
    if (mineRes.ok && Array.isArray(mineRes.data?.submissions)) {
      setSubmissions(mineRes.data.submissions);
    }
    setLoadingList(false);
  }, [singerId, email, sessionDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Verify completed Stripe Checkout payment when returning from Stripe
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paymentStatusParam = params.get('session_payment');
    const returnedSubmissionId = params.get('submission_id');
    const returnedCheckoutSessionId = params.get('session_id');

    if (!paymentStatusParam) return;

    const cleanUrl = () => {
      const next = new URL(window.location.href);
      next.searchParams.delete('session_payment');
      next.searchParams.delete('submission_id');
      next.searchParams.delete('session_id');
      window.history.replaceState({}, '', `${next.pathname}${next.search}${next.hash}`);
    };

    setSubTab('sessions');

    if (paymentStatusParam === 'cancelled') {
      setPaymentBanner({
        type: 'info',
        text: 'Stripe Checkout was cancelled. Your slot submission is saved — you can complete payment whenever you are ready.',
      });
      cleanUrl();
      return;
    }

    if (paymentStatusParam === 'success' && returnedSubmissionId) {
      setPaymentBanner({
        type: 'info',
        text: 'Confirming your Stripe payment and locking your escrow-protected recording slot...',
      });
      void (async () => {
        const res = await safeFetchJson<{
          ok: boolean;
          verified: boolean;
          paymentStage?: 'full' | 'deposit' | 'balance';
          submission?: SundayRecordingSubmission;
        }>(`/api/recording-sessions/${encodeURIComponent(returnedSubmissionId)}/verify-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: returnedCheckoutSessionId || undefined,
            singerId,
          }),
        });
        if (res.ok && res.data?.verified) {
          const stage = res.data.paymentStage;
          setPaymentBanner({
            type: 'success',
            text:
              stage === 'deposit'
                ? 'Deposit confirmed! ShowDrive studio base is settled and your engineer deposit is held safely in escrow. Pay your remaining balance within the deadline after delivery to unlock your master.'
                : stage === 'balance'
                ? 'Final balance confirmed! Your private master download is now unlocked and your engineer has been paid.'
                : 'Full payment confirmed! Your engineer fee is held safely in ShowDrive escrow until you approve delivery (or the release deadline ends).',
          });
          await loadData();
        } else {
          setPaymentBanner({
            type: 'error',
            text: res.error || 'Could not verify payment immediately. Tap refresh in a moment.',
          });
        }
        cleanUrl();
      })();
    }
  }, [singerId, loadData]);

  const handleStartStripeCheckout = async (
    sub: SundayRecordingSubmission,
    paymentStage: 'full' | 'deposit' | 'balance'
  ) => {
    if (paymentStage !== 'balance' && !sub.depositTermsAcceptedAt && !termsAcceptedBySub[sub.id]) {
      setPaymentBanner({
        type: 'error',
        text: 'Please check the Payment, Escrow & Deadline Terms box before proceeding to Stripe Checkout.',
      });
      return;
    }

    setCheckoutBusyId(sub.id);
    setPaymentBanner(null);
    const res = await safeFetchJson<{
      ok: boolean;
      url?: string;
      checkoutSessionId?: string;
    }>(`/api/recording-sessions/${encodeURIComponent(sub.id)}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        singerId,
        packageTier: sub.packageTier || 'single_song',
        paymentStage,
        depositTermsAccepted: paymentStage === 'balance' ? true : Boolean(termsAcceptedBySub[sub.id] || sub.depositTermsAcceptedAt),
      }),
    });
    setCheckoutBusyId(null);
    if (!res.ok || !res.data?.url) {
      setPaymentBanner({
        type: 'error',
        text: res.error || 'Could not start Stripe Checkout right now.',
      });
      return;
    }
    window.location.href = res.data.url;
  };

  const handleSingerReleasePayout = async (sub: SundayRecordingSubmission) => {
    setReleasingId(sub.id);
    setPaymentBanner(null);
    const res = await safeFetchJson<{
      ok: boolean;
      transferId?: string;
      submission?: SundayRecordingSubmission;
    }>(`/api/recording-sessions/${encodeURIComponent(sub.id)}/singer-release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ singerId, checkInCode: sub.checkInCode }),
    });
    setReleasingId(null);
    if (!res.ok) {
      setPaymentBanner({
        type: 'error',
        text: res.error || 'Unable to release held funds right now.',
      });
      return;
    }
    setPaymentBanner({
      type: 'success',
      text: `Delivery approved! Your engineer's fee for "${sub.songTitle}" has been released to their bank.`,
    });
    await loadData();
  };

  const stopCameraStream = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCamLive(false);
    setIsRecordingVideo(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
      }
    };
  }, [stopCameraStream, recordedPreviewUrl]);

  const handleLoadLyricsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setLyrics(text.slice(0, 24000));
    } catch {
      setSubmitError('Could not read lyrics text file.');
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!singerOptInConfirmed) {
      setSubmitError('Only the performing singer can authorize a recording request. Please check the recording opt-in box.');
      return;
    }
    if (!ownershipAttestationConfirmed) {
      setSubmitError('Please confirm 100% original song ownership and master backing track rights.');
      return;
    }
    if (!performerSignedName.trim() || performerSignedName.trim().length < 2) {
      setSubmitError('Please type your full legal name to sign the Two-Party Recording Services Agreement.');
      return;
    }
    if (!serviceAgreementAccepted) {
      setSubmitError('Please review and accept the Two-Party Recording Services Agreement with the session engineer.');
      return;
    }
    if (!wavFile) {
      setSubmitError('Please attach your original .wav backing track file for host review.');
      return;
    }
    if (wavFile.size > 34 * 1024 * 1024) {
      setSubmitError('Backing track file must be 34 MB or smaller.');
      return;
    }
    if (proofFile && proofFile.size > 9.5 * 1024 * 1024) {
      setSubmitError('Proof of ownership attachment must be 9.5 MB or smaller.');
      return;
    }

    setSubmitting(true);
    try {
      const wavFileBase64 = await fileToDataUrl(wavFile);
      const proofFileBase64 = proofFile ? await fileToDataUrl(proofFile) : undefined;

      const res = await safeFetchJson<{
        ok: boolean;
        submission: SundayRecordingSubmission;
        slotSummary?: EventSlotSummary;
      }>('/api/recording-sessions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          singerId,
          singerName,
          singerEmail: email.trim(),
          bandName: bandName.trim(),
          songTitle: songTitle.trim(),
          sessionDate,
          format,
          packageTier,
          lyrics,
          ownershipRegistrationId: ownershipRegistrationId.trim(),
          proofOfOwnershipText: proofOfOwnershipText.trim(),
          singerOptInConfirmed: true,
          ownershipAttestationConfirmed: true,
          performerSignedName: performerSignedName.trim(),
          serviceAgreementAccepted: true,
          wavFileBase64,
          wavFileName: wavFile.name,
          proofFileBase64,
          proofFileName: proofFile?.name,
        }),
      });

      if (!res.ok || !res.data?.submission) {
        setSubmitError(res.error || 'Could not submit your original song.');
        setSubmitting(false);
        return;
      }

      const sub = res.data.submission;
      setSubmissions((prev) => [sub, ...prev]);
      if (res.data.slotSummary) setSlotSummary(res.data.slotSummary);

      if (sub.status === 'approved') {
        setSubmitSuccess(
          `Copyright scan CLEAR! "${songTitle}" was auto-approved for Sunday ${sessionDate} (${sub.sundayTimeSlot}) and confirmed via sales@showdrive.ca!`
        );
      } else if (sub.status === 'denied') {
        setSubmitSuccess(
          `Copyright screening flagged "${songTitle}". Check your email from sales@showdrive.ca or "My Slots" below for full details.`
        );
      } else {
        setSubmitSuccess(
          `Submitted "${songTitle}"! A receipt was sent from sales@showdrive.ca to ${email}. Once copyright review completes, you'll receive your Sunday time slot email.`
        );
      }

      setBandName('');
      setSongTitle('');
      setLyrics('');
      setOwnershipRegistrationId('');
      setProofOfOwnershipText('');
      setWavFile(null);
      setProofFile(null);
      setSingerOptInConfirmed(false);
      setOwnershipAttestationConfirmed(false);
      setServiceAgreementAccepted(false);
      setSubTab('sessions');
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const startPhoneCamera = async (sessionId: string, mode: 'user' | 'environment' = facingMode) => {
    stopCameraStream();
    setRecordingForSessionId(sessionId);
    setVideoStatusMsg(null);
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    }
    setRecordedBlob(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setIsCamLive(true);
      setTimeout(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          void videoPreviewRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setVideoStatusMsg('Camera permission denied or unavailable. You can still upload a video clip from your phone gallery below.');
    }
  };

  const uploadPhoneVideoToSession = useCallback(
    async (
      session: SundayRecordingSubmission,
      fileOrBlob: Blob,
      fileName: string,
      startedAtMs?: number
    ) => {
      if (fileOrBlob.size > 39 * 1024 * 1024) {
        setVideoStatusMsg('Video clip exceeds 39 MB limit. Please record at 720p or shorten clip.');
        return;
      }
      setUploadingVideo(true);
      setVideoStatusMsg('Auto-uploading phone video & sync timestamp straight to Host Mini-DAW...');
      try {
        const dataUrl = await fileToDataUrl(
          fileOrBlob instanceof File
            ? fileOrBlob
            : new File([fileOrBlob], fileName, { type: fileOrBlob.type || 'video/webm' })
        );
        const res = await safeFetchJson<{ ok: boolean; submission: SundayRecordingSubmission }>(
          `/api/recording-sessions/${encodeURIComponent(session.id)}/phone-video`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              singerId,
              checkInCode: session.checkInCode,
              videoBase64: dataUrl,
              fileName,
              phoneVideoStartedAtMs: startedAtMs || Date.now(),
            }),
          }
        );
        if (!res.ok || !res.data?.submission) {
          setVideoStatusMsg(res.error || 'Auto-upload failed — tap "Retry Upload" below.');
        } else {
          setSubmissions((prev) =>
            prev.map((s) => (s.id === session.id ? res.data!.submission : s))
          );
          const syncNote =
            typeof res.data.submission.autoSyncOffsetMs === 'number'
              ? ` Auto-sync offset locked (${res.data.submission.autoSyncOffsetMs >= 0 ? '+' : ''}${res.data.submission.autoSyncOffsetMs}ms).`
              : '';
          setVideoStatusMsg(
            `Uploaded automatically to Host Mini-DAW & Video Studio!${syncNote} Awaiting host mix & approval.`
          );
          stopCameraStream();
        }
      } catch (err: any) {
        setVideoStatusMsg(err?.message || 'Upload failed — tap "Retry Upload" below.');
      } finally {
        setUploadingVideo(false);
      }
    },
    [singerId, stopCameraStream]
  );

  const startPhoneVideoRecording = (session: SundayRecordingSubmission) => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    setRecSeconds(0);
    setVideoStatusMsg('Recording stage video with ShowDrive auto-sync clock...');
    activeRecSessionRef.current = session;
    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType, videoBitsPerSecond: 1600000 })
        : new MediaRecorder(streamRef.current);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedPreviewUrl(url);
        setIsRecordingVideo(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        // Automatically upload straight to Host Mini-DAW the instant singer stops recording!
        const targetSession = activeRecSessionRef.current;
        if (targetSession && blob.size > 0) {
          void uploadPhoneVideoToSession(
            targetSession,
            blob,
            `${targetSession.bandName}-${targetSession.songTitle}-phonecam.webm`,
            phoneRecStartedAtRef.current
          );
        }
      };

      phoneRecStartedAtRef.current = Date.now();
      recorder.start(500);
      setIsRecordingVideo(true);
      timerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setVideoStatusMsg('Unable to start browser video recording. Use the file picker to attach a clip recorded with your phone camera.');
    }
  };

  const stopPhoneVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const deliveredSessions = submissions.filter(
    (s) => s.hasMasterRecording && s.downloadUrl && !s.masterDownloadLocked
  );
  const lockedMasterSessions = submissions.filter(
    (s) => s.hasMasterRecording && Boolean(s.masterDownloadLocked)
  );
  const activeMarketplace = pricing.engineerMarketplace || DEFAULT_ENGINEER_MARKETPLACE;
  const activeBreakdown = computeSingerBreakdown(
    packageTier,
    format,
    activeMarketplace,
    pricing.currency
  );
  const startingCents = activeMarketplace.enabled
    ? activeBreakdown.artistTotalCents
    : format === 'audio_video'
    ? pricing.oneShotFeeCents + pricing.videoAddonFeeCents
    : pricing.oneShotFeeCents;
  const slotsFull = Boolean(slotSummary && slotSummary.remainingSlots <= 0);

  return (
    <div className="space-y-4">
      {/* Studio Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0b1320] via-[#0d111a] to-[#1a140c] border border-cyan-500/30 p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-cyan-300">
              <Disc3 className="w-4 h-4 text-amber-300" />
              <span>Sunday Original Song Recording Sessions</span>
            </div>
            <h3 className="text-base font-black text-white mt-1">
              Record Your Original Track Live on Stage
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Submit your original lyrics, .wav backing track, and proof of ownership a week ahead. All songs pass copyright verification and approved slots are sent from{' '}
              <span className="text-cyan-300 font-semibold">sales@showdrive.ca</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-cyan-300 cursor-pointer shrink-0"
            title="Refresh Sunday Sessions"
          >
            <RefreshCw className={`w-4 h-4 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="grid grid-cols-3 gap-1.5 mt-3 pt-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setSubTab('submit')}
            className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
              subTab === 'submit'
                ? 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 shadow-inner'
                : 'bg-slate-900/70 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Submit Original
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sessions')}
            className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
              subTab === 'sessions'
                ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200 shadow-inner'
                : 'bg-slate-900/70 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            My Slots ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('downloads')}
            className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${
              subTab === 'downloads'
                ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 shadow-inner'
                : 'bg-slate-900/70 border border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            Downloads ({deliveredSessions.length})
          </button>
        </div>
      </div>

      {submitSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{submitSuccess}</span>
        </div>
      )}

      {/* TAB 1: SUBMIT ORIGINAL SONG FORM */}
      {subTab === 'submit' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-neutral-900/95 border border-neutral-800 p-4 space-y-4 shadow-xl"
        >
          {/* LIVE EVENT SLOTS AVAILABILITY BAR */}
          {slotSummary && (
            <div
              className={`p-3 rounded-2xl border flex items-center justify-between gap-2 flex-wrap text-xs ${
                slotsFull
                  ? 'bg-red-950/50 border-red-500/40 text-red-200'
                  : 'bg-slate-950 border-cyan-500/30 text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-cyan-400 shrink-0" />
                <div>
                  <div className="font-black">
                    Sunday {slotSummary.sessionDate}:{' '}
                    {slotsFull
                      ? `All ${slotSummary.maxSlots} Recording Slots Booked`
                      : `${slotSummary.remainingSlots} of ${slotSummary.maxSlots} Recording Slots Available`}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {pricing.schedule.slotDurationMinutes}m live set + {pricing.schedule.breakBetweenSetsMinutes}m changeover/DJ break • {(pricing.schedule.eventDurationMinutes / 60).toFixed(1)} hr session
                  </div>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  slotsFull
                    ? 'bg-red-500/20 text-red-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {slotsFull ? 'Full — Pick Next Sunday' : 'Open'}
              </span>
            </div>
          )}

          {/* SINGER-ONLY OPT-IN CHECKBOX */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-cyan-950/60 to-amber-950/40 border border-cyan-500/40 cursor-pointer">
            <input
              type="checkbox"
              checked={singerOptInConfirmed}
              onChange={(e) => setSingerOptInConfirmed(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0"
            />
            <div className="text-xs">
              <div className="font-black text-white flex items-center gap-1.5">
                <Mic2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>Request Live Performance Recording (Singer Opt-In Only)</span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                By checking this box, I — as the performing artist — explicitly request ShowDrive to record my original Sunday performance under the take-tier pricing below and save my private download link in my Singer Profile.
              </p>
            </div>
          </label>

          {/* RECORDING PACKAGE TIER SELECTOR */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                1. Choose Recording Length &amp; Package
              </div>
              <span className="text-[10px] text-slate-400">
                Retake +{formatMoney(pricing.retakeFeeCents, pricing.currency)} • Take 3+ +{formatMoney(pricing.extraTakeFeeCents, pricing.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PACKAGE_TIER_OPTIONS.map((opt) => {
                const tierQuote = computeSingerBreakdown(
                  opt.id,
                  format,
                  activeMarketplace,
                  pricing.currency
                );
                const selected = packageTier === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPackageTier(opt.id)}
                    className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-cyan-950/70 border-cyan-400 shadow-lg shadow-cyan-950/40'
                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-black text-white">{opt.shortLabel}</span>
                    </div>
                    <div className="text-[10px] text-cyan-300/90 font-semibold mt-0.5">
                      {opt.durationLabel}
                    </div>
                    <div className="text-sm font-mono font-black text-amber-300 mt-1">
                      {formatMoney(tierQuote.artistTotalCents, pricing.currency)}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FORMAT CHOICE */}
          <div>
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
              2. Choose Capture Format
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFormat('audio_only')}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  format === 'audio_only'
                    ? 'bg-cyan-950/60 border-cyan-400 shadow-lg shadow-cyan-950/40'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white flex items-center gap-1.5">
                    <FileAudio className="w-4 h-4 text-cyan-400" />
                    Audio Only (.WAV)
                  </span>
                  <span className="text-xs font-mono font-black text-cyan-300">
                    {formatMoney(
                      computeSingerBreakdown(packageTier, 'audio_only', activeMarketplace, pricing.currency)
                        .artistTotalCents,
                      pricing.currency
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Studio board mix of your backing track or full band inputs + live stage mics.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFormat('audio_video')}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  format === 'audio_video'
                    ? 'bg-amber-950/50 border-amber-400 shadow-lg shadow-amber-950/40'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-white flex items-center gap-1.5">
                    <Video className="w-4 h-4 text-amber-400" />
                    Audio + Stage Video Sync
                  </span>
                  <span className="text-xs font-mono font-black text-amber-300">
                    {formatMoney(
                      computeSingerBreakdown(packageTier, 'audio_video', activeMarketplace, pricing.currency)
                        .artistTotalCents,
                      pricing.currency
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Auto-synced phone/stage camera video mastered with ShowDrive studio audio.
                </p>
              </button>
            </div>
          </div>

          {/* TRANSPARENT ENGINEER RATE & ESCROW BREAKDOWN */}
          <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-emerald-500/30 space-y-2.5">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Your Session Engineer: {pricing.engineerAccount?.engineerDisplayName || 'ShowDrive House Engineer'}</span>
                </div>
                {pricing.engineerAccount?.engineerBio && (
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {pricing.engineerAccount.engineerBio}
                  </p>
                )}
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Escrow Protected
              </span>
            </div>

            <div
              className={`grid grid-cols-1 ${
                activeBreakdown.venueLocationFeeCents > 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
              } gap-2 pt-1.5 border-t border-slate-800/80 text-xs`}
            >
              <div className="px-2.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-[10px] uppercase font-bold text-slate-400">
                  ShowDrive Studio &amp; Cloud
                </div>
                <div className="font-mono font-black text-slate-200 mt-0.5">
                  {formatMoney(activeBreakdown.showDriveBaseCents, pricing.currency)}
                </div>
                <div className="text-[10px] text-slate-500">Hosting, screening &amp; delivery</div>
              </div>
              {activeBreakdown.venueLocationFeeCents > 0 && (
                <div className="px-2.5 py-2 rounded-xl bg-slate-900/90 border border-fuchsia-500/35">
                  <div className="text-[10px] uppercase font-bold text-fuchsia-300">
                    Venue Share ({activeBreakdown.venueLocationFeePercentApplied}%)
                  </div>
                  <div className="font-mono font-black text-fuchsia-200 mt-0.5">
                    {formatMoney(activeBreakdown.venueLocationFeeCents, pricing.currency)}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    Supports shoots at {activeBreakdown.venueDisplayName || 'Hosting Venue'}
                  </div>
                </div>
              )}
              <div className="px-2.5 py-2 rounded-xl bg-slate-900/90 border border-cyan-500/30">
                <div className="text-[10px] uppercase font-bold text-cyan-300">
                  Engineer Live Mix Fee
                </div>
                <div className="font-mono font-black text-cyan-200 mt-0.5">
                  {formatMoney(activeBreakdown.hostEngineeringFeeCents, pricing.currency)}
                </div>
                <div className="text-[10px] text-slate-500">100% paid on master delivery</div>
              </div>
              <div className="px-2.5 py-2 rounded-xl bg-emerald-950/40 border border-emerald-500/40">
                <div className="text-[10px] uppercase font-bold text-emerald-300">
                  Total Checkout ({pricing.currency})
                </div>
                <div className="font-mono font-black text-emerald-200 text-sm mt-0.5">
                  {formatMoney(activeBreakdown.artistTotalCents, pricing.currency)}
                </div>
                <div className="text-[10px] text-slate-400">
                  {activeBreakdown.stripeProcessingCents > 0
                    ? `Incl. ${formatMoney(activeBreakdown.stripeProcessingCents, pricing.currency)} Stripe fee`
                    : 'No extra card fee added'}
                </div>
              </div>
            </div>

            {activeMarketplace.paymentStructure !== 'full_upfront' &&
              activeBreakdown.remainingBalanceSubtotalCents > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="text-amber-100">
                    <span className="font-bold text-amber-300">
                      {activeMarketplace.paymentStructure === 'deposit_and_balance'
                        ? '2-Stage Deposit Plan:'
                        : 'Deposit Option Available:'}
                    </span>{' '}
                    Pay{' '}
                    <strong className="font-mono text-white">
                      {formatMoney(activeBreakdown.depositDueCents, pricing.currency)}
                    </strong>{' '}
                    deposit to book (settles ShowDrive base now + holds engineer deposit in escrow), then{' '}
                    <strong className="font-mono text-white">
                      {formatMoney(activeBreakdown.remainingBalanceDueCents, pricing.currency)}
                    </strong>{' '}
                    within {activeMarketplace.balanceDeadlineHours || 72}h of delivery to unlock your master.
                  </div>
                </div>
              )}

            <p className="text-[10px] text-slate-400 leading-relaxed">
              Submit your song first for copyright verification. At Stripe Checkout, ShowDrive&apos;s studio base is settled immediately while your engineer&apos;s fee stays safely in escrow until delivery release—or, if you pick the deposit option, pay the remaining balance within {activeMarketplace.balanceDeadlineHours || 72} hours of master delivery to unlock your download (unpaid balances after the deadline forfeit the deposit to your engineer).
            </p>
          </div>

          {/* BAND, SONG, EMAIL, SUNDAY DATE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Band / Artist Name *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={bandName}
                onChange={(e) => setBandName(e.target.value)}
                placeholder="e.g. The Northern Signals"
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Original Song Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={songTitle}
                onChange={(e) => setSongTitle(e.target.value)}
                placeholder="e.g. Midnight on Highway 7"
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Artist Email (for sales@showdrive.ca approval) *
              </label>
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="artist@yourband.com"
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Target Sunday Session Date *
              </label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* ORIGINAL .WAV BACKING TRACK UPLOAD */}
          <div className="p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                Original Backing Track (.WAV preferred) *
              </label>
              <span className="text-[10px] text-slate-500">Max 34 MB</span>
            </div>
            <input
              type="file"
              accept=".wav,audio/wav,.mp3,.m4a,.flac"
              onChange={(e) => setWavFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-cyan-600 file:text-white hover:file:bg-cyan-500 cursor-pointer"
            />
            {wavFile && (
              <div className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="truncate">
                  {wavFile.name} ({(wavFile.size / (1024 * 1024)).toFixed(2)} MB)
                </span>
              </div>
            )}
          </div>

          {/* ORIGINAL LYRICS */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-amber-300" />
                Original Lyrics (Scanned for Copyright &amp; Displayed on Stage) *
              </label>
              <label className="text-[10px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer underline">
                Import .txt / .lrc
                <input
                  type="file"
                  accept=".txt,.lrc,text/plain"
                  onChange={handleLoadLyricsFile}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              required
              rows={5}
              maxLength={24000}
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder="Paste your original song lyrics here..."
              className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
            />
          </div>

          {/* PROOF OF OWNERSHIP */}
          <div className="p-3.5 rounded-2xl bg-neutral-950 border border-amber-500/25 space-y-2.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Proof of Original Ownership (Required for Approval)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  SOCAN / BMI / ASCAP / ISRC / Copyright ID
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={ownershipRegistrationId}
                  onChange={(e) => setOwnershipRegistrationId(e.target.value)}
                  placeholder="e.g. SOCAN #12345678 or ISRC CA-XXX-26-00001"
                  className="w-full px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Attach Proof File (PDF / Screenshot, Optional)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  className="block w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-amber-600 file:text-white cursor-pointer"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Ownership Statement / Band Link / Distributor Proof *
              </label>
              <textarea
                rows={2}
                maxLength={2000}
                value={proofOfOwnershipText}
                onChange={(e) => setProofOfOwnershipText(e.target.value)}
                placeholder="Confirm songwriters, band members, and DistroKid/Bandcamp/SOCAN link proving original ownership..."
                className="w-full px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={ownershipAttestationConfirmed}
                onChange={(e) => setOwnershipAttestationConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-400 rounded cursor-pointer shrink-0"
              />
              <span className="text-[11px] text-slate-300 leading-snug">
                I warrant that I/my band own 100% of the lyrics, composition, and uploaded .wav backing track (no copyrighted covers or commercial karaoke tracks) and agree to automated copyright screening before approval.
              </span>
            </label>
          </div>

          {/* TWO-PARTY RECORDING SERVICES AGREEMENT SIGN-OFF */}
          <div className="p-3.5 rounded-2xl bg-slate-950/95 border border-emerald-500/40 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Two-Party Recording Services Agreement</span>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                {activeMarketplace.turnaroundDays || 5}-Day Delivery
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-[11px] text-slate-300 space-y-1 leading-relaxed">
              <div>
                <strong className="text-white">Contracting Engineer:</strong>{' '}
                {pricing.engineerAccount?.engineerDisplayName || 'ShowDrive House Engineer'}
              </div>
              <div>
                <strong className="text-white">Agreed Package &amp; Rate:</strong>{' '}
                {PACKAGE_TIER_LABELS[packageTier]} ({format === 'audio_video' ? 'Audio + Synced Stage Video' : 'Audio Master .WAV'}) —{' '}
                <span className="font-mono font-bold text-amber-300">
                  {formatMoney(activeBreakdown.artistTotalCents, pricing.currency)}
                </span>
                {activeBreakdown.venueLocationFeeCents > 0 && (
                  <span className="text-fuchsia-300">
                    {' '}
                    (includes {activeBreakdown.venueLocationFeePercentApplied}% house location share for{' '}
                    {activeBreakdown.venueDisplayName || 'Hosting Venue'})
                  </span>
                )}
              </div>
              <div>
                <strong className="text-white">Rights &amp; Countersignature:</strong> You retain 100% copyright ownership of your composition and masters. Submitting attaches your digital signature; your engineer countersigns prior to capture to execute the agreement.
              </div>
              {activeMarketplace.customContractTerms && (
                <div className="pt-1 border-t border-neutral-800 text-amber-200">
                  <strong className="text-amber-300">Engineer Custom Terms:</strong>{' '}
                  {activeMarketplace.customContractTerms}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Performer / Band Representative Digital Signature (Full Legal Name) *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={performerSignedName}
                onChange={(e) => setPerformerSignedName(e.target.value)}
                placeholder="Type your full legal name to sign"
                className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-emerald-500/40 text-xs text-white font-semibold focus:outline-none focus:border-emerald-400"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={serviceAgreementAccepted}
                onChange={(e) => setServiceAgreementAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-emerald-400 rounded cursor-pointer shrink-0"
              />
              <span className="text-[11px] text-slate-200 leading-snug">
                I agree to the engineer&apos;s quoted rate (<strong>{formatMoney(activeBreakdown.artistTotalCents, pricing.currency)}</strong>), turnaround schedule, and escrow release terms, and sign this Recording Services Agreement electronically.
              </span>
            </label>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || slotsFull}
            className="w-full py-3 rounded-2xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-widest shadow-[0_4px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/70 hover:brightness-105 active:translate-y-px transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-cyan-800" />
            <span>
              {slotsFull
                ? 'Selected Sunday Is Full — Pick Another Date'
                : submitting
                ? 'Uploading & Checking Originality...'
                : `Submit Original Song (${PACKAGE_TIER_LABELS[packageTier]} • ${formatMoney(startingCents, pricing.currency)})`}
            </span>
          </button>
        </form>
      )}

      {/* TAB 2: MY SUBMISSIONS & PHONE STAGE VIDEO RECORDER */}
      {subTab === 'sessions' && (
        <div className="space-y-3">
          {paymentBanner && (
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2 ${
                paymentBanner.type === 'success'
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                  : paymentBanner.type === 'error'
                  ? 'bg-red-950/70 border-red-500/40 text-red-200'
                  : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200'
              }`}
            >
              {paymentBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              )}
              <span>{paymentBanner.text}</span>
            </div>
          )}

          {submissions.length === 0 ? (
            <div className="p-6 rounded-3xl bg-neutral-900 border border-neutral-800 text-center space-y-2">
              <Mic2 className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                You haven&apos;t submitted an original song for a Sunday Session yet.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('submit')}
                className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
              >
                Submit Your First Original Song
              </button>
            </div>
          ) : (
            submissions.map((sub) => {
              const payState = sub.paymentStatus || 'unpaid';
              const canInitialCheckout =
                sub.status !== 'denied' &&
                (payState === 'unpaid' || payState === 'checkout_pending');
              const isDepositHeld =
                payState === 'deposit_paid_held' || payState === 'balance_checkout_pending';
              const isForfeited = payState === 'deposit_forfeited';
              const hostPayoutsReady = Boolean(pricing.engineerAccount?.payoutsEnabled);
              const subBreakdown =
                sub.priceBreakdown ||
                computeSingerBreakdown(
                  sub.packageTier || 'single_song',
                  sub.format,
                  activeMarketplace,
                  sub.currency || pricing.currency
                );
              const deadlineInfo = formatDeadlineCountdown(sub.balanceDeadlineAt);
              const chosenPlan: 'deposit' | 'full' =
                activeMarketplace.paymentStructure === 'full_upfront'
                  ? 'full'
                  : activeMarketplace.paymentStructure === 'deposit_and_balance'
                  ? 'deposit'
                  : selectedPlanBySub[sub.id] || 'deposit';
              const termsChecked = Boolean(termsAcceptedBySub[sub.id] || sub.depositTermsAcceptedAt);
              const deadlineHours = activeMarketplace.balanceDeadlineHours || 72;
              const masterReady = Boolean(sub.hasMasterRecording || sub.externalMasterLink);

              return (
              <div
                key={sub.id}
                className="p-4 rounded-3xl bg-neutral-900/95 border border-neutral-800 space-y-3 shadow-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-white truncate">{sub.songTitle}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          sub.status === 'delivered'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : sub.status === 'approved'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : sub.status === 'denied'
                            ? 'bg-red-600/25 text-red-300 border border-red-500/50'
                            : sub.status === 'changes_requested'
                            ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {sub.status === 'pending_review'
                          ? 'Pending Review'
                          : sub.status === 'denied'
                          ? 'Declined (Copyright)'
                          : sub.status === 'changes_requested'
                          ? 'Changes Needed'
                          : sub.status === 'delivered'
                          ? sub.masterDownloadLocked
                            ? 'Master Ready (Locked)'
                            : 'Master Ready'
                          : 'Approved'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          payState === 'paid_held'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                            : payState === 'payout_released'
                            ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/35'
                            : isDepositHeld
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                            : isForfeited
                            ? 'bg-red-600/20 text-red-300 border border-red-500/50'
                            : payState === 'refunded'
                            ? 'bg-slate-700/60 text-slate-300 border border-slate-600'
                            : 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {payState === 'paid_held'
                          ? 'Paid in Full · Held in Escrow'
                          : payState === 'payout_released'
                          ? 'Paid · Completed'
                          : isDepositHeld
                          ? 'Deposit Paid · Balance Due'
                          : isForfeited
                          ? 'Deposit Forfeited'
                          : payState === 'refunded'
                          ? 'Refunded'
                          : 'Payment Due'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {sub.bandName} • Sunday {sub.sessionDate}
                      {sub.packageTier ? ` • ${PACKAGE_TIER_LABELS[sub.packageTier]}` : ''}
                      {sub.sundayTimeSlot ? ` • Slot: ${sub.sundayTimeSlot}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-mono font-black text-amber-300 block">
                      {formatMoney(sub.totalBilledCents ?? sub.feeCents, sub.currency)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Take #{sub.takesUsed || 1} • {sub.format === 'audio_video' ? 'Audio+Video' : 'WAV'}
                    </span>
                  </div>
                </div>

                {/* TWO-PARTY AGREEMENT EXECUTION STATUS & DOWNLOAD */}
                {sub.serviceAgreement && (
                  <div className="p-2.5 rounded-2xl bg-neutral-950/90 border border-neutral-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0 flex items-center gap-2">
                      <FileText
                        className={`w-4 h-4 shrink-0 ${
                          sub.serviceAgreement.status === 'fully_executed'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      />
                      <div className="text-[11px] min-w-0">
                        <div className="font-bold text-white">
                          {sub.serviceAgreement.status === 'fully_executed'
                            ? 'Agreement Fully Executed (Both Parties Signed)'
                            : 'Agreement Signed by You · Awaiting Engineer Countersign'}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Performer: {sub.serviceAgreement.performerSignedName}
                          {sub.serviceAgreement.engineerCountersignedName
                            ? ` · Engineer: ${sub.serviceAgreement.engineerCountersignedName}`
                            : ` · Engineer: ${sub.serviceAgreement.engineerDisplayName}`}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadAgreementCopy(sub)}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-slate-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>Agreement .txt</span>
                    </button>
                  </div>
                )}

                {/* STAGE 1: INITIAL STRIPE CHECKOUT (DEPOSIT OR FULL) */}
                {canInitialCheckout && (
                  <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-cyan-500/30 space-y-2.5">
                    <div className="text-[11px] text-slate-300">
                      <span className="font-bold text-white">Escrow-Protected Stripe Checkout:</span>{' '}
                      ShowDrive Studio Base {formatMoney(subBreakdown.showDriveBaseCents, sub.currency)}
                      {(subBreakdown.venueLocationFeeCents ?? 0) > 0
                        ? ` + Venue Share (${subBreakdown.venueLocationFeePercentApplied}%) ${formatMoney(
                            subBreakdown.venueLocationFeeCents,
                            sub.currency
                          )}`
                        : ''}{' '}
                      + Engineer Fee {formatMoney(subBreakdown.hostEngineeringFeeCents, sub.currency)}
                      {subBreakdown.stripeProcessingCents > 0
                        ? ` + Processing ${formatMoney(subBreakdown.stripeProcessingCents, sub.currency)}`
                        : ''}
                    </div>

                    {activeMarketplace.paymentStructure === 'singer_choice' &&
                      subBreakdown.remainingBalanceSubtotalCents > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPlanBySub((prev) => ({ ...prev, [sub.id]: 'deposit' }))
                            }
                            className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                              chosenPlan === 'deposit'
                                ? 'bg-amber-950/50 border-amber-400 text-white'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="text-[11px] font-black text-amber-300">
                              Pay Deposit Now ({subBreakdown.depositPercentApplied}%)
                            </div>
                            <div className="text-xs font-mono font-black text-white mt-0.5">
                              {formatMoney(subBreakdown.depositDueCents, sub.currency)} today
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Remaining {formatMoney(subBreakdown.remainingBalanceDueCents, sub.currency)} due within {deadlineHours}h of master delivery
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPlanBySub((prev) => ({ ...prev, [sub.id]: 'full' }))
                            }
                            className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                              chosenPlan === 'full'
                                ? 'bg-emerald-950/50 border-emerald-400 text-white'
                                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="text-[11px] font-black text-emerald-300">
                              Pay 100% Upfront (Escrow)
                            </div>
                            <div className="text-xs font-mono font-black text-white mt-0.5">
                              {formatMoney(subBreakdown.artistTotalCents, sub.currency)} total
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Instant download on delivery · You release engineer payout
                            </div>
                          </button>
                        </div>
                      )}

                    <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsChecked}
                        onChange={(e) =>
                          setTermsAcceptedBySub((prev) => ({ ...prev, [sub.id]: e.target.checked }))
                        }
                        className="mt-0.5 w-4 h-4 accent-emerald-400 rounded cursor-pointer shrink-0"
                      />
                      <span className="text-[10px] text-slate-300 leading-relaxed">
                        <strong className="text-white">Payment, Escrow &amp; Deadline Terms:</strong> I understand ShowDrive&apos;s studio base is paid immediately upon checkout while the engineer&apos;s fee is held in escrow. If I choose a deposit, my finished download stays locked until I pay the remaining balance within <strong>{deadlineHours} hours</strong> of master delivery—if unpaid after the deadline, my deposit is forfeited to the engineer. If I pay in full, I may approve and release funds immediately upon delivery, or funds auto-release after {deadlineHours} hours.
                      </span>
                    </label>

                    <div className="flex items-center justify-end gap-2 flex-wrap">
                      {hostPayoutsReady ? (
                        <button
                          type="button"
                          disabled={checkoutBusyId === sub.id || !termsChecked}
                          onClick={() => void handleStartStripeCheckout(sub, chosenPlan)}
                          className="px-4 py-2 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 font-black text-xs shadow cursor-pointer hover:brightness-110 disabled:opacity-45 flex items-center gap-1.5"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {checkoutBusyId === sub.id
                              ? 'Opening Stripe Checkout...'
                              : chosenPlan === 'deposit' && subBreakdown.remainingBalanceSubtotalCents > 0
                              ? `Pay Deposit (${formatMoney(subBreakdown.depositDueCents, sub.currency)}) with Stripe`
                              : `Pay Full (${formatMoney(subBreakdown.artistTotalCents, sub.currency)}) with Stripe`}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-300">
                          Online Stripe checkout activates once the venue engineer completes payout setup (or pay at check-in).
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* STAGE 2: DEPOSIT PAID — REMAINING BALANCE & LOCKED MASTER */}
                {isDepositHeld && (
                  <div className="p-3.5 rounded-2xl bg-amber-950/35 border border-amber-400/45 space-y-2.5">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="space-y-0.5">
                        <div className="text-xs font-black text-amber-200 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {masterReady
                              ? 'Your Master Is Ready — Pay Final Balance to Unlock Download'
                              : 'Deposit Confirmed · ShowDrive Base Paid · Remaining Balance Pending'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono">
                          Deposit Paid: {formatMoney(sub.depositPaidCents || subBreakdown.depositDueCents, sub.currency)} · Remaining Balance:{' '}
                          <strong className="text-amber-300">
                            {formatMoney(sub.balanceDueCents || subBreakdown.remainingBalanceDueCents, sub.currency)}
                          </strong>
                        </div>
                        {deadlineInfo && (
                          <div
                            className={`text-[11px] font-semibold flex items-center gap-1 pt-0.5 ${
                              deadlineInfo.expired ? 'text-red-300' : 'text-cyan-300'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {deadlineInfo.expired
                                ? `Payment window expired (${deadlineInfo.label})`
                                : `Pay before deadline or deposit forfeits: ${deadlineInfo.label}`}
                            </span>
                          </div>
                        )}
                      </div>

                      {!deadlineInfo?.expired && (
                        <button
                          type="button"
                          disabled={checkoutBusyId === sub.id}
                          onClick={() => void handleStartStripeCheckout(sub, 'balance')}
                          className="px-4 py-2 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-black text-xs shadow cursor-pointer hover:brightness-110 disabled:opacity-50 flex items-center gap-1.5"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>
                            {checkoutBusyId === sub.id
                              ? 'Opening Stripe...'
                              : `Pay Final Balance (${formatMoney(
                                  sub.balanceDueCents || subBreakdown.remainingBalanceDueCents,
                                  sub.currency
                                )}) & Unlock`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* DEPOSIT FORFEITED NOTICE */}
                {isForfeited && (
                  <div className="p-3 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-black">Deposit Forfeited — Payment Deadline Expired</div>
                      <div className="text-[11px] text-red-200/85 mt-0.5">
                        The remaining balance was not completed before the deadline. The held deposit share was released to your engineer and the master download remains locked.
                      </div>
                    </div>
                  </div>
                )}

                {/* PAID IN FULL + MASTER DELIVERED: SINGER APPROVE & RELEASE BUTTON */}
                {payState === 'paid_held' && masterReady && (
                  <div className="p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <div className="text-xs font-black text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Master Delivered — Ready to Release Engineer Payment</span>
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Preview or download your track below, then release your engineer&apos;s{' '}
                        <strong className="text-emerald-300 font-mono">
                          {formatMoney(subBreakdown.hostEngineeringFeeCents, sub.currency)}
                        </strong>{' '}
                        fee immediately.
                        {deadlineInfo && !deadlineInfo.expired && (
                          <span className="text-cyan-300 block">
                            Auto-releases automatically if uncontested: {deadlineInfo.label}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={releasingId === sub.id}
                      onClick={() => void handleSingerReleasePayout(sub)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {releasingId === sub.id ? 'Releasing Funds...' : 'Approve Delivery & Release Payment'}
                      </span>
                    </button>
                  </div>
                )}

                {sub.copyrightScan && (
                  <div
                    className={`px-3 py-2 rounded-xl border text-[11px] flex items-start gap-2 ${
                      sub.copyrightScan.verdict === 'clear'
                        ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                        : sub.copyrightScan.verdict === 'infringement_detected'
                        ? 'bg-red-950/50 border-red-500/40 text-red-200'
                        : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                    }`}
                  >
                    {sub.copyrightScan.verdict === 'clear' ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-bold">
                        Copyright Screening:{' '}
                        {sub.copyrightScan.verdict === 'clear'
                          ? 'Cleared as Original'
                          : sub.copyrightScan.verdict === 'infringement_detected'
                          ? 'Copyright Match Detected'
                          : 'Under Host Review'}
                      </div>
                      <div className="opacity-90">{sub.copyrightScan.summary}</div>
                    </div>
                  </div>
                )}

                {sub.checkInCode && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-cyan-950/50 border border-cyan-500/30 text-xs">
                    <span className="text-cyan-200 font-semibold">Sunday Stage Check-In Code:</span>
                    <span className="font-mono font-black text-white tracking-widest">
                      {sub.checkInCode}
                    </span>
                  </div>
                )}

                {sub.hostNote && (
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300">
                    <span className="font-bold text-amber-300">Host Note: </span>
                    {sub.hostNote}
                  </div>
                )}

                {/* PHONE VIDEO CAPTURE FOR APPROVED AUDIO + VIDEO SESSIONS */}
                {(sub.status === 'approved' || sub.status === 'delivered') && sub.format === 'audio_video' && (
                  <div className="p-3 rounded-2xl bg-slate-950/90 border border-amber-500/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                        <Camera className="w-4 h-4" />
                        <span>Singer Phone Video Feed → Host Mini-DAW</span>
                      </div>
                      {sub.hasPhoneVideo && (
                        <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Video Uploaded
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Tap <strong>Start Recording</strong> when you step on stage — audio syncs automatically with ShowDrive&apos;s Mini-DAW, and the instant you tap <strong>Stop</strong>, your video uploads straight to the Host Video Studio for approval!
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void startPhoneCamera(sub.id, facingMode)}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 to-slate-400 text-slate-950 font-black text-[11px] shadow cursor-pointer flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Open Phone Stage Cam</span>
                      </button>

                      <label className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px] cursor-pointer flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Upload Video Clip</span>
                        <input
                          type="file"
                          accept="video/webm,video/mp4,video/quicktime,.webm,.mp4,.mov"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void uploadPhoneVideoToSession(sub, f, f.name);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>

                    {recordingForSessionId === sub.id && (isCamLive || recordedPreviewUrl) && (
                      <div className="space-y-2 pt-2 border-t border-slate-800">
                        {isCamLive && !recordedPreviewUrl && (
                          <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-slate-700">
                            <video
                              ref={videoPreviewRef}
                              muted
                              playsInline
                              className="w-full h-full object-cover"
                            />
                            {isRecordingVideo && (
                              <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono font-black flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                REC {Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, '0')}
                              </div>
                            )}
                          </div>
                        )}

                        {recordedPreviewUrl && (
                          <video
                            src={recordedPreviewUrl}
                            controls
                            playsInline
                            className="w-full rounded-2xl bg-black aspect-video border border-emerald-500/40"
                          />
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {isCamLive && !isRecordingVideo && !recordedPreviewUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() => startPhoneVideoRecording(sub)}
                                className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                                Start Auto-Sync Recording
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMode = facingMode === 'user' ? 'environment' : 'user';
                                  setFacingMode(nextMode);
                                  void startPhoneCamera(sub.id, nextMode);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                              >
                                Flip Camera
                              </button>
                            </>
                          )}

                          {isRecordingVideo && (
                            <button
                              type="button"
                              onClick={stopPhoneVideoRecording}
                              className="px-4 py-1.5 rounded-xl bg-gradient-to-b from-slate-200 to-slate-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Square className="w-3.5 h-3.5 fill-current" />
                              Stop &amp; Auto-Upload to Mini-DAW
                            </button>
                          )}

                          {recordedBlob && !sub.hasPhoneVideo && (
                            <button
                              type="button"
                              disabled={uploadingVideo}
                              onClick={() =>
                                void uploadPhoneVideoToSession(
                                  sub,
                                  recordedBlob,
                                  `${sub.bandName}-${sub.songTitle}-phonecam.webm`,
                                  phoneRecStartedAtRef.current
                                )
                              }
                              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingVideo ? 'Auto-Uploading to Mini-DAW...' : 'Retry Upload to Mini-DAW'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              stopCameraStream();
                              setRecordingForSessionId(null);
                              setRecordedBlob(null);
                              if (recordedPreviewUrl) {
                                URL.revokeObjectURL(recordedPreviewUrl);
                                setRecordedPreviewUrl(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 text-xs font-bold cursor-pointer"
                          >
                            Close Cam
                          </button>
                        </div>
                      </div>
                    )}

                    {videoStatusMsg && recordingForSessionId === sub.id && (
                      <div className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-xl px-2.5 py-1.5">
                        {videoStatusMsg}
                      </div>
                    )}
                  </div>
                )}

                {sub.messages.length > 0 && (
                  <div className="pt-2 border-t border-neutral-800/80 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <Mail className="w-3 h-3 text-cyan-400" />
                      Updates from sales@showdrive.ca
                    </div>
                    {sub.messages.slice(-2).map((m) => (
                      <div
                        key={m.id}
                        className="text-[11px] text-slate-300 bg-neutral-950 rounded-xl px-2.5 py-1.5 border border-neutral-800/80"
                      >
                        <div className="font-bold text-white">{m.subject}</div>
                        <div className="text-slate-400 text-[10px]">{m.body}</div>
                      </div>
                    ))}
                  </div>
                )}

                {sub.hasMasterRecording && !sub.masterDownloadLocked && sub.downloadUrl && (
                  <a
                    href={sub.externalMasterLink ? sub.externalMasterLink : `${sub.downloadUrl}&download=1`}
                    target={sub.externalMasterLink ? '_blank' : undefined}
                    rel={sub.externalMasterLink ? 'noopener noreferrer' : undefined}
                    download={sub.externalMasterLink ? undefined : sub.masterOriginalName || 'ShowDrive-Master'}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {sub.externalMasterLink
                        ? 'Open Private Studio Access Link'
                        : `Download Master Recording (${sub.masterOriginalName || 'Master'})`}
                    </span>
                  </a>
                )}
              </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: MY DOWNLOADS (SINGER PROFILE ARCHIVE) */}
      {subTab === 'downloads' && (
        <div className="space-y-3">
          {lockedMasterSessions.length > 0 && (
            <div className="space-y-2">
              {lockedMasterSessions.map((locked) => (
                <div
                  key={locked.id}
                  className="p-4 rounded-3xl bg-amber-950/35 border border-amber-400/45 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-amber-400" />
                      <span>{locked.songTitle} — Master Ready (Locked)</span>
                    </div>
                    <div className="text-xs text-amber-200/90">
                      {locked.paymentStatus === 'deposit_forfeited'
                        ? 'Payment deadline expired and deposit was forfeited.'
                        : `Pay your remaining balance (${formatMoney(
                            locked.balanceDueCents || 0,
                            locked.currency
                          )}) in My Slots to unlock instant download.`}
                    </div>
                  </div>
                  {locked.paymentStatus !== 'deposit_forfeited' && (
                    <button
                      type="button"
                      onClick={() => setSubTab('sessions')}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Go to My Slots to Unlock</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {deliveredSessions.length === 0 && lockedMasterSessions.length === 0 ? (
            <div className="p-6 rounded-3xl bg-neutral-900 border border-neutral-800 text-center space-y-2">
              <Clock className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                Your mixed Sunday Session recordings will appear right here (and in your Singer Profile) once the host renders your master track.
              </p>
            </div>
          ) : (
            deliveredSessions.map((rec) => {
              const isVideo = Boolean(rec.masterMimeType?.startsWith('video/'));
              return (
                <div
                  key={rec.id}
                  className="p-4 rounded-3xl bg-neutral-900 border border-emerald-500/30 space-y-3 shadow-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-white">{rec.songTitle}</div>
                      <div className="text-xs text-slate-400">
                        {rec.bandName} • Recorded {rec.sessionDate} • Take #{rec.takesUsed || 1}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase">
                      {isVideo ? 'Audio + Video' : 'Studio WAV'}
                    </span>
                  </div>

                  {rec.downloadUrl && !rec.externalMasterLink &&
                    (isVideo ? (
                      <video
                        src={rec.downloadUrl}
                        controls
                        playsInline
                        className="w-full rounded-2xl bg-black aspect-video border border-slate-800"
                      />
                    ) : (
                      <audio src={rec.downloadUrl} controls className="w-full h-10" />
                    ))}

                  {rec.downloadUrl && (
                    <a
                      href={rec.externalMasterLink ? rec.externalMasterLink : `${rec.downloadUrl}&download=1`}
                      target={rec.externalMasterLink ? '_blank' : undefined}
                      rel={rec.externalMasterLink ? 'noopener noreferrer' : undefined}
                      download={rec.externalMasterLink ? undefined : rec.masterOriginalName || `${rec.songTitle}-ShowDrive`}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {rec.externalMasterLink ? 'Open Private Studio Access Link' : 'Download Private Master'}
                      </span>
                    </a>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
