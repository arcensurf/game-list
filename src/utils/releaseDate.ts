/**
 * A lineup game's release date, at whatever precision it's been
 * announced to: a year (`2027`), a month (`2027-03`) or a day
 * (`2027-03-12`). Whether a game is out yet is worked out from it each
 * time, never stored, so release day needs nothing doing.
 */
export const RELEASE_DATE_RE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;

/** A form's typed date can be saved: empty, or a date this understands. */
export const releaseDateOk = (value: string) => !value.trim() || RELEASE_DATE_RE.test(value.trim());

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

/** Not out yet. A missing or unreadable date counts as out. */
export function isUpcoming(releaseDate: string | null | undefined, now: Date = new Date()): boolean {
  if (!releaseDate) return false;
  const from = availableFrom(releaseDate);
  return from !== null && todayUtc(now) < from;
}

/** Days to go, for a date known to the day; null otherwise or once it's out. */
export function daysUntil(releaseDate: string | null | undefined, now: Date = new Date()): number | null {
  if (!releaseDate || releaseDate.length !== 10 || !isUpcoming(releaseDate, now)) return null;
  return Math.round(((availableFrom(releaseDate) as number) - todayUtc(now)) / MS_PER_DAY);
}

/** "Mar 12 2027", "Mar 2027" or "2027", as precise as it was given. */
export function formatRelease(releaseDate: string): string {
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
