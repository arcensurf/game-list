import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShardPlatform } from '../hooks/useAchievementList';
import type { BannedMap } from '../utils/bannedGames';
import BanList, { type ListGame } from './BanList';
import MarksList from './MarksList';

type Tab = 'marks' | 'games';

/**
 * Everything taken out of the picker's pool, in one place: single
 * achievements marked earned/skipped/unachievable, and whole games
 * banned. They used to be two footer buttons opening two near-identical
 * panels, which is two places to look for the one question "why isn't
 * this coming up?".
 */
export default function ExcludedOverlay({
  open,
  onClose,
  games,
  banned,
  onToggleBan,
  onMarkCleared,
}: {
  open: boolean;
  onClose: () => void;
  games: ListGame[];
  banned: BannedMap;
  onToggleBan: (platform: ShardPlatform, id: string, title: string, next: boolean) => void;
  onMarkCleared?: (platform: ShardPlatform, gameId: string) => void;
}) {
  // Marks first: misclick recovery is the common reason to come here,
  // and it's the tab that's quick to act on.
  const [tab, setTab] = useState<Tab>('marks');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const bannedCount = Object.keys(banned).length;

  return createPortal(
    <div className="ban-overlay" onClick={onClose}>
      <div
        className="ban-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Excluded from the pool"
      >
        <div className="excluded-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'marks'}
            className={`excluded-tab${tab === 'marks' ? ' excluded-tab--active' : ''}`}
            onClick={() => setTab('marks')}
          >
            Marked achievements
          </button>
          <button
            role="tab"
            aria-selected={tab === 'games'}
            className={`excluded-tab${tab === 'games' ? ' excluded-tab--active' : ''}`}
            onClick={() => setTab('games')}
          >
            Banned games{bannedCount > 0 ? ` (${bannedCount})` : ''}
          </button>
          <button className="ban-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {/* Each list mounts per visit, which is what refreshes the marks
            and re-sorts freshly banned games to the top. */}
        {tab === 'marks' ? (
          <MarksList onMarkCleared={onMarkCleared} />
        ) : (
          <BanList games={games} banned={banned} onToggle={onToggleBan} />
        )}
      </div>
    </div>,
    document.body,
  );
}
