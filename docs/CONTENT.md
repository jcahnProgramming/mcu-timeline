# Content guide

How to write everything a visitor reads: segment names, notes, universe descriptions and the app's own text. It is
mandatory. `CLAUDE.md` says what data may claim; this says how to word it.

**Write for someone who has never seen a Marvel film.** If they would have to look something up, rewrite it.

## Segment names

Say **who does what**, in plain words.

- Sentence case, present tense, no full stop. "Monsters attack the city of Babylon".
- **Aim for 40 to 50 characters. The build refuses more than 60.** Names share a crowded
  timeline and a narrow year panel. Phones cut long ones short, so put what matters first.
- Use a name on its own only if people know it without seeing the film: Captain America, Spider-Man, Loki, the Avengers.
  Otherwise say what the person is: "a salvage boss", "a Nazi officer". Their name goes in the note.
- No lore terms, unless the term is the title itself ("The Eternals, immortal heroes, arrive…").
- Add "(flashback)" or "(mid-credits)" at the end when the scene is one.
- Don't repeat the title or the year. They are shown next to the name.

| Instead of | Write |
| --- | --- |
| Deviants attack Babylon | Monsters attack the city of Babylon |
| Toomes loses the Battle of New York clean-up contract | A salvage boss loses the job of clearing up New York |
| Minutemen are ambushed in Salina, Oklahoma | Time police are ambushed in Oklahoma |

## Notes

Every segment has a note, in this order:

1. **Who and what.** Name the people the segment name described, and explain each lore term. One to three sentences.
2. **Where the date comes from**, if it is fan-placed, uncertain or disputed. The facts stay exact: which source, what
   it says, and why we chose it. Never drop one to make the text shorter.

Short sentences. "We" is whoever keeps this data. Say what a source is the first time: "Collider, an entertainment site".

| Instead of | Write |
| --- | --- |
| No official source was readable for this date. | We couldn't read an official source for the date. |
| The cited fan breakdown calls these flashbacks unplaceable. | The fan article cited here says these flashbacks can't be dated. |

## Lore terms

A lore term is any person, group, place, object or event that exists only in these stories.

- Never assume one. Give it a short plain explanation the first time it appears: "the TVA, a bureaucracy that polices time".
- **Each note stands alone.** People open a single segment, so a term explained in another note isn't explained here.
- Use the wording in [compendium-terms.md](compendium-terms.md), so a thing is always described the same way. Shorten it, but
  don't contradict it.
- A new term goes in that file in the same change, with the ids it appears in. The list becomes the Compendium's first entries.
- Until the Compendium exists, explanations are plain text. Don't link them.
- Universe names are lore too. Each has a one-line `description` in `data/universes.yaml`, shown next to it.

## Spoilers

- A name or note may say what happens. The spoiler shield hides both until the title is ticked as watched.
- Still, keep a title's big twist out of the **name** when a plainer one works. It can wait for the film itself: don't put
  it in the note unless the segment makes no sense without it.
- **A universe's `description` is never hidden.** It says what the universe is, never what happens in it.
- The shield hides nothing in `terms.ts` or other app text, so use no story examples there.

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
crossover, outside time, date unknown, not checked first-hand.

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
- Read the note alone. Is every name and term explained?
- Is every new term in `compendium-terms.md`?
- `npm run build-db`, then look at it on the timeline at desktop and phone width.
