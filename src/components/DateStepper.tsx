import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Local midnight of the given day (avoids time-of-day and timezone surprises). */
export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();

/** YYYY-MM-DD in local time, for storing with the expense. */
export const toISODate = (date: Date) => {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
};

const formatDate = (date: Date) =>
  `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

type Props = {
  value: Date;
  onChange: (date: Date) => void;
};

export function DateStepper({ value, onChange }: Props) {
  const today = startOfDay(new Date());
  const isToday = sameDay(value, today);
  const relative = isToday ? 'Today' : sameDay(value, addDays(today, -1)) ? 'Yesterday' : null;

  return (
    <View style={styles.row}>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          onPress={() => onChange(addDays(value, -1))}
          hitSlop={6}
          style={styles.arrow}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.dateTextWrap}>
          <Text style={styles.dateText}>{formatDate(value)}</Text>
          {relative && <Text style={styles.relative}>{relative}</Text>}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next day"
          accessibilityState={{ disabled: isToday }}
          onPress={() => onChange(addDays(value, 1))}
          disabled={isToday}
          hitSlop={6}
          style={[styles.arrow, isToday && styles.disabled]}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      </View>
      {!isToday && (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange(today)}
          style={styles.todayButton}
        >
          <Text style={styles.todayText}>Today</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    flex: 1,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  arrow: {
    width: 44,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.25,
  },
  dateTextWrap: {
    flex: 1,
    alignItems: 'center',
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  relative: {
    fontSize: 12,
    color: colors.textMuted,
  },
  todayButton: {
    height: 52,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  todayText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
});
