import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { amountColor, colors } from '../theme';
import { Transaction } from '../types';
import { formatMoney } from '../utils/money';

const ICONS = {
  expense: 'arrow-up',
  income: 'arrow-down',
  transfer: 'swap-horizontal',
  sent: 'paper-plane-outline',
  received: 'cash-outline',
} as const;

export function TransactionRow({
  tx,
  symbol,
  onPress,
  onOptions,
  optionsOpen = false,
}: {
  tx: Transaction;
  symbol: string;
  onPress?: () => void;
  /** When given, shows a ⋮ button (and enables long-press) that opens row actions. */
  onOptions?: () => void;
  optionsOpen?: boolean;
}) {
  const person = tx.payee || 'someone';
  const title =
    tx.type === 'sent'
      ? `Sent to ${person}`
      : tx.type === 'received'
        ? `Received from ${person}`
        : tx.itemPurpose ||
    tx.subcategory ||
    tx.category ||
    (tx.type === 'transfer' ? 'Transfer' : tx.type === 'income' ? 'Income' : 'Expense');

  const details =
    tx.type === 'transfer'
      ? `${tx.account ?? '?'} → ${tx.toAccount ?? '?'}`
      : tx.type === 'sent' || tx.type === 'received'
        ? [tx.itemPurpose, tx.app ?? tx.mode, tx.account].filter(Boolean).join(' · ')
        : [
          [tx.category, tx.subcategory].filter(Boolean).join(' › '),
          tx.payee,
          tx.app ?? tx.mode,
          tx.account,
        ]
          .filter(Boolean)
          .join(' · ');

  const signed = tx.type === 'expense' || tx.type === 'sent' ? -tx.amount : tx.amount;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${formatMoney(tx.amount, symbol)}. Tap to edit.`}
      onPress={onPress}
      onLongPress={onOptions}
      disabled={!onPress && !onOptions}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Ionicons name={ICONS[tx.type]} size={16} color={colors.textMuted} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {!!details && (
          <Text style={styles.details} numberOfLines={1}>
            {details}
          </Text>
        )}
      </View>
      <Text style={[styles.amount, { color: amountColor[tx.type] }]}>
        {tx.type === 'transfer' ? formatMoney(tx.amount, symbol) : formatMoney(signed, symbol, { signed: true })}
      </Text>
      {onOptions && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={optionsOpen ? 'Hide actions' : 'More actions'}
          onPress={onOptions}
          hitSlop={8}
          style={styles.more}
        >
          <Ionicons
            name={optionsOpen ? 'close' : 'ellipsis-vertical'}
            size={18}
            color={colors.textMuted}
          />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  pressed: { opacity: 0.6 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.track,
  },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  details: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  amount: { fontSize: 15, fontWeight: '700' },
  more: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
});
