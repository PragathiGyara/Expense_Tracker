import { BarChart3, FileText, Home, List, LogOut, LucideIcon, PlusCircle, Settings, Wallet } from 'lucide-react';

export type Tab = 'dashboard' | 'add' | 'invoice' | 'transactions' | 'analysis' | 'manage' | 'settings';

const TABS: { key: Tab; label: string; longLabel?: string; icon: LucideIcon }[] = [
  { key: 'dashboard', label: 'Home', icon: Home },
  { key: 'add', label: 'Add', longLabel: 'Add transaction', icon: PlusCircle },
  { key: 'invoice', label: 'Invoice', longLabel: 'Add invoice', icon: FileText },
  { key: 'transactions', label: 'History', icon: List },
  { key: 'analysis', label: 'Analysis', icon: BarChart3 },
  { key: 'manage', label: 'Manage', icon: Wallet },
  { key: 'settings', label: 'Settings', icon: Settings },
];

/** Sidebar on wide screens, bottom tab bar on narrow ones (see styles.css). */
export function Nav({
  active,
  onChange,
  userId,
  onLogout,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
  userId: string;
  onLogout: () => void;
}) {
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-brand">
        <span className="nav-brand-mark">
          <Wallet size={18} />
        </span>
        Expenses
      </div>
      <ul className="nav-list">
        {TABS.map(({ key, label, longLabel, icon: Icon }) => {
          const selected = key === active;
          return (
            <li key={key}>
              <button
                type="button"
                className={`nav-item${key === 'add' ? ' add' : ''}`}
                aria-current={selected ? 'page' : undefined}
                onClick={() => onChange(key)}
              >
                <Icon size={key === 'add' ? 26 : 22} strokeWidth={selected ? 2.4 : 2} />
                {longLabel ? (
                  <>
                    <span className="label-short">{label}</span>
                    <span className="label-long">{longLabel}</span>
                  </>
                ) : (
                  <span>{label}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {/* Sidebar only; on small screens log out is in Settings. */}
      <div className="nav-user">
        <span className="truncate" title={userId}>
          {userId}
        </span>
        <button type="button" className="icon-btn muted" aria-label="Log out" title="Log out" onClick={onLogout}>
          <LogOut size={18} />
        </button>
      </div>
    </nav>
  );
}
