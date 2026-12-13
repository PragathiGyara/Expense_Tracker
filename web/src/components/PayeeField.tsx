import { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Field, Input } from './ui';

type Props = {
  value: string;
  onChange: (name: string) => void;
  /** Which saved list to suggest from: payees for expenses, people for money sent or received. */
  list?: 'payees' | 'people';
  label?: string;
  placeholder?: string;
  /** Briefly marks the field, e.g. when it was filled in automatically. */
  highlight?: boolean;
};

/**
 * Name box with a saved list as quick picks: matching names show as you type, and a new name can be
 * saved with "+ Save … as quick pick". Used for payees (Add transaction form, invoice review) and for
 * the person money was sent to or received from.
 */
export function PayeeField({
  value,
  onChange,
  list = 'payees',
  label = 'Payee',
  placeholder = 'Person or merchant',
  highlight = false,
}: Props) {
  const { data, actions } = useData();
  const saved = data.settings[list];
  const save = list === 'people' ? actions.setPeople : actions.setPayees;

  const typed = value.trim();
  const canSave = !!typed && !saved.some((p) => p.toLowerCase() === typed.toLowerCase());
  const suggestions = useMemo(() => {
    const query = typed.toLowerCase();
    return saved.filter((p) => p.toLowerCase() !== query && p.toLowerCase().includes(query)).slice(0, 8);
  }, [saved, typed]);

  return (
    <Field label={label} highlight={highlight}>
      <Input value={value} onChangeText={onChange} placeholder={placeholder} aria-label={label.replace(' *', '')} />
      {(suggestions.length > 0 || canSave) && (
        <div className="suggestions">
          {suggestions.map((p) => (
            <button key={p} type="button" className="suggestion" onClick={() => onChange(p)}>
              {p}
            </button>
          ))}
          {canSave && (
            <button type="button" className="suggestion save" onClick={() => save([...saved, typed])}>
              + Save “{typed}” as quick pick
            </button>
          )}
        </div>
      )}
    </Field>
  );
}
