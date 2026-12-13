import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { LeaderboardGame, TimelineMonth, TimelinePlatformStat, TimelineYear } from '../types/game';
import type { ShardPlatform } from '../hooks/useAchievementList';
import type { LeaderboardModalTarget } from './LeaderboardGameModal';
import { useTimeline } from '../hooks/useTimeline';
import { useSwitchBeatenByYear } from '../hooks/useSwitchBeatenByYear';
import { ACHIEVEMENT_PLATFORM_COLORS, PLATFORM_TINT_FALLBACK } from '../utils/platformColors';
import { formatDate } from '../utils/leaderboardFormat';
import PlatformPill from './PlatformPill';
import Thumb from './Thumb';
import SwitchInfoModal from './SwitchInfoModal';

const YEAR_BAR_HEIGHT = 90;
const SKELETON_BAR_HEIGHTS = [40, 65, 30, 80, 55, 45, 90, 35, 60, 50, 75, 42];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

type Split = Partial<Record<ShardPlatform, TimelinePlatformStat>>;

function fmtScore(score: number): string {
  return Math.round(score).toLocaleString();
}

// Totals for just the platforms whose keys are lit. Every year and month
// carries its own per-platform split, so the chart answers the same keys
// the lists do rather than always showing everything.
function sumOf(split: Split, platforms: ShardPlatform[]): TimelinePlatformStat {
  let count = 0;
  let score = 0;
  for (const p of platforms) {
    count += split[p]?.count ?? 0;
    score += split[p]?.score ?? 0;
  }
  return { count, score };
}

function YearBars({
  years,
  platforms,
  selectedYear,
  onSelect,
}: {
  years: TimelineYear[];
  platforms: ShardPlatform[];
  selectedYear: number | null;
  onSelect: (year: number) => void;
}) {
  const maxScore = Math.max(1, ...years.map((y) => sumOf(y.platforms, platforms).score));
  const scrollRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  // Which ends have years beyond them, for the fades and arrows. Read on
  // scroll and on resize, since widening the window can end the overflow
  // without a scroll event.
  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const before = el.scrollLeft > 1;
    const after = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((m) => (m.before === before && m.after === after ? m : { before, after }));
  }, []);

  // Once the bars outgrow the width they scroll, opening on the latest
  // year since that's the one the recap starts on.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [years.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  // A screenful less a bar, so the year at the edge stays in view.
  const page = (dir: 1 | -1) => {
    const el = scrollRef.current;
    if (el) el.scrollBy({ left: dir * (el.clientWidth - 32), behavior: 'smooth' });
  };

  return (
    <div className="year-bars-wrap">
      {/* Out of the tab order: tabbing through the bars scrolls them anyway. */}
      <button
        type="button"
        className={`year-bars-arrow year-bars-arrow--before${more.before ? ' year-bars-arrow--on' : ''}`}
        aria-label="Earlier years"
        tabIndex={-1}
        onClick={() => page(-1)}
      >
        &lsaquo;
      </button>
      <div
        ref={scrollRef}
        className={`year-bars${more.before ? ' year-bars--more-before' : ''}${more.after ? ' year-bars--more-after' : ''}`}
        role="group"
        aria-label="Years"
        onScroll={measure}
      >
        {years.map((y, i) => {
          const total = sumOf(y.platforms, platforms);
          return (
            <button
              key={y.year}
              type="button"
              className={`year-bar-col${y.year === selectedYear ? ' year-bar-col--selected' : ''}`}
              title={`${y.year}: ${fmtScore(total.score)} pts, ${total.count} achievement${total.count === 1 ? '' : 's'}`}
              aria-pressed={y.year === selectedYear}
              onClick={() => onSelect(y.year)}
              style={{ animationDelay: `${i * 25}ms` }}
            >
              <span className="year-bar-count">{fmtScore(total.score)}</span>
              <span className="year-bar" style={{ height: YEAR_BAR_HEIGHT, animationDelay: `${i * 25}ms` }}>
                {platforms.map((p) => {
                  const stat = y.platforms[p];
                  if (!stat?.score) return null;
                  return (
                    <span
                      key={p}
                      className="year-bar-segment"
                      style={{
                        height: `${(stat.score / maxScore) * YEAR_BAR_HEIGHT}px`,
                        background: ACHIEVEMENT_PLATFORM_COLORS[p],
                      }}
                    />
                  );
                })}
              </span>
              <span className="year-bar-label">{y.year}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className={`year-bars-arrow year-bars-arrow--after${more.after ? ' year-bars-arrow--on' : ''}`}
        aria-label="Later years"
        tabIndex={-1}
        onClick={() => page(1)}
      >
        &rsaquo;
      </button>
    </div>
  );
}

function MonthSparkline({
  months,
  platforms,
  visibleCount,
}: {
  months: TimelineMonth[];
  platforms: ShardPlatform[];
  // Months at or past this index haven't happened yet: the column keeps
  // its slot so earlier months don't stretch, it just has no bar.
  visibleCount: number;
}) {
  const scores = months.map((m) => sumOf(m.platforms, platforms));
  const max = Math.max(1, ...scores.slice(0, visibleCount).map((s) => s.score));

  return (
    <div className="year-spark">
      {months.map((m, i) => {
        const future = i >= visibleCount;
        const { count, score } = scores[i];
        return (
          <div
            key={m.month}
            className="year-spark-col"
            title={future ? undefined : `${MONTH_NAMES[i]}: ${fmtScore(score)} pts, ${count} achievement${count === 1 ? '' : 's'}`}
          >
            <div className="year-spark-track">
              {!future && <div className="year-spark-bar" style={{ height: `${(score / max) * 100}%` }} />}
            </div>
            <span className="year-spark-label">{MONTH_INITIALS[i]}</span>
          </div>
        );
      })}
    </div>
  );
}

// Own component so loaded/not-loaded is per image. Checking `complete`
// after mount catches an image served from cache before onLoad is wired.
function SwitchCover({ src }: { src: string }) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = imgRef.current;
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <>
      <span className={`year-switch-grain${loaded ? ' year-switch-grain--off' : ''}`} aria-hidden="true" />
      <img
        ref={imgRef}
        className={`year-switch-img${loaded ? ' year-switch-img--loaded' : ''}`}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
      />
    </>
  );
}

// Every row on this tab opens the same game modal the other two tabs do.
function openProps(target: LeaderboardModalTarget, onOpen: (t: LeaderboardModalTarget) => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: () => onOpen(target),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen(target);
      }
    },
  };
}

