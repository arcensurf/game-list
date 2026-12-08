import type { GameWithCover } from '../types/game';
import BacklogBill, { ComingSoon, Someday } from './BacklogBill';
import { splitBacklog } from '../utils/backlogQueue';

function byTitle(a: GameWithCover, b: GameWithCover): number {
  const norm = (t: string) => t.replace(/^the\s+/i, '').toLowerCase();
  return norm(a.title).localeCompare(norm(b.title));
}

// Lineup entries are single-platform in practice: it's a list of things
// to play, so it records the copy you'd actually play. A multi-platform
// entry files under the first platform listed. Biggest platform first,
// matching how the stats view ranks them, then by title.
function inShelfOrder(games: GameWithCover[]): GameWithCover[] {
  const map = new Map<string, GameWithCover[]>();
  for (const game of games) {
    const key = game.platforms[0] ?? 'Other';
    map.set(key, [...(map.get(key) ?? []), game]);
  }
  return Array.from(map.entries())
    .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b))
    .flatMap(([, list]) => list.sort(byTitle));
}

export default function BacklogList({ games }: { games: GameWithCover[] }) {
  if (games.length === 0) {
    return <p className="backlog-empty">No games in the lineup.</p>;
  }

  // The queued games are on the bill and the unreleased ones on Coming
  // soon, so Someday holds the rest.
  const { queue, upcoming, rest } = splitBacklog(games);

  return (
    <div className="backlog-manifest">
      <BacklogBill queue={queue} />
      <ComingSoon games={upcoming} />
      <Someday games={inShelfOrder(rest)} label={queue.length > 0 || upcoming.length > 0} />
    </div>
  );
}
