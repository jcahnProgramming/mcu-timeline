import { releases, SECTION_TAGS, type Release } from '../changelog.ts'
import { usePageTitle } from '../usePageTitle.ts'
import './changelog.css'

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** One release, drawn as a comic issue. Issues count up from the first release. */
function Issue({ release, number, latest }: { release: Release; number: number; latest: boolean }) {
  return (
    <li>
      <article className={`issue ${latest ? 'panel-reg' : 'panel'}`}>
        <div className="issue-number ht">
          <span className="disp backed">#{number}</span>
          <span className="mono backed">v{release.version}</span>
          <time className="backed muted" dateTime={release.date}>{formatDate(release.date)}</time>
        </div>
        <div className="issue-body">
          <div className="issue-title">
            <h2>{release.title}</h2>
            {latest && <span className="caption">Latest</span>}
          </div>
          <ul>
            {SECTION_TAGS.flatMap(([section, tag]) =>
              (release.sections[section] ?? []).map((entry) => (
                <li key={entry} className="change">
                  <span className={`tag tag-${tag.toLowerCase()}`}>{tag}</span>
                  <span>{entry}</span>
                </li>
              )),
            )}
          </ul>
        </div>
      </article>
    </li>
  )
}

export function ChangelogPage() {
  usePageTitle('Changelog')
  return (
    <div className="page changelog">
      <div>
        <span className="caption">Every issue so far</span>
        <h1 className="disp page-title">Changelog</h1>
        <p className="muted">App releases and data drops. Newest first.</p>
      </div>
      <ol className="issues">
        {releases.map((release, i) => (
          <Issue key={release.version} release={release} number={releases.length - i} latest={i === 0} />
        ))}
      </ol>
    </div>
  )
}
