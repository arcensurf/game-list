import { useCallback, useMemo } from 'react';
import type { LetterGroup } from '../types/game';
import { useMonitor } from '../hooks/useMonitor';
import { useMediaQuery } from '../hooks/useMediaQuery';
import CrtMonitor from './CrtMonitor';
import GameGrid from './GameGrid';
import MonitorSheet from './MonitorSheet';

// Below this the monitor stops sitting beside the grid (library.css) and
// there isn't room for both on screen at once, so an inserted game comes
// up over the library in a sheet instead of in the monitor above it.
const STACKED = '(max-width: 1000px)';

/** All Games: the monitor, and the library you insert games into it from. */
export default function LibraryView({ groups, flat }: { groups: LetterGroup[]; flat: boolean }) {
  const games = useMemo(() => groups.flatMap((g) => g.games), [groups]);
  const monitor = useMonitor(games);
  const stacked = useMediaQuery(STACKED);
  const { insert: insertGame } = monitor;

  const insert = useCallback(
    (title: string) => insertGame(title, { push: stacked }),
    [insertGame, stacked],
  );

  const insertedTitle = monitor.inserted?.title ?? null;
  // Stacked, the monitor above the library only ever runs the demo; the
  // game you put in plays in the sheet.
  const sheet = stacked && monitor.inserted;

  return (
    <div className={`library${insertedTitle ? ' library--inserted' : ''}`}>
      <div className="library-monitor">
        <CrtMonitor
          game={stacked ? monitor.attractGame : monitor.game}
          mode={stacked ? 'attract' : monitor.mode}
          onInsert={insert}
          onEject={monitor.eject}
          onHoldChange={monitor.setPaused}
        />
      </div>
      <div className="library-shelf">
        <GameGrid groups={groups} flat={flat} insertedTitle={insertedTitle} onInsert={insert} />
      </div>
      {sheet && (
        <MonitorSheet label={sheet.title} onClose={monitor.eject}>
          <CrtMonitor
            game={sheet}
            mode="inserted"
            onInsert={insert}
            onEject={monitor.eject}
            onHoldChange={monitor.setPaused}
          />
        </MonitorSheet>
      )}
    </div>
  );
}
