import type { AchievementEntry } from '../types/game';

// Mirrors the per-achievement scoring in scripts/build-leaderboard.mjs —
// that script runs under Node at fetch time and can't be imported into
// the browser bundle, so the formula is kept here in sync by hand.
// 10 x sqrt(100 / rarity%), capped at 100 (the value at 1% rarity) so a
// handful of sub-1%-rarity achievements can't dominate a game's score.
// No published rarity scores the 10-pt minimum until a real one arrives.
const BASE_POINTS = 10;
const SCORE_CAP = 100;
const MAX_SET_BOOST = 20;
const MIN_RARITY = 0.5;

type Scored = Pick<AchievementEntry, 'rarity' | 'set'>;

export function achievementScore(rarity: number | null | undefined): number {
  if (typeof rarity !== 'number' || rarity <= 0) return BASE_POINTS;
  return Math.min(BASE_POINTS * Math.sqrt(100 / rarity), SCORE_CAP);
}

/**
 * Scores achievements against how many people had their set at all.
 *
 * A platform's unlock rate is a share of everyone with the game, so a DLC
 * most of them never bought looks rare from end to end. The set's most
 * earned achievement stands in for how many people had it: every rate in
 * the set is scaled as if that one were at 100%. MAX_SET_BOOST stops that
 * at 20x, so a set topping out under 5% keeps some credit for being rare.
 *
 * Rates under MIN_RARITY count as MIN_RARITY before scaling. Platforms
 * publish as little as one decimal place, so 0.1% against 0.2% is mostly
 * rounding, and the boost would turn it into a real gap in points.
 *
 * `all` must be the game's whole list, earned or not.
 */
export function achievementScorer(all: Scored[]): (a: Scored) => number {
  const topRates = new Map<string | null, number>();
  for (const a of all) {
    if (typeof a.rarity !== 'number') continue;
    const set = a.set ?? null;
    topRates.set(set, Math.max(topRates.get(set) ?? 0, a.rarity));
  }
  return (a) => {
    const top = topRates.get(a.set ?? null) ?? 0;
    if (typeof a.rarity !== 'number' || a.rarity <= 0) return achievementScore(a.rarity);
    return achievementScore(Math.max(a.rarity, MIN_RARITY) * Math.min(100 / top, MAX_SET_BOOST));
  };
}
