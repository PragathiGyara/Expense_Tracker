import AsyncStorage from '@react-native-async-storage/async-storage';
import { Settings } from './types';

const STORAGE_KEY = 'expense-tracker:settings:v1';

export const DEFAULT_SETTINGS: Settings = {
  categories: [
    { name: 'Food', subcategories: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] },
    { name: 'Travel', subcategories: ['Fuel', 'Cab', 'Bus / Train'] },
    { name: 'Shopping', subcategories: ['Groceries', 'Clothes'] },
    { name: 'Bills', subcategories: ['Electricity', 'Phone', 'Internet'] },
  ],
  paymentModes: [
    { name: 'Online', usesApp: true },
    { name: 'Cash', usesApp: false },
  ],
  paymentApps: ['Google Pay', 'PhonePe'],
  accounts: ['SBI', 'HDFC', 'Wallet'],
};

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'string');

/** Validates stored data so a corrupted entry falls back to defaults instead of crashing. */
function parseSettings(raw: string): Settings | null {
  try {
    const data = JSON.parse(raw);
    const validCategories =
      Array.isArray(data?.categories) &&
      data.categories.every(
        (c: any) => typeof c?.name === 'string' && isStringArray(c?.subcategories),
      );
    const validModes =
      Array.isArray(data?.paymentModes) &&
      data.paymentModes.every(
        (m: any) => typeof m?.name === 'string' && typeof m?.usesApp === 'boolean',
      );
    if (!validCategories || !validModes) return null;
    if (!isStringArray(data.paymentApps) || !isStringArray(data.accounts)) return null;
    return data as Settings;
  } catch {
    return null;
  }
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return (raw && parseSettings(raw)) || DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
