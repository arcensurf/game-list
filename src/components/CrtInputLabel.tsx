import { useEffect, useState } from 'react';

// Long enough to read a name, short enough that a three-platform game
// shows them all within a few seconds of going in.
const HOLD_MS = 2400;
// The switch: the name scrambles and resolves left to right over this
// many frames, like a tuner searching and then locking on.
const SCRAMBLE_FRAMES = 9;
const FRAME_MS = 40;
const NOISE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function noise(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += NOISE[Math.floor(Math.random() * NOISE.length)];
  return out;
}

/**
 * The platforms a game was beaten on, in the screen corner where a set
 * shows its input source. More than one takes turns. Text rather than
 * badges: it reads as the TV's own readout, and it covers consoles
 * there's no icon for.
 *
 * Mounted per game (the monitor's picture is keyed on the title), so the
 * rotation starts from the first platform on every insert.
 */
export default function CrtInputLabel({ platforms }: { platforms: string[] }) {
  const [text, setText] = useState(() => platforms[0]?.toUpperCase() ?? '');
  const [still] = useState(reducedMotion);

  useEffect(() => {
    if (platforms.length < 2 || still) return;
    let index = 0;
    let frameId: number | undefined;

    const holdId = window.setInterval(() => {
      index = (index + 1) % platforms.length;
      const target = platforms[index].toUpperCase();
      let frame = 0;
      window.clearInterval(frameId);
      frameId = window.setInterval(() => {
        frame++;
        const locked = Math.floor((target.length * frame) / SCRAMBLE_FRAMES);
        setText(target.slice(0, locked) + noise(target.length - locked));
        if (frame >= SCRAMBLE_FRAMES) window.clearInterval(frameId);
      }, FRAME_MS);
    }, HOLD_MS);

    return () => {
      window.clearInterval(holdId);
      window.clearInterval(frameId);
    };
  }, [platforms, still]);

  if (!platforms.length) return null;

  // With reduced motion there's no rotation, so every platform shows at
  // once rather than only the first.
  if (still) {
    return <span className="crt-input">{platforms.join(' · ').toUpperCase()}</span>;
  }

  return (
    <span className="crt-input" aria-label={platforms.join(', ')}>
      <span aria-hidden>{text}</span>
    </span>
  );
}
