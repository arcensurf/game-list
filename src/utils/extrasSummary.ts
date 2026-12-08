import type { ExtraContent } from '../types/game';

/** "4 DLC · 2 EXPANSIONS": a game's extras as a count, for the extras key on the monitor. */
export function extrasSummary(extras: ExtraContent[]): string {
  return extras.map((g) => `${g.items.length} ${g.label.toUpperCase()}`).join(' · ');
}
