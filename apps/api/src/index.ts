/**
 * Clearmoot API — Hono on Cloudflare Workers. The same Worker serves the built
 * web app from static assets; only /api/* reaches this code.
 *
 *   /api/auth/*        Better Auth (email and password)
 *   /api/health        liveness
 *   /api/public/*      event pages, sign-up, tickets, payment, published reports
 *   /api/payments/*    Midtrans notifications
 *   /api/files/*       receipts and transfer proofs, access-checked
 *   /api/billing/*     the organizer's Clearmoot subscription
 *   /api/*             the organizer's community, events, money, and report
 */
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { ZodError } from 'zod';
import { createDb } from './db';
import { createAuth } from './lib/auth';
import { HttpError } from './lib/core';
import { MidtransError } from './lib/midtrans';
import { clientIp, limit } from './lib/rate-limit';
import billing from './routes/billing';
import files from './routes/files';
import organizer from './routes/organizer';
import payments from './routes/payments';
import publicRoutes from './routes/public';
import type { AppContext } from './types';

const app = new Hono<AppContext>();

app.use('/api/*', secureHeaders({ crossOriginResourcePolicy: 'same-site' }));

app.use('/api/*', async (c, next) => {
  const db = createDb(c.env.DB);
  c.set('db', db);
  c.set('auth', createAuth(db, c.env));
  await next();
});

// Password guessing and sign-up floods: limit every credential endpoint per IP.
app.use('/api/auth/sign-in/*', async (c, next) => {
  await limit(c, [{ name: 'signin-ip', id: clientIp(c), max: 20, windowMin: 10 }]);
  await next();
});
app.use('/api/auth/sign-up/*', async (c, next) => {
  await limit(c, [{ name: 'signup-ip', id: clientIp(c), max: 8, windowMin: 60 }]);
  await next();
});

// Cookie-authenticated writes must come from our own pages. SameSite=Lax
// already stops most cross-site posts; this closes the rest.
app.use('/api/*', async (c, next) => {
  const method = c.req.method;
  const path = c.req.path;
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
  if (path.startsWith('/api/payments/') || path.startsWith('/api/auth/')) return next();
  const origin = c.req.header('origin');
  if (origin) {
    const allowed = new Set([
      new URL(c.env.APP_URL).origin,
      new URL(c.env.BETTER_AUTH_URL).origin,
      new URL(c.req.url).origin,
    ]);
    if (!allowed.has(origin))
      return c.json({ error: 'bad_origin', message: 'Request refused.' }, 403);
  }
  return next();
});

app.on(['GET', 'POST'], '/api/auth/*', (c) => c.get('auth').handler(c.req.raw));
app.get('/api/health', (c) => c.json({ ok: true }));

// Public and token-checked routes first: the organizer router below requires a
// session for everything it matches.
app.route('/api/public', publicRoutes);
app.route('/api/payments', payments);
app.route('/api/files', files);
app.route('/api/billing', billing);
app.route('/api', organizer);

app.notFound((c) => c.json({ error: 'not_found' }, 404));

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.code, message: err.message }, err.status);
  }
  if (err instanceof MidtransError) {
    console.error('midtrans', err.message);
    return c.json(
      {
        error: 'gateway_error',
        message:
          err.status === 401
            ? 'Midtrans rejected the server key. Check your Midtrans keys in Settings.'
            : 'Midtrans cannot be reached right now. Try again in a moment.',
      },
      502,
    );
  }
  if (err instanceof ZodError) {
    return c.json(
      { error: 'invalid', message: 'Some fields need fixing.', issues: err.issues },
      422,
    );
  }
  console.error('unhandled', err instanceof Error ? (err.stack ?? err.message) : err);
  return c.json(
    { error: 'server_error', message: 'Something went wrong on our side. Try again in a moment.' },
    500,
  );
});

export default app;
