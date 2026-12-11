import { Fragment, useId, useLayoutEffect, useRef } from 'react';
import type { GameWithCover } from '../types/game';
import { daysOnBacklog } from '../utils/backlogAge';
import { daysUntil, formatRelease, waitingSince } from '../utils/releaseDate';
import { billedTitle, lineupMark } from '../utils/lineupLink';
import { fitToWidth } from '../utils/fitToWidth';
import { stackTitle } from '../utils/backlogQueue';
import { PLATFORM_COLORS, getLightColor } from '../utils/platformColors';
import { useArtInks, useArtTones } from '../utils/artInk';
import { RISO_INKS, hasHue, oklab, risoByNearness, risoComplement } from '../utils/risoInk';

// Line sizes, in px. Each act fills the width of its block, but a short
// support name filling it would print bigger than a long headliner, so
// support is also held under a share of whatever size the headliner got.
const HEADLINER = { min: 30, max: 88, ofWidth: 0.15 };
const SUPPORT = { min: 20, max: 52, ofHeadliner: 0.6 };
const OPENER = { min: 14, max: 28, ofHeadliner: 0.34 };

// How many acts each printed tier bills: four "with" the headliner in a
// grid, then a row of three openers, before the rest go to plain type.
const SUPPORT_ACTS = 4;
const OPENER_ACTS = 3;

// An act's colours, the same as its platform's everywhere else in the
// app (PC and anything unbranded are grey): --ink, for the highlights of
// its art, and --ink-light, made to read on dark ground, for type on the
// page itself. An act with art prints in the cover's own colour where it
// has one (`art`, from useArtInk).
function inkOf(platform: string | undefined, art?: string | null): string {
  return art ?? ((platform && PLATFORM_COLORS[platform]) || '#6b7280');
}

