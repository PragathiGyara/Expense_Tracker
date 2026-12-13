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
  /** Names to check for duplicates when adding, if wider than `options` (e.g. a filtered list). */
  existing?: string[];
  /** Return an error message to block adding a name. */
  validate?: (name: string) => string | null;
  /** When given, shows a "Reorder" chip: the chips can then be moved with arrows, and "Done" saves the order. */
  onReorder?: (options: string[]) => void;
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
  onReorder,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [arranging, setArranging] = useState<string[] | null>(null);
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
    return <Text style={styles.empty}>{emptyText ?? 'No options yet.'}</Text>;
  }

  if (arranging) {
    const done = () => {
      if (arranging.join('\u0000') !== options.join('\u0000')) onReorder?.(arranging);
      setArranging(null);
    };
    return (
      <View style={styles.wrap}>
        <View style={styles.row}>
          {arranging.map((option, i) => (
            <View key={option} style={[styles.chip, styles.arrangeChip]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Move ${option} earlier`}
                disabled={i === 0}
                onPress={() => setArranging(move(arranging, i, i - 1))}
                hitSlop={6}
                style={styles.arrow}
              >
                <Ionicons name="chevron-back" size={18} color={i === 0 ? colors.border : colors.primary} />
              </Pressable>
              <Text style={[styles.chipText, { color: colors.text }]}>{option}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Move ${option} later`}
                disabled={i === arranging.length - 1}
                onPress={() => setArranging(move(arranging, i, i + 1))}
                hitSlop={6}
                style={styles.arrow}
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={i === arranging.length - 1 ? colors.border : colors.primary}
                />
              </Pressable>
            </View>
          ))}
        </View>
        <View style={styles.arrangeBar}>
          <Text style={styles.arrangeHint}>Use the arrows to move them.</Text>
          <Pressable accessibilityRole="button" onPress={done} style={styles.doneButton}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setArranging(null)} style={styles.cancelArrange}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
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
        {onReorder && !adding && options.length > 1 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              closeAdd();
              setArranging(options);
            }}
            style={[styles.chip, styles.addChip]}
          >
            <View style={styles.addInner}>
              <Ionicons name="swap-horizontal" size={16} color={colors.primary} />
              <Text style={[styles.chipText, styles.chipTextSelected]}> Reorder</Text>
            </View>
          </Pressable>
        )}
      </View>

      {adding && (
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={(text) => {
              setDraft(text);
              setError(null);
            }}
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
      {error && <Text style={styles.error}>{error}</Text>}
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
  error: { fontSize: 13, color: colors.danger },
  arrangeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, borderStyle: 'dashed' },
  arrow: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  arrangeBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrangeHint: { flex: 1, fontSize: 13, color: colors.textMuted },
  doneButton: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  doneText: { fontSize: 14, fontWeight: '600', color: '#ffffff' },
  cancelArrange: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  empty: {
    fontSize: 14,
    color: colors.placeholder,
    fontStyle: 'italic',
  },
});
