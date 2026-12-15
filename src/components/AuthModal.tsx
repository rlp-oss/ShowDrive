import React, { useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import {
  X,
  Disc,
  Mic,
  Eye,
  EyeOff,
  AlertCircle,
  Cloud,
  Copy,
  Check,
  ExternalLink,
  KeyRound,
  QrCode,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import crowdPilotProLogo from '../assets/images/showdrive_logo_1795571433292.jpg';
import {
  signInWithGoogleAccount,
  GoogleDriveDomainError,
  loadRuntimeGoogleConfig,
} from '../utils/googleDriveScanner';
import { saveUserProfile } from '../services/storageApi';
import { PuzzleGateModal } from './SliderPuzzleChallenge';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (
    user: User,
    token: string,
    targetView?: 'host' | 'guest',
    selectedVenueName?: string
  ) => void;
  initialRole?: UserRole;
  initialMode?: 'login' | 'signup' | 'host_code';
  initialHostQrToken?: string | null;
  authIntent?: 'free_trial' | 'checkout' | null;
  venuesList?: { id: string; name: string }[];
}

interface HostQrPreview {
  hostName: string;
  assignedVenues: string[];
  requiresPhoneVerification: boolean;
  phoneLast4: string | null;
  venueHostCodePreview: string;
  alreadyActivated: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  initialRole = 'player',
  initialMode = 'login',
  initialHostQrToken = null,
  authIntent = null,
  venuesList = [],
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'host_code'>(
    initialHostQrToken ? 'host_code' : initialMode
  );
  const isSignUp = authTab === 'signup';
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>(
    initialHostQrToken || authIntent ? 'host' : initialRole === 'host' ? 'host' : 'player'
  );
  const [rememberMe, setRememberMe] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [caslMarketingOptIn, setCaslMarketingOptIn] = useState(false);
  const [connectGoogleDrive, setConnectGoogleDrive] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [domainErrorInfo, setDomainErrorInfo] = useState<{ hostname: string; settingsUrl: string } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [serverDbMode, setServerDbMode] = useState<'postgres' | 'local-memory' | null>(null);
  const [puzzleToken, setPuzzleToken] = useState<string | null>(null);
  const [signUpUnlocked, setSignUpUnlocked] = useState(false);
  const [puzzleModalMode, setPuzzleModalMode] = useState<
    'unlock_signup' | 'submit_auth' | 'submit_host_code' | null
  >(null);

  // Venue Host Code & QR Pass Activation state
  const [venueHostCode, setVenueHostCode] = useState('');
  const [hostFullName, setHostFullName] = useState('');
  const [hostPhone, setHostPhone] = useState('');
  const [selectedVenueName, setSelectedVenueName] = useState('');
  const [qrPreview, setQrPreview] = useState<HostQrPreview | null>(null);
  const [qrPreviewLoading, setQrPreviewLoading] = useState(false);

  const resetPuzzleChallenge = (lockSignUp = true) => {
    setPuzzleToken(null);
    setPuzzleModalMode(null);
    if (lockSignUp) {
      setSignUpUnlocked(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const savedEmail = localStorage.getItem('crowdpilot_saved_email');
      if (savedEmail) {
        setEmail(savedEmail);
      }
      const nextRole = initialHostQrToken || authIntent ? 'host' : initialRole === 'host' ? 'host' : 'player';
      setRole(nextRole);
      setConnectGoogleDrive(false);
      setAuthTab(initialHostQrToken ? 'host_code' : initialMode);
      setTermsAccepted(false);
      setCaslMarketingOptIn(false);
      setError(null);
      setDomainErrorInfo(null);
      setPassword('');
      setQrPreview(null);
      setPuzzleToken(null);
      setSignUpUnlocked(false);
      setPuzzleModalMode(null);

      void loadRuntimeGoogleConfig();

      if (initialHostQrToken) {
        setQrPreviewLoading(true);
        fetch(`/api/auth/host-qr-preview?token=${encodeURIComponent(initialHostQrToken)}`)
          .then(async (res) => {
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'QR pass is invalid or expired.');
            setQrPreview(data as HostQrPreview);
            if (data.hostName) setHostFullName(data.hostName);
            if (Array.isArray(data.assignedVenues) && data.assignedVenues.length > 0) {
              setSelectedVenueName(data.assignedVenues[0]);
            }
          })
          .catch((err: unknown) => {
            setError(err instanceof Error ? err.message : 'Could not load Host QR pass.');
          })
          .finally(() => setQrPreviewLoading(false));
      }

      fetch('/api/health')
        .then((res) => (res.ok ? res.json() : null))
        .then((health) => {
          const mode = health?.database?.mode;
          if (mode === 'postgres' || mode === 'local-memory') {
            setServerDbMode(mode);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, initialRole, initialMode, initialHostQrToken, authIntent]);

  if (!isOpen) return null;

  const executeHostPassRequest = async (verifiedToken?: string) => {
    const cleanName = hostFullName.trim();
    const cleanPhone = hostPhone.trim();
    const cleanCode = venueHostCode.trim().toUpperCase();

    setLoading(true);
    try {
      const endpoint = initialHostQrToken ? '/api/auth/host-qr-activate' : '/api/auth/host-code-login';
      const payload = initialHostQrToken
        ? {
            qrToken: initialHostQrToken,
            fullName: cleanName,
            phone: cleanPhone,
            selectedVenue: selectedVenueName || undefined,
          }
        : {
            venueHostCode: cleanCode,
            fullName: cleanName,
            phone: cleanPhone,
            selectedVenue: selectedVenueName || undefined,
            puzzleVerificationToken: verifiedToken,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not verify Host Code or QR Pass.');
      }

      localStorage.setItem('pulsebeat_token', data.token);
      localStorage.setItem('crowdpilot_auth_provider', initialHostQrToken ? 'host_qr' : 'host_code');
      onAuthSuccess(data.user, data.token, 'host', data.selectedVenue || selectedVenueName || undefined);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Venue Host verification failed.');
      if (!initialHostQrToken) {
        setPuzzleToken(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleHostPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = hostFullName.trim();
    const cleanPhone = hostPhone.trim();
    const cleanCode = venueHostCode.trim().toUpperCase();

    if (cleanName.length < 2) {
      setError('Enter your full name to verify your venue host access.');
      return;
    }
    if (cleanPhone.replace(/\D+/g, '').length < 7) {
      setError('Enter your verification phone number (at least 7 digits).');
      return;
    }
    if (!initialHostQrToken && cleanCode.length < 6) {
      setError('Enter your unique Venue Host Code (e.g. CPH-XXXX-XXXX).');
      return;
    }
    if (!initialHostQrToken && !puzzleToken) {
      setPuzzleModalMode('submit_host_code');
      return;
    }

    await executeHostPassRequest(puzzleToken || undefined);
  };

  const executeAuthRequest = async (verifiedToken: string) => {
    const cleanEmail = email.trim();
    const cleanPass = password;

    setLoading(true);

    if (rememberMe && cleanEmail) {
      localStorage.setItem('crowdpilot_saved_email', cleanEmail);
    }

    const endpoint = isSignUp ? '/api/auth/register' : '/api/auth/login';
    const body = isSignUp
      ? {
          username: username.trim(),
          email: cleanEmail,
          password: cleanPass,
          role,
          termsAccepted: true,
          caslMarketingOptIn,
          puzzleVerificationToken: verifiedToken,
        }
      : {
          email: cleanEmail,
          password: cleanPass,
          targetRole: role,
          puzzleVerificationToken: verifiedToken,
        };

    try {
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
        throw new Error(data.error || 'Authentication failed');
      }

      localStorage.setItem('pulsebeat_token', data.token);
      onAuthSuccess(data.user, data.token, role === 'host' ? 'host' : 'guest');
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred. Please check your details and try again.');
      }
      setPuzzleToken(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    const cleanPass = password;

    if (isSignUp && !username.trim()) {
      setError('Please enter a display name or stage alias.');
      return;
    }
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (isSignUp && cleanPass.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (isSignUp && !termsAccepted) {
      setError('Please agree to the Terms of Service and Canadian Privacy Policy (PIPEDA / Law 25) to sign up.');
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
      return;
    }
    if (activePurpose === 'submit_host_code') {
      void executeHostPassRequest(verifiedToken);
    }
  };

  const handleGoogleContinue = async () => {
    setError(null);
    setDomainErrorInfo(null);
    setGoogleLoading(true);
    try {
      const googleRes = await signInWithGoogleAccount({ connectDrive: connectGoogleDrive });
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
      localStorage.setItem('crowdpilot_auth_provider', 'google');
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
        localStorage.setItem('crowdpilot_saved_email', data.user.email);
      }
      onAuthSuccess(data.user, data.token, role === 'host' ? 'host' : 'guest');
      onClose();
    } catch (err: unknown) {
      if (err instanceof GoogleDriveDomainError) {
        setDomainErrorInfo({ hostname: err.hostname, settingsUrl: err.settingsUrl });
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Could not complete Google sign-in. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const isHost = role === 'host';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="relative w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-6 md:p-8 shadow-2xl text-white my-8">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white p-2 rounded-lg hover:bg-neutral-800 transition cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <img
            src={crowdPilotProLogo}
            alt="ShowDrive"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl border border-cyan-500/30 object-cover shrink-0 bg-black"
          />
          <div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              {authIntent === 'free_trial'
                ? 'Start Your 2-Week Free Trial'
                : authIntent === 'checkout'
                  ? 'Host Account for Billing'
                  : isSignUp
                    ? isHost
                      ? 'Create Host Account'
                      : 'Create Player Account'
                    : isHost
                      ? 'Host Console Login'
                      : 'Player & Singer Login'}
            </h2>
            <p className="text-xs text-neutral-400">
              {authIntent === 'free_trial'
                ? 'Sign up or sign in as a Host to attach your 14-day free trial to your account'
                : authIntent === 'checkout'
                  ? 'Sign up or sign in as a Host so your Stripe plan links directly to your account'
                  : isHost
                    ? 'Manage live karaoke decks, DJ queues, and stage displays'
                    : 'Request songs, play crowd trivia, and save singer history'}
            </p>
          </div>
        </div>

        {/* Pending Free Trial / Checkout Banner */}
        {authIntent === 'free_trial' && (
          <div className="mb-4 p-3 rounded-xl bg-gradient-to-r from-fuchsia-950/70 via-purple-950/60 to-amber-950/50 border border-fuchsia-500/40 flex items-start gap-2.5 text-xs">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-white">
                14-Day Free Trial · Attached to Your Host Account
              </p>
              <p className="text-[11px] text-neutral-300 leading-snug">
                Create your free Host account (or sign in) below. Your 2-week full-feature trial activates automatically as soon as you finish — no credit card required.
              </p>
            </div>
          </div>
        )}

        {authIntent === 'checkout' && (
          <div className="mb-4 p-3 rounded-xl bg-fuchsia-950/40 border border-fuchsia-500/35 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-white">Sign Up or Sign In to Continue to Host Plans</p>
              <p className="text-[11px] text-neutral-300 leading-snug">
                Your Host pass or monthly Stripe subscription stays attached to your signed-in account across all devices.
              </p>
            </div>
          </div>
        )}

        {/* Account Type Selector */}
        {!authIntent && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-950 border border-neutral-800 rounded-xl mb-4">
          <button
            type="button"
            onClick={() => {
              setRole('host');
              setError(null);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              isHost
                ? 'bg-neutral-800 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Disc className="w-3.5 h-3.5 text-fuchsia-400" />
            DJ / Host
          </button>
          <button
            type="button"
            onClick={() => {
              setRole('player');
              setConnectGoogleDrive(false);
              setError(null);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              !isHost
                ? 'bg-neutral-800 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <Mic className="w-3.5 h-3.5 text-cyan-400" />
            Player / Singer
          </button>
        </div>
        )}

        {/* Login / Sign Up / Host Code Mode Tabs */}
        <div className="flex border-b border-neutral-800 mb-4">
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              setError(null);
              resetPuzzleChallenge();
            }}
            className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
              authTab === 'login'
                ? isHost
                  ? 'border-fuchsia-500 text-white'
                  : 'border-cyan-400 text-white'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('signup');
              setError(null);
              resetPuzzleChallenge();
            }}
            className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap ${
              authTab === 'signup'
                ? isHost
                  ? 'border-fuchsia-500 text-white'
                  : 'border-cyan-400 text-white'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Sign Up Free
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                setAuthTab('host_code');
                setError(null);
                resetPuzzleChallenge();
              }}
              className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition cursor-pointer whitespace-nowrap flex items-center justify-center gap-1 ${
                authTab === 'host_code'
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <KeyRound className="w-3 h-3" />
              <span>Host Code / QR</span>
            </button>
          )}
        </div>

        {/* HOST CODE / QR PASS VERIFICATION FLOW (NO EMAIL REQUIRED) */}
        {authTab === 'host_code' && isHost ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-white">
                {initialHostQrToken ? (
                  <>
                    <QrCode className="w-4 h-4 text-cyan-400" />
                    <span>
                      {qrPreviewLoading
                        ? 'Verifying Host QR Pass...'
                        : qrPreview
                        ? `QR Pass Verified for ${qrPreview.hostName}`
                        : 'Host QR Activation Pass'}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-cyan-400" />
                    <span>Venue Host Code Check-In (No Email Needed)</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                {initialHostQrToken
                  ? qrPreview?.phoneLast4
                    ? `Verify your full name and phone number ending in ${qrPreview.phoneLast4} to unlock your assigned venue host console.`
                    : 'Enter your full name and phone number to activate your assigned venue pass. Master libraries stay protected.'
                  : 'Enter the unique Venue Host Code issued by your Admin along with your full name and verification phone number.'}
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleHostPassSubmit} className="space-y-3.5">
              {!initialHostQrToken && (
                <div>
                  <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                    Unique Venue Host Code
                  </label>
                  <input
                    type="text"
                    required
                    value={venueHostCode}
                    onChange={(e) => setVenueHostCode(e.target.value.toUpperCase())}
                    placeholder="CPH-XXXX-XXXX"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm font-mono tracking-wider text-cyan-300 placeholder-neutral-600 focus:outline-none focus:border-cyan-500 transition uppercase"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={hostFullName}
                  onChange={(e) => setHostFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                  Verification Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={hostPhone}
                  onChange={(e) => setHostPhone(e.target.value)}
                  placeholder="(555) 234-5678"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-500 transition"
                />
              </div>

              {(() => {
                const venueChoices =
                  qrPreview && qrPreview.assignedVenues.length > 0
                    ? qrPreview.assignedVenues
                    : venuesList.map((v) => v.name);
                if (venueChoices.length === 0) return null;
                return (
                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Check In to Venue
                    </label>
                    <select
                      value={selectedVenueName}
                      onChange={(e) => setSelectedVenueName(e.target.value)}
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 transition cursor-pointer"
                    >
                      {!qrPreview?.assignedVenues.length && (
                        <option value="">Default Assigned Venue</option>
                      )}
                      {venueChoices.map((vName) => (
                        <option key={vName} value={vName}>
                          {vName}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              <button
                type="submit"
                disabled={loading || qrPreviewLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? 'Verifying Host Pass...'
                  : initialHostQrToken
                  ? 'Verify & Activate Show Host Console'
                  : 'Sign In with Venue Host Code'}
              </button>
            </form>
          </div>
        ) : (
        <>
        {/* Unified Google Sign-In / Sign-Up + Optional Google Drive Link */}
        <div className="space-y-2.5 mb-4">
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
                : authIntent === 'free_trial'
                  ? 'Continue with Google & Start 2-Week Trial'
                  : isSignUp
                    ? 'Sign up with Google (Cloud-Saved)'
                    : 'Sign in with Google (Cloud-Saved)'}
            </span>
          </button>

          <label className="flex items-start gap-2 p-2.5 rounded-xl bg-neutral-950/80 border border-neutral-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={connectGoogleDrive}
              onChange={(e) => setConnectGoogleDrive(e.target.checked)}
              className="mt-0.5 rounded border-neutral-700 bg-neutral-900 text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer shrink-0"
            />
            <span className="text-[11px] leading-snug text-neutral-300 flex items-start gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
              <span>
                Also connect <strong className="text-white">Google Drive (read-only)</strong> now so you can scan karaoke &amp; music folders without signing in again.
              </span>
            </span>
          </label>
        </div>

        <div className="relative flex items-center my-4">
          <div className="flex-grow border-t border-neutral-800" />
          <span className="px-3 text-[11px] text-neutral-500 uppercase tracking-wider">or with email</span>
          <div className="flex-grow border-t border-neutral-800" />
        </div>

        {serverDbMode === 'local-memory' && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200/90 text-[11px] leading-snug">
            <strong className="text-amber-200">Local Disk Mode:</strong> Accounts are saved locally on this server. Configure PostgreSQL (<span className="font-mono">DATABASE_URL</span>) on Canner to persist accounts and libraries across container redeploys.
          </div>
        )}
        {serverDbMode === 'postgres' && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200/90 text-[11px] leading-snug">
            <strong className="text-emerald-200">PostgreSQL Connected:</strong> Accounts, venues, and libraries persist automatically via <span className="font-mono">DATABASE_URL</span>.
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs space-y-2">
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

        {/* Email / Password Form (Regular Sign Up opens a separate puzzle window first to unlock the sign-up screen) */}
        {isSignUp && !signUpUnlocked ? (
          <div className="p-4 rounded-xl bg-neutral-950/90 border border-neutral-800 space-y-3 text-center">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">
                {isHost ? 'Sign Up with Email & Password' : 'Create a Free Player Account with Email'}
              </p>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Click below to open the verification puzzle in a separate window and unlock the regular sign-up screen.
              </p>
            </div>
            <button
              type="button"
              disabled={loading || googleLoading}
              onClick={() => {
                setError(null);
                setPuzzleModalMode('unlock_signup');
              }}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 ${
                isHost
                  ? 'bg-fuchsia-600 hover:bg-fuchsia-500'
                  : 'bg-cyan-600 hover:bg-cyan-500'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {authIntent === 'free_trial' && isHost
                  ? 'Sign Up with Email & Unlock 2-Week Trial'
                  : 'Sign Up with Email (Open Verification Puzzle)'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && signUpUnlocked && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Puzzle verified — Sign-up screen unlocked</span>
              </div>
            )}

            {isSignUp && (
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
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500 transition"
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
                placeholder="you@example.com"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500 transition"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-neutral-300">Password</label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-neutral-400 hover:text-neutral-200 text-xs flex items-center gap-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isSignUp ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? 'Minimum 6 characters' : 'Enter your password'}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-fuchsia-500 transition"
              />
            </div>

            <div className="space-y-2.5 text-xs text-neutral-400">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 focus:ring-0 focus:ring-offset-0 cursor-pointer"
                />
                <span>Remember email</span>
              </label>

              {isSignUp && (
                <>
                  <label className="flex items-start gap-2 cursor-pointer select-none text-[11px] leading-snug text-neutral-300">
                    <input
                      type="checkbox"
                      required
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 focus:ring-0 focus:ring-offset-0 cursor-pointer shrink-0"
                    />
                    <span>
                      I agree to the ShowDrive Terms of Service and Canadian Privacy Policy (PIPEDA &amp; Quebec Law 25).
                    </span>
                  </label>

                  <label className="flex items-start gap-2 cursor-pointer select-none text-[11px] leading-snug text-neutral-400">
                    <input
                      type="checkbox"
                      checked={caslMarketingOptIn}
                      onChange={(e) => setCaslMarketingOptIn(e.target.checked)}
                      className="mt-0.5 rounded border-neutral-700 bg-neutral-950 text-fuchsia-500 focus:ring-0 focus:ring-offset-0 cursor-pointer shrink-0"
                    />
                    <span>
                      Optional (CASL): Email me ShowDrive feature updates &amp; seasonal offers from Great Canadian Hub (unsubscribe anytime).
                    </span>
                  </label>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white transition cursor-pointer disabled:opacity-50 ${
                isHost
                  ? 'bg-fuchsia-600 hover:bg-fuchsia-500'
                  : 'bg-cyan-600 hover:bg-cyan-500'
              }`}
            >
              {loading
                ? 'Please wait...'
                : authIntent === 'free_trial' && isHost
                  ? isSignUp
                    ? 'Create Host Account & Start 2-Week Free Trial'
                    : 'Sign In & Start 2-Week Free Trial'
                  : authIntent === 'checkout' && isHost
                    ? isSignUp
                      ? 'Create Host Account & Continue to Plans'
                      : 'Sign In & Continue to Plans'
                    : isSignUp
                      ? isHost
                        ? 'Create Host Account'
                        : 'Create Free Player Account'
                      : isHost
                        ? 'Log In to Host Console'
                        : 'Log In to Player App'}
            </button>
          </form>
        )}
        </>
        )}

      </div>

      {/* Separate Verification Puzzle Window */}
      <PuzzleGateModal
        isOpen={puzzleModalMode !== null}
        onClose={() => setPuzzleModalMode(null)}
        onUnlocked={handlePuzzleUnlocked}
        accent={authTab === 'host_code' ? 'cyan' : isHost ? 'fuchsia' : 'cyan'}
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
    </div>
  );
};
