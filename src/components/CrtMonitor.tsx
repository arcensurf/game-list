import { useCallback, useState } from 'react';
import type { GameWithCover } from '../types/game';
import type { MonitorMode } from '../hooks/useMonitor';
import AchievementBar from './AchievementBar';
import CrtExtrasMenu from './CrtExtrasMenu';
import CrtPage from './CrtPage';
import CrtInputLabel from './CrtInputLabel';
import { useStoredStep } from '../hooks/useStoredStep';
import CrtKnob from './CrtKnob';

// Dimmest first, to match the knob's detents (0 = dimmest). The veil is
// how much of the art the scrim takes away at each, and the blocks are
// how full the on-screen brightness readout draws.
const BRIGHTNESS_LABELS = ['Dim', 'Medium', 'Bright'];
const BRIGHTNESS_VEIL = [0.55, 0.3, 0];
const BRIGHTNESS_BLOCKS = 6;
import CardBackFace from './CardBackFace';
import meteorIcon from '../icons/svg/outline/meteor.svg';
import { extrasSummary } from '../utils/extrasSummary';

// "2026-03-04" -> "MAR 4 2026". Parsed by parts rather than new Date(iso),
// which reads a bare date as UTC midnight and shows the day before for
// anyone west of Greenwich.
function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const month = new Date(y, m - 1, d).toLocaleString('en-US', { month: 'short' });
  return `${month.toUpperCase()} ${d} ${y}`;
}

/**
 * The library's one big screen. A game inserted from the grid plays here
 * with everything the card hover used to carry; with nothing inserted it
 * runs attract mode.
 *
 * The picture and the static burst are keyed on the title, so each change
 * of game remounts them and replays the channel-change animation from the
 * start, rather than needing to detect the change and restart it by hand.
 */
