import { and, eq } from 'drizzle-orm';
import { PLANS, computeReport, type EventReport, type ExpenseCategory } from '@clearmoot/shared';
import type { Db } from '../db';
import { schema } from '../db';
import { ms, planOf } from './core';

type Event = typeof schema.events.$inferSelect;
type Community = typeof schema.communities.$inferSelect;

const SOURCE_LABEL = {
  sponsor: 'Sponsor',
  donation: 'Donation',
  treasury: 'Community treasury',
  other: 'Other',
} as const;

/** The public report for one event, built from rows only: nothing here is stored or guessed. */
export async function buildReport(
  db: Db,
  event: Event,
  community: Community,
): Promise<EventReport> {
  const [regs, paid, budget, expenses, incomes] = await Promise.all([
    db.select().from(schema.registrations).where(eq(schema.registrations.eventId, event.id)),
    db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.eventId, event.id), eq(schema.payments.status, 'paid'))),
    db
      .select()
      .from(schema.budgetItems)
      .where(eq(schema.budgetItems.eventId, event.id))
      .orderBy(schema.budgetItems.position),
    db
      .select()
      .from(schema.expenses)
      .where(eq(schema.expenses.eventId, event.id))
      .orderBy(schema.expenses.spentAt),
    db.select().from(schema.incomes).where(eq(schema.incomes.eventId, event.id)),
  ]);
  const confirmed = regs.filter((r) => r.status === 'confirmed');
  const summary = computeReport({
    priceIdr: event.priceIdr,
    confirmedCount: confirmed.length,
    payments: paid.map((p) => ({
      amountIdr: p.amountIdr,
      feeIdr: p.feeIdr,
      feeEstimated: p.feeEstimated,
    })),
    otherIncome: incomes.map((i) => ({ label: i.label, amountIdr: i.amountIdr })),
    budget: budget.map((b) => ({
      id: b.id,
      label: b.label,
      category: b.category,
      plannedIdr: b.plannedIdr,
    })),
    expenses: expenses.map((e) => ({
      budgetItemId: e.budgetItemId,
      category: e.category,
      amountIdr: e.amountIdr,
    })),
  });

  const ticketIncome = paid.reduce((a, p) => a + p.amountIdr, 0);
  const income: EventReport['income'] = [];
  if (ticketIncome > 0 || event.priceIdr > 0) {
    income.push({
      label: `Participant tickets (${confirmed.length} ${confirmed.length === 1 ? 'person' : 'people'})`,
      amountIdr: ticketIncome,
      kind: 'tickets',
    });
  }
  for (const i of incomes) {
    income.push({
      label: `${SOURCE_LABEL[i.source]}: ${i.label}`,
      amountIdr: i.amountIdr,
      kind: i.source,
    });
  }

  return {
    event: {
      slug: event.slug,
      title: event.title,
      venue: event.venue,
      startsAt: event.startsAt.getTime(),
      endsAt: ms(event.endsAt),
      priceIdr: event.priceIdr,
      status: event.status,
    },
    community: { name: community.name, slug: community.slug, city: community.city },
    published: event.reportPublished,
    note: event.reportNote,
    showBranding: PLANS[planOf(community)].limits.showBranding,
    confirmedCount: confirmed.length,
    checkedInCount: confirmed.filter((r) => r.checkedInAt !== null).length,
    summary,
    income,
    expenses: expenses.map((e) => ({
      id: e.id,
      label: e.label,
      category: e.category as ExpenseCategory,
      amountIdr: e.amountIdr,
      spentAt: e.spentAt.getTime(),
      receiptUrl: e.receiptKey ? `/api/files/receipt/${e.id}` : null,
    })),
    generatedAt: Date.now(),
  };
}
