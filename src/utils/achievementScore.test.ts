// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { achievementScore, achievementScorer } from './achievementScore';

describe('achievementScore', () => {
  it('scores 10 points at 100% rarity', () => {
    expect(achievementScore(100)).toBe(10);
  });

  it('scales as 10 x sqrt(100 / rarity)', () => {
    expect(achievementScore(25)).toBeCloseTo(20, 10);
    expect(achievementScore(4)).toBeCloseTo(50, 10);
  });

  it('caps at 100 so sub-1% achievements cannot dominate a game', () => {
    expect(achievementScore(1)).toBe(100);
    expect(achievementScore(0.1)).toBe(100);
    expect(achievementScore(0.001)).toBe(100);
  });

  it('is monotonically decreasing in rarity', () => {
    const rarities = [1, 2, 5, 10, 25, 50, 100];
    const scores = rarities.map((r) => achievementScore(r));
    for (let i = 1; i < scores.length; i++) {
      expect(scores[i]).toBeLessThan(scores[i - 1]);
    }
  });

  it('scores the 10-point minimum for missing or non-positive rarity', () => {
    expect(achievementScore(null)).toBe(10);
    expect(achievementScore(undefined)).toBe(10);
    expect(achievementScore(0)).toBe(10);
    expect(achievementScore(-5)).toBe(10);
    // Steam games with no public stats surface rarity as a non-number.
    expect(achievementScore('12' as unknown as number)).toBe(10);
  });
});

describe('achievementScorer', () => {
  it("scores a set's most-earned achievement as if everyone had it", () => {
    const all = [{ rarity: 100 }, { rarity: 10, set: '001' }, { rarity: 2.5, set: '001' }];
    const score = achievementScorer(all);
    expect(score(all[1])).toBeCloseTo(10, 10);
    expect(score(all[2])).toBeCloseTo(20, 10); // 2.5% x10 = 25%
  });

  it('measures each set, base game included, only against itself', () => {
    const all = [{ rarity: 50 }, { rarity: 12.5 }, { rarity: 8, set: '001' }, { rarity: 80, set: '002' }];
    const score = achievementScorer(all);
    expect(score(all[0])).toBeCloseTo(10, 10);
    expect(score(all[1])).toBeCloseTo(20, 10);
    expect(score(all[2])).toBeCloseTo(10, 10);
  });

  it('boosts by at most 20x, so a set under 5% keeps some rarity credit', () => {
    const at5 = [{ rarity: 5, set: 'a' }];
    const under = [{ rarity: 0.5, set: 'a' }];
    expect(achievementScorer(at5)(at5[0])).toBeCloseTo(10, 10);
    expect(achievementScorer(under)(under[0])).toBeCloseTo(achievementScore(10), 10);
  });

  it('keeps the 10-point minimum for unrated achievements', () => {
    const all = [{ rarity: null }, { rarity: 40 }, { rarity: null, set: 'a' }];
    const score = achievementScorer(all);
    expect(score(all[0])).toBe(10);
    expect(score(all[2])).toBe(10);
  });
});
