/**
 * What participants and the public can reach without an account: the event
 * page, sign-up, the ticket (keyed by its code), payment, and published reports.
 */
import { Hono } from 'hono';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  normalizePhone,
  registerInput,
  type PublicEvent,
  type RegisterResult,
  type Ticket,
} from '@clearmoot/shared';
import { schema } from '../db';
import type { Db } from '../db';
import {
  HttpError,
  capacityOf,
  dueOf,
  firstInstallment,
  limitsOf,
  ms,
  seatsTaken,
  settleRegistration,
} from '../lib/core';
import { decryptSecret, ticketCode } from '../lib/crypto';
import { createSnap, type MidtransAccount } from '../lib/midtrans';
import { buildReport } from '../lib/report';
import { putUpload, readUpload } from '../lib/uploads';
import { clientIp, limit } from '../lib/rate-limit';
import { json } from '../lib/validate';
import type { AppContext, Bindings } from '../types';

const app = new Hono<AppContext>();

type Event = typeof schema.events.$inferSelect;
type Community = typeof schema.communities.$inferSelect;
type Registration = typeof schema.registrations.$inferSelect;

async function eventBySlug(db: Db, slug: string) {
  const [row] = await db
    .select({ event: schema.events, community: schema.communities })
    .from(schema.events)
    .innerJoin(schema.communities, eq(schema.communities.id, schema.events.communityId))
    .where(eq(schema.events.slug, slug))
    .limit(1);
  if (!row || row.event.status === 'draft')
    throw new HttpError(404, 'not_found', 'Event not found.');
  return row;
}

async function toPublicEvent(db: Db, event: Event, community: Community): Promise<PublicEvent> {
  const capacity = capacityOf(event, community);
  const taken = await seatsTaken(db, event.id);
  const seatsLeft = capacity === null ? null : Math.max(0, capacity - taken);
  const closedByTime =
    event.registrationClosesAt !== null && event.registrationClosesAt.getTime() < Date.now();
  const availability: PublicEvent['availability'] =
    event.status !== 'open' || closedByTime ? 'closed' : seatsLeft === 0 ? 'full' : 'open';
  return {
    slug: event.slug,
    title: event.title,
    description: event.description,
    venue: event.venue,
    startsAt: event.startsAt.getTime(),
    endsAt: ms(event.endsAt),
    registrationClosesAt: ms(event.registrationClosesAt),
    priceIdr: event.priceIdr,
    depositIdr: event.depositIdr,
    balanceDueAt: ms(event.balanceDueAt),
    paymentMode: event.paymentMode,
    quota: event.quota,
    seatsLeft,
    availability,
    reportPublished: event.reportPublished,
    community: { name: community.name, slug: community.slug, city: community.city },
  };
}

/** The community's own Midtrans account, when it may take payments online. */
async function accountOf(env: Bindings, community: Community): Promise<MidtransAccount | null> {
  if (!community.midtransServerKeyEnc || !limitsOf(community).autoPayments) return null;
  return {
    serverKey: await decryptSecret(env.DATA_KEY, community.midtransServerKeyEnc),
    production: community.midtransProduction,
  };
}

/** Start (or reuse) a Snap checkout for what this sign-up owes next. */
async function startOnlinePayment(
  db: Db,
  env: Bindings,
  event: Event,
  community: Community,
  reg: Registration,
): Promise<string> {
  const account = await accountOf(env, community);
  if (!account || event.paymentMode !== 'midtrans')
    throw new HttpError(409, 'no_online_payment', 'This event does not take online payments.');
  const due = dueOf(event, reg.paidIdr);
  if (due <= 0) throw new HttpError(409, 'nothing_due', 'Nothing is due.');
  const amount = reg.paidIdr === 0 ? firstInstallment(event) : due;
  const kind = reg.paidIdr === 0 ? (event.depositIdr ? 'deposit' : 'full') : 'balance';

  const previous = await db
    .select()
    .from(schema.payments)
    .where(and(eq(schema.payments.registrationId, reg.id), eq(schema.payments.method, 'midtrans')));
  const reusable = previous.find(
    (p) =>
      p.status === 'pending' &&
      p.amountIdr === amount &&
      p.redirectUrl &&
      Date.now() - p.createdAt.getTime() < 50 * 60 * 1000,
  );
  if (reusable?.redirectUrl) return reusable.redirectUrl;

  const orderId = `TR-${reg.code}-${previous.length + 1}`;
  const snap = await createSnap(account, {
    orderId,
    amount,
    itemName: `${kind === 'deposit' ? 'Deposit: ' : kind === 'balance' ? 'Balance: ' : ''}${event.title}`,
    finishUrl: `${env.APP_URL}/payment/done`,
    notifyUrl: `${env.APP_URL}/api/payments/midtrans/notify`,
    customer: { first_name: reg.name, phone: reg.phone, email: reg.email || undefined },
  });
  await db.insert(schema.payments).values({
    registrationId: reg.id,
    eventId: event.id,
    orderId,
    method: 'midtrans',
    kind,
    amountIdr: amount,
    status: 'pending',
    redirectUrl: snap.redirect_url,
  });
  return snap.redirect_url;
}

