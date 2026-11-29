/**
 * The organizer's subscription to Clearmoot, paid in rupiah through Clearmoot's own
 * Midtrans account. A paid order extends the plan from today or from the end
 * of the current period, whichever is later. No auto-renewal in the MVP: a
 * lapsed plan falls back to Free and nothing is deleted.
 */
import { Hono } from 'hono';
import { desc, eq } from 'drizzle-orm';
import { checkoutInput, planPrice, type BillingState } from '@clearmoot/shared';
import { schema } from '../db';
import type { Db } from '../db';
import { HttpError, ms, myCommunity, planOf, requireUser } from '../lib/core';
import { createSnap, type MidtransAccount } from '../lib/midtrans';
import { json } from '../lib/validate';
import type { AppContext, Bindings } from '../types';

const app = new Hono<AppContext>();
app.use('*', requireUser);

export function platformAccount(env: Bindings): MidtransAccount | null {
  if (!env.MIDTRANS_SERVER_KEY) return null;
  return { serverKey: env.MIDTRANS_SERVER_KEY, production: env.MIDTRANS_IS_PRODUCTION === 'true' };
}

const DAY = 24 * 60 * 60 * 1000;

export async function applyPaidOrder(db: Db, order: typeof schema.billingOrders.$inferSelect) {
  const [community] = await db
    .select()
    .from(schema.communities)
    .where(eq(schema.communities.id, order.communityId))
    .limit(1);
  if (!community) return;
  const now = Date.now();
  const current = community.plan === order.plan ? (ms(community.planUntil) ?? 0) : 0;
  const from = Math.max(now, current);
  const until = from + (order.period === 'yearly' ? 365 : 30) * DAY;
  await db.batch([
    db
      .update(schema.billingOrders)
      .set({ status: 'paid', paidAt: new Date(now) })
      .where(eq(schema.billingOrders.id, order.id)),
    db
      .update(schema.communities)
      .set({ plan: order.plan, planUntil: new Date(until), updatedAt: new Date(now) })
      .where(eq(schema.communities.id, community.id)),
  ]);
}

app.get('/', async (c) => {
  const db = c.get('db');
  const { community } = await myCommunity(db, c.get('user').id);
  const orders = await db
    .select()
    .from(schema.billingOrders)
    .where(eq(schema.billingOrders.communityId, community.id))
    .orderBy(desc(schema.billingOrders.createdAt))
    .limit(24);
  const body: BillingState = {
    plan: community.plan,
    effectivePlan: planOf(community),
    planUntil: ms(community.planUntil),
    checkoutAvailable: platformAccount(c.env) !== null,
    orders: orders.map((o) => ({
      orderId: o.orderId,
      plan: o.plan,
      period: o.period,
      amountIdr: o.amountIdr,
      status: o.status,
      createdAt: o.createdAt.getTime(),
      paidAt: ms(o.paidAt),
    })),
  };
  return c.json(body);
});

app.post('/checkout', json(checkoutInput), async (c) => {
  const db = c.get('db');
  const user = c.get('user');
  const { community, role } = await myCommunity(db, user.id);
  if (role !== 'owner')
    throw new HttpError(403, 'owner_only', 'Only the community owner can subscribe.');
  const account = platformAccount(c.env);
  if (!account)
    throw new HttpError(
      409,
      'checkout_unavailable',
      'Subscription payments are not set up on this server.',
    );
  const { plan, period } = c.req.valid('json');
  const amount = planPrice(plan, period);
  const orderId = `TB-${community.id.slice(0, 10)}-${Date.now().toString(36)}`;
  const snap = await createSnap(account, {
    orderId,
    amount,
    itemName: `Clearmoot ${plan === 'pro' ? 'Pro' : 'Community'} ${period === 'yearly' ? '1 year' : '1 month'}`,
    finishUrl: `${c.env.APP_URL}/payment/done`,
    notifyUrl: `${c.env.APP_URL}/api/payments/midtrans/notify`,
    customer: { first_name: user.name || community.name, email: user.email },
  });
  await db.insert(schema.billingOrders).values({
    communityId: community.id,
    orderId,
    plan,
    period,
    amountIdr: amount,
    redirectUrl: snap.redirect_url,
  });
  return c.json({ redirectUrl: snap.redirect_url });
});

export default app;
