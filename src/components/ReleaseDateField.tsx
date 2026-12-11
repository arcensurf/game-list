import { useRef } from 'react';
import { TBA, daysUntil, formatRelease, isUpcoming, releaseDateOk } from '../utils/releaseDate';
import LampToggle from './LampToggle';

/**
 * When a lineup game comes out, at whatever precision it's announced:
 * a year, a month or a day. Typed rather than a date picker, since a
 * picker can't say "2027". Underneath, it reads back what it took the
 * date to mean, so a typo shows before it's saved.
 *
 * The TBA key is for a game that's announced with no date at all: it
 * saves "TBA", which holds the game on Coming soon until a date is typed.
 * Turning it back off brings back whatever was typed before.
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
  const tba = date === TBA;
  const typed = useRef(tba ? '' : value);
  const ok = releaseDateOk(date);
  const days = ok && date ? daysUntil(date) : null;
  const hint = tba
    ? 'Coming, date to be announced'
    : !date
      ? null
      : !ok
        ? 'Use 2027, 2027-03 or 2027-03-12'
        : isUpcoming(date)
          ? `Coming ${formatRelease(date)}${days !== null ? ` · ${days === 1 ? 'tomorrow' : `in ${days} days`}` : ''}`
          : `Out already (${formatRelease(date)})`;

  return (
    <div className="editor-row">
      <label htmlFor={id} className="editor-row-label">
        Release
      </label>
      <span className="edit-date-control">
        <input
          id={id}
          className="editor-figure"
          type="text"
          inputMode="numeric"
          value={tba ? '' : value}
          onChange={(e) => {
            typed.current = e.target.value;
            onChange(e.target.value);
          }}
          placeholder={tba ? 'No date yet' : 'Optional — 2027, 2027-03 or 2027-03-12'}
          disabled={tba}
          aria-invalid={!ok}
        />
        <LampToggle
          on={tba}
          label={TBA}
          title="Announced, no release date yet"
          onClick={() => onChange(tba ? typed.current : TBA)}
        />
      </span>
      {hint && (
        <span className={`editor-hint${ok ? '' : ' editor-hint--error'}`}>{hint}</span>
      )}
    </div>
  );
}
