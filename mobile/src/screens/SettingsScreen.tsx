import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { AccountsCard } from '../components/AccountsCard';
import { ChipSelector } from '../components/ChipSelector';
import { EditableList } from '../components/EditableList';
import { MenuSection, SectionMenu } from '../components/SectionMenu';
import { Card, Input, Screen, ui } from '../components/ui';
import { useData } from '../data/DataContext';
import { colors } from '../theme';
import { CategoryKind, Settings } from '../types';

const replaceAt = <T,>(list: T[], index: number, value: T) =>
  list.map((item, i) => (i === index ? value : item));
const removeAt = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

const CURRENCIES = ['₹', '$', '€', '£', '¥'];
const KIND_LABELS = { Expense: 'expense', Income: 'income' } as const;

type SectionKey = 'categories' | 'accounts' | 'items' | 'payees' | 'people' | 'incomeSources' | 'paymentModes' | 'paymentApps' | 'preferences';

const SECTIONS: MenuSection<SectionKey>[] = [
  { key: 'categories', title: 'Categories', icon: 'pricetags-outline' },
  { key: 'accounts', title: 'Accounts', icon: 'wallet-outline' },
  { key: 'items', title: 'Items', icon: 'list-outline' },
  { key: 'payees', title: 'Payees', icon: 'storefront-outline' },
  { key: 'people', title: 'People', icon: 'people-outline' },
  { key: 'incomeSources', title: 'Income Sources', icon: 'cash-outline' },
  { key: 'paymentModes', title: 'Payment Modes', icon: 'card-outline' },
  { key: 'paymentApps', title: 'Payment Apps', icon: 'phone-portrait-outline' },
  { key: 'preferences', title: 'Preferences', icon: 'options-outline' },
];

const HIGHLIGHT_MS = 2000;

