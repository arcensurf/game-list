import { useMemo, useState } from 'react';
import type { GameStatus, GameWithCover } from '../types/game';
import EditGameForm from './EditGameForm';
import { today } from '../utils/localDate';
import type { LinkTarget } from '../utils/lineupLink';

/** What a draft starts from: nothing but the list it's going on. */
function blankGame(status: GameStatus): GameWithCover {
  return {
    title: '',
    subtitle: null,
    platforms: [],
    extras: [],
    sgdbId: null,
    coverOverride: null,
    gameOfGames: null,
    order: 0,
    status,
    addedAt: today(),
    beatenAt: today(),
    coverUrl: null,
    achievements: null,
  };
}

/**
 * The Manage view's editor pane: a game's form beside its cover, or,
 * with `draft` set, the same form for a game not added yet.
 */
export default function ManageEditor({
  game,
  draft,
  linkTargets,
  onPickCover,
  onSaved,
  onDeleted,
  onDiscard,
  onDirtyChange,
}: {
  /** Ignored while drafting. */
  game: GameWithCover | null;
  /** The list a new game starts on; null when editing an existing one. */
  draft: GameStatus | null;
  linkTargets: LinkTarget[];
  onPickCover: () => void;
  onSaved: (title: string, pickCover?: boolean) => void;
  onDeleted: () => void;
  onDiscard: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  // Bumped by Revert: remounting the form is the simplest way back to the
  // game's saved values, since every field seeds from props on mount.
  const [revision, setRevision] = useState(0);
  const blank = useMemo(() => (draft ? blankGame(draft) : null), [draft]);
  const editing = blank ?? game;
  if (!editing) return null;

  // A cover is picked against an entry in games.json, so on a draft the
  // slot submits the form: it adds the game, then opens the picker.
  const cover = blank ? (
    <button
      type="submit"
      data-then="cover"
      className="manage-editor-cover manage-editor-cover--draft"
      title="Add the game and pick its cover"
    >
      <span className="manage-editor-cover-empty">No cover</span>
      <span className="manage-editor-cover-hint">Pick</span>
    </button>
  ) : (
    <button type="button" className="manage-editor-cover" onClick={onPickCover} title="Change cover">
      {editing.coverUrl ? (
        <img src={editing.coverUrl} alt="" />
      ) : (
        <span className="manage-editor-cover-empty">No cover</span>
      )}
      <span className="manage-editor-cover-hint">Change</span>
    </button>
  );

  return (
    <EditGameForm
      key={blank ? `draft:${revision}` : `${editing.title}:${revision}`}
      game={editing}
      isNew={!!blank}
      linkTargets={linkTargets}
      cover={cover}
      onSaved={onSaved}
      onDeleted={onDeleted}
      onDiscard={onDiscard}
      onRevert={() => setRevision((r) => r + 1)}
      onDirtyChange={onDirtyChange}
    />
  );
}
