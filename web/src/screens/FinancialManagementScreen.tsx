import { PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { ChipSelector } from '../components/ChipSelector';
import { Card, DeleteButton, EmptyState, Input, ProgressBar, Screen, SecondaryButton } from '../components/ui';
import { useData } from '../data/DataContext';
import { currentPeriod, formatRelativeDate, monthKey, toISODate, today } from '../utils/date';
import { inMonth, spentInCategory } from '../utils/finance';
import { formatMoney, newId, parseAmount } from '../utils/money';

export function FinancialManagementScreen() {
  const { data, actions } = useData();
  const { budgets, goals, recurring, transactions, settings } = data;
  const symbol = settings.preferences.currencySymbol;
  const money = (n: number) => formatMoney(n, symbol);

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

  /** Two clicks to delete. */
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
    error?.section === section ? <p className="error-text">{error.text}</p> : null;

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
      <Card title="Monthly budgets" description="Spending limits per category, reset each month.">
        {budgets.length === 0 && <EmptyState text="No budgets yet." />}
        {budgets.map((b) => {
          const spent = spentInCategory(thisMonth, b.category);
          const key = `budget-${b.category}`;
          return (
            <div key={b.category} className="list-row" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="space-between">
                <span className="strong">{b.category}</span>
                <DeleteButton
                  label={`Delete ${b.category} budget`}
                  confirming={confirmDelete === key}
                  onPress={() =>
                    confirmThen(key, () => actions.update('budgets', budgets.filter((x) => x.category !== b.category)))
                  }
                />
              </div>
              <ProgressBar value={spent} max={b.monthlyLimit} />
              <span className="muted">
                {money(spent)} of {money(b.monthlyLimit)} ·{' '}
                {spent > b.monthlyLimit ? `${money(spent - b.monthlyLimit)} over` : `${money(b.monthlyLimit - spent)} left`}
              </span>
            </div>
          );
        })}
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="field-label" style={{ margin: 0 }}>
            Add a budget
          </span>
          <ChipSelector
            label="Budget category"
            options={unbudgeted}
            selected={budgetCategory}
            onSelect={setBudgetCategory}
            emptyText="Every expense category already has a budget."
          />
          <div className="row gap-8" style={{ marginTop: 2 }}>
            <Input
              small
              className="flex-1"
              value={budgetAmount}
              onChangeText={setBudgetAmount}
              onSubmit={addBudget}
              placeholder={`Monthly limit (${symbol})`}
              aria-label="Monthly limit"
              inputMode="decimal"
            />
            <SecondaryButton label="Add" onPress={addBudget} />
          </div>
          {errorFor('budget')}
        </div>
      </Card>

      <Card title="Savings goals">
        {goals.length === 0 && <EmptyState text="No goals yet." />}
        {goals.map((g) => {
          const key = `goal-${g.id}`;
          const adding = goalContribution?.id === g.id;
          const done = g.saved >= g.target;
          return (
            <div key={g.id} className="list-row" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="space-between">
                <span className="strong">
                  {g.name}
                  {done ? ' ✓' : ''}
                </span>
                <div className="row gap-4">
                  <button
                    type="button"
                    className="icon-btn primary"
                    aria-label={`Add money to ${g.name}`}
                    title="Add money"
                    onClick={() => setGoalContribution(adding ? null : { id: g.id, text: '' })}
                  >
                    <PlusCircle size={21} />
                  </button>
                  <DeleteButton
                    label={`Delete ${g.name}`}
                    confirming={confirmDelete === key}
                    onPress={() => confirmThen(key, () => actions.update('goals', goals.filter((x) => x.id !== g.id)))}
                  />
                </div>
              </div>
              <ProgressBar value={Math.min(g.saved, g.target)} max={g.target} />
              <span className="muted">
                {money(g.saved)} of {money(g.target)} · {Math.min(100, Math.round((g.saved / g.target) * 100))}%
              </span>
              {adding && (
                <div>
                  <div className="row gap-8" style={{ marginTop: 4 }}>
                    <Input
                      small
                      className="flex-1"
                      value={goalContribution.text}
                      onChangeText={(text) => setGoalContribution({ id: g.id, text })}
                      onSubmit={() => addToGoal(g.id)}
                      placeholder={`Amount to add (${symbol})`}
                      aria-label={`Amount to add to ${g.name}`}
                      inputMode="decimal"
                      autoFocus
                    />
                    <SecondaryButton label="Add" onPress={() => addToGoal(g.id)} />
                  </div>
                  {errorFor(`goal-${g.id}`)}
                </div>
              )}
            </div>
          );
        })}
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="field-label" style={{ margin: 0 }}>
            Add a goal
          </span>
          <Input
            small
            value={goalName}
            onChangeText={setGoalName}
            onSubmit={addGoal}
            placeholder="Goal name (e.g. New laptop)"
            aria-label="Goal name"
          />
          <div className="row gap-8">
            <Input
              small
              className="flex-1"
              value={goalTarget}
              onChangeText={setGoalTarget}
              onSubmit={addGoal}
              placeholder={`Target (${symbol})`}
              aria-label="Target amount"
              inputMode="decimal"
            />
            <SecondaryButton label="Add" onPress={addGoal} />
          </div>
          {errorFor('goal')}
        </div>
      </Card>

      {/* New repeats can no longer be created; this only lists ones made earlier. */}
      {recurring.length > 0 && (
        <Card title="Recurring transactions" description="Repeating transactions you set up earlier.">
          {[...recurring]
            .sort((a, b) => a.nextDate.localeCompare(b.nextDate))
            .map((r) => {
              const key = `recurring-${r.id}`;
              const due = r.nextDate <= toISODate(today());
              return (
                <div key={r.id} className="list-row space-between gap-8">
                  <div className="flex-1">
                    <div className="body truncate">
                      {r.template.itemPurpose || r.template.category || 'Recurring'} · {money(r.template.amount)}
                    </div>
                    <div className="muted" style={due ? { color: 'var(--danger)' } : undefined}>
                      {r.frequency === 'weekly' ? 'Weekly' : 'Monthly'} · next {formatRelativeDate(r.nextDate)}
                      {due ? ' (due)' : ''}
                    </div>
                  </div>
                  <SecondaryButton label="Record now" onPress={() => actions.recordRecurring(r.id)} />
                  <DeleteButton
                    label="Delete recurring transaction"
                    confirming={confirmDelete === key}
                    onPress={() =>
                      confirmThen(key, () => actions.update('recurring', recurring.filter((x) => x.id !== r.id)))
                    }
                  />
                </div>
              );
            })}
        </Card>
      )}
    </Screen>
  );
}
