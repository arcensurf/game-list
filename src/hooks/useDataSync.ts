import { useCallback, useEffect, useRef, useState } from 'react';

/** As dev-data-sync.ts reports it, or `unknown` when it couldn't check. */
export type SyncState = 'synced' | 'behind' | 'ahead' | 'diverged' | 'unknown';

// Coming back to the tab rechecks, but not more often than this: a
// check lists the bucket, and flicking between windows shouldn't.
const RECHECK_MS = 30_000;

type SyncCheck = { state: SyncState; refreshed: number };

async function fetchSyncState(): Promise<SyncCheck> {
  try {
    const res = await fetch('/api/sync-state', { cache: 'no-store' });
    const data = (await res.json()) as {
      state: SyncState;
      refreshed?: number;
      error?: string;
      nightlyError?: string;
    };
    if (data.error) console.warn('Sync check failed:', data.error);
    if (data.nightlyError) console.warn('Nightly refresh failed:', data.nightlyError);
    return { state: data.state, refreshed: data.refreshed ?? 0 };
  } catch {
    return { state: 'unknown', refreshed: 0 };
  }
}

/**
 * Dev only. Whether this computer's data matches live, checked when the
 * app opens and again when its tab comes back into view, since that's
 * when another computer is likely to have published. `pull` brings it
 * up to live and reloads the page, which is what reads the new data.
 *
 * The same check takes the nightly's files when a new one has landed.
 * On opening, that reloads the page straight away, before anything's
 * been typed. On coming back to the tab it doesn't, because a form may
 * be half filled in; the next refresh shows it.
 */
export function useDataSync() {
  const [state, setState] = useState<SyncState>('unknown');
  const [pulling, setPulling] = useState(false);
  // Edits here that aren't live yet. Asked once on opening, then pushed
  // by the dev server whenever a save or publish changes the answer.
  const [edited, setEdited] = useState(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/local-edits', { cache: 'no-store' })
      .then((res) => res.json() as Promise<{ edited?: boolean }>)
      .then((data) => {
        if (!cancelled) setEdited(data.edited === true);
      })
      .catch(() => {});
    const onEdits = (data: { edited: boolean }) => setEdited(data.edited);
    import.meta.hot?.on('data-sync:edits', onEdits);
    return () => {
      cancelled = true;
      import.meta.hot?.off('data-sync:edits', onEdits);
    };
  }, []);

  const check = useCallback(() => {
    lastCheck.current = Date.now();
    return fetchSyncState().then((c) => setState(c.state));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const recheck = (reloadOnNightly: boolean) => {
      lastCheck.current = Date.now();
      void fetchSyncState().then((c) => {
        if (cancelled) return;
        if (reloadOnNightly && c.refreshed > 0) window.location.reload();
        else setState(c.state);
      });
    };
    recheck(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > RECHECK_MS) recheck(false);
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

  return { state, edited, pulling, check, pull };
}
