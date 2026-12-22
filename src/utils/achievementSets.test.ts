import { describe, expect, it } from 'vitest';
import type { AchievementEntry, AchievementList } from '../types/game';
import { splitBySet } from './achievementSets';

const a = (id: string, set?: string, earned = false): AchievementEntry => ({
  id, name: id, description: '', hidden: false, earned, earnedAt: null, rarity: 50, ...(set && { set }),
});
const list = (achievements: AchievementEntry[], sets?: Record<string, string>): AchievementList => ({
  platform: 'psn', id: '1', title: 'Game', earned: 0, total: achievements.length, achievements, ...(sets && { sets }),
});
const labels = (l: AchievementList) => splitBySet(l).map((s) => s.label);

describe('splitBySet', () => {
  it('leads with the base game, then sets in numeric order, by name', () => {
    const got = splitBySet(list([a('x', '10'), a('y', '2', true), a('z')], { 2: 'Two', 10: 'Ten' }));
    expect(got.map((s) => [s.label, s.earned, s.achievements.map((r) => r.id)])).toEqual([
      ['Base game', 0, ['z']],
      ['Two', 1, ['y']],
      ['Ten', 0, ['x']],
    ]);
  });

  it('calls a lone unnamed set "Added later" and numbers several', () => {
    expect(labels(list([a('x'), a('y', 'later')]))).toEqual(['Base game', 'Added later']);
    expect(labels(list([a('x'), a('y', '001'), a('z', '002')], { '002': 'Named' })))
      .toEqual(['Base game', 'Set 1', 'Named']);
  });

  it('has no base section when every achievement is in a set', () => {
    expect(labels(list([a('x', '1'), a('y', '2')], { 1: 'Co-op', 2: 'Solo' }))).toEqual(['Co-op', 'Solo']);
  });

  it('gives a one-set game a single section, and an empty list none', () => {
    expect(splitBySet(list([a('x'), a('y')]))).toHaveLength(1);
    expect(splitBySet(list([]))).toEqual([]);
  });
});
