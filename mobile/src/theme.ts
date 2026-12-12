export const colors = {
  background: '#f6f7fb',
  surface: '#ffffff',
  border: '#d1d5db',
  borderSoft: '#e5e7eb',
  track: '#eef0f4',
  text: '#111827',
  textMuted: '#4b5563',
  label: '#374151',
  placeholder: '#9ca3af',
  primary: '#2563eb',
  primarySoft: '#eff6ff',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  success: '#15803d',
  successSoft: '#f0fdf4',
};

/** Chart series colours (validated categorical slots 1 and 2). Text never uses these. */
export const chart = {
  series1: '#257de0',
  series2: '#f47230',
};

/** Amount text colours per transaction type. */
export const amountColor = {
  income: '#15803d',
  expense: '#111827',
  transfer: '#4b5563',
  sent: '#6d28d9',
  received: '#6d28d9',
} as const;
