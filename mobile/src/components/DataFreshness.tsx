import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Transaction } from '../types';
import { daysAgo, formatRelativeDate, formatTimeAgo } from '../utils/date';
import { dataFreshness } from '../utils/finance';

/** "Data added up to Fri, 12 Dec 2026 (2 days ago) · last entry added today at 3:40 pm". */
export function DataFreshness({ transactions }: { transactions: Transaction[] }) {
  const fresh = dataFreshness(transactions);
  if (!fresh) return null;
  const days = daysAgo(fresh.latestDate);
  return (
    <View style={styles.row}>
      <Ionicons name="time-outline" size={15} color={colors.textMuted} style={styles.icon} />
      <Text style={styles.text}>
        Data added up to <Text style={styles.strong}>{formatRelativeDate(fresh.latestDate)}</Text>
        {days >= 2 && ` (${days} days ago)`}
        {fresh.lastAddedAt && (
          <Text style={styles.muted}> · last entry added {formatTimeAgo(fresh.lastAddedAt)}</Text>
        )}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12, marginBottom: 4 },
  icon: { marginTop: 2 },
  text: { flex: 1, fontSize: 14, color: colors.text },
  strong: { fontWeight: '700' },
  muted: { color: colors.textMuted },
});
