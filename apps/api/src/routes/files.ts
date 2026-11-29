/**
 * Uploaded images, served through the Worker so access is checked on every
 * read: transfer proofs only to the event's organizers; expense receipts to
 * organizers, and to anyone once the event's report is published.
 */
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { schema } from '../db';
import { HttpError, myEvent } from '../lib/core';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();

async function serve(bucket: R2Bucket, key: string, cache: 'private' | 'public') {
  const obj = await bucket.get(key);
  if (!obj) throw new HttpError(404, 'not_found');
  return new Response(obj.body, {
    headers: {
      'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': cache === 'public' ? 'public, max-age=300' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}

async function userId(c: {
  get: (k: 'auth') => AppContext['Variables']['auth'];
  req: { raw: Request };
}) {
  const session = await c
    .get('auth')
    .api.getSession({ headers: c.req.raw.headers })
    .catch(() => null);
  return session?.user.id ?? null;
}

app.get('/proof/:paymentId', async (c) => {
  const db = c.get('db');
  const uid = await userId(c);
  if (!uid) throw new HttpError(401, 'unauthorized');
  const [p] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.id, c.req.param('paymentId')))
    .limit(1);
  if (!p?.proofKey) throw new HttpError(404, 'not_found');
  await myEvent(db, uid, p.eventId);
  return serve(c.env.UPLOADS, p.proofKey, 'private');
});

app.get('/receipt/:expenseId', async (c) => {
  const db = c.get('db');
  const [row] = await db
    .select({ expense: schema.expenses, event: schema.events })
    .from(schema.expenses)
    .innerJoin(schema.events, eq(schema.events.id, schema.expenses.eventId))
    .where(eq(schema.expenses.id, c.req.param('expenseId')))
    .limit(1);
  if (!row?.expense.receiptKey) throw new HttpError(404, 'not_found');
  if (row.event.reportPublished) return serve(c.env.UPLOADS, row.expense.receiptKey, 'public');
  const uid = await userId(c);
  if (!uid) throw new HttpError(404, 'not_found');
  await myEvent(db, uid, row.event.id);
  return serve(c.env.UPLOADS, row.expense.receiptKey, 'private');
});

export default app;
