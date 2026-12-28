import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { Card } from '@/design-system/primitives/Card';
import { Spinner } from '@/design-system/primitives/Spinner';
import { login, register } from '@/features/auth/api';
import { ApiError } from '@/services/apiClient';
import { isSignedIn, useAuthStore } from '@/state/authStore';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputClass =
  'h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-muted';

/** Only same-site paths are allowed as a redirect target (blocks open redirects). */
function safeNext(value: string | null): string {
  const next = value ?? '';
  const ok =
    next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') &&
    next.length < 200 && !next.startsWith('/login');
  return ok ? next : '/ask';
}

function describe(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong.';
  if (error.status === 0) return 'Could not reach the server.';
  if (error.status === 401) return error.message;
  if (error.status === 409) return 'Could not create this account. Try signing in.';
  if (error.status === 422) return 'Check the email, and use a password of 10 to 128 characters.';
  if (error.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (error.status === 503) return 'Service unavailable. Try again shortly.';
  return 'Something went wrong.';
}

export default function LoginPage() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  const setToken = useAuthStore((s) => s.setToken);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));

  if (signedIn) return <Navigate to={next} replace />;

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL.test(cleanEmail) || cleanEmail.length > 254) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'register' && (password.length < 10 || password.length > 128)) {
      setError('Use a password of 10 to 128 characters.');
      return;
    }
    if (password.length === 0 || password.length > 128) {
      setError('Enter your password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') await register(cleanEmail, password);
      const token = await login(cleanEmail, password);
      if (!setToken(token.access_token)) throw new ApiError(401, 'unauthorized', 'Could not sign in.', null);
      setPassword('');
      navigate(next, { replace: true });
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm space-y-4 py-6">
      <h1 className="text-2xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create an account'}</h1>
      <p className="text-sm text-muted">An account lets you chat with the sky assistant.</p>
      <Card>
        <form onSubmit={(e) => void submit(e)} className="space-y-3" noValidate>
          <label className="block space-y-1 text-xs text-muted">
            Email
            <input
              className={inputClass} type="email" autoComplete="email" maxLength={254}
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-xs text-muted">
            Password
            <input
              className={inputClass} type="password" maxLength={128}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p role="alert" className="text-sm text-warning">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Spinner label="Working" className="h-4 w-4 text-bg" />}
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </Button>
        </form>
      </Card>
      <button
        type="button"
        className="text-sm text-accent underline underline-offset-4"
        onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
      >
        {mode === 'login' ? 'No account? Create one' : 'Have an account? Sign in'}
      </button>
    </div>
  );
}