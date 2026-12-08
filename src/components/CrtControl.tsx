import type { ReactNode } from 'react';

/**
 * One control on the set's chin with its name printed on the casing
 * underneath, the way a real set labels POWER and VOLUME. The control
 * sits in a fixed-height row so everything on the chin centres on one
 * line whatever its size.
 */
export default function CrtControl({
  label,
  grow = false,
  children,
}: {
  label: string;
  /** Takes the chin's spare width (the meter). */
  grow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`crt-control${grow ? ' crt-control--grow' : ''}`}>
      <div className="crt-control-body">{children}</div>
      <span className="crt-control-label" aria-hidden>
        {label}
      </span>
    </div>
  );
}
