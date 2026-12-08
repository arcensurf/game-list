import { describe, expect, it } from 'vitest';
import { colorFromPixels } from '../../scripts/lib/dominant-color.mjs';

const rgba = (pixels: [number, number, number][]) => pixels.flatMap(([r, g, b]) => [r, g, b, 255]);

describe('colorFromPixels over canvas RGBA', () => {
  it('picks the vivid hue, not the grey majority', () => {
    const data = rgba([...Array(80).fill([120, 120, 120]), ...Array(20).fill([200, 30, 30])]);
    const hex = colorFromPixels(data, { stride: 4, meanFallback: false })!;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g * 2);
    expect(r).toBeGreaterThan(b * 2);
  });

  it('gives nothing for a grey cover without the mean fallback', () => {
    const data = rgba(Array(50).fill([90, 90, 90]));
    expect(colorFromPixels(data, { stride: 4, meanFallback: false })).toBeNull();
    expect(colorFromPixels(data, { stride: 4 })).not.toBeNull();
  });
});
