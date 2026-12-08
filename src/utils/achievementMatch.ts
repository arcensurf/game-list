// Shared achievement-resolution logic for the render path and the
// edit modal. Owns normalization, platform-family eligibility, and the
// override-first title-fallback lookup rule so there's exactly one
// place to change when the matching semantics move.
//
// achievements.json (produced by scripts/fetch-achievements.mjs) is
// the sole runtime source of truth. It contains the full platform
// libraries keyed by platform ID, so an override set on a game points
// directly at an entry — no re-fetch, no re-matching script, no CI
// round-trip required. Title matching runs live over the same maps
// when there's no override for that platform.

import type {
  AchievementData,
  AchievementShard,
  FfxivCharacterData,
  Game,
  GameAchievements,
  PlatformAchievementData,
  PlatformLibraryEntry,
} from '../types/game';

export const PLATFORM_FAMILIES: Record<'steam' | 'psn' | 'xbox', Set<string>> = {
  steam: new Set(['PC']),
  psn: new Set(['PSX', 'PS3', 'PS4', 'PS5', 'PS Vita']),
  xbox: new Set([
    'Xbox 360',
    'Xbox One',
    'Xbox Series X|S',
    'Xbox Series X',
    'Xbox Series S',
  ]),
};

// Some platforms style a sequel number as a single Unicode glyph rather
// than a plain digit — PSN's own trophy list has "FINAL FANTASY Ⅱ"
// (U+2172, not the letters "I"+"I"), and Xbox has "Geometry Wars
// Evolved²" (the superscript-two glyph, U+00B2). Left alone, the final
// [^a-z0-9] strip below deletes those entirely, silently collapsing
// e.g. "FINAL FANTASY Ⅱ" down to the same string as base "FINAL
// FANTASY" — so transliterate the ones that show up in practice (Roman
// numerals i-xii, superscript 0-9) to plain digits first instead.
const DIGIT_GLYPHS: Record<string, string> = {
  'ⅰ': '1', 'ⅱ': '2', 'ⅲ': '3', 'ⅳ': '4', 'ⅴ': '5', 'ⅵ': '6',
  'ⅶ': '7', 'ⅷ': '8', 'ⅸ': '9', 'ⅹ': '10', 'ⅺ': '11', 'ⅻ': '12',
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[®™©]/g, '')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⅰⅱⅲⅳⅴⅵⅶⅷⅸⅹⅺⅻ]/g, (ch) => DIGIT_GLYPHS[ch])
    .replace(/[^a-z0-9]/g, '');
}

function gameHasPlatform(game: Game, platform: keyof typeof PLATFORM_FAMILIES): boolean {
  const family = PLATFORM_FAMILIES[platform];
  return game.platforms.some((p) => family.has(p));
}

// Rank functions decide which entry wins when multiple platform-library
// entries collide on the same normalized title. For Steam we pick the
// one you've actually played (highest playtime). For PSN/Xbox we pick
// the one with the highest completion %, since the "other" entry is
// almost always a demo / trial / different region with 0 progress.
const pctRank = (e: PlatformLibraryEntry) => (e.total > 0 ? e.earned / e.total : 0);
const playtimeRank = (e: PlatformLibraryEntry) => e.playtimeMinutes ?? 0;

// Precomputed normalized-title → entry maps. Expensive to build but
// O(1) to query, so callers that do many lookups (e.g. useGames
// iterating every game on every render) should memoize via
// buildTitleIndex and pass the result to resolveGameAchievements.
// Entries carry the key they were filed under, which is the id of the
// game's achievement list (its shard).
type IndexedEntry = PlatformLibraryEntry & { id: string };
export type TitleIndex = {
  steam: Map<string, IndexedEntry>;
  psn: Map<string, IndexedEntry>;
  xbox: Map<string, IndexedEntry>;
};

function buildIndexFor(
  map: Record<string, PlatformLibraryEntry> | undefined,
  rank: (e: PlatformLibraryEntry) => number,
): Map<string, IndexedEntry> {
  const out = new Map<string, IndexedEntry>();
  if (!map) return out;
  for (const [id, entry] of Object.entries(map)) {
    const k = normalizeTitle(entry.title);
    const prev = out.get(k);
    if (!prev || rank(entry) > rank(prev)) out.set(k, { ...entry, id });
  }
  return out;
}

