/** Indian digit grouping (1,23,45,678.50) without relying on Intl support. */
export function formatMoney(amount: number, symbol: string, options?: { signed?: boolean }) {
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const [whole, fraction] = abs.toFixed(2).split('.');
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}` : lastThree;
  const decimals = fraction === '00' ? '' : `.${fraction}`;
  const sign = negative ? '−' : options?.signed && amount > 0 ? '+' : '';
  return `${sign}${symbol}${grouped}${decimals}`;
}

/** Accepts "250", "99.5", "99.50"; returns null for anything else or zero. */
export function parseAmount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value > 0 ? value : null;
}

/** Like parseAmount, but allows 0 and negative values (e.g. an overdrawn opening balance). */
export function parseBalance(text: string): number | null {
  const trimmed = text.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Number(trimmed);
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
