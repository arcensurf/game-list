import { useEffect, useState } from 'react';
import type { TimelineData } from '../types/game';
import { DATA_BASE } from '../utils/dataBase';
import { LINKS_REBUILT } from '../utils/gameLinks';

export function useTimeline(): { data: TimelineData | null; loading: boolean } {
  const [data, setData] = useState<TimelineData | null>(null);
  const [loading, setLoading] = useState(true);
  // Bumped when a game-link save rebuilds this file on the dev server.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const bump = () => setRevision((r) => r + 1);
    window.addEventListener(LINKS_REBUILT, bump);
    return () => window.removeEventListener(LINKS_REBUILT, bump);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${DATA_BASE}data/timeline.json${revision ? `?r=${revision}` : ''}`)
      .then((res) => (res.ok ? (res.json() as Promise<TimelineData>) : null))
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  return { data, loading };
}
