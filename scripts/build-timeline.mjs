import { readFileSync, readdirSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { computeLeaderboardData, readGameLinks } from './build-leaderboard.mjs';

// Precomputes achievement activity over time — monthly totals and a
// per-year rollup — from the same achievements.json + shards that
// build-leaderboard.mjs reads. Kept as its own file/output rather than
// folded into leaderboard.json: the leaderboard is a ranking (recomputed
// whole), this is a time series (grows by appending as new achievements
// land), and the two views have no consumer in common.
const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR
  ? resolve(process.env.DATA_DIR)
  : resolve(__dirname, '..', 'public', 'data');
const achievementsPath = resolve(dataDir, 'achievements.json');
const timelinePath = resolve(dataDir, 'timeline.json');

// Mirrors build-leaderboard.mjs's scoring exactly (see its comment for
// the rationale) — the two must stay in sync.
const PLATFORMS = ['steam', 'psn', 'xbox', 'ra'];
const BASE_POINTS = 10;
const SCORE_CAP = 100;
const TOP_GAMES_PER_YEAR = 10;
const RAREST_PER_YEAR = 3;

// Carryover: copies of one game that share achievements, because a save
// or a re-release carried them across — the `carryover` pairs in
// overrides/game-links.json (see readGameLinks in build-leaderboard.mjs).
// The receiving copy re-stamps every carried achievement with the date
// of the carry, so within a carryover set each achievement counts once,
// on its earliest unlock; whatever only one copy has (DLC, a later
// grind) counts as normal. Not a general cross-platform dedup rule: a
// genuine replay on another copy isn't carryover and counts in full.
// The two that prompted it: Vampire Survivors, whose Steam copy was
// bulk-imported from the 2024 PSN playthrough in 2025; and Final
// Fantasy VII Remake, whose Intergrade re-release re-granted every PS4
// trophy — 46 in 46 seconds — when the save carried over.

/**
 * For one carryover set, which copy each achievement counts on: the
 * copy that earned it first (ties go to the lower key, so a same-second
 * pair still counts exactly once). `copies` is [{ key, unlocks: [{ name,
 * ms }] }]; returns Map<name, key>.
 */
export function carryoverWinners(copies) {
  const best = new Map();
  for (const { key, unlocks } of copies) {
    for (const { name, ms } of unlocks) {
      const cur = best.get(name);
      if (!cur || ms < cur.ms || (ms === cur.ms && key < cur.key)) best.set(name, { ms, key });
    }
  }
  return new Map([...best].map(([name, { key }]) => [name, key]));
}

export function achievementScore(rarity) {
  if (typeof rarity !== 'number' || rarity <= 0) return BASE_POINTS;
  return Math.min(BASE_POINTS * Math.sqrt(100 / rarity), SCORE_CAP);
}

export function roundPlatforms(platforms) {
  const out = {};
  for (const [platform, v] of Object.entries(platforms)) {
    out[platform] = { count: v.count, score: Math.round(v.score * 10) / 10 };
  }
  return out;
}

// Collapses a year's per-copy tallies to the single best copy of each
// dupeKey group — the same grouping the leaderboard's "Hide duplicates"
// toggle uses. Only the two rankings and the rarest picks use this; the
// running totals stay unfiltered. A game's achievements can show up
// twice for two unrelated reasons — two stores stamping one action
// (Play Anywhere) or a genuine second playthrough on another platform —
// and nothing in the data reliably tells them apart, so the totals
// don't try. A ranking is a different question: a list of the year's
// standout games and rarest pulls shouldn't spend two of its slots
// saying the same thing.
export function bestCopies(games, dupeKeyByGame) {
  const best = new Map();
  for (const g of games) {
    const key = dupeKeyByGame.get(`${g.platform}/${g.id}`) ?? `${g.platform}/${g.id}`;
    const existing = best.get(key);
    if (!existing || g.count > existing.count || (g.count === existing.count && g.score > existing.score)) {
      best.set(key, g);
    }
  }
  return Array.from(best.values());
}

export function rollup(games) {
  const totals = { count: 0, score: 0, platforms: {} };
  for (const g of games) {
    totals.count += g.count;
    totals.score += g.score;
    const p = (totals.platforms[g.platform] ??= { count: 0, score: 0 });
    p.count += g.count;
    p.score += g.score;
  }
  return totals;
}

// Rarity always wins — this never promotes a worse rarity over a
// better one. Diversity only breaks EXACT ties: rarity is published
// rounded to one decimal, so a cluster of achievements that display
// as, say, "0.1%" are often several different games' pulls that just
// landed in the same rounded bucket, not one game's DLC sweep. Within
// a tie, one game goes before any game repeats; across tiers, rarity
// order is absolute regardless of which games are already represented.
export function pickRarestDiverse(candidates, limit) {
  const sorted = [...candidates].sort((a, b) => a.rarity - b.rarity);

  // Group consecutive equal-rarity entries — sorted, so ties are
  // already adjacent.
  const tiers = [];
  for (const c of sorted) {
    const tier = tiers[tiers.length - 1];
    if (tier && tier.rarity === c.rarity) tier.items.push(c);
    else tiers.push({ rarity: c.rarity, items: [c] });
  }

  const seenGames = new Set();
  const result = [];
  for (const tier of tiers) {
    if (result.length >= limit) break;
    const firstPerGame = [];
    const rest = [];
    const seenThisTier = new Set();
    for (const c of tier.items) {
      const key = `${c.platform}/${c.gameId}`;
      if (!seenGames.has(key) && !seenThisTier.has(key)) {
        seenThisTier.add(key);
        firstPerGame.push(c);
      } else {
        rest.push(c);
      }
    }
    for (const c of [...firstPerGame, ...rest]) {
      if (result.length >= limit) break;
      result.push(c);
      seenGames.add(`${c.platform}/${c.gameId}`);
    }
  }
  return result;
}

// Earned achievements with a usable date, for one shard.
function loadUnlocks(platform, id) {
  const shardPath = resolve(dataDir, 'achievements', platform, `${id}.json`);
  if (!existsSync(shardPath)) return [];
  let shard;
  try {
    shard = JSON.parse(readFileSync(shardPath, 'utf8'));
  } catch {
    return [];
  }
  return (shard.achievements ?? [])
    .filter((a) => a.earned && a.earnedAt && !Number.isNaN(Date.parse(a.earnedAt)))
    .map((a) => ({ name: a.name, ms: Date.parse(a.earnedAt) }));
}

export function computeTimelineData() {
  const summary = JSON.parse(readFileSync(achievementsPath, 'utf8'));
  const monthMap = new Map();
  const yearMap = new Map();

  // Same title-normalized + game-links.json grouping the leaderboard's
  // "Hide duplicates" toggle uses, applied to the per-year rankings —
  // top games, rarest achievements, and 100% completions — but not to
  // the totals. See bestCopies for why the two are treated differently.
  const dupeKeyByGame = new Map();
  for (const g of computeLeaderboardData().games) {
    if (g.dupeKey) dupeKeyByGame.set(`${g.platform}/${g.id}`, g.dupeKey);
  }

  // Carryover sets: pairs joined into sets (a chain PS4 → PS5 → Steam is
  // one set), and only between copies of the same game. Then, per copy,
  // which achievements it's the counting copy for.
  const carrySet = new Map(); // copy key -> set id
  const setMembers = new Map(); // set id -> copy keys
  for (const [a, b] of readGameLinks().carryover) {
    if (!dupeKeyByGame.get(a) || dupeKeyByGame.get(a) !== dupeKeyByGame.get(b)) continue;
    const ia = carrySet.get(a) ?? a;
    const ib = carrySet.get(b) ?? b;
    const merged = new Set([...(setMembers.get(ia) ?? [a]), ...(setMembers.get(ib) ?? [b])]);
    setMembers.delete(ia);
    setMembers.delete(ib);
    setMembers.set(ia, merged);
    for (const k of merged) carrySet.set(k, ia);
  }
  const carryWinner = new Map(); // copy key -> Map<name, counting copy key>
  for (const keys of setMembers.values()) {
    const winners = carryoverWinners(
      [...keys].map((key) => {
        const [platform, ...rest] = key.split('/');
        return { key, unlocks: loadUnlocks(platform, rest.join('/')) };
      }),
    );
    for (const key of keys) carryWinner.set(key, winners);
  }

  // Read straight from the leaderboard's own tint cache rather than
  // computeLeaderboardData() — that function returns every game
  // un-tinted; build-leaderboard.mjs only calls attachTints() on the
  // capped list it actually ships, after this function returns. The
  // cache file is the tint work already done, keyed the same way
  // (`${platform}/${id}`), so a completion row can wash the same
  // colour the leaderboard row for that same copy would without
  // re-resolving anything.
  const tintCachePath = resolve(dataDir, 'cover-tints.json');
  const tintByGame = existsSync(tintCachePath)
    ? new Map(Object.entries(JSON.parse(readFileSync(tintCachePath, 'utf8')).tints ?? {}))
    : new Map();

  // One entry per fully-completed game (earned === total, and total > 0
  // so a game with no achievements at all doesn't count), keyed by
  // completion date — the latest earnedAt among its achievements, i.e.
  // the moment the last one landed. Built alongside the month/year
  // achievement loop below rather than as a separate pass over the
  // shards, since it needs the exact same per-achievement dates
  // (import-override exclusions included) to find that moment.
  const completionsByGameKey = new Map();

  for (const platform of PLATFORMS) {
    const dir = resolve(dataDir, 'achievements', platform);
    if (!existsSync(dir)) continue;

    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.json')) continue;
      const id = file.slice(0, -'.json'.length);

      let shard;
      try {
        shard = JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
      } catch {
        continue;
      }

      const entry = summary[platform]?.[id];
      const title = entry?.title ?? shard.title ?? id;
      const icon = entry?.icon ?? null;
      const gameKey = `${platform}/${id}`;
      const isFullyComplete = entry != null && entry.total > 0 && entry.earned === entry.total;
      let completionMs = -Infinity;

      for (const a of shard.achievements ?? []) {
        // Not every earned achievement carries a date — some platforms
        // (Xbox, mainly, for older 360-era titles) return null for
        // earnedAt even when earned is true. Those simply don't
        // contribute to a time series; there's no date to bucket them
        // into.
        if (!a.earned || !a.earnedAt) continue;
        const date = new Date(a.earnedAt);
        if (Number.isNaN(date.getTime())) continue;

        // Carryover: another copy in the set earned this first, so this
        // unlock is the carry's re-stamp, not a new one.
        const winner = carryWinner.get(gameKey)?.get(a.name);
        if (winner && winner !== gameKey) continue;

        const pts = achievementScore(a.rarity);
        const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
        const year = date.getUTCFullYear();

        if (isFullyComplete && date.getTime() > completionMs) completionMs = date.getTime();

        // Tallied per copy of the game rather than summed as it reads:
        // the rankings need to pick one copy per game, and which copy
        // wins depends on totals that aren't known until every shard is
        // read. The totals then sum every copy back up.
        let month = monthMap.get(monthKey);
        if (!month) {
          month = { month: monthKey, games: new Map() };
          monthMap.set(monthKey, month);
        }
        let monthGame = month.games.get(gameKey);
        if (!monthGame) {
          monthGame = { platform, id, count: 0, score: 0 };
          month.games.set(gameKey, monthGame);
        }
        monthGame.count++;
        monthGame.score += pts;

        let yearBucket = yearMap.get(year);
        if (!yearBucket) {
          yearBucket = { year, games: new Map() };
          yearMap.set(year, yearBucket);
        }
        let game = yearBucket.games.get(gameKey);
        if (!game) {
          game = { platform, id, title, icon, count: 0, score: 0, rarestCandidates: [] };
          yearBucket.games.set(gameKey, game);
        }
        game.count++;
        game.score += pts;

        // Rarer = lower rarity%. Not every achievement carries one (a
        // Steam game with no public stats, mainly). Collected as
        // candidates and trimmed to the top N at the end, rather than
        // tracking just the single rarest — a year with several
        // sub-1%-rarity pulls otherwise buries all but one of them.
        // Held per copy so a duplicate's candidates drop out with it:
        // the same trophy carries a different rarity% on each store, so
        // an un-collapsed pair can otherwise take two of the three slots.
        if (typeof a.rarity === 'number') {
          game.rarestCandidates.push({
            platform,
            gameId: id,
            gameTitle: title,
            icon,
            name: a.name,
            rarity: a.rarity,
            earnedAt: a.earnedAt,
          });
        }
      }

      if (isFullyComplete && completionMs > -Infinity) {
        completionsByGameKey.set(gameKey, { platform, id, title, icon, completedAtMs: completionMs });
      }
    }
  }

  // Collapse to one completion per dupeKey group, same grouping the
  // rankings above use — a game 100%'d on two platforms shouldn't take
  // two slots in the year it happened. Earliest date wins: that's the
  // actual first time it was finished, even if a second copy (an import,
  // a replay) crossed the line again later.
  const bestCompletionByDupeKey = new Map();
  for (const [gameKey, c] of completionsByGameKey) {
    const dupeKey = dupeKeyByGame.get(gameKey) ?? gameKey;
    const existing = bestCompletionByDupeKey.get(dupeKey);
    if (!existing || c.completedAtMs < existing.completedAtMs) {
      bestCompletionByDupeKey.set(dupeKey, { ...c, tint: tintByGame.get(gameKey) });
    }
  }

  const completionsByYear = new Map();
  for (const c of bestCompletionByDupeKey.values()) {
    const year = new Date(c.completedAtMs).getUTCFullYear();
    if (!completionsByYear.has(year)) completionsByYear.set(year, []);
    completionsByYear.get(year).push({
      platform: c.platform,
      id: c.id,
      title: c.title,
      icon: c.icon,
      tint: c.tint ?? null,
      completedAt: new Date(c.completedAtMs).toISOString(),
    });
  }
  for (const list of completionsByYear.values()) {
    list.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  }

  const months = Array.from(monthMap.values())
    .map((m) => {
      const totals = rollup(m.games.values());
      return {
        month: m.month,
        count: totals.count,
        score: Math.round(totals.score * 10) / 10,
        platforms: roundPlatforms(totals.platforms),
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month));

  // Ties broken by score, not just count — a year where the top game by
  // achievement count was mostly cheap unlocks shouldn't beat one where
  // fewer, rarer achievements landed for the same count.
  const years = Array.from(yearMap.values())
    .map((y) => {
      const totals = rollup(y.games.values());
      const games = bestCopies(y.games.values(), dupeKeyByGame);
      const toEntry = (g) => ({
        platform: g.platform,
        id: g.id,
        title: g.title,
        icon: g.icon,
        count: g.count,
        score: Math.round(g.score * 10) / 10,
      });
      // Two independent rankings, not one list re-sorted client-side —
      // a game with few but rare achievements can out-score something
      // that out-counts it, and re-sorting an already-sliced
      // top-N-by-count list would miss it entirely if it fell outside
      // that cut.
      const topGamesByCount = [...games]
        .sort((a, b) => b.count - a.count || b.score - a.score)
        .slice(0, TOP_GAMES_PER_YEAR)
        .map(toEntry);
      const topGamesByScore = [...games]
        .sort((a, b) => b.score - a.score || b.count - a.count)
        .slice(0, TOP_GAMES_PER_YEAR)
        .map(toEntry);
      return {
        year: y.year,
        count: totals.count,
        score: Math.round(totals.score * 10) / 10,
        platforms: roundPlatforms(totals.platforms),
        topGamesByCount,
        topGamesByScore,
        rarestAchievements: pickRarestDiverse(
          games.flatMap((g) => g.rarestCandidates),
          RAREST_PER_YEAR,
        ),
        completions: completionsByYear.get(y.year) ?? [],
      };
    })
    .sort((a, b) => a.year - b.year);

  return { months, years };
}

function main() {
  const { months, years } = computeTimelineData();
  const output = { updatedAt: new Date().toISOString(), months, years };
  writeFileSync(timelinePath, JSON.stringify(output));
  console.log(`Wrote ${months.length} months and ${years.length} years to ${timelinePath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
