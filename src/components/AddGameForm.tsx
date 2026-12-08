import { useState } from 'react';
import type { GameStatus } from '../types/game';

// Two-step add: this only creates the entry. The rest of the details
// (platforms, extras, cover) are filled in by the Manage view's editor,
// which onAdded hands the new title to so it can select it.
export default function AddGameForm({ onAdded }: { onAdded: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  const submit = async (status: GameStatus) => {
    setError('');
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Title required');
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
    setOpen(false);
  };

  return (
    <>
      <button className="add-game-btn" onClick={() => setOpen(true)}>
        + Add Game
      </button>
      {open && (
        <div
          className="add-game-modal-backdrop"
          onClick={() => setOpen(false)}
        >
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
                    submit('beaten');
                  }
                }}
                autoFocus
              />
            </label>
            <div className="add-game-status-actions">
              <button type="button" onClick={() => submit('backlog')}>
                Add to Backlog
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => submit('beaten')}
              >
                Add as Beaten
              </button>
            </div>
            <div className="add-game-actions">
              <button type="button" onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
