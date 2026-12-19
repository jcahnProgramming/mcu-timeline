// CHANGELOG.json is validated by scripts/check-changelog.js before every build.
import changelog from '../CHANGELOG.json'

type Section = 'New' | 'Improved' | 'Fixed' | 'Removed' | 'Data'

/** Each section's tag on the changelog page, in the order the page shows them. */
export const SECTION_TAGS: [section: Section, tag: string][] = [
  ['New', 'ADDED'],
  ['Improved', 'CHANGED'],
  ['Fixed', 'FIXED'],
  ['Removed', 'REMOVED'],
  ['Data', 'DATA'],
]

export type Release = {
  version: string
  date: string
  title: string
  sections: Partial<Record<Section, string[]>>
}

export const releases: Release[] = changelog.releases
export const currentVersion = changelog.releases[0]!.version
