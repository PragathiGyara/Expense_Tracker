import { useEffect, useState } from 'react';
import { Nav, Tab } from './components/Nav';
import { DataProvider } from './data/DataContext';
import { AddTransactionScreen } from './screens/AddTransactionScreen';
import { AnalysisScreen } from './screens/AnalysisScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { FinancialManagementScreen } from './screens/FinancialManagementScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TransactionsScreen } from './screens/TransactionsScreen';
import { Transaction } from './types';

export default function App() {
  return (
    <DataProvider
      fallback={
        <div className="loading" aria-label="Loading">
          <div className="spinner" />
        </div>
      }
    >
      <Main />
    </DataProvider>
  );
}

function Main() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [editing, setEditing] = useState<{ tx: Transaction; returnTo: Tab } | null>(null);

  // Each screen starts at the top, like a separate page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab, editing]);

  const startEditing = (tx: Transaction) => {
    setEditing({ tx, returnTo: tab });
    setTab('add');
  };

  const finishEditing = () => {
    if (editing) setTab(editing.returnTo);
    setEditing(null);
  };

  const changeTab = (next: Tab) => {
    // Leaving the edit form abandons the edit.
    if (editing && next !== 'add') setEditing(null);
    setTab(next);
  };

  return (
    <div className="app">
      <Nav active={tab} onChange={changeTab} />
      <main className="main">
        {tab === 'dashboard' && <DashboardScreen onEdit={startEditing} onSeeAll={() => setTab('transactions')} />}
        {tab === 'transactions' && <TransactionsScreen onEdit={startEditing} />}
        {tab === 'analysis' && <AnalysisScreen />}
        {tab === 'manage' && <FinancialManagementScreen />}
        {tab === 'settings' && <SettingsScreen />}

        {/* The new-transaction form stays mounted (just hidden) so half-typed input survives tab switches. */}
        <div className={tab !== 'add' || editing ? 'hidden' : undefined}>
          <AddTransactionScreen editing={null} onDoneEditing={finishEditing} />
        </div>
        {tab === 'add' && editing && (
          <AddTransactionScreen key={editing.tx.id} editing={editing.tx} onDoneEditing={finishEditing} />
        )}
      </main>
    </div>
  );
}
