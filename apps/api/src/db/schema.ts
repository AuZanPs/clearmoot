/**
 * D1 (SQLite) schema. Money is integer rupiah; time is epoch milliseconds.
 * The four auth tables follow Better Auth's shapes under plural names.
 */
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { createId } from '@paralleldrive/cuid2';

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => createId());
const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
const NOW_MS = sql`(unixepoch('subsec') * 1000)`;

// ─── auth ─────────────────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: id(),
  email: text('email').unique().notNull(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  name: text('name').notNull().default(''),
  image: text('image'),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: ts('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    idToken: text('id_token'),
    password: text('password'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const verifications = sqliteTable('verifications', {
  id: id(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

// ─── communities ──────────────────────────────────────────────────────────
export const communities = sqliteTable('communities', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  city: text('city').notNull().default(''),
  bio: text('bio').notNull().default(''),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  plan: text('plan', { enum: ['free', 'community', 'pro'] })
    .notNull()
    .default('free'),
  planUntil: ts('plan_until'),
  manualPaymentInfo: text('manual_payment_info').notNull().default(''),
  /** AES-GCM ciphertext of the community's own Midtrans server key. */
  midtransServerKeyEnc: text('midtrans_server_key_enc'),
  midtransClientKey: text('midtrans_client_key').notNull().default(''),
  midtransProduction: integer('midtrans_production', { mode: 'boolean' }).notNull().default(false),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

export const members = sqliteTable(
  'members',
  {
    communityId: text('community_id')
      .notNull()
      .references(() => communities.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'admin'] }).notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    uniqueIndex('members_pk').on(t.communityId, t.userId),
    index('members_user_idx').on(t.userId),
  ],
);

// ─── events ───────────────────────────────────────────────────────────────
export const events = sqliteTable(
  'events',
  {
    id: id(),
    communityId: text('community_id')
      .notNull()
      .references(() => communities.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    venue: text('venue').notNull().default(''),
    startsAt: ts('starts_at').notNull(),
    endsAt: ts('ends_at'),
    registrationClosesAt: ts('registration_closes_at'),
    priceIdr: integer('price_idr').notNull().default(0),
    quota: integer('quota'),
    paymentMode: text('payment_mode', { enum: ['free', 'manual', 'midtrans'] }).notNull(),
    depositIdr: integer('deposit_idr'),
    balanceDueAt: ts('balance_due_at'),
    status: text('status', { enum: ['draft', 'open', 'closed', 'done'] })
      .notNull()
      .default('draft'),
    reportPublished: integer('report_published', { mode: 'boolean' }).notNull().default(false),
    reportNote: text('report_note').notNull().default(''),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('events_community_idx').on(t.communityId, t.startsAt)],
);

export const budgetItems = sqliteTable(
  'budget_items',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    category: text('category').notNull(),
    plannedIdr: integer('planned_idr').notNull(),
    position: integer('position').notNull().default(0),
  },
  (t) => [index('budget_event_idx').on(t.eventId)],
);

// ─── participants and money ───────────────────────────────────────────────
export const registrations = sqliteTable(
  'registrations',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    /** The ticket code: short, unambiguous, and the participant's only key. */
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().default(''),
    note: text('note').notNull().default(''),
    status: text('status', { enum: ['pending', 'confirmed', 'waitlist', 'cancelled'] }).notNull(),
    paidIdr: integer('paid_idr').notNull().default(0),
    checkedInAt: ts('checked_in_at'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('registrations_event_idx').on(t.eventId, t.status)],
);

export const payments = sqliteTable(
  'payments',
  {
    id: id(),
    registrationId: text('registration_id')
      .notNull()
      .references(() => registrations.id, { onDelete: 'cascade' }),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    orderId: text('order_id').notNull().unique(),
    method: text('method', { enum: ['midtrans', 'manual', 'proof'] }).notNull(),
    kind: text('kind', { enum: ['full', 'deposit', 'balance'] }).notNull(),
    amountIdr: integer('amount_idr').notNull(),
    feeIdr: integer('fee_idr').notNull().default(0),
    feeEstimated: integer('fee_estimated', { mode: 'boolean' }).notNull().default(false),
    status: text('status', {
      enum: ['pending', 'review', 'paid', 'rejected', 'expired', 'failed'],
    }).notNull(),
    paymentType: text('payment_type'),
    providerRef: text('provider_ref'),
    redirectUrl: text('redirect_url'),
    proofKey: text('proof_key'),
    note: text('note').notNull().default(''),
    paidAt: ts('paid_at'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('payments_registration_idx').on(t.registrationId),
    index('payments_event_idx').on(t.eventId, t.status),
  ],
);

export const expenses = sqliteTable(
  'expenses',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    budgetItemId: text('budget_item_id').references(() => budgetItems.id, {
      onDelete: 'set null',
    }),
    label: text('label').notNull(),
    category: text('category').notNull(),
    amountIdr: integer('amount_idr').notNull(),
    spentAt: ts('spent_at').notNull(),
    note: text('note').notNull().default(''),
    receiptKey: text('receipt_key'),
    createdBy: text('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('expenses_event_idx').on(t.eventId)],
);

export const incomes = sqliteTable(
  'incomes',
  {
    id: id(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    source: text('source', { enum: ['sponsor', 'donation', 'treasury', 'other'] }).notNull(),
    amountIdr: integer('amount_idr').notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('incomes_event_idx').on(t.eventId)],
);

// ─── the organizer's own subscription ─────────────────────────────────────
export const billingOrders = sqliteTable(
  'billing_orders',
  {
    id: id(),
    communityId: text('community_id')
      .notNull()
      .references(() => communities.id, { onDelete: 'cascade' }),
    orderId: text('order_id').notNull().unique(),
    plan: text('plan', { enum: ['community', 'pro'] }).notNull(),
    period: text('period', { enum: ['monthly', 'yearly'] }).notNull(),
    amountIdr: integer('amount_idr').notNull(),
    status: text('status', { enum: ['pending', 'paid', 'failed', 'expired'] })
      .notNull()
      .default('pending'),
    redirectUrl: text('redirect_url'),
    paidAt: ts('paid_at'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('billing_community_idx').on(t.communityId)],
);

// ─── fixed-window rate limits (public sign-up, payment, uploads, auth) ────
export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
});
