import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BanList from './BanList';
import { banKey } from '../utils/bannedGames';
import type { BannedMap } from '../utils/bannedGames';
import type { ShardPlatform } from '../hooks/useAchievementList';

const game = (id: string, title: string, platform: ShardPlatform = 'steam') => ({
  platform,
  id,
  title,
  unearned: 5,
});

const GAMES = [game('1', 'Alpha'), game('2', 'Beta'), game('3', 'Gamma')];

const ban = (...keys: string[]): BannedMap =>
  Object.fromEntries(keys.map((k) => [k, { title: k, at: '2026-08-26T00:00:00.000Z' }]));

/** Row titles in rendered order — the thing the snapshot controls. */
const titles = () =>
  Array.from(document.querySelectorAll('.ban-row-title')).map(
    (el) => el.textContent ?? '',
  );

const props = (over = {}) => ({
  games: GAMES,
  banned: {} as BannedMap,
  onToggle: vi.fn(),
  ...over,
});

describe('BanList', () => {
  it('floats banned games to the top, then sorts by title', () => {
    render(<BanList {...props({ banned: ban(banKey('steam', '3')) })} />);
    expect(titles()[0]).toBe('Gamma');
  });

  it('reports how many of the library are excluded', () => {
    render(<BanList {...props({ banned: ban(banKey('steam', '1'), banKey('steam', '2')) })} />);
    expect(screen.getByText('2 of 3 excluded')).toBeInTheDocument();
  });

  it('holds the order steady when a game is banned while open', () => {
    // The whole point of the snapshot: banning a game while scrolled
    // partway down must not yank it (and everything around it) to the
    // top mid-scroll.
    const { rerender } = render(<BanList {...props()} />);
    const before = titles();
    expect(before[0]).toBe('Alpha');

    rerender(<BanList {...props({ banned: ban(banKey('steam', '3')) })} />);
    expect(titles()).toEqual(before);
  });

  it('re-sorts on the next visit, so freshly banned games surface', () => {
    // The list mounts per visit to its tab, and the snapshot is taken on
    // mount — so a remount is what a fresh open looks like.
    const banned = ban(banKey('steam', '3'));
    const { rerender, unmount } = render(<BanList {...props()} />);
    rerender(<BanList {...props({ banned })} />);
    expect(titles()[0]).toBe('Alpha');

    unmount();
    render(<BanList {...props({ banned })} />);
    expect(titles()[0]).toBe('Gamma');
  });

  it('keeps the live count current even while the order is frozen', () => {
    const { rerender } = render(<BanList {...props()} />);
    expect(screen.getByText('0 of 3 excluded')).toBeInTheDocument();

    rerender(<BanList {...props({ banned: ban(banKey('steam', '3')) })} />);
    expect(screen.getByText('1 of 3 excluded')).toBeInTheDocument();
  });
});
