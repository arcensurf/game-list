/**
 * A lineup game's release date, at whatever precision it's been
 * announced to: a year (`2027`), a month (`2027-03`) or a day
 * (`2027-03-12`). Whether a game is out yet is worked out from it each
 * time, never stored, so release day needs nothing doing.
 */
export const RELEASE_DATE_RE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/**
 * Announced, but with no date yet. Counts as coming until a date
 * replaces it: there's no day for it to come out on by itself.
 */
export const TBA = 'TBA';

/** A stored release value: a date this understands, or TBA. */
export const isReleaseValue = (value: string) => value === TBA || RELEASE_DATE_RE.test(value);

/**
 * What's typed in the form's Release field, as it's stored: `2027`,
 * `3/2027` and `3/12/2027` become `2027`, `2027-03` and `2027-03-12`;
 * `tba` in any case is `TBA`; empty stays empty. Null when it can't be
 * read. Only the form takes the US order; the file keeps year first,
 * since that's what sorts and what tells a year from a month from a day.
 */
export function parseReleaseInput(text: string): string | null {
  const t = text.trim();
  if (!t) return '';
  if (t.toUpperCase() === TBA) return TBA;
  const parts = t.split('/');
  if (parts.length > 3 || !/^\d{4}$/.test(parts[parts.length - 1])) return null;
  if (parts.slice(0, -1).some((p) => !/^\d{1,2}$/.test(p))) return null;
  const [year, ...monthDay] = [...parts].reverse();
  const iso = [year, ...monthDay.reverse().map((p) => p.padStart(2, '0'))].join('-');
  return RELEASE_DATE_RE.test(iso) ? iso : null;
}

/** A stored release value as the form shows it: `2027-03-12` is `03/12/2027`. */
export function releaseInputOf(stored: string | null | undefined): string {
  if (!stored || stored === TBA) return stored ?? '';
  const [y, m, d] = stored.split('-');
  return [m, d, y].filter(Boolean).join('/');
}

const MS_PER_DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today as UTC midnight of the local calendar day, to compare dates by day. */
const todayUtc = (now: Date) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

/**
 * The first day the game can be counted as out, as UTC ms. A day is
 * that day. A month or a year is the day after it ends: "March 2027"
 * might mean the 31st, and a game shouldn't land in the playable list
 * before it's out. You tighten the date when the day's announced.
 */
export function availableFrom(releaseDate: string): number | null {
  if (!RELEASE_DATE_RE.test(releaseDate)) return null;
  const [y, m, d] = releaseDate.split('-').map(Number);
  if (d) return Date.UTC(y, m - 1, d);
  if (m) return Date.UTC(y, m, 1);
  return Date.UTC(y + 1, 0, 1);
}

/** Not out yet. TBA is never out; a missing or unreadable date counts as out. */
export function isUpcoming(releaseDate: string | null | undefined, now: Date = new Date()): boolean {
  if (!releaseDate) return false;
  if (releaseDate === TBA) return true;
  const from = availableFrom(releaseDate);
  return from !== null && todayUtc(now) < from;
}

/** Days to go, for a date known to the day; null otherwise or once it's out. */
export function daysUntil(releaseDate: string | null | undefined, now: Date = new Date()): number | null {
  if (!releaseDate || releaseDate.length !== 10 || !isUpcoming(releaseDate, now)) return null;
  return Math.round(((availableFrom(releaseDate) as number) - todayUtc(now)) / MS_PER_DAY);
}

/** "Mar 12 2027", "Mar 2027", "2027" or "TBA", as precise as it was given. */
export function formatRelease(releaseDate: string): string {
  if (releaseDate === TBA) return TBA;
  const [y, m, d] = releaseDate.split('-');
  if (!m) return y;
  const month = MONTHS[Number(m) - 1];
  return d ? `${month} ${Number(d)} ${y}` : `${month} ${y}`;
}

/**
 * When a lineup game started waiting to be played: the day it was added,
 * or the day it came out if that was later. A game listed a year before
 * release hasn't been neglected for that year.
 */
export function waitingSince(
  addedAt: string | null | undefined,
  releaseDate: string | null | undefined,
): string | null {
  const from = releaseDate ? availableFrom(releaseDate) : null;
  if (from === null) return addedAt ?? null;
  const released = new Date(from).toISOString().slice(0, 10);
  if (!addedAt) return released;
  return released > addedAt ? released : addedAt;
}
