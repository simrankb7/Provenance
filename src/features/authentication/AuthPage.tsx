/** Authentication forms, account actions, and demo entry. */

import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { publicAsset } from '../../services/publicAsset';
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  Sparkles
} from 'lucide-react';

import {
  emailSignIn,
  googleSignIn,
  registerWithEmail,
  resetPassword
} from '../../services/firebase';

import './AuthPage.css';
import { MuseumPortalPreview } from '../dashboard/MuseumPortalPreview';

export type AuthMode = 'signin' | 'signup' | 'reset';

type AuthPageProps = {
  onAuthenticated: (user: User) => void;
  onAuthStarting: () => void;
  onAuthFailed: () => void;
  onDemo: () => void;
  onBack: () => void;
  initialMode?: AuthMode;
};

function getAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null
      ? (error as { code?: string }).code
      : undefined;

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account already uses this email address. Please sign in.';

    case 'auth/invalid-email':
      return 'Please enter a valid email address.';

    case 'auth/weak-password':
      return 'Please choose a stronger password.';

    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'The email or password is incorrect. Please try again.';

    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';

    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled.';

    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups.';

    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication.';

    case 'auth/network-request-failed':
      return 'Unable to connect. Please check your internet connection.';

    default:
      return error instanceof Error
        ? error.message
        : 'Something went wrong. Please try again.';
  }
}

