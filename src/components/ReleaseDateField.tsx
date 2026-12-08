import { daysUntil, formatRelease, isUpcoming, releaseDateOk } from '../utils/releaseDate';

/**
 * When a lineup game comes out, at whatever precision it's announced:
 * a year, a month or a day. Typed rather than a date picker, since a
 * picker can't say "2027". Underneath, it reads back what it took the
 * date to mean, so a typo shows before it's saved.
 */
export default function ReleaseDateField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const date = value.trim();
  const ok = releaseDateOk(date);
  const days = ok && date ? daysUntil(date) : null;
  const hint = !date
    ? null
    : !ok
      ? 'Use 2027, 2027-03 or 2027-03-12'
      : isUpcoming(date)
        ? `Coming ${formatRelease(date)}${days !== null ? ` · ${days === 1 ? 'tomorrow' : `in ${days} days`}` : ''}`
        : `Out already (${formatRelease(date)})`;

  return (
    <label htmlFor={id}>
      Release
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Optional — 2027, 2027-03 or 2027-03-12"
        aria-invalid={!ok}
      />
      {hint && (
        <span className={`edit-replay-hint${ok ? '' : ' edit-replay-hint--error'}`}>{hint}</span>
      )}
    </label>
  );
}
