import { TBA, daysUntil, formatRelease, isUpcoming, parseReleaseInput } from '../utils/releaseDate';

/**
 * When a lineup game comes out, at whatever precision it's announced:
 * a year, a month or a day, typed month first (utils/releaseDate.ts
 * turns it into the stored year-first form). Typed rather than a date
 * picker, since a picker can't say "2027". TBA, for a game announced
 * with no date, is typed too. Underneath, it reads back what it took the
 * value to mean, so a typo shows before it's saved.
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
  const parsed = parseReleaseInput(value);
  const days = parsed ? daysUntil(parsed) : null;
  const hint =
    parsed === ''
      ? null
      : parsed === null
        ? 'Use 2027, 03/2027, 03/12/2027 or TBA'
        : parsed === TBA
          ? 'Coming, date to be announced'
          : isUpcoming(parsed)
            ? `Coming ${formatRelease(parsed)}${days !== null ? ` · ${days === 1 ? 'tomorrow' : `in ${days} days`}` : ''}`
            : `Out already (${formatRelease(parsed)})`;

  return (
    <label htmlFor={id} className="editor-row">
      <span className="editor-row-label">Release</span>
      <input
        id={id}
        className="editor-figure"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Optional — 2027, 03/2027, 03/12/2027 or TBA"
        aria-invalid={parsed === null}
      />
      {hint && (
        <span className={`editor-hint${parsed === null ? ' editor-hint--error' : ''}`}>{hint}</span>
      )}
    </label>
  );
}
