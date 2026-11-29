/**
 * The public report: one deterministic view of an event's
 * money. Every total is a sum of rows the organizer can see and explain.
 */
export type ReportInput = {
  priceIdr: number;
  confirmedCount: number;
  payments: { amountIdr: number; feeIdr: number; feeEstimated: boolean }[];
  otherIncome: { label: string; amountIdr: number }[];
  budget: { id: string; label: string; category: string; plannedIdr: number }[];
  expenses: { budgetItemId: string | null; category: string; amountIdr: number }[];
};

export type BudgetLine = {
  id: string | null;
  label: string;
  category: string;
  plannedIdr: number;
  actualIdr: number;
  /** actual - planned; positive means over budget. */
  varianceIdr: number;
};

export type ReportSummary = {
  ticketIncomeIdr: number;
  otherIncomeIdr: number;
  totalIncomeIdr: number;
  gatewayFeesIdr: number;
  feesAreEstimated: boolean;
  totalExpenseIdr: number;
  plannedExpenseIdr: number;
  /** income - fees - expenses. */
  balanceIdr: number;
  outcome: 'surplus' | 'deficit' | 'even';
  /** Balance split per confirmed participant, rounded toward zero to the rupiah. */
  perParticipantIdr: number;
  budgetLines: BudgetLine[];
};

export function computeReport(input: ReportInput): ReportSummary {
  const ticketIncomeIdr = sum(input.payments.map((p) => p.amountIdr));
  const otherIncomeIdr = sum(input.otherIncome.map((i) => i.amountIdr));
  const gatewayFeesIdr = sum(input.payments.map((p) => p.feeIdr));
  const feesAreEstimated = input.payments.some((p) => p.feeEstimated && p.feeIdr > 0);
  const totalExpenseIdr = sum(input.expenses.map((e) => e.amountIdr));
  const plannedExpenseIdr = sum(input.budget.map((b) => b.plannedIdr));
  const totalIncomeIdr = ticketIncomeIdr + otherIncomeIdr;
  const balanceIdr = totalIncomeIdr - gatewayFeesIdr - totalExpenseIdr;

  const lines: BudgetLine[] = input.budget.map((b) => {
    const actualIdr = sum(
      input.expenses.filter((e) => e.budgetItemId === b.id).map((e) => e.amountIdr),
    );
    return { ...b, actualIdr, varianceIdr: actualIdr - b.plannedIdr };
  });
  const unplanned = input.expenses.filter(
    (e) => e.budgetItemId === null || !input.budget.some((b) => b.id === e.budgetItemId),
  );
  if (unplanned.length > 0) {
    const actualIdr = sum(unplanned.map((e) => e.amountIdr));
    lines.push({
      id: null,
      label: 'Outside the budget',
      category: 'other',
      plannedIdr: 0,
      actualIdr,
      varianceIdr: actualIdr,
    });
  }

  const perParticipantIdr =
    input.confirmedCount > 0 ? Math.trunc(balanceIdr / input.confirmedCount) : 0;

  return {
    ticketIncomeIdr,
    otherIncomeIdr,
    totalIncomeIdr,
    gatewayFeesIdr,
    feesAreEstimated,
    totalExpenseIdr,
    plannedExpenseIdr,
    balanceIdr,
    outcome: balanceIdr > 0 ? 'surplus' : balanceIdr < 0 ? 'deficit' : 'even',
    perParticipantIdr,
    budgetLines: lines,
  };
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
