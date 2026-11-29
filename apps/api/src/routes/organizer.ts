/**
 * Everything an organizer does inside their community. Every handler resolves
 * the caller's community first, so an id from another community reads as 404.
 */
import { Hono } from 'hono';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import {
  CATEGORY_LABELS,
  communityInput,
  communitySettingsInput,
  eventInput,
  eventStatusInput,
  expenseInput,
  incomeInput,
  manualPaymentInput,
  memberInviteInput,
  normalizePhone,
  registerInput,
  reportPublishInput,
  type ExpenseCategory,
  type ExpenseRow,
  type IncomeRow,
  type Me,
  type MemberRow,
} from '@clearmoot/shared';
import { isUniqueViolation, schema } from '../db';
import type { Db } from '../db';
import {
  HttpError,
  date,
  eventDetail,
  eventSummaries,
  limitsOf,
  membershipOf,
  myCommunity,
  myEvent,
  planLimit,
  registrationRow,
  requireUser,
  settleRegistration,
  toCommunitySummary,
  toRegistrationRow,
} from '../lib/core';
import { encryptSecret, ticketCode } from '../lib/crypto';
import { buildReport } from '../lib/report';
import { putUpload, readUpload } from '../lib/uploads';
import { json } from '../lib/validate';
import type { AppContext } from '../types';

const app = new Hono<AppContext>();
app.use('*', requireUser);

type Community = typeof schema.communities.$inferSelect;

// ─── me and community ─────────────────────────────────────────────────────
app.get('/me', async (c) => {
  const user = c.get('user');
  const m = await membershipOf(c.get('db'), user.id);
  const body: Me = {
    user: { id: user.id, name: user.name, email: user.email },
    community: m ? toCommunitySummary(m.community, m.role) : null,
  };
  return c.json(body);
});

app.post('/communities', json(communityInput), async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  if (await membershipOf(db, user.id))
    throw new HttpError(409, 'exists', 'You already have a community.');
  const input = c.req.valid('json');
  try {
    const [community] = await db
      .insert(schema.communities)
      .values({ ...input, ownerId: user.id })
      .returning();
    await db
      .insert(schema.members)
      .values({ communityId: community!.id, userId: user.id, role: 'owner' });
    return c.json(toCommunitySummary(community!, 'owner'), 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'slug_taken', 'That address is taken.');
    throw err;
  }
});

app.patch('/community', json(communitySettingsInput), async (c) => {
  const db = c.get('db');
  const { community, role } = await myCommunity(db, c.get('user').id);
  const input = c.req.valid('json');
  const patch: Partial<Community> = { updatedAt: new Date() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.city !== undefined) patch.city = input.city;
  if (input.bio !== undefined) patch.bio = input.bio;
  if (input.manualPaymentInfo !== undefined) patch.manualPaymentInfo = input.manualPaymentInfo;
  if (input.midtransClientKey !== undefined) patch.midtransClientKey = input.midtransClientKey;
  if (input.midtransProduction !== undefined) patch.midtransProduction = input.midtransProduction;
  if (input.midtransServerKey !== undefined) {
    patch.midtransServerKeyEnc = input.midtransServerKey
      ? await encryptSecret(c.env.DATA_KEY, input.midtransServerKey)
      : null;
  }
  const [updated] = await db
    .update(schema.communities)
    .set(patch)
    .where(eq(schema.communities.id, community.id))
    .returning();
  return c.json(toCommunitySummary(updated!, role));
});

// ─── events ───────────────────────────────────────────────────────────────
app.get('/events', async (c) => {
  const db = c.get('db');
  const { community } = await myCommunity(db, c.get('user').id);
  const rows = await db
    .select()
    .from(schema.events)
    .where(eq(schema.events.communityId, community.id))
    .orderBy(desc(schema.events.startsAt));
  return c.json(await eventSummaries(db, rows));
});

/** Plan rules a saved event must meet. */
function checkEventPlan(community: Community, input: z.output<typeof eventInput>) {
  const limits = limitsOf(community);
  if (input.paymentMode === 'midtrans') {
    if (!limits.autoPayments)
      throw planLimit('Online payments are on the Community and Pro plans.');
    if (!community.midtransServerKeyEnc)
      throw new HttpError(
        422,
        'midtrans_missing',
        'Connect your Midtrans account in Settings first.',
      );
  }
  if (input.depositIdr !== null && !limits.deposits)
    throw planLimit('Deposits are on the Community and Pro plans.');
}

