# Proposal: Phase 4 and the multiverse

Status: **decided** on 2026-12-23: see Decisions, below. Until then, nothing here was entered as title data. Written 2026-12-23 on
`data/0.11.5-phase-4-films`, before the Phase 4 films are entered (0.11.5) and before the Phase 4 series (0.11.6).

Phase 4 opens the multiverse. People come to the Sacred Timeline from worlds whose own films aren't placed yet, and are sent
back. One person's mind works another's body, a dead one included. Other worlds have their own versions of people we know. A
spell makes the world forget one person. A book has a copy in several worlds, and all of them go at once. This proposal says how
each would be written down, what the shield hides, and what the model can't say yet.

**Most of it works with the model as it is.** `tests/multiverse-model.test.ts` tries every recommended shape on a copy of the
data (`tests/fixtures/multiverse-data.ts`), and all of them pass today but two, which are marked "gap" there and below. Those
two tests pass because the build refuses the shape today. The change that lets it in will make each of them fail, and then they
must be rewritten to show it working.

## What we read, and how well

The MCU wiki and marvel.com both turn automated readers away (marvel.com answered 403). Everything below was read on Wikipedia,
which serves the first 40,000 or so characters of a page as written and the rest only as a machine summary. Plots fall in
the part we read as written; casts and production sections mostly don't.

| Claim | Read in | How well |
| --- | --- | --- |
| Phase Four's titles and dates | Wikipedia, *Marvel Cinematic Universe: Phase Four* | Intro and contents as written; the dates as a summary |
| Visitors in No Way Home, the spell, "send the villains back", May's death, the piece of the symbiote left behind | Wikipedia, *Spider-Man: No Way Home*, plot | As written |
| Osborn, Octavius and Dillon "pulled from their universes just before their deaths" | Same | As written. Nothing says when Marko, Connors or the two Peters were taken |
| Opening of Multiverse of Madness, America Chavez, Earth-838's Illuminati, dreamwalking, the Darkhold copies, Wundagore | Wikipedia, *Doctor Strange in the Multiverse of Madness*, plot | As written. Actors only as a summary. Whether "Earth-838" is said on screen: not stated |
| Earth-617 for the Strange of the opening | Wikipedia, *Multiverse (MCU)* | Summary only: "given by Sam Raimi on the commentary" |
| Earth-1127 for the Raimi films' world | Same | Summary only: "per the No Way Home script". Webb's world: no number. Venom's: no number |
| America Chavez's home called "the Utopian Parallel" | Same | Summary only |
| "A thousand years ago, Xu Wenwu discovers the mystical ten rings" | Wikipedia, *Shang-Chi*, plot | As written |
| The Eternals arrive "in 5000 BC" | Wikipedia, *Eternals (film)*, plot | As written. "7,000 years" is only in the summary |
| T'Challa dies of an illness before Shuri can save him; Ramonda drowns; Toussaint in the mid-credits | Wikipedia, *Wakanda Forever*, plot | As written. No death scene is described |
| Jane Foster dies in Thor's arms; Thor "impales Zeus"; Hercules mid-credits; Jane at Valhalla post-credits | Wikipedia, *Thor: Love and Thunder*, plot | As written. Nothing says Zeus dies |
| Black Widow in 1995 and 2016; Yelena at Natasha's grave post-credits | Wikipedia, *Black Widow (2021 film)*, plot | As written |
| Werewolf by Night's Bloodstones, Ted; the Holiday Special's Knowhere, Cosmo, Mantis and Quill | Wikipedia, the two specials | As written |
| The TVA prunes branches until He Who Remains dies | Wikipedia, *Multiverse (MCU)*, intro | As written |

Anything marked "summary" is read properly before it goes into a `source`, as in Phase 3.

---

## 0. The titles, checked

### Phase 4, by Wikipedia's page

The page says Kevin Feige announced the slate at San Diego Comic-Con in July 2019 and added series at D23 later that year.
We could not open marvel.com's own list (403), so this is Wikipedia's list, not Marvel's.

| Kind | Titles | Release |
| --- | --- | --- |
| Films (7) | Black Widow · Shang-Chi and the Legend of the Ten Rings · Eternals · Spider-Man: No Way Home · Doctor Strange in the Multiverse of Madness · Thor: Love and Thunder · Black Panther: Wakanda Forever | 2021-07-09 to 2022-11-11 |
| Series (8, a season each) | WandaVision (9 episodes) · The Falcon and the Winter Soldier (6) · Loki season 1 (6) · What If…? season 1 (9) · Hawkeye (6) · Moon Knight (6) · Ms. Marvel (6) · She-Hulk: Attorney at Law (9) | 2021-01-15 to 2022-10-13 |
| Specials (2) | Werewolf by Night · The Guardians of the Galaxy Holiday Special | 2022-10-07, 2022-11-25 |
| Shorts | **I Am Groot season 1** | from 2022-08-10 |

