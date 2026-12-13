import { useEffect, useRef, useState } from 'react';

/** `onPublished` runs after any publish that went through, so the sync
    key can recheck against live. `pending` marks edits here that aren't
    live yet. */
export default function PublishButton({
  pending = false,
  onPublished,
}: {
  pending?: boolean;
  onPublished?: () => void;
}) {
  const [state, setState] = useState<'idle' | 'publishing' | 'done' | 'error'>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const handlePublish = async () => {
    if (!confirm('Publish changes to the live site?')) return;

    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }

    setState('publishing');

    try {
      // The dev API requires a JSON content-type on every POST — it's
      // what stops an unrelated page in the same browser from driving
      // these endpoints with a simple form post.
      const send = (force: boolean) =>
        fetch('/api/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force }),
        });
      let res = await send(false);
      // Another computer published since this one last matched live
      // (dev-data-sync.ts): going ahead replaces that with what's here.
      if (res.status === 409) {
        const overwrite = confirm(
          'Live has changed since this computer last pulled. Publishing replaces those changes with what’s here. Publish anyway?',
        );
        if (!overwrite) {
          setState('idle');
          return;
        }
        res = await send(true);
      }
      const data = await res.json();

      if (res.ok) {
        onPublished?.();
        setState('done');
        resetTimer.current = setTimeout(() => { setState('idle'); }, 3000);
      } else {
        console.error('Publish failed:', data.error || data);
        setState('error');
      }
    } catch (err) {
      console.error('Publish failed:', err);
      setState('error');
    }
  };

  return (
    <div className="publish-wrapper">
      <button
        className={`dev-btn publish-btn publish-btn--${state}`}
        onClick={handlePublish}
        disabled={state === 'publishing'}
        title={pending ? 'Changes here that aren’t live yet' : undefined}
      >
        {state === 'publishing' ? 'Publishing…' : state === 'done' ? 'Published' : 'Publish'}
        {/* Always there, lit or not, so lighting it doesn't widen the key. */}
        <span
          className={`publish-pending${pending && state === 'idle' ? ' publish-pending--lit' : ''}`}
          aria-hidden="true"
        />
      </button>
      {state === 'error' && (
        <span className="publish-error">Failed (see console)</span>
      )}
    </div>
  );
}
