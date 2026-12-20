import { Link } from 'react-router'
import { NothingHere } from '../components/States.tsx'
import { usePageTitle } from '../usePageTitle.ts'

export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <NothingHere as="h1" title="Page not found">
      <p>There is no page at this address.</p>
      <Link to="/" className="state-link">Back to timeline</Link>
    </NothingHere>
  )
}
