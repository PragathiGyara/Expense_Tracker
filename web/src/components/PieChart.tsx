/** Slice colours, in this fixed order (colour-blind safe for neighbouring slices). */
export const SLICE_COLORS = [
  'var(--series-1)',
  'var(--series-2)',
  'var(--series-3)',
  'var(--series-4)',
  'var(--series-5)',
  'var(--series-6)',
  'var(--series-7)',
];
const OTHER_COLOR = 'var(--series-other)';
export const OTHER = 'Other';

export type Slice = { name: string; amount: number; color: string };

/**
 * Gives each row a colour, largest first. Past the palette's length the rest fold into one "Other" slice,
 * so no colour is ever reused.
 */
export function toSlices(rows: { name: string; amount: number }[]): Slice[] {
  if (rows.length <= SLICE_COLORS.length) {
    return rows.map((r, i) => ({ ...r, color: SLICE_COLORS[i] }));
  }
  const kept = rows.slice(0, SLICE_COLORS.length - 1).map((r, i) => ({ ...r, color: SLICE_COLORS[i] }));
  const rest = rows.slice(SLICE_COLORS.length - 1).reduce((sum, r) => sum + r.amount, 0);
  return [...kept, { name: OTHER, amount: rest, color: OTHER_COLOR }];
}

const SIZE = 180;
const R = SIZE / 2;
const INNER = R * 0.58;

function point(radius: number, angle: number) {
  return `${R + radius * Math.sin(angle)} ${R - radius * Math.cos(angle)}`;
}

/** A donut wedge from angle a to b (radians, clockwise from 12 o'clock). */
function wedge(a: number, b: number) {
  const large = b - a > Math.PI ? 1 : 0;
  return [
    `M ${point(R, a)}`,
    `A ${R} ${R} 0 ${large} 1 ${point(R, b)}`,
    `L ${point(INNER, b)}`,
    `A ${INNER} ${INNER} 0 ${large} 0 ${point(INNER, a)}`,
    'Z',
  ].join(' ');
}

/**
 * A donut chart with a clickable legend beside it. `selected` dims the other slices.
 * Slices named in `disabled` (e.g. "Other") can't be clicked.
 */
export function PieChart({
  slices,
  label,
  centerLabel,
  centerValue,
  selected,
  onSelect,
  format,
  disabled = [],
}: {
  slices: Slice[];
  label: string;
  centerLabel: string;
  centerValue: string;
  selected?: string | null;
  onSelect?: (name: string) => void;
  format: (amount: number) => string;
  disabled?: string[];
}) {
  const total = slices.reduce((sum, s) => sum + s.amount, 0);
  const pct = (amount: number) => (total > 0 ? Math.round((amount / total) * 100) : 0);
  const canSelect = (name: string) => !!onSelect && !disabled.includes(name);

  let angle = 0;
  const arcs = slices.map((s) => {
    const start = angle;
    angle += total > 0 ? (s.amount / total) * Math.PI * 2 : 0;
    return { ...s, start, end: angle };
  });

  return (
    <div className="pie">
      <svg className="pie-svg" viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
        {arcs.map((s) => {
          const dimmed = !!selected && selected !== s.name;
          const title = `${s.name}: ${format(s.amount)} (${pct(s.amount)}%)`;
          const common = {
            fill: s.color,
            className: `pie-slice${canSelect(s.name) ? ' clickable' : ''}`,
            style: { opacity: dimmed ? 0.3 : 1 },
            onClick: canSelect(s.name) ? () => onSelect!(s.name) : undefined,
          };
          // A single full slice can't be drawn as one arc: draw a ring instead.
          return s.end - s.start >= Math.PI * 2 - 1e-6 ? (
            <path
              key={s.name}
              {...common}
              fillRule="evenodd"
              d={`M ${R} 0 A ${R} ${R} 0 1 1 ${R} ${SIZE} A ${R} ${R} 0 1 1 ${R} 0 Z M ${R} ${R - INNER} A ${INNER} ${INNER} 0 1 0 ${R} ${R + INNER} A ${INNER} ${INNER} 0 1 0 ${R} ${R - INNER} Z`}
            >
              <title>{title}</title>
            </path>
          ) : (
            <path key={s.name} {...common} d={wedge(s.start, s.end)}>
              <title>{title}</title>
            </path>
          );
        })}
        <text x={R} y={R - 6} textAnchor="middle" className="pie-center-label">
          {centerLabel}
        </text>
        <text x={R} y={R + 14} textAnchor="middle" className="pie-center-value">
          {centerValue}
        </text>
      </svg>

      <ul className="pie-legend">
        {slices.map((s) => {
          const content = (
            <>
              <span className="swatch" style={{ background: s.color }} />
              <span className="body truncate">{s.name}</span>
              <span className="pie-legend-value">
                {format(s.amount)} · {pct(s.amount)}%
              </span>
            </>
          );
          return (
            <li key={s.name}>
              {canSelect(s.name) ? (
                <button
                  type="button"
                  className="pie-legend-row"
                  aria-pressed={selected === s.name}
                  onClick={() => onSelect!(s.name)}
                >
                  {content}
                </button>
              ) : (
                <div className="pie-legend-row">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
