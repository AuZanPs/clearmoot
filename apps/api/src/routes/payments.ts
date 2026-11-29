/**
 * Midtrans notifications for both kinds of order: participant payments
 * (TR-…, the community's own account) and organizer subscriptions (TB-…,
 * Clearmoot's account). Each is verified by signature and then re-read from the
 * status API, which is the only source of truth. Safe to receive twice.
 */
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { estimateGatewayFee } from '@clearmoot/shared';
import { schema } from '../db';
import type { Db } from '../db';
import { settleRegistration } from '../lib/core';
import { decryptSecret } from '../lib/crypto';
import { getStatus, outcome, verifySignature, type MidtransAccount } from '../lib/midtrans';
import { applyPaidOrder, platformAccount } from './billing';
import type { AppContext, Bindings } from '../types';

const app = new Hono<AppContext>();

type Notification = {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
};

app.post('/midtrans/notify', async (c) => {
  const n = (await c.req.json().catch(() => null)) as Notification | null;
  if (!n?.order_id || !n.status_code || !n.gross_amount || !n.signature_key) {
    return c.json({ error: 'invalid' }, 400);
  }
  const db = c.get('db');
  const signed = {
    order_id: n.order_id,
    status_code: n.status_code,
    gross_amount: n.gross_amount,
    signature_key: n.signature_key,
  };
  if (n.order_id.startsWith('TB-')) return c.json(await handleBilling(db, c.env, signed));
  if (n.order_id.startsWith('TR-')) return c.json(await handleTicket(db, c.env, signed));
  // Unknown prefix: acknowledge so Midtrans stops retrying something we never made.
  return c.json({ ok: true, ignored: true });
});

type Signed = {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
};

async function handleTicket(db: Db, env: Bindings, n: Signed) {
  const [row] = await db
    .select({ payment: schema.payments, community: schema.communities })
    .from(schema.payments)
    .innerJoin(schema.events, eq(schema.events.id, schema.payments.eventId))
    .innerJoin(schema.communities, eq(schema.communities.id, schema.events.communityId))
    .where(eq(schema.payments.orderId, n.order_id))
    .limit(1);
  if (!row || !row.community.midtransServerKeyEnc) return { ok: true, ignored: true };
  const account: MidtransAccount = {
    serverKey: await decryptSecret(env.DATA_KEY, row.community.midtransServerKeyEnc),
    production: row.community.midtransProduction,
  };
  if (!(await verifySignature(account, n))) return { error: 'bad_signature' };

  const status = await getStatus(account, n.order_id);
  const result = outcome(status);
  const amount = Math.round(Number(status.gross_amount ?? n.gross_amount));
  const { payment } = row;
  if (payment.status === 'paid') return { ok: true };
  if (result === 'paid' && amount !== payment.amountIdr) {
    console.error('amount_mismatch', n.order_id, amount, payment.amountIdr);
    return { error: 'amount_mismatch' };
  }
  await db
    .update(schema.payments)
    .set({
      status: result === 'pending' ? 'pending' : result,
      paymentType: status.payment_type ?? null,
      providerRef: status.transaction_id ?? null,
      feeIdr: result === 'paid' ? estimateGatewayFee(status.payment_type, payment.amountIdr) : 0,
      feeEstimated: result === 'paid',
      paidAt: result === 'paid' ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(schema.payments.id, payment.id));
  await settleRegistration(db, payment.registrationId);
  return { ok: true };
}

async function handleBilling(db: Db, env: Bindings, n: Signed) {
  const account = platformAccount(env);
  if (!account) return { ok: true, ignored: true };
  if (!(await verifySignature(account, n))) return { error: 'bad_signature' };
  const status = await getStatus(account, n.order_id);
  const result = outcome(status);
  const [order] = await db
    .select()
    .from(schema.billingOrders)
    .where(eq(schema.billingOrders.orderId, n.order_id))
    .limit(1);
  if (!order || order.status === 'paid') return { ok: true };
  if (result === 'paid') {
    const amount = Math.round(Number(status.gross_amount ?? n.gross_amount));
    if (amount !== order.amountIdr) return { error: 'amount_mismatch' };
    await applyPaidOrder(db, order);
  } else if (result !== 'pending') {
    await db
      .update(schema.billingOrders)
      .set({ status: result })
      .where(eq(schema.billingOrders.id, order.id));
  }
  return { ok: true };
}

export default app;