**Your two lists match the page, with one title missing: *I Am Groot* season 1**, five shorts, which the page says "are also
included" in the phase. It fits 0.11.6. *Marvel Studios: Legends* and *Assembled* are documentaries and tell no story.

### What is already in the data

| Title | In the data | What 0.11.5 or 0.11.6 still has to do |
| --- | --- | --- |
| **Eternals** | **Placed and fully tagged**: 6 segments, 101 lines of `appears`, filming, custody. Its mid- and post-credits scenes are inside `film-eternals-2021/emergence` | Check it against the Phase 4 standard. Splitting the credits scenes into their own segments is allowed: the old id stays, and the new segments get new ids |
| **Loki** | Season 1, **episode 1 only** (5 segments). The TVA, the Void, Loki's 2012 branch and the 2014 branch are universes, with Compendium entries | Episodes 2 to 6 in 0.11.6 |
| Deadpool & Wolverine | Placed (Phase 5). It made `universe-earth-10005`, the Fox X-Men world, **in `canon-mcu`** | Nothing. See 2 on what this means for Fox |
| Everything else in Phase 4 | Nothing | All of it |

Entries Phase 4 will reuse are already there: the Ten Rings (the group), Doctor Strange, Scarlet Witch, Wong, Mordo, Christine
Palmer, Spider-Man and his variants, MJ, Ned, May, Mysterio, Peggy Carter, Maria Rambeau, Charles Xavier, Daredevil, Eros,
Dane Whitman, and the TVA's people. `series-daredevil` is already set in the Sacred Timeline.

---

## a. Visitors from other universes

**The cases.** No Way Home: Otto Octavius, Norman Osborn and Flint Marko from the Raimi films, Curt Connors and Max Dillon from
the Webb films, those films' two Peter Parkers, and Eddie Brock from Sony's Venom films. Multiverse of Madness: America
Chavez, who crosses worlds, and the 616 Strange's trip to 838.

**Options.**

1. *A visitor is `travelled_from`, as for time travel.* It needs the segment they set off from, and none of those segments is
   in the data until their films are. So it can't be written now.
2. *A visitor is their home world's variant, in the segments of the world they visit, with a crossing each way.* **Recommended.**
3. *A new field for "visiting from another world".* It would say what 2 already says.

**Recommended shape.**

- Each visitor is a **variant with its home universe**: `character-spider-man/raimi`, `character-doctor-octopus/raimi` and so
  on (ids to decide when tagging). Spider-Man is already one entry with variants in eleven worlds, so the two Peters follow suit.
- They are under `appears` in the segments where they are seen, which are set in the world they visit. The segment keeps **one
  universe**, the one it happens in.
- **Arriving is a `crosses` event** with `to:` the world they come to, in the segment that shows them arrive. **Being sent home
  is a `crosses` event** with `to:` their own world, in the segment that shows it. The event goes wherever the crossing is shown,
  on either side.
- **"Sent home" is not `how: returned`.** `returned` is custody, for things, and means put back where it was taken from. It is
  not a new kind either: `crosses` already says where they go, and the panel words it "To: Raimi's world". (Tested.)
- **`travelled_from` comes later, and only where it applies.** Osborn, Octavius and Dillon were taken "just before their
  deaths". Once their films are placed, their No Way Home lines gain `travelled_from` naming that scene, and the visit moves to a
  row of its own, after their death, never "first". Visitors who were taken at no moment we can name keep their parts on their
  own row. Nothing is renamed when that happens. (Tested, both ways.)
- America Chavez is one entry without variants: no other version of her is shown. Each world she is in is its segment's
  universe, and each crossing is a `crosses`.

**How an entity's timeline shows time in another world.** It already does: a row takes its variant's universe colour, and each
mark takes the colour of the world its segment is set in. Raimi's Peter has a Raimi-coloured row with Sacred Timeline marks on it,
and the crossings tagged at each end. "A shape is a part played, a tag is what happened, a colour is a universe" holds unchanged.

**Two small changes to words** (M1, code only, no data shape):

- A visit's row says "Otto Octavius, from 2004". When the segment it set off from is in another universe, it should say so:
  "from 2004, Raimi's world". The fold is labelled "visits from other years"; it becomes "visits from other times or worlds".
- `travelled_from`'s meaning in `words.ts` speaks of years only. It gains "or from another world".

**Crossovers.** The segment where the spell opens the multiverse, and the one where it sends everyone back, list each home world
under `crossovers`. The other segments with visitors in them don't: they happen in one world. One thing to fix first (M2): on
the Everything view a part with any crossover is never grouped (`src/timeline/layout.ts:162`), even when the other world's lane
isn't on screen, which it isn't at first. It should count only lanes that are shown. `tests/density.test.ts` measures it.

**Not given a segment of its own:** the montage of worlds that Strange and America fall through on the way to 838. It is part
of their journey, and the 838 segment's note says it happens. No source we read names those worlds.

