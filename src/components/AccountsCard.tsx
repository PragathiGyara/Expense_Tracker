import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { accountBalance } from '../utils/finance';
import { formatMoney } from '../utils/money';
import { EditableList } from './EditableList';
import { Card, Input, SecondaryButton, ui } from './ui';

/** Like parseAmount, but allows 0 and negative values (e.g. an overdrawn opening balance). */
const parseBalance = (text: string) => {
  const trimmed = text.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Number(trimmed);
};

/** Add, rename and remove accounts, see their balances and set opening balances. */
export function AccountsCard() {
  const { data, actions } = useData();
  const { accounts, transactions, settings } = data;
  const money = (n: number) => formatMoney(n, settings.preferences.currencySymbol);

  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);
  const [balanceDraft, setBalanceDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const total = accounts.reduce((sum, a) => sum + accountBalance(a, transactions), 0);

  return (
    <Card
      collapsible
      title="Accounts"
      summary={`${accounts.length} account${accounts.length === 1 ? '' : 's'} · ${money(total)}`}
      description="Tap an account to set its opening balance."
    >
      <EditableList
        items={accounts.map((a) => a.name)}
        addPlaceholder="New account (e.g. ICICI)"
        onAdd={(name) => actions.update('accounts', [...accounts, { name, openingBalance: 0 }])}
        onRename={(index, name) => {
          if (expandedAccount === accounts[index].name) setExpandedAccount(name);
          actions.renameAccount(accounts[index].name, name);
        }}
        onRemove={(index) => actions.update('accounts', accounts.filter((_, i) => i !== index))}
        onPressItem={(index) => {
          const account = accounts[index];
          const isOpen = expandedAccount === account.name;
          setExpandedAccount(isOpen ? null : account.name);
          setBalanceDraft(String(account.openingBalance));
          setError(null);
        }}
        renderItemExtra={(index) => (
          <Text style={styles.balance}>{money(accountBalance(accounts[index], transactions))}</Text>
        )}
        renderItemBelow={(index) => {
          const account = accounts[index];
          if (expandedAccount !== account.name) return null;
          return (
            <View style={styles.nested}>
              <Text style={ui.muted}>Opening balance (before any recorded transactions)</Text>
              <View style={[ui.row, { gap: 8, marginTop: 6 }]}>
                <Input
                  value={balanceDraft}
                  onChangeText={setBalanceDraft}
                  keyboardType="numbers-and-punctuation"
                  style={styles.flexInput}
                />
                <SecondaryButton
                  label="Save"
                  onPress={() => {
                    const value = parseBalance(balanceDraft);
                    if (value === null) return setError('Enter a number, e.g. 5000 or -200.');
                    actions.update(
                      'accounts',
                      accounts.map((a, i) => (i === index ? { ...a, openingBalance: value } : a)),
                    );
                    setExpandedAccount(null);
                    setError(null);
                  }}
                />
              </View>
              {error && <Text style={styles.error}>{error}</Text>}
            </View>
          );
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  balance: { fontSize: 15, fontWeight: '700', color: colors.text, marginRight: 4 },
  nested: {
    marginTop: 4,
    marginBottom: 8,
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.primarySoft,
  },
  flexInput: { flex: 1, height: 44 },
  error: { marginTop: 6, fontSize: 13, color: colors.danger },
});
