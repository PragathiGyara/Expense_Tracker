import { Users } from 'lucide-react';

/** Money sent to / received from family and friends, shown apart from income and expenses. */
export function PeopleLine({
  sent,
  received,
  money,
}: {
  sent: number;
  received: number;
  money: (n: number) => string;
}) {
  if (!sent && !received) return null;
  const parts = [sent > 0 && `sent ${money(sent)}`, received > 0 && `received ${money(received)}`].filter(Boolean);
  return (
    <p className="people-line">
      <Users size={15} />
      <span>
        Family &amp; friends: {parts.join(' · ')}{' '}
        <span className="muted">(not in income or expenses, but included in Net)</span>
      </span>
    </p>
  );
}