function eventValues(input: z.output<typeof eventInput>) {
  return {
    title: input.title,
    slug: input.slug,
    description: input.description,
    venue: input.venue,
    startsAt: new Date(input.startsAt),
    endsAt: date(input.endsAt),
    registrationClosesAt: date(input.registrationClosesAt),
    priceIdr: input.priceIdr,
    quota: input.quota,
    paymentMode: input.paymentMode,
    depositIdr: input.depositIdr,
    balanceDueAt: date(input.balanceDueAt),
  };
}

async function writeBudget(db: Db, eventId: string, items: z.output<typeof eventInput>['budget']) {
  // Keep a line's id when it is sent back (or, failing that, when its label is
  // unchanged) so expenses linked to it stay linked.
  const existing = await db
    .select()
    .from(schema.budgetItems)
    .where(eq(schema.budgetItems.eventId, eventId));
  const byId = new Map(existing.map((b) => [b.id, b]));
  const byLabel = new Map(existing.map((b) => [b.label.toLowerCase(), b]));
  const seen = new Set<string>();
  for (const [position, { id, ...item }] of items.entries()) {
    const candidate = (id ? byId.get(id) : undefined) ?? byLabel.get(item.label.toLowerCase());
    const match = candidate && !seen.has(candidate.id) ? candidate : undefined;
    if (match) {
      seen.add(match.id);
      await db
        .update(schema.budgetItems)
        .set({ label: item.label, category: item.category, plannedIdr: item.plannedIdr, position })
        .where(eq(schema.budgetItems.id, match.id));
    } else {
      await db.insert(schema.budgetItems).values({ eventId, ...item, position });
    }
  }
  const drop = existing.filter((b) => !seen.has(b.id)).map((b) => b.id);
  if (drop.length) await db.delete(schema.budgetItems).where(inArray(schema.budgetItems.id, drop));
}

app.post('/events', json(eventInput), async (c) => {
  const db = c.get('db');
  const { community } = await myCommunity(db, c.get('user').id);
  const input = c.req.valid('json');
  checkEventPlan(community, input);
  try {
    const [event] = await db
      .insert(schema.events)
      .values({ communityId: community.id, ...eventValues(input), status: 'draft' })
      .returning();
    await writeBudget(db, event!.id, input.budget);
    return c.json(await eventDetail(db, event!), 201);
  } catch (err) {
    if (isUniqueViolation(err))
      throw new HttpError(409, 'slug_taken', 'That event address is taken.');
    throw err;
  }
});

app.get('/events/:id', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  return c.json(await eventDetail(db, event));
});

app.put('/events/:id', json(eventInput), async (c) => {
  const db = c.get('db');
  const { event, community } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const input = c.req.valid('json');
  checkEventPlan(community, input);
  const hasMoney = await db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(and(eq(schema.payments.eventId, event.id), eq(schema.payments.status, 'paid')))
    .limit(1);
  if (hasMoney.length && input.priceIdr !== event.priceIdr)
    throw new HttpError(409, 'price_locked', 'The price cannot change once payments have come in.');
  try {
    const [updated] = await db
      .update(schema.events)
      .set({ ...eventValues(input), updatedAt: new Date() })
      .where(eq(schema.events.id, event.id))
      .returning();
    await writeBudget(db, event.id, input.budget);
    return c.json(await eventDetail(db, updated!));
  } catch (err) {
    if (isUniqueViolation(err))
      throw new HttpError(409, 'slug_taken', 'That event address is taken.');
    throw err;
  }
});

app.post('/events/:id/status', json(eventStatusInput), async (c) => {
  const db = c.get('db');
  const { event, community } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const { status } = c.req.valid('json');
  if (status === 'open' && event.status !== 'open') {
    const cap = limitsOf(community).openEvents;
    if (cap !== null) {
      const open = await db
        .select({ id: schema.events.id })
        .from(schema.events)
        .where(
          and(
            eq(schema.events.communityId, community.id),
            eq(schema.events.status, 'open'),
            ne(schema.events.id, event.id),
          ),
        );
      if (open.length >= cap)
        throw planLimit(
          `The Free plan can have ${cap} open event at a time. Close the other one or upgrade.`,
        );
    }
  }
  const [updated] = await db
    .update(schema.events)
    .set({ status, updatedAt: new Date() })
    .where(eq(schema.events.id, event.id))
    .returning();
  return c.json(await eventDetail(db, updated!));
});

