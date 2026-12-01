import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EditableList } from '../components/EditableList';
import { colors } from '../theme';
import { Settings } from '../types';

type Props = {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onBack: () => void;
};

const replaceAt = <T,>(list: T[], index: number, value: T) =>
  list.map((item, i) => (i === index ? value : item));
const removeAt = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

export function SettingsScreen({ settings, onChange, onBack }: Props) {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const { categories, paymentModes, paymentApps, accounts } = settings;

  const update = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Add Expense"
          onPress={onBack}
          hitSlop={8}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Section
          title="Categories"
          description="Tap a category to manage its subcategories."
        >
          <EditableList
            items={categories.map((c) => c.name)}
            addPlaceholder="New category"
            onAdd={(name) => {
              update({ categories: [...categories, { name, subcategories: [] }] });
              setExpandedCategory(name);
            }}
            onRename={(index, name) => {
              if (expandedCategory === categories[index].name) setExpandedCategory(name);
              update({ categories: replaceAt(categories, index, { ...categories[index], name }) });
            }}
            onRemove={(index) => update({ categories: removeAt(categories, index) })}
            onPressItem={(index) => {
              const name = categories[index].name;
              setExpandedCategory((current) => (current === name ? null : name));
            }}
            itemHint={(index) => {
              const count = categories[index].subcategories.length;
              const arrow = expandedCategory === categories[index].name ? '▴' : '▾';
              return `${count} sub ${arrow}`;
            }}
            renderItemBelow={(index) => {
              const category = categories[index];
              if (expandedCategory !== category.name) return null;
              const setSubs = (subcategories: string[]) =>
                update({ categories: replaceAt(categories, index, { ...category, subcategories }) });
              return (
                <View style={styles.nested}>
                  <Text style={styles.nestedTitle}>Subcategories of {category.name}</Text>
                  <EditableList
                    items={category.subcategories}
                    addPlaceholder="New subcategory"
                    onAdd={(name) => setSubs([...category.subcategories, name])}
                    onRename={(i, name) => setSubs(replaceAt(category.subcategories, i, name))}
                    onRemove={(i) => setSubs(removeAt(category.subcategories, i))}
                  />
                </View>
              );
            }}
          />
        </Section>

        <Section
          title="Payment Modes"
          description="Turn on “Uses app” for modes that should ask which payment app was used."
        >
          <EditableList
            items={paymentModes.map((m) => m.name)}
            addPlaceholder="New payment mode (e.g. Card)"
            onAdd={(name) => update({ paymentModes: [...paymentModes, { name, usesApp: false }] })}
            onRename={(index, name) =>
              update({ paymentModes: replaceAt(paymentModes, index, { ...paymentModes[index], name }) })
            }
            onRemove={(index) => update({ paymentModes: removeAt(paymentModes, index) })}
            renderItemExtra={(index) => (
              <View style={styles.switchWrap}>
                <Text style={styles.switchLabel}>Uses app</Text>
                <Switch
                  value={paymentModes[index].usesApp}
                  onValueChange={(usesApp) =>
                    update({
                      paymentModes: replaceAt(paymentModes, index, { ...paymentModes[index], usesApp }),
                    })
                  }
                  trackColor={{ true: colors.primary, false: colors.border }}
                  thumbColor="#ffffff"
                  accessibilityLabel={`${paymentModes[index].name} uses a payment app`}
                />
              </View>
            )}
          />
        </Section>

        <Section title="Payment Apps">
          <EditableList
            items={paymentApps}
            addPlaceholder="New payment app (e.g. Paytm)"
            onAdd={(name) => update({ paymentApps: [...paymentApps, name] })}
            onRename={(index, name) => update({ paymentApps: replaceAt(paymentApps, index, name) })}
            onRemove={(index) => update({ paymentApps: removeAt(paymentApps, index) })}
          />
        </Section>

        <Section title="Accounts">
          <EditableList
            items={accounts}
            addPlaceholder="New account (e.g. ICICI)"
            onAdd={(name) => update({ accounts: [...accounts, name] })}
            onRename={(index, name) => update({ accounts: replaceAt(accounts, index, name) })}
            onRemove={(index) => update({ accounts: removeAt(accounts, index) })}
          />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {description && <Text style={styles.sectionDescription}>{description}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.text,
  },
  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 16,
  },
  section: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  sectionDescription: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textMuted,
  },
  nested: {
    marginTop: 6,
    marginBottom: 8,
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.primarySoft,
  },
  nestedTitle: {
    marginBottom: 2,
    fontSize: 13,
    fontWeight: '600',
    color: colors.label,
  },
  switchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 4,
  },
  switchLabel: {
    fontSize: 12,
    color: colors.textMuted,
  },
});
