import type { ShardPlatform } from '../hooks/useAchievementList';
import { PLATFORMS } from '../hooks/useTrophyPicker';

export const PICKER_PLATFORM_LABELS: Record<string, string> = {
  steam: 'Steam',
  psn: 'PlayStation',
  xbox: 'Xbox',
  ra: 'RA',
};

/**
 * What the pool count says when the settings are folded away. Anything
 * narrowing the pool rides along with the number, so a rarity floor or
 * a switched-off platform left over from last week can't quietly shrink
 * it out of sight.
 */
export function poolSummary(
  eligible: number | null,
  minRarity: number,
  enabled: ShardPlatform[],
): string {
  const parts = [eligible == null ? 'counting…' : `${eligible.toLocaleString()} eligible`];
  if (minRarity > 0) parts.push(`≥${minRarity}%`);
  const off = PLATFORMS.filter((p) => !enabled.includes(p));
  if (off.length > 0) parts.push(`no ${off.map((p) => PICKER_PLATFORM_LABELS[p] ?? p).join(', ')}`);
  return parts.join(' · ');
}
