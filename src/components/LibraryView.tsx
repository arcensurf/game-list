import { useCallback, useMemo, useRef } from 'react';
import type { LetterGroup } from '../types/game';
import { useMonitor } from '../hooks/useMonitor';
import CrtMonitor from './CrtMonitor';
import GameGrid from './GameGrid';

// Below this the monitor stops sitting beside the grid and stacks on top
// of it (library.css), so an insert from far down the grid has to bring
// the screen back into view to be seen at all.
const STACKED = '(max-width: 1000px)';

/** All Games: the monitor, and the library you insert games into it from. */
export default function LibraryView({ groups, flat }: { groups: LetterGroup[]; flat: boolean }) {
  const games = useMemo(() => groups.flatMap((g) => g.games), [groups]);
  const monitor = useMonitor(games);
  const monitorRef = useRef<HTMLDivElement>(null);
  const { insert: insertGame } = monitor;

  const insert = useCallback(
    (title: string) => {
      insertGame(title);
      if (window.matchMedia(STACKED).matches) {
        monitorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [insertGame],
  );

  const insertedTitle = monitor.mode === 'inserted' ? (monitor.game?.title ?? null) : null;

  return (
    <div className={`library${insertedTitle ? ' library--inserted' : ''}`}>
      <div className="library-monitor" ref={monitorRef}>
        <CrtMonitor
          game={monitor.game}
          mode={monitor.mode}
          onInsert={insert}
          onEject={monitor.eject}
          onHoldChange={monitor.setPaused}
        />
      </div>
      <div className="library-shelf">
        <GameGrid groups={groups} flat={flat} insertedTitle={insertedTitle} onInsert={insert} />
      </div>
    </div>
  );
}