const rowStyle = (i: number) => ({ ['--row-index' as string]: i }) as React.CSSProperties;

/**
 * The Leaderboard's By Year tab: rarity points year by year, and a
 * recap of the year picked from the chart, set in the leaderboard's own
 * rows. Answers the same platform keys as the other two tabs.
 */
export default function LeaderboardYears({
  platforms,
  games,
  onOpen,
}: {
  platforms: ShardPlatform[];
  /** The leaderboard's own game list, for each row's tint, completion and duplicates. */
  games: LeaderboardGame[];
  onOpen: (target: LeaderboardModalTarget) => void;
}) {
  const { data: timeline, loading } = useTimeline();
  const { data: switchByYear } = useSwitchBeatenByYear();
  const [picked, setPicked] = useState<number | null>(null);
  const [switchInfoOpen, setSwitchInfoOpen] = useState(false);

  const years = useMemo(() => timeline?.years ?? [], [timeline]);
  const selectedYear = picked ?? years[years.length - 1]?.year ?? null;
  const year = years.find((y) => y.year === selectedYear) ?? null;

  const byGame = useMemo(
    () => new Map(games.map((g) => [`${g.platform}/${g.id}`, g])),
    [games],
  );

  const months = useMemo(() => {
    if (selectedYear == null) return [];
    const byMonth = new Map((timeline?.months ?? []).map((m) => [m.month, m]));
    return Array.from({ length: 12 }, (_, i) => {
      const key = `${selectedYear}-${String(i + 1).padStart(2, '0')}`;
      return byMonth.get(key) ?? { month: key, count: 0, score: 0, platforms: {} };
    });
  }, [timeline, selectedYear]);

  if (!timeline) {
    return (
      <div className="leaderboard-years">
        {loading && (
          <div className="year-bars-skeleton" aria-hidden="true">
            {SKELETON_BAR_HEIGHTS.map((h, i) => (
              <span key={i} className="year-bars-skeleton-bar" style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }} />
            ))}
          </div>
        )}
        <p className="leaderboard-empty">{loading ? 'Loading the years…' : 'Could not load the years.'}</p>
      </div>
    );
  }

  const on = (p: ShardPlatform) => platforms.includes(p);
  const totals = year ? sumOf(year.platforms, platforms) : null;
  const topGames = year?.topGamesByScore.filter((g) => on(g.platform)) ?? [];
  const rarest = year?.rarestAchievements.filter((a) => on(a.platform)) ?? [];
  const completions = year?.completions.filter((c) => on(c.platform)) ?? [];
  const switchGames = switchByYear?.find((y) => y.year === selectedYear)?.games ?? [];
  // Matches build-timeline.mjs's UTC bucketing. Only the year still in
  // progress has months that haven't happened yet.
  const now = new Date();
  const monthsElapsed = selectedYear === now.getUTCFullYear() ? now.getUTCMonth() + 1 : 12;

  return (
    <div className="leaderboard-years">
      <YearBars years={years} platforms={platforms} selectedYear={selectedYear} onSelect={setPicked} />

      {year && totals && (
        <div className="year-recap">
          <div className="year-recap-header">
            <span className="year-recap-year">{year.year}</span>
            <span className="year-recap-totals">
              {fmtScore(totals.score)} pts &middot; {totals.count.toLocaleString()} achievements
            </span>
          </div>
          <MonthSparkline months={months} platforms={platforms} visibleCount={monthsElapsed} />

          {topGames.length === 0 && rarest.length === 0 && completions.length === 0 && (
            <p className="leaderboard-empty">Nothing on these platforms in {year.year}.</p>
          )}

          {topGames.length > 0 && (
            <section className="year-section">
              <h3 className="year-section-label">Top Games</h3>
              <ol className="leaderboard-list leaderboard-list--progress">
                {topGames.map((g, i) => {
                  const known = byGame.get(`${g.platform}/${g.id}`);
                  const complete = known ? known.earned === known.total : false;
                  return (
                    <li
                      key={`${g.platform}/${g.id}`}
                      className={`leaderboard-row${complete ? ' leaderboard-row--complete' : ''}`}
                      style={rowStyle(i)}
                      {...openProps({ platform: g.platform, id: g.id, title: g.title, dupeKey: known?.dupeKey }, onOpen)}
                    >
                      <span
                        className="leaderboard-row-art leaderboard-row-art--tint"
                        style={{ ['--row-tint' as string]: known?.tint ?? PLATFORM_TINT_FALLBACK[g.platform] ?? '#6f7684' } as React.CSSProperties}
                        aria-hidden="true"
                      />
                      <span className="leaderboard-rank">{i + 1}</span>
                      <Thumb platform={g.platform} gameId={g.id} icon={g.icon} />
                      <div className="leaderboard-main">
                        <div className="leaderboard-title">{g.title}</div>
                        <div className="leaderboard-meta">
                          <PlatformPill platform={g.platform} />
                          <span className={`leaderboard-completion${complete ? ' leaderboard-completion--complete' : ''}`}>
                            {complete && '✓ '}
                            {g.count} earned in {year.year}
                          </span>
                        </div>
                      </div>
                      <span className="leaderboard-score">{fmtScore(g.score)}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {rarest.length > 0 && (
            <section className="year-section">
              <h3 className="year-section-label">Rarest Pulls</h3>
              <ol className="leaderboard-list">
                {rarest.map((a, i) => (
                  <li
                    key={`${a.platform}/${a.gameId}/${a.name}`}
                    className="leaderboard-row"
                    style={rowStyle(i)}
                    {...openProps({ platform: a.platform, id: a.gameId, title: a.gameTitle }, onOpen)}
                  >
                    <span className="leaderboard-rank">{i + 1}</span>
                    <Thumb platform={a.platform} gameId={a.gameId} icon={a.icon} />
                    <div className="leaderboard-main">
                      <div className="leaderboard-title">{a.name}</div>
                      <div className="leaderboard-meta">
                        <PlatformPill platform={a.platform} />
                        <span className="leaderboard-completion">
                          {a.gameTitle} &middot; earned {formatDate(a.earnedAt)}
                        </span>
                      </div>
                    </div>
                    <span className="leaderboard-score">{a.rarity.toFixed(1)}%</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {completions.length > 0 && (
            <section className="year-section">
              <h3 className="year-section-label">100% Completions</h3>
              <ol className="leaderboard-list">
                {completions.map((c, i) => (
                  <li
                    key={`${c.platform}/${c.id}`}
                    className="leaderboard-row leaderboard-row--complete"
                    style={rowStyle(i)}
                    {...openProps({ platform: c.platform, id: c.id, title: c.title }, onOpen)}
                  >
                    <span
                      className="leaderboard-row-art leaderboard-row-art--tint"
                      style={{ ['--row-tint' as string]: c.tint ?? PLATFORM_TINT_FALLBACK[c.platform] ?? '#6f7684' } as React.CSSProperties}
                      aria-hidden="true"
                    />
                    <Thumb platform={c.platform} gameId={c.id} icon={c.icon} />
                    <div className="leaderboard-main">
                      <div className="leaderboard-title">{c.title}</div>
                      <div className="leaderboard-meta">
                        <PlatformPill platform={c.platform} />
                        <span className="leaderboard-completion leaderboard-completion--complete">✓ 100%</span>
                      </div>
                    </div>
                    <span className="year-completion-date">{formatDate(c.completedAt)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Switch and Switch 2 have no achievements, so a year of clears
              there is invisible to everything above. Covers rather than
              rows: there's no pill, progress or score to show for them. */}
          {switchGames.length > 0 && (
            <section className="year-section year-switch">
              <div className="year-section-head">
                <h3 className="year-section-label">Nintendon&rsquo;t</h3>
                <button
                  type="button"
                  className="leaderboard-info-btn"
                  onClick={() => setSwitchInfoOpen(true)}
                  aria-label="What this section is"
                  title="What this section is"
                >
                  ?
                </button>
              </div>
              <div className="year-switch-grid">
                {switchGames.map((g) => (
                  <div key={g.title} className="year-switch-item" title={g.title}>
                    <div className="year-switch-cover">
                      {g.coverUrl ? (
                        <SwitchCover src={g.coverUrl} />
                      ) : (
                        <span className="year-switch-cover-placeholder">{g.title}</span>
                      )}
                    </div>
                    <span className="year-switch-title">{g.title}</span>
                  </div>
                ))}
              </div>
              <SwitchInfoModal open={switchInfoOpen} onClose={() => setSwitchInfoOpen(false)} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
