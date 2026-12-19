-- Read-only database generated from data/*.yaml. Bump SCHEMA_VERSION in src/data/manifest.ts
-- whenever a table or column changes.
PRAGMA foreign_keys = ON;

CREATE TABLE sources (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  authority TEXT NOT NULL CHECK (authority IN ('official', 'secondary')),
  url       TEXT,
  note      TEXT
) STRICT, WITHOUT ROWID;

CREATE TABLE universes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('universe', 'branch', 'outside-time')),
  parent_id   TEXT REFERENCES universes (id) DEFERRABLE INITIALLY DEFERRED,
  designation TEXT,
  lane_order  INTEGER NOT NULL UNIQUE,
  description TEXT NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE titles (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('film', 'series', 'special', 'short', 'one-shot')),
  scope        TEXT NOT NULL CHECK (scope IN ('marvel-studios', 'marvel-tv', 'sony-ssu', 'fox')),
  release_date TEXT NOT NULL,
  -- Summary of its watchables' story order: unplaced if any is missing, else fan-placed if any is.
  placement    TEXT NOT NULL CHECK (placement IN ('official', 'fan-placed', 'unplaced')),
  note         TEXT
) STRICT, WITHOUT ROWID;

CREATE TABLE title_streaming (
  title_id TEXT NOT NULL REFERENCES titles (id),
  service  TEXT NOT NULL,
  PRIMARY KEY (title_id, service)
) STRICT, WITHOUT ROWID;

CREATE TABLE seasons (
  id           TEXT PRIMARY KEY,
  title_id     TEXT NOT NULL REFERENCES titles (id),
  number       INTEGER NOT NULL,
  name         TEXT NOT NULL,
  release_date TEXT NOT NULL,
  UNIQUE (title_id, number)
) STRICT, WITHOUT ROWID;

-- One row per thing you can tick off: a film, special or short (id = title id), or an episode.
CREATE TABLE watchables (
  id                   TEXT PRIMARY KEY,
  title_id             TEXT NOT NULL REFERENCES titles (id),
  season_id            TEXT REFERENCES seasons (id),
  episode_number       INTEGER,
  name                 TEXT NOT NULL,
  release_date         TEXT NOT NULL,
  runtime_minutes      INTEGER,
  note                 TEXT,
  -- Story order is written by hand, never derived from segment dates. All NULL = not placed yet.
  story_order          INTEGER UNIQUE,
  story_placement      TEXT CHECK (story_placement IN ('official', 'fan-placed')),
  story_source_id      TEXT REFERENCES sources (id),
  story_source_locator TEXT,
  story_source_via_id  TEXT REFERENCES sources (id),
  story_note           TEXT,
  UNIQUE (season_id, episode_number),
  CHECK ((season_id IS NULL) = (episode_number IS NULL)),
  CHECK ((story_order IS NULL) = (story_placement IS NULL)),
  CHECK ((story_order IS NULL) = (story_source_id IS NULL))
) STRICT, WITHOUT ROWID;

CREATE TABLE segments (
  id             TEXT PRIMARY KEY,
  watchable_id   TEXT NOT NULL REFERENCES watchables (id),
  position       INTEGER NOT NULL, -- order in the source file; for display, never a key
  name           TEXT NOT NULL,
  universe_id    TEXT NOT NULL REFERENCES universes (id),
  time_kind      TEXT NOT NULL CHECK (time_kind IN ('dated', 'outside-time', 'undated')),
  -- Signed years: -5000 is 5000 BCE. There is no year 0. A single date has end = start.
  start_year     INTEGER CHECK (start_year <> 0),
  start_month    INTEGER CHECK (start_month BETWEEN 1 AND 12),
  start_day      INTEGER CHECK (start_day BETWEEN 1 AND 31),
  end_year       INTEGER CHECK (end_year <> 0),
  end_month      INTEGER CHECK (end_month BETWEEN 1 AND 12),
  end_day        INTEGER CHECK (end_day BETWEEN 1 AND 31),
  -- approximate: start..end is the window it happened in, not how long it lasted.
  date_precision TEXT CHECK (date_precision IN ('year', 'month', 'day', 'approximate')),
  as_stated      TEXT, -- the source's own wording, e.g. "Summer 1995"
  placement      TEXT NOT NULL CHECK (placement IN ('official', 'fan-placed')),
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  note           TEXT,
  CHECK (placement = 'official' OR note IS NOT NULL),
  CHECK ((time_kind = 'dated') = (start_year IS NOT NULL)),
  CHECK ((time_kind = 'dated') = (end_year IS NOT NULL)),
  CHECK ((time_kind = 'dated') = (date_precision IS NOT NULL)),
  CHECK (end_year >= start_year)
) STRICT, WITHOUT ROWID;
CREATE INDEX segments_by_year ON segments (start_year, end_year);
CREATE INDEX segments_by_watchable ON segments (watchable_id);

-- Other universes that a watchable, or one segment, touches beyond the segment's own.
CREATE TABLE crossovers (
  watchable_id TEXT REFERENCES watchables (id),
  segment_id   TEXT REFERENCES segments (id),
  universe_id  TEXT NOT NULL REFERENCES universes (id),
  note         TEXT NOT NULL,
  UNIQUE (watchable_id, universe_id),
  UNIQUE (segment_id, universe_id),
  CHECK ((watchable_id IS NULL) <> (segment_id IS NULL))
) STRICT;

CREATE TABLE recaps (
  id           TEXT PRIMARY KEY,
  title_id     TEXT REFERENCES titles (id),
  season_id    TEXT REFERENCES seasons (id),
  watchable_id TEXT REFERENCES watchables (id), -- an episode
  url          TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('official', 'curated')),
  label        TEXT NOT NULL,
  CHECK ((title_id IS NOT NULL) + (season_id IS NOT NULL) + (watchable_id IS NOT NULL) = 1)
) STRICT, WITHOUT ROWID;

CREATE TABLE id_aliases (
  old_id TEXT PRIMARY KEY,
  new_id TEXT NOT NULL,
  reason TEXT NOT NULL
) STRICT, WITHOUT ROWID;
