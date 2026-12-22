import { useState } from 'react';
import type { AchievementShard } from '../types/game';
import { useAchievementList } from '../hooks/useAchievementList';
import { orderForMonitor } from '../utils/achievementOrder';
import { splitBySet } from '../utils/achievementSets';
import { PLATFORM_LABELS, formatDate } from '../utils/leaderboardFormat';
import CrtPage from './CrtPage';

/**
 * A game's full achievement list as a menu page on the monitor, in the
 * same OSD dress as the extras. Fetched only when opened: the lists are
 * one file per game (useAchievementList). A game on more than one
 * platform gets a tab per list, starting on the furthest along.
 */
export default function CrtAchievementsMenu({
  shards,
  onClose,
}: {
  shards: AchievementShard[];
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const shard = shards[index] ?? shards[0];
  const { list, loading } = useAchievementList(shard.platform, shard.id);
  const sections = list ? splitBySet(list) : [];

  // Floored, so 99.6% doesn't read as done; the meter under the
  // screen already draws the bar.
  const pct = shard.total > 0 ? Math.floor((shard.earned / shard.total) * 100) : 0;

  return (
    <CrtPage label="Achievements" className="crt-menu crt-achievements" onClose={onClose}>
      <div className="crt-menu-head">
        <span className="crt-menu-title">ACHIEVEMENTS</span>
        <button type="button" className="crt-menu-back" onClick={onClose}>
          ◂ BACK
        </button>
      </div>

      <div className="crt-achievements-summary">
        {/* Always names the platform; with only one there's nothing to
            switch to, so it's a lit label rather than a tab. */}
        {shards.length > 1 ? (
          <div className="crt-achievements-tabs" role="tablist" aria-label="Platform">
            {shards.map((s, i) => (
              <button
                key={`${s.platform}/${s.id}`}
                type="button"
                role="tab"
                aria-selected={i === index}
                className={`crt-achievements-tab${i === index ? ' crt-achievements-tab--on' : ''}`}
                onClick={() => setIndex(i)}
              >
                {PLATFORM_LABELS[s.platform]}
              </button>
            ))}
          </div>
        ) : (
          <span className="crt-achievements-tab crt-achievements-tab--on crt-achievements-tab--only">
            {PLATFORM_LABELS[shard.platform]}
          </span>
        )}
        <p className="crt-achievements-progress">
          {shard.earned}/{shard.total} <span className="crt-achievements-pct">{pct}%</span>
        </p>
      </div>

      <div className="crt-menu-body">
        {loading ? (
          <p className="crt-achievements-status crt-achievements-status--loading">LOADING</p>
        ) : sections.length === 0 ? (
          <p className="crt-achievements-status">NO DATA</p>
        ) : (
          sections.map((section) => (
            <section key={section.key} className="crt-menu-group">
              {sections.length > 1 && (
                <h3 className="crt-menu-label">
                  {section.label}
                  <span className="crt-menu-count">
                    {section.earned}/{section.achievements.length}
                  </span>
                </h3>
              )}
              <ul className="crt-achievements-list">
                {orderForMonitor(section.achievements).map((a) => (
                  <li
                    key={a.id}
                    className={`crt-achievement${a.earned ? ' crt-achievement--earned' : ''}`}
                  >
                    <span className="crt-achievement-check" aria-label={a.earned ? 'Earned' : 'Locked'}>
                      {a.earned ? '✓' : '·'}
                    </span>
                    <span className="crt-achievement-main">
                      <span className="crt-achievement-name">{a.name}</span>
                      {a.description ? (
                        <span className="crt-achievement-desc">{a.description}</span>
                      ) : (
                        a.hidden && <span className="crt-achievement-desc">Hidden</span>
                      )}
                      <span className="crt-achievement-meta">
                        {a.rarity != null ? `${a.rarity.toFixed(1)}% of players` : 'Rarity unknown'}
                        {a.earned && a.earnedAt ? ` · ${formatDate(a.earnedAt)}` : ''}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </CrtPage>
  );
}
