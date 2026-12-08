import { useRef } from 'react';

// Detent angles, dimmest first: turning clockwise turns it up, as on
// any set. Three positions sit within a third of a turn so the pointer
// never points down into the bezel.
const ANGLES = [-60, 0, 60];

/**
 * The brightness dial on the set's chin. Click steps it round (and back
 * to the start after the top), arrow keys step it either way, and it can
 * be dragged: right or up turns it up.
 */
export default function CrtKnob({
  value,
  labels,
  onChange,
}: {
  /** 0 = dimmest. */
  value: number;
  /** Spoken names for each detent, dimmest first. */
  labels: string[];
  onChange: (next: number) => void;
}) {
  const steps = labels.length;
  const drag = useRef<{ x: number; y: number; from: number; moved: boolean } | null>(null);

  // A drag of this many pixels moves one detent.
  const DETENT_PX = 18;

  return (
    <span className="crt-knob-wrap">
      {ANGLES.slice(0, steps).map((a) => (
        <span key={a} className="crt-knob-tick" style={{ transform: `rotate(${a}deg)` }} aria-hidden />
      ))}
      <button
        type="button"
        className="crt-knob"
        role="slider"
        aria-label="Brightness"
        aria-valuemin={0}
        aria-valuemax={steps - 1}
        aria-valuenow={value}
        aria-valuetext={labels[value]}
        style={{ ['--knob-angle' as string]: `${ANGLES[value]}deg` } as React.CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, from: value, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const delta = (e.clientX - d.x - (e.clientY - d.y)) / DETENT_PX;
          if (Math.abs(delta) >= 1) d.moved = true;
          const next = Math.max(0, Math.min(steps - 1, d.from + Math.trunc(delta)));
          if (next !== value) onChange(next);
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          // A press that didn't travel is a click: step round.
          if (d && !d.moved) onChange((value + 1) % steps);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(Math.min(steps - 1, value + 1));
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(Math.max(0, value - 1));
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onChange((value + 1) % steps);
          }
        }}
      />
    </span>
  );
}
