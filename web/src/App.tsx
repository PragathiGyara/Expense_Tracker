import { useEffect, useState } from 'react';
import { setApiUser } from './api';
import { Nav, Tab } from './components/Nav';
import { DataProvider } from './data/DataContext';
import { AddTransactionScreen } from './screens/AddTransactionScreen';
import { AnalysisScreen } from './screens/AnalysisScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { FinancialManagementScreen } from './screens/FinancialManagementScreen';
import { InvoiceScreen } from './screens/InvoiceScreen';
import { LoginScreen } from './screens/LoginScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TransactionsScreen } from './screens/TransactionsScreen';
import { loadSession, saveSession, User } from './session';
import { Transaction } from './types';

export default function App() {
  // The landing page is the login page until someone logs in; the session survives reloads.
  const [user, setUser] = useState<User | null>(() => {
    const saved = loadSession();
    setApiUser(saved?.id ?? null);
    return saved;
  });

  const changeUser = (next: User | null) => {
    saveSession(next);
    setApiUser(next?.id ?? null);
    setUser(next);
  };

  if (!user) return <LoginScreen onLoggedIn={changeUser} />;

  return (
    <DataProvider
      key={user.id}
      userId={user.id}
      onUnauthorized={() => changeUser(null)}
      fallback={
        <div className="loading" aria-label="Loading">
          <div className="spinner" />
        </div>
      }
    >
      <Main user={user} onLogout={() => changeUser(null)} />
    </DataProvider>
  );
}

function Main({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [editing, setEditing] = useState<{ tx: Transaction; returnTo: Tab } | null>(null);
  // A group (several items added together) being edited as a whole, from History.
  const [editingGroup, setEditingGroup] = useState<{ groupId: number; returnTo: Tab } | null>(null);
  // Transactions to show in History, chosen from Analysis. Kept until another tab is picked from the menu.
  const [focus, setFocus] = useState<{ ids: string[]; month: Date } | null>(null);
  // A date to put in the Add form, picked from a day in History. `at` makes picking the same day again apply.
  const [addOn, setAddOn] = useState<{ date: string; at: number } | null>(null);

  // Each screen starts at the top, like a separate page; History scrolls to `focus` itself.
  useEffect(() => {
    if (!(tab === 'transactions' && focus)) window.scrollTo({ top: 0 });
  }, [tab, editing, editingGroup]);

  const showInHistory = (ids: string[], month: Date) => {
    setFocus({ ids, month });
    setTab('transactions');
  };

  const startEditing = (tx: Transaction) => {
    setEditing({ tx, returnTo: tab });
    setTab('add');
  };

  const startEditingGroup = (groupId: number) => {
    setEditing(null);
    setEditingGroup({ groupId, returnTo: tab });
    setTab('add');
  };

  const addForDate = (date: string) => {
    setEditing(null);
    setEditingGroup(null);
    setAddOn({ date, at: Date.now() });
    setTab('add');
  };

  const finishEditing = () => {
    const current = editing ?? editingGroup;
    if (current) setTab(current.returnTo);
    setEditing(null);
    setEditingGroup(null);
  };

  const changeTab = (next: Tab) => {
    // Leaving the edit form abandons the edit.
    if (next !== 'add') {
      setEditing(null);
      setEditingGroup(null);
    }
    setFocus(null);
    setTab(next);
  };

  return (
    <div className="app">
      <Nav active={tab} onChange={changeTab} userId={user.userId} onLogout={onLogout} />
      <main className="main">
        {tab === 'dashboard' && <DashboardScreen onEdit={startEditing} onSeeAll={() => setTab('transactions')} />}
        {tab === 'invoice' && <InvoiceScreen onAddManually={() => setTab('add')} />}
        {tab === 'transactions' && <TransactionsScreen
            onEdit={startEditing}
            onAddForDate={addForDate}
            onEditGroup={startEditingGroup}
            focus={focus}
          />}
        {tab === 'analysis' && <AnalysisScreen onShowTransactions={showInHistory} />}
        {tab === 'manage' && <FinancialManagementScreen />}
        {tab === 'settings' && <SettingsScreen userId={user.userId} onLogout={onLogout} />}

        {/* The new-transaction form stays mounted (just hidden) so half-typed input survives tab switches. */}
        <div className={tab !== 'add' || editing || editingGroup ? 'hidden' : undefined}>
          <AddTransactionScreen editing={null} onDoneEditing={finishEditing} startDate={addOn} />
        </div>
        {tab === 'add' && editing && (
          <AddTransactionScreen key={editing.tx.id} editing={editing.tx} onDoneEditing={finishEditing} />
        )}
        {tab === 'add' && editingGroup && (
          <AddTransactionScreen
            key={`group-${editingGroup.groupId}`}
            editing={null}
            editingGroup={editingGroup.groupId}
            onDoneEditing={finishEditing}
          />
        )}
      </main>
    </div>
  );
}
