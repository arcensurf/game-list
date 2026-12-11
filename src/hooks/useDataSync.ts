import { useCallback, useEffect, useRef, useState } from 'react';

/** As dev-data-sync.ts reports it, or `unknown` when it couldn't check. */
export type SyncState = 'synced' | 'behind' | 'ahead' | 'diverged' | 'unknown';

// Coming back to the tab rechecks, but not more often than this: a
// check lists the bucket, and flicking between windows shouldn't.
const RECHECK_MS = 30_000;

async function fetchSyncState(): Promise<SyncState> {
  try {
    const res = await fetch('/api/sync-state', { cache: 'no-store' });
    const data = (await res.json()) as { state: SyncState; error?: string };
    if (data.error) console.warn('Sync check failed:', data.error);
    return data.state;
  } catch {
    return 'unknown';
  }
}

/**
 * Dev only. Whether this computer's data matches live, checked when the
 * app opens and again when its tab comes back into view, since that's
 * when another computer is likely to have published. `pull` brings it
 * up to live and reloads the page, which is what reads the new data.
 */
export function useDataSync() {
  const [state, setState] = useState<SyncState>('unknown');
  const [pulling, setPulling] = useState(false);
  const lastCheck = useRef(0);

  const check = useCallback(() => {
    lastCheck.current = Date.now();
    return fetchSyncState().then(setState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const recheck = () => {
      lastCheck.current = Date.now();
      void fetchSyncState().then((s) => !cancelled && setState(s));
    };
    recheck();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > RECHECK_MS) recheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const pull = useCallback(async () => {
    setPulling(true);
    try {
      const res = await fetch('/api/pull-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      window.location.reload();
    } catch (err) {
      console.error('Pull failed:', err);
      setPulling(false);
      void check();
    }
  }, [check]);

  return { state, pulling, check, pull };
}
