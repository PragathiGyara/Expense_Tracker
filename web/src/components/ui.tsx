import { AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Trash2 } from 'lucide-react';
import { InputHTMLAttributes, ReactNode, Ref, useEffect, useState } from 'react';
import { addMonths, currentPeriod, formatMonth, formatPeriodRange, monthKey } from '../utils/date';

export function Screen({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header className="screen-header">
        <h1 className="screen-title">{title}</h1>
        {right}
      </header>
      <div className="screen-content">{children}</div>
    </section>
  );
}

export function Card({
  title,
  description,
  right,
  children,
  collapsible = false,
  defaultOpen = true,
  summary,
  highlighted = false,
  anchorRef,
}: {
  title?: string;
  description?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Clicking the header shows or hides the body. Needs a title. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** Short text shown next to the title while collapsed (e.g. "5 items"). */
  summary?: string;
  /** Draws attention to the card (e.g. after jumping to it); also expands it. */
  highlighted?: boolean;
  /** Gives the parent the card's element, e.g. to scroll to it. */
  anchorRef?: Ref<HTMLDivElement>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const expanded = !collapsible || open;
  const className = `card${highlighted ? ' highlighted' : ''}`;

  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);

  if (collapsible && title) {
    return (
      <div className={className} ref={anchorRef}>
        <div className={`card-header${expanded ? '' : ' collapsed'}`}>
          <button
            type="button"
            className="card-toggle"
            aria-expanded={expanded}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="card-header-text">
              <h2 className="card-title">{title}</h2>
              {!expanded && summary && <span className="card-summary">{summary}</span>}
            </span>
            {expanded ? <ChevronUp size={20} color="var(--text-muted)" /> : <ChevronDown size={20} color="var(--text-muted)" />}
          </button>
          {right}
        </div>
        {expanded && (
          <>
            {description && <p className="card-description">{description}</p>}
            {children}
          </>
        )}
      </div>
    );
  }

  return (
    <div className={className} ref={anchorRef}>
      {(title || right) && (
        <div className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {right}
        </div>
      )}
      {description && <p className="card-description">{description}</p>}
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
  highlight = false,
}: {
  label: string;
  children: ReactNode;
  /** Briefly marks the field, e.g. when it was filled in automatically. */
  highlight?: boolean;
}) {
  return (
    <div className={highlight ? 'field highlight' : 'field'} role="group" aria-label={label}>
      <span className="field-label">
        {label}
        {highlight && <span className="auto-badge">Auto-filled</span>}
      </span>
      {children}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  onChangeText?: (text: string) => void;
  /** Called when Enter is pressed. */
  onSubmit?: () => void;
  small?: boolean;
};

export function Input({ onChangeText, onSubmit, small, className, ...props }: InputProps) {
  return (
    <input
      {...props}
      className={`input${small ? ' sm' : ''}${className ? ` ${className}` : ''}`}
      onChange={(e) => onChangeText?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onSubmit) {
          e.preventDefault();
          onSubmit();
        }
        props.onKeyDown?.(e);
      }}
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="btn-primary" onClick={onPress} disabled={disabled}>
      {label}
    </button>
  );
}

export function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button type="button" className="btn-secondary" onClick={onPress}>
      {label}
    </button>
  );
}

export function Banner({ kind, text }: { kind: 'error' | 'success'; text: string }) {
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
      <span className="flex-1">{text}</span>
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <p className="empty">{text}</p>;
}

/** Thin horizontal progress bar. Turns red when the value passes the limit. */
export function ProgressBar({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? value / max : 0;
  const over = ratio > 1;
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.min(ratio, 1) * 100}%`, background: over ? 'var(--danger)' : 'var(--primary)' }} />
    </div>
  );
}

export function MonthStepper({
  month,
  onChange,
  salaryAtMonthEnd = false,
}: {
  month: Date;
  onChange: (d: Date) => void;
  /** Shows the date range, since months don't follow the calendar in this mode. */
  salaryAtMonthEnd?: boolean;
}) {
  const isCurrent = monthKey(month) >= monthKey(currentPeriod(salaryAtMonthEnd));
  return (
    <div className="month-stepper">
      <button type="button" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        <ChevronLeft size={20} />
      </button>
      <div className="month-label">
        <strong>{formatMonth(month)}</strong>
        {salaryAtMonthEnd && <span>{formatPeriodRange(month, true)}</span>}
      </div>
      <button
        type="button"
        aria-label="Next month"
        onClick={() => onChange(addMonths(month, 1))}
        disabled={isCurrent}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    />
  );
}

/** Two clicks to delete: shows "Delete?" after the first click. */
export function DeleteButton({
  confirming,
  onPress,
  label = 'Delete',
}: {
  confirming: boolean;
  onPress: () => void;
  label?: string;
}) {
  if (confirming) {
    return (
      <button type="button" className="confirm-delete" onClick={onPress} autoFocus>
        Delete?
      </button>
    );
  }
  return (
    <button type="button" className="icon-btn danger" aria-label={label} title={label} onClick={onPress}>
      <Trash2 size={18} />
    </button>
  );
}
