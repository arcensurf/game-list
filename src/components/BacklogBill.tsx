import { Fragment, useLayoutEffect, useRef } from 'react';
import type { GameWithCover } from '../types/game';
import { daysOnBacklog } from '../utils/backlogAge';
import { daysUntil, formatRelease, waitingSince } from '../utils/releaseDate';
import { billedTitle, lineupMark } from '../utils/lineupLink';
import { fitToWidth } from '../utils/fitToWidth';
import { stackTitle } from '../utils/backlogQueue';
import { PLATFORM_COLORS, getLightColor } from '../utils/platformColors';
import { useArtInk } from '../utils/artInk';

// Line sizes, in px. Each act fills the width of its block, but a short
// support name filling it would print bigger than a long headliner, so
// support is also held under a share of whatever size the headliner got.
const HEADLINER = { min: 30, max: 150 };
const SUPPORT = { min: 20, max: 64, ofHeadliner: 0.55 };

// An act's colours, the same as its platform's everywhere else in the
// app (PC and anything unbranded are grey): --ink, for the highlights of
// its art, and --ink-light, made to read on dark ground, for type on the
// page itself. An act with art prints in the cover's own colour where it
// has one (`art`, from useArtInk).
function inkStyle(platform: string | undefined, art?: string | null): React.CSSProperties {
  return {
    ['--ink' as string]: art ?? ((platform && PLATFORM_COLORS[platform]) || '#6b7280'),
    ['--ink-light' as string]: getLightColor(platform ?? ''),
  } as React.CSSProperties;
}

/**
 * The tag on a linked entry: "Encore" on a replay, billed the way a
 * returning act is; an extra's group ("Expansion", "DLC") on an extra.
 */
function Mark({ game }: { game: GameWithCover }) {
  const mark = lineupMark(game);
  if (!mark) return null;
  return (
    <span className="bill-tag" title={mark.title}>
      {mark.label}
    </span>
  );
}

/**
 * An act's cover art, printed in two tones: its shadows near-black and
 * its highlights the platform's ink (backlog.css). Cropped to whatever
 * shape the block is, so it reads as the bill's picture rather than as a
 * cover. A game with no cover just gets the ink.
 */
function Art({ game }: { game: GameWithCover }) {
  return (
    <span className="bill-art" aria-hidden>
      {game.coverUrl && <img src={game.coverUrl} alt="" />}
    </span>
  );
}

/** A "with" act: a block of its own art, its name fitted across it. */
function SupportAct({ game }: { game: GameWithCover }) {
  const ink = useArtInk(game.coverUrl);
  return (
    <article className="bill-act bill-act--support" style={inkStyle(game.platforms[0], ink)}>
      <Art game={game} />
      <p className="bill-support-title" data-fit="support">
        <span className="fit-line-text">{billedTitle(game)}</span>
      </p>
      <p className="bill-meta">
        <Mark game={game} />
        {game.extraOf && <span>{game.extraOf}</span>}
        <span>{game.platforms[0]}</span>
      </p>
    </article>
  );
}

/**
 * The lineup's queue billed like a show: the headliner on a band of its
 * own art across the top, the next two "with" it in blocks of theirs,
 * and the rest "and" in plain type underneath. Not posters, just a
 * poster's billing: the order and the words do the work, with colour
 * from each act's platform. Size is what says who's first, so the view
 * stays type-led: no rank numbers, nothing the leaderboard's figures
 * could be mistaken for.
 */
