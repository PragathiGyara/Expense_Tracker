import { Account, Transaction, TransactionType } from '../types';

/** Money sent to or received from family and friends: not spending, not income. */
export const isPeopleType = (type: TransactionType) => type === 'sent' || type === 'received';
import { periodKey } from './date';

export function accountBalance(account: Account, transactions: Transaction[]) {
  let balance = account.openingBalance;
  for (const tx of transactions) {
    if (tx.type === 'income' && tx.account === account.name) balance += tx.amount;
    if (tx.type === 'expense' && tx.account === account.name) balance -= tx.amount;
    if (tx.type === 'received' && tx.account === account.name) balance += tx.amount;
    if (tx.type === 'sent' && tx.account === account.name) balance -= tx.amount;
    if (tx.type === 'transfer') {
      if (tx.account === account.name) balance -= tx.amount;
      if (tx.toAccount === account.name) balance += tx.amount;
    }
  }
  return balance;
}

/**
 * How up to date the data is: the latest transaction date, and when a transaction was last added
 * (null if no transaction has a creation time). Null when there are no transactions.
 */
export function dataFreshness(transactions: Transaction[]) {
  if (transactions.length === 0) return null;
  let latestDate = transactions[0].date;
  let lastAdded = NaN;
  for (const tx of transactions) {
    if (tx.date > latestDate) latestDate = tx.date;
    const added = Date.parse(tx.createdAt);
    if (!Number.isNaN(added) && (Number.isNaN(lastAdded) || added > lastAdded)) lastAdded = added;
  }
  return { latestDate, lastAddedAt: Number.isNaN(lastAdded) ? null : new Date(lastAdded) };
}

/** Transactions in the budget month `month` (YYYY-MM). See `periodKey` for how months are counted. */
export const inMonth = (transactions: Transaction[], month: string, salaryAtMonthEnd: boolean) =>
  transactions.filter((tx) => periodKey(tx.date, salaryAtMonthEnd) === month);

/**
 * Income and spending. Money sent to / received from people is kept out of `income` and `expense`,
 * but `net` includes it: it is what actually came in minus what went out.
 */
export function totals(transactions: Transaction[]) {
  let income = 0;
  let expense = 0;
  let sent = 0;
  let received = 0;
  for (const tx of transactions) {
    if (tx.type === 'income') income += tx.amount;
    if (tx.type === 'expense') expense += tx.amount;
    if (tx.type === 'sent') sent += tx.amount;
    if (tx.type === 'received') received += tx.amount;
  }
  return { income, expense, net: income - expense - sent + received, sent, received };
}

/** Sums expense amounts by a field, largest first. Missing values group as "Uncategorised". */
export function expenseBreakdown(
  transactions: Transaction[],
  key: (tx: Transaction) => string | null,
  fallback = 'Uncategorised',
) {
  const sums = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const name = key(tx)?.trim() || fallback;
    sums.set(name, (sums.get(name) ?? 0) + tx.amount);
  }
  return [...sums.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function spentInCategory(transactions: Transaction[], category: string) {
  return transactions
    .filter((tx) => tx.type === 'expense' && tx.category === category)
    .reduce((sum, tx) => sum + tx.amount, 0);
}

/** Newest first: by date, then by creation time. */
export const sortNewestFirst = (transactions: Transaction[]) =>
  [...transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );

/**
 * For each expense item name (lower-cased, trimmed): the category and subcategory it was most recently
 * saved with (skipping expenses without a category), and the payee it was most recently paid to
 * (skipping ones without a payee).
 */
export function lastDetailsByItem(transactions: Transaction[]) {
  const map = new Map<string, { category?: string; subcategory?: string | null; payee?: string }>();
  for (const tx of sortNewestFirst(transactions)) {
    const key = tx.itemPurpose.trim().toLowerCase();
    if (tx.type !== 'expense' || !key) continue;
    const entry = map.get(key) ?? {};
    if (!entry.category && tx.category) {
      entry.category = tx.category;
      entry.subcategory = tx.subcategory;
    }
    if (!entry.payee && tx.payee.trim()) entry.payee = tx.payee.trim();
    map.set(key, entry);
  }
  return map;
}

/** The name a transaction is shown under, e.g. its item, "Sent to Mom", or its category. */
export function transactionTitle(tx: Transaction) {
  const person = tx.payee || 'someone';
  if (tx.type === 'sent') return `Sent to ${person}`;
  if (tx.type === 'received') return `Received from ${person}`;
  return (
    tx.itemPurpose ||
    tx.subcategory ||
    tx.category ||
    (tx.type === 'transfer' ? 'Transfer' : tx.type === 'income' ? 'Income' : 'Expense')
  );
}

/** A–Z by shown name, ignoring case ("apple" before "Banana", "Item 2" before "Item 10"). */
export const sortByTitle = (transactions: Transaction[]) =>
  [...transactions].sort((a, b) =>
    transactionTitle(a).localeCompare(transactionTitle(b), undefined, { sensitivity: 'base', numeric: true }),
  );
