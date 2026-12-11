import { describe, expect, it } from 'vitest';
import {
  RELEASE_DATE_RE,
  daysUntil,
  formatRelease,
  isUpcoming,
  parseReleaseInput,
  releaseInputOf,
  waitingSince,
} from './releaseDate';

const at = (iso: string) => new Date(`${iso}T12:00:00`);

describe('RELEASE_DATE_RE', () => {
  it('takes a year, a month or a day', () => {
    for (const ok of ['2027', '2027-03', '2027-03-12']) expect(RELEASE_DATE_RE.test(ok)).toBe(true);
    for (const bad of ['27', '2027-3', '2027-13', '2027-03-32', 'soon']) {
      expect(RELEASE_DATE_RE.test(bad)).toBe(false);
    }
  });
});

describe('isUpcoming', () => {
  it('is out on the day itself', () => {
    expect(isUpcoming('2027-03-12', at('2027-03-11'))).toBe(true);
    expect(isUpcoming('2027-03-12', at('2027-03-12'))).toBe(false);
  });

  it('holds a month or a year until it has ended', () => {
    expect(isUpcoming('2027-03', at('2027-03-31'))).toBe(true);
    expect(isUpcoming('2027-03', at('2027-04-01'))).toBe(false);
    expect(isUpcoming('2027', at('2027-12-31'))).toBe(true);
    expect(isUpcoming('2027', at('2028-01-01'))).toBe(false);
  });

  it('holds TBA however long it waits', () => {
    expect(isUpcoming('TBA', at('2099-01-01'))).toBe(true);
    expect(daysUntil('TBA')).toBeNull();
    expect(formatRelease('TBA')).toBe('TBA');
    expect(waitingSince('2026-01-05', 'TBA')).toBe('2026-01-05');
  });

  it('counts no date, or a bad one, as out', () => {
    expect(isUpcoming(null)).toBe(false);
    expect(isUpcoming('someday')).toBe(false);
  });
});

describe('daysUntil', () => {
  it('counts days only for a date known to the day', () => {
    expect(daysUntil('2027-03-12', at('2027-03-02'))).toBe(10);
    expect(daysUntil('2027-03', at('2027-03-02'))).toBeNull();
    expect(daysUntil('2027-03-12', at('2027-03-12'))).toBeNull();
  });
});

describe('formatRelease', () => {
  it('says only as much as it knows', () => {
    expect(formatRelease('2027-03-12')).toBe('Mar 12 2027');
    expect(formatRelease('2027-03')).toBe('Mar 2027');
    expect(formatRelease('2027')).toBe('2027');
  });
});

describe('waitingSince', () => {
  it('starts the wait at release when that came after adding it', () => {
    expect(waitingSince('2026-01-05', '2026-06-01')).toBe('2026-06-01');
    expect(waitingSince('2026-07-01', '2026-06-01')).toBe('2026-07-01');
    expect(waitingSince('2026-01-05', '2026-06')).toBe('2026-07-01');
    expect(waitingSince('2026-01-05', null)).toBe('2026-01-05');
  });
});

import { lineupMark } from './lineupLink';

describe('lineupMark', () => {
  it('bills a replay as an encore and an extra by its group, singular', () => {
    expect(lineupMark({ replayOf: 'Persona 3' })).toEqual({ label: 'Encore', title: 'Replay of Persona 3' });
    expect(lineupMark({ extraOf: 'FFXIV', extraGroup: 'Expansions' })?.label).toBe('Expansion');
    expect(lineupMark({ extraOf: 'ME2', extraGroup: 'DLC' })?.label).toBe('DLC');
    expect(lineupMark({})).toBeNull();
  });
});

import { billedTitle, replayTitle } from './lineupLink';

describe('replay titles', () => {
  it('files an unnamed replay under the original, numbered when taken', () => {
    expect(replayTitle(['Persona 3'], 'Persona 3')).toBe('Persona 3 (Replay)');
    expect(replayTitle(['Persona 3', 'Persona 3 (Replay)'], 'Persona 3')).toBe('Persona 3 (Replay 2)');
  });

  it('prints a filed replay as its original, and anything else as stored', () => {
    expect(billedTitle({ title: 'Persona 3 (Replay 2)', replayOf: 'Persona 3' })).toBe('Persona 3');
    expect(billedTitle({ title: 'Persona 3 Reload', replayOf: 'Persona 3' })).toBe('Persona 3 Reload');
    expect(billedTitle({ title: 'Hades (Replay)' })).toBe('Hades (Replay)');
  });
});

describe('parseReleaseInput', () => {
  it('reads month first and stores year first', () => {
    expect(parseReleaseInput('2027')).toBe('2027');
    expect(parseReleaseInput('03/2027')).toBe('2027-03');
    expect(parseReleaseInput('3/12/2027')).toBe('2027-03-12');
    expect(parseReleaseInput(' tba ')).toBe('TBA');
    expect(parseReleaseInput('')).toBe('');
  });

  it('refuses what it cannot read', () => {
    for (const bad of ['27', '13/2027', '03/32/2027', '2027-03', '3/12', '1/2/3/2027', 'soon']) {
      expect(parseReleaseInput(bad)).toBeNull();
    }
  });
});

describe('releaseInputOf', () => {
  it('shows a stored value the way it is typed', () => {
    expect(releaseInputOf('2027-03-12')).toBe('03/12/2027');
    expect(releaseInputOf('2027-03')).toBe('03/2027');
    expect(releaseInputOf('2027')).toBe('2027');
    expect(releaseInputOf('TBA')).toBe('TBA');
    expect(releaseInputOf(null)).toBe('');
  });
});
