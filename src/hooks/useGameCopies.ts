import { useEffect, useState } from 'react';
import type { LeaderboardGame } from '../types/game';
import { EMPTY_LINKS, LINKS_SAVED, loadGameLinks, type GameLinks } from '../utils/gameLinks';

/**
 * Every scored copy with its current group, and the link calls, for
 * Manage's Copies tab. From the dev-only /api/dupe-groups route rather
 * than leaderboard.json, which ships only each platform's top 100 plus
 * the copies grouped with them — a call can be about a copy that makes
 * neither. Refetched after every save, even one whose rebuild failed.
 */
export function useGameCopies(): { games: LeaderboardGame[]; links: GameLinks; loading: boolean; failed: boolean } {
  const [games, setGames] = useState<LeaderboardGame[]>([]);
  const [links, setLinks] = useState<GameLinks>(EMPTY_LINKS);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision((r) => r + 1);
    window.addEventListener(LINKS_SAVED, bump);
    return () => window.removeEventListener(LINKS_SAVED, bump);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/dupe-groups?t=${Date.now()}`).then((res) => {
        if (!res.ok) throw new Error('dupe-groups failed');
        return res.json() as Promise<{ games?: LeaderboardGame[] }>;
      }),
      loadGameLinks(),
    ])
      .then(([data, linkData]) => {
        if (cancelled) return;
        setGames(data.games ?? []);
        setLinks(linkData);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  return { games, links, loading, failed };
}
