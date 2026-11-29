import { type MouseEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { PLANS } from '@clearmoot/shared';
import { signOut } from '../lib/auth-client';
import { useMe } from '../lib/me';
import { Brand } from './Brand';
import {
  AddIcon,
  ExternalIcon,
  HomeIcon,
  LogoutIcon,
  SettingsIcon,
  WalletIcon,
} from './icons';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { ThemeToggle } from './ThemeToggle';
import { Badge } from './ui';
import { describeError } from '../screens/app/event/shared';
import { initials, Menu, RetryState, Skeleton, ToastProvider } from '../screens/app/kit';

/** Marketing and participant pages: public header, page, footer. */
export function PublicLayout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Outlet />
      </main>
      <SiteFooter />
    </>
  );
}

/** A bare page (receipts, tickets opened from WhatsApp): no marketing chrome. */
export function BareLayout() {
  return (
    <main id="main" style={{ minHeight: '100dvh' }}>
      <Outlet />
    </main>
  );
}

type Destination = {
  to: string;
  label: string;
  short: string;
  icon: typeof HomeIcon;
  current: boolean;
};

function destinations(pathname: string): Destination[] {
  const creating = pathname === '/app/events/new';
  return [
    {
      to: '/app',
      label: 'Events',
      short: 'Events',
      icon: HomeIcon,
      current: !creating && (pathname === '/app' || pathname.startsWith('/app/events/')),
    },
    { to: '/app/events/new', label: 'New event', short: 'New', icon: AddIcon, current: creating },
    {
      to: '/app/billing',
      label: 'Billing',
      short: 'Billing',
      icon: WalletIcon,
      current: pathname.startsWith('/app/billing'),
    },
    {
      to: '/app/settings',
      label: 'Settings',
      short: 'Settings',
      icon: SettingsIcon,
      current: pathname.startsWith('/app/settings'),
    },
  ];
}

/** The header while the session loads: same height, so nothing jumps. */
function ShellFrame({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="wrap site-header__inner">
          <Brand to="/app" />
          <div className="app-header__end">
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="app-main">
        <div className="wrap">{children}</div>
      </main>
    </div>
  );
}

/**
 * The organizer's workspace: one header above every page (links from
 * 900px), a four-item dock below that, and a toast region for feedback.
 * Signed out goes to /signin; signed in without a community goes to /start.
 */
export function AppLayout() {
  const { data: me, isPending, isError, error, refetch, isFetching } = useMe();
  const location = useLocation();
  const qc = useQueryClient();

  if (isPending)
    return (
      <ShellFrame>
        <div role="status" aria-label="Loading your workspace">
          <Skeleton width={180} height={28} />
          <Skeleton width={260} height={14} style={{ marginTop: 12 }} />
          <Skeleton height={120} radius={12} style={{ marginTop: 32 }} />
        </div>
      </ShellFrame>
    );
  if (isError && !me)
    return (
      <ShellFrame>
        <RetryState onRetry={() => refetch()} retrying={isFetching}>
          <h1 className="org-head__title">Could not open your workspace</h1>
          <p className="muted" style={{ margin: 0 }}>
            {describeError(error)}
          </p>
        </RetryState>
      </ShellFrame>
    );
  if (!me)
    return (
      <Navigate to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
    );
  if (!me.community) return <Navigate to="/start" replace />;

  const community = me.community;
  const plan = PLANS[community.effectivePlan];
  const links = destinations(location.pathname);
  const headerLinks = links.filter((l) => l.to !== '/app/events/new');

  async function onSignOut() {
    await signOut();
    qc.clear();
    window.location.assign('/');
  }

  /** A tap on the page you are on returns it to the top, like a native tab bar. */
  const toTop = (d: Destination) => (event: MouseEvent) => {
    if (location.pathname !== d.to || window.scrollY === 0) return;
    event.preventDefault();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <ToastProvider>
      <div className="app-shell">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap site-header__inner">
            <Brand to="/app" />
            <nav className="site-nav" aria-label="Workspace">
              {headerLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className={`nav-link${l.current ? ' active' : ''}`}
                  aria-current={l.current ? 'page' : undefined}
                  onClick={toTop(l)}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
            <div className="app-header__end">
              <Link
                to="/app/billing"
                className="app-header__plan"
                style={{ textDecoration: 'none', marginRight: 4 }}
                aria-label={`${plan.name} plan, open billing`}
              >
                <Badge tone={community.effectivePlan === 'free' ? 'neutral' : 'ink'} plain>
                  {plan.name} plan
                </Badge>
              </Link>
              <ThemeToggle />
              <Menu
                label="Account"
                triggerClassName="app-account"
                trigger={<span className="app-avatar">{initials(me.user.name)}</span>}
                head={
                  <>
                    <strong>{me.user.name}</strong>
                    <span>{me.user.email}</span>
                    <span>
                      {community.name} · {community.role === 'owner' ? 'Owner' : 'Admin'}
                    </span>
                  </>
                }
                items={[
                  {
                    label: 'Community page',
                    icon: <ExternalIcon />,
                    href: `/c/${community.slug}`,
                  },
                  { label: 'Settings', icon: <SettingsIcon />, to: '/app/settings' },
                  { label: 'Billing', icon: <WalletIcon />, to: '/app/billing' },
                  'separator',
                  { label: 'Sign out', icon: <LogoutIcon />, onSelect: () => void onSignOut() },
                ]}
              />
            </div>
          </div>
        </header>
        <main id="main" className="app-main">
          <Outlet />
        </main>
        <nav className="app-dock" aria-label="Workspace">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="app-dock__item"
              aria-current={l.current ? 'page' : undefined}
              aria-label={l.label === l.short ? undefined : l.label}
              onClick={toTop(l)}
            >
              <l.icon />
              <span aria-hidden={l.label !== l.short || undefined}>{l.short}</span>
            </Link>
          ))}
        </nav>
      </div>
    </ToastProvider>
  );
}
