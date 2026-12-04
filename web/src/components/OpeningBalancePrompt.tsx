import { useEffect, useState } from 'react';
import { parseBalance } from '../utils/money';
import { Dialog } from './Dialog';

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
    <Dialog open={account !== null} onClose={onDismiss} labelledBy="opening-balance-title">
      <h2 id="opening-balance-title">Opening balance for {account}?</h2>
      <p>
        You haven't set how much was in {account} before you started tracking. Balances are worked out
        from this amount.
      </p>

      {entering ? (
        <>
          <div className="amount-box" style={{ height: 50 }}>
            <span className="symbol" style={{ fontSize: 18 }}>
              {symbol}
            </span>
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && save()}
              placeholder="0.00"
              inputMode="decimal"
              aria-label={`Opening balance for ${account}`}
              autoFocus
              style={{ fontSize: 18 }}
            />
          </div>
          {error && <p className="error-text" style={{ margin: 0 }}>{error}</p>}
          <div className="dialog-buttons">
            <button type="button" className="secondary" onClick={() => setEntering(false)}>
              Back
            </button>
            <button type="button" className="primary" onClick={save}>
              Save
            </button>
          </div>
        </>
      ) : (
        <div className="dialog-buttons">
          <button type="button" className="secondary" onClick={() => onSave(0)}>
            Keep {symbol}0
          </button>
          <button type="button" className="primary" onClick={() => setEntering(true)} autoFocus>
            Set amount
          </button>
        </div>
      )}
    </Dialog>
  );
}
