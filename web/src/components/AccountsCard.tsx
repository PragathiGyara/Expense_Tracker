import { Ref, useState } from 'react';
import { useData } from '../data/DataContext';
import { accountBalance } from '../utils/finance';
import { formatMoney, parseBalance } from '../utils/money';
import { EditableList } from './EditableList';
import { Card, Input, SecondaryButton } from './ui';

/** Add, rename and remove accounts, see their balances and set opening balances. */
export function AccountsCard({
  highlighted,
  anchorRef,
}: {
  highlighted?: boolean;
  anchorRef?: Ref<HTMLDivElement>;
}) {
  const { data, actions } = useData();
  const { accounts, transactions, settings } = data;
  const money = (n: number) => formatMoney(n, settings.preferences.currencySymbol);

  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);
  const [balanceDraft, setBalanceDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const total = accounts.reduce((sum, a) => sum + accountBalance(a, transactions), 0);

  const saveBalance = (index: number) => {
    const value = parseBalance(balanceDraft);
    if (value === null) return setError('Enter a number, e.g. 5000 or -200.');
    actions.update(
      'accounts',
      accounts.map((a, i) => (i === index ? { ...a, openingBalance: value, openingBalanceSet: true } : a)),
    );
    setExpandedAccount(null);
    setError(null);
  };

  return (
    <Card
      collapsible
      highlighted={highlighted}
      anchorRef={anchorRef}
      title="Accounts"
      summary={`${accounts.length} account${accounts.length === 1 ? '' : 's'} · ${money(total)}`}
      description="Click an account to set its opening balance."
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
          <span className="strong" style={{ marginRight: 4 }}>
            {money(accountBalance(accounts[index], transactions))}
          </span>
        )}
        renderItemBelow={(index) => {
          const account = accounts[index];
          if (expandedAccount !== account.name) return null;
          return (
            <div className="nested">
              <span className="muted">Opening balance (before any recorded transactions)</span>
              <div className="row gap-8" style={{ marginTop: 6 }}>
                <Input
                  small
                  className="flex-1"
                  value={balanceDraft}
                  onChangeText={setBalanceDraft}
                  onSubmit={() => saveBalance(index)}
                  inputMode="decimal"
                  aria-label={`Opening balance for ${account.name}`}
                  autoFocus
                />
                <SecondaryButton label="Save" onPress={() => saveBalance(index)} />
              </div>
              {error && <p className="error-text">{error}</p>}
            </div>
          );
        }}
      />
    </Card>
  );
}
