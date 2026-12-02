import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChipSelector } from '../components/ChipSelector';
import { EditableList } from '../components/EditableList';
import { Card, EmptyState, Input, ProgressBar, Screen, SecondaryButton, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { currentPeriod, formatRelativeDate, monthKey, toISODate, today } from '../utils/date';
import { accountBalance, inMonth, spentInCategory } from '../utils/finance';
import { formatMoney, newId, parseAmount } from '../utils/money';

/** Like parseAmount, but allows 0 and negative values (e.g. an overdrawn opening balance). */
const parseBalance = (text: string) => {
  const trimmed = text.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Number(trimmed);
};

export function FinancialManagementScreen() {
  const { data, actions } = useData();
  const { accounts, budgets, goals, recurring, transactions, settings } = data;
  const symbol = settings.preferences.currencySymbol;
  const money = (n: number) => formatMoney(n, symbol);

  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);
  const [balanceDraft, setBalanceDraft] = useState('');
  const [budgetCategory, setBudgetCategory] = useState<string | null>(null);
  const [budgetAmount, setBudgetAmount] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalContribution, setGoalContribution] = useState<{ id: string; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState<{ section: string; text: string } | null>(null);

  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;
  const thisMonth = inMonth(transactions, monthKey(currentPeriod(salaryAtMonthEnd)), salaryAtMonthEnd);
  const expenseCategories = settings.categories.filter((c) => c.kind === 'expense').map((c) => c.name);
  const unbudgeted = expenseCategories.filter((c) => !budgets.some((b) => b.category === c));

  /** Two taps to delete, since Alert.alert does nothing on web. */
  const confirmThen = (key: string, action: () => void) => {
    if (confirmDelete === key) {
      action();
      setConfirmDelete(null);
    } else {
      setConfirmDelete(key);
    }
  };

  const showError = (section: string, text: string) => setError({ section, text });
  const errorFor = (section: string) =>
    error?.section === section ? <Text style={styles.error}>{error.text}</Text> : null;

  const addBudget = () => {
    const limit = parseAmount(budgetAmount);
    if (!budgetCategory) return showError('budget', 'Choose a category.');
    if (limit === null) return showError('budget', 'Enter a valid monthly limit.');
    actions.update('budgets', [...budgets, { category: budgetCategory, monthlyLimit: limit }]);
    setBudgetCategory(null);
    setBudgetAmount('');
    setError(null);
  };

  const addGoal = () => {
    const target = parseAmount(goalTarget);
    if (!goalName.trim()) return showError('goal', 'Enter a goal name.');
    if (target === null) return showError('goal', 'Enter a valid target amount.');
    actions.update('goals', [...goals, { id: newId(), name: goalName.trim(), target, saved: 0 }]);
    setGoalName('');
    setGoalTarget('');
    setError(null);
  };

  const addToGoal = (id: string) => {
    const value = goalContribution ? parseAmount(goalContribution.text) : null;
    if (value === null) return showError(`goal-${id}`, 'Enter a valid amount.');
    actions.update(
      'goals',
      goals.map((g) => (g.id === id ? { ...g, saved: g.saved + value } : g)),
    );
    setGoalContribution(null);
    setError(null);
  };

  return (
    <Screen title="Manage">
      <Card title="Accounts" description="Tap an account to set its opening balance.">
        <EditableList
          items={accounts.map((a) => a.name)}
          addPlaceholder="New account (e.g. ICICI)"
          onAdd={(name) => actions.update('accounts', [...accounts, { name, openingBalance: 0 }])}
          onRename={(index, name) => {
            if (expandedAccount === accounts[index].name) setExpandedAccount(name);
            actions.renameAccount(accounts[index].name, name);
          }}
          onRemove={(index) => actions.update('accounts', accounts.filter((_, i) => i !== index))}
          onPressItem={(index) => {
            const account = accounts[index];
            const isOpen = expandedAccount === account.name;
            setExpandedAccount(isOpen ? null : account.name);
            setBalanceDraft(String(account.openingBalance));
            setError(null);
          }}
          renderItemExtra={(index) => (
            <Text style={styles.balance}>{money(accountBalance(accounts[index], transactions))}</Text>
          )}
          renderItemBelow={(index) => {
            const account = accounts[index];
            if (expandedAccount !== account.name) return null;
            return (
              <View style={styles.nested}>
                <Text style={ui.muted}>Opening balance (before any recorded transactions)</Text>
                <View style={[ui.row, { gap: 8, marginTop: 6 }]}>
                  <Input
                    value={balanceDraft}
                    onChangeText={setBalanceDraft}
                    keyboardType="numbers-and-punctuation"
                    style={styles.flexInput}
                  />
                  <SecondaryButton
                    label="Save"
                    onPress={() => {
                      const value = parseBalance(balanceDraft);
                      if (value === null) return showError('account', 'Enter a number, e.g. 5000 or -200.');
                      actions.update(
                        'accounts',
                        accounts.map((a, i) => (i === index ? { ...a, openingBalance: value } : a)),
                      );
                      setExpandedAccount(null);
                      setError(null);
                    }}
                  />
                </View>
                {errorFor('account')}
              </View>
            );
          }}
        />
      </Card>

      <Card title="Monthly budgets" description="Spending limits per category, reset each month.">
        {budgets.length === 0 && <EmptyState text="No budgets yet." />}
        {budgets.map((b) => {
          const spent = spentInCategory(thisMonth, b.category);
          const key = `budget-${b.category}`;
          return (
            <View key={b.category} style={styles.item}>
              <View style={ui.spaceBetween}>
                <Text style={ui.strong}>{b.category}</Text>
                <DeleteButton
                  confirming={confirmDelete === key}
                  onPress={() =>
                    confirmThen(key, () =>
                      actions.update('budgets', budgets.filter((x) => x.category !== b.category)),
                    )
                  }
                />
              </View>
              <ProgressBar value={spent} max={b.monthlyLimit} />
              <Text style={ui.muted}>
                {money(spent)} of {money(b.monthlyLimit)} ·{' '}
                {spent > b.monthlyLimit
                  ? `${money(spent - b.monthlyLimit)} over`
                  : `${money(b.monthlyLimit - spent)} left`}
              </Text>
            </View>
          );
        })}
        <View style={styles.addBox}>
          <Text style={styles.addTitle}>Add a budget</Text>
          <ChipSelector
            options={unbudgeted}
            selected={budgetCategory}
            onSelect={setBudgetCategory}
            emptyText="Every expense category already has a budget."
          />
          <View style={[ui.row, { gap: 8, marginTop: 10 }]}>
            <Input
              value={budgetAmount}
              onChangeText={setBudgetAmount}
              placeholder={`Monthly limit (${symbol})`}
              keyboardType="decimal-pad"
              style={styles.flexInput}
            />
            <SecondaryButton label="Add" onPress={addBudget} />
          </View>
          {errorFor('budget')}
        </View>
      </Card>

      <Card title="Savings goals">
        {goals.length === 0 && <EmptyState text="No goals yet." />}
        {goals.map((g) => {
          const key = `goal-${g.id}`;
          const adding = goalContribution?.id === g.id;
          const done = g.saved >= g.target;
          return (
            <View key={g.id} style={styles.item}>
              <View style={ui.spaceBetween}>
                <Text style={ui.strong}>
                  {g.name}
                  {done ? ' ✓' : ''}
                </Text>
                <View style={[ui.row, { gap: 4 }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add money to ${g.name}`}
                    onPress={() => setGoalContribution(adding ? null : { id: g.id, text: '' })}
                    style={styles.iconButton}
                  >
                    <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
                  </Pressable>
                  <DeleteButton
                    confirming={confirmDelete === key}
                    onPress={() => confirmThen(key, () => actions.update('goals', goals.filter((x) => x.id !== g.id)))}
                  />
                </View>
              </View>
              <ProgressBar value={Math.min(g.saved, g.target)} max={g.target} />
              <Text style={ui.muted}>
                {money(g.saved)} of {money(g.target)} · {Math.min(100, Math.round((g.saved / g.target) * 100))}%
              </Text>
              {adding && (
                <View>
                  <View style={[ui.row, { gap: 8, marginTop: 4 }]}>
                    <Input
                      value={goalContribution.text}
                      onChangeText={(text) => setGoalContribution({ id: g.id, text })}
                      placeholder={`Amount to add (${symbol})`}
                      keyboardType="decimal-pad"
                      autoFocus
                      style={styles.flexInput}
                    />
                    <SecondaryButton label="Add" onPress={() => addToGoal(g.id)} />
                  </View>
                  {errorFor(`goal-${g.id}`)}
                </View>
              )}
            </View>
          );
        })}
        <View style={styles.addBox}>
          <Text style={styles.addTitle}>Add a goal</Text>
          <Input value={goalName} onChangeText={setGoalName} placeholder="Goal name (e.g. New laptop)" />
          <View style={[ui.row, { gap: 8, marginTop: 8 }]}>
            <Input
              value={goalTarget}
              onChangeText={setGoalTarget}
              placeholder={`Target (${symbol})`}
              keyboardType="decimal-pad"
              style={styles.flexInput}
            />
            <SecondaryButton label="Add" onPress={addGoal} />
          </View>
          {errorFor('goal')}
        </View>
      </Card>

      <Card
        title="Recurring transactions"
        description="Create one by choosing Weekly or Monthly under “Repeat” on the Add screen."
      >
        {recurring.length === 0 && <EmptyState text="No recurring transactions yet." />}
        {[...recurring]
          .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
          .map((r) => {
            const key = `recurring-${r.id}`;
            const due = r.nextDate <= toISODate(today());
            return (
              <View key={r.id} style={[ui.spaceBetween, styles.recurringRow]}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.body} numberOfLines={1}>
                    {r.template.itemPurpose || r.template.category || 'Recurring'} · {money(r.template.amount)}
                  </Text>
                  <Text style={[ui.muted, due && { color: colors.danger }]}>
                    {r.frequency === 'weekly' ? 'Weekly' : 'Monthly'} · next {formatRelativeDate(r.nextDate)}
                    {due ? ' (due)' : ''}
                  </Text>
                </View>
                <SecondaryButton label="Record now" onPress={() => actions.recordRecurring(r.id)} />
                <DeleteButton
                  confirming={confirmDelete === key}
                  onPress={() =>
                    confirmThen(key, () => actions.update('recurring', recurring.filter((x) => x.id !== r.id)))
                  }
                />
              </View>
            );
          })}
      </Card>
    </Screen>
  );
}

function DeleteButton({ confirming, onPress }: { confirming: boolean; onPress: () => void }) {
  if (confirming) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.confirmDelete}>
        <Text style={styles.confirmDeleteText}>Delete?</Text>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Delete" onPress={onPress} style={styles.iconButton}>
      <Ionicons name="trash-outline" size={19} color={colors.danger} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  balance: { fontSize: 15, fontWeight: '700', color: colors.text, marginRight: 4 },
  nested: {
    marginTop: 4,
    marginBottom: 8,
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.primarySoft,
  },
  flexInput: { flex: 1, height: 44 },
  item: {
    gap: 6,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  addBox: { marginTop: 12, gap: 8 },
  addTitle: { fontSize: 14, fontWeight: '600', color: colors.label },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  confirmDelete: {
    height: 32,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
  },
  confirmDeleteText: { fontSize: 13, fontWeight: '700', color: colors.danger },
  recurringRow: {
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  error: { marginTop: 6, fontSize: 13, color: colors.danger },
});
