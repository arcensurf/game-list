import { DATA_BASE } from './dataBase';
import { shardKey, type ShardPlatform } from '../hooks/useAchievementList';
import { PLATFORM_LABELS } from './leaderboardFormat';
import { normalizeTitle } from './achievementMatch';

export interface GameLinkMember {
  platform: ShardPlatform;
  id: string;
}

/** `[keyA, keyB]`, each `platform/id`, sorted — matches the file on disk. */
export type GameLinkPair = [string, string];

export interface GameLinks {
  /** Pairs you've said are the same game. */
  merges: GameLinkPair[];
  /** Pairs you've said are separate, however alike the titles. */
  splits: GameLinkPair[];
  /** Pairs of one game's copies that share achievements (By Year counts each once). */
  carryover: GameLinkPair[];
}

export type GameLinkAction = 'merge' | 'split' | 'carryover' | 'uncarryover' | null;

export const EMPTY_LINKS: GameLinks = { merges: [], splits: [], carryover: [] };

export const gameLinkKey = (m: GameLinkMember) => shardKey(m.platform, m.id);

export function memberFromKey(key: string): GameLinkMember {
  const [platform, ...rest] = key.split('/');
  return { platform: platform as ShardPlatform, id: rest.join('/') };
}

/**
 * Every call about which copies are the same game, and which of a
 * game's copies share achievements (see readGameLinks in
 * scripts/build-leaderboard.mjs). A plain static fetch, same as
 * bannedGames.ts's loadBannedGames — no dev API needed to read it, only
 * to write it.
 */
export async function loadGameLinks(): Promise<GameLinks> {
  return fetch(`${DATA_BASE}data/overrides/game-links.json?t=${Date.now()}`)
    .then((res) => (res.ok ? (res.json() as Promise<Partial<GameLinks>>) : null))
    .then((data) => ({
      merges: data?.merges ?? [],
      splits: data?.splits ?? [],
      carryover: data?.carryover ?? [],
    }))
    .catch(() => EMPTY_LINKS);
}

// Fired once a save's local rebuild has written new leaderboard and
// timeline files, so the views holding the old ones fetch again.
export const LINKS_REBUILT = 'game-links-rebuilt';
/**
 * Fired after every save, rebuilt or not: game-links.json changed
 * either way, and the Copies tab reads it (and groups live) rather than
 * the built files, so it must never act on the calls from before.
 */
export const LINKS_SAVED = 'game-links-saved';

/**
 * Change what two copies are to each other, then let the dev server
 * rebuild the leaderboard and By Year. merge = same game, split =
 * separate, null = back to title matching; carryover / uncarryover =
 * share achievements or not. Either way round. Dev-only, like every
 * write path here.
 */
export async function saveGameLink(
  a: GameLinkMember,
  b: GameLinkMember,
  action: GameLinkAction,
): Promise<GameLinks & { rebuildError: string | null }> {
  const res = await fetch('/api/game-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ a, b, action }),
  });
  if (!res.ok) {
    throw new Error((await res.json().catch(() => ({}))).error ?? 'Failed to save link');
  }
  const result = (await res.json()) as GameLinks & { rebuildError: string | null };
  window.dispatchEvent(new Event(LINKS_SAVED));
  if (!result.rebuildError) window.dispatchEvent(new Event(LINKS_REBUILT));
  return result;
}

/** One pair's change, saved in order with the rest of an action's. */
export type LinkOp = [GameLinkMember, GameLinkMember, GameLinkAction];

/**
 * Merge `added` into `into`'s group. Joining the two groups means any
 * old "not the same" call across them goes too: the merge would win
 * anyway, and the leftover would only be a contradiction in the list of
 * calls. `here` and `there` are every copy key on each side.
 */
export function addCopyOps(
  links: GameLinks,
  into: GameLinkMember,
  added: GameLinkMember,
  here: Set<string>,
  there: Set<string>,
): LinkOp[] {
  const stale = links.splits
    .filter(([x, y]) => (here.has(x) && there.has(y)) || (here.has(y) && there.has(x)))
    .map(([x, y]): LinkOp => [memberFromKey(x), memberFromKey(y), null]);
  return [...stale, [into, added, 'merge']];
}

type Titled = GameLinkMember & { title: string };

const pairWith = (key: string, others: Set<string>) => ([x, y]: GameLinkPair) =>
  (x === key && others.has(y)) || (y === key && others.has(x));

/** Whether you've said `key` is the same game as one of `others`. */
export function saidSame(links: GameLinks, key: string, others: string[]): boolean {
  return links.merges.some(pairWith(key, new Set(others)));
}

/**
 * Take a copy out of its game. It's there because you said so, or
 * because its title matches, so: take back what you said, and mark it
 * separate from the copies whose titles match. If neither applies (it
 * joined through another copy's link), separate it from them all.
 */
export function separateOps(links: GameLinks, copy: Titled, others: Titled[]): LinkOp[] {
  const key = gameLinkKey(copy);
  const otherKeys = new Set(others.map(gameLinkKey));
  const unsay = links.merges
    .filter(pairWith(key, otherKeys))
    .map(([x, y]): LinkOp => [memberFromKey(x), memberFromKey(y), null]);
  const title = normalizeTitle(copy.title);
  const matching = others.filter((o) => normalizeTitle(o.title) === title);
  const ops: LinkOp[] = [...unsay, ...matching.map((o): LinkOp => [copy, o, 'split'])];
  return ops.length > 0 ? ops : others.map((o): LinkOp => [copy, o, 'split']);
}

/**
 * Put a separated copy back in a game: drop every "separate" between it
 * and the game's copies, and say "same" too if no title would match.
 */
export function rejoinOps(links: GameLinks, copy: Titled, members: Titled[]): LinkOp[] {
  const key = gameLinkKey(copy);
  const unsplit = links.splits
    .filter(pairWith(key, new Set(members.map(gameLinkKey))))
    .map(([x, y]): LinkOp => [memberFromKey(x), memberFromKey(y), null]);
  const title = normalizeTitle(copy.title);
  const matches = members.some((m) => normalizeTitle(m.title) === title);
  return matches ? unsplit : [...unsplit, [members[0], copy, 'merge']];
}

/** "PSN", or "PSN · Persona 5" when the title says which copy it is. */
export function copyLabel(m: { platform: string }, title?: string): string {
  const platform = PLATFORM_LABELS[m.platform as ShardPlatform] ?? m.platform;
  return title ? `${platform} · ${title}` : platform;
}
