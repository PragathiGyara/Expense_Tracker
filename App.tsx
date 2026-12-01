import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AddExpenseScreen } from './src/screens/AddExpenseScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { loadSettings, saveSettings } from './src/settingsStorage';
import { colors } from './src/theme';
import { Settings } from './src/types';

type Screen = 'addExpense' | 'settings';

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [screen, setScreen] = useState<Screen>('addExpense');

  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  const handleSettingsChange = (next: Settings) => {
    setSettings(next);
    saveSettings(next).catch((err) => console.warn('Could not save settings', err));
  };

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {settings === null ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          {/* Kept mounted (just hidden) so a half-filled form survives a trip to Settings. */}
          <View style={[styles.fill, screen !== 'addExpense' && styles.hidden]}>
            <AddExpenseScreen settings={settings} onOpenSettings={() => setScreen('settings')} />
          </View>
          {screen === 'settings' && (
            <View style={styles.fill}>
              <SettingsScreen
                settings={settings}
                onChange={handleSettingsChange}
                onBack={() => setScreen('addExpense')}
              />
            </View>
          )}
        </>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
