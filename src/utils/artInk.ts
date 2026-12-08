import { useEffect, useState } from 'react';
import { colorFromPixels, EDGE_TRIM, SAMPLE } from '../../scripts/lib/dominant-color.mjs';

// The ink a cover prints in on the Lineup bill: the same pick the
// leaderboard makes for its rows (scripts/lib/dominant-color.mjs), run
// here on the box art itself through a canvas, since the leaderboard's
// tints are keyed by store IDs most lineup games don't have yet. The
// data host sends CORS headers, so the canvas stays readable.
const picked = new Map<string, Promise<string | null>>();

function pick(url: string): Promise<string | null> {
  let p = picked.get(url);
  if (!p) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    p = img
      .decode()
      .then(() => {
        // Edges trimmed and the rest squashed into a small square, the
        // same as the build does with sharp.
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE;
        canvas.height = SAMPLE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        ctx.drawImage(img, w * EDGE_TRIM, h * EDGE_TRIM, w * (1 - 2 * EDGE_TRIM), h * (1 - 2 * EDGE_TRIM), 0, 0, SAMPLE, SAMPLE);
        // A grey cover has no colour to give: null, and the caller
        // falls back to the platform's.
        return colorFromPixels(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data, { stride: 4, meanFallback: false });
      })
      .catch(() => null);
    picked.set(url, p);
  }
  return p;
}

/** The cover's ink once it's been picked, null until then or if it has none. */
export function useArtInk(url: string | null): string | null {
  const [ink, setInk] = useState<{ url: string; ink: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    pick(url).then((c) => {
      if (live) setInk({ url, ink: c });
    });
    return () => {
      live = false;
    };
  }, [url]);
  return ink && ink.url === url ? ink.ink : null;
}
