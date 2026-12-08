import { useState } from 'react';
import type { GameWithCover } from '../types/game';
import { MAX_QUEUE, moveTitle, splitBacklog } from '../utils/backlogQueue';
import { formatRelease } from '../utils/releaseDate';

const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);

/**
 * Manage's backlog queue: the ranked games in order, to drag or step
 * up and down, and the unranked rest to add from. Every change sends
 * the whole queue (/api/backlog-rank) and shows it straight away; the
 * refetch that follows confirms it.
 */
export default function BacklogRanker({
  games,
  selectedTitle,
  onSelect,
}: {
  games: GameWithCover[];
  selectedTitle: string | null;
  onSelect: (title: string) => void;
}) {
  const { queue, upcoming, rest } = splitBacklog(games.filter((g) => g.status === 'backlog'));
  const saved = queue.map((g) => g.title);

  // The order as last sent, shown until the refetch brings it back.
  const [pending, setPending] = useState<string[] | null>(null);
  if (pending && sameOrder(pending, saved)) setPending(null);
  const order = pending ?? saved;

  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const byTitle = new Map(games.map((g) => [g.title, g]));
  const unranked = rest
    .filter((g) => !order.includes(g.title))
    .sort((a, b) => a.title.localeCompare(b.title));

  const save = async (next: string[]) => {
    setPending(next);
    try {
      const res = await fetch('/api/backlog-rank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titles: next }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? res.statusText);
      window.dispatchEvent(new Event('games-updated'));
    } catch (err) {
      setPending(null);
      alert(`Couldn't save the queue: ${(err as Error).message}`);
    }
  };

  const endDrag = () => {
    setDragFrom(null);
    setDragOver(null);
  };

  return (
    <div className="backlog-ranker">
      <h3 className="backlog-ranker-heading">
        Up next{' '}
        <span className="backlog-ranker-count">
          {order.length}/{MAX_QUEUE}
        </span>
      </h3>
      {order.length === 0 ? (
        <p className="manage-empty">Nothing lined up. Rank a game below to start the queue.</p>
      ) : (
        <ol className="backlog-ranker-list">
          {order.map((title, i) => {
            const game = byTitle.get(title);
            return (
              <li
                key={title}
                className={[
                  'backlog-ranker-row',
                  title === selectedTitle ? 'backlog-ranker-row--selected' : '',
                  dragFrom === i ? 'backlog-ranker-row--dragging' : '',
                  dragOver === i && dragFrom !== null && dragFrom !== i
                    ? dragFrom < i
                      ? 'backlog-ranker-row--drop-after'
                      : 'backlog-ranker-row--drop-before'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  setDragFrom(i);
                }}
                onDragOver={(e) => {
                  if (dragFrom === null) return;
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom !== null && dragFrom !== i) save(moveTitle(order, dragFrom, i));
                  endDrag();
                }}
                onDragEnd={endDrag}
              >
                <span className="backlog-ranker-grip" aria-hidden>
                  ⠿
                </span>
                <span className="backlog-ranker-rank">{i + 1}</span>
                <button type="button" className="backlog-ranker-title" onClick={() => onSelect(title)}>
                  {title}
                  {game && <span className="backlog-ranker-platform">{game.platforms[0]}</span>}
                </button>
                <span className="backlog-ranker-actions">
                  <button
                    type="button"
                    onClick={() => save(moveTitle(order, i, i - 1))}
                    disabled={i === 0}
                    aria-label={`Move ${title} up`}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onClick={() => save(moveTitle(order, i, i + 1))}
                    disabled={i === order.length - 1}
                    aria-label={`Move ${title} down`}
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onClick={() => save(order.filter((t) => t !== title))}
                    aria-label={`Unrank ${title}`}
                  >
                    Unrank
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {/* Not out yet, so nothing to rank: each drops into Unranked on
          its release day. */}
      {upcoming.length > 0 && (
        <>
          <h3 className="backlog-ranker-heading">
            Upcoming <span className="backlog-ranker-count">{upcoming.length}</span>
          </h3>
          <ul className="backlog-ranker-list">
            {upcoming.map((game) => (
              <li
                key={game.title}
                className={`backlog-ranker-row${game.title === selectedTitle ? ' backlog-ranker-row--selected' : ''}`}
              >
                <span />
                <span className="backlog-ranker-rank">–</span>
                <button type="button" className="backlog-ranker-title" onClick={() => onSelect(game.title)}>
                  {game.title}
                  <span className="backlog-ranker-platform">{game.platforms[0]}</span>
                </button>
                <span className="backlog-ranker-release">
                  {formatRelease(game.releaseDate as string)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="backlog-ranker-heading">
        Unranked <span className="backlog-ranker-count">{unranked.length}</span>
      </h3>
      <ul className="backlog-ranker-list">
        {unranked.map((game) => (
          <li
            key={game.title}
            className={`backlog-ranker-row${game.title === selectedTitle ? ' backlog-ranker-row--selected' : ''}`}
          >
            <span />
            <span className="backlog-ranker-rank">–</span>
            <button type="button" className="backlog-ranker-title" onClick={() => onSelect(game.title)}>
              {game.title}
              <span className="backlog-ranker-platform">{game.platforms[0]}</span>
            </button>
            <span className="backlog-ranker-actions">
              <button
                type="button"
                onClick={() => save([...order, game.title])}
                disabled={order.length >= MAX_QUEUE}
                title={order.length >= MAX_QUEUE ? `The queue is full (${MAX_QUEUE})` : undefined}
                aria-label={`Rank ${game.title} last in the queue`}
              >
                Rank
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
