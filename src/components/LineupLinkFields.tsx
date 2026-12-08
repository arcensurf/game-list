import type { LinkKind, LinkTarget } from '../utils/lineupLink';
import { extraGroupFor } from '../utils/lineupLink';
import LampToggle from './LampToggle';
import { EditorRow } from './EditorSection';

/**
 * Ties a lineup entry to another game: as a replay of one already
 * beaten (a remake, a new platform), or an extra for any game, beaten or
 * still in the lineup (an expansion, a DLC).
 * Either way it folds into that game once it's finished rather than
 * becoming a game of its own (utils/replayFold.ts).
 */
export default function LineupLinkFields({
  idPrefix,
  kind,
  target,
  group,
  targets,
  beaten,
  onKind,
  onTarget,
  onGroup,
}: {
  idPrefix: string;
  kind: LinkKind;
  target: string;
  group: string;
  targets: LinkTarget[];
  /** The entry is set to Beaten: saving folds it now, not later. */
  beaten: boolean;
  onKind: (kind: LinkKind) => void;
  onTarget: (target: string) => void;
  onGroup: (group: string) => void;
}) {
  const of = target.trim();
  const known = targets.find((t) => t.title === of);
  const filed = extraGroupFor(targets, of, group);
  const hint =
    !of || kind === 'none'
      ? null
      : kind === 'replay'
        ? beaten
          ? `Saving folds this into ${of}: its platform is added there and this entry goes.`
          : `Once beaten, it adds its platform to ${of} instead of becoming a new game.`
        : beaten
          ? `Saving adds this to ${of}'s ${filed} and this entry goes.`
          : `Once beaten, it joins ${of}'s ${filed} instead of becoming a new game.`;

  const hintRow = hint && <span className="editor-hint">{hint}</span>;

  // Rows, not a block of its own: they sit in the editor's Status section
  // on its label column. The hint goes under whichever row comes last.
  return (
    <>
      {/* Toggles, not a radio pair: most entries are neither, so both
          start off, and pressing the lit one turns it off again. */}
      <EditorRow label="Link">
        <div className="lamp-group" role="group" aria-label="Link to another game">
          {(['replay', 'extra'] as const).map((k) => (
            <LampToggle
              key={k}
              on={kind === k}
              label={k === 'replay' ? 'Replay' : 'Extra'}
              onClick={() => onKind(kind === k ? 'none' : k)}
            />
          ))}
        </div>
      </EditorRow>
      {kind !== 'none' && (
        <label className="editor-row">
          <span className="editor-row-label">{kind === 'replay' ? 'Replay of' : 'Extra for'}</span>
          <input
            type="text"
            list={`${idPrefix}-link-targets`}
            value={target}
            onChange={(e) => onTarget(e.target.value)}
            placeholder={kind === 'replay' ? 'Optional — a beaten game' : 'Optional — any game'}
          />
          <datalist id={`${idPrefix}-link-targets`}>
            {targets.filter((t) => kind !== 'replay' || t.beaten).map((t) => (
              <option key={t.title} value={t.title} />
            ))}
          </datalist>
          {kind === 'replay' && hintRow}
        </label>
      )}
      {kind === 'extra' && (
        <label className="editor-row">
          <span className="editor-row-label">Goes in</span>
          <input
            type="text"
            list={`${idPrefix}-link-groups`}
            value={group}
            onChange={(e) => onGroup(e.target.value)}
            placeholder={known?.groups[0] ?? 'DLC'}
          />
          <datalist id={`${idPrefix}-link-groups`}>
            {[...new Set([...(known?.groups ?? []), 'DLC', 'Expansions'])].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          {hintRow}
        </label>
      )}
    </>
  );
}
