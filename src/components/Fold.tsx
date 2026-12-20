import { useId, useState, type ReactNode } from 'react'
import './fold.css'

/** Something secondary, under a heading that opens and closes it. What is inside isn't drawn until then. */
export function Fold({ name, summary, as: Heading = 'h2', startOpen = false, className = '', children }: {
  name: ReactNode
  /** What is inside, in a few words, while it is closed. */
  summary?: ReactNode
  as?: 'h2' | 'h3'
  startOpen?: boolean
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(startOpen)
  const id = useId()
  return (
    <section className={`fold panel ${className}`}>
      <Heading>
        <button type="button" className="fold-button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
          <span className="fold-name">{name}</span>
          {summary && <span className="fold-summary">{summary}</span>}
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </Heading>
      {open && <div id={id} className="fold-body">{children}</div>}
    </section>
  )
}
