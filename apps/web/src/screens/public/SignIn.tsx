import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { signIn } from '../../lib/auth-client';
import { Button, Notice, TextField } from '../../components/ui';
import { AuthFrame, authErrorMessage } from './auth-shared';
import { safeNext, usePageTitle } from './parts';

export function SignIn() {
  usePageTitle('Sign in');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const next = safeNext(params.get('next'), '/app');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError(null);
    setPending(true);
    try {
      const { error: authError } = await signIn.email({ email: email.trim(), password });
      if (authError) {
        setError(authErrorMessage(authError, 'Could not sign in. Check your email and password.'));
        return;
      }
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate(next, { replace: true });
    } catch {
      setError('Could not reach the server. Check your internet connection.');
    } finally {
      setPending(false);
    }
  }

  const signUpHref = params.get('next') ? `/signup?next=${encodeURIComponent(next)}` : '/signup';

  return (
    <AuthFrame
      title="Sign in"
      lede="Sign in to run your community’s events and reports."
      footer={
        <p>
          No account yet? <Link to={signUpHref}>Create one for free</Link>
        </p>
      }
    >
      <form className="auth__form" onSubmit={onSubmit} noValidate>
        <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : null}</div>
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" size="lg" block className="button--pill" pending={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthFrame>
  );
}
