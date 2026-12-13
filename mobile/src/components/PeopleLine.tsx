import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { amountColor, colors } from '../theme';

/** Money sent to / received from family and friends, shown apart from income and expenses. */
export function PeopleLine({
  sent,
  received,
  money,
}: {
  sent: number;
  received: number;
  money: (n: number) => string;
}) {
  if (!sent && !received) return null;
  const parts = [sent > 0 && `sent ${money(sent)}`, received > 0 && `received ${money(received)}`].filter(Boolean);
  return (
    <View style={styles.row}>
      <Ionicons name="people-outline" size={15} color={amountColor.sent} style={styles.icon} />
      <Text style={styles.text}>
        Family & friends: {parts.join(' · ')} <Text style={styles.muted}>(not in income or expenses, but included in Net)</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 10, marginBottom: 4 },
  icon: { marginTop: 2 },
  text: { flex: 1, fontSize: 14, color: colors.text },
  muted: { color: colors.textMuted },
});
