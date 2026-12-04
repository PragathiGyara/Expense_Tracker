import { useEffect, useMemo, useState } from 'react';
import { ChipSelector } from '../components/ChipSelector';
import { DateStepper } from '../components/DateStepper';
import { OpeningBalancePrompt } from '../components/OpeningBalancePrompt';
import { Banner, Field, Input, PrimaryButton, Screen, SecondaryButton } from '../components/ui';
import { useData } from '../data/DataContext';
import { Frequency, Transaction, TransactionDraft, TransactionType } from '../types';
import { fromISODate, toISODate, today } from '../utils/date';
import { formatMoney, parseAmount } from '../utils/money';

type Props = {
  /** When set, the form edits this transaction instead of adding a new one. */
  editing: Transaction | null;
  /** Called after an edit is saved, deleted or cancelled. */
  onDoneEditing: () => void;
};

const TYPES: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
];

const REPEAT_LABELS = ['Does not repeat', 'Weekly', 'Monthly'] as const;
const REPEAT_VALUES: Record<string, Frequency | null> = {
  'Does not repeat': null,
  Weekly: 'weekly',
  Monthly: 'monthly',
};

/** Keeps a selection only while it still exists in the (editable) option list. */
const keepIfPresent = (value: string | null, options: string[]) =>
  value !== null && options.includes(value) ? value : null;

