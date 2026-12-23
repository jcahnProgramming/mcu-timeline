# Content guide

How to write everything a visitor reads: segment names, notes, Compendium entries, universe descriptions and the app's own text. It is
mandatory. `CLAUDE.md` says what data may claim; this says how to word it.

**Write for someone who has never seen a Marvel film.** If they would have to look something up, rewrite it.

## Segment names

Say **who does what**, in plain words.

- Sentence case, present tense, no full stop. "Deviants attack the city of Babylon".
- **Aim for 40 to 50 characters. The build refuses more than 60.** Names share a crowded
  timeline and a narrow year panel. Phones cut long ones short, so put what matters first.
- A lore term may be named **if it is linked to its Compendium entry**: `steals {the Tesseract|item-tesseract/616}`. Do it when
  the name carries meaning, above all when the same thing turns up elsewhere. "A powerful relic" hides that two thefts are of one cube.
- Where the name would mean nothing and leads nowhere, still say what it is: "a salvage boss", "a Nazi officer".
- The 60 characters count what people read. The id in a link is free.
- Add "(flashback)" or "(mid-credits)" at the end when the scene is one.
- Don't repeat the title or the year. They are shown next to the name.

| Instead of | Write |
| --- | --- |
| A Nazi officer steals a powerful relic | A Nazi officer steals {the Tesseract\|item-tesseract/616} |
| Toomes loses the Battle of New York clean-up contract | A salvage boss loses the job of clearing up New York |
| Minutemen are ambushed in Salina, Oklahoma | {TVA\|group-tva} officers are ambushed in Oklahoma |

## Notes

Every segment has a note, in this order:

1. **Who and what.** Name the people the segment name described, and link each lore term. Add what this segment needs and the
   entry doesn't say. One to three sentences.
2. **Where the date comes from**, if it is fan-placed, uncertain or disputed. The facts stay exact: which source, what
   it says, and why we chose it. Never drop one to make the text shorter.

Short sentences. "We" is whoever keeps this data. Say what a source is the first time: "Collider, an entertainment site".

| Instead of | Write |
| --- | --- |
| No official source was readable for this date. | We couldn't read an official source for the date. |
| The cited fan breakdown calls these flashbacks unplaceable. | The fan article cited here says these flashbacks can't be dated. |

## Lore terms

A lore term is any person, group, place, object or event that exists only in these stories.

- **Link it, and it needs no explanation.** `{the TVA|group-tva}` shows a card that says what the TVA is. Don't explain it again
  in the sentence.
- **Not linked? Explain it** the first time it appears: "the TVA, a bureaucracy that polices time".
- **Link the first mention only**, in a name and its note together. The build refuses a second.
- Link the variant that is really there: `item-tesseract/2012`, not `/616`. The build refuses an entry that has variants.
- The words in a link must still read well alone, for anyone who doesn't open it. "The officer is {Johann Schmidt|…}, the
  leader of {Hydra|…}."
- **Each note stands alone.** People open a single segment, so link a term even if another note does.
- Whatever is linked also goes under the segment's `appears`, with the part it plays. Only talked about is `type: mentioned`.
- A new term gets an entry in the same change. If you can't write one, add it to [compendium-terms.md](compendium-terms.md) and
  explain it in the note.
- Links work in segment names, segment notes and Compendium stories. Nowhere else.
- Universe names are lore too. Each has a one-line `description` in `data/universes.yaml`, shown next to it.

## Compendium entries

- **Name**: what people call it. Their other names go in `aliases`.
- **Description**: one line, 140 characters at most, that says who or what it is. For a concept or place it is the definition.
  It is always shown, so it gives nothing away. If that can't be done, say which title reveals it.
- **Story**: short parts, in the order things happen. Each comes from one title and names it in `revealed_by`.
  `none` is for what anyone may know before they start: the premise, never an event.
- Put a part under the title that **first** shows it, and only if that title is in the data.
- A variant needs a title in the data that shows it. Having heard of one isn't enough.
- No story? Leave `bio` out. The page says it isn't written yet. Don't pad.
- Don't say who is alive, dead or "really" someone in a name, description, label or alt text.

## Spoilers

- A name or note may say what happens. The spoiler shield hides both until the title is ticked as watched.
- **An entry's name and id are hidden only until the title that brings it in is watched** (`introduced_by`). Every entry new from
  0.11.5 on has one, cameos included; older entries mostly don't, and are always shown. Its links to other sites follow its name.
  A variant's name is hidden until its title is watched.
- Still, keep a title's big twist out of the **name** when a plainer one works. It can wait for the film itself: don't put
  it in the note unless the segment makes no sense without it.
- **A universe's `description` is never hidden.** It says what the universe is, never what happens in it.
- The shield hides nothing in `terms.ts` or other app text, so use no story examples there.
- **The changelog never tells a story**, because the shield doesn't cover it. It says what was added ("Endgame is placed in full,
  with every scene's date and the stones' timelines"), never what happens: who dies, vanishes, returns or travels, which
  version of someone comes from another year, or how a title ends. Describe a feature without an example from a story: "a row for
  someone visiting from another year", not who visits. The build checks for story words, but read every line yourself too.

