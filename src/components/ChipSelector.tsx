import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

type Props = {
  options: string[];
  selected: string | null;
  onSelect: (value: string | null) => void;
  /** Allows tapping the selected chip again to clear it. */
  allowDeselect?: boolean;
  emptyText?: string;
};

export function ChipSelector({ options, selected, onSelect, allowDeselect, emptyText }: Props) {
  if (options.length === 0) {
    return <Text style={styles.empty}>{emptyText ?? 'No options yet.'}</Text>;
  }

  return (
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
    </View>
  );
}

const styles = StyleSheet.create({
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
  empty: {
    fontSize: 14,
    color: colors.placeholder,
    fontStyle: 'italic',
  },
});
