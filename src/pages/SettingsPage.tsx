import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Core } from '../data/files.ts'
import { Link } from 'react-router'
import { describeFilters, sameFilters, type Filters } from '../checklist/filters.ts'
import { NO_PROGRESS, readWatched } from '../checklist/progress.ts'
import { savedFilters, savedFirstVisit, savedPreferences, savedProgress, savedSize, savedTimeline, useSaved, useSelection } from '../checklist/store.ts'
import { compendiumLabel, countCompendium } from '../compendium/counts.ts'
import { DataVersion } from '../components/Layout.tsx'
import { Meanings } from '../components/Meanings.tsx'
import { Modal } from '../components/Modal.tsx'
import { DatabaseResult } from '../components/States.tsx'
import { useToast } from '../components/Toast.tsx'
import { formatBytes } from '../data/formatBytes.ts'
import { formatDay } from '../data/formatDate.ts'
import { loadCatalog, summarizeData } from '../data/queries.ts'
import { both, useCompendium, useCore, useManifest } from '../data/useDatabase.ts'
import type { SetAside } from '../saved.ts'
import { ShareModal } from '../share/ShareModal.tsx'
import { ShieldSwitch } from '../shield/Reveal.tsx'
import { listable } from '../shield/shield.ts'
import { useShield } from '../shield/ShieldProvider.tsx'
import { browserMinimumText, DEFAULT_SIZE, rem, SIZES, type SizePercent } from '../size.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import { THEMES, themeClass } from '../theme/theme.ts'
import { countLabel } from '../timeline/years.ts'
import { usePageTitle } from '../usePageTitle.ts'
import './settings.css'

