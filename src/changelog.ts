// CHANGELOG.json is validated by scripts/check-changelog.js before every build.
import changelog from '../CHANGELOG.json'

export const SECTION_NAMES = ['New', 'Improved', 'Fixed', 'Removed'] as const

export type Release = {
  version: string
  date: string
  title: string
  sections: Partial<Record<(typeof SECTION_NAMES)[number], string[]>>
}

export const releases: Release[] = changelog.releases
export const currentVersion = changelog.releases[0]!.version
