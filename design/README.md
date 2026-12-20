# MCU Timeline — design handoff

Source of truth for the look and behaviour of MCU Timeline. The live canvas is here:
https://claude.ai/artifact/VSNP9uLRPdf7LwYzvcdGaX

It has six pages: **Calm pass** (opens first), Timeline, Checklist & share, Details & settings, Compendium, System. Where a Calm pass board and an older board disagree, **the Calm pass wins**. The older boards stay as the detailed spec for each part and for the Everything view. Every artboard has a **Theme** tweak that switches it between the five themes.

> Unofficial fan project. No Marvel or Disney logos, wordmarks, characters, posters, stills, costume likenesses or trade dress anywhere. Titles are plain text. The footer disclaimer appears on every page.

## What's in this folder

| Path | What it is |
|---|---|
| `tokens/themes.css` | **Use this directly.** Shared tokens on `:root`/`.mt`, plus one class per theme (`.t-newsprint`, `.t-midnight`, `.t-golden`, `.t-silver`, `.t-neon`). Also has the halftone, panel, caption, focus and reduced-motion utilities. |
| `tokens/tokens.json` | The same values as data (shared scale plus every theme's colours) for tests or a TS token file. |
| `screens/*.dc.html` | Reference markup for every artboard. These are Claude Design component files: they need the canvas runtime to render, so read them for structure, spacing and inline styles. Don't ship them. For pictures, open the canvas and use Share › Export › PNG/PDF. |
| `screens/canvas.json` | Artboard index: names, pages and frame sizes. |

## Principles

1. **Comic styling lives in the chrome.** Halftone, ink borders, panel gutters, caption boxes and the off-register shadow go on headers, panel frames, empty states and the primary call to action. Lists, tables and body text stay calm: plain paper, 1 px dividers, Atkinson Hyperlegible.
2. **Off-register is never on text.** It's `--sh-reg` (a second offset shadow in `--reg`) on frames only.
3. **Never colour alone.** Every lane has a code (616, LOKI, 10005, SONY, RAIMI, WEBB, WHAT, TV, 828, FOX, ∞, ?). Every status has a shape: official = solid fill, fan-placed = dashed outline, ✓ first-hand, ◐ secondary, ● filming known, ◇ unknown, ○ not researched yet.
4. **"Nothing entered yet" ≠ "nothing exists".** An open task is dashed, with a pencil and a link to contribute. A fact (an empty year, say) is solid, on a heavy-halftone panel, with no call to contribute.
5. **AA everywhere.** All text and status colours are ≥ 4.5:1 on `--paper`, `--panel` and `--sunk` in every theme, checked by script. The lane colours are ≥ 4.5:1 against `--on-lane` (lane codes inside bars) and against paper. Text on halftone always gets a solid backing.
6. **Square, inked, 44 px.** Radius is 0 by default. Controls use a 2 px ink border, panels 3 px. Every target is at least 44 × 44.

## Tokens (summary)

- **Type:** Bangers for display only (≥ 22 px; the face is all caps). Atkinson Hyperlegible for everything people read. JetBrains Mono, tabular, for years and counts. Scale: 64 / 44 / 32 / 22 / 18 / 16 / 14 / 13.
- **Space:** 4 px base: 4, 8, 12, 16, 24, 32, 48, 64.
- **Ink weight:** hair 1, line 2, panel 3, heavy 4.
- **Shadow:** panel `4 4 0 rule`, pop `6 6 0 rule`, reg = panel + `7 8 0 reg`.
- **Halftone:** `.ht-fade`, `.ht`, `.ht-heavy`. The dot colour and pitch come from the theme.
- **Motion:** 120 / 200 / 320 ms, with `ease` and `ease-pop`. Under `prefers-reduced-motion` everything is instant, the shimmer becomes static halftone, and the timeline zoom jumps instead of gliding.

### Theme colour roles

`--paper` page · `--panel` cards · `--sunk` wells and compressed axis · `--ink` / `--ink2` text · `--rule` borders · `--accent` links and primary buttons (text on it: `--accent-ink`) · `--spot` · `--reg` off-register and call to action (text on it: always `#151412`) · `--focus` focus ring · `--on-ink` text on ink fills · `--lane-*` plus `--on-lane` · `--st-official|fan|verified|secondary|watched|unwatched|filmKnown|filmUnknown|filmTodo|danger|ok`.

Newsprint is the default light theme and Midnight Ink the default dark one. "Match system" picks between those two.

## Lanes

| Code | Lane | Token |
|---|---|---|
| 616 | Sacred Timeline / Earth-616 | `--lane-616` |
| LOKI | Loki's branches | `--lane-loki` |
| 10005 | Fox X-Men · Earth-10005 | `--lane-x10005` |
| SONY | Sony's universe | `--lane-ssu` |
| RAIMI | Raimi Spider-Man films | `--lane-raimi` |
| WEBB | Webb Spider-Man films | `--lane-webb` |
| WHAT | What If… | `--lane-whatif` |
| TV | Marvel TV era | `--lane-tv` |
| 828 | Earth-828 | `--lane-e828` |
| FOX | Other Fox films | `--lane-foxother` |
| ∞ | Outside time (TVA, the Void) | `--lane-outside`: own "No year" column, hatched |
| ? | Date unknown | `--lane-unknown`: own "No year" column, dashed |

## Screen specs

### 1 · Timeline (home)
- **Axis (default: era breaks).** Piecewise linear, with dashed `//` break marks between eras. Reference mapping for a 1000 px plot:
  `x(y) = y<1 ? (y+5000)/5000*60 : y<1900 ? 60+(y-1)/1899*50 : y<2000 ? 110+(y-1900)/100*280 : y<2008 ? 390+(y-2000)/8*90 : 480+(y-2008)/19*520`.
  Log scale and focus lens are alternatives (board 1b) behind the segmented control.
- **Segment shapes.** Year range = solid lane-colour bar, 2 px ink border, label inside if it fits, otherwise to the right. Single year = rotated-square diamond plus label. Approximate = dashed outline pill with a 16 % lane tint and an `≈` prefix. Beyond 2026 = outlined chip with an arrow at the right edge.
- **Crossovers.** A 3 px dotted ink line between lanes, with ink dots at the origin.
- **Hover column.** A `--focus` tint with 2 px edges, a year tag in the axis, and a "2024 · 14 segments ▸" button that opens the panel.
- **Lane label column.** 228 px: code chip, name and segment count. The axis scrolls horizontally inside the panel. The lane column stays fixed.
- **Tablet (834).** Code-only lane labels, era tabs, swipe and pinch, 40 px per year, and the year panel as a docked bottom sheet.
- **Phone (390).** A vertical **year spine** by default: one row per year with lane squares and a count, tap to open the bottom sheet. Lanes mode with a lens scrubber is the alternative view.

### 2 · Year panel
Opens 150 ms after hovering a year column. Click or Enter pins it. Esc closes it. ← → step a year while it's pinned. Rows are grouped by universe in lane order, with sticky group headers and a "Jump" chip row. Each row has a watched checkbox, segment name, parent title or episode, date with its precision, an official/fan-placed badge and an expand toggle. Expanded rows show the source with its verification, filming locations (`Black Park, UK → Camp Lehigh, New Jersey`) with filming state, and recap links with official/curated badges. The 25-item version caps its height and scrolls inside.

### 3 · Checklist builder
Tri-state chips for Type, Scope and Universes (include → exclude → any). Excluded chips are dashed and struck through. Shows expand to per-season checkboxes. The sticky totals card shows titles, episodes and watch time live, plus a Story / Release toggle and the "Build my checklist" call to action. On phone the filter groups become accordions and the totals card sticks to the bottom.

### 4 · Checklist + spoiler shield
The header shows "x of y watched", a progress bar and time remaining. Series collapse to series → season → episode, and partly watched series use the mixed checkbox state. Rows carry plain-text where-to-stream tags and recap links. **Shield on:** for unwatched items, the synopsis and recap are replaced by a heavy-halftone dashed button ("hidden · tap to reveal"). Watched items always show.

### 5 · Share
The modal has the link field, a "Copied" state with a toast, and include toggles for filters and progress. Everything is encoded in the URL hash, with no server. The friend view is a read-only banner with the sharer's filters and progress, "Make this my list" and "Just look around". If the friend already has local progress, they choose: keep mine, merge, or replace.

### 6 · Title detail
Header (lane, type and scope badges, a watched toggle, stream tags), a mini timeline of its segments, a table of segments (date and precision, placement, filming, source and verification), recaps with official and curated badges, and a click-to-load YouTube area (nothing loads from YouTube until play). Sources are listed with their verification.

### 7 · Place detail
Real location, coordinates, a "Map view · coming later" area, a table of what the place stood in for across titles, and the filming-state key.

### 8 · Settings
Theme radio cards that each render in their own theme class (live previews), plus "match system". Default filters (the spoiler shield **starts off**). Progress: copy share link, and reset with a type-RESET confirmation. Data: app version, data version, last updated, counts, and the share of official vs fan-placed segments.

### 9 · Changelog
Reached only from the footer version link. Entries look like comic issues (#4 · v0.4.0), each tagged ADDED, CHANGED, FIXED or DATA. Versions start at 0.1.0.


## Calm pass: one focus at a time (page "Calm pass", boards K1–K12)

Why: a first-time desktop user said the app was "hard to navigate, too much on the screen". The fix reorganises without removing anything: every feature still exists, one click or one key away.

### K1–K2 · Calm default timeline
- Opens on **one lane** (the Sacred Timeline) and **one era** (era tabs: Ancient · 1–1899 · 1900s · 2000s · 2008 → now, defaulting to 2008 → now).
- **Year columns:** each year is a quiet column with a stack of small lane-colour bars (one per segment, max 8, then "+n") and a count.
- **One open year.** The focused year widens (CSS grid: focused column `6fr`, others `1fr`; `5fr` at 1920) and shows a labelled list: segment, kind, one line, badge, and an "Open YEAR →" button that opens the existing year panel. Up to 8 rows, then "+n more in this year".
- **Long stories** (ranges that span years) are one thin band above the columns, labelled once.
- **Labels:** only the open year has labels. At 1920 the extra width goes to the open year, not to more labels.
- **Start here:** first load focuses 2008 with the line "Start at 2008. Move with ← →, or pick any year."
- **Keyboard:** each year column is a button ("2012, 13 segments"). ← → move the open year, Home/End jump to era ends, Enter opens the year panel, Tab enters the open year's list. Changing the open year announces "2012, 13 segments" in a polite live region.
- **Motion:** the column widen is 200 ms with `ease`. Under reduced motion it's instant.

### K3 · More universes on request
- "+ Show other universes (11)" opens a checklist popover. Lanes are added one at a time (or "Show all 12") and shown as removable chips. The Sacred Timeline chip can't be removed.
- Each added lane gets its own quiet row of stacks. The open year groups its list by lane.
- With all 12 lanes, rows shrink to stacks and counts, and still only one year is open.
- The chosen set persists on the device and goes into share links (`l=616,loki,ssu`).
- The old "every label at once" view is **View options → Density → Everything** (board 1, now titled "Everything view").

### K4 · Focus dimming (calm and Everything views)
- When a segment is hovered or focused, it and everything set in the same year stay full strength. Everything else steps back:
  - bars and marks drop to 35 % opacity;
  - outside labels switch to `--ink2` at normal weight (still AA);
  - labels inside dimmed bars are hidden visually, but stay in the accessible name.
- **Rule:** no visible text ever drops below 4.5:1. Dimming is never done by lowering text opacity.
- **Timing:** after 80 ms of hover, a 120 ms fade (`--dur-fast`). Leaving restores at once. Reduced motion: switches instantly.
- **Keyboard:** ← → move along a lane, ↑ ↓ move between lanes, Enter opens the year, with the 3 px focus ring.

### K5 · View options
- One button, "View options", opens a non-modal panel (`role=dialog`, anchored, Esc / ✕ / outside click closes it, and focus returns to the button). Shortcut: **V**. On phones it opens as a bottom sheet.
- Inside the panel:
  - **Universes** (same as K3)
  - **Density:** Calm or Everything
  - **Axis scale:** Era breaks, Log scale or Focus lens
  - **Zoom:** −, Fit era, + (also Ctrl + scroll)
  - **Key**, a fold-out
  - **What these words mean**, a fold-out of glossary terms as linked terms
  - **Reset to calm view**
- When settings differ from the calm defaults, the closed button shows a badge: "2 changed".
- Motion: the panel drops 8 px and fades in over 200 ms. Reduced motion: it appears in place.

### K6 · Masthead
- **Primary:** Timeline · **Watch list ▾** · Compendium.
  - Watch list is a menu button (`aria-haspopup=menu`) holding *My checklist* and *Build a list*. It shows as current on both pages.
- **Utilities, on the right:** search, the spoiler shield toggle (`aria-pressed`, eye icon, "Shield off/on"; starts off), progress (38/112 + bar), Settings.
- Widths are handled by **container queries on the header** (`.mh`), not viewport media queries:

| Header width | Changes |
|---|---|
| ≥ 1440 | everything labelled |
| < 1440 | Settings is an icon only |
| < 1280 | search becomes an icon button; the shield loses its label |
| < 1024 | progress bar and "fan-made" tag hidden; tighter padding |

- The board shows the header at 1920, 1440, 1280, 1024 and 834, plus the menu open and the shield on. Nothing wraps.
- Every icon-only control keeps an `aria-label` and a tooltip.
- CSS: `MH_CSS` in `screens/*.dc.html` (the `.mh` rules). Note that the width rules use `!important` because the reference markup carries inline `display` styles; in the app, put display only in the stylesheet and drop the `!important`.
- Phones keep five bottom tabs, unchanged.

### K7–K8 · First visit
- An **inline** card at the top of the timeline. It is not a modal and doesn't trap focus.
- Heading: "Where do you want to start?" Three choices: *Browse the story* (focuses 2008), *Build a watch list* (builder), *Look someone up* (Compendium). Plus "Skip, just look around" and ✕.
- It shows once (`localStorage: mcu.firstVisit=done`). Any choice, skip or ✕ sets it.
- On skip, a status toast reads "Start card hidden. Show it again in Settings" (4 s, `role=status`). Settings › Data has "Show the start card again".
- No animation in or out.

### K9–K12 · Other screens, before → after
Each "Before" board sits next to its "After" board on the Calm pass page.

| Screen | One primary action | Tucked away |
|---|---|---|
| **Builder** | "Build my checklist →" in a sticky bottom bar with live totals. | Step 1 is 4 preset cards; step 2 is story / release order. Type, scope, universes, shows and seasons go in one "Fine-tune (optional)" fold-out with a summary of changes. |
| **Checklist** | "Up next" card with **Mark watched**. | Next 5 rows below, compact; the rest and "Watched so far" are fold-outs. Hide watched, the shield, Edit list and Share move into "List options ▾". Synopses and recaps open per row. |
| **Title** | **Mark watched**. | Tabs: Overview (where it sits, before/next, "In this story" linked terms, recap link) · Segments · Recaps · Filming places · Sources. |
| **Character** | Reading the story. | One reading column (max 760 px). Hidden parts collapse to one "4 more parts, hidden until you watch them" fold-out plus "Next part unlocks with …". Quick facts and See them become fold-outs. |

### Calm pass build order (one Claude Code session each)
1. Masthead (Watch list menu, utilities, container widths)
2. Calm timeline: one lane, era tabs, year stacks, one open year, keyboard
3. Show other universes picker and persistence
4. Focus dimming
5. View options panel (move the axis switcher, zoom, density, key and glossary into it)
6. First-visit card and the Settings replay
7. Builder, checklist, title and character layouts

## The Compendium (page "Compendium" on the canvas)

An in-app encyclopedia of **characters, items & artifacts, groups, and concepts & places**. Every entry links to the segments it appears in.

### Emblems (C1)
Every entry gets an original emblem generated from data, never a likeness. It has five parts:

| Part | Rule |
|---|---|
| Frame shape | Set by type. Character = circle, item = hexagon, group = notched square, concept/place = diamond. Polygons are `clip-path`; the ink outline is an ink layer under a 3 px inset, plus `drop-shadow(3px 3px 0 var(--rule))`. |
| Fill | The universe lane colour (`--lane-*`), never a character's own colours. |
| Pattern | The signature, in `--on-lane` at 45 %: `dots`, `stripes`, `rings`, `grid`, `hatch`, `checks` or `burst`. |
| Monogram | 1–3 letters in Bangers on a solid lane-colour disc (56 % of the emblem) with a 2 px ink ring. Text never sits on pattern. |
| Code chip | Universe or variant code (616, 2012, VAR, VOID, TVA, ∞) in mono on ink, overlapping the bottom edge. Drop it below 40 px. |

Variants of one character keep the shape and change at least two of lane, pattern, monogram and code, so they can be told apart in greyscale. Sizes: 160–200 header · 112 variant card · 72 card · 56 preview · 32 list.

**Never:** faces, silhouettes, horns, masks, helmets, costumes, film props or symbols (hammers, shields, stars, gems), logos.

Data fields per entry or variant: `emblem: { mono, pattern, code? }`. Shape comes from type, fill from the primary lane.

### Type icons (C2)
Nine 24 × 24 stroke icons (2 px, round caps, `currentColor`): character, item, book, tool (a wrench), group, organisation, place, time (a rewind clock), universe (three circles). The SVG paths are in `screens/Icons.dc.html`.

### Image slot (C3)
- Optional, one per entry and one per variant.
- **Default (no image):** the emblem fills the media box. That is the finished look, not a placeholder.
- **With an image:** header box is 4:5 at the same width as the emblem box; card image is 16:9 across the top. The emblem moves to 44–56 px next to the name.
- **Credit line is mandatory:** creator, source link and licence. If any of the three is missing, the image is not shown and the emblem returns.
- Alt text comes from data. Files live in the repo, never hotlinked. No posters, stills, promo shots or actor photos.

### Screens
- **C4 · Home** (`/compendium`): search, type tabs with counts, an A–Z strip (letters with no entries are dashed and disabled), and letter sections in a 3-column flow. Each card shows the emblem, name, type icon and label, a one-line plain description and universe chips.
- **C5 · Character · Overview:** the header (media box, type, name, one-line plain description, chips, "also called / played by"), then tabs **Overview · Variants · Appearances**.
  - The bio is a list of **chunks**. Each chunk has its title, its in-universe year, and its text.
  - A chunk opens by itself when its title is ticked as watched, or when the shield is off. Otherwise it shows the standard hidden treatment ("Story hidden · tap to reveal" / "Unlocks with …").
  - A progress strip reads "2 of 6 parts unlocked".
  - Sidebar: Quick facts, Related (as linked terms), See them.
- **C6 · Variants:** one card per variant.
  - Each card has the emblem, lane chip, name, lane name, a spoiler-aware bio, "Played by" in plain text, an appearance count, and a button that filters Appearances to that variant.
  - **Promoted** variants (Sylvie) get the off-register frame, an "Own page" caption and an "Open Sylvie's page" call to action.
- **C7 · Appearances:** variant filter chips with mini emblems, a mini timeline (lanes plus a No-year column), and a table of year, segment, title, variant emblem, lane and placement. Shielded rows keep their year and title.
- **C8 · Promoted variant page:** the same frame with an "← Variant of Loki" link, a "Variant of" card linking back, and tabs Overview · Appearances. The board shows the image-present state.
- **C9 · Item:** the same frame. Items can have **versions** (Tesseract · 616 vs · 2012 branch) as small cards above the History chunks.
- **C10 · Concept / place = glossary:** a definition block comes first: one sentence, then "in plain words". After that, an on-screen example (shielded) and Related terms.
- **Groups** use the same frame, with tabs Overview · Members · Appearances (phone board C16).

### See them
Every entry page has a plain-text link list labelled with where each link goes (e.g. "Official character page · Marvel.com ↗", "Wikipedia article · wikipedia.org ↗", "Where to watch · Disney+ ↗"), plus the note "Links open other sites. Nothing from them is shown here." No embeds, previews, favicons or images from those sites.

### Linked terms (C11)
- A Compendium name in any label or sentence becomes `<a class="term">`: a 2 px dotted underline in `--accent` (on lane bars, in `--on-lane`), with a light accent tint on hover.
- This applies in timeline labels, year-panel rows, checklist rows and title-page tables.
- Only the first mention per row is linked, and never inside another control.
- **Pointer:** the preview card (emblem 56, name, type, one-line definition, "Open in Compendium →") appears after 300 ms and closes 200 ms after the pointer leaves.
- **Keyboard:** focus shows the preview (a non-modal dialog via `aria-describedby`). Enter opens the entry. Esc closes the preview. Tab moves to the next link, not into the card.
- **Touch:** the first tap opens a bottom sheet with "Open in Compendium" and Close. A second tap on the term navigates.
- **Spoiler shield:** names always show. A definition flagged as a spoiler waits for its title ("Hidden until Loki · S1 E2").
- **Reduced motion:** the card and sheet appear in place.

### Compendium states (C13)
| State | Look |
|---|---|
| Loading | Skeleton cards with circular emblem placeholders (static halftone under reduced motion). |
| Entry not found | Danger border, "Did you mean …" card, search link. |
| Bio not written yet | **Open task:** dashed, pencil, "Help write it" link. The header and appearances still work. |
| Variant with no appearances | Two cases. Dashed = "not entered yet" (open task); solid on heavy halftone = "Mentioned only, never on screen" (a fact). |
| Spoiler-shielded overview | Every chunk hidden, with a "Reveal all on this page…" button that asks first. The header line and quick facts are spoiler-free by rule. |
| Nothing matches | Names the type and query; "Search all types" and "Clear search" buttons; nearest match as a linked term. |
| Type with no entries yet | Dashed open task with an "Add one" link. |
| Database failed | Danger border, reason, Try again, Copy details. |

### Phone, 360 px (C14–C16)
Every Compendium screen is drawn at 360 × 760 with five bottom tabs:
- **Home** (search, type chips, A–Z rail on the right edge)
- **Character:** overview, variants, appearances
- **Promoted variant** (image present)
- **Item**
- **Concept / glossary**
- **Group**
- **Term preview sheet**
- **Bio not written yet**

### Data model (suggested, for the SQLite build)
- `entries(id, slug, type, subtype, name, plain_line, aliases, primary_lane, emblem_mono, emblem_pattern, emblem_code, image_path?, image_credit_creator?, image_credit_source?, image_credit_licence?, image_alt?, see_links_json)`
- `variants(id, entry_id, slug, name, lane, played_by, promoted_entry_id?, emblem_*, image_*, bio_chunk_ids)`
- `bio_chunks(id, entry_id | variant_id, title_id, in_universe_year, text, is_spoiler)`
- `appearances(segment_id, entry_id, variant_id?)`
- `terms(entry_id, match_text)`: the strings that get linked inline.

### Compendium build order
1. Emblem and icon components (pure functions of the data above)
2. Data tables and their build step
3. Home and search
4. Entry frame and tabs
5. Variants and promoted pages
6. Linked terms and previews across the app
7. States and phone layouts

## Entity timelines (page "Entity timelines", boards T0–T9)
Every Compendium entry with a place in time gets a **Timeline** tab. It follows the Calm pass rules: one focus at a time, and the other rows shown on request. The masthead, tokens, themes, era-break axis, crossover line and No-year column are the same as on the main timeline. No artwork is used, only emblems and type icons.

| Board | What it shows |
|---|---|
| T0 · `EntKey` | Shared key: the 7 appearance shapes, mark states, life-event tags, custody spans, handover tags, lines and columns, keyboard map, reduced motion, in-universe vs release order |
| T1 · `EntChar` | Character, calm default at 1440. Main variant only, "Show other variants (5)", labels staggered with leaders, and the side panel for a selected mark |
| T2 · `EntCharAll` | All 6 variant rows at 1920. The type menu is open with "Mentioned" unchecked, the crossover line joins the 616 and 2012-branch rows, and focus on 2012 dims other years |
| T3 · `EntItem` | Item custody, calm default (Tesseract). One custody band with the handover panel open on the 1942 taking |
| T4 · `EntItemAll` | Custody plus the "where it was" row plus the 2012 branch version, which is linked by the crossover line and ends with the TVA in the No-year column |
| T5 · `EntGroup` | Group (Avengers). An "active" row reuses the custody grammar (created, split, restored), and member rows have solid on-team spans, dashed away spans, and life events |
| T6 · `EntPlace` | Story place (Asgard). The place row runs from standing to destroyed; rows below show who or what was there |
| T7 · `EntStates` | Busy vs sparse, shield on (character and item), and three empty states |
| T8 · `EntTablet` | 834 px. Emblem-only row labels, with names kept in the accessible name; the panel becomes a bottom sheet |
| T9 · `EntPhones` | 390 px. Vertical character spine (years down, one column per variant), vertical custody band, and a selected-mark bottom sheet |

**Appearance types never rely on colour alone.** Each one has its own shape:

| Type | Shape |
|---|---|
| Lead | Filled square (20 px) |
| Supporting | Circle |
| Guest | Diamond |
| Cameo | Triangle |
| Voice only | Ring with a dot |
| Flashback | Circle with an echo ring |
| Mentioned / photo | Dotted square |

Lane colour shows the universe. With the shield on, a mark becomes a dashed hatched outline at the same position.

**Life events** are tags drawn above the marks:

- 1st
- Dies (the only ink-filled tag)
- Back
- Blip
- Unblip
- Crosses
- Becomes

A tag is drawn only when the data has the event.

**Custody** is drawn as one band split into spans. Each span is one of:

| Span | How it's drawn |
|---|---|
| Holder | Lane fill with the holder's emblem |
| Unknown | Hatched, labelled "Not shown". This is a researched fact |
| Lost | Dashed, on sunk paper |
| Shield | "Hidden" |

**Handover tags** sit above the band, alternating between two heights so neighbouring tags don't overlap:

- Found
- Given
- Taken
- Traded
- Created
- Copied
- Split
- Destroyed
- Restored
- Lost
- Not shown (dashed)

A gap is never filled with a guess.

**Axis.** Characters use the main era-break axis. Items, groups and places default to **"Fit to its story"**: a piecewise axis that gives width to the years in which something happens (for the Tesseract: the 1940s, the 1990s and the 2010s) and squeezes the quiet years. The "Whole axis" tab gives the standard axis.

**Focus dimming** follows the Calm pass rules:

- Shapes drop to 35 % opacity.
- Dimmed labels switch to `--ink2`.
- Dimmed spans use a 22 % lane tint with `--ink` text.

Dimmed text always stays AA.

**Keyboard.** The plot is one Tab stop. The keys are:

| Key | Action |
|---|---|
| ← → | Move along a row |
| ↑ ↓ | Move between rows, staying in the same year |
| Home / End | First / last mark in the row |
| Enter | Open the panel (a non-modal dialog); focus moves into it |
| Esc | Close the panel and return focus to the mark |

**Reduced motion:** the panel and sheet appear in place, and dimming switches instantly.

**Release order** keeps the same rows and spaces the marks by premiere order. In that mode the axis shows titles, the era tabs hide, and the No-year column empties into the run.

**Empty states:**

| State | Look | Meaning |
|---|---|---|
| No appearances entered yet | Dashed, with a GitHub link | An open task |
| Custody unknown | Hatched | A finished answer |
| Nothing to place | Solid halftone | The Timeline tab is hidden; this state is shown only on a direct link |

**Data model** (additions to the existing database):
```
appearance(entity_id, variant_id, title_id, segment_id?, type: lead|support|guest|cameo|voice|flash|mention,
           year, year_end?, precision: exact|year|approx|unknown, outside_time bool, summary, spoiler bool)
life_event(entity_id, variant_id, kind: first|dies|returns|blip|unblip|cross|becomes, appearance_id, to_variant_id?)
custody_span(item_id, item_variant_id, holder_entity_id?, kind: holder|unknown|lost,
             start, end, precision, place_id?, title_id?)
handover(item_id, item_variant_id, kind: found|given|taken|traded|created|copied|split|destroyed|restored|lost|unknown,
         year, precision, from_span_id?, to_span_id?, title_id, summary)
variant_link(from_variant_id, to_variant_id, year, kind: branch|becomes|copy)   -- drives the crossover line
membership(group_id, entity_id, start, end, kind: member|away)                   -- groups reuse custody spans
presence(place_id, entity_id, start, end, kind: there|away)                      -- places reuse custody spans
```
Rules:
- **Groups and places render through the same custody-band component** as items.
- **A row with no rows of data shows the "no appearances entered yet" state;** it never shows an empty grid.
- **Spoilers:** any mark, event or span whose title is unwatched while the shield is on renders in its shield state. Shapes and lengths stay the same.

## States (all screens; board "States")
1. Loading the database (byte progress plus a skeleton that keeps the lane layout)
2. Database failed (with the reason and request, Try again, Copy details)
3. Nothing matches your filters (names the conflicting filters, shows removable chips)
4. No data entered yet (dashed, pencil, GitHub link)
5. Nothing exists here (solid, heavy halftone, points to the nearest year)
6. Coming soon stub (caption box, short description, links back)

## Navigation
Three options are on board "Navigation options" (drawn before the Compendium existed). **Recommended: A, the masthead top bar** on desktop and tablet, switching to bottom tabs on phone. Board **C12 · Nav with Compendium** was the interim version; **K6 · Masthead** on the Calm pass page is now current: five destinations (Timeline, Checklist, Build a list, Compendium, Settings), with five bottom tabs on phone at 72 px each and 10 px labels. Every screen now uses it. The footer always carries the disclaimer, data version and the `vX.Y.Z · changelog` link.

## Accessibility
- Real `button`, `a`, `input` and `label` everywhere. Tri-state chips use `aria-pressed` and announce "included / excluded / any".
- Focus: 3 px `--focus` outline with 2 px offset. Never remove it.
- The year panel is `role=dialog` when pinned (focus moves in, Esc returns focus to the year). The hover preview never traps focus.
- Timeline keyboard: Tab into the plot, ← → move by year, Enter pins, `+`/`-` zoom.
- Toasts use `role=status`, errors `role=alert`.

## Build order for Claude Code (one chunk per session)
1. **Tokens + themes.** Copy `tokens/themes.css` in. Load the fonts. Add a theme provider that sets the `t-*` class on `<html>` and persists the choice. *Done when:* the Settings theme cards switch the whole app, and "match system" works.
2. **Chrome.** Masthead nav, phone bottom tabs, footer, and the reusable state components (all six), toast and modal. *Done when:* every route renders inside the chrome, with a coming-soon stub where unbuilt.
3. **Timeline.** Era-break axis, lanes, the three segment shapes, crossovers, the No-year column, hover column, and the year panel at 1 and at 25 items. Then tablet, then the phone year spine plus bottom sheet.
4. **Builder + checklist.** Tri-state filters, live totals, story/release order, collapsible series, spoiler shield.
5. **Share.** Hash encoding, copy modal, friend view, merge choice.
6. **Title, then place.** Detail pages, with the map as a coming-soon area.
7. **Settings.** Default filters, progress tools, data block.
8. **Changelog.** Rendered from `CHANGELOG.md` and reached from the footer only.
9. **Entity timelines.** Build in this order: (a) the shared key pieces, which are the shape, event tag, handover tag and span components plus their states (T0); (b) the character timeline at the calm default, with the side panel (T1); (c) variant rows, the crossover line, the type filter and the release-order toggle (T2); (d) the custody band and "Fit to its story" axis (T3/T4); (e) groups and places on the custody band (T5/T6); (f) states and the shield (T7); (g) the tablet sheet and the phone vertical spine and custody (T8/T9). *Done when:* the Loki and Tesseract samples match the boards in all five themes, and the whole thing works by keyboard alone.
