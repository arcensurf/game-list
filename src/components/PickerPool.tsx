import type { ShardPlatform } from '../hooks/useAchievementList';
import { PLATFORMS } from '../hooks/useTrophyPicker';
import { DEFAULT_SKIP_DAYS } from '../types/overrides';
import { ACHIEVEMENT_PLATFORM_COLORS_LIGHT } from '../utils/platformColors';
import { PICKER_PLATFORM_LABELS as PLATFORM_LABELS } from '../utils/pickerPool';
import LampToggle from './LampToggle';

/**
 * The settings that shape what gets rolled — set once and left for
 * weeks, so they sit behind the pool count instead of beside the keys
 * used every roll.
 */
export default function PickerPool({
  minRarity,
  onMinRarity,
  enabled,
  onTogglePlatform,
  skipDays,
  onSkipDays,
  eligible,
  poolSize,
}: {
  minRarity: number;
  onMinRarity: (n: number) => void;
  enabled: ShardPlatform[];
  onTogglePlatform: (p: ShardPlatform) => void;
  skipDays: number;
  onSkipDays: (n: number) => void;
  eligible: number | null;
  poolSize: number;
}) {
  return (
    <div className="picker-pool-panel" id="picker-pool-panel">
      <div className="picker-pool-setting">
        <span className="picker-pool-label">Platforms</span>
        <div className="picker-platform-toggles" role="group" aria-label="Platforms to roll from">
          {PLATFORMS.map((p) => {
            const on = enabled.includes(p);
            const label = PLATFORM_LABELS[p] ?? p;
            return (
              <LampToggle
                key={p}
                className="picker-platform-toggle"
                on={on}
                // Lit with the light-map colour, not the brand one — base
                // PSN is 1.46:1 against an unlit key, i.e. a lamp you
                // can't tell is on. Same reasoning as the Leaderboard's.
                color={ACHIEVEMENT_PLATFORM_COLORS_LIGHT[p]}
                label={label}
                title={on ? `Stop rolling ${label} achievements` : `Include ${label} achievements again`}
                onClick={() => onTogglePlatform(p)}
              />
            );
          })}
        </div>
      </div>

      <label className="picker-pool-setting" title="Applies to the next roll">
        <span className="picker-pool-label">Min rarity</span>
        <input
          className="picker-floor"
          type="range"
          min={0}
          max={50}
          step={1}
          value={minRarity}
          onChange={(e) => onMinRarity(Number(e.target.value))}
        />
        <span className="picker-pool-value">{minRarity === 0 ? 'off' : `${minRarity}%`}</span>
      </label>

      <label className="picker-pool-setting">
        <span className="picker-pool-label">Skip lasts</span>
        <input
          className="picker-days"
          type="number"
          min={1}
          max={3650}
          value={skipDays}
          onChange={(e) => onSkipDays(Number(e.target.value) || DEFAULT_SKIP_DAYS)}
        />
        <span className="picker-pool-value">days</span>
      </label>

      <p className="picker-pool-total">
        {eligible == null
          ? 'Counting…'
          : `These leave ${eligible.toLocaleString()} of ${poolSize.toLocaleString()} unearned achievements.`}
      </p>
    </div>
  );
}
