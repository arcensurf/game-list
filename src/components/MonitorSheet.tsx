import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

/**
 * The monitor brought up over the library on a phone, where there isn't
 * room for the set and the shelf at once. The library stays where it was
 * underneath, so closing lands you back on the row you picked from.
 *
 * Closes on Escape and on a tap outside the set; eject and the phone's
 * Back (see useMonitor) close it too, by taking the game out.
 */
export default function MonitorSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // The page underneath holds still while the sheet is up, and focus
  // moves into it and back to whatever opened it (the card) afterwards.
  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const opener = document.activeElement as HTMLElement | null;
    root.style.overflow = 'hidden';
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      root.style.overflow = previousOverflow;
      opener?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A page open on the screen (extras, FFXIV) takes Escape first.
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="monitor-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="monitor-sheet-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {children}
      </div>
    </div>
  );
}
