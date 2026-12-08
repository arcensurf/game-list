import { Fragment, useLayoutEffect, useRef } from 'react';
import type { GameWithCover } from '../types/game';
import { daysOnBacklog } from '../utils/backlogAge';
import { daysUntil, formatRelease, waitingSince } from '../utils/releaseDate';
import { billedTitle, lineupMark } from '../utils/lineupLink';
import { fitToWidth } from '../utils/fitToWidth';
import { stackTitle } from '../utils/backlogQueue';
import { PLATFORM_COLORS } from '../utils/platformColors';

// Line sizes, in px. Each act fills the width of the sheet, but a short
// support name filling it would print bigger than a long headliner, so
// support is also held under a share of whatever size the headliner got.
const HEADLINER = { min: 30, max: 170 };
const SUPPORT = { min: 20, max: 92, ofHeadliner: 0.6 };

// Ink for a poster on paper: the platform's brand colour at full depth
// (the light variants are for dark ground). PC and the other greys have
// no brand colour and would print a dull grey, so they take burnt orange.
function inkFor(platform: string | undefined): string {
  const brand = platform ? PLATFORM_COLORS[platform] : undefined;
  return brand && brand !== '#6b7280' ? brand : '#c2410c';
}

const inkStyle = (platform: string | undefined) =>
  ({ ['--ink' as string]: inkFor(platform) }) as React.CSSProperties;

/**
 * The stamp on a linked entry: "Encore" on a replay, billed the way a
 * returning act is; an extra's group ("Expansion", "DLC") on an extra.
 */
function Mark({ game }: { game: GameWithCover }) {
  const mark = lineupMark(game);
  if (!mark) return null;
  return (
    <span className="poster-encore" title={mark.title}>
      {mark.label}
    </span>
  );
}

/** A fold in the sheet (backlog.css, Folds), across or down it. */
function Crease({ dir, at, tilt }: { dir: 'h' | 'v'; at: string; tilt: string }) {
  return (
    <span
      className={`poster-crease poster-crease--${dir}`}
      style={{ ['--at' as string]: at, rotate: tilt } as React.CSSProperties}
      aria-hidden
    />
  );
}

/**
 * The backlog's queue as posters pasted up on a wall: the headliner on a
 * big sheet of its own, the next two on a flyer pasted half over it, and
 * the rest of the queue on a strip along the bottom. Each is a printed
 * sheet: its own paper stock, one ink plus black, type stretched to the
 * width of the sheet. Size is what says who's first, so the view stays
 * type-led: no rank numbers, nothing the leaderboard's figures could be
 * mistaken for.
 */
