import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { loadRuntimeGoogleConfig, signInWithGoogleAccount } from '../utils/storage/googleDriveScanner';
import showDriveLogo from '../assets/images/showdrive_logo_1795571433292.jpg';

export interface DesktopAuthParams {
  port: number;
  state: string;
  connectDrive: boolean;
}

export function readDesktopAuthParamsFromUrl(): DesktopAuthParams | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawPort = params.get('desktopAuthPort');
  const state = (params.get('desktopAuthState') || '').trim();
  if (!rawPort || !state) return null;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  const connectDrive = params.get('desktopAuthConnectDrive') === '1';
  return { port, state, connectDrive };
}

export const DesktopGoogleAuthBridge: React.FC<{ params: DesktopAuthParams }> = ({ params }) => {
  const [status, setStatus] = useState<'ready' | 'signing_in' | 'success' | 'error'>('ready');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    void loadRuntimeGoogleConfig();
  }, []);

  const handleContinueWithGoogle = async () => {
    setStatus('signing_in');
    setErrorMsg(null);
    try {
      const result = await signInWithGoogleAccount({
        connectDrive: params.connectDrive,
        forceBrowserPopup: true,
      });

      const callbackRes = await fetch(`http://127.0.0.1:${params.port}/desktop-auth-callback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: params.state,
          accessToken: result.accessToken,
          user: result.user,
          driveConnected: result.driveConnected,
        }),
      });

      if (!callbackRes.ok) {
        throw new Error(
          'Could not send sign-in back to the ShowDrive Desktop app. Make sure ShowDrive is still open and try again.'
        );
      }

      setSignedInEmail(result.user.email || result.user.displayName || null);
      setStatus('success');

      // Clean URL query params so refreshing doesn't replay an expired handoff
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch {
        // ignore
      }

      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // browsers only allow closing script-opened tabs
        }
      }, 1600);
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(err?.message || 'Google Sign-In could not be completed.');
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6 font-sans">
      <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900/90 p-7 shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <img
            src={showDriveLogo}
            alt="ShowDrive"
            className="w-11 h-11 rounded-xl border border-neutral-700 object-cover"
          />
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">ShowDrive Desktop Sign-In</h1>
            <p className="text-xs text-neutral-400">Secure Google browser verification</p>
          </div>
        </div>

        {status === 'success' ? (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/35 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>Signed in to ShowDrive Desktop!</span>
            </div>
            <p className="text-xs text-emerald-200/85 leading-relaxed">
              {signedInEmail ? `Verified as ${signedInEmail}. ` : ''}
              You can close this browser tab and return to the ShowDrive desktop app.
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Google requires desktop apps to sign in using your standard web browser. Click below to finish signing into{' '}
              <span className="font-semibold text-white">ShowDrive Desktop</span>
              {params.connectDrive ? ' (with read-only Google Drive library access)' : ''}.
            </p>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleContinueWithGoogle}
              disabled={status === 'signing_in'}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-100 disabled:opacity-60 text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              {status === 'signing_in' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Completing Google Sign-In…</span>
                </>
              ) : (
                <span>Continue with Google</span>
              )}
            </button>

            <div className="flex items-center gap-2 text-[11px] text-neutral-500">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>One-time encrypted handoff back to ShowDrive on this computer only.</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
