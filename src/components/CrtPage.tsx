import { useEffect, useRef, type ReactNode } from 'react';

/**
 * A page drawn on the monitor over the dimmed picture, like a set's own
 * menu: the extras list, the FFXIV breakdown. Owns what every page has
 * to do the same way. Focus moves into it so a keyboard user lands
 * there, and Esc backs out, like a remote's Back button.
 */
export default function CrtPage({
  label,
  className,
  onClose,
  children,
}: {
  label: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Claimed in the capture phase, so on a phone the sheet the monitor
      // sits in sees it already handled and stays open: Escape steps back
      // one level, from the page to the game, not out of both.
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div ref={ref} className={`crt-page${className ? ` ${className}` : ''}`} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
