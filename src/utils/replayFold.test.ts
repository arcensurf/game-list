import { describe, expect, it } from 'vitest';
import { foldReplay } from './replayFold';

const p3 = () => ({
  title: 'Persona 3',
  platforms: ['PS2'],
  beatenAt: '2008-05-01',
  steamAppId: null,
  psnNpCommId: 'NPWR00001',
});
const reload = () => ({
  title: 'Persona 3 Reload',
  status: 'beaten',
  platforms: ['PC', 'PS2'],
  replayOf: 'Persona 3',
  beatenAt: '2026-12-08',
  steamAppId: 2161700,
  psnNpCommId: 'NPWR99999',
});

describe('foldReplay', () => {
  it('folds platforms and missing IDs into the original and removes the replay', () => {
    const original = p3();
    const replay = reload();
    const games = [original, replay];
    const covers: Record<string, unknown> = { 'Persona 3 Reload': {}, 'Persona 3': {} };

    expect(foldReplay(games, replay, covers)).toBe('Persona 3');
    expect(games).toEqual([original]);
    expect(original.platforms).toEqual(['PS2', 'PC']);
    // The original's beaten date and its own IDs stand; only gaps fill.
    expect(original.beatenAt).toBe('2008-05-01');
    expect(original.steamAppId).toBe(2161700);
    expect(original.psnNpCommId).toBe('NPWR00001');
    expect(Object.keys(covers)).toEqual(['Persona 3']);
  });

  it('changes nothing when the original is missing or still in the backlog', () => {
    const replay = reload();
    const games: { title: string; [k: string]: unknown }[] = [replay];
    expect(foldReplay(games, replay, null)).toBeNull();
    expect(games).toHaveLength(1);

    const queued = { ...p3(), status: 'backlog' };
    const games2 = [queued, replay];
    expect(foldReplay(games2, replay, null)).toBeNull();
    expect(games2).toHaveLength(2);
  });

  it('never folds a game into itself', () => {
    const self = { title: 'Loop', platforms: ['PC'], replayOf: 'Loop' };
    const games = [self];
    expect(foldReplay(games, self, null)).toBeNull();
    expect(games).toHaveLength(1);
  });
});
