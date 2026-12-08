import { useEffect, useMemo, useRef, useState } from 'react';
import type { AchievementData, PlatformLibraryEntry } from '../types/game';
import { buildTitleIndex, normalizeTitle, type TitleIndex } from '../utils/achievementMatch';
import { DATA_BASE } from '../utils/dataBase';

export type LibraryFamily = 'steam' | 'psn' | 'xbox';
export type LibraryMatch = { entry: PlatformLibraryEntry; id: string };

// achievements.json is a few hundred KB and nothing the editor does
// changes it, so it's fetched once per session rather than once per
// form. The Manage view remounts the editor on every row you step to, and
// re-parsing the whole file for each one made arrowing down the list lag.
let achievementsOnce: Promise<AchievementData | null> | null = null;
function loadAchievements(): Promise<AchievementData | null> {
  achievementsOnce ??= fetch(`${DATA_BASE}data/achievements.json`)
    .then((r) => (r.ok ? (r.json() as Promise<AchievementData>) : null))
    // May not be published yet — degrade to no hints, and let a later
    // form try again rather than caching the failure.
    .catch(() => {
      achievementsOnce = null;
      return null;
    });
  return achievementsOnce;
}

export type MatchFn = (family: LibraryFamily, title: string) => LibraryMatch | null;

// Index entries carry the key they were filed under, which is the ID.
function matcher(index: TitleIndex): MatchFn {
  return (family, title) => {
    const entry = index[family].get(normalizeTitle(title));
    return entry ? { entry, id: entry.id } : null;
  };
}

/**
 * The platform-library entries whose title matches `title`, per store,
 * with the ID each is filed under: what the editor's Tracking rows hint
 * at. `onLoad` runs once the library arrives, with a matcher for any
 * title: what a game with no override gets pre-filled from.
 */
export function useLibraryMatches(title: string, onLoad?: (match: MatchFn) => void) {
  const [data, setData] = useState<AchievementData | null>(null);
  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  });
  useEffect(() => {
    let cancelled = false;
    loadAchievements().then((d) => {
      if (cancelled || !d) return;
      setData(d);
      onLoadRef.current?.(matcher(buildTitleIndex(d)));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const index = useMemo(() => buildTitleIndex(data), [data]);
  const match = matcher(index);
  return { steam: match('steam', title), psn: match('psn', title), xbox: match('xbox', title) };
}
