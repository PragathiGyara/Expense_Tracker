import { useMemo } from 'react';
import { useData } from '../data/DataContext';
import { Field, Input } from './ui';

/**
 * Payee box with the saved payees as quick picks: matching ones show as you type, and a new name
 * can be saved with "+ Save … as quick pick". Used by the Add transaction form and invoice review.
 */
export function PayeeField({ value, onChange }: { value: string; onChange: (payee: string) => void }) {
  const { data, actions } = useData();
  const { payees } = data.settings;

  const typed = value.trim();
  const canSave = !!typed && !payees.some((p) => p.toLowerCase() === typed.toLowerCase());
  const suggestions = useMemo(() => {
    const query = typed.toLowerCase();
    return payees.filter((p) => p.toLowerCase() !== query && p.toLowerCase().includes(query)).slice(0, 8);
  }, [payees, typed]);

  return (
    <Field label="Payee">
      <Input value={value} onChangeText={onChange} placeholder="Person or merchant" aria-label="Payee" />
      {(suggestions.length > 0 || canSave) && (
        <div className="suggestions">
          {suggestions.map((p) => (
            <button key={p} type="button" className="suggestion" onClick={() => onChange(p)}>
              {p}
            </button>
          ))}
          {canSave && (
            <button type="button" className="suggestion save" onClick={() => actions.setPayees([...payees, typed])}>
              + Save “{typed}” as quick pick
            </button>
          )}
        </div>
      )}
    </Field>
  );
}
