// @vitest-environment node
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { describe, expect, it, vi } from 'vitest';
import { classify, createDataSync, nightlyChanges, nightlyStamp } from '../dev-data-sync';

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

const md5 = (b: Buffer | string) => createHash('md5').update(b).digest('hex');
const listingOf = (files: Record<string, string>) =>
  new Map(Object.entries(files).map(([k, body]) => [k, { etag: md5(body) }]));

describe('nightlyStamp', () => {
  it('moves only when a probe file does', () => {
    const a = listingOf({ 'data/achievements.json': '1', 'data/leaderboard.json': '1', 'data/timeline.json': 'x' });
    const b = listingOf({ 'data/achievements.json': '1', 'data/leaderboard.json': '1', 'data/timeline.json': 'y' });
    const c = listingOf({ 'data/achievements.json': '2', 'data/leaderboard.json': '1' });
    expect(nightlyStamp(a)).toBe(nightlyStamp(b));
    expect(nightlyStamp(a)).not.toBe(nightlyStamp(c));
  });
});

describe('nightlyChanges', () => {
  it("leaves out Publish's files and anything already current", () => {
    const listing = listingOf({
      'data/games.json': 'live',
      'data/covers.json': 'live',
      'data/overrides/banned.json': 'live',
      'data/leaderboard.json': 'new',
      'data/achievements/psn/1.json': 'same',
      'data/xbox-icons/a.png': 'new',
      'covers/a.webp': 'new',
    });
    const local: Record<string, string> = {
      'data/leaderboard.json': md5('old'),
      'data/achievements/psn/1.json': md5('same'),
    };
    expect(nightlyChanges(listing, (k) => local[k] ?? null).sort()).toEqual([
      'data/leaderboard.json',
      'data/xbox-icons/a.png',
    ]);
  });
});

describe('refreshNightly', () => {
  function setup() {
    const root = mkdtempSync(join(tmpdir(), 'nightly-'));
    const dataDir = resolve(root, 'public/data');
    mkdirSync(dataDir, { recursive: true });
    const sync = createDataSync({
      root,
      gamesPath: resolve(dataDir, 'games.json'),
      coversPath: resolve(dataDir, 'covers.json'),
      overridesDir: resolve(dataDir, 'overrides'),
      etagOf: md5,
    });
    return { root, dataDir, sync };
  }

  it('takes a new nightly once, then not again until another lands', async () => {
    const { dataDir, sync } = setup();
    writeFileSync(resolve(dataDir, 'leaderboard.json'), 'old');
    const live = { 'data/achievements.json': 'a1', 'data/leaderboard.json': 'l1', 'data/games.json': 'g' };
    const getObject = vi.fn(async (key: string) => Buffer.from(live[key as keyof typeof live]));

    expect(await sync.refreshNightly(listingOf(live), getObject)).toBe(2);
    expect(readFileSync(resolve(dataDir, 'leaderboard.json'), 'utf8')).toBe('l1');
    expect(getObject).not.toHaveBeenCalledWith('data/games.json');

    getObject.mockClear();
    expect(await sync.refreshNightly(listingOf(live), getObject)).toBe(0);
    expect(getObject).not.toHaveBeenCalled();
  });

  it("keeps a locally built leaderboard until there's a newer nightly", async () => {
    const { dataDir, sync } = setup();
    const live = { 'data/achievements.json': 'a1', 'data/leaderboard.json': 'l1' };
    const getObject = vi.fn(async (key: string) => Buffer.from(live[key as keyof typeof live]));
    await sync.refreshNightly(listingOf(live), getObject);

    writeFileSync(resolve(dataDir, 'leaderboard.json'), 'built here');
    expect(await sync.refreshNightly(listingOf(live), getObject)).toBe(0);
    expect(readFileSync(resolve(dataDir, 'leaderboard.json'), 'utf8')).toBe('built here');

    const next = { 'data/achievements.json': 'a2', 'data/leaderboard.json': 'l2' };
    getObject.mockImplementation(async (key: string) => Buffer.from(next[key as keyof typeof next]));
    expect(await sync.refreshNightly(listingOf(next), getObject)).toBe(2);
    expect(readFileSync(resolve(dataDir, 'leaderboard.json'), 'utf8')).toBe('l2');
  });

  it('tries again next time when a download fails partway', async () => {
    const { sync } = setup();
    const live = { 'data/achievements.json': 'a1', 'data/leaderboard.json': 'l1' };
    const failing = vi.fn(async () => null);
    await expect(sync.refreshNightly(listingOf(live), failing)).rejects.toThrow('listed but missing');
    const ok = vi.fn(async (key: string) => Buffer.from(live[key as keyof typeof live]));
    expect(await sync.refreshNightly(listingOf(live), ok)).toBe(2);
  });
});
