import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadAppData, saveSlice } from '../storage';
import { AppData, Recurring, Transaction, TransactionDraft } from '../types';
import { addDays, addMonths, fromISODate, toISODate } from '../utils/date';
import { newId } from '../utils/money';

type Actions = {
  update: <K extends keyof AppData>(key: K, value: AppData[K]) => void;
  addTransaction: (draft: TransactionDraft) => void;
  updateTransaction: (id: string, draft: TransactionDraft) => void;
  deleteTransaction: (id: string) => void;
  addRecurring: (draft: TransactionDraft, frequency: Recurring['frequency']) => void;
  /** Records the next occurrence as a transaction and moves the due date forward. */
  recordRecurring: (id: string) => void;
  renameCategory: (oldName: string, newName: string) => void;
  renameSubcategory: (category: string, oldName: string, newName: string) => void;
  renameAccount: (oldName: string, newName: string) => void;
  renamePaymentMode: (oldName: string, newName: string) => void;
  renamePaymentApp: (oldName: string, newName: string) => void;
  renameIncomeSource: (oldName: string, newName: string) => void;
};

type ContextValue = { data: AppData; actions: Actions };

const DataContext = createContext<ContextValue | null>(null);

const swap = (value: string | null, oldName: string, newName: string) =>
  value === oldName ? newName : value;

export const nextOccurrence = (iso: string, frequency: Recurring['frequency']) =>
  toISODate(frequency === 'weekly' ? addDays(fromISODate(iso), 7) : addMonths(fromISODate(iso), 1));

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const saved = useRef<AppData | null>(null);

  useEffect(() => {
    loadAppData().then((loaded) => {
      saved.current = loaded;
      setData(loaded);
    });
  }, []);

  // Persist only the slices that changed since the last save.
  useEffect(() => {
    if (!data || !saved.current) return;
    (Object.keys(data) as (keyof AppData)[]).forEach((key) => {
      if (data[key] !== saved.current![key]) {
        saveSlice(key, data[key] as never).catch((err) => console.warn(`Could not save ${key}`, err));
      }
    });
    saved.current = data;
  }, [data]);

  const actions = useMemo<Actions>(() => {
    const mutate = (fn: (d: AppData) => AppData) => setData((d) => (d ? fn(d) : d));

    const mapTransactions = (d: AppData, fn: (tx: Transaction) => Transaction): AppData => ({
      ...d,
      transactions: d.transactions.map(fn),
      recurring: d.recurring.map((r) => {
        const updated = fn({ ...r.template, id: '', createdAt: '', date: '' });
        const { id, createdAt, date, ...template } = updated;
        return { ...r, template };
      }),
    });

    return {
      update: (key, value) => mutate((d) => ({ ...d, [key]: value })),

      addTransaction: (draft) =>
        mutate((d) => ({
          ...d,
          transactions: [
            ...d.transactions,
            { ...draft, id: newId(), createdAt: new Date().toISOString() },
          ],
        })),

      updateTransaction: (id, draft) =>
        mutate((d) => ({
          ...d,
          transactions: d.transactions.map((tx) => (tx.id === id ? { ...tx, ...draft } : tx)),
        })),

      deleteTransaction: (id) =>
        mutate((d) => ({ ...d, transactions: d.transactions.filter((tx) => tx.id !== id) })),

      addRecurring: (draft, frequency) =>
        mutate((d) => {
          const { date, ...template } = draft;
          return {
            ...d,
            recurring: [
              ...d.recurring,
              { id: newId(), frequency, nextDate: nextOccurrence(date, frequency), template },
            ],
          };
        }),

      recordRecurring: (id) =>
        mutate((d) => {
          const item = d.recurring.find((r) => r.id === id);
          if (!item) return d;
          return {
            ...d,
            transactions: [
              ...d.transactions,
              {
                ...item.template,
                date: item.nextDate,
                id: newId(),
                createdAt: new Date().toISOString(),
              },
            ],
            recurring: d.recurring.map((r) =>
              r.id === id ? { ...r, nextDate: nextOccurrence(r.nextDate, r.frequency) } : r,
            ),
          };
        }),

      renameCategory: (oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) => ({ ...tx, category: swap(tx.category, oldName, newName) })),
          settings: {
            ...d.settings,
            categories: d.settings.categories.map((c) =>
              c.name === oldName ? { ...c, name: newName } : c,
            ),
          },
          budgets: d.budgets.map((b) => (b.category === oldName ? { ...b, category: newName } : b)),
        })),

      renameSubcategory: (category, oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) =>
            tx.category === category
              ? { ...tx, subcategory: swap(tx.subcategory, oldName, newName) }
              : tx,
          ),
          settings: {
            ...d.settings,
            categories: d.settings.categories.map((c) =>
              c.name === category
                ? { ...c, subcategories: c.subcategories.map((s) => (s === oldName ? newName : s)) }
                : c,
            ),
          },
        })),

      renameAccount: (oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) => ({
            ...tx,
            account: swap(tx.account, oldName, newName),
            toAccount: swap(tx.toAccount, oldName, newName),
          })),
          accounts: d.accounts.map((a) => (a.name === oldName ? { ...a, name: newName } : a)),
        })),

      renamePaymentMode: (oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) => ({ ...tx, mode: swap(tx.mode, oldName, newName) })),
          settings: {
            ...d.settings,
            paymentModes: d.settings.paymentModes.map((m) =>
              m.name === oldName ? { ...m, name: newName } : m,
            ),
          },
        })),

      renamePaymentApp: (oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) => ({ ...tx, app: swap(tx.app, oldName, newName) })),
          settings: {
            ...d.settings,
            paymentApps: d.settings.paymentApps.map((a) => (a === oldName ? newName : a)),
          },
        })),

      renameIncomeSource: (oldName, newName) =>
        mutate((d) => ({
          ...mapTransactions(d, (tx) =>
            tx.type === 'income' ? { ...tx, payee: tx.payee === oldName ? newName : tx.payee } : tx,
          ),
          settings: {
            ...d.settings,
            incomeSources: d.settings.incomeSources.map((s) => (s === oldName ? newName : s)),
          },
        })),
    };
  }, []);

  if (!data) return <>{fallback}</>;
  return <DataContext.Provider value={{ data, actions }}>{children}</DataContext.Provider>;
}

export function useData() {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}