export function buildTitleIndex(data: AchievementData | null): TitleIndex {
  return {
    steam: buildIndexFor(data?.steam, playtimeRank),
    psn: buildIndexFor(data?.psn, pctRank),
    xbox: buildIndexFor(data?.xbox, pctRank),
  };
}

// Best completion first: the list the monitor opens on.
const rankShards = (shards: AchievementShard[]) =>
  shards.slice().sort((a, b) => b.earned / b.total - a.earned / a.total);

// Resolve a game's bar data. Override IDs are consulted first: if
// game.psnNpCommId is set and present in raw.psn, that's the PSN entry
// used, period. Otherwise we fall back to a normalized-title lookup
// against the precomputed index. Same for Steam and Xbox.
export function resolveGameAchievements(
  game: Game,
  raw: AchievementData | null,
  index: TitleIndex,
): GameAchievements | null {
  if (!raw) return null;

  const titleNorm = normalizeTitle(game.title);
  const platforms: PlatformAchievementData[] = [];
  const shards: AchievementShard[] = [];

  // Steam
  if (gameHasPlatform(game, 'steam')) {
    let entry: IndexedEntry | undefined;
    if (game.steamAppId != null) {
      const id = String(game.steamAppId);
      const hit = raw.steam?.[id];
      if (hit) entry = { ...hit, id };
    }
    if (!entry) entry = index.steam.get(titleNorm) ?? undefined;
    if (entry && entry.total > 0) {
      platforms.push({ earned: entry.earned, total: entry.total, platform: 'steam' });
      shards.push({ platform: 'steam', id: entry.id, earned: entry.earned, total: entry.total });
    }
  }

  // PSN
  if (gameHasPlatform(game, 'psn')) {
    let entry: IndexedEntry | undefined;
    const hit = game.psnNpCommId ? raw.psn?.[game.psnNpCommId] : undefined;
    if (hit && game.psnNpCommId) entry = { ...hit, id: game.psnNpCommId };
    if (!entry) entry = index.psn.get(titleNorm) ?? undefined;
    if (entry && entry.total > 0) {
      platforms.push({ earned: entry.earned, total: entry.total, platform: 'psn' });
      shards.push({ platform: 'psn', id: entry.id, earned: entry.earned, total: entry.total });
    }
  }

  // Xbox
  if (gameHasPlatform(game, 'xbox')) {
    let entry: IndexedEntry | undefined;
    const hit = game.xboxTitleId ? raw.xbox?.[game.xboxTitleId] : undefined;
    if (hit && game.xboxTitleId) entry = { ...hit, id: game.xboxTitleId };
    if (!entry) entry = index.xbox.get(titleNorm) ?? undefined;
    if (entry && entry.total > 0) {
      platforms.push({ earned: entry.earned, total: entry.total, platform: 'xbox' });
      shards.push({ platform: 'xbox', id: entry.id, earned: entry.earned, total: entry.total });
    }
  }

  // FFXIV — override-only (no title fallback). The Lodestone ID is
  // scoped to a single character, so a title-based lookup would mean
  // nothing. Also exposes the category breakdown on ffxivDetail so
  // the card's flip face can render it.
  let ffxivDetail: FfxivCharacterData | undefined;
  if (game.ffxivLodestoneId) {
    const entry = raw.ffxiv?.[game.ffxivLodestoneId];
    if (entry && entry.total > 0) {
      platforms.push({ earned: entry.earned, total: entry.total, platform: 'ffxiv' });
      ffxivDetail = entry;
    }
  }

  if (platforms.length === 0) return null;

  // Normal "best" is the highest-% platform — the right default
  // because it surfaces the version of a game where the user has
  // made the most progress. But Lodestone achievements are a
  // superset of PSN trophies for FFXIV (PSN only covers main-story
  // expansion gates), so when FFXIV data is present we pin the
  // main bar to it. Otherwise the (much higher-%) PSN trophy entry
  // would dominate and misrepresent the real Lodestone progress.
  const ffxivPlatform = platforms.find((p) => p.platform === 'ffxiv');
  const best = ffxivPlatform ?? platforms.reduce((a, b) => {
    const pctA = a.total > 0 ? a.earned / a.total : 0;
    const pctB = b.total > 0 ? b.earned / b.total : 0;
    return pctB > pctA ? b : a;
  });

  return {
    platforms,
    best,
    shards: rankShards(shards),
    ffxiv: ffxivDetail,
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
  };
}