export default function BacklogBill({ queue }: { queue: GameWithCover[] }) {
  const billRef = useRef<HTMLElement>(null);
  const headInk = useArtInk(queue[0]?.coverUrl ?? null);

  // Sized together, headliner first, so support knows what to stay
  // under. Re-run on resize, and once the display face has loaded: its
  // widths are nothing like the fallback's.
  useLayoutEffect(() => {
    const bill = billRef.current;
    if (!bill) return;
    const fit = () => {
      const lines = bill.querySelectorAll<HTMLElement>('[data-fit]');
      // Support stays under the smallest of the headliner's lines.
      let headPx = Infinity;
      lines.forEach((box) => {
        const text = box.firstElementChild as HTMLElement | null;
        if (!text) return;
        if (box.dataset.fit === 'headliner') {
          headPx = Math.min(headPx, fitToWidth(box, text, HEADLINER.min, HEADLINER.max));
        } else {
          const cap = Math.max(SUPPORT.min, Math.min(SUPPORT.max, headPx * SUPPORT.ofHeadliner));
          fitToWidth(box, text, SUPPORT.min, cap);
        }
      });
    };
    fit();
    document.fonts?.ready.then(fit);
    const observer = new ResizeObserver(fit);
    observer.observe(bill);
    return () => observer.disconnect();
  }, [queue]);

  const [headliner, ...others] = queue;
  if (!headliner) return null;
  const support = others.slice(0, 2);
  const undercard = others.slice(2);
  const since = waitingSince(headliner.addedAt, headliner.releaseDate);
  const days = daysOnBacklog(since);
  // The bill's "venues": every platform on it, in billing order.
  const platforms = [...new Set(queue.flatMap((g) => g.platforms))];

  return (
    <section ref={billRef} className="bill" aria-label="Up next">
      <article className="bill-act bill-act--headliner" style={inkStyle(headliner.platforms[0], headInk)}>
        <Art game={headliner} />
        <p className="bill-presents">The lineup presents</p>
        {/* Stacked a few words to a line, each line stretched to the
            band: a headliner's name filling the top of the bill. */}
        <h2 className="bill-headliner" aria-label={billedTitle(headliner)}>
          {stackTitle(billedTitle(headliner)).map((line) => (
            <span key={line} className="bill-headliner-line" data-fit="headliner" aria-hidden>
              <span className="fit-line-text">{line}</span>
            </span>
          ))}
        </h2>
        <div className="bill-foot">
          <p className="bill-meta">
            {headliner.subtitle && <span>{headliner.subtitle}</span>}
            <Mark game={headliner} />
            {/* An extra's own name rarely says what it's for. */}
            {headliner.extraOf && <span>{headliner.extraOf}</span>}
            <span>{headliner.platforms.join(' · ')}</span>
          </p>
          {/* How long it's been in the lineup (not "waiting": it may
              well be started already). */}
          {days !== null && (
            <p
              className="bill-days"
              title={since === headliner.addedAt ? `Added ${since}` : `Out ${since}`}
            >
              <span className="bill-days-figure">{days}</span>
              <span className="bill-days-label">{days === 1 ? 'day' : 'days'} in the lineup</span>
            </p>
          )}
        </div>
      </article>

      {support.length > 0 && (
        <>
          <p className="bill-joiner">with</p>
          <div className="bill-support">
            {support.map((game) => (
              <SupportAct key={game.title} game={game} />
            ))}
          </div>
        </>
      )}

      {undercard.length > 0 && (
        <>
          <p className="bill-joiner">and</p>
          <p className="bill-undercard">
            {/* Each name holds together, its dot riding on its end; the
                plain space after the dot is where a line can break. */}
            {undercard.map((game, i) => (
              <Fragment key={game.title}>
                <span className="bill-name" style={inkStyle(game.platforms[0])}>
                  {billedTitle(game)}
                  <Mark game={game} />
                  {i < undercard.length - 1 && <span className="bill-dot">{' ·'}</span>}
                </span>
                {i < undercard.length - 1 && ' '}
              </Fragment>
            ))}
          </p>
        </>
      )}
      <p className="bill-venues">{platforms.join(' · ')}</p>
    </section>
  );
}

/**
 * What's on the lineup but not out yet, as a tour's list of dates under
 * the bill, soonest first: the date in the act's colour, then the act.
 * A date known to the day also counts down. Each comes off on its
 * release day and joins the shelves, ready to queue.
 */
export function ComingSoon({ games }: { games: GameWithCover[] }) {
  if (games.length === 0) return null;
  return (
    <section className="bill-coming" aria-label="Coming soon">
      <p className="bill-presents">Coming soon</p>
      <ol className="bill-dates">
        {games.map((game) => {
          const days = daysUntil(game.releaseDate);
          return (
            <li key={game.title} className="bill-date-row" style={inkStyle(game.platforms[0])}>
              <span className="bill-date">{formatRelease(game.releaseDate as string)}</span>
              <span className="bill-date-act">
                {billedTitle(game)}
                <Mark game={game} />
                <span className="bill-date-venue">
                  {[game.extraOf, game.platforms[0]].filter(Boolean).join(' · ')}
                </span>
              </span>
              {days !== null && (
                <span className="bill-date-countdown">{days === 1 ? 'Tomorrow' : `${days} days`}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Everything on the lineup that isn't queued or still to come out, the
 * quietest part of the bill: one line each, the platform where Coming
 * soon has its date, then the act, then how long it's been in the
 * lineup. Arrives already in shelf order (BacklogList), so a platform's
 * games run together: its name is printed once, on the first of them.
 */
export function Someday({ games, label }: { games: GameWithCover[]; label: boolean }) {
  if (games.length === 0) return null;
  return (
    <section className="bill-coming bill-someday" aria-label="Someday">
      {label && <p className="bill-presents">Someday</p>}
      <ul className="bill-dates">
        {games.map((game, i) => {
          const days = daysOnBacklog(waitingSince(game.addedAt, game.releaseDate));
          const platform = game.platforms.join(' · ') || '—';
          const runStart = i === 0 || (games[i - 1].platforms.join(' · ') || '—') !== platform;
          // An extra names the game it's for: "Evercold" alone says little.
          const aside = [game.extraOf, game.subtitle].filter(Boolean).join(' · ');
          return (
            <li
              key={game.title}
              className={`bill-date-row bill-someday-row${runStart ? ' bill-someday-row--first' : ''}`}
              style={inkStyle(game.platforms[0])}
            >
              <span className="bill-date">{runStart ? platform : ''}</span>
              <span className="bill-date-act">
                {billedTitle(game)}
                <Mark game={game} />
                {aside && <span className="bill-someday-aside">{aside}</span>}
              </span>
              {days !== null && (
                <span className="bill-date-countdown">{days === 1 ? '1 day' : `${days} days`}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
