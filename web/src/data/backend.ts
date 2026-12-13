/** The backend's data, as the API returns it (ids, not names), and the calls that change it. */

import { api } from '../api';
import { TransactionType } from '../types';

export type ApiNamed = { id: number; name: string };
export type ApiCategory = ApiNamed & { kind: 'expense' | 'income'; subcategories: ApiNamed[] };
export type ApiAccount = ApiNamed & { openingBalance: number; openingBalanceSet: boolean };
export type ApiPaymentMode = ApiNamed & { usesApp: boolean };

export type ApiTransactionIn = {
  type: TransactionType;
  amount: number;
  date: string;
  categoryId: number | null;
  subcategoryId: number | null;
  itemPurpose: string;
  payee: string;
  incomeSourceId: number | null;
  paymentModeId: number | null;
  paymentAppId: number | null;
  accountId: number | null;
  toAccountId: number | null;
};

export type ApiTransaction = ApiTransactionIn & {
  id: number;
  userId: number;
  /** The invoice it was saved from, if any. */
  invoiceId: number | null;
  /** The group it was added in, if any (several items added together). */
  groupId: number | null;
  createdAt: string;
  updatedAt: string;
};

/** Everything the app reads from the backend. */
export type Remote = {
  categories: ApiCategory[];
  accounts: ApiAccount[];
  paymentModes: ApiPaymentMode[];
  paymentApps: ApiNamed[];
  incomeSources: ApiNamed[];
  transactions: ApiTransaction[];
};

export async function fetchRemote(): Promise<Remote> {
  const [categories, accounts, paymentModes, paymentApps, incomeSources, transactions] = await Promise.all([
    api<ApiCategory[]>('GET', '/categories'),
    api<ApiAccount[]>('GET', '/accounts'),
    api<ApiPaymentMode[]>('GET', '/payment-modes'),
    api<ApiNamed[]>('GET', '/payment-apps'),
    api<ApiNamed[]>('GET', '/income-sources'),
    api<ApiTransaction[]>('GET', '/transactions'),
  ]);
  return { categories, accounts, paymentModes, paymentApps, incomeSources, transactions };
}

/** Paths for the simple name lists, which all work the same way. */
export const LIST_PATHS = {
  accounts: '/accounts',
  paymentModes: '/payment-modes',
  paymentApps: '/payment-apps',
  incomeSources: '/income-sources',
} as const;
