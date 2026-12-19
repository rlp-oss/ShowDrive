import React, { useEffect, useState } from 'react';
import { ClientConsoleView, User, UserRole, HostSubscriptionStatus, ComplianceModalTab } from '../types';
import { HOST_SUBSCRIPTION_PLANS, PLATFORM_COMPLIANCE } from '../data/subscriptionPlans';
import { PrivacyContactButton } from './PrivacyContactButton';
import showDriveLogo from '../assets/images/showdrive_logo_1795571433292.jpg';
import {
  Disc,
  Mic,
  Tv,
  Heart,
  Globe,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  AlertCircle,
  LogOut,
  Cloud,
  Copy,
  ExternalLink,
  QrCode,
  ShieldCheck,
  BookOpen,
  Video,
  Plug,
  MessageSquare,
} from 'lucide-react';
import type { InstructionalCategoryId } from '../data/instructionalGuides';
import {
  signInWithGoogleAccount,
  GoogleDriveDomainError,
  loadRuntimeGoogleConfig,
} from '../utils/storage/googleDriveScanner';
import { saveUserProfile } from '../services/storageApi';
import { PuzzleGateModal } from './SliderPuzzleChallenge';

interface LandingPageProps {
  onSelectView: (view: ClientConsoleView) => void;
  currentUser: User | null;
  currentSubscription?: HostSubscriptionStatus;
  onOpenAuthModal: (role?: UserRole, mode?: 'login' | 'signup') => void;
  onAuthSuccess: (user: User, token: string, targetView?: 'host' | 'guest') => void;
  onLogout: () => void;
  onGuestEnter: (nickname: string, role: 'player' | 'guest', roomCode?: string) => void;
  onQuickDjLogin: () => void;
  onOpenAiExpert?: () => void;
  onOpenSubscriptionModal?: () => void;
  onStartHostTrialAuth?: (mode?: 'login' | 'signup') => void;
  onStartHostCheckoutAuth?: (mode?: 'login' | 'signup') => void;
  onOpenLicensingGuide?: () => void;
  onOpenComplianceModal?: (tab?: ComplianceModalTab) => void;
  onOpenTutorials?: (category?: InstructionalCategoryId) => void;
  onOpenHelpAgent?: (prompt?: string) => void;
}

interface InlineAuthCardProps {
  role: 'host' | 'player';
  onAuthSuccess: (user: User, token: string, targetView?: 'host' | 'guest') => void;
  onOpenComplianceModal?: (tab?: ComplianceModalTab) => void;
  footerSlot: React.ReactNode;
}

