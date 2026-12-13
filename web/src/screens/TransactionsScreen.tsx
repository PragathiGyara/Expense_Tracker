import { ChevronDown, ChevronRight, Pencil, Plus, ShoppingBag } from 'lucide-react';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { ChipSelector } from '../components/ChipSelector';
import { PeopleLine } from '../components/PeopleLine';
import { TransactionRow } from '../components/TransactionRow';
import { Card, EmptyState, Input, MonthStepper, Screen } from '../components/ui';
import { useData } from '../data/DataContext';
import { Transaction } from '../types';
import { currentPeriod, formatRelativeDate, monthKey, periodKey } from '../utils/date';
import { isPeopleType, sortByTitle, sortNewestFirst, totals } from '../utils/finance';
import { formatMoney } from '../utils/money';

const TYPE_FILTERS = ['All', 'Expense', 'Income', 'Transfer', 'People'] as const;
/** How transactions are ordered within each day. */
const ARRANGE_OPTIONS = ['Latest first', 'A–Z', 'Amount: high to low', 'Amount: low to high'] as const;
type Arrange = (typeof ARRANGE_OPTIONS)[number];
/** Short names for the Arrange button. */
const ARRANGE_SHORT: Record<Arrange, string> = {
  'Latest first': 'Latest first',
  'A–Z': 'A–Z',
  'Amount: high to low': 'Amount ↓',
  'Amount: low to high': 'Amount ↑',
};

