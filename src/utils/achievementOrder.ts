import type { AchievementEntry } from '../types/game';

// Rarest first, with no published rarity last: nothing to rank it by.
const byRarity = (a: AchievementEntry, b: AchievementEntry) => {
  if (a.rarity == null) return b.rarity == null ? 0 : 1;
  if (b.rarity == null) return -1;
  return a.rarity - b.rarity;
};

/**
 * A game's list as the monitor shows it: what you've earned first, then
 * what's left, each rarest first. The leaderboard ranks by rarity alone;
 * on the game's own screen, what you got leads.
 */
export function orderForMonitor(list: AchievementEntry[]): AchievementEntry[] {
  const earned = list.filter((a) => a.earned).sort(byRarity);
  const locked = list.filter((a) => !a.earned).sort(byRarity);
  return [...earned, ...locked];
}
