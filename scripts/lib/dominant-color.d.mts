// Types for the browser's import of the colour pick (src/utils/artInk.ts).
export declare const SAMPLE: number;
export declare const EDGE_TRIM: number;
export declare function colorFromPixels(
  data: ArrayLike<number>,
  options?: { stride?: number; meanFallback?: boolean },
): string | null;
export declare function dominantColor(imageBuffer: unknown, sharp: unknown): Promise<string | null>;
