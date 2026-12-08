import { memo, useEffect, useRef } from 'react';
import type { GameWithCover } from '../types/game';
import { hasNoCover, isUnmatched } from '../utils/manageFilters';
import PlatformBadge from './PlatformBadge';
import { formatRelease, isUpcoming } from '../utils/releaseDate';
import { lineupMark } from '../utils/lineupLink';

function ManageRow({
  game,
  selected,
  onSelect,
}: {
  game: GameWithCover;
  selected: boolean;
  onSelect: (title: string) => void;
}) {
  const ref = useRef<HTMLLIElement>(null);

  // Keyboard stepping moves the selection off screen; follow it, but only
  // as far as needed, so the list doesn't lurch on every key press.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const backlog = game.status === 'backlog';
  const noCover = hasNoCover(game);
  const unmatched = isUnmatched(game);

  return (
    <li
      ref={ref}
      className={`manage-row${selected ? ' manage-row--selected' : ''}`}
      aria-selected={selected}
      role="option"
      onClick={() => onSelect(game.title)}
    >
      <span className="manage-row-thumb">
        {game.coverUrl && <img src={game.coverUrl} alt="" loading="lazy" decoding="async" />}
      </span>
      <span className="manage-row-name">
        <span className="manage-row-title">{game.title}</span>
        {game.subtitle && <span className="manage-row-subtitle">{game.subtitle}</span>}
      </span>
      <span className="manage-row-platforms">
        {game.platforms.map((p) => (
          <PlatformBadge key={p} platform={p} />
        ))}
      </span>
      <span className="manage-row-flags">
        {backlog && <span className="manage-flag manage-flag--backlog">Lineup</span>}
        {backlog && game.releaseDate && isUpcoming(game.releaseDate) && (
          <span className="manage-flag manage-flag--backlog" title={`Out ${formatRelease(game.releaseDate)}`}>
            Upcoming
          </span>
        )}
        {backlog && game.replayOf && (
          <span className="manage-flag manage-flag--backlog" title={`Replay of ${game.replayOf}`}>
            Replay
          </span>
        )}
        {backlog && game.extraOf && (
          <span className="manage-flag manage-flag--backlog" title={lineupMark(game)?.title}>
            Extra
          </span>
        )}
        {game.gameOfGames && (
          <span className="manage-flag manage-flag--gog" title={game.gameOfGames}>
            ★ GoG
          </span>
        )}
        {noCover && <span className="manage-flag manage-flag--warn">No cover</span>}
        {unmatched && (
          <span
            className="manage-flag manage-flag--warn"
            title="On a tracked platform but no achievement data matched — may want an ID override"
          >
            Unmatched
          </span>
        )}
      </span>
    </li>
  );
}

// Memoised because stepping through the list re-renders the view on every
// key press, and only the two rows whose `selected` flipped need to.
//
// The PURE annotation keeps this out of the public bundle. Manage is
// dropped from production by dead-code elimination (App gates it on
// import.meta.env.DEV), but Rollup can't prove a bare memo() call is free
// of side effects, so without it this row shipped to every visitor.
export default /* @__PURE__ */ memo(ManageRow);
