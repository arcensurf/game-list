import { useEffect, useState, type ReactNode } from 'react';
import type { ExtraContent, GameStatus, GameWithCover } from '../types/game';
import LampToggle from './LampToggle';
import StatusLamps from './StatusLamps';
import DateField from './DateField';
import ReleaseDateField from './ReleaseDateField';
import LineupLinkFields from './LineupLinkFields';
import PlatformPicker from './PlatformPicker';
import TrackingFields, { type TrackingIds } from './TrackingFields';
import EditorSection, { EditorRow } from './EditorSection';
import { useLibraryMatches } from '../hooks/useLibraryMatches';
import { extraGroupFor, linkBody, type LinkKind, type LinkTarget } from '../utils/lineupLink';
import { parseReleaseInput, releaseInputOf } from '../utils/releaseDate';
import { PLATFORM_FAMILIES } from '../utils/achievementMatch';
import { today } from '../utils/localDate';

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

function post(url: string, body: unknown): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function serializeExtras(extras: ExtraContent[]): string {
  return extras.map((g) => `${g.label}: ${g.items.join(', ')}`).join('\n');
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

// Wraps a setter so a change marks the form dirty. Only user edits go
// through this: the tracking-ID autofill below writes the raw setter,
// so a form that has merely suggested an ID doesn't count as unsaved.
function touching<T>(set: (v: T) => void, touch: () => void): (v: T) => void {
  return (v) => {
    set(v);
    touch();
  };
}

/**
 * The Manage editor's form: a game's details, its status and whatever
 * that status uses, and its tracking IDs, over one action bar. With
 * `isNew` it's a draft of a game not yet in games.json, and saving adds
 * it — adding and editing are the same form, rather than a popup that
 * knows half the fields handing over to this one for the rest.
 */
export default function EditGameForm({
  game,
  isNew = false,
  linkTargets = [],
  onSaved,
  onDeleted,
  onDiscard,
  onRevert,
  onDirtyChange,
  cover,
}: {
  game: GameWithCover;
  isNew?: boolean;
  /** Every beaten game's title: what a lineup entry can be linked to. */
  linkTargets?: LinkTarget[];
  /** The cover button, from the Manage editor. */
  cover?: ReactNode;
  /** Called with the title as saved, which differs from game.title after a
      rename; `pickCover` when a draft was added from its cover slot. */
  onSaved: (title: string, pickCover?: boolean) => void;
  onDeleted: () => void;
  /** A draft's way out: drops it without adding anything. */
  onDiscard?: () => void;
  onRevert: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [dirty, setDirty] = useState(false);
  const touch = () => setDirty(true);
  const [title, setTitleRaw] = useState(game.title);
  const [subtitle, setSubtitleRaw] = useState(game.subtitle ?? '');
  const [platforms, setPlatformsRaw] = useState<string[]>(game.platforms);
  const [extras, setExtrasRaw] = useState(serializeExtras(game.extras));
  const [isGameOfGames, setIsGameOfGamesRaw] = useState(!!game.gameOfGames);
  const [gameOfGamesTagline, setGameOfGamesTaglineRaw] = useState(game.gameOfGames || '');
  const [ids, setIds] = useState<TrackingIds>({
    steam: game.steamAppId?.toString() || '',
    psn: game.psnNpCommId || '',
    xbox: game.xboxTitleId || '',
    ffxiv: game.ffxivLodestoneId || '',
  });
  const setTitle = touching(setTitleRaw, touch);
  const setSubtitle = touching(setSubtitleRaw, touch);
  const setPlatforms = touching(setPlatformsRaw, touch);
  const setExtras = touching(setExtrasRaw, touch);
  const setIsGameOfGames = touching(setIsGameOfGamesRaw, touch);
  const setGameOfGamesTagline = touching(setGameOfGamesTaglineRaw, touch);
  const editId = (key: keyof TrackingIds, value: string) => {
    setIds((prev) => ({ ...prev, [key]: value }));
    touch();
  };
  const [status, setStatusRaw] = useState<GameStatus>(game.status ?? 'beaten');
  const [linkKind, setLinkKindRaw] = useState<LinkKind>(
    game.extraOf ? 'extra' : game.replayOf ? 'replay' : 'none',
  );
  const [linkTarget, setLinkTargetRaw] = useState(game.extraOf ?? game.replayOf ?? '');
  const [extraGroup, setExtraGroupRaw] = useState(game.extraGroup ?? '');
  const setLinkKind = touching(setLinkKindRaw, touch);
  const setLinkTarget = touching(setLinkTargetRaw, touch);
  const setExtraGroup = touching(setExtraGroupRaw, touch);
  const [releaseDate, setReleaseDateRaw] = useState(releaseInputOf(game.releaseDate));
  const setReleaseDate = touching(setReleaseDateRaw, touch);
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

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Follows the form, not the saved game, so switching status shows the
  // fields that status uses before it's saved.
  const isBacklog = status === 'backlog';
  // A replay can go without a name: the dev API files it as "<original>
  // (Replay)", since it can't share the original's title.
  const unnamedReplay = isNew && isBacklog && linkKind === 'replay' && !!linkTarget.trim();

  // A game with no override is pre-filled from the library match on its
  // saved title, once the library loads. Raw setter: a suggestion isn't
  // an edit, though saving will keep it.
  const library = useLibraryMatches(title, (match) => {
    const fill = (family: 'steam' | 'psn' | 'xbox', had: unknown) =>
      had ? null : (match(family, game.title)?.id ?? null);
    const steam = fill('steam', game.steamAppId);
    const psn = fill('psn', game.psnNpCommId);
    const xbox = fill('xbox', game.xboxTitleId);
    if (steam || psn || xbox) {
      setIds((prev) => ({
        ...prev,
        steam: steam ?? prev.steam,
        psn: psn ?? prev.psn,
        xbox: xbox ?? prev.xbox,
      }));
    }
  });

  const showTracking = {
    steam: platforms.some((p) => PLATFORM_FAMILIES.steam.has(p)),
    psn: platforms.some((p) => PLATFORM_FAMILIES.psn.has(p)),
    xbox: platforms.some((p) => PLATFORM_FAMILIES.xbox.has(p)),
    ffxiv: /ffxiv|final fantasy xiv/i.test(title),
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSaving(true);
    try {
      const res = await post('/api/delete-game', { title: game.title });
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

  // A draft can only link from the lineup (the dev API's add-game refuses
  // otherwise); a saved game sends its link whatever the status, since
  // switching a linked entry to Beaten is how it gets folded.
  const link = linkBody(
    isNew && !isBacklog ? 'none' : linkKind,
    linkTarget,
    extraGroupFor(linkTargets, linkTarget, extraGroup),
  );
  const release = (isBacklog && parseReleaseInput(releaseDate)) || null;

  const editBody = (originalTitle: string, savedTitle: string) => ({
    originalTitle,
    title: savedTitle,
    subtitle: subtitle.trim() || null,
    platforms,
    extras: parseExtras(extras),
    gameOfGames: isGameOfGames ? gameOfGamesTagline.trim() || null : null,
    steamAppId: ids.steam ? Number(ids.steam) : null,
    psnNpCommId: ids.psn.trim() || null,
    xboxTitleId: ids.xbox.trim() || null,
    ffxivLodestoneId: ids.ffxiv.trim() || null,
    status,
    addedAt: addedAt || null,
    beatenAt: beatenAt || null,
    ...link,
    releaseDate: release,
  });

  // Adding is two calls: add-game files the entry (and names an unnamed
  // replay), then edit-game writes everything add-game doesn't take. If
  // the second fails the game still exists, so the editor moves to it
  // either way and the rest can be saved again from there.
  const add = async (pickCover: boolean) => {
    const res = await post('/api/add-game', {
      title: title.trim(),
      subtitle: subtitle.trim() || null,
      platforms,
      status,
      ...link,
      releaseDate: release,
    });
    if (!res.ok) return setError((await errorFrom(res)) || 'Failed to add game');
    const added = ((await res.json().catch(() => ({}))) as { title?: string }).title ?? title.trim();
    await post('/api/edit-game', editBody(added, added)).catch(() => null);
    window.dispatchEvent(new Event('games-updated'));
    setDirty(false);
    onSaved(added, pickCover);
  };

  const save = async () => {
    const res = await post('/api/edit-game', editBody(game.title, title.trim()));
    if (!res.ok) return setError((await errorFrom(res)) || 'Failed to save');
    // A replay saved as beaten folds into its original and is gone, so
    // the editor follows it there.
    const saved = (await res.json()) as { title?: string };
    window.dispatchEvent(new Event('games-updated'));
    setDirty(false);
    onSaved(saved.title ?? title.trim());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() && !unnamedReplay) {
      setError('Title required');
      return;
    }
    // Only checked where it shows; a bad one left behind on a game moved
    // to Beaten is dropped rather than blocking the save.
    if (isBacklog && parseReleaseInput(releaseDate) === null) {
      setError('Release date must be 2027, 03/2027, 03/12/2027 or TBA');
      return;
    }
    setSaving(true);
    try {
      // A draft's cover slot is a submit button too: a cover is saved
      // against a game in games.json, so picking one adds the game first.
      const submitter = (e.nativeEvent as SubmitEvent).submitter;
      await (isNew ? add(submitter?.dataset.then === 'cover') : save());
    } catch {
      setError("Couldn't reach the dev server.");
    }
    setSaving(false);
  };

  const shownTitle = title.trim() || (unnamedReplay ? `${linkTarget.trim()} (Replay)` : '');

  return (
    <form
      className="game-editor"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        // ⌘S / Ctrl+S saves rather than offering to download the page.
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
    >
      {/* What's being edited, at a glance: it follows the fields as you
          type, so a draft fills in as it's written. */}
      <header className="game-editor-head">
        {cover}
        <div className="game-editor-id">
          <p className="game-editor-kicker">
            {isNew ? 'New game' : isBacklog ? 'In the lineup' : 'Beaten'}
          </p>
          <h2 className={`game-editor-title${shownTitle ? '' : ' game-editor-title--blank'}`}>
            {shownTitle || 'Untitled'}
          </h2>
          {subtitle.trim() && <p className="game-editor-subtitle">{subtitle.trim()}</p>}
          {game.achievements && (
            <p className="game-editor-stat">
              {game.achievements.best.earned}/{game.achievements.best.total} achievements
            </p>
          )}
        </div>
      </header>

      <EditorSection title="Details">
        <label className="editor-row">
          <span className="editor-row-label">Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={unnamedReplay ? `Optional — ${linkTarget.trim()} (Replay)` : undefined}
            autoFocus={isNew}
          />
        </label>
        <label className="editor-row">
          <span className="editor-row-label">Subtitle</span>
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Optional — edition, remaster, region"
          />
        </label>
        <EditorRow label="Platforms">
          <PlatformPicker selected={platforms} onChange={setPlatforms} />
        </EditorRow>
      </EditorSection>

      <EditorSection title="Status">
        <EditorRow label="List">
          <StatusLamps value={status} onChange={setStatus} />
        </EditorRow>
        {/* Only the date the status uses. The other stays in the form
            state and is saved untouched, so a game that came through the
            lineup keeps its added date. */}
        {isBacklog ? (
          <DateField label="Added" value={addedAt} onChange={editAddedAt} />
        ) : (
          <DateField label="Beaten" value={beatenAt} onChange={editBeatenAt} />
        )}
        {isBacklog && (
          <ReleaseDateField id="edit-release-date" value={releaseDate} onChange={setReleaseDate} />
        )}
        {/* Stays up once linked, even switched to Beaten, so it's clear
            what saving will do. */}
        {(isBacklog || (!isNew && (game.replayOf || game.extraOf))) && (
          <LineupLinkFields
            idPrefix="edit"
            kind={linkKind}
            target={linkTarget}
            group={extraGroup}
            targets={linkTargets}
            beaten={!isBacklog}
            onKind={setLinkKind}
            onTarget={setLinkTarget}
            onGroup={setExtraGroup}
          />
        )}
        {!isBacklog && (
          <label className="editor-row">
            <span className="editor-row-label">Extras</span>
            <textarea
              value={extras}
              onChange={(e) => setExtras(e.target.value)}
              rows={Math.max(2, extras.split('\n').length)}
              placeholder={'DLC: Expansion 1, Expansion 2\nPaths: Route A, Route B'}
            />
          </label>
        )}
        {!isBacklog && (
          <EditorRow>
            <LampToggle
              on={isGameOfGames}
              color="var(--gold-bright)"
              label="Game of Games"
              onClick={() => setIsGameOfGames(!isGameOfGames)}
            />
            {isGameOfGames && (
              <input
                type="text"
                className="gog-tagline"
                value={gameOfGamesTagline}
                onChange={(e) => setGameOfGamesTagline(e.target.value)}
                placeholder='Tagline — e.g. The "memorable quote" game'
              />
            )}
          </EditorRow>
        )}
      </EditorSection>

      <TrackingFields show={showTracking} ids={ids} matches={library} onChange={editId} />

      <footer className="game-editor-bar">
        {error && <p className="game-editor-error">{error}</p>}
        {isNew ? (
          <button type="button" className="dev-btn dev-btn--ghost" onClick={onDiscard} disabled={saving}>
            Discard
          </button>
        ) : (
          <button
            type="button"
            className="dev-btn dev-btn--ghost dev-btn--danger"
            onClick={handleDelete}
            onBlur={() => setConfirmDelete(false)}
            disabled={saving}
          >
            {confirmDelete ? 'Really delete?' : 'Delete'}
          </button>
        )}
        <span className="game-editor-state" aria-live="polite">
          {saving ? 'Saving…' : dirty && !isNew ? 'Unsaved changes' : ''}
        </span>
        {!isNew && (
          <button type="button" className="dev-btn" onClick={onRevert} disabled={!dirty || saving}>
            Revert
          </button>
        )}
        {/* Not gated on dirty: Tracking can pre-fill IDs from a library
            match, and those only land in games.json on a save. */}
        <button type="submit" className="dev-btn dev-btn--primary" disabled={saving}>
          {isNew ? 'Add game' : 'Save'}
        </button>
      </footer>
    </form>
  );
}
