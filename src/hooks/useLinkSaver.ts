import { useState } from 'react';
import { saveGameLink, type GameLinks, type LinkOp } from '../utils/gameLinks';

/**
 * Saving game-link changes, for every surface that makes them (Manage's
 * Copies tab, the leaderboard game window). Each op is one request, and
 * the dev server rebuilds after each; the views refetch on the
 * LINKS_REBUILT event saveGameLink fires.
 */
export function useLinkSaver(onSaved?: (links: GameLinks) => void) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function run(ops: LinkOp[], done: string) {
    if (ops.length === 0) return;
    setBusy(true);
    setStatus('Saving and rebuilding…');
    try {
      let result = null;
      for (const [a, b, action] of ops) result = await saveGameLink(a, b, action);
      if (result) onSaved?.(result);
      setStatus(result?.rebuildError ? `Saved, but the rebuild failed: ${result.rebuildError}` : done);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to save');
    }
    setBusy(false);
  }

  return { busy, status, setStatus, run };
}
