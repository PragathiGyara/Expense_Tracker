import { Account, Transaction } from '../types';
import { periodKey } from './date';

export function accountBalance(account: Account, transactions: Transaction[]) {
  let balance = account.openingBalance;
  for (const tx of transactions) {
    if (tx.type === 'income' && tx.account === account.name) balance += tx.amount;
    if (tx.type === 'expense' && tx.account === account.name) balance -= tx.amount;
    if (tx.type === 'transfer') {
      if (tx.account === account.name) balance -= tx.amount;
      if (tx.toAccount === account.name) balance += tx.amount;
    }
  }
  return balance;
}

/** Transactions in the budget month `month` (YYYY-MM). See `periodKey` for how months are counted. */
export const inMonth = (transactions: Transaction[], month: string, salaryAtMonthEnd: boolean) =>
  transactions.filter((tx) => periodKey(tx.date, salaryAtMonthEnd) === month);

export function totals(transactions: Transaction[]) {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.type === 'income') income += tx.amount;
    if (tx.type === 'expense') expense += tx.amount;
  }
  return { income, expense, net: income - expense };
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
