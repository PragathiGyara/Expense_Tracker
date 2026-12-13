import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { DataFreshness } from '../components/DataFreshness';
import { PeopleLine } from '../components/PeopleLine';
import { TransactionRow } from '../components/TransactionRow';
import { Card, EmptyState, ProgressBar, Screen, SecondaryButton, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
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
import {
  accountBalance,
  expenseBreakdown,
  inMonth,
  sortNewestFirst,
  spentInCategory,
  totals,
} from '../utils/finance';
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
  const lastTo = toISODate(
    new Date(Math.min(addDays(lastPeriod.start, daysIn).getTime(), lastPeriod.end.getTime())),
  );
  const lastMonthToDate = totals(
    transactions.filter((tx) => tx.date >= lastFrom && tx.date <= lastTo),
  ).expense;
  const topCategory = expenseBreakdown(thisMonth, (tx) => tx.category)[0];
  const todayISO = toISODate(now);
  const dueRecurring = recurring
    .filter((r) => r.nextDate <= todayISO)
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const budgetRows = budgets
    .map((b) => ({ ...b, spent: spentInCategory(thisMonth, b.category) }))
    .sort((a, b) => b.spent / b.monthlyLimit - a.spent / a.monthlyLimit);

  const insights: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = [];
  if (topCategory) {
    const share = month.expense > 0 ? Math.round((topCategory.amount / month.expense) * 100) : 0;
    insights.push({
      icon: 'pie-chart-outline',
      text: `${topCategory.name} is your biggest expense this month: ${money(topCategory.amount)} (${share}%).`,
    });
  }
  if (month.expense > 0 && lastMonthToDate > 0) {
    const change = Math.round(((month.expense - lastMonthToDate) / lastMonthToDate) * 100);
    insights.push({
      icon: change > 0 ? 'trending-up' : 'trending-down',
      text:
        change === 0
          ? 'You are spending at the same pace as last month.'
          : `You have spent ${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than by this day last month.`,
    });
  }
  if (month.expense > 0) {
    insights.push({
      icon: 'calendar-outline',
      text: `Average daily spending this month: ${money(month.expense / (daysIn + 1))}.`,
    });
  }
  const overBudget = budgetRows.filter((b) => b.spent > b.monthlyLimit);
  const nearBudget = budgetRows.filter((b) => b.spent <= b.monthlyLimit && b.spent >= b.monthlyLimit * 0.8);
  if (overBudget.length) {
    insights.push({
      icon: 'alert-circle-outline',
      text: `Over budget: ${overBudget.map((b) => b.category).join(', ')}.`,
    });
  } else if (nearBudget.length) {
    insights.push({
      icon: 'warning-outline',
      text: `Close to the limit (80%+): ${nearBudget.map((b) => b.category).join(', ')}.`,
    });
  }

  const recent = sortNewestFirst(transactions).slice(0, 5);

  return (
    <Screen title="Dashboard">
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Total balance</Text>
        <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
          {money(totalBalance)}
        </Text>
        <Text style={styles.heroSub}>
          Across {accounts.length} account{accounts.length === 1 ? '' : 's'}
        </Text>
      </View>
      <DataFreshness transactions={transactions} />

      <Card
        title={formatMonth(period)}
        description={salaryAtMonthEnd ? formatPeriodRange(period, true) : undefined}
      >
        <View style={styles.tiles}>
          <Tile label="Income" value={money(month.income)} />
          <Tile label="Expenses" value={money(month.expense)} />
          <Tile label="Net" value={money(month.net, true)} />
        </View>
        <PeopleLine sent={month.sent} received={month.received} money={money} />
      </Card>

      {dueRecurring.length > 0 && (
        <Card title="Due now" description="Recurring transactions waiting to be recorded.">
          {dueRecurring.map((r) => (
            <View key={r.id} style={[ui.spaceBetween, styles.dueRow]}>
              <View style={{ flex: 1 }}>
                <Text style={ui.body} numberOfLines={1}>
                  {r.template.itemPurpose || r.template.category || 'Recurring'} · {money(r.template.amount)}
                </Text>
                <Text style={ui.muted}>
                  Due {formatRelativeDate(r.nextDate)} · {r.frequency}
                </Text>
              </View>
              <SecondaryButton label="Record" onPress={() => actions.recordRecurring(r.id)} />
            </View>
          ))}
        </Card>
      )}

      <Card title="Insights">
        {insights.length === 0 ? (
          <EmptyState text="Insights appear once you add a few transactions." />
        ) : (
          insights.map((insight, i) => (
            <View key={i} style={styles.insight}>
              <Ionicons name={insight.icon} size={18} color={colors.primary} />
              <Text style={[ui.body, { flex: 1 }]}>{insight.text}</Text>
            </View>
          ))
        )}
      </Card>

      {budgetRows.length > 0 && (
        <Card title="Budgets this month">
          {budgetRows.slice(0, 4).map((b) => (
            <View key={b.category} style={styles.budget}>
              <View style={ui.spaceBetween}>
                <Text style={ui.body}>{b.category}</Text>
                <Text style={ui.muted}>
                  {money(b.spent)} of {money(b.monthlyLimit)}
                  {b.spent > b.monthlyLimit ? ' · over' : ''}
                </Text>
              </View>
              <ProgressBar value={b.spent} max={b.monthlyLimit} />
            </View>
          ))}
        </Card>
      )}

      <Card
        title="Recent transactions"
        right={transactions.length > 0 ? <SecondaryButton label="See all" onPress={onSeeAll} /> : undefined}
      >
        {recent.length === 0 ? (
          <EmptyState text="No transactions yet. Tap Add below to record your first one." />
        ) : (
          recent.map((tx) => (
            <TransactionRow key={tx.id} tx={tx} symbol={symbol} onPress={() => onEdit(tx)} />
          ))
        )}
      </Card>
    </Screen>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={ui.muted}>{label}</Text>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: colors.primary,
  },
  heroLabel: { fontSize: 14, color: '#dbeafe', fontWeight: '600' },
  heroValue: { marginTop: 4, fontSize: 34, fontWeight: '800', color: '#ffffff' },
  heroSub: { marginTop: 4, fontSize: 13, color: '#dbeafe' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.background,
    gap: 2,
  },
  tileValue: { fontSize: 17, fontWeight: '700', color: colors.text },
  dueRow: { gap: 12, paddingVertical: 8 },
  insight: { flexDirection: 'row', gap: 10, paddingVertical: 6, alignItems: 'flex-start' },
  budget: { gap: 6, paddingVertical: 6 },
});
