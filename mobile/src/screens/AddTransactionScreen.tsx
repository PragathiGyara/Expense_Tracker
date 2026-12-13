import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChipSelector } from '../components/ChipSelector';
import { DateStepper } from '../components/DateStepper';
import { OpeningBalancePrompt } from '../components/OpeningBalancePrompt';
import { Banner, Field, Input, PrimaryButton, Screen, SecondaryButton } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { Transaction, TransactionDraft, TransactionType } from '../types';
import { fromISODate, toISODate, today } from '../utils/date';
import { isPeopleType, lastDetailsByItem } from '../utils/finance';
import { formatMoney, parseAmount } from '../utils/money';

type Props = {
  /** When set, the form edits this transaction instead of adding a new one. */
  editing: Transaction | null;
  /** Called after an edit is saved, deleted or cancelled. */
  onDoneEditing: () => void;
  /** Sets the date when it changes (e.g. "Add" on a day in History); `at` tells repeat picks apart. */
  startDate?: { date: string; at: number } | null;
};

const TYPES: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  // Money given to or received from family and friends; the Sent / Received switch picks the type.
  { value: 'sent', label: 'People' },
];

const DIRECTIONS: { value: TransactionType; label: string }[] = [
  { value: 'sent', label: 'Sent' },
  { value: 'received', label: 'Received' },
];

/** Types that share the payee box: switching between them keeps what was typed. */
const payeeGroup = (type: TransactionType) => (isPeopleType(type) ? 'people' : type);

type AutoField = 'category' | 'subcategory' | 'payee';
/** How long fields filled in from the item stay highlighted. */
const FLASH_MS = 3000;

/** Keeps a selection only while it still exists in the (editable) option list. */
const keepIfPresent = (value: string | null, options: string[]) =>
  value !== null && options.includes(value) ? value : null;

