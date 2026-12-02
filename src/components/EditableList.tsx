import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';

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
  /** Makes the row name tappable (e.g. to expand it). */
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
    // Two taps to delete: Alert.alert does nothing on web, so confirm inline instead.
    if (confirmDeleteIndex !== index) {
      setConfirmDeleteIndex(index);
      return;
    }
    onRemove(index);
    setConfirmDeleteIndex(null);
    if (editingIndex === index) setEditingIndex(null);
  };

  return (
    <View>
      {items.map((item, index) => (
        <View key={`${item}-${index}`} style={styles.itemBlock}>
          {editingIndex === index ? (
            <View>
              <View style={styles.row}>
                <TextInput
                  value={editName}
                  onChangeText={(text) => {
                    setEditName(text);
                    setEditError(null);
                  }}
                  onSubmitEditing={saveEdit}
                  autoFocus
                  style={[styles.input, styles.flex]}
                  placeholderTextColor={colors.placeholder}
                />
                <IconButton name="checkmark" label="Save name" color={colors.primary} onPress={saveEdit} />
                <IconButton
                  name="close"
                  label="Cancel editing"
                  color={colors.textMuted}
                  onPress={() => setEditingIndex(null)}
                />
              </View>
              {editError && <Text style={styles.error}>{editError}</Text>}
            </View>
          ) : (
            <View style={styles.row}>
              <Pressable
                style={styles.nameArea}
                onPress={onPressItem ? () => onPressItem(index) : undefined}
                disabled={!onPressItem}
              >
                <Text style={styles.itemText} numberOfLines={1}>
                  {item}
                </Text>
                {itemHint?.(index) && <Text style={styles.hint}>{itemHint(index)}</Text>}
              </Pressable>
              {renderItemExtra?.(index)}
              <IconButton
                name="pencil"
                label={`Rename ${item}`}
                color={colors.textMuted}
                onPress={() => startEditing(index)}
              />
              {confirmDeleteIndex === index ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleDelete(index)}
                  style={styles.confirmDelete}
                >
                  <Text style={styles.confirmDeleteText}>Delete?</Text>
                </Pressable>
              ) : (
                <IconButton
                  name="trash-outline"
                  label={`Delete ${item}`}
                  color={colors.danger}
                  onPress={() => handleDelete(index)}
                />
              )}
            </View>
          )}
          {renderItemBelow?.(index)}
        </View>
      ))}

      <View style={[styles.row, styles.addRow]}>
        <TextInput
          value={newName}
          onChangeText={(text) => {
            setNewName(text);
            setAddError(null);
          }}
          onSubmitEditing={handleAdd}
          placeholder={addPlaceholder}
          style={[styles.input, styles.flex]}
          placeholderTextColor={colors.placeholder}
          returnKeyType="done"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add"
          onPress={handleAdd}
          style={[styles.addButton, !newName.trim() && styles.addButtonDisabled]}
          disabled={!newName.trim()}
        >
          <Ionicons name="add" size={22} color="#ffffff" />
        </Pressable>
      </View>
      {addError && <Text style={styles.error}>{addError}</Text>}
    </View>
  );
}

function IconButton({
  name,
  label,
  color,
  onPress,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={styles.iconButton}
    >
      <Ionicons name={name} size={19} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  itemBlock: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  flex: {
    flex: 1,
  },
  nameArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
  },
  itemText: {
    flexShrink: 1,
    fontSize: 16,
    color: colors.text,
  },
  hint: {
    fontSize: 13,
    color: colors.placeholder,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDelete: {
    height: 32,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
  },
  confirmDeleteText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.text,
  },
  addRow: {
    marginTop: 10,
    gap: 8,
  },
  addButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  addButtonDisabled: {
    opacity: 0.4,
  },
  error: {
    marginTop: 6,
    fontSize: 13,
    color: colors.danger,
  },
});
