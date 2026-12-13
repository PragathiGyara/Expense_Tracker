import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, GripVertical, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';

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
  /**
   * When given, shows a "Reorder" chip: the chips can then be dragged or moved with arrows, and
   * "Done" calls this with the new order. Return an error message (or null) once saved.
   */
  onReorder?: (options: string[]) => Promise<string | null> | void;
};

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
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
  onReorder,
}: Props) {
  const [adding, setAdding] = useState(false);
  // Reordering: the order being arranged, and the saved order shown until the new list arrives.
  const [arranging, setArranging] = useState<string[] | null>(null);
  const [savedOrder, setSavedOrder] = useState<string[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const optionsKey = options.join('\u0000');
  useEffect(() => setSavedOrder(null), [optionsKey]);
  const shown = savedOrder ?? options;

  const finishArranging = async () => {
    const order = arranging;
    setArranging(null);
    setDragIndex(null);
    if (!order || order.join('\u0000') === shown.join('\u0000')) return;
    setSavedOrder(order);
    const failed = await onReorder?.(order);
    if (failed) setSavedOrder(null);
  };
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

  if (arranging) {
    return (
      <div className="chips">
        <div className="chip-row" role="list" aria-label={label ? `Reorder ${label}` : 'Reorder options'}>
          {arranging.map((option, i) => (
            <span
              key={option}
              role="listitem"
              className={`chip arrange${dragIndex === i ? ' dragging' : ''}`}
              draggable
              onDragStart={(e) => {
                setDragIndex(i);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', option);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIndex === null || dragIndex === i) return;
                setArranging(move(arranging, dragIndex, i));
                setDragIndex(i);
              }}
              onDrop={(e) => e.preventDefault()}
              onDragEnd={() => setDragIndex(null)}
            >
              <button
                type="button"
                className="arrange-btn"
                aria-label={`Move ${option} earlier`}
                disabled={i === 0}
                onClick={() => setArranging(move(arranging, i, i - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              <GripVertical size={14} className="grip" aria-hidden />
              {option}
              <button
                type="button"
                className="arrange-btn"
                aria-label={`Move ${option} later`}
                disabled={i === arranging.length - 1}
                onClick={() => setArranging(move(arranging, i, i + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </span>
          ))}
        </div>
        <div className="arrange-bar">
          <span className="muted">Drag the chips, or use the arrows.</span>
          <button type="button" className="btn-secondary sm" onClick={() => void finishArranging()}>
            Done
          </button>
          <button
            type="button"
            className="btn-outline sm"
            onClick={() => {
              setArranging(null);
              setDragIndex(null);
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="chips">
      {options.length === 0 && emptyText && <p className="empty">{emptyText}</p>}
      <div className="chip-row" role="group" aria-label={label}>
        {shown.map((option) => {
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
        {onReorder && !adding && shown.length > 1 && (
          <button
            type="button"
            className="chip add"
            onClick={() => {
              closeAdd();
              setArranging(shown);
            }}
          >
            <ArrowLeftRight size={16} style={{ marginRight: 4 }} />
            Reorder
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