export function SettingsScreen() {
  const { data, actions } = useData();
  const { settings } = data;
  const { categories, items, payees, people, incomeSources, paymentModes, paymentApps, preferences } = settings;

  const [kindLabel, setKindLabel] = useState<keyof typeof KIND_LABELS>('Expense');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const kind: CategoryKind = KIND_LABELS[kindLabel];

  // Side menu: jump to a section and highlight it briefly.
  const scrollRef = useRef<ScrollView>(null);
  const sectionY = useRef<Partial<Record<SectionKey, number>>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<SectionKey | null>(null);

  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const goToSection = (key: SectionKey) => {
    setMenuOpen(false);
    setHighlighted(null);
    // Re-set on the next tick so picking the same section again restarts the highlight.
    setTimeout(() => setHighlighted(key), 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, (sectionY.current[key] ?? 0) - 8), animated: true });
  };

  /** Props that let a section card be found by the menu and highlighted. */
  const anchor = (key: SectionKey) => ({
    highlighted: highlighted === key,
    onLayoutY: (y: number) => {
      sectionY.current[key] = y;
    },
  });

  const update = (patch: Partial<Settings>) => actions.update('settings', { ...settings, ...patch });

  // Categories of both kinds share one list; the editor works on the visible kind only.
  const visible = categories
    .map((category, globalIndex) => ({ category, globalIndex }))
    .filter(({ category }) => category.kind === kind);

  const categoryNameTaken = (name: string) => {
    const other = categories.find(
      (c) => c.kind !== kind && c.name.toLowerCase() === name.trim().toLowerCase(),
    );
    return other ? `"${other.name}" is already an ${other.kind} category.` : null;
  };

  const count = (n: number, word: string, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`;

  return (
    <Screen
      title="Settings"
      scrollRef={scrollRef}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open sections menu"
          onPress={() => setMenuOpen(true)}
          hitSlop={8}
          style={styles.menuButton}
        >
          <Ionicons name="menu" size={24} color={colors.text} />
        </Pressable>
      }
    >
      <Card
        collapsible
        {...anchor('categories')}
        title="Categories"
        summary={`${categories.filter((c) => c.kind === 'expense').length} expense · ${categories.filter((c) => c.kind === 'income').length} income`}
        description="Tap a category to manage its subcategories."
      >
        <View style={styles.kindRow}>
          <ChipSelector
            options={Object.keys(KIND_LABELS)}
            selected={kindLabel}
            onSelect={(v) => {
              if (!v) return;
              setKindLabel(v as keyof typeof KIND_LABELS);
              setExpandedCategory(null);
            }}
          />
        </View>
        <EditableList
          items={visible.map((v) => v.category.name)}
          addPlaceholder={`New ${kind} category`}
          validate={categoryNameTaken}
          onAdd={(name) => {
            update({ categories: [...categories, { name, kind, subcategories: [] }] });
            setExpandedCategory(name);
          }}
          onRename={(index, name) => {
            const oldName = visible[index].category.name;
            if (expandedCategory === oldName) setExpandedCategory(name);
            actions.renameCategory(oldName, name);
          }}
          onRemove={(index) => update({ categories: removeAt(categories, visible[index].globalIndex) })}
          onPressItem={(index) => {
            const name = visible[index].category.name;
            setExpandedCategory((current) => (current === name ? null : name));
          }}
          itemHint={(index) => {
            const { category } = visible[index];
            const arrow = expandedCategory === category.name ? '▴' : '▾';
            return `${category.subcategories.length} sub ${arrow}`;
          }}
          renderItemBelow={(index) => {
            const { category, globalIndex } = visible[index];
            if (expandedCategory !== category.name) return null;
            const setSubs = (subcategories: string[]) =>
              update({ categories: replaceAt(categories, globalIndex, { ...category, subcategories }) });
            return (
              <View style={styles.nested}>
                <Text style={styles.nestedTitle}>Subcategories of {category.name}</Text>
                <EditableList
                  items={category.subcategories}
                  addPlaceholder="New subcategory"
                  onAdd={(name) => setSubs([...category.subcategories, name])}
                  onRename={(i, name) => actions.renameSubcategory(category.name, category.subcategories[i], name)}
                  onRemove={(i) => setSubs(removeAt(category.subcategories, i))}
                />
              </View>
            );
          }}
        />
      </Card>

      <AccountsCard {...anchor('accounts')} />

      <Card collapsible {...anchor('items')} title="Items" summary={count(items.length, 'item')} description="Frequent items, offered as quick picks under Item / Purpose.">
        <EditableList
          items={items}
          addPlaceholder="New item (e.g. Bread)"
          onAdd={(name) => update({ items: [...items, name] })}
          onRename={(index, name) => update({ items: replaceAt(items, index, name) })}
          onRemove={(index) => update({ items: removeAt(items, index) })}
        />
      </Card>

      <Card collapsible {...anchor('payees')} title="Payees" summary={count(payees.length, 'payee')} description="People and merchants, offered as quick picks under Payee on expenses.">
        <EditableList
          items={payees}
          addPlaceholder="New payee (e.g. Big Bazaar)"
          onAdd={(name) => update({ payees: [...payees, name] })}
          onRename={(index, name) => update({ payees: replaceAt(payees, index, name) })}
          onRemove={(index) => update({ payees: removeAt(payees, index) })}
        />
      </Card>

      <Card
        collapsible
        {...anchor('people')}
        title="People"
        summary={count(people.length, 'person', 'people')}
        description="Family and friends you send money to or receive money from, offered as quick picks on the People tab."
      >
        <EditableList
          items={people}
          addPlaceholder="New person (e.g. Mom)"
          onAdd={(name) => update({ people: [...people, name] })}
          onRename={(index, name) => update({ people: replaceAt(people, index, name) })}
          onRemove={(index) => update({ people: removeAt(people, index) })}
        />
      </Card>

      <Card collapsible {...anchor('incomeSources')} title="Income Sources" summary={count(incomeSources.length, 'source')} description="Offered as quick picks under Received from. You can also add one from the Add form.">
        <EditableList
          items={incomeSources}
          addPlaceholder="New source (e.g. Employer)"
          onAdd={(name) => update({ incomeSources: [...incomeSources, name] })}
          onRename={(index, name) => actions.renameIncomeSource(incomeSources[index], name)}
          onRemove={(index) => update({ incomeSources: removeAt(incomeSources, index) })}
        />
      </Card>

      <Card
        collapsible
        {...anchor('paymentModes')}
        title="Payment Modes"
        summary={count(paymentModes.length, 'mode')}
        description="Turn on “Uses app” for modes that should ask which payment app was used."
      >
        <EditableList
          items={paymentModes.map((m) => m.name)}
          addPlaceholder="New payment mode (e.g. Card)"
          onAdd={(name) => update({ paymentModes: [...paymentModes, { name, usesApp: false }] })}
          onRename={(index, name) => actions.renamePaymentMode(paymentModes[index].name, name)}
          onRemove={(index) => update({ paymentModes: removeAt(paymentModes, index) })}
          renderItemExtra={(index) => (
            <View style={styles.switchWrap}>
              <Text style={styles.switchLabel}>Uses app</Text>
              <Switch
                value={paymentModes[index].usesApp}
                onValueChange={(usesApp) =>
                  update({ paymentModes: replaceAt(paymentModes, index, { ...paymentModes[index], usesApp }) })
                }
                trackColor={{ true: colors.primary, false: colors.border }}
                thumbColor="#ffffff"
                accessibilityLabel={`${paymentModes[index].name} uses a payment app`}
              />
            </View>
          )}
        />
      </Card>

      <Card collapsible {...anchor('paymentApps')} title="Payment Apps" summary={count(paymentApps.length, 'app')}>
        <EditableList
          items={paymentApps}
          addPlaceholder="New payment app (e.g. Paytm)"
          onAdd={(name) => update({ paymentApps: [...paymentApps, name] })}
          onRename={(index, name) => actions.renamePaymentApp(paymentApps[index], name)}
          onRemove={(index) => update({ paymentApps: removeAt(paymentApps, index) })}
        />
      </Card>

      <Card
        collapsible
        {...anchor('preferences')}
        title="Preferences"
        summary={`${preferences.currencySymbol} · ${preferences.salaryAtMonthEnd ? 'Month starts at salary' : 'Calendar months'}`}
      >
        <Text style={styles.prefLabel}>Currency symbol</Text>
        <ChipSelector
          options={CURRENCIES}
          selected={CURRENCIES.includes(preferences.currencySymbol) ? preferences.currencySymbol : null}
          onSelect={(v) => v && update({ preferences: { ...preferences, currencySymbol: v } })}
        />
        <View style={[ui.row, { gap: 8, marginTop: 10 }]}>
          <Text style={ui.muted}>Or type your own:</Text>
          <Input
            value={preferences.currencySymbol}
            onChangeText={(text) =>
              update({ preferences: { ...preferences, currencySymbol: text.slice(0, 4) } })
            }
            style={styles.currencyInput}
            maxLength={4}
          />
        </View>

        <View style={[ui.spaceBetween, styles.prefRow]}>
          <View style={styles.prefText}>
            <Text style={styles.prefLabel}>Salary credited at month end</Text>
            <Text style={ui.muted}>
              {preferences.salaryAtMonthEnd
                ? 'Each month runs from the last day of the previous month (e.g. Dec = 30 Nov – 30 Dec), so your salary counts toward the month it pays for.'
                : 'Each month runs from the 1st to the last day.'}
            </Text>
          </View>
          <Switch
            value={preferences.salaryAtMonthEnd}
            onValueChange={(salaryAtMonthEnd) => update({ preferences: { ...preferences, salaryAtMonthEnd } })}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor="#ffffff"
            accessibilityLabel="Salary credited at month end"
          />
        </View>
      </Card>

      <Text style={styles.footnote}>Budgets, goals and recurring transactions are in the Manage tab.</Text>

      <SectionMenu
        visible={menuOpen}
        title="Settings"
        sections={SECTIONS}
        onSelect={goToSection}
        onClose={() => setMenuOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  kindRow: { marginBottom: 6 },
  nested: {
    marginTop: 6,
    marginBottom: 8,
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: colors.primarySoft,
  },
  nestedTitle: { marginBottom: 2, fontSize: 13, fontWeight: '600', color: colors.label },
  switchWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 4 },
  switchLabel: { fontSize: 12, color: colors.textMuted },
  prefRow: { marginTop: 18, gap: 12, alignItems: 'flex-start' },
  prefText: { flex: 1 },
  prefLabel: { marginBottom: 8, fontSize: 14, fontWeight: '600', color: colors.label },
  currencyInput: { width: 70, height: 40, textAlign: 'center' },
  menuButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  footnote: { textAlign: 'center', fontSize: 13, color: colors.textMuted },
});
