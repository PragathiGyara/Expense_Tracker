import { Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Transaction } from '../types';
import { lastDetailsByItem } from '../utils/finance';
import { Input } from './ui';

/** One item being edited in a list of items (invoice review, or a group of expenses). */
export type EditLine = {
  key: number;
  /** Set for a transaction that is already saved; saving updates it instead of adding one. */
  id?: string;
  item: string;
  amount: string;
  category: string | null;
  subcategory: string | null;
};

let nextKey = 1;
export const newLine = (patch: Partial<EditLine> = {}): EditLine => ({
  key: nextKey++,
  item: '',
  amount: '',
  category: null,
  subcategory: null,
  ...patch,
});
export const savedToEditLine = (tx: Transaction): EditLine =>
  newLine({ id: tx.id, item: tx.itemPurpose, amount: String(tx.amount), category: tx.category, subcategory: tx.subcategory });

/**
 * The item rows: item, amount, category and subcategory each, a remove button, and "Add a line".
 * Typing an item a line has no category for yet fills in the category it was last saved with.
 */
export function LineItemsEditor({
  lines,
  onChange,
  minLines = 0,
}: {
  lines: EditLine[];
  onChange: (lines: EditLine[]) => void;
  /** Remove buttons are hidden while there are only this many lines. */
  minLines?: number;
}) {
  const { data } = useData();
  const expenseCategories = data.settings.categories.filter((c) => c.kind === 'expense');
  const detailsByItem = useMemo(() => lastDetailsByItem(data.transactions), [data.transactions]);

  const update = (key: number, patch: Partial<EditLine>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const changeItem = (line: EditLine, item: string) => {
    const patch: Partial<EditLine> = { item };
    const last = detailsByItem.get(item.trim().toLowerCase());
    const category = last?.category && expenseCategories.find((c) => c.name === last.category);
    if (!line.category && category) {
      patch.category = category.name;
      patch.subcategory = last.subcategory && category.subcategories.includes(last.subcategory) ? last.subcategory : null;
    }
    update(line.key, patch);
  };

  return (
    <>
      {lines.map((line, index) => {
        const category = expenseCategories.find((c) => c.name === line.category);
        return (
          <div key={line.key} className="invoice-line">
            <div className="row gap-8">
              <Input
                small
                className="flex-1"
                value={line.item}
                onChangeText={(item) => changeItem(line, item)}
                placeholder="What it was for"
                aria-label={`Line ${index + 1}: item`}
              />
              <Input
                small
                className="line-amount"
                value={line.amount}
                inputMode="decimal"
                placeholder="0.00"
                onChangeText={(amount) => update(line.key, { amount })}
                aria-label={`Line ${index + 1}: amount`}
              />
              {lines.length > minLines && (
                <button
                  type="button"
                  className="icon-btn danger"
                  aria-label={`Remove line ${index + 1}`}
                  title="Remove line"
                  onClick={() => onChange(lines.filter((l) => l.key !== line.key))}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
            <div className="row gap-8 mt-6">
              <select
                className="input sm flex-1"
                value={line.category ?? ''}
                aria-label={`Line ${index + 1}: category`}
                onChange={(e) => update(line.key, { category: e.target.value || null, subcategory: null })}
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
                  onChange={(e) => update(line.key, { subcategory: e.target.value || null })}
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

      <button type="button" className="btn-outline add-line" onClick={() => onChange([...lines, newLine()])}>
        <Plus size={16} /> Add a line
      </button>
    </>
  );
}
