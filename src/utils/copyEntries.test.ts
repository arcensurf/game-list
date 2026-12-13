import { describe, expect, it } from 'vitest';
import type { LeaderboardGame } from '../types/game';
import { buildCopyEntries } from './copyEntries';
import { EMPTY_LINKS } from './gameLinks';

const g = (platform: LeaderboardGame['platform'], id: string, over: Partial<LeaderboardGame> = {}): LeaderboardGame => ({
  platform,
  id,
  title: id,
  icon: null,
  earned: 1,
  total: 10,
  completion: 10,
  score: 1,
  dupeKey: null,
  ...over,
});

describe('buildCopyEntries', () => {
  it('makes one entry per group, best score first, titled by the best copy', () => {
    const entries = buildCopyEntries(
      [g('steam', 'b', { title: 'P5R', dupeKey: 'k', score: 1 }), g('psn', 'a', { title: 'P5R PS4', dupeKey: 'k', score: 9 })],
      EMPTY_LINKS,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('P5R PS4');
    expect(entries[0].members.map((m) => m.id)).toEqual(['a', 'b']);
    expect(entries[0].yours).toBe(false);
  });

  it('marks a single copy lone unless a call mentions it', () => {
    const games = [g('ra', 'x'), g('steam', 'y'), g('xbox', 'z')];
    const entries = buildCopyEntries(games, { ...EMPTY_LINKS, splits: [['ra/x', 'steam/y']] });
    expect(entries.filter((e) => !e.lone).map((e) => e.id).sort()).toEqual(['ra/x', 'steam/y']);
    expect(entries.filter((e) => !e.lone).every((e) => e.yours && e.calls.separate && !e.calls.same)).toBe(true);
    expect(entries.filter((e) => e.lone).map((e) => e.id)).toEqual(['xbox/z']);
  });

  it('marks each kind of call a group has', () => {
    const games = [g('psn', 'a', { dupeKey: 'k' }), g('steam', 'b', { dupeKey: 'k' })];
    const [entry] = buildCopyEntries(games, { ...EMPTY_LINKS, merges: [['psn/a', 'steam/b']], carryover: [['psn/a', 'steam/b']] });
    expect(entry.calls).toEqual({ same: true, separate: false, carryover: true });
  });
});
