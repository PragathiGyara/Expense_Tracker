import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, EmptyState, MonthStepper, Screen, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { chart, colors } from '../theme';
import { addMonths, currentPeriod, MONTHS, monthKey } from '../utils/date';
import { expenseBreakdown, inMonth, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

const TREND_MONTHS = 6;
const CHART_HEIGHT = 140;

/** "3 payees", "1 method": shown next to a collapsed card's title. */
const countOf = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function AnalysisScreen() {
  const { data } = useData();
  const { transactions, settings } = data;
  const symbol = settings.preferences.currencySymbol;
  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;
  const money = (n: number, signed?: boolean) => formatMoney(n, symbol, { signed });

  const [month, setMonth] = useState(() => currentPeriod(salaryAtMonthEnd));
  const [expanded, setExpanded] = useState<string | null>(null);

  const monthTx = useMemo(
    () => inMonth(transactions, monthKey(month), salaryAtMonthEnd),
    [transactions, month, salaryAtMonthEnd],
  );
  const monthTotals = totals(monthTx);
  const byCategory = expenseBreakdown(monthTx, (tx) => tx.category);
  const byMode = expenseBreakdown(monthTx, (tx) => tx.app ?? tx.mode, 'Not specified');
  const byPayee = expenseBreakdown(monthTx, (tx) => tx.payee, '').filter((p) => p.name).slice(0, 5);

  // The selected month and the five before it, oldest first.
  const trend = useMemo(
    () =>
      Array.from({ length: TREND_MONTHS }, (_, i) => {
        const d = addMonths(month, i - (TREND_MONTHS - 1));
        return { date: d, key: monthKey(d), ...totals(inMonth(transactions, monthKey(d), salaryAtMonthEnd)) };
      }),
    [transactions, month, salaryAtMonthEnd],
  );
  const [selectedTrend, setSelectedTrend] = useState<string | null>(null);
  const trendMax = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]));
  const selected = trend.find((t) => t.key === selectedTrend) ?? trend[trend.length - 1];

  return (
    <Screen title="Analysis">
      <MonthStepper month={month} salaryAtMonthEnd={salaryAtMonthEnd} onChange={(d) => { setMonth(d); setExpanded(null); setSelectedTrend(null); }} />

      <Card>
        <View style={styles.tiles}>
          <Stat label="Income" value={money(monthTotals.income)} />
          <Stat label="Expenses" value={money(monthTotals.expense)} />
          <Stat
            label="Saved"
            value={
              monthTotals.income > 0
                ? `${Math.round((monthTotals.net / monthTotals.income) * 100)}%`
                : '—'
            }
          />
        </View>
      </Card>

      <Card
        collapsible
        summary={money(monthTotals.expense)}
        title="Spending by category" description="Tap a category to see its subcategories.">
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
              <View key={row.name}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => setExpanded(isOpen ? null : row.name)}
                >
                  <BarRow
                    label={`${row.name} ${isOpen ? '▴' : '▾'}`}
                    value={row.amount}
                    max={byCategory[0].amount}
                    detail={`${money(row.amount)} · ${Math.round((row.amount / monthTotals.expense) * 100)}%`}
                  />
                </Pressable>
                {isOpen && (
                  <View style={styles.nested}>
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
                  </View>
                )}
              </View>
            );
          })
        )}
      </Card>

      <Card
        collapsible
        summary="Last 6 months"
        title="Income vs expenses" description="Last 6 months. Tap a month for its numbers.">
        <View style={styles.legend}>
          <LegendItem color={chart.series1} label="Income" />
          <LegendItem color={chart.series2} label="Expenses" />
        </View>
        <View style={styles.chart}>
          {trend.map((t) => {
            const isSelected = t.key === selected.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="button"
                accessibilityLabel={`${MONTHS[t.date.getMonth()]}: income ${money(t.income)}, expenses ${money(t.expense)}`}
                onPress={() => setSelectedTrend(t.key)}
                style={[styles.column, isSelected && styles.columnSelected]}
              >
                <View style={styles.bars}>
                  <View
                    style={[styles.bar, { height: (t.income / trendMax) * CHART_HEIGHT, backgroundColor: chart.series1 }]}
                  />
                  <View
                    style={[styles.bar, { height: (t.expense / trendMax) * CHART_HEIGHT, backgroundColor: chart.series2 }]}
                  />
                </View>
                <Text style={[styles.columnLabel, isSelected && styles.columnLabelSelected]}>
                  {MONTHS[t.date.getMonth()]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.selectedBox}>
          <Text style={ui.strong}>
            {MONTHS[selected.date.getMonth()]} {selected.date.getFullYear()}
          </Text>
          <View style={ui.spaceBetween}>
            <Text style={ui.muted}>Income</Text>
            <Text style={ui.body}>{money(selected.income)}</Text>
          </View>
          <View style={ui.spaceBetween}>
            <Text style={ui.muted}>Expenses</Text>
            <Text style={ui.body}>{money(selected.expense)}</Text>
          </View>
          <View style={ui.spaceBetween}>
            <Text style={ui.muted}>Net</Text>
            <Text style={ui.strong}>{money(selected.net, true)}</Text>
          </View>
        </View>
      </Card>

      <Card collapsible summary={countOf(byMode.length, 'method')} title="By payment method">
        {byMode.length === 0 ? (
          <EmptyState text="No expenses in this month." />
        ) : (
          byMode.map((row) => (
            <BarRow
              key={row.name}
              label={row.name}
              value={row.amount}
              max={byMode[0].amount}
              detail={`${money(row.amount)} · ${Math.round((row.amount / monthTotals.expense) * 100)}%`}
            />
          ))
        )}
      </Card>

      <Card collapsible summary={countOf(byPayee.length, 'payee')} title="Top payees">
        {byPayee.length === 0 ? (
          <EmptyState text="No payees recorded in this month." />
        ) : (
          byPayee.map((row, i) => (
            <View key={row.name} style={[ui.spaceBetween, styles.payeeRow]}>
              <Text style={ui.body} numberOfLines={1}>
                {i + 1}. {row.name}
              </Text>
              <Text style={ui.strong}>{money(row.amount)}</Text>
            </View>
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
}: {
  label: string;
  value: number;
  max: number;
  detail: string;
  small?: boolean;
}) {
  return (
    <View style={styles.barRow}>
      <View style={ui.spaceBetween}>
        <Text style={small ? ui.muted : ui.body} numberOfLines={1}>
          {label}
        </Text>
        <Text style={small ? ui.muted : styles.barDetail}>{detail}</Text>
      </View>
      <View style={styles.hTrack}>
        <View
          style={[
            styles.hFill,
            { width: `${max > 0 ? (value / max) * 100 : 0}%`, backgroundColor: chart.series1, opacity: small ? 0.7 : 1 },
          ]}
        />
      </View>
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View style={[ui.row, { gap: 6 }]}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={ui.muted}>{label}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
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
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.background, gap: 2 },
  tileValue: { fontSize: 17, fontWeight: '700', color: colors.text },
  barRow: { gap: 6, paddingVertical: 7 },
  barDetail: { fontSize: 14, fontWeight: '600', color: colors.label },
  hTrack: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: 4 },
  nested: {
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.primarySoft,
    marginBottom: 4,
  },
  legend: { flexDirection: 'row', gap: 16, marginBottom: 12 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  column: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 6,
    borderRadius: 8,
  },
  columnSelected: { backgroundColor: colors.track },
  bars: {
    height: CHART_HEIGHT,
    alignSelf: 'stretch',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
  },
  bar: {
    width: 12,
    minHeight: 0,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  columnLabel: { marginTop: 6, marginBottom: 6, fontSize: 12, color: colors.textMuted },
  columnLabelSelected: { fontWeight: '700', color: colors.text },
  selectedBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.background,
    gap: 4,
  },
  payeeRow: { paddingVertical: 8, gap: 12 },
});
