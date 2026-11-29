import { Link } from 'react-router';
import { BrandMark } from './Brand';
import './SiteChrome.css';

const LINKS = [
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#report', label: 'Sample report' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/signin', label: 'Sign in' },
  { to: '/signup', label: 'Create an account' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
] as const;

/** The quiet public footer: one strip of links, then a credit row. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="pub-footer">
      <div className="wrap">
        <div className="pub-footer__row">
          <div className="pub-footer__brand">
            <BrandMark className="brand-mark" />
            <p className="pub-footer__note">
              Sign-ups, payments, check-in, and a public money report for community events.
            </p>
          </div>
          <nav aria-label="Footer" className="pub-footer__nav">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="pub-footer__link">
                {l.label}
              </Link>
            ))}
            <a href="mailto:hello@clearmoot.com" className="pub-footer__link">
              Contact
            </a>
          </nav>
        </div>
        <div className="pub-footer__bottom">
          <p>&copy; {year} Clearmoot</p>
          <p>Participants pay organizers directly. Clearmoot takes nothing per ticket.</p>
        </div>
      </div>
    </footer>
  );
}
