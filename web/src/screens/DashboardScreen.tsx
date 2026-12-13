import { AlertCircle, CalendarDays, LucideIcon, PieChart, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react';
import { TransactionRow } from '../components/TransactionRow';
import { DataFreshness } from '../components/DataFreshness';
import { PeopleLine } from '../components/PeopleLine';
import { Card, EmptyState, ProgressBar, Screen, SecondaryButton } from '../components/ui';
import { useData } from '../data/DataContext';
import { Transaction } from '../types';
import {
  addDays,
  addMonths,
  currentPeriod,
  formatMonth,
  formatPeriodRange,
  formatRelativeDate,
  monthKey,
  periodRange,
  toISODate,
  today,
} from '../utils/date';
import { accountBalance, expenseBreakdown, inMonth, sortNewestFirst, spentInCategory, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

type Props = {
  onEdit: (tx: Transaction) => void;
  onSeeAll: () => void;
};

export function DashboardScreen({ onEdit, onSeeAll }: Props) {
  const { data, actions } = useData();
  const { transactions, accounts, budgets, recurring, settings } = data;
  const symbol = settings.preferences.currencySymbol;
  const money = (n: number, signed?: boolean) => formatMoney(n, symbol, { signed });

  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;
  const now = today();
  const period = currentPeriod(salaryAtMonthEnd);
  const thisMonth = inMonth(transactions, monthKey(period), salaryAtMonthEnd);
  const month = totals(thisMonth);
  const totalBalance = accounts.reduce((sum, a) => sum + accountBalance(a, transactions), 0);

  // Compare month-to-date spending with the same number of days into last month.
  const daysIn = Math.round((now.getTime() - periodRange(period, salaryAtMonthEnd).start.getTime()) / 86_400_000);
  const lastPeriod = periodRange(addMonths(period, -1), salaryAtMonthEnd);
  const lastFrom = toISODate(lastPeriod.start);
  const lastTo = toISODate(new Date(Math.min(addDays(lastPeriod.start, daysIn).getTime(), lastPeriod.end.getTime())));
  const lastMonthToDate = totals(transactions.filter((tx) => tx.date >= lastFrom && tx.date <= lastTo)).expense;
  const topCategory = expenseBreakdown(thisMonth, (tx) => tx.category)[0];
  const todayISO = toISODate(now);
  const dueRecurring = recurring
    .filter((r) => r.nextDate <= todayISO)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const budgetRows = budgets
    .map((b) => ({ ...b, spent: spentInCategory(thisMonth, b.category) }))
    .sort((a, b) => b.spent / b.monthlyLimit - a.spent / a.monthlyLimit);

  const insights: { icon: LucideIcon; text: string }[] = [];
  if (topCategory) {
    const share = month.expense > 0 ? Math.round((topCategory.amount / month.expense) * 100) : 0;
    insights.push({
      icon: PieChart,
      text: `${topCategory.name} is your biggest expense this month: ${money(topCategory.amount)} (${share}%).`,
    });
  }
  if (month.expense > 0 && lastMonthToDate > 0) {
    const change = Math.round(((month.expense - lastMonthToDate) / lastMonthToDate) * 100);
    insights.push({
      icon: change > 0 ? TrendingUp : TrendingDown,
      text:
        change === 0
          ? 'You are spending at the same pace as last month.'
          : `You have spent ${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than by this day last month.`,
    });
  }
  if (month.expense > 0) {
    insights.push({
      icon: CalendarDays,
      text: `Average daily spending this month: ${money(month.expense / (daysIn + 1))}.`,
    });
  }
  const overBudget = budgetRows.filter((b) => b.spent > b.monthlyLimit);
  const nearBudget = budgetRows.filter((b) => b.spent <= b.monthlyLimit && b.spent >= b.monthlyLimit * 0.8);
  if (overBudget.length) {
    insights.push({ icon: AlertCircle, text: `Over budget: ${overBudget.map((b) => b.category).join(', ')}.` });
  } else if (nearBudget.length) {
    insights.push({
      icon: TriangleAlert,
      text: `Close to the limit (80%+): ${nearBudget.map((b) => b.category).join(', ')}.`,
    });
  }

  const recent = sortNewestFirst(transactions).slice(0, 5);

  return (
    <Screen title="Dashboard">
      <div className="hero">
        <div className="hero-label">Total balance</div>
        <div className="hero-value" title={money(totalBalance)}>
          {money(totalBalance)}
        </div>
        <div className="hero-sub">
          Across {accounts.length} account{accounts.length === 1 ? '' : 's'}
        </div>
      </div>
      <DataFreshness transactions={transactions} />

      <Card title={formatMonth(period)} description={salaryAtMonthEnd ? formatPeriodRange(period, true) : undefined}>
        <div className="tiles">
          <Tile label="Income" value={money(month.income)} />
          <Tile label="Expenses" value={money(month.expense)} />
          <Tile label="Net" value={money(month.net, true)} />
        </div>
        <PeopleLine sent={month.sent} received={month.received} money={money} />
      </Card>

      {dueRecurring.length > 0 && (
        <Card title="Due now" description="Recurring transactions waiting to be recorded.">
          {dueRecurring.map((r) => (
            <div key={r.id} className="space-between gap-12" style={{ padding: '8px 0' }}>
              <div className="flex-1">
                <div className="body truncate">
                  {r.template.itemPurpose || r.template.category || 'Recurring'} · {money(r.template.amount)}
                </div>
                <div className="muted">
                  Due {formatRelativeDate(r.nextDate)} · {r.frequency}
                </div>
              </div>
              <SecondaryButton label="Record" onPress={() => actions.recordRecurring(r.id)} />
            </div>
          ))}
        </Card>
      )}

      <Card title="Insights">
        {insights.length === 0 ? (
          <EmptyState text="Insights appear once you add a few transactions." />
        ) : (
          insights.map(({ icon: Icon, text }, i) => (
            <div key={i} className="insight">
              <Icon size={18} />
              <span className="flex-1">{text}</span>
            </div>
          ))
        )}
      </Card>

      {budgetRows.length > 0 && (
        <Card title="Budgets this month">
          {budgetRows.slice(0, 4).map((b) => (
            <div key={b.category} className="budget-row">
              <div className="space-between gap-8">
                <span className="body">{b.category}</span>
                <span className="muted">
                  {money(b.spent)} of {money(b.monthlyLimit)}
                  {b.spent > b.monthlyLimit ? ' · over' : ''}
                </span>
              </div>
              <ProgressBar value={b.spent} max={b.monthlyLimit} />
            </div>
          ))}
        </Card>
      )}

      <Card
        title="Recent transactions"
        right={transactions.length > 0 ? <SecondaryButton label="See all" onPress={onSeeAll} /> : undefined}
      >
        {recent.length === 0 ? (
          <EmptyState text="No transactions yet. Click Add to record your first one." />
        ) : (
          recent.map((tx) => <TransactionRow key={tx.id} tx={tx} symbol={symbol} onPress={() => onEdit(tx)} />)
        )}
      </Card>
    </Screen>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile">
      <span className="muted">{label}</span>
      <span className="tile-value" title={value}>
        {value}
      </span>
    </div>
  );
}