export function TransactionsScreen({
  onEdit,
  onAddForDate,
  onEditGroup,
  focus,
}: {
  /** Opens the Add form with this date (YYYY-MM-DD). */
  onAddForDate: (date: string) => void;
  /** Opens a group (several items added together) for editing all its items. */
  onEditGroup: (groupId: number) => void;
  onEdit: (tx: Transaction) => void;
  /** Transactions to scroll to and highlight, in the month they were picked from. */
  focus?: { ids: string[]; month: Date } | null;
}) {
  const { data, actions } = useData();
  const { transactions, settings, accounts } = data;
  const symbol = settings.preferences.currencySymbol;
  const salaryAtMonthEnd = settings.preferences.salaryAtMonthEnd;

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [allTime, setAllTime] = useState(false);
  const [month, setMonth] = useState(() => focus?.month ?? currentPeriod(salaryAtMonthEnd));
  const [category, setCategory] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [arrange, setArrange] = useState<Arrange>('Latest first');
  const [showArrange, setShowArrange] = useState(false);
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Orders holding a focused transaction start open, so it can be seen.
  const [openOrders, setOpenOrders] = useState<Set<string>>(
    () =>
      new Set(
        transactions
          .filter((tx) => focus?.ids.includes(tx.id))
          .map(setKey)
          .filter((key): key is string => key !== null),
      ),
  );
  const focusIds = useMemo(() => new Set(focus?.ids), [focus]);

  // Bring the first focused transaction into view.
  useEffect(() => {
    if (!focus?.ids.length) return;
    const selector = focus.ids.map((id) => `[data-tx-id="${CSS.escape(id)}"]`).join(',');
    document.querySelector(selector)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  const toggleOrder = (key: string) =>
    setOpenOrders((open) => {
      const next = new Set(open);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const renderRow = (tx: Transaction) => {
    const open = openRowId === tx.id;
    const confirming = confirmDeleteId === tx.id;
    return (
      <div key={tx.id} data-tx-id={tx.id} className={focusIds.has(tx.id) ? 'tx-focus' : undefined}>
        <TransactionRow
          tx={tx}
          symbol={symbol}
          onPress={() => onEdit(tx)}
          onOptions={() => toggleRow(tx.id)}
          optionsOpen={open}
        />
        {open && (
          <div className="tx-actions">
            <button type="button" onClick={() => onEdit(tx)}>
              Edit
            </button>
            <button
              type="button"
              className={`delete${confirming ? ' confirming' : ''}`}
              onClick={() => handleDelete(tx.id)}
            >
              {confirming ? 'Click again to delete' : 'Delete'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const toggleRow = (id: string) => {
    setOpenRowId((current) => (current === id ? null : id));
    setConfirmDeleteId(null);
  };

  const handleDelete = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    actions.deleteTransaction(id);
    setOpenRowId(null);
    setConfirmDeleteId(null);
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const key = monthKey(month);
    return sortNewestFirst(transactions).filter((tx) => {
      if (!allTime && periodKey(tx.date, salaryAtMonthEnd) !== key) return false;
      if (typeFilter === 'People' ? !isPeopleType(tx.type) : typeFilter !== 'All' && tx.type !== typeFilter.toLowerCase())
        return false;
      if (category && tx.category !== category) return false;
      if (account && tx.account !== account && tx.toAccount !== account) return false;
      if (!query) return true;
      return [tx.itemPurpose, tx.payee, tx.category, tx.subcategory, tx.mode, tx.app, tx.account, tx.toAccount]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(query));
    });
  }, [transactions, search, typeFilter, allTime, month, category, account, salaryAtMonthEnd]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
    // Days stay newest first; the other options order the transactions within each day.
    const arranged = (txs: Transaction[]) => {
      if (arrange === 'A–Z') return sortByTitle(txs);
      // Stable sort: equal amounts keep their latest-first order.
      if (arrange === 'Amount: high to low') return [...txs].sort((a, b) => b.amount - a.amount);
      if (arrange === 'Amount: low to high') return [...txs].sort((a, b) => a.amount - b.amount);
      return txs;
    };
    return [...map.entries()].map(([date, txs]) => [date, arranged(txs)] as const);
  }, [filtered, arrange]);

  const summary = totals(filtered);
  const activeFilterCount = (category ? 1 : 0) + (account ? 1 : 0);
  const usedCategories = [...new Set(transactions.map((tx) => tx.category).filter(Boolean) as string[])];

  return (
    <Screen title="Transactions">
      <Input
        type="search"
        value={search}
        onChangeText={setSearch}
        placeholder="Search item, payee, category…"
        aria-label="Search transactions"
      />

      <ChipSelector
        label="Transaction type"
        options={[...TYPE_FILTERS]}
        selected={typeFilter}
        onSelect={(v) => v && setTypeFilter(v)}
      />

      <div className="space-between gap-8" style={{ flexWrap: 'wrap' }}>
        {allTime ? (
          <span className="strong">All time</span>
        ) : (
          <MonthStepper month={month} onChange={setMonth} salaryAtMonthEnd={salaryAtMonthEnd} />
        )}
        <div className="row gap-8">
          <button type="button" className="btn-outline" onClick={() => setAllTime((v) => !v)}>
            {allTime ? 'By month' : 'All time'}
          </button>
          <button
            type="button"
            className="btn-outline"
            aria-expanded={showArrange}
            onClick={() => setShowArrange((v) => !v)}
          >
            {arrange === 'Latest first' ? 'Arrange by' : `Arrange: ${ARRANGE_SHORT[arrange]}`}
          </button>
          <button
            type="button"
            className="btn-outline"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
          >
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
          </button>
        </div>
      </div>

      {showArrange && (
        <Card>
          <span className="filter-label">Arrange each day's transactions</span>
          <ChipSelector
            label="Arrange by"
            options={[...ARRANGE_OPTIONS]}
            selected={arrange}
            onSelect={(v) => v && setArrange(v as Arrange)}
          />
        </Card>
      )}

      {showFilters && (
        <Card>
          <span className="filter-label">Category</span>
          <ChipSelector
            label="Category"
            options={usedCategories}
            selected={category}
            onSelect={setCategory}
            allowDeselect
            emptyText="No categories used yet."
          />
          <span className="filter-label" style={{ marginTop: 14 }}>
            Account
          </span>
          <ChipSelector
            label="Account"
            options={accounts.map((a) => a.name)}
            selected={account}
            onSelect={setAccount}
            allowDeselect
            emptyText="No accounts yet."
          />
        </Card>
      )}

      <div className="tiles">
        <SummaryItem label="Income" value={formatMoney(summary.income, symbol)} />
        <SummaryItem label="Expenses" value={formatMoney(summary.expense, symbol)} />
        <SummaryItem label="Net" value={formatMoney(summary.net, symbol, { signed: true })} />
      </div>
      <PeopleLine sent={summary.sent} received={summary.received} money={(n) => formatMoney(n, symbol)} />

      {groups.length === 0 ? (
        <Card>
          <EmptyState
            text={
              transactions.length === 0
                ? 'No transactions yet. Add one from the Add tab.'
                : 'No transactions match these filters.'
            }
          />
        </Card>
      ) : (
        <>
          <p className="hint">Click a transaction to edit it, or use ⋮ (or right-click) to edit or delete.</p>
          {groups.map(([date, txs]) => {
            const dayExpense = totals(txs).expense;
            return (
              <Card key={date}>
                <div className="space-between day-header">
                  <span className="day-title">{formatRelativeDate(date)}</span>
                  <span className="row gap-8">
                    {dayExpense > 0 && <span className="muted">Spent {formatMoney(dayExpense, symbol)}</span>}
                    <button
                      type="button"
                      className="day-add"
                      onClick={() => onAddForDate(date)}
                      aria-label={`Add a transaction on ${formatRelativeDate(date)}`}
                      title={`Add a transaction on ${formatRelativeDate(date)}`}
                    >
                      <Plus size={15} />
                      Add
                    </button>
                  </span>
                </div>
                {orderEntries(txs).map((entry) =>
                  entry.kind === 'single' ? (
                    renderRow(entry.tx)
                  ) : (
                    <OrderGroup
                      key={entry.key}
                      txs={entry.txs}
                      symbol={symbol}
                      open={openOrders.has(entry.key)}
                      onToggle={() => toggleOrder(entry.key)}
                      onEditGroup={
                        entry.txs[0].groupId !== null ? () => onEditGroup(entry.txs[0].groupId!) : undefined
                      }
                    >
                      {entry.txs.map(renderRow)}
                    </OrderGroup>
                  ),
                )}
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile bordered">
      <span className="muted">{label}</span>
      <span className="tile-value" style={{ fontSize: 15 }} title={value}>
        {value}
      </span>
    </div>
  );
}

type Entry = { kind: 'single'; tx: Transaction } | { kind: 'order'; key: string; txs: Transaction[] };

/** Which set of items a transaction belongs to: an invoice, or a group added together. */
function setKey(tx: Transaction) {
  if (tx.invoiceId !== null) return `invoice-${tx.invoiceId}`;
  if (tx.groupId !== null) return `group-${tx.groupId}`;
  return null;
}

/**
 * A day's transactions with the items of one order (saved from the same invoice, or added together as a
 * group) kept together, where its first item appears. An order with one item shown is a normal row.
 */
function orderEntries(txs: Transaction[]): Entry[] {
  const entries: Entry[] = [];
  const orders = new Map<string, Transaction[]>();
  for (const tx of txs) {
    const key = setKey(tx);
    if (key === null) {
      entries.push({ kind: 'single', tx });
      continue;
    }
    const items = orders.get(key);
    if (items) items.push(tx);
    else {
      const list = [tx];
      orders.set(key, list);
      entries.push({ kind: 'order', key, txs: list });
    }
  }
  return entries.map((e) => (e.kind === 'order' && e.txs.length === 1 ? { kind: 'single', tx: e.txs[0] } : e));
}

/** One order: a summary row with the item count and total; click to show its items. */
function OrderGroup({
  txs,
  symbol,
  open,
  onToggle,
  onEditGroup,
  children,
}: {
  txs: Transaction[];
  symbol: string;
  open: boolean;
  onToggle: () => void;
  /** For a group added together: opens all its items for editing. */
  onEditGroup?: () => void;
  children: ReactNode;
}) {
  const total = txs.reduce((sum, tx) => sum + (tx.type === 'expense' ? -tx.amount : tx.amount), 0);
  const isGroup = txs[0].invoiceId === null;
  const title = txs[0].payee || (isGroup ? 'Group' : 'Order');
  const preview = txs.map((tx) => tx.itemPurpose).filter(Boolean).join(', ');
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div className={`order${open ? ' open' : ''}`}>
      <button type="button" className="order-header" aria-expanded={open} onClick={onToggle}>
        <span className="tx-icon order-icon">
          <ShoppingBag size={16} />
        </span>
        <span className="tx-text">
          <span className="tx-title">
            {title} <span className="order-badge">{isGroup ? 'Group' : 'Order'} · {txs.length} items</span>
          </span>
          {!open && <span className="tx-details">{preview}</span>}
        </span>
        <span className="tx-amount expense">{formatMoney(total, symbol, { signed: true })}</span>
        <Chevron size={18} className="order-chevron" />
      </button>
      {open && (
        <div className="order-items">
          {children}
          {onEditGroup && (
            <button type="button" className="btn-outline sm edit-group" onClick={onEditGroup}>
              <Pencil size={14} /> Edit group
            </button>
          )}
        </div>
      )}
    </div>
  );
}
