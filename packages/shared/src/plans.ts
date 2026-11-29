/**
 * Plans an organizer pays for. Participants never pay Clearmoot anything: the
 * platform takes no cut of a ticket, only the gateway's own fee applies.
 */
export const PLAN_IDS = ['free', 'community', 'pro'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export type PlanLimits = {
  /** Events open for sign-ups at the same time. null = no limit. */
  openEvents: number | null;
  /** Confirmed participants per event. null = no limit. */
  participantsPerEvent: number | null;
  /** Automatic payment through the community's own Midtrans account. */
  autoPayments: boolean;
  /** Down payment now, balance later. */
  deposits: boolean;
  /** CSV export of participants and the report. */
  csvExport: boolean;
  /** Admins besides the owner. */
  extraAdmins: number;
  /** "Made with Clearmoot" line on the public report. */
  showBranding: boolean;
};

export type Plan = {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyIdr: number;
  yearlyIdr: number;
  limits: PlanLimits;
  highlights: string[];
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: "For your community's first meetup.",
    monthlyIdr: 0,
    yearlyIdr: 0,
    limits: {
      openEvents: 1,
      participantsPerEvent: 30,
      autoPayments: false,
      deposits: false,
      csvExport: false,
      extraAdmins: 0,
      showBranding: true,
    },
    highlights: [
      '1 open event, up to 30 participants',
      'Bank transfer with proof of payment',
      'Budget, expenses, and a public report',
      'QR tickets and check-in',
    ],
  },
  community: {
    id: 'community',
    name: 'Community',
    tagline: 'For communities that run events every month.',
    monthlyIdr: 59_000,
    yearlyIdr: 590_000,
    limits: {
      openEvents: null,
      participantsPerEvent: 300,
      autoPayments: true,
      deposits: true,
      csvExport: true,
      extraAdmins: 1,
      showBranding: true,
    },
    highlights: [
      'Unlimited events, 300 participants each',
      'QRIS, e-wallets, and virtual accounts through your own Midtrans',
      'Deposit now, balance later',
      'CSV export of participants and the report',
      '1 extra admin',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    tagline: 'For small event organizers and large communities.',
    monthlyIdr: 149_000,
    yearlyIdr: 1_490_000,
    limits: {
      openEvents: null,
      participantsPerEvent: null,
      autoPayments: true,
      deposits: true,
      csvExport: true,
      extraAdmins: 5,
      showBranding: false,
    },
    highlights: [
      'Everything in Community',
      'Unlimited participants',
      '5 extra admins',
      'Reports without the Clearmoot label',
    ],
  },
};

export const BILLING_PERIODS = ['monthly', 'yearly'] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export function planPrice(plan: PlanId, period: BillingPeriod): number {
  const p = PLANS[plan];
  return period === 'yearly' ? p.yearlyIdr : p.monthlyIdr;
}

/** The plan in force: a paid plan past its end date falls back to Free. */
export function effectivePlan(plan: PlanId, planUntil: number | null, now = Date.now()): PlanId {
  if (plan === 'free') return 'free';
  if (planUntil === null || planUntil < now) return 'free';
  return plan;
}
