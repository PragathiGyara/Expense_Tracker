import { Ionicons } from '@expo/vector-icons';
import { ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChipSelector } from '../components/ChipSelector';
import { DateStepper, startOfDay, toISODate } from '../components/DateStepper';
import { colors } from '../theme';
import { Expense, Settings } from '../types';

type Props = {
  settings: Settings;
  onOpenSettings: () => void;
};

/** Keeps a selection only while it still exists in the (editable) option list. */
const keepIfPresent = (value: string | null, options: string[]) =>
  value !== null && options.includes(value) ? value : null;

export function AddExpenseScreen({ settings, onOpenSettings }: Props) {
  const { categories, paymentModes, paymentApps, accounts } = settings;

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => startOfDay(new Date()));
  const [itemPurpose, setItemPurpose] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const [payee, setPayee] = useState('');
  const [mode, setMode] = useState<string | null>(paymentModes[0]?.name ?? null);
  const [paymentApp, setPaymentApp] = useState<string | null>(paymentApps[0] ?? null);
  const [account, setAccount] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const modeNames = paymentModes.map((m) => m.name);
  const selectedCategory = categories.find((c) => c.name === category);
  const subcategoryOptions = selectedCategory?.subcategories ?? [];
  const selectedMode = paymentModes.find((m) => m.name === mode);
  const showPaymentApp = selectedMode?.usesApp ?? false;

  // When items are renamed or deleted in Settings, drop selections that no longer exist.
  useEffect(() => {
    setCategory((c) => keepIfPresent(c, categories.map((x) => x.name)));
    setMode((m) => keepIfPresent(m, modeNames) ?? modeNames[0] ?? null);
    setPaymentApp((a) => keepIfPresent(a, paymentApps) ?? paymentApps[0] ?? null);
    setAccount((a) => keepIfPresent(a, accounts));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  useEffect(() => {
    setSubcategory((s) => keepIfPresent(s, subcategoryOptions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, settings]);

  const handleCategoryChange = (value: string | null) => {
    setCategory(value);
    setSubcategory(null);
  };

  const handleSave = () => {
    setSavedMessage(null);
    const trimmedAmount = amount.trim();
    const numericAmount = Number(trimmedAmount);

    if (!trimmedAmount || !itemPurpose.trim()) {
      setError('Enter an amount and item/purpose.');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmount) || numericAmount <= 0) {
      setError('Enter a valid amount, e.g. 250 or 99.50.');
      return;
    }

    const expense: Expense = {
      amount: numericAmount,
      date: toISODate(date),
      itemPurpose: itemPurpose.trim(),
      category,
      subcategory,
      payee: payee.trim(),
      mode,
      app: showPaymentApp ? paymentApp : null,
      account,
    };

    // TODO: persist expenses. For now they are only logged.
    console.log(expense);

    setError(null);
    setSavedMessage(`Saved: ${expense.itemPurpose} — ₹${trimmedAmount}`);
    // Clear per-expense fields; keep date/mode/app/account since they often repeat.
    setAmount('');
    setItemPurpose('');
    setCategory(null);
    setSubcategory(null);
    setPayee('');
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.title}>Add Expense</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={onOpenSettings}
          hitSlop={8}
          style={styles.settingsButton}
        >
          <Ionicons name="settings-outline" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Field label="Amount *">
          <View style={styles.amountRow}>
            <Text style={styles.currency}>₹</Text>
            <TextInput
              value={amount}
              onChangeText={(text) => {
                setAmount(text);
                setError(null);
              }}
              placeholder="0.00"
              keyboardType="decimal-pad"
              style={styles.amountInput}
              placeholderTextColor={colors.placeholder}
            />
          </View>
        </Field>

        <Field label="Date">
          <DateStepper value={date} onChange={setDate} />
        </Field>

        <Field label="Category">
          <ChipSelector
            options={categories.map((c) => c.name)}
            selected={category}
            onSelect={handleCategoryChange}
            allowDeselect
            emptyText="No categories yet — add some in Settings."
          />
        </Field>

        {selectedCategory && (
          <Field label="Subcategory">
            <ChipSelector
              options={subcategoryOptions}
              selected={subcategory}
              onSelect={setSubcategory}
              allowDeselect
              emptyText={`No subcategories for ${selectedCategory.name} — add some in Settings.`}
            />
          </Field>
        )}

        <Field label="Item / Purpose *">
          <TextInput
            value={itemPurpose}
            onChangeText={(text) => {
              setItemPurpose(text);
              setError(null);
            }}
            placeholder="What did you spend on?"
            style={styles.input}
            placeholderTextColor={colors.placeholder}
          />
        </Field>

        <Field label="Payee">
          <TextInput
            value={payee}
            onChangeText={setPayee}
            placeholder="Person or merchant"
            style={styles.input}
            placeholderTextColor={colors.placeholder}
          />
        </Field>

        <Field label="Payment Mode">
          <ChipSelector
            options={modeNames}
            selected={mode}
            onSelect={setMode}
            emptyText="No payment modes yet — add some in Settings."
          />
        </Field>

        {showPaymentApp && (
          <Field label="Payment App">
            <ChipSelector
              options={paymentApps}
              selected={paymentApp}
              onSelect={setPaymentApp}
              emptyText="No payment apps yet — add some in Settings."
            />
          </Field>
        )}

        <Field label="Account">
          <ChipSelector
            options={accounts}
            selected={account}
            onSelect={setAccount}
            allowDeselect
            emptyText="No accounts yet — add some in Settings."
          />
        </Field>

        {error && (
          <View style={[styles.banner, styles.errorBanner]}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {savedMessage && (
          <View style={[styles.banner, styles.successBanner]}>
            <Text style={styles.successText}>{savedMessage}</Text>
          </View>
        )}

        <Pressable style={styles.saveButton} onPress={handleSave} accessibilityRole="button">
          <Text style={styles.saveButtonText}>Save Expense</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 30,
    fontWeight: '700',
    color: colors.text,
  },
  settingsButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  field: {
    marginBottom: 18,
  },
  label: {
    marginBottom: 8,
    fontSize: 14,
    fontWeight: '600',
    color: colors.label,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
  },
  amountRow: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  currency: {
    paddingLeft: 16,
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  amountInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 10,
    fontSize: 22,
    fontWeight: '600',
    color: colors.text,
  },
  banner: {
    marginBottom: 12,
    padding: 12,
    borderRadius: 10,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    color: colors.danger,
    fontWeight: '600',
  },
  successBanner: {
    backgroundColor: colors.successSoft,
  },
  successText: {
    color: colors.success,
    fontWeight: '600',
  },
  saveButton: {
    height: 54,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#ffffff',
  },
});
