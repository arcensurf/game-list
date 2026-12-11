/**
 * Snapping a colour to the nearest of a handful of real Riso drum inks,
 * so the Lineup bill reads as one print run instead of a spread of
 * arbitrary colours. Only inks bright enough to print on the bill's dark
 * stock, and no fluorescent pink: it's the one every riso pastiche uses.
 */
export const RISO_INKS: Record<string, string> = {
  blue: '#0078bf',
  cornflower: '#62a8e5',
  skyBlue: '#4982cf',
  teal: '#00838a',
  turquoise: '#00aa93',
  seaFoam: '#62c2b1',
  green: '#00a95c',
  kellyGreen: '#67b346',
  brightOlive: '#b49f29',
  flatGold: '#bb8b41',
  sunflower: '#ffb511',
  yellow: '#ffe800',
  apricot: '#f6a04d',
  orange: '#ff6c2f',
  scarlet: '#f65058',
  brightRed: '#f15060',
  cranberry: '#d1517a',
  orchid: '#aa60bf',
  violet: '#9d7ad2',
  purple: '#765ba7',
};

function toLinear(c: number): number {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** A hex colour in OKLab, where distance roughly matches how different two colours look. */
export function oklab(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = toLinear((n >> 16) & 255);
  const g = toLinear((n >> 8) & 255);
  const b = toLinear(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function nearness([L, a, b]: [number, number, number]) {
  return (ink: string) => {
    const [L2, a2, b2] = oklab(ink);
    return 0.3 * (L - L2) ** 2 + (a - a2) ** 2 + (b - b2) ** 2;
  };
}

/**
 * The drum ink across the wheel from one: its hue turned half way round
 * at the same lightness, snapped to the nearest drum. Printed over the
 * first, the two multiply into a dark third colour where they overlap.
 */
export function risoComplement(ink: string): string {
  const [L, a, b] = oklab(ink);
  const dist = nearness([L, -a, -b]);
  return Object.values(RISO_INKS)
    .filter((k) => k !== ink)
    .sort((x, y) => dist(x) - dist(y))[0];
}

/**
 * The drum inks, nearest a colour first. Hue counts for more than
 * lightness: a dark cover's colour should still land on its hue, not on
 * whichever ink happens to be darkest.
 */
export function risoByNearness(hex: string): string[] {
  const dist = nearness(oklab(hex));
  return Object.values(RISO_INKS).sort((x, y) => dist(x) - dist(y));
}

/** Whether a colour has any hue to snap by: a grey would land on whichever ink is nearest grey. */
export function hasHue(hex: string): boolean {
  const [, a, b] = oklab(hex);
  return Math.hypot(a, b) > 0.04;
}
