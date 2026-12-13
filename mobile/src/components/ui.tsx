import { Ionicons } from '@expo/vector-icons';
import { ReactNode, RefObject, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { addMonths, currentPeriod, formatMonth, formatPeriodRange, monthKey } from '../utils/date';

export function Screen({
  title,
  right,
  children,
  scrollRef,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  /** Lets the screen scroll itself, e.g. to jump to a section. */
  scrollRef?: RefObject<ScrollView | null>;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        {right}
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({
  title,
  description,
  right,
  children,
  collapsible = false,
  defaultOpen = true,
  summary,
  highlighted = false,
  onLayoutY,
}: {
  title?: string;
  description?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Tapping the header shows or hides the body. Needs a title. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Short text shown next to the title while collapsed (e.g. "5 items"). */
  summary?: string;
  /** Draws attention to the card (e.g. after jumping to it); also expands it. */
  highlighted?: boolean;
  /** Reports the card's vertical position inside its parent, for scrolling to it. */
  onLayoutY?: (y: number) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const expanded = !collapsible || open;
  const cardStyle = [styles.card, highlighted && styles.cardHighlighted];
  const onLayout = onLayoutY ? (e: { nativeEvent: { layout: { y: number } } }) => onLayoutY(e.nativeEvent.layout.y) : undefined;

  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);

  if (collapsible && title) {
    return (
      <View style={cardStyle} onLayout={onLayout}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${title}${summary && !expanded ? `, ${summary}` : ''}`}
          onPress={() => setOpen((v) => !v)}
          style={[styles.cardHeader, !expanded && styles.cardHeaderCollapsed]}
        >
          <View style={styles.cardHeaderText}>
            <Text style={styles.cardTitle}>{title}</Text>
            {!expanded && summary && (
              <Text style={styles.cardSummary} numberOfLines={1}>
                {summary}
              </Text>
            )}
          </View>
          {right}
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
        </Pressable>
        {expanded && (
          <>
            {description && <Text style={styles.cardDescription}>{description}</Text>}
            {children}
          </>
        )}
      </View>
    );
  }

  return (
    <View style={cardStyle} onLayout={onLayout}>
      {(title || right) && (
        <View style={styles.cardHeader}>
          {title && <Text style={styles.cardTitle}>{title}</Text>}
          {right}
        </View>
      )}
      {description && <Text style={styles.cardDescription}>{description}</Text>}
      {children}
    </View>
  );
}

export function Field({
  label,
  children,
  highlight = false,
}: {
  label: string;
  children: ReactNode;
  /** Briefly marks the field, e.g. when it was filled in automatically. */
  highlight?: boolean;
}) {
  return (
    <View style={[styles.field, highlight && styles.fieldHighlight]}>
      <Text style={styles.label}>
        {label}
        {highlight && <Text style={styles.autoBadge}>  Auto-filled</Text>}
      </Text>
      {children}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.placeholder}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[styles.primaryButton, disabled && styles.disabled]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.secondaryButton}>
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function Banner({ kind, text }: { kind: 'error' | 'success'; text: string }) {
  const isError = kind === 'error';
  return (
    <View style={[styles.banner, { backgroundColor: isError ? colors.dangerSoft : colors.successSoft }]}>
      <Ionicons
        name={isError ? 'alert-circle' : 'checkmark-circle'}
        size={18}
        color={isError ? colors.danger : colors.success}
      />
      <Text style={[styles.bannerText, { color: isError ? colors.danger : colors.success }]}>{text}</Text>
    </View>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

/** Thin horizontal progress bar. Turns red with a "over" label when the value passes the limit. */
export function ProgressBar({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? value / max : 0;
  const over = ratio > 1;
  return (
    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          { width: `${Math.min(ratio, 1) * 100}%`, backgroundColor: over ? colors.danger : colors.primary },
        ]}
      />
    </View>
  );
}

export function MonthStepper({
  month,
  onChange,
  salaryAtMonthEnd = false,
}: {
  month: Date;
  onChange: (d: Date) => void;
  /** Shows the date range, since months don't follow the calendar in this mode. */
  salaryAtMonthEnd?: boolean;
}) {
  const isCurrent = monthKey(month) >= monthKey(currentPeriod(salaryAtMonthEnd));
  return (
    <View style={styles.monthRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        onPress={() => onChange(addMonths(month, -1))}
        style={styles.monthArrow}
        hitSlop={6}
      >
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </Pressable>
      <View style={styles.monthLabel}>
        <Text style={styles.monthText}>{formatMonth(month)}</Text>
        {salaryAtMonthEnd && <Text style={styles.monthRange}>{formatPeriodRange(month, true)}</Text>}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next month"
        onPress={() => onChange(addMonths(month, 1))}
        disabled={isCurrent}
        style={[styles.monthArrow, isCurrent && styles.disabledArrow]}
        hitSlop={6}
      >
        <Ionicons name="chevron-forward" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  spaceBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  muted: { fontSize: 13, color: colors.textMuted },
  body: { fontSize: 15, color: colors.text },
  strong: { fontSize: 15, fontWeight: '700', color: colors.text },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: { fontSize: 28, fontWeight: '700', color: colors.text },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 16,
  },
  card: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  cardHighlighted: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  cardHeaderCollapsed: { marginBottom: 0 },
  cardHeaderText: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  cardSummary: { flexShrink: 1, fontSize: 13, color: colors.textMuted },
  cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  cardDescription: { marginTop: -4, marginBottom: 8, fontSize: 13, color: colors.textMuted },
  field: { marginBottom: 18 },
  // Same size as a field: the padding is taken back with negative margin, so nothing moves.
  fieldHighlight: {
    marginHorizontal: -8,
    marginTop: -8,
    marginBottom: 10,
    padding: 8,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  autoBadge: { fontSize: 11, fontWeight: '700', color: colors.primary },
  label: { marginBottom: 8, fontSize: 14, fontWeight: '600', color: colors.label },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  },
  primaryButton: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  primaryButtonText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  secondaryButton: {
    height: 36,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  secondaryButtonText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  disabled: { opacity: 0.4 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    padding: 12,
    borderRadius: 10,
  },
  bannerText: { flex: 1, fontWeight: '600' },
  empty: { fontSize: 14, color: colors.placeholder, fontStyle: 'italic', paddingVertical: 6 },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.track,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    paddingHorizontal: 4,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  monthArrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  disabledArrow: { opacity: 0.25 },
  monthLabel: { alignItems: 'center' },
  monthRange: { fontSize: 12, color: colors.textMuted },
  monthText: { minWidth: 90, textAlign: 'center', fontSize: 15, fontWeight: '600', color: colors.text },
});
