import type { CSSProperties } from 'react';
import type { GameAchievements } from '../types/game';
import { ACHIEVEMENT_PLATFORM_COLORS } from '../utils/platformColors';
import CrtSegments from './CrtSegments';
import meteorIcon from '../icons/svg/outline/meteor.svg';

const CELLS = 10;

/**
 * The set's achievement readout: a display window in the chin, like a
 * stereo's, that's always there. Unlit cells and digits show faintly
 * behind, so with nothing to report (the demo, a game without
 * achievements) it's a display that's on with nothing lit rather than
 * a gap. Where there's a list to open the whole window is pressable:
 * the backlight comes up under the pointer. FFXIV opens its category
 * breakdown instead, marked with its meteor on the glass.
 */
export default function CrtMeter({
  achievements,
  open,
  onOpen,
}: {
  achievements: GameAchievements | null;
  open: 'achievements' | 'ffxiv' | null;
  onOpen: (page: 'achievements' | 'ffxiv') => void;
}) {
  const best = achievements && achievements.best.total > 0 ? achievements.best : null;
  const target = !best
    ? null
    : achievements?.ffxiv
      ? 'ffxiv'
      : achievements?.shards?.length
        ? 'achievements'
        : null;

  const complete = best ? best.earned === best.total : false;
  // Full only at a true 100%, and any progress at all lights one, so
  // 19/20 doesn't pass for done and 1/50 doesn't pass for nothing.
  const lit = !best
    ? 0
    : complete
      ? CELLS
      : best.earned === 0
        ? 0
        : Math.min(CELLS - 1, Math.max(1, Math.round((best.earned / best.total) * CELLS)));
  // Digits for the total, at least two, so a blank display still shows
  // the 88/88 of a readout waiting for a number.
  const places = Math.max(2, best ? String(best.total).length : 2);

  const glass = (
    <>
      {/* The cells give way to the digits: squeezed past reading (a
          four-digit total on a phone) they go, leaving clear glass. */}
      <span className="crt-lcd-cells" aria-hidden>
        <span className="crt-lcd-cells-row">
          {Array.from({ length: CELLS }, (_, i) => (
            <span key={i} className={`crt-lcd-cell${i < lit ? ' crt-lcd-cell--on' : ''}`} />
          ))}
        </span>
      </span>
      <span className="crt-lcd-count" aria-hidden>
        <CrtSegments value={best ? best.earned : null} places={places} />
        <svg className="crt-segments crt-lcd-slash" viewBox="0 0 5 18">
          <path
            d="M4,2 L1,16"
            className={`crt-segment-stroke${best ? ' crt-segment-stroke--on' : ''}`}
          />
        </svg>
        <CrtSegments value={best ? best.total : null} places={places} />
      </span>
      {/* At 100%, a ring of segments round the glass with one lit
          stepping round it. Path lengths are normalised to 100 so the
          dashes divide the edge evenly whatever the display's width. */}
      {complete && (
        <svg className="crt-lcd-ring" preserveAspectRatio="none" aria-hidden>
          <rect className="crt-lcd-ring-track" width="100%" height="100%" rx="2" pathLength={100} />
          {/* A run of three: the head, then two dimmer behind it. */}
          {[0, 1, 2].map((n) => (
            <rect
              key={n}
              className={`crt-lcd-ring-lit crt-lcd-ring-lit--${n}`}
              width="100%"
              height="100%"
              rx="2"
              pathLength={100}
            />
          ))}
        </svg>
      )}
      {achievements?.ffxiv && (
        <span
          className="crt-lcd-meteor"
          aria-hidden
          style={{ maskImage: `url(${meteorIcon})`, WebkitMaskImage: `url(${meteorIcon})` }}
        />
      )}
    </>
  );

  const className = [
    'crt-lcd',
    best ? '' : 'crt-lcd--blank',
    complete ? 'crt-lcd--complete' : '',
    target ? 'crt-lcd--pressable' : '',
    target && open === target ? 'crt-lcd--open' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style = {
    '--lcd-color': best ? (ACHIEVEMENT_PLATFORM_COLORS[best.platform] ?? '#6b7280') : undefined,
  } as CSSProperties;
  const label = best ? `${best.earned} of ${best.total} achievements` : 'No achievements';

  if (!target) {
    return (
      <div className={className} style={style} role="img" aria-label={label}>
        {glass}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={className}
      style={style}
      onClick={() => onOpen(target)}
      aria-expanded={open === target}
      aria-label={`${label}. Show ${target === 'ffxiv' ? 'FFXIV ' : ''}achievements`}
    >
      {glass}
    </button>
  );
}
