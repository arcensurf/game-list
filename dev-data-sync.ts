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
 */
import { execFile } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';

export type SyncState = 'synced' | 'behind' | 'ahead' | 'diverged';

type Listing = Map<string, { etag: string }>;
type Etags = Map<string, string>;

const OVERRIDES_PREFIX = 'data/overrides/';
const FLAT_OVERRIDES = ['banned.json', 'game-links.json'];

const owned = (key: string) =>
  key === 'data/games.json' || key === 'data/covers.json' || key.startsWith(OVERRIDES_PREFIX);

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

  function readMarker(): string | null {
    try {
      return (JSON.parse(readFileSync(markerPath, 'utf-8')) as { remote?: string }).remote ?? null;
    } catch {
      return null;
    }
  }

  function writeMarker(remote: string) {
    writeFileSync(markerPath, JSON.stringify({ remote, at: new Date().toISOString() }, null, 2) + '\n');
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
    if (state === 'synced') writeMarker(remote);
    return { state, local, remote };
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

  /** After a clean publish R2 holds exactly what's here. */
  function markPublished() {
    writeMarker(digest(localEtags()));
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
    writeMarker(digest(remoteEtags(listing)));
    return output;
  }

  return { stateOf, publishWouldOverwrite, markPublished, pull };
}
