import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useData } from '../data/DataContext';
import { Invoice, InvoiceLine, Transaction, TransactionDraft } from '../types';
import { fromISODate, toISODate, today } from '../utils/date';
import { formatMoney, parseAmount } from '../utils/money';
import { ChipSelector } from './ChipSelector';
import { DateStepper } from './DateStepper';
import { PayeeField } from './PayeeField';
import { Banner, Card, Field, Input, PrimaryButton } from './ui';

type EditLine = {
  key: number;
  /** Set for a transaction already saved from this invoice; saving updates it instead of adding one. */
  id?: string;
  item: string;
  amount: string;
  category: string | null;
  subcategory: string | null;
};

let nextKey = 1;
const toEditLine = (line: InvoiceLine): EditLine => ({
  key: nextKey++,
  item: line.item,
  amount: String(line.amount),
  category: line.category,
  subcategory: line.subcategory,
});
const savedToEditLine = (tx: Transaction): EditLine => ({
  key: nextKey++,
  id: tx.id,
  item: tx.itemPurpose,
  amount: String(tx.amount),
  category: tx.category,
  subcategory: tx.subcategory,
});

/** The invoice's date, unless it is missing or in the future (the app doesn't allow future dates). */
const startDate = (iso: string | null) => {
  if (!iso) return today();
  const date = fromISODate(iso);
  return Number.isNaN(date.getTime()) || date > today() ? today() : date;
};

/**
 * Shows the expenses read from an invoice so the user can correct them before saving.
 * Date, payee, account and payment mode are shared by every line; each line has its own item,
 * amount and category. Nothing is saved until "Add … transactions".
 *
 * Once saved, reviewing again starts from the saved transactions and "Save changes" edits those same
 * records (removed lines are deleted), so an invoice never produces duplicates.
 */
