import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

export type Tab = 'dashboard' | 'add' | 'transactions' | 'analysis' | 'manage' | 'settings';

const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'dashboard', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'add', label: 'Add', icon: 'add-circle-outline', activeIcon: 'add-circle' },
  { key: 'transactions', label: 'History', icon: 'list-outline', activeIcon: 'list' },
  { key: 'analysis', label: 'Analysis', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  { key: 'manage', label: 'Manage', icon: 'wallet-outline', activeIcon: 'wallet' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

export function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.inner}>
        {TABS.map((tab) => {
          const selected = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={tab.label}
              onPress={() => onChange(tab.key)}
              style={styles.tab}
            >
              <View style={styles.iconBox}>
                <Ionicons
                  name={selected ? tab.activeIcon : tab.icon}
                  size={tab.key === 'add' ? 28 : 22}
                  color={selected || tab.key === 'add' ? colors.primary : colors.textMuted}
                />
              </View>
              <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  inner: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconBox: { height: 28, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, color: colors.textMuted },
  labelSelected: { color: colors.primary, fontWeight: '700' },
});