/** A scrap of the interface, drawn in the theme of the card around it. */
function ThemePreview() {
  return (
    <span className="theme-preview" aria-hidden="true">
      <span className="theme-lane">
        <span className="bar" style={{ width: rem(70), background: 'var(--lane-616)' }} />
        <span className="diamond" />
        <span className="bar approximate" style={{ width: rem(60) }} />
      </span>
      <span className="theme-lane">
        <span className="bar" style={{ width: rem(44), background: 'var(--lane-raimi)' }} />
        <span className="bar" style={{ width: rem(90), background: 'var(--lane-tv)' }} />
        <span className="bar" style={{ width: rem(30), background: 'var(--lane-whatif)' }} />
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

const sizeText = (percent: number) => `${percent}%${percent === DEFAULT_SIZE ? ', the default' : ''}`

/**
 * One size for the whole interface, 100% at most. The slider only changes the preview; Apply size puts it on everywhere and
 * saves it. Leaving with a size not applied keeps the one in use.
 */
function SizePicker() {
  const { value: { percent }, stored } = useSaved(savedSize)
  const [pending, setPending] = useState<SizePercent>(percent)
  const [saved, setSaved] = useState<SizePercent | null>(null)
  const [least] = useState(browserMinimumText)
  // Another tab may change the size. Follow it, unless a size here is waiting to be applied.
  const inUse = useRef(percent)
  useEffect(() => {
    if (pending === inUse.current) setPending(percent)
    inUse.current = percent
  }, [percent, pending])
  const waiting = pending !== percent
  const apply = (next: SizePercent) => {
    if (next !== savedSize.get().value.percent) savedSize.update(() => ({ percent: next }))
    setPending(next)
    setSaved(next)
  }
  return (
    <section className="size-section" aria-labelledby="size-heading">
      <div className="theme-heading">
        <h2 id="size-heading" className="disp section-title">Interface size</h2>
        <span className="muted">Make everything smaller to fit more. 100% is the full size. Saved on this device.</span>
      </div>
      <div className="size-board panel">
        <div className="size-control">
          <label htmlFor="size-range" className="cap">Size</label>
          <output htmlFor="size-range" className="size-value mono" aria-hidden="true">{pending}%</output>
          <input
            id="size-range"
            type="range"
            min={0}
            max={SIZES.length - 1}
            step={1}
            value={SIZES.indexOf(pending)}
            aria-valuetext={sizeText(pending)}
            aria-describedby="size-status"
            onChange={(event) => {
              setPending(SIZES[Number(event.target.value)]!)
              setSaved(null)
            }}
          />
          <ol className="size-marks" aria-hidden="true">
            {SIZES.map((one) => (
              <li key={one} data-on={one === pending || undefined}>
                <span className="mono">{one}<span className="size-percent">%</span></span>
                {one === DEFAULT_SIZE && <span className="cap">Default</span>}
              </li>
            ))}
          </ol>
          <div className="size-actions">
            {/* Both stay focusable when there is nothing to do, so pressing one doesn't drop the focus. */}
            <button type="button" className="bt bt-primary" aria-disabled={!waiting} onClick={() => waiting && apply(pending)}>
              Apply size
            </button>
            <button
              type="button" className="bt" aria-disabled={percent === DEFAULT_SIZE && !waiting}
              onClick={() => (percent !== DEFAULT_SIZE || waiting) && apply(DEFAULT_SIZE)}
            >
              Reset to default
            </button>
          </div>
          <p id="size-status" className="size-status" role="status" data-waiting={waiting || undefined}>
            {waiting
              ? <><b>Not applied yet.</b> {pending}% is only in the preview; {percent}% is still in use.</>
              : saved !== null
                ? <><b>Saved: {saved}%</b>{saved === DEFAULT_SIZE ? ', the default' : ''}. It is on every page now.</>
                : <>In use: {sizeText(percent)}.</>}
          </p>
        </div>
        {/* What the chosen size looks like before it is applied: drawn at that size relative to the one in use. */}
        <div className="size-preview" aria-hidden="true" style={{ '--zoom': pending / percent } as CSSProperties}>
          <span className="size-preview-inner">
            <span className="caption">Preview · {pending}%</span>
            <b className="disp">2011 · 1 segment</b>
            <span className="theme-lane">
              <span className="bar" style={{ width: rem(70), background: 'var(--lane-616)' }} />
              <span className="bar approximate" style={{ width: rem(60) }} />
              <span className="bar" style={{ width: rem(44), background: 'var(--lane-raimi)' }} />
            </span>
            <span>Words, buttons and the timeline all change size together.</span>
          </span>
        </div>
      </div>
      {least !== null && least >= 9 && (
        <p className="muted">
          This browser won’t draw text smaller than {least} px, a setting of its own. Text the app would make smaller stays
          that size, so small labels change less than the rest.
        </p>
      )}
      {!stored && (
        <p role="alert">This browser wouldn’t save your choice, so it will be forgotten when you close this page.</p>
      )}
    </section>
  )
}

function DefaultFilters() {
  const toast = useToast()
  const state = useCore(loadCatalog)
  const saved = useSaved(savedFilters).value.default
  const { selection } = useSelection()
  const same = saved !== null && sameFilters(saved, selection)
  const words = (filters: Filters) => (state.status === 'ready' ? describeFilters(filters, state.data) : '…')
  const save = (next: Filters | null) => {
    savedFilters.update((all) => ({ ...all, default: next }))
    toast(next ? 'Saved as your default' : 'Default cleared')
  }
  return (
    <section className="panel settings-card" aria-labelledby="filters-heading">
      <h2 id="filters-heading" className="disp">Default filters</h2>
      <p className="muted">What “Build a list” starts with. The checklist you have now doesn’t change.</p>
      <dl>
        <dt className="cap">Default</dt>
        <dd>{saved ? words(saved) : 'Not set'}</dd>
        <dt className="cap">In the builder now</dt>
        <dd>{words(selection)}</dd>
      </dl>
      {/* aria-disabled, not disabled: these turn off when pressed, and a disabled button drops the keyboard's place. */}
      <button type="button" className="bt" aria-disabled={same} onClick={() => same || save(selection)}>
        {same ? 'The builder has your default' : 'Save what’s in the builder as default'}
      </button>
      <button type="button" className="bt" aria-disabled={saved === null} onClick={() => saved && save(null)}>Clear default</button>
      <Link to="/build" className="settings-link">Change the selection in the builder</Link>
    </section>
  )
}

const CONFIRM_WORD = 'RESET'

function ResetProgress({ ticks, onClose }: { ticks: number; onClose: () => void }) {
  const toast = useToast()
  const [typed, setTyped] = useState('')
  const ready = typed.trim() === CONFIRM_WORD
  const input = useRef<HTMLInputElement>(null)
  // The dialog opens first and focuses its close button; this runs after it.
  useLayoutEffect(() => {
    input.current!.focus()
  }, [])
  return (
    <Modal title="Reset all progress?" onClose={onClose}>
      <form
        className="reset-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          savedProgress.update(() => NO_PROGRESS)
          toast(savedProgress.get().stored ? 'Progress reset' : 'Progress reset on this page only', savedProgress.get().stored ? 'ok' : 'error')
          onClose()
        }}
      >
        <p>Clears {countLabel(ticks, 'watched tick')} on this device. It can’t be undone. Your list and filters stay.</p>
        <label>
          <span>Type <b className="mono">{CONFIRM_WORD}</b> to confirm</span>
          <input
            ref={input} className="mono" value={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <div className="reset-actions">
          <button type="button" className="bt" onClick={onClose}>Cancel</button>
          <button type="submit" className="bt bt-danger" disabled={!ready}>Reset</button>
        </div>
      </form>
    </Modal>
  )
}

/** A copy of something that couldn't be read, to take away or let go. */
function SetAsideCopy({ copy, what, onDelete }: { copy: SetAside; what: string; onDelete: () => void }) {
  const toast = useToast()
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(copy.raw)
      toast('Copied')
    } catch {
      toast('Couldn’t copy', 'error')
    }
  }
  return (
    <li>
      <p>
        <b>{what}</b>, set aside {copy.at ? `on ${formatDay(copy.at)}` : 'before version 0.11.3, which didn’t record the day'}.{' '}
        {copy.readable
          ? 'This version can read it, and keeps it because it may hold something the one in use doesn’t.'
          : `It couldn’t be read, because ${copy.reason}.`}
        {copy.about && ` It held ${copy.about}.`}
      </p>
      <div className="settings-actions">
        <button type="button" className="bt" onClick={copyText}>Copy it</button>
        <button type="button" className="bt bt-danger" onClick={onDelete}>Delete it</button>
      </div>
    </li>
  )
}

