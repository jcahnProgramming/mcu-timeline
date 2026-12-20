import { useRef, useState } from 'react'
import { describeFilters } from '../checklist/filters.ts'
import { savedFilters, savedProgress, useSaved } from '../checklist/store.ts'
import { Modal } from '../components/Modal.tsx'
import { useToast } from '../components/Toast.tsx'
import type { Catalog } from '../data/queries.ts'
import { countLabel } from '../timeline/years.ts'
import { shareUrl } from './link.ts'
import './share.css'

/** Discord's limit for one message, the shortest of the common messengers'. */
const MESSAGE_LIMIT = 2000

export function ShareModal({ catalog, onClose }: { catalog: Catalog; onClose: () => void }) {
  const toast = useToast()
  const field = useRef<HTMLInputElement>(null)
  const { list } = useSaved(savedFilters).value
  const progress = useSaved(savedProgress).value
  const ticks = progress.watched.length
  const [withFilters, setWithFilters] = useState(list !== null)
  const [withProgress, setWithProgress] = useState(ticks > 0)
  const [copied, setCopied] = useState<string | null>(null)

  const shared = { filters: withFilters ? list : null, progress: withProgress && ticks > 0 ? progress : null }
  const url = shared.filters || shared.progress ? shareUrl(shared, location.origin) : null
  const copy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
      toast('Link copied')
    } catch {
      field.current!.focus()
      field.current!.select()
      toast('Couldn’t copy. The link is selected, so copy it yourself.', 'error')
    }
  }
  return (
    <Modal title="Share this list" onClose={onClose}>
      <div className="share-link">
        <label htmlFor="share-url" className="cap">Link</label>
        <div>
          <input
            ref={field} id="share-url" className="mono" readOnly value={url ?? ''} placeholder="Choose something to include"
            onFocus={(event) => event.target.select()}
          />
          <button type="button" className="bt bt-primary" aria-disabled={url === null} onClick={copy}>
            {url !== null && copied === url ? '✓ Copied' : 'Copy'}
          </button>
        </div>
        {url && (
          <p className="muted">
            <span className="mono">{url.length.toLocaleString('en')}</span> characters.
            {url.length > MESSAGE_LIMIT && (
              <b> That is too long for one Discord message, which stops at 2,000. Leave something out, or send it by email.</b>
            )}
          </p>
        )}
      </div>
      <fieldset className="share-choices">
        <legend className="cap">Include</legend>
        <label>
          <input type="checkbox" checked={withFilters} disabled={list === null} onChange={() => setWithFilters(!withFilters)} />
          <span><b>Filters and order</b> · {list ? describeFilters(list, catalog) : 'you haven’t built a list yet'}</span>
        </label>
        <label>
          <input type="checkbox" checked={withProgress && ticks > 0} disabled={ticks === 0} onChange={() => setWithProgress(!withProgress)} />
          <span><b>My progress</b> · {ticks === 0 ? 'nothing ticked yet' : countLabel(ticks, 'watched tick')}</span>
        </label>
      </fieldset>
      <p className="muted">Anyone with the link sees this. Nothing is stored on a server: it is all in the link itself.</p>
    </Modal>
  )
}
