import { useEffect } from 'react';
import { useView } from '../hooks/useView';
import { useGames } from '../hooks/useGames';
import { useGogFilter } from '../hooks/useGogFilter';
import { useLeaderboardFilters } from '../hooks/useLeaderboardFilters';
import { useCardSpotlight } from '../hooks/useCardSpotlight';
import { useViewSwipe } from '../hooks/useViewSwipe';
import { useScrollReset } from '../hooks/useScrollReset';
import { useScrollInputMode } from '../hooks/useScrollInputMode';
import { useMastheadFlip } from '../hooks/useMastheadFlip';
import AlphabetNav from './AlphabetNav';
import GogFilterToggle from './GogFilterToggle';
import LeaderboardFilterToggles from './LeaderboardFilterToggles';
import LibraryView from './LibraryView';
import BacklogList from './BacklogList';
import PublishButton from './PublishButton';
import TrophyPickerView from './TrophyPickerView';
import LeaderboardView from './LeaderboardView';
import StatsView from './StatsView';
import ManageView from './ManageView';
import DataLoadFailure from './DataLoadFailure';
import BottomNav from './BottomNav';

export default function App() {
  const { view, changeView, inTransition } = useView();
  const lightsOn = false;

  const { gogOnly, toggleGog } = useGogFilter(view);
  const leaderboardFilters = useLeaderboardFilters(view);
  const backlogView = view === 'backlog';
  const statsView = view === 'stats';
  // Gated on DEV at the point of use, not just kept out of VIEW_ORDER:
  // without this the view stays reachable code and Rollup ships the
  // whole picker (and its dev-API calls) to the public bundle.
  const pickerView = import.meta.env.DEV && view === 'picker';
  const manageView = import.meta.env.DEV && view === 'manage';
  const leaderboardView = view === 'leaderboard';

  // Only the views that render individual games (list/backlog/manage)
  // need covers.json + achievements.json merged in — Stats
  // reads just platformStats, which comes straight off games.json. See
  // the `detailed` param on useGames.
  const { groups, totalCount, platformStats, loading, failed, retry } = useGames(
    undefined,
    gogOnly,
    backlogView ? 'backlog' : manageView ? 'all' : 'beaten',
    view === 'list' || backlogView || manageView,
  );
  const activeLetters = new Set(groups.map((g) => g.letter));
  // The list is lit too now: the monitor is where attention goes, so the
  // scroll spotlight would be a second focus competing with it.
  const listView = view === 'list';
  const effectiveLightsOn = lightsOn || listView || gogOnly || statsView || backlogView || pickerView || leaderboardView || manageView;

  useEffect(() => {
    document.body.classList.toggle('lights-on', effectiveLightsOn);
  }, [effectiveLightsOn]);

  useCardSpotlight(!effectiveLightsOn);
  useScrollReset(`${view}${gogOnly ? ':gog' : ''}`);
  useScrollInputMode();
  const mastheadFlipped = useMastheadFlip(view);
  const { onTouchStart, onTouchEnd } = useViewSwipe(view, changeView);

  return (
    <div className="app" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div
        className={`masthead${mastheadFlipped ? ' masthead--flipped' : ''}`}
      >
        <div className="masthead-inner">
          <div className="masthead-face masthead-face--title">
            <h1>The Games List</h1>
            <p className="game-count">
              {totalCount}{' '}
              {gogOnly
                ? 'Games of Games'
                : backlogView
                  ? 'in the backlog'
                  : manageView
                    ? 'entries'
                    : 'games completed'}
            </p>
            {/* The masthead only flips on the list view, so the leaderboard's
                modifiers live on the title face where they are always
                reachable — not behind a flip that never happens. */}
            {view === 'leaderboard' && <LeaderboardFilterToggles {...leaderboardFilters} />}
          </div>
          <div className="masthead-face masthead-face--letters">
            {view === 'list' && (
              <>
                {/* A filtered grid is a flat handful of cards with no
                    letter sections to jump to, so the nav gives way. */}
                {!gogOnly && (
                  <>
                    <AlphabetNav activeLetters={activeLetters} />
                    <div className="masthead-divider" aria-hidden="true" />
                  </>
                )}
                <GogFilterToggle on={gogOnly} onToggle={toggleGog} />
              </>
            )}
          </div>
        </div>
      </div>
      <main>
        {inTransition ? null : pickerView ? (
          <TrophyPickerView />
        ) : leaderboardView ? (
          <LeaderboardView
            hideDupes={leaderboardFilters.hideDupes}
            completionsOnly={leaderboardFilters.completionsOnly}
          />
        ) : statsView ? (
          <StatsView stats={platformStats} />
        ) : loading ? (
          <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '4rem 0' }}>
            Loading...
          </p>
        ) : failed ? (
          <DataLoadFailure onRetry={retry} />
        ) : manageView ? (
          <ManageView games={groups.flatMap((g) => g.games)} />
        ) : backlogView ? (
          <BacklogList games={groups.flatMap((g) => g.games)} />
        ) : (
          <LibraryView groups={groups} flat={gogOnly} />
        )}
      </main>

      {/* Publish docks in the nav bar in dev: floating over the page it
          covered whatever sat bottom-right, like the Manage editor. The
          DEV check here is what keeps it out of the public bundle. */}
      <BottomNav
        view={view}
        onChange={changeView}
        trailing={import.meta.env.DEV ? <PublishButton /> : null}
      />
    </div>
  );
}
