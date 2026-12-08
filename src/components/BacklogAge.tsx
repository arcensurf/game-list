import { daysOnBacklog, HEAT_CEILING_DAYS } from '../utils/backlogAge';
import { waitingSince } from '../utils/releaseDate';

// The one thing every backlog entry can say for itself, whatever it
// runs on: how long it's been sitting there. Playtime and achievement
// progress only exist for the platforms with an API behind them, so a
// CD-i game and a Steam game are equally legible here and nowhere else.
// The wait counts from release when the game was listed before it came
// out: it couldn't be played any sooner.
export default function BacklogAge({
  addedAt,
  releaseDate,
}: {
  addedAt?: string | null;
  releaseDate?: string | null;
}) {
  const since = waitingSince(addedAt, releaseDate);
  const days = daysOnBacklog(since);
  if (days === null) return null;

  // Ramps muted → accent across the first year, so the shelf-warmers
  // pull the eye without anything as blunt as a threshold badge.
  const heat = Math.min(days / HEAT_CEILING_DAYS, 1);

  return (
    <div
      className="backlog-band-age"
      style={{ ['--age-heat' as string]: heat.toFixed(3) }}
      title={since === addedAt ? `Added ${addedAt}` : `Out ${since}`}
    >
      <span className="backlog-band-age-count">{days}</span>
      <span className="backlog-band-age-label">{days === 1 ? 'day' : 'days'}</span>
    </div>
  );
}