export function AddTransactionScreen({ editing, onDoneEditing }: Props) {
  const { data, actions } = useData();
  const { settings, accounts } = data;
  const { categories, paymentModes, paymentApps, items, incomeSources } = settings;
  const symbol = settings.preferences.currencySymbol;

  const [type, setType] = useState<TransactionType>(editing?.type ?? 'expense');
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [date, setDate] = useState(() => (editing ? fromISODate(editing.date) : today()));
  const [category, setCategory] = useState<string | null>(editing?.category ?? null);
  const [subcategory, setSubcategory] = useState<string | null>(editing?.subcategory ?? null);
  const [itemPurpose, setItemPurpose] = useState(editing?.itemPurpose ?? '');
  const [payee, setPayee] = useState(editing?.payee ?? '');
  const [mode, setMode] = useState<string | null>(editing ? editing.mode : paymentModes[0]?.name ?? null);
  const [paymentApp, setPaymentApp] = useState<string | null>(editing?.app ?? paymentApps[0] ?? null);
  const [account, setAccount] = useState<string | null>(editing?.account ?? null);
  const [toAccount, setToAccount] = useState<string | null>(editing?.toAccount ?? null);
  const [repeat, setRepeat] = useState<string>('Does not repeat');
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [balancePromptFor, setBalancePromptFor] = useState<string | null>(null);

  const isTransfer = type === 'transfer';
  const isIncome = type === 'income';
  const categoryOptions = categories.filter((c) => c.kind === type).map((c) => c.name);
  const selectedCategory = categories.find((c) => c.name === category && c.kind === type);
  const subcategoryOptions = selectedCategory?.subcategories ?? [];
  const modeNames = paymentModes.map((m) => m.name);
  const showPaymentApp = type === 'expense' && (paymentModes.find((m) => m.name === mode)?.usesApp ?? false);
  const accountNames = accounts.map((a) => a.name);

  // "+ Add" on each list saves the new option straight into Settings.
  const updateSettings = (patch: Partial<typeof settings>) => actions.update('settings', { ...settings, ...patch });
  const addAccount = (name: string) => actions.update('accounts', [...accounts, { name, openingBalance: 0 }]);

  /** Picking "Received into": ask for the opening balance if it was never set. */
  const selectAccount = (name: string | null) => {
    setAccount(name);
    if (!name || !isIncome) return;
    const picked = accounts.find((a) => a.name === name);
    // A just-added account isn't in `accounts` yet, and starts unset too.
    if (!picked?.openingBalanceSet) setBalancePromptFor(name);
  };

  const saveOpeningBalance = (value: number) => {
    const name = balancePromptFor;
    setBalancePromptFor(null);
    if (!name) return;
    actions.update(
      'accounts',
      accounts.map((a) => (a.name === name ? { ...a, openingBalance: value, openingBalanceSet: true } : a)),
    );
  };

  const categoryNameTaken = (name: string) => {
    const other = categories.find((c) => c.kind !== type && c.name.toLowerCase() === name.toLowerCase());
    return other ? `"${other.name}" is already an ${other.kind} category.` : null;
  };
  const typedItem = itemPurpose.trim();
  const canSaveItem = !!typedItem && !items.some((i) => i.toLowerCase() === typedItem.toLowerCase());
  // Keep an edited transaction's old source visible even if it was removed from the list.
  const sourceOptions = payee.trim() && !incomeSources.includes(payee) ? [...incomeSources, payee] : incomeSources;

  const itemSuggestions = useMemo(() => {
    const query = itemPurpose.trim().toLowerCase();
    return items.filter((item) => item.toLowerCase() !== query && item.toLowerCase().includes(query)).slice(0, 8);
  }, [items, itemPurpose]);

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

  const clearMessages = () => {
    setError(null);
    setSavedMessage(null);
  };

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    setCategory(null);
    setSubcategory(null);
    // Expense payees and income sources are different lists.
    setPayee('');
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
    if (isIncome) {
      const missing = [
        !category && 'category',
        !payee.trim() && '“Received from”',
        !account && '“Received into”',
      ].filter(Boolean);
      if (missing.length) {
        setError(`Choose ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`);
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
      category: isTransfer ? null : category,
      subcategory: isTransfer ? null : subcategory,
      // Income has no item field; an edited income keeps whatever it had before.
      itemPurpose: isIncome ? (editing?.type === 'income' ? editing.itemPurpose : '') : itemPurpose.trim(),
      payee: isTransfer ? '' : payee.trim(),
      mode: type === 'expense' ? mode : null,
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
    // Income doesn't repeat; only expenses and transfers can.
    const frequency = isIncome ? null : REPEAT_VALUES[repeat];
    if (frequency) actions.addRecurring(draft, frequency);

    setError(null);
    const label = draft.itemPurpose || draft.category || TYPES.find((t) => t.value === type)!.label;
    setSavedMessage(`Saved: ${label} — ${formatMoney(value, symbol)}${frequency ? ` · repeats ${frequency}` : ''}`);
    // Clear per-transaction fields; keep type/date/mode/app/accounts since they often repeat.
    setAmount('');
    setItemPurpose('');
    setCategory(null);
    setSubcategory(null);
    setPayee('');
    setRepeat('Does not repeat');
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        <div className="segmented" role="group" aria-label="Transaction type">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={t.value === type}
              onClick={() => handleTypeChange(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Field label="Amount *">
          <div className="amount-box">
            <span className="symbol">{symbol}</span>
            <input
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                clearMessages();
              }}
              placeholder="0.00"
              inputMode="decimal"
              aria-label="Amount"
              autoFocus={!!editing}
            />
          </div>
        </Field>

        <Field label="Date">
          <DateStepper value={date} onChange={setDate} />
        </Field>

        {!isTransfer && (
          <Field label={isIncome ? 'Category *' : 'Category'}>
            <ChipSelector
              options={categoryOptions}
              selected={category}
              onSelect={(value) => {
                setCategory(value);
                setSubcategory(null);
              }}
              allowDeselect
              emptyText={`No ${type} categories yet.`}
              onAdd={(name) =>
                updateSettings({
                  categories: [...categories, { name, kind: type as 'expense' | 'income', subcategories: [] }],
                })
              }
              addPlaceholder={`New ${type} category`}
              validate={categoryNameTaken}
            />
          </Field>
        )}

        {!isTransfer && selectedCategory && (
          <Field label="Subcategory">
            <ChipSelector
              options={subcategoryOptions}
              selected={subcategory}
              onSelect={setSubcategory}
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
                setItemPurpose(text);
                clearMessages();
              }}
              placeholder={isTransfer ? 'e.g. Moved savings' : 'What was it for?'}
              aria-label={type === 'expense' ? 'Item or purpose' : 'Note'}
            />
            {!isTransfer && (itemSuggestions.length > 0 || canSaveItem) && (
              <div className="suggestions">
                {itemSuggestions.map((item) => (
                  <button key={item} type="button" className="suggestion" onClick={() => setItemPurpose(item)}>
                    {item}
                  </button>
                ))}
                {canSaveItem && (
                  <button
                    type="button"
                    className="suggestion save"
                    onClick={() => updateSettings({ items: [...items, typedItem] })}
                  >
                    + Save “{typedItem}” as quick pick
                  </button>
                )}
              </div>
            )}
          </Field>
        )}

        {isIncome && (
          <Field label="Received from *">
            <ChipSelector
              options={sourceOptions}
              selected={payee.trim() ? payee : null}
              onSelect={(value) => setPayee(value ?? '')}
              allowDeselect
              onAdd={(name) => updateSettings({ incomeSources: [...incomeSources, name] })}
              addPlaceholder="Employer, client, person…"
              emptyText="No sources yet — click Add to create one."
            />
          </Field>
        )}

        {type === 'expense' && (
          <Field label="Payee">
            <Input value={payee} onChangeText={setPayee} placeholder="Person or merchant" aria-label="Payee" />
          </Field>
        )}

        {type === 'expense' && (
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

        <Field label={isTransfer ? 'From account *' : isIncome ? 'Received into *' : 'Account'}>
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

        {!editing && !isIncome && (
          <Field label="Repeat">
            <ChipSelector options={[...REPEAT_LABELS]} selected={repeat} onSelect={(v) => v && setRepeat(v)} />
          </Field>
        )}

        {error && <Banner kind="error" text={error} />}
        {savedMessage && <Banner kind="success" text={savedMessage} />}

        <PrimaryButton label={editing ? 'Save Changes' : 'Save Transaction'} onPress={handleSave} />

        {editing && (
          <button type="button" className="delete-link" onClick={handleDelete}>
            {confirmDelete ? 'Click again to delete permanently' : 'Delete transaction'}
          </button>
        )}
      </form>
      <OpeningBalancePrompt
        account={balancePromptFor}
        symbol={symbol}
        onSave={saveOpeningBalance}
        onDismiss={() => setBalancePromptFor(null)}
      />
    </Screen>
  );
}
