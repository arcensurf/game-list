import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AchievementData, ExtraContent, GameStatus, GameWithCover, PlatformLibraryEntry } from '../types/game';
import { buildTitleIndex, normalizeTitle, PLATFORM_FAMILIES } from '../utils/achievementMatch';
import { DATA_BASE } from '../utils/dataBase';
import PlatformPicker from './PlatformPicker';

// A failing endpoint doesn't reliably answer in JSON — Vite's own 500
// page is HTML, so res.json() rejects and takes the handler's error
// path down with it, which is how a failed save used to leave the form
// stuck on "Saving…" with both buttons disabled.
async function errorFrom(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ?? '';
  } catch {
    return `Request failed (${res.status})`;
  }
}

function serializeExtras(extras: ExtraContent[]): string {
  return extras
    .map((g) => `${g.label}: ${g.items.join(', ')}`)
    .join('\n');
}

function parseExtras(text: string): ExtraContent[] {
  if (!text.trim()) return [];
  return text
    .split('\n')
    .map((line) => {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) {
        return { label: 'DLC', items: line.split(',').map((s) => s.trim()).filter(Boolean) };
      }
      const label = line.slice(0, colonIdx).trim();
      const items = line.slice(colonIdx + 1).split(',').map((s) => s.trim()).filter(Boolean);
      return { label, items };
    })
    .filter((g) => g.items.length > 0);
}

// achievements.json is a few hundred KB and nothing the editor does
// changes it, so it's fetched once per session rather than once per
// form. The Manage view remounts this form on every row you step to, and
// re-parsing the whole file for each one made arrowing down the list lag.
let achievementsOnce: Promise<AchievementData | null> | null = null;
function loadAchievements(): Promise<AchievementData | null> {
  achievementsOnce ??= fetch(`${DATA_BASE}data/achievements.json`)
    .then((r) => (r.ok ? (r.json() as Promise<AchievementData>) : null))
    // May not be published yet — degrade to no hints, and let a later
    // form try again rather than caching the failure.
    .catch(() => {
      achievementsOnce = null;
      return null;
    });
  return achievementsOnce;
}

// Wraps a setter so a change marks the form dirty. Only user edits go
// through this: the tracking-ID autofill below writes the raw setters,
// so a form that has merely suggested an ID doesn't count as unsaved.
function touching<T>(set: (v: T) => void, touch: () => void): (v: T) => void {
  return (v) => {
    set(v);
    touch();
  };
}

// Local calendar date, not toISOString's UTC one — beating something late
// in the evening shouldn't stamp tomorrow.
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// A date that may be unknown. Empty is null on save, so clearing is how a
// date goes back to "don't know" rather than being stuck on a guess.
function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="edit-date">
      {label}
      <span className="edit-date-control">
        <input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
        {value ? (
          <button
            type="button"
            className="edit-date-clear"
            onClick={() => onChange('')}
            title="Clear: date unknown"
            aria-label={`Clear ${label.toLowerCase()} date`}
          >
            ×
          </button>
        ) : (
          <span className="edit-date-unknown">unknown</span>
        )}
      </span>
    </label>
  );
}