export default function CrtMonitor({
  game,
  mode,
  onInsert,
  onEject,
  onHoldChange,
}: {
  game: GameWithCover | null;
  mode: MonitorMode;
  onInsert: (title: string) => void;
  onEject: () => void;
  onHoldChange: (held: boolean) => void;
}) {
  const attract = mode === 'attract';
  // The set's brightness knob: art busy or bright enough to fight the
  // text gets turned down, and it stays down across visits.
  const [brightness, setBrightness] = useStoredStep('game-list:crt-brightness', 3, 2);
  // Bumped on every turn; keys the on-screen readout so each turn
  // replays it from the start, and 0 keeps it off until the first.
  const [readout, setReadout] = useState(0);
  const turnBrightness = (next: number) => {
    setBrightness(next);
    setReadout((n) => n + 1);
  };

  // Which page is open and for which game, not a plain open flag: a new
  // game on the monitor then closes it by no longer matching, with no
  // effect needed to reset it.
  const [pageFor, setPageFor] = useState<{ title: string; page: 'extras' | 'ffxiv' } | null>(null);
  const page = !attract && game && pageFor?.title === game.title ? pageFor.page : null;
  const closePage = useCallback(() => setPageFor(null), []);
  const togglePage = (which: 'extras' | 'ffxiv') =>
    game && setPageFor(page === which ? null : { title: game.title, page: which });
  const ffxiv = game?.achievements?.ffxiv;

  // The demo reel dissolves from one game to the next rather than taking
  // the full channel change: nobody asked for it, so it drifts instead of
  // flashing. The cover going out is held here, worked out during render
  // from what was showing last time, and dropped when its fade ends.
  // How the picture came in is kept apart from that and lasts until the
  // next change: taking the dissolve's classes off when the fade ended
  // would hand the picture back its lock-on, and replay it.
  const [shown, setShown] = useState({ game, mode });
  const [outgoing, setOutgoing] = useState<GameWithCover | null>(null);
  const [dissolving, setDissolving] = useState(false);
  if (shown.game !== game || shown.mode !== mode) {
    const demoToDemo = Boolean(shown.mode === 'attract' && attract && shown.game && game);
    setOutgoing(demoToDemo ? shown.game : null);
    setDissolving(demoToDemo);
    setShown({ game, mode });
  }

  return (
    <section
      className={`crt crt--${mode}${game?.gameOfGames ? ' crt--gog' : ''}${page ? ' crt--page' : ''}`}
      style={{ ['--crt-veil' as string]: BRIGHTNESS_VEIL[brightness] } as React.CSSProperties}
      aria-label={attract ? 'Attract mode' : `Now playing: ${game?.title ?? ''}`}
      onMouseEnter={() => onHoldChange(true)}
      onMouseLeave={() => onHoldChange(false)}
    >
      {/* The screen's bowed outline, in the screen's own 0–1 box so it
          scales with it. The corners pull in from the bezel opening while
          the middle of each side reaches it, which is what makes a flat
          picture read as sitting on curved glass. */}
      <svg className="crt-defs" width="0" height="0" aria-hidden>
        <clipPath id="crt-screen-shape" clipPathUnits="objectBoundingBox">
          <path d="M0.07,0.012 Q0.5,-0.006 0.93,0.012 Q0.986,0.014 0.988,0.06 Q1.006,0.5 0.988,0.94 Q0.986,0.986 0.93,0.988 Q0.5,1.006 0.07,0.988 Q0.014,0.986 0.012,0.94 Q-0.006,0.5 0.012,0.06 Q0.014,0.014 0.07,0.012 Z" />
        </clipPath>
      </svg>

      <div className="crt-bezel">
        <div
          className="crt-screen"
          // In attract mode the screen itself is the way in: see something
          // you like go by, click it and it stays.
          onClick={attract && game ? () => onInsert(game.title) : undefined}
          role={attract && game ? 'button' : undefined}
          // The demo shows no title, so the button names it instead.
          aria-label={attract && game ? `Insert ${game.title}` : undefined}
          tabIndex={attract && game ? 0 : undefined}
          onKeyDown={
            attract && game
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onInsert(game.title);
                  }
                }
              : undefined
          }
        >
          {game ? (
            <div
              className={`crt-picture${dissolving ? ' crt-picture--dissolve' : ''}`}
              key={game.title}
            >
              {game.coverUrl ? (
                <img className="crt-cover" src={game.coverUrl} alt="" decoding="async" />
              ) : (
                <div className="crt-cover crt-cover--none" />
              )}
              {/* Over the new cover and under the OSD, so DEMO and INSERT
                  GAME hold steady through the change. */}
              {outgoing &&
                (outgoing.coverUrl ? (
                  <img
                    className="crt-cover crt-cover--outgoing"
                    src={outgoing.coverUrl}
                    alt=""
                    onAnimationEnd={() => setOutgoing(null)}
                  />
                ) : (
                  <div
                    className="crt-cover crt-cover--none crt-cover--outgoing"
                    onAnimationEnd={() => setOutgoing(null)}
                  />
                ))}

              {/* The demo's labels aren't here: they belong to the set,
                  not the channel (see below the static). */}
              {!attract && (
                <>
                  <div className="crt-osd crt-osd--top">
                    <CrtInputLabel platforms={game.platforms} />
                  </div>
                  <div className="crt-osd crt-osd--bottom">
                    {/* Collapsed until the title's glitch, then opens and
                        flickers in, as the card hover used to reveal it. */}
                    {game.gameOfGames && (
                      <div className="crt-gog">
                        <p className="crt-gog-inner">
                          <span className="crt-gog-mark">▸ A GAME OF GAMES</span>
                          <span className="crt-gog-tagline">{game.gameOfGames}</span>
                        </p>
                      </div>
                    )}
                    <h2 className="crt-title">{game.title}</h2>
                    {game.subtitle && <p className="crt-subtitle">{game.subtitle}</p>}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="crt-picture crt-picture--empty" />
          )}

          {/* Outside the keyed picture on purpose: the shading the text
              sits on is part of the set, not the channel, so it holds
              still while pictures change behind it. */}
          <div className="crt-scrim" aria-hidden />
          {/* The readout a set flashes when you touch its brightness:
              where your eye already is, and it says what the knob does
              the first time you turn it. */}
          {readout > 0 && (
            <div className="crt-brightness" key={readout} aria-hidden>
              <span className="crt-brightness-label">BRIGHTNESS</span>
              <span className="crt-brightness-blocks">
                {Array.from({ length: BRIGHTNESS_BLOCKS }, (_, i) => (
                  <span
                    key={i}
                    className={`crt-brightness-block${
                      i < ((brightness + 1) * BRIGHTNESS_BLOCKS) / BRIGHTNESS_LABELS.length
                        ? ' crt-brightness-block--lit'
                        : ''
                    }`}
                  />
                ))}
              </span>
            </div>
          )}
          {page === 'extras' && game && <CrtExtrasMenu extras={game.extras} onClose={closePage} />}
          {/* The card back from the old FFXIV flip, now a page of the
              monitor; its meteor button is the way back out. */}
          {page === 'ffxiv' && ffxiv && (
            <CrtPage label="FFXIV achievements" className="crt-page--ffxiv" onClose={closePage}>
              <CardBackFace detail={ffxiv} onFlip={closePage} />
            </CrtPage>
          )}
          {game && (
            <div
              className={`crt-static${dissolving ? ' crt-static--dissolve' : ''}`}
              key={`static:${game.title}`}
              aria-hidden
            />
          )}
          {/* The demo reel's labels, outside the keyed picture so they
              aren't rebuilt with every game: the blink keeps one steady
              rhythm through the changes, and they're drawn over the
              static, as a set's own text is over whatever signal it has.
              The demo is pictures only; the details are what you get
              for putting a game in. */}
          {attract && game && (
            <div className="crt-demo-osd" aria-hidden>
              <div className="crt-osd crt-osd--top">
                <span />
                <span className="crt-demo">DEMO</span>
              </div>
              <div className="crt-osd crt-osd--bottom crt-osd--attract">
                <p className="crt-insert">INSERT GAME</p>
              </div>
            </div>
          )}
          <div className="crt-scanlines" aria-hidden />
          <div className="crt-glass" aria-hidden />
        </div>

        <div className="crt-chin">
          <span className={`crt-led${attract ? '' : ' crt-led--on'}`} aria-hidden />
          <CrtKnob value={brightness} labels={BRIGHTNESS_LABELS} onChange={turnBrightness} />
          {/* Achievements read as the set's own meter, between the power
              lamp and the eject: hardware reporting on the cartridge in
              it, rather than one more line of text over the art. */}
          {!attract && game && (
            <div className="crt-meter">
              {/* FFXIV carries a per-category breakdown, so its meter
                  opens it, marked with the meteor the card flip used. */}
              {ffxiv ? (
                <button
                  type="button"
                  className={`crt-meter-button${page === 'ffxiv' ? ' crt-meter-button--open' : ''}`}
                  onClick={() => togglePage('ffxiv')}
                  aria-expanded={page === 'ffxiv'}
                  aria-label="Show FFXIV achievements"
                >
                  <AchievementBar achievements={game.achievements} />
                  <span
                    className="crt-meter-meteor"
                    aria-hidden
                    style={{ maskImage: `url(${meteorIcon})`, WebkitMaskImage: `url(${meteorIcon})` }}
                  />
                </button>
              ) : (
                <AchievementBar achievements={game.achievements} />
              )}
            </div>
          )}
          {!attract && (
            <button
              type="button"
              className="crt-eject"
              onClick={onEject}
              aria-label="Eject"
              title="Eject"
            >
              {/* Drawn rather than the ⏏ character, which macOS renders
                  as a colour emoji in place of the font's glyph. */}
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                <path d="M8 2.5 14 9.5H2Z" fill="currentColor" />
                <rect x="2" y="11.5" width="12" height="2" rx="0.5" fill="currentColor" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* The rest of the detail sits under the set on solid ground, so
          the screen only has to carry the name. Keyed so it changes with
          the game rather than lingering through the channel change. */}
      {!attract && game && (
        <div className="crt-details" key={game.title}>
          {game.beatenAt && (
            <span className="crt-cleared">CLEARED {formatDay(game.beatenAt)}</span>
          )}
        </div>
      )}

      {!attract && game && game.extras.length > 0 && (
        <button
          type="button"
          className={`crt-extras-chip${page === 'extras' ? ' crt-extras-chip--open' : ''}`}
          aria-expanded={page === 'extras'}
          onClick={() => togglePage('extras')}
        >
          {extrasSummary(game.extras)}
          <span className="crt-extras-chip-cue" aria-hidden>
            {page === 'extras' ? '◂' : '▸'}
          </span>
        </button>
      )}
    </section>
  );
}
