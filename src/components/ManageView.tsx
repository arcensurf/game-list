import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameStatus, GameWithCover } from '../types/game';
import { useManageList } from '../hooks/useManageList';
import { MANAGE_FILTERS } from '../utils/manageFilters';
import type { LinkTarget } from '../utils/lineupLink';
import BacklogRanker from './BacklogRanker';
import CoverPicker from './CoverPicker';
import LampToggle from './LampToggle';
import ManageEditor from './ManageEditor';
import ManageRow from './ManageRow';
import ManageCopies from './ManageCopies';
import { takeManagePane, type ManagePane } from '../utils/managePane';

// Dev-only. Everything that edits games.json lives here, so the public
// views render in local dev exactly as they do on the deployed site.
export default function ManageView({ games }: { games: GameWithCover[] }) {
  const dirtyRef = useRef(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  // The list pane swaps to the backlog queue, with the editor staying
  // beside it; or the whole view swaps to Copies, which has its own.
  const [request] = useState(takeManagePane);
  const [pane, setPane] = useState<ManagePane>(request.pane);
  const ranking = pane === 'rank';
  // A game being added: the editor shows a blank form for it, starting
  // on the list it'll most likely go on (the lineup, while ranking).
  const [draft, setDraft] = useState<GameStatus | null>(null);

  // Asked before the editor's game changes. Leaving a draft drops it.
  const canLeave = useCallback(() => {
    const ok = !dirtyRef.current || confirm('Discard unsaved changes?');
    if (ok) setDraft(null);
    return ok;
  }, []);
  const searchRef = useRef<HTMLInputElement>(null);
  const list = useManageList(games, {
    canLeave,
    keysEnabled: !coverPickerOpen && pane === 'games',
    searchRef,
  });
  const { selected, selectedTitle, forceSelect } = list;
  // While drafting, the list's own selection is hidden rather than gone,
  // so picking that same row has to leave the draft by hand.
  const pick = useCallback(
    (title: string) => {
      if (!draft) list.select(title);
      else if (canLeave()) forceSelect(title);
    },
    [draft, list, canLeave, forceSelect],
  );
  const startDraft = () => {
    if (canLeave()) setDraft(ranking ? 'backlog' : 'beaten');
  };
  // What a lineup entry can be linked to, as a replay or an extra: any
  // game that isn't itself linked (those fold away), with the groups its
  // extras are already filed under. Replays only offer the beaten ones.
  const linkTargets = useMemo<LinkTarget[]>(
    () =>
      games
        .filter((g) => !g.replayOf && !g.extraOf)
        .map((g) => ({
          title: g.title,
          groups: g.extras.map((e) => e.label),
          beaten: g.status !== 'backlog',
        }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [games],
  );

  // Before anything is clicked, the selection is just "whatever row is
  // first" and would follow a search to a different game. Starting an
  // edit pins it, so typing a query can't swap the form out from under
  // unsaved changes without the discard prompt.
  const selectedTitleRef = useRef(selectedTitle);
  useEffect(() => {
    selectedTitleRef.current = selectedTitle;
  }, [selectedTitle]);
  const onDirtyChange = useCallback(
    (dirty: boolean) => {
      dirtyRef.current = dirty;
      if (dirty && selectedTitleRef.current) forceSelect(selectedTitleRef.current);
    },
    [forceSelect],
  );

  // What the pane is: the library to search and filter, the backlog
  // queue, or Copies. Search and filter are kept while ranking, so
  // coming back puts you where you were.
  const modes = (
    <div className="manage-modes" role="tablist" aria-label="Pane">
      {(
        [
          ['games', 'Games'],
          ['rank', 'Rank lineup'],
          ['copies', 'Copies'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={pane === id}
          className={`lit-tab${pane === id ? ' lit-tab--active' : ''}`}
          onClick={() => {
            if (id !== 'copies' || canLeave()) setPane(id);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (pane === 'copies') return <ManageCopies modes={modes} focus={request.focus} />;

  return (
    <div className="manage">
      <div className="manage-list-pane">
        <div className="manage-toolbar">
          {modes}
          {!ranking && (
            <input
              ref={searchRef}
              className="manage-search"
              type="search"
              placeholder="Search title or platform  ( / )"
              value={list.query}
              onChange={(e) => list.setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && list.visible[0]) {
                  pick(list.visible[0].title);
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  if (list.query) list.setQuery('');
                  else e.currentTarget.blur();
                }
              }}
            />
          )}
          {/* In both modes, beside the tabs (manage.css): a game you think
              of while ranking starts on the lineup, and lands in Unranked. */}
          <button
            type="button"
            className={`manage-add dev-btn${draft ? ' dev-btn--primary' : ''}`}
            onClick={startDraft}
            aria-pressed={!!draft}
          >
            + Add game
          </button>
          {!ranking && (
            <div className="manage-filters">
              <div className="lamp-group" role="radiogroup" aria-label="Filter">
                {MANAGE_FILTERS.map(({ id, label }) => (
                  <LampToggle
                    key={id}
                    kind="radio"
                    on={list.filter === id}
                    onClick={() => list.setFilter(id)}
                    label={
                      <>
                        {label} <span className="manage-filter-count">{list.counts[id]}</span>
                      </>
                    }
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        {ranking ? (
          <BacklogRanker games={games} selectedTitle={draft ? null : selectedTitle} onSelect={pick} />
        ) : list.visible.length === 0 ? (
          <p className="manage-empty">Nothing matches.</p>
        ) : (
          <ul className="manage-list" role="listbox" aria-label="Games">
            {list.visible.map((game) => (
              <ManageRow
                key={game.title}
                game={game}
                selected={!draft && game.title === selectedTitle}
                onSelect={pick}
              />
            ))}
          </ul>
        )}
      </div>

      <aside className="manage-editor-pane">
        {selected || draft ? (
          <ManageEditor
            game={selected}
            draft={draft}
            linkTargets={linkTargets}
            onPickCover={() => setCoverPickerOpen(true)}
            onSaved={(title, pickCover) => {
              setDraft(null);
              forceSelect(title);
              // The picker waits on `selected`, which arrives with the refetch.
              if (pickCover) setCoverPickerOpen(true);
            }}
            onDeleted={() => selected && forceSelect(list.neighbourOf(selected.title))}
            onDiscard={() => setDraft(null)}
            onDirtyChange={onDirtyChange}
          />
        ) : (
          // A selection with no matching game is a save or add still
          // waiting on the refetch to bring the new title back.
          <p className="manage-empty">{selectedTitle ? 'Loading…' : 'Pick a game.'}</p>
        )}
      </aside>

      {coverPickerOpen && selected && !draft && (
        <CoverPicker
          title={selected.title}
          sgdbId={selected.sgdbId}
          onClose={() => setCoverPickerOpen(false)}
        />
      )}
    </div>
  );
}