function inkStyle(platform: string | undefined, art?: string | null, ink = inkOf(platform, art)): React.CSSProperties {
  return {
    ['--ink' as string]: ink,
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

// The bill's two inks: the act's own, snapped to a drum ink, and the
// cream its type is set in, for the highlights.
const CREAM = '#f4ead2';

// How each plate takes up the cover's (levelled) tones: the act's ink
// from the lower mids up, the cream only in the highlights and never
// solid, so the ink always shows through it. A smoothstep from `from` to
// `to`, scaled to `max`.
const PLATES = {
  ink: { from: 0.16, to: 0.7, max: 1 },
  cream: { from: 0.68, to: 1, max: 0.65 },
};

function plateTable(tones: number[], p: { from: number; to: number; max: number }): string {
  return tones
    .map((t) => {
      const x = Math.min(1, Math.max(0, (t - p.from) / (p.to - p.from)));
      return (x * x * (3 - 2 * x) * p.max).toFixed(3);
    })
    .join(' ');
}

// A printed act's colours: its drum ink, and a second drum opposite it,
// that its name is set on (backlog.css).
function printStyle(platform: string | undefined, ink: string): React.CSSProperties {
  const second = risoComplement(ink);
  return {
    ...inkStyle(platform, null, ink),
    ['--ink-2' as string]: second,
    // The name in stock on a light drum, cream on a dark one.
    ['--on-ink-2' as string]: oklab(second)[0] > 0.66 ? 'var(--shade)' : 'var(--cream)',
  } as React.CSSProperties;
}

// A printed act's ink: its cover's colour snapped to the nearest drum
// ink. A grey cover has none to give, and its platform's colour is grey
// too for PC and the like, so it's dealt a drum ink by its title instead: a fixed
// pick, not a colour it doesn't have.
function actInks(game: GameWithCover | undefined, art: string | null): string[] {
  if (art) return risoByNearness(art);
  const platform = game?.platforms[0];
  const own = platform ? PLATFORM_COLORS[platform] : undefined;
  if (own && hasHue(own)) return risoByNearness(own);
  const inks = Object.values(RISO_INKS);
  const start = titleHash(game?.title ?? '') % inks.length;
  return [...inks.slice(start), ...inks.slice(0, start)];
}

/**
 * The billed acts' inks, one drum each: the headliner takes its nearest,
 * and each act after it its nearest that isn't already loaded, the way a
 * print run wouldn't print every act off the one drum. A colour picked
 * off the cover can be close to another's (three blue covers in a row),
 * and the bill reads flat when they all print alike.
 */
function useBilledInks(acts: GameWithCover[]): string[] {
  const arts = useArtInks(acts.map((g) => g.coverUrl ?? null));
  const taken = new Set<string>();
  return acts.map((game, i) => {
    const ink = actInks(game, arts[i]).find((k) => !taken.has(k)) ?? RISO_INKS.blue;
    taken.add(ink);
    return ink;
  });
}

// How light the art's ink may print. A light drum (apricot, gold) over
// most of a bright cover's block is loud where a dark one over the same
// cover reads as a moody field, so a light ink is laid thinner on the
// art, mixed toward the stock until it's no lighter than this (OKLab
// lightness, where the mix is exact). Its name slab keeps it full.
const PLATE_MAX_L = 0.6;
const STOCK_L = oklab('#120d0a')[0];

function plateInk(ink: string): string {
  const L = oklab(ink)[0];
  if (L <= PLATE_MAX_L) return ink;
  const keep = ((PLATE_MAX_L - STOCK_L) / (L - STOCK_L)) * 100;
  return `color-mix(in oklab, ${ink} ${keep.toFixed(1)}%, #120d0a)`;
}

// A small stable number from a title, so each act's grain and the way
// its cream plate sits off register are its own and don't change on
// reload.
function titleHash(title: string): number {
  let h = 2166136261;
  for (let i = 0; i < title.length; i++) h = Math.imul(h ^ title.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * One plate: where its coverage (alpha, from the levelled cover) beats a
 * field of fine noise, it prints solid. That's a stochastic screen, the
 * grain a riso drum leaves, rather than dots in rows. The grain is
 * fine, finer than the eye picks out as texture at a glance, so it
 * carries the cover's in-between tones without reading as TV static,
 * and it's scaled by the cover's detail (Detail, below), so smooth parts
 * print as flat ink.
 */
function Plate({ name, table, color, seed, dx = 0, dy = 0 }: {
  name: string;
  table: string;
  color: string;
  seed: number;
  dx?: number;
  dy?: number;
}) {
  return (
    <>
      <feComponentTransfer in="lum" result={`${name}-cover`}>
        <feFuncA type="table" tableValues={table} />
      </feComponentTransfer>
      <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves={2} seed={seed} result={`${name}-turb`} />
      <feColorMatrix
        in={`${name}-turb`}
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.2 0 0 0 -0.1"
        result={`${name}-turb-a`}
      />
      {/* Grain only as strong as the cover's detail there: 0.5 + (noise − 0.5) × detail. */}
      <feComposite
        in={`${name}-turb-a`}
        in2="detail"
        operator="arithmetic"
        k1={1}
        k3={-0.5}
        k4={0.5}
        result={`${name}-noise`}
      />
      <feComposite in={`${name}-cover`} in2={`${name}-noise`} operator="arithmetic" k2={1} k3={-1} k4={0.5} />
      <feComponentTransfer result={`${name}-mask`}>
        <feFuncA type="discrete" tableValues="0 1" />
      </feComponentTransfer>
      <feFlood style={{ floodColor: color }} />
      <feComposite in2={`${name}-mask`} operator="in" />
      <feOffset dx={dx} dy={dy} result={name} />
    </>
  );
}

/**
 * How much detail the cover has at each point, as alpha: how far it
 * strays from a blurred copy of itself, either way, turned up and then
 * smoothed so it changes over regions rather than pixel to pixel. The
 * plates scale their grain by it: a sleeve's folds are carried by grain,
 * but a smooth backdrop has nothing for grain to carry, and grained, it
 * reads as random noise. There it prints at under half strength
 * instead: enough tooth to stay printed, not enough to read as static.
 */
function Detail() {
  return (
    <>
      <feGaussianBlur in="lum" stdDeviation={3} result="lum-blur" />
      <feComposite in="lum" in2="lum-blur" operator="arithmetic" k2={1} k3={-1} k4={0.5} />
      <feComponentTransfer>
        <feFuncA type="table" tableValues="1 0 1" />
      </feComponentTransfer>
      <feComponentTransfer>
        <feFuncA type="linear" slope={6} intercept={0.45} />
      </feComponentTransfer>
      <feGaussianBlur stdDeviation={2} result="detail" />
    </>
  );
}

/**
 * An act's cover art, printed riso-style in two inks on the bill's dark
 * stock: its own colour (snapped to a drum ink, utils/risoInk.ts) and the
 * cream of its type. Box art is full of its own lettering; softened and
 * broken into grain, it stops fighting the bill's. Each cover is levelled
 * first (utils/artInk.ts), so a white cover and a murky one both print
 * across both plates. Cropped to whatever shape the block is, so it reads
 * as the bill's picture rather than as a cover. A game with no cover
 * just gets the stock; the art fades in once its cover's been read.
 */
function Art({ game, ink, soft }: { game: GameWithCover; ink: string; soft: number }) {
  const tones = useArtTones(game.coverUrl);
  const id = `print-${useId().replace(/:/g, '')}`;
  const h = titleHash(game.title);
  // Off register by a pixel or two, each act its own way.
  const angle = ((h % 360) * Math.PI) / 180;
  const off = 1 + ((h >> 9) % 10) / 10;
  return (
    <span className="bill-art" aria-hidden>
      {game.coverUrl && (
        <>
          {tones && (
            <svg className="bill-print" width="0" height="0">
              <filter id={id} x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
                <feGaussianBlur in="SourceGraphic" stdDeviation={soft} />
                <feColorMatrix type="luminanceToAlpha" result="lum" />
                <Detail />
                <Plate name="ink" table={plateTable(tones, PLATES.ink)} color={plateInk(ink)} seed={h % 997} />
                <Plate
                  name="cream"
                  table={plateTable(tones, PLATES.cream)}
                  color={CREAM}
                  seed={(h >> 10) % 997}
                  dx={Math.cos(angle) * off}
                  dy={Math.sin(angle) * off}
                />
                <feMerge>
                  <feMergeNode in="ink" />
                  <feMergeNode in="cream" />
                </feMerge>
              </filter>
            </svg>
          )}
          <img
            src={game.coverUrl}
            alt=""
            className={tones ? 'is-printed' : undefined}
            style={tones ? { filter: `url(#${id})` } : undefined}
          />
        </>
      )}
    </span>
  );
}

/**
 * A "with" act, or a "plus" opener in the smaller row under them: a
 * block of its own art, its name fitted across it.
 */
function SupportAct({ game, ink, tier }: { game: GameWithCover; ink: string; tier: 'support' | 'opener' }) {
  return (
    <article className={`bill-act bill-act--${tier}`} style={printStyle(game.platforms[0], ink)}>
      <Art game={game} ink={ink} soft={0.6} />
      <p className="bill-support-title" data-fit={tier}>
        <span className="fit-line-text">{billedTitle(game)}</span>
      </p>
      {/* Openers are too small to carry billing details: just the name. */}
      {tier === 'support' && (
        <p className="bill-meta">
          <Mark game={game} />
          {game.extraOf && <span>{game.extraOf}</span>}
          <span>{game.platforms[0]}</span>
        </p>
      )}
    </article>
  );
}

/**
 * The lineup's queue billed like a show: the headliner on a band of its
 * own art across the top, the next four "with" it in blocks of theirs,
 * three more "plus" in a row of smaller ones, and the rest "and" in plain
 * type underneath. Not posters, just a
 * poster's billing: the order and the words do the work, with colour
 * from each act's platform. Size is what says who's first, so the view
 * stays type-led: no rank numbers, nothing the leaderboard's figures
 * could be mistaken for.
 */
export default function BacklogBill({ queue }: { queue: GameWithCover[] }) {
  const billRef = useRef<HTMLElement>(null);
  // Printed acts take a drum ink each, type shadow and all.
  const [headInk, ...supportInks] = useBilledInks(queue.slice(0, 1 + SUPPORT_ACTS + OPENER_ACTS));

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
          // A short last line ("EDITION") would fill a phone's width at a
          // size meant for a desktop: held to a share of the bill's width.
          const max = Math.min(HEADLINER.max, bill.clientWidth * HEADLINER.ofWidth);
          headPx = Math.min(headPx, fitToWidth(box, text, HEADLINER.min, max));
        } else {
          const tier = box.dataset.fit === 'opener' ? OPENER : SUPPORT;
          const cap = Math.max(tier.min, Math.min(tier.max, headPx * tier.ofHeadliner));
          fitToWidth(box, text, tier.min, cap);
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
  const support = others.slice(0, SUPPORT_ACTS);
  const openers = others.slice(SUPPORT_ACTS, SUPPORT_ACTS + OPENER_ACTS);
  const undercard = others.slice(SUPPORT_ACTS + OPENER_ACTS);
  const since = waitingSince(headliner.addedAt, headliner.releaseDate);
  const days = daysOnBacklog(since);
  // The bill's "venues": every platform on it, in billing order.
  const platforms = [...new Set(queue.flatMap((g) => g.platforms))];

  return (
    <section ref={billRef} className="bill" aria-label="Up next">
      <article className="bill-act bill-act--headliner" style={printStyle(headliner.platforms[0], headInk)}>
        <Art game={headliner} ink={headInk} soft={1} />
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
            {support.map((game, i) => (
              <SupportAct key={game.title} game={game} ink={supportInks[i]} tier="support" />
            ))}
          </div>
        </>
      )}

      {openers.length > 0 && (
        <>
          <p className="bill-joiner">plus</p>
          <div className="bill-openers">
            {openers.map((game, i) => (
              <SupportAct key={game.title} game={game} ink={supportInks[SUPPORT_ACTS + i]} tier="opener" />
            ))}
          </div>
        </>
      )}

      {undercard.length > 0 && (
        <>
          <p className="bill-joiner">and</p>
          <p className="bill-undercard">
            {/* Each dot rides on the end of its name, so a line never
                starts with one. */}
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