app.delete('/events/:id', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const paid = await db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(and(eq(schema.payments.eventId, event.id), eq(schema.payments.status, 'paid')))
    .limit(1);
  if (paid.length)
    throw new HttpError(409, 'has_payments', 'An event that has taken payments cannot be deleted.');
  await db.delete(schema.events).where(eq(schema.events.id, event.id));
  return c.json({ ok: true });
});

// ─── participants ─────────────────────────────────────────────────────────
app.get('/events/:id/registrations', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const regs = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.eventId, event.id))
    .orderBy(desc(schema.registrations.createdAt));
  const pays = await db.select().from(schema.payments).where(eq(schema.payments.eventId, event.id));
  return c.json(regs.map((r) => toRegistrationRow(event, r, pays)));
});

/** A walk-in added by the organizer; it skips the quota (they are standing there). */
app.post('/events/:id/registrations', json(registerInput), async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const input = c.req.valid('json');
  const [reg] = await db
    .insert(schema.registrations)
    .values({
      eventId: event.id,
      code: ticketCode(),
      name: input.name,
      phone: normalizePhone(input.phone),
      email: input.email,
      note: input.note,
      status: event.priceIdr === 0 ? 'confirmed' : 'pending',
    })
    .returning();
  return c.json(await registrationRow(db, reg!.id), 201);
});

async function myRegistration(db: Db, userId: string, registrationId: string) {
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, registrationId))
    .limit(1);
  if (!reg) throw new HttpError(404, 'not_found');
  const { event, community } = await myEvent(db, userId, reg.eventId);
  return { reg, event, community };
}

app.post('/registrations/:id/payments', json(manualPaymentInput), async (c) => {
  const db = c.get('db');
  const { reg, event } = await myRegistration(db, c.get('user').id, c.req.param('id'));
  const input = c.req.valid('json');
  const count = await db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(eq(schema.payments.registrationId, reg.id));
  await db.insert(schema.payments).values({
    registrationId: reg.id,
    eventId: event.id,
    orderId: `TM-${reg.code}-${count.length + 1}`,
    method: 'manual',
    kind:
      reg.paidIdr === 0 && input.amountIdr < event.priceIdr
        ? 'deposit'
        : reg.paidIdr > 0
          ? 'balance'
          : 'full',
    amountIdr: input.amountIdr,
    status: 'paid',
    note: input.note || 'Recorded by organizers',
    paidAt: new Date(),
  });
  await settleRegistration(db, reg.id);
  return c.json(await registrationRow(db, reg.id));
});

app.post('/registrations/:id/cancel', async (c) => {
  const db = c.get('db');
  const { reg } = await myRegistration(db, c.get('user').id, c.req.param('id'));
  await db
    .update(schema.registrations)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(eq(schema.registrations.id, reg.id));
  return c.json(await registrationRow(db, reg.id));
});

app.post('/registrations/:id/promote', async (c) => {
  const db = c.get('db');
  const { reg } = await myRegistration(db, c.get('user').id, c.req.param('id'));
  if (reg.status !== 'waitlist' && reg.status !== 'cancelled')
    throw new HttpError(409, 'not_waiting', 'This participant is not on the waitlist.');
  await db
    .update(schema.registrations)
    .set({ status: 'pending', createdAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.registrations.id, reg.id));
  await settleRegistration(db, reg.id);
  return c.json(await registrationRow(db, reg.id));
});

app.post(
  '/registrations/:id/checkin',
  json(z.object({ undo: z.boolean().optional() })),
  async (c) => {
    const db = c.get('db');
    const { reg } = await myRegistration(db, c.get('user').id, c.req.param('id'));
    const { undo } = c.req.valid('json');
    await db
      .update(schema.registrations)
      .set({ checkedInAt: undo ? null : new Date(), updatedAt: new Date() })
      .where(eq(schema.registrations.id, reg.id));
    return c.json(await registrationRow(db, reg.id));
  },
);