export function AddTransactionScreen({ editing, onDoneEditing, startDate }: Props) {
  const { data, actions } = useData();
  const { settings, accounts } = data;
  const { categories, paymentModes, paymentApps, items, payees, people, incomeSources } = settings;
  const symbol = settings.preferences.currencySymbol;

  const [type, setType] = useState<TransactionType>(editing?.type ?? 'expense');
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [date, setDate] = useState(() => (editing ? fromISODate(editing.date) : today()));
  const [category, setCategory] = useState<string | null>(editing?.category ?? null);
  const [subcategory, setSubcategory] = useState<string | null>(editing?.subcategory ?? null);
  const [itemPurpose, setItemPurpose] = useState(editing?.itemPurpose ?? '');
  // Auto-fill from the item: a field is left alone once the user sets it (or when editing one that has it).
  const [categoryChosen, setCategoryChosen] = useState(!!editing?.category);
  const [payeeChosen, setPayeeChosen] = useState(!!editing?.payee);
  // What is filled in from the item right now, and the fields to highlight for a few seconds.
  const [autoFilled, setAutoFilled] = useState<{ from: string; fields: AutoField[] } | null>(null);
  const [flashing, setFlashing] = useState<AutoField[]>([]);
  const [payee, setPayee] = useState(editing?.payee ?? '');
  const [mode, setMode] = useState<string | null>(
    editing ? editing.mode : paymentModes[0]?.name ?? null,
  );
  const [paymentApp, setPaymentApp] = useState<string | null>(
    editing?.app ?? paymentApps[0] ?? null,
  );
  const [account, setAccount] = useState<string | null>(editing?.account ?? null);
  const [toAccount, setToAccount] = useState<string | null>(editing?.toAccount ?? null);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [balancePromptFor, setBalancePromptFor] = useState<string | null>(null);

  const isTransfer = type === 'transfer';
  const isPeople = isPeopleType(type);
  const isSent = type === 'sent';
  const isReceived = type === 'received';
  const usesPaymentMode = type === 'expense' || isSent;
  const categoryOptions = categories.filter((c) => c.kind === type).map((c) => c.name);
  const selectedCategory = categories.find((c) => c.name === category && c.kind === type);
  const subcategoryOptions = selectedCategory?.subcategories ?? [];
  const modeNames = paymentModes.map((m) => m.name);
  const showPaymentApp = usesPaymentMode && (paymentModes.find((m) => m.name === mode)?.usesApp ?? false);
  const accountNames = accounts.map((a) => a.name);
  const isIncome = type === 'income';

  // "+ Add" on each list saves the new option straight into Settings.
  const updateSettings = (patch: Partial<typeof settings>) => actions.update('settings', { ...settings, ...patch });
  const addAccount = (name: string) => actions.update('accounts', [...accounts, { name, openingBalance: 0 }]);

  /** Picking "Received into": ask for the opening balance if it was never set. */
  const selectAccount = (name: string | null) => {
    setAccount(name);
    if (!name || !(isIncome || isReceived)) return;
    const picked = accounts.find((a) => a.name === name);
    // A just-added account isn't in `accounts` yet, and starts unset too.
    if (!picked?.openingBalanceSet) setBalancePromptFor(name);
  };

  const saveOpeningBalance = (amount: number) => {
    const name = balancePromptFor;
    setBalancePromptFor(null);
    if (!name) return;
    actions.update(
      'accounts',
      accounts.map((a) => (a.name === name ? { ...a, openingBalance: amount, openingBalanceSet: true } : a)),
    );
  };
  const categoryNameTaken = (name: string) => {
    const other = categories.find((c) => c.kind !== type && c.name.toLowerCase() === name.toLowerCase());
    return other ? `"${other.name}" is already an ${other.kind} category.` : null;
  };
  const typedItem = itemPurpose.trim();
  const canSaveItem = !!typedItem && !items.some((i) => i.toLowerCase() === typedItem.toLowerCase());
  // Keep an edited transaction's old source visible even if it was removed from the list.
  const sourceOptions =
    payee.trim() && !incomeSources.includes(payee) ? [...incomeSources, payee] : incomeSources;

  const detailsByItem = useMemo(() => lastDetailsByItem(data.transactions), [data.transactions]);

  useEffect(() => {
    if (flashing.length === 0) return;
    const timer = setTimeout(() => setFlashing([]), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flashing]);

  /**
   * Typing or picking an expense item fills in the category, subcategory and payee it was last saved
   * with, unless the user set them; anything filled in from an earlier item is taken back if the new
   * one doesn't match.
   */
  const changeItem = (text: string) => {
    setItemPurpose(text);
    if (type !== 'expense') return;
    const key = text.trim().toLowerCase();
    const last = detailsByItem.get(key);
    const wasFilled = (field: AutoField) => autoFilled?.fields.includes(field) ?? false;
    const filled: AutoField[] = [];

    if (!categoryChosen) {
      const lastCategory = last?.category
        ? categories.find((c) => c.kind === 'expense' && c.name === last.category)
        : undefined;
      if (lastCategory) {
        const sub = last?.subcategory && lastCategory.subcategories.includes(last.subcategory) ? last.subcategory : null;
        setCategory(lastCategory.name);
        setSubcategory(sub);
        filled.push('category');
        if (sub) filled.push('subcategory');
      } else if (wasFilled('category')) {
        setCategory(null);
        setSubcategory(null);
      }
    }
    if (!payeeChosen) {
      if (last?.payee) {
        setPayee(last.payee);
        filled.push('payee');
      } else if (wasFilled('payee')) setPayee('');
    }

    setAutoFilled(filled.length ? { from: text.trim(), fields: filled } : null);
    // Highlight only when a different item filled them, not on every keystroke.
    if (filled.length && autoFilled?.from.toLowerCase() !== key) setFlashing(filled);
    if (!filled.length) setFlashing([]);
  };

  /** The user set these fields themselves: stop auto-filling them. */
  const takeOver = (fields: AutoField[]) => {
    setAutoFilled((a) => {
      const rest = a ? a.fields.filter((f) => !fields.includes(f)) : [];
      return a && rest.length ? { ...a, fields: rest } : null;
    });
    setFlashing((f) => f.filter((x) => !fields.includes(x)));
  };

  const pickCategory = (value: string | null) => {
    setCategory(value);
    setSubcategory(null);
    setCategoryChosen(value !== null);
    takeOver(['category', 'subcategory']);
  };

  const pickSubcategory = (value: string | null) => {
    setSubcategory(value);
    setCategoryChosen(true);
    takeOver(['category', 'subcategory']);
  };

  const changePayee = (name: string) => {
    setPayee(name);
    if (type !== 'expense') return;
    setPayeeChosen(name.trim() !== '');
    takeOver(['payee']);
  };

  const autoNote =
    autoFilled &&
    `Filled in from the last “${autoFilled.from}”: ${autoFilled.fields
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1')}.`;

  const itemSuggestions = useMemo(() => {
    const query = itemPurpose.trim().toLowerCase();
    return items
      .filter((item) => item.toLowerCase() !== query && item.toLowerCase().includes(query))
      .slice(0, 8);
  }, [items, itemPurpose]);

  // Expenses suggest saved payees; money sent or received suggests saved people.
  const savedNames = isPeople ? people : payees;
  const typedPayee = payee.trim();
  const canSavePayee = !!typedPayee && !savedNames.some((p) => p.toLowerCase() === typedPayee.toLowerCase());
  const payeeSuggestions = useMemo(() => {
    const query = typedPayee.toLowerCase();
    return savedNames.filter((p) => p.toLowerCase() !== query && p.toLowerCase().includes(query)).slice(0, 8);
  }, [savedNames, typedPayee]);

  // When options are renamed or deleted in Settings, drop selections that no longer exist.
  // Skipped while editing so an old transaction keeps its original values.
  useEffect(() => {
    if (editing) return;
    setMode((m) => keepIfPresent(m, modeNames) ?? modeNames[0] ?? null);
    setPaymentApp((a) => keepIfPresent(a, paymentApps) ?? paymentApps[0] ?? null);
    setAccount((a) => keepIfPresent(a, accountNames));
    setToAccount((a) => keepIfPresent(a, accountNames));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, accounts]);

  useEffect(() => {
    if (editing) return;
    setCategory((c) => keepIfPresent(c, categoryOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, type]);

  useEffect(() => {
    if (editing) return;
    setSubcategory((s) => keepIfPresent(s, subcategoryOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, settings]);

  useEffect(() => {
    if (!startDate) return;
    setDate(fromISODate(startDate.date));
    setError(null);
    setSavedMessage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate?.at]);

  const clearMessages = () => {
    setError(null);
    setSavedMessage(null);
  };

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    setCategory(null);
    setSubcategory(null);
    setCategoryChosen(false);
    setPayeeChosen(false);
    setAutoFilled(null);
    setFlashing([]);
    // Expense payees, income sources and people are different lists.
    if (payeeGroup(next) !== payeeGroup(type)) setPayee('');
    clearMessages();
  };

  const handleSave = () => {
    setSavedMessage(null);
    const value = parseAmount(amount);
    if (value === null) {
      setError('Enter a valid amount, e.g. 250 or 99.50.');
      return;
    }
    if (type === 'expense' && !itemPurpose.trim()) {
      setError('Enter what the expense was for.');
      return;
    }
    if (isPeople) {
      const missing = [
        !payee.trim() && (isSent ? '“Sent to”' : '“Received from”'),
        isReceived && !account && '“Received into”',
      ].filter(Boolean);
      if (missing.length) {
        setError(`Fill in ${missing.join(' and ')}.`);
        return;
      }
    }
    if (isTransfer) {
      if (!account || !toAccount) {
        setError('Choose both the “from” and “to” accounts.');
        return;
      }
      if (account === toAccount) {
        setError('The “from” and “to” accounts must be different.');
        return;
      }
    }

    const draft: TransactionDraft = {
      type,
      amount: value,
      date: toISODate(date),
      category: isTransfer || isPeople ? null : category,
      subcategory: isTransfer || isPeople ? null : subcategory,
      // Income has no item field; an edited income keeps whatever it had before.
      itemPurpose: isIncome ? (editing?.type === 'income' ? editing.itemPurpose : '') : itemPurpose.trim(),
      payee: isTransfer ? '' : payee.trim(),
      mode: usesPaymentMode ? mode : null,
      app: showPaymentApp ? paymentApp : null,
      account,
      toAccount: isTransfer ? toAccount : null,
    };

    if (editing) {
      actions.updateTransaction(editing.id, draft);
      onDoneEditing();
      return;
    }

    actions.addTransaction(draft);

    setError(null);
    const label = isPeople
      ? `${isSent ? 'Sent to' : 'Received from'} ${draft.payee}`
      : draft.itemPurpose || draft.category || TYPES.find((t) => t.value === type)!.label;
    setSavedMessage(
      `Saved: ${label} — ${formatMoney(value, symbol)}`,
    );
    // Clear per-transaction fields; keep type/date/mode/app/accounts since they often repeat.
    setAmount('');
    setItemPurpose('');
    setCategory(null);
    setSubcategory(null);
    setCategoryChosen(false);
    setPayeeChosen(false);
    setAutoFilled(null);
    setFlashing([]);
    setPayee('');
  };

  const handleDelete = () => {
    if (!editing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    actions.deleteTransaction(editing.id);
    onDoneEditing();
  };

  return (
    <Screen
      title={editing ? 'Edit Transaction' : 'Add Transaction'}
      right={editing ? <SecondaryButton label="Cancel" onPress={onDoneEditing} /> : undefined}
    >
      <View>
        <View style={styles.typeRow}>
          {TYPES.map((t) => {
            const selected = payeeGroup(t.value) === payeeGroup(type);
            return (
              <Pressable
                key={t.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => !selected && handleTypeChange(t.value)}
                style={[styles.typeButton, selected && styles.typeButtonSelected]}
              >
                <Text style={[styles.typeText, selected && styles.typeTextSelected]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {isPeople && (
          <>
            <View style={[styles.typeRow, styles.directionRow]}>
              {DIRECTIONS.map((d) => {
                const selected = d.value === type;
                return (
                  <Pressable
                    key={d.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleTypeChange(d.value)}
                    style={[styles.typeButton, styles.directionButton, selected && styles.typeButtonSelected]}
                  >
                    <Text style={[styles.typeText, styles.directionText, selected && styles.typeTextSelected]}>
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.peopleHint}>
              Money {isSent ? 'given to' : 'received from'} family or friends. It changes your account balance but
              isn't counted as {isSent ? 'an expense' : 'income'}. It does count in Net.
            </Text>
          </>
        )}

        <Field label="Amount *">
          <View style={styles.amountRow}>
            <Text style={styles.currency}>{symbol}</Text>
            <TextInput
              value={amount}
              onChangeText={(text) => {
                setAmount(text);
                clearMessages();
              }}
              placeholder="0.00"
              keyboardType="decimal-pad"
              style={styles.amountInput}
              placeholderTextColor={colors.placeholder}
            />
          </View>
        </Field>

        <Field label="Date">
          <DateStepper value={date} onChange={setDate} />
        </Field>

        {!isTransfer && !isPeople && (
          <Field label="Category" highlight={flashing.includes('category')}>
            <ChipSelector
              options={categoryOptions}
              selected={category}
              onSelect={pickCategory}
              allowDeselect
              emptyText={`No ${type} categories yet.`}
              onAdd={(name) =>
                updateSettings({
                  categories: [...categories, { name, kind: type as 'expense' | 'income', subcategories: [] }],
                })
              }
              addPlaceholder={`New ${type} category`}
              validate={categoryNameTaken}
              onReorder={(names) => {
                // Fill this kind's places in the list with the new order; the other kind stays put.
                const queue = names.map((n) => categories.find((c) => c.name === n && c.kind === type)!);
                updateSettings({ categories: categories.map((c) => (c.kind === type ? queue.shift() ?? c : c)) });
              }}
            />
          </Field>
        )}

        {!isTransfer && !isPeople && selectedCategory && (
          <Field label="Subcategory" highlight={flashing.includes('subcategory')}>
            <ChipSelector
              options={subcategoryOptions}
              selected={subcategory}
              onSelect={pickSubcategory}
              allowDeselect
              emptyText={`No subcategories for ${selectedCategory.name} yet.`}
              onAdd={(name) =>
                updateSettings({
                  categories: categories.map((c) =>
                    c === selectedCategory ? { ...c, subcategories: [...c.subcategories, name] } : c,
                  ),
                })
              }
              addPlaceholder={`New ${selectedCategory.name} subcategory`}
            />
          </Field>
        )}

        {!isIncome && (
          <Field label={type === 'expense' ? 'Item / Purpose *' : 'Note'}>
            <Input
              value={itemPurpose}
              onChangeText={(text) => {
                changeItem(text);
                clearMessages();
              }}
              placeholder={isTransfer ? 'e.g. Moved savings' : isPeople ? 'e.g. Birthday gift' : 'What was it for?'}
            />
            {type === 'expense' && autoNote && <Text style={styles.filledNote}>{autoNote}</Text>}
            {type === 'expense' && (itemSuggestions.length > 0 || canSaveItem) && (
              <View style={styles.suggestions}>
                {itemSuggestions.map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    onPress={() => changeItem(item)}
                    style={styles.suggestion}
                  >
                    <Text style={styles.suggestionText}>{item}</Text>
                  </Pressable>
                ))}
                {canSaveItem && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Save ${typedItem} as a quick pick`}
                    onPress={() => updateSettings({ items: [...items, typedItem] })}
                    style={[styles.suggestion, styles.saveItem]}
                  >
                    <Text style={[styles.suggestionText, styles.saveItemText]}>
                      + Save “{typedItem}” as quick pick
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </Field>
        )}

        {isIncome && (
          <Field label="Received from">
            <ChipSelector
              options={sourceOptions}
              selected={payee.trim() ? payee : null}
              onSelect={(value) => setPayee(value ?? '')}
              allowDeselect
              onAdd={(name) => actions.update('settings', { ...settings, incomeSources: [...incomeSources, name] })}
              addPlaceholder="Employer, client, person…"
              emptyText="No sources yet — tap Add to create one."
            />
          </Field>
        )}

        {(type === 'expense' || isPeople) && (
          <Field
            label={isSent ? 'Sent to *' : isReceived ? 'Received from *' : 'Payee'}
            highlight={type === 'expense' && flashing.includes('payee')}
          >
            <Input
              value={payee}
              onChangeText={(text) => {
                changePayee(text);
                clearMessages();
              }}
              placeholder={isPeople ? 'e.g. Mom, Ravi' : 'Person or merchant'}
            />
            {(payeeSuggestions.length > 0 || canSavePayee) && (
              <View style={styles.suggestions}>
                {payeeSuggestions.map((p) => (
                  <Pressable key={p} accessibilityRole="button" onPress={() => changePayee(p)} style={styles.suggestion}>
                    <Text style={styles.suggestionText}>{p}</Text>
                  </Pressable>
                ))}
                {canSavePayee && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Save ${typedPayee} as a quick pick`}
                    onPress={() =>
                      updateSettings(isPeople ? { people: [...people, typedPayee] } : { payees: [...payees, typedPayee] })
                    }
                    style={[styles.suggestion, styles.saveItem]}
                  >
                    <Text style={[styles.suggestionText, styles.saveItemText]}>
                      + Save “{typedPayee}” as quick pick
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </Field>
        )}

        {usesPaymentMode && (
          <Field label="Payment Mode">
            <ChipSelector
              options={modeNames}
              selected={mode}
              onSelect={setMode}
              emptyText="No payment modes yet."
              onAdd={(name) => updateSettings({ paymentModes: [...paymentModes, { name, usesApp: false }] })}
              addPlaceholder="New payment mode (e.g. Card)"
            />
          </Field>
        )}

        {showPaymentApp && (
          <Field label="Payment App">
            <ChipSelector
              options={paymentApps}
              selected={paymentApp}
              onSelect={setPaymentApp}
              emptyText="No payment apps yet."
              onAdd={(name) => updateSettings({ paymentApps: [...paymentApps, name] })}
              addPlaceholder="New payment app (e.g. Paytm)"
            />
          </Field>
        )}

        <Field
          label={isTransfer ? 'From account *' : isReceived ? 'Received into *' : isIncome ? 'Received into' : isSent ? 'From account' : 'Account'}
        >
          <ChipSelector
            options={accountNames}
            selected={account}
            onSelect={selectAccount}
            allowDeselect
            emptyText="No accounts yet."
            onAdd={addAccount}
            addPlaceholder="New account (e.g. ICICI)"
          />
        </Field>

        {isTransfer && (
          <Field label="To account *">
            <ChipSelector
              options={accountNames.filter((a) => a !== account)}
              selected={toAccount}
              onSelect={setToAccount}
              allowDeselect
              emptyText="No other accounts yet."
              onAdd={addAccount}
              existing={accountNames}
              addPlaceholder="New account (e.g. ICICI)"
            />
          </Field>
        )}

        {error && <Banner kind="error" text={error} />}
        {savedMessage && <Banner kind="success" text={savedMessage} />}

        <PrimaryButton label={editing ? 'Save Changes' : 'Save Transaction'} onPress={handleSave} />

        {editing && (
          <Pressable accessibilityRole="button" onPress={handleDelete} style={styles.deleteButton}>
            <Text style={styles.deleteText}>
              {confirmDelete ? 'Tap again to delete permanently' : 'Delete transaction'}
            </Text>
          </Pressable>
        )}
      </View>
      <OpeningBalancePrompt
        account={balancePromptFor}
        symbol={symbol}
        onSave={saveOpeningBalance}
        onDismiss={() => setBalancePromptFor(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeRow: {
    flexDirection: 'row',
    padding: 4,
    marginBottom: 20,
    borderRadius: 12,
    backgroundColor: colors.track,
  },
  typeButton: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  typeButtonSelected: {
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  typeText: { fontSize: 15, fontWeight: '600', color: colors.textMuted },
  typeTextSelected: { color: colors.text },
  directionRow: { marginBottom: 8 },
  directionButton: { height: 34 },
  directionText: { fontSize: 14 },
  filledNote: { marginTop: 6, fontSize: 13, color: colors.textMuted },
  peopleHint: { marginBottom: 16, fontSize: 13, color: colors.textMuted },
  amountRow: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  currency: { paddingLeft: 16, fontSize: 22, fontWeight: '700', color: colors.text },
  amountInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 10,
    fontSize: 22,
    fontWeight: '600',
    color: colors.text,
  },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  suggestion: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.track,
  },
  suggestionText: { fontSize: 13, color: colors.label },
  saveItem: { backgroundColor: colors.primarySoft },
  saveItemText: { color: colors.primary, fontWeight: '600' },
  deleteButton: { marginTop: 14, height: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 15, fontWeight: '600', color: colors.danger },
});
