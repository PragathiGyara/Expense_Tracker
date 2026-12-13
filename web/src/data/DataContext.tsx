/**
 * The app's data, for the logged-in user.
 *
 * Transactions and the lists they use (categories, accounts, payment modes/apps, income sources)
 * live on the backend. Screens work with names, as before; this file translates names to the
 * backend's ids when saving, and ids back to names when reading. After every change the data is
 * reloaded from the backend, so the screen always shows what is stored.
 *
 * Items, preferences, budgets, goals and recurring transactions are still kept in the browser
 * (per user) until they move to the backend too.
 */

import { createContext, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useContext } from 'react';
import { api, ApiError } from '../api';
import { loadLocal, LocalData, saveLocal } from '../storage';
import { AppData, Preferences, Recurring, Transaction, TransactionDraft } from '../types';
import { addDays, addMonths, fromISODate, toISODate } from '../utils/date';
import { newId } from '../utils/money';
import { ApiTransactionIn, fetchRemote, LIST_PATHS, Remote } from './backend';

type ListKind = keyof typeof LIST_PATHS;

/** Every action resolves to an error message, or null when it worked. */
type Result = Promise<string | null>;

type Actions = {
  // Transactions (backend).
  addTransaction: (draft: TransactionDraft) => Result;
  /**
   * Makes an invoice's transactions exactly these lines, all or none: lines with an `id` update that
   * transaction, lines without are created, and the invoice's other transactions are deleted.
   */
  saveInvoiceTransactions: (invoiceId: number, lines: (TransactionDraft & { id?: string })[]) => Result;
  /** Adds several expenses together as one group, all or none. */
  addGroup: (lines: TransactionDraft[]) => Result;
  /** Makes a group exactly these lines: with `id` edits that one, without adds one, unlisted ones are deleted. */
  saveGroup: (groupId: number, lines: (TransactionDraft & { id?: string })[]) => Result;
  /** Deletes a group and all its transactions. */
  deleteGroup: (groupId: number) => Result;
  updateTransaction: (id: string, draft: TransactionDraft) => Result;
  deleteTransaction: (id: string) => Result;
  // Lists (backend).
  addCategory: (name: string, kind: 'expense' | 'income') => Result;
  renameCategory: (oldName: string, newName: string) => Result;
  removeCategory: (name: string) => Result;
  /** Puts the categories of one kind in this order (names); the other kind keeps its order. */
  reorderCategories: (kind: 'expense' | 'income', names: string[]) => Result;
  addSubcategory: (category: string, name: string) => Result;
  renameSubcategory: (category: string, oldName: string, newName: string) => Result;
  removeSubcategory: (category: string, name: string) => Result;
  addAccount: (name: string) => Result;
  renameAccount: (oldName: string, newName: string) => Result;
  removeAccount: (name: string) => Result;
  setOpeningBalance: (account: string, amount: number) => Result;
  addPaymentMode: (name: string) => Result;
  renamePaymentMode: (oldName: string, newName: string) => Result;
  removePaymentMode: (name: string) => Result;
  setPaymentModeUsesApp: (name: string, usesApp: boolean) => Result;
  addPaymentApp: (name: string) => Result;
  renamePaymentApp: (oldName: string, newName: string) => Result;
  removePaymentApp: (name: string) => Result;
  addIncomeSource: (name: string) => Result;
  renameIncomeSource: (oldName: string, newName: string) => Result;
  removeIncomeSource: (name: string) => Result;
  // Kept in the browser for now.
  update: <K extends 'budgets' | 'goals' | 'recurring'>(key: K, value: LocalData[K]) => void;
  setItems: (items: string[]) => void;
  setPayees: (payees: string[]) => void;
  setPeople: (people: string[]) => void;
  setPreferences: (preferences: Preferences) => void;
  addRecurring: (draft: TransactionDraft, frequency: Recurring['frequency']) => void;
  /** Records the next occurrence as a transaction and moves the due date forward. */
  recordRecurring: (id: string) => Result;
};

type ContextValue = { data: AppData; actions: Actions };

const DataContext = createContext<ContextValue | null>(null);

export const nextOccurrence = (iso: string, frequency: Recurring['frequency']) =>
  toISODate(frequency === 'weekly' ? addDays(fromISODate(iso), 7) : addMonths(fromISODate(iso), 1));

const swap = (value: string | null, oldName: string, newName: string) => (value === oldName ? newName : value);

// ---------- Backend data → what the screens use ----------

