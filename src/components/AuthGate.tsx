import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  LockKey as Lock,
  Database,
  Warning as AlertTriangle,
  SpinnerGap as Loader2,
} from '@phosphor-icons/react';
import { BrandLogo } from './BrandLogo';
import { getRedirectSignInResult, signInWithGoogle } from '../firebase';

export function AuthGate({ offline }: { offline?: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRedirectSignInResult().catch((err) => {
      const msg = err instanceof Error ? err.message : 'Unable to complete redirect sign-in.';
      if (msg.includes('unauthorized-domain')) {
        setError('This domain is not yet authorized in Firebase Auth.');
      } else {
        setError(msg);
      }
    });
  }, []);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (code === 'auth/cancelled-popup-request') {
        return;
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setError('Your browser blocked the Google sign-in popup. Please allow popups for this site and click Continue with Google again.');
      } else if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setError('This preview domain is not yet authorized in Firebase Auth.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-background text-light-on-background flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full bg-light-surface border border-light-outline-variant rounded-2xl shadow-sm p-8 sm:p-10 flex flex-col gap-6">
        <div className="flex flex-col items-center text-center gap-2">
          <BrandLogo variant="full" size={116} />
          <p className="text-xs font-medium uppercase tracking-wider text-light-on-surface-variant">
            Operations Suite · Cloud Backend
          </p>
        </div>

        <div className="border-t border-b border-light-outline-variant py-5 flex flex-col gap-3">
          <p className="text-sm text-light-on-surface leading-relaxed">
            Sign in with your Google account to access live multi-branch inventory, FEFO dispensing, prescription verification, and online order fulfillment.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-light-on-surface-variant">
              <Database className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span>Firestore Live Sync</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-light-on-surface-variant">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span>RBAC Enforcement</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-light-on-surface-variant">
              <Lock className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span>Audit Logged</span>
            </div>
          </div>
        </div>

        {offline ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-warning-container text-on-warning-container text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Unable to reach Firestore right now. Check your network connection or Firebase configuration.</span>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-error-container text-error text-xs">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full min-h-[48px] px-5 rounded-xl bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Continue with Google</span>
          )}
        </button>

        <p className="text-xs text-light-on-surface-variant text-center">
          Staff roles (Pharmacist, Storekeeper, Cashier, Courier, Accountant) are assigned by the Chief Pharmacist inside Administration. New accounts default to Customer storefront access.
        </p>
      </div>
    </div>
  );
}
