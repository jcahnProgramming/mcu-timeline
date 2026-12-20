// The sections of a title's or an entry's page. Which one is open is in the query, so what was revealed stays revealed.
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import './page-tabs.css'

/** `count` is null where a number would say nothing. */
export type Tab = { id: string; name: string; count: number | null }

/** The open tab's id. Anything the address gets wrong is the first tab. */
export function useTab(tabs: Tab[]): string {
  const [params] = useSearchParams()
  return tabs.find(({ id }) => id === params.get('tab'))?.id ?? tabs[0]!.id
}

export function PageTabs({ of, tabs, tab: open, actions, children }: {
  of: string
  tabs: Tab[]
  tab: string
  /** Buttons at the end of the row. */
  actions?: ReactNode
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const section = useRef<HTMLDivElement>(null)
  const before = useRef(open)
  // A link inside one section can lead to another, and goes when its section does. Don't leave the keyboard nowhere.
  useEffect(() => {
    if (before.current === open) return
    before.current = open
    if (document.activeElement === document.body) section.current!.focus({ preventScroll: true })
  }, [open])
  return (
    <>
      <div className="page-tabs">
        <nav aria-label={`Sections of ${of}`}>
          {tabs.map(({ id, name, count }, i) => (
            <Link key={id} to={i === 0 ? pathname : `${pathname}?tab=${id}`} aria-current={open === id ? 'page' : undefined}>
              {name} {count !== null && <span className="mono">{count === 0 ? 'none' : count}</span>}
            </Link>
          ))}
        </nav>
        {actions}
      </div>
      <div ref={section} tabIndex={-1} className="page-tab">{children}</div>
    </>
  )
}
