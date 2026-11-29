import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useMe } from '../lib/me';
import { applyMode, resolvedMode } from '../lib/theme';
import { Brand } from './Brand';
import { CloseIcon, MenuIcon, MoonIcon, SunIcon } from './icons';
import { buttonClass } from './ui';
import './SiteChrome.css';

const LINKS = [
  { to: '/#how-it-works', label: 'How it works', hash: true },
  { to: '/#report', label: 'Sample report', hash: true },
  { to: '/pricing', label: 'Pricing', hash: false },
] as const;

function useMode() {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    typeof window === 'undefined' ? 'light' : resolvedMode(),
  );
  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    applyMode(next);
    setMode(next);
  };
  return { mode, toggle };
}

/**
 * The public header: wordmark, three links, and the way in. One sticky bar
 * that never changes on scroll. Below 900px the links fold into a menu and
 * only the main action stays on the bar.
 */
export function SiteHeader() {
  const { data: me } = useMe();
  const location = useLocation();
  const { mode, toggle } = useMode();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const dashboard = me ? (me.community ? '/app' : '/start') : null;
  const themeLabel = mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  // Close on navigation.
  useEffect(() => {
    setOpen(false);
  }, [location.key]);

  // Close on Escape, outside click, or growing past the phone layout.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !buttonRef.current?.contains(t)) setOpen(false);
    };
    const desktop = window.matchMedia('(min-width: 900px)');
    const onWide = () => desktop.matches && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer);
    desktop.addEventListener('change', onWide);
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointer);
      desktop.removeEventListener('change', onWide);
    };
  }, [open]);

  return (
    <header className="pub-header" data-open={open || undefined}>
      <div className="wrap pub-header__inner">
        <Brand />

        <nav className="pub-nav" aria-label="Main">
          {LINKS.map((l) =>
            l.hash ? (
              <Link key={l.to} to={l.to} className="pub-nav__link">
                {l.label}
              </Link>
            ) : (
              <NavLink key={l.to} to={l.to} className="pub-nav__link">
                {l.label}
              </NavLink>
            ),
          )}
        </nav>

        <div className="pub-header__end">
          <button
            type="button"
            className="icon-button pub-header__theme"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={toggle}
          >
            {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          {dashboard ? (
            <Link
              to={dashboard}
              aria-label="Open dashboard"
              className={buttonClass('primary', 'md', 'button--pill pub-cta')}
            >
              <span className="pub-cta__long">Open dashboard</span>
              <span className="pub-cta__short" aria-hidden="true">
                Dashboard
              </span>
            </Link>
          ) : (
            <>
              <NavLink to="/signin" className="pub-nav__link pub-header__signin">
                Sign in
              </NavLink>
              <Link to="/signup" className={buttonClass('primary', 'md', 'button--pill pub-cta')}>
                Start free
              </Link>
            </>
          )}
          <button
            ref={buttonRef}
            type="button"
            className="icon-button pub-header__menu"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      <div ref={panelRef} id={menuId} className="pub-menu" hidden={!open}>
        <nav className="wrap pub-menu__inner" aria-label="Menu">
          <ul className="pub-menu__list">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="pub-menu__link" onClick={() => setOpen(false)}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <button type="button" className="pub-menu__link" onClick={toggle}>
                {mode === 'dark' ? <SunIcon /> : <MoonIcon />}
                {mode === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
            </li>
          </ul>
          <div className="pub-menu__actions">
            {dashboard ? (
              <Link
                to={dashboard}
                className={buttonClass('primary', 'lg', 'button--pill button--block')}
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/signup"
                  className={buttonClass('primary', 'lg', 'button--pill button--block')}
                >
                  Start free
                </Link>
                <Link
                  to="/signin"
                  className={buttonClass('secondary', 'lg', 'button--pill button--block')}
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
