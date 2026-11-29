import type { ReactNode } from 'react';
import './auth.css';

type AuthError = { code?: string; message?: string; status?: number } | null | undefined;

/** The auth server's error codes, said plainly. */
export function authErrorMessage(error: AuthError, fallback: string): string {
  if (!error) return fallback;
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_PASSWORD':
    case 'USER_NOT_FOUND':
    case 'CREDENTIAL_ACCOUNT_NOT_FOUND':
      return 'The email or password is not right.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'This email already has an account. Sign in instead.';
    case 'PASSWORD_TOO_SHORT':
      return 'Use at least 8 characters for the password.';
    case 'PASSWORD_TOO_LONG':
      return 'That password is too long.';
    case 'INVALID_EMAIL':
      return 'Check the email address.';
    case 'EMAIL_NOT_VERIFIED':
      return 'Verify your email first. Check your inbox.';
    default:
      break;
  }
  if (error.status === 429) return 'Too many attempts. Wait a moment, then try again.';
  if (error.status && error.status >= 500)
    return 'The server is having trouble. Try again shortly.';
  return fallback;
}

export function AuthFrame({
  title,
  lede,
  children,
  footer,
}: {
  title: string;
  lede: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="wrap auth">
      <div className="auth__inner">
        <h1 className="auth__title">{title}</h1>
        <p className="auth__lede">{lede}</p>
        {children}
        <div className="auth__footer small muted">{footer}</div>
      </div>
    </div>
  );
}
