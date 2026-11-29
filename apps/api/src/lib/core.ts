/**
 * Shared server logic: who may touch what, plan limits, seat counting,
 * registration state, and the serialisers that turn rows into API shapes.
 */
import { and, desc, eq, inArray } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import {
  PLANS,
  effectivePlan,
  type CommunitySummary,
  type EventDetail,
  type EventSummary,
  type PaymentRow,
  type PlanId,
  type RegistrationRow,
} from '@clearmoot/shared';
import type { Db } from '../db';
import { schema } from '../db';
import type { AppContext } from '../types';

type Community = typeof schema.communities.$inferSelect;
type Event = typeof schema.events.$inferSelect;
type Registration = typeof schema.registrations.$inferSelect;
type Payment = typeof schema.payments.$inferSelect;

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 502,
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export const ms = (d: Date | null | undefined): number | null => (d ? d.getTime() : null);
export const date = (n: number | null | undefined): Date | null =>
  n === null || n === undefined ? null : new Date(n);

// ─── auth and membership ──────────────────────────────────────────────────
export const requireUser = createMiddleware<AppContext>(async (c, next) => {
  const session = await c.get('auth').api.getSession({ headers: c.req.raw.headers });
  if (!session?.user) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', session.user);
  c.set('session', session.session);
  await next();
});

export async function membershipOf(db: Db, userId: string) {
  const [row] = await db
    .select({ community: schema.communities, role: schema.members.role })
    .from(schema.members)
    .innerJoin(schema.communities, eq(schema.communities.id, schema.members.communityId))
    .where(eq(schema.members.userId, userId))
    .limit(1);
  return row ?? null;
}

/** The caller's community, or 404 if they have none yet. */
export async function myCommunity(db: Db, userId: string) {
  const m = await membershipOf(db, userId);
  if (!m) throw new HttpError(404, 'no_community', 'Create a community first.');
  return m;
}

/** An event the caller's community owns, or 404. */
export async function myEvent(db: Db, userId: string, eventId: string) {
  const m = await myCommunity(db, userId);
  const [event] = await db
    .select()
    .from(schema.events)
    .where(and(eq(schema.events.id, eventId), eq(schema.events.communityId, m.community.id)))
    .limit(1);
  if (!event) throw new HttpError(404, 'not_found');
  return { ...m, event };
}

// ─── plans ────────────────────────────────────────────────────────────────
export function planOf(community: Community): PlanId {
  return effectivePlan(community.plan, ms(community.planUntil));
}

export function limitsOf(community: Community) {
  return PLANS[planOf(community)].limits;
}

export function planLimit(message: string): HttpError {
  return new HttpError(403, 'plan_limit', message);
}

export function toCommunitySummary(c: Community, role: 'owner' | 'admin'): CommunitySummary {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    city: c.city,
    bio: c.bio,
    role,
    plan: c.plan,
    effectivePlan: planOf(c),
    planUntil: ms(c.planUntil),
    manualPaymentInfo: c.manualPaymentInfo,
    midtransConnected: Boolean(c.midtransServerKeyEnc),
    midtransClientKey: c.midtransClientKey,
    midtransProduction: c.midtransProduction,
  };
}

// ─── seats and registration state ─────────────────────────────────────────
/** A pending sign-up with nothing paid and no proof stops holding a seat after a day. */
export const PENDING_HOLD_MS = 24 * 60 * 60 * 1000;

export function holdsSeat(r: Registration, reviewing: Set<string>, now = Date.now()): boolean {
  if (r.status === 'confirmed') return true;
  if (r.status !== 'pending') return false;
  return r.paidIdr > 0 || reviewing.has(r.id) || now - r.createdAt.getTime() < PENDING_HOLD_MS;
}

/** The first payment a sign-up owes: the deposit when there is one, else the full price. */
export function firstInstallment(event: Event): number {
  return event.depositIdr ?? event.priceIdr;
}

export function dueOf(event: Event, paidIdr: number): number {
  return Math.max(0, event.priceIdr - paidIdr);
}

/** Seats an event can hold today: the smaller of its quota and the plan's cap. */
export function capacityOf(event: Event, community: Community): number | null {
  const planCap = limitsOf(community).participantsPerEvent;
  if (event.quota === null) return planCap;
  if (planCap === null) return event.quota;
  return Math.min(event.quota, planCap);
}

export async function seatsTaken(db: Db, eventId: string): Promise<number> {
  const regs = await db
    .select()
    .from(schema.registrations)
    .where(
      and(
        eq(schema.registrations.eventId, eventId),
        inArray(schema.registrations.status, ['pending', 'confirmed']),
      ),
    );
  const reviewing = await reviewingIds(db, eventId);
  return regs.filter((r) => holdsSeat(r, reviewing)).length;
}

async function reviewingIds(db: Db, eventId: string): Promise<Set<string>> {
  const rows = await db
    .select({ id: schema.payments.registrationId })
    .from(schema.payments)
    .where(and(eq(schema.payments.eventId, eventId), eq(schema.payments.status, 'review')));
  return new Set(rows.map((r) => r.id));
}

/**
 * Recount what a sign-up has paid from its payments and move it between
 * pending and confirmed. Cancelled and waitlisted sign-ups keep their status.
 */
