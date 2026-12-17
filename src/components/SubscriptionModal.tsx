import React, { useState, useEffect } from 'react';
import {
  HostSubscriptionTier,
  HostSubscriptionStatus,
  User,
  ReferralRecord,
  ReferralProgramStats,
  WinBackCampaign,
  WinBackTouch,
  TrialMeteredMetric,
  TrialPayPerUsePack,
} from '../types';
import {
  HOST_SUBSCRIPTION_PLANS,
  GUEST_FREE_PLAN,
  PLATFORM_COMPLIANCE,
  TRIAL_PAY_PER_USE_PACKS,
} from '../data/subscriptionPlans';
import { PrivacyContactButton } from './PrivacyContactButton';
import {
  ShieldCheck,
  X,
  Check,
  Zap,
  CreditCard,
  Sparkles,
  HelpCircle,
  ExternalLink,
  Lock,
  Calendar,
  Clock,
  Radio,
  Flame,
  Building2,
  Users,
  AlertTriangle,
  CheckSquare,
  Square,
  Send,
  Mail,
  UserMinus,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  MessageSquare,
  PauseCircle,
  Gift,
  ArrowRight,
  TrendingDown,
  Share2,
  Copy,
  UserPlus,
  Award,
  CheckCircle,
  Play,
  RefreshCw,
  MailCheck,
  Tag,
  DollarSign,
  ChevronRight,
  Wrench,
} from 'lucide-react';
import { TroubleshooterRefundFlow } from './TroubleshooterRefundFlow';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  currentSubscription?: HostSubscriptionStatus;
  onActivatePass: (tier: HostSubscriptionTier, isTrial?: boolean) => void;
  onSubscriptionUpdated?: (sub: HostSubscriptionStatus) => void;
  onApplyDiscount?: (months: number, discountPercent: number) => void;
  onUnsubscribe?: (reasons: string[], feedback: string) => void;
  onClaimFreeMonth?: (months: number, newExpiry?: number) => void;
  onOpenLicensingGuide?: () => void;
  onRequestHostAuth?: (mode: 'signup' | 'login', intent: 'free_trial' | 'checkout') => void;
  initialTab?: 'plans' | 'referrals' | 'winback' | 'support' | 'account';
  isEmbedded?: boolean;
}