app.get('/communities/:slug', async (c) => {
  const db = c.get('db');
  const [community] = await db
    .select()
    .from(schema.communities)
    .where(eq(schema.communities.slug, c.req.param('slug')))
    .limit(1);
  if (!community) throw new HttpError(404, 'not_found', 'Community not found.');
  const events = await db
    .select()
    .from(schema.events)
    .where(
      and(
        eq(schema.events.communityId, community.id),
        inArray(schema.events.status, ['open', 'closed', 'done']),
      ),
    )
    .orderBy(asc(schema.events.startsAt));
  return c.json({
    community: {
      name: community.name,
      slug: community.slug,
      city: community.city,
      bio: community.bio,
    },
    events: await Promise.all(events.map((e) => toPublicEvent(db, e, community))),
  });
});

app.get('/events/:slug', async (c) => {
  const db = c.get('db');
  const { event, community } = await eventBySlug(db, c.req.param('slug'));
  return c.json(await toPublicEvent(db, event, community));
});

app.post('/events/:slug/register', json(registerInput), async (c) => {
  const db = c.get('db');
  await limit(c, [
    { name: 'register-ip', id: clientIp(c), max: 12, windowMin: 10 },
    {
      name: 'register-phone',
      id: normalizePhone(c.req.valid('json').phone),
      max: 5,
      windowMin: 60,
    },
  ]);
  const { event, community } = await eventBySlug(db, c.req.param('slug'));
  const pub = await toPublicEvent(db, event, community);
  if (pub.availability === 'closed') throw new HttpError(409, 'closed', 'Registration is closed.');
  const input = c.req.valid('json');
  const phone = normalizePhone(input.phone);

  // One live sign-up per number: a second try returns the first ticket.
  const [existing] = await db
    .select()
    .from(schema.registrations)
    .where(
      and(
        eq(schema.registrations.eventId, event.id),
        eq(schema.registrations.phone, phone),
        inArray(schema.registrations.status, ['pending', 'confirmed', 'waitlist']),
      ),
    )
    .limit(1);
  if (existing) {
    const body: RegisterResult = {
      code: existing.code,
      status: existing.status,
      redirectUrl: null,
    };
    return c.json(body);
  }

  const status =
    pub.availability === 'full' ? 'waitlist' : event.priceIdr === 0 ? 'confirmed' : 'pending';
  const [reg] = await db
    .insert(schema.registrations)
    .values({
      eventId: event.id,
      code: ticketCode(),
      name: input.name,
      phone,
      email: input.email,
      note: input.note,
      status,
    })
    .returning();

  let redirectUrl: string | null = null;
  if (status === 'pending' && event.paymentMode === 'midtrans') {
    try {
      redirectUrl = await startOnlinePayment(db, c.env, event, community, reg!);
    } catch (err) {
      // The seat is held; the ticket page lets them try paying again.
      console.error('snap_failed', err instanceof Error ? err.message : err);
    }
  }
  const body: RegisterResult = { code: reg!.code, status, redirectUrl };
  return c.json(body, 201);
});

async function ticketByCode(db: Db, code: string) {
  const [row] = await db
    .select({ reg: schema.registrations, event: schema.events, community: schema.communities })
    .from(schema.registrations)
    .innerJoin(schema.events, eq(schema.events.id, schema.registrations.eventId))
    .innerJoin(schema.communities, eq(schema.communities.id, schema.events.communityId))
    .where(eq(schema.registrations.code, code.toUpperCase()))
    .limit(1);
  if (!row) throw new HttpError(404, 'not_found', 'Ticket not found.');
  return row;
}

