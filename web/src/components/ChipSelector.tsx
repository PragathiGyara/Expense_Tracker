import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';

type Props = {
  options: string[];
  selected: string | null;
  onSelect: (value: string | null) => void;
  /** Allows clicking the selected chip again to clear it. */
  allowDeselect?: boolean;
  emptyText?: string;
  /**
   * When given, shows a "+ Add" chip that opens an inline input. Called with the trimmed name
   * of a new option; the new option is then selected.
   */
  onAdd?: (name: string) => void;
  addPlaceholder?: string;
  /** Names to check for duplicates when adding, if wider than `options` (e.g. a filtered list). */
  existing?: string[];
  /** Return an error message to block adding a name. */
  validate?: (name: string) => string | null;
  /** Accessible name for the group of chips. */
  label?: string;
};

export function ChipSelector({
  options,
  selected,
  onSelect,
  allowDeselect,
  emptyText,
  onAdd,
  addPlaceholder = 'New option',
  existing,
  validate,
  label,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const closeAdd = () => {
    setAdding(false);
    setDraft('');
    setError(null);
  };

  const submitAdd = () => {
    const name = draft.trim();
    if (!name) return closeAdd();
    // Reuse an existing option rather than adding a near-duplicate.
    const match = (existing ?? options).find((o) => o.toLowerCase() === name.toLowerCase());
    if (match) onSelect(match);
    else {
      const problem = validate?.(name);
      if (problem) {
        setError(problem);
        return;
      }
      onAdd?.(name);
      onSelect(name);
    }
    closeAdd();
  };

  if (options.length === 0 && !onAdd) {
    return <p className="empty">{emptyText ?? 'No options yet.'}</p>;
  }

  return (
    <div className="chips">
      {options.length === 0 && emptyText && <p className="empty">{emptyText}</p>}
      <div className="chip-row" role="group" aria-label={label}>
        {options.map((option) => {
          const isSelected = option === selected;
          return (
            <button
              key={option}
              type="button"
              className="chip"
              aria-pressed={isSelected}
              onClick={() => onSelect(isSelected && allowDeselect ? null : option)}
            >
              {option}
            </button>
          );
        })}
        {onAdd && !adding && (
          <button type="button" className="chip add" aria-label="Add new option" onClick={() => setAdding(true)}>
            <Plus size={18} />
            Add
          </button>
        )}
      </div>

      {adding && (
        <div className="inline-add">
          <input
            className="input sm"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitAdd();
              }
              if (e.key === 'Escape') closeAdd();
            }}
            placeholder={addPlaceholder}
            aria-label={addPlaceholder}
            autoFocus
          />
          <button type="button" className="square-btn primary" aria-label="Save new option" onClick={submitAdd}>
            <Check size={20} />
          </button>
          <button type="button" className="square-btn outline" aria-label="Cancel" onClick={closeAdd}>
            <X size={20} />
          </button>
        </div>
      )}
      {error && <p className="error-text" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
