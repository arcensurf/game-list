import type { ExtraContent } from '../types/game';
import CrtPage from './CrtPage';

/**
 * A game's extras as a menu page on the monitor, in OSD type, scrolling
 * inside the screen. The screen is the biggest surface in the column, so
 * it's the one place a long list of DLC has room. Under the set it ran
 * off the bottom of the window.
 */
export default function CrtExtrasMenu({
  extras,
  onClose,
}: {
  extras: ExtraContent[];
  onClose: () => void;
}) {
  return (
    <CrtPage label="Extras" className="crt-menu" onClose={onClose}>
      <div className="crt-menu-head">
        <span className="crt-menu-title">EXTRAS</span>
        <button type="button" className="crt-menu-back" onClick={onClose}>
          ◂ BACK
        </button>
      </div>
      <div className="crt-menu-body">
        {extras.map((group) => (
          <section key={group.label} className="crt-menu-group">
            <h3 className="crt-menu-label">
              {group.label}
              <span className="crt-menu-count">{group.items.length}</span>
            </h3>
            <ul>
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </CrtPage>
  );
}
