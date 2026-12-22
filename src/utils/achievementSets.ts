import type { AchievementEntry, AchievementList } from '../types/game';

export interface AchievementSection {
  /** The set id, or "base". */
  key: string;
  label: string;
  earned: number;
  achievements: AchievementEntry[];
}

/**
 * A game's list split into its sets, base game first and the rest in
 * release order. A set with no published name is "Added later" when it's
 * the only one (all Xbox can say), otherwise numbered. A game with one set
 * comes back as one section, which needs no heading.
 */
export function splitBySet(list: AchievementList): AchievementSection[] {
  const bySet = new Map<string | undefined, AchievementEntry[]>();
  for (const a of list.achievements) {
    const rows = bySet.get(a.set);
    if (rows) rows.push(a);
    else bySet.set(a.set, [a]);
  }

  const extras = [...bySet.keys()]
    .filter((id) => id !== undefined)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const ids = bySet.has(undefined) ? [undefined, ...extras] : extras;

  return ids.map((id) => {
    const achievements = bySet.get(id)!;
    let label = 'Base game';
    if (id !== undefined) {
      label = list.sets?.[id] ?? (extras.length === 1 ? 'Added later' : `Set ${extras.indexOf(id) + 1}`);
    }
    return {
      key: id ?? 'base',
      label,
      earned: achievements.filter((a) => a.earned).length,
      achievements,
    };
  });
}