export default function BacklogBill({ queue }: { queue: GameWithCover[] }) {
  const sheetRef = useRef<HTMLElement>(null);

  // Sized together, headliner first, so support knows what to stay
  // under. Re-run on resize, and once the display face has loaded: its
  // widths are nothing like the fallback's.
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const fit = () => {
      const lines = sheet.querySelectorAll<HTMLElement>('[data-fit]');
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
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [queue]);

  const [headliner, ...others] = queue;
  if (!headliner) return null;
  const support = others.slice(0, 2);
  const undercard = others.slice(2);
  const since = waitingSince(headliner.addedAt, headliner.releaseDate);
  const days = daysOnBacklog(since);
  // The poster's "venues": every platform on the bill, in billing order.
  const platforms = [...new Set(queue.flatMap((g) => g.platforms))];

  return (
    <section ref={sheetRef} className="backlog-wall" aria-label="Up next">
      <article className="poster poster--headliner" style={inkStyle(headliner.platforms[0])}>
        <span className="poster-paper" aria-hidden />
        {/* Folded by hand, so never quite on the halves or thirds. */}
        <Crease dir="h" at="47%" tilt="0.6deg" />
        <Crease dir="v" at="53.5%" tilt="-0.9deg" />
        <p className="poster-presents">The lineup presents</p>
        {/* Stacked a few words to a line, each line stretched to the
            sheet: a headliner's name filling the top of the poster. */}
        <h2 className="poster-headliner" aria-label={billedTitle(headliner)}>
          {stackTitle(billedTitle(headliner)).map((line) => (
            <span key={line} className="poster-headliner-line" data-fit="headliner" aria-hidden>
              <span className="fit-line-text">{line}</span>
            </span>
          ))}
        </h2>
        {headliner.subtitle && <p className="poster-subtitle">{headliner.subtitle}</p>}
        <p className="poster-meta">
          <Mark game={headliner} />
          {/* An extra's own name rarely says what it's for. */}
          {headliner.extraOf && <span>{headliner.extraOf}</span>}
          <span>{headliner.platforms.join(' · ')}</span>
        </p>
        {/* Where a gig poster prints the date: how long it's been
            waiting for its night. Bottom left, clear of the flyer pasted
            over the other corner. */}
        {days !== null && (
          <p
            className="poster-wait"
            title={since === headliner.addedAt ? `Added ${since}` : `Out ${since}`}
          >
            <span className="poster-wait-days">{days}</span>
            <span className="poster-wait-label">{days === 1 ? 'day' : 'days'} waiting</span>
          </p>
        )}
      </article>

      {support.length > 0 && (
        <article className="poster poster--support" style={inkStyle(support[0].platforms[0])}>
          <span className="poster-paper" aria-hidden />
          <Crease dir="h" at="57%" tilt="-0.8deg" />
          <p className="poster-joiner">with</p>
          {support.map((game) => (
            <div key={game.title} className="poster-act">
              <p className="poster-support" data-fit="support">
                <span className="fit-line-text">{billedTitle(game)}</span>
              </p>
              <p className="poster-act-platform">
                <Mark game={game} />
                {game.extraOf && `${game.extraOf} · `}
                {game.platforms[0]}
              </p>
            </div>
          ))}
        </article>
      )}

      {undercard.length > 0 && (
        <article className="poster poster--undercard" style={inkStyle(headliner.platforms[0])}>
          <span className="poster-paper" aria-hidden />
          <Crease dir="v" at="31%" tilt="1.2deg" />
          <Crease dir="v" at="68.5%" tilt="-0.5deg" />
          <p className="poster-joiner">and</p>
          <p className="poster-undercard">
            {/* The dot rides on the end of its name, and the plain space
                after it is where a line can break. */}
            {undercard.map((game, i) => (
              <Fragment key={game.title}>
                <span className="poster-name">
                  {billedTitle(game)}
                  <Mark game={game} />
                  {i < undercard.length - 1 && <span className="poster-dot">{'\u00a0·'}</span>}
                </span>
                {i < undercard.length - 1 && ' '}
              </Fragment>
            ))}
          </p>
          <p className="poster-venues">{platforms.join(' · ')}</p>
        </article>
      )}
    </section>
  );
}

/**
 * What's on the lineup but not out yet, as a handbill pasted under the
 * bill: a tour's dates, soonest first, the date in the ink and the act
 * after it. A date known to the day also counts down. Each comes off
 * on its release day and joins the shelves, ready to queue.
 */
export function ComingSoon({ games }: { games: GameWithCover[] }) {
  if (games.length === 0) return null;
  return (
    <section className="backlog-coming" aria-label="Coming soon">
      <article className="poster poster--coming" style={inkStyle(games[0].platforms[0])}>
        <span className="poster-paper" aria-hidden />
        <Crease dir="h" at="52%" tilt="0.7deg" />
        <p className="poster-presents">Coming soon</p>
        <ol className="poster-dates">
          {games.map((game) => {
            const days = daysUntil(game.releaseDate);
            return (
              <li key={game.title} className="poster-date-row">
                <span className="poster-date">{formatRelease(game.releaseDate as string)}</span>
                <span className="poster-date-act">
                  {billedTitle(game)}
                  <Mark game={game} />
                  <span className="poster-date-venue">
                    {[game.extraOf, game.platforms[0]].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {days !== null && (
                  <span className="poster-date-countdown">
                    {days === 1 ? 'Tomorrow' : `${days} days`}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </article>
    </section>
  );
}
