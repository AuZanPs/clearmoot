import { describe, expect, it } from 'vitest';
import { outcome, verifySignature } from '../src/lib/midtrans';
import { decryptSecret, encryptSecret, sha512Hex, ticketCode } from '../src/lib/crypto';

const account = { serverKey: 'SB-Mid-server-test', production: false };

describe('midtrans', () => {
  it('accepts a correctly signed notification and rejects a forged one', async () => {
    const n = { order_id: 'TR-ABCD2345-1', status_code: '200', gross_amount: '75000.00' };
    const signature_key = await sha512Hex(
      `${n.order_id}${n.status_code}${n.gross_amount}${account.serverKey}`,
    );
    expect(await verifySignature(account, { ...n, signature_key })).toBe(true);
    expect(await verifySignature(account, { ...n, gross_amount: '1.00', signature_key })).toBe(
      false,
    );
  });

  it('maps transaction states', () => {
    expect(outcome({ order_id: 'x', transaction_status: 'settlement' })).toBe('paid');
    expect(outcome({ order_id: 'x', transaction_status: 'capture', fraud_status: 'accept' })).toBe(
      'paid',
    );
    expect(
      outcome({ order_id: 'x', transaction_status: 'capture', fraud_status: 'challenge' }),
    ).toBe('pending');
    expect(outcome({ order_id: 'x', transaction_status: 'expire' })).toBe('expired');
    expect(outcome({ order_id: 'x', transaction_status: 'deny' })).toBe('failed');
  });
});

describe('crypto', () => {
  it('round-trips a community key and never stores it in the clear', async () => {
    const secret = 'a-data-key-that-is-at-least-32-characters';
    const sealed = await encryptSecret(secret, 'SB-Mid-server-abc');
    expect(sealed).not.toContain('SB-Mid');
    expect(await decryptSecret(secret, sealed)).toBe('SB-Mid-server-abc');
  });

  it('makes unambiguous ticket codes', () => {
    for (let i = 0; i < 200; i += 1) expect(ticketCode()).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
  });
});
