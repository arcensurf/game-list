import { describe, expect, it } from 'vitest';
import type { AchievementEntry } from '../types/game';
import { orderForMonitor } from './achievementOrder';

const a = (id: string, earned: boolean, rarity: number | null): AchievementEntry => ({
  id,
  name: id,
  description: '',
  hidden: false,
  earned,
  earnedAt: earned ? '2026-01-01T00:00:00Z' : null,
  rarity,
});

describe('orderForMonitor', () => {
  it('puts earned first, each half rarest first, unknown rarity last', () => {
    const got = orderForMonitor([
      a('lockedCommon', false, 60),
      a('earnedUnknown', true, null),
      a('earnedCommon', true, 50),
      a('lockedRare', false, 2),
      a('earnedRare', true, 5),
    ]).map((x) => x.id);
    expect(got).toEqual(['earnedRare', 'earnedCommon', 'earnedUnknown', 'lockedRare', 'lockedCommon']);
  });
});
