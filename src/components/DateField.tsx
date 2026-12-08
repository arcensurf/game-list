// A date that may be unknown. Empty is null on save, so clearing is how a
// date goes back to "don't know" rather than being stuck on a guess.
export default function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="editor-row">
      <span className="editor-row-label">{label}</span>
      <span className="edit-date-control">
        <input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
        {value ? (
          <button
            type="button"
            className="edit-date-clear"
            onClick={() => onChange('')}
            title="Clear: date unknown"
            aria-label={`Clear ${label.toLowerCase()} date`}
          >
            ×
          </button>
        ) : (
          <span className="edit-date-unknown">unknown</span>
        )}
      </span>
    </label>
  );
}
