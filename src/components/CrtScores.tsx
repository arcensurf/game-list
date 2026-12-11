import type React from 'react';
import type { PlatformStat } from '../hooks/useGames';
import { getLightColor } from '../utils/platformColors';

// An arcade table runs to about ten names. Past that it pages, and each
// visit from the demo shows the next page, so the whole table is seen
// over a few rounds without any one screen getting crowded.
const MAX_ROWS = 10;

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH';
  return `${n}${suffix}`;
}

/**
 * The demo's high-score screen: games beaten on each platform, ranked,
 * in the set's own type. It comes up between demo games (useMonitor), the
 * way an idle cabinet slots its score table between rounds of the demo.
 */
export default function CrtScores({
  stats,
  turn,
  held = false,
}: {
  stats: PlatformStat[];
  turn: number;
  /** Already on screen (the copy held through a change), so no typing in. */
  held?: boolean;
}) {
  const pages = Math.ceil(stats.length / MAX_ROWS);
  // Even pages rather than full ones and a stub: 26 platforms read as
  // 9 / 9 / 8, not 10 / 10 / 6.
  const perPage = Math.ceil(stats.length / pages);
  const page = turn % pages;
  const rows = stats.slice(page * perPage, (page + 1) * perPage);
  // Padded to the leader's width, so the column lines up like a score
  // table's and a 7 sits under a 37 as 07.
  const width = String(stats[0]?.count ?? 0).length;

  return (
    <div className={`crt-scores${held ? ' crt-scores--held' : ''}`}>
      <p className="crt-scores-title">HIGH SCORES</p>
      <p className="crt-scores-sub">GAMES BEATEN</p>
      <ol className="crt-scores-table">
        {rows.map(({ platform, count }, i) => (
          <li
            key={platform}
            className="crt-scores-row"
            style={{ ['--row' as string]: i } as React.CSSProperties}
          >
            <span className="crt-scores-rank">{ordinal(page * perPage + i + 1)}</span>
            <span className="crt-scores-name" style={{ color: getLightColor(platform) }}>
              {platform.toUpperCase()}
            </span>
            <span className="crt-scores-count">{String(count).padStart(width, '0')}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
