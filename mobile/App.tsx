import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Tab, TabBar } from './src/components/TabBar';
import { DataProvider } from './src/data/DataContext';
import { AddTransactionScreen } from './src/screens/AddTransactionScreen';
import { AnalysisScreen } from './src/screens/AnalysisScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { FinancialManagementScreen } from './src/screens/FinancialManagementScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TransactionsScreen } from './src/screens/TransactionsScreen';
import { colors } from './src/theme';
import { Transaction } from './src/types';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <DataProvider
        fallback={
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        }
      >
        <Main />
      </DataProvider>
    </SafeAreaProvider>
  );
}

function Main() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [editing, setEditing] = useState<{ tx: Transaction; returnTo: Tab } | null>(null);
  // A date to put in the Add form, picked from a day in History. `at` makes picking the same day again apply.
  const [addOn, setAddOn] = useState<{ date: string; at: number } | null>(null);

  const addForDate = (date: string) => {
    setEditing(null);
    setAddOn({ date, at: Date.now() });
    setTab('add');
  };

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
    <View style={styles.fill}>
      <View style={styles.fill}>
        {tab === 'dashboard' && (
          <DashboardScreen onEdit={startEditing} onSeeAll={() => setTab('transactions')} />
        )}
        {tab === 'transactions' && <TransactionsScreen onEdit={startEditing} onAddForDate={addForDate} />}
        {tab === 'analysis' && <AnalysisScreen />}
        {tab === 'manage' && <FinancialManagementScreen />}
        {tab === 'settings' && <SettingsScreen />}

        {/* The new-transaction form stays mounted (just hidden) so half-typed input survives tab switches. */}
        <View style={[styles.fill, (tab !== 'add' || editing) && styles.hidden]}>
          <AddTransactionScreen editing={null} onDoneEditing={finishEditing} startDate={addOn} />
        </View>
        {tab === 'add' && editing && (
          <AddTransactionScreen key={editing.tx.id} editing={editing.tx} onDoneEditing={finishEditing} />
        )}
      </View>
      <TabBar active={tab} onChange={changeTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  hidden: { display: 'none' },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
