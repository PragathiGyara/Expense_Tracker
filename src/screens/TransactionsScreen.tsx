import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChipSelector } from '../components/ChipSelector';
import { TransactionRow } from '../components/TransactionRow';
import { Card, EmptyState, Input, MonthStepper, Screen, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { Transaction } from '../types';
import { formatRelativeDate, monthKey, today } from '../utils/date';
import { sortNewestFirst, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

const TYPE_FILTERS = ['All', 'Expense', 'Income', 'Transfer'] as const;

export function TransactionsScreen({ onEdit }: { onEdit: (tx: Transaction) => void }) {
  const { data } = useData();
  const { transactions, settings, accounts } = data;
  const symbol = settings.preferences.currencySymbol;

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [allTime, setAllTime] = useState(false);
  const [month, setMonth] = useState(today);
  const [category, setCategory] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const key = monthKey(month);
    return sortNewestFirst(transactions).filter((tx) => {
      if (!allTime && !tx.date.startsWith(key)) return false;
      if (typeFilter !== 'All' && tx.type !== typeFilter.toLowerCase()) return false;
      if (category && tx.category !== category) return false;
      if (account && tx.account !== account && tx.toAccount !== account) return false;
      if (!query) return true;
      return [tx.itemPurpose, tx.payee, tx.category, tx.subcategory, tx.mode, tx.app, tx.account, tx.toAccount]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(query));
    });
  }, [transactions, search, typeFilter, allTime, month, category, account]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
    return [...map.entries()];
  }, [filtered]);

  const summary = totals(filtered);
  const activeFilterCount = (category ? 1 : 0) + (account ? 1 : 0);
  const usedCategories = [...new Set(transactions.map((tx) => tx.category).filter(Boolean) as string[])];

  return (
    <Screen title="Transactions">
      <Input value={search} onChangeText={setSearch} placeholder="Search item, payee, category…" />

      <ChipSelector options={[...TYPE_FILTERS]} selected={typeFilter} onSelect={(v) => v && setTypeFilter(v)} />

      <View style={ui.spaceBetween}>
        {allTime ? <Text style={styles.allTimeLabel}>All time</Text> : <MonthStepper month={month} onChange={setMonth} />}
        <View style={[ui.row, { gap: 8 }]}>
          <Pressable accessibilityRole="button" onPress={() => setAllTime((v) => !v)} style={styles.toggle}>
            <Text style={styles.toggleText}>{allTime ? 'By month' : 'All time'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setShowFilters((v) => !v)} style={styles.toggle}>
            <Text style={styles.toggleText}>
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      {showFilters && (
        <Card>
          <Text style={styles.filterLabel}>Category</Text>
          <ChipSelector
            options={usedCategories}
            selected={category}
            onSelect={setCategory}
            allowDeselect
            emptyText="No categories used yet."
          />
          <Text style={[styles.filterLabel, { marginTop: 14 }]}>Account</Text>
          <ChipSelector
            options={accounts.map((a) => a.name)}
            selected={account}
            onSelect={setAccount}
            allowDeselect
            emptyText="No accounts yet."
          />
        </Card>
      )}

      <View style={styles.summary}>
        <SummaryItem label="Income" value={formatMoney(summary.income, symbol)} />
        <SummaryItem label="Expenses" value={formatMoney(summary.expense, symbol)} />
        <SummaryItem label="Net" value={formatMoney(summary.net, symbol, { signed: true })} />
      </View>

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            text={
              transactions.length === 0
                ? 'No transactions yet. Add one from the Add tab.'
                : 'No transactions match these filters.'
            }
          />
        </Card>
      ) : (
        groups.map(([date, txs]) => {
          const dayExpense = totals(txs).expense;
          return (
            <Card key={date}>
              <View style={[ui.spaceBetween, styles.dayHeader]}>
                <Text style={styles.dayTitle}>{formatRelativeDate(date)}</Text>
                {dayExpense > 0 && <Text style={ui.muted}>Spent {formatMoney(dayExpense, symbol)}</Text>}
              </View>
              {txs.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} symbol={symbol} onPress={() => onEdit(tx)} />
              ))}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={ui.muted}>{label}</Text>
      <Text style={ui.strong} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  allTimeLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  toggle: {
    height: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: colors.surface,
  },
  toggleText: { fontSize: 14, fontWeight: '600', color: colors.label },
  filterLabel: { marginBottom: 8, fontSize: 13, fontWeight: '600', color: colors.label },
  summary: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryItem: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    gap: 2,
  },
  dayHeader: { marginBottom: 2 },
  dayTitle: { fontSize: 14, fontWeight: '700', color: colors.label },
});