app.post(
  '/events/:id/checkin',
  json(z.object({ code: z.string().trim().min(4).max(16) })),
  async (c) => {
    const db = c.get('db');
    const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
    const code = c.req.valid('json').code.toUpperCase();
    const [reg] = await db
      .select()
      .from(schema.registrations)
      .where(and(eq(schema.registrations.eventId, event.id), eq(schema.registrations.code, code)))
      .limit(1);
    if (!reg) throw new HttpError(404, 'not_found', 'No ticket with that code for this event.');
    if (reg.status !== 'confirmed')
      throw new HttpError(
        409,
        'not_confirmed',
        `${reg.name} is not confirmed yet (${reg.status}).`,
      );
    if (!reg.checkedInAt) {
      await db
        .update(schema.registrations)
        .set({ checkedInAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.registrations.id, reg.id));
    }
    return c.json(await registrationRow(db, reg.id));
  },
);

async function myPayment(db: Db, userId: string, paymentId: string) {
  const [p] = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.id, paymentId))
    .limit(1);
  if (!p) throw new HttpError(404, 'not_found');
  await myEvent(db, userId, p.eventId);
  return p;
}

app.post('/payments/:id/approve', async (c) => {
  const db = c.get('db');
  const p = await myPayment(db, c.get('user').id, c.req.param('id'));
  if (p.status !== 'review')
    throw new HttpError(409, 'not_in_review', 'This payment is not waiting for review.');
  await db
    .update(schema.payments)
    .set({ status: 'paid', paidAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.payments.id, p.id));
  await settleRegistration(db, p.registrationId);
  return c.json(await registrationRow(db, p.registrationId));
});

app.post('/payments/:id/reject', async (c) => {
  const db = c.get('db');
  const p = await myPayment(db, c.get('user').id, c.req.param('id'));
  if (p.status !== 'review')
    throw new HttpError(409, 'not_in_review', 'This payment is not waiting for review.');
  await db
    .update(schema.payments)
    .set({ status: 'rejected', updatedAt: new Date() })
    .where(eq(schema.payments.id, p.id));
  await settleRegistration(db, p.registrationId);
  return c.json(await registrationRow(db, p.registrationId));
});

// ─── money out and other money in ─────────────────────────────────────────
type ExpenseRowDb = typeof schema.expenses.$inferSelect;
const toExpenseRow = (e: ExpenseRowDb): ExpenseRow => ({
  id: e.id,
  label: e.label,
  category: e.category as ExpenseCategory,
  amountIdr: e.amountIdr,
  spentAt: e.spentAt.getTime(),
  budgetItemId: e.budgetItemId,
  note: e.note,
  hasReceipt: Boolean(e.receiptKey),
  createdAt: e.createdAt.getTime(),
});

app.get('/events/:id/expenses', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const rows = await db
    .select()
    .from(schema.expenses)
    .where(eq(schema.expenses.eventId, event.id))
    .orderBy(desc(schema.expenses.spentAt));
  return c.json(rows.map(toExpenseRow));
});

app.post('/events/:id/expenses', json(expenseInput), async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const { event } = await myEvent(db, user.id, c.req.param('id'));
  const input = c.req.valid('json');
  if (input.budgetItemId) {
    const [b] = await db
      .select({ id: schema.budgetItems.id })
      .from(schema.budgetItems)
      .where(
        and(
          eq(schema.budgetItems.id, input.budgetItemId),
          eq(schema.budgetItems.eventId, event.id),
        ),
      )
      .limit(1);
    if (!b) throw new HttpError(422, 'invalid', 'Budget line not found.');
  }
  const [row] = await db
    .insert(schema.expenses)
    .values({ eventId: event.id, ...input, spentAt: new Date(input.spentAt), createdBy: user.id })
    .returning();
  return c.json(toExpenseRow(row!), 201);
});

async function myExpense(db: Db, userId: string, expenseId: string) {
  const [e] = await db
    .select()
    .from(schema.expenses)
    .where(eq(schema.expenses.id, expenseId))
    .limit(1);
  if (!e) throw new HttpError(404, 'not_found');
  await myEvent(db, userId, e.eventId);
  return e;
}

app.delete('/expenses/:id', async (c) => {
  const db = c.get('db');
  const e = await myExpense(db, c.get('user').id, c.req.param('id'));
  if (e.receiptKey) await c.env.UPLOADS.delete(e.receiptKey);
  await db.delete(schema.expenses).where(eq(schema.expenses.id, e.id));
  return c.json({ ok: true });
});

