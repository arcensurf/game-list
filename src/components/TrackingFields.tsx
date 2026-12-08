import type { LibraryMatch } from '../hooks/useLibraryMatches';
import EditorSection from './EditorSection';

export type TrackingIds = { steam: string; psn: string; xbox: string; ffxiv: string };

type Row = {
  key: keyof TrackingIds;
  label: string;
  placeholder: string;
  match: LibraryMatch | null;
  /** What the library match reads as, under the field. */
  describe?: (m: LibraryMatch) => string;
};

/**
 * The achievement-tracking ID overrides, one row per store the game is on
 * (and Lodestone for FFXIV). Left out entirely when none applies, rather
 * than explaining that nothing does.
 */
export default function TrackingFields({
  show,
  ids,
  matches,
  onChange,
}: {
  show: Record<keyof TrackingIds, boolean>;
  ids: TrackingIds;
  matches: { steam: LibraryMatch | null; psn: LibraryMatch | null; xbox: LibraryMatch | null };
  onChange: (key: keyof TrackingIds, value: string) => void;
}) {
  const rows: Row[] = [
    {
      key: 'steam',
      label: 'Steam ID',
      placeholder: 'e.g. 400 for Portal',
      match: matches.steam,
      describe: ({ entry, id }) =>
        [
          `Steam library: ${entry.title} · id ${id}`,
          (entry.playtimeMinutes ?? 0) >= 60 && `${Math.round((entry.playtimeMinutes ?? 0) / 60)}h played`,
          entry.total > 0 && `${entry.earned}/${entry.total} achievements`,
        ]
          .filter(Boolean)
          .join(' · '),
    },
    {
      key: 'psn',
      label: 'PSN ID',
      placeholder: 'e.g. NPWR01537_00',
      match: matches.psn,
      describe: ({ entry, id }) => `PSN library: ${entry.title} · ${id} · ${entry.earned}/${entry.total} trophies`,
    },
    {
      key: 'xbox',
      label: 'Xbox ID',
      placeholder: 'Xbox title ID',
      match: matches.xbox,
      describe: ({ entry, id }) =>
        `Xbox library: ${entry.title} · ${id} · ${entry.earned}/${entry.total} achievements`,
    },
    { key: 'ffxiv', label: 'Lodestone', placeholder: 'e.g. 21418122', match: null },
  ];
  const shown = rows.filter((r) => show[r.key]);
  if (shown.length === 0) return null;

  return (
    <EditorSection title="Tracking">
      {shown.map((r) => (
        <label key={r.key} className="editor-row">
          <span className="editor-row-label">{r.label}</span>
          <input
            type="text"
            className="editor-figure"
            value={ids[r.key]}
            onChange={(e) => onChange(r.key, e.target.value)}
            placeholder={r.placeholder}
          />
          {r.match && r.describe && <span className="editor-hint">{r.describe(r.match)}</span>}
        </label>
      ))}
    </EditorSection>
  );
}