---

## b. Home universes not yet placed

**How a universe exists with only visitors in it.** It is declared now in `data/universes.yaml`, in its own canon set, with no
segment set in it:

| Universe (id to decide) | Canon set | Lane, already in `DESIGN_LANES` | Number |
| --- | --- | --- | --- |
| The Raimi films' world | `canon-sony-live-action` | RAIMI, empty today | **To check.** Earth-1127 came only from a summary, "per the No Way Home script". Null until read |
| The Webb films' world | `canon-sony-live-action` | WEBB, empty today | None found. Null |
| The Venom films' world | `canon-sony-live-action` | SONY, empty today | None found. Null |
| Earth-838 | `canon-mcu`: Multiverse of Madness is set there | **None.** The design's "828" lane is the Fantastic Four's world, not this one | Earth-838, `official` if the film says it. To check |
| Defender Strange's world | `canon-mcu` | None | Earth-617, if a source we can read says Raimi gave it. Its standing is question 4 |
| The incursion world (Sinister Strange's) | `canon-mcu` | None | None found. Null |

**How it shows.** Nothing new is needed, and the fixture shows it:

- **The timeline.** A universe of a set that is off is not offered at first (`universesInView`). "Add" for Sony live-action puts
  it in, and its lane says "nothing entered yet", because nothing is. The MCU segments the visitors are in stay on the MCU
  timeline, because the title is MCU.
- **The Compendium.** A visitor is listed with the MCU, because the parts they are seen in are MCU, and with their own world's
  canon set as well (`canonSets: ['canon-mcu', 'canon-sony-live-action']`). Filtering by their world finds them.
- **The universe's description** is always shown, so it says what the world is ("The world of Sam Raimi's Spider-Man films"),
  never who leaves it.

**How it fills in later.** In 0.13 the Raimi films are titles in `canon-sony-live-action`, with segments set in the universe
that already exists. The variants, the universe and the No Way Home segments keep their ids. Lines gain `travelled_from` where it
applies (a). No alias is needed, and saved ticks and share links hold no Compendium or universe ids.

**Fox.** You asked for any Fox X-Men tie to wait for 0.14 with its home world kept out of the picker. **Fox's world is already in
the data as an MCU universe**: `universe-earth-10005`, in `canon-mcu`, made for Deadpool & Wolverine, so it is offered today. That
works for 0.14 as it is. Fox's own films will be titles in `canon-fox` set in that universe, and `segmentInView` keeps them off the
timeline until Fox is added, even though the lane is offered. In 0.11.5 itself there is no Fox visitor that we read of: the
Charles Xavier of Multiverse of Madness is Earth-838's own (d).

---

## c. Possession and projection

**The cases.** Wanda of the Sacred Timeline uses the Darkhold to "dreamwalk", "taking control of her Earth-838 counterpart", and
later "arrives in her Earth-838 counterpart's body" again. Strange dreamwalks "into the body of his deceased counterpart on
Earth-616". The page doesn't make clear whether that is the body of the Strange who died in the opening. That is checked before
tagging.

**Options.**

1. *An appearance type, such as `possessing`.* A type is the size of a part. Wanda's part in those scenes is a lead's, so
   this would lose that.
2. *A life event, `dreamwalks`.* An event is a change in someone's life. This happens several times in one film, and says
   nothing about the other body, which is a person or a corpse with a row of their own.
3. *A new optional field on an appearance, `through: <entry or variant>`*: seen only acting through that body. **Recommended
   (M3).**

**Recommended shape.**

```yaml
appears:
  - { id: character-scarlet-witch/616, type: lead, through: character-scarlet-witch/838 }
  - { id: character-scarlet-witch/838, type: supporting }
```

- **Both are appearing.** The one acting is listed with the part they play and `through`. The body is listed as itself: the
  838 Wanda is there, in her own house, and a corpse is a body that is there.
- The build checks that `through` names someone listed in the same segment and isn't the person themselves.
- On the timeline, the mark carries a tag "Through Wanda of Earth-838" (a new tag word, "Acting through another's body: they
  aren't there in person"). It still counts as a part played, but never as a `location`.
- The shield: `through` names a variant, so the tag is hidden until both the segment's title and that variant are revealed.
- Today the build refuses `through` (the "gap" test). M3 is a schema change: `schema.ts`, `split.ts`, `files.ts`, the model,
  `words.ts`, `SCHEMA_VERSION` and `tests/split.test.ts`.

Strange's third eye "as a result of using the Darkhold and dreamwalking into a corpse" is a `becomes` on Strange, in the
segment the source puts it in.

---

## d. Counterparts

**The rule.** When a source calls someone **that world's version** of someone we know ("the Earth-838 version of Strange's
ex-fiancée", "Earth-838's Sorcerer Supreme, Karl Mordo"), they are a **variant of the same entry**, with that universe. When
they only **share a name or a title**, they are not. The name goes in `aliases` on the right variant. A counterpart from another
world has no `comes_from`: their worlds never shared a past. A branch's version does, at the segment where the branch starts.

**Earth-838's Illuminati.** The page names "Mordo, Peggy Carter, Blackagar Boltagon, Maria Rambeau, Reed Richards, and Charles
Xavier".

| Who | Shape | Mentions to move to `/616` |
| --- | --- | --- |
| Mordo | `character-mordo/616`, `/838` | 19, in 1 title |
| Peggy Carter | `/616`, `/838` with alias Captain Carter | 33, in 8 titles (done on a copy in the fixture: the build passes) |
| Maria Rambeau | `/616`, `/838` with alias **Captain Marvel**: Carol's name, but Maria is not a version of Carol | 2, in 1 title |
| Charles Xavier | `/10005` (the one Deadpool & Wolverine names) and `/838` | 2, in 1 title |
| Reed Richards, Black Bolt | **No variants yet.** Each has one version in the data. When a second lands (Fantastic Four: First Steps; Marvel TV's *Inhumans*), the entry gains variants then, keeping its id | none |
| Christine Palmer | `/616`, `/838` | 4, in 1 title |
| Doctor Strange | `/616`, `/617` (the opening), `/838` (dead before the film, told of), `/incursion` (corrupted by his Darkhold) | 60, in 7 titles |
| Scarlet Witch | `/616`, `/838` | 55, in 7 titles |

Billy and Tommy of Earth-838 get no variants in 0.11.5. The only Billy and Tommy entered then are 838's. In 0.11.6, WandaVision's
twins make the second version, and the entries gain variants there.

**A What If…? example** (fixture: `character-peggy-carter/test-what-if`). In season 1, episode 1, Peggy takes the serum. Her
world is a branch of the Sacred Timeline, so her variant has `comes_from: { variant: …/616, segment: <that episode's segment>,
kind: branch }`, and the timeline draws "Splits off" between the two rows. Earth-838's Peggy has no such link (tested).

**Spider-Man stays a mantle.** The entry is "Spider-Man", and Peter Parker, Miles Morales and Gwen Stacy are variants of it, as
since 0.10.0. Raimi's and Webb's Peters join them.

**Matt Murdock.** No Way Home's Matt Murdock links to the MCU's Matt Murdock. The data already sets *Daredevil* (Netflix) in the
Sacred Timeline, so he is `character-daredevil`, with no variant. Question 6 asks you to confirm.

---

## e. A world-wide memory change

**The case.** Peter asks Strange "to erase himself from everyone's memory". MJ and Ned forget him, the page implies.

**Options.**

1. *An event for everyone on Earth.* Impossible, and dishonest: we would be listing people no source names.
2. *One concept entry for the spell, and one event on Peter.* **Recommended.**
3. *A new event kind, `forgotten`.* Clearer on the timeline, at the cost of one more kind. Decision 5.

**Recommended shape** (fixture: `concept-test-forgetting`):

- A Compendium entry for the spell, `type: concept, subtype: event`, under `appears` in the segment where it is cast. **Its name
  says what happens, so it has `introduced_by: film-spider-man-no-way-home-2021`**, and is left out of lists, search, counts and
  links until then (the Blip's rule).
- **One `becomes` on Peter**: "Everyone forgets who he is." It shows on his timeline at that part.
- **MJ, Ned and Happy get an event only where a source says they forget.** Without one, they have none, and their timelines
  show nothing changing. Nobody else gets one.
- The spell's own timeline is its parts. That the same spell sends the visitors home is said by their `crosses` events, not
  by the spell.

---

## f. Long-lived items and long spans

**The Ten Rings.** A new item entry for the rings themselves, apart from `group-ten-rings`, the army. "A thousand years ago,
Xu Wenwu discovers" them.

- **The date.** If Marvel's timeline book dates it, that date, official. Otherwise fan-placed and approximate, with one best
  guess counted back from the film's own year, and a note quoting "a thousand years ago". Never a window we made up.
- **Custody.** `found` by Wenwu then. Between then and the 1990s the row stays **unknown, unless a source says he kept them all
  along**, which would make the next record `kept` and close the gap. Locking them away is not a handover: he still has them.
  "Bequeaths the rings to Shang-Chi" is `given`. The beacon in the mid-credits is not custody.
- Wenwu's own row starts a thousand years back. That is his first part, worked out as always.

**The Eternals' 7,000 years** are already in the data: `film-eternals-2021/arrival` is 5000 BCE, which the page states. The
"7,000 years" is only our sum, so it isn't written anywhere. The Domo's row goes from 5000 BCE to 2024, with the gap between drawn
unknown (tested on the real data).

**Ancient era.** It covers BCE only (`src/timeline/axis.ts`); about 1024 is in "1–1899". Nothing changes. Shang-Chi's thousand
years ago is one more mark in the long first era, and the year it opens on doesn't move.

**The Darkhold** (fixture: `item-test-darkhold`).

- **One entry, a variant per copy**: `item-the-darkhold/616` (Wanda's), `/838` (the copy 838's Strange used against Thanos),
  `/incursion` (the corrupted Strange's). Each copy is its own chain.
- **"Sara sacrifices herself to destroy the Darkhold"**: `destroyed` for Wanda's copy, in that segment.
- **Wundagore, "destroying all copies of the Darkhold throughout the multiverse"**: one `destroyed` record for **each copy the
  data has**, in that segment, set in the Sacred Timeline. `from` is left out where the segment doesn't show who had it, so the
  panel says "From: Unknown". The record's colour is the Sacred Timeline's, and its row is its own world's (tested).
- **The shield.** Each copy's variant has `introduced_by` the film. WandaVision shows the Darkhold first, so in 0.11.6 the
  616 copy's `introduced_by` becomes a list. *Agents of S.H.I.E.L.D.*'s Darkhold is another copy, for when Marvel TV lands.
- The Book of Vishanti: an item, destroyed by Wanda, one chain.

---

## g. Deaths on screen, off screen and between films

| Case | Example | Record |
| --- | --- | --- |
| Shown | May Parker; Jane Foster "dies in his arms" | `dies` in that segment |
| In the part's own time, not shown | T'Challa, at the opening of Wakanda Forever: "fails to do so before T'Challa dies". No death scene is described | `dies` in that segment, the text saying it isn't shown. His appearance there is what a source says he is: `mentioned` if he isn't seen. A death on a mention is never his first part (tested) |
| Told later, at a moment the data has | (Natasha's grave in Black Widow's post-credits: her death is already in Endgame) | `at: <that segment>`, as since 0.11.2. Nothing is written twice |
| Told later, at no moment the data has | Ulysses Bloodstone, dead before Werewolf by Night begins | **No `dies`**: it would be drawn at the wrong time. The bio says so, and the note. Decision 7 offers a "sometime before this part" mark instead |
| Looks like a death and isn't | Thor "impales Zeus"; Zeus is back in the mid-credits | **Nothing.** No source says he dies |
| Brought back | Love, Gorr's daughter: dies, then Eternity revives her | `dies`, then `returns` |
| After death | Jane at Valhalla, post-credits | An appearance, no event. Never `returns` |

Wanda at Wundagore is "sacrificing herself". Whether a source says she dies is checked when tagging; we write only what it says.

---

## h. What If…? and Loki season 1 (for 0.11.6)

So that 0.11.6 doesn't change the model again, the shapes are settled now.

**What If…? season 1.**

- **One universe for each episode's world**, in `canon-mcu`, with `default: false`, so it waits to be asked for. They all go in the
  design's existing **"What If…" lane** (WHAT), several universes to one lane, as the Spider-Verse worlds share theirs.
- `kind: branch` with `parent: universe-earth-616` **only where a source says the world split off from the Sacred Timeline**. Then
  the changed version has `comes_from … kind: branch` at the episode's first segment, as Peggy's does in the fixture. Otherwise
  `kind: universe`. Designations stay null unless a source gives one (the Multiverse page gives none).
- Dates are each world's own years, fan-placed with the reason unless a source gives them. Marvel's book covers the Sacred
  Timeline only.
- **The Watcher** is one entry. **Narration makes no segment**: he is `voice` where he is only heard, and where he is seen, the
  type a source gives. When he acts (episodes 8 and 9), the segment is set in the world he acts in. If he acts from nowhere in
  particular, that is question 9.
- Episodes 8 and 9 bring versions from several episodes together. Each is its own world's variant, with a `crosses` each way,
  as in (a).

**Loki season 1, episodes 2 to 6.**

- Settings already exist: the TVA and the Void (outside time), the Sacred Timeline for its apocalypses (Lamentis-1 in 2077 is a
  dated Sacred Timeline segment).
- **The Loki variants** (Sylvie, Classic Loki, Kid Loki, Boastful Loki, Alligator Loki) are variants of `character-loki`, each
  `introduced_by` its episode, with a universe only where a source names one. Sylvie is likely to be `promoted`. Question 10.
- **Being pruned**, as first seen, looks like death. So in the episode that shows it: `missing`, which means "they vanish, and
  nobody knows where they are". The next episode shows that the pruned go to the Void. That is a `crosses` with `to:
  universe-the-void` **and `at:` the pruning**, written in the episode that tells it, so it is hidden by that episode's tick. So
  episode 4's viewer never reads episode 5's answer.
- **A whole branch pruned** (G8 from Phase 3, deferred then): a `pruned` event for `concept` entries that are a universe
  (`concept-loki-2012-branch`). Today the build refuses it (the "gap" test). Recommended for 0.11.6's model session, with its word
  ("Pruned: the TVA cuts this timeline off").
- **The Citadel at the End of Time** needs a place to be set: a new outside-time universe, or the TVA's. Question 11.
- After He Who Remains, the TVA "nurtures and observes these new universes". Nothing in the model counts or dates the
  multiverse's branching. It is a bio part of `concept-the-sacred-timeline`.

---

## i. Shield and changelog

### What each shape reveals

| Shape | Hidden until the title is ticked | Always shown, by design |
| --- | --- | --- |
| Visitor's variant | Whole: name, actor, line, parts, crossings. "A variant from Spider-Man: No Way Home" and the count are all that's left | That Spider-Man has more variants from that film. **The count says how many Spider-Men are in it.** It is how variants already work; you should know |
| Home universe | Nothing in it is hidden: it has no parts | Its name and description, and its lane under "Show other universes" |
| Counterpart | Whole, as a variant | That Peggy has a variant from Multiverse of Madness. That alone hints at the Illuminati |
| Possession (`through`) | The tag and the name it holds | That the possessor has a part there, if its title is ticked |
| The spell | Its entry, whole (`introduced_by`), and Peter's event | Nothing |
| Copies of the Darkhold | Each copy's variant and every record | That a hidden copy's chain exists ("Hidden" slots) |
| Off-screen death | With its segment, as any event | Nothing |
| Entries only a cameo brings | Under today's rules, **nothing**: Eros and Pip are shown by name. Reed Richards, Black Bolt, Hercules, Toussaint and Clea would be too | Question 3 asks whether names that are cameos wait for their film |

The leak check (`tests/fixtures/leak-check.ts`) runs over every new page before release, and `tests/entity.test.ts` looks for leaks
in every entry's timeline. The Ragnarok rule holds: a `from` names only what its own segment shows.

### The changelog

Before this change the story check didn't know Phase 4's words. They are added now (`scripts/check-changelog.js`), with tests:

| Story word, fails anywhere | Example it catches |
| --- | --- |
| a memory taken: forget, forgets, forgot, forgotten, memories erased | "Everyone forgets who he is." |
| an incursion | "An incursion destroys their world." |
| a possession: dreamwalk(s, ed, ing), possesses, taking control of a body | "She dreamwalks into another body." |
| a sending home: sent back, sent home, sends back | "The villains are sent home at the end." |
| a pruning: prune(s, d), pruning | "A branch is pruned." |

| Softer word, fails beside a name | Example it catches |
| --- | --- |
| another universe: multiverse, portal, other world or universe, counterpart | "Peter Parker crosses the multiverse." |

"Multiverse" is a softer word, not a story word, because it is in a title ("Doctor Strange in the Multiverse of Madness") and is
the name of a feature. The real changelog still passes. A line like "Characters visiting from worlds not placed yet have their
home world's variant" passes too, and a story with no name in it still can't be caught. Read every line yourself.

---

## j. Size and speed

**0.11.4, measured** (built into a scratch folder, compressed with gzip at level 9, about as the host does):

| File | Raw | Packed | Per record, packed |
| --- | --- | --- | --- |
| `core` (first download) | 226 KB | 34.8 KB | segments 58 B, titles 70 B, watchables 48 B, places 47 B |
| `index` (first Compendium name) | 259 KB | 58.5 KB | 57 B a card |
| `t/` (38 titles) | 330 KB | — | largest Endgame, 35 KB raw, 6.5 KB packed |
| `e/` (1,040 entries) | 1.6 MB | — | 1.6 KB raw on average; largest the Avengers, 30 KB |

The first view's only data is `core`. **No budget is written down anywhere in the repo.** The nearest is 0.11.3's changelog: the
timeline in about 1.8 s on a slow phone connection, with `core` at 35 KB.

**Estimates.** Segments: Phase 3's films had 8 to 16 each, Endgame 27. Entries: Phase 3 added about 30 a film.

| | 0.11.5 (8 new titles) | 0.11.6 (8 series, 56 episodes, with I Am Groot 61) |
| --- | --- | --- |
| New segments | about 70 to 90 | about 110 to 150 |
| New titles, seasons, watchables | 8, 0, 8 | 9, 9, about 61 |
| New filming places | about 40 | about 60 |
| `core`, packed | **+6 to 8 KB, to about 42 KB** | **+12 to 15 KB, to about 55 to 58 KB** |
| New entries and variant cards | about 220 to 280 | about 350 to 450 |
| `index`, packed | +13 to 16 KB, to about 73 KB | +20 to 26 KB, to about 95 KB |
| New `t/` files | 8, the largest (No Way Home, Multiverse of Madness) like Endgame: 25 to 35 KB raw | 8, one a series. WandaVision or What If…? may pass Endgame: 40 to 60 KB raw |
| New `e/` files | about 230 | about 400. Spider-Man, Doctor Strange, Wanda and Loki grow most |

**On the first view**, 23 KB more `core` by 0.11.6 is about 0.1 s more on slow 4G (1.6 Mbit/s), plus parsing, so about 2 s against
1.8 s. That is a guess until `tests/fixtures/measure.ts` measures it. Run it after each release. If `core` passes about 60 KB, the
first thing to move is places' names, now 11 KB of `core` packed, which only filming panels draw. The heaviest `t/` files are
fetched only on their title's page.

**Measured at 0.11.5 (2026-12-23)**, with `measure.ts`, 3 runs, beside 0.11.4's build. Packed by the browser's own compression:
`core` 35.9 KB → 44.2 KB (+8.3, a little past the estimate), `index` 60.2 KB → 69.0 KB (+8.8, under it: 95 entries and 37 variants
came in, not 220 to 280). The first view of the timeline on slow 4G with a 4× slower CPU: 2113 ms → 2142 ms; the Compendium's home:
2715 ms → 2799 ms. New segments 92, new filming places 13. The largest `t/` file is still Endgame's, 34.8 KB raw.

---

## Changes the model needs

Nothing below is built. Each that changes a file's shape bumps `SCHEMA_VERSION`, and `split.ts`, `files.ts` and
`tests/split.test.ts` follow.

| # | The gap | Smallest fix | Shape change |
| --- | --- | --- | --- |
| M1 | A visit's words speak only of years | "from 2004, Raimi's world" when the set-off segment's universe differs; "visits from other times or worlds" | No |
| M2 | A part with a crossover to a lane not on screen is never grouped (Everything view) | Count only crossovers to shown lanes | No |
| M3 | Acting through another body | `through:` on an appearance, checked, with a tag and its word | **Yes** |
| G8 | A branch can't be pruned | `pruned` for concept entries that are universes. For 0.11.6 | **Yes** |
| — | Earth-838 has no lane, and nor do Defender Strange's world or the incursion world | New lanes in `DESIGN_LANES`, with colour tokens below the marked line in `src/tokens.css` | No |
| — | Optional: `forgotten` (decision 5), "sometime before this part" (decision 7) | New event kind; `at: before` | Yes, if chosen |

Data changes these need, each in the commit of the title that needs it, as in Phase 3: the `/616` moves for the eight entries in
(d), and the Darkhold's `introduced_by` list in 0.11.6.

## Effort and sessions

| Session | Work |
| --- | --- |
| 1 | M1 to M3, the new lanes, tests. No title |
| 2 | Black Widow, Shang-Chi, and Eternals checked |
| 3 | No Way Home, with its three home universes and the visitors' variants |
| 4 | Multiverse of Madness: 838, the variants in (d), dreamwalking, the Darkhold |
| 5 | Thor: Love and Thunder, Wakanda Forever, Werewolf by Night, the Holiday Special. Then the release |

0.11.6 opens with its own model session (G8, and anything WandaVision's Hex needs), then the series.

---

## Decisions for the owner

1. **Visitors** (a): home variant plus `crosses` each way, `travelled_from` added when their films land. Proposed: yes.
2. **Visit wording** (M1) and **grouping with hidden crossovers** (M2). Proposed: both, in session 1.
3. **Dreamwalking** (c): `through:` on an appearance (M3). Proposed: yes.
4. **Counterparts** (d): a variant when a source calls them that world's version; an alias when only a name is shared. Proposed: yes.
5. **The forgetting spell** (e): a concept entry with `introduced_by`, and `becomes` on Peter. Or a new event kind, `forgotten`.
   Proposed: `becomes`.
6. **The Ten Rings' date** (f): the book's, else approximate from "a thousand years ago". Proposed: yes.
7. **Deaths told of at no moment in the data** (g): no `dies`, only the bio. Or a new "sometime before this part" mark.
   Proposed: no `dies`.
8. **What If…?** (h): a universe per world, `default: false`, all in the What If lane; `branch` only with a source. Proposed: yes.
9. **Pruning** (h): `missing` where it is seen, a told-later `crosses` to the Void, and G8 for whole branches in 0.11.6.
   Proposed: yes.
10. **Five sessions** for 0.11.5, starting with the model. Proposed: yes.

---

## Decisions

The owner's answers, on 2026-12-23. Every recommendation in a to j is accepted as written: visitors are their home world's
variant with a `crosses` each way, and gain `travelled_from` when their own film is placed; counterparts are variants, shared
names are aliases; the forgetting spell is a concept entry with `introduced_by` and a `becomes` on Peter; the Ten Rings' date is
the book's, or else approximate from "a thousand years ago"; a death told of at no moment in the data gets no `dies`; What If…?
has a universe per world, `default: false`, `branch` only with a source; pruning is `missing` where it is seen, with a told-later
`crosses` to the Void; M1 and M2 are accepted; **`through:` is schema change M3**; **`pruned` (G8) is deferred to 0.11.6**. The
answers to the questions:

1. **I Am Groot season 1** joins 0.11.6.
2. **Eternals' credits scenes** become segments of their own, fan-placed in the film's year like other credits scenes. The old
   id stays, on the main story.
3. **Every entry introduced in a title gets `introduced_by`**, cameo-only ones included: Reed Richards, Black Bolt, Hercules,
   Toussaint, Clea, Eros, Pip, and any others.
4. **A fourth designation, `creator`**: a universe's number (or another fact) from a director, a writer, a commentary or a script,
   never on screen nor in Marvel's own publications. It always cites its source. `official` stays "on screen, or published by
   Marvel". Earth-617 and Earth-1127 take it where they come from such sources.
5. **Earth-838 gets a lane of its own.** Defender Strange's world, the incursion world and other worlds seen in only one or two
   scenes share an **"Other worlds"** lane. None of them is offered at first unless `data/canon-sets.yaml` says its set is on
   by default.
6. **No Way Home's Matt Murdock** is `character-daredevil`'s MCU-616 variant, the same one as in later MCU titles.
7. **America Chavez's home world** is a universe of its own, with its designation left unknown.
8. **The space between universes** is a place entry, not a universe. Its parts go in the "Outside time" lane.
9. **The Watcher**, when he acts outside any world, is in a place "outside the multiverse", in the "Outside time" lane.
10. **Of the Loki variants, only Sylvie gets a page**, with the 2012 Loki's page that is already there. The others stay variants
    on Loki's page.
11. **The Citadel at the End of Time** is a place of its own, in the "Outside time" lane, not the TVA's universe.
12. **Venom's world** is in `canon-sony-live-action`, in the SONY lane.
13. **Three sessions, not five.** The first records these answers, makes the model changes, and enters Eternals' completion,
    Black Widow, Shang-Chi and Werewolf by Night.

### M1 and M2: carried to 0.11.6 (session 3, 2026-12-23)

Both were accepted, and neither is built in 0.11.5, because nothing in 0.11.5's data needs them.

- **M1, a visit's words.** It changes the words only where a visit sets off from a segment in another universe. Of the 21 visits
  in the data, one does: Nebula going from the Sacred Timeline in 2023 into the 2014 branch, in Endgame, which shipped in 0.11.2
  and reads "from 2023", which is true. No 0.11.5 title has one: the visitors of No Way Home and Multiverse of Madness have no
  `travelled_from` until their own films are placed (a). It is needed once a visitor's film is placed, or a What If…? world sends
  someone across, so it goes to 0.11.6's model session, with a test on the Endgame case.
- **M2, grouping with crossovers.** At first, with the universes shown at first and with every one, no view hides more than two
  parts in a year behind a "+N" (`node tests/fixtures/hidden-parts.ts`; the test allows three). The only parts with a crossover
  that are hidden anywhere are `film-avengers-endgame-2019/2012-tesseract` and `film-deadpool-and-wolverine-2024/avengers-interview`,
  in the Everything view's log scale at 1024 px, and both shipped before 0.11.5. 0.11.5's own crossover parts are all drawn. It
  goes to 0.11.6, whose series bring many more crossovers, and `tests/density.test.ts` will say when it is needed.

---

## Questions for the owner

1. **I Am Groot season 1** is in Wikipedia's Phase Four. Add it to 0.11.6?
2. **Eternals' credits scenes** are inside `/emergence`. Split them into their own segments now, as Phase 3 did for every film?
   The old id stays.
3. **Cameo names.** Eros and Pip are shown by name today. Should entries that only a surprise cameo brings (Reed Richards, Black
   Bolt, Hercules, Toussaint, Clea) have `introduced_by` their film, as the Blip does? It would hide them from the Compendium
   until then.
4. **Earth-617 and Earth-1127.** A number a director gave on a commentary, or one in a published script, but never on screen: is
   that `official` (the studio said it) or `fan`? We'd write either only once read in a source.
5. **New lanes.** Earth-838 needs one, and so do Defender Strange's world and the incursion world, unless they share one
   ("Other worlds"). Which, and may I add colour tokens for them?
6. **Matt Murdock** in No Way Home: the existing `character-daredevil`, with no variant, since *Daredevil* is already set in the
   Sacred Timeline?
7. **America Chavez's home world** is called "the Utopian Parallel" only in a summary. If the film names it and a segment is set
   there (her mothers, in flashback), may it have a universe? Otherwise those scenes are flashbacks in the segment she tells them in.
8. **The space between universes**, where Multiverse of Madness opens. Which universe is that segment set in: Defender Strange's,
   or a new one?
9. **The Watcher**, when he acts outside any world (What If…? episodes 8 and 9): a new outside-time universe, or the world he
   acts on?
10. **Promoted Loki variants**: Sylvie alone, or others too?
11. **The Citadel at the End of Time**: the TVA's universe, or one of its own?
12. **Venom's world**: Eddie Brock is from Sony's films, a third home world. Same canon set as Raimi's and Webb's
    (`canon-sony-live-action`), with the SONY lane?
