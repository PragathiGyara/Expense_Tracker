import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChipSelector } from '../components/ChipSelector';
import { PeopleLine } from '../components/PeopleLine';
import { TransactionRow } from '../components/TransactionRow';
import { Card, EmptyState, Input, MonthStepper, Screen, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { Transaction } from '../types';
import { currentPeriod, formatRelativeDate, monthKey, periodKey } from '../utils/date';
import { isPeopleType, sortByTitle, sortNewestFirst, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

const TYPE_FILTERS = ['All', 'Expense', 'Income', 'Transfer', 'People'] as const;
/** How transactions are ordered within each day. */
const ARRANGE_OPTIONS = ['Latest first', 'A–Z', 'Amount: high to low', 'Amount: low to high'] as const;
type Arrange = (typeof ARRANGE_OPTIONS)[number];
/** Short names for the Arrange button. */
const ARRANGE_SHORT: Record<Arrange, string> = {
  'Latest first': 'Latest first',
  'A–Z': 'A–Z',
  'Amount: high to low': 'Amount ↓',
  'Amount: low to high': 'Amount ↑',
};

export function TransactionsScreen({
  onEdit,
  onAddForDate,
}: {
  onEdit: (tx: Transaction) => void;
  /** Opens the Add form with this date (YYYY-MM-DD). */
  onAddForDate: (date: string) => void;
}) {
  const { data, actions } = useData();
  const { transactions, settings, accounts } = data;
  const symbol = settings.preferences.currencySymbol;
  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [allTime, setAllTime] = useState(false);
  const [month, setMonth] = useState(() => currentPeriod(salaryAtMonthEnd));
  const [category, setCategory] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [arrange, setArrange] = useState<Arrange>('Latest first');
  const [showArrange, setShowArrange] = useState(false);
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggleRow = (id: string) => {
    setOpenRowId((current) => (current === id ? null : id));
    setConfirmDeleteId(null);
  };

  const handleDelete = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    actions.deleteTransaction(id);
    setOpenRowId(null);
    setConfirmDeleteId(null);
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const key = monthKey(month);
    return sortNewestFirst(transactions).filter((tx) => {
      if (!allTime && periodKey(tx.date, salaryAtMonthEnd) !== key) return false;
      if (typeFilter === 'People' ? !isPeopleType(tx.type) : typeFilter !== 'All' && tx.type !== typeFilter.toLowerCase())
        return false;
      if (category && tx.category !== category) return false;
      if (account && tx.account !== account && tx.toAccount !== account) return false;
      if (!query) return true;
      return [tx.itemPurpose, tx.payee, tx.category, tx.subcategory, tx.mode, tx.app, tx.account, tx.toAccount]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(query));
    });
  }, [transactions, search, typeFilter, allTime, month, category, account, salaryAtMonthEnd]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
    // Days stay newest first; the other options order the transactions within each day.
    const arranged = (txs: Transaction[]) => {
      if (arrange === 'A–Z') return sortByTitle(txs);
      // Stable sort: equal amounts keep their latest-first order.
      if (arrange === 'Amount: high to low') return [...txs].sort((a, b) => b.amount - a.amount);
      if (arrange === 'Amount: low to high') return [...txs].sort((a, b) => a.amount - b.amount);
      return txs;
    };
    return [...map.entries()].map(([date, txs]) => [date, arranged(txs)] as const);
  }, [filtered, arrange]);

  const summary = totals(filtered);
  const activeFilterCount = (category ? 1 : 0) + (account ? 1 : 0);
  const usedCategories = [...new Set(transactions.map((tx) => tx.category).filter(Boolean) as string[])];

  return (
    <Screen title="Transactions">
      <Input value={search} onChangeText={setSearch} placeholder="Search item, payee, category…" />

      <ChipSelector options={[...TYPE_FILTERS]} selected={typeFilter} onSelect={(v) => v && setTypeFilter(v)} />

      {/* Wraps on narrow phones so the three buttons never get squeezed. */}
      <View style={[ui.spaceBetween, { flexWrap: 'wrap', gap: 8 }]}>
        {allTime ? <Text style={styles.allTimeLabel}>All time</Text> : <MonthStepper month={month} onChange={setMonth} salaryAtMonthEnd={salaryAtMonthEnd} />}
        <View style={[ui.row, { gap: 8 }]}>
          <Pressable accessibilityRole="button" onPress={() => setAllTime((v) => !v)} style={styles.toggle}>
            <Text style={styles.toggleText}>{allTime ? 'By month' : 'All time'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setShowArrange((v) => !v)} style={styles.toggle}>
            <Text style={styles.toggleText}>{arrange === 'Latest first' ? 'Arrange by' : `Arrange: ${ARRANGE_SHORT[arrange]}`}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setShowFilters((v) => !v)} style={styles.toggle}>
            <Text style={styles.toggleText}>
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>

      {showArrange && (
        <Card>
          <Text style={styles.filterLabel}>Arrange each day's transactions</Text>
          <ChipSelector
            options={[...ARRANGE_OPTIONS]}
            selected={arrange}
            onSelect={(v) => v && setArrange(v as Arrange)}
          />
        </Card>
      )}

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
      <PeopleLine sent={summary.sent} received={summary.received} money={(n) => formatMoney(n, symbol)} />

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
        <>
          <Text style={styles.hint}>Tap a transaction to edit it, or use ⋮ to edit or delete.</Text>
          {groups.map(([date, txs]) => {
            const dayExpense = totals(txs).expense;
            return (
              <Card key={date}>
                <View style={[ui.spaceBetween, styles.dayHeader]}>
                  <Text style={styles.dayTitle}>{formatRelativeDate(date)}</Text>
                  <View style={styles.dayRight}>
                    {dayExpense > 0 && <Text style={ui.muted}>Spent {formatMoney(dayExpense, symbol)}</Text>}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Add a transaction on ${formatRelativeDate(date)}`}
                      onPress={() => onAddForDate(date)}
                      hitSlop={6}
                      style={styles.dayAdd}
                    >
                      <Ionicons name="add" size={16} color={colors.primary} />
                      <Text style={styles.dayAddText}>Add</Text>
                    </Pressable>
                  </View>
                </View>
                {txs.map((tx) => {
                  const open = openRowId === tx.id;
                  const confirming = confirmDeleteId === tx.id;
                  return (
                    <View key={tx.id}>
                      <TransactionRow
                        tx={tx}
                        symbol={symbol}
                        onPress={() => onEdit(tx)}
                        onOptions={() => toggleRow(tx.id)}
                        optionsOpen={open}
                      />
                      {open && (
                        <View style={styles.actions}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => onEdit(tx)}
                            style={[styles.actionButton, styles.editButton]}
                          >
                            <Text style={styles.editText}>Edit</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => handleDelete(tx.id)}
                            style={[styles.actionButton, confirming ? styles.deleteConfirm : styles.deleteButton]}
                          >
                            <Text style={[styles.deleteText, confirming && styles.deleteConfirmText]}>
                              {confirming ? 'Tap again to delete' : 'Delete'}
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </Card>
            );
          })}
        </>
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
  dayRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 30,
    paddingLeft: 8,
    paddingRight: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    borderRadius: 15,
  },
  dayAddText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  dayTitle: { fontSize: 14, fontWeight: '700', color: colors.label },
  hint: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  actionButton: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButton: { borderColor: colors.borderSoft, backgroundColor: colors.surface },
  editText: { fontSize: 14, fontWeight: '600', color: colors.label },
  deleteButton: { borderColor: colors.danger, backgroundColor: colors.surface },
  deleteConfirm: { borderColor: colors.danger, backgroundColor: colors.danger },
  deleteText: { fontSize: 14, fontWeight: '600', color: colors.danger },
  deleteConfirmText: { color: '#fff' },
});
