import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LeaderboardGame } from '../types/game';
import { useGameCopies } from '../hooks/useGameCopies';
import { useLinkSaver } from '../hooks/useLinkSaver';
import { buildCopyEntries, type CopyEntry } from '../utils/copyEntries';
import {
  addCopyOps,
  copyLabel,
  gameLinkKey,
  memberFromKey,
  rejoinOps,
  saidSame,
  separateOps,
  type GameLinkMember,
  type GameLinks,
  type LinkOp,
} from '../utils/gameLinks';
import AddCopySearch from './AddCopySearch';
import LampToggle from './LampToggle';
import PlatformPill from './PlatformPill';
import { normalizeTitle } from '../utils/achievementMatch';

type CopyFilter = 'yours' | 'all';

const FILTERS: { id: CopyFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'yours', label: 'Manual' },
];

/**
 * Manage's Copies tab. A copy is one achievement list (a PSN trophy
 * list, a Steam app, ...), and two questions get answered here:
 *   - Same or separate: which copies are one game, for the leaderboard
 *     and By Year. Everything is separate unless its title matches or
 *     you've said it's the same; you can also say two are separate.
 *   - Carryover: which of a game's copies share achievements (a save or
 *     a re-release carried them across), so By Year counts each once.
 * Not games.json entries — its own list, beside its own editor, laid
 * out like the Games tab so it works the same way.
 *
 * Every call writes overrides/game-links.json and the dev server
 * rebuilds, so the list here and the leaderboard both catch up at once.
 */
export default function ManageCopies({ modes }: { modes: ReactNode }) {
  const { games, links, loading, failed } = useGameCopies();
  const { busy, status, setStatus, run } = useLinkSaver();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CopyFilter>('all');
  // A copy's key rather than an entry's, so the selection follows the
  // game through a rebuild that regroups it.
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // Picking another game drops the last save's line, which was about
  // the game before.
  const select = (key: string) => {
    setSelectedKey(key);
    setStatus(null);
  };
  const searchRef = useRef<HTMLInputElement>(null);

  const entries = buildCopyEntries(games, links);
  const listed = entries.filter((e) => !e.lone);
  const counts = { yours: listed.filter((e) => e.yours).length, all: listed.length };
  const q = query.trim().toLowerCase();
  const matches = (e: CopyEntry) =>
    !q || e.members.some((m) => m.title.toLowerCase().includes(q) || copyLabel(m).toLowerCase().includes(q));
  // Single copies with nothing said about them join only a search on
  // All, after the rest: a game has to be in the list to add a copy to.
  const visible = [
    ...listed.filter((e) => (filter === 'all' || e.yours) && matches(e)),
    ...(q && filter === 'all' ? entries.filter((e) => e.lone && matches(e)) : []),
  ];
  const selected =
    entries.find((e) => e.members.some((m) => gameLinkKey(m) === selectedKey)) ?? visible[0] ?? null;

  // The Games tab's keys: / to search, ↑ ↓ to step the list.
  const step = useRef<(delta: number) => void>(() => {});
  // Kept current from an effect: the key listener below is set up once.
  useEffect(() => {
    step.current = (delta) => {
      const i = visible.findIndex((e) => e === selected);
      const next = visible[Math.min(Math.max(i + delta, 0), visible.length - 1)];
      if (next) select(next.id);
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, select, textarea')) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        step.current(e.key === 'ArrowDown' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="manage">
      <div className="manage-list-pane">
        <div className="manage-toolbar">
          {modes}
          <input
            ref={searchRef}
            className="manage-search"
            type="search"
            placeholder="Search title or platform  ( / )"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visible[0]) {
                select(visible[0].id);
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                if (query) setQuery('');
                else e.currentTarget.blur();
              }
            }}
          />
          <div className="manage-filters">
            <div className="lamp-group" role="radiogroup" aria-label="Filter">
              {FILTERS.map(({ id, label }) => (
                <LampToggle
                  key={id}
                  kind="radio"
                  on={filter === id}
                  onClick={() => setFilter(id)}
                  label={
                    <>
                      {label} <span className="manage-filter-count">{counts[id]}</span>
                    </>
                  }
                />
              ))}
            </div>
          </div>
        </div>
        {loading ? (
          <p className="manage-empty">Loading…</p>
        ) : failed ? (
          <p className="manage-empty">Couldn&rsquo;t load the copies from the dev server.</p>
        ) : visible.length === 0 ? (
          <p className="manage-empty">Nothing matches.</p>
        ) : (
          <ul className="manage-list" role="listbox" aria-label="Games with copies">
            {visible.map((entry) => (
              <CopiesRow
                key={entry.id}
                entry={entry}
                selected={entry === selected}
                onSelect={() => select(entry.id)}
              />
            ))}
          </ul>
        )}
      </div>

      <aside className="manage-editor-pane">
        {selected ? (
          <CopiesEditor
            entry={selected}
            games={games}
            links={links}
            busy={busy}
            status={status}
            run={run}
            onStay={setSelectedKey}
          />
        ) : (
          <p className="manage-empty">{loading ? 'Loading…' : 'Pick a game.'}</p>
        )}
      </aside>
    </div>
  );
}

