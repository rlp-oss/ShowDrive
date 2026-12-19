import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Wallet,
  AlertTriangle,
  Radio,
  FileSignature,
} from 'lucide-react';
import { readMigratedStorageItem } from '../utils/core/brandMigration';
import { openExternalPaymentUrl } from '../utils/core/windowRouter';
import type {
  EngineerMarketplaceConfig,
  EngineerPayoutAccountStatus,
  PaymentStructureMode,
  RecordingPackageTierId,
  SundayRecordingSubmission,
  VenuePayoutAccountStatus,
} from '../types';

interface TierMetaInfo {
  label: string;
  durationMinutes: number;
  defaultProductionCostCents: number;
  defaultHostFeeCents: number;
  minHostFeeCents: number;
  maxHostFeeCents: number;
  sweetSpotMinCents: number;
  sweetSpotMaxCents: number;
}

interface ConnectLedger {
  heldEscrowCents: number;
  releasedPayoutCents: number;
  heldCount: number;
  releasedCount: number;
  venueHeldCents?: number;
  venueOwedCents?: number;
  venueSettledCents?: number;
  venueSessionsCount?: number;
  currency: string;
}

interface EngineerPayoutsPanelProps {
  submissions: SundayRecordingSubmission[];
  onRefreshHostData: () => Promise<void> | void;
  onStatusToast?: (type: 'ok' | 'err', text: string) => void;
}

const TIER_ORDER: RecordingPackageTierId[] = ['single_song', 'jam_set', 'half_show', 'full_show'];

function buildHostAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  try {
    const token = localStorage.getItem('pulsebeat_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } catch {}
  return headers;
}

function fmtCad(cents: number, currency = 'CAD'): string {
  return `$${((cents || 0) / 100).toFixed(2)} ${currency}`;
}

function computeClientPreview(
  prodCents: number,
  hostFeeCents: number,
  includeStripePassThrough: boolean,
  depositPercent = 50,
  venueLocationFeePercent = 15
) {
  const platformMarginCents = Math.round(prodCents * 0.3);
  const showDriveBaseCents = prodCents + platformMarginCents;
  const venuePct = Math.max(0, Math.min(35, Math.round(venueLocationFeePercent || 0)));
  const baseSubtotal = showDriveBaseCents + hostFeeCents;
  const venueLocationFeeCents =
    venuePct > 0 ? Math.round((baseSubtotal * venuePct) / (100 - venuePct)) : 0;
  const subtotal = baseSubtotal + venueLocationFeeCents;

  const stripeFeeCents = includeStripePassThrough
    ? Math.max(0, Math.ceil((subtotal + 30) / (1 - 0.029)) - subtotal)
    : 0;

  const pct = Math.max(20, Math.min(90, Math.round(depositPercent || 50)));
  const rawDepositSubtotal = Math.round((subtotal * pct) / 100);
  const depositSubtotalCents = Math.min(subtotal, Math.max(showDriveBaseCents, rawDepositSubtotal));
  const escrowPool = Math.max(0, depositSubtotalCents - showDriveBaseCents);
  const combinedStake = hostFeeCents + venueLocationFeeCents;
  const venueDepositShareCents =
    venueLocationFeeCents > 0 && combinedStake > 0
      ? Math.min(venueLocationFeeCents, Math.round((escrowPool * venueLocationFeeCents) / combinedStake))
      : 0;
  const hostDepositShareCents = Math.max(0, escrowPool - venueDepositShareCents);
  const remainingBalanceSubtotalCents = Math.max(0, subtotal - depositSubtotalCents);
  const depositStripeFeeCents = includeStripePassThrough
    ? Math.max(0, Math.ceil((depositSubtotalCents + 30) / (1 - 0.029)) - depositSubtotalCents)
    : 0;
  const balanceStripeFeeCents =
    remainingBalanceSubtotalCents > 0 && includeStripePassThrough
      ? Math.max(
          0,
          Math.ceil((remainingBalanceSubtotalCents + 30) / (1 - 0.029)) - remainingBalanceSubtotalCents
        )
      : 0;

  return {
    platformMarginCents,
    showDriveBaseCents,
    venueLocationFeePercentApplied: venuePct,
    venueLocationFeeCents,
    venueDepositShareCents,
    stripeFeeCents,
    artistTotalCents: subtotal + stripeFeeCents,
    depositDueCents: depositSubtotalCents + depositStripeFeeCents,
    hostDepositShareCents,
    remainingBalanceDueCents: remainingBalanceSubtotalCents + balanceStripeFeeCents,
  };
}

function formatDeadlineSummary(deadlineAt?: number): { text: string; expired: boolean } | null {
  if (!deadlineAt) return null;
  const diffMs = deadlineAt - Date.now();
  if (diffMs <= 0) {
    return {
      text: `Expired ${new Date(deadlineAt).toLocaleString()}`,
      expired: true,
    };
  }
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (days === 0) parts.push(`${mins}m`);
  return {
    text: `${parts.join(' ')} left (due ${new Date(deadlineAt).toLocaleString()})`,
    expired: false,
  };
}

export const EngineerPayoutsPanel: React.FC<EngineerPayoutsPanelProps> = ({
  submissions,
  onRefreshHostData,
  onStatusToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [account, setAccount] = useState<EngineerPayoutAccountStatus | null>(null);
  const [venueAccount, setVenueAccount] = useState<VenuePayoutAccountStatus | null>(null);
  const [marketplace, setMarketplace] = useState<EngineerMarketplaceConfig | null>(null);
  const [tierMeta, setTierMeta] = useState<Record<RecordingPackageTierId, TierMetaInfo> | null>(null);
  const [ledger, setLedger] = useState<ConnectLedger>({
    heldEscrowCents: 0,
    releasedPayoutCents: 0,
    heldCount: 0,
    releasedCount: 0,
    venueHeldCents: 0,
    venueOwedCents: 0,
    venueSettledCents: 0,
    venueSessionsCount: 0,
    currency: 'CAD',
  });

  // Editable Profile & Contractor Agreement
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [agreementChecked, setAgreementChecked] = useState(false);

  // Editable Venue / House Location Share (Bar Owner Cut)
  const [venueDisplayName, setVenueDisplayName] = useState('Hosting Venue');
  const [venueContactEmail, setVenueContactEmail] = useState('');
  const [venueLocationFeePercent, setVenueLocationFeePercent] = useState('15');

  // Editable Marketplace Config
  const [enabled, setEnabled] = useState(true);
  const [includeStripeFee, setIncludeStripeFee] = useState(true);
  const [payoutReleaseMode, setPayoutReleaseMode] = useState<
    'singer_release_or_deadline' | 'on_master_delivery' | 'manual_host_release'
  >('singer_release_or_deadline');
  const [paymentStructure, setPaymentStructure] = useState<PaymentStructureMode>('singer_choice');
  const [depositPercent, setDepositPercent] = useState('50');
  const [balanceDeadlineHours, setBalanceDeadlineHours] = useState('72');
  const [liveForContracting, setLiveForContracting] = useState(false);
  const [tickerPromoText, setTickerPromoText] = useState('Get your song recorded & on video live tonight!');
  const [turnaroundDays, setTurnaroundDays] = useState('5');
  const [customContractTerms, setCustomContractTerms] = useState('');
  const [prodDollars, setProdDollars] = useState<Record<RecordingPackageTierId, string>>({
    single_song: '10',
    jam_set: '25',
    half_show: '40',
    full_show: '60',
  });
  const [hostFeeDollars, setHostFeeDollars] = useState<Record<RecordingPackageTierId, string>>({
    single_song: '15',
    jam_set: '45',
    half_show: '85',
    full_show: '180',
  });
  const [videoProdDollars, setVideoProdDollars] = useState('5');
  const [videoHostDollars, setVideoHostDollars] = useState('10');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localBanner, setLocalBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setLocalBanner({ type, text });
    if (type === 'ok') {
      onStatusToast?.(type, text);
    }
  };

  const loadConnectStatus = useCallback(async (refreshFromStripe = false) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/recording-sessions/connect/status${refreshFromStripe ? '?refresh=1' : ''}`,
        {
          credentials: 'same-origin',
          headers: buildHostAuthHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load Engineer Payout status.');
      }

      setStripeConfigured(Boolean(data.stripeConfigured));
      const acct: EngineerPayoutAccountStatus = data.engineerAccount;
      const vAcct: VenuePayoutAccountStatus | null = data.venueAccount || null;
      const mkt: EngineerMarketplaceConfig = data.engineerMarketplace;
      setAccount(acct);
      setVenueAccount(vAcct);
      setMarketplace(mkt);
      setTierMeta(data.tierMeta || null);
      if (data.ledger) setLedger(data.ledger);

      setDisplayName(acct.engineerDisplayName || 'ShowDrive House Engineer');
      setBio(acct.engineerBio || '');
      setGstNumber(acct.gstHstNumber || '');
      setAgreementChecked(Boolean(acct.contractorAgreementAcceptedAt));

      setVenueDisplayName(mkt.venueDisplayName || vAcct?.venueDisplayName || 'Hosting Venue');
      setVenueContactEmail(vAcct?.venueContactEmail || '');
      setVenueLocationFeePercent(String(mkt.venueLocationFeePercent ?? 15));

      setEnabled(Boolean(mkt.enabled));
      setIncludeStripeFee(Boolean(mkt.includeStripeFeePassThrough));
      setPayoutReleaseMode(mkt.payoutReleaseMode || 'singer_release_or_deadline');
      setPaymentStructure(mkt.paymentStructure || 'singer_choice');
      setDepositPercent(String(mkt.depositPercent ?? 50));
      setBalanceDeadlineHours(String(mkt.balanceDeadlineHours ?? 72));
      setLiveForContracting(Boolean(mkt.liveForContracting));
      setTickerPromoText(mkt.tickerPromoText || 'Get your song recorded & on video live tonight!');
      setTurnaroundDays(String(mkt.turnaroundDays ?? 5));
      setCustomContractTerms(mkt.customContractTerms || '');
      setProdDollars({
        single_song: (mkt.productionCostCents.single_song / 100).toFixed(2),
        jam_set: (mkt.productionCostCents.jam_set / 100).toFixed(2),
        half_show: (mkt.productionCostCents.half_show / 100).toFixed(2),
        full_show: (mkt.productionCostCents.full_show / 100).toFixed(2),
      });
      setHostFeeDollars({
        single_song: (mkt.hostEngineeringFeeCents.single_song / 100).toFixed(2),
        jam_set: (mkt.hostEngineeringFeeCents.jam_set / 100).toFixed(2),
        half_show: (mkt.hostEngineeringFeeCents.half_show / 100).toFixed(2),
        full_show: (mkt.hostEngineeringFeeCents.full_show / 100).toFixed(2),
      });
      setVideoProdDollars((mkt.videoAddonProductionCents / 100).toFixed(2));
      setVideoHostDollars((mkt.hostVideoEngineeringFeeCents / 100).toFixed(2));
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load Connect status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returnedFromConnect = params.get('connect_return') === '1' || params.get('connect_refresh') === '1';
    void loadConnectStatus(returnedFromConnect);
  }, [loadConnectStatus]);

  const handleSaveProfile = async () => {
    setBusyAction('profile');
    try {
      const res = await fetch('/api/recording-sessions/connect/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          engineerDisplayName: displayName.trim(),
          engineerBio: bio.trim(),
          gstHstNumber: gstNumber.trim(),
          acceptContractorAgreement: agreementChecked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save contractor profile.');
      setAccount(data.engineerAccount);
      notify('ok', 'Contractor Engineer profile saved.');
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartOnboarding = async () => {
    if (!agreementChecked) {
      notify('err', 'Please check the Independent Audio/Video Engineer Contractor Agreement first.');
      return;
    }
    setBusyAction('onboard');
    try {
      // Save profile fields first
      await fetch('/api/recording-sessions/connect/profile', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          engineerDisplayName: displayName.trim(),
          engineerBio: bio.trim(),
          gstHstNumber: gstNumber.trim(),
          acceptContractorAgreement: true,
        }),
      });

      const savedEmail = (() => {
        try {
          return (
            readMigratedStorageItem(window.localStorage, 'showdrive_saved_email', [
              'crowdpilot_saved_email',
            ]) || ''
          );
        } catch {
          return '';
        }
      })();

      const res = await fetch('/api/recording-sessions/connect/onboard', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          acceptContractorAgreement: true,
          hostEmail: savedEmail || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to start Stripe Connect onboarding.');
      if (data.onboardingUrl) {
        const openedExternal = openExternalPaymentUrl(data.onboardingUrl);
        if (openedExternal) {
          notify('ok', 'Opened Stripe Connect onboarding in your web browser. Complete setup there, then click Refresh.');
        }
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to start onboarding.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenExpressDashboard = async () => {
    setBusyAction('dashboard');
    try {
      const res = await fetch('/api/recording-sessions/connect/dashboard', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to open Stripe Express Dashboard.');
      if (data.url) {
        const openedExternal = openExternalPaymentUrl(data.url);
        if (openedExternal) {
          notify('ok', 'Opened your Stripe Express Dashboard in your web browser.');
        }
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to open Stripe Dashboard.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveMarketplaceFees = async () => {
    setBusyAction('fees');
    try {
      const toCents = (v: string, fallback: number) => {
        const n = Number(v);
        return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : fallback;
      };

      const parsedDepositPct = Math.max(20, Math.min(90, Math.round(Number(depositPercent) || 50)));
      const parsedDeadlineHrs = Math.max(
        12,
        Math.min(336, Math.round(Number(balanceDeadlineHours) || 72))
      );
      const parsedVenuePct = Math.max(
        0,
        Math.min(35, Math.round(Number(venueLocationFeePercent) || 0))
      );

      const nextConfig: Partial<EngineerMarketplaceConfig> = {
        enabled,
        platformMarkupPercent: 30,
        venueLocationFeePercent: parsedVenuePct,
        venueDisplayName: venueDisplayName.trim() || 'Hosting Venue',
        includeStripeFeePassThrough: includeStripeFee,
        payoutReleaseMode,
        paymentStructure,
        depositPercent: parsedDepositPct,
        balanceDeadlineHours: parsedDeadlineHrs,
        liveForContracting,
        tickerPromoText: tickerPromoText.trim() || 'Get your song recorded & on video live tonight!',
        turnaroundDays: Math.max(1, Math.min(30, Math.round(Number(turnaroundDays) || 5))),
        customContractTerms: customContractTerms.trim(),
        productionCostCents: {
          single_song: toCents(prodDollars.single_song, 1000),
          jam_set: toCents(prodDollars.jam_set, 2500),
          half_show: toCents(prodDollars.half_show, 4000),
          full_show: toCents(prodDollars.full_show, 6000),
        },
        hostEngineeringFeeCents: {
          single_song: toCents(hostFeeDollars.single_song, 1500),
          jam_set: toCents(hostFeeDollars.jam_set, 4500),
          half_show: toCents(hostFeeDollars.half_show, 8500),
          full_show: toCents(hostFeeDollars.full_show, 18000),
        },
        videoAddonProductionCents: toCents(videoProdDollars, 500),
        hostVideoEngineeringFeeCents: toCents(videoHostDollars, 1000),
      };

      const res = await fetch('/api/recording-sessions/pricing', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({ engineerMarketplace: nextConfig }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save engineering fee schedule.');
      setMarketplace(data.pricing?.engineerMarketplace || null);
      setVenueLocationFeePercent(
        String(data.pricing?.engineerMarketplace?.venueLocationFeePercent ?? parsedVenuePct)
      );
      setVenueDisplayName(
        data.pricing?.engineerMarketplace?.venueDisplayName || venueDisplayName.trim() || 'Hosting Venue'
      );
      setDepositPercent(String(data.pricing?.engineerMarketplace?.depositPercent ?? parsedDepositPct));
      setBalanceDeadlineHours(
        String(data.pricing?.engineerMarketplace?.balanceDeadlineHours ?? parsedDeadlineHrs)
      );
      setLiveForContracting(Boolean(data.pricing?.engineerMarketplace?.liveForContracting));
      notify('ok', 'Engineering Fees, Venue House-Cut Share & Deposit Rules saved!');
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save fee schedule.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartVenueOnboarding = async () => {
    setBusyAction('venue_onboard');
    try {
      const res = await fetch('/api/recording-sessions/connect/venue/onboard', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          venueDisplayName: venueDisplayName.trim() || 'Hosting Venue',
          venueContactEmail: venueContactEmail.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to start Venue Stripe Express onboarding.');
      if (data.onboardingUrl) {
        const openedExternal = openExternalPaymentUrl(data.onboardingUrl);
        if (openedExternal) {
          notify('ok', 'Opened Venue Stripe Connect onboarding in your web browser. Complete setup there, then click Refresh.');
        }
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to start venue onboarding.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenVenueDashboard = async () => {
    setBusyAction('venue_dashboard');
    try {
      const res = await fetch('/api/recording-sessions/connect/venue/dashboard', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to open Venue Stripe Dashboard.');
      if (data.url) {
        const openedExternal = openExternalPaymentUrl(data.url);
        if (openedExternal) {
          notify('ok', 'Opened the Venue Stripe Express Dashboard in your web browser.');
        }
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to open Venue Stripe Dashboard.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettleVenueShare = async (submissionId: string, mode: 'stripe' | 'manual') => {
    setBusyAction(`venue_${mode}_${submissionId}`);
    try {
      const res = await fetch(`/api/recording-sessions/${encodeURIComponent(submissionId)}/settle-venue`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          mode,
          note: mode === 'manual' ? `Settled with ${venueDisplayName.trim() || 'Venue'}` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to settle venue house cut.');
      notify(
        'ok',
        mode === 'stripe'
          ? `Venue house cut transferred via Stripe Express (${data.transferId || 'Confirmed'}).`
          : 'Venue location share marked settled in ledger.'
      );
      await loadConnectStatus(false);
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Venue settlement failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadVenueCsv = async () => {
    setBusyAction('venue_csv');
    try {
      const res = await fetch('/api/recording-sessions/connect/venue-payouts-csv', {
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      if (!res.ok) throw new Error('Unable to export Venue Settlement CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ShowDrive-Venue-Location-Share-Statement.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('ok', 'Downloaded Venue House-Cut Settlement Statement CSV for the bar owner.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Venue CSV export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleLiveContracting = async (nextLive: boolean) => {
    setBusyAction('toggle_live');
    try {
      const res = await fetch('/api/recording-sessions/contracting/toggle-live', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
        body: JSON.stringify({
          liveForContracting: nextLive,
          tickerPromoText: tickerPromoText.trim() || 'Get your song recorded & on video live tonight!',
          turnaroundDays: Math.max(1, Math.min(30, Math.round(Number(turnaroundDays) || 5))),
          customContractTerms: customContractTerms.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update live contracting status.');
      setLiveForContracting(Boolean(data.engineerMarketplace?.liveForContracting));
      setMarketplace(data.engineerMarketplace || null);
      notify(
        'ok',
        nextLive
          ? 'You are LIVE for contracting! Your custom rates & scrolling recording banner are now visible at the top of the Singer App.'
          : 'Contracting paused. Your scrolling recording banner has been hidden from the Singer App.'
      );
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to toggle live contracting.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettleExpiredDeadline = async (submissionId: string) => {
    setBusyAction(`forfeit_${submissionId}`);
    try {
      const res = await fetch(
        `/api/recording-sessions/${encodeURIComponent(submissionId)}/forfeit-deadline`,
        {
          method: 'POST',
          credentials: 'same-origin',
          headers: buildHostAuthHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to settle expired deadline.');
      notify(
        'ok',
        data.submission?.paymentStatus === 'deposit_forfeited'
          ? 'Expired deposit forfeited and your share has been transferred to Stripe Express.'
          : 'Expired review window settled and your engineering payout has been released!'
      );
      await loadConnectStatus(false);
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Deadline settlement failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleasePayout = async (submissionId: string) => {
    setBusyAction(`release_${submissionId}`);
    try {
      const res = await fetch(`/api/recording-sessions/${encodeURIComponent(submissionId)}/release-payout`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payout release failed.');
      notify('ok', `Engineering payout released! Transfer ID: ${data.transferId || 'Confirmed'}`);
      await loadConnectStatus(false);
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to release payout.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefundHeld = async (submissionId: string) => {
    setBusyAction(`refund_${submissionId}`);
    try {
      const res = await fetch(`/api/recording-sessions/${encodeURIComponent(submissionId)}/refund`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Refund failed.');
      notify('ok', `Held escrow refunded cleanly to artist (Refund ${data.refundId}). Zero contractor clawback.`);
      await loadConnectStatus(false);
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to issue refund.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCsv = async () => {
    setBusyAction('csv');
    try {
      const res = await fetch('/api/recording-sessions/connect/payouts-csv', {
        credentials: 'same-origin',
        headers: buildHostAuthHeaders(),
      });
      if (!res.ok) throw new Error('Unable to export CSV statement.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ShowDrive-Engineer-Payouts-T2125.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('ok', 'Downloaded T2125 Contractor Payouts CSV statement.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const paidOrEscrowSubmissions = submissions.filter(
    (s) => s.paymentStatus && s.paymentStatus !== 'unpaid'
  );

  if (loading && !account) {
    return (
      <div className="p-6 rounded-2xl bg-[#0b0f18] border border-slate-800 text-xs text-slate-400 text-center">
        Loading Stripe Connect Express Engineer Payouts...
      </div>
    );
  }

  const payoutsReady = Boolean(account?.payoutsEnabled && account?.stripeAccountId);
  const venuePayoutsReady = Boolean(venueAccount?.payoutsEnabled && venueAccount?.stripeAccountId);
  const activeVenuePct = Math.max(0, Math.min(35, Math.round(Number(venueLocationFeePercent) || 0)));

  // Live Bar Owner Nightly Pitch Preview (typical shoot night: 6 Single Songs + 2 Live Jam Sets + 1 Full Show)
  const sampleSingle = computeClientPreview(
    Math.round((Number(prodDollars.single_song) || 10) * 100),
    Math.round((Number(hostFeeDollars.single_song) || 15) * 100),
    includeStripeFee,
    Number(depositPercent) || 50,
    activeVenuePct
  );
  const sampleJam = computeClientPreview(
    Math.round((Number(prodDollars.jam_set) || 25) * 100),
    Math.round((Number(hostFeeDollars.jam_set) || 45) * 100),
    includeStripeFee,
    Number(depositPercent) || 50,
    activeVenuePct
  );
  const sampleFull = computeClientPreview(
    Math.round((Number(prodDollars.full_show) || 60) * 100),
    Math.round((Number(hostFeeDollars.full_show) || 180) * 100),
    includeStripeFee,
    Number(depositPercent) || 50,
    activeVenuePct
  );
  const nightlyVenueSampleCents = sampleSingle.venueLocationFeeCents * 6 + sampleJam.venueLocationFeeCents * 2;
  const fullShowVenueSampleCents = sampleFull.venueLocationFeeCents;

  return (
    <div className="space-y-4">
      {localBanner && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            localBanner.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/60 border-red-500/40 text-red-200'
          }`}
        >
          <span>{localBanner.text}</span>
          <button
            type="button"
            onClick={() => setLocalBanner(null)}
            className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* LIVE CONTRACTING TOGGLE & SINGER APP SCROLLING BANNER CONTROL */}
      <div
        className={`p-4 rounded-2xl border space-y-3 ${
          liveForContracting
            ? 'bg-emerald-950/25 border-emerald-500/45'
            : 'bg-[#0b0f18] border-amber-500/35'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Radio
                className={`w-4 h-4 shrink-0 ${
                  liveForContracting ? 'text-emerald-400 animate-pulse' : 'text-amber-400'
                }`}
              />
              <h3 className="text-sm font-bold text-white">
                Go Live for Contracting — Singer App Scrolling Pricing Banner
              </h3>
              <span
                className={`text-[11px] font-bold ${
                  liveForContracting ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                · {liveForContracting ? 'LIVE on Singer App' : 'Offline (Hidden)'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              When you go live, your custom rates automatically scroll across the top of the Singer App with a <strong>View Pricing</strong> link and a two-party Engineer ↔ Performer digital agreement sign-off before booking.
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleToggleLiveContracting(!liveForContracting)}
            className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              liveForContracting
                ? 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>
              {busyAction === 'toggle_live'
                ? 'Updating…'
                : liveForContracting
                ? 'Pause Contracting'
                : 'Go Live for Contracting'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Scrolling Singer App Ticker Message
            </label>
            <input
              type="text"
              value={tickerPromoText}
              onChange={(e) => setTickerPromoText(e.target.value)}
              maxLength={180}
              placeholder="Get your song recorded & on video live tonight!"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Master Turnaround (Days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={turnaroundDays}
              onChange={(e) => setTurnaroundDays(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
            <FileSignature className="w-3.5 h-3.5 text-cyan-400" />
            <span>Custom Studio Agreement Terms (Included in Performer/Band Sign-Off Contract)</span>
          </label>
          <textarea
            rows={2}
            value={customContractTerms}
            onChange={(e) => setCustomContractTerms(e.target.value)}
            maxLength={1200}
            placeholder="Optional: e.g. Includes 1 free mix revision within 7 days. Reschedule requests require 24h notice."
            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        {/* Live Ticker Preview */}
        <div className="rounded-xl bg-slate-950/90 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <div className="min-w-0 truncate text-amber-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-2">
              Singer Preview:
            </span>
            <span>
              {tickerPromoText.trim() || 'Get your song recorded & on video live tonight!'} — Record with{' '}
              <strong>{displayName || 'ShowDrive House Engineer'}</strong> · Starting at{' '}
              {fmtCad(
                computeClientPreview(
                  Math.round((Number(prodDollars.single_song) || 10) * 100),
                  Math.round((Number(hostFeeDollars.single_song) || 15) * 100),
                  includeStripeFee,
                  Number(depositPercent) || 50,
                  activeVenuePct
                ).artistTotalCents,
                ledger.currency
              )}
            </span>
          </div>
          <span className="text-[11px] font-bold text-cyan-300 whitespace-nowrap shrink-0">
            View Pricing →
          </span>
        </div>
      </div>

      {/* TOP ESCROW, ENGINEER & VENUE HOUSE-CUT LEDGER SUMMARY */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#0b0f18] border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-cyan-400" />
            Stripe Connect Express Status
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            {payoutsReady ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-sm font-bold text-emerald-300">Payouts Verified &amp; Live</span>
              </>
            ) : account?.stripeAccountId ? (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-sm font-bold text-amber-300">Onboarding Incomplete</span>
              </>
            ) : (
              <>
                <Wallet className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-sm font-bold text-slate-200">Not Connected Yet</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            {payoutsReady
              ? `Account ${account?.stripeAccountId} (${account?.country || 'CA'})`
              : 'Complete 2-min Stripe Express onboarding to accept paid bookings.'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b0f18] border border-amber-500/30 space-y-1">
          <div className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Held in Escrow (Pending Delivery)
          </div>
          <div className="text-xl font-black text-white font-mono tabular-nums">
            {fmtCad(ledger.heldEscrowCents, ledger.currency)}
          </div>
          <p className="text-[11px] text-slate-400">
            {ledger.heldCount} active escrow {ledger.heldCount === 1 ? 'session' : 'sessions'} · Deposits &amp; balances
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b0f18] border border-emerald-500/30 space-y-1">
          <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
            <BadgeDollarSign className="w-3.5 h-3.5" />
            Released Engineer Fees
          </div>
          <div className="text-xl font-black text-emerald-300 font-mono tabular-nums">
            {fmtCad(ledger.releasedPayoutCents, ledger.currency)}
          </div>
          <p className="text-[11px] text-slate-400">
            {ledger.releasedCount} completed {ledger.releasedCount === 1 ? 'payout' : 'payouts'} · 100% of your set fee
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b0f18] border border-fuchsia-500/35 space-y-1">
          <div className="text-[11px] font-semibold text-fuchsia-300 flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Venue House Share ({activeVenuePct}%)
            </span>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadVenueCsv()}
              className="text-[10px] font-bold text-fuchsia-200 hover:text-white underline cursor-pointer"
              title="Export Venue Location Share Settlement CSV for the bar owner"
            >
              Venue CSV
            </button>
          </div>
          <div className="text-xl font-black text-fuchsia-200 font-mono tabular-nums">
            {fmtCad((ledger.venueOwedCents || 0) + (ledger.venueSettledCents || 0), ledger.currency)}
          </div>
          <p className="text-[11px] text-slate-400 font-mono tabular-nums">
            Owed {fmtCad(ledger.venueOwedCents || 0, ledger.currency)} · Settled{' '}
            {fmtCad(ledger.venueSettledCents || 0, ledger.currency)}
            {(ledger.venueHeldCents || 0) > 0
              ? ` · Held ${fmtCad(ledger.venueHeldCents || 0, ledger.currency)}`
              : ''}
          </p>
        </div>
      </div>

      {/* SECTION 1: STRIPE CONNECT EXPRESS ONBOARDING & CONTRACTOR PROFILE */}
      <div className="p-4 rounded-2xl bg-[#0b0f18] border border-cyan-500/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-300" />
              1. Independent Audio/Video Engineer Profile &amp; Stripe Connect Express
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Stripe handles Canadian bank verification and direct transfers. ShowDrive never stores your banking details or SIN.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void loadConnectStatus(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync Status
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadCsv()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              T2125 CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Engineer Display Name (Shown to Artists)
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={120}
              placeholder="e.g. DJ Mike — Pro Live Mix & Video"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Optional Canadian GST/HST Number (CRA)
            </label>
            <input
              type="text"
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value)}
              maxLength={40}
              placeholder="Optional (if over $30k/yr)"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Gear, Plug-Ins &amp; Techspertise Bio
            </label>
            <input
              type="text"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={400}
              placeholder="e.g. 8-ch USB interface, dual 1080p cameras, live EQ/compression"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={agreementChecked}
            onChange={(e) => setAgreementChecked(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0"
          />
          <span className="text-[11px] text-slate-300 leading-relaxed">
            <strong className="text-white">Independent Audio/Video Engineer Contractor Agreement:</strong> I operate as an independent contractor setting my own competitive engineering fees, choosing my own venues/schedules, and reporting my own T2125 self-employment income. I understand ShowDrive collects the artist payment (Production Cost + 30% platform base + my Engineering Fee) and releases 100% of my Engineering Fee to my Stripe Express account once the approved recording link is delivered.
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleStartOnboarding()}
            className="px-4 py-2 rounded-xl bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/70 hover:brightness-105 transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
          >
            <Building2 className="w-4 h-4 text-cyan-900" />
            <span>
              {busyAction === 'onboard'
                ? 'Opening Stripe...'
                : payoutsReady
                ? 'Update Stripe Express Details'
                : account?.stripeAccountId
                ? 'Resume Stripe Express Onboarding'
                : 'Set Up Engineer Payouts (Stripe Express)'}
            </span>
          </button>

          {payoutsReady && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleOpenExpressDashboard()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Stripe Payout Dashboard</span>
            </button>
          )}

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSaveProfile()}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-cyan-400" />
            <span>{busyAction === 'profile' ? 'Saving...' : 'Save Profile'}</span>
          </button>

          {!stripeConfigured && (
            <span className="text-[11px] text-amber-300">
              Note: Add STRIPE_SECRET_KEY in your server environment to launch live Express onboarding.
            </span>
          )}
        </div>
      </div>

      {/* SECTION 2: COMPETITIVE ENGINEERING FEE & VENUE HOUSE-CUT BUILDER */}
      <div className="p-4 rounded-2xl bg-[#0b0f18] border border-emerald-500/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              2. Fair 3-Way Shoot Pricing (ShowDrive +30% · Your Engineering Fee · Venue House Cut)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Set your engineering rate and an automatic percentage for the house so bar owners earn passive revenue on every shoot—making dedicated recording nights an easy yes.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-400 rounded cursor-pointer"
            />
            <span className="font-semibold">Marketplace Split Active</span>
          </label>
        </div>

        {/* HOUSE / VENUE LOCATION SHARE CONTROL PANEL (BAR OWNER SELLING POINT) */}
        <div className="p-3.5 rounded-xl bg-fuchsia-950/20 border border-fuchsia-500/35 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-fuchsia-200 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-fuchsia-400" />
                Venue / House Location Share (% of Overall Shoot Charge)
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Instead of awkward upfront location fees, the hosting venue automatically earns a fair percentage of every paid shoot—while you still keep 100% of your quoted engineering fee.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[0, 10, 15, 20, 25].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setVenueLocationFeePercent(String(pct))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    activeVenuePct === pct
                      ? 'bg-fuchsia-500 text-slate-950 border-fuchsia-300'
                      : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {pct === 0 ? '0% Waived' : pct === 15 ? '15% Fair Split' : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Hosting Venue / Bar Name
              </label>
              <input
                type="text"
                value={venueDisplayName}
                onChange={(e) => setVenueDisplayName(e.target.value)}
                maxLength={120}
                placeholder="e.g. The Velvet Stage Bar & Grill"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-fuchsia-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                House Percentage (0%–35% of Shoot Total)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={35}
                  step={1}
                  value={venueLocationFeePercent}
                  onChange={(e) => setVenueLocationFeePercent(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-fuchsia-500/50 text-xs text-white font-mono font-bold"
                />
                <span className="text-[11px] text-fuchsia-200 font-semibold">% to the House</span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Bar Owner Payout Email (Optional Auto-Split)
              </label>
              <input
                type="email"
                value={venueContactEmail}
                onChange={(e) => setVenueContactEmail(e.target.value)}
                maxLength={254}
                placeholder="owner@venue.ca (optional)"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-fuchsia-400"
              />
            </div>
          </div>

          {/* Live Bar Owner Earnings Pitch + Optional Direct Stripe Express Split */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-fuchsia-500/20 text-[11px]">
            <div className="text-slate-300 leading-relaxed">
              <strong className="text-fuchsia-200">Bar Owner Nightly Preview:</strong> At{' '}
              <span className="font-mono font-bold text-white">{activeVenuePct}%</span> house cut, a typical Sunday shoot night (6 Single Songs + 2 Jam Sets) pays{' '}
              <strong className="text-white">{venueDisplayName.trim() || 'the venue'}</strong>{' '}
              <span className="font-mono font-black text-fuchsia-300">
                {fmtCad(nightlyVenueSampleCents, ledger.currency)}
              </span>{' '}
              (or{' '}
              <span className="font-mono font-bold text-fuchsia-300">
                {fmtCad(fullShowVenueSampleCents, ledger.currency)}
              </span>{' '}
              on a single Full Show shoot) — plus extra food &amp; bar tabs from performers and fans.
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleStartVenueOnboarding()}
                className="px-3 py-1.5 rounded-lg bg-fuchsia-600/25 hover:bg-fuchsia-600/35 border border-fuchsia-400/45 text-fuchsia-100 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>
                  {busyAction === 'venue_onboard'
                    ? 'Opening Stripe...'
                    : venuePayoutsReady
                    ? 'Venue Auto-Split Verified'
                    : venueAccount?.stripeAccountId
                    ? 'Resume Venue Bank Setup'
                    : 'Connect Venue Bank (Auto-Split)'}
                </span>
              </button>
              {venuePayoutsReady && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleOpenVenueDashboard()}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Venue Dashboard</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="py-2 pr-3 font-semibold">Package Tier</th>
                <th className="py-2 px-2 font-semibold">Prod Cost</th>
                <th className="py-2 px-2 font-semibold">ShowDrive (+30%)</th>
                <th className="py-2 px-2 font-semibold text-cyan-300">Your Engineering Fee</th>
                <th className="py-2 px-2 font-semibold text-fuchsia-300">House Cut ({activeVenuePct}%)</th>
                <th className="py-2 px-2 font-semibold">Positioning</th>
                <th className="py-2 px-2 font-semibold text-right">Artist Full</th>
                <th className="py-2 px-2 font-semibold text-right text-amber-300">Deposit / Bal</th>
                <th className="py-2 pl-2 font-semibold text-right text-emerald-300">You Keep (100%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {TIER_ORDER.map((tierId) => {
                const meta = tierMeta?.[tierId];
                const prodCents = Math.round((Number(prodDollars[tierId]) || 0) * 100);
                const hostCents = Math.round((Number(hostFeeDollars[tierId]) || 0) * 100);
                const preview = computeClientPreview(
                  prodCents,
                  hostCents,
                  includeStripeFee,
                  Number(depositPercent) || 50,
                  activeVenuePct
                );

                let positionLabel = 'Sweet Spot';
                let positionColor = 'text-emerald-300';
                if (meta) {
                  if (hostCents < meta.sweetSpotMinCents) {
                    positionLabel = 'Budget / High Volume';
                    positionColor = 'text-cyan-300';
                  } else if (hostCents > meta.sweetSpotMaxCents) {
                    positionLabel = 'Pro / Premium';
                    positionColor = 'text-amber-300';
                  }
                }

                return (
                  <tr key={tierId} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 font-sans font-semibold text-white whitespace-nowrap">
                      {meta?.label || tierId}
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        step="1"
                        min="2"
                        value={prodDollars[tierId]}
                        onChange={(e) =>
                          setProdDollars((prev) => ({ ...prev, [tierId]: e.target.value }))
                        }
                        className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-slate-300 whitespace-nowrap">
                      ${(preview.showDriveBaseCents / 100).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1">
                        <span className="text-cyan-400">$</span>
                        <input
                          type="number"
                          step="1"
                          min="5"
                          value={hostFeeDollars[tierId]}
                          onChange={(e) =>
                            setHostFeeDollars((prev) => ({ ...prev, [tierId]: e.target.value }))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-cyan-500/50 text-xs text-white font-bold font-mono focus:outline-none focus:border-cyan-300"
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-fuchsia-300 font-bold whitespace-nowrap">
                      ${(preview.venueLocationFeeCents / 100).toFixed(2)}
                    </td>
                    <td className={`py-2.5 px-2 font-sans text-[11px] font-semibold whitespace-nowrap ${positionColor}`}>
                      {positionLabel}
                    </td>
                    <td className="py-2.5 px-2 text-right text-white font-bold whitespace-nowrap">
                      ${(preview.artistTotalCents / 100).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-amber-300 whitespace-nowrap text-[11px]">
                      {paymentStructure === 'full_upfront'
                        ? 'Full Upfront'
                        : `$${(preview.depositDueCents / 100).toFixed(2)} / $${(preview.remainingBalanceDueCents / 100).toFixed(2)}`}
                    </td>
                    <td className="py-2.5 pl-2 text-right text-emerald-300 font-bold whitespace-nowrap">
                      ${(hostCents / 100).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 2-TIER DEPOSIT, BALANCE & DEADLINE FORFEITURE CONTROLS */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/30 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-amber-200 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              2-Tier Payment Structure &amp; Balance Deadline Rules
            </div>
            <span className="text-[11px] text-slate-400">
              ShowDrive&apos;s Production + 30% Base is always settled immediately on Payment #1.
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Singer Payment Structure
              </label>
              <select
                value={paymentStructure}
                onChange={(e) => setPaymentStructure(e.target.value as PaymentStructureMode)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              >
                <option value="singer_choice">Singer Choice: Deposit OR Pay in Full (Recommended)</option>
                <option value="deposit_and_balance">Deposit Upfront + Final Balance on Delivery</option>
                <option value="full_upfront">Pay 100% Upfront (Escrow Hold)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Deposit Percentage (20%–90%)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={20}
                  max={90}
                  step={5}
                  disabled={paymentStructure === 'full_upfront'}
                  value={depositPercent}
                  onChange={(e) => setDepositPercent(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-amber-500/40 text-xs text-white font-mono font-bold disabled:opacity-40"
                />
                <span className="text-[11px] text-slate-400 leading-tight">
                  Auto-floored to cover 100% of ShowDrive Base immediately
                </span>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Final Balance &amp; Release Deadline
              </label>
              <select
                value={balanceDeadlineHours}
                onChange={(e) => setBalanceDeadlineHours(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              >
                <option value="24">24 Hours after master delivery</option>
                <option value="48">48 Hours after master delivery</option>
                <option value="72">72 Hours after master delivery (Recommended)</option>
                <option value="120">5 Days (120h) after master delivery</option>
                <option value="168">7 Days (168h) after master delivery</option>
              </select>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            <strong className="text-slate-200">How protection works:</strong> Master downloads stay locked until the singer pays the remaining balance. If the singer misses the deadline, their deposit is automatically forfeited and your held deposit share transfers to your Stripe Express account.
          </p>
        </div>

        {/* Video Sync Add-on + Fee Pass-Through + Escrow Release Mode */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80 text-xs">
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="font-semibold text-slate-200">Synced Video Add-On Split</div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Prod Cost ($):</span>
              <input
                type="number"
                step="1"
                min="0"
                value={videoProdDollars}
                onChange={(e) => setVideoProdDollars(e.target.value)}
                className="w-20 px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-cyan-300">
              <span>Your Video FX Fee ($):</span>
              <input
                type="number"
                step="1"
                min="0"
                value={videoHostDollars}
                onChange={(e) => setVideoHostDollars(e.target.value)}
                className="w-20 px-2 py-1 rounded bg-slate-900 border border-cyan-500/50 text-white font-mono font-bold"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="font-semibold text-slate-200">Full-Payment Escrow Release</div>
            <select
              value={payoutReleaseMode}
              onChange={(e) =>
                setPayoutReleaseMode(
                  e.target.value === 'manual_host_release'
                    ? 'manual_host_release'
                    : e.target.value === 'on_master_delivery'
                    ? 'on_master_delivery'
                    : 'singer_release_or_deadline'
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="singer_release_or_deadline">
                Singer Release OR Auto-Release at Deadline (Recommended)
              </option>
              <option value="on_master_delivery">Auto-Release Immediately on Master Delivery</option>
              <option value="manual_host_release">Manual Host Release After Delivery</option>
            </select>
            <p className="text-[11px] text-slate-400 leading-snug">
              When a singer pays in full upfront, they can click &quot;Approve &amp; Release&quot; right away—or funds auto-release to you when the deadline ends.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 flex flex-col justify-between">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeStripeFee}
                onChange={(e) => setIncludeStripeFee(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-emerald-400 rounded cursor-pointer shrink-0"
              />
              <span className="text-[11px] text-slate-300 leading-snug">
                <strong className="text-white">Protect Margins (Stripe 2.9% + $0.30):</strong> Add card processing at checkout so ShowDrive keeps +30% and you keep 100% of your quoted fee.
              </span>
            </label>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSaveMarketplaceFees()}
              className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{busyAction === 'fees' ? 'Saving...' : 'Save Engineering Fees & Deposit Rules'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: LIVE ESCROW & PAYOUT QUEUE */}
      <div className="p-4 rounded-2xl bg-[#0b0f18] border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">3. Paid Sessions Escrow &amp; Payout Ledger</h3>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            {paidOrEscrowSubmissions.length} tracked payment{paidOrEscrowSubmissions.length === 1 ? '' : 's'}
          </span>
        </div>

        {paidOrEscrowSubmissions.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No paid artist sessions yet. Once your Stripe Connect Express payouts are verified, artists can pay directly in the Singer Portal and funds will appear here in escrow until master delivery.
          </p>
        ) : (
          <div className="space-y-2">
            {paidOrEscrowSubmissions.map((sub) => {
              const hostFee = sub.hostPayoutCents ?? sub.priceBreakdown?.hostEngineeringFeeCents ?? 0;
              const hostDepositShare = sub.priceBreakdown?.hostDepositShareCents ?? 0;
              const isDepositPhase =
                sub.paymentStatus === 'deposit_paid_held' ||
                sub.paymentStatus === 'balance_checkout_pending';
              const venueShareCents =
                sub.venuePayoutCents ??
                (isDepositPhase || sub.paymentStatus === 'deposit_forfeited'
                  ? sub.priceBreakdown?.venueDepositShareCents ?? 0
                  : sub.priceBreakdown?.venueLocationFeeCents ?? 0);
              const venueSharePct = sub.priceBreakdown?.venueLocationFeePercentApplied ?? 0;
              const venueNeedsSettlement =
                venueShareCents > 0 &&
                (sub.venuePayoutStatus === 'owed_to_venue' ||
                  ((sub.paymentStatus === 'payout_released' || sub.paymentStatus === 'deposit_forfeited') &&
                    sub.venuePayoutStatus !== 'transferred_stripe' &&
                    sub.venuePayoutStatus !== 'settled_manually'));
              const masterReady = Boolean(sub.hasMasterRecording || sub.externalMasterLink);
              const deadlineInfo = formatDeadlineSummary(sub.balanceDeadlineAt);
              const canClaimExpired =
                Boolean(deadlineInfo?.expired) &&
                (isDepositPhase || sub.paymentStatus === 'paid_held');

              return (
                <div
                  key={sub.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>
                        {sub.bandName} — {sub.songTitle}
                      </span>
                      {sub.masterDownloadLocked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                          <Lock className="w-3 h-3" />
                          Download Locked Until Balance Paid
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {sub.sessionDate} ·{' '}
                      {isDepositPhase ? (
                        <>
                          Deposit Paid {fmtCad(sub.depositPaidCents || 0, sub.currency)} · Balance Due{' '}
                          <span className="text-amber-300 font-semibold">
                            {fmtCad(sub.balanceDueCents || 0, sub.currency)}
                          </span>{' '}
                          · Your Held Share{' '}
                          <span className="text-emerald-300 font-semibold">
                            {fmtCad(hostDepositShare, sub.currency)}
                          </span>
                        </>
                      ) : sub.paymentStatus === 'deposit_forfeited' ? (
                        <>
                          Deposit Forfeited · Your Payout{' '}
                          <span className="text-emerald-300 font-semibold">
                            {fmtCad(hostFee, sub.currency)}
                          </span>
                        </>
                      ) : (
                        <>
                          Artist Paid {fmtCad(sub.totalBilledCents, sub.currency)} · Your Fee{' '}
                          <span className="text-emerald-300 font-semibold">
                            {fmtCad(hostFee, sub.currency)}
                          </span>
                        </>
                      )}
                      {venueShareCents > 0 && (
                        <>
                          {' '}
                          · House Cut{venueSharePct > 0 ? ` (${venueSharePct}%)` : ''}{' '}
                          <span className="text-fuchsia-300 font-semibold">
                            {fmtCad(venueShareCents, sub.currency)}
                          </span>
                          {sub.venuePayoutStatus === 'transferred_stripe' && (
                            <span className="text-emerald-300"> (Venue Paid via Stripe)</span>
                          )}
                          {sub.venuePayoutStatus === 'settled_manually' && (
                            <span className="text-emerald-300"> (Venue Settled)</span>
                          )}
                          {venueNeedsSettlement && (
                            <span className="text-amber-300"> (Owed to Venue)</span>
                          )}
                        </>
                      )}
                    </div>
                    {deadlineInfo &&
                      (isDepositPhase || sub.paymentStatus === 'paid_held') && (
                        <div
                          className={`text-[11px] font-medium flex items-center gap-1 ${
                            deadlineInfo.expired ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {isDepositPhase ? 'Balance deadline: ' : 'Auto-release deadline: '}
                            {deadlineInfo.text}
                          </span>
                        </div>
                      )}
                    {sub.payoutError && (
                      <div className="text-[11px] text-red-300">{sub.payoutError}</div>
                    )}
                    {sub.venuePayoutError && (
                      <div className="text-[11px] text-amber-300">Venue transfer note: {sub.venuePayoutError}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      {sub.paymentStatus === 'deposit_paid_held' ||
                      sub.paymentStatus === 'balance_checkout_pending'
                        ? 'Deposit Held · Awaiting Balance'
                        : sub.paymentStatus === 'deposit_forfeited'
                        ? `Deposit Forfeited · Paid Out (${sub.stripeTransferId?.slice(0, 10) || 'Transfer'})`
                        : sub.paymentStatus === 'paid_held'
                        ? 'Full Payment Held in Escrow'
                        : sub.paymentStatus === 'payout_released'
                        ? `Paid Out (${sub.stripeTransferId?.slice(0, 12) || 'Transfer'})`
                        : sub.paymentStatus === 'refunded'
                        ? 'Refunded'
                        : 'Checkout Pending'}
                    </span>

                    {venueNeedsSettlement && venuePayoutsReady && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSettleVenueShare(sub.id, 'stripe')}
                        className="px-2.5 py-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {busyAction === `venue_stripe_${sub.id}` ? 'Transferring...' : 'Send Venue Cut'}
                      </button>
                    )}

                    {venueNeedsSettlement && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSettleVenueShare(sub.id, 'manual')}
                        className="px-2.5 py-1.5 rounded-lg bg-fuchsia-950/70 hover:bg-fuchsia-900/70 border border-fuchsia-500/40 text-fuchsia-200 text-[11px] font-semibold cursor-pointer"
                      >
                        {busyAction === `venue_manual_${sub.id}` ? 'Saving...' : 'Mark Venue Paid'}
                      </button>
                    )}

                    {canClaimExpired && (
                      <button
                        type="button"
                        disabled={busyAction !== null || !payoutsReady}
                        onClick={() => void handleSettleExpiredDeadline(sub.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 text-[11px] font-black cursor-pointer"
                      >
                        {busyAction === `forfeit_${sub.id}`
                          ? 'Settling...'
                          : isDepositPhase
                          ? 'Claim Forfeited Deposit'
                          : 'Settle Expired Window'}
                      </button>
                    )}

                    {sub.paymentStatus === 'paid_held' && (
                      <button
                        type="button"
                        disabled={busyAction !== null || !masterReady || !payoutsReady}
                        onClick={() => void handleReleasePayout(sub.id)}
                        title={
                          !masterReady
                            ? 'Deliver the approved master link first to unlock payout release'
                            : 'Transfer your engineering fee to Stripe Express'
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {busyAction === `release_${sub.id}` ? 'Releasing...' : 'Release Payout'}
                      </button>
                    )}

                    {(sub.paymentStatus === 'paid_held' || isDepositPhase) && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleRefundHeld(sub.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900/70 border border-red-500/40 text-red-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isDepositPhase ? 'Refund Deposit' : 'Refund'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