## Canon sets, universes and their numbers

- **A canon set** is a group of titles that share one story: the MCU, its tie-ins, the Marvel TV era, the Spider-Verse films,
  the main comics. They are listed in `data/canon-sets.yaml`. Only the MCU is on at first; every other set is added by the viewer.
- **Every title says where it stands as canon**, with a source: `core` (canon in its own set), `treated-as-mcu` (Marvel counts
  it in the MCU though it is from elsewhere), `contradicted` (a later title says otherwise), `disputed` (sources disagree), or
  `unstated` (we found nobody with standing who says). The last three need a note saying who says what. Never guess one:
  `unstated` is a finding.
- **A universe's number** (`designation`, "Earth-616") is written only when a source gives it, and says whose number it is:
  `official` (on screen, or published by Marvel: a title, a book, its site), `handbook` (a Marvel handbook or reference book),
  `creator` (someone who made the title, such as a director on a commentary or a writer in a script, but never on screen nor in
  Marvel's own publications; its note says who and where, and it never cites the title itself), or `fan`
  (fans or the press; the app shows "fan-assigned"). A universe nobody numbers has none. Other numbers it has had go under `aliases`.
- **The MCU's Sacred Timeline and the main comics universe are two universes**, though both are called Earth-616. So is
  Peter B. Parker's world, which the film itself calls Earth-616. Universes that share a number list each other in `distinct_from`,
  and the build checks it. Never merge them, and never call one by the other's name.
- **Full tagging applies in every canon set**: a comic, a web video and a Spider-Verse film are tagged as fully as an MCU film.

## Comics, books and games

- **Text only.** No covers, panels, pages, posters, stills, logos or likenesses, and no solicitation or back-cover text,
  copied or closely followed. Describe what happens in our own words, as for a film.
- Credits are names as billed: `{ role: Writer, name: Stan Lee }`. Leave out what no source gives.
- **Pages** are entered only when a source gives the count. Say what the count covers when an issue holds more than one story.
- **The comics run on a sliding timescale.** Their stories keep pace with the present, so a comic set in the main comics
  universe has no year: write `when: { sliding: true }`. It is placed by when it came out and shown as "Sliding timescale ·
  published …". Never work out a year from the cover date, the art or the age of a character.
- A tie-in comic set in the MCU is a different case: it has the MCU's years. Date it like any MCU title, fan-placed with the
  reasoning, unless Marvel dates it.

## Dates in prose

| Write | When |
| --- | --- |
| "in 1945", "in March 1942" | The source says so, to that precision. |
| "around 2011" | One best guess. |
| "sometime in 2014–2015" | It happened once, somewhere in that range. |
| "possibly this year" | The app's own label, on each year of such a range. |
| "from 1943 to 1945" | It lasted that long. |

- Never write a date more exact than the `when` field. Never use "around" for a date you are sure of.
- BCE years are written "525 BCE", unless you are repeating what a source says.

How sure we are:

- **Official**: "Marvel's timeline book says…". Name which official source it is.
- **Fan-placed**: "No official year was found. …", then who says so and why. Not "unconfirmed", "apocryphal" or "non-canon".
- **Disputed**: say who says what, then which one we use: "The film says X. Marvel's book calls that a mistake, so we use Y."
- **Nothing found**: "No source we read gives a year." It is a finding, not an apology.

## The app's own words

Some words have a fixed meaning here, and people meet them cold: segment, universe, lane, official, fan-placed, approximate,
crossover, variant, outside time, sliding timescale, date unknown, canon set, designation, not checked first-hand.

- Their meanings are in `src/components/terms.ts` and nowhere else. One or two plain sentences each.
- Any screen that uses one shows `<Meanings>` near it, with the terms and universes that screen uses. It is the fold-out
  "What these words mean".
- A new app term gets an entry there first. Better still, use an ordinary word.
- Never show a word that only the data files use: `secondary`, `via`, `locator`, `precision`, `undated`.
- Buttons say what they do. Errors say what happened and what to do next. No jokes in either.

## Copyright

- Always our own words. Never paste, or closely follow, a synopsis from Marvel.com, Disney+, Fandom wikis or Wikipedia.
  Read it, close it, then write what happens from memory, and check the facts afterwards.
- Quote only what a fact turns on, such as a caption ("eight years later"), and keep it to a few words.

## When the facts run out

Don't invent something to make a sentence flow. If plain wording needs a fact you can't source, keep the original meaning
and say so in your report. Vaguer and true beats vivid and unsupported.

## Before you commit

- Read the name alone. Would someone who hasn't seen it know who, and what happens?
- Read the note alone. Is every name and term linked or explained?
- Is everyone and everything named in the segment under `appears`, with a `type` a source backs up?
- Is each event and handover one plain line in our own words?
- `npm run build-db`, then look at it on the timeline at desktop and phone width.
