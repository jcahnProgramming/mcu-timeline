import { releases, SECTION_NAMES } from '../changelog.ts'

export function ChangelogPage() {
  return (
    <>
      <h1>Changelog</h1>
      {releases.map((release) => (
        <article key={release.version}>
          <h2>
            {release.version}: {release.title}
          </h2>
          <p>
            <time dateTime={release.date}>{release.date}</time>
          </p>
          {SECTION_NAMES.map((name) => {
            const entries = release.sections[name]
            return (
              entries && (
                <section key={name}>
                  <h3>{name}</h3>
                  <ul>
                    {entries.map((entry) => (
                      <li key={entry}>{entry}</li>
                    ))}
                  </ul>
                </section>
              )
            )
          })}
        </article>
      ))}
    </>
  )
}
