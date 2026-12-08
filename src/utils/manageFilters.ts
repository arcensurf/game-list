import type { GameWithCover } from '../types/game';
import { PLATFORM_FAMILIES } from './achievementMatch';

export type ManageFilter = 'all' | 'beaten' | 'backlog' | 'gog' | 'no-cover' | 'unmatched';

export const MANAGE_FILTERS: { id: ManageFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'beaten', label: 'Beaten' },
  { id: 'backlog', label: 'Backlog' },
  { id: 'gog', label: 'Game of Games' },
  { id: 'no-cover', label: 'No cover' },
  { id: 'unmatched', label: 'Unmatched' },
];

const TRACKED_PLATFORMS = new Set(
  Object.values(PLATFORM_FAMILIES).flatMap((family) => [...family]),
);

export function hasNoCover(game: GameWithCover): boolean {
  return !game.coverUrl;
}

/**
 * A beaten game on a platform the nightly fetch covers (Steam, PSN, Xbox)
 * that resolved to no achievement data. Usually a title that doesn't match
 * the platform library and wants an ID override on the Tracking tab — but
 * not always: some games simply have no achievements. It's a lead, not an
 * error. Backlog games are left out because most were never launched, so
 * there's nothing in a library for them to match yet.
 */
export function isUnmatched(game: GameWithCover): boolean {
  if (game.status === 'backlog' || game.achievements) return false;
  return game.platforms.some((p) => TRACKED_PLATFORMS.has(p));
}

export function matchesFilter(game: GameWithCover, filter: ManageFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'beaten':
      return game.status !== 'backlog';
    case 'backlog':
      return game.status === 'backlog';
    case 'gog':
      return !!game.gameOfGames;
    case 'no-cover':
      return hasNoCover(game);
    case 'unmatched':
      return isUnmatched(game);
  }
}

export function matchesQuery(game: GameWithCover, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    game.title.toLowerCase().includes(q) ||
    (game.subtitle?.toLowerCase().includes(q) ?? false) ||
    game.platforms.some((p) => p.toLowerCase().includes(q))
  );
}
