import { useDataSync } from '../hooks/useDataSync';
import PublishButton from './PublishButton';

/**
 * Dev's keys at the end of the nav: Publish, and before it a key that
 * only shows when live has moved on without this computer (another
 * computer published). Pressing it pulls live down. When this computer
 * has edits of its own too, it says so, and pulling asks first, because
 * those edits go. Publish carries a lit mark while there are edits here
 * that aren't live yet.
 */
export default function DataSyncKeys() {
  const { state, edited, pulling, check, pull } = useDataSync();
  const diverged = state === 'diverged';
  const show = state === 'behind' || diverged;

  const handlePull = () => {
    const ask = diverged
      ? 'This computer and live have both changed. Pulling replaces the edits here with live. Pull anyway?'
      : 'Pull the latest from live?';
    if (confirm(ask)) void pull();
  };

  return (
    <div className="dev-sync-keys">
      {show && (
        <button
          className={`dev-btn sync-btn${diverged ? ' sync-btn--diverged' : ''}`}
          onClick={handlePull}
          disabled={pulling}
          title={
            diverged
              ? 'Live has changed since this computer last matched it, and so has this computer'
              : 'Another computer published since this one last matched live'
          }
        >
          {pulling ? 'Pulling…' : diverged ? 'Out of sync' : 'Behind live'}
        </button>
      )}
      <PublishButton pending={edited} onPublished={() => void check()} />
    </div>
  );
}
