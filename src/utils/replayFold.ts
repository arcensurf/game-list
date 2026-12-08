// Kept apart from the dev API (dev-api-plugin.ts) so it can be tested:
// it's the one step there that deletes an entry on the strength of a
// link, and a mistake in it eats a game.

type Entry = { title: string; [key: string]: unknown };

const TRACKING_IDS = ['steamAppId', 'psnNpCommId', 'xboxTitleId', 'ffxivLodestoneId'] as const;

/**
 * Folds a beaten replay into the game it replays: its platforms join the
 * original's, any tracking ID the original lacks is carried over (so the
 * new playthrough's achievements land on it), and the replay's own entry
 * (and its cover record) goes. The original keeps its beaten date: a
 * replay is a new platform for a game already finished, not a new finish.
 *
 * Returns the original's title, or null, changing nothing, when there's
 * nothing to fold into: no link, or the original is gone or not beaten.
 */
export function foldReplay(
  games: Entry[],
  replay: Entry,
  covers: Record<string, unknown> | null,
): string | null {
  const original = games.find(
    (g) => g !== replay && g.title === replay.replayOf && g.status !== 'backlog',
  );
  if (!original) return null;
  const platforms = original.platforms as string[];
  for (const p of replay.platforms as string[]) if (!platforms.includes(p)) platforms.push(p);
  for (const id of TRACKING_IDS) if (original[id] == null && replay[id] != null) original[id] = replay[id];
  games.splice(games.indexOf(replay), 1);
  if (covers) delete covers[replay.title];
  return original.title;
}
