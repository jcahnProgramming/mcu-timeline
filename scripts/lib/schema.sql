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

-- Real places where things were filmed. Coordinates live here and nowhere else.
CREATE TABLE places (
  id                         TEXT PRIMARY KEY,
  name                       TEXT NOT NULL,
  kind                       TEXT NOT NULL CHECK (kind IN ('studio', 'backlot', 'on-location')),
  city                       TEXT NOT NULL,
  region                     TEXT NOT NULL,
  country                    TEXT NOT NULL,
  latitude                   REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude                  REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  coordinates_source_id      TEXT NOT NULL REFERENCES sources (id),
  coordinates_source_locator TEXT,
  note                       TEXT
) STRICT, WITHOUT ROWID;

-- Families of titles and universes: the MCU, the Spider-Verse films, the comics. default_on: shown before anyone chooses.
CREATE TABLE canon_sets (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  default_on  INTEGER NOT NULL CHECK (default_on IN (0, 1)),
  position    INTEGER NOT NULL UNIQUE
) STRICT, WITHOUT ROWID;

CREATE TABLE universes (
  id                 TEXT PRIMARY KEY,
  name               TEXT NOT NULL,
  -- sliding-time: a history that slides along, as the comics' does. Its segments are placed by publication.
  kind               TEXT NOT NULL CHECK (kind IN ('universe', 'branch', 'outside-time', 'sliding-time')),
  parent_id          TEXT REFERENCES universes (id) DEFERRABLE INITIALLY DEFERRED,
  canon_set_id       TEXT NOT NULL REFERENCES canon_sets (id),
  default_on         INTEGER NOT NULL CHECK (default_on IN (0, 1)),
  lane_order         INTEGER NOT NULL, -- within its canon set
  lane_rank          INTEGER NOT NULL UNIQUE, -- across every set: the set's position, then lane_order. Worked out by the build.
  description        TEXT NOT NULL,
  -- All NULL = no number: neither Marvel nor anyone we read gives one.
  designation        TEXT,
  designation_status TEXT CHECK (designation_status IN ('official', 'handbook', 'creator', 'fan')),
  designation_note   TEXT,
  source_id          TEXT REFERENCES sources (id),
  source_locator     TEXT,
  source_via_id      TEXT REFERENCES sources (id),
  verification       TEXT CHECK (verification IN ('secondary', 'first-hand')),
  verified_by        TEXT,
  verified_on        TEXT,
  UNIQUE (canon_set_id, lane_order),
  CHECK ((designation IS NULL) = (designation_status IS NULL)),
  CHECK ((designation IS NULL) = (source_id IS NULL))
) STRICT, WITHOUT ROWID;

-- Other numbers a universe has been given, such as the MCU's old handbook number.
CREATE TABLE designation_aliases (
  universe_id    TEXT NOT NULL REFERENCES universes (id),
  position       INTEGER NOT NULL,
  designation    TEXT NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('official', 'handbook', 'creator', 'fan')),
  note           TEXT,
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (universe_id, position)
) STRICT, WITHOUT ROWID;

