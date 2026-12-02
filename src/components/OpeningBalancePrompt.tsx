import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import { parseBalance } from '../utils/money';

type Props = {
  /** Account to ask about; the prompt is hidden while this is null. */
  account: string | null;
  symbol: string;
  /** Called with the chosen opening balance (0 for "Keep"). */
  onSave: (amount: number) => void;
  /** Closed without choosing — the user will be asked again next time. */
  onDismiss: () => void;
};

/** Asks for an account's opening balance the first time it receives income. */
export function OpeningBalancePrompt({ account, symbol, onSave, onDismiss }: Props) {
  const [entering, setEntering] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEntering(false);
    setText('');
    setError(null);
  }, [account]);

  const save = () => {
    const value = parseBalance(text);
    if (value === null) return setError('Enter a number, e.g. 5000 or -200.');
    onSave(value);
  };

  return (
    <Modal visible={account !== null} transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss} accessibilityLabel="Close">
        {/* Inner Pressable stops taps on the dialog from closing it. */}
        <Pressable style={styles.dialog} onPress={() => {}}>
          <Text style={styles.title}>Opening balance for {account}?</Text>
          <Text style={styles.body}>
            You haven't set how much was in {account} before you started tracking. Balances are worked
            out from this amount.
          </Text>

          {entering ? (
            <>
              <View style={styles.inputRow}>
                <Text style={styles.symbol}>{symbol}</Text>
                <TextInput
                  value={text}
                  onChangeText={(t) => {
                    setText(t);
                    setError(null);
                  }}
                  placeholder="0.00"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="numbers-and-punctuation"
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={save}
                  style={styles.input}
                />
              </View>
              {error && <Text style={styles.error}>{error}</Text>}
              <View style={styles.buttons}>
                <Pressable accessibilityRole="button" onPress={() => setEntering(false)} style={styles.secondary}>
                  <Text style={styles.secondaryText}>Back</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={save} style={styles.primary}>
                  <Text style={styles.primaryText}>Save</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <View style={styles.buttons}>
              <Pressable accessibilityRole="button" onPress={() => onSave(0)} style={styles.secondary}>
                <Text style={styles.secondaryText}>Keep {symbol}0</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setEntering(true)} style={styles.primary}>
                <Text style={styles.primaryText}>Set amount</Text>
              </Pressable>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    padding: 20,
    gap: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  inputRow: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
  },
  symbol: { paddingLeft: 14, fontSize: 18, fontWeight: '700', color: colors.text },
  input: { flex: 1, height: '100%', paddingHorizontal: 8, fontSize: 18, color: colors.text },
  error: { fontSize: 13, color: colors.danger },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 4 },
  secondary: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { fontSize: 15, fontWeight: '600', color: colors.label },
  primary: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  primaryText: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
});
