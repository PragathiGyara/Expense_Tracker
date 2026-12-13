import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { formatRelativeDate, fromISODate, MONTHS } from '../utils/date';

export type DaySegment = { name: string; amount: number; color: string };
/** One day of the month. `segments` are its categories, smallest first; `future` days can't have spending yet. */
export type DaySpend = { date: string; day: number; segments: DaySegment[]; total: number; future: boolean };

const HEIGHT = 160; // px of plot
const GAP = 2; // surface gap between stacked segments
const MIN_SEGMENT = 2; // so a tiny amount is still visible

const shortDate = (iso: string) => {
  const d = fromISODate(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/**
 * Spending per day as stacked columns: one column per day, one coloured segment per category, stacked
 * smallest at the bottom to largest at the top. Shows the days it is given (two weeks), with ‹ › to move
 * a week at a time. A legend on top names the colours. Hovering or clicking a day shows its categories
 * and total underneath (clicking keeps it shown).
 */
export function DailySpendChart({
  days,
  legend,
  format,
  onEarlier,
  onLater,
}: {
  /** The days to show, oldest first. */
  days: DaySpend[];
  /** Move the days shown; left out when there is nothing further that way. */
  onEarlier?: () => void;
  onLater?: () => void;
  /** Every category that appears, in the same colours and order as the category chart. */
  legend: { name: string; color: string }[];
  format: (amount: number) => string;
}) {
  const withSpend = days.filter((d) => d.total > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  // Shown underneath: the hovered day, else the clicked one, else the latest day with spending.
  const shownDate = hovered ?? picked ?? withSpend[withSpend.length - 1]?.date ?? null;
  const shown = days.find((d) => d.date === shownDate) ?? null;

  const max = Math.max(...days.map((d) => d.total), 0);
  const mostSegments = Math.max(...days.map((d) => d.segments.length), 1);
  const scale = max > 0 ? (HEIGHT - GAP * (mostSegments - 1)) / max : 0;
  const labelEvery = days.length > 16 ? 5 : 1;

  return (
    <div className="daily">
      <div className="daily-nav">
        <button
          type="button"
          className="icon-btn"
          aria-label="A week earlier"
          disabled={!onEarlier}
          onClick={onEarlier}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="strong">
          {days.length ? `${shortDate(days[0].date)} – ${shortDate(days[days.length - 1].date)}` : ''}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label="A week later"
          disabled={!onLater}
          onClick={onLater}
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="legend wrap" aria-label="Colours">
        {legend.map((l) => (
          <span key={l.name} className="row" style={{ gap: 6 }}>
            <span className="swatch" style={{ background: l.color }} />
            <span className="muted">{l.name}</span>
          </span>
        ))}
      </div>

      <div className="daily-plot">
        <span className="daily-max muted">{format(max)}</span>
        <div className="daily-columns" onMouseLeave={() => setHovered(null)}>
          {days.map((d) => {
            const label =
              d.total > 0
                ? `${formatRelativeDate(d.date)}: ${format(d.total)} — ${[...d.segments]
                    .reverse()
                    .map((s) => `${s.name} ${format(s.amount)}`)
                    .join(', ')}`
                : `${formatRelativeDate(d.date)}: ${d.future ? 'not yet' : 'no spending'}`;
            const showLabel = d.day === 1 || d.day % labelEvery === 0;
            return (
              <button
                key={d.date}
                type="button"
                className="daily-column"
                aria-pressed={picked === d.date}
                aria-label={label}
                disabled={d.future}
                onMouseEnter={() => setHovered(d.date)}
                onFocus={() => setHovered(d.date)}
                onBlur={() => setHovered(null)}
                onClick={() => setPicked((p) => (p === d.date ? null : d.date))}
              >
                <span className="daily-stack" style={{ height: HEIGHT }}>
                  {d.segments.map((s, i) => (
                    <span
                      key={s.name}
                      className={`daily-segment${i === d.segments.length - 1 ? ' top' : ''}`}
                      style={{ height: Math.max(s.amount * scale, MIN_SEGMENT), background: s.color }}
                    />
                  ))}
                </span>
                <span className="daily-label">{showLabel ? d.day : ''}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="selected-box">
        {!shown || shown.total === 0 ? (
          <span className="muted">
            {withSpend.length === 0
              ? 'No expenses on these days.'
              : shown
                ? `${formatRelativeDate(shown.date)}: no spending.`
                : 'Hover over or click a day to see its categories.'}
          </span>
        ) : (
          <>
            <div className="space-between">
              <span className="strong">{formatRelativeDate(shown.date)}</span>
              <span className="strong">{format(shown.total)}</span>
            </div>
            {[...shown.segments].reverse().map((s) => (
              <div key={s.name} className="space-between">
                <span className="row" style={{ gap: 6 }}>
                  <span className="swatch" style={{ background: s.color }} />
                  <span className="muted">{s.name}</span>
                </span>
                <span className="body">{format(s.amount)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
