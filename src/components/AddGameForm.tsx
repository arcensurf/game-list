import { useState } from 'react';
import type { GameStatus } from '../types/game';
import StatusLamps from './StatusLamps';
import ReleaseDateField from './ReleaseDateField';
import { releaseDateOk } from '../utils/releaseDate';

// Two-step add: this only creates the entry. The rest of the details
// (platforms, extras, cover) are filled in by the Manage view's editor,
// which onAdded hands the new title to so it can select it.
export default function AddGameForm({
  onAdded,
  beatenTitles = [],
}: {
  onAdded: (title: string) => void;
  /** What a new backlog entry can be a replay of. */
  beatenTitles?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  // A remake or new platform of something already beaten: it goes in the
  // lineup linked to the original, and folds into it once finished.
  const [replayOf, setReplayOf] = useState('');
  // Which list it's going on, chosen up front with the same toggle the
  // editor uses. It used to be two submit buttons, one pre-highlighted,
  // which read as a selector rather than as two separate actions.
  const [status, setStatus] = useState<GameStatus>('beaten');
  // Only a lineup entry can be a replay (see the dev API's add-game).
  const replay = status === 'backlog' ? replayOf.trim() : '';
  // Only on the lineup, like a replay: it's what holds a game back from
  // the queue until it's out.
  const [releaseDate, setReleaseDate] = useState('');
  const release = status === 'backlog' ? releaseDate.trim() : '';
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Title required');
      return;
    }
    if (!releaseDateOk(release)) {
      setError('Release date must be 2027, 2027-03 or 2027-03-12');
      return;
    }

    let res: Response;
    try {
      res = await fetch('/api/add-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: trimmed,
          platforms: [],
          status,
          replayOf: replay || null,
          releaseDate: release || null,
        }),
      });
    } catch {
      // Without this the whole handler rejected and the form simply did
      // nothing — no game added, no message, the typed title still
      // sitting there as though the button had never been pressed.
      setError("Couldn't reach the dev server.");
      return;
    }

    if (!res.ok) {
      // A failing endpoint doesn't reliably answer in JSON; Vite's own
      // 500 page is HTML, and letting res.json() reject here would put
      // us right back in the silent-failure case above.
      let message = '';
      try {
        message = ((await res.json()) as { error?: string }).error ?? '';
      } catch {
        message = `Request failed (${res.status})`;
      }
      setError(message || 'Failed to add game');
      return;
    }

    window.dispatchEvent(new Event('games-updated'));
    onAdded(trimmed);
    setTitle('');
    setReplayOf('');
    setReleaseDate('');
    setStatus('beaten');
    setOpen(false);
  };

  return (
    <>
      <button className="add-game-btn" onClick={() => setOpen(true)}>
        + Add Game
      </button>
      {open && (
        <div className="add-game-modal-backdrop" onClick={() => setOpen(false)}>
          <div
            className="add-game-form add-game-form--compact"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Add Game</h2>
            {error && <p className="add-game-error">{error}</p>}
            <label>
              Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submit();
                  }
                }}
                autoFocus
              />
            </label>
            <StatusLamps value={status} onChange={setStatus} label="Add to" />
            {status === 'backlog' && (
              <label>
                Replay of
                <input
                  type="text"
                  list="add-replay-of-options"
                  value={replayOf}
                  onChange={(e) => setReplayOf(e.target.value)}
                  placeholder="Optional — the beaten original"
                />
                <datalist id="add-replay-of-options">
                  {beatenTitles.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                {replay && (
                  <span className="edit-replay-hint">
                    Goes in the lineup. Once beaten, it adds its platform to {replay} instead of
                    becoming a new game.
                  </span>
                )}
              </label>
            )}
            {status === 'backlog' && (
              <ReleaseDateField id="add-release-date" value={releaseDate} onChange={setReleaseDate} />
            )}
            <div className="add-game-actions">
              <button type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="primary" onClick={submit}>
                Add Game
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
