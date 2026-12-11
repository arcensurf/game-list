import { describe, expect, it } from 'vitest';
import { classify } from '../dev-data-sync';

describe('classify', () => {
  it('is in sync when local matches live, marker or not', () => {
    expect(classify('a', 'a', null)).toBe('synced');
    expect(classify('a', 'a', 'old')).toBe('synced');
  });

  it('tells which side moved since they last matched', () => {
    expect(classify('m', 'live', 'm')).toBe('behind');
    expect(classify('edited', 'm', 'm')).toBe('ahead');
    expect(classify('edited', 'live', 'm')).toBe('diverged');
  });

  it("can't tell a direction on a computer that's never matched", () => {
    expect(classify('a', 'b', null)).toBe('diverged');
  });
});
