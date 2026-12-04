import { LucideIcon, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEscape } from './Dialog';

export type MenuSection<K extends string> = {
  key: K;
  title: string;
  icon: LucideIcon;
};

type Props<K extends string> = {
  visible: boolean;
  title: string;
  sections: MenuSection<K>[];
  onSelect: (key: K) => void;
  onClose: () => void;
};

/** A drawer that slides in from the right and lists a screen's sections. */
export function SectionMenu<K extends string>({ visible, title, sections, onSelect, onClose }: Props<K>) {
  useEscape(visible, onClose);
  if (!visible) return null;
  return createPortal(
    <div className="drawer-root">
      <div className="drawer-backdrop" onClick={onClose} />
      <nav className="drawer" aria-label={`${title} sections`}>
        <div className="drawer-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn muted" aria-label="Close menu" onClick={onClose} autoFocus>
            <X size={22} />
          </button>
        </div>
        {sections.map(({ key, title: label, icon: Icon }) => (
          <button key={key} type="button" className="drawer-item" onClick={() => onSelect(key)}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </nav>
    </div>,
    document.body,
  );
}
