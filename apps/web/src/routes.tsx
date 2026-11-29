import { Outlet, ScrollRestoration, createBrowserRouter } from 'react-router';
import { AppLayout, BareLayout, PublicLayout } from './components/Layouts';
import { RouteError } from './components/RouteError';
import { PageLoading } from './components/ui';

function Root() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}

const fallback = () => <PageLoading />;

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: fallback,
    children: [
      {
        element: <PublicLayout />,
        errorElement: <RouteError />,
        children: [
          {
            path: '/',
            lazy: () => import('./screens/public/Home').then((m) => ({ Component: m.Home })),
          },
          {
            path: '/pricing',
            lazy: () => import('./screens/public/Pricing').then((m) => ({ Component: m.Pricing })),
          },
          {
            path: '/signin',
            lazy: () => import('./screens/public/SignIn').then((m) => ({ Component: m.SignIn })),
          },
          {
            path: '/signup',
            lazy: () => import('./screens/public/SignUp').then((m) => ({ Component: m.SignUp })),
          },
          {
            path: '/c/:slug',
            lazy: () =>
              import('./screens/public/CommunityPage').then((m) => ({
                Component: m.CommunityPage,
              })),
          },
          {
            path: '/e/:slug',
            lazy: () =>
              import('./screens/public/EventPage').then((m) => ({ Component: m.EventPage })),
          },
          {
            path: '/terms',
            lazy: () =>
              import('./screens/public/Legal').then((m) => ({
                Component: () => <m.Legal page="terms" />,
              })),
          },
          {
            path: '/privacy',
            lazy: () =>
              import('./screens/public/Legal').then((m) => ({
                Component: () => <m.Legal page="privacy" />,
              })),
          },
          {
            path: '/start',
            lazy: () =>
              import('./screens/app/Onboarding').then((m) => ({ Component: m.Onboarding })),
          },
          {
            path: '*',
            lazy: () =>
              import('./screens/public/NotFound').then((m) => ({ Component: m.NotFound })),
          },
        ],
      },
      {
        element: <BareLayout />,
        errorElement: <RouteError />,
        children: [
          {
            path: '/t/:code',
            lazy: () =>
              import('./screens/public/TicketPage').then((m) => ({ Component: m.TicketPage })),
          },
          {
            path: '/e/:slug/report',
            lazy: () =>
              import('./screens/public/ReportPage').then((m) => ({ Component: m.ReportPage })),
          },
          {
            path: '/payment/done',
            lazy: () =>
              import('./screens/public/PaymentFinish').then((m) => ({
                Component: m.PaymentFinish,
              })),
          },
        ],
      },
      {
        path: '/app',
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            lazy: () => import('./screens/app/Dashboard').then((m) => ({ Component: m.Dashboard })),
          },
          {
            path: 'events/new',
            lazy: () =>
              import('./screens/app/EventEditor').then((m) => ({ Component: m.EventEditor })),
          },
          {
            path: 'events/:id/edit',
            lazy: () =>
              import('./screens/app/EventEditor').then((m) => ({ Component: m.EventEditor })),
          },
          {
            path: 'events/:id',
            lazy: () =>
              import('./screens/app/EventManage').then((m) => ({ Component: m.EventManage })),
          },
          {
            path: 'settings',
            lazy: () => import('./screens/app/Settings').then((m) => ({ Component: m.Settings })),
          },
          {
            path: 'billing',
            lazy: () => import('./screens/app/Billing').then((m) => ({ Component: m.Billing })),
          },
        ],
      },
    ],
  },
]);
