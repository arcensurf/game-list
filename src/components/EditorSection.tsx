import type { ReactNode } from 'react';

/**
 * One block of the Manage editor under a printed heading, the way the
 * monitor chin labels its controls. Its rows share one label column
 * (manage.css), so every field in the editor lines up the same way.
 */
export default function EditorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="editor-section" aria-label={title}>
      <h3 className="editor-section-head">{title}</h3>
      {children}
    </section>
  );
}

/** A row whose control isn't a single input: lamps, the platform picker. */
export function EditorRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="editor-row">
      <span className="editor-row-label">{label}</span>
      <div className="editor-row-control">{children}</div>
    </div>
  );
}
