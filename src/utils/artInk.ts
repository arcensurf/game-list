import { useEffect, useState } from 'react';
import { colorFromPixels, EDGE_TRIM, SAMPLE } from '../../scripts/lib/dominant-color.mjs';

// The ink a cover prints in on the Lineup bill: the same pick the
// leaderboard makes for its rows (scripts/lib/dominant-color.mjs), run
// here on the box art itself through a canvas, since the leaderboard's
// tints are keyed by store IDs most lineup games don't have yet. The
// data host sends CORS headers, so the canvas stays readable.
//
// The same read also levels the cover for its print (components/
// BacklogBill.tsx): a tone curve that spreads the cover's own greys
// across both plates, so a mostly white cover still prints its detail
// and a murky one isn't one even field of ink.
interface Sample {
  ink: string | null;
  tones: number[] | null;
}

const picked = new Map<string, Promise<Sample>>();

// Points on the curve, and how far it goes toward full equalisation:
// all the way flattens a cover into noise, so it's mixed with the
// cover's own tones.
const STEPS = 16;
const EQUALISE = 0.7;

/**
 * The cover's tone curve, sampled at STEPS + 1 even points from black to
 * white: its histogram equalised and mixed back toward the original.
 */
export function toneCurve(px: Uint8ClampedArray | number[]): number[] {
  const bins = new Array(256).fill(0);
  let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const y = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]);
    bins[y]++;
    n++;
  }
  const cdf: number[] = [];
  let run = 0;
  for (const b of bins) cdf.push((run += b) / n);
  const out: number[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const x = s / STEPS;
    out.push(EQUALISE * cdf[Math.round(x * 255)] + (1 - EQUALISE) * x);
  }
  return out;
}

function pick(url: string): Promise<Sample> {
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
        if (!ctx) return { ink: null, tones: null };
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        ctx.drawImage(img, w * EDGE_TRIM, h * EDGE_TRIM, w * (1 - 2 * EDGE_TRIM), h * (1 - 2 * EDGE_TRIM), 0, 0, SAMPLE, SAMPLE);
        const px = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
        return {
          // A grey cover has no colour to give: null, and the caller
          // falls back to the platform's.
          ink: colorFromPixels(px, { stride: 4, meanFallback: false }),
          tones: toneCurve(px),
        };
      })
      .catch(() => ({ ink: null, tones: null }));
    picked.set(url, p);
  }
  return p;
}

function useSample(url: string | null): Sample | null {
  const [got, setGot] = useState<{ url: string; sample: Sample } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    pick(url).then((sample) => {
      if (live) setGot({ url, sample });
    });
    return () => {
      live = false;
    };
  }, [url]);
  return got && got.url === url ? got.sample : null;
}

/** The cover's ink once it's been picked, null until then or if it has none. */
export function useArtInk(url: string | null): string | null {
  return useSample(url)?.ink ?? null;
}

/** The cover's tone curve for its print, null until it's been read. */
export function useArtTones(url: string | null): number[] | null {
  return useSample(url)?.tones ?? null;
}

/**
 * Several covers' inks at once, in order: null for each until it's been
 * picked, or if it has none. For a set of acts whose inks depend on each
 * other, where one hook per cover would mean a fixed number of hooks.
 */
export function useArtInks(urls: (string | null)[]): (string | null)[] {
  const key = urls.join('\n');
  const [got, setGot] = useState<{ key: string; inks: (string | null)[] } | null>(null);
  useEffect(() => {
    let live = true;
    const list = key.split('\n');
    Promise.all(list.map((u) => (u ? pick(u).then((s) => s.ink) : Promise.resolve(null)))).then((inks) => {
      if (live) setGot({ key, inks });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return got && got.key === key ? got.inks : urls.map(() => null);
}
