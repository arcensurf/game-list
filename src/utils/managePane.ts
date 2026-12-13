export type ManagePane = 'games' | 'rank' | 'copies';

const KEY = 'game-list:manage-pane';

/**
 * Ask Manage to open on a given tab next time it mounts, optionally on
 * one copy (`platform/id`) — how the leaderboard's game window sends you
 * to a game's copies. One-shot, in sessionStorage: taken and cleared on
 * Manage's first render.
 */
export function requestManagePane(pane: ManagePane, focus?: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ pane, focus: focus ?? null }));
}

export function takeManagePane(): { pane: ManagePane; focus: string | null } {
  const raw = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  try {
    const { pane, focus } = JSON.parse(raw ?? '{}') as { pane?: string; focus?: string | null };
    return {
      pane: pane === 'rank' || pane === 'copies' ? pane : 'games',
      focus: typeof focus === 'string' ? focus : null,
    };
  } catch {
    return { pane: 'games', focus: null };
  }
}
