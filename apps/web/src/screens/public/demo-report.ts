import { computeReport, type EventReport } from '@clearmoot/shared';

/**
 * Made-up data for the homepage sample report. The summary goes through the
 * same computeReport the server uses, so the sample adds up like a real one.
 */
const PRICE = 150_000;
const PAID_ONLINE = 20; // QRIS, fee 0.7%
const PAID_MANUAL = 4; // bank transfer, no gateway fee
const PARTICIPANTS = PAID_ONLINE + PAID_MANUAL;

const budget = [
  { id: 'b1', label: 'Museum entry and permits', category: 'venue', plannedIdr: 900_000 },
  { id: 'b2', label: 'Lunch and iced tea', category: 'food', plannedIdr: 1_000_000 },
  { id: 'b3', label: 'Shuttle van, half day', category: 'transport', plannedIdr: 700_000 },
  { id: 'b4', label: 'Prints for the mini exhibition', category: 'equipment', plannedIdr: 400_000 },
  { id: 'b5', label: 'Best photo prize', category: 'prizes', plannedIdr: 200_000 },
] as const;

const expenses = [
  {
    id: 'x1',
    budgetItemId: 'b1',
    label: 'Museum entry, 24 people',
    category: 'venue',
    amountIdr: 840_000,
  },
  {
    id: 'x2',
    budgetItemId: 'b2',
    label: 'Lunch boxes, 26 portions',
    category: 'food',
    amountIdr: 1_040_000,
  },
  {
    id: 'x3',
    budgetItemId: 'b3',
    label: 'Van rental and fuel',
    category: 'transport',
    amountIdr: 650_000,
  },
  {
    id: 'x4',
    budgetItemId: 'b4',
    label: 'A3 prints, 20 sheets',
    category: 'equipment',
    amountIdr: 320_000,
  },
  {
    id: 'x5',
    budgetItemId: 'b4',
    label: 'Frames and clips',
    category: 'equipment',
    amountIdr: 120_000,
  },
  {
    id: 'x6',
    budgetItemId: 'b5',
    label: 'Lens voucher for the winner',
    category: 'prizes',
    amountIdr: 250_000,
  },
] as const;

const SPONSOR_LABEL = 'Sponsor: neighbourhood camera shop';
const SPONSOR = 500_000;

const summary = computeReport({
  priceIdr: PRICE,
  confirmedCount: PARTICIPANTS,
  payments: [
    ...Array.from({ length: PAID_ONLINE }, () => ({
      amountIdr: PRICE,
      feeIdr: Math.ceil(PRICE * 0.007),
      feeEstimated: true,
    })),
    ...Array.from({ length: PAID_MANUAL }, () => ({
      amountIdr: PRICE,
      feeIdr: 0,
      feeEstimated: false,
    })),
  ],
  otherIncome: [{ label: SPONSOR_LABEL, amountIdr: SPONSOR }],
  budget: budget.map((b) => ({ ...b })),
  expenses: expenses.map((e) => ({
    budgetItemId: e.budgetItemId,
    category: e.category,
    amountIdr: e.amountIdr,
  })),
});

// Saturday, 12 December 2026, 07:00 WIB.
const STARTS = Date.UTC(2026, 11, 12, 0, 0);

export const DEMO_REPORT: EventReport = {
  event: {
    slug: 'sample',
    title: 'Photo walk in the Old Town',
    venue: 'Fatahillah Square, Jakarta',
    startsAt: STARTS,
    endsAt: STARTS + 6 * 3600_000,
    priceIdr: PRICE,
    status: 'done',
  },
  community: { name: 'Sample Photo Club', slug: 'sample', city: 'Jakarta' },
  published: true,
  note: 'The surplus goes back to each participant by bank transfer within 7 days of the event.',
  showBranding: true,
  confirmedCount: PARTICIPANTS,
  checkedInCount: 22,
  summary,
  income: [
    {
      label: `Tickets ${PARTICIPANTS} × ${PRICE.toLocaleString('en-US')}`,
      amountIdr: summary.ticketIncomeIdr,
      kind: 'tickets',
    },
    { label: SPONSOR_LABEL, amountIdr: SPONSOR, kind: 'sponsor' },
  ],
  expenses: expenses.map((e, i) => ({
    id: e.id,
    label: e.label,
    category: e.category,
    amountIdr: e.amountIdr,
    spentAt: STARTS - (6 - i) * 24 * 3600_000,
    receiptUrl: null,
  })),
  generatedAt: STARTS + 2 * 24 * 3600_000,
};

/** A sample ticket for the homepage hero. Made-up values in the real shape. */
export const DEMO_TICKET = {
  code: '7K2MQ9RT',
  name: 'Dina Pratiwi',
  community: DEMO_REPORT.community.name,
  title: DEMO_REPORT.event.title,
  startsAt: STARTS,
  venue: DEMO_REPORT.event.venue,
  priceIdr: PRICE,
};
