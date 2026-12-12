/**
 * The parts of the app that are not on the backend yet: quick-pick items, payees and people, preferences, budgets,
 * goals and recurring transactions. They are kept in this browser, separately for each user.
 */

import { Budget, Goal, Preferences, Recurring } from './types';

export type LocalData = {
  items: string[];
  payees: string[];
  people: string[];
  preferences: Preferences;
  budgets: Budget[];
  goals: Goal[];
  recurring: Recurring[];
};

export const DEFAULT_LOCAL: LocalData = {
  items: ['Tea', 'Coffee', 'Petrol', 'Vegetables', 'Milk'],
  payees: [],
  people: [],
  preferences: { currencySymbol: '₹', salaryAtMonthEnd: false },
  budgets: [],
  goals: [],
  recurring: [],
};

const key = (userId: number, slice: keyof LocalData) => `expense-tracker:user-${userId}:${slice}:v1`;

function read(userId: number, slice: keyof LocalData): unknown {
  try {
    const raw = window.localStorage.getItem(key(userId, slice));
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Fills in anything missing or malformed so bad saved data can't crash the app. */
export function loadLocal(userId: number): LocalData {
  const items = read(userId, 'items');
  const payees = read(userId, 'payees');
  const people = read(userId, 'people');
  const prefs = read(userId, 'preferences') as Partial<Preferences> | undefined;
  const array = <T,>(slice: keyof LocalData) => {
    const v = read(userId, slice);
    return Array.isArray(v) ? (v as T[]) : [];
  };
  return {
    items: isStringArray(items) ? items : DEFAULT_LOCAL.items,
    payees: isStringArray(payees) ? payees : DEFAULT_LOCAL.payees,
    people: isStringArray(people) ? people : DEFAULT_LOCAL.people,
    preferences: {
      currencySymbol:
        typeof prefs?.currencySymbol === 'string' ? prefs.currencySymbol : DEFAULT_LOCAL.preferences.currencySymbol,
      salaryAtMonthEnd: prefs?.salaryAtMonthEnd === true,
    },
    budgets: array<Budget>('budgets'),
    goals: array<Goal>('goals'),
    recurring: array<Recurring>('recurring'),
  };
}

export function saveLocal<K extends keyof LocalData>(userId: number, slice: K, value: LocalData[K]) {
  window.localStorage.setItem(key(userId, slice), JSON.stringify(value));
}
