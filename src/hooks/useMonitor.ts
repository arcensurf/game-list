import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameWithCover } from '../types/game';
import { gameSlug } from '../utils/gameSlug';

const GAME_PARAM = 'game';
// How long attract mode holds each game. Long enough to read the title
// and glance at the platforms; short enough that the page visibly lives.
const ATTRACT_MS = 7000;
// The demo breaks for the high-score screen after this many games, the
// way an idle cabinet slots its score table between rounds of the demo
// instead of saving it for the end of the reel.
const GAMES_BETWEEN_SCORES = 4;

export type MonitorMode = 'attract' | 'inserted';

function readSlug(): string | null {
  return new URLSearchParams(window.location.search).get(GAME_PARAM);
}

// Replace by default: inserting game after game while browsing shouldn't
// turn Back into a walk through every one of them. The link is for
// sharing and for surviving a refresh, not for history. The exception is
// the phone's sheet (see insert).
function writeSlug(slug: string | null, { push = false } = {}) {
  const url = new URL(window.location.href);
  if (slug) url.searchParams.set(GAME_PARAM, slug);
  else url.searchParams.delete(GAME_PARAM);
  if (url.href === window.location.href) return false;
  window.history[push ? 'pushState' : 'replaceState'](null, '', url);
  return true;
}

// Small seeded PRNG, so the attract order is shuffled once per visit and
// then stays stable as the index advances, instead of reshuffling (and
// possibly repeating a game) on every render.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * What the monitor is showing. A game you insert stays until you eject it
 * (or pick another); with nothing inserted, the monitor runs attract mode,
 * cycling through the library on its own the way an idle arcade cabinet
 * does.
 */
export function useMonitor(games: GameWithCover[], { scores = false } = {}) {
  const [insertedSlug, setInsertedSlug] = useState<string | null>(readSlug);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const [attractStep, setAttractStep] = useState(0);
  const [paused, setPaused] = useState(false);

  // The demo reel is the Games of Games: an idle cabinet shows off its
  // best, and those are the ones already picked out as that. The whole
  // library only stands in when none are in view.
  const reel = useMemo(() => {
    const gog = games.filter((g) => g.gameOfGames);
    return gog.length ? gog : games;
  }, [games]);

  const order = useMemo(() => {
    const rand = mulberry32(seed);
    const idx = reel.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }, [reel, seed]);

  // A slug that matches nothing (a stale link, or a game the GoG filter is
  // hiding) falls back to attract mode rather than an empty screen.
  const inserted = insertedSlug
    ? (games.find((g) => gameSlug(g.title) === insertedSlug) ?? null)
    : null;
  // With scores in the loop, every fifth step is the score screen and the
  // four around it are games; `scoresTurn` counts the score screens, so
  // each one can show the next page of the table.
  const cycle = GAMES_BETWEEN_SCORES + 1;
  const round = Math.floor(attractStep / cycle);
  const scoresTurn =
    scores && attractStep % cycle === GAMES_BETWEEN_SCORES ? round : null;
  const gameStep = scores
    ? round * GAMES_BETWEEN_SCORES + (attractStep % cycle)
    : attractStep;
  const attractGame =
    order.length && scoresTurn == null ? reel[order[gameStep % order.length]] : null;
  const game = inserted ?? attractGame;
  const mode: MonitorMode = inserted ? 'inserted' : 'attract';

  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  // Attract mode only runs while nothing is inserted and nobody is reading
  // the screen. With reduced motion it holds on one game: a channel change
  // every few seconds is exactly the kind of unrequested motion that
  // setting asks us not to make.
  useEffect(() => {
    if (inserted || paused || reducedMotion || (reel.length < 2 && !scores)) return;
    const id = window.setInterval(() => setAttractStep((s) => s + 1), ATTRACT_MS);
    return () => window.clearInterval(id);
  }, [inserted, paused, reducedMotion, reel.length, scores]);

  // Leaving the view drops the parameter, so ?game= doesn't ride along
  // onto the leaderboard and come back as a surprise later.
  useEffect(() => () => {
    writeSlug(null);
  }, []);

  // Whether the game in now has a history entry of its own, which eject
  // then steps back off rather than leaving behind.
  const pushed = useRef(false);

  // Back and Forward carry the game with them when it was pushed.
  useEffect(() => {
    const onPopState = () => {
      pushed.current = false;
      setInsertedSlug(readSlug());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // `push` is for the phone, where an inserted game takes over the screen
  // as a sheet: there it's a place you went, and Back is how a phone
  // leaves one.
  const insert = useCallback((title: string, { push = false } = {}) => {
    const slug = gameSlug(title);
    setInsertedSlug(slug);
    if (writeSlug(slug, { push: push && !pushed.current })) pushed.current ||= push;
  }, []);

  const eject = useCallback(() => {
    setInsertedSlug(null);
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else {
      writeSlug(null);
    }
  }, []);

  return { game, mode, attractGame, scoresTurn, inserted, insert, eject, setPaused };
}
