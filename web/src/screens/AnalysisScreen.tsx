import { useMemo, useState } from 'react';
import { Card, EmptyState, MonthStepper, Screen } from '../components/ui';
import { useData } from '../data/DataContext';
import { addMonths, currentPeriod, MONTHS, monthKey } from '../utils/date';
import { expenseBreakdown, inMonth, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

const TREND_MONTHS = 6;

export function AnalysisScreen() {
  const { data } = useData();
  const { transactions, settings } = data;
  const symbol = settings.preferences.currencySymbol;
  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;
  const money = (n: number, signed?: boolean) => formatMoney(n, symbol, { signed });

  const [month, setMonth] = useState(() => currentPeriod(salaryAtMonthEnd));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selectedTrend, setSelectedTrend] = useState<string | null>(null);

  const monthTx = useMemo(
    () => inMonth(transactions, monthKey(month), salaryAtMonthEnd),
    [transactions, month, salaryAtMonthEnd],
  );
  const monthTotals = totals(monthTx);
  const byCategory = expenseBreakdown(monthTx, (tx) => tx.category);
  const byMode = expenseBreakdown(monthTx, (tx) => tx.app ?? tx.mode, 'Not specified');
  const byPayee = expenseBreakdown(monthTx, (tx) => tx.payee, '').filter((p) => p.name).slice(0, 5);
  const share = (amount: number) => Math.round((amount / monthTotals.expense) * 100);

  // The selected month and the five before it, oldest first.
  const trend = useMemo(
    () =>
      Array.from({ length: TREND_MONTHS }, (_, i) => {
        const d = addMonths(month, i - (TREND_MONTHS - 1));
        return { date: d, key: monthKey(d), ...totals(inMonth(transactions, monthKey(d), salaryAtMonthEnd)) };
      }),
    [transactions, month, salaryAtMonthEnd],
  );
  const trendMax = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]));
  const selected = trend.find((t) => t.key === selectedTrend) ?? trend[trend.length - 1];

  return (
    <Screen title="Analysis">
      <MonthStepper
        month={month}
        salaryAtMonthEnd={salaryAtMonthEnd}
        onChange={(d) => {
          setMonth(d);
          setExpanded(null);
          setSelectedTrend(null);
        }}
      />

      <Card>
        <div className="tiles">
          <Stat label="Income" value={money(monthTotals.income)} />
          <Stat label="Expenses" value={money(monthTotals.expense)} />
          <Stat
            label="Saved"
            value={monthTotals.income > 0 ? `${Math.round((monthTotals.net / monthTotals.income) * 100)}%` : '—'}
          />
        </div>
      </Card>

      <Card title="Spending by category" description="Click a category to see its subcategories.">
        {byCategory.length === 0 ? (
          <EmptyState text="No expenses in this month." />
        ) : (
          byCategory.map((row) => {
            const isOpen = expanded === row.name;
            const subs = isOpen
              ? expenseBreakdown(
                  monthTx.filter((tx) => (tx.category?.trim() || 'Uncategorised') === row.name),
                  (tx) => tx.subcategory,
                  'No subcategory',
                )
              : [];
            return (
              <div key={row.name}>
                <BarRow
                  label={`${row.name} ${isOpen ? '▴' : '▾'}`}
                  value={row.amount}
                  max={byCategory[0].amount}
                  detail={`${money(row.amount)} · ${share(row.amount)}%`}
                  expanded={isOpen}
                  onPress={() => setExpanded(isOpen ? null : row.name)}
                />
                {isOpen && (
                  <div className="nested">
                    {subs.map((s) => (
                      <BarRow
                        key={s.name}
                        label={s.name}
                        value={s.amount}
                        max={subs[0].amount}
                        detail={money(s.amount)}
                        small
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </Card>

      <Card title="Income vs expenses" description="Last 6 months. Click a month for its numbers.">
        <div className="legend">
          <LegendItem color="var(--series-1)" label="Income" />
          <LegendItem color="var(--series-2)" label="Expenses" />
        </div>
        <div className="chart">
          {trend.map((t) => {
            const isSelected = t.key === selected.key;
            const label = `${MONTHS[t.date.getMonth()]} ${t.date.getFullYear()}: income ${money(t.income)}, expenses ${money(t.expense)}`;
            return (
              <button
                key={t.key}
                type="button"
                className="chart-column"
                aria-pressed={isSelected}
                aria-label={label}
                title={label}
                onClick={() => setSelectedTrend(t.key)}
              >
                <div className="chart-bars">
                  <div
                    className="chart-bar"
                    style={{ height: `${(t.income / trendMax) * 100}%`, background: 'var(--series-1)' }}
                  />
                  <div
                    className="chart-bar"
                    style={{ height: `${(t.expense / trendMax) * 100}%`, background: 'var(--series-2)' }}
                  />
                </div>
                <span className="chart-label">{MONTHS[t.date.getMonth()]}</span>
              </button>
            );
          })}
        </div>
        <div className="selected-box">
          <span className="strong">
            {MONTHS[selected.date.getMonth()]} {selected.date.getFullYear()}
          </span>
          <div className="space-between">
            <span className="muted">Income</span>
            <span className="body">{money(selected.income)}</span>
          </div>
          <div className="space-between">
            <span className="muted">Expenses</span>
            <span className="body">{money(selected.expense)}</span>
          </div>
          <div className="space-between">
            <span className="muted">Net</span>
            <span className="strong">{money(selected.net, true)}</span>
          </div>
        </div>
      </Card>

      <Card title="By payment method">
        {byMode.length === 0 ? (
          <EmptyState text="No expenses in this month." />
        ) : (
          byMode.map((row) => (
            <BarRow
              key={row.name}
              label={row.name}
              value={row.amount}
              max={byMode[0].amount}
              detail={`${money(row.amount)} · ${share(row.amount)}%`}
            />
          ))
        )}
      </Card>

      <Card title="Top payees">
        {byPayee.length === 0 ? (
          <EmptyState text="No payees recorded in this month." />
        ) : (
          byPayee.map((row, i) => (
            <div key={row.name} className="space-between gap-12" style={{ padding: '8px 0' }}>
              <span className="body truncate">
                {i + 1}. {row.name}
              </span>
              <span className="strong">{money(row.amount)}</span>
            </div>
          ))
        )}
      </Card>
    </Screen>
  );
}

function BarRow({
  label,
  value,
  max,
  detail,
  small,
  expanded,
  onPress,
}: {
  label: string;
  value: number;
  max: number;
  detail: string;
  small?: boolean;
  expanded?: boolean;
  onPress?: () => void;
}) {
  const content = (
    <>
      <span className="space-between gap-8" style={{ width: '100%' }}>
        <span className={`${small ? 'muted' : 'body'} truncate`}>{label}</span>
        <span className={small ? 'muted' : 'bar-detail'}>{detail}</span>
      </span>
      <span className="progress" style={{ display: 'block', width: '100%' }}>
        <span
          style={{
            display: 'block',
            height: '100%',
            borderRadius: 4,
            width: `${max > 0 ? (value / max) * 100 : 0}%`,
            background: 'var(--series-1)',
            opacity: small ? 0.7 : 1,
          }}
        />
      </span>
    </>
  );
  return onPress ? (
    <button type="button" className="bar-row" aria-expanded={expanded} onClick={onPress}>
      {content}
    </button>
  ) : (
    <div className="bar-row">{content}</div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="row" style={{ gap: 6 }}>
      <span className="swatch" style={{ background: color }} />
      <span className="muted">{label}</span>
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile">
      <span className="muted">{label}</span>
      <span className="tile-value" title={value}>
        {value}
      </span>
    </div>
  );
}