export default function EditGameForm({
  game,
  beatenTitles = [],
  onSaved,
  onDeleted,
  onRevert,
  onDirtyChange,
  cover,
}: {
  game: GameWithCover;
  /** Every beaten game's title: what a backlog entry can be a replay of. */
  beatenTitles?: string[];
  /** Rendered beside the status and dates — the cover button, from the Manage editor. */
  cover?: ReactNode;
  /** Called with the title as saved, which differs from game.title after a rename. */
  onSaved: (title: string) => void;
  onDeleted: () => void;
  onRevert: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [activeTab, setActiveTab] = useState<'game' | 'tracking'>('game');
  const [dirty, setDirty] = useState(false);
  const touch = () => setDirty(true);
  const [title, setTitleRaw] = useState(game.title);
  const [subtitle, setSubtitleRaw] = useState(game.subtitle ?? '');
  const [platforms, setPlatformsRaw] = useState<string[]>(game.platforms);
  const initialExtras = serializeExtras(game.extras);
  const [extras, setExtrasRaw] = useState(initialExtras);
  const [extrasOpen, setExtrasOpen] = useState(initialExtras.length > 0);
  const [isGameOfGames, setIsGameOfGamesRaw] = useState(!!game.gameOfGames);
  const [gameOfGamesTagline, setGameOfGamesTaglineRaw] = useState(game.gameOfGames || '');
  const [steamAppId, setSteamAppId] = useState(game.steamAppId?.toString() || '');
  const [psnNpCommId, setPsnNpCommId] = useState(game.psnNpCommId || '');
  const [xboxTitleId, setXboxTitleId] = useState(game.xboxTitleId || '');
  const [ffxivLodestoneId, setFfxivLodestoneId] = useState(game.ffxivLodestoneId || '');
  const setTitle = touching(setTitleRaw, touch);
  const setSubtitle = touching(setSubtitleRaw, touch);
  const setPlatforms = touching(setPlatformsRaw, touch);
  const setExtras = touching(setExtrasRaw, touch);
  const setIsGameOfGames = touching(setIsGameOfGamesRaw, touch);
  const setGameOfGamesTagline = touching(setGameOfGamesTaglineRaw, touch);
  const editSteamAppId = touching(setSteamAppId, touch);
  const editPsnNpCommId = touching(setPsnNpCommId, touch);
  const editXboxTitleId = touching(setXboxTitleId, touch);
  const editFfxivLodestoneId = touching(setFfxivLodestoneId, touch);
  const [status, setStatusRaw] = useState<GameStatus>(game.status ?? 'beaten');
  const [replayOf, setReplayOfRaw] = useState(game.replayOf ?? '');
  const setReplayOf = touching(setReplayOfRaw, touch);
  const [addedAt, setAddedAt] = useState(game.addedAt ?? '');
  const [beatenAt, setBeatenAt] = useState(game.beatenAt ?? '');
  const editAddedAt = touching(setAddedAt, touch);
  const editBeatenAt = touching(setBeatenAt, touch);
  // Moving to Beaten stamps today if there's no date yet, same as
  // /api/mark-beaten — clear it if the real day isn't known.
  const setStatus = (next: GameStatus) => {
    setStatusRaw(next);
    if (next === 'beaten' && !beatenAt) setBeatenAt(today());
    touch();
  };

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  // A form unmounting dirty (the parent confirmed a discard) mustn't
  // leave the parent believing the next game's form is dirty too.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const [data, setData] = useState<AchievementData | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Follows the form, not the saved game, so switching status shows the
  // fields that status uses before it's saved.
  const isBacklog = status === 'backlog';

  const index = useMemo(() => buildTitleIndex(data), [data]);

  const findIdForEntry = (
    map: Record<string, PlatformLibraryEntry> | undefined,
    entry: PlatformLibraryEntry,
  ): string | null => {
    if (!map) return null;
    for (const [id, e] of Object.entries(map)) if (e === entry) return id;
    return null;
  };

  useEffect(() => {
    let cancelled = false;
    loadAchievements()
      .then((d) => {
        if (cancelled || !d) return;
        setData(d);
        const norm = normalizeTitle(game.title);
        const idx = buildTitleIndex(d);
        if (!game.steamAppId) {
          const m = idx.steam.get(norm);
          if (m) {
            const id = findIdForEntry(d.steam, m);
            if (id) setSteamAppId(id);
          }
        }
        if (!game.psnNpCommId) {
          const m = idx.psn.get(norm);
          if (m) {
            const id = findIdForEntry(d.psn, m);
            if (id) setPsnNpCommId(id);
          }
        }
        if (!game.xboxTitleId) {
          const m = idx.xbox.get(norm);
          if (m) {
            const id = findIdForEntry(d.xbox, m);
            if (id) setXboxTitleId(id);
          }
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const normalizedTitle = normalizeTitle(title);
  const steamMatchEntry = index.steam.get(normalizedTitle) ?? null;
  const psnMatchEntry = index.psn.get(normalizedTitle) ?? null;
  const xboxMatchEntry = index.xbox.get(normalizedTitle) ?? null;
  const steamMatch = steamMatchEntry
    ? { entry: steamMatchEntry, id: findIdForEntry(data?.steam, steamMatchEntry) }
    : null;
  const psnMatch = psnMatchEntry
    ? { entry: psnMatchEntry, id: findIdForEntry(data?.psn, psnMatchEntry) }
    : null;
  const xboxMatch = xboxMatchEntry
    ? { entry: xboxMatchEntry, id: findIdForEntry(data?.xbox, xboxMatchEntry) }
    : null;

  const showSteam = platforms.some((p) => PLATFORM_FAMILIES.steam.has(p));
  const showPsn = platforms.some((p) => PLATFORM_FAMILIES.psn.has(p));
  const showXbox = platforms.some((p) => PLATFORM_FAMILIES.xbox.has(p));
  const showFfxiv = /ffxiv|final fantasy xiv/i.test(title);
  // Badge counts only IDs whose section is actually rendered, so the
  // number always matches what the user sees inside the tab.
  const trackingCount =
    (showSteam && steamAppId ? 1 : 0) +
    (showPsn && psnNpCommId ? 1 : 0) +
    (showXbox && xboxTitleId ? 1 : 0) +
    (showFfxiv && ffxivLodestoneId ? 1 : 0);

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/delete-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: game.title }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event('games-updated'));
        onDeleted();
        return;
      }
      setError((await errorFrom(res)) || 'Failed to delete');
    } catch {
      setError("Couldn't reach the dev server.");
    }
    setSaving(false);
    setConfirmDelete(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    try {
      const res = await fetch('/api/edit-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalTitle: game.title,
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          platforms,
          extras: parseExtras(extras),
          gameOfGames: isGameOfGames ? gameOfGamesTagline.trim() || null : null,
          steamAppId: steamAppId ? Number(steamAppId) : null,
          psnNpCommId: psnNpCommId.trim() || null,
          xboxTitleId: xboxTitleId.trim() || null,
          ffxivLodestoneId: ffxivLodestoneId.trim() || null,
          status,
          addedAt: addedAt || null,
          beatenAt: beatenAt || null,
          // Sent whatever the status: switching a replay to Beaten is how
          // it gets folded into its original (the API does the fold).
          replayOf: replayOf.trim() || null,
        }),
      });

      if (res.ok) {
        // A replay saved as beaten folds into its original and is gone,
        // so the editor follows it there.
        const saved = (await res.json()) as { title?: string };
        window.dispatchEvent(new Event('games-updated'));
        setDirty(false);
        setSaving(false);
        onSaved(saved.title ?? title.trim());
        return;
      }
      setError((await errorFrom(res)) || 'Failed to save');
    } catch {
      setError("Couldn't reach the dev server.");
    }
    setSaving(false);
  };

  return (
    <form
      className="add-game-form edit-game-form"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        // ⌘S / Ctrl+S saves rather than offering to download the page.
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
    >
      <div className="manage-editor-head">
        {cover}
        <div className="manage-editor-meta">
          <div className="edit-status" role="radiogroup" aria-label="Status">
            {(['beaten', 'backlog'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={status === s}
                className={`edit-status-option${status === s ? ' edit-status-option--active' : ''}`}
                onClick={() => status !== s && setStatus(s)}
              >
                {s === 'beaten' ? 'Beaten' : 'Backlog'}
              </button>
            ))}
          </div>
          {/* Both dates show whatever the status: a beaten game that came
              through the backlog keeps its added date, and that span is
              the only record of how long it sat there. */}
          <DateField label="Added" value={addedAt} onChange={editAddedAt} />
          <DateField label="Beaten" value={beatenAt} onChange={editBeatenAt} />
          {game.achievements && (
            <p className="edit-achievements">
              {game.achievements.best.earned}/{game.achievements.best.total} achievements
            </p>
          )}
        </div>
      </div>
      <div className="edit-modal-header">
        <div className="edit-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'game'}
            className={`edit-tab${activeTab === 'game' ? ' edit-tab--active' : ''}`}
            onClick={() => setActiveTab('game')}
          >
            Game
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tracking'}
            className={`edit-tab${activeTab === 'tracking' ? ' edit-tab--active' : ''}`}
            onClick={() => setActiveTab('tracking')}
          >
            Tracking
            {trackingCount > 0 && (
              <span className="edit-tab-badge">{trackingCount}</span>
            )}
          </button>
        </div>
      </div>
      {error && <p className="add-game-error">{error}</p>}

      {activeTab === 'game' && (
        <>
          <label>
            Title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>
          <label>
            Subtitle
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Optional — edition, remaster, region"
            />
          </label>
          <PlatformPicker selected={platforms} onChange={setPlatforms} />
          {/* Stays up once linked, even switched to Beaten, so it's clear
              what saving will do. */}
          {(isBacklog || game.replayOf) && (
            <label>
              Replay of
              <input
                type="text"
                list="edit-replay-of-options"
                value={replayOf}
                onChange={(e) => setReplayOf(e.target.value)}
                placeholder="Optional — a beaten game this remakes or replays"
              />
              <datalist id="edit-replay-of-options">
                {beatenTitles.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              {replayOf.trim() && (
                <span className="edit-replay-hint">
                  {isBacklog
                    ? `Marking it beaten adds its platform to ${replayOf.trim()} instead of adding a new game.`
                    : `Saving folds this into ${replayOf.trim()}: its platform is added there and this entry goes.`}
                </span>
              )}
            </label>
          )}
          {!isBacklog && (
            <div className="form-field">
              <button
                type="button"
                className="extras-toggle"
                onClick={() => setExtrasOpen((v) => !v)}
                aria-expanded={extrasOpen}
              >
                <span className={`extras-caret${extrasOpen ? ' extras-caret--open' : ''}`}>›</span>
                Extras
                <span className="extras-toggle-summary">
                  {extras.trim()
                    ? `${parseExtras(extras).length} group${parseExtras(extras).length === 1 ? '' : 's'}`
                    : 'none'}
                </span>
              </button>
              {extrasOpen && (
                <textarea
                  value={extras}
                  onChange={(e) => setExtras(e.target.value)}
                  rows={3}
                  placeholder={"DLC: Expansion 1, Expansion 2\nPaths: Route A, Route B"}
                />
              )}
            </div>
          )}
          {!isBacklog && (
            <div className={`gog-row${isGameOfGames ? ' gog-row--active' : ''}`}>
              <label className="gog-toggle">
                <input
                  type="checkbox"
                  className="gog-checkbox-hidden"
                  checked={isGameOfGames}
                  onChange={(e) => setIsGameOfGames(e.target.checked)}
                />
                <span className="gog-star" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="14" height="14">
                    <path
                      d="M12 2l2.92 6.91L22 9.97l-5.5 4.92L18.18 22 12 18.27 5.82 22l1.68-7.11L2 9.97l7.08-1.06L12 2z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
                <span className="gog-label">Game of Games</span>
              </label>
              {isGameOfGames && (
                <input
                  type="text"
                  className="gog-tagline"
                  value={gameOfGamesTagline}
                  onChange={(e) => setGameOfGamesTagline(e.target.value)}
                  placeholder='Tagline — e.g. The "memorable quote" game'
                />
              )}
            </div>
          )}
        </>
      )}

      {activeTab === 'tracking' && (
        <div className="tracking-tab">
          {!showSteam && !showPsn && !showXbox && !showFfxiv && (
            <p className="tracking-empty">
              No tracking applies. Add a Steam, PlayStation, or Xbox platform to surface ID overrides, or include "FFXIV" in the title for a Lodestone field.
            </p>
          )}
          {showSteam && (
            <label>
              Steam App ID (override)
              <input
                type="text"
                value={steamAppId}
                onChange={(e) => editSteamAppId(e.target.value)}
                placeholder="e.g. 400 for Portal"
              />
              {steamMatch && (
                <span className="field-hint">
                  Steam library: {steamMatch.entry.title} · id {steamMatch.id}
                  {(steamMatch.entry.playtimeMinutes ?? 0) >= 60 &&
                    ` · ${Math.round((steamMatch.entry.playtimeMinutes ?? 0) / 60)}h played`}
                  {steamMatch.entry.total > 0 &&
                    ` · ${steamMatch.entry.earned}/${steamMatch.entry.total} achievements`}
                </span>
              )}
            </label>
          )}
          {showPsn && (
            <label>
              PSN NPCOMMID (override)
              <input
                type="text"
                value={psnNpCommId}
                onChange={(e) => editPsnNpCommId(e.target.value)}
                placeholder="e.g. NPWR01537_00"
              />
              {psnMatch && (
                <span className="field-hint">
                  PSN library: {psnMatch.entry.title} · {psnMatch.id} ·{' '}
                  {psnMatch.entry.earned}/{psnMatch.entry.total} trophies
                </span>
              )}
            </label>
          )}
          {showXbox && (
            <label>
              Xbox Title ID (override)
              <input
                type="text"
                value={xboxTitleId}
                onChange={(e) => editXboxTitleId(e.target.value)}
                placeholder="Xbox title ID"
              />
              {xboxMatch && (
                <span className="field-hint">
                  Xbox library: {xboxMatch.entry.title} · {xboxMatch.id} ·{' '}
                  {xboxMatch.entry.earned}/{xboxMatch.entry.total} achievements
                </span>
              )}
            </label>
          )}
          {showFfxiv && (
            <label>
              FFXIV Lodestone ID (override)
              <input
                type="text"
                value={ffxivLodestoneId}
                onChange={(e) => editFfxivLodestoneId(e.target.value)}
                placeholder="e.g. 21418122"
              />
            </label>
          )}
        </div>
      )}

      <div className="add-game-actions">
        <button
          type="button"
          className="delete-btn"
          onClick={handleDelete}
          disabled={saving}
        >
          {confirmDelete ? 'Confirm Delete' : 'Delete'}
        </button>
        <div className="add-game-actions-right">
          <button type="button" onClick={onRevert} disabled={!dirty || saving}>
            Revert
          </button>
          {/* Not gated on dirty: the Tracking tab can pre-fill IDs from a
              library match, and those only land in games.json on a save. */}
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </form>
  );
}
