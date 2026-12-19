# MCU Timeline — design handoff

Source of truth for the look and behaviour of MCU Timeline. The live canvas is here:
https://claude.ai/artifact/VSNP9uLRPdf7LwYzvcdGaX

It has four pages: Timeline, Checklist & share, Details & settings, System. Every artboard has a **Theme** tweak that switches it between the five themes.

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
Theme radio cards that each render in their own theme class (live previews), plus "match system". Default filters. Progress: copy share link, and reset with a type-RESET confirmation. Data: app version, data version, last updated, counts, and the share of official vs fan-placed segments.

### 9 · Changelog
Reached only from the footer version link. Entries look like comic issues (#4 · v0.4.0), each tagged ADDED, CHANGED, FIXED or DATA. Versions start at 0.1.0.

## States (all screens; board "States")
1. Loading the database (byte progress plus a skeleton that keeps the lane layout)
2. Database failed (with the reason and request, Try again, Copy details)
3. Nothing matches your filters (names the conflicting filters, shows removable chips)
4. No data entered yet (dashed, pencil, GitHub link)
5. Nothing exists here (solid, heavy halftone, points to the nearest year)
6. Coming soon stub (caption box, short description, links back)

## Navigation
Three options are on board "Navigation options". **Recommended: A, the masthead top bar** on desktop and tablet, switching to bottom tabs on phone. The footer always carries the disclaimer, data version and the `vX.Y.Z · changelog` link.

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
