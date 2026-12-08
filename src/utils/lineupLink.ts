/**
 * A game a lineup entry can be linked to, with its extras' groups. A
 * replay needs one that's beaten; an extra can go on one still in the
 * lineup too.
 */
export interface LinkTarget {
  title: string;
  groups: string[];
  beaten: boolean;
}

/** What a lineup entry is to another game, if anything. */
export type LinkKind = 'none' | 'replay' | 'extra';

/**
 * The group an extra goes in: what was typed, or the game's first
 * existing group (so a third FFXIV expansion lands beside the others),
 * or DLC.
 */
export function extraGroupFor(targets: LinkTarget[], target: string, typed: string): string {
  return typed.trim() || targets.find((t) => t.title === target.trim())?.groups[0] || 'DLC';
}

/** The link as the dev API takes it: one of replayOf / extraOf, the other null. */
export function linkBody(kind: LinkKind, target: string, group: string) {
  const title = kind === 'none' ? null : target.trim() || null;
  return {
    replayOf: kind === 'replay' ? title : null,
    extraOf: kind === 'extra' ? title : null,
    extraGroup: kind === 'extra' && title ? group : null,
  };
}

/**
 * How a linked lineup entry is billed: a replay as an "Encore", the way
 * a returning act is; an extra by its group, made singular ("Expansions"
 * stamps "Expansion"). Null for an entry with no link.
 */
export function lineupMark(game: {
  replayOf?: string | null;
  extraOf?: string | null;
  extraGroup?: string | null;
}): { label: string; title: string } | null {
  if (game.extraOf) {
    const label = (game.extraGroup || 'DLC').replace(/(?<=[a-z])s$/, '');
    return { label, title: `${label} for ${game.extraOf}` };
  }
  if (game.replayOf) return { label: 'Encore', title: `Replay of ${game.replayOf}` };
  return null;
}

const REPLAY_SUFFIX = / \(Replay(?: (\d+))?\)$/;

/**
 * The stored title for a replay left unnamed, or named after its
 * original: "Persona 3 (Replay)", then "(Replay 2)" and on if there's
 * one already. Titles are how every part of the app finds a game, so
 * the replay can't share its original's; this way it doesn't have to be
 * made up either.
 */
export function replayTitle(taken: string[], original: string): string {
  const used = new Set(taken);
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${original} (Replay)` : `${original} (Replay ${n})`;
    if (!used.has(name)) return name;
  }
}

/**
 * The name to print for a lineup game: a replay filed as "<original>
 * (Replay)" prints as just the original's, since its Encore stamp
 * already says it's a replay. Anything else prints as stored.
 */
export function billedTitle(game: { title: string; replayOf?: string | null }): string {
  if (!game.replayOf) return game.title;
  const base = game.title.replace(REPLAY_SUFFIX, '');
  return base !== game.title && base === game.replayOf ? base : game.title;
}
