import { useEffect, useMemo, useState } from 'react';
import { ChipSelector } from '../components/ChipSelector';
import { DateStepper } from '../components/DateStepper';
import { EditLine, LineItemsEditor, newLine, savedToEditLine } from '../components/LineItemsEditor';
import { OpeningBalancePrompt } from '../components/OpeningBalancePrompt';
import { PayeeField } from '../components/PayeeField';
import { Banner, Field, Input, PrimaryButton, Screen, SecondaryButton } from '../components/ui';
import { useData } from '../data/DataContext';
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
  /** When set, the form edits every item of this group (expenses added together). */
  editingGroup?: number | null;
};

/** Two empty item rows to start a new group with. */
const blankLines = () => [newLine(), newLine()];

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

export function AddTransactionScreen({ editing: editingTx, onDoneEditing, startDate, editingGroup = null }: Props) {
  const { data, actions } = useData();
  const { settings, accounts } = data;
  const { categories, paymentModes, paymentApps, items, incomeSources } = settings;
  const symbol = settings.preferences.currencySymbol;

  // A group being edited: its items, in the order they were added. The shared fields come from the first.
  const [groupItems] = useState(() =>
    editingGroup === null
      ? []
      : data.transactions.filter((tx) => tx.groupId === editingGroup).sort((a, b) => Number(a.id) - Number(b.id)),
  );
  const editing = editingTx ?? groupItems[0] ?? null;
  // "Several items": one expense per line, saved together as a group.
  const [grouped, setGrouped] = useState(editingGroup !== null);
  const [lines, setLines] = useState<EditLine[]>(() =>
    groupItems.length ? groupItems.map(savedToEditLine) : blankLines(),
  );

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
  const [mode, setMode] = useState<string | null>(editing ? editing.mode : paymentModes[0]?.name ?? null);
  const [paymentApp, setPaymentApp] = useState<string | null>(editing?.app ?? paymentApps[0] ?? null);
  const [account, setAccount] = useState<string | null>(editing?.account ?? null);
  const [toAccount, setToAccount] = useState<string | null>(editing?.toAccount ?? null);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [balancePromptFor, setBalancePromptFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isTransfer = type === 'transfer';
  const isIncome = type === 'income';
  const isPeople = isPeopleType(type);
  const isSent = type === 'sent';
  const isReceived = type === 'received';
  const usesPaymentMode = type === 'expense' || isSent;
  const isGroup = type === 'expense' && grouped;
  // Item rows left completely empty (like the spare second row) are ignored.
  const filledLines = lines.filter((l) => l.item.trim() || l.amount.trim());
  const lineAmounts = filledLines.map((l) => parseAmount(l.amount));
  const linesTotal = lineAmounts.reduce<number>((sum, a) => sum + (a ?? 0), 0);
  const categoryOptions = categories.filter((c) => c.kind === type).map((c) => c.name);
  const selectedCategory = categories.find((c) => c.name === category && c.kind === type);
  const subcategoryOptions = selectedCategory?.subcategories ?? [];
  const modeNames = paymentModes.map((m) => m.name);
  const showPaymentApp = usesPaymentMode && (paymentModes.find((m) => m.name === mode)?.usesApp ?? false);
  const accountNames = accounts.map((a) => a.name);

  // "+ Add" on each list saves the new option straight to the backend.
  const addAccount = (name: string) => void actions.addAccount(name);

  /** Picking "Received into" (income, money received): ask for the opening balance if it was never set. */
  const selectAccount = (name: string | null) => {
    setAccount(name);
    if (!name || !(isIncome || isReceived)) return;
    const picked = accounts.find((a) => a.name === name);
    // A just-added account isn't in `accounts` yet, and starts unset too.
    if (!picked?.openingBalanceSet) setBalancePromptFor(name);
  };

  const saveOpeningBalance = (value: number) => {
    const name = balancePromptFor;
    setBalancePromptFor(null);
    if (!name) return;
    void actions.setOpeningBalance(name, value);
  };

  const categoryNameTaken = (name: string) => {
    const other = categories.find((c) => c.kind !== type && c.name.toLowerCase() === name.toLowerCase());
    return other ? `"${other.name}" is already an ${other.kind} category.` : null;
  };
  const typedItem = itemPurpose.trim();
  const canSaveItem = !!typedItem && !items.some((i) => i.toLowerCase() === typedItem.toLowerCase());
  // Keep an edited transaction's old source visible even if it was removed from the list.
  const sourceOptions = payee.trim() && !incomeSources.includes(payee) ? [...incomeSources, payee] : incomeSources;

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

  /** Saves the item rows as one group: a new group, or the changes to the one being edited. */
  const handleSaveGroup = async () => {
    if (filledLines.length === 0) return setError('Add at least one item.');
    const problem = filledLines.findIndex((l, i) => !l.item.trim() || lineAmounts[i] === null);
    if (problem >= 0) {
      const l = filledLines[problem];
      return setError(
        `Item ${problem + 1}: ${!l.item.trim() ? 'enter what it was for' : 'enter a valid amount, e.g. 250 or 99.50'}.`,
      );
    }
    const drafts = filledLines.map((l, i) => ({
      id: l.id,
      type: 'expense' as const,
      amount: lineAmounts[i]!,
      date: toISODate(date),
      category: l.category,
      subcategory: l.subcategory,
      itemPurpose: l.item.trim(),
      payee: payee.trim(),
      mode,
      app: showPaymentApp ? paymentApp : null,
      account,
      toAccount: null,
    }));
    setSaving(true);
    const failed =
      editingGroup !== null
        ? await actions.saveGroup(editingGroup, drafts)
        : await actions.addGroup(drafts.map(({ id: _, ...draft }) => draft));
    setSaving(false);
    if (failed) return setError(`Couldn't save: ${failed}`);
    if (editingGroup !== null) return onDoneEditing();

    setError(null);
    setSavedMessage(
      `Saved a group of ${drafts.length} ${drafts.length === 1 ? 'item' : 'items'} — ${formatMoney(linesTotal, symbol)}`,
    );
    // Keep date/payee/mode/app/account for the next group; start the items afresh.
    setLines(blankLines());
  };

  const handleSave = async () => {
    if (saving) return;
    setSavedMessage(null);
    if (isGroup) return handleSaveGroup();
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

    setSaving(true);
    const failed = editing ? await actions.updateTransaction(editing.id, draft) : await actions.addTransaction(draft);
    setSaving(false);
    if (failed) {
      setError(`Couldn't save: ${failed}`);
      return;
    }
    if (editing) {
      onDoneEditing();
      return;
    }

    setError(null);
    const label = isPeople
      ? `${isSent ? 'Sent to' : 'Received from'} ${draft.payee}`
      : draft.itemPurpose || draft.category || TYPES.find((t) => t.value === type)!.label;
    setSavedMessage(`Saved: ${label} — ${formatMoney(value, symbol)}`);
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

  const handleDelete = async () => {
    if (!editing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const failed =
      editingGroup !== null ? await actions.deleteGroup(editingGroup) : await actions.deleteTransaction(editing.id);
    if (!failed) onDoneEditing();
  };

  return (
    <Screen
      title={editingGroup !== null ? 'Edit Group' : editing ? 'Edit Transaction' : 'Add Transaction'}
      right={editing ? <SecondaryButton label="Cancel" onPress={onDoneEditing} /> : undefined}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        {editingGroup === null && (
          <div className="segmented" role="group" aria-label="Transaction type">
            {TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={payeeGroup(t.value) === payeeGroup(type)}
                onClick={() => payeeGroup(t.value) !== payeeGroup(type) && handleTypeChange(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {type === 'expense' && !editingTx && editingGroup === null && (
          <div className="segmented compact" role="group" aria-label="One item or several">
            <button
              type="button"
              aria-pressed={!grouped}
              onClick={() => {
                setGrouped(false);
                clearMessages();
              }}
            >
              One item
            </button>
            <button
              type="button"
              aria-pressed={grouped}
              onClick={() => {
                setGrouped(true);
                clearMessages();
              }}
            >
              Several items (group)
            </button>
          </div>
        )}
        {isGroup && (
          <p className="hint people-hint">
            Each item is saved as its own expense with the date, payee, payment and account below. History shows them
            together as one group with its total.
          </p>
        )}

        {isPeople && (
          <>
            <div className="segmented compact" role="group" aria-label="Money sent or received">
              {DIRECTIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={d.value === type}
                  onClick={() => handleTypeChange(d.value)}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <p className="hint people-hint">
              Money {isSent ? 'given to' : 'received from'} family or friends. It changes your account balance but
              isn't counted as {isSent ? 'an expense' : 'income'}. It does count in Net.
            </p>
          </>
        )}

        {!isGroup && (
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
        )}

        <Field label="Date">
          <DateStepper value={date} onChange={setDate} />
        </Field>

        {isGroup && (
          <Field label={`Items * · ${filledLines.length} · ${formatMoney(linesTotal, symbol)}`}>
            <LineItemsEditor
              lines={lines}
              onChange={(next) => {
                setLines(next);
                clearMessages();
              }}
              minLines={1}
            />
          </Field>
        )}

        {isPeople && (
          <PayeeField
            value={payee}
            onChange={(name) => {
              setPayee(name);
              clearMessages();
            }}
            list="people"
            label={isSent ? 'Sent to *' : 'Received from *'}
            placeholder="e.g. Mom, Ravi"
          />
        )}

        {!isTransfer && !isPeople && !isGroup && (
          <Field label={isIncome ? 'Category *' : 'Category'} highlight={flashing.includes('category')}>
            <ChipSelector
              options={categoryOptions}
              selected={category}
              onSelect={pickCategory}
              allowDeselect
              emptyText={`No ${type} categories yet.`}
              onAdd={(name) => void actions.addCategory(name, type as 'expense' | 'income')}
              addPlaceholder={`New ${type} category`}
              validate={categoryNameTaken}
              onReorder={(names) => actions.reorderCategories(type as 'expense' | 'income', names)}
            />
          </Field>
        )}

        {!isTransfer && !isPeople && !isGroup && selectedCategory && (
          <Field label="Subcategory" highlight={flashing.includes('subcategory')}>
            <ChipSelector
              options={subcategoryOptions}
              selected={subcategory}
              onSelect={pickSubcategory}
              allowDeselect
              emptyText={`No subcategories for ${selectedCategory.name} yet.`}
              onAdd={(name) => void actions.addSubcategory(selectedCategory.name, name)}
              addPlaceholder={`New ${selectedCategory.name} subcategory`}
            />
          </Field>
        )}

        {!isIncome && !isGroup && (
          <Field label={type === 'expense' ? 'Item / Purpose *' : 'Note'}>
            <Input
              value={itemPurpose}
              onChangeText={(text) => {
                changeItem(text);
                clearMessages();
              }}
              placeholder={isTransfer ? 'e.g. Moved savings' : isPeople ? 'e.g. Birthday gift' : 'What was it for?'}
              aria-label={type === 'expense' ? 'Item or purpose' : 'Note'}
            />
            {type === 'expense' && autoNote && <p className="hint filled-note">{autoNote}</p>}
            {type === 'expense' && (itemSuggestions.length > 0 || canSaveItem) && (
              <div className="suggestions">
                {itemSuggestions.map((item) => (
                  <button key={item} type="button" className="suggestion" onClick={() => changeItem(item)}>
                    {item}
                  </button>
                ))}
                {canSaveItem && (
                  <button
                    type="button"
                    className="suggestion save"
                    onClick={() => actions.setItems([...items, typedItem])}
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
              onAdd={(name) => void actions.addIncomeSource(name)}
              addPlaceholder="Employer, client, person…"
              emptyText="No sources yet — click Add to create one."
            />
          </Field>
        )}

        {type === 'expense' && (
          <PayeeField value={payee} onChange={changePayee} highlight={flashing.includes('payee')} />
        )}

        {usesPaymentMode && (
          <Field label="Payment Mode">
            <ChipSelector
              options={modeNames}
              selected={mode}
              onSelect={setMode}
              emptyText="No payment modes yet."
              onAdd={(name) => void actions.addPaymentMode(name)}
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
              onAdd={(name) => void actions.addPaymentApp(name)}
              addPlaceholder="New payment app (e.g. Paytm)"
            />
          </Field>
        )}

        <Field
          label={isTransfer ? 'From account *' : isIncome || isReceived ? 'Received into *' : isSent ? 'From account' : 'Account'}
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

        <PrimaryButton
          label={
            saving
              ? 'Saving…'
              : isGroup
                ? editingGroup !== null
                  ? `Save Changes · ${formatMoney(linesTotal, symbol)}`
                  : `Save ${filledLines.length} ${filledLines.length === 1 ? 'Item' : 'Items'} · ${formatMoney(linesTotal, symbol)}`
                : editing
                  ? 'Save Changes'
                  : 'Save Transaction'
          }
          onPress={handleSave}
          disabled={saving}
        />

        {editing && (
          <button type="button" className="delete-link" onClick={handleDelete}>
            {confirmDelete
              ? 'Click again to delete permanently'
              : editingGroup !== null
                ? `Delete the group and its ${groupItems.length} items`
                : 'Delete transaction'}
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