export function AuthPage({
  onAuthenticated,
  onAuthStarting,
  onAuthFailed,
  onBack,
  initialMode = 'signin'
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const showEntrance = async () => {
    onAuthStarting();

    await new Promise<void>(resolve => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    });
  };

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (busy) return;

    setError('');
    setNotice('');

    if (mode === 'signup' && !username.trim()) {
      setError('Please enter a username.');
      return;
    }

    if (mode === 'signup' && username.trim().length < 3) {
      setError('Choose a username with at least 3 characters.');
      return;
    }

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode !== 'reset' && !password) {
      setError('Please enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Your password must contain at least 8 characters.');
        return;
      }

      if (!confirmPassword) {
        setError('Please confirm your password.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Your passwords do not match.');
        return;
      }
    }

    setBusy(true);

    if (mode !== 'reset') {
      await showEntrance();
    }

    try {
      if (mode === 'signup') {
        const user = await registerWithEmail(
          username,
          email,
          password
        );

        onAuthenticated(user);
      } else if (mode === 'signin') {
        const user = await emailSignIn(email, password);

        onAuthenticated(user);
      } else {
        await resetPassword(email);

        setNotice(
          'If this address has an account, a password reset email will be sent.'
        );
      }
    } catch (err) {
      if (mode !== 'reset') {
        onAuthFailed();
      }
      setError(getAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;

    setError('');
    setNotice('');
    setBusy(true);

    await showEntrance();

    try {
      const user = await googleSignIn();

      onAuthenticated(user);
    } catch (err) {
      onAuthFailed();
      setError(getAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="museum-auth-page">
      <div className="museum-auth-shell">

        <section className="museum-auth-story">
          <div className="museum-auth-live-backdrop"><MuseumPortalPreview /></div>
          <div className="museum-auth-story-content">
            <span className="museum-auth-overline">
              <Sparkles size={15} aria-hidden="true" />
              A WORLD OF IMAGINED WONDERS
            </span>

            <h1>
              Every world
              <br />
              begins with
              <br />
              <em>a story.</em>
            </h1>

            <p>
              Create your own collection of impossible
              artifacts, forgotten civilizations, and
              worlds waiting to be discovered.
            </p>

            <div className="museum-auth-story-footer">
              PROVENANCE · MUSEUM OF THINGS THAT NEVER EXISTED
            </div>
          </div>
        </section>

        <section
          className="museum-auth-panel"
          aria-labelledby="museum-auth-title"
        >
          <button
            type="button"
            className="museum-auth-back"
            onClick={onBack}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to the museum
          </button>

          <div className="museum-auth-panel-inner">
            <div className="museum-auth-brand-lockup">
              <div className="museum-auth-emblem museum-auth-brand-emblem">
                <img src={publicAsset('/images/logo.png')} alt="Provenance emblem" />
              </div>
              <div className="museum-auth-wordmark">
                <strong>PROVENANCE</strong>
                <span>MUSEUM OF THINGS THAT NEVER EXISTED</span>
              </div>
            </div>

            <div className="museum-auth-mini-gallery" aria-hidden="true">
              <span>PAINTINGS</span>
              <span>ARTIFACTS</span>
              <span>WORLDS</span>
            </div>

            <span className="museum-auth-kicker">
              YOUR PERSONAL COLLECTION
            </span>

            <h2 id="museum-auth-title">
              {mode === 'signup'
                ? 'Begin your collection.'
                : mode === 'signin'
                  ? 'Welcome back.'
                  : 'Find your way back.'}
            </h2>

            <p className="museum-auth-intro">
              {mode === 'signup'
                ? 'Create an account to preserve your imagined worlds.'
                : mode === 'signin'
                  ? 'Sign in to continue exploring your museum.'
                  : 'Enter your email address to reset your password.'}
            </p>

            <form
              className="museum-auth-form"
              onSubmit={handleSubmit}
              noValidate
            >
              {mode === 'signup' && (
                <label className="museum-auth-field">
                  <span>Username</span>
                  <input
                    type="text"
                    value={username}
                    onChange={event =>
                      setUsername(event.target.value)
                    }
                    autoComplete="username"
                    minLength={3}
                    maxLength={30}
                    placeholder="CelestialCurator"
                    required
                    disabled={busy}
                  />
                </label>
              )}

              <label className="museum-auth-field">
                <span>Email address</span>
                <input
                  type="email"
                  value={email}
                  onChange={event =>
                    setEmail(event.target.value)
                  }
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  disabled={busy}
                />
              </label>

              {mode !== 'reset' && (
                <label className="museum-auth-field">
                  <span>Password</span>

                  <div className="museum-auth-password">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={event =>
                        setPassword(event.target.value)
                      }
                      autoComplete={
                        mode === 'signup'
                          ? 'new-password'
                          : 'current-password'
                      }
                      minLength={mode === 'signup' ? 8 : undefined}
                      placeholder={
                        mode === 'signup'
                          ? 'Create a password'
                          : 'Enter your password'
                      }
                      required
                      disabled={busy}
                    />

                    <button
                      type="button"
                      className="museum-auth-visibility"
                      onClick={() =>
                        setShowPassword(value => !value)
                      }
                      aria-label={
                        showPassword
                          ? 'Hide password'
                          : 'Show password'
                      }
                    >
                      {showPassword
                        ? <EyeOff size={18} />
                        : <Eye size={18} />}
                    </button>
                  </div>
                </label>
              )}

              {mode === 'signup' && (
                <label className="museum-auth-field">
                  <span>Confirm password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={event =>
                      setConfirmPassword(event.target.value)
                    }
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    required
                    disabled={busy}
                  />
                </label>
              )}

              {mode === 'signin' && (
                <button
                  type="button"
                  className="museum-auth-forgot"
                  onClick={() => changeMode('reset')}
                >
                  Forgot password?
                </button>
              )}

              {error && (
                <div className="museum-auth-error" role="alert">
                  <CircleAlert size={17} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="museum-auth-notice" role="status">
                  {notice}
                </div>
              )}

              <button
                type="submit"
                className="museum-auth-submit"
                disabled={busy}
              >
                {busy
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create my account'
                    : mode === 'signin'
                      ? 'Sign in'
                      : 'Send reset email'}

                {!busy && (
                  <ArrowRight
                    size={17}
                    aria-hidden="true"
                  />
                )}
              </button>
            </form>

            {mode !== 'reset' && (
              <>
                <div className="museum-auth-divider">
                  <span>or</span>
                </div>

                <button
                  type="button"
                  className="museum-auth-google"
                  onClick={handleGoogle}
                  disabled={busy}
                >
                  <span
                    className="museum-auth-google-symbol"
                    aria-hidden="true"
                  >
                    G
                  </span>
                  Continue with Google
                </button>
              </>
            )}

            <div className="museum-auth-switch">
              {mode === 'signup' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => changeMode('signin')}
                  >
                    Sign in
                  </button>
                </>
              ) : mode === 'signin' ? (
                <>
                  New to the museum?{' '}
                  <button
                    type="button"
                    onClick={() => changeMode('signup')}
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => changeMode('signin')}
                >
                  Return to sign in
                </button>
              )}
            </div>


          </div>
        </section>

      </div>
    </main>
  );
}