function toAppData(remote: Remote, local: LocalData): AppData {
  const byId = <T extends { id: number }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
  const categories = byId(remote.categories);
  const subcategories = new Map(remote.categories.flatMap((c) => c.subcategories.map((s) => [s.id, s.name])));
  const accounts = byId(remote.accounts);
  const modes = byId(remote.paymentModes);
  const apps = byId(remote.paymentApps);
  const sources = byId(remote.incomeSources);
  const name = (map: Map<number, { name: string }>, id: number | null) => (id === null ? null : map.get(id)?.name ?? null);

  const transactions: Transaction[] = remote.transactions.map((tx) => ({
    id: String(tx.id),
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    category: name(categories, tx.categoryId),
    subcategory: tx.subcategoryId === null ? null : subcategories.get(tx.subcategoryId) ?? null,
    itemPurpose: tx.itemPurpose,
    // The form shows the income source in the payee field.
    payee: tx.type === 'income' ? name(sources, tx.incomeSourceId) ?? '' : tx.payee,
    mode: name(modes, tx.paymentModeId),
    app: name(apps, tx.paymentAppId),
    account: name(accounts, tx.accountId),
    toAccount: name(accounts, tx.toAccountId),
    invoiceId: tx.invoiceId ?? null,
    groupId: tx.groupId ?? null,
    createdAt: tx.createdAt,
  }));

  return {
    settings: {
      categories: remote.categories.map((c) => ({
        name: c.name,
        kind: c.kind,
        subcategories: c.subcategories.map((s) => s.name),
      })),
      items: local.items,
      payees: local.payees,
      people: local.people,
      incomeSources: remote.incomeSources.map((s) => s.name),
      paymentModes: remote.paymentModes.map((m) => ({ name: m.name, usesApp: m.usesApp })),
      paymentApps: remote.paymentApps.map((a) => a.name),
      preferences: local.preferences,
    },
    accounts: remote.accounts.map((a) => ({
      name: a.name,
      openingBalance: a.openingBalance,
      openingBalanceSet: a.openingBalanceSet,
    })),
    transactions,
    budgets: local.budgets,
    goals: local.goals,
    recurring: local.recurring,
  };
}

// ---------- Provider ----------

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

