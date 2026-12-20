// Development only (see App.tsx). The filters and ids here are examples, not data.
import { rem } from '../size.ts'
import { lazy, useState } from 'react'
import { Chunk } from '../components/Chunk.tsx'
import { Modal } from '../components/Modal.tsx'
import {
  BackToTimeline, ComingSoon, CustodyUnknown, LinkProblem, LoadFailed, Loading, NoAppearances, NoMatches, NoSuchEntry, NotEnteredYet, NothingFound, NothingHere, NothingToPlace, NotWrittenYet,
} from '../components/States.tsx'
import { useToast } from '../components/Toast.tsx'
import { FullKey } from '../entity/Key.tsx'
import { LoadError } from '../data/db.ts'
import { ShareError } from '../share/link.ts'
import '../compendium/compendium.css'
import '../entity/entity.css'

const FILTERS = [{ id: 'shorts', name: 'Shorts' }, { id: 'loki', name: 'Loki’s 2012 branch' }]

const StillComing = lazy(() => new Promise<never>(() => {}))
const NotComing = lazy(() => Promise.reject<never>(new Error('Failed to fetch dynamically imported module: example.js')))

export default function ComponentsPage() {
  const toast = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [filters, setFilters] = useState(FILTERS)
  return (
    <div className="page">
      <h1 className="disp page-title">Components</h1>
      <div className="state-actions">
        <button type="button" className="bt" onClick={() => toast('Details copied')}>Show a toast</button>
        <button type="button" className="bt" onClick={() => toast('Couldn’t copy', 'error')}>Show an error toast</button>
        <button type="button" className="bt bt-cta" onClick={() => setModalOpen(true)}>Open the modal</button>
        <button type="button" className="bt" disabled>Disabled</button>
      </div>
      {modalOpen && (
        <Modal title="Modal title" onClose={() => setModalOpen(false)}>
          <p>Focus stays inside. Esc closes it, and focus returns to the button that opened it.</p>
          <button type="button" className="bt bt-primary" onClick={() => setModalOpen(false)}>Confirm</button>
        </Modal>
      )}
      <div className="component-grid">
        <Loading progress={{ received: 92_000, total: 143_360 }} />
        <LoadFailed as="h2" retry={() => {}} error={new LoadError('The Compendium entry could not be downloaded (HTTP 404).', 'GET /data/e/character-example.0123456789.json')} />
        <LinkProblem as="h2" error={new ShareError('broken', 'its checksum doesn’t match its contents')} />
        <NoMatches
          filters={filters}
          onRemove={(id) => setFilters(filters.filter((filter) => filter.id !== id))}
          onClear={() => setFilters(FILTERS)}
        >
          Nothing is both <b>Shorts</b> and in <b>Loki’s 2012 branch</b>.
        </NoMatches>
        <NotEnteredYet>Nobody has added anything here.</NotEnteredYet>
        <NothingHere title="Quiet year"><p>No story in any universe is set this year.</p></NothingHere>
        <Loading progress={null} shape="entries" />
        <Chunk><StillComing /></Chunk>
        <Chunk><NotComing /></Chunk>
        <NotWrittenYet name="Example" />
        <NoAppearances name="Example" mentions={0} />
        <NoAppearances name="Example" mentions={2} />
        <CustodyUnknown name="Example" />
        <NothingToPlace name="Example" to="/dev/components" />
        <NothingFound query="exmaple" section="Groups" elsewhere="2 entries" onAllSections={() => {}} onClear={() => {}} />
        <NoSuchEntry id="character-exmaple" />
        <ComingSoon as="h2" title="Map view" actions={<BackToTimeline />}>Every filming location on one map.</ComingSoon>
      </div>
      <h2 className="disp section-title">Compendium timelines: the key</h2>
      <div className="panel" style={{ padding: rem(18) }}><FullKey /></div>
    </div>
  )
}