-- Two universes with the same number that are different histories, listed both ways.
CREATE TABLE distinct_universes (
  universe_id TEXT NOT NULL REFERENCES universes (id),
  other_id    TEXT NOT NULL REFERENCES universes (id),
  PRIMARY KEY (universe_id, other_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE titles (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  -- The kinds and their shapes are declared in src/data/kinds.ts.
  kind                  TEXT NOT NULL CHECK (kind IN (
    'film', 'animated-film', 'series', 'animated-series', 'web-series', 'special', 'short', 'one-shot', 'comic-issue', 'comic-series', 'novel', 'game')),
  scope                 TEXT NOT NULL CHECK (scope IN (
    'marvel-studios', 'marvel-tv', 'sony-ssu', 'fox', 'sony-animation', 'marvel-comics', 'marvel-animation', 'games')),
  canon_set_id          TEXT NOT NULL REFERENCES canon_sets (id),
  canon_status          TEXT NOT NULL CHECK (canon_status IN ('core', 'treated-as-mcu', 'contradicted', 'disputed', 'unstated')),
  canon_note            TEXT,
  canon_source_id       TEXT NOT NULL REFERENCES sources (id),
  canon_source_locator  TEXT,
  canon_source_via_id   TEXT REFERENCES sources (id),
  canon_verification    TEXT NOT NULL CHECK (canon_verification IN ('secondary', 'first-hand')),
  canon_verified_by     TEXT,
  canon_verified_on     TEXT,
  release_date          TEXT NOT NULL,
  -- Summary of its watchables' story order: unplaced if any is missing, else fan-placed if any is.
  placement             TEXT NOT NULL CHECK (placement IN ('official', 'fan-placed', 'unplaced')),
  note                  TEXT,
  -- A comic issue: its run, and its number as printed. A run: its volume and publisher.
  run_id                TEXT REFERENCES titles (id) DEFERRABLE INITIALLY DEFERRED,
  issue                 TEXT,
  cover_date            TEXT,
  volume                INTEGER,
  publisher             TEXT,
  CHECK ((kind = 'comic-issue') = (run_id IS NOT NULL)),
  CHECK ((kind = 'comic-issue') = (issue IS NOT NULL)),
  CHECK ((kind = 'comic-series') = (volume IS NOT NULL)),
  CHECK (canon_status NOT IN ('contradicted', 'disputed') OR canon_note IS NOT NULL)
) STRICT, WITHOUT ROWID;

-- Who made a title, as plain words. Never a picture.
CREATE TABLE title_credits (
  title_id TEXT NOT NULL REFERENCES titles (id),
  position INTEGER NOT NULL,
  role     TEXT NOT NULL,
  name     TEXT NOT NULL,
  PRIMARY KEY (title_id, position)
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
  runtime_seconds      INTEGER, -- instead of minutes, for something only seconds long
  pages                INTEGER, -- something read, when a source says
  note                 TEXT,
  -- Story order is written by hand, never derived from segment dates. All NULL = not placed yet.
  story_order          INTEGER UNIQUE,
  story_placement      TEXT CHECK (story_placement IN ('official', 'fan-placed')),
  story_source_id      TEXT REFERENCES sources (id),
  story_source_locator TEXT,
  story_source_via_id  TEXT REFERENCES sources (id),
  -- first-hand: checked in the source itself. secondary: not yet.
  story_verification   TEXT CHECK (story_verification IN ('secondary', 'first-hand')),
  story_verified_by    TEXT,
  story_verified_on    TEXT,
  story_note           TEXT,
  UNIQUE (season_id, episode_number),
  CHECK ((season_id IS NULL) = (episode_number IS NULL)),
  CHECK ((story_order IS NULL) = (story_placement IS NULL)),
  CHECK ((story_order IS NULL) = (story_source_id IS NULL)),
  CHECK ((story_order IS NULL) = (story_verification IS NULL)),
  CHECK (runtime_minutes IS NULL OR runtime_seconds IS NULL)
) STRICT, WITHOUT ROWID;

CREATE TABLE segments (
  id             TEXT PRIMARY KEY,
  watchable_id   TEXT NOT NULL REFERENCES watchables (id),
  position       INTEGER NOT NULL, -- order in the source file; for display, never a key
  name           TEXT NOT NULL, -- as read, without link markup
  name_linked    TEXT, -- the same with {text|id} links to the Compendium. NULL = it has none.
  universe_id    TEXT NOT NULL REFERENCES universes (id),
  -- sliding: in a sliding-time universe, placed by when its title was published, never by a year in the story.
  time_kind      TEXT NOT NULL CHECK (time_kind IN ('dated', 'outside-time', 'sliding', 'undated')),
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
  -- Set when the date is another segment's, the same moment seen again. The columns above are a copy of that one's.
  same_time_as   TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  -- disputed: sources with standing disagree. The note says who says what.
  placement      TEXT NOT NULL CHECK (placement IN ('official', 'fan-placed', 'disputed')),
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  note           TEXT,
  -- not-researched: nobody has looked. unknown: looked, found nothing reliable. known: see filming_locations.
  filming_status TEXT NOT NULL CHECK (filming_status IN ('not-researched', 'unknown', 'known')),
  filming_note   TEXT,
  CHECK ((filming_status = 'unknown') = (filming_note IS NOT NULL)),
  CHECK (placement = 'official' OR note IS NOT NULL),
  CHECK (same_time_as IS NULL OR (time_kind = 'dated' AND note IS NOT NULL)),
  CHECK ((time_kind = 'dated') = (start_year IS NOT NULL)),
  CHECK ((time_kind = 'dated') = (end_year IS NOT NULL)),
  CHECK ((time_kind = 'dated') = (date_precision IS NOT NULL)),
  CHECK (end_year >= start_year)
) STRICT, WITHOUT ROWID;
CREATE INDEX segments_by_year ON segments (start_year, end_year);
CREATE INDEX segments_by_watchable ON segments (watchable_id);

CREATE TABLE filming_locations (
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  place_id       TEXT NOT NULL REFERENCES places (id),
  position       INTEGER NOT NULL, -- order in the source file; for display, never a key
  depicts        TEXT, -- NULL = the place plays itself
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  note           TEXT,
  PRIMARY KEY (segment_id, place_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX filming_locations_by_place ON filming_locations (place_id);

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
  label        TEXT NOT NULL, -- the video's own title
  channel      TEXT NOT NULL,
  channel_id   TEXT,
  checked_on   TEXT NOT NULL, -- the day someone opened the link and read who posted it
  CHECK (kind = 'curated' OR channel_id IS NOT NULL),
  CHECK ((title_id IS NOT NULL) + (season_id IS NOT NULL) + (watchable_id IS NOT NULL) = 1)
) STRICT, WITHOUT ROWID;

-- Compendium entries and their variants. A variant has a parent.
CREATE TABLE entries (
  id                       TEXT PRIMARY KEY,
  parent_id                TEXT REFERENCES entries (id) DEFERRABLE INITIALLY DEFERRED,
  position                 INTEGER NOT NULL, -- of a variant among its siblings; for display, never a key
  type                     TEXT NOT NULL CHECK (type IN ('character', 'item', 'group', 'concept', 'place')),
  subtype                  TEXT,
  name                     TEXT NOT NULL,
  description              TEXT NOT NULL,
  -- In this table and the next two, NULL = safe for anyone. Otherwise it is hidden until this is watched.
  description_watchable_id TEXT REFERENCES watchables (id),
  -- What hides all of it is in entry_introductions.
  promoted                 INTEGER NOT NULL CHECK (promoted IN (0, 1)), -- a variant with a page of its own
  played_by                TEXT,
  universe_id              TEXT REFERENCES universes (id),
  monogram                 TEXT NOT NULL,
  pattern                  TEXT NOT NULL,
  lane                     TEXT NOT NULL, -- a --lane- colour in tokens.css
  source_id                TEXT NOT NULL REFERENCES sources (id),
  source_locator           TEXT,
  source_via_id            TEXT REFERENCES sources (id),
  verification             TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by              TEXT,
  verified_on              TEXT,
  -- All NULL = no picture, so the emblem is shown.
  image_file               TEXT,
  image_width              INTEGER,
  image_height             INTEGER,
  image_alt                TEXT,
  image_credit             TEXT,
  image_source_url         TEXT,
  image_licence            TEXT,
  CHECK (parent_id IS NOT NULL OR promoted = 0),
  CHECK ((image_file IS NULL) = (image_alt IS NULL)),
  CHECK ((image_file IS NULL) = (image_credit IS NULL)),
  CHECK ((image_file IS NULL) = (image_source_url IS NULL))
) STRICT, WITHOUT ROWID;

-- The films and episodes that each first show that an entry or variant exists. Until one of them is watched, all of it is
-- hidden. No rows = always shown. An entry has rows only when its very name gives something away.
CREATE TABLE entry_introductions (
  entry_id     TEXT NOT NULL REFERENCES entries (id),
  position     INTEGER NOT NULL,
  watchable_id TEXT NOT NULL REFERENCES watchables (id),
  PRIMARY KEY (entry_id, position),
  UNIQUE (entry_id, watchable_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE entry_aliases (
  entry_id     TEXT NOT NULL REFERENCES entries (id),
  position     INTEGER NOT NULL,
  name         TEXT NOT NULL,
  watchable_id TEXT REFERENCES watchables (id),
  PRIMARY KEY (entry_id, position)
) STRICT, WITHOUT ROWID;

-- A bio, one paragraph a row. No rows = not written yet.
CREATE TABLE bio_chunks (
  entry_id       TEXT NOT NULL REFERENCES entries (id),
  position       INTEGER NOT NULL,
  watchable_id   TEXT REFERENCES watchables (id),
  text           TEXT NOT NULL, -- may hold {text|id} links
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (entry_id, position)
) STRICT, WITHOUT ROWID;

CREATE TABLE entry_links (
  entry_id   TEXT NOT NULL REFERENCES entries (id),
  position   INTEGER NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('marvel', 'wikipedia', 'disney-plus', 'other')),
  label      TEXT NOT NULL,
  url        TEXT NOT NULL,
  checked_on TEXT NOT NULL, -- the day someone made sure the page exists
  PRIMARY KEY (entry_id, position)
) STRICT, WITHOUT ROWID;

CREATE TABLE related_entries (
  entry_id   TEXT NOT NULL REFERENCES entries (id),
  related_id TEXT NOT NULL REFERENCES entries (id),
  position   INTEGER NOT NULL,
  PRIMARY KEY (entry_id, related_id)
) STRICT, WITHOUT ROWID;

-- Where one variant turns into, or splits off from, another.
CREATE TABLE variant_origins (
  entry_id       TEXT PRIMARY KEY REFERENCES entries (id),
  from_id        TEXT NOT NULL REFERENCES entries (id),
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  kind           TEXT NOT NULL CHECK (kind IN ('branch', 'copy', 'becomes')),
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT
) STRICT, WITHOUT ROWID;

-- Who and what is in a segment, and the part it plays. For an entry with variants, the row names the variant.
-- unknown: it is there, and no source says what part it has.
-- setting: the segment is set in the universe this entry is about. Worked out by the build, never written by hand.
-- travelled_from: they are visiting from another year, having set off in that segment. They can be in the same segment as
-- themselves, once as the visitor.
CREATE TABLE appearances (
  segment_id TEXT NOT NULL REFERENCES segments (id),
  entry_id   TEXT NOT NULL REFERENCES entries (id),
  position   INTEGER NOT NULL,
  travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  type       TEXT NOT NULL CHECK (type IN ('lead', 'supporting', 'guest', 'cameo', 'voice', 'flashback', 'mentioned', 'unknown', 'setting')),
  -- through_id: seen only acting through this one's body, which is in the same segment as itself.
  through_id TEXT REFERENCES entries (id),
  -- All NULL for a setting: nobody wrote it down.
  source_id      TEXT REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (segment_id, position),
  UNIQUE (segment_id, entry_id, travelled_from),
  CHECK ((type = 'setting') = (source_id IS NULL)),
  CHECK ((type = 'setting') = (verification IS NULL))
) STRICT, WITHOUT ROWID;
CREATE INDEX appearances_by_entry ON appearances (entry_id);

-- What happens to a character, group or place. The first appearance is not here: the app works it out from the dates.
CREATE TABLE life_events (
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  position       INTEGER NOT NULL, -- the order things happen within the segment
  entry_id       TEXT NOT NULL REFERENCES entries (id),
  kind           TEXT NOT NULL CHECK (kind IN (
    'dies', 'returns', 'missing', 'blip', 'unblip', 'crosses', 'becomes', 'formed', 'disbanded', 'reformed', 'built', 'destroyed', 'restored')),
  to_universe_id TEXT REFERENCES universes (id),
  travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  -- Told of here, and happened there: a later title saying what became of someone earlier.
  at_segment_id  TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  text           TEXT NOT NULL,
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (segment_id, position),
  CHECK ((kind = 'crosses') = (to_universe_id IS NOT NULL))
) STRICT, WITHOUT ROWID;
CREATE INDEX life_events_by_entry ON life_events (entry_id);

-- Who has an item, one row each time that changes or is said again. What lies between two segments is not known, unless the
-- later one says so with how = 'kept'. The app never fills a gap in. An item visiting another year (item_travelled_from) is a
-- chain of its own, and so is each holder or giver who is visiting.
CREATE TABLE custody (
  item_id        TEXT NOT NULL REFERENCES entries (id),
  position       INTEGER NOT NULL, -- in the order it happened, across every title, chain by chain
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  item_travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  holder_kind    TEXT NOT NULL CHECK (holder_kind IN ('entry', 'nobody', 'unknown')),
  holder_id      TEXT REFERENCES entries (id), -- a character, a group, or an item it is set in
  holder_travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  how            TEXT NOT NULL CHECK (how IN (
    'held', 'kept', 'found', 'given', 'taken', 'traded', 'created', 'copied', 'split', 'destroyed', 'restored', 'lost', 'returned', 'unknown')),
  from_kind      TEXT CHECK (from_kind IN ('entry', 'nobody', 'unknown')), -- NULL = no source says
  from_id        TEXT REFERENCES entries (id),
  from_travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  text           TEXT,
  order_note     TEXT, -- set when nobody knows whether this came before or after the row next to it
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (item_id, position),
  CHECK ((holder_kind = 'entry') = (holder_id IS NOT NULL)),
  CHECK ((from_kind IS 'entry') = (from_id IS NOT NULL))
) STRICT, WITHOUT ROWID;

-- Where someone or something is, as a place in the Compendium. Where it was filmed is filming_locations.
CREATE TABLE story_locations (
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  position       INTEGER NOT NULL,
  entry_id       TEXT NOT NULL REFERENCES entries (id),
  travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  place_id       TEXT NOT NULL REFERENCES entries (id),
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (segment_id, position)
) STRICT, WITHOUT ROWID;

-- Who is in a group. member: here, and that is all a source says. still and left: ever since the row before.
CREATE TABLE memberships (
  segment_id     TEXT NOT NULL REFERENCES segments (id),
  position       INTEGER NOT NULL,
  entry_id       TEXT NOT NULL REFERENCES entries (id),
  travelled_from TEXT REFERENCES segments (id) DEFERRABLE INITIALLY DEFERRED,
  group_id       TEXT NOT NULL REFERENCES entries (id),
  how            TEXT NOT NULL CHECK (how IN ('joined', 'member', 'still', 'left')),
  source_id      TEXT NOT NULL REFERENCES sources (id),
  source_locator TEXT,
  source_via_id  TEXT REFERENCES sources (id),
  verification   TEXT NOT NULL CHECK (verification IN ('secondary', 'first-hand')),
  verified_by    TEXT,
  verified_on    TEXT,
  PRIMARY KEY (segment_id, position)
) STRICT, WITHOUT ROWID;
CREATE INDEX memberships_by_group ON memberships (group_id);

CREATE TABLE id_aliases (
  old_id TEXT PRIMARY KEY,
  new_id TEXT NOT NULL,
  reason TEXT NOT NULL
) STRICT, WITHOUT ROWID;
