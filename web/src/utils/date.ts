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

/*
 * Budget months.
 * By default a month runs from its 1st to its last day.
 * When salary is credited at the end of the month, the month starts on the last day of the
 * previous month instead (e.g. "Dec" = 30 Nov – 30 Dec), so the salary counts towards the
 * month it pays for.
 */

const lastDayOfMonth = (year: number, monthIndex: number) => new Date(year, monthIndex + 1, 0).getDate();

/** The budget month (YYYY-MM) a date belongs to. */
export const periodKey = (iso: string, salaryAtMonthEnd: boolean) => {
  if (!salaryAtMonthEnd) return iso.slice(0, 7);
  const date = fromISODate(iso);
  const isLastDay = date.getDate() === lastDayOfMonth(date.getFullYear(), date.getMonth());
  return isLastDay ? monthKey(new Date(date.getFullYear(), date.getMonth() + 1, 1)) : iso.slice(0, 7);
};

/** The 1st of the budget month that today falls in. */
export const currentPeriod = (salaryAtMonthEnd: boolean) =>
  fromISODate(`${periodKey(toISODate(today()), salaryAtMonthEnd)}-01`);

/** First and last day of the budget month containing `month`. */
export const periodRange = (month: Date, salaryAtMonthEnd: boolean) => {
  const y = month.getFullYear();
  const m = month.getMonth();
  if (!salaryAtMonthEnd) return { start: new Date(y, m, 1), end: new Date(y, m + 1, 0) };
  return {
    start: new Date(y, m - 1, lastDayOfMonth(y, m - 1)),
    end: new Date(y, m, lastDayOfMonth(y, m) - 1),
  };
};

/** "30 Nov – 30 Dec" */
export const formatPeriodRange = (month: Date, salaryAtMonthEnd: boolean) => {
  const { start, end } = periodRange(month, salaryAtMonthEnd);
  const fmt = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${fmt(start)} – ${fmt(end)}`;
};
