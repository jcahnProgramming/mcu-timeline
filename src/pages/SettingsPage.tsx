import { ComingSoon } from '../components/States.tsx'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { THEMES, themeClass } from '../theme/theme.ts'
import { usePageTitle } from '../usePageTitle.ts'
import './settings.css'

/** A scrap of the interface, drawn in the theme of the card around it. */
function ThemePreview() {
  return (
    <span className="theme-preview" aria-hidden="true">
      <span className="theme-lane">
        <span className="bar" style={{ width: 70, background: 'var(--lane-616)' }} />
        <span className="diamond" />
        <span className="bar approximate" style={{ width: 60 }} />
      </span>
      <span className="theme-lane">
        <span className="bar" style={{ width: 44, background: 'var(--lane-raimi)' }} />
        <span className="bar" style={{ width: 90, background: 'var(--lane-tv)' }} />
        <span className="bar" style={{ width: 30, background: 'var(--lane-whatif)' }} />
      </span>
      <span className="theme-badges">
        <span className="official">OFFICIAL</span>
        <span className="fan">FAN</span>
        <span className="button">Button</span>
      </span>
    </span>
  )
}

function ThemePicker() {
  const { choice, active, saved, choose } = useTheme()
  const matching = choice === 'system'
  return (
    <section className="theme-section" aria-labelledby="theme-heading">
      <div className="theme-heading">
        <h2 id="theme-heading" className="disp section-title">Theme</h2>
        <span className="muted">Previews are live. “Match system” picks Newsprint or Midnight Ink.</span>
      </div>
      <div className="theme-cards" role="radiogroup" aria-labelledby="theme-heading">
        {THEMES.map(({ id, name, description }) => (
          // The radio covers the card from outside its theme class, so the focus ring uses the page's colours.
          <label key={id} className="theme-option">
            <input
              type="radio"
              name="theme"
              aria-label={name}
              aria-describedby={`theme-${id}`}
              checked={active === id}
              onChange={() => choose(id)}
              // While matching the system, the theme in use is already checked, so picking it fires no change.
              onClick={() => {
                if (matching) choose(id)
              }}
            />
            <span className={`theme-card ${themeClass(id)}`}>
              <span className="theme-name ht">
                <span className="disp backed">{name}</span>
                <span className="theme-dot" />
              </span>
              <ThemePreview />
              <span id={`theme-${id}`} className="theme-description">{description}</span>
            </span>
          </label>
        ))}
      </div>
      <label className="theme-system">
        <input type="checkbox" checked={matching} onChange={() => choose(matching ? active : 'system')} />
        Match system light / dark
      </label>
      {!saved && (
        <p role="alert">This browser wouldn’t save your choice, so it will be forgotten when you close this page.</p>
      )}
    </section>
  )
}

export function SettingsPage() {
  usePageTitle('Settings')
  return (
    <div className="page">
      <div>
        <span className="caption">Saved on this device</span>
        <h1 className="disp page-title">Settings</h1>
      </div>
      <ThemePicker />
      <div className="settings-stubs">
        <ComingSoon as="h2" title="Default filters">
          Choose which films, series and universes you see first, and in which order.
        </ComingSoon>
        <ComingSoon as="h2" title="Progress">
          Share what you’ve watched, or reset it. There is nothing to share or reset yet.
        </ComingSoon>
        <ComingSoon as="h2" title="Data">How much is in the database, and how much of it is official.</ComingSoon>
      </div>
    </div>
  )
}
