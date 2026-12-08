import type React from 'react';
import type { GameWithCover } from '../types/game';
import PlatformBadge from './PlatformBadge';
import BacklogAge from './BacklogAge';
import BacklogBill, { ComingSoon } from './BacklogBill';
import SystemHeading from './SystemHeading';
import { getLightColor } from '../utils/platformColors';
import { splitBacklog } from '../utils/backlogQueue';
import { billedTitle, lineupMark } from '../utils/lineupLink';

type SystemGroup = { platform: string; games: GameWithCover[] };

function byTitle(a: GameWithCover, b: GameWithCover): number {
  const norm = (t: string) => t.replace(/^the\s+/i, '').toLowerCase();
  return norm(a.title).localeCompare(norm(b.title));
}

// Backlog entries are single-platform in practice — it's a list of
// things to play, so it records the copy you'd actually play. A
// multi-platform entry files under the first platform listed and keeps
// its badges on the band, so the others stay visible.
function groupBySystem(games: GameWithCover[]): SystemGroup[] {
  const map = new Map<string, GameWithCover[]>();
  for (const game of games) {
    const key = game.platforms[0] ?? 'Other';
    const list = map.get(key) ?? [];
    list.push(game);
    map.set(key, list);
  }
  return Array.from(map.entries())
    .map(([platform, list]) => ({ platform, games: list.sort(byTitle) }))
    // Biggest shelf first, matching how the stats view ranks platforms.
    .sort((a, b) => b.games.length - a.games.length || a.platform.localeCompare(b.platform));
}

export default function BacklogList({ games }: { games: GameWithCover[] }) {
  if (games.length === 0) {
    return (
      <p className="backlog-empty">
        No games in the lineup.
      </p>
    );
  }

  // The queued games are on the bill, so the shelves hold the rest.
  const { queue, upcoming, rest } = splitBacklog(games);
  const systems = groupBySystem(rest);
  // The entrance cascade runs down the whole page rather than restarting
  // per section, so section breaks don't stutter it.
  let bandIndex = 0;

  return (
    <div className="backlog-manifest">
      <BacklogBill queue={queue} />
      <ComingSoon games={upcoming} />
      {(queue.length > 0 || upcoming.length > 0) && rest.length > 0 && (
        <p className="backlog-someday">Someday</p>
      )}
      {/* --system-color scopes to the whole section, not just the heading,
          so the spine down the list runs in the platform's colour too
          (backlog.css maps it onto --trace-color). */}
      {systems.map((system) => (
        <section
          className="backlog-system"
          key={system.platform}
          style={{ ['--system-color' as string]: getLightColor(system.platform) } as React.CSSProperties}
        >
          <SystemHeading platform={system.platform} count={system.games.length} />
          <ul className="backlog-system-list">
            {system.games.map((game) => (
              <BacklogBand key={game.title} game={game} index={bandIndex++} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function BacklogBand({ game, index }: { game: GameWithCover; index: number }) {
  const mark = lineupMark(game);
  return (
    <li
      className="backlog-band"
      style={{ ['--band-index' as string]: index } as React.CSSProperties}
    >
      {/* The cover is a colour source here, not a subject — blurred and
          masked so each band takes its tint from its own art without
          competing with the type it sits behind. */}
      {game.coverUrl && (
        <img
          className="backlog-band-art"
          src={game.coverUrl}
          alt=""
          loading="lazy"
          aria-hidden="true"
        />
      )}
      <div className="backlog-band-name">
        <span className="backlog-band-title">
          {billedTitle(game)}
          {mark && (
            <span className="backlog-encore" title={mark.title}>
              {mark.label}
            </span>
          )}
        </span>
        {/* An extra names the game it's for: "Evercold" alone says little. */}
        {(game.subtitle || game.extraOf) && (
          <span className="backlog-band-subtitle">
            {[game.extraOf, game.subtitle].filter(Boolean).join(' · ')}
          </span>
        )}
      </div>
      {/* The section heading already names the system, so a band only
          spells its platforms out when it spans more than one. */}
      {game.platforms.length > 1 && (
        <div className="backlog-band-platforms">
          {game.platforms.map((p) => (
            <PlatformBadge key={p} platform={p} />
          ))}
        </div>
      )}
      <BacklogAge addedAt={game.addedAt} releaseDate={game.releaseDate} />
    </li>
  );
}