function SpoilerSettings() {
  return (
    <section className="panel settings-card" aria-labelledby="spoilers-heading">
      <h2 id="spoilers-heading" className="disp">Spoilers</h2>
      <ShieldSwitch />
      <p className="muted">
        While it is on, anything you haven’t ticked as watched keeps its story to itself: what each part is about, notes,
        recaps, what filming places stood in for, and the parts of a Compendium entry that give something away. Titles, dates,
        universes and the names of entries always show. You can reveal one thing at
        a time, until you leave the page.
      </p>
    </section>
  )
}

function ProgressTools() {
  const state = useCore(loadCatalog)
  const progress = useSaved(savedProgress)
  const filters = useSaved(savedFilters)
  const preferences = useSaved(savedPreferences)
  const timeline = useSaved(savedTimeline)
  const firstVisit = useSaved(savedFirstVisit)
  const size = useSaved(savedSize)
  const [sharing, setSharing] = useState(false)
  const nothingToShare = state.status !== 'ready' || (progress.value.watched.length === 0 && filters.value.list === null)
  const [resetting, setResetting] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const letGo = (document: { deleteSetAside: (copy: SetAside) => void }, copy: SetAside) => {
    // The button goes with the copy, so focus moves somewhere that stays.
    heading.current!.focus()
    document.deleteSetAside(copy)
  }
  const ticks = progress.value.watched.length
  const unknown = state.status === 'ready' ? readWatched(progress.value, state.data).unknown.length : 0
  return (
    <section className="panel settings-card" aria-labelledby="progress-heading">
      <h2 ref={heading} id="progress-heading" className="disp" tabIndex={-1}>Progress</h2>
      <p>
        <b className="mono">{ticks === 0 ? 'Nothing' : ticks} watched</b>
        {unknown > 0 && `, ${unknown} of them for something this data doesn’t have. ${unknown === 1 ? 'It is' : 'They are'} kept.`}
      </p>
      <button type="button" className="bt" aria-disabled={nothingToShare} onClick={() => nothingToShare || setSharing(true)}>
        Copy share link…
      </button>
      <p className="muted">
        {nothingToShare ? 'Build a list or tick something first.' : 'One link that carries your list and what you’ve watched.'}
      </p>
      <button type="button" className="bt bt-danger" aria-disabled={ticks === 0} onClick={() => ticks > 0 && setResetting(true)}>
        Reset progress…
      </button>
      {progress.setAside.length + filters.setAside.length + preferences.setAside.length + timeline.setAside.length + firstVisit.setAside.length + size.setAside.length > 0 && (
        <>
          <h3>Set aside</h3>
          <ul className="set-aside">
            {progress.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Watched ticks" onDelete={() => letGo(savedProgress, copy)} />
            ))}
            {filters.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Filters" onDelete={() => letGo(savedFilters, copy)} />
            ))}
            {preferences.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Display settings" onDelete={() => letGo(savedPreferences, copy)} />
            ))}
            {timeline.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Timeline view" onDelete={() => letGo(savedTimeline, copy)} />
            ))}
            {firstVisit.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Start card" onDelete={() => letGo(savedFirstVisit, copy)} />
            ))}
            {size.setAside.map((copy) => (
              <SetAsideCopy key={copy.key} copy={copy} what="Interface size" onDelete={() => letGo(savedSize, copy)} />
            ))}
          </ul>
        </>
      )}
      {sharing && state.status === 'ready' && <ShareModal catalog={state.data} onClose={() => setSharing(false)} />}
      {resetting && <ResetProgress ticks={ticks} onClose={() => setResetting(false)} />}
    </section>
  )
}

