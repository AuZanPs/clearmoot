#!/usr/bin/env node
/**
 * End-to-end check against a running local Worker (`pnpm dev:api` after
 * `pnpm db:migrate:local`). Walks the whole organizer and participant loop on
 * the free plan and asserts every step. Run: `node scripts/smoke.mjs`.
 */
const BASE = process.env.API ?? 'http://localhost:8787';
const ORIGIN = process.env.ORIGIN ?? BASE;
const run = Date.now().toString(36);
let cookie = '';
let passed = 0;

async function call(method, path, body, { auth = true, form } = {}) {
  const headers = { Origin: ORIGIN, 'cf-connecting-ip': `10.0.${run.length}.${Math.floor(Math.random() * 250)}` };
  if (auth && cookie) headers.Cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* CSV and files stay text */
  }
  return { status: res.status, data };
}

function check(label, cond, detail) {
  if (!cond) {
    console.error(`✗ ${label}`, detail ?? '');
    process.exit(1);
  }
  passed += 1;
  console.log(`✓ ${label}`);
}

const week = Date.now() + 7 * 86400_000;

let r = await call('POST', '/auth/sign-up/email', {
  name: 'Test Organizer',
  email: `organizer-${run}@example.com`,
  password: 'test-secret-123',
});
check('organizer signs up', r.status === 200, r.data);

r = await call('POST', '/communities', { name: 'Test Community', slug: `test-${run}`, city: 'Jakarta' });
check('community created on Free', r.status === 201 && r.data.effectivePlan === 'free', r.data);

r = await call('PATCH', '/community', { manualPaymentInfo: 'BCA 000 for Test Organizer' });
check('manual transfer info saved', r.data.manualPaymentInfo === 'BCA 000 for Test Organizer');

r = await call('POST', '/events', {
  title: 'Test Meetup',
  slug: `meetup-${run}`,
  startsAt: week,
  priceIdr: 50_000,
  quota: 2,
  paymentMode: 'manual',
  budget: [{ label: 'Food', category: 'food', plannedIdr: 60_000 }],
});
check('event created as draft', r.status === 201 && r.data.status === 'draft', r.data);
const event = r.data;

r = await call('POST', '/events', { title: 'Auto Pay', slug: `auto-${run}`, startsAt: week, priceIdr: 50_000, paymentMode: 'midtrans' });
check('Midtrans is a paid feature', r.status === 403 && r.data.error === 'plan_limit', r.data);

r = await call('GET', `/public/events/${event.slug}`, undefined, { auth: false });
check('draft is hidden from the public', r.status === 404);

r = await call('POST', `/events/${event.id}/status`, { status: 'open' });
check('registration opens', r.data.status === 'open');

r = await call('POST', `/public/events/${event.slug}/register`, { name: 'Participant One', phone: '081200000001' }, { auth: false });
check('participant registers', r.status === 201 && r.data.status === 'pending', r.data);
const one = r.data.code;

r = await call('POST', `/public/events/${event.slug}/register`, { name: 'Participant One', phone: '+6281200000001' }, { auth: false });
check('same number gets the same ticket', r.data.code === one);

r = await call('POST', `/public/events/${event.slug}/register`, { name: 'Participant Two', phone: '081200000002' }, { auth: false });
const two = r.data.code;
r = await call('POST', `/public/events/${event.slug}/register`, { name: 'Participant Three', phone: '081200000003' }, { auth: false });
check('a full event takes a waitlist', r.data.status === 'waitlist', r.data);

const form = new FormData();
form.set('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'proof.png');
form.set('amountIdr', '50000');
r = await call('POST', `/public/tickets/${one}/proof`, undefined, { auth: false, form });
check('transfer proof uploaded', r.status === 200 && r.data.proofPending === true, r.data);

r = await call('GET', `/events/${event.id}/registrations`);
const reg = r.data.find((x) => x.code === one);
const proof = reg.payments.find((p) => p.status === 'review');
check('organizer sees the proof to review', Boolean(proof?.hasProof));

r = await call('POST', `/payments/${proof.id}/approve`);
check('approval confirms the seat', r.data.status === 'confirmed' && r.data.paidIdr === 50_000, r.data);

const regTwo = (await call('GET', `/events/${event.id}/registrations`)).data.find((x) => x.code === two);
r = await call('POST', `/registrations/${regTwo.id}/payments`, { amountIdr: 50_000, note: 'Cash' });
check('cash payment recorded', r.data.status === 'confirmed');

r = await call('POST', `/events/${event.id}/checkin`, { code: one.toLowerCase() });
check('check-in by code', r.status === 200 && r.data.checkedInAt !== null, r.data);

r = await call('POST', `/events/${event.id}/expenses`, {
  label: 'Coffee and bread',
  category: 'food',
  amountIdr: 70_000,
  spentAt: Date.now(),
  budgetItemId: event.budget[0].id,
});
check('expense logged against the budget', r.status === 201, r.data);

r = await call('POST', `/events/${event.id}/incomes`, { label: 'Coffee shop', source: 'sponsor', amountIdr: 20_000 });
check('sponsor income logged', r.status === 201);

r = await call('GET', `/events/${event.id}/report`);
const s = r.data.summary;
check('report adds up', s.totalIncomeIdr === 120_000 && s.totalExpenseIdr === 70_000 && s.balanceIdr === 50_000 && s.perParticipantIdr === 25_000, s);
check('budget variance shown', s.budgetLines[0].varianceIdr === 10_000, s.budgetLines);

r = await call('GET', `/public/events/${event.slug}/report`, undefined, { auth: false });
check('unpublished report stays private', r.status === 404);
await call('POST', `/events/${event.id}/report`, { published: true, note: 'Leftover goes to the treasury.' });
r = await call('GET', `/public/events/${event.slug}/report`, undefined, { auth: false });
check('published report is public', r.status === 200 && r.data.summary.balanceIdr === 50_000);

r = await call('POST', `/events/${event.id}/duplicate`);
check('event copied as a draft with its budget', r.status === 201 && r.data.status === 'draft' && r.data.budget.length === 1, r.data);

r = await call('POST', '/community/members', { email: 'nobody@example.com' });
check('extra admins are a paid feature', r.status === 403 && r.data.error === 'plan_limit', r.data);

r = await call('GET', `/events/${event.id}/export.csv`);
check('CSV export is a paid feature', r.status === 403);

const saved = cookie;
cookie = '';
r = await call('GET', '/events', undefined, { auth: false });
check('organizer routes need a session', r.status === 401);
cookie = saved;

r = await fetch(`${BASE}/api/events/${event.id}/status`, {
  method: 'POST',
  headers: { Cookie: cookie, Origin: 'https://evil.example', 'Content-Type': 'application/json' },
  body: JSON.stringify({ status: 'done' }),
});
check('writes from another origin are refused', r.status === 403);

console.log(`\n${passed} checks passed.`);
