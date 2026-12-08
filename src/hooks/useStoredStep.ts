import { useCallback, useState } from 'react';

/**
 * A small whole-number preference (0 to steps - 1) that survives a
 * reload, kept in localStorage. Storage can throw (private windows,
 * blocked site data); then the value just doesn't persist, which isn't
 * worth interrupting anyone over.
 */
export function useStoredStep(key: string, steps: number, initial = 0): [number, (next: number) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      // Checked for null first: Number(null) is 0, which would pass as a
      // stored setting and start every first visit at the bottom step.
      const n = stored === null ? NaN : Number(stored);
      return Number.isInteger(n) && n >= 0 && n < steps ? n : initial;
    } catch {
      return initial;
    }
  });

  const set = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(steps - 1, next));
      setValue(clamped);
      try {
        localStorage.setItem(key, String(clamped));
      } catch {
        // Not persisted; the setting still holds for this visit.
      }
    },
    [key, steps],
  );

  return [value, set];
}