export function DataProvider({
  userId,
  children,
  fallback,
  onUnauthorized,
}: {
  userId: number;
  children: ReactNode;
  fallback: ReactNode;
  /** The backend doesn't know this user (e.g. the database was reset): log out. */
  onUnauthorized: () => void;
}) {
  const [remote, setRemote] = useState<Remote | null>(null);
  const [local, setLocal] = useState<LocalData>(() => loadLocal(userId));
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [toast, setToast] = useState<string | null>(null);

  // Actions are created once and read the latest data through these refs.
  const remoteRef = useRef(remote);
  remoteRef.current = remote;
  const unauthorizedRef = useRef(onUnauthorized);
  unauthorizedRef.current = onUnauthorized;

  const refresh = useCallback(async () => {
    const next = await fetchRemote();
    remoteRef.current = next;
    setRemote(next);
  }, []);

  const initialLoad = useCallback(() => {
    setLoad({ status: 'loading' });
    refresh()
      .then(() => setLoad({ status: 'ready' }))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) unauthorizedRef.current();
        else setLoad({ status: 'error', message: err instanceof Error ? err.message : String(err) });
      });
  }, [refresh]);

  useEffect(initialLoad, [initialLoad]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const actions = useMemo<Actions>(() => {
    // ----- Name → id lookups -----
    const r = () => {
      if (!remoteRef.current) throw new Error('Data is still loading.');
      return remoteRef.current;
    };
    const find = <T extends { name: string }>(list: T[], name: string, label: string): T => {
      const item = list.find((x) => x.name === name);
      if (!item) throw new Error(`${label} "${name}" no longer exists. Refresh and try again.`);
      return item;
    };
    const idOf = <T extends { id: number; name: string }>(list: T[], name: string | null, label: string) =>
      name ? find(list, name, label).id : null;
    const category = (name: string) => find(r().categories, name, 'Category');
    const subcategory = (categoryName: string, name: string) =>
      find(category(categoryName).subcategories, name, 'Subcategory');
    const listItem = (kind: ListKind, name: string) => find<{ id: number; name: string }>(r()[kind], name, 'Item');

    const toApi = (draft: Omit<TransactionDraft, 'date'> & { date: string }): ApiTransactionIn => {
      const d = r();
      const cat = draft.category ? category(draft.category) : null;
      return {
        type: draft.type,
        amount: draft.amount,
        date: draft.date,
        categoryId: cat?.id ?? null,
        subcategoryId: cat && draft.subcategory ? find(cat.subcategories, draft.subcategory, 'Subcategory').id : null,
        itemPurpose: draft.type === 'income' ? '' : draft.itemPurpose,
        // Expenses: the payee. Sent / received: the person.
        payee: draft.type === 'income' || draft.type === 'transfer' ? '' : draft.payee,
        incomeSourceId: draft.type === 'income' ? idOf(d.incomeSources, draft.payee || null, 'Income source') : null,
        paymentModeId: idOf(d.paymentModes, draft.mode, 'Payment mode'),
        paymentAppId: idOf(d.paymentApps, draft.app, 'Payment app'),
        accountId: idOf(d.accounts, draft.account, 'Account'),
        toAccountId: idOf(d.accounts, draft.toAccount, 'Account'),
      };
    };

    // ----- Running changes -----
    const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

    /** Runs a backend change, then reloads. Shows a pop-up message on failure unless `quiet`. */
    const run = async (change: () => Promise<unknown>, quiet = false): Result => {
      try {
        await change();
      } catch (err) {
        const message = errorText(err);
        if (!quiet) setToast(message);
        // Reload anyway, in case the data changed elsewhere.
        refresh().catch(() => {});
        return message;
      }
      try {
        await refresh();
      } catch (err) {
        setToast(`Saved, but couldn't reload: ${errorText(err)}`);
      }
      return null;
    };

    // ----- Browser-only data -----
    const setLocalSlice = <K extends keyof LocalData>(key: K, value: LocalData[K]) => {
      saveLocal(userId, key, value);
      setLocal((l) => ({ ...l, [key]: value }));
    };
    const updateLocal = (fn: (l: LocalData) => Partial<LocalData>) =>
      setLocal((l) => {
        const patch = fn(l);
        (Object.keys(patch) as (keyof LocalData)[]).forEach((k) => saveLocal(userId, k, patch[k] as never));
        return { ...l, ...patch };
      });
    /** Keeps recurring templates pointing at renamed items (they store names). */
    const mapTemplates = (fn: (t: Recurring['template']) => Recurring['template']) =>
      updateLocal((l) => ({ recurring: l.recurring.map((rec) => ({ ...rec, template: fn(rec.template) })) }));

    const renameList = (kind: ListKind, oldName: string, newName: string) =>
      run(() => api('PATCH', `${LIST_PATHS[kind]}/${listItem(kind, oldName).id}`, { name: newName }));
    const removeList = (kind: ListKind, name: string) =>
      run(() => api('DELETE', `${LIST_PATHS[kind]}/${listItem(kind, name).id}`));

    return {
      addTransaction: (draft) => run(() => api('POST', '/transactions', toApi(draft)), true),
      saveInvoiceTransactions: (invoiceId, lines) =>
        run(
          () =>
            api(
              'PUT',
              `/invoices/${invoiceId}/transactions`,
              lines.map(({ id, ...draft }) => ({ ...toApi(draft), id: id ? Number(id) : null })),
            ),
          true,
        ),
      addGroup: (lines) =>
        run(() => api('POST', '/transaction-groups', lines.map((draft) => ({ ...toApi(draft), id: null }))), true),
      saveGroup: (groupId, lines) =>
        run(
          () =>
            api(
              'PUT',
              `/transaction-groups/${groupId}/transactions`,
              lines.map(({ id, ...draft }) => ({ ...toApi(draft), id: id ? Number(id) : null })),
            ),
          true,
        ),
      deleteGroup: (groupId) => run(() => api('DELETE', `/transaction-groups/${groupId}`)),
      updateTransaction: (id, draft) => run(() => api('PUT', `/transactions/${id}`, toApi(draft)), true),
      deleteTransaction: (id) => run(() => api('DELETE', `/transactions/${id}`)),

      addCategory: (name, kind) => run(() => api('POST', '/categories', { name, kind })),
      renameCategory: async (oldName, newName) => {
        const error = await run(() => api('PATCH', `/categories/${category(oldName).id}`, { name: newName }));
        if (!error) {
          updateLocal((l) => ({
            budgets: l.budgets.map((b) => (b.category === oldName ? { ...b, category: newName } : b)),
          }));
          mapTemplates((t) => ({ ...t, category: swap(t.category, oldName, newName) }));
        }
        return error;
      },
      reorderCategories: (kind, names) =>
        run(() => {
          // The backend takes every category id; fill this kind's slots in the new order.
          const all = r().categories;
          const queue = names.map((n) => category(n).id);
          const ids = all.map((c) => (c.kind === kind ? queue.shift() ?? c.id : c.id));
          return api('PUT', '/categories/order', { ids });
        }),
      removeCategory: async (name) => {
        const error = await run(() => api('DELETE', `/categories/${category(name).id}`));
        if (!error) updateLocal((l) => ({ budgets: l.budgets.filter((b) => b.category !== name) }));
        return error;
      },
      addSubcategory: (categoryName, name) =>
        run(() => api('POST', `/categories/${category(categoryName).id}/subcategories`, { name })),
      renameSubcategory: async (categoryName, oldName, newName) => {
        const error = await run(() =>
          api('PATCH', `/subcategories/${subcategory(categoryName, oldName).id}`, { name: newName }),
        );
        if (!error)
          mapTemplates((t) =>
            t.category === categoryName ? { ...t, subcategory: swap(t.subcategory, oldName, newName) } : t,
          );
        return error;
      },
      removeSubcategory: (categoryName, name) =>
        run(() => api('DELETE', `/subcategories/${subcategory(categoryName, name).id}`)),

      addAccount: (name) => run(() => api('POST', '/accounts', { name })),
      renameAccount: async (oldName, newName) => {
        const error = await renameList('accounts', oldName, newName);
        if (!error)
          mapTemplates((t) => ({
            ...t,
            account: swap(t.account, oldName, newName),
            toAccount: swap(t.toAccount, oldName, newName),
          }));
        return error;
      },
      removeAccount: (name) => removeList('accounts', name),
      setOpeningBalance: (account, amount) =>
        run(() => api('PATCH', `/accounts/${listItem('accounts', account).id}`, { openingBalance: amount })),

      addPaymentMode: (name) => run(() => api('POST', '/payment-modes', { name, usesApp: false })),
      renamePaymentMode: async (oldName, newName) => {
        const error = await renameList('paymentModes', oldName, newName);
        if (!error) mapTemplates((t) => ({ ...t, mode: swap(t.mode, oldName, newName) }));
        return error;
      },
      removePaymentMode: (name) => removeList('paymentModes', name),
      setPaymentModeUsesApp: (name, usesApp) =>
        run(() => api('PATCH', `/payment-modes/${listItem('paymentModes', name).id}`, { usesApp })),

      addPaymentApp: (name) => run(() => api('POST', '/payment-apps', { name })),
      renamePaymentApp: async (oldName, newName) => {
        const error = await renameList('paymentApps', oldName, newName);
        if (!error) mapTemplates((t) => ({ ...t, app: swap(t.app, oldName, newName) }));
        return error;
      },
      removePaymentApp: (name) => removeList('paymentApps', name),

      addIncomeSource: (name) => run(() => api('POST', '/income-sources', { name })),
      renameIncomeSource: async (oldName, newName) => {
        const error = await renameList('incomeSources', oldName, newName);
        if (!error)
          mapTemplates((t) => (t.type === 'income' ? { ...t, payee: t.payee === oldName ? newName : t.payee } : t));
        return error;
      },
      removeIncomeSource: (name) => removeList('incomeSources', name),

      update: (key, value) => setLocalSlice(key, value),
      setItems: (items) => setLocalSlice('items', items),
      setPayees: (payees) => setLocalSlice('payees', payees),
      setPeople: (people) => setLocalSlice('people', people),
      setPreferences: (preferences) => setLocalSlice('preferences', preferences),

      addRecurring: (draft, frequency) => {
        const { date, ...template } = draft;
        updateLocal((l) => ({
          recurring: [...l.recurring, { id: newId(), frequency, nextDate: nextOccurrence(date, frequency), template }],
        }));
      },

      recordRecurring: async (id) => {
        const item = loadLocal(userId).recurring.find((x) => x.id === id);
        if (!item) return 'That recurring transaction no longer exists.';
        const error = await run(() => api('POST', '/transactions', toApi({ ...item.template, date: item.nextDate })));
        if (!error)
          updateLocal((l) => ({
            recurring: l.recurring.map((x) =>
              x.id === id ? { ...x, nextDate: nextOccurrence(x.nextDate, x.frequency) } : x,
            ),
          }));
        return error;
      },
    };
  }, [refresh, userId]);

  const data = useMemo(() => (remote ? toAppData(remote, local) : null), [remote, local]);

  if (load.status === 'error') {
    return (
      <div className="loading">
        <div className="dialog" style={{ boxShadow: 'none', border: '1px solid var(--border-soft)' }}>
          <h2>Couldn't load your data</h2>
          <p>{load.message}</p>
          <div className="dialog-buttons">
            <button type="button" className="secondary" onClick={onUnauthorized}>
              Log out
            </button>
            <button type="button" className="primary" onClick={initialLoad}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!data || load.status === 'loading') return <>{fallback}</>;

  return (
    <DataContext.Provider value={{ data, actions }}>
      {children}
      {toast && (
        <div className="toast" role="alert">
          <span className="flex-1">{toast}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </DataContext.Provider>
  );
}

export function useData() {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData must be used inside DataProvider');
  return value;
}