export const EXIT_QUESTIONNAIRE_REASONS = [
  {
    id: 'price',
    emoji: '💰',
    label: 'Price is too high / Not cost-effective for my current gig schedule',
  },
  {
    id: 'missing_feature',
    emoji: '🛠️',
    label: 'Missing a specific DJ or Karaoke feature I need for my live show',
  },
  {
    id: 'bugs_stability',
    emoji: '🐞',
    label: 'Encountered software bugs, audio latency, or stability issues during an event',
  },
  {
    id: 'catalog_missing_songs',
    emoji: '🎵',
    label: 'Media vault or karaoke catalog was missing songs my audience requested',
  },
  {
    id: 'mobile_guest_issues',
    emoji: '📱',
    label: 'Guests or singers had trouble scanning the QR code or connecting on mobile',
  },
  {
    id: 'ui_complexity',
    emoji: '🎛️',
    label: 'Interface or modular performance rack was difficult to learn or too complex',
  },
  {
    id: 'mic_mixer_hardware',
    emoji: '🎙️',
    label: 'Live DJ mic talkover, soundcard, or hardware mixer routing conflicts',
  },
  {
    id: 'display_popout',
    emoji: '🖥️',
    label: 'Stage display popout or secondary monitor output did not fit my setup',
  },
  {
    id: 'event_ended',
    emoji: '🏖️',
    label: 'Event, wedding, or venue residency ended (no longer hosting shows right now)',
  },
  {
    id: 'competitor',
    emoji: '🔄',
    label: 'Switched to competitor software (e.g., VirtualDJ, KaraFun, CompuHost, OpenKJ)',
  },
  {
    id: 'other',
    emoji: '📝',
    label: 'Other technical reason or operational issue (specified in comments below)',
  },
];

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currentSubscription,
  onActivatePass,
  onSubscriptionUpdated,
  onApplyDiscount,
  onUnsubscribe,
  onClaimFreeMonth,
  onOpenLicensingGuide,
  onRequestHostAuth,
  initialTab = 'plans',
  isEmbedded = false,
}) => {
  const [activeTab, setActiveTab] = useState<'plans' | 'referrals' | 'winback' | 'support' | 'account'>(initialTab);
  const [selectedTier, setSelectedTier] = useState<HostSubscriptionTier>('pro_dj');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isStartingFreeTrial, setIsStartingFreeTrial] = useState(false);
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const [payingMetric, setPayingMetric] = useState<TrialMeteredMetric | null>(null);
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(false);
  const [trialStatus, setTrialStatus] = useState<{
    isOnFreeTrial: boolean;
    trialEverClaimed: boolean;
    canStartFreeTrial: boolean;
    trialEndsAt?: number;
    postTrialHalfOffEligible: boolean;
    postTrialHalfOffRedeemed: boolean;
    usage: {
      songVideoRecordingsUsed?: number;
      youtubeUrlImportsUsed: number;
      youtubeSearchesUsed: number;
      aiTriviaGenerationsUsed?: number;
      aiCopyrightScansUsed?: number;
      aiTroubleshootCallsUsed: number;
    };
    credits?: Partial<Record<TrialMeteredMetric, number>>;
    limits: {
      durationDays: number;
      maxSongVideoRecordings?: number;
      maxYoutubeUrlImports: number;
      maxYoutubeSearches: number;
      maxAiTriviaGenerations?: number;
      maxAiCopyrightScans?: number;
      maxAiTroubleshootMessages: number;
    };
    payPerUsePacks?: Record<TrialMeteredMetric, TrialPayPerUsePack>;
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccessMessage, setCheckoutSuccessMessage] = useState<string | null>(null);

  // Unsubscribe & Retention Offer Flow State
  const [showExitFlow, setShowExitFlow] = useState(false);
  const [exitStep, setExitStep] = useState<'retention_offer' | 'questionnaire' | 'completed'>('retention_offer');
  const [selectedExitReasons, setSelectedExitReasons] = useState<string[]>([]);
  const [detailedExitFeedback, setDetailedExitFeedback] = useState('');
  const [allowExitContact, setAllowExitContact] = useState(true);
  const [isSubmittingExit, setIsSubmittingExit] = useState(false);
  const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);
  const [retentionSuccessMessage, setRetentionSuccessMessage] = useState<string | null>(null);
  const [exitSubmissionMessage, setExitSubmissionMessage] = useState<string | null>(null);

  // Referral Reference System State
  const [referralStats, setReferralStats] = useState<ReferralProgramStats | null>(null);
  const [isLoadingReferrals, setIsLoadingReferrals] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [isClaimingFreeMonth, setIsClaimingFreeMonth] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [simulatingStepId, setSimulatingStepId] = useState<string | null>(null);

  // Win-Back System State
  const [winBackCampaigns, setWinBackCampaigns] = useState<WinBackCampaign[]>([]);
  const [winBackStats, setWinBackStats] = useState<any>(null);
  const [selectedTouchStage, setSelectedTouchStage] = useState<1 | 2 | 3>(1);
  const [isTriggeringSequence, setIsTriggeringSequence] = useState(false);
  const [isClaimingTrial, setIsClaimingTrial] = useState(false);
  const [winBackMessage, setWinBackMessage] = useState<string | null>(null);

  const userEmail = currentUser?.email || currentSubscription?.stripeEmail || '';
  const isSubscriber = Boolean(currentSubscription?.active);
  const activePlan = HOST_SUBSCRIPTION_PLANS.find((p) => p.id === selectedTier) || HOST_SUBSCRIPTION_PLANS[3];

  // Pricing calculations for 50% discount retention offer
  const regularPriceStr = currentSubscription?.price || '$49.99';
  const regularNumeric = currentSubscription?.tier === 'business_venue' ? 149.0 : 49.99;
  const discountedNumeric = Math.round((regularNumeric * 0.5) * 100) / 100;
  const discountedPriceStr = `$${discountedNumeric.toFixed(2)}`;
  const totalSavingsStr = `$${((regularNumeric - discountedNumeric) * 3).toFixed(2)}`;

  // Load Referral Stats & Win-Back Data on open or tab change
  const fetchReferralStats = async () => {
    setIsLoadingReferrals(true);
    try {
      const res = await fetch(`/api/referrals/stats?email=${encodeURIComponent(userEmail)}&code=CODY-PRO-DJ`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.stats) {
          setReferralStats(data.stats);
        }
      }
    } catch (err) {
      console.warn('Failed to load referral stats:', err);
    } finally {
      setIsLoadingReferrals(false);
    }
  };

  const fetchWinBackData = async () => {
    try {
      const res = await fetch('/api/subscriptions/winback/campaigns');
      if (res.ok) {
        const data = await res.json();
        if (data.campaigns) setWinBackCampaigns(data.campaigns);
        if (data.stats) setWinBackStats(data.stats);
      }
    } catch (err) {
      console.warn('Failed to load win-back campaigns:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setCheckoutError(null);
      const token = localStorage.getItem('pulsebeat_token') || '';
      fetch('/api/stripe/config')
        .then((r) => (r.ok ? r.json() : null))
        .then((cfg) => {
          if (cfg && typeof cfg.stripeConfigured === 'boolean') {
            setStripeConfigured(cfg.stripeConfigured);
          }
        })
        .catch(() => {});
      fetch('/api/stripe/status', {
        headers: token && token !== 'demo_guest_token' ? { Authorization: `Bearer ${token}` } : {},
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((statusData) => {
          if (statusData?.trialStatus) {
            setTrialStatus(statusData.trialStatus);
          }
        })
        .catch(() => {});
      fetchReferralStats();
      fetchWinBackData();
    }
  }, [isOpen, userEmail]);

  if (!isOpen) return null;

  // REFERRAL ACTIONS
  const handleCopyLink = () => {
    const link = referralStats?.referralLink || `${window.location.origin}?ref=CODY-PRO-DJ`;
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    const code = referralStats?.referralCode || 'CODY-PRO-DJ';
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail || !inviteEmail.includes('@')) return;

    setIsSendingInvite(true);
    setReferralFeedback(null);

    try {
      const res = await fetch('/api/referrals/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referrerUserId: currentUser?.id || '',
          referrerEmail: userEmail,
          referralCode: referralStats?.referralCode || 'CODY-PRO-DJ',
          referredEmail: inviteEmail.trim(),
          referredName: inviteName.trim() || 'Fellow Host',
          customMessage: inviteNote.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setReferralFeedback(
          data.message || `🎉 Invitation dispatched to ${inviteEmail}! When their email is verified and pass is active, you earn 1 free month!`
        );
        setInviteEmail('');
        setInviteName('');
        setInviteNote('');
        fetchReferralStats();
      } else {
        setReferralFeedback(data.error || 'Failed to send referral invitation.');
      }
    } catch (err) {
      setReferralFeedback('Error dispatching invitation. Please check the email address.');
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleClaimFreeMonthReward = async () => {
    setIsClaimingFreeMonth(true);
    setReferralFeedback(null);

    try {
      const res = await fetch('/api/referrals/claim-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id || '',
          referrerEmail: userEmail,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setReferralFeedback(data.message || '🎉 1 Free Month claimed! +30 Days added to your subscription.');
        if (onClaimFreeMonth) {
          onClaimFreeMonth(1, data.subscription?.expiresAt);
        }
        fetchReferralStats();
      } else {
        setReferralFeedback(data.error || 'No unclaimed free months available yet.');
      }
    } catch (err) {
      setReferralFeedback('Failed to redeem free month reward.');
    } finally {
      setIsClaimingFreeMonth(false);
    }
  };

  const handleSimulateStep = async (
    referralId: string,
    action: 'signup' | 'verify_email' | 'activate_subscription' | 'complete_both'
  ) => {
    setSimulatingStepId(`${referralId}_${action}`);
    try {
      const res = await fetch('/api/referrals/simulate-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referralId, action, referrerEmail: userEmail }),
      });
      const data = await res.json();
      if (res.ok) {
        setReferralFeedback(`⚡ Simulation: ${data.message}`);
        fetchReferralStats();
      }
    } catch (err) {
      console.warn('Simulation failed:', err);
    } finally {
      setSimulatingStepId(null);
    }
  };

  const handleCreateTestReferral = async () => {
    setSimulatingStepId('create_test');
    try {
      const res = await fetch('/api/referrals/simulate-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_test',
          testEmail: `dj.guest.${Math.floor(Math.random() * 9000 + 1000)}@beats.live`,
          testName: `Guest DJ #${Math.floor(Math.random() * 900 + 100)}`,
          referrerEmail: userEmail,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setReferralFeedback(`✨ Test referral created! Now simulate Email Verification + Subscription to unlock 1 Free Month.`);
        fetchReferralStats();
      }
    } catch (err) {
      console.warn('Test referral creation failed:', err);
    } finally {
      setSimulatingStepId(null);
    }
  };

  // WIN-BACK ACTIONS
  const handleTriggerWinBackSequence = async (stage: 1 | 2 | 3) => {
    setIsTriggeringSequence(true);
    setWinBackMessage(null);
    try {
      const res = await fetch('/api/subscriptions/winback/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id || 'host_user',
          userEmail,
          stage,
          reasons: selectedExitReasons.length > 0 ? selectedExitReasons : ['Price is too high / Not cost-effective for my current gig schedule'],
          feedback: detailedExitFeedback,
          tier: currentSubscription?.tier || selectedTier,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setWinBackMessage(
          `✉️ Touch ${stage} Win-Back email dispatched to ${userEmail || 'your account email'} and logged securely for diagnostic review.`
        );
        fetchWinBackData();
      }
    } catch (err) {
      setWinBackMessage('Failed to trigger win-back sequence.');
    } finally {
      setIsTriggeringSequence(false);
    }
  };

  const handleClaimWinBackTrial = async () => {
    setIsClaimingTrial(true);
    setWinBackMessage(null);
    try {
      const res = await fetch('/api/subscriptions/winback/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id || 'host_user',
          userEmail,
          promoCode: 'WINBACK-3M50',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setWinBackMessage(data.message || '🎉 Welcome back! 3-Month Trial active at $24.99/mo.');
        if (onApplyDiscount) {
          onApplyDiscount(3, 50);
        }
        fetchWinBackData();
      }
    } catch (err) {
      setWinBackMessage('Failed to activate win-back trial pass.');
    } finally {
      setIsClaimingTrial(false);
    }
  };

  const isMonthlySelectedPlan =
    selectedTier === 'creator_streamer' || selectedTier === 'pro_dj' || selectedTier === 'business_venue';
  const postTrialHalfOffAppliesToSelected = Boolean(
    (trialStatus?.postTrialHalfOffEligible || currentSubscription?.postTrialHalfOffEligible) &&
      !trialStatus?.postTrialHalfOffRedeemed &&
      !currentSubscription?.postTrialHalfOffRedeemed &&
      isMonthlySelectedPlan
  );
  const selectedFirstMonthHalfPrice = `$${(activePlan.priceNumeric * 0.5).toFixed(2)}`;

  const handleStartFreeTrial = async () => {
    setIsStartingFreeTrial(true);
    setCheckoutError(null);
    setCheckoutSuccessMessage(null);

    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!currentUser || !token || token === 'demo_guest_token') {
      setIsStartingFreeTrial(false);
      if (onRequestHostAuth) {
        onRequestHostAuth('signup', 'free_trial');
        return;
      }
      setCheckoutError('Please sign in or create a Host account first to start your 14-day free trial.');
      return;
    }

    try {
      const res = await fetch('/api/subscriptions/start-free-trial', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not start the 14-day free trial.');
        return;
      }

      if (data.subscription && onSubscriptionUpdated) {
        onSubscriptionUpdated(data.subscription);
      }

      setTrialStatus({
        isOnFreeTrial: true,
        trialEverClaimed: true,
        canStartFreeTrial: false,
        trialEndsAt: data.subscription?.trialEndsAt || data.subscription?.expiresAt,
        postTrialHalfOffEligible: true,
        postTrialHalfOffRedeemed: false,
        usage: data.subscription?.trialUsage || {
          songVideoRecordingsUsed: 0,
          youtubeUrlImportsUsed: 0,
          youtubeSearchesUsed: 0,
          aiTriviaGenerationsUsed: 0,
          aiCopyrightScansUsed: 0,
          aiTroubleshootCallsUsed: 0,
        },
        credits: data.subscription?.trialPayPerUseCredits || {},
        limits: data.trialLimits || {
          durationDays: 14,
          maxSongVideoRecordings: 2,
          maxYoutubeUrlImports: 15,
          maxYoutubeSearches: 25,
          maxAiTriviaGenerations: 3,
          maxAiCopyrightScans: 3,
          maxAiTroubleshootMessages: 10,
        },
        payPerUsePacks: data.trialPayPerUsePacks || TRIAL_PAY_PER_USE_PACKS,
      });

      setCheckoutSuccessMessage(
        data.message ||
          '14-Day Free Trial activated! All free booth tools plus MIDI & VB-Cable DAW Bridge routing are unlocked for 14 days, with metered trial limits on API tools and recording exports.'
      );
    } catch {
      setCheckoutError('Unable to reach the server to activate your free trial. Please try again.');
    } finally {
      setIsStartingFreeTrial(false);
    }
  };

  const handlePayPerUseTopUp = async (metric: TrialMeteredMetric) => {
    setPayingMetric(metric);
    setCheckoutError(null);
    setCheckoutSuccessMessage(null);
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!currentUser || !token || token === 'demo_guest_token') {
      setPayingMetric(null);
      onRequestHostAuth?.('login', 'checkout');
      return;
    }

    try {
      const res = await fetch('/api/trial/pay-per-use/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ metric }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not start Pay-Per-Use checkout.');
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setCheckoutError('Unable to reach the server to start Pay-Per-Use checkout.');
    } finally {
      setPayingMetric(null);
    }
  };

  // CHECKOUT, BILLING PORTAL & SANDBOX TEST PASS
  const handleStripeCheckout = async () => {
    setIsProcessing(true);
    setCheckoutSuccessMessage(null);
    setCheckoutError(null);

    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!currentUser || !token || token === 'demo_guest_token') {
      setIsProcessing(false);
      if (onRequestHostAuth) {
        onRequestHostAuth('signup', 'checkout');
        return;
      }
      setCheckoutError('Please sign in to a Host account first so your Stripe pass is linked to your profile.');
      return;
    }

    try {
      const res = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          tierId: selectedTier,
          applyPostTrialHalfOff: postTrialHalfOffAppliesToSelected,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Could not start Stripe Checkout.');
        setIsProcessing(false);
        return;
      }

      if (data && data.url) {
        window.location.href = data.url;
        return;
      }

      setCheckoutError('Stripe did not return a checkout URL. Verify your server Stripe configuration.');
    } catch {
      setCheckoutError('Unable to reach the Stripe checkout server. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenBillingPortal = async () => {
    setIsOpeningPortal(true);
    setCheckoutError(null);
    try {
      const token = localStorage.getItem('pulsebeat_token') || '';
      const res = await fetch('/api/stripe/customer-portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setCheckoutError(data.error || 'Could not open Stripe Billing Portal.');
        return;
      }
      window.location.href = data.url;
    } catch {
      setCheckoutError('Unable to open Stripe Billing Portal right now.');
    } finally {
      setIsOpeningPortal(false);
    }
  };

  const handleInstantTestPass = async () => {
    setCheckoutError(null);
    const token = localStorage.getItem('pulsebeat_token') || '';
    if (!token || token === 'demo_guest_token') {
      setCheckoutError('Sign in to a Host account first to activate a 24h Sandbox Test Pass.');
      return;
    }
    await onActivatePass(selectedTier, true);
    setCheckoutSuccessMessage(`Sandbox Test Pass activated for ${activePlan.name}. Built-in YouTube Search unlocked for preview testing.`);
    setTimeout(() => onClose(), 1400);
  };

  // RETENTION DISCOUNT & EXIT QUESTIONNAIRE
  const handleToggleExitReason = (reasonLabel: string) => {
    setSelectedExitReasons((prev) =>
      prev.includes(reasonLabel) ? prev.filter((r) => r !== reasonLabel) : [...prev, reasonLabel]
    );
  };

  const handleSelectAllExitReasons = () => {
    if (selectedExitReasons.length === EXIT_QUESTIONNAIRE_REASONS.length) {
      setSelectedExitReasons([]);
    } else {
      setSelectedExitReasons(EXIT_QUESTIONNAIRE_REASONS.map((r) => r.label));
    }
  };

  const handleClaimRetentionDiscount = async () => {
    setIsApplyingDiscount(true);
    const token = localStorage.getItem('pulsebeat_token') || '';
    try {
      const res = await fetch('/api/subscriptions/apply-discount', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          discountPercent: 50,
          discountMonths: 3,
          tier: currentSubscription?.tier || selectedTier,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setRetentionSuccessMessage(data.error || 'Please sign in to apply this retention offer.');
        setExitStep('completed');
        return;
      }
      if (onApplyDiscount) onApplyDiscount(3, 50);

      setRetentionSuccessMessage(
        data.message ||
          `Exclusive 50% discount applied! You will pay only ${discountedPriceStr}/mo for the next 3 months (Saving ${totalSavingsStr}). Regular pricing of ${regularPriceStr} resumes automatically in month 4.`
      );
      setExitStep('completed');
    } catch {
      setRetentionSuccessMessage('Could not reach the billing server to apply the retention discount. Please try again.');
      setExitStep('completed');
    } finally {
      setIsApplyingDiscount(false);
    }
  };

  const handleSubmitExitQuestionnaire = async (e: React.FormEvent) => {
    e.preventDefault();
    const reasonsToSubmit =
      selectedExitReasons.length > 0 ? selectedExitReasons : ['Cancelled without exit survey'];
    const token = localStorage.getItem('pulsebeat_token') || '';

    setIsSubmittingExit(true);
    try {
      const res = await fetch('/api/subscriptions/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reasons: reasonsToSubmit,
          feedback: detailedExitFeedback.trim(),
          allowContact: allowExitContact,
          tier: currentSubscription?.tier || selectedTier,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setExitSubmissionMessage(
          data.error || 'Please sign in to your Host account before cancelling your subscription.'
        );
        setExitStep('completed');
        return;
      }

      if (onUnsubscribe) onUnsubscribe(reasonsToSubmit, detailedExitFeedback.trim());

      setExitSubmissionMessage(
        data.message ||
          'Your cancellation has been confirmed and logged securely. Your subscription will not renew.'
      );
      setExitStep('completed');
    } catch {
      setExitSubmissionMessage(
        'Could not reach the billing server. Please try again or use the Privacy Contact button for immediate cancellation.'
      );
      setExitStep('completed');
    } finally {
      setIsSubmittingExit(false);
    }
  };

  return (
    <div className={isEmbedded ? "w-full animate-fadeIn" : "fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"}>
      <div className={`relative w-full ${isEmbedded ? "rounded-3xl shadow-2xl" : "max-w-5xl my-auto max-h-[95vh] rounded-3xl shadow-2xl"} bg-neutral-900 border border-neutral-800 overflow-hidden flex flex-col`}>
        {/* TOP HEADER */}
        <div className="px-6 py-4 border-b border-neutral-800 bg-neutral-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-fuchsia-600 via-purple-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-600/30">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white font-display">
                  ShowDrive Host Hub &amp; Subscriptions
                </h2>
                <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Stripe Verified
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Host Passes, Referral Free Months &amp; Subscription Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="px-6 py-2.5 bg-neutral-950/90 border-b border-neutral-800 flex items-center gap-2 overflow-x-auto text-xs shrink-0">
          <button
            onClick={() => setActiveTab('plans')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'plans'
                ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Host Plans &amp; Passes</span>
          </button>

          <button
            onClick={() => setActiveTab('referrals')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'referrals'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <Gift className="w-3.5 h-3.5 text-emerald-400" />
            <span>Refer &amp; Earn Free Months</span>
            <span className="px-1.5 py-0.2 rounded bg-emerald-400/20 text-emerald-300 text-[10px] font-black border border-emerald-400/30">
              +1 Free Month
            </span>
          </button>

          <button
            onClick={() => setActiveTab('winback')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'winback'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            <span>Win-Back Retention Hub</span>
            <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 text-[10px] font-black border border-amber-400/30">
              3-Mo Trial
            </span>
          </button>

          <button
            onClick={() => setActiveTab('support')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'support'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-sky-300" />
            <span>Troubleshooter &amp; Refunds</span>
          </button>

          <button
            onClick={() => setActiveTab('account')}
            className={`px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
              activeTab === 'account'
                ? 'bg-neutral-700 text-white shadow-md'
                : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Account &amp; Unsubscribe</span>
          </button>
        </div>

        {/* ACCOUNT PROFILE SUB-BAR */}
        <div className="px-6 py-2.5 bg-neutral-950/60 border-b border-neutral-800/60 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-neutral-500 font-medium">Host Account:</span>
            <span className="text-white font-bold">{currentUser?.username || 'Default Host'}</span>
            {userEmail && <span className="text-neutral-500 font-mono">({userEmail})</span>}
          </div>

          <div className="flex items-center gap-3">
            {currentSubscription?.freeMonthsClaimed ? (
              <span className="text-emerald-400 font-semibold flex items-center gap-1 text-[11px]">
                <Gift className="w-3 h-3" />
                <span>{currentSubscription.freeMonthsClaimed} Free Month(s) Applied</span>
              </span>
            ) : null}

            {isSubscriber ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1 text-[11px]">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                <span>
                  {currentSubscription?.discountApplied ? '50% Retention Pass' : 'Active Pass'}: {currentSubscription?.tierName || 'Pro DJ'}
                </span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-neutral-800 text-neutral-400 font-medium text-[11px]">
                Free Guest Tier
              </span>
            )}
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* ========================================================================= */}
          {/* TAB 1: REFER & EARN FREE MONTHS (REFERENCE SYSTEM)                        */}
          {/* ========================================================================= */}
          {activeTab === 'referrals' && (
            <div className="space-y-6 animate-fadeIn">
              {/* HERO BANNER & RULE DEFINITION */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/70 via-neutral-900 to-neutral-900 border border-emerald-500/40 relative overflow-hidden">
                <div className="relative z-10 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                    <Gift className="w-4 h-4 text-emerald-400" />
                    <span>Host Reference &amp; Referral Program</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-white font-display">
                    Give a Colleague DJ ShowDrive &mdash; Get 1 Free Month ($49.99 Value)
                  </h3>
                  <p className="text-xs text-neutral-300 max-w-3xl leading-relaxed">
                    Refer fellow DJs, karaoke hosts, or venue managers. As soon as your referral is verified as a sign up through{' '}
                    <strong className="text-emerald-300 underline underline-offset-2">email verification</strong> AND{' '}
                    <strong className="text-emerald-300 underline underline-offset-2">subscription activation</strong>, you receive{' '}
                    <strong className="text-white">1 Full Free Month (+30 Days Extension)</strong> credited directly to your subscription!
                  </p>
                </div>
              </div>

              {/* FEEDBACK BANNER */}
              {referralFeedback && (
                <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{referralFeedback}</span>
                  </div>
                  <button
                    onClick={() => setReferralFeedback(null)}
                    className="text-neutral-400 hover:text-white text-xs underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* 3-STEP VERIFICATION PIPELINE TRACKER */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-neutral-800 text-neutral-300 font-bold text-xs flex items-center justify-center">
                      1
                    </span>
                    <Share2 className="w-4 h-4 text-neutral-400" />
                  </div>
                  <h4 className="text-xs font-bold text-white">Share Referral Link</h4>
                  <p className="text-[11px] text-neutral-400 leading-normal">
                    Give your unique link or code to a fellow DJ or venue host.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-cyan-950 text-cyan-400 font-bold text-xs flex items-center justify-center border border-cyan-800/40">
                      2
                    </span>
                    <MailCheck className="w-4 h-4 text-cyan-400" />
                  </div>
                  <h4 className="text-xs font-bold text-white">Email Verified</h4>
                  <p className="text-[11px] text-neutral-400 leading-normal">
                    Referred host completes email address confirmation token.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-purple-950 text-purple-400 font-bold text-xs flex items-center justify-center border border-purple-800/40">
                      3
                    </span>
                    <ShieldCheck className="w-4 h-4 text-purple-400" />
                  </div>
                  <h4 className="text-xs font-bold text-white">Subscription Active</h4>
                  <p className="text-[11px] text-neutral-400 leading-normal">
                    Referred host activates any paid host pass (or trial).
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-950/80 to-neutral-950 border border-emerald-500/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500 text-neutral-950 font-black text-xs flex items-center justify-center">
                      🎁
                    </span>
                    <Award className="w-4 h-4 text-emerald-400" />
                  </div>
                  <h4 className="text-xs font-bold text-emerald-300">1 Free Month Awarded</h4>
                  <p className="text-[11px] text-neutral-300 leading-normal">
                    +30 days free pass applied immediately to your host account.
                  </p>
                </div>
              </div>

              {/* CODE, LINK & REWARD WALLET ROW */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* SHARE LINK & DIRECT INVITE (7 cols) */}
                <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-emerald-400" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                        Your Unique Referral Assets
                      </h4>
                    </div>
                    <span className="text-[11px] text-neutral-500">Unrestricted Invites</span>
                  </div>

                  {/* CODE & LINK INPUTS */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                        Your Referral Code:
                      </label>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-700 font-mono font-bold text-emerald-300 text-xs tracking-wider">
                          {referralStats?.referralCode || 'CODY-PRO-DJ'}
                        </div>
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                        Direct Invite Link (With Auto-Referral Tracking):
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={referralStats?.referralLink || `${window.location.origin}?ref=CODY-PRO-DJ`}
                          className="flex-1 px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-700 font-mono text-neutral-300 text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCopyLink}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-900/30 transition cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>{copiedLink ? 'Copied Link!' : 'Copy Link'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* DIRECT EMAIL INVITE FORM */}
                  <form onSubmit={handleSendInvite} className="pt-3 border-t border-neutral-800 space-y-3">
                    <label className="block text-xs font-bold text-white">
                      Invite a Colleague DJ Directly via Email:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="colleague.dj@gmail.com"
                        className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="Colleague Name (e.g. DJ Marcus)"
                        className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inviteNote}
                        onChange={(e) => setInviteNote(e.target.value)}
                        placeholder="Optional personal note (e.g. Check out this live karaoke & trivia system!)"
                        className="flex-1 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={isSendingInvite || !inviteEmail}
                        className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSendingInvite ? 'Sending...' : 'Send Invite'}</span>
                      </button>
                    </div>
                    <span className="text-[10px] text-neutral-500 block">
                      Dispatched securely with referral tracking enabled.
                    </span>
                  </form>
                </div>

                {/* REWARDS WALLET & CLAIM CENTER (5 cols) */}
                <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-neutral-950 to-emerald-950/30 border border-emerald-500/40 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-emerald-400" />
                        <span>Reward Wallet</span>
                      </span>
                      <span className="text-[10px] text-neutral-400 font-mono">
                        $49.99/mo Pro Value
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-neutral-900/90 border border-emerald-500/30 text-center space-y-1">
                      <p className="text-[11px] text-neutral-400">Available Free Month Credits:</p>
                      <h4 className="text-2xl font-black text-white font-display text-emerald-300">
                        {referralStats?.unclaimedFreeMonths || 0} Month(s)
                      </h4>
                      <p className="text-[10px] text-neutral-400">
                        ({(referralStats?.unclaimedFreeMonths || 0) * 30} Days Extension Available)
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleClaimFreeMonthReward}
                      disabled={isClaimingFreeMonth || (referralStats?.unclaimedFreeMonths || 0) === 0}
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      <span>
                        {isClaimingFreeMonth
                          ? 'Applying 30-Day Credit...'
                          : (referralStats?.unclaimedFreeMonths || 0) > 0
                          ? `Claim 1 Free Month (+30 Days Access)`
                          : 'No Unclaimed Free Months Yet'}
                      </span>
                    </button>
                  </div>

                  {/* LIFETIME METRICS */}
                  <div className="pt-3 border-t border-neutral-800/80 grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-lg bg-neutral-900/60">
                      <span className="text-[10px] text-neutral-400 block">Invited</span>
                      <span className="text-sm font-bold text-white">{referralStats?.totalInvited || 0}</span>
                    </div>
                    <div className="p-2 rounded-lg bg-neutral-900/60">
                      <span className="text-[10px] text-neutral-400 block">Verified</span>
                      <span className="text-sm font-bold text-cyan-400">
                        {referralStats?.totalEmailVerified || 0}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-neutral-900/60">
                      <span className="text-[10px] text-neutral-400 block">Subscribed</span>
                      <span className="text-sm font-bold text-emerald-400">
                        {referralStats?.totalSubscriptionActivated || 0}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* REFERRAL VERIFICATION PIPELINE TABLE */}
              <div className="p-4 sm:p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      Live Referrals Verification Pipeline
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      Track the verification stages of each referred host. 1 Free Month unlocks when both Email &amp; Subscription are confirmed.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCreateTestReferral}
                      disabled={simulatingStepId !== null}
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                      <span>+ Add Test Colleague</span>
                    </button>
                    <button
                      type="button"
                      onClick={fetchReferralStats}
                      disabled={isLoadingReferrals}
                      className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white transition cursor-pointer"
                      title="Refresh referrals list"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReferrals ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* TABLE OF REFERRALS */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-neutral-300">
                    <thead className="bg-neutral-900 text-neutral-400 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3 rounded-l-lg">Referred Host</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Step 1: Email Verified</th>
                        <th className="py-2.5 px-3">Step 2: Subscription Active</th>
                        <th className="py-2.5 px-3">Free Month Status</th>
                        <th className="py-2.5 px-3 rounded-r-lg text-right">Verification Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-900">
                      {referralStats?.referrals && referralStats.referrals.length > 0 ? (
                        referralStats.referrals.map((ref) => {
                          const isEmailDone = Boolean(ref.emailVerifiedAt);
                          const isSubDone = Boolean(ref.subscriptionActivatedAt);
                          const isRewardUnlocked = ref.status === 'reward_granted';

                          return (
                            <tr key={ref.id} className="hover:bg-neutral-900/50 transition">
                              <td className="py-3 px-3">
                                <div className="font-bold text-white">{ref.referredName || 'DJ Host'}</div>
                                <div className="text-[11px] text-neutral-500 font-mono">{ref.referredEmail}</div>
                              </td>

                              <td className="py-3 px-3 text-[11px] text-neutral-400">
                                {new Date(ref.createdAt).toLocaleDateString()}
                              </td>

                              <td className="py-3 px-3">
                                {isEmailDone ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-md">
                                    <CheckCircle className="w-3 h-3 text-cyan-400" />
                                    <span>Verified</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded-md">
                                    <Clock className="w-3 h-3 text-amber-500" />
                                    <span>Pending Email</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3">
                                {isSubDone ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-400 bg-purple-950/60 border border-purple-800/40 px-2 py-0.5 rounded-md">
                                    <CheckCircle className="w-3 h-3 text-purple-400" />
                                    <span>Active ({ref.subscriptionTier || 'Pro DJ'})</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded-md">
                                    <Clock className="w-3 h-3 text-amber-500" />
                                    <span>Pending Pass</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3">
                                {ref.rewardClaimed ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-2 py-0.5 rounded-md">
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>+30 Days Claimed</span>
                                  </span>
                                ) : isRewardUnlocked ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-300 bg-emerald-500/20 border border-emerald-500/50 px-2 py-0.5 rounded-md animate-pulse">
                                    <Gift className="w-3 h-3 text-emerald-400" />
                                    <span>1 Free Month Ready</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                                    <Lock className="w-3 h-3 text-neutral-600" />
                                    <span>Locked (Needs both)</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {!isEmailDone && (
                                    <button
                                      type="button"
                                      onClick={() => handleSimulateStep(ref.id, 'verify_email')}
                                      disabled={simulatingStepId !== null}
                                      className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[10px] text-cyan-300 font-medium transition cursor-pointer"
                                      title="Simulate referee clicking email verification token"
                                    >
                                      ✓ Verify Email
                                    </button>
                                  )}

                                  {!isSubDone && (
                                    <button
                                      type="button"
                                      onClick={() => handleSimulateStep(ref.id, 'activate_subscription')}
                                      disabled={simulatingStepId !== null}
                                      className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-[10px] text-purple-300 font-medium transition cursor-pointer"
                                      title="Simulate referee activating host pass"
                                    >
                                      ✓ Activate Sub
                                    </button>
                                  )}

                                  {(!isEmailDone || !isSubDone) && (
                                    <button
                                      type="button"
                                      onClick={() => handleSimulateStep(ref.id, 'complete_both')}
                                      disabled={simulatingStepId !== null}
                                      className="px-2 py-1 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-700/50 text-[10px] text-emerald-300 font-bold transition cursor-pointer"
                                      title="Simulate both verification steps and grant 1 free month"
                                    >
                                      ⚡ Complete Both
                                    </button>
                                  )}

                                  {isRewardUnlocked && !ref.rewardClaimed && (
                                    <button
                                      type="button"
                                      onClick={handleClaimFreeMonthReward}
                                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[10px] text-white font-bold transition cursor-pointer"
                                    >
                                      🎁 Claim Month
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-neutral-500">
                            No referrals logged yet. Share your code or enter a colleague's email above to start earning free months!
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: WIN-BACK RETENTION HUB                                             */}
          {/* ========================================================================= */}
          {activeTab === 'winback' && (
            <div className="space-y-6 animate-fadeIn">
              {/* WIN-BACK BANNER */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-950/60 via-neutral-900 to-neutral-900 border border-amber-500/40 space-y-2">
                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
                  <RotateCcw className="w-4 h-4 text-amber-400" />
                  <span>Win-Back Retention Console &amp; Automated Email Sequences</span>
                </div>
                <h3 className="text-lg sm:text-xl font-black text-white font-display">
                  Recover Cancelled Hosts with a 3-Month Discounted Trial ($24.99/mo)
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed max-w-3xl">
                  When a host unsubscribes, the system schedules a personalized 3-touch sequence addressing their specific exit reasons
                  (e.g., price sensitivity, audio latency, or catalog requests) offering a 50% discount for 3 months before returning to regular pricing.
                </p>
              </div>

              {/* FEEDBACK BANNER */}
              {winBackMessage && (
                <div className="p-3.5 rounded-xl bg-amber-950/80 border border-amber-500/50 text-amber-200 text-xs flex items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{winBackMessage}</span>
                  </div>
                  <button
                    onClick={() => setWinBackMessage(null)}
                    className="text-neutral-400 hover:text-white text-xs underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* KPI STATS */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-bold block">Target Offer</span>
                  <span className="text-sm font-black text-amber-300 mt-1 block">50% Off for 3 Months</span>
                  <span className="text-[10px] text-neutral-500">$24.99/mo ($75 total savings)</span>
                </div>

                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-bold block">Sequence Schedule</span>
                  <span className="text-sm font-black text-white mt-1 block">3-Touch Cadence</span>
                  <span className="text-[10px] text-neutral-500">Day 1, Day 7 &amp; Day 14</span>
                </div>

                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-bold block">Benchmark Recovery</span>
                  <span className="text-sm font-black text-emerald-400 mt-1 block">
                    {winBackStats?.conversionRate || '34%'} Conversion
                  </span>
                  <span className="text-[10px] text-neutral-500">Industry leading win-back</span>
                </div>

                <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                  <span className="text-[10px] text-neutral-400 uppercase font-bold block">Diagnostic Reviews</span>
                  <span className="text-sm font-black text-white mt-1 block truncate">
                    Privacy &amp; Support Inbox
                  </span>
                  <span className="text-[10px] text-neutral-500">Direct engineering feedback</span>
                </div>
              </div>

              {/* 3-TOUCH SEQUENCE SELECTION TABS & LIVE PREVIEW */}
              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      Automated Win-Back Email Sequences &amp; Template Previewer
                    </h4>
                    <p className="text-[11px] text-neutral-400">
                      Personalized with the host&apos;s optional exit feedback (sent only to CASL-consented recipients)
                    </p>
                  </div>

                  {/* TOUCH SELECTOR BUTTONS */}
                  <div className="flex items-center gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setSelectedTouchStage(1)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        selectedTouchStage === 1 ? 'bg-amber-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Touch 1 (Day 1)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTouchStage(2)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        selectedTouchStage === 2 ? 'bg-amber-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Touch 2 (Day 7)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTouchStage(3)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        selectedTouchStage === 3 ? 'bg-amber-600 text-white' : 'text-neutral-400 hover:text-white'
                      }`}
                    >
                      Touch 3 (Day 14)
                    </button>
                  </div>
                </div>

                {/* EMAIL TEMPLATE PREVIEW BOX */}
                <div className="rounded-xl border border-neutral-800 bg-neutral-900/90 overflow-hidden text-xs">
                  <div className="px-4 py-3 bg-neutral-950 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-amber-400" />
                      <span className="font-bold text-white">
                        {selectedTouchStage === 1 && 'Subject: 50% Off 3-Month Trial: We Want to Win You Back to ShowDrive!'}
                        {selectedTouchStage === 2 && 'Subject: What we improved since your last gig + Your 3-Month Trial ($24.99/mo)'}
                        {selectedTouchStage === 3 && 'Subject: Final Notice: Custom Soundpads & Profiles Archive (Claim 3-Mo Pass)'}
                      </span>
                    </div>
                    <span className="text-[10px] text-neutral-500 font-mono">
                      To: {userEmail || 'Signed-in Host Email'}
                    </span>
                  </div>

                  <div className="p-5 space-y-4 text-neutral-300 leading-relaxed">
                    {selectedTouchStage === 1 && (
                      <>
                        <p className="font-semibold text-white">Hey {currentUser?.username || 'Host'},</p>
                        <p>
                          We saw that you recently cancelled your ShowDrive subscription. We take your feedback seriously, especially regarding{' '}
                          <span className="text-amber-300 font-medium">pricing and performance economics</span>.
                        </p>
                        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-600/30 space-y-2">
                          <h5 className="font-bold text-white text-xs">
                            🎁 Exclusive Win-Back Offer: 3-Month Discounted Trial for $24.99/mo CAD
                          </h5>
                          <p className="text-[11px] text-neutral-300">
                            Keep your gigs going with zero friction. You get full access to Dual Decks, the Live Request Queue, Crowd Trivia, and Stage Popout for 50% off for 3 months ($74.98 CAD total savings). Regular pricing resumes only in month 4.
                          </p>
                        </div>
                        <p className="text-[11px] text-neutral-400">
                          Use promo code <strong className="text-white font-mono">WINBACK-3M50</strong> or click the button below to reactivate instantly.
                        </p>
                      </>
                    )}

                    {selectedTouchStage === 2 && (
                      <>
                        <p className="font-semibold text-white">Hey {currentUser?.username || 'Host'},</p>
                        <p>
                          Our engineering team just pushed low-latency WebAudio upgrades, offline caching, and streamlined host rack customization based on host reviews.
                        </p>
                        <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                          <h5 className="font-bold text-white text-xs">🛠️ What We Updated For Your Live Show:</h5>
                          <ul className="list-disc list-inside space-y-1 text-[11px] text-neutral-300">
                            <li>Hardware DJ Mic Talkover Ducking with dedicated audio stream channels</li>
                            <li>Zero-latency soundpad cueing and instant singer countdown management</li>
                            <li>Enhanced mobile QR code connection speed for crowds and singers</li>
                          </ul>
                        </div>
                        <p className="text-[11px] text-neutral-400">
                          Your 50% discount trial pass ($24.99/mo for 3 months) is still waiting on your account.
                        </p>
                      </>
                    )}

                    {selectedTouchStage === 3 && (
                      <>
                        <p className="font-semibold text-white">Hey {currentUser?.username || 'Host'},</p>
                        <p>
                          This is a friendly final notice before your custom soundboard presets, singer history archives, and venue configurations are archived.
                        </p>
                        <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-800/40 space-y-2">
                          <h5 className="font-bold text-rose-300 text-xs">⏳ Final Chance to Lock In 3 Months at $24.99/mo</h5>
                          <p className="text-[11px] text-neutral-300">
                            Reactivate your host pass today and retain all your custom sound FX, leaderboards, and singer performance records with complete continuity.
                          </p>
                        </div>
                      </>
                    )}

                    <div className="pt-2 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleClaimWinBackTrial}
                        disabled={isClaimingTrial}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-fuchsia-600 hover:from-amber-500 hover:to-fuchsia-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-amber-900/30 transition cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isClaimingTrial ? 'Activating Trial...' : 'Claim 3-Month Trial ($24.99/mo)'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTriggerWinBackSequence(selectedTouchStage)}
                        disabled={isTriggeringSequence}
                        className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 text-neutral-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isTriggeringSequence ? 'Dispatching...' : `Trigger Touch ${selectedTouchStage} Email`}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: HOST PLANS & STRIPE PASSES                                         */}
          {/* ========================================================================= */}
          {activeTab === 'plans' && (
            <div className="space-y-6 animate-fadeIn">
              {/* CURRENT SUBSCRIPTION STATUS IF ACTIVE */}
              {currentSubscription?.active && (
                <div className="p-4 rounded-2xl bg-neutral-950 border border-fuchsia-500/40 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-fuchsia-500/20 text-fuchsia-400 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-white">Active Pass: {currentSubscription.tierName}</p>
                        {currentSubscription.discountApplied && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-black">
                            50% OFF RATE
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        {currentSubscription.discountApplied
                          ? `Locked in at ${currentSubscription.price}/mo (${currentSubscription.discountMonthsRemaining || 3} months remaining)`
                          : currentSubscription.isTrial
                          ? 'Sandbox Test Pass'
                          : 'Paid Subscription'}{' '}
                        • Expires in {Math.max(0, Math.round((currentSubscription.expiresAt - Date.now()) / (1000 * 3600)))} hours
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-fuchsia-400 bg-fuchsia-500/10 px-2.5 py-1 rounded-lg border border-fuchsia-500/30">
                    Host Deck Unlocked
                  </span>
                </div>
              )}

              {/* 14-DAY FREE TRIAL & POST-TRIAL 50% OFF FIRST MONTH HERO */}
              {(!trialStatus?.trialEverClaimed && !currentSubscription?.trialEverClaimed && !(currentSubscription?.active && currentSubscription.tier !== 'free_trial')) ? (
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-fuchsia-950/70 via-purple-950/60 to-amber-950/50 border border-fuchsia-500/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 text-[10px] font-black uppercase tracking-wider">
                        14-Day Free Trial · $0 Today
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                        Then 50% Off Month 1
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      Try Full ShowDrive Host Functionality Free for 2 Weeks
                    </h3>
                    <p className="text-xs text-neutral-300 leading-relaxed max-w-2xl">
                      Every zero-cost DJ, Karaoke, Local Vault, Stage Display, Offline Game Show, and <strong className="text-white">MIDI + VB-Cable DAW Bridge</strong> feature stays unlocked for all 14 days with no credit card required. Features with API or recording costs include free trial limits (<strong className="text-white">2 song &amp; video exports</strong>, <strong className="text-white">15 YouTube URL imports</strong>, <strong className="text-white">25 searches</strong>, <strong className="text-white">3 AI trivia packs</strong>, <strong className="text-white">3 copyright scans</strong>)—once a limit is up, pay cost-of-use, subscribe (<strong className="text-amber-300">50% off Month 1</strong>), or leave just that part locked.
                    </p>
                  </div>

                  {currentUser ? (
                    <button
                      type="button"
                      onClick={handleStartFreeTrial}
                      disabled={isStartingFreeTrial}
                      className="w-full md:w-auto px-5 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{isStartingFreeTrial ? 'Activating 14-Day Trial...' : 'Start 14-Day Free Trial ($0)'}</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => onRequestHostAuth?.('signup', 'free_trial')}
                        className="flex-1 md:flex-none px-5 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 transition cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Sign Up to Start 2-Week Free Trial</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestHostAuth?.('login', 'free_trial')}
                        className="px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 font-bold text-xs transition cursor-pointer whitespace-nowrap"
                      >
                        Sign In
                      </button>
                    </div>
                  )}
                </div>
              ) : (trialStatus?.isOnFreeTrial || currentSubscription?.tier === 'free_trial' || trialStatus?.postTrialHalfOffEligible || currentSubscription?.postTrialHalfOffEligible) ? (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/50 via-neutral-950 to-fuchsia-950/40 border border-amber-500/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs font-black text-white">
                        {currentSubscription?.tier === 'free_trial' && currentSubscription.active
                          ? `14-Day Free Trial Active — ${Math.max(0, Math.ceil(((currentSubscription.expiresAt || 0) - Date.now()) / (1000 * 3600 * 24)))} day(s) left`
                          : 'Your Post-Trial 50% Off First Month Offer Is Unlocked!'}
                      </span>
                    </div>
                    {!trialStatus?.postTrialHalfOffRedeemed && !currentSubscription?.postTrialHalfOffRedeemed && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                        50% Off Month 1 Applied at Stripe Checkout
                      </span>
                    )}
                  </div>

                  {currentSubscription?.tier === 'free_trial' && (
                    <div className="space-y-2.5">
                      <div className="px-3 py-2 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          <strong>Zero-Cost Booth Tools Unlocked for 14 Days:</strong> Dual-Deck DJ/Karaoke, Local Drive Vault, MIDI &amp; VB-Cable DAW Bridge routing, Stage Displays, Soundboard, and Built-In Offline Games stay unlocked even if a metered API limit locks.
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        {(Object.keys(TRIAL_PAY_PER_USE_PACKS) as TrialMeteredMetric[]).map((metric) => {
                          const pack = (trialStatus?.payPerUsePacks || TRIAL_PAY_PER_USE_PACKS)[metric];
                          const used =
                            (trialStatus?.usage as Record<string, number | undefined> | undefined)?.[metric] ??
                            (currentSubscription.trialUsage as Record<string, number | undefined> | undefined)?.[metric] ??
                            0;
                          const bonus =
                            trialStatus?.credits?.[metric] ??
                            currentSubscription.trialPayPerUseCredits?.[metric] ??
                            0;
                          const effectiveLimit = pack.freeTrialLimit + bonus;
                          const isLocked = used >= effectiveLimit;

                          return (
                            <div
                              key={metric}
                              className={`p-2.5 rounded-xl border flex flex-col justify-between gap-2 ${
                                isLocked
                                  ? 'bg-red-950/25 border-red-500/40'
                                  : 'bg-neutral-900/90 border-neutral-800'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-[11px] font-semibold text-neutral-200 truncate">
                                    {pack.shortLabel}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold ${
                                      isLocked ? 'text-red-300' : 'text-emerald-300'
                                    }`}
                                  >
                                    {isLocked ? 'Locked' : 'Active'}
                                  </span>
                                </div>
                                <div className="font-bold text-white font-mono text-xs mt-0.5">
                                  {used} / {effectiveLimit} used
                                  {bonus > 0 && (
                                    <span className="text-[10px] text-cyan-300 font-sans ml-1">
                                      (+{bonus} top-up)
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={payingMetric === metric}
                                onClick={() => void handlePayPerUseTopUp(metric)}
                                className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${
                                  isLocked
                                    ? 'bg-amber-500 hover:bg-amber-400 text-neutral-950'
                                    : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                                }`}
                              >
                                {payingMetric === metric
                                  ? 'Opening Checkout…'
                                  : `Pay for Use: +${pack.topUpQuantity} (${pack.priceStr})`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-neutral-300">
                    Need unlimited access instead of pay-per-use? Select any monthly plan below (<strong className="text-white">Home Party &amp; Creator $12.49</strong>,{' '}
                    <strong className="text-white">Pro DJ $24.99</strong>, or{' '}
                    <strong className="text-white">Commercial Business $74.50</strong> CAD for Month 1) — regular rate resumes in Month 2.
                  </p>
                </div>
              ) : null}

              {/* REFERRAL CALLOUT BANNER IN PLANS TAB */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/60 via-neutral-950 to-neutral-950 border border-emerald-600/30 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Gift className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold text-white block">Don't want to pay? Refer a fellow host!</span>
                    <span className="text-[11px] text-neutral-400">
                      When your referral signs up with verified email and activates a subscription, you earn 1 Free Month.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('referrals')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 cursor-pointer shadow-sm"
                >
                  View Referral Hub &rarr;
                </button>
              </div>

              {/* ERROR MESSAGE */}
              {checkoutError && (
                <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* SUCCESS MESSAGE */}
              {checkoutSuccessMessage && (
                <div className="p-4 rounded-2xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-3">
                  <Check className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>{checkoutSuccessMessage}</span>
                </div>
              )}

              {/* TIER SELECTION CARDS */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    Select Your Host Pass or Subscription Plan:
                  </label>
                  <span className="text-[11px] text-neutral-500">
                    Processed securely via Stripe (CAD)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {HOST_SUBSCRIPTION_PLANS.map((plan) => {
                    const isSelected = selectedTier === plan.id;
                    const isMonthly =
                      plan.id === 'creator_streamer' || plan.id === 'pro_dj' || plan.id === 'business_venue';
                    const showHalfOffOnCard = Boolean(
                      isMonthly &&
                        (trialStatus?.postTrialHalfOffEligible || currentSubscription?.postTrialHalfOffEligible) &&
                        !trialStatus?.postTrialHalfOffRedeemed &&
                        !currentSubscription?.postTrialHalfOffRedeemed
                    );
                    const halfPriceCardStr = `$${(plan.priceNumeric * 0.5).toFixed(2)}`;
                    return (
                      <div
                        key={plan.id}
                        onClick={() => setSelectedTier(plan.id)}
                        className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-neutral-950 border-fuchsia-500 shadow-lg shadow-fuchsia-500/10 ring-1 ring-fuchsia-500'
                            : 'bg-neutral-950/50 border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-bold text-white">{plan.name}</span>
                            {showHalfOffOnCard ? (
                              <span className="text-[10px] font-black uppercase text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30">
                                50% Off Mo 1
                              </span>
                            ) : plan.highlight ? (
                              <span className="text-[10px] font-black uppercase text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30">
                                Most Popular
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            {showHalfOffOnCard ? (
                              <>
                                <span className="text-2xl font-black text-emerald-400 font-display">{halfPriceCardStr}</span>
                                <span className="text-xs text-neutral-500 line-through">{plan.price}</span>
                                <span className="text-[11px] text-neutral-400">1st mo, then {plan.price}/mo</span>
                              </>
                            ) : (
                              <>
                                <span className="text-2xl font-black text-white font-display">{plan.price}</span>
                                <span className="text-xs text-neutral-400">/{plan.period}</span>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-400 leading-snug">{plan.tagline}</p>

                          <ul className="pt-2 border-t border-neutral-800 space-y-1.5 text-[11px] text-neutral-300">
                            {plan.features.slice(0, 4).map((f, i) => (
                              <li key={i} className="flex items-start gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="pt-3 mt-3 border-t border-neutral-800">
                          <div className={`w-full py-1.5 rounded-xl text-center text-xs font-bold ${
                            isSelected ? 'bg-fuchsia-600 text-white' : 'bg-neutral-800 text-neutral-400'
                          }`}>
                            {isSelected ? 'Selected' : 'Select Plan'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* CHECKOUT BUTTONS */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <h4 className="text-xs font-bold text-white">
                    {postTrialHalfOffAppliesToSelected
                      ? `Post-Trial Offer Active: 50% Off First Month (${selectedFirstMonthHalfPrice} CAD)`
                      : stripeConfigured
                        ? 'Secure Stripe Checkout (CAD)'
                        : 'Ready to Unlock Host Deck + YouTube Search?'}
                  </h4>
                  <p className="text-[11px] text-neutral-400">
                    Selected: <strong className="text-white">{activePlan.name}</strong>{' '}
                    {postTrialHalfOffAppliesToSelected
                      ? `(${selectedFirstMonthHalfPrice} first month, then ${activePlan.price}/mo)`
                      : `(${activePlan.price} ${activePlan.period})`}{' '}
                    · Unlimited YouTube Search &amp; URL Imports
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 w-full sm:w-auto">
                  {stripeConfigured && currentSubscription?.stripeCustomerId && (
                    <button
                      type="button"
                      onClick={handleOpenBillingPortal}
                      disabled={isOpeningPortal}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                    >
                      {isOpeningPortal ? 'Opening Portal...' : 'Manage Billing'}
                    </button>
                  )}

                  {!stripeConfigured && currentUser && (
                    <button
                      type="button"
                      onClick={handleInstantTestPass}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
                    >
                      Sandbox Test Pass (24h)
                    </button>
                  )}

                  {currentUser ? (
                    <button
                      type="button"
                      onClick={handleStripeCheckout}
                      disabled={isProcessing}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 transition cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {isProcessing
                          ? 'Redirecting to Stripe...'
                          : postTrialHalfOffAppliesToSelected
                            ? `Checkout 50% Off Month 1 (${selectedFirstMonthHalfPrice})`
                            : `Checkout with Stripe (${activePlan.price})`}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestHostAuth?.('signup', 'checkout')}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-600/30 transition cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Sign Up / Sign In to Subscribe ({activePlan.price})</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: ACCOUNT, BILLING & EXIT REVIEW                                     */}
          {/* ========================================================================= */}
          {activeTab === 'account' && (
            <div className="space-y-6 animate-fadeIn">
              {/* ACCOUNT OVERVIEW */}
              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                      Host Account &amp; Billing Profile
                    </h4>
                  </div>
                  <span className="text-[11px] text-neutral-500 font-mono">ID: {currentUser?.id || 'host_user'}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-500 block">Host Name</span>
                    <span className="font-bold text-white">{currentUser?.username || 'Default Host'}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-500 block">Primary Email</span>
                    <span className="font-bold text-white font-mono truncate block">{userEmail}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-800">
                    <span className="text-[10px] text-neutral-500 block">Current Status</span>
                    <span className="font-bold text-emerald-400">
                      {isSubscriber ? currentSubscription?.tierName : 'Free Guest Tier'}
                    </span>
                  </div>
                </div>
              </div>

              {/* REFERRAL CREDITS SUMMARY */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 via-neutral-950 to-neutral-950 border border-emerald-800/40 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold text-white block">Referral Credits Balance:</span>
                    <span className="text-[11px] text-neutral-400">
                      {referralStats?.unclaimedFreeMonths || 0} Free Month(s) available to claim
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('referrals')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                >
                  Open Referral Program &rarr;
                </button>
              </div>

              {/* UNSUBSCRIBE & EXIT REVIEW FLOW AT BOTTOM OF ACCOUNT PAGE */}
              <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
                    <UserMinus className="w-4 h-4 text-rose-400" />
                    <span>Subscription Cancellation &amp; Exit Review</span>
                  </div>
                  <span className="text-[11px] text-neutral-500">Visible for Subscribers</span>
                </div>

                <p className="text-xs text-neutral-400 leading-relaxed">
                  Need to cancel your recurring plan? You may cancel anytime with zero penalty. Optional feedback is routed securely to our engineering team to help improve ShowDrive.
                </p>

                {/* SHOW EXIT FLOW TOGGLE BUTTON + TROUBLESHOOTER CTA */}
                {!showExitFlow && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('support')}
                      className="px-4 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5 text-sky-300" />
                      <span>Having Technical Issues? Run Troubleshooter or Request Refund</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowExitFlow(true);
                        setExitStep('retention_offer');
                      }}
                      className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-rose-300 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Unsubscribe from Host Subscription</span>
                    </button>
                  </div>
                )}

                {/* STEP 1: RETENTION OFFER */}
                {showExitFlow && exitStep === 'retention_offer' && (
                  <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/40 via-neutral-900 to-neutral-900 border border-amber-600/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                        🎁 Last Chance Host Offer: 50% Off for 3 Months
                      </span>
                      <button
                        onClick={() => setShowExitFlow(false)}
                        className="text-neutral-400 hover:text-white text-xs underline cursor-pointer"
                      >
                        Keep My Current Subscription
                      </button>
                    </div>
                    <p className="text-xs text-neutral-300">
                      Stay locked in at only <strong className="text-white font-bold">{discountedPriceStr}/mo CAD</strong> for the next 3 months (Saving {totalSavingsStr} CAD total). Regular rate resumes in month 4.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleClaimRetentionDiscount}
                        disabled={isApplyingDiscount}
                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isApplyingDiscount ? 'Applying 50% Rate...' : `Accept 50% Off (${discountedPriceStr}/mo)`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExitStep('questionnaire')}
                        className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium cursor-pointer"
                      >
                        No thanks, proceed to cancel &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: OPTIONAL EXIT QUESTIONNAIRE */}
                {showExitFlow && exitStep === 'questionnaire' && (
                  <form onSubmit={handleSubmitExitQuestionnaire} className="space-y-4 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        Optional: Why are you cancelling? (You can cancel without selecting a reason.)
                      </span>
                      <button
                        type="button"
                        onClick={handleSelectAllExitReasons}
                        className="text-[11px] text-fuchsia-400 hover:underline"
                      >
                        {selectedExitReasons.length === EXIT_QUESTIONNAIRE_REASONS.length ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {EXIT_QUESTIONNAIRE_REASONS.map((r) => {
                        const isChecked = selectedExitReasons.includes(r.label);
                        return (
                          <label
                            key={r.id}
                            onClick={() => handleToggleExitReason(r.label)}
                            className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2 select-none ${
                              isChecked
                                ? 'bg-rose-950/30 border-rose-500/60 text-white'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                            }`}
                          >
                            <div className="mt-0.5 text-rose-400">
                              {isChecked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-neutral-600" />}
                            </div>
                            <span>{r.emoji} {r.label}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-neutral-300">
                        Optional feedback (routed securely to our team):
                      </label>
                      <textarea
                        rows={2}
                        value={detailedExitFeedback}
                        onChange={(e) => setDetailedExitFeedback(e.target.value)}
                        placeholder="Tell us what broke or what feature you needed..."
                        className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-rose-500"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={() => setShowExitFlow(false)}
                        className="text-xs text-neutral-400 hover:text-white"
                      >
                        Never mind, keep subscription
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingExit}
                        className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSubmittingExit ? 'Cancelling...' : 'Confirm Cancellation'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* COMPLETED STATUS */}
                {showExitFlow && exitStep === 'completed' && (
                  <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-700 text-xs text-neutral-300 space-y-2">
                    <p className="font-bold text-white">
                      {retentionSuccessMessage || exitSubmissionMessage || 'Cancellation completed.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowExitFlow(false)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 text-white font-semibold text-xs"
                    >
                      Close
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: TECHNICAL TROUBLESHOOTER & FAIR REFUND CENTER */}
          {activeTab === 'support' && (
            <TroubleshooterRefundFlow
              currentUser={currentUser}
              currentSubscription={currentSubscription}
              onSubscriptionUpdated={(updated) => {
                if (!updated.active && onUnsubscribe) {
                  onUnsubscribe(['Refund processed'], updated.cancellationReason || 'Refunded');
                }
              }}
            />
          )}
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span>All prices in CAD (+ applicable GST/HST/QST/PST at checkout)</span>
            <PrivacyContactButton variant="footer" label="Privacy Contact" topic="Billing & Refund Support" currentUser={currentUser} />
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab('referrals')}
              className="text-emerald-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
            >
              <Gift className="w-3 h-3" />
              <span>Referral Program (+1 Free Month)</span>
            </button>
            <a
              href={PLATFORM_COMPLIANCE.homeWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-400 hover:text-white underline flex items-center gap-1"
            >
              Visit {PLATFORM_COMPLIANCE.homeWebsite} <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
