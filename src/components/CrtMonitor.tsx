import { useCallback, useState } from 'react';
import type { GameWithCover } from '../types/game';
import type { MonitorMode } from '../hooks/useMonitor';
import CrtAchievementsMenu from './CrtAchievementsMenu';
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

type CrtPageKind = 'extras' | 'ffxiv' | 'achievements';
type Scores = { stats: PlatformStat[]; turn: number };
// What's on the tube: a game, or the demo's score table.
type Screen = GameWithCover | Scores;

// The score table object is rebuilt every render, so it's compared by
// its turn; games keep their identity.
function sameScreen(a: Screen | null, b: Screen | null): boolean {
  if (a && b && 'stats' in a && 'stats' in b) return a.turn === b.turn;
  return a === b;
}
import CardBackFace from './CardBackFace';
import CrtScores from './CrtScores';
import type { PlatformStat } from '../hooks/useGames';
import CrtControl from './CrtControl';
import CrtMeter from './CrtMeter';
import CrtSegments from './CrtSegments';
import { extrasSummary } from '../utils/extrasSummary';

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
  scores = null,
}: {
  game: GameWithCover | null;
  mode: MonitorMode;
  /** The demo's high-score screen, when it's up in place of a game. */
  scores?: Scores | null;
  onInsert: (title: string) => void;
  onEject: () => void;
  onHoldChange: (held: boolean) => void;
}) {
  const attract = mode === 'attract';
  const scoresUp = attract && scores ? scores : null;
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
  const [pageFor, setPageFor] = useState<{ title: string; page: CrtPageKind } | null>(null);
  const page = !attract && game && pageFor?.title === game.title ? pageFor.page : null;
  const closePage = useCallback(() => setPageFor(null), []);
  const togglePage = (which: CrtPageKind) =>
    game && setPageFor(page === which ? null : { title: game.title, page: which });
  const ffxiv = game?.achievements?.ffxiv;
  const shards = game?.achievements?.shards ?? [];
  const extrasCount = game ? game.extras.reduce((n, g) => n + g.items.length, 0) : 0;
  // Null in the demo or with nothing to show: the key's lit only for a
  // game that's in and has extras.
  const extrasLabel = !attract && game && extrasCount ? extrasSummary(game.extras) : null;

  // The demo reel dissolves from one game to the next rather than taking
  // the full channel change: nobody asked for it, so it drifts instead of
  // flashing. The cover going out is held here, worked out during render
  // from what was showing last time, and dropped when its fade ends.
  // How the picture came in is kept apart from that and lasts until the
  // next change: taking the dissolve's classes off when the fade ended
  // would hand the picture back its lock-on, and replay it.
  // The score screen is part of the demo too, so it drifts in and out
  // the same way, and is held on screen as it goes like a cover is: the
  // new picture has to stay out of sight until the static covers the swap.
  const showing = scoresUp ?? game;
  const [shown, setShown] = useState({ showing, mode });
  const [outgoing, setOutgoing] = useState<Screen | null>(null);
  const [dissolving, setDissolving] = useState(false);
  if (!sameScreen(shown.showing, showing) || shown.mode !== mode) {
    const demoToDemo = Boolean(shown.mode === 'attract' && attract && shown.showing && showing);
    setOutgoing(demoToDemo ? shown.showing : null);
    setDissolving(demoToDemo);
    setShown({ showing, mode });
  }
  // Only the layer's own fade ends it, not a row of the score table
  // finishing its entrance inside it.
  const dropOutgoing = (e: React.AnimationEvent) => {
    if (e.target === e.currentTarget) setOutgoing(null);
  };
  // Over the new picture and under the OSD, so DEMO and INSERT GAME hold
  // steady through the change.
  const outgoingLayer =
    outgoing == null ? null : 'stats' in outgoing ? (
      <div className="crt-cover crt-cover--outgoing crt-cover--scores" onAnimationEnd={dropOutgoing}>
        <CrtScores stats={outgoing.stats} turn={outgoing.turn} held />
      </div>
    ) : outgoing.coverUrl ? (
      <img className="crt-cover crt-cover--outgoing" src={outgoing.coverUrl} alt="" onAnimationEnd={dropOutgoing} />
    ) : (
      <div className="crt-cover crt-cover--none crt-cover--outgoing" onAnimationEnd={dropOutgoing} />
    );
  // What the static is keyed on: a new one for every change of screen.
  const channel = scoresUp ? `scores:${scoresUp.turn}` : game?.title;

  return (
    <section
      className={`crt crt--${mode}${game?.gameOfGames ? ' crt--gog' : ''}${page ? ' crt--page' : ''}${scoresUp ? ' crt--scores' : ''}`}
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
          {scoresUp ? (
            <div
              className={`crt-picture crt-picture--scores${dissolving ? ' crt-picture--dissolve' : ''}`}
              key={channel}
            >
              <CrtScores stats={scoresUp.stats} turn={scoresUp.turn} />
              {outgoingLayer}
            </div>
          ) : game ? (
            <div
              className={`crt-picture${dissolving ? ' crt-picture--dissolve' : ''}`}
              key={game.title}
            >
              {game.coverUrl ? (
                <img className="crt-cover" src={game.coverUrl} alt="" decoding="async" />
              ) : (
                <div className="crt-cover crt-cover--none" />
              )}
              {outgoingLayer}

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
          {page === 'extras' && game && <CrtExtrasMenu extras={game.extras} onClose={closePage} />}
          {page === 'achievements' && shards.length > 0 && (
            <CrtAchievementsMenu shards={shards} onClose={closePage} />
          )}
          {/* The card back from the old FFXIV flip, now a page of the
              monitor; its meteor button is the way back out. */}
          {page === 'ffxiv' && ffxiv && (
            <CrtPage label="FFXIV achievements" className="crt-page--ffxiv" onClose={closePage}>
              <CardBackFace detail={ffxiv} onFlip={closePage} />
            </CrtPage>
          )}
          {/* The readout a set flashes when you touch its brightness:
              where your eye already is, and it says what the knob does
              the first time you turn it. After the pages, so it draws over
              an open one: the knob still works with a menu up. */}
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
          {channel && (
            <div
              className={`crt-static${dissolving ? ' crt-static--dissolve' : ''}`}
              key={`static:${channel}`}
              aria-hidden
            />
          )}
          {/* The demo reel's labels, outside the keyed picture so they
              aren't rebuilt with every game: the blink keeps one steady
              rhythm through the changes, and they're drawn over the
              static, as a set's own text is over whatever signal it has.
              The demo is pictures only; the details are what you get
              for putting a game in. */}
          {attract && (game || scoresUp) && (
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
          <CrtControl label="Brightness">
            <CrtKnob value={brightness} labels={BRIGHTNESS_LABELS} onChange={turnBrightness} />
          </CrtControl>
          {/* Achievements read as the set's own meter: hardware reporting
              on the cartridge in it, rather than one more line of text
              over the art. */}
          {/* Always on the chin, lit or not, so nothing on it moves. */}
          <CrtControl label="Achievements" grow>
            <CrtMeter
              achievements={!attract && game ? game.achievements : null}
              open={page === 'achievements' || page === 'ffxiv' ? page : null}
              onOpen={togglePage}
            />
          </CrtControl>
          {/* The keys are part of the set, so they're there in the demo
              too, just dead: nothing's in to show extras for or eject.
              The extras key also stays on games with none, dark, so
              nothing on the chin shifts from one game to the next. */}
          <CrtControl label="Extras">
            <button
              type="button"
              className={`crt-key crt-extras-key${page === 'extras' ? ' crt-key--down' : ''}`}
              onClick={() => togglePage('extras')}
              disabled={!extrasLabel}
              aria-expanded={page === 'extras'}
              aria-label={extrasLabel ? `Extras: ${extrasLabel}` : 'No extras'}
              title={extrasLabel ?? undefined}
            >
              <CrtSegments value={extrasLabel ? extrasCount : null} />
            </button>
          </CrtControl>
          <CrtControl label="Eject">
            <button
              type="button"
              className="crt-key crt-eject"
              onClick={onEject}
              disabled={attract}
              aria-label="Eject"
            >
              {/* Drawn rather than the ⏏ character, which macOS renders
                  as a colour emoji in place of the font's glyph. */}
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                <path d="M8 2.5 14 9.5H2Z" fill="currentColor" />
                <rect x="2" y="11.5" width="12" height="2" rx="0.5" fill="currentColor" />
              </svg>
            </button>
          </CrtControl>
        </div>
      </div>
    </section>
  );
}
