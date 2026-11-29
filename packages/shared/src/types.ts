import type { PlanId } from './plans';
import type { ReportSummary } from './report';
import type {
  EventStatus,
  ExpenseCategory,
  PaymentMode,
  PaymentStatus,
  RegistrationStatus,
} from './schemas';

/** Timestamps cross the wire as epoch milliseconds. */
export type Millis = number;

export type Me = {
  user: { id: string; name: string; email: string };
  community: CommunitySummary | null;
};

export type CommunitySummary = {
  id: string;
  slug: string;
  name: string;
  city: string;
  bio: string;
  role: 'owner' | 'admin';
  plan: PlanId;
  /** The plan in force today (a lapsed paid plan reads as free). */
  effectivePlan: PlanId;
  planUntil: Millis | null;
  manualPaymentInfo: string;
  midtransConnected: boolean;
  midtransClientKey: string;
  midtransProduction: boolean;
};

export type BudgetItem = {
  id: string;
  label: string;
  category: ExpenseCategory;
  plannedIdr: number;
};

export type EventSummary = {
  id: string;
  slug: string;
  title: string;
  venue: string;
  startsAt: Millis;
  endsAt: Millis | null;
  status: EventStatus;
  paymentMode: PaymentMode;
  priceIdr: number;
  quota: number | null;
  confirmedCount: number;
  pendingCount: number;
  waitlistCount: number;
  collectedIdr: number;
  reportPublished: boolean;
};

export type EventDetail = EventSummary & {
  description: string;
  registrationClosesAt: Millis | null;
  depositIdr: number | null;
  balanceDueAt: Millis | null;
  reportNote: string;
  budget: BudgetItem[];
  createdAt: Millis;
};

export type PaymentRow = {
  id: string;
  orderId: string;
  method: 'midtrans' | 'manual' | 'proof';
  kind: 'full' | 'deposit' | 'balance';
  amountIdr: number;
  feeIdr: number;
  feeEstimated: boolean;
  status: PaymentStatus;
  paymentType: string | null;
  hasProof: boolean;
  note: string;
  paidAt: Millis | null;
  createdAt: Millis;
};

export type RegistrationRow = {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  note: string;
  status: RegistrationStatus;
  paidIdr: number;
  dueIdr: number;
  checkedInAt: Millis | null;
  createdAt: Millis;
  payments: PaymentRow[];
};

export type ExpenseRow = {
  id: string;
  label: string;
  category: ExpenseCategory;
  amountIdr: number;
  spentAt: Millis;
  budgetItemId: string | null;
  note: string;
  hasReceipt: boolean;
  createdAt: Millis;
};

export type IncomeRow = {
  id: string;
  label: string;
  source: 'sponsor' | 'donation' | 'treasury' | 'other';
  amountIdr: number;
  createdAt: Millis;
};

/** What the organizer sees on the Report tab and what the public page shows. */
export type EventReport = {
  event: {
    slug: string;
    title: string;
    venue: string;
    startsAt: Millis;
    endsAt: Millis | null;
    priceIdr: number;
    status: EventStatus;
  };
  community: { name: string; slug: string; city: string };
  published: boolean;
  note: string;
  showBranding: boolean;
  confirmedCount: number;
  checkedInCount: number;
  summary: ReportSummary;
  income: {
    label: string;
    amountIdr: number;
    kind: 'tickets' | 'sponsor' | 'donation' | 'treasury' | 'other';
  }[];
  expenses: {
    id: string;
    label: string;
    category: ExpenseCategory;
    amountIdr: number;
    spentAt: Millis;
    /** URL of the receipt photo when one was uploaded. */
    receiptUrl: string | null;
  }[];
  generatedAt: Millis;
};

/** The public event page. */
export type PublicEvent = {
  slug: string;
  title: string;
  description: string;
  venue: string;
  startsAt: Millis;
  endsAt: Millis | null;
  registrationClosesAt: Millis | null;
  priceIdr: number;
  depositIdr: number | null;
  balanceDueAt: Millis | null;
  paymentMode: PaymentMode;
  quota: number | null;
  seatsLeft: number | null;
  /** open | full (waitlist only) | closed */
  availability: 'open' | 'full' | 'closed';
  reportPublished: boolean;
  community: { name: string; slug: string; city: string };
};

export type RegisterResult = {
  code: string;
  status: RegistrationStatus;
  /** Present when the participant should pay through Midtrans now. */
  redirectUrl: string | null;
};

/** A participant's ticket, opened by its code. */
export type Ticket = {
  code: string;
  name: string;
  status: RegistrationStatus;
  paidIdr: number;
  dueIdr: number;
  checkedInAt: Millis | null;
  /** The latest manual-transfer proof waiting for the organizer. */
  proofPending: boolean;
  canPayOnline: boolean;
  manualPaymentInfo: string;
  event: {
    slug: string;
    title: string;
    venue: string;
    startsAt: Millis;
    priceIdr: number;
    depositIdr: number | null;
    balanceDueAt: Millis | null;
    paymentMode: PaymentMode;
  };
  community: { name: string; slug: string };
};

export type BillingOrder = {
  orderId: string;
  plan: PlanId;
  period: 'monthly' | 'yearly';
  amountIdr: number;
  status: 'pending' | 'paid' | 'failed' | 'expired';
  createdAt: Millis;
  paidAt: Millis | null;
};

export type BillingState = {
  plan: PlanId;
  effectivePlan: PlanId;
  planUntil: Millis | null;
  orders: BillingOrder[];
  /** False when the platform's Midtrans key is not configured (local dev without keys). */
  checkoutAvailable: boolean;
};

export type ApiError = { error: string; message?: string; issues?: unknown };

export type MemberRow = {
  userId: string;
  name: string;
  email: string;
  role: 'owner' | 'admin';
  createdAt: Millis;
};

/** `/api/public/communities/:slug` */
export type PublicCommunity = {
  community: { name: string; slug: string; city: string; bio: string };
  events: PublicEvent[];
};
