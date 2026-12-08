import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import type { GameWithCover } from '../types/game';
import {
  MANAGE_FILTERS,
  matchesFilter,
  matchesQuery,
  type ManageFilter,
} from '../utils/manageFilters';

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/**
 * Search, filter, selection and keyboard navigation for the Manage view.
 *
 * Selection is held by title rather than index so it survives the list
 * reshuffling under it — a refetch after a save, a filter change, a
 * rename (the caller re-selects the new title). `canLeave` is asked
 * before the selection moves, so an editor with unsaved changes can
 * veto it.
 */
export function useManageList(
  games: GameWithCover[],
  {
    canLeave,
    keysEnabled,
    searchRef,
  }: {
    canLeave: () => boolean;
    /** False while a modal (the cover picker) owns the keyboard. */
    keysEnabled: boolean;
    /** Focused by the `/` shortcut. */
    searchRef: RefObject<HTMLInputElement | null>;
  },
) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ManageFilter>('all');
  const [chosenTitle, setSelectedTitle] = useState<string | null>(null);

  const searched = useMemo(() => games.filter((g) => matchesQuery(g, query)), [games, query]);

  // Counts reflect the search, so each chip answers "how many of these
  // would I see if I clicked it" rather than a library-wide total.
  const counts = useMemo(() => {
    const out = {} as Record<ManageFilter, number>;
    for (const { id } of MANAGE_FILTERS) out[id] = searched.filter((g) => matchesFilter(g, id)).length;
    return out;
  }, [searched]);

  const visible = useMemo(() => searched.filter((g) => matchesFilter(g, filter)), [searched, filter]);

  // Until something is picked, the first row is — so the view opens on
  // a game rather than an empty editor.
  const selectedTitle = chosenTitle ?? visible[0]?.title ?? null;

  const selected = useMemo(
    () => (selectedTitle === null ? null : games.find((g) => g.title === selectedTitle) ?? null),
    [games, selectedTitle],
  );

  const select = useCallback(
    (title: string | null) => {
      if (title === selectedTitle) return;
      if (!canLeave()) return;
      setSelectedTitle(title);
    },
    [selectedTitle, canLeave],
  );

  const step = useCallback(
    (delta: number) => {
      if (visible.length === 0) return;
      const at = visible.findIndex((g) => g.title === selectedTitle);
      // A selection the current filter hides starts from the edge.
      const next = at === -1 ? (delta > 0 ? 0 : visible.length - 1) : at + delta;
      const clamped = Math.max(0, Math.min(visible.length - 1, next));
      select(visible[clamped].title);
    },
    [visible, selectedTitle, select],
  );

  /** The neighbour to land on once `title` is gone (deleted). */
  const neighbourOf = useCallback(
    (title: string): string | null => {
      const at = visible.findIndex((g) => g.title === title);
      if (at === -1) return visible[0]?.title ?? null;
      return (visible[at + 1] ?? visible[at - 1])?.title ?? null;
    },
    [visible],
  );

  useEffect(() => {
    if (!keysEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        step(-1);
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keysEnabled, step, searchRef]);

  return {
    query,
    setQuery,
    filter,
    setFilter,
    counts,
    visible,
    selectedTitle,
    selected,
    select,
    // Bypasses canLeave — for moves the editor itself asked for (a save
    // that renamed the game, a delete), where there's nothing to discard.
    forceSelect: setSelectedTitle,
    neighbourOf,
  };
}
