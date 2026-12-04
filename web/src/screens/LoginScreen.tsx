import { Wallet } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Banner } from '../components/ui';
import { logIn, signUp, User } from '../session';

type Mode = 'login' | 'signup';

export function LoginScreen({ onLoggedIn }: { onLoggedIn: (user: User) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId.trim() || !password) {
      setError('Enter your user ID and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await (mode === 'login' ? logIn : signUp)(userId.trim(), password);
      onLoggedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="login-brand">
          <span className="nav-brand-mark">
            <Wallet size={18} />
          </span>
          Expense Tracker
        </div>

        <div className="segmented" role="group" aria-label="Log in or sign up">
          <button type="button" aria-pressed={mode === 'login'} onClick={() => switchMode('login')}>
            Log in
          </button>
          <button type="button" aria-pressed={mode === 'signup'} onClick={() => switchMode('signup')}>
            Sign up
          </button>
        </div>

        <label className="field">
          <span className="field-label">User ID</span>
          <input
            className="input"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
          />
        </label>

        <label className="field">
          <span className="field-label">Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>

        {mode === 'signup' && (
          <p className="login-hint">User ID: 3–30 letters, digits, “.”, “_” or “-”. Password: at least 4 characters.</p>
        )}

        {error && <Banner kind="error" text={error} />}

        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
      </form>
    </main>
  );
}
