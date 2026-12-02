import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';

type Props = {
  options: string[];
  selected: string | null;
  onSelect: (value: string | null) => void;
  /** Allows tapping the selected chip again to clear it. */
  allowDeselect?: boolean;
  emptyText?: string;
  /**
   * When given, shows a "+ Add" chip that opens an inline input. Called with the trimmed name
   * of a new option; the new option is then selected.
   */
  onAdd?: (name: string) => void;
  addPlaceholder?: string;
};

export function ChipSelector({
  options,
  selected,
  onSelect,
  allowDeselect,
  emptyText,
  onAdd,
  addPlaceholder = 'New option',
}: Props) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const closeAdd = () => {
    setAdding(false);
    setDraft('');
  };

  const submitAdd = () => {
    const name = draft.trim();
    if (!name) return closeAdd();
    // Reuse an existing option rather than adding a near-duplicate.
    const existing = options.find((o) => o.toLowerCase() === name.toLowerCase());
    if (existing) onSelect(existing);
    else {
      onAdd?.(name);
      onSelect(name);
    }
    closeAdd();
  };

  if (options.length === 0 && !onAdd) {
    return <Text style={styles.empty}>{emptyText ?? 'No options yet.'}</Text>;
  }

  return (
    <View style={styles.wrap}>
      {options.length === 0 && emptyText && <Text style={styles.empty}>{emptyText}</Text>}
      <View style={styles.row}>
        {options.map((option) => {
          const isSelected = option === selected;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(isSelected && allowDeselect ? null : option)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{option}</Text>
            </Pressable>
          );
        })}
        {onAdd && !adding && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add new option"
            onPress={() => setAdding(true)}
            style={[styles.chip, styles.addChip]}
          >
            <View style={styles.addInner}>
              <Ionicons name="add" size={18} color={colors.primary} />
              <Text style={[styles.chipText, styles.chipTextSelected]}>Add</Text>
            </View>
          </Pressable>
        )}
      </View>

      {adding && (
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={addPlaceholder}
            placeholderTextColor={colors.placeholder}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={submitAdd}
            style={styles.addInput}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Save new option" onPress={submitAdd} style={styles.addButton}>
            <Ionicons name="checkmark" size={20} color="#ffffff" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={closeAdd} style={styles.cancelButton}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 42,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 21,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textMuted,
  },
  chipTextSelected: {
    color: colors.primary,
  },
  addChip: { borderStyle: 'dashed', borderColor: colors.primary, paddingHorizontal: 12 },
  addInner: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addInput: {
    flex: 1,
    height: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    fontSize: 15,
    color: colors.text,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  cancelButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  empty: {
    fontSize: 14,
    color: colors.placeholder,
    fontStyle: 'italic',
  },
});
