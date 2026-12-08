import type { Game } from '../types/game';

/**
 * How many games the queue holds. Past twenty it stops being a list of
 * what's next and turns into a second backlog, and the poster's small
 * print runs out of sheet. The dev API refuses more; the view caps it
 * too, so a hand-edited file can't overflow the bill.
 */
export const MAX_QUEUE = 20;

/**
 * The backlog split into its queue (ranked, next up first) and the rest
 * (unranked, in the order given). A rank on a game that isn't in the
 * backlog is ignored rather than trusted, so a stale one can't put a
 * beaten game on the bill.
 */
export function splitBacklog<T extends Game>(games: T[]): { queue: T[]; rest: T[] } {
  const queue: T[] = [];
  const rest: T[] = [];
  for (const g of games) {
    if (g.status === 'backlog' && typeof g.backlogRank === 'number') queue.push(g);
    else rest.push(g);
  }
  queue.sort((a, b) => (a.backlogRank as number) - (b.backlogRank as number));
  return { queue: queue.slice(0, MAX_QUEUE), rest: [...queue.slice(MAX_QUEUE), ...rest] };
}

/** `titles` with the item at `from` moved to `to`. */
export function moveTitle(titles: string[], from: number, to: number): string[] {
  const next = [...titles];
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}

/**
 * A title broken into a poster headliner's stacked lines: words packed
 * greedily up to roughly `target` characters a line, at most `maxLines`
 * (the target grows until it fits). Each line is then stretched to the
 * sheet's width, so a short line prints bigger than a long one.
 */
export function stackTitle(title: string, target = 9, maxLines = 3): string[] {
  const words = title.split(/\s+/).filter(Boolean);
  for (let t = target; ; t += 2) {
    const lines: string[] = [];
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && last.length + 1 + word.length <= t) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    if (lines.length <= maxLines) return lines;
  }
}
