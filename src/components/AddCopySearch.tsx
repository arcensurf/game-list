import { useState } from 'react';
import type { ShardPlatform } from '../hooks/useAchievementList';
import PlatformPill from './PlatformPill';

export interface CopyCandidate {
  platform: ShardPlatform;
  id: string;
  title: string;
  earned: number;
  total: number;
}

/** Find another copy to add to a game: any scored game not already in it. */
export default function AddCopySearch({
  candidates,
  exclude,
  busy,
  autoFocus,
  onPick,
}: {
  candidates: CopyCandidate[];
  /** Keys already in the game. */
  exclude: Set<string>;
  busy: boolean;
  autoFocus?: boolean;
  onPick: (g: CopyCandidate) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const results = q
    ? candidates
        .filter((g) => !exclude.has(`${g.platform}/${g.id}`) && g.title.toLowerCase().includes(q))
        .slice(0, 8)
    : [];

  return (
    <div className="copy-add">
      <input
        className="copy-add-search"
        type="search"
        autoFocus={autoFocus}
        placeholder="Search for another copy…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {results.map((g) => (
        <button
          key={`${g.platform}/${g.id}`}
          type="button"
          className="copy-add-result"
          disabled={busy}
          onClick={() => {
            setQuery('');
            onPick(g);
          }}
        >
          <span className="copy-add-platform">
            <PlatformPill platform={g.platform} />
          </span>
          <span className="copy-add-title">{g.title}</span>
          <span className="copy-add-count">
            {g.earned}/{g.total}
          </span>
        </button>
      ))}
      {q && results.length === 0 && <p className="copy-status">No other copies match &ldquo;{query.trim()}&rdquo;.</p>}
    </div>
  );
}
