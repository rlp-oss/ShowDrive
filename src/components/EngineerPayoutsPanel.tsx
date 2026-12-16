import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeDollarSign,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import type {
  EngineerMarketplaceConfig,
  EngineerPayoutAccountStatus,
  RecordingPackageTierId,
  SundayRecordingSubmission,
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
  includeStripePassThrough: boolean
) {
  const platformMarginCents = Math.round(prodCents * 0.3);
  const showDriveBaseCents = prodCents + platformMarginCents;
  const subtotal = showDriveBaseCents + hostFeeCents;
  const stripeFeeCents = includeStripePassThrough
    ? Math.max(0, Math.ceil((subtotal + 30) / (1 - 0.029)) - subtotal)
    : 0;
  return {
    platformMarginCents,
    showDriveBaseCents,
    stripeFeeCents,
    artistTotalCents: subtotal + stripeFeeCents,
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
  const [marketplace, setMarketplace] = useState<EngineerMarketplaceConfig | null>(null);
  const [tierMeta, setTierMeta] = useState<Record<RecordingPackageTierId, TierMetaInfo> | null>(null);
  const [ledger, setLedger] = useState<ConnectLedger>({
    heldEscrowCents: 0,
    releasedPayoutCents: 0,
    heldCount: 0,
    releasedCount: 0,
    currency: 'CAD',
  });

  // Editable Profile & Contractor Agreement
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [agreementChecked, setAgreementChecked] = useState(false);

  // Editable Marketplace Config
  const [enabled, setEnabled] = useState(true);
  const [includeStripeFee, setIncludeStripeFee] = useState(true);
  const [payoutReleaseMode, setPayoutReleaseMode] = useState<'on_master_delivery' | 'manual_host_release'>(
    'on_master_delivery'
  );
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
    onStatusToast?.(type, text);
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
      const mkt: EngineerMarketplaceConfig = data.engineerMarketplace;
      setAccount(acct);
      setMarketplace(mkt);
      setTierMeta(data.tierMeta || null);
      if (data.ledger) setLedger(data.ledger);

      setDisplayName(acct.engineerDisplayName || 'ShowDrive House Engineer');
      setBio(acct.engineerBio || '');
      setGstNumber(acct.gstHstNumber || '');
      setAgreementChecked(Boolean(acct.contractorAgreementAcceptedAt));

      setEnabled(Boolean(mkt.enabled));
      setIncludeStripeFee(Boolean(mkt.includeStripeFeePassThrough));
      setPayoutReleaseMode(mkt.payoutReleaseMode || 'on_master_delivery');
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
          return localStorage.getItem('crowdpilot_saved_email') || '';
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
        window.location.assign(data.onboardingUrl);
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
        window.location.assign(data.url);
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

      const nextConfig: Partial<EngineerMarketplaceConfig> = {
        enabled,
        platformMarkupPercent: 30,
        includeStripeFeePassThrough: includeStripeFee,
        payoutReleaseMode,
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
      notify('ok', 'Custom Engineering Fees & Production + 30% split saved!');
      await onRefreshHostData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save fee schedule.');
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

      {/* TOP ESCROW & PAYOUT LEDGER SUMMARY */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
            Held in Escrow (Pending Master Delivery)
          </div>
          <div className="text-xl font-black text-white font-mono tabular-nums">
            {fmtCad(ledger.heldEscrowCents, ledger.currency)}
          </div>
          <p className="text-[11px] text-slate-400">
            {ledger.heldCount} paid {ledger.heldCount === 1 ? 'session' : 'sessions'} · Auto-releases on link delivery
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#0b0f18] border border-emerald-500/30 space-y-1">
          <div className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
            <BadgeDollarSign className="w-3.5 h-3.5" />
            Released to Your Bank (Net Engineer Fees)
          </div>
          <div className="text-xl font-black text-emerald-300 font-mono tabular-nums">
            {fmtCad(ledger.releasedPayoutCents, ledger.currency)}
          </div>
          <p className="text-[11px] text-slate-400">
            {ledger.releasedCount} completed {ledger.releasedCount === 1 ? 'payout' : 'payouts'} · 100% of your set fee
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

      {/* SECTION 2: COMPETITIVE ENGINEERING FEE CALCULATOR (PRODUCTION COST + 30% + HOST FEE) */}
      <div className="p-4 rounded-2xl bg-[#0b0f18] border border-emerald-500/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-300" />
              2. Competitive Engineering Fee Builder (Production Cost + 30% + Your Fee)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Set your own engineering fee on top of ShowDrive&apos;s Production + 30% floor to stay competitive or charge a pro rate for your gear &amp; mixing skills.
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

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="py-2 pr-3 font-semibold">Package Tier</th>
                <th className="py-2 px-2 font-semibold">Prod Cost</th>
                <th className="py-2 px-2 font-semibold">ShowDrive (+30%)</th>
                <th className="py-2 px-2 font-semibold text-cyan-300">Your Engineering Fee</th>
                <th className="py-2 px-2 font-semibold">Positioning</th>
                <th className="py-2 px-2 font-semibold text-right">Artist Checkout</th>
                <th className="py-2 pl-2 font-semibold text-right text-emerald-300">You Keep (100%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              {TIER_ORDER.map((tierId) => {
                const meta = tierMeta?.[tierId];
                const prodCents = Math.round((Number(prodDollars[tierId]) || 0) * 100);
                const hostCents = Math.round((Number(hostFeeDollars[tierId]) || 0) * 100);
                const preview = computeClientPreview(prodCents, hostCents, includeStripeFee);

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
                    <td className={`py-2.5 px-2 font-sans text-[11px] font-semibold whitespace-nowrap ${positionColor}`}>
                      {positionLabel}
                    </td>
                    <td className="py-2.5 px-2 text-right text-white font-bold whitespace-nowrap">
                      ${(preview.artistTotalCents / 100).toFixed(2)}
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
            <div className="font-semibold text-slate-200">Escrow Release Timing</div>
            <select
              value={payoutReleaseMode}
              onChange={(e) =>
                setPayoutReleaseMode(
                  e.target.value === 'manual_host_release' ? 'manual_host_release' : 'on_master_delivery'
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="on_master_delivery">Auto-Release on Master Link Delivery (Recommended)</option>
              <option value="manual_host_release">Manual Host Release After Delivery</option>
            </select>
            <p className="text-[11px] text-slate-400 leading-snug">
              Separate Charges &amp; Transfers holds funds safely until delivery—zero clawbacks on cancellations.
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
              <span>{busyAction === 'fees' ? 'Saving...' : 'Save Engineering Fees & Splits'}</span>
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
              const masterReady = Boolean(sub.hasMasterRecording || sub.externalMasterLink);
              return (
                <div
                  key={sub.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-white">
                      {sub.bandName} — {sub.songTitle}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {sub.sessionDate} · Artist Paid {fmtCad(sub.totalBilledCents, sub.currency)} · Your Fee{' '}
                      <span className="text-emerald-300 font-semibold">{fmtCad(hostFee, sub.currency)}</span>
                    </div>
                    {sub.payoutError && (
                      <div className="text-[11px] text-red-300">{sub.payoutError}</div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-300">
                      {sub.paymentStatus === 'paid_held'
                        ? 'Held in Escrow'
                        : sub.paymentStatus === 'payout_released'
                        ? `Paid Out (${sub.stripeTransferId?.slice(0, 12) || 'Transfer'})`
                        : sub.paymentStatus === 'refunded'
                        ? 'Refunded'
                        : 'Checkout Pending'}
                    </span>

                    {sub.paymentStatus === 'paid_held' && (
                      <>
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
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRefundHeld(sub.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900/70 border border-red-500/40 text-red-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund</span>
                        </button>
                      </>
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
