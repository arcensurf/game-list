import type { GameStatus } from '../types/game';
import LampToggle from './LampToggle';

const STATUSES: { id: GameStatus; label: string }[] = [
  { id: 'beaten', label: 'Beaten' },
  { id: 'backlog', label: 'Backlog' },
];

/** Beaten / Backlog as a pair of lamp keys, one lit: the editor's status
    and the Add Game popup's "which list". */
export default function StatusLamps({
  value,
  onChange,
  label = 'Status',
}: {
  value: GameStatus;
  onChange: (status: GameStatus) => void;
  label?: string;
}) {
  return (
    <div className="lamp-group" role="radiogroup" aria-label={label}>
      {STATUSES.map(({ id, label: name }) => (
        <LampToggle
          key={id}
          kind="radio"
          on={value === id}
          label={name}
          onClick={() => value !== id && onChange(id)}
        />
      ))}
    </div>
  );
}
