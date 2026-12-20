// "Where do you want to start?", once, above the timeline. Not a dialog: everything under it works while it is there.
import { useEffect, useState, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { savedFilters, savedFirstVisit, savedProgress, useSaved } from '../checklist/store.ts'
import { isPlainHome, showsStartCard } from '../firstVisit.ts'
import { useToast } from './Toast.tsx'
import './start-card.css'

const done = () => savedFirstVisit.update(() => ({ card: 'done' }))
const openedAtHome = isPlainHome(location)
const hasHistory = savedProgress.get().value.watched.length > 0 || savedFilters.get().value.list !== null

export function StartCard({ from, onBrowse }: {
  /** The year browsing starts at. */
  from: number
  onBrowse: () => void
}) {
  const { value: { card }, problem } = useSaved(savedFirstVisit)
  // Only a first visit if it was one when the page opened. Ticking something doesn't take the card away.
  const [unreadable] = useState(problem !== null)
  const shows = showsStartCard({ card, unreadable, openedAtHome, hasHistory })
  const toast = useToast()
  useEffect(() => {
    if (!shows) return
    return () => {
      // Going anywhere else is an answer too.
      if (location.pathname !== '/') done()
    }
  }, [shows])
  if (!shows) return null

  const skip = (event: MouseEvent) => {
    // The button is about to go, and focus with it. The page's main part is next.
    event.currentTarget.closest('main')?.focus({ preventScroll: true })
    done()
    toast(<>Start card hidden. Show it again in <Link to="/settings">Settings</Link>.</>)
  }
  return (
    <section className="start-card panel-reg" aria-labelledby="start-heading">
      <div className="start-head ht">
        <span className="caption">New here?</span>
        <h2 id="start-heading" className="disp backed">Where do you want to start?</h2>
        <button type="button" className="pop-close" aria-label="Close the start card" onClick={skip}>✕</button>
      </div>
      <div className="start-choices">
        <button
          type="button"
          onClick={() => {
            done()
            onBrowse()
          }}
        >
          <b className="disp">Browse the story</b>
          <span>Walk the main timeline year by year, from {from}.</span>
        </button>
        <Link to="/build" onClick={done}>
          <b className="disp">Build a watch list</b>
          <span>Pick what to watch and in what order, then tick things off.</span>
        </Link>
        <Link to="/compendium" onClick={done}>
          <b className="disp">Look someone up</b>
          <span>Who is that? What is that glowing cube? Short answers in plain words.</span>
        </Link>
      </div>
      <div className="start-foot">
        <button type="button" className="text-button" onClick={skip}>Skip, just look around</button>
        <span className="muted">Shown once. Everything below works while it’s here.</span>
      </div>
    </section>
  )
}
