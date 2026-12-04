import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import { addDays, formatDate, fromISODate, sameDay, startOfDay, toISODate } from '../utils/date';

type Props = {
  value: Date;
  onChange: (date: Date) => void;
};

/** Step a day at a time, or click the date to pick one from a calendar. Future dates are not allowed. */
export function DateStepper({ value, onChange }: Props) {
  const today = startOfDay(new Date());
  const isToday = sameDay(value, today);
  const relative = isToday ? 'Today' : sameDay(value, addDays(today, -1)) ? 'Yesterday' : null;
  const pickerRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const input = pickerRef.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
    }
  };

  return (
    <div className="date-row">
      <div className="date-stepper">
        <button type="button" className="arrow" aria-label="Previous day" onClick={() => onChange(addDays(value, -1))}>
          <ChevronLeft size={22} />
        </button>
        <button type="button" className="date-label" onClick={openPicker} aria-label={`${formatDate(value)}. Choose a date`}>
          <strong>{formatDate(value)}</strong>
          {relative && <span>{relative}</span>}
        </button>
        <input
          ref={pickerRef}
          type="date"
          className="date-native"
          tabIndex={-1}
          aria-hidden="true"
          value={toISODate(value)}
          max={toISODate(today)}
          onChange={(e) => {
            if (!e.target.value) return;
            const picked = fromISODate(e.target.value);
            onChange(picked > today ? today : picked);
          }}
        />
        <button
          type="button"
          className="arrow"
          aria-label="Next day"
          onClick={() => onChange(addDays(value, 1))}
          disabled={isToday}
        >
          <ChevronRight size={22} />
        </button>
      </div>
      {!isToday && (
        <button type="button" className="today-btn" onClick={() => onChange(today)}>
          Today
        </button>
      )}
    </div>
  );
}