/** Whole numbers that add up to 100, and never 100% or 0% while there is any of the other. */
function shares(official: number, total: number): [official: number, fanPlaced: number] {
  const exact = (official / total) * 100
  const rounded = exact > 0 && exact < 100 ? Math.min(99, Math.max(1, Math.round(exact))) : exact
  return [rounded, 100 - rounded]
}

/** The same for three parts: each part there is gets at least 1%, and what rounding leaves over goes to the largest. */
function threeShares(parts: [number, number, number]): [number, number, number] {
  const total = parts[0] + parts[1] + parts[2]
  const rounded = parts.map((n) => (n === 0 ? 0 : Math.min(98, Math.max(1, Math.round((n / total) * 100))))) as [number, number, number]
  const largest = rounded.indexOf(Math.max(...rounded))
  rounded[largest] = rounded[largest]! + 100 - rounded[0] - rounded[1] - rounded[2]
  return rounded
}

function StartCardAgain() {
  const { card } = useSaved(savedFirstVisit).value
  const toast = useToast()
  return (
    <p>
      <button
        type="button"
        className="bt"
        onClick={() => {
          savedFirstVisit.update(() => ({ card: 'again' }))
          toast(<>The start card is back on the <Link to="/">timeline</Link>.</>)
        }}
      >
        Show the start card again
      </button>
      {card === 'again' && <span className="muted"> It’s waiting on the timeline.</span>}
    </p>
  )
}

const factsOf = (core: Core) => summarizeData(core)

function DataFacts() {
  const { shield } = useShield()
  const manifest = useManifest()
  const facts = manifest.status === 'ready' ? manifest.manifest : null
  return (
    <section className="panel settings-card" aria-labelledby="data-heading">
      <h2 id="data-heading" className="disp">Data</h2>
      <DatabaseResult as="h2" state={both(useCore(factsOf), useCompendium())}>
        {([{ titles, episodes, segments, universes, places, sources, variants, official, fanPlaced, disputed }, compendium]) => (
          <dl>
            <dt className="cap">App</dt>
            <dd className="mono">v{__APP_VERSION__}</dd>
            <dt className="cap">Data version</dt>
            <dd className="mono"><DataVersion /></dd>
            <dt className="cap">Last updated</dt>
            <dd>{facts?.dataChanged ? formatDay(facts.dataChanged) : 'Not recorded in this build'}</dd>
            <dt className="cap">Contents</dt>
            <dd className="mono">
              {[
                countLabel(titles, 'title'), countLabel(episodes, 'episode'), countLabel(segments, 'segment'),
                countLabel(universes, 'universe'), countLabel(places, 'place'), countLabel(sources, 'source'),
                ...compendiumLabel(countCompendium(listable(compendium.byId.values(), shield, compendium)), 'Compendium entry', 'Compendium entries').split(' · '),
                `${countLabel(variants, 'variant')} in all`,
              ].map((count) => count.replaceAll(' ', '\u00a0')).join(' · ')}
            </dd>
            <dt className="cap">Placement</dt>
            <dd className="mono">
              {segments === 0
                ? 'No segments to place'
                : disputed === 0
                  ? `${shares(official, segments)[0]}% official\u00a0(${official}) · ${shares(official, segments)[1]}%\u00a0fan\u2011placed\u00a0(${fanPlaced})`
                  : threeShares([official, fanPlaced, disputed]).map((share, i) => `${share}%\u00a0${['official', 'fan\u2011placed', 'disputed'][i]}\u00a0(${[official, fanPlaced, disputed][i]})`).join(' · ')}
            </dd>
            <dt className="cap">Data files</dt>
            <dd>
              {facts && <span className="mono">{formatBytes(facts.core.bytes + facts.index.bytes)}</span>} for the timeline and the Compendium’s
              list, then a small file for each title, entry or place you open. Read-only, in your browser
            </dd>
          </dl>
        )}
      </DatabaseResult>
      <StartCardAgain />
      <Meanings terms={['segment', 'universe', 'official', 'fan-placed', 'disputed']} />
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
      <SizePicker />
      <div className="settings-cards">
        <DefaultFilters />
        <div className="settings-column">
          <SpoilerSettings />
          <ProgressTools />
        </div>
        <DataFacts />
      </div>
    </div>
  )
}
