import { useState } from 'react';
import type { GameWithCover } from '../types/game';
import EditGameForm from './EditGameForm';
import type { LinkTarget } from '../utils/lineupLink';

export default function ManageEditor({
  game,
  linkTargets,
  onPickCover,
  onSaved,
  onDeleted,
  onDirtyChange,
}: {
  game: GameWithCover;
  linkTargets: LinkTarget[];
  onPickCover: () => void;
  onSaved: (title: string) => void;
  onDeleted: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  // Bumped by Revert: remounting the form is the simplest way back to the
  // game's saved values, since every field seeds from props on mount.
  const [revision, setRevision] = useState(0);

  // Status and dates live in the form itself (beside this cover) so they
  // save, revert and count as unsaved changes along with every other field.
  const cover = (
    <button type="button" className="manage-editor-cover" onClick={onPickCover} title="Change cover">
      {game.coverUrl ? (
        <img src={game.coverUrl} alt="" />
      ) : (
        <span className="manage-editor-cover-empty">No cover</span>
      )}
      <span className="manage-editor-cover-hint">Change</span>
    </button>
  );

  return (
    <div className="manage-editor">
      <EditGameForm
        key={`${game.title}:${revision}`}
        game={game}
        linkTargets={linkTargets}
        cover={cover}
        onSaved={onSaved}
        onDeleted={onDeleted}
        onRevert={() => setRevision((r) => r + 1)}
        onDirtyChange={onDirtyChange}
      />
    </div>
  );
}