app.post('/expenses/:id/receipt', async (c) => {
  const db = c.get('db');
  const e = await myExpense(db, c.get('user').id, c.req.param('id'));
  const { file } = await readUpload(c.req.raw);
  const key = `receipts/${e.eventId}/${e.id}`;
  await putUpload(c.env.UPLOADS, key, file);
  const [row] = await db
    .update(schema.expenses)
    .set({ receiptKey: key })
    .where(eq(schema.expenses.id, e.id))
    .returning();
  return c.json(toExpenseRow(row!));
});

type IncomeRowDb = typeof schema.incomes.$inferSelect;
const toIncomeRow = (i: IncomeRowDb): IncomeRow => ({
  id: i.id,
  label: i.label,
  source: i.source,
  amountIdr: i.amountIdr,
  createdAt: i.createdAt.getTime(),
});

app.get('/events/:id/incomes', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const rows = await db.select().from(schema.incomes).where(eq(schema.incomes.eventId, event.id));
  return c.json(rows.map(toIncomeRow));
});

app.post('/events/:id/incomes', json(incomeInput), async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const [row] = await db
    .insert(schema.incomes)
    .values({ eventId: event.id, ...c.req.valid('json') })
    .returning();
  return c.json(toIncomeRow(row!), 201);
});

app.delete('/incomes/:id', async (c) => {
  const db = c.get('db');
  const [i] = await db
    .select()
    .from(schema.incomes)
    .where(eq(schema.incomes.id, c.req.param('id')))
    .limit(1);
  if (!i) throw new HttpError(404, 'not_found');
  await myEvent(db, c.get('user').id, i.eventId);
  await db.delete(schema.incomes).where(eq(schema.incomes.id, i.id));
  return c.json({ ok: true });
});

// ─── the report ─────────────────────────────────────────────────────────────
app.get('/events/:id/report', async (c) => {
  const db = c.get('db');
  const { event, community } = await myEvent(db, c.get('user').id, c.req.param('id'));
  return c.json(await buildReport(db, event, community));
});

app.post('/events/:id/report', json(reportPublishInput), async (c) => {
  const db = c.get('db');
  const { event, community } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const { published, note } = c.req.valid('json');
  const [updated] = await db
    .update(schema.events)
    .set({ reportPublished: published, reportNote: note, updatedAt: new Date() })
    .where(eq(schema.events.id, event.id))
    .returning();
  return c.json(await buildReport(db, updated!, community));
});

const csvCell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const csv = (rows: (string | number | null)[][]) =>
  rows.map((r) => r.map(csvCell).join(',')).join('\n');

app.get('/events/:id/export.csv', async (c) => {
  const db = c.get('db');
  const { event, community } = await myEvent(db, c.get('user').id, c.req.param('id'));
  if (!limitsOf(community).csvExport)
    throw planLimit('CSV export is on the Community and Pro plans.');
  const [regs, report] = await Promise.all([
    db.select().from(schema.registrations).where(eq(schema.registrations.eventId, event.id)),
    buildReport(db, event, community),
  ]);
  const body = [
    csv([
      ['Code', 'Name', 'WhatsApp', 'Email', 'Status', 'Paid', 'Due', 'Checked in', 'Note'],
      ...regs.map((r) => [
        r.code,
        r.name,
        r.phone,
        r.email,
        r.status,
        r.paidIdr,
        r.status === 'confirmed' || r.status === 'pending'
          ? Math.max(0, event.priceIdr - r.paidIdr)
          : 0,
        r.checkedInAt ? r.checkedInAt.toISOString() : '',
        r.note,
      ]),
    ]),
    '',
    csv([
      ['Expense', 'Category', 'Date', 'Amount'],
      ...report.expenses.map((e) => [
        e.label,
        CATEGORY_LABELS[e.category],
        new Date(e.spentAt).toISOString().slice(0, 10),
        e.amountIdr,
      ]),
    ]),
    '',
    csv([
      ['Summary', 'Amount'],
      ['Income', report.summary.totalIncomeIdr],
      ['Gateway fees', report.summary.gatewayFeesIdr],
      ['Expenses', report.summary.totalExpenseIdr],
      ['Balance', report.summary.balanceIdr],
    ]),
  ].join('\n');
  return new Response(`﻿${body}\n`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.slug}.csv"`,
    },
  });
});

