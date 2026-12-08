import type { ReactNode } from 'react';
import { VIEW_ORDER } from '../types/view';
import type { View } from '../types/view';

const LABELS: Record<View, string> = {
  list: 'All Games',
  backlog: 'Backlog',
  stats: 'Stats',
  picker: 'Trophy Picker',
  leaderboard: 'Leaderboard',
  manage: 'Manage',
};

export default function BottomNav({
  view,
  onChange,
  trailing,
}: {
  view: View;
  onChange: (v: View) => void;
  /** Docked after the tabs — dev's Publish button. */
  trailing?: ReactNode;
}) {
  return (
    <nav className="bottom-nav" aria-label="View">
      {VIEW_ORDER.map((v) => (
        <button
          key={v}
          className={`bottom-nav-tab${v === view ? ' bottom-nav-tab--active' : ''}`}
          onClick={() => onChange(v)}
        >
          {LABELS[v]}
        </button>
      ))}
      {trailing && <div className="bottom-nav-trailing">{trailing}</div>}
    </nav>
  );
}
