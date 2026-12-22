// Hand-written types for the Node-side build script, so the parity
// suite in test/parity.test.ts can import it under `tsc -b` without
// pulling scripts/ into the app's TypeScript program. Only the exports
// the tests and dev-api-plugin use are declared.
import type { AchievementEntry } from '../src/types/game';

export type ScriptPlatform = 'steam' | 'psn' | 'xbox' | 'ra';

export function normalizeTitle(title: string): string;

export function achievementScore(rarity: unknown): number;

/** Scores achievements within their own set; `all` is the game's whole list. */
export function achievementScorer(
  all: Array<Pick<AchievementEntry, 'rarity' | 'set'>>,
): (a: Pick<AchievementEntry, 'rarity' | 'set'>) => number;

export function weightedCompletion(
  platform: ScriptPlatform,
  all: Array<Pick<AchievementEntry, 'earned'> & Partial<AchievementEntry>>,
): number;

export interface DupeCandidate {
  platform: string;
  id: string;
  title: string;
  dupeKey?: string | null;
}

/** Mutates each game in place, setting `dupeKey`. */
export function assignDupeKeys(games: DupeCandidate[]): void;

export function topPerPlatform<T extends { platform: string }>(
  rows: T[],
  limit: number,
  keep?: (row: T) => boolean,
): T[];

/** Each platform's top `limit`, plus completions and every other copy of a shipped game. */
export function shippedGames<
  T extends { platform: string; earned: number; total: number; dupeKey?: string | null },
>(games: T[], limit: number): T[];

export function computeLeaderboardData(): {
  games: unknown[];
  rarestAchievements: unknown[];
};
