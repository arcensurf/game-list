import { useLayoutEffect } from 'react';

/**
 * On each view change, scroll to the top. useLayoutEffect + scrollTop
 * runs before paint so the user never sees the stale scroll position.
 * Multiple retries catch browser-side scroll-clamping that happens
 * post-render when content shrinks.
 */
export function useScrollReset(view: string) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const scroll = () => {
      html.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    scroll();
    const timers = [0, 16, 50, 150, 300].map((ms) => window.setTimeout(scroll, ms));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [view]);
}
