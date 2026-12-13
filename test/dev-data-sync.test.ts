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

describe('markPublished', () => {
  function setup() {
    const root = mkdtempSync(join(tmpdir(), 'publish-'));
    const dataDir = resolve(root, 'public/data');
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(resolve(dataDir, 'games.json'), 'games v2');
    writeFileSync(resolve(dataDir, 'covers.json'), 'covers v2');
    const sync = createDataSync({
      root,
      gamesPath: resolve(dataDir, 'games.json'),
      coversPath: resolve(dataDir, 'covers.json'),
      overridesDir: resolve(dataDir, 'overrides'),
      etagOf: md5,
    });
    return { sync };
  }
  // Live before the publish: both files one edit behind.
  const before = { 'data/games.json': 'games v1', 'data/covers.json': 'covers v1' };

  it('after a clean publish, reads as in step with live', () => {
    const { sync } = setup();
    sync.markPublished(listingOf(before), ['data/games.json', 'data/covers.json'], []);
    expect(sync.stateOf(listingOf({ 'data/games.json': 'games v2', 'data/covers.json': 'covers v2' })).state).toBe(
      'synced',
    );
  });

  it('after one that failed partway, reads as edits not yet published, not another computer', () => {
    const { sync } = setup();
    // games.json went up; covers.json failed.
    sync.markPublished(listingOf(before), ['data/games.json'], []);
    const after = listingOf({ ...before, 'data/games.json': 'games v2' });
    expect(sync.stateOf(after).state).toBe('ahead');
    expect(sync.publishWouldOverwrite(after)).toBe(false);
  });
});

describe('hasLocalEdits', () => {
  function setup() {
    const root = mkdtempSync(join(tmpdir(), 'edits-'));
    const dataDir = resolve(root, 'public/data');
    mkdirSync(dataDir, { recursive: true });
    const gamesPath = resolve(dataDir, 'games.json');
    writeFileSync(gamesPath, 'games v1');
    const sync = createDataSync({
      root,
      gamesPath,
      coversPath: resolve(dataDir, 'covers.json'),
      overridesDir: resolve(dataDir, 'overrides'),
      etagOf: md5,
    });
    return { sync, gamesPath };
  }

  it('says nothing before this computer has ever matched live', () => {
    expect(setup().sync.hasLocalEdits()).toBe(false);
  });

  it('lights after a save here, and goes out once it is published', () => {
    const { sync, gamesPath } = setup();
    sync.stateOf(listingOf({ 'data/games.json': 'games v1' }));
    expect(sync.hasLocalEdits()).toBe(false);
    writeFileSync(gamesPath, 'games v2');
    expect(sync.hasLocalEdits()).toBe(true);
    sync.markPublished(listingOf({ 'data/games.json': 'games v1' }), ['data/games.json'], []);
    expect(sync.hasLocalEdits()).toBe(false);
  });
});

describe('refreshNightly with unpublished game links', () => {
  it("doesn't rebuild when the links here match live's", async () => {
    const root = mkdtempSync(join(tmpdir(), 'nightly-links-'));
    const dataDir = resolve(root, 'public/data');
    mkdirSync(resolve(dataDir, 'overrides'), { recursive: true });
    writeFileSync(resolve(dataDir, 'overrides/game-links.json'), 'links');
    const sync = createDataSync({
      root,
      gamesPath: resolve(dataDir, 'games.json'),
      coversPath: resolve(dataDir, 'covers.json'),
      overridesDir: resolve(dataDir, 'overrides'),
      etagOf: md5,
    });
    // No build scripts under this root: a rebuild would throw.
    const live = { 'data/achievements.json': 'a1', 'data/leaderboard.json': 'l1', 'data/overrides/game-links.json': 'links' };
    const getObject = vi.fn(async (key: string) => Buffer.from(live[key as keyof typeof live]));
    expect(await sync.refreshNightly(listingOf(live), getObject)).toBe(2);
  });

  it('rebuilds when they differ, and tries again next time if that fails', async () => {
    const root = mkdtempSync(join(tmpdir(), 'nightly-links-'));
    const dataDir = resolve(root, 'public/data');
    mkdirSync(resolve(dataDir, 'overrides'), { recursive: true });
    writeFileSync(resolve(dataDir, 'overrides/game-links.json'), 'links + a merge');
    const sync = createDataSync({
      root,
      gamesPath: resolve(dataDir, 'games.json'),
      coversPath: resolve(dataDir, 'covers.json'),
      overridesDir: resolve(dataDir, 'overrides'),
      etagOf: md5,
    });
    const live = { 'data/achievements.json': 'a1', 'data/leaderboard.json': 'l1', 'data/overrides/game-links.json': 'links' };
    const getObject = vi.fn(async (key: string) => Buffer.from(live[key as keyof typeof live]));
    // The rebuild runs this root's (missing) build scripts and fails.
    await expect(sync.refreshNightly(listingOf(live), getObject)).rejects.toThrow();
    await expect(sync.refreshNightly(listingOf(live), getObject)).rejects.toThrow();
  });
});
