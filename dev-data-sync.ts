/**
 * Whether this computer's copy of the hand-made data matches what's live
 * in R2, for working on more than one computer.
 *
 * Only the files Publish owns count: games.json, covers.json and
 * overrides/. The nightly owns everything else in the bucket and this
 * computer never writes it, so it can't be out of step in a way that
 * loses work; a pull refreshes it anyway.
 *
 * Comparing local to R2 alone can't say which side moved: "different"
 * is both "another computer published" and "edited here, not published
 * yet", and those want opposite fixes. So a marker file remembers what
 * R2 held the last time the two matched (after a pull, a publish, or a
 * check that found them equal), and each side is compared to that.
 *
 * The nightly's files are the other half, and simpler: nothing here
 * authors them, so live is always right and they're refreshed without
 * asking (refreshNightly). Except two: the leaderboard and By Year are
 * also built here after a game-links save, and a refresh rebuilds them
 * while that save is still unpublished.
 */
import { execFile } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';

export type SyncState = 'synced' | 'behind' | 'ahead' | 'diverged';

type Listing = Map<string, { etag: string }>;
type Etags = Map<string, string>;

const OVERRIDES_PREFIX = 'data/overrides/';
const FLAT_OVERRIDES = ['banned.json', 'game-links.json'];

const owned = (key: string) =>
  key === 'data/games.json' || key === 'data/covers.json' || key.startsWith(OVERRIDES_PREFIX);

// Every nightly ends by rewriting these two (the fetch, then the build
// off it), so their ETags stand in for the whole run: unchanged means
// there's nothing new to look for among the other 800-odd files.
const NIGHTLY_PROBE = ['data/achievements.json', 'data/leaderboard.json'];

/** Which nightly live is on, from a listing: the probe files' ETags. */
export function nightlyStamp(listing: Listing): string {
  return NIGHTLY_PROBE.map((k) => `${k} ${listing.get(k)?.etag ?? '-'}`).join('\n');
}

/**
 * The nightly's files in `listing` that differ from what's here.
 * `localEtag` gives null for a file this computer doesn't have.
 */
export function nightlyChanges(listing: Listing, localEtag: (key: string) => string | null): string[] {
  const changed: string[] = [];
  for (const [key, { etag }] of listing) {
    if (!key.startsWith('data/') || owned(key)) continue;
    if (localEtag(key) !== etag) changed.push(key);
  }
  return changed;
}

// One refresh at a time across every request: two tabs opening together
// would otherwise both download into the same temp files.
let nightlyInFlight: Promise<number> | null = null;

/**
 * Build the leaderboard and By Year from the files here, as the nightly
 * does from R2's. Separate processes, not imports: an imported module
 * is cached, and these read the files fresh each run.
 */
export async function rebuildLinkedViews(root: string): Promise<void> {
  for (const script of ['build-leaderboard.mjs', 'build-timeline.mjs']) {
    await new Promise<void>((done, fail) => {
      execFile(process.execPath, [resolve(root, 'scripts', script)], { cwd: root }, (err, _stdout, stderr) => {
        if (err) fail(new Error(stderr.trim() || err.message));
        else done();
      });
    });
  }
}

