// Segments a–g of a seven-segment digit, clockwise from the top, then the middle.
const SEGMENTS = [
  'M2,1 L8,1 L7,2 L3,2 Z', // a
  'M8.5,1.5 L8.5,8.5 L7.5,8 L7.5,2.5 Z', // b
  'M8.5,9.5 L8.5,16.5 L7.5,15.5 L7.5,10 Z', // c
  'M2,17 L8,17 L7,16 L3,16 Z', // d
  'M1.5,9.5 L1.5,16.5 L2.5,15.5 L2.5,10 Z', // e
  'M1.5,1.5 L1.5,8.5 L2.5,8 L2.5,2.5 Z', // f
  'M2,9 L3,8.4 L7,8.4 L8,9 L7,9.6 L3,9.6 Z', // g
];

// Which segments each numeral lights, as a–g bits.
const DIGITS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};

/**
 * A number on a seven-segment LED readout, as a set or a VCR shows it.
 * Every segment is drawn; the unlit ones glow faintly, so a blank
 * readout still reads as a display that's off rather than missing.
 * Right-aligned in a fixed number of places; null shows nothing lit.
 */
export default function CrtSegments({ value, places = 2 }: { value: number | null; places?: number }) {
  const text = value == null ? '' : String(Math.min(value, 10 ** places - 1));
  const chars = text.padStart(places, ' ').split('');
  return (
    <svg className="crt-segments" viewBox={`0 0 ${places * 10} 18`} aria-hidden>
      {chars.map((ch, i) => {
        const lit = DIGITS[ch] ?? '';
        return (
          <g key={i} transform={`translate(${i * 10} 0) skewX(-6)`}>
            {SEGMENTS.map((d, s) => (
              <path
                key={s}
                d={d}
                className={lit.includes('abcdefg'[s]) ? 'crt-segment crt-segment--on' : 'crt-segment'}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
