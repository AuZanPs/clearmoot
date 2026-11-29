import { Link } from 'react-router';

/** The lamp: a warm disc over a horizon line. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--fg)" />
      <circle cx="16" cy="14" r="5.5" fill="var(--lamp-ink)" />
      <path d="M9 23.5h14" stroke="var(--bg)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** The mark and the wordmark, linking home. */
export function Brand({ to = '/', label = 'Clearmoot home' }: { to?: string; label?: string }) {
  return (
    <Link to={to} className="brand" aria-label={label}>
      <BrandMark />
      <span className="wordmark" aria-hidden="true">
        Clearmoot
      </span>
    </Link>
  );
}