const InlineAuthPortalCard: React.FC<InlineAuthCardProps> = ({
  role,
  onAuthSuccess,
  onOpenComplianceModal,
  footerSlot,
}) => {
  const isHost = role === 'host';
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [caslMarketingOptIn, setCaslMarketingOptIn] = useState(false);
  const [connectGoogleDrive, setConnectGoogleDrive] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [domainErrorInfo, setDomainErrorInfo] = useState<{ hostname: string; settingsUrl: string } | null>(null);

  useEffect(() => {
    void loadRuntimeGoogleConfig();
  }, []);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [puzzleToken, setPuzzleToken] = useState<string | null>(null);
  const [signUpUnlocked, setSignUpUnlocked] = useState(false);
  const [puzzleModalMode, setPuzzleModalMode] = useState<'unlock_signup' | 'submit_auth' | null>(null);

  const resetPuzzleChallenge = (lockSignUp = false) => {
    setPuzzleToken(null);
    setPuzzleModalMode(null);
    if (lockSignUp) {
      setSignUpUnlocked(false);
    }
  };

  const executeAuthRequest = async (verifiedToken: string) => {
    const cleanEmail = email.trim();
    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'signup'
          ? {
              username: username.trim(),
              email: cleanEmail,
              password,
              role,
              termsAccepted: true,
              caslMarketingOptIn,
              puzzleVerificationToken: verifiedToken,
            }
          : {
              email: cleanEmail,
              password,
              targetRole: role,
              puzzleVerificationToken: verifiedToken,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }

      localStorage.setItem('pulsebeat_token', data.token);
      if (cleanEmail) {
        localStorage.setItem('showdrive_saved_email', cleanEmail);
      }
      onAuthSuccess(data.user, data.token, isHost ? 'host' : 'guest');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
      setPuzzleToken(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (mode === 'signup' && !username.trim()) {
      setError(isHost ? 'Enter your DJ or venue name.' : 'Enter your stage name or nickname.');
      return;
    }
    if (!cleanEmail) {
      setError('Enter your email address.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (mode === 'signup' && !termsAccepted) {
      setError('Please agree to the Terms of Service and Canadian Privacy Policy (PIPEDA / Law 25) to create an account.');
      return;
    }
    if (!puzzleToken) {
      setPuzzleModalMode('submit_auth');
      return;
    }

    await executeAuthRequest(puzzleToken);
  };

  const handlePuzzleUnlocked = (verifiedToken: string) => {
    const activePurpose = puzzleModalMode;
    setPuzzleToken(verifiedToken);
    setPuzzleModalMode(null);
    setError(null);

    if (activePurpose === 'unlock_signup') {
      setSignUpUnlocked(true);
      return;
    }
    if (activePurpose === 'submit_auth') {
      void executeAuthRequest(verifiedToken);
    }
  };

  const handleGoogleContinue = async () => {
    setError(null);
    setDomainErrorInfo(null);
    setGoogleLoading(true);
    try {
      const googleRes = await signInWithGoogleAccount({
        connectDrive: isHost ? connectGoogleDrive : false,
      });
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          googleAccessToken: googleRes.accessToken,
          role,
          termsAccepted: true,
          caslMarketingOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Google authentication failed.');
      }
      localStorage.setItem('pulsebeat_token', data.token);
      localStorage.setItem('showdrive_auth_provider', 'google');
      void saveUserProfile(
        {
          displayName: data.user?.username,
          role: data.user?.role || role,
          avatar: googleRes.user.photoURL,
          caslMarketingOptIn,
        },
        data.token
      );
      if (data.user?.email) {
        localStorage.setItem('showdrive_saved_email', data.user.email);
      }
      onAuthSuccess(data.user, data.token, isHost ? 'host' : 'guest');
    } catch (err: unknown) {
      if (err instanceof GoogleDriveDomainError) {
        setDomainErrorInfo({ hostname: err.hostname, settingsUrl: err.settingsUrl });
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to complete Google sign-in right now.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
      <div className="space-y-5">
        {/* Card Heading */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-neutral-400">
              {isHost ? 'Host, DJ & Recording Engineer Console' : 'Singers, Trivia & Audience · Free Forever'}
            </span>
            {isHost ? (
              <Disc className="w-4 h-4 text-fuchsia-400 shrink-0" />
            ) : (
              <Mic className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {isHost ? 'Host, DJ & Engineer Login' : 'Player & Singer Account'}
          </h2>
          <p className="text-sm text-neutral-400 leading-relaxed">
            {isHost
              ? 'Run DJ, Karaoke, Both, or Recording Studio from one unified booth—complete with External DAW Bridge, OBS Studio WebSocket v5 multi-cam sync, live engineer contracting, and Stripe Connect Express payouts.'
              : 'Optional free account to save your YouTube karaoke playlists, earn venue badges, sign live studio recording agreements, and download synced stage videos.'}
          </p>
        </div>

        {/* Mode Segmented Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              resetPuzzleChallenge(true);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              mode === 'login'
                ? 'bg-neutral-800 text-white'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {isHost ? 'Host Login' : 'Player Login'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
              resetPuzzleChallenge(true);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              mode === 'signup'
                ? 'bg-neutral-800 text-white'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {isHost ? 'Host Sign Up' : 'Player Sign Up'}
          </button>
        </div>

        {/* Unified Google Sign-In / Sign-Up + Optional Drive Connection (only when configured) */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading || googleLoading}
            onClick={() => void handleGoogleContinue()}
            className="w-full h-10 px-4 rounded-xl bg-white hover:bg-neutral-100 text-[#1f1f1f] border border-[#747775] text-sm font-medium flex items-center justify-center gap-2.5 shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googleLoading
                ? 'Connecting Google...'
                : mode === 'signup'
                  ? 'Sign up with Google (Cloud-Saved)'
                  : 'Sign in with Google (Cloud-Saved)'}
            </span>
          </button>

          {isHost && (
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={connectGoogleDrive}
                onChange={(e) => setConnectGoogleDrive(e.target.checked)}
                className="mt-0.5 rounded border-neutral-700 bg-neutral-900 text-cyan-500 cursor-pointer shrink-0"
              />
              <span className="text-[11px] leading-snug text-neutral-300 flex items-start gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Also connect <strong className="text-white">Google Drive (read-only)</strong> now to scan karaoke &amp; music folders without signing in again.
                </span>
              </span>
            </label>
          )}
        </div>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-neutral-800" />
          <span className="px-3 text-[11px] text-neutral-500 uppercase tracking-wider">or with email</span>
          <div className="flex-grow border-t border-neutral-800" />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {domainErrorInfo && (
              <div className="pl-6 flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(domainErrorInfo.hostname);
                    setCopiedDomain(true);
                    setTimeout(() => setCopiedDomain(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-[11px] font-mono inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedDomain ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-cyan-400" />}
                  <span>{copiedDomain ? 'Copied!' : `Copy ${domainErrorInfo.hostname}`}</span>
                </button>
                <a
                  href={domainErrorInfo.settingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <span>Google OAuth Authorized Origins</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Auth Form (Regular Sign Up opens a separate puzzle window first to unlock the sign-up screen) */}
        {mode === 'signup' && !signUpUnlocked ? (
          <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-3 text-center">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">
                {isHost ? 'Create a Host Account with Email' : 'Create a Free Player Account with Email'}
              </p>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Click below to open the quick verification puzzle and unlock the regular sign-up screen.
              </p>
            </div>
            <button
              type="button"
              disabled={loading || googleLoading}
              onClick={() => {
                setError(null);
                setPuzzleModalMode('unlock_signup');
              }}
              className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap ${
                isHost
                  ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-neutral-950'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{isHost ? 'Sign Up with Email (Unlock via Puzzle)' : 'Player Sign Up with Email'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && signUpUnlocked && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Puzzle verified — Sign-up screen unlocked</span>
                </span>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  {isHost ? 'Host or Venue Name' : 'Stage Name or Nickname'}
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={isHost ? 'Default Host' : 'Default Singer'}
                  className="w-full bg-neutral-950 border border-neutral-800 focus:border-neutral-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-neutral-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isHost ? 'host@venue.ca' : 'singer@example.com'}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-neutral-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-neutral-300">Password</label>
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-xs text-neutral-400 hover:text-neutral-200 flex items-center gap-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Create a password (min. 6 chars)' : 'Enter your password'}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-neutral-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
              />
            </div>

            {mode === 'signup' && (
              <div className="space-y-2 pt-1 text-[11px] leading-snug">
                <label className="flex items-start gap-2 text-neutral-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    required
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 cursor-pointer shrink-0"
                  />
                  <span>
                    I agree to the{' '}
                    <button
                      type="button"
                      onClick={() => onOpenComplianceModal?.('terms')}
                      className="text-neutral-100 underline hover:text-white cursor-pointer"
                    >
                      Terms of Service
                    </button>{' '}
                    and{' '}
                    <button
                      type="button"
                      onClick={() => onOpenComplianceModal?.('privacy')}
                      className="text-neutral-100 underline hover:text-white cursor-pointer"
                    >
                      Canadian Privacy Policy (PIPEDA &amp; Law 25)
                    </button>
                    .
                  </span>
                </label>

                <label className="flex items-start gap-2 text-neutral-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={caslMarketingOptIn}
                    onChange={(e) => setCaslMarketingOptIn(e.target.checked)}
                    className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 cursor-pointer shrink-0"
                  />
                  <span>
                    Optional (CASL): Send me ShowDrive updates &amp; offers. Unsubscribe anytime.
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 px-4 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap ${
                isHost
                  ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-neutral-950'
              }`}
            >
              <span>
                {loading
                  ? 'Signing in...'
                  : mode === 'signup'
                    ? isHost
                      ? 'Create Host Account'
                      : 'Create Free Player Account'
                    : isHost
                      ? 'Log In to Host Console'
                      : 'Log In to Player Console'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      {/* Separate Verification Puzzle Window */}
      <PuzzleGateModal
        isOpen={puzzleModalMode !== null}
        onClose={() => setPuzzleModalMode(null)}
        onUnlocked={handlePuzzleUnlocked}
        accent={isHost ? 'fuchsia' : 'cyan'}
        title={
          puzzleModalMode === 'unlock_signup'
            ? isHost
              ? 'Unlock Host Sign Up'
              : 'Unlock Player Sign Up'
            : 'Human Verification Puzzle'
        }
        subtitle={
          puzzleModalMode === 'unlock_signup'
            ? 'Slide the piece into the matching slot to unlock the regular sign-up screen.'
            : 'Slide the piece into the matching slot to continue.'
        }
      />

      {/* Footer / Instant Access */}
      <div className="pt-5 border-t border-neutral-800">{footerSlot}</div>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onSelectView,
  currentUser,
  currentSubscription,
  onOpenAuthModal,
  onAuthSuccess,
  onLogout,
  onGuestEnter,
  onQuickDjLogin,
  onOpenSubscriptionModal,
  onStartHostTrialAuth,
  onStartHostCheckoutAuth,
  onOpenLicensingGuide,
  onOpenComplianceModal,
  onOpenTutorials,
  onOpenHelpAgent,
}) => {
  const [guestNickname, setGuestNickname] = useState('');
  const [venueRoomCode, setVenueRoomCode] = useState('');
  const [portalTab, setPortalTab] = useState<'host' | 'player'>('host');
  const [bannerError, setBannerError] = useState(false);

  const handleQuickGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guestNickname.trim() || 'Guest Singer';
    const cleanCode = venueRoomCode.trim().toUpperCase();
    onGuestEnter(cleanName, 'player', cleanCode || undefined);
    onSelectView('guest');
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <img
              src={showDriveLogo}
              alt="ShowDrive"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg border border-cyan-500/30 object-cover shrink-0 bg-black"
            />
            <span>ShowDrive</span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-400">
            <button
              type="button"
              onClick={() => scrollToSection('portals')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Up &amp; Login
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('recording-studio')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Recording Studio
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('engineer-payouts')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Engineer Payouts
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tutorials')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tutorials
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Host Plans
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                onClick={() => onSelectView(currentUser.role === 'host' ? 'host' : 'guest')}
                className="px-4 py-2 text-xs font-semibold text-white bg-fuchsia-600 hover:bg-fuchsia-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Console
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPortalTab('host');
                  scrollToSection('portals');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-fuchsia-600 hover:bg-fuchsia-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Host &amp; DJ Login
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-20">
        {/* 1. HERO SECTION — CLEAR ENTRY PATHS ABOVE THE FOLD */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <h1
                className="text-white font-extrabold tracking-tight leading-[1.04]"
                style={{ fontSize: 'clamp(2.5rem, 4.5vw, 3.75rem)', textWrap: 'balance' }}
              >
                ShowDrive
              </h1>
              <p className="text-lg sm:text-xl font-semibold text-neutral-200 leading-snug" style={{ textWrap: 'balance' }}>
                Live Karaoke, Dual-Deck DJ Booth &amp; Venue Recording Studio
              </p>
              <p className="text-sm sm:text-base text-neutral-400 leading-relaxed max-w-xl">
                Singers and crowd players join any live show right from their phone in seconds—zero app download required. Hosts, DJs, and audio engineers run the full booth, room acoustics, and live recordings from one browser.
              </p>
            </div>

            {/* Active Session Bar OR Separated Entry Paths (Primary Quick Guest Join + Secondary Host/DJ/Engineer Entry) */}
            {currentUser ? (
              <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Signed in as {currentUser.username}
                  </p>
                  <p className="text-xs text-neutral-400 capitalize">
                    {currentUser.role === 'host' ? 'Host Account' : 'Player Account'} · {currentUser.email}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectView('host')}
                    className="px-4 py-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <span>Open Host Deck</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectView('guest')}
                    className="px-3.5 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-cyan-300 text-xs font-semibold transition whitespace-nowrap cursor-pointer"
                  >
                    Singer App
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-3 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Primary Quick-Entry Action for Mobile Guests & Singers */}
                <form
                  onSubmit={handleQuickGuestSubmit}
                  className="p-4 sm:p-5 rounded-2xl bg-neutral-900 border border-cyan-500/35 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-cyan-400 shrink-0" />
                      <h2 className="text-sm font-bold text-white">
                        At a venue? Join with Room Code
                      </h2>
                    </div>
                    <span className="text-[11px] font-medium text-cyan-300 whitespace-nowrap">
                      Free · No app needed
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={venueRoomCode}
                      onChange={(e) => setVenueRoomCode(e.target.value.toUpperCase())}
                      placeholder="e.g. SHOW1"
                      maxLength={12}
                      aria-label="Venue Room Code"
                      className="sm:col-span-5 bg-neutral-950 border border-neutral-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-white placeholder-neutral-500 outline-none transition"
                    />
                    <input
                      type="text"
                      required
                      value={guestNickname}
                      onChange={(e) => setGuestNickname(e.target.value)}
                      placeholder="Your stage nickname"
                      aria-label="Stage Nickname"
                      className="sm:col-span-7 bg-neutral-950 border border-neutral-800 focus:border-cyan-500 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none transition"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
                  >
                    <span>Join Live Venue Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Secondary Grouped Actions for Hosts, DJs & Recording Engineers */}
                <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-neutral-400">
                  <span className="font-medium text-neutral-300">Running a show?</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (onStartHostTrialAuth) {
                        onStartHostTrialAuth('signup');
                      } else {
                        onOpenAuthModal('host', 'signup');
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold transition whitespace-nowrap cursor-pointer"
                  >
                    Start 14-Day Free Trial
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('host');
                      scrollToSection('portals');
                    }}
                    className="px-3 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 font-semibold transition whitespace-nowrap cursor-pointer"
                  >
                    Host Login
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('pricing')}
                    className="text-neutral-300 hover:text-white underline underline-offset-4 font-medium whitespace-nowrap cursor-pointer"
                  >
                    View Plans
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Official ShowDrive App Logo Artwork */}
          <div className="lg:col-span-6 flex items-stretch">
            <div className="w-full rounded-2xl overflow-hidden border border-neutral-800/80 bg-[#0d1117] flex items-center justify-center relative">
              {!bannerError ? (
                <img
                  src={showDriveLogo}
                  alt="ShowDrive – Live DJ, Karaoke & Crowd Trivia Host"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerError(true)}
                  className="w-full h-full max-h-[460px] object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center gap-3 p-8 bg-neutral-900 text-center">
                  <img
                    src="/showdrive-logo.jpg"
                    alt="ShowDrive Logo"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-2xl object-cover"
                  />
                  <p className="text-lg font-bold text-white">ShowDrive</p>
                  <p className="text-xs text-neutral-400">Live DJ, Karaoke &amp; Crowd Trivia Host</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. ROLE-SEPARATED ACCOUNT PORTALS: HOST / DJ / ENGINEER vs PLAYER / SINGER */}
        <section id="portals" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-neutral-400">Account Portals</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Sign in to your ShowDrive workspace
              </h2>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Dedicated sign-in for Hosts, DJs, and Recording Engineers—kept separate from free Singer &amp; Player accounts.
              </p>
            </div>

            {/* Dedicated Role Tabs */}
            <div
              role="tablist"
              aria-label="Account portal role"
              className="inline-flex p-1 rounded-xl bg-neutral-900 border border-neutral-800 shrink-0 self-start md:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'host'}
                onClick={() => setPortalTab('host')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  portalTab === 'host'
                    ? 'bg-fuchsia-600 text-white'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Disc className="w-3.5 h-3.5" />
                <span>Host, DJ &amp; Engineer</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={portalTab === 'player'}
                onClick={() => setPortalTab('player')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                  portalTab === 'player'
                    ? 'bg-cyan-500 text-neutral-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Singer &amp; Player (Free)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7">
              {portalTab === 'host' ? (
                <InlineAuthPortalCard
                  key="portal-host"
                  role="host"
                  onAuthSuccess={onAuthSuccess}
                  onOpenComplianceModal={onOpenComplianceModal}
                  footerSlot={
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-neutral-400">
                        Includes a 14-day free Host trial. Desktop booth setup &amp; app install live inside your post-login Booth Setup checklist.
                      </p>
                      <button
                        type="button"
                        onClick={() => scrollToSection('pricing')}
                        className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 transition whitespace-nowrap cursor-pointer"
                      >
                        View Host Plans
                      </button>
                    </div>
                  }
                />
              ) : (
                <InlineAuthPortalCard
                  key="portal-player"
                  role="player"
                  onAuthSuccess={onAuthSuccess}
                  onOpenComplianceModal={onOpenComplianceModal}
                  footerSlot={
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-neutral-400">
                        Just singing tonight? You can also jump straight in with a Room Code at the top of this page—no account required.
                      </p>
                      <button
                        type="button"
                        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                        className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-cyan-300 transition whitespace-nowrap cursor-pointer"
                      >
                        Join with Room Code
                      </button>
                    </div>
                  }
                />
              )}
            </div>

            {/* Companion Role Highlights Card */}
            <div className="lg:col-span-5 bg-neutral-900/70 border border-neutral-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              {portalTab === 'host' ? (
                <>
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-fuchsia-400">For Hosts, DJs &amp; Audio Engineers</p>
                    <h3 className="text-xl font-bold text-white leading-snug">
                      Everything for your booth, stage TVs, and live recording nights
                    </h3>
                    <ul className="space-y-2.5 text-sm text-neutral-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>Unified Dual-Deck DJ &amp; Karaoke console with 5-stem AI isolation, Beat Grid sync, Auto Room Tuning EQ, and 1-click Identify Screens.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>Connect your External DAW (auto-installed MIDI &amp; VB-Cable/BlackHole) and OBS Studio WebSocket v5 for automated multi-cam video production.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>Go Live for Contracting to broadcast your custom rates across the Singer App, execute two-party digital agreements, and earn Stripe Connect Express payouts.</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-800 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => scrollToSection('pricing')}
                      className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-white transition cursor-pointer whitespace-nowrap"
                    >
                      Compare Host Plans
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('engineer-payouts')}
                      className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white transition cursor-pointer whitespace-nowrap"
                    >
                      Contractor Payouts
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-cyan-400">Free Forever for Singers &amp; Players</p>
                    <h3 className="text-xl font-bold text-white leading-snug">
                      Save your karaoke songs, scores, and live studio takes
                    </h3>
                    <ul className="space-y-2.5 text-sm text-neutral-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <span>Import personal YouTube karaoke playlists so your go-to tracks are ready at any ShowDrive venue.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <span>Play live crowd trivia, Music Bingo, and vocal competitions right from your mobile browser.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                        <span>Record synced multi-angle phone videos during Sunday Original Sessions and download your finished masters.</span>
                      </li>
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-800 flex items-center gap-2 text-xs text-neutral-400">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>No credit card required. Protected under Canadian PIPEDA &amp; Law 25 privacy standards.</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 3. CORE CAPABILITIES (ASYMMETRIC BENTO — NUMBERED 1 THROUGH 6) */}
        <section id="capabilities" className="scroll-mt-24 space-y-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-neutral-400">Platform Architecture</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ textWrap: 'balance' }}>
              One unified dual-deck booth built for live gigs, room acoustics, and original venue recording
            </h2>
          </div>

          <ol className="grid grid-cols-1 lg:grid-cols-3 gap-5 list-none p-0 m-0">
            <li className="lg:col-span-2 p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                1. Unified Dual-Deck Workflow (DJ · Karaoke · Both · Recording Studio)
              </p>
              <h3 className="text-xl font-bold text-white">
                One dual-deck screen handles every format without jumping windows
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed max-w-2xl">
                Switch booth modes on the fly between DJ, Karaoke, Both, or Recording Studio so only the controls you need stay on screen. Search YouTube karaoke safely, import singer playlists via Room Code or QR, or index 250,000+ local CDG+MP3, ZIP, MP4, and Google Drive tracks into your Media Vault.
              </p>
            </li>

            <li className="p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                2. Beat Grid, Auto BPM Sync &amp; Room Tuning
              </p>
              <h3 className="text-xl font-bold text-white">
                Pulsing beat matcher, 5-stem AI &amp; frequency analyzer
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Lock mixes with a glowing pulse Beat Grid, instant cue-length loop presets, a visual Auto BPM Sync phase bar, and 5-stem AI isolation. Flip to the Frequency Analyzer view to run automated venue room tuning EQ straight from your booth mic.
              </p>
            </li>

            <li className="p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                3. Sunday Original Sessions &amp; Copyright Scanner
              </p>
              <h3 className="text-xl font-bold text-white">
                Automated copyright clearance &amp; slot scheduling
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Bands and solo artists submit original WAV tracks, lyrics, and ownership proof a week ahead through the Singer App. Scan submissions for copyright infringement to auto-approve or auto-deny, send instant emails from sales@showdrive.ca, and manage event slots with set-turnover buffers.
              </p>
            </li>

            <li className="lg:col-span-2 p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                4. Auto-Sync Phone Video &amp; Internal Mini-DAW Video Studio
              </p>
              <h3 className="text-xl font-bold text-white">
                Phone camera auto-syncs with ShowDrive board audio for instant masters
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed max-w-2xl">
                Singers record live stage video on their own phone inside the Singer App while ShowDrive captures clean board audio. When recording stops, the video uploads automatically into the Internal Mini-DAW &amp; Video Studio to align audio/video timing, apply live Video FX, get host approval, and publish zero-storage cloud download links directly to the singer&apos;s profile.
              </p>
            </li>

            <li className="lg:col-span-2 p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                5. External DAW Bridge &amp; OBS Studio WebSocket v5 Video Production
              </p>
              <h3 className="text-xl font-bold text-white">
                Sync Ableton, Logic, Pro Tools &amp; REAPER plus automated OBS multi-cam switching
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed max-w-2xl">
                Give your booth a true production edge. ShowDrive&apos;s local booth setup automatically creates your <code className="text-cyan-300">Documents/ShowDrive</code> workspace and installs <strong className="text-neutral-200">loopMIDI &amp; VB-Cable</strong> (Windows) or <strong className="text-neutral-200">BlackHole 2ch &amp; IAC MIDI</strong> (macOS). Pair your external DAW with <strong className="text-neutral-200">OBS Studio WebSocket v5</strong> for live scene switching, Auto-Scene Transitions across Karaoke/DJ/Game Show modes, 1920×1080 Browser Source overlays, and synchronized multi-cam video recording.
              </p>
            </li>

            <li className="p-6 sm:p-7 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-3">
              <p className="text-xs font-mono tabular-nums text-neutral-400">
                6. Crowd Game Shows &amp; Identify Screens Routing
              </p>
              <h3 className="text-xl font-bold text-white">
                Fact-checked trivia, Music Bingo &amp; 1–6 HDMI displays
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Generate search-verified trivia on any topic alongside Music Bingo, Fortune Wheel, and 3-round vocal showcases. Route split HDMI/TV Stage Displays with one-click <strong className="text-neutral-200">Identify Screens</strong> badges so lyrics and game boards always land on the right TV.
              </p>
            </li>
          </ol>
        </section>

        {/* 3B. LIVE VENUE RECORDING STUDIO & CONTRACTOR ENGINEER MARKETPLACE */}
        <section id="recording-studio" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-neutral-400">
                Sunday Original Sessions · Live Band Jam &amp; Full Show Recording
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ textWrap: 'balance' }}>
                Turn slow nights into a paid live audio &amp; video recording studio—with an automatic house cut for the bar
              </h2>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Instead of awkward upfront venue location fees, ShowDrive builds a fair, configurable <strong className="text-neutral-200">Venue / House Share (default 15% of every shoot)</strong> directly into checkout alongside ShowDrive&apos;s locked +30% studio floor and the engineer&apos;s custom fee. Bar owners earn passive revenue on every song recorded—plus packed slow-night food &amp; drink tabs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (currentUser) {
                  onSelectView('host');
                } else {
                  scrollToSection('portals');
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-cyan-300 flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <span>{currentUser ? 'Open Mini-DAW & Payouts' : 'Launch Host Recording Studio'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs text-neutral-400 font-mono tabular-nums">6 min cap · Sunday Sessions</p>
                <h3 className="text-base font-bold text-white">Single Original Song</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  One-shot studio capture for solo singers or bands with copyright-cleared original tracks.
                </p>
              </div>
              <div className="pt-3 border-t border-neutral-800 space-y-1.5 font-mono tabular-nums">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">ShowDrive Base (+30%)</span>
                  <span className="text-sm font-semibold text-neutral-200">$13.00</span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">Typical Engineer Fee</span>
                  <span className="text-base font-bold text-cyan-300">+$15.00</span>
                </div>
                <p className="text-[11px] text-neutral-500 pt-1">
                  You set $5–$150 · Video sync +$16.50
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs text-neutral-400 font-mono tabular-nums">15 min cap · Multi-Input</p>
                <h3 className="text-base font-bold text-white">Live Jam Set</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  2–3 song live showcase with multi-channel mics/instruments, DSP plug-ins, and live camera FX.
                </p>
              </div>
              <div className="pt-3 border-t border-neutral-800 space-y-1.5 font-mono tabular-nums">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">ShowDrive Base (+30%)</span>
                  <span className="text-sm font-semibold text-neutral-200">$32.50</span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">Typical Engineer Fee</span>
                  <span className="text-base font-bold text-cyan-300">+$45.00</span>
                </div>
                <p className="text-[11px] text-neutral-500 pt-1">
                  You set $15–$300 · Auto-stop 15:00
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs text-neutral-400 font-mono tabular-nums">30 min cap · Opening Act</p>
                <h3 className="text-base font-bold text-white">Half Live Show</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Full opener set with synced board audio, live stage color grading, and cloud link delivery.
                </p>
              </div>
              <div className="pt-3 border-t border-neutral-800 space-y-1.5 font-mono tabular-nums">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">ShowDrive Base (+30%)</span>
                  <span className="text-sm font-semibold text-neutral-200">$52.00</span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">Typical Engineer Fee</span>
                  <span className="text-base font-bold text-cyan-300">+$85.00</span>
                </div>
                <p className="text-[11px] text-neutral-500 pt-1">
                  You set $30–$500 · Auto-stop 30:00
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-neutral-900 border border-cyan-500/40 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-xs text-cyan-300 font-mono tabular-nums">60 min cap · Headliner Band</p>
                <h3 className="text-base font-bold text-white">Full Live Show</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Complete 1-hour live concert audio &amp; synced video delivered via private cloud link for $0 hosting cost.
                </p>
              </div>
              <div className="pt-3 border-t border-neutral-800 space-y-1.5 font-mono tabular-nums">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">ShowDrive Base (+30%)</span>
                  <span className="text-sm font-semibold text-neutral-200">$78.00</span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-neutral-400">Typical Engineer Fee</span>
                  <span className="text-base font-bold text-cyan-300">+$180.00</span>
                </div>
                <p className="text-[11px] text-neutral-500 pt-1">
                  You set $50–$1,000 · Auto-stop 60:00
                </p>
              </div>
            </div>
          </div>

          {/* BAR OWNER & VENUE REVENUE SHARE CALLOUT */}
          <div className="p-5 sm:p-6 rounded-2xl bg-neutral-900 border border-fuchsia-500/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <p className="text-xs font-semibold text-fuchsia-300">
                Built for Bar Owners &amp; Live Music Venues · Automatic House Percentage (0%–35%)
              </p>
              <h3 className="text-lg font-bold text-white">
                Fair for the venue, fair for the engineer, effortless for the artist
              </h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Set a transparent house percentage (like 15%) on every paid shoot so venues get compensated automatically without charging hosts a flat room fee upfront. Bar owners can connect their bank via Stripe Express for instant automatic transfers—or receive a clean nightly Venue Settlement CSV statement alongside extra food &amp; beverage sales on dedicated shoot nights.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center shrink-0 font-mono tabular-nums">
              <div className="px-3 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800">
                <div className="text-sm font-black text-fuchsia-300">15%</div>
                <div className="text-[10px] font-sans text-neutral-400 mt-0.5">Default House Cut</div>
              </div>
              <div className="px-3 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800">
                <div className="text-sm font-black text-cyan-300">100%</div>
                <div className="text-[10px] font-sans text-neutral-400 mt-0.5">Engineer Keeps Fee</div>
              </div>
              <div className="px-3 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800">
                <div className="text-sm font-black text-emerald-300">$0</div>
                <div className="text-[10px] font-sans text-neutral-400 mt-0.5">Upfront Room Risk</div>
              </div>
            </div>
          </div>
        </section>

        {/* 3C. CONTRACTOR ENGINEER MARKETPLACE & STRIPE CONNECT EXPRESS ESCROW */}
        <section id="engineer-payouts" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-neutral-400">
                Contractor Engineer Program · Powered by Stripe Connect Express (CAD)
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ textWrap: 'balance' }}>
                Get paid for your engineering craft—keep 100% of your quoted fee
              </h2>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Turn Sunday jams and live venue gigs into a real contractor audio and video engineering business. Set competitive rates for your room and gear, let ShowDrive handle checkout and escrow, and receive automatic direct deposits straight to your Canadian bank account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (currentUser) {
                  onSelectView('host');
                } else {
                  scrollToSection('portals');
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <span>{currentUser ? 'Open Engineer Payouts' : 'Become a ShowDrive Engineer'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="p-6 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
              <p className="text-xs font-mono tabular-nums text-neutral-400">01. Set Custom Rates &amp; Go Live</p>
              <h3 className="text-lg font-bold text-white">Live scrolling offer ticker in every Singer App</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Set your own engineering rates above ShowDrive&apos;s locked studio floor, enter your turnaround days and studio terms, and flip <strong className="text-neutral-200">Go Live for Contracting</strong>. A live scrolling promo banner instantly appears across the top of the Singer App with a 1-tap link to your dynamic rate card.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
              <p className="text-xs font-mono tabular-nums text-neutral-400">02. Two-Party Digital Agreement &amp; Escrow</p>
              <h3 className="text-lg font-bold text-white">Signed by performer &amp; countersigned by you</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Performers sign a timestamped Recording Services Agreement electronically when booking (retaining 100% copyright ownership) and you countersign in the booth. ShowDrive holds funds in Stripe escrow through copyright screening and live capture—eliminating bank clawbacks.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2.5">
              <p className="text-xs font-mono tabular-nums text-neutral-400">03. Direct Deposit, OBS Video &amp; T2125 CSV</p>
              <h3 className="text-lg font-bold text-white">Instant payout on master delivery</h3>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Capture live mixes in ShowDrive, your External DAW, or multi-cam OBS Studio. The moment you deliver the approved audio/video master, 100% of your Engineering Fee transfers directly to your Canadian bank via Stripe Connect Express with CRA T2125 CSV tax exports.
              </p>
            </div>
          </div>
        </section>

        {/* 4. STAGE DISPLAY & SOCIAL LAUNCHERS */}
        <section id="displays" className="scroll-mt-24 grid grid-cols-1 md:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => onSelectView('stage')}
            className="text-left p-6 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 transition flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-neutral-950 border border-neutral-800 text-cyan-400 flex items-center justify-center shrink-0">
                <Tv className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white group-hover:text-cyan-300 transition">
                  Big Venue Stage Display
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Dedicated TV and projector screen showing the current singer, up-next queue, specials ticker, QR join code, and trivia leaderboards.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-white shrink-0 transition" />
          </button>

          <button
            type="button"
            onClick={() => onSelectView('social')}
            className="text-left p-6 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 transition flex items-center justify-between gap-4 cursor-pointer group"
          >
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-neutral-950 border border-neutral-800 text-fuchsia-400 flex items-center justify-center shrink-0">
                <Heart className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white group-hover:text-fuchsia-300 transition">
                  Performer &amp; Host Social Hub
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Follow regular venue singers, share set highlights, and view monthly standings across participating rooms.
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-white shrink-0 transition" />
          </button>
        </section>

        {/* 4B. INSTRUCTIONAL HUB, OBS & DAW VIDEO TUTORIALS + LIVE HELP AGENT */}
        <section id="tutorials" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-cyan-400">
                Setup Manuals · OBS Plugins · DAW Video Tutorials · Live Help Agent
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white" style={{ textWrap: 'balance' }}>
                Learn every setup step—from OBS multi-cam &amp; DAW routing to live show nights
              </h2>
              <p className="text-sm text-neutral-400 leading-relaxed">
                Explore step-by-step instructions and direct tutorial links for OBS Studio, pro OBS plugins, 7 major DAWs, virtual MIDI &amp; audio drivers, dual-deck DJing, 5-stem AI, HDMI TV routing, game shows, and engineer contracting—or ask our live Help Agent anything.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
              {onOpenTutorials && (
                <button
                  type="button"
                  onClick={() => onOpenTutorials('all')}
                  className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Open Tutorials &amp; Setup Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {onOpenHelpAgent && (
                <button
                  type="button"
                  onClick={() => onOpenHelpAgent()}
                  className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-cyan-500/40 text-xs font-semibold text-neutral-200 hover:text-white flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4 text-cyan-400" />
                  <span>Ask Live Help Agent</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <button
              type="button"
              onClick={() => onOpenTutorials?.('obs')}
              className="text-left p-6 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-cyan-500/45 transition flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 text-cyan-400 flex items-center justify-center">
                  <Video className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white group-hover:text-cyan-300 transition">
                  OBS Studio &amp; Plugin Tutorials
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  WebSocket v5 setup (Port 4455), Auto-Scene Switching, DAW Recording Sync, 1920×1080 Browser Overlays, plus links to Move Transition, Source Record &amp; multi-cam video guides.
                </p>
              </div>
              <span className="text-xs font-semibold text-cyan-400 inline-flex items-center gap-1.5">
                <span>View OBS Guides &amp; Links</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenTutorials?.('daw')}
              className="text-left p-6 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-emerald-500/45 transition flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 text-emerald-400 flex items-center justify-center">
                  <Plug className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white group-hover:text-emerald-300 transition">
                  DAW Video Guides &amp; Drivers
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Instructional videos and MIDI/loopback routing for REAPER, Ableton Live, Logic Pro, Pro Tools, FL Studio, Studio One &amp; Cubase—plus VB-Cable, loopMIDI &amp; BlackHole links.
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1.5">
                <span>Browse 7 DAW Tutorials</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenTutorials?.('all')}
              className="text-left p-6 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-fuchsia-500/45 transition flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 text-fuchsia-400 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white group-hover:text-fuchsia-300 transition">
                  All ShowDrive Feature Manuals
                </h3>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Step-by-step walkthroughs for Dual-Deck DJ &amp; 5-Stem AI, Auto Room EQ, 250k Media Vault, Identify Screens HDMI routing, Crowd Game Shows, Live Contracting &amp; Stripe payouts.
                </p>
              </div>
              <span className="text-xs font-semibold text-fuchsia-400 inline-flex items-center gap-1.5">
                <span>Explore Full Manual</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </section>

        {/* 5. HOST PLANS & FREE PLAYER POLICY */}
        <section id="pricing" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-neutral-400">
                Host Passes (CAD) · Players &amp; Singers Always Free
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Flexible plans for one-off gigs or full residencies
              </h2>
              <p className="text-xs text-neutral-400">
                All prices in Canadian Dollars (CAD). Applicable Canadian taxes (GST/HST/QST/PST) are shown clearly at Stripe Checkout before payment. Event passes do not auto-renew; monthly subscriptions cancel anytime.
              </p>
            </div>

            {onOpenLicensingGuide && (
              <button
                type="button"
                onClick={onOpenLicensingGuide}
                className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
              >
                <Globe className="w-4 h-4 text-cyan-400" />
                <span>Music Licensing Guide</span>
              </button>
            )}
          </div>

          {/* 14-Day Free Trial + 50% Off First Month Offer */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-fuchsia-950/60 via-neutral-900 to-amber-950/40 border border-fuchsia-500/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-fuchsia-300">
                14-Day Free Trial · Free Booth Core + MIDI/VB-Cable &amp; OBS Included · Pay-Per-Use or 50% Off Month 1
              </p>
              <h3 className="text-lg font-bold text-white">
                Try ShowDrive free for 2 weeks — no credit card required
              </h3>
              <p className="text-xs text-neutral-300 max-w-2xl leading-relaxed">
                Every zero-cost booth feature—Dual-Deck DJ &amp; Karaoke, Beat Grid, 5-Stem AI, Local Media Vault, OBS Studio WebSocket v5, and automatic <code className="text-cyan-300">Documents/ShowDrive</code> + MIDI/VB-Cable local drivers—stays unlocked for the entire 2-week trial. Features with real API or cloud encoding costs (YouTube search/imports, AI Trivia, Copyright Scans, and Song &amp; Video Recording Exports) include starter free limits; when a metered limit is reached, pay only for the cost-of-use pack you need or upgrade with 50% off Month 1.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (currentUser && currentSubscription?.active && currentSubscription.tier !== 'none') {
                  onSelectView('host');
                } else if (onStartHostTrialAuth) {
                  onStartHostTrialAuth('signup');
                } else if (currentUser && onOpenSubscriptionModal) {
                  onOpenSubscriptionModal();
                } else {
                  onOpenAuthModal('host', 'signup');
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentUser
                ? currentSubscription?.active && currentSubscription.tier !== 'none'
                  ? 'Open Host Console'
                  : 'Start 14-Day Free Trial'
                : 'Sign Up / Sign In to Start 2-Week Free Trial'}
            </button>
          </div>

          <div className="p-4 rounded-2xl border border-cyan-500/30 bg-cyan-950/20 text-xs text-neutral-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-bold text-cyan-200">Fair Pricing by Simultaneous Live Rooms:</span>{' '}
              Solo DJs &amp; KJs working 6+ bars a week save <strong className="text-white">unlimited venue profiles</strong> on one flat plan (1 live show at a time). Multi-host companies &amp; bar groups running simultaneous shows get <strong className="text-white">3 concurrent live rooms</strong> on Commercial Business, plus <strong className="text-cyan-300">+$25 CAD/mo</strong> per extra simultaneous room.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {HOST_SUBSCRIPTION_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`p-5 rounded-2xl border flex flex-col justify-between gap-5 ${
                  plan.highlight
                    ? 'border-fuchsia-500/70 bg-neutral-900'
                    : 'border-neutral-800 bg-neutral-900/60'
                }`}
              >
                <div className="space-y-3">
                  <p className={`text-xs font-medium ${plan.highlight ? 'text-fuchsia-400' : 'text-neutral-500'}`}>
                    {plan.badge || (plan.category === 'event' ? 'Event Pass' : 'Subscription')}
                  </p>
                  <div>
                    <h3 className="text-base font-bold text-white">{plan.name}</h3>
                    <p className="text-xs text-neutral-400 mt-1">{plan.tagline}</p>
                  </div>
                  <div className="pt-1 font-mono tabular-nums">
                    <span className="text-2xl font-bold text-white">{plan.price}</span>
                    <span className="text-xs text-neutral-400 ml-1">{plan.period}</span>
                  </div>
                  {plan.simultaneousRoomsLabel && (
                    <p className="text-[11px] font-semibold text-cyan-300">
                      {plan.simultaneousRoomsLabel}
                    </p>
                  )}
                  <ul className="space-y-1.5 pt-3 border-t border-neutral-800 text-xs text-neutral-300">
                    {plan.features.slice(0, 4).map((f, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      if (onStartHostCheckoutAuth) {
                        onStartHostCheckoutAuth('signup');
                      } else {
                        onOpenAuthModal('host', 'signup');
                      }
                    } else if (onOpenSubscriptionModal) {
                      onOpenSubscriptionModal();
                    } else {
                      onOpenAuthModal('host', 'signup');
                    }
                  }}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    plan.highlight
                      ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white'
                      : 'bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-200'
                  }`}
                >
                  {currentUser ? 'Select Plan' : 'Sign Up / Sign In to Select'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-neutral-900 bg-neutral-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex items-center gap-3 text-center md:text-left">
            <img
              src={showDriveLogo}
              alt="ShowDrive"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg border border-neutral-800 object-cover shrink-0 hidden sm:block bg-black"
            />
            <div className="space-y-1">
              <p className="text-neutral-300 font-medium">
                ShowDrive · showdrive.ca
              </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <PrivacyContactButton
                variant="footer"
                label="Privacy Contact"
                currentUser={currentUser}
              />
            </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <a
              href="/contact"
              className="hover:text-neutral-200 transition whitespace-nowrap"
            >
              Contact &amp; Support
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                if (onOpenComplianceModal) {
                  e.preventDefault();
                  onOpenComplianceModal('terms');
                }
              }}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Terms of Service
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                if (onOpenComplianceModal) {
                  e.preventDefault();
                  onOpenComplianceModal('privacy');
                }
              }}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Privacy (PIPEDA &amp; Law 25)
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenComplianceModal?.('casl')}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              CASL
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenComplianceModal?.('rights')}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Your Data &amp; Rights
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenComplianceModal?.('music_disclaimer')}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Music Rights
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenComplianceModal?.('trademarks')}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Trademarks
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenLicensingGuide}
              className="hover:text-neutral-200 transition cursor-pointer whitespace-nowrap"
            >
              Licensing Guide
            </button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-6 border-t border-neutral-900/80 pt-4 text-[11px] text-neutral-500 leading-relaxed text-center md:text-left">
          ShowDrive&trade; and the ShowDrive logo are trademarks of ShowDrive. Ableton Live&reg;, Logic Pro&reg;, Pro Tools&reg;, REAPER&reg;, Studio One&reg;, FL Studio&reg;, Cubase&reg;, YouTube&reg;, Google&reg;, Google Drive&reg;, Spotify&reg;, Apple Music&reg;, Amazon Music&reg;, Stripe&reg;, TikTok&reg;, Twitch&reg;, Pioneer DJ&reg;, rekordbox&reg;, Numark&reg;, Denon DJ&reg;, Hercules&reg;, KaraFun&reg;, VirtualDJ&reg;, CompuHost&reg;, Singa&reg;, Sunfly&reg;, Sound Choice&reg;, SOCAN&reg;, Re:Sound&reg;, and Entandem&reg; are registered trademarks of their respective owners. ShowDrive is an independent platform and is not affiliated with, sponsored by, or endorsed by any third-party brand.
        </div>
      </footer>
    </div>
  );
};
