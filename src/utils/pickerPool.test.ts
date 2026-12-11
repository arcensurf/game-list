import { describe, expect, it } from 'vitest';
import { poolSummary } from './pickerPool';
import { PLATFORMS } from '../hooks/useTrophyPicker';

describe('poolSummary', () => {
  it('is just the count when nothing narrows the pool', () => {
    expect(poolSummary(23233, 0, PLATFORMS)).toBe('23,233 eligible');
  });

  it('names the rarity floor and any platform switched off', () => {
    const on = PLATFORMS.filter((p) => p !== 'ra' && p !== 'xbox');
    expect(poolSummary(900, 5, on)).toBe('900 eligible · ≥5% · no Xbox, RA');
  });

  it('says it is counting before the count lands', () => {
    expect(poolSummary(null, 0, PLATFORMS)).toBe('counting…');
  });
});
