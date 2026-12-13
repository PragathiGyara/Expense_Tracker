import { Clock } from 'lucide-react';
import { Transaction } from '../types';
import { daysAgo, formatRelativeDate, formatTimeAgo } from '../utils/date';
import { dataFreshness } from '../utils/finance';

/** "Data added up to Fri, 12 Dec 2026 (2 days ago) · last entry added today at 3:40 pm". */
export function DataFreshness({ transactions }: { transactions: Transaction[] }) {
  const fresh = dataFreshness(transactions);
  if (!fresh) return null;
  const days = daysAgo(fresh.latestDate);
  return (
    <p className="data-freshness">
      <Clock size={15} aria-hidden />
      <span>
        Data added up to <strong>{formatRelativeDate(fresh.latestDate)}</strong>
        {days >= 2 && ` (${days} days ago)`}
        {fresh.lastAddedAt && <span className="muted"> · last entry added {formatTimeAgo(fresh.lastAddedAt)}</span>}
      </span>
    </p>
  );
}