async function toTicket(
  db: Db,
  env: Bindings,
  reg: Registration,
  event: Event,
  community: Community,
): Promise<Ticket> {
  const review = await db
    .select({ id: schema.payments.id })
    .from(schema.payments)
    .where(and(eq(schema.payments.registrationId, reg.id), eq(schema.payments.status, 'review')))
    .limit(1);
  const live = reg.status === 'pending' || reg.status === 'confirmed';
  const due = live ? dueOf(event, reg.paidIdr) : 0;
  const online = event.paymentMode === 'midtrans' && (await accountOf(env, community)) !== null;
  return {
    code: reg.code,
    name: reg.name,
    status: reg.status,
    paidIdr: reg.paidIdr,
    dueIdr: due,
    checkedInAt: ms(reg.checkedInAt),
    proofPending: review.length > 0,
    canPayOnline: online && due > 0,
    manualPaymentInfo: event.paymentMode === 'manual' ? community.manualPaymentInfo : '',
    event: {
      slug: event.slug,
      title: event.title,
      venue: event.venue,
      startsAt: event.startsAt.getTime(),
      priceIdr: event.priceIdr,
      depositIdr: event.depositIdr,
      balanceDueAt: ms(event.balanceDueAt),
      paymentMode: event.paymentMode,
    },
    community: { name: community.name, slug: community.slug },
  };
}

app.get('/tickets/:code', async (c) => {
  const db = c.get('db');
  const { reg, event, community } = await ticketByCode(db, c.req.param('code'));
  return c.json(await toTicket(db, c.env, reg, event, community));
});

app.post('/tickets/:code/pay', async (c) => {
  const db = c.get('db');
  await limit(c, [
    { name: 'pay-ip', id: clientIp(c), max: 20, windowMin: 10 },
    { name: 'pay-ticket', id: c.req.param('code').toUpperCase(), max: 8, windowMin: 10 },
  ]);
  const { reg, event, community } = await ticketByCode(db, c.req.param('code'));
  if (reg.status !== 'pending' && reg.status !== 'confirmed')
    throw new HttpError(409, 'not_payable', 'This ticket cannot be paid.');
  const redirectUrl = await startOnlinePayment(db, c.env, event, community, reg);
  return c.json({ redirectUrl });
});

app.post('/tickets/:code/proof', async (c) => {
  const db = c.get('db');
  await limit(c, [
    { name: 'proof-ip', id: clientIp(c), max: 15, windowMin: 60 },
    { name: 'proof-ticket', id: c.req.param('code').toUpperCase(), max: 5, windowMin: 60 },
  ]);
  const { reg, event, community } = await ticketByCode(db, c.req.param('code'));
  if (event.paymentMode !== 'manual')
    throw new HttpError(409, 'not_manual', 'This event does not use bank transfer.');
  if (reg.status !== 'pending' && reg.status !== 'confirmed')
    throw new HttpError(409, 'not_payable', 'This ticket cannot be paid.');
  const due = dueOf(event, reg.paidIdr);
  if (due <= 0) throw new HttpError(409, 'nothing_due', 'Nothing is due.');
  const { file, form } = await readUpload(c.req.raw);
  const amount = Number(String(form.get('amountIdr') ?? '').replace(/[^0-9]/g, ''));
  if (!Number.isInteger(amount) || amount <= 0 || amount > due)
    throw new HttpError(422, 'invalid', 'The transfer amount does not match what is due.');

  const previous = await db
    .select({ id: schema.payments.id, status: schema.payments.status })
    .from(schema.payments)
    .where(eq(schema.payments.registrationId, reg.id));
  if (previous.filter((p) => p.status === 'review').length >= 3)
    throw new HttpError(
      409,
      'too_many',
      'Earlier proofs are still waiting for the organizers to check them.',
    );
  const [payment] = await db
    .insert(schema.payments)
    .values({
      registrationId: reg.id,
      eventId: event.id,
      orderId: `TP-${reg.code}-${previous.length + 1}`,
      method: 'proof',
      kind: reg.paidIdr === 0 ? (amount < event.priceIdr ? 'deposit' : 'full') : 'balance',
      amountIdr: amount,
      status: 'review',
    })
    .returning();
  const key = `proofs/${event.id}/${payment!.id}`;
  await putUpload(c.env.UPLOADS, key, file);
  await db
    .update(schema.payments)
    .set({ proofKey: key })
    .where(eq(schema.payments.id, payment!.id));
  const settled = await settleRegistration(db, reg.id);
  return c.json(await toTicket(db, c.env, settled ?? reg, event, community));
});

app.get('/events/:slug/report', async (c) => {
  const db = c.get('db');
  const { event, community } = await eventBySlug(db, c.req.param('slug'));
  if (!event.reportPublished)
    throw new HttpError(404, 'not_published', 'The report for this event is not published yet.');
  return c.json(await buildReport(db, event, community));
});

export default app;
