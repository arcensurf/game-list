/* A cable-box key: a square lamp with its label printed alongside rather
   than inside it.

   The split is the whole point. On a physical panel the legend is printed
   on the case and only the lamp changes, so the label never has to dim to
   express state — which is what went wrong with the filled-chip version,
   where the off state tinted the text along with the fill and lost
   contrast on the lighter platform colours.

   `color` is the lit colour; it defaults to the accent for filters that
   have no identity of their own. */
import type { ReactNode } from 'react';

export default function LampToggle({
  on,
  color,
  label,
  title,
  onClick,
  disabled,
  className,
  kind = 'toggle',
}: {
  on: boolean;
  color?: string;
  /** Usually a string; a node so a caller can ship two labels and swap
      them by width (see GogFilterToggle). */
  label: ReactNode;
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  /** Extra class for per-context sizing; the base `lamp-toggle` is always applied. */
  className?: string;
  /** 'radio' for one of a set where exactly one is lit (inside a
      role="radiogroup"): announced as a choice, not a switch. */
  kind?: 'toggle' | 'radio';
}) {
  return (
    <button
      type="button"
      className={`lamp-toggle${on ? ' lamp-toggle--on' : ''}${className ? ` ${className}` : ''}`}
      style={color ? ({ ['--lamp-color' as string]: color } as React.CSSProperties) : undefined}
      onClick={onClick}
      title={title}
      disabled={disabled}
      role={kind === 'radio' ? 'radio' : undefined}
      aria-checked={kind === 'radio' ? on : undefined}
      aria-pressed={kind === 'radio' ? undefined : on}
    >
      <span className="lamp-toggle-key" aria-hidden="true" />
      <span className="lamp-toggle-label">{label}</span>
    </button>
  );
}
