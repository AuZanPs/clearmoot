/**
 * Midtrans over fetch: Snap checkouts and the status API every notification is
 * re-checked against. A key pair belongs either to a community (participant
 * payments go straight to them) or to Clearmoot (organizer subscriptions).
 */
import { sha512Hex, timingSafeEqual } from './crypto';

export type MidtransAccount = { serverKey: string; production: boolean };

const snapBase = (a: MidtransAccount) =>
  a.production ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
const coreBase = (a: MidtransAccount) =>
  a.production ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';

export class MidtransError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(
  a: MidtransAccount,
  url: string,
  method: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(`${a.serverKey}:`)}`,
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    // DNS, TLS, timeout: Midtrans never answered.
    throw new MidtransError(
      `midtrans_unreachable: ${err instanceof Error ? err.message : 'fetch'}`,
      0,
    );
  }
  const json = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || json === null) throw new MidtransError(`midtrans_${res.status}`, res.status);
  return json;
}

export function createSnap(
  a: MidtransAccount,
  input: {
    orderId: string;
    amount: number;
    itemName: string;
    finishUrl: string;
    /**
     * Where Midtrans should also send this order's notifications. Appended, so
     * a community that already uses Midtrans keeps its own notification URL.
     */
    notifyUrl?: string;
    customer?: { first_name: string; phone?: string; email?: string };
    expiryMinutes?: number;
  },
) {
  return call<{ token: string; redirect_url: string }>(
    a,
    `${snapBase(a)}/snap/v1/transactions`,
    'POST',
    {
      transaction_details: { order_id: input.orderId, gross_amount: input.amount },
      item_details: [
        { id: input.orderId, price: input.amount, quantity: 1, name: input.itemName.slice(0, 50) },
      ],
      customer_details: input.customer,
      callbacks: { finish: input.finishUrl },
      credit_card: { secure: true },
      expiry: { unit: 'minutes', duration: input.expiryMinutes ?? 60 },
    },
    input.notifyUrl ? { 'X-Append-Notification': input.notifyUrl } : {},
  );
}

export type MidtransStatus = {
  order_id: string;
  transaction_id?: string;
  transaction_status?: string;
  fraud_status?: string;
  status_code?: string;
  gross_amount?: string;
  payment_type?: string;
};

export function getStatus(a: MidtransAccount, orderId: string) {
  return call<MidtransStatus>(a, `${coreBase(a)}/v2/${encodeURIComponent(orderId)}/status`, 'GET');
}

/** Midtrans signs notifications with SHA-512(order_id + status_code + gross_amount + server_key). */
export async function verifySignature(
  a: MidtransAccount,
  n: { order_id: string; status_code: string; gross_amount: string; signature_key: string },
): Promise<boolean> {
  const expected = await sha512Hex(`${n.order_id}${n.status_code}${n.gross_amount}${a.serverKey}`);
  return timingSafeEqual(expected, n.signature_key);
}

/** What a transaction status means for us. */
export function outcome(s: MidtransStatus): 'paid' | 'pending' | 'failed' | 'expired' {
  switch (s.transaction_status) {
    case 'capture':
      return s.fraud_status === 'challenge' ? 'pending' : 'paid';
    case 'settlement':
      return 'paid';
    case 'pending':
      return 'pending';
    case 'expire':
      return 'expired';
    default:
      return 'failed';
  }
}
