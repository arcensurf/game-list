import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ExcludedOverlay from './ExcludedOverlay';

vi.mock('../utils/overridesApi', () => ({
  loadAllOverrides: () => Promise.resolve([]),
  saveMark: vi.fn(),
}));

const props = (over = {}) => ({
  open: true,
  onClose: vi.fn(),
  games: [{ platform: 'steam' as const, id: '1', title: 'Alpha', unearned: 3 }],
  banned: {},
  onToggleBan: vi.fn(),
  ...over,
});

describe('ExcludedOverlay', () => {
  it('renders nothing while closed', () => {
    render(<ExcludedOverlay {...props({ open: false })} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens on the marks and switches to the banned games', async () => {
    render(<ExcludedOverlay {...props()} />);
    expect(await screen.findByText('Nothing marked right now.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Banned games/ }));
    expect(screen.getByText('Alpha')).toBeInTheDocument();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<ExcludedOverlay {...props({ onClose })} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