/** One fingerprint for a set of files: every key with its ETag, sorted. */
function digest(etags: Etags): string {
  const lines = [...etags].map(([k, e]) => `${k} ${e}`).sort();
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

/**
 * Which way local and R2 differ, given what R2 held when they last
 * matched. With no marker yet (a computer that's never synced) a
 * difference can't be read either way, so it's treated as both.
 */
export function classify(local: string, remote: string, marker: string | null): SyncState {
  if (local === remote) return 'synced';
  if (marker === null) return 'diverged';
  if (remote === marker) return 'ahead';
  if (local === marker) return 'behind';
  return 'diverged';
}

export function createDataSync({
  root,
  gamesPath,
  coversPath,
  overridesDir,
  etagOf,
}: {
  root: string;
  gamesPath: string;
  coversPath: string;
  overridesDir: string;
  etagOf: (body: Buffer) => string;
}) {
  const markerPath = resolve(root, '.data-sync.json');

  /** The local files Publish would send, keyed as they are in the bucket. */
  function localEtags(): Etags {
    const etags: Etags = new Map();
    const add = (key: string, path: string) => {
      if (existsSync(path)) etags.set(key, etagOf(readFileSync(path)));
    };
    add('data/games.json', gamesPath);
    add('data/covers.json', coversPath);
    for (const [key, path] of localOverrides()) add(key, path);
    return etags;
  }

  /** Override files as Publish walks them: the flat two, then one folder a platform. */
  function localOverrides(): [string, string][] {
    if (!existsSync(overridesDir)) return [];
    const files: [string, string][] = FLAT_OVERRIDES.map((f) => [
      `${OVERRIDES_PREFIX}${f}`,
      resolve(overridesDir, f),
    ]);
    for (const platform of readdirSync(overridesDir)) {
      const dir = resolve(overridesDir, platform);
      if (!statSync(dir).isDirectory()) continue;
      for (const file of readdirSync(dir)) {
        if (file.endsWith('.json')) files.push([`${OVERRIDES_PREFIX}${platform}/${file}`, join(dir, file)]);
      }
    }
    return files.filter(([, path]) => existsSync(path));
  }

  function remoteEtags(listing: Listing): Etags {
    const etags: Etags = new Map();
    for (const [key, { etag }] of listing) if (owned(key)) etags.set(key, etag);
    return etags;
  }

  type Marker = { remote?: string; nightly?: string; at?: string };

  function readMarkerFile(): Marker {
    try {
      return JSON.parse(readFileSync(markerPath, 'utf-8')) as Marker;
    } catch {
      return {};
    }
  }

  function readMarker(): string | null {
    return readMarkerFile().remote ?? null;
  }

  function writeMarker(patch: Marker) {
    const next = { ...readMarkerFile(), ...patch, at: new Date().toISOString() };
    writeFileSync(markerPath, JSON.stringify(next, null, 2) + '\n');
  }

  /**
   * Where this computer stands against `listing` (a bucket listing the
   * caller already has). Finding them equal moves the marker up, so a
   * computer that's in step with live remembers it.
   */
  function stateOf(listing: Listing): { state: SyncState; local: string; remote: string } {
    const local = digest(localEtags());
    const remote = digest(remoteEtags(listing));
    const state = classify(local, remote, readMarker());
    if (state === 'synced') writeMarker({ remote });
    return { state, local, remote };
  }

  /**
   * Whether the files here have moved since they last matched live: the
   * local half of stateOf, needing no bucket listing, so it's cheap
   * enough to ask after every save. False with no marker yet, where
   * nothing has matched and the sync key already says so.
   */
  function hasLocalEdits(): boolean {
    const marker = readMarker();
    return marker !== null && digest(localEtags()) !== marker;
  }

  /**
   * Live has moved since this computer last matched it, and doesn't
   * match it now: a publish from here would overwrite another
   * computer's work.
   */
  function publishWouldOverwrite(listing: Listing): boolean {
    const { state } = stateOf(listing);
    return state === 'behind' || state === 'diverged';
  }

  /**
   * What R2 holds after a publish: `listing` (from before it) with the
   * uploads and removals that went through. After a clean publish that's
   * exactly what's here; after one that failed partway it isn't, and
   * the marker has to say what R2 really holds, or the files that did
   * go up read as another computer's publish.
   */
  function markPublished(listing: Listing, uploaded: string[], removed: string[]) {
    const etags = remoteEtags(listing);
    const local = localEtags();
    for (const key of uploaded) {
      const etag = local.get(key);
      if (etag !== undefined) etags.set(key, etag);
    }
    for (const key of removed) etags.delete(key);
    writeMarker({ remote: digest(etags) });
  }

  /**
   * The same pull as `npm run pull-data`, then the one thing it doesn't
   * do: remove override files live no longer has. Clearing a game's last
   * mark deletes its file, and Publish deletes it from the bucket; left
   * here, the next publish from this computer would bring the mark back.
   * Only after a pull that succeeded, from a listing that succeeded, so
   * a failed request can't read as "everything was cleared".
   */
  async function pull(listObjects: (prefix: string) => Promise<Listing>): Promise<string> {
    const output = await new Promise<string>((done, fail) => {
      execFile(process.execPath, ['scripts/r2-pull.mjs'], { cwd: root }, (err, stdout, stderr) => {
        if (err) fail(new Error(stderr.trim() || err.message));
        else done(stdout.trim());
      });
    });
    const listing = await listObjects('data/');
    for (const [key, path] of localOverrides()) {
      if (!listing.has(key)) unlinkSync(path);
    }
    writeMarker({ remote: digest(remoteEtags(listing)), nightly: nightlyStamp(listing) });
    return output;
  }

  /**
   * Bring the nightly's files here up to live, if a nightly has landed
   * since the last time this computer took one. Returns how many files
   * came down.
   *
   * Measured against the stamp of the last nightly taken, not against
   * the local files: a leaderboard.json built here to try a change to
   * build-leaderboard.mjs differs from live too, and shouldn't be
   * replaced on the next refresh, only when there's a newer nightly.
   *
   * The nightly built its leaderboard and By Year from live's
   * game-links.json. If the one here differs (a same-game call or a
   * carryover not published yet), they're rebuilt from it, or the call
   * would vanish from both views while the Copies tab still shows it.
   */
  function refreshNightly(listing: Listing, getObject: (key: string) => Promise<Buffer | null>): Promise<number> {
    const stamp = nightlyStamp(listing);
    if (readMarkerFile().nightly === stamp) return Promise.resolve(0);
    nightlyInFlight ??= (async () => {
      const pathOf = (key: string) => resolve(root, 'public', key);
      const changed = nightlyChanges(listing, (key) => {
        const path = pathOf(key);
        return existsSync(path) ? etagOf(readFileSync(path)) : null;
      });
      for (const key of changed) {
        const body = await getObject(key);
        if (body === null) throw new Error(`${key} listed but missing`);
        const dest = pathOf(key);
        mkdirSync(dirname(dest), { recursive: true });
        // Temp-and-rename, as r2-pull.mjs: a half-written file would
        // pass for current next time only if the stamp moved, but a
        // half-written leaderboard.json breaks the page now.
        writeFileSync(`${dest}.tmp`, body);
        renameSync(`${dest}.tmp`, dest);
      }
      const linksKey = `${OVERRIDES_PREFIX}game-links.json`;
      const linksPath = resolve(overridesDir, 'game-links.json');
      const localLinks = existsSync(linksPath) ? etagOf(readFileSync(linksPath)) : null;
      if (localLinks !== (listing.get(linksKey)?.etag ?? null)) await rebuildLinkedViews(root);
      // Only once every file is down and rebuilt: a failure partway
      // leaves the stamp behind, so the next check tries again.
      writeMarker({ nightly: stamp });
      return changed.length;
    })().finally(() => {
      nightlyInFlight = null;
    });
    return nightlyInFlight;
  }

  return { stateOf, hasLocalEdits, publishWouldOverwrite, markPublished, pull, refreshNightly };
}