// ─── extra admins ────────────────────────────────────────────────────
async function memberRows(db: Db, communityId: string): Promise<MemberRow[]> {
  const rows = await db
    .select({
      userId: schema.members.userId,
      role: schema.members.role,
      createdAt: schema.members.createdAt,
      name: schema.users.name,
      email: schema.users.email,
    })
    .from(schema.members)
    .innerJoin(schema.users, eq(schema.users.id, schema.members.userId))
    .where(eq(schema.members.communityId, communityId));
  return rows
    .map((r) => ({ ...r, createdAt: r.createdAt.getTime() }))
    .sort((a, b) => (a.role === b.role ? a.createdAt - b.createdAt : a.role === 'owner' ? -1 : 1));
}

app.get('/community/members', async (c) => {
  const db = c.get('db');
  const { community } = await myCommunity(db, c.get('user').id);
  return c.json(await memberRows(db, community.id));
});

app.post('/community/members', json(memberInviteInput), async (c) => {
  const db = c.get('db');
  const { community, role } = await myCommunity(db, c.get('user').id);
  if (role !== 'owner')
    throw new HttpError(403, 'owner_only', 'Only the community owner can add admins.');
  const current = await memberRows(db, community.id);
  const cap = limitsOf(community).extraAdmins;
  if (current.filter((m) => m.role === 'admin').length >= cap) {
    throw planLimit(
      cap === 0
        ? 'Extra admins are on the Community and Pro plans.'
        : `Your plan allows ${cap} extra admin${cap === 1 ? '' : 's'}.`,
    );
  }
  const { email } = c.req.valid('json');
  const [target] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  if (!target)
    throw new HttpError(
      404,
      'no_account',
      'No Clearmoot account uses that email. Ask them to sign up first.',
    );
  if (await membershipOf(db, target.id))
    throw new HttpError(409, 'has_community', 'This person already runs another community.');
  await db
    .insert(schema.members)
    .values({ communityId: community.id, userId: target.id, role: 'admin' });
  const rows = await memberRows(db, community.id);
  return c.json(
    rows.find((m) => m.userId === target.id)!,
    201,
  );
});

app.delete('/community/members/:userId', async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const { community, role } = await myCommunity(db, user.id);
  const targetId = c.req.param('userId');
  // An admin may leave on their own; only the owner removes others.
  if (role !== 'owner' && targetId !== user.id)
    throw new HttpError(403, 'owner_only', 'Only the community owner can remove admins.');
  if (targetId === community.ownerId)
    throw new HttpError(409, 'is_owner', 'The community owner cannot be removed.');
  await db
    .delete(schema.members)
    .where(and(eq(schema.members.communityId, community.id), eq(schema.members.userId, targetId)));
  return c.json({ ok: true });
});

// ─── copy an event (the next meetup is usually the last one again) ───────
app.post('/events/:id/duplicate', async (c) => {
  const db = c.get('db');
  const { event } = await myEvent(db, c.get('user').id, c.req.param('id'));
  const base = event.slug.replace(/-\d+$/, '').slice(0, 44);
  let copy: typeof schema.events.$inferSelect | undefined;
  for (let n = 2; n < 50 && !copy; n += 1) {
    try {
      [copy] = await db
        .insert(schema.events)
        .values({
          communityId: event.communityId,
          slug: `${base}-${n}`,
          title: event.title,
          description: event.description,
          venue: event.venue,
          startsAt: event.startsAt,
          endsAt: event.endsAt,
          registrationClosesAt: event.registrationClosesAt,
          priceIdr: event.priceIdr,
          quota: event.quota,
          paymentMode: event.paymentMode,
          depositIdr: event.depositIdr,
          balanceDueAt: event.balanceDueAt,
          status: 'draft',
        })
        .returning();
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  if (!copy) throw new HttpError(409, 'slug_taken', 'Could not find a free address for the copy.');
  const budget = await db
    .select()
    .from(schema.budgetItems)
    .where(eq(schema.budgetItems.eventId, event.id));
  for (const b of budget) {
    await db.insert(schema.budgetItems).values({
      eventId: copy.id,
      label: b.label,
      category: b.category,
      plannedIdr: b.plannedIdr,
      position: b.position,
    });
  }
  return c.json(await eventDetail(db, copy), 201);
});

export default app;