export function InvoiceReview({
  invoice,
  onSaved,
  onClose,
}: {
  invoice: Invoice;
  onSaved: (count: number) => void;
  onClose: () => void;
}) {
  const reading = invoice.reading;
  const { data, actions } = useData();
  const { settings, accounts } = data;
  // Transactions already saved from this invoice, in the order they were saved.
  const [saved] = useState(() =>
    invoice.transactionIds
      .map((id) => data.transactions.find((tx) => tx.id === String(id)))
      .filter((tx): tx is Transaction => !!tx),
  );
  const editingSaved = saved.length > 0;
  const first = saved[0];
  const [startLines] = useState<EditLine[]>(() =>
    editingSaved ? saved.map(savedToEditLine) : (reading?.lines ?? []).map(toEditLine),
  );
  const symbol = settings.preferences.currencySymbol;
  const expenseCategories = settings.categories.filter((c) => c.kind === 'expense');
  const modeNames = settings.paymentModes.map((m) => m.name);

  const [date, setDate] = useState(() => (first ? fromISODate(first.date) : startDate(reading?.date ?? null)));
  const [payee, setPayee] = useState(first ? first.payee : (reading?.merchant ?? ''));
  const [account, setAccount] = useState<string | null>(first ? first.account : null);
  const [mode, setMode] = useState<string | null>(first ? first.mode : (reading?.paymentMode ?? null));
  const [app, setApp] = useState<string | null>(first ? first.app : null);
  const [lines, setLines] = useState<EditLine[]>(startLines);
  const [combined, setCombined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const showApp = settings.paymentModes.find((m) => m.name === mode)?.usesApp ?? false;
  const amounts = lines.map((l) => parseAmount(l.amount));
  const sum = amounts.reduce<number>((total, a) => total + (a ?? 0), 0);
  const invoiceTotal = reading?.total ?? null;
  const totalMismatch = invoiceTotal !== null && lines.length > 0 && Math.abs(sum - invoiceTotal) > 0.01;

  const updateLine = (key: number, patch: Partial<EditLine>) => {
    setLines((list) => list.map((l) => (l.key === key ? { ...l, ...patch } : l)));
    setError(null);
  };

  const combine = () => {
    const categories = new Set(lines.map((l) => l.category));
    const only = categories.size === 1 ? lines[0] : null;
    setLines([
      {
        key: nextKey++,
        // Reuse a saved record so it is edited; the others are deleted on save.
        id: lines.find((l) => l.id)?.id,
        item: invoice.name || payee || 'Invoice',
        amount: String(Math.round(sum * 100) / 100),
        category: only?.category ?? null,
        subcategory: only && new Set(lines.map((l) => l.subcategory)).size === 1 ? only.subcategory : null,
      },
    ]);
    setCombined(true);
  };

  const splitAgain = () => {
    setLines(startLines);
    setCombined(false);
  };

  const save = async () => {
    if (saving) return;
    if (lines.length === 0) return setError('Add at least one line.');
    const problem = lines.findIndex((l, i) => !l.item.trim() || amounts[i] === null);
    if (problem >= 0) {
      const l = lines[problem];
      return setError(
        `Line ${problem + 1}: ${!l.item.trim() ? 'enter what it was for' : 'enter a valid amount, e.g. 250 or 99.50'}.`,
      );
    }
    const drafts: (TransactionDraft & { id?: string })[] = lines.map((l, i) => ({
      id: l.id,
      type: 'expense',
      amount: amounts[i]!,
      date: toISODate(date),
      category: l.category,
      subcategory: l.subcategory,
      itemPurpose: l.item.trim(),
      payee: payee.trim(),
      mode,
      app: showApp ? app : null,
      account,
      toAccount: null,
    }));
    setSaving(true);
    const failed = await actions.saveInvoiceTransactions(invoice.id, drafts);
    setSaving(false);
    if (failed) setError(`Couldn't save: ${failed}`);
    else onSaved(drafts.length);
  };

  return (
    <Card
      title={`Review: ${invoice.name || invoice.filename}`}
      description="Read from the invoice. Check every line; nothing is saved until you add them."
    >
      {reading?.notes && <p className="review-note">{reading.notes}</p>}
      {editingSaved && (
        <p className="review-note">
          These are the {saved.length} {saved.length === 1 ? 'transaction' : 'transactions'} saved from this invoice.
          Saving updates them; lines you remove are deleted. Nothing is added twice.
        </p>
      )}

      <Field label="Date">
        <DateStepper value={date} onChange={setDate} />
      </Field>

      <PayeeField value={payee} onChange={setPayee} />

      <Field label="Payment Mode">
        <ChipSelector options={modeNames} selected={mode} onSelect={setMode} allowDeselect />
      </Field>
      {showApp && (
        <Field label="Payment App">
          <ChipSelector options={settings.paymentApps} selected={app} onSelect={setApp} allowDeselect />
        </Field>
      )}

      <Field label="Paid From">
        <ChipSelector
          options={accounts.map((a) => a.name)}
          selected={account}
          onSelect={setAccount}
          allowDeselect
          emptyText="No accounts yet."
        />
      </Field>

      <div className="field">
        <div className="space-between">
          <span className="field-label">
            {lines.length} {lines.length === 1 ? 'line' : 'lines'} · {formatMoney(sum, symbol)}
          </span>
          {startLines.length > 1 &&
            (combined ? (
              <button type="button" className="btn-outline" onClick={splitAgain}>
                Show items separately
              </button>
            ) : (
              <button type="button" className="btn-outline" onClick={combine}>
                Combine into one
              </button>
            ))}
        </div>

        {lines.map((line, index) => {
          const category = expenseCategories.find((c) => c.name === line.category);
          return (
            <div key={line.key} className="invoice-line">
              <div className="row gap-8">
                <Input
                  small
                  className="flex-1"
                  value={line.item}
                  onChangeText={(item) => updateLine(line.key, { item })}
                  placeholder="What it was for"
                  aria-label={`Line ${index + 1}: item`}
                />
                <Input
                  small
                  className="line-amount"
                  value={line.amount}
                  inputMode="decimal"
                  onChangeText={(amount) => updateLine(line.key, { amount })}
                  aria-label={`Line ${index + 1}: amount`}
                />
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Remove line ${index + 1}`}
                  title="Remove line"
                  onClick={() => setLines((list) => list.filter((l) => l.key !== line.key))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="row gap-8 mt-6">
                <select
                  className="input sm flex-1"
                  value={line.category ?? ''}
                  aria-label={`Line ${index + 1}: category`}
                  onChange={(e) => updateLine(line.key, { category: e.target.value || null, subcategory: null })}
                >
                  <option value="">No category</option>
                  {expenseCategories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {category && category.subcategories.length > 0 && (
                  <select
                    className="input sm flex-1"
                    value={line.subcategory ?? ''}
                    aria-label={`Line ${index + 1}: subcategory`}
                    onChange={(e) => updateLine(line.key, { subcategory: e.target.value || null })}
                  >
                    <option value="">No subcategory</option>
                    {category.subcategories.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          className="btn-outline add-line"
          onClick={() =>
            setLines((list) => [...list, { key: nextKey++, item: '', amount: '', category: null, subcategory: null }])
          }
        >
          <Plus size={16} /> Add a line
        </button>

        {totalMismatch && (
          <p className="review-note">
            The lines add up to {formatMoney(sum, symbol)}, but the invoice total is{' '}
            {formatMoney(invoiceTotal!, symbol)}.
          </p>
        )}
      </div>

      {error && <Banner kind="error" text={error} />}

      <PrimaryButton
        label={
          saving
            ? 'Saving…'
            : editingSaved
              ? `Save changes · ${formatMoney(sum, symbol)}`
              : `Add ${lines.length} ${lines.length === 1 ? 'transaction' : 'transactions'} · ${formatMoney(sum, symbol)}`
        }
        onPress={() => void save()}
        disabled={saving || lines.length === 0}
      />
      <button type="button" className="btn-outline review-cancel" onClick={onClose}>
        Cancel
      </button>
    </Card>
  );
}
