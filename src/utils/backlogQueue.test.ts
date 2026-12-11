import { describe, expect, it } from 'vitest';
import type { Game } from '../types/game';
import { MAX_QUEUE, moveTitle, splitBacklog, stackTitle } from './backlogQueue';

const game = (title: string, extra: Partial<Game> = {}): Game => ({
  title,
  subtitle: null,
  platforms: ['PC'],
  extras: [],
  sgdbId: null,
  coverOverride: null,
  gameOfGames: null,
  order: 0,
  status: 'backlog',
  ...extra,
});

describe('splitBacklog', () => {
  it('orders the queue by rank and keeps the rest in place', () => {
    const { queue, rest } = splitBacklog([
      game('C', { backlogRank: 2 }),
      game('A'),
      game('B', { backlogRank: 1 }),
      game('D', { backlogRank: null }),
    ]);
    expect(queue.map((g) => g.title)).toEqual(['B', 'C']);
    expect(rest.map((g) => g.title)).toEqual(['A', 'D']);
  });

  it('holds the queue to its cap and shelves the overflow', () => {
    const games = Array.from({ length: MAX_QUEUE + 2 }, (_, i) => game(`G${i}`, { backlogRank: i + 1 }));
    const { queue, rest } = splitBacklog(games);
    expect(queue).toHaveLength(MAX_QUEUE);
    expect(rest.map((g) => g.title)).toEqual([`G${MAX_QUEUE}`, `G${MAX_QUEUE + 1}`]);
  });

  it('ignores a rank on a game that has left the backlog', () => {
    const { queue, rest } = splitBacklog([game('Done', { status: undefined, backlogRank: 1 })]);
    expect(queue).toEqual([]);
    expect(rest.map((g) => g.title)).toEqual(['Done']);
  });

  it('holds games that are not out yet apart, soonest first and TBA last, rank or not', () => {
    const now = new Date('2027-01-10T12:00:00');
    const { queue, upcoming, rest } = splitBacklog(
      [
        game('Unannounced', { releaseDate: 'TBA' }),
        game('Later', { releaseDate: '2027' }),
        game('Ranked early', { releaseDate: '2027-02-01', backlogRank: 1 }),
        game('Out', { releaseDate: '2027-01-02', backlogRank: 2 }),
        game('Old'),
      ],
      now,
    );
    expect(upcoming.map((g) => g.title)).toEqual(['Ranked early', 'Later', 'Unannounced']);
    expect(queue.map((g) => g.title)).toEqual(['Out']);
    expect(rest.map((g) => g.title)).toEqual(['Old']);
  });
});

describe('moveTitle', () => {
  it('moves an item up and down', () => {
    expect(moveTitle(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveTitle(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });

  it('clamps past either end', () => {
    expect(moveTitle(['a', 'b'], 0, 9)).toEqual(['b', 'a']);
    expect(moveTitle(['a', 'b'], 1, -3)).toEqual(['b', 'a']);
  });
});

describe('stackTitle', () => {
  it('stacks words into short lines', () => {
    expect(stackTitle("Zelda's Adventure")).toEqual(["Zelda's", 'Adventure']);
    expect(stackTitle('Deus Ex')).toEqual(['Deus Ex']);
  });

  it('never goes past the line limit', () => {
    const lines = stackTitle('Defense Grid: The Awakening of the Very Long Title');
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.join(' ')).toBe('Defense Grid: The Awakening of the Very Long Title');
  });
});
