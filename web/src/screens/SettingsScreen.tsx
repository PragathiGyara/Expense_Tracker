import { Banknote, CreditCard, List, Menu, Smartphone, SlidersHorizontal, Tags, UserRound, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AccountsCard } from '../components/AccountsCard';
import { ChipSelector } from '../components/ChipSelector';
import { EditableList } from '../components/EditableList';
import { MenuSection, SectionMenu } from '../components/SectionMenu';
import { Card, Input, Screen, SecondaryButton, Switch } from '../components/ui';
import { useData } from '../data/DataContext';
import { CategoryKind, Settings } from '../types';

const replaceAt = <T,>(list: T[], index: number, value: T) => list.map((item, i) => (i === index ? value : item));
const removeAt = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

const CURRENCIES = ['₹', '$', '€', '£', '¥'];
const KIND_LABELS = { Expense: 'expense', Income: 'income' } as const;

type SectionKey = 'account' | 'categories' | 'accounts' | 'items' | 'incomeSources' | 'paymentModes' | 'paymentApps' | 'preferences';

const SECTIONS: MenuSection<SectionKey>[] = [
  { key: 'account', title: 'Your account', icon: UserRound },
  { key: 'categories', title: 'Categories', icon: Tags },
  { key: 'accounts', title: 'Accounts', icon: Wallet },
  { key: 'items', title: 'Items', icon: List },
  { key: 'incomeSources', title: 'Income Sources', icon: Banknote },
  { key: 'paymentModes', title: 'Payment Modes', icon: CreditCard },
  { key: 'paymentApps', title: 'Payment Apps', icon: Smartphone },
  { key: 'preferences', title: 'Preferences', icon: SlidersHorizontal },
];

const HIGHLIGHT_MS = 2000;

export function SettingsScreen({ userId, onLogout }: { userId: string; onLogout: () => void }) {
  const { data, actions } = useData();
  const { settings } = data;
  const { categories, items, incomeSources, paymentModes, paymentApps, preferences } = settings;

  const [kindLabel, setKindLabel] = useState<keyof typeof KIND_LABELS>('Expense');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const kind: CategoryKind = KIND_LABELS[kindLabel];

  // Side menu: jump to a section and highlight it briefly.
  const sectionEls = useRef<Partial<Record<SectionKey, HTMLDivElement | null>>>({});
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
    // Re-set on the next tick so picking the same section again restarts the highlight,
    // and scroll after the card has expanded.
    setTimeout(() => {
      setHighlighted(key);
      requestAnimationFrame(() => sectionEls.current[key]?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }, 0);
  };

  /** Props that let a section card be found by the menu and highlighted. */
  const anchor = (key: SectionKey) => ({
    highlighted: highlighted === key,
    anchorRef: (el: HTMLDivElement | null) => {
      sectionEls.current[key] = el;
    },
  });

  const update = (patch: Partial<Settings>) => actions.update('settings', { ...settings, ...patch });

  // Categories of both kinds share one list; the editor works on the visible kind only.
  const visible = categories
    .map((category, globalIndex) => ({ category, globalIndex }))
    .filter(({ category }) => category.kind === kind);

  const categoryNameTaken = (name: string) => {
    const other = categories.find((c) => c.kind !== kind && c.name.toLowerCase() === name.trim().toLowerCase());
    return other ? `"${other.name}" is already an ${other.kind} category.` : null;
  };

  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

  return (
    <Screen
      title="Settings"
      right={
        <button
          type="button"
          className="icon-btn"
          aria-label="Open sections menu"
          title="Jump to a section"
          onClick={() => setMenuOpen(true)}
          style={{ width: 40, height: 40, marginRight: -8 }}
        >
          <Menu size={24} />
        </button>
      }
    >
      <Card {...anchor('account')} title="Your account">
        <div className="space-between gap-12">
          <span className="body">
            Signed in as <strong>{userId}</strong>
          </span>
          <SecondaryButton label="Log out" onPress={onLogout} />
        </div>
      </Card>

      <Card
        collapsible
        {...anchor('categories')}
        title="Categories"
        summary={`${categories.filter((c) => c.kind === 'expense').length} expense · ${categories.filter((c) => c.kind === 'income').length} income`}
        description="Click a category to manage its subcategories."
      >
        <div style={{ marginBottom: 6 }}>
          <ChipSelector
            label="Category kind"
            options={Object.keys(KIND_LABELS)}
            selected={kindLabel}
            onSelect={(v) => {
              if (!v) return;
              setKindLabel(v as keyof typeof KIND_LABELS);
              setExpandedCategory(null);
            }}
          />
        </div>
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
              <div className="nested">
                <p className="nested-title">Subcategories of {category.name}</p>
                <EditableList
                  items={category.subcategories}
                  addPlaceholder="New subcategory"
                  onAdd={(name) => setSubs([...category.subcategories, name])}
                  onRename={(i, name) => actions.renameSubcategory(category.name, category.subcategories[i], name)}
                  onRemove={(i) => setSubs(removeAt(category.subcategories, i))}
                />
              </div>
            );
          }}
        />
      </Card>

      <AccountsCard {...anchor('accounts')} />

      <Card
        collapsible
        {...anchor('items')}
        title="Items"
        summary={count(items.length, 'item')}
        description="Frequent items, offered as quick picks under Item / Purpose."
      >
        <EditableList
          items={items}
          addPlaceholder="New item (e.g. Bread)"
          onAdd={(name) => update({ items: [...items, name] })}
          onRename={(index, name) => update({ items: replaceAt(items, index, name) })}
          onRemove={(index) => update({ items: removeAt(items, index) })}
        />
      </Card>

      <Card
        collapsible
        {...anchor('incomeSources')}
        title="Income Sources"
        summary={count(incomeSources.length, 'source')}
        description="Offered as quick picks under Received from. You can also add one from the Add form."
      >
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
            <span className="switch-wrap">
              Uses app
              <Switch
                checked={paymentModes[index].usesApp}
                onChange={(usesApp) =>
                  update({ paymentModes: replaceAt(paymentModes, index, { ...paymentModes[index], usesApp }) })
                }
                label={`${paymentModes[index].name} uses a payment app`}
              />
            </span>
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
        <span className="pref-label">Currency symbol</span>
        <ChipSelector
          label="Currency symbol"
          options={CURRENCIES}
          selected={CURRENCIES.includes(preferences.currencySymbol) ? preferences.currencySymbol : null}
          onSelect={(v) => v && update({ preferences: { ...preferences, currencySymbol: v } })}
        />
        <div className="row gap-8 mt-10">
          <label className="muted" htmlFor="currency-custom">
            Or type your own:
          </label>
          <Input
            id="currency-custom"
            small
            className="currency-input"
            value={preferences.currencySymbol}
            onChangeText={(text) => update({ preferences: { ...preferences, currencySymbol: text.slice(0, 4) } })}
            maxLength={4}
          />
        </div>

        <div className="pref-row">
          <div className="flex-1">
            <span className="pref-label">Salary credited at month end</span>
            <span className="muted">
              {preferences.salaryAtMonthEnd
                ? 'Each month runs from the last day of the previous month (e.g. Dec = 30 Nov – 30 Dec), so your salary counts toward the month it pays for.'
                : 'Each month runs from the 1st to the last day.'}
            </span>
          </div>
          <Switch
            checked={preferences.salaryAtMonthEnd}
            onChange={(salaryAtMonthEnd) => update({ preferences: { ...preferences, salaryAtMonthEnd } })}
            label="Salary credited at month end"
          />
        </div>
      </Card>

      <p className="footnote">Budgets, goals and recurring transactions are in the Manage tab.</p>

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