export async function settleRegistration(db: Db, registrationId: string) {
  const [reg] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, registrationId))
    .limit(1);
  if (!reg) return null;
  const [event] = await db
    .select()
    .from(schema.events)
    .where(eq(schema.events.id, reg.eventId))
    .limit(1);
  if (!event) return null;
  const paid = await db
    .select({ amount: schema.payments.amountIdr })
    .from(schema.payments)
    .where(and(eq(schema.payments.registrationId, reg.id), eq(schema.payments.status, 'paid')));
  const paidIdr = paid.reduce((a, p) => a + p.amount, 0);
  let status = reg.status;
  if (status === 'pending' || status === 'confirmed') {
    status = event.priceIdr === 0 || paidIdr >= firstInstallment(event) ? 'confirmed' : 'pending';
  }
  await db
    .update(schema.registrations)
    .set({ paidIdr, status, updatedAt: new Date() })
    .where(eq(schema.registrations.id, reg.id));
  return { ...reg, paidIdr, status };
}

// ─── serialisers ──────────────────────────────────────────────────────────
export function toPaymentRow(p: Payment): PaymentRow {
  return {
    id: p.id,
    orderId: p.orderId,
    method: p.method,
    kind: p.kind,
    amountIdr: p.amountIdr,
    feeIdr: p.feeIdr,
    feeEstimated: p.feeEstimated,
    status: p.status,
    paymentType: p.paymentType,
    hasProof: Boolean(p.proofKey),
    note: p.note,
    paidAt: ms(p.paidAt),
    createdAt: p.createdAt.getTime(),
  };
}

export function toRegistrationRow(
  event: Event,
  r: Registration,
  payments: Payment[],
): RegistrationRow {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    phone: r.phone,
    email: r.email,
    note: r.note,
    status: r.status,
    paidIdr: r.paidIdr,
    dueIdr: r.status === 'cancelled' || r.status === 'waitlist' ? 0 : dueOf(event, r.paidIdr),
    checkedInAt: ms(r.checkedInAt),
    createdAt: r.createdAt.getTime(),
    payments: payments
      .filter((p) => p.registrationId === r.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map(toPaymentRow),
  };
}

export async function registrationRow(db: Db, registrationId: string): Promise<RegistrationRow> {
  const [r] = await db
    .select()
    .from(schema.registrations)
    .where(eq(schema.registrations.id, registrationId))
    .limit(1);
  if (!r) throw new HttpError(404, 'not_found');
  const [event] = await db
    .select()
    .from(schema.events)
    .where(eq(schema.events.id, r.eventId))
    .limit(1);
  if (!event) throw new HttpError(404, 'not_found');
  const pays = await db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.registrationId, r.id));
  return toRegistrationRow(event, r, pays);
}

/** Counts and money for a set of events, in two queries. */
export async function eventSummaries(db: Db, events: Event[]): Promise<EventSummary[]> {
  if (events.length === 0) return [];
  const ids = events.map((e) => e.id);
  const regs = await db
    .select()
    .from(schema.registrations)
    .where(inArray(schema.registrations.eventId, ids));
  const paid = await db
    .select({ eventId: schema.payments.eventId, amount: schema.payments.amountIdr })
    .from(schema.payments)
    .where(and(inArray(schema.payments.eventId, ids), eq(schema.payments.status, 'paid')));
  const now = Date.now();
  return events.map((e) => {
    const mine = regs.filter((r) => r.eventId === e.id);
    return {
      id: e.id,
      slug: e.slug,
      title: e.title,
      venue: e.venue,
      startsAt: e.startsAt.getTime(),
      endsAt: ms(e.endsAt),
      status: e.status,
      paymentMode: e.paymentMode,
      priceIdr: e.priceIdr,
      quota: e.quota,
      confirmedCount: mine.filter((r) => r.status === 'confirmed').length,
      pendingCount: mine.filter(
        (r) =>
          r.status === 'pending' &&
          (r.paidIdr > 0 || now - r.createdAt.getTime() < PENDING_HOLD_MS),
      ).length,
      waitlistCount: mine.filter((r) => r.status === 'waitlist').length,
      collectedIdr: paid.filter((p) => p.eventId === e.id).reduce((a, p) => a + p.amount, 0),
      reportPublished: e.reportPublished,
    };
  });
}

export async function eventDetail(db: Db, event: Event): Promise<EventDetail> {
  const [summary] = await eventSummaries(db, [event]);
  const budget = await db
    .select()
    .from(schema.budgetItems)
    .where(eq(schema.budgetItems.eventId, event.id))
    .orderBy(schema.budgetItems.position);
  return {
    ...summary!,
    description: event.description,
    registrationClosesAt: ms(event.registrationClosesAt),
    depositIdr: event.depositIdr,
    balanceDueAt: ms(event.balanceDueAt),
    reportNote: event.reportNote,
    budget: budget.map((b) => ({
      id: b.id,
      label: b.label,
      category: b.category as EventDetail['budget'][number]['category'],
      plannedIdr: b.plannedIdr,
    })),
    createdAt: event.createdAt.getTime(),
  };
}

export async function latestPayments(db: Db, registrationId: string) {
  return db
    .select()
    .from(schema.payments)
    .where(eq(schema.payments.registrationId, registrationId))
    .orderBy(desc(schema.payments.createdAt));
}
