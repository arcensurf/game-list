import { useState } from 'react';
import type { GameStatus } from '../types/game';
import StatusLamps from './StatusLamps';
import ReleaseDateField from './ReleaseDateField';
import LineupLinkFields from './LineupLinkFields';
import { extraGroupFor, linkBody, type LinkKind, type LinkTarget } from '../utils/lineupLink';
import { releaseDateOk } from '../utils/releaseDate';

// Two-step add: this only creates the entry. The rest of the details
// (platforms, extras, cover) are filled in by the Manage view's editor,
// which onAdded hands the new title to so it can select it.
export default function AddGameForm({
  onAdded,
  linkTargets = [],
}: {
  onAdded: (title: string) => void;
  /** What a new backlog entry can be a replay of. */
  linkTargets?: LinkTarget[];
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  // A remake or new platform of something already beaten (a replay), or
  // an expansion or DLC for it (an extra): it goes in the lineup linked
  // to that game, and folds into it once finished.
  const [linkKind, setLinkKind] = useState<LinkKind>('none');
  const [linkTarget, setLinkTarget] = useState('');
  const [extraGroup, setExtraGroup] = useState('');
  // Which list it's going on, chosen up front with the same toggle the
  // editor uses. It used to be two submit buttons, one pre-highlighted,
  // which read as a selector rather than as two separate actions.
  const [status, setStatus] = useState<GameStatus>('beaten');
  // Only a lineup entry can be linked (see the dev API's add-game).
  const link = linkBody(
    linkKind,
    status === 'backlog' ? linkTarget : '',
    extraGroupFor(linkTargets, linkTarget, extraGroup),
  );
  // Only on the lineup, like a replay: it's what holds a game back from
  // the queue until it's out.
  const [releaseDate, setReleaseDate] = useState('');
  const release = status === 'backlog' ? releaseDate.trim() : '';
  const [error, setError] = useState('');
  // A replay can go without a name: the dev API files it as "<original>
  // (Replay)", since it can't share the original's title.
  const unnamedReplay = status === 'backlog' && linkKind === 'replay' && !!linkTarget.trim();

  const submit = async () => {
    setError('');
    const trimmed = title.trim();
    if (!trimmed && !unnamedReplay) {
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
          ...link,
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

    // Select it under the name it was filed as, which for an unnamed
    // replay isn't what was typed.
    const added = ((await res.json().catch(() => ({}))) as { title?: string }).title;
    window.dispatchEvent(new Event('games-updated'));
    onAdded(added ?? trimmed);
    setTitle('');
    setLinkKind('none');
    setLinkTarget('');
    setExtraGroup('');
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
                placeholder={unnamedReplay ? `Optional — ${linkTarget.trim()} (Replay)` : undefined}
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
              <LineupLinkFields
                idPrefix="add"
                kind={linkKind}
                target={linkTarget}
                group={extraGroup}
                targets={linkTargets}
                beaten={false}
                onKind={setLinkKind}
                onTarget={setLinkTarget}
                onGroup={setExtraGroup}
              />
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
