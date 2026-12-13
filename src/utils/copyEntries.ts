import type { LeaderboardGame } from '../types/game';
import type { GameLinks } from './gameLinks';

const keyOf = (g: { platform: string; id: string }) => `${g.platform}/${g.id}`;

/** One game in Manage's Copies list: a group of copies, or a single copy. */
export interface CopyEntry {
  /** A member's key, stable across rebuilds unless that copy moves out. */
  id: string;
  title: string;
  /** Best score first. */
  members: LeaderboardGame[];
  /** Whether any call of yours touches one of its copies. */
  yours: boolean;
  /** A single copy nothing has been said about: listed only by a search, as somewhere to start a link from. */
  lone: boolean;
  /** Which: said same, said separate, a carryover. */
  calls: { same: boolean; separate: boolean; carryover: boolean };
}

/**
 * The Copies list: every dupeKey group, then every ungrouped copy. One a
 * call mentions is listed like a group (a copy split away from everything
 * is still a decision you'll want to find, and to undo); the rest are
 * `lone`. Sorted by title.
 */
export function buildCopyEntries(games: LeaderboardGame[], links: GameLinks): CopyEntry[] {
  const touched = new Set([...links.merges, ...links.splits, ...links.carryover].flat());
  const inAny = (pairs: [string, string][], keys: Set<string>) =>
    pairs.some(([x, y]) => keys.has(x) || keys.has(y));
  const groups = new Map<string, LeaderboardGame[]>();
  const loose: LeaderboardGame[] = [];
  for (const g of games) {
    if (g.dupeKey) {
      const list = groups.get(g.dupeKey) ?? [];
      list.push(g);
      groups.set(g.dupeKey, list);
    } else {
      loose.push(g);
    }
  }
  const entries: CopyEntry[] = [...groups.values(), ...loose.map((g) => [g])].map((list) => {
    const members = list.slice().sort((a, b) => b.score - a.score);
    const keys = new Set(members.map(keyOf));
    return {
      id: keyOf(members[0]),
      title: members[0].title,
      members,
      yours: members.some((m) => touched.has(keyOf(m))),
      lone: members.length === 1 && !touched.has(keyOf(members[0])),
      calls: {
        same: inAny(links.merges, keys),
        separate: inAny(links.splits, keys),
        carryover: inAny(links.carryover, keys),
      },
    };
  });
  return entries.sort((a, b) => a.title.localeCompare(b.title));
}