function CopiesRow({ entry, selected, onSelect }: { entry: CopyEntry; selected: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  const icon = entry.members.find((m) => m.icon)?.icon;

  return (
    <li
      ref={ref}
      className={`manage-row${selected ? ' manage-row--selected' : ''}`}
      aria-selected={selected}
      role="option"
      onClick={onSelect}
    >
      <span className="manage-row-thumb manage-row-thumb--icon">
        {icon && <img src={icon} alt="" loading="lazy" decoding="async" />}
      </span>
      <span className="manage-row-name">
        <span className="manage-row-title">{entry.title}</span>
      </span>
      <span className="copies-row-platforms">
        {entry.members.map((m) => (
          <PlatformPill key={gameLinkKey(m)} platform={m.platform} />
        ))}
      </span>
      <span className="manage-row-flags">
        {entry.calls.separate && <span className="manage-flag manage-flag--backlog">Separate</span>}
        {entry.calls.carryover && <span className="manage-flag manage-flag--backlog">Carryover</span>}
      </span>
    </li>
  );
}

function CopiesEditor({
  entry,
  games,
  links,
  busy,
  status,
  run,
  onStay,
}: {
  entry: CopyEntry;
  games: LeaderboardGame[];
  links: GameLinks;
  busy: boolean;
  status: string | null;
  run: (ops: LinkOp[], done: string) => void;
  /** Keep the editor on the game through a save, by one of its copies. */
  onStay: (key: string) => void;
}) {
  const byKey = new Map(games.map((g) => [gameLinkKey(g), g]));
  const memberKeys = new Set(entry.members.map(gameLinkKey));
  const best = entry.members[0];
  const icon = entry.members.find((m) => m.icon)?.icon;
  const nameOf = (key: string) => copyLabel(memberFromKey(key), byKey.get(key)?.title ?? memberFromKey(key).id);
  // A copy's label in this game: the platform, plus the title when it
  // isn't the game's own (two PSN copies need telling apart).
  // Two copies that still read alike (FF7 Remake's PS4 and Intergrade
  // lists are both "PSN") get their progress added.
  const baseName = (key: string) => {
    const title = byKey.get(key)?.title;
    return copyLabel(memberFromKey(key), title && title !== entry.title ? title : undefined);
  };
  const shortName = (key: string) => {
    const name = baseName(key);
    const g = byKey.get(key);
    const alike = entry.members.some((m) => gameLinkKey(m) !== key && baseName(gameLinkKey(m)) === name);
    return alike && g ? `${name} ${g.earned}/${g.total}` : name;
  };

  // shortName as a platform pill plus whatever else tells it apart.
  const detailOf = (key: string) => {
    const g = byKey.get(key);
    const title = g && g.title !== entry.title ? g.title : '';
    const platform = memberFromKey(key).platform;
    const alike = entry.members.some(
      (m) => gameLinkKey(m) !== key && m.platform === platform && (m.title !== entry.title ? m.title : '') === title,
    );
    return [title, alike && g ? `${g.earned}/${g.total}` : ''].filter(Boolean).join(' · ');
  };

  // A copy's game, itself included — the other side of an add.
  const groupOf = (key: string) => {
    const dupeKey = byKey.get(key)?.dupeKey;
    return dupeKey ? games.filter((g) => g.dupeKey === dupeKey).map(gameLinkKey) : [key];
  };

  // Copies you've said are separate from this game, one line each.
  const separated = [
    ...new Set(
      links.splits
        .filter(([x, y]) => memberKeys.has(x) !== memberKeys.has(y))
        .map(([x, y]) => (memberKeys.has(x) ? y : x)),
    ),
  ];

  // Manual: in this game only because you said so — no other copy here
  // shares its title. Everything else is automatic.
  const isManual = (m: LeaderboardGame) => {
    const others = entry.members.filter((o) => o !== m);
    const title = normalizeTitle(m.title);
    return (
      saidSame(links, gameLinkKey(m), others.map(gameLinkKey)) &&
      !others.some((o) => normalizeTitle(o.title) === title)
    );
  };
  const manual = entry.members.filter(isManual);
  const automatic = entry.members.filter((m) => !isManual(m));

  const copySection = (label: string, copies: LeaderboardGame[]) =>
    copies.length > 0 && (
      <section className="editor-section">
        <h3 className="editor-section-head">{label}</h3>
        {copies.map((m) => {
          const key = gameLinkKey(m);
          const others = entry.members.filter((o) => o !== m);
          return (
            <div key={key} className="copy-row">
              <PlatformPill platform={m.platform} />
              <span className="copy-row-title">{m.title}</span>
              <span className="copy-row-figures">
                {m.earned}/{m.total} · {Math.round(m.score).toLocaleString()} pts
              </span>
              {others.length > 0 && (
                <button
                  type="button"
                  className="dev-btn dev-btn--danger"
                  disabled={busy}
                  onClick={() => {
                    // Stay on the game, not on the copy that just left it.
                    onStay(gameLinkKey(others[0]));
                    run(separateOps(links, m, others), `${shortName(key)} is a separate game now.`);
                  }}
                >
                  Separate
                </button>
              )}
            </div>
          );
        })}
      </section>
    );

  const carryover = links.carryover.filter(([x, y]) => memberKeys.has(x) && memberKeys.has(y));

  return (
    <div className="game-editor copies-editor">
      <div className="game-editor-head">
        <span className="manage-editor-cover copies-editor-icon">
          {icon ? <img src={icon} alt="" /> : <span className="manage-editor-cover-empty">No art</span>}
        </span>
        <div className="game-editor-id">
          <p className="game-editor-kicker">Copies</p>
          <h2 className="game-editor-title">{entry.title}</h2>
          <p className="game-editor-stat">
            {entry.members.length === 1 ? 'One copy' : `${entry.members.length} copies`} · best{' '}
            {Math.round(best.score).toLocaleString()} pts
          </p>
        </div>
      </div>

      {/* How each copy got here: its title matches another's, or only
          because you said so. A game with both gets both headings. */}
      {/* A copy on its own is already the head; only what it's
          separated from is worth a section. */}
      {entry.members.length > 1 && copySection('Automatic', automatic)}
      {entry.members.length > 1 && copySection('Manual', manual)}

      {separated.length > 0 && (
        <section className="editor-section">
          <h3 className="editor-section-head">Separated from</h3>
          {separated.map((key) => {
            const copy = byKey.get(key);
            return (
              <div key={key} className="copy-line">
                <CopyName platform={memberFromKey(key).platform} detail={copy?.title ?? key} />
                <button
                  type="button"
                  className="dev-btn"
                  disabled={busy || !copy}
                  onClick={() =>
                    copy && run(rejoinOps(links, copy, entry.members), `${nameOf(key)} is the same game again.`)
                  }
                >
                  Same game
                </button>
              </div>
            );
          })}
        </section>
      )}

      {entry.members.length > 1 && (
        <section className="editor-section">
          <h3 className="editor-section-head">Achievement carryover</h3>
          <p className="editor-hint">Connect copies that share achievements between versions.</p>
          {carryover.map(([x, y]) => (
            <div key={`${x}|${y}`} className="copy-line copy-line--sharing">
              <span className="copy-line-name">
                <span className="copy-line-mark">Sharing</span>
                <CopyName platform={memberFromKey(x).platform} detail={detailOf(x)} />
                <span aria-hidden="true">↔</span>
                <CopyName platform={memberFromKey(y).platform} detail={detailOf(y)} />
              </span>
              <button
                type="button"
                className="dev-btn"
                disabled={busy}
                onClick={() =>
                  run(
                    [[memberFromKey(x), memberFromKey(y), 'uncarryover']],
                    `${shortName(x)} and ${shortName(y)} count separately again.`,
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
          <AddCarryover
            members={entry.members}
            existing={carryover}
            nameOf={shortName}
            busy={busy}
            onAdd={(x, y) =>
              run(
                [[memberFromKey(x), memberFromKey(y), 'carryover']],
                `${shortName(x)} and ${shortName(y)} share achievements.`,
              )
            }
          />
        </section>
      )}

      <section className="editor-section">
        <h3 className="editor-section-head">Add a copy</h3>
        <AddCopySearch
          candidates={games}
          exclude={memberKeys}
          busy={busy}
          onPick={(g) => {
            const added = memberFromKey(`${g.platform}/${g.id}`);
            const there = new Set(groupOf(gameLinkKey(added)));
            run(addCopyOps(links, best, added, new Set(memberKeys), there), `${copyLabel(g, g.title)} is the same game now.`);
          }}
        />
      </section>

      {status && (
        <p className="copy-status" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

/**
 * Pick two of a game's copies that share achievements. Closed until
 * asked for, and opens with nothing picked: two filled-in dropdowns
 * read as a carryover that's already set.
 */
function AddCarryover({
  members,
  existing,
  nameOf,
  busy,
  onAdd,
}: {
  members: LeaderboardGame[];
  existing: [string, string][];
  nameOf: (key: string) => string;
  busy: boolean;
  onAdd: (a: string, b: string) => void;
}) {
  const keys = members.map(gameLinkKey);
  const [open, setOpen] = useState(false);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const close = () => {
    setOpen(false);
    setA('');
    setB('');
  };

  if (!open) {
    return (
      <button type="button" className="dev-btn copy-carryover-open" disabled={busy} onClick={() => setOpen(true)}>
        + Add carryover
      </button>
    );
  }

  const pair = [a, b].sort();
  const taken = existing.some(([x, y]) => x === pair[0] && y === pair[1]);
  const ready = a && b && a !== b && !taken;
  const picker = (value: string, set: (v: string) => void, other: string) => (
    <select value={value} disabled={busy} onChange={(e) => set(e.target.value)}>
      <option value="">Pick a copy</option>
      {keys.map((key) => (
        <option key={key} value={key} disabled={key === other}>
          {nameOf(key)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="copy-carryover-add">
      {picker(a, setA, b)}
      <span aria-hidden="true">↔</span>
      {picker(b, setB, a)}
      <button
        type="button"
        className="dev-btn dev-btn--primary"
        disabled={busy || !ready}
        onClick={() => {
          onAdd(a, b);
          close();
        }}
      >
        Share achievements
      </button>
      <button type="button" className="dev-btn dev-btn--ghost" onClick={close}>
        Cancel
      </button>
    </div>
  );
}

/** A copy named the way the rest of the app names one: its platform's pill, then what tells it apart. */
function CopyName({ platform, detail }: { platform: GameLinkMember['platform']; detail?: string }) {
  return (
    <span className="copy-name">
      <PlatformPill platform={platform} />
      {detail && <span className="copy-name-detail">{detail}</span>}
    </span>
  );
}
