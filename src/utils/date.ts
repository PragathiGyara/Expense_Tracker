const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Local midnight of the given day (avoids time-of-day and timezone surprises). */
export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const today = () => startOfDay(new Date());

export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Adds months, clamping the day so 31 Jan + 1 month = 28/29 Feb. */
export const addMonths = (date: Date, months: number) => {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
};

export const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();

/** YYYY-MM-DD in local time. */
export const toISODate = (date: Date) => {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
};

export const fromISODate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** YYYY-MM, used to group by month. */
export const monthKey = (date: Date) => toISODate(date).slice(0, 7);

export const formatDate = (date: Date) =>
  `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

export const formatMonth = (date: Date) => `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

/** "Today", "Yesterday" or a full date. */
export const formatRelativeDate = (iso: string) => {
  const date = fromISODate(iso);
  const now = today();
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, addDays(now, -1))) return 'Yesterday';
  return formatDate(date);
};
