// Measured at this size and scaled from there: type scales linearly, so
// one measurement gives the size that fills the line exactly.
const PROBE_PX = 100;

/**
 * Sizes `text` so it fills `box`'s width exactly on one line, within
 * [minPx, maxPx], and returns the size used. If even minPx is too big to
 * fit, it stays at minPx and is allowed to wrap rather than spill.
 *
 * Writes the style straight onto the element: this is layout, redone on
 * every resize, not state worth a render.
 */
export function fitToWidth(box: HTMLElement, text: HTMLElement, minPx: number, maxPx: number): number {
  // Measured unconstrained: a max-width would clip the probe to the box
  // and make every line look like it already fits.
  text.style.maxWidth = 'none';
  text.style.whiteSpace = 'nowrap';
  text.style.fontSize = `${PROBE_PX}px`;
  const natural = text.getBoundingClientRect().width;
  const room = box.clientWidth;
  const exact = natural && room ? (PROBE_PX * room) / natural : minPx;
  const size = Math.min(maxPx, Math.max(minPx, exact));
  text.style.fontSize = `${size}px`;
  text.style.whiteSpace = exact < minPx ? 'normal' : 'nowrap';
  text.style.maxWidth = '100%';
  return size;
}
