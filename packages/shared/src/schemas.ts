import { z } from 'zod';


const idr = z.number().int().min(0).max(1_000_000_000);
const slug = z
  .string()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens only.');

export const EXPENSE_CATEGORIES = [
  'venue',
  'food',
  'transport',
  'equipment',
  'documentation',
  'prizes',
  'merchandise',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  venue: 'Venue',
  food: 'Food and drinks',
  transport: 'Transport',
  equipment: 'Equipment',
  documentation: 'Photo and video',
  prizes: 'Prizes',
  merchandise: 'Merchandise',
  other: 'Other',
};

export const PAYMENT_MODES = ['free', 'manual', 'midtrans'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const EVENT_STATUSES = ['draft', 'open', 'closed', 'done'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const REGISTRATION_STATUSES = ['pending', 'confirmed', 'waitlist', 'cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'review',
  'paid',
  'rejected',
  'expired',
  'failed',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const communityInput = z.object({
  name: z.string().trim().min(2).max(80),
  slug,
  city: z.string().trim().max(60).optional().default(''),
  bio: z.string().trim().max(280).optional().default(''),
});
export type CommunityInput = z.infer<typeof communityInput>;

export const communitySettingsInput = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(280).optional(),
  /** Shown to participants when they pay by manual transfer. */
  manualPaymentInfo: z.string().trim().max(600).optional(),
  midtransServerKey: z.string().trim().max(120).optional(),
  midtransClientKey: z.string().trim().max(120).optional(),
  midtransProduction: z.boolean().optional(),
});
export type CommunitySettingsInput = z.infer<typeof communitySettingsInput>;

export const budgetItemInput = z.object({
  /** Present when editing a line that already exists, so linked expenses keep it. */
  id: z.string().max(40).optional(),
  label: z.string().trim().min(1).max(80),
  category: z.enum(EXPENSE_CATEGORIES),
  plannedIdr: idr,
});
export type BudgetItemInput = z.infer<typeof budgetItemInput>;

export const eventInput = z
  .object({
    title: z.string().trim().min(3).max(100),
    slug,
    description: z.string().trim().max(4000).default(''),
    venue: z.string().trim().max(160).default(''),
    startsAt: z.number().int(),
    endsAt: z.number().int().nullable().default(null),
    registrationClosesAt: z.number().int().nullable().default(null),
    priceIdr: idr,
    quota: z.number().int().min(1).max(10_000).nullable().default(null),
    paymentMode: z.enum(PAYMENT_MODES),
    /** DP amount. null = pay in full. */
    depositIdr: idr.nullable().default(null),
    balanceDueAt: z.number().int().nullable().default(null),
    budget: z.array(budgetItemInput).max(50).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.paymentMode === 'free' && v.priceIdr !== 0)
      ctx.addIssue({ code: 'custom', path: ['priceIdr'], message: 'A free event costs Rp0.' });
    if (v.paymentMode !== 'free' && v.priceIdr < 1_000)
      ctx.addIssue({ code: 'custom', path: ['priceIdr'], message: 'At least Rp1,000.' });
    if (v.depositIdr !== null && (v.depositIdr <= 0 || v.depositIdr >= v.priceIdr))
      ctx.addIssue({
        code: 'custom',
        path: ['depositIdr'],
        message: 'The deposit must be more than Rp0 and less than the price.',
      });
    if (v.endsAt !== null && v.endsAt < v.startsAt)
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'The event ends before it starts.' });
  });
export type EventInput = z.input<typeof eventInput>;

export const eventStatusInput = z.object({ status: z.enum(EVENT_STATUSES) });

export const registerInput = z.object({
  name: z.string().trim().min(2).max(80),
  /** Indonesian WhatsApp number, normalised to 62… on the server. */
  phone: z
    .string()
    .trim()
    .regex(/^(\+?62|0)8[0-9]{7,12}$/, 'Enter a valid Indonesian WhatsApp number.'),
  email: z.union([z.literal(''), z.string().trim().email()]).default(''),
  note: z.string().trim().max(280).default(''),
});
export type RegisterInput = z.input<typeof registerInput>;

export const expenseInput = z.object({
  label: z.string().trim().min(1).max(120),
  category: z.enum(EXPENSE_CATEGORIES),
  amountIdr: idr.refine((n) => n > 0, 'Must be more than Rp0.'),
  spentAt: z.number().int(),
  budgetItemId: z.string().nullable().default(null),
  note: z.string().trim().max(280).default(''),
});
export type ExpenseInput = z.input<typeof expenseInput>;

export const incomeInput = z.object({
  label: z.string().trim().min(1).max(120),
  source: z.enum(['sponsor', 'donation', 'treasury', 'other']),
  amountIdr: idr.refine((n) => n > 0, 'Must be more than Rp0.'),
});
export type IncomeInput = z.input<typeof incomeInput>;

export const manualPaymentInput = z.object({
  amountIdr: idr.refine((n) => n > 0, 'Must be more than Rp0.'),
  note: z.string().trim().max(200).default(''),
});

export const reportPublishInput = z.object({
  published: z.boolean(),
  note: z.string().trim().max(1200).default(''),
});

export const checkoutInput = z.object({
  plan: z.enum(['community', 'pro']),
  period: z.enum(['monthly', 'yearly']),
});

/** "0812…" or "+62812…" → "62812…". */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export const memberInviteInput = z.object({ email: z.string().trim().toLowerCase().email() });
