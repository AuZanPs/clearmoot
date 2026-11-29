import { useId } from 'react';
import { CATEGORY_LABELS, formatIdr, type EventReport } from '@clearmoot/shared';
import { formatDate, formatDateShort, formatTime } from '../lib/format';
import './ReportPaper.css';

/** 1500000 → "1,500,000": the receipt's columns already say rupiah. */
function num(n: number): string {
  return Math.abs(Math.round(n)).toLocaleString('en-US');
}

/** A variance with its sign spelled out: "+150,000", "−50,000", "0". */
function signed(n: number): string {
  if (n === 0) return '0';
  return `${n > 0 ? '+' : '−'}${num(n)}`;
}

function signedIdr(n: number): string {
  if (n === 0) return formatIdr(0);
  return `${n > 0 ? '+' : '−'}${formatIdr(Math.abs(n))}`;
}

const OUTCOME_LABEL = { surplus: 'Surplus', deficit: 'Deficit', even: 'Even' } as const;

/**
 * The public report as a printed receipt. Used on the public report page, the homepage
 * sample, and the organizer's report tab, so it takes only the report.
 */
export function ReportPaper({ report }: { report: EventReport }) {
  const uid = useId();
  const { event, community, summary } = report;
  const id = (part: string) => `${uid}-${part}`;

  const balanceClass =
    summary.outcome === 'surplus'
      ? 'paper__positive'
      : summary.outcome === 'deficit'
        ? 'paper__error'
        : '';
  const showPerParticipant = report.confirmedCount > 0 && summary.outcome !== 'even';
  const plannedTotal = summary.budgetLines.reduce((a, l) => a + l.plannedIdr, 0);
  const actualTotal = summary.budgetLines.reduce((a, l) => a + l.actualIdr, 0);

  return (
    <article className="paper report-paper" aria-labelledby={id('title')}>
      <header className="report-paper__head">
        <p className="paper__sub">
          {community.name}
          {community.city ? ` · ${community.city}` : ''}
        </p>
        <h2 className="paper__title" id={id('title')}>
          Event financial report
        </h2>
        <p className="report-paper__event">{event.title}</p>
        <p className="paper__sub">
          {formatDate(event.startsAt)} · {formatTime(event.startsAt)}
          {event.venue ? (
            <>
              <br />
              {event.venue}
            </>
          ) : null}
        </p>
        {!report.published ? (
          <p className="report-paper__stamp">Draft · not published</p>
        ) : event.status !== 'done' ? (
          <p className="report-paper__stamp">Interim · event not finished</p>
        ) : null}
      </header>

      <hr className="paper__rule" />

      <section aria-labelledby={id('in')}>
        <h3 className="paper__label" id={id('in')}>
          Income
        </h3>
        {report.income.length > 0 ? (
          <ul className="report-paper__list">
            {report.income.map((row, i) => (
              <li className="paper__row" key={`${row.kind}-${i}`}>
                <span>{row.label}</span>
                <span>{formatIdr(row.amountIdr)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-paper__none">No income yet.</p>
        )}
        <p className="paper__row paper__row--strong report-paper__subtotal">
          <span>Total income</span>
          <span>{formatIdr(summary.totalIncomeIdr)}</span>
        </p>
      </section>

      <hr className="paper__rule" />

      <section aria-labelledby={id('fee')}>
        <h3 className="sr-only" id={id('fee')}>
          Payment fees
        </h3>
        <p className="paper__row">
          <span>
            Payment gateway fees
            {summary.feesAreEstimated ? <span className="report-paper__tag">estimate</span> : null}
          </span>
          <span>
            {summary.gatewayFeesIdr > 0 ? `−${formatIdr(summary.gatewayFeesIdr)}` : formatIdr(0)}
          </span>
        </p>
      </section>

      <hr className="paper__rule" />

      <section aria-labelledby={id('out')}>
        <h3 className="paper__label" id={id('out')}>
          Expenses
        </h3>
        {report.expenses.length > 0 ? (
          <ul className="report-paper__list">
            {report.expenses.map((row) => (
              <li key={row.id} className="report-paper__expense">
                <div className="paper__row">
                  <span>{row.label}</span>
                  <span>{formatIdr(row.amountIdr)}</span>
                </div>
                <div className="report-paper__meta">
                  <span>
                    {CATEGORY_LABELS[row.category]} · {formatDateShort(row.spentAt)}
                  </span>
                  {row.receiptUrl ? (
                    <a href={row.receiptUrl} target="_blank" rel="noopener noreferrer">
                      receipt<span className="sr-only"> for {row.label} (opens in a new tab)</span>
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="report-paper__none">No expenses yet.</p>
        )}
        <p className="paper__row paper__row--strong report-paper__subtotal">
          <span>Total expenses</span>
          <span>{formatIdr(summary.totalExpenseIdr)}</span>
        </p>
      </section>

      <hr className="paper__rule report-paper__rule--double" />

      <section aria-labelledby={id('bal')} className="report-paper__balance">
        <h3 className="sr-only" id={id('bal')}>
          Closing balance
        </h3>
        <p className="report-paper__meta">Income − gateway fees − expenses</p>
        <p className={`paper__row report-paper__saldo ${balanceClass}`}>
          <span>
            Balance <span className="report-paper__outcome">{OUTCOME_LABEL[summary.outcome]}</span>
          </span>
          <span>{signedIdr(summary.balanceIdr)}</span>
        </p>
        {showPerParticipant ? (
          <p className={`paper__row ${balanceClass}`}>
            <span>
              {summary.outcome === 'surplus'
                ? 'Refund per participant'
                : 'Shortfall per participant'}
            </span>
            <span>{formatIdr(Math.abs(summary.perParticipantIdr))}</span>
          </p>
        ) : null}
        {showPerParticipant ? (
          <p className="report-paper__meta">
            Balance split across {report.confirmedCount} confirmed participants, rounded down.
          </p>
        ) : null}
      </section>

      {summary.budgetLines.length > 0 ? (
        <>
          <hr className="paper__rule" />
          <section aria-labelledby={id('budget')}>
            <h3 className="paper__label" id={id('budget')}>
              Budget vs actual
            </h3>
            <table className="report-paper__rab">
              <caption className="sr-only">
                Planned budget against actual spending, in rupiah. A positive variance means over
                budget.
              </caption>
              <thead>
                <tr>
                  <th scope="col" id={id('budget-plan')}>
                    Budget
                  </th>
                  <th scope="col" id={id('budget-real')}>
                    Actual
                  </th>
                  <th scope="col" id={id('budget-diff')}>
                    Variance
                  </th>
                </tr>
              </thead>
              {summary.budgetLines.map((line, i) => {
                const lineId = id(`budget-${i}`);
                const over = line.varianceIdr > 0;
                return (
                  <tbody key={line.id ?? `unplanned-${i}`}>
                    <tr className="report-paper__rab-label">
                      <th colSpan={3} scope="colgroup" id={lineId}>
                        {line.label}
                      </th>
                    </tr>
                    <tr>
                      <td headers={`${lineId} ${id('budget-plan')}`}>{num(line.plannedIdr)}</td>
                      <td headers={`${lineId} ${id('budget-real')}`}>{num(line.actualIdr)}</td>
                      <td
                        headers={`${lineId} ${id('budget-diff')}`}
                        className={over ? 'paper__error' : ''}
                      >
                        {signed(line.varianceIdr)}
                      </td>
                    </tr>
                  </tbody>
                );
              })}
              <tfoot>
                <tr className="report-paper__rab-label">
                  <th colSpan={3} scope="colgroup" id={id('budget-total')}>
                    Total
                  </th>
                </tr>
                <tr>
                  <td headers={`${id('budget-total')} ${id('budget-plan')}`}>{num(plannedTotal)}</td>
                  <td headers={`${id('budget-total')} ${id('budget-real')}`}>{num(actualTotal)}</td>
                  <td
                    headers={`${id('budget-total')} ${id('budget-diff')}`}
                    className={actualTotal - plannedTotal > 0 ? 'paper__error' : ''}
                  >
                    {signed(actualTotal - plannedTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </section>
        </>
      ) : null}

      <hr className="paper__rule" />

      <section aria-labelledby={id('ppl')}>
        <h3 className="paper__label" id={id('ppl')}>
          Participants
        </h3>
        <ul className="report-paper__list">
          <li className="paper__row">
            <span>Confirmed</span>
            <span>{report.confirmedCount}</span>
          </li>
          <li className="paper__row">
            <span>Checked in</span>
            <span>{report.checkedInCount}</span>
          </li>
        </ul>
      </section>

      {report.note.trim() ? (
        <>
          <hr className="paper__rule" />
          <section aria-labelledby={id('note')}>
            <h3 className="paper__label" id={id('note')}>
              Note from the organizers
            </h3>
            <p className="report-paper__note">{report.note}</p>
          </section>
        </>
      ) : null}

      <footer className="paper__foot">
        <p>
          Printed {formatDateShort(report.generatedAt)} · {formatTime(report.generatedAt)}
        </p>
        {report.showBranding ? <p>Made with Clearmoot · clearmoot.com</p> : null}
      </footer>
    </article>
  );
}
