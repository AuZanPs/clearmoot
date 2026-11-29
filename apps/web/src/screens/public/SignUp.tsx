import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { signUp } from '../../lib/auth-client';
import { Button, Notice, TextField } from '../../components/ui';
import { AuthFrame, authErrorMessage } from './auth-shared';
import { safeNext, usePageTitle } from './parts';

const MIN_PASSWORD = 8;

export function SignUp() {
  usePageTitle('Create an account');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const next = params.get('next');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const passwordShort = password.length > 0 && password.length < MIN_PASSWORD;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTouched(true);
    if (pending) return;
    if (name.trim().length < 2) return setError('Enter your name first.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Check the email address.');
    if (password.length < MIN_PASSWORD)
      return setError(`Use at least ${MIN_PASSWORD} characters for the password.`);
    setError(null);
    setPending(true);
    try {
      const { error: authError } = await signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(authErrorMessage(authError, 'Could not create the account. Try again.'));
        return;
      }
      await qc.invalidateQueries({ queryKey: ['me'] });
      navigate('/start', { replace: true });
    } catch {
      setError('Could not reach the server. Check your internet connection.');
    } finally {
      setPending(false);
    }
  }

  const signInHref = next
    ? `/signin?next=${encodeURIComponent(safeNext(next, '/app'))}`
    : '/signin';

  return (
    <AuthFrame
      title="Create an organizer account"
      lede="Free for 1 event and 30 participants. Next, you give your community a name."
      footer={
        <>
          <p>
            Already have an account? <Link to={signInHref}>Sign in</Link>
          </p>
          <p className="faint">
            By creating an account, you agree to the Clearmoot <Link to="/terms">Terms</Link> and{' '}
            <Link to="/privacy">Privacy Policy</Link>.
          </p>
        </>
      }
    >
      <form className="auth__form" onSubmit={onSubmit} noValidate>
        <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : null}</div>
        <TextField
          label="Your name"
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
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
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          hint={`At least ${MIN_PASSWORD} characters.`}
          error={
            touched && passwordShort
              ? `Use at least ${MIN_PASSWORD} characters for the password.`
              : undefined
          }
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => password && setTouched(true)}
        />
        <Button type="submit" size="lg" block className="button--pill" pending={pending}>
          {pending ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>
    </AuthFrame>
  );
}
