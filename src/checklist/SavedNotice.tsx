import { useState } from 'react'
import { Link } from 'react-router'
import { savedFilters, savedPreferences, savedProgress, savedTimeline, useSaved } from './store.ts'
import './saved-notice.css'

/** Says on every page when something saved couldn't be read, or when this browser won't save anything. */
export function SavedNotice() {
  const filters = useSaved(savedFilters)
  const progress = useSaved(savedProgress)
  const preferences = useSaved(savedPreferences)
  const timeline = useSaved(savedTimeline)
  const [hidden, setHidden] = useState('')

  const unreadable = [
    progress.problem && `Your watched ticks couldn’t be read, because ${progress.problem}.`,
    filters.problem && `Your saved filters couldn’t be read, because ${filters.problem}.`,
    preferences.problem &&
      `Your spoiler shield setting couldn’t be read, because ${preferences.problem}. Check that the shield is how you want it.`,
    timeline.problem && `What the timeline shows couldn’t be read, because ${timeline.problem}. It is back to the calm view.`,
  ].filter((message) => message !== null)
  const unsaved = !filters.stored || !progress.stored || !preferences.stored || !timeline.stored
  const now = [...unreadable, unsaved].join()
  if ((unreadable.length === 0 && !unsaved) || hidden === now) return null

  return (
    <div className="saved-notice" role="alert">
      <div>
        {unreadable.map((message) => <p key={message}><b>{message}</b></p>)}
        {unreadable.length > 0 && (
          <p>
            Nothing was deleted: what was there is kept as it was, in <Link to="/settings">Settings</Link>.
          </p>
        )}
        {unsaved && (
          <p>
            This browser isn’t saving your list, ticks or settings, because its storage is full or turned off. They will be
            forgotten when you close this page.
          </p>
        )}
      </div>
      <button type="button" className="bt" onClick={() => setHidden(now)}>Hide</button>
    </div>
  )
}
