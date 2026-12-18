import React, { useState, useEffect } from 'react';
import { PLATFORM_COMPLIANCE } from '../data/subscriptionPlans';
import { PrivacyContactButton } from './PrivacyContactButton';
import type { ComplianceModalTab, User } from '../types';
import {
  X,
  ExternalLink,
  Scale,
  AlertCircle,
  Download,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  BellOff,
  Bell,
} from 'lucide-react';

interface ComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: ComplianceModalTab;
  currentUser?: User | null;
  onUserUpdated?: (user: User) => void;
  onAccountDeleted?: () => void;
}

export const ComplianceModal: React.FC<ComplianceModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'terms',
  currentUser = null,
  onUserUpdated,
  onAccountDeleted,
}) => {
  const [activeTab, setActiveTab] = useState<ComplianceModalTab>(initialTab);
  const [caslOptIn, setCaslOptIn] = useState<boolean>(Boolean(currentUser?.caslMarketingOptIn));
  const [caslLoading, setCaslLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteStepOpen, setDeleteStepOpen] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setCaslOptIn(Boolean(currentUser?.caslMarketingOptIn));
      setStatusNotice(null);
      setDeleteStepOpen(false);
      setDeleteConfirmInput('');
    }
  }, [isOpen, initialTab, currentUser]);

  if (!isOpen) return null;

  const getToken = () => localStorage.getItem('pulsebeat_token') || '';
  const isRegisteredAccount = Boolean(currentUser && getToken() && getToken() !== 'demo_guest_token');

  const handleToggleCaslConsent = async (nextOptIn: boolean) => {
    setStatusNotice(null);
    const token = getToken();
    if (!token || token === 'demo_guest_token') {
      setStatusNotice({ type: 'error', text: 'Sign in with a registered account to manage CASL email preferences.' });
      return;
    }

    setCaslLoading(true);
    try {
      const res = await fetch('/api/privacy/marketing-consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ optIn: nextOptIn }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update CASL preference.');
      }
      setCaslOptIn(Boolean(data.caslMarketingOptIn));
      if (data.user && onUserUpdated) {
        onUserUpdated(data.user);
      }
      setStatusNotice({ type: 'success', text: data.message });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update email consent right now.',
      });
    } finally {
      setCaslLoading(false);
    }
  };

  const handleExportPersonalData = async () => {
    setStatusNotice(null);
    const token = getToken();
    if (!token || token === 'demo_guest_token') {
      setStatusNotice({ type: 'error', text: 'Sign in with a registered account to download your personal data.' });
      return;
    }

    setExportLoading(true);
    try {
      const res = await fetch('/api/privacy/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not generate personal data export.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `showdrive-personal-data-${currentUser?.id || 'export'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusNotice({
        type: 'success',
        text: 'Your personal data portability export (JSON) has been downloaded under PIPEDA & Quebec Law 25.',
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Data export failed.',
      });
    } finally {
      setExportLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    setStatusNotice(null);
    if (deleteConfirmInput.trim().toUpperCase() !== 'DELETE') {
      setStatusNotice({ type: 'error', text: 'Type DELETE to confirm permanent account erasure.' });
      return;
    }
    const token = getToken();
    if (!token || token === 'demo_guest_token') {
      setStatusNotice({ type: 'error', text: 'Sign in with a registered account to delete it.' });
      return;
    }

    setDeleteLoading(true);
    try {
      const res = await fetch('/api/privacy/account', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmDelete: 'DELETE' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete account.');
      }
      localStorage.removeItem('pulsebeat_token');
      localStorage.removeItem('showdrive_saved_email');
      localStorage.removeItem('crowdpilot_saved_email');
      if (onAccountDeleted) onAccountDeleted();
      onClose();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Account deletion failed.',
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const tabs: Array<{ id: ComplianceModalTab; label: string }> = [
    { id: 'terms', label: 'Terms & Canadian Law' },
    { id: 'privacy', label: 'Privacy (PIPEDA & Law 25)' },
    { id: 'casl', label: 'CASL Anti-Spam' },
    { id: 'music_disclaimer', label: 'Music & Copyright' },
    { id: 'trademarks', label: 'Trademarks & IP' },
    { id: 'rights', label: 'Your Data & Rights' },
    { id: 'cookies', label: 'Cookies & Storage' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-neutral-900 border border-neutral-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* MODAL HEADER */}
        <div className="px-6 py-5 border-b border-neutral-800 bg-neutral-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-600/30">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-white font-display">
                  Canadian Legal &amp; Privacy Compliance Center
                </h2>
                <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Canada · 2026
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                PIPEDA, Quebec Law 25, CASL, Canadian Copyright Act &amp; Consumer Protection disclosures
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close legal center"
            className="w-8 h-8 rounded-full bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center text-neutral-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* TABS */}
        <div className="px-6 py-2.5 bg-neutral-950/80 border-b border-neutral-800 flex items-center gap-2 overflow-x-auto shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* BODY */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs text-neutral-300 leading-relaxed">
          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-neutral-950 border border-emerald-500/25 text-[11px] text-neutral-300 leading-relaxed">
                For commercial venue performance licensing (Entandem/SOCAN/Re:Sound), BYOM file rules, and YouTube playback terms, see the{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('music_disclaimer')}
                  className="text-emerald-400 underline font-semibold cursor-pointer"
                >
                  Music &amp; Copyright
                </button>{' '}
                tab.
              </div>
              <h3 className="text-sm font-bold text-white">1. Terms of Service &amp; Canadian Governing Law</h3>
              <p>
                Welcome to ShowDrive ({' '}
                <a href={PLATFORM_COMPLIANCE.homeWebsite} target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline">
                  {PLATFORM_COMPLIANCE.homeWebsite}
                </a>
                ). These Terms are governed by the federal laws of Canada and the applicable provincial laws of Canada where you reside, without limiting any non-waivable statutory rights under provincial Consumer Protection Acts (including Ontario, British Columbia, Alberta, and the Quebec Consumer Protection Act).
              </p>

              <h4 className="text-xs font-bold text-white pt-1">2. Free Player Access vs. Paid Host Plans (All-In CAD Pricing)</h4>
              <p>
                Audience members, karaoke singers, and trivia players access ShowDrive <strong>100% free of charge</strong> with no credit card required. Paid Host plans unlock the Host Console, built-in YouTube Karaoke Search, and commercial features.
              </p>
              <p>
                In compliance with the <strong>Competition Act (Canada)</strong> all-in pricing rules, all plan prices are clearly displayed in <strong>Canadian Dollars (CAD)</strong> with no hidden platform surcharges. Applicable Canadian sales taxes (<strong>GST, HST, QST, or PST</strong>) are displayed transparently at Stripe Checkout prior to payment confirmation.
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-neutral-300">
                <li>
                  <strong>One-Time Event Passes (Party Pass 24h &amp; One Week Pass 7d):</strong> Non-renewing one-time CAD payments that expire automatically at the end of the pass window.
                </li>
                <li>
                  <strong>Monthly Subscriptions (Creator, Pro DJ, Commercial Business):</strong> Auto-renew monthly in CAD until cancelled. You may cancel anytime with one click via <strong>Manage Billing</strong> (Stripe Customer Portal) or via our{' '}
                  <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Billing & Refund Support" currentUser={currentUser} />
                  ; access remains active until the end of your current paid billing cycle.
                </li>
                <li>
                  <strong>Age of Majority:</strong> Purchasing a paid Host Pass or Subscription requires that you have reached the legal age of majority in your province or territory (18 or 19).
                </li>
              </ul>

              <h4 className="text-xs font-bold text-white pt-1">3. Live Contests, Prize Wheels &amp; Trivia (Criminal Code s. 206 &amp; Competition Act s. 74.06)</h4>
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-amber-500/30 text-neutral-200 space-y-1.5">
                <p className="font-bold text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Important Notice for Canadian Hosts Running Giveaways or Prizes</span>
                </p>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  ShowDrive provides interactive software tools (Trivia, Singer Fortune Wheel, Music Bingo, Vocal Competitions) for entertainment. If a host or venue awards real prizes, bar tabs, or cash in Canada, <strong>the host or venue is solely responsible</strong> for complying with Canadian contest laws—including ensuring &ldquo;No Purchase Necessary&rdquo; entry where required, administering a <strong>time-limited mathematical skill-testing question</strong> before awarding chance-based prizes under <em>Criminal Code</em> s. 206, disclosing material odds and rules under <em>Competition Act</em> s. 74.06, and complying with any applicable provincial gaming or Quebec contest regulations.
                </p>
              </div>

              <h4 className="text-xs font-bold text-white pt-1">4. Contractor Engineer Marketplace, Stripe Connect Express &amp; CRA T2125</h4>
              <p>
                Hosts and audio/video engineers who offer paid Sunday Original Sessions or live band recordings act as <strong>independent contractors</strong>, setting custom engineering fees above ShowDrive&rsquo;s studio base. Artist funds are held in escrow through copyright screening and live capture, transferring 100% of the engineer&rsquo;s fee via <strong>Stripe Connect Express</strong> upon approved master delivery (with deposit forfeiture rules on overdue post-delivery balances). Engineers are solely responsible for Canadian income and GST/HST/QST filings using ShowDrive&rsquo;s CRA Form T2125 CSV payout exports.
              </p>

              <h4 className="text-xs font-bold text-white pt-1">5. External DAW Bridge, Hardware &amp; Registered Trademarks</h4>
              <p>
                ShowDrive supports class-compliant USB MIDI controllers via the W3C Web MIDI API, External DAW transport/loopback bridging (Ableton Live&reg;, Logic Pro&reg;, Pro Tools&reg;, REAPER&reg;, Studio One&reg;, FL Studio&reg;, Cubase&reg;), CSV/history migration from third-party karaoke/DJ software, and official embedded media players. All third-party brand names, product names, and controller models are registered trademarks or trademarks of their respective owners. ShowDrive is not affiliated with, sponsored by, or endorsed by any third-party brand. See the{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('trademarks')}
                  className="text-emerald-400 underline font-semibold cursor-pointer"
                >
                  Trademarks &amp; IP
                </button>{' '}
                tab for complete trademark attributions.
              </p>

              <h4 className="text-xs font-bold text-white pt-1">6. Billing &amp; Legal Contact</h4>
              <p className="flex flex-wrap items-center gap-2">
                <span>Payments are processed securely via Stripe. For billing support, refund requests, or legal notices, visit our <a href="/contact" className="text-emerald-400 underline">Contact &amp; Support</a> page or use</span>
                <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Billing & Refund Support" currentUser={currentUser} />
              </p>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-white">
                Canadian Privacy Policy (PIPEDA, Quebec Law 25, AB/BC PIPA)
              </h3>
              <p>
                <strong>{PLATFORM_COMPLIANCE.publisher}</strong> is committed to protecting personal information in accordance with Canada&rsquo;s federal <strong>Personal Information Protection and Electronic Documents Act (PIPEDA)</strong>, Quebec&rsquo;s <strong>Act respecting the protection of personal information in the private sector (Law 25)</strong>, and substantially similar provincial privacy laws (Alberta PIPA and British Columbia PIPA).
              </p>

              <h4 className="text-xs font-bold text-white pt-1">1. Designated Privacy Officer</h4>
              <p className="flex flex-wrap items-center gap-2">
                <span>Our Privacy Officer oversees compliance with PIPEDA and Quebec Law 25. To exercise privacy rights, report a concern, or request manual assistance, use:</span>
                <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Privacy & Data Request" currentUser={currentUser} />
              </p>

              <h4 className="text-xs font-bold text-white pt-1">2. Personal Information Collected &amp; Local-First Processing</h4>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>Registered Accounts (Hosts &amp; Players):</strong> Display name/stage alias, email address, salted cryptographic password hash (<code>scrypt</code>), consent timestamps, and optional gameplay stats—used solely to operate your account, verify paid host access, and run live room sessions.
                </li>
                <li>
                  <strong>Local Media Vaults &amp; External DAW Bridge:</strong> Mounted local drives, Web MIDI transport signals, local audio loopback buses, and real-time 5-stem AI processing remain strictly on your local computer and browser IndexedDB cache; ShowDrive never uploads or harvests your raw local library files.
                </li>
                <li>
                  <strong>Contractor Engineer Payouts (Stripe Connect Express):</strong> Bank account and Canadian KYC onboarding information is collected directly by Stripe Connect Express; ShowDrive stores only Stripe Connect account IDs and payout ledger records for CRA T2125 exports.
                </li>
                <li>
                  <strong>Anonymous Crowd Voting &amp; No Data Selling:</strong> All 1–10 karaoke crowd ratings are anonymized using salted one-way hashes, and we never sell, rent, or trade personal information to data brokers or third-party ad networks.
                </li>
              </ul>

              <h4 className="text-xs font-bold text-white pt-1">3. Canadian Hosting &amp; Cross-Border Transfer Disclosure</h4>
              <p>
                Core ShowDrive application hosting and PostgreSQL storage are provisioned on Canadian cloud infrastructure (<strong>Canner&reg; / canner.ca</strong>). Certain optional third-party processors—specifically <strong>Stripe&reg;</strong> (payment processing and Stripe Connect Express payouts) and <strong>YouTube&reg; / Google&reg; / Google Drive&reg;</strong> (optional Google Sign-In, embedded media playback, optional read-only Host folder scanning, and YouTube Data API search)—may process technical, authentication, or billing data outside Canada or Quebec, where it may be subject to foreign laws.
              </p>

              <h4 className="text-xs font-bold text-white pt-1">4. Security Safeguards, Retention &amp; Breach Reporting</h4>
              <p>
                Passwords are salted and hashed with <code>scrypt</code> and user profile records are encrypted at rest with AES-256-GCM. Personal data is retained only as long as your account remains active (or as required by CRA tax/accounting retention rules for paid invoices and engineer payout ledgers, typically 6 years). In the event of a breach of security safeguards posing a <strong>real risk of significant harm (RROSH)</strong>, we follow PIPEDA and Quebec Law 25 mandatory notification rules by notifying affected individuals and the Office of the Privacy Commissioner of Canada (OPC) / Commission d&rsquo;accès à l&rsquo;information (CAI) as soon as feasible and maintaining a breach register.
              </p>
            </div>
          )}

          {activeTab === 'casl' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-white">
                Canada&rsquo;s Anti-Spam Legislation (CASL — S.C. 2010, c. 23)
              </h3>
              <p>
                ShowDrive strictly complies with <strong>Canada&rsquo;s Anti-Spam Legislation (CASL)</strong> for all Commercial Electronic Messages (CEMs):
              </p>

              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Express Opt-In Only (Never Pre-Checked):</strong> Promotional product updates, seasonal offers, and win-back messages are strictly opt-in. Our sign-up checkbox for promotional emails is unchecked by default and separate from Terms &amp; Privacy acceptance.
                </li>
                <li>
                  <strong>Transactional Messages Exempt Under CASL:</strong> Essential service communications—such as Stripe payment receipts, security notices, and account-requested verifications—are sent solely to fulfill your requested service.
                </li>
                <li>
                  <strong>Clear Sender Identification:</strong> Every message identifies <strong>ShowDrive</strong>, our website ({PLATFORM_COMPLIANCE.homeWebsite}), and our designated Privacy &amp; Compliance Officer contact channel.
                </li>
                <li>
                  <strong>Instant, Zero-Cost Unsubscribe:</strong> You may withdraw marketing consent at any time inside the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('rights')}
                    className="text-emerald-400 underline font-semibold cursor-pointer"
                  >
                    Your Data &amp; Rights
                  </button>{' '}
                  tab (processed immediately) or via our{' '}
                  <PrivacyContactButton variant="inline" label="Privacy Contact" topic="CASL / Marketing Unsubscribe" currentUser={currentUser} />{' '}
                  button (honoured well within CASL&rsquo;s 10-business-day statutory limit).
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'music_disclaimer' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-white">
                Canadian Copyright Act &amp; Public Performance Licensing
              </h3>
              <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 text-amber-200">
                <div className="flex items-center gap-2 font-bold mb-1">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  <span>Canadian Venue &amp; Host Licensing Notice</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  ShowDrive is a software console for karaoke queue management, dual-deck DJ routing, and crowd games. It does not grant blanket public performance licences, sell copyrighted master recordings, or replace commercial music licensing.
                </p>
              </div>

              <ul className="list-disc pl-5 space-y-2 text-neutral-300">
                <li>
                  Under the <strong>Copyright Act (Canada)</strong> (R.S.C., 1985, c. C-42), any Canadian business, bar, restaurant, lounge, hall, or commercial event organizer playing recorded music or hosting live karaoke in public must maintain active public performance licences through{' '}
                  <strong>Entandem</strong> (the joint licensing agency for <strong>SOCAN</strong>—including SOCAN Tariff 19 for karaoke bars/restaurants and Tariff 18/21 for events—and <strong>Re:Sound</strong>).
                </li>
                <li>
                  <strong>Built-In YouTube Search &amp; Playback:</strong> Paid Host plans stream YouTube videos strictly through the official YouTube IFrame Player API without downloading, ripping, or stripping YouTube&rsquo;s player or advertisements. Commercial venues and hosts remain solely responsible for verifying compliance with YouTube&rsquo;s Terms of Service and maintaining required local commercial music/AV licences for public display.
                </li>
                <li>
                  <strong>Bring-Your-Own-Media (BYOM) &amp; Cloud Vaults:</strong> ShowDrive does not host, bundle, distribute, or share audio, video, or CD+G files across user accounts. Local folders and read-only Google Drive vaults are indexed strictly per-account for the host&rsquo;s own session use. Hosts and venues are solely responsible for ensuring that any local or cloud-stored media files (including third-party karaoke brands such as Sound Choice&reg; or Sunfly&reg;) were legally acquired and properly licensed for commercial playback.
                </li>
                <li>
                  <strong>Real-Time AI Stem Separation:</strong> The 5-Stem AI DJ Isolator processes audio transiently in real time solely for live DJ mixing and karaoke vocal-guide playback. Using stem isolation does not grant permission to record, export, distribute, or create derivative commercial works from copyrighted recordings.
                </li>
              </ul>
              <p className="flex flex-wrap items-center gap-2">
                <span>
                  <strong>Canadian Notice-and-Notice Copyright Reporting:</strong> Copyright owners or agents wishing to send a notice under Canada&rsquo;s Copyright Act Notice-and-Notice regime may reach us via:
                </span>
                <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Compliance / Copyright Inquiry" currentUser={currentUser} />
              </p>
            </div>
          )}

          {activeTab === 'trademarks' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-white">
                Registered Trademarks, Intellectual Property &amp; Non-Affiliation Notice
              </h3>
              <div className="p-4 rounded-2xl bg-neutral-950 border border-emerald-500/30 text-neutral-200 space-y-1.5">
                <p className="font-bold text-emerald-300">
                  Nominative Fair Use &amp; Independent Platform Declaration (Trademarks Act, R.S.C., 1985, c. T-13)
                </p>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  <strong>ShowDrive&trade;</strong> and the ShowDrive logo are trademarks of <strong>ShowDrive</strong>. All third-party product names, software titles, streaming services, hardware controller models, and licensing organizations referenced in ShowDrive for compatibility, CSV history migration, official embedded playback, or legal education remain the exclusive property of their respective trademark owners. Their mention is strictly descriptive/nominative and does <strong>not</strong> imply any affiliation with, sponsorship by, or endorsement of ShowDrive.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <p className="font-bold text-white uppercase tracking-wider text-[10px]">
                    Cloud, Streaming, Payments &amp; Browsers
                  </p>
                  <ul className="space-y-1 text-neutral-300">
                    <li><strong>Google&reg;, Google Drive&reg;, Google Chrome&reg;, YouTube&reg;, YouTube Music&reg;</strong> — Google LLC</li>
                    <li><strong>Spotify&reg;</strong> — Spotify AB</li>
                    <li><strong>Soundtrack Your Brand&reg;</strong> — Soundtrack Your Brand Sweden AB</li>
                    <li><strong>Apple&reg;, Apple Music&reg;, Safari&reg;, macOS&reg;, iOS&reg;</strong> — Apple Inc.</li>
                    <li><strong>Amazon Music&reg;</strong> — Amazon Technologies, Inc.</li>
                    <li><strong>Microsoft&reg;, Microsoft Edge&reg;, Excel&reg;</strong> — Microsoft Corporation</li>
                    <li><strong>Stripe&reg;</strong> — Stripe, Inc.</li>
                    <li><strong>TikTok&reg;</strong> — ByteDance Ltd. / TikTok Ltd.</li>
                    <li><strong>Twitch&reg;</strong> — Twitch Interactive, Inc.</li>
                    <li><strong>OBS&reg; / OBS Studio</strong> — Wizards of OBS, LLC</li>
                    <li><strong>Canner&reg; (canner.ca)</strong> — Canner</li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                  <p className="font-bold text-white uppercase tracking-wider text-[10px]">
                    DJ Hardware, Karaoke Software &amp; PRO Agencies
                  </p>
                  <ul className="space-y-1 text-neutral-300">
                    <li><strong>Pioneer DJ&reg;, rekordbox&reg;</strong> — AlphaTheta Corporation</li>
                    <li><strong>Numark&reg;, Denon DJ&reg;</strong> — inMusic Brands, Inc.</li>
                    <li><strong>Hercules&reg;</strong> — Guillemot Corporation S.A.</li>
                    <li><strong>Elgato&reg;, Stream Deck&reg;</strong> — Corsair Memory, Inc.</li>
                    <li><strong>KaraFun&reg;</strong> — Recisio SAS</li>
                    <li><strong>VirtualDJ&reg;</strong> — Atomix Productions Inc.</li>
                    <li><strong>CompuHost&reg;</strong> — KaraokeWare, Inc.</li>
                    <li><strong>JustKaraoke&reg;</strong> — TriceraSoft Inc.</li>
                    <li><strong>Karma&reg;</strong> — Latshaw Systems</li>
                    <li><strong>Singa&reg;</strong> — Singa Oy</li>
                    <li><strong>Sunfly&reg;</strong> — Sunfly Music Ltd.</li>
                    <li><strong>Sound Choice&reg;</strong> — Phoenix Entertainment Partners, LLC</li>
                    <li><strong>SongbookDB&trade;</strong> — SongbookDB; <strong>OpenKJ</strong> — OpenKJ Project</li>
                    <li><strong>Ableton Live&reg;</strong> — Ableton AG; <strong>Logic Pro&reg;</strong> — Apple Inc.; <strong>Pro Tools&reg;</strong> — Avid Technology, Inc.; <strong>REAPER&reg;</strong> — Cockos Incorporated; <strong>Studio One&reg;</strong> — PreSonus Audio Electronics; <strong>FL Studio&reg;</strong> — Image-Line; <strong>Cubase&reg; / Nuendo&reg;</strong> — Steinberg Media Technologies GmbH</li>
                    <li><strong>SOCAN&reg;, Re:Sound&reg;, Entandem&reg;, ASCAP&reg;, BMI&reg;, SESAC&reg;, PPL&reg;, PRS&reg;, OneMusic&reg;</strong> — Respective performing rights organizations</li>
                  </ul>
                </div>
              </div>

              <p className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
                <span>
                  Trademark owners requesting an attribution correction or removal under Canadian or international trademark law may contact our compliance officer directly via:
                </span>
                <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Trademark & IP Inquiry" currentUser={currentUser} />
              </p>
              <p className="text-[11px] text-neutral-500 italic">
                Disclaimer: Legal and licensing summaries provided inside ShowDrive are for general educational reference only and do not constitute formal legal advice. Consult a qualified Canadian lawyer for legal advice specific to your venue or event.
              </p>
            </div>
          )}

          {activeTab === 'rights' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Your Canadian Privacy &amp; CASL Self-Service Controls
                </h3>
              </div>
              <p>
                Under <strong>PIPEDA</strong> and <strong>Quebec Law 25</strong>, you have the right to access and export your personal data in a structured, portable format, withdraw CASL marketing consent immediately, or permanently delete your account.
              </p>

              {statusNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    statusNotice.type === 'success'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {statusNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  )}
                  <span>{statusNotice.text}</span>
                </div>
              )}

              {!isRegisteredAccount ? (
                <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 space-y-2">
                  <p className="font-semibold text-white">Sign in to use instant self-service privacy tools</p>
                  <p className="text-neutral-400 flex flex-wrap items-center gap-2">
                    <span>
                      Guest sessions do not create a server account. If you have a registered ShowDrive account, sign in to download your JSON data export, update CASL email preferences, or permanently erase your account—or reach our Privacy Officer directly via:
                    </span>
                    <PrivacyContactButton variant="inline" label="Privacy Contact" topic="Account Deletion / Erasure" currentUser={currentUser} />
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* 1. CASL Consent Toggle */}
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-bold text-white flex items-center gap-1.5">
                        {caslOptIn ? (
                          <Bell className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5 text-neutral-400" />
                        )}
                        <span>CASL Promotional Email Consent</span>
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        Status:{' '}
                        <strong className={caslOptIn ? 'text-emerald-400' : 'text-neutral-300'}>
                          {caslOptIn ? 'Opted In (Updates Enabled)' : 'Unsubscribed (Essential Account Notices Only)'}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={caslLoading}
                      onClick={() => handleToggleCaslConsent(!caslOptIn)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                        caslOptIn
                          ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {caslLoading
                        ? 'Saving...'
                        : caslOptIn
                          ? 'Unsubscribe Now (CASL)'
                          : 'Opt In to Product Updates'}
                    </button>
                  </div>

                  {/* 2. Data Export */}
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-bold text-white">Download My Personal Data (PIPEDA / Law 25 Portability)</p>
                      <p className="text-[11px] text-neutral-400">
                        Export a machine-readable JSON copy of your profile, consent timestamps, and plan history for{' '}
                        <span className="text-neutral-200 font-mono">{currentUser?.email}</span>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportLoading}
                      onClick={handleExportPersonalData}
                      className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{exportLoading ? 'Exporting...' : 'Download JSON'}</span>
                    </button>
                  </div>

                  {/* 3. Permanent Account Deletion */}
                  <div className="p-4 rounded-2xl bg-neutral-950 border border-rose-900/50 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="font-bold text-rose-300">Permanently Delete Account &amp; Personal Data</p>
                        <p className="text-[11px] text-neutral-400">
                          Cancels any active recurring Stripe subscription and permanently removes your account profile from ShowDrive servers.
                        </p>
                      </div>
                      {!deleteStepOpen && (
                        <button
                          type="button"
                          onClick={() => setDeleteStepOpen(true)}
                          className="px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/50 text-rose-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete My Account</span>
                        </button>
                      )}
                    </div>

                    {deleteStepOpen && (
                      <div className="pt-3 border-t border-rose-900/40 space-y-2.5">
                        <p className="text-[11px] text-rose-200">
                          This action cannot be undone. Type <strong className="font-mono text-white">DELETE</strong> below to confirm permanent erasure:
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={deleteConfirmInput}
                            onChange={(e) => setDeleteConfirmInput(e.target.value)}
                            placeholder="Type DELETE"
                            className="flex-1 bg-neutral-900 border border-rose-800/60 rounded-xl px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none focus:border-rose-500"
                          />
                          <button
                            type="button"
                            disabled={deleteLoading}
                            onClick={handleDeleteAccount}
                            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {deleteLoading ? 'Deleting...' : 'Confirm Permanent Deletion'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteStepOpen(false);
                              setDeleteConfirmInput('');
                            }}
                            className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'cookies' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-white">Cookies &amp; Essential Local Storage Notice</h3>
              <p>
                In keeping with Quebec Law 25 and PIPEDA privacy-by-default standards, ShowDrive deploys <strong>zero third-party advertising trackers, behavioral profiling pixels, or cross-site ad cookies</strong>. Local browser storage is used strictly for essential functionality:
              </p>
              <ul className="space-y-2 list-disc pl-5 text-neutral-300">
                <li>
                  <strong>Authentication Session:</strong> Keeps hosts and players signed into their active live session.
                </li>
                <li>
                  <strong>Performer Handle &amp; Room Preference:</strong> Remembers your chosen guest nickname so you do not have to re-enter it between trivia rounds.
                </li>
                <li>
                  <strong>Console Audio &amp; Layout Settings:</strong> Saves your local DJ booth panel layout and monitor volume preferences.
                </li>
              </ul>
              <p>
                When a paid Host loads a YouTube video inside the embedded YouTube IFrame Player or clicks through to Stripe Checkout, YouTube/Google and Stripe apply their own strictly necessary session/fraud-prevention cookies on their domains.
              </p>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="px-6 py-4 border-t border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between text-xs text-neutral-500 shrink-0 gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span>ShowDrive Legal &amp; Contact:</span>
            <PrivacyContactButton variant="footer" label="Privacy Contact" currentUser={currentUser} />
            <a href="/contact" className="text-neutral-400 hover:text-white underline">Contact Page</a>
            <span aria-hidden="true">·</span>
            <a href="/privacy-policy" className="text-neutral-400 hover:text-white underline">Privacy Page</a>
            <span aria-hidden="true">·</span>
            <a href="/terms-of-service" className="text-neutral-400 hover:text-white underline">Terms Page</a>
          </div>

          <a
            href={PLATFORM_COMPLIANCE.homeWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="text-neutral-400 hover:text-white flex items-center gap-1"
          >
            {PLATFORM_COMPLIANCE.homeWebsite} <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};
