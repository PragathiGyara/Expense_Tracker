import { Check, Pencil, Plus, X } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { DeleteButton } from './ui';

type Props = {
  items: string[];
  onAdd: (name: string) => void;
  onRename: (index: number, name: string) => void;
  onRemove: (index: number) => void;
  addPlaceholder: string;
  /** Extra controls shown on the right of a row (e.g. a switch). */
  renderItemExtra?: (index: number) => ReactNode;
  /** Content shown under a row (e.g. a nested list). */
  renderItemBelow?: (index: number) => ReactNode;
  /** Makes the row name clickable (e.g. to expand it). */
  onPressItem?: (index: number) => void;
  /** Small text shown after the item name. */
  itemHint?: (index: number) => string | undefined;
  /** Extra validation beyond the built-in empty/duplicate checks. Return an error message to block. */
  validate?: (name: string) => string | null;
};

const normalize = (value: string) => value.trim().toLowerCase();

export function EditableList({
  items,
  onAdd,
  onRename,
  onRemove,
  addPlaceholder,
  renderItemExtra,
  renderItemBelow,
  onPressItem,
  itemHint,
  validate,
}: Props) {
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);

  const isDuplicate = (name: string, ignoreIndex?: number) =>
    items.some((item, i) => i !== ignoreIndex && normalize(item) === normalize(name));

  const handleAdd = () => {
    const name = newName.trim();
    if (!name) return;
    if (isDuplicate(name)) {
      setAddError(`"${name}" already exists.`);
      return;
    }
    const extraError = validate?.(name);
    if (extraError) {
      setAddError(extraError);
      return;
    }
    onAdd(name);
    setNewName('');
    setAddError(null);
  };

  const startEditing = (index: number) => {
    setEditingIndex(index);
    setEditName(items[index]);
    setEditError(null);
    setConfirmDeleteIndex(null);
  };

  const saveEdit = () => {
    if (editingIndex === null) return;
    const name = editName.trim();
    if (!name) {
      setEditError('Name cannot be empty.');
      return;
    }
    if (isDuplicate(name, editingIndex)) {
      setEditError(`"${name}" already exists.`);
      return;
    }
    if (name !== items[editingIndex]) {
      const extraError = validate?.(name);
      if (extraError) {
        setEditError(extraError);
        return;
      }
      onRename(editingIndex, name);
    }
    setEditingIndex(null);
  };

  const handleDelete = (index: number) => {
    if (confirmDeleteIndex !== index) {
      setConfirmDeleteIndex(index);
      return;
    }
    onRemove(index);
    setConfirmDeleteIndex(null);
    if (editingIndex === index) setEditingIndex(null);
  };

  return (
    <div>
      {items.map((item, index) => {
        const hint = itemHint?.(index);
        return (
          <div key={`${item}-${index}`} className="edit-item">
            {editingIndex === index ? (
              <div>
                <div className="edit-row">
                  <input
                    className="input sm flex-1"
                    value={editName}
                    aria-label={`New name for ${item}`}
                    onChange={(e) => {
                      setEditName(e.target.value);
                      setEditError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveEdit();
                      if (e.key === 'Escape') setEditingIndex(null);
                    }}
                    autoFocus
                  />
                  <button type="button" className="icon-btn primary" aria-label="Save name" title="Save" onClick={saveEdit}>
                    <Check size={19} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn muted"
                    aria-label="Cancel editing"
                    title="Cancel"
                    onClick={() => setEditingIndex(null)}
                  >
                    <X size={19} />
                  </button>
                </div>
                {editError && <p className="error-text">{editError}</p>}
              </div>
            ) : (
              <div className="edit-row">
                {onPressItem ? (
                  <button type="button" className="edit-name" onClick={() => onPressItem(index)}>
                    <span className="edit-name-text">{item}</span>
                    {hint && <span className="edit-hint">{hint}</span>}
                  </button>
                ) : (
                  <div className="edit-name">
                    <span className="edit-name-text">{item}</span>
                    {hint && <span className="edit-hint">{hint}</span>}
                  </div>
                )}
                {renderItemExtra?.(index)}
                <button
                  type="button"
                  className="icon-btn muted"
                  aria-label={`Rename ${item}`}
                  title="Rename"
                  onClick={() => startEditing(index)}
                >
                  <Pencil size={17} />
                </button>
                <DeleteButton
                  label={`Delete ${item}`}
                  confirming={confirmDeleteIndex === index}
                  onPress={() => handleDelete(index)}
                />
              </div>
            )}
            {renderItemBelow?.(index)}
          </div>
        );
      })}

      <div className="add-row">
        <input
          className="input sm flex-1"
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            setAddError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAdd();
          }}
          placeholder={addPlaceholder}
          aria-label={addPlaceholder}
        />
        <button
          type="button"
          className="square-btn primary"
          aria-label="Add"
          onClick={handleAdd}
          disabled={!newName.trim()}
        >
          <Plus size={22} />
        </button>
      </div>
      {addError && <p className="error-text">{addError}</p>}
    </div>
  );
}
