import { ArrowDown, ArrowLeftRight, ArrowUp, EllipsisVertical, HandCoins, Send, X } from 'lucide-react';
import { Transaction } from '../types';
import { formatMoney } from '../utils/money';

const ICONS = {
  expense: ArrowUp,
  income: ArrowDown,
  transfer: ArrowLeftRight,
  sent: Send,
  received: HandCoins,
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
  /** When given, shows a ⋮ button that opens row actions. */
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
        : [[tx.category, tx.subcategory].filter(Boolean).join(' › '), tx.payee, tx.app ?? tx.mode, tx.account]
          .filter(Boolean)
          .join(' · ');

  const signed = tx.type === 'expense' || tx.type === 'sent' ? -tx.amount : tx.amount;
  const Icon = ICONS[tx.type];

  const content = (
    <>
      <span className="tx-icon">
        <Icon size={16} />
      </span>
      <span className="tx-text">
        <div className="tx-title">{title}</div>
        {!!details && <div className="tx-details">{details}</div>}
      </span>
      <span className={`tx-amount ${tx.type}`}>
        {tx.type === 'transfer' ? formatMoney(tx.amount, symbol) : formatMoney(signed, symbol, { signed: true })}
      </span>
    </>
  );

  return (
    <div className="tx-row">
      {onPress ? (
        <button
          type="button"
          className="tx-main"
          onClick={onPress}
          aria-label={`${title}, ${formatMoney(tx.amount, symbol)}. Edit.`}
          onContextMenu={
            onOptions
              ? (e) => {
                  e.preventDefault();
                  onOptions();
                }
              : undefined
          }
        >
          {content}
        </button>
      ) : (
        <div className="tx-main">{content}</div>
      )}
      {onOptions && (
        <button
          type="button"
          className="icon-btn muted"
          aria-label={optionsOpen ? 'Hide actions' : 'More actions'}
          aria-expanded={optionsOpen}
          onClick={onOptions}
          style={{ marginRight: -6 }}
        >
          {optionsOpen ? <X size={18} /> : <EllipsisVertical size={18} />}
        </button>
      )}
    </div>
  );
}
