import { Account, AppData, Category, Settings, Transaction } from './types';

/**
 * Same API as AsyncStorage, backed by localStorage. AsyncStorage's web build also uses
 * localStorage with these keys, so data from the Expo web build carries over.
 */
const AsyncStorage = {
  getItem: async (key: string) => window.localStorage.getItem(key),
  setItem: async (key: string, value: string) => window.localStorage.setItem(key, value),
};

const KEYS = {
  settings: 'expense-tracker:settings:v2',
  accounts: 'expense-tracker:accounts:v1',
  transactions: 'expense-tracker:transactions:v1',
  budgets: 'expense-tracker:budgets:v1',
  goals: 'expense-tracker:goals:v1',
  recurring: 'expense-tracker:recurring:v1',
} as const;

/** Settings saved by the first version of the app (before income/accounts moved). */
const LEGACY_SETTINGS_KEY = 'expense-tracker:settings:v1';

export const DEFAULT_SETTINGS: Settings = {
  categories: [
    { name: 'Food', kind: 'expense', subcategories: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] },
    { name: 'Travel', kind: 'expense', subcategories: ['Fuel', 'Cab', 'Bus / Train'] },
    { name: 'Shopping', kind: 'expense', subcategories: ['Groceries', 'Clothes'] },
    { name: 'Bills', kind: 'expense', subcategories: ['Electricity', 'Phone', 'Internet', 'Rent'] },
    { name: 'Salary', kind: 'income', subcategories: [] },
    { name: 'Freelance', kind: 'income', subcategories: [] },
    { name: 'Interest', kind: 'income', subcategories: [] },
    { name: 'Gifts', kind: 'income', subcategories: [] },
  ],
  items: ['Tea', 'Coffee', 'Petrol', 'Vegetables', 'Milk'],
  incomeSources: [],
  paymentModes: [
    { name: 'Online', usesApp: true },
    { name: 'Cash', usesApp: false },
  ],
  paymentApps: ['Google Pay', 'PhonePe'],
  preferences: { currencySymbol: '₹', salaryAtMonthEnd: false },
};

export const DEFAULT_ACCOUNTS: Account[] = [
  { name: 'SBI', openingBalance: 0 },
  { name: 'HDFC', openingBalance: 0 },
  { name: 'Wallet', openingBalance: 0 },
];

export const EMPTY_DATA: AppData = {
  settings: DEFAULT_SETTINGS,
  accounts: DEFAULT_ACCOUNTS,
  transactions: [],
  budgets: [],
  goals: [],
  recurring: [],
};

async function readJSON(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

/** Fills in any missing or malformed fields so old or corrupted data can't crash the app. */
function normalizeSettings(data: any): Settings {
  const d = DEFAULT_SETTINGS;
  const categories: Category[] = Array.isArray(data?.categories)
    ? data.categories
        .filter((c: any) => typeof c?.name === 'string')
        .map((c: any) => ({
          name: c.name,
          kind: c.kind === 'income' ? 'income' : 'expense',
          subcategories: isStringArray(c.subcategories) ? c.subcategories : [],
        }))
    : d.categories;
  const paymentModes = Array.isArray(data?.paymentModes)
    ? data.paymentModes
        .filter((m: any) => typeof m?.name === 'string')
        .map((m: any) => ({ name: m.name, usesApp: Boolean(m.usesApp) }))
    : d.paymentModes;
  return {
    categories,
    items: isStringArray(data?.items) ? data.items : d.items,
    incomeSources: isStringArray(data?.incomeSources) ? data.incomeSources : d.incomeSources,
    paymentModes,
    paymentApps: isStringArray(data?.paymentApps) ? data.paymentApps : d.paymentApps,
    preferences: {
      currencySymbol:
        typeof data?.preferences?.currencySymbol === 'string'
          ? data.preferences.currencySymbol
          : d.preferences.currencySymbol,
      salaryAtMonthEnd: data?.preferences?.salaryAtMonthEnd === true,
    },
  };
}

const arrayOr = <T,>(value: unknown, fallback: T[]): T[] =>
  Array.isArray(value) ? (value as T[]) : fallback;

export async function loadAppData(): Promise<AppData> {
  const [settings, accounts, transactions, budgets, goals, recurring, legacy] = await Promise.all([
    readJSON(KEYS.settings),
    readJSON(KEYS.accounts),
    readJSON(KEYS.transactions),
    readJSON(KEYS.budgets),
    readJSON(KEYS.goals),
    readJSON(KEYS.recurring),
    readJSON(LEGACY_SETTINGS_KEY),
  ]);

  // Migrate first-version settings: categories had no kind, accounts were plain names.
  if (settings === undefined && legacy !== undefined) {
    const migrated = normalizeSettings(legacy);
    const hasIncome = migrated.categories.some((c) => c.kind === 'income');
    if (!hasIncome) {
      migrated.categories.push(...DEFAULT_SETTINGS.categories.filter((c) => c.kind === 'income'));
    }
    const legacyAccounts = isStringArray((legacy as any)?.accounts)
      ? (legacy as any).accounts.map((name: string) => ({ name, openingBalance: 0 }))
      : DEFAULT_ACCOUNTS;
    return { ...EMPTY_DATA, settings: migrated, accounts: legacyAccounts };
  }

  const loadedTransactions = arrayOr<Transaction>(transactions, []);
  const loadedSettings = settings === undefined ? DEFAULT_SETTINGS : normalizeSettings(settings);
  // Income sources were added later: seed the list from names typed on earlier income.
  if (!isStringArray((settings as any)?.incomeSources)) {
    const seen = new Set<string>();
    loadedSettings.incomeSources = loadedTransactions
      .filter((tx) => tx?.type === 'income' && typeof tx.payee === 'string' && tx.payee.trim())
      .map((tx) => tx.payee.trim())
      .filter((name) => !seen.has(name.toLowerCase()) && !!seen.add(name.toLowerCase()));
  }

  return {
    settings: loadedSettings,
    accounts: arrayOr<Account>(accounts, DEFAULT_ACCOUNTS)
      .filter((a) => typeof a?.name === 'string' && typeof a?.openingBalance === 'number')
      // Accounts saved before the flag existed count as set if they have a non-zero balance.
      .map((a) => ({ ...a, openingBalanceSet: a.openingBalanceSet ?? a.openingBalance !== 0 })),
    transactions: loadedTransactions,
    budgets: arrayOr(budgets, []),
    goals: arrayOr(goals, []),
    recurring: arrayOr(recurring, []),
  };
}

export async function saveSlice<K extends keyof AppData>(key: K, value: AppData[K]) {
  await AsyncStorage.setItem(KEYS[key], JSON.stringify(value));
}
