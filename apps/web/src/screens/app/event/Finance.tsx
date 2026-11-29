import { useState, type ChangeEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  type BudgetLine,
  type EventDetail,
  type ExpenseCategory,
  type ExpenseRow,
  type IncomeRow,
} from '@clearmoot/shared';
import { api, fieldErrors } from '../../../lib/api';
import { formatDateShort, formatIdr } from '../../../lib/format';
import { AddIcon, CoinsIcon, DeleteIcon, ReceiptIcon, UploadIcon } from '../../../components/icons';
import {
  Button,
  Dialog,
  MoneyField,
  Notice,
  Progress,
  SelectField,
  TextField,
} from '../../../components/ui';
import { EmptyState, plural, RetryState, SkeletonList, useToast } from '../kit';
import { useExpenses, useIncomes, useMoneyChanged, useReport } from './queries';
import {
  ConfirmDialog,
  describeError,
  ErrorNotice,
  fromDateInput,
  INCOME_LABELS,
  INCOME_SOURCES,
  todayJakarta,
} from './shared';

export function Finance({ event }: { event: EventDetail }) {
  return (
    <div className="flex flex-col gap-12">
      <BudgetOverview event={event} />
      <Expenses event={event} />
      <Incomes event={event} />
    </div>
  );
}

function SectionHead({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="org-section-head">
      <div>
        <h2 id={id} className="section-title">
          {title}
        </h2>
        {children ? <p className="small muted">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}

/* ─── Budget against actual ────────────────────────────────────── */

function BudgetOverview({ event }: { event: EventDetail }) {
  const report = useReport(event.id);
  const lines = report.data?.summary.budgetLines ?? [];
  const s = report.data?.summary;

  return (
    <section aria-labelledby="fin-budget">
      <SectionHead id="fin-budget" title="Budget against actual">
        What you planned for each line, next to what was really spent.
      </SectionHead>
      {report.isPending ? (
        <SkeletonList rows={3} label="Loading budget" />
      ) : report.isError ? (
        <RetryState onRetry={() => report.refetch()} retrying={report.isFetching}>
          <ErrorNotice error={report.error} />
        </RetryState>
      ) : lines.length === 0 ? (
        <EmptyState
          icon={<CoinsIcon />}
          title="No budget yet"
          action={
            <Link to={`/app/events/${event.id}/edit#sec-budget`} className="button button--secondary">
              Add a budget
            </Link>
          }
        >
          <p>Plan your costs in the event settings so every expense can be matched to a line.</p>
        </EmptyState>
      ) : (
        <div className="org-list">
          {lines.map((l) => (
            <BudgetLineRow key={l.id ?? 'unplanned'} line={l} />
          ))}
          {s ? (
            <div className="org-list__foot">
              <span>Total</span>
              <span className="org-num">
                {formatIdr(s.totalExpenseIdr)}
                <span className="muted" style={{ fontWeight: 400 }}>
                  {' '}
                  of {formatIdr(s.plannedExpenseIdr)}
                </span>
              </span>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function BudgetLineRow({ line: l }: { line: BudgetLine }) {
  const over = l.varianceIdr > 0;
  const planned = l.plannedIdr > 0;
  return (
    <div className="org-budget-row" data-over={(planned && over) || undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="org-row__title" style={{ whiteSpace: 'normal' }}>
            {l.label}
          </div>
          <div className="org-row__meta">
            {l.id === null
              ? 'Expenses not matched to a budget line'
              : (CATEGORY_LABELS[l.category as ExpenseCategory] ?? l.category)}
          </div>
        </div>
        <div className="org-num" style={{ textAlign: 'right', flex: 'none' }}>
          <div>
            <span style={{ fontWeight: 600 }}>{formatIdr(l.actualIdr)}</span>
            {planned ? <span className="muted"> of {formatIdr(l.plannedIdr)}</span> : null}
          </div>
          {planned ? (
            <div className={`small ${over ? 'org-tone-error' : 'muted'}`}>
              {over
                ? `${formatIdr(l.varianceIdr)} over`
                : l.varianceIdr === 0
                  ? 'On budget'
                  : `${formatIdr(-l.varianceIdr)} left`}
            </div>
          ) : null}
        </div>
      </div>
      {planned ? <Progress value={l.actualIdr} max={l.plannedIdr} /> : null}
    </div>
  );
}

/* ─── Expenses ─────────────────────────────────────────────────── */

function Expenses({ event }: { event: EventDetail }) {
  const expenses = useExpenses(event.id);
  const changed = useMoneyChanged(event.id);
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseRow | null>(null);
  const [version, setVersion] = useState<Record<string, number>>({});

  const upload = useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.append('file', file);
      return api.upload<ExpenseRow>(`/expenses/${id}/receipt`, form);
    },
    onSuccess: (row) => {
      setVersion((v) => ({ ...v, [row.id]: Date.now() }));
      changed('expenses');
      toast(`Receipt added to ${row.label}.`);
    },
    onError: (error) =>
      toast({ message: `Receipt not uploaded. ${describeError(error)}`, tone: 'error' }),
  });

  const remove = useMutation({
    mutationFn: (row: ExpenseRow) => api.del<{ ok: boolean }>(`/expenses/${row.id}`),
    onSuccess: (_, row) => {
      changed('expenses');
      setDeleting(null);
      toast(`Deleted ${row.label}.`);
    },
  });

  const rows = [...(expenses.data ?? [])].sort((a, b) => b.spentAt - a.spentAt);
  const total = rows.reduce((a, r) => a + r.amountIdr, 0);
  const budgetName = (id: string | null) => event.budget.find((b) => b.id === id)?.label;
  const missingReceipts = rows.filter((r) => !r.hasReceipt).length;

  return (
    <section aria-labelledby="fin-expenses">
      <SectionHead
        id="fin-expenses"
        title="Expenses"
        action={
          <Button onClick={() => setAdding(true)}>
            <AddIcon />
            Log expense
          </Button>
        }
      >
        Every rupiah that goes out, ideally with a photo of the receipt. Receipts appear in the
        report.
      </SectionHead>

      {expenses.isPending ? (
        <SkeletonList rows={3} lead label="Loading expenses" />
      ) : expenses.isError ? (
        <RetryState onRetry={() => expenses.refetch()} retrying={expenses.isFetching}>
          <ErrorNotice error={expenses.error} />
        </RetryState>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ReceiptIcon />}
          title="No expenses yet"
          action={
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <AddIcon />
              Log the first expense
            </Button>
          }
        >
          <p>
            Log each purchase, like the venue or food, and snap the receipt. It all goes into the
            report.
          </p>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {rows.map((r) => (
              <li key={r.id} className="org-money-row">
                <div className="org-money-row__slot">
                  <ReceiptSlot
                    expense={r}
                    version={version[r.id]}
                    busy={upload.isPending && upload.variables?.id === r.id}
                    onFile={(file) => upload.mutate({ id: r.id, file })}
                  />
                </div>
                <div className="org-money-row__main">
                  <div className="org-row__title">{r.label}</div>
                  <div className="org-row__meta">
                    {formatDateShort(r.spentAt)} · {CATEGORY_LABELS[r.category]} ·{' '}
                    {budgetName(r.budgetItemId) ?? 'Not in the budget'}
                  </div>
                  {r.note ? <div className="small faint">{r.note}</div> : null}
                </div>
                <div className="org-money-row__amount">{formatIdr(r.amountIdr)}</div>
                <div className="org-money-row__del">
                  <button
                    type="button"
                    className="org-icon-btn org-icon-btn--danger"
                    aria-label={`Delete expense ${r.label}`}
                    onClick={() => setDeleting(r)}
                  >
                    <DeleteIcon />
                  </button>
                </div>
              </li>
            ))}
            <li className="org-list__foot">
              <span>Total spent</span>
              <span className="org-num">{formatIdr(total)}</span>
            </li>
          </ul>
          {missingReceipts > 0 ? (
            <p className="small muted" style={{ margin: 0 }}>
              {plural(missingReceipts, 'expense')} {missingReceipts === 1 ? 'has' : 'have'} no
              receipt yet. Tap the upload box on the row to add a photo.
            </p>
          ) : null}
        </div>
      )}

      {adding ? <AddExpenseDialog event={event} onClose={() => setAdding(false)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this expense?"
        confirmLabel="Delete expense"
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => {
          setDeleting(null);
          remove.reset();
        }}
      >
        {deleting ? (
          <>
            “{deleting.label}” for {formatIdr(deleting.amountIdr)} and its receipt photo will be
            removed from your records and the report.
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

function ReceiptSlot({
  expense,
  version,
  busy,
  onFile,
}: {
  expense: ExpenseRow;
  version?: number;
  busy: boolean;
  onFile: (file: File) => void;
}) {
  if (busy)
    return (
      <span className="org-receipt" style={{ background: 'var(--input)' }} role="status">
        <span className="spinner" style={{ width: 16, height: 16 }} />
        <span className="sr-only">Uploading receipt</span>
      </span>
    );
  if (expense.hasReceipt) {
    const src = `/api/files/receipt/${expense.id}${version ? `?v=${version}` : ''}`;
    return (
      <a href={src} target="_blank" rel="noreferrer" className="org-receipt org-receipt--filled">
        <img src={src} alt={`Receipt for ${expense.label}`} loading="lazy" />
      </a>
    );
  }
  return (
    <label className="org-receipt org-receipt--empty" title="Upload a receipt photo">
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={`Upload a receipt for ${expense.label}`}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
      <UploadIcon size={18} />
    </label>
  );
}

function AddExpenseDialog({ event, onClose }: { event: EventDetail; onClose: () => void }) {
  const changed = useMoneyChanged(event.id);
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayJakarta());
  const [budgetItemId, setBudgetItemId] = useState<string>('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [receiptFailed, setReceiptFailed] = useState<unknown>(null);

  const add = useMutation({
    mutationFn: async () => {
      const row = await api.post<ExpenseRow>(`/events/${event.id}/expenses`, {
        label: label.trim(),
        category,
        amountIdr: amount,
        spentAt: fromDateInput(date) ?? Date.now(),
        budgetItemId: budgetItemId || null,
        note: note.trim(),
      });
      if (file) {
        try {
          const form = new FormData();
          form.append('file', file);
          await api.upload<ExpenseRow>(`/expenses/${row.id}/receipt`, form);
        } catch (err) {
          return { row, receiptError: err };
        }
      }
      return { row, receiptError: null };
    },
    onSuccess: ({ row, receiptError }) => {
      changed('expenses');
      if (receiptError) setReceiptFailed(receiptError);
      else {
        toast(`${row.label} logged, ${formatIdr(row.amountIdr)}.`);
        onClose();
      }
    },
  });
  const errors = fieldErrors(add.error);
  const formId = 'add-expense';

  if (receiptFailed)
    return (
      <Dialog
        open
        onClose={onClose}
        title="Expense saved"
        footer={<Button onClick={onClose}>Got it</Button>}
      >
        <div className="flex flex-col gap-3">
          <p className="muted" style={{ margin: 0 }}>
            The expense is logged, but the receipt photo did not upload.
          </p>
          <ErrorNotice error={receiptFailed} />
          <p className="small muted" style={{ margin: 0 }}>
            Try again with the upload box on that expense's row.
          </p>
        </div>
      </Dialog>
    );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Log expense"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={add.isPending}>
            Save expense
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <TextField
          label="What for"
          placeholder="40 boxed lunches"
          value={label}
          autoFocus
          maxLength={120}
          error={errors.label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <MoneyField label="Amount" value={amount} onValue={setAmount} error={errors.amountIdr} />
          <TextField
            label="Date"
            type="date"
            value={date}
            max={todayJakarta()}
            error={errors.spentAt}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {event.budget.length > 0 ? (
          <SelectField
            label="Budget line"
            value={budgetItemId}
            error={errors.budgetItemId}
            onChange={(e) => {
              setBudgetItemId(e.target.value);
              const item = event.budget.find((b) => b.id === e.target.value);
              if (item) setCategory(item.category);
            }}
          >
            <option value="">Not in the budget</option>
            {event.budget.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label} ({formatIdr(b.plannedIdr)})
              </option>
            ))}
          </SelectField>
        ) : null}
        <SelectField
          label="Category"
          value={category}
          error={errors.category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Note (optional)"
          placeholder="Paid by the treasurer"
          value={note}
          maxLength={280}
          error={errors.note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="field">
          <span className="field__label" id="receipt-label">
            Receipt photo (optional)
          </span>
          <label className="button button--secondary org-file">
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              aria-labelledby="receipt-label"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <UploadIcon />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {file ? file.name : 'Choose a photo'}
            </span>
          </label>
        </div>
        {add.error && !Object.keys(errors).length ? <ErrorNotice error={add.error} /> : null}
      </form>
    </Dialog>
  );
}

/* ─── Other income ─────────────────────────────────────────────── */

function Incomes({ event }: { event: EventDetail }) {
  const incomes = useIncomes(event.id);
  const changed = useMoneyChanged(event.id);
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<IncomeRow | null>(null);
  const remove = useMutation({
    mutationFn: (row: IncomeRow) => api.del<{ ok: boolean }>(`/incomes/${row.id}`),
    onSuccess: (_, row) => {
      changed('incomes');
      setDeleting(null);
      toast(`Deleted ${row.label}.`);
    },
  });
  const rows = [...(incomes.data ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  const total = rows.reduce((a, r) => a + r.amountIdr, 0);

  return (
    <section aria-labelledby="fin-incomes">
      <SectionHead
        id="fin-incomes"
        title="Other income"
        action={
          <Button variant="secondary" onClick={() => setAdding(true)}>
            <AddIcon />
            Log income
          </Button>
        }
      >
        Money besides tickets: sponsors, donations, or a top-up from the community treasury.
        Ticket money is counted for you.
      </SectionHead>

      {incomes.isPending ? (
        <SkeletonList rows={2} label="Loading income" />
      ) : incomes.isError ? (
        <RetryState onRetry={() => incomes.refetch()} retrying={incomes.isFetching}>
          <ErrorNotice error={incomes.error} />
        </RetryState>
      ) : rows.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          No other income yet. Log a sponsor or donation and it appears in the report next to
          ticket sales.
        </p>
      ) : (
        <ul className="org-list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {rows.map((r) => (
            <li key={r.id} className="org-money-row org-money-row--plain">
              <div className="org-money-row__main">
                <div className="org-row__title">{r.label}</div>
                <div className="org-row__meta">
                  {INCOME_LABELS[r.source]} · {formatDateShort(r.createdAt)}
                </div>
              </div>
              <div className="org-money-row__amount org-tone-positive">
                {formatIdr(r.amountIdr)}
              </div>
              <div className="org-money-row__del">
                <button
                  type="button"
                  className="org-icon-btn org-icon-btn--danger"
                  aria-label={`Delete income ${r.label}`}
                  onClick={() => setDeleting(r)}
                >
                  <DeleteIcon />
                </button>
              </div>
            </li>
          ))}
          <li className="org-list__foot">
            <span>Total other income</span>
            <span className="org-num">{formatIdr(total)}</span>
          </li>
        </ul>
      )}

      {adding ? <AddIncomeDialog eventId={event.id} onClose={() => setAdding(false)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this income?"
        confirmLabel="Delete income"
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => deleting && remove.mutate(deleting)}
        onClose={() => {
          setDeleting(null);
          remove.reset();
        }}
      >
        {deleting ? (
          <>
            “{deleting.label}” for {formatIdr(deleting.amountIdr)} will be removed from your
            records and the report.
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

function AddIncomeDialog({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const changed = useMoneyChanged(eventId);
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [source, setSource] = useState<IncomeRow['source']>('sponsor');
  const [amount, setAmount] = useState(0);
  const add = useMutation({
    mutationFn: () =>
      api.post<IncomeRow>(`/events/${eventId}/incomes`, {
        label: label.trim(),
        source,
        amountIdr: amount,
      }),
    onSuccess: (row) => {
      changed('incomes');
      toast(`${row.label} logged, ${formatIdr(row.amountIdr)}.`);
      onClose();
    },
  });
  const errors = fieldErrors(add.error);
  const formId = 'add-income';

  return (
    <Dialog
      open
      onClose={onClose}
      title="Log income"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} pending={add.isPending}>
            Save income
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <TextField
          label="From whom, or what for"
          placeholder="Sponsor: Running shoe shop"
          value={label}
          autoFocus
          maxLength={120}
          error={errors.label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <SelectField
            label="Type"
            value={source}
            error={errors.source}
            onChange={(e) => setSource(e.target.value as IncomeRow['source'])}
          >
            {INCOME_SOURCES.map((s) => (
              <option key={s} value={s}>
                {INCOME_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <MoneyField label="Amount" value={amount} onValue={setAmount} error={errors.amountIdr} />
        </div>
        <Notice>This income appears in the report alongside ticket sales.</Notice>
        {add.error && !Object.keys(errors).length ? <ErrorNotice error={add.error} /> : null}
      </form>
    </Dialog>
  );
}
