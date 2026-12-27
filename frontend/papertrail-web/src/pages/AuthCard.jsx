import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';

/**
 * Centred certificate card used by the citizen sign-in and registration pages.
 * Structure follows the "Citizen Sign In" and "Citizen Registration" Figma frames; colours and type follow website v2.
 */
export default function AuthCard({ wide = false, back, backLabel, action, kicker, title, intro, children }) {
  return (
    <div className="ledger">
      <header className="ledger__top">
        <div className="ledger__group">
          <Link className="pill pill--round" to={back} aria-label={backLabel}><Icon name="back" size={20} stroke={2} /></Link>
          <Link className="pill" to="/" aria-label="PaperTrail, home">
            <span className="ledger__mark" aria-hidden="true">PT</span>
            <span className="ledger__word">PaperTrail</span>
          </Link>
        </div>
        <div className="ledger__group">
          {action}
          <span className="pill pill--lang is-on" aria-label="Current language: English">EN</span>
          <span className="pill pill--lang is-off" title="French is not available yet" aria-label="French is not available yet">FR</span>
        </div>
      </header>
      <main id="main" className="ledger__main">
        <div className={`ledger__card ${wide ? 'ledger__card--wide' : ''}`}>
          <div className="ledger__inner">
            <div className="ledger__head">
              <span className="ledger__seal" aria-hidden="true"><span>PT</span></span>
              <div>
                <p className="ledger__kicker">{kicker}</p>
                <h1>{title}</h1>
                <p className="ledger__intro">{intro}</p>
              </div>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

/** Label, optional leading icon, control and error message. */
export function Field({ label, icon, error, hint, aside, wide, children }) {
  return (
    <div className={`afld ${wide ? 'afld--wide' : ''} ${icon ? 'afld--icon' : ''}`}>
      <label>
        <span className="afld__label">{label}</span>
        <span className="afld__control">
          {icon && <Icon name={icon} size={18} />}
          {children}
        </span>
      </label>
      {aside}
      {error ? <em role="alert">{error}</em> : hint && <small>{hint}</small>}
    </div>
  );
}
