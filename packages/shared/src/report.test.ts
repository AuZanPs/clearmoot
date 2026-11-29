import { describe, expect, it } from 'vitest';
import { computeReport } from './report';

describe('computeReport', () => {
  it('splits a surplus per confirmed participant and groups unplanned spend', () => {
    const r = computeReport({
      priceIdr: 150_000,
      confirmedCount: 10,
      payments: Array.from({ length: 10 }, () => ({
        amountIdr: 150_000,
        feeIdr: 1_050,
        feeEstimated: true,
      })),
      otherIncome: [{ label: 'Coffee sponsor', amountIdr: 200_000 }],
      budget: [
        { id: 'b1', label: 'Villa rental', category: 'venue', plannedIdr: 1_000_000 },
        { id: 'b2', label: 'Meals', category: 'food', plannedIdr: 400_000 },
      ],
      expenses: [
        { budgetItemId: 'b1', category: 'venue', amountIdr: 1_000_000 },
        { budgetItemId: 'b2', category: 'food', amountIdr: 450_000 },
        { budgetItemId: null, category: 'other', amountIdr: 50_000 },
      ],
    });
    expect(r.totalIncomeIdr).toBe(1_700_000);
    expect(r.gatewayFeesIdr).toBe(10_500);
    expect(r.feesAreEstimated).toBe(true);
    expect(r.totalExpenseIdr).toBe(1_500_000);
    expect(r.balanceIdr).toBe(189_500);
    expect(r.outcome).toBe('surplus');
    expect(r.perParticipantIdr).toBe(18_950);
    expect(r.budgetLines).toHaveLength(3);
    expect(r.budgetLines[1]?.varianceIdr).toBe(50_000);
    expect(r.budgetLines[2]?.label).toBe('Outside the budget');
  });

  it('reports a deficit and never divides by zero', () => {
    const r = computeReport({
      priceIdr: 0,
      confirmedCount: 0,
      payments: [],
      otherIncome: [],
      budget: [],
      expenses: [{ budgetItemId: null, category: 'food', amountIdr: 100_000 }],
    });
    expect(r.outcome).toBe('deficit');
    expect(r.balanceIdr).toBe(-100_000);
    expect(r.perParticipantIdr).toBe(0);
  });
});
